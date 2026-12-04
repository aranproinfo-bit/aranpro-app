import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const migration=name=>readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8');
try {
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql as 'select null::uuid';`);
  for(const name of ['202611260001_documents.sql','202611260002_online_sync_and_notifications.sql','202612040001_unit_debt_evidence.sql']) await db.exec(await migration(name));
  await db.exec(await migration('202612040001_unit_debt_evidence.sql'));
  await db.exec("insert into aranpro_private.staff_accounts(rut_clean,rut_display,nombre,password_digest,role) values ('111111111','11.111.111-1','Admin prueba',sha256(convert_to('fixture','UTF8')),'admin')");
  const period={month:12,year:2026};
  const unit={id:'u',previousDebt:22637,currentCharge:22783,paidAmount:0,paid:false};
  const snapshot={communities:[{id:'c',activePeriod:period,units:[unit],paymentReports:[]}]};
  await db.query("insert into aranpro_private.live_workspace(id,revision,snapshot) values('main',1,$1)",[snapshot]);
  const rpc=async(action,data={},unitId='u',password='fixture')=>(await db.query(
    "select public.aranpro_unit_debt_evidence('11.111.111-1',$1,'c',$2,$3,$4) value",[password,unitId,action,data])).rows[0].value;
  const live=async()=>(await db.query("select snapshot from aranpro_private.live_workspace where id='main'")).rows[0].snapshot;
  const base={id:crypto.randomUUID(),historical:false,date:'2026-12-04',kind:'Regularización por conciliación',reason:'Informe de prueba',
    content:Buffer.from('%PDF-1.7\nfixture').toString('base64'),mime:'application/pdf',filename:'ejemplo.pdf',before:{previousDebt:22637},
    changes:{previousDebt:0},baseRevision:0,period};
  await assert.rejects(rpc('save',{...base,content:'AA=='}),/PDF/);
  await assert.rejects(rpc('save',{...base,before:{previousDebt:1}}),/saldo/);
  assert.deepEqual(await live(),snapshot);
  await db.exec('set role anon');
  await assert.rejects(db.query('select attachment from aranpro_private.unit_debt_evidence'),/permission denied/);
  await assert.rejects(rpc('list',{},'u','wrong'),/administradora/);
  const saved=await rpc('save',base);
  assert.equal(saved.unit.previousDebt,0);assert.equal(saved.unit.debtAdjustmentRevision,1);
  assert.deepEqual(await rpc('save',base),saved);
  await assert.rejects(rpc('save',{...base,id:crypto.randomUUID()}),/otro equipo/);
  const historical={...base,id:crypto.randomUUID(),before:{},changes:{},historical:true,amount:'22637'};
  await rpc('save',historical);
  const history=await rpc('list');
  assert.equal(history.length,2);assert.equal(history[0].amount,22637);assert.ok(!('content' in history[0]));
  assert.equal((await rpc('download',{id:base.id})).content,base.content);
  await assert.rejects(rpc('download',{id:base.id},'otra'));
  const newDebt={...base,id:crypto.randomUUID(),kind:'Registro de deuda',changes:{previousDebt:2000},before:{previousDebt:0},baseRevision:1};
  await rpc('save',newDebt);
  await rpc('save',{...base,id:crypto.randomUUID(),kind:'Condonación',changes:{previousDebt:1000},before:{previousDebt:2000},baseRevision:2});
  await db.exec('reset role');
  const community=(await live()).communities[0];
  assert.equal(community.units[0].previousDebt,1000);assert.equal(community.units[0].currentCharge,22783);
  assert.deepEqual(community.paymentReports,[]);assert.ok(!JSON.stringify(community).includes('ejemplo.pdf'));
  console.log('OK: conciliación, alta de deuda, condonación, respaldo histórico, descarga privada, conflicto y reintento.');
} finally {await db.close();}
