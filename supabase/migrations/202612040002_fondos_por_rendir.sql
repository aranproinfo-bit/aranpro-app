-- Ejecutar completo en el proyecto de la aplicación.
begin;
create table if not exists aranpro_private.fund_requests (
  id uuid primary key, community_id text not null, folio bigint generated always as identity unique,
  detail jsonb not null, stage text not null default 'solicitada',
  decision jsonb, delivery jsonb, settlement jsonb, signed_pdf bytea,
  revision integer not null default 1
);
create index if not exists fund_requests_by_community on aranpro_private.fund_requests(community_id,folio);
create unique index if not exists fund_delivery_reference on aranpro_private.fund_requests
  (community_id,lower(trim(delivery->>'reference')),lower(trim(delivery->>'bank')), (delivery->>'method')) where delivery is not null;
create table if not exists aranpro_private.fund_expenses (
  community_id text not null, expense_id text not null, request_id uuid not null references aranpro_private.fund_requests(id),
  detail jsonb not null, primary key (community_id,expense_id)
);
alter table aranpro_private.fund_requests enable row level security;
alter table aranpro_private.fund_expenses enable row level security;
revoke all on aranpro_private.fund_requests,aranpro_private.fund_expenses from public, anon, authenticated;

-- El cierre mensual antepone hexp- al identificador del gasto.
create or replace function aranpro_private.fund_expense_rows(comm jsonb)
returns setof jsonb language sql immutable set search_path='' as $$
 select e from jsonb_array_elements(coalesce(comm->'expenses','[]')) e
 union all select e from jsonb_array_elements(coalesce(comm->'historicalExpenses','[]')) e
$$;
create or replace function aranpro_private.fund_proof(exp jsonb) returns text language sql immutable set search_path='' as $$
 select encode(sha256(convert_to(coalesce(exp->>'receiptUrl',''),'UTF8')),'hex')
$$;
create or replace function aranpro_private.matches_fund_expense(comm jsonb,entry jsonb) returns boolean language sql immutable set search_path='' as $$
 select exists(select 1 from aranpro_private.fund_expense_rows(comm) e where regexp_replace(e->>'id','^hexp-','')=entry->>'id'
   and e->>'status'='pagado' and (e->>'amount')::numeric=(entry->>'amount')::numeric and e->>'provider'=entry->>'provider'
   and e->>'date'=entry->>'date' and e->>'documentNumber'=entry->>'documentNumber' and aranpro_private.fund_proof(e)=entry->>'proof')
$$;

