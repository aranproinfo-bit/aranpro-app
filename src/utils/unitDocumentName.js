import { sanitizeFileName } from './printDocument.js';

export function unitDocumentName(title, community, unit, ...references) {
  const number = String(unit?.number ?? '').trim();
  const type = { Edificio: 'Depto', Mixto: 'Unidad', 'Locales Comerciales': 'Local' }[community?.type] || 'Casa';
  const label = /^(casa|depto\.?|departamento|unidad|local)(?=[\s_#-]|\d|$)/i.test(number)
    ? number : [type, number].join(' ');
  return sanitizeFileName([title, number && label, unit?.tower, community?.name, ...references]
    .filter(value => value != null && String(value).trim()).join('_'));
}

export function paymentDocumentName(community, payment) {
  const unit = community?.units?.find(item => item.id && item.id === payment.unitId);
  const number = payment.unitNumber ?? unit?.number;
  return unitDocumentName(payment.receiptFolio && payment.status !== 'PENDIENTE' ? 'Recibo_de_pago' : 'Registro_de_pago',
    community, { number, tower: payment.tower || (String(number) === String(unit?.number) ? unit?.tower : '') },
    payment.receiptFolio || payment.date);
}

export function certificateDocumentName(community, cert) {
  const unit = community?.units?.find(item => item.id && item.id === cert.unitId);
  const number = cert.unitNumber ?? unit?.number;
  return unitDocumentName('ARANPRO_' + (cert.type || 'Certificado'),
    { ...community, name: cert.communityName || community?.name },
    { number, tower: cert.tower || (String(number) === String(unit?.number) ? unit?.tower : '') },
    cert.folio || cert.id, cert.date?.slice(0, 10));
}
