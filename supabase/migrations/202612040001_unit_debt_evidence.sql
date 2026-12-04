-- Ejecutar completo en el Editor SQL de aranpro-condominios.
begin;
create table if not exists aranpro_private.unit_debt_evidence (
  id uuid primary key, community_id text not null, unit_id text not null, period jsonb,
  created_at timestamptz not null default now(), actor_id uuid not null, actor_name text not null,
  effective_date date not null, kind text not null, reason text not null, retrospective boolean not null,
  previous_values jsonb not null, new_values jsonb not null, reported_amount bigint,
  filename text not null, mime text not null, attachment bytea not null, request_hash bytea not null,
  adjustment_revision bigint
);
alter table aranpro_private.unit_debt_evidence enable row level security;
revoke all on aranpro_private.unit_debt_evidence from public,anon,authenticated;
create index if not exists unit_debt_evidence_history on aranpro_private.unit_debt_evidence(community_id,unit_id,created_at desc);

create or replace function public.aranpro_unit_debt_evidence(
  p_rut text,p_password text,p_community text,p_unit text,p_action text,p_data jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  staff aranpro_private.staff_accounts; ws aranpro_private.live_workspace; item aranpro_private.unit_debt_evidence;
  comm jsonb; unit jsonb; ci integer; ui integer; content bytea; request_id uuid; fingerprint bytea;
  changes jsonb; old_values jsonb:='{}'; field text; is_history boolean; next_rev bigint; result jsonb;
  patch jsonb:=coalesce(p_data->'patch','{}'); due numeric; installment numeric:=0; agreement jsonb;
begin
  select * into staff from aranpro_private.staff_accounts where activo and role in ('admin','superadmin')
    and (rut_clean=aranpro_private.clean_rut(p_rut) or (lower(trim(p_rut))='admin' and role='superadmin'))
    and nullif(trim(p_password),'') is not null and password_digest=sha256(convert_to(trim(p_password),'UTF8'));
  if not found then raise exception 'Ingresa con una cuenta administradora activa.'; end if;
  if p_action='list' then
    select coalesce(jsonb_agg(jsonb_build_object('id',id,'date',effective_date,'recordedAt',created_at,'kind',kind,'reason',reason,
      'actor',actor_name,'historical',retrospective,'before',previous_values,'after',new_values,'amount',reported_amount,'filename',filename)
      order by created_at desc),'[]'::jsonb) into result from aranpro_private.unit_debt_evidence where community_id=p_community and unit_id=p_unit;
    return result;
  end if;
  request_id:=(p_data->>'id')::uuid;
  if p_action='download' then
    select * into strict item from aranpro_private.unit_debt_evidence where community_id=p_community and unit_id=p_unit and id=request_id;
    return jsonb_build_object('filename',item.filename,'mime',item.mime,'content',encode(item.attachment,'base64'));
  end if;
  if p_action is distinct from 'save' then raise exception 'Acción desconocida'; end if;
  if request_id is null or jsonb_typeof(p_data->'changes') is distinct from 'object' or
    jsonb_typeof(p_data->'historical') is distinct from 'boolean' or nullif(trim(p_data->>'reason'),'') is null or length(p_data->>'reason')>2500
    or coalesce(p_data->>'kind','') not in ('Condonación','Registro de deuda','Regularización por conciliación','Corrección de cobro')
    or nullif(trim(p_data->>'filename'),'') is null or length(p_data->>'filename')>255
    or coalesce(length(p_data->>'content'),0) not between 1 and 6990508 then raise exception 'Revisa el motivo, el tipo de ajuste y el adjunto (máximo 5 MB).'; end if;
  content:=decode(p_data->>'content','base64');
  if octet_length(content)>5242880 or not (case p_data->>'mime'
    when 'application/pdf' then substring(content from 1 for 5)=decode('255044462d','hex')
    when 'image/png' then substring(content from 1 for 8)=decode('89504e470d0a1a0a','hex')
    when 'image/jpeg' then substring(content from 1 for 3)=decode('ffd8ff','hex') else false end)
    then raise exception 'Adjunta un PDF, JPG o PNG válido de hasta 5 MB.'; end if;
  changes:=p_data->'changes'; is_history:=(p_data->>'historical')::boolean;
  if nullif(p_data->>'amount','') is not null and (p_data->>'amount') !~ '^[0-9]{1,13}$' then raise exception 'Monto documentado inválido.'; end if;
  if jsonb_typeof(patch) is distinct from 'object' or (is_history and patch<>'{}') or is_history <> (changes='{}'::jsonb) or (not is_history and not (changes ?| array['previousDebt','extraCharge','currentCharge','creditBalance'])) then
    raise exception 'El respaldo histórico conserva el saldo. Un ajuste nuevo debe cambiar un monto de deuda.'; end if;
  fingerprint:=sha256(convert_to(p_data::text,'UTF8'));
  select * into strict ws from aranpro_private.live_workspace where id='main' for update;
  select x,(i-1)::int into strict comm,ci from jsonb_array_elements(ws.snapshot->'communities') with ordinality a(x,i) where x->>'id'=p_community;
  select x,(i-1)::int into strict unit,ui from jsonb_array_elements(comm->'units') with ordinality a(x,i) where x->>'id'=p_unit;
  select * into item from aranpro_private.unit_debt_evidence where id=request_id;
  if found then
    if item.community_id<>p_community or item.unit_id<>p_unit or item.actor_id<>staff.id or item.request_hash<>fingerprint then raise exception 'La referencia ya fue utilizada.'; end if;
    select jsonb_object_agg(k,v) into result from jsonb_each(unit) e(k,v) where patch ? k or changes ? k or k in ('paid','debtAdjustmentRevision');
    return jsonb_build_object('id',request_id,'unit',case when not is_history then result end);
  end if;
  if not is_history then
    if comm->'activePeriod' is distinct from nullif(p_data->'period','null'::jsonb) or
      coalesce((unit->>'debtAdjustmentRevision')::bigint,0) is distinct from (p_data->>'baseRevision')::bigint then
      raise exception 'El período o el saldo cambió en otro equipo. Cierra la ficha y vuelve a abrirla.'; end if;
    for field in select jsonb_object_keys(changes) loop
      if field not in ('previousDebt','currentCharge','extraCharge','creditBalance') or jsonb_typeof(changes->field)<>'number'
        or (changes->>field) !~ '^[0-9]{1,13}$' then raise exception 'Monto inválido.'; end if;
      if coalesce(nullif(unit->>field,'')::numeric,0) is distinct from (p_data->'before'->>field)::numeric then raise exception 'El saldo fue modificado. Vuelve a abrir la ficha.'; end if;
      old_values:=old_values||jsonb_build_object(field,coalesce(nullif(unit->>field,'')::numeric,0));
    end loop;
    for field in select jsonb_object_keys(patch) loop
      if field not in ('tower','number','owner','rut','phone','email','ownerEmail','ownerEmailAlternatives','parkingNumber','storageNumber',
        'vehicles','pets','notesHistory','password','sharePercentage','extraChargeDescription','paidAmount','payerSameAsOwner','additionalUsers',
        'repactacion','isCommittee','committeeRole') or coalesce(unit->field,'null'::jsonb) is distinct from p_data->'expected'->field then
        raise exception 'La ficha cambió en otro equipo. Vuelve a abrirla.'; end if;
    end loop;
    next_rev:=coalesce((unit->>'debtAdjustmentRevision')::bigint,0)+1;
    unit:=unit||patch||changes;
    agreement:=unit->'repactacion';
    if coalesce((agreement->>'active')::boolean,false) then
      installment:=least(coalesce((agreement->>'installmentAmount')::numeric,0),greatest(0,coalesce((agreement->>'totalHistoricalDebt')::numeric,0)
        -coalesce((agreement->>'paidInstallments')::numeric,0)*coalesce((agreement->>'installmentAmount')::numeric,0)));
    end if;
    due:=coalesce((unit->>'currentCharge')::numeric,0)+coalesce((unit->>'extraCharge')::numeric,0)+coalesce((unit->>'previousDebt')::numeric,0)
      +installment-coalesce((unit->>'creditBalance')::numeric,0);
    unit:=unit||jsonb_build_object('paid',coalesce((unit->>'paidAmount')::numeric,0)>=greatest(0,due),'debtAdjustmentRevision',next_rev);
    update aranpro_private.live_workspace set snapshot=jsonb_set(snapshot,array['communities',ci::text,'units',ui::text],
      unit),revision=revision+1,updated_at=clock_timestamp() where id='main';
  end if;
  insert into aranpro_private.unit_debt_evidence(id,community_id,unit_id,period,actor_id,actor_name,effective_date,kind,reason,
    retrospective,previous_values,new_values,reported_amount,filename,mime,attachment,request_hash,adjustment_revision)
    values(request_id,p_community,p_unit,comm->'activePeriod',staff.id,staff.nombre,(p_data->>'date')::date,p_data->>'kind',trim(p_data->>'reason'),
      is_history,old_values,changes,nullif(p_data->>'amount','')::bigint,p_data->>'filename',p_data->>'mime',content,fingerprint,next_rev);
  select jsonb_object_agg(k,v) into result from jsonb_each(unit) e(k,v) where patch ? k or changes ? k or k in ('paid','debtAdjustmentRevision');
  return jsonb_build_object('id',request_id,'unit',case when not is_history then result end);
end $$;
revoke all on function public.aranpro_unit_debt_evidence(text,text,text,text,text,jsonb) from public;
grant execute on function public.aranpro_unit_debt_evidence(text,text,text,text,text,jsonb) to anon,authenticated;
notify pgrst,'reload schema';
commit;
select 'Expediente de ajustes de deuda habilitado' as resultado;