create or replace function public.aranpro_funds(p_rut text,p_password text,p_community text,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare staff aranpro_private.staff_accounts; c jsonb; r aranpro_private.fund_requests; rid uuid;
  item jsonb; items jsonb; n bigint; total bigint; spent bigint; eligible jsonb; linked text; pdf bytea; info jsonb;
begin
 select * into staff from aranpro_private.staff_accounts where activo and role in ('admin','superadmin')
   and (rut_clean=aranpro_private.clean_rut(p_rut) or (lower(trim(p_rut))='admin' and role='superadmin'))
   and nullif(trim(p_password),'') is not null and password_digest=sha256(convert_to(trim(p_password),'UTF8'));
 if not found then raise exception 'Ingresa con una cuenta administradora activa.'; end if;
 if p_action='link' then perform 1 from aranpro_private.live_workspace where id='main' for update; end if;
 select value into strict c from aranpro_private.live_workspace w,jsonb_array_elements(w.snapshot->'communities')
   where w.id='main' and value->>'id'=p_community;
 if p_action='movements' then
   return (select coalesce(jsonb_agg(row),'[]') from (
    select jsonb_build_object('folio','SF-'||folio,'kind','Entrega','reference',delivery->>'reference','amount',delivery->'amount') row
    from aranpro_private.fund_requests where community_id=p_community and delivery is not null
    union all select jsonb_build_object('folio','SF-'||folio,'kind','Devolución','reference',settlement->>'returnRef','amount',settlement->'returned')
    from aranpro_private.fund_requests where community_id=p_community and (settlement->>'returned')::bigint>0
   ) movements);
 end if;
 if p_action='list' then
   return (select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'folio','SF-'||f.folio,'detail',f.detail,'stage',f.stage,
     'revision',f.revision,'decision',f.decision,'delivery',f.delivery,'settlement',f.settlement,'signed',f.signed_pdf is not null,
     'expenses',(select coalesce(jsonb_agg((l.detail-'proof'-'receipt')||jsonb_build_object('matches',aranpro_private.matches_fund_expense(c,l.detail)) order by l.detail->>'date',l.expense_id),'[]') from aranpro_private.fund_expenses l where l.request_id=f.id)
   ) order by f.folio desc),'[]') from aranpro_private.fund_requests f where f.community_id=p_community);
 end if;
 rid:=(p_data->>'id')::uuid;
 if p_action='create' then
   items:=p_data->'items';
   if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 100 or
     nullif(trim(p_data->>'purpose'),'') is null or nullif(trim(p_data->>'responsible'),'') is null or (p_data->>'date')::date is null then
     raise exception 'Completa fecha, responsable, motivo y partidas.'; end if;
   for item in select value from jsonb_array_elements(items) loop
     if nullif(trim(item->>'concept'),'') is null or coalesce(item->>'amount','') !~ '^[1-9][0-9]{0,11}$' then raise exception 'Cada partida requiere un concepto y un monto positivo en pesos.'; end if;
   end loop;
   insert into aranpro_private.fund_requests(id,community_id,detail) values(rid,p_community,jsonb_build_object(
     'date',p_data->>'date','purpose',p_data->>'purpose','responsible',p_data->>'responsible',
     'salutation',coalesce(p_data->>'salutation',''),'argument',coalesce(p_data->>'argument',''),
     'conditions',coalesce(p_data->>'conditions',''),'proposedAmount',nullif(p_data->>'proposedAmount','')::bigint,
     'proposedCheque',coalesce(p_data->>'proposedCheque',''),'proposedDate',coalesce(p_data->>'proposedDate',''),
     'proposedNote',coalesce(p_data->>'proposedNote',''),'items',items,'actor',staff.nombre));
   return to_jsonb(rid);
 end if;
 select * into strict r from aranpro_private.fund_requests where id=rid and community_id=p_community for update;
 if p_action='proof' then select detail->'receipt' into strict info from aranpro_private.fund_expenses where request_id=rid and expense_id=p_data->>'expenseId'; return info; end if;
 if p_action='download' then return to_jsonb(encode(r.signed_pdf,'base64')); end if;
 if r.revision is distinct from (p_data->>'revision')::int then raise exception 'La solicitud cambió. Actualiza el listado.'; end if;
 if p_action='delete' and r.stage='solicitada' then
   delete from aranpro_private.fund_requests where id=rid;
   return to_jsonb(''::text);
 end if;
 info:=jsonb_build_object('actor',staff.nombre,'recordedAt',now());
 if p_action='update' and r.stage='solicitada' then
   items:=p_data->'items';
   if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 100 or
     nullif(trim(p_data->>'purpose'),'') is null or nullif(trim(p_data->>'responsible'),'') is null or (p_data->>'date')::date is null then
     raise exception 'Completa fecha, responsable, motivo y partidas.'; end if;
   for item in select value from jsonb_array_elements(items) loop
     if nullif(trim(item->>'concept'),'') is null or coalesce(item->>'amount','') !~ '^[1-9][0-9]{0,11}$' then raise exception 'Cada partida requiere un concepto y un monto positivo en pesos.'; end if;
   end loop;
   update aranpro_private.fund_requests set detail=jsonb_build_object(
     'date',p_data->>'date','purpose',p_data->>'purpose','responsible',p_data->>'responsible',
     'salutation',coalesce(p_data->>'salutation',''),'argument',coalesce(p_data->>'argument',''),
     'conditions',coalesce(p_data->>'conditions',''),'proposedAmount',nullif(p_data->>'proposedAmount','')::bigint,
     'proposedCheque',coalesce(p_data->>'proposedCheque',''),'proposedDate',coalesce(p_data->>'proposedDate',''),
     'proposedNote',coalesce(p_data->>'proposedNote',''),'items',items,'actor',staff.nombre) where id=rid;
 elsif p_action='decide' and r.stage='solicitada' then
   if p_data->>'decision' not in ('aprobada','modificada','rechazada') or p_data->>'decision' is null or
      nullif(trim(p_data->>'members'),'') is null or (p_data->>'date')::date < (r.detail->>'date')::date or (p_data->>'date')::date is null then raise exception 'Revisa la resolución, su fecha y quién autorizó.'; end if;
   select sum((value->>'amount')::bigint) into total from jsonb_array_elements(r.detail->'items');
   n:=case p_data->>'decision' when 'rechazada' then 0 when 'aprobada' then total else (p_data->>'amount')::bigint end;
   if p_data->>'decision'='modificada' and (n is null or n<=0 or nullif(trim(p_data->>'note'),'') is null) then raise exception 'Indica monto y modificaciones aprobadas.'; end if;
   if nullif(p_data->>'pdf','') is not null then
     if length(p_data->>'pdf')>6990508 then raise exception 'El PDF máximo es de 5 MB.'; end if;
     pdf:=decode(p_data->>'pdf','base64');
     if octet_length(pdf)>5242880 or substring(pdf from 1 for 5)<>decode('255044462d','hex') then raise exception 'PDF de autorización inválido.'; end if;
   end if;
   update aranpro_private.fund_requests set stage=case when n=0 then 'rechazada' else 'autorizada' end,
     signed_pdf=pdf, decision=info||jsonb_build_object('date',p_data->>'date','outcome',p_data->>'decision','amount',n,'members',p_data->>'members','note',p_data->>'note') where id=rid;
 elsif p_action='deliver' and r.stage='autorizada' then
   n:=(p_data->>'amount')::bigint;
   if n is null or n<=0 or n>(r.decision->>'amount')::bigint or nullif(trim(p_data->>'reference'),'') is null or nullif(trim(p_data->>'bank'),'') is null or
      (p_data->>'method') not in ('Cheque','Transferencia') or p_data->>'method' is null or (p_data->>'date')::date is null or
      (p_data->>'date')::date < (r.decision->>'date')::date then raise exception 'Revisa fecha, banco, referencia y monto entregado.'; end if;
   update aranpro_private.fund_requests set stage='por rendir',delivery=info||jsonb_build_object('date',p_data->>'date','reference',trim(p_data->>'reference'),
     'method',p_data->>'method','bank',trim(p_data->>'bank'),'amount',n) where id=rid;
 elsif p_action='link' and r.stage='por rendir' then
   linked:=regexp_replace(p_data->>'expenseId','^hexp-','');
   select e into strict eligible from aranpro_private.fund_expense_rows(c) e where regexp_replace(e->>'id','^hexp-','')=linked;
   if eligible->>'status' is distinct from 'pagado' or nullif(trim(eligible->>'receiptUrl'),'') is null or
      nullif(trim(eligible->>'documentNumber'),'') is null or nullif(trim(eligible->>'provider'),'') is null or
      coalesce(eligible->>'amount','') !~ '^[1-9][0-9]{0,11}$' then raise exception 'Selecciona un gasto pagado con proveedor, número y respaldo.'; end if;
   if not exists(select 1 from jsonb_array_elements(r.detail->'items') where value->>'concept'=p_data->>'concept') then raise exception 'Selecciona una partida solicitada.'; end if;
   select coalesce(sum((detail->>'amount')::bigint),0) into spent from aranpro_private.fund_expenses where request_id=rid;
   if spent+(eligible->>'amount')::bigint>(r.delivery->>'amount')::bigint then raise exception 'El gasto supera el saldo por rendir.'; end if;
   insert into aranpro_private.fund_expenses values(p_community,linked,rid,info||jsonb_build_object('id',linked,'concept',p_data->>'concept',
     'amount',eligible->'amount','description',eligible->>'description','documentNumber',eligible->>'documentNumber','date',eligible->>'date',
     'provider',eligible->>'provider','receipt',jsonb_build_object('url',eligible->>'receiptUrl','name',eligible->>'fileName'),'proof',aranpro_private.fund_proof(eligible)));
 elsif p_action='unlink' and r.stage='por rendir' then
   delete from aranpro_private.fund_expenses where request_id=rid and expense_id=p_data->>'expenseId';
   if not found then raise exception 'El gasto no está vinculado.'; end if;
 elsif p_action='close' and r.stage='por rendir' then
   select coalesce(sum((detail->>'amount')::bigint),0) into spent from aranpro_private.fund_expenses where request_id=rid;
   if exists(select 1 from aranpro_private.fund_expenses where request_id=rid and not aranpro_private.matches_fund_expense(c,detail)) then raise exception 'Un comprobante cambió en la nómina. Revisa la rendición antes de cerrar.'; end if;
   n:=(r.delivery->>'amount')::bigint-spent;
   if (p_data->>'returned')::bigint is distinct from n or (n>0 and nullif(trim(p_data->>'returnRef'),'') is null) or
      nullif(trim(p_data->>'statement'),'') is null or (p_data->>'date')::date is null or (p_data->>'date')::date<(r.delivery->>'date')::date then
     raise exception 'Coteja la cartola y registra la devolución exacta del saldo antes del cierre.'; end if;
   update aranpro_private.fund_requests set stage='rendida',settlement=info||jsonb_build_object('date',p_data->>'date','returned',n,'returnRef',p_data->>'returnRef','statement',p_data->>'statement') where id=rid;
 else raise exception 'Esta operación no corresponde al estado actual de la solicitud.';
 end if;
 update aranpro_private.fund_requests set revision=revision+1 where id=rid;
 return to_jsonb(rid);
end $$;
revoke all on function public.aranpro_funds(text,text,text,text,jsonb) from public;
grant execute on function public.aranpro_funds(text,text,text,text,jsonb) to anon,authenticated;
notify pgrst,'reload schema';
commit;
select 'Solicitudes y rendiciones de fondos habilitadas' as resultado;
