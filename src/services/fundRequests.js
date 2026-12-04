import { supabase } from './supabase';
import { onlineSyncService } from './onlineSyncService';

export async function fundRequestAction(communityId, action, data = {}) {
  const login = onlineSyncService.getStaffCredentials();
  if (!supabase || !login?.password) throw new Error('Ingresa en línea con tu cuenta de administración.');
  const { data: result, error } = await supabase.rpc('aranpro_funds', {
    p_rut: login.rut, p_password: login.password, p_community: communityId, p_action: action, p_data: data
  });
  if (error) {
    if (error.code === 'PGRST202') throw new Error('Falta activar las solicitudes de fondos en Supabase.');
    if (error.code === '23505') throw new Error('Este comprobante o referencia ya está registrado. Actualiza el listado.');
    if (error.code === 'P0002') throw new Error('El registro aún no está sincronizado. Actualiza y vuelve a intentar.');
    throw new Error(error.message);
  }
  return result;
}
