-- Paso 1. Ejecutar completo en el Editor SQL del proyecto aranpro-condominios.
-- Instala la base del flujo nuevo. El formulario actual continúa usando su ruta existente.
begin;

create table if not exists aranpro_private.certificate_requests (
  id uuid primary key, community_id text not null, unit_id text not null,
  owner_email text not null, token_digest text not null, payload jsonb not null,
  record jsonb not null, created_at timestamptz not null default now(),
  decided_at timestamptz, authorize_delivery boolean, authorize_residency boolean
);
alter table aranpro_private.certificate_requests enable row level security;
revoke all on aranpro_private.certificate_requests from public, anon, authenticated;
create index if not exists certificate_requests_unit_time on aranpro_private.certificate_requests(community_id,unit_id,created_at);

create or replace function public.aranpro_request_intake(p_id uuid, p_digest text, p_form jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  w aranpro_private.live_workspace; r aranpro_private.certificate_requests; c jsonb; u jsonb; person jsonb;
  known boolean; owner_mail text; subject_name text; subject_rut text; doc jsonb; request_mail text;
begin
  if p_id is null or coalesce(p_digest,'') !~ '^[0-9a-f]{64}$' or jsonb_typeof(p_form) is distinct from 'object'
    or octet_length(p_form::text)>12000 or coalesce(p_form->>'kind','') not in ('contact','certificate')
    or nullif(trim(p_form->>'name'),'') is null or coalesce(aranpro_private.clean_rut(p_form->>'rut'),'') !~ '^[0-9]{6,8}[0-9Kk]$'
    or (p_form->>'kind'='certificate' and nullif(trim(p_form->>'type'),'') is null)
    or ((nullif(trim(p_form->>'beneficiaryName'),'') is null) <> (nullif(trim(p_form->>'beneficiaryRut'),'') is null))
  then raise exception 'Datos de solicitud incompletos'; end if;
  select * into strict w from aranpro_private.live_workspace where id='main' for update;
  select x into strict c from jsonb_array_elements(w.snapshot->'communities') x where x->>'id'=p_form->>'communityId';
  select x into strict u from jsonb_array_elements(c->'units') x where x->>'number'=p_form->>'unitNumber'
    and (nullif(p_form->>'unitId','') is null or x->>'id'=p_form->>'unitId');
  owner_mail:=lower(trim(coalesce(nullif(u->>'ownerEmail',''),u->>'email','')));
  select * into r from aranpro_private.certificate_requests where id=p_id;
  if found then
    if r.payload<>p_form or r.token_digest<>p_digest or r.owner_email<>owner_mail or r.decided_at is not null or r.created_at < now()-interval '48 hours' then
      raise exception 'Solicitud anterior cerrada o modificada';
    end if;
    doc:=r.record;
  else
    if (select count(*) from aranpro_private.certificate_requests where community_id=c->>'id' and unit_id=u->>'id' and created_at>now()-interval '1 hour')>=6 then
      raise exception 'Límite temporal de solicitudes';
    end if;
    if aranpro_private.clean_rut(p_form->>'rut')=aranpro_private.clean_rut(u->>'rut') then
      person:=jsonb_build_object('name',coalesce(nullif(u->>'owner',''),u->>'ownerName'),'email',owner_mail,'phone',u->>'phone');
    else
      select x into person from jsonb_array_elements(coalesce(u->'additionalUsers','[]')) x
        where aranpro_private.clean_rut(x->>'rut')=aranpro_private.clean_rut(p_form->>'rut') limit 1;
    end if;
    known:=person is not null;
    if not known and p_form->>'kind'='certificate' and not coalesce((p_form->>'requestEnrollment')::boolean,false) then
      raise exception 'Se requiere solicitar el alta del residente';
    end if;
    request_mail:=coalesce(nullif(person->>'email',''),p_form->>'email');
    if p_form->>'kind'='certificate' and coalesce(request_mail,'') !~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+[.][^[:space:]@,;<>]+$'
      then raise exception 'Falta un correo válido para la entrega'; end if;
    subject_name:=coalesce(nullif(p_form->>'beneficiaryName',''),nullif(person->>'name',''),p_form->>'name');
    subject_rut:=coalesce(nullif(p_form->>'beneficiaryRut',''),p_form->>'rut');
    doc:=jsonb_build_object('id',p_id,'communityId',c->>'id','communityName',c->>'name','unitId',u->>'id','unitNumber',u->>'number',
      'applicantName',subject_name,'rut',subject_rut,'email',request_mail,'phone',coalesce(person->>'phone',p_form->>'phone'),
      'requesterName',coalesce(nullif(person->>'name',''),p_form->>'name'),'requesterRut',p_form->>'rut',
      'requiresEnrollment',not known,'ownerApproval','pending','type',p_form->>'type','purpose',p_form->>'purpose',
      'date',to_char(now() at time zone 'America/Santiago','YYYY-MM-DD'),'status','PENDIENTE TITULAR',
      'folio','CERT-'||extract(year from now())::int||'-'||replace(p_id::text,'-',''),
      'verificationCode',replace(gen_random_uuid()::text,'-',''));
    insert into aranpro_private.certificate_requests(id,community_id,unit_id,owner_email,token_digest,payload,record)
      values(p_id,c->>'id',u->>'id',owner_mail,p_digest,p_form,doc);
    if p_form->>'kind'='certificate' then
      update aranpro_private.live_workspace set snapshot=jsonb_set(snapshot,'{certificates}',jsonb_build_array(doc)||coalesce(snapshot->'certificates','[]')),
        revision=revision+1,updated_at=now() where id='main';
    end if;
    insert into aranpro_private.notifications(target_role,community_id,unit_id,unit_number,category,title,message,meta)
      values('admin',c->>'id',u->>'id',u->>'number','certificado',
        case when p_form->>'kind'='contact' then 'Solicitud de cambio de contacto' else 'Certificado pendiente de autorización' end,
        case when p_form->>'kind'='contact' then concat('Verificar identidad antes de actualizar la nómina. ',p_form->>'name',' · ',p_form->>'rut',' · ',p_form->>'email',' · ',p_form->>'phone')
        else concat(doc->>'requesterName',' solicita ',doc->>'type',' para ',subject_name) end,jsonb_build_object('requestId',p_id));
  end if;
  return jsonb_build_object('ownerEmail',owner_mail,'record',doc,'adminEmail',w.snapshot#>>'{companySettings,email}');
end $$;

create or replace function public.aranpro_request_decide(p_id uuid,p_digest text,p_delivery boolean,p_enroll boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  w aranpro_private.live_workspace; r aranpro_private.certificate_requests; c jsonb; u jsonb; accepted boolean; docs jsonb; comms jsonb;
begin
  if p_delivery is null or p_enroll is null then raise exception 'Indica ambas decisiones'; end if;
  select * into strict w from aranpro_private.live_workspace where id='main' for update;
  select * into strict r from aranpro_private.certificate_requests where id=p_id and token_digest=p_digest
    and created_at>now()-interval '48 hours' and payload->>'kind'='certificate' for update;
  select x into strict c from jsonb_array_elements(w.snapshot->'communities') x where x->>'id'=r.community_id;
  select x into strict u from jsonb_array_elements(c->'units') x where x->>'id'=r.unit_id;
  if r.owner_email='' or lower(trim(coalesce(nullif(u->>'ownerEmail',''),u->>'email','')))<>r.owner_email then raise exception 'Contacto del titular modificado'; end if;
  if r.decided_at is not null then raise exception 'Esta solicitud ya fue respondida'; end if;
  if not exists(select 1 from jsonb_array_elements(w.snapshot->'certificates') x where x->>'id'=p_id::text) then raise exception 'Solicitud retirada'; end if;
  accepted:=p_delivery and (not (r.record->>'requiresEnrollment')::boolean or p_enroll);
  update aranpro_private.certificate_requests set decided_at=now(),authorize_delivery=p_delivery,authorize_residency=p_enroll where id=p_id;
  if p_enroll and (r.record->>'requiresEnrollment')::boolean
    and aranpro_private.clean_rut(u->>'rut') is distinct from aranpro_private.clean_rut(r.record->>'requesterRut')
    and not exists(select 1 from jsonb_array_elements(coalesce(u->'additionalUsers','[]')) x
    where aranpro_private.clean_rut(x->>'rut')=aranpro_private.clean_rut(r.record->>'requesterRut')) then
    u:=jsonb_set(u,'{additionalUsers}',coalesce(u->'additionalUsers','[]')||jsonb_build_array(jsonb_build_object(
      'id',gen_random_uuid(),'name',r.record->>'requesterName','rut',r.record->>'requesterRut','email',r.record->>'email','phone',r.record->>'phone','role','Residente')));
    c:=jsonb_set(c,'{units}',(select jsonb_agg(case when x->>'id'=r.unit_id then u else x end order by i) from jsonb_array_elements(c->'units') with ordinality t(x,i)));
  end if;
  select jsonb_agg(case when x->>'id'=r.community_id then c else x end order by i) into comms from jsonb_array_elements(w.snapshot->'communities') with ordinality t(x,i);
  select jsonb_agg(case when x->>'id'=p_id::text then x||jsonb_build_object('ownerApproval',case when accepted then 'approved' else 'denied' end,
    'status',case when accepted then 'SOLICITADO' else 'RECHAZADO TITULAR' end) else x end order by i) into docs from jsonb_array_elements(w.snapshot->'certificates') with ordinality t(x,i);
  update aranpro_private.live_workspace set snapshot=jsonb_set(jsonb_set(snapshot,'{communities}',comms),'{certificates}',docs),revision=revision+1,updated_at=now() where id='main';
  insert into aranpro_private.notifications(target_role,community_id,unit_id,unit_number,category,title,message)
    values('admin',r.community_id,r.unit_id,u->>'number','certificado','Respuesta del titular',case when accepted then 'Autorizado para revisión de la administración.' else 'Entrega no autorizada.' end);
  return jsonb_build_object('ok',true);
end $$;

-- La decisión privada también se exige al registrar el PDF, aunque otra sesión tenga una copia antigua.
create or replace function aranpro_private.check_request_issue() returns trigger language plpgsql set search_path='' as $$
declare r aranpro_private.certificate_requests;
begin
  select * into r from aranpro_private.certificate_requests where id=(
    case when new.folio ~ '^CERT-[0-9]{4}-[0-9a-f]{32}$' then right(new.folio,32)::uuid end);
  if found and (r.authorize_delivery is not true or ((r.record->>'requiresEnrollment')::boolean and r.authorize_residency is not true)
    or r.payload->>'kind'<>'certificate' or new.folio<>r.record->>'folio' or r.record->>'type' is distinct from new.details->>'type'
    or not exists (select 1 from aranpro_private.live_workspace w
      cross join lateral jsonb_array_elements(w.snapshot->'communities') c
      cross join lateral jsonb_array_elements(c->'units') u
      where w.id='main' and c->>'id'=r.community_id and u->>'id'=r.unit_id
        and r.owner_email<>'' and lower(trim(coalesce(nullif(u->>'ownerEmail',''),u->>'email','')))=r.owner_email)
    or r.record->>'communityName' is distinct from new.details->>'community' or r.record->>'unitNumber' is distinct from new.details->>'unit'
    or r.record->>'applicantName' is distinct from new.details->>'name' or r.record->>'rut' is distinct from new.details->>'rut') then
    raise exception 'La emisión requiere autorización vigente del titular para esta persona y documento';
  end if;
  return new;
end $$;
drop trigger if exists certificate_request_guard on aranpro_private.certificates;
create trigger certificate_request_guard before insert on aranpro_private.certificates for each row execute function aranpro_private.check_request_issue();
revoke all on function public.aranpro_request_intake(uuid,text,jsonb), public.aranpro_request_decide(uuid,text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.aranpro_request_intake(uuid,text,jsonb), public.aranpro_request_decide(uuid,text,boolean,boolean) to service_role;

notify pgrst, 'reload schema';
commit;

select 'Paso 1 instalado' as resultado,
  to_regclass('aranpro_private.certificate_requests') is not null as tabla_creada,
  has_function_privilege('service_role','public.aranpro_request_intake(uuid,text,jsonb)','execute') as servidor_habilitado,
  not has_function_privilege('anon','public.aranpro_request_decide(uuid,text,boolean,boolean)','execute') as decision_protegida;
