import { certificateRequestTypes } from '../../shared/certificateRequestTypes.js';

const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
const digest = async value => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
const isEmail = value => typeof value === 'string' && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value);
const cleanRut = value => String(value || '').replace(/[^0-9k]/gi,'').toUpperCase();
const reply = (message, status = 200) => Response.json({ message }, { status, headers: { 'Cache-Control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  if (request.headers.get('origin') !== new URL(request.url).origin ||
      !request.headers.get('content-type')?.startsWith('application/json')) return reply('Solicitud inválida.', 403);
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return reply('El servicio de autorizaciones está pendiente de conexión.', 503);
  const root = 'https://ybztfwzryejmnkfgybvw.supabase.co/rest/v1/rpc/';
  async function rpc(name, args) {
    const res = await fetch(root + name, { method: 'POST', headers: {
      apikey: key, ...(key.startsWith('sb_secret_') ? {} : {Authorization: 'Bearer ' + key}), 'Content-Type': 'application/json'
    }, body: JSON.stringify(args) });
    if (!res.ok) throw new Error('rpc');
    return res.json();
  }
  try {
    const raw = await request.text();
    if (raw.length > 12000) return reply('La solicitud supera el tamaño permitido.', 413);
    const { action, id, token, delivery, enroll, form, session } = JSON.parse(raw);
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)) return reply('Solicitud inválida.', 400);
    if (action === 'decide') {
      if (!/^[a-f0-9]{64}$/.test(token) || typeof delivery !== 'boolean' || typeof enroll !== 'boolean') return reply('Respuesta incompleta.', 400);
      await rpc('aranpro_request_decide', { p_id: id, p_digest: await digest(token), p_delivery: delivery, p_enroll: enroll });
      return reply('Tu decisión quedó registrada y la administración recibió el aviso.');
    }
    const assisted = action === 'create-assisted';
    if ((!assisted && action !== 'create') || !['contact','certificate'].includes(form?.kind) || !session?.password || !session.rutOrUnit) return reply('Vuelve a iniciar sesión para continuar.', 401);
    if (!env.CERTIFICATE_RESEND_API_KEY) return reply('El envío de autorizaciones por correo está pendiente de configuración.', 503);
    let community, staff, sessionRut;
    delete form.assistedBy;
    if (assisted) {
      const login = await rpc('aranpro_staff_login', {p_rut:session.rutOrUnit,p_password:session.password});
      if (!login?.ok || !['admin','superadmin'].includes(login.user?.role)) return reply('Se requiere una sesión de administrador activa. Vuelve a ingresar a Administración.',403);
      community = login.snapshot?.communities?.find(c => c.id === form.communityId);
      staff = login.user;
      form.assistedBy = {id:staff.id,name:staff.nombre};
    } else {
      const login = await rpc('aranpro_resident_portal_sync', { p_rut_or_unit: session.rutOrUnit, p_password: session.password, p_community_slug: form.communityId });
      if (!login?.ok || login.user.communityId !== form.communityId || String(login.user.unitNumber) !== String(form.unitNumber) ||
          login.user.unitId !== form.unitId) return reply('Vuelve a ingresar al portal de tu unidad.', 403);
      community = login.community;
      sessionRut = cleanRut(login.user.rut);
    }
    const unit = community?.units?.find(u=>u.id===form.unitId && String(u.number)===String(form.unitNumber));
    const requesterRut = cleanRut(form.rut);
    const isOwner = unit && requesterRut === cleanRut(unit.rut);
    const person = isOwner ? {email:unit.ownerEmail || unit.email} : unit?.additionalUsers?.find(p=>cleanRut(p.rut)===requesterRut);
    if (!unit || !/^[0-9]{6,8}[0-9K]$/.test(requesterRut) ||
      (form.beneficiaryName && !/^[0-9]{6,8}[0-9K]$/.test(cleanRut(form.beneficiaryRut)))) return reply('Revisa la unidad y los RUT ingresados.',400);
    if (form.kind==='contact') {
      if (!person || (!assisted && requesterRut!==sessionRut) || (!form.email && !form.phone) ||
          (form.email && !isEmail(form.email))) return reply('Revisa los datos del contacto propuesto.',400);
    } else {
      if (!certificateRequestTypes.has(form.type)) return reply('Selecciona un certificado disponible.',400);
      if (person && !assisted && requesterRut!==sessionRut) return reply('Ingresa con la cuenta de la persona registrada.',400);
      const ownerContact = (unit.ownerEmail || unit.email || '').trim();
      if ((ownerContact && !isEmail(ownerContact)) || (person && !isEmail((person.email || '').trim()))) return reply('La administración debe confirmar un único correo de autorización en la ficha de la unidad y revisar el correo del solicitante.',400);
      if (!person && (!form.requestEnrollment || !isEmail(form.email))) return reply('Completa el correo y la solicitud de incorporación del residente.',400);
    }
    const hmacKey = await crypto.subtle.importKey('raw', encoder.encode(key), { name:'HMAC', hash:'SHA-256' }, false, ['sign']);
    const secret = hex(await crypto.subtle.sign('HMAC', hmacKey, encoder.encode('certificate-owner-consent/v1/' + id)));
    const { ownerEmail, adminEmail, record } = await rpc('aranpro_request_intake', { p_id:id, p_digest:await digest(secret), p_form:form });
    const contact = form.kind === 'contact';
    const label = contact ? 'Cambio de contacto solicitado' : 'Solicitud de certificado';
    const reference = record.folio;
    const description = [record.communityName + ' · Unidad ' + record.unitNumber, 'Solicitud ' + reference,
      ...(staff ? ['Trámite iniciado por la administración: ' + staff.nombre] : []),
      'Solicitante: ' + record.requesterName + ' · ' + record.requesterRut,
      ...(contact ? ['Contacto propuesto: ' + [form.email,form.phone].filter(Boolean).join(' · ')] :
        [record.type, 'Beneficiario: ' + record.applicantName + ' · ' + record.rut, 'Correo de entrega: ' + record.email,
         ...(record.requiresEnrollment ? ['También solicita el alta como residente.'] : [])])].join('\n');
    async function send(to, text, role) {
      const res = await fetch('https://api.resend.com/emails', { method:'POST', headers:{
        Authorization:'Bearer ' + env.CERTIFICATE_RESEND_API_KEY, 'Content-Type':'application/json', 'Idempotency-Key':id + '-' + role
      }, body:JSON.stringify({ from:'ARANPRO <contacto@aranpro.cl>', to:[to], subject:label + ' · ' + reference, text }) });
      if (!res.ok) throw new Error('mail');
    }
    const admin = env.CERTIFICATE_ADMIN_EMAIL || adminEmail || 'aranpro.info@gmail.com';
    try {
      if (!isEmail(admin)) throw new Error('mail');
      await send(admin, description + '\n\nRevisa esta solicitud en el panel de administración.' +
        (!isEmail(ownerEmail) ? '\nVerifica el correo registrado del titular para continuar.' : ''), 'admin');
      if (isEmail(ownerEmail)) {
        const link = 'https://portaladministracion.aranpro.cl/?autorizar=' + id + '#' + secret + (record.requiresEnrollment ? '.alta' : '');
        await send(ownerEmail, description + (contact ? '\n\nLa administración revisará la solicitud. Tu contacto registrado se conserva.' :
          '\n\nRevisa la solicitud y registra tu decisión en las próximas 48 horas. Abrir el enlace no autoriza la entrega.\n' + link), 'owner');
      }
    } catch {
      return reply('Tu solicitud quedó guardada. Falta confirmar el envío de los avisos. Pulsa Reintentar envío.', 502);
    }
    return reply(contact ? 'La administración recibió tu solicitud de cambio para revisar los antecedentes.' :
      isEmail(ownerEmail) ? 'Solicitud registrada. Se envió el enlace al correo del titular y se avisó a la administración.' :
      'Solicitud registrada. La administración debe verificar el correo del titular antes de continuar.');
  } catch {
    return reply('La operación no pudo completarse. Revisa los datos. Si respondes una autorización, el enlace puede haber vencido o ya tener respuesta.', 400);
  }
}
