import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { onRequestPost } from '../functions/api/certificate-request.js';

const db = new PGlite();
const sql = name => readFile(new URL('../supabase/migrations/' + name, import.meta.url), 'utf8');
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql as 'select null::uuid';`);
  for (const name of ['202611260001_documents.sql','202611260002_online_sync_and_notifications.sql','202611260003_unify_certificate_staff_auth.sql']) await db.exec(await sql(name));
  const unit = {id:'u-test',number:'17',rut:'11.111.111-1',owner:'Titular de prueba',email:'titular@example.org',phone:'111',additionalUsers:[]};
  const workspace={communities:[{id:'test',name:'Prueba',units:[unit]}],certificates:[],companySettings:{}};
  await db.query("insert into aranpro_private.live_workspace(id,revision,snapshot) values('main',1,$1)",[workspace]);
  const migration = await sql('202612030001_certificate_requests.sql');
  await db.exec(migration);
  await db.exec(migration);
  const snapshot = async () => (await db.query("select snapshot from aranpro_private.live_workspace where id='main'")).rows[0].snapshot;
  assert.deepEqual(await snapshot(),workspace);
  const digest='a'.repeat(64);
  const base={kind:'certificate',communityId:'test',unitNumber:'17',name:'Solicitante',rut:'22.222.222-2',email:'residente@example.org',
    phone:'222',requestEnrollment:true,type:'Certificado de Residencia y Domicilio',purpose:'Trámite',beneficiaryName:'Beneficiaria',beneficiaryRut:'33.333.333-3'};
  const intake=async(id,form)=>(await db.query('select public.aranpro_request_intake($1,$2,$3) res',[id,digest,form])).rows[0].res;
  const decide=(id,delivery,enroll,hash=digest)=>db.query('select public.aranpro_request_decide($1,$2,$3,$4)',[id,hash,delivery,enroll]);
  const inserts=doc=>db.query("insert into aranpro_private.certificates(folio,token_digest,details,issued_on) values($1,decode('ab','hex'),$2,current_date)",[doc.folio,
    {community:doc.communityName,unit:doc.unitNumber,name:doc.applicantName,type:doc.type,rut:doc.rut}]);
  const id=crypto.randomUUID();
  await assert.rejects(intake(id,{...base,requestEnrollment:false}));
  const {record:doc,ownerEmail}=await intake(id,base);
  assert.equal(ownerEmail,unit.email);assert.equal(doc.applicantName,base.beneficiaryName);
  assert.equal((await intake(id,base)).record.folio,doc.folio);
  assert.equal((await snapshot()).certificates.length,1);
  await assert.rejects(inserts(doc));
  await assert.rejects(decide(id,true,true,'b'.repeat(64)));
  await decide(id,true,false);
  await assert.rejects(inserts(doc));await assert.rejects(decide(id,true,true));
  assert.deepEqual((await snapshot()).communities[0].units[0],unit);
  const id2=crypto.randomUUID();
  const ok=await intake(id2,base);
  await decide(id2,true,true);
  const updated=(await snapshot()).communities[0].units[0];
  assert.equal(updated.email,unit.email);assert.equal(updated.phone,unit.phone);
  assert.equal(updated.additionalUsers[0].rut,base.rut);
  const replaceEmail=value=>db.query("update aranpro_private.live_workspace set snapshot=jsonb_set(snapshot,'{communities,0,units,0,email}',to_jsonb($1::text)) where id='main'",[value]);
  await replaceEmail('cambio@example.org');
  await assert.rejects(inserts(ok.record),/autorización vigente/);
  await replaceEmail(unit.email);
  await inserts(ok.record);
  const owner=await intake(crypto.randomUUID(),{...base,rut:unit.rut,email:'propuesto@example.org'});
  assert.equal(owner.record.email,unit.email);
  const before=await snapshot();
  await intake(crypto.randomUUID(),{...base,kind:'contact',email:'nuevo@example.org'});
  assert.deepEqual(await snapshot(),before);
  const access=await db.query("select has_function_privilege('anon','public.aranpro_request_intake(uuid,text,jsonb)','execute') allowed");
  assert.equal(access.rows[0].allowed,false);
  const cutover = await sql('202612030002_certificate_request_cutover.sql');
  await db.exec(cutover);
  await db.exec(cutover);
  const legacy=(await db.query("select public.aranpro_resident_submit('test','u-test','17','17','request_certificate','{}') result")).rows[0].result;
  assert.equal(legacy.ok,false);
  const originalFetch=globalThis.fetch;
  const mails=new Map();
  const endpoint='https://portaladministracion.aranpro.cl/api/certificate-request';
  try {
    let failDelivery=true;
    globalThis.fetch=async(url,init)=>{
      const body=JSON.parse(init.body);
      if (url==='https://api.resend.com/emails') {
        if(failDelivery && body.to[0]===unit.email) return new Response(null,{status:503});
        mails.set(init.headers['Idempotency-Key'],body);
        return Response.json({id:'test'});
      }
      const name=url.split('/').pop();
      const procedures={
        aranpro_staff_login:['p_rut','p_password'],
        aranpro_resident_portal_sync:['p_rut_or_unit','p_password','p_community_slug'],
        aranpro_request_intake:['p_id','p_digest','p_form'],aranpro_request_decide:['p_id','p_digest','p_delivery','p_enroll']
      };
      const fields=procedures[name];
      assert.ok(fields);
      const sqlArgs=fields.map((_,i)=>'$'+(i+1)).join(',');
      const result=await db.query('select public.'+name+'('+sqlArgs+') as value',fields.map(f=>body[f]));
      return Response.json(result.rows[0].value);
    };
    const post=body=>onRequestPost({env:{SUPABASE_SERVICE_ROLE_KEY:'fake-test-key',CERTIFICATE_RESEND_API_KEY:'test',CERTIFICATE_ADMIN_EMAIL:'admin@example.org'},
      request:new Request(endpoint,{method:'POST',headers:{Origin:new URL(endpoint).origin,'Content-Type':'application/json'},body:JSON.stringify(body)})});
    const attempt={action:'create',id:crypto.randomUUID(),session:{rutOrUnit:'17',password:'17'},
      form:{...base,unitId:unit.id,rut:unit.rut,email:'alternate@example.org',requestEnrollment:false}};
    assert.equal((await post({...attempt,session:{...attempt.session,password:'wrong'}})).status,403);
    assert.equal((await post(attempt)).status,502);
    failDelivery=false;
    const sent=await post(attempt);
    assert.equal(sent.status,200,await sent.text());
    assert.equal(mails.size,2);
    const ownerMessage=mails.get(attempt.id+'-owner');
    assert.deepEqual(ownerMessage.to,[unit.email]);
    const token=ownerMessage.text.match(/#([a-f0-9]{64})/)[1];
    assert.ok(!mails.get(attempt.id+'-admin').text.includes(token));
    const decision={action:'decide',id:attempt.id,token,delivery:false,enroll:false};
    assert.equal((await post(decision)).status,200);
    assert.equal((await post(decision)).status,400);
    await db.query("insert into aranpro_private.staff_accounts(rut_clean,rut_display,nombre,password_digest,role) values('999999999','99.999.999-9','Administración de prueba',sha256(convert_to('clave-ficticia','UTF8')),'asistente')");
    const assisted = {...attempt,id:crypto.randomUUID(),action:'create-assisted',session:{rutOrUnit:'999999999',password:'clave-ficticia'}};
    assert.equal((await post({...assisted,session:attempt.session})).status,403);
    assert.equal((await post(assisted)).status,403);
    await db.query("update aranpro_private.staff_accounts set role='admin' where rut_clean='999999999'");
    await replaceEmail('otro@example.org, titular@example.org');
    assert.equal((await post(assisted)).status,400);
    await db.query("update aranpro_private.live_workspace set snapshot=jsonb_set(snapshot,'{communities,0,units,0,ownerEmail}',to_jsonb($1::text)) where id='main'",[unit.email]);
    assert.equal((await post(assisted)).status,200);
    const assistedMail=mails.get(assisted.id+'-owner');
    assert.deepEqual(assistedMail.to,[unit.email]);
    assert.match(assistedMail.text,/Trámite iniciado por la administración/);
    const registration=(await db.query("select payload,decided_at from aranpro_private.certificate_requests where id=$1",[assisted.id])).rows[0];
    assert.equal(registration.payload.assistedBy.name,'Administración de prueba');
    assert.equal(registration.decided_at,null);
    assert.equal((await snapshot()).communities[0].units[0].email,'otro@example.org, titular@example.org');
    console.log('OK: envío asistido restringido al administrador, titular elegido de la ficha y aprobación aún pendiente.');
    console.log('OK: formulario → servidor → base; avisos simulados, reintento, rechazo del titular y retiro de la ruta anterior.');
  } finally {globalThis.fetch=originalFetch;}
  console.log('OK: instalación repetible, datos conservados, contactos registrados, autorización separada, rechazo, folio protegido y alta sin cambiar al titular.');
} finally {await db.close();}
