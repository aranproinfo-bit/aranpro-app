-- Aplicar al activar el nuevo formulario y sus secretos de servidor en Cloudflare.
begin;
do $$
begin
  if to_regprocedure('public.aranpro_request_decide(uuid,text,boolean,boolean)') is null then
    raise exception 'Instala primero el paso 1 de autorizaciones';
  end if;
  if to_regprocedure('aranpro_private.aranpro_resident_submit(text,text,text,text,text,jsonb)') is null then
    alter function public.aranpro_resident_submit(text,text,text,text,text,jsonb) set schema aranpro_private;
  end if;
  if to_regprocedure('aranpro_private.aranpro_resident_portal_sync(text,text,text)') is null then
    alter function public.aranpro_resident_portal_sync(text,text,text) set schema aranpro_private;
  end if;
end $$;
revoke all on function aranpro_private.aranpro_resident_submit(text,text,text,text,text,jsonb),
  aranpro_private.aranpro_resident_portal_sync(text,text,text) from public,anon,authenticated;

create or replace function public.aranpro_resident_submit(p_community_id text,p_unit_id text,p_rut_or_unit text,
  p_password text,p_action text,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if p_action='request_certificate' then
    return jsonb_build_object('ok',false,'error','Actualiza el portal para solicitar la autorización del titular.');
  end if;
  return aranpro_private.aranpro_resident_submit(p_community_id,p_unit_id,p_rut_or_unit,p_password,p_action,p_payload);
end $$;

create or replace function public.aranpro_resident_portal_sync(p_rut_or_unit text,p_password text,p_community_slug text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  result jsonb; viewer text; owner_rut text; docs jsonb;
begin
  result := aranpro_private.aranpro_resident_portal_sync(p_rut_or_unit,p_password,p_community_slug);
  if result->>'ok' is distinct from 'true' then return result; end if;
  viewer := aranpro_private.clean_rut(result#>>'{user,rut}');
  select aranpro_private.clean_rut(u->>'rut') into owner_rut from jsonb_array_elements(result#>'{community,units}') u
    where u->>'id'=result#>>'{user,unitId}';
  select coalesce(jsonb_agg(d order by i),'[]'::jsonb) into docs from jsonb_array_elements(result->'certificates') with ordinality t(d,i)
    where not (d ? 'ownerApproval') or (d->>'communityId'=result#>>'{user,communityId}' and d->>'unitId'=result#>>'{user,unitId}'
      and viewer<>'' and (viewer=owner_rut or viewer=aranpro_private.clean_rut(d->>'requesterRut')));
  return jsonb_set(result,'{certificates}',docs);
end $$;
revoke all on function public.aranpro_resident_submit(text,text,text,text,text,jsonb),
  public.aranpro_resident_portal_sync(text,text,text) from public;
grant execute on function public.aranpro_resident_submit(text,text,text,text,text,jsonb),
  public.aranpro_resident_portal_sync(text,text,text) to anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
select 'Formulario con autorización activado' as resultado;
