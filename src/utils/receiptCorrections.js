import { getUnitFinancials } from './unitFinancials.js';
import { mergeReceiptMailLog } from './receiptMailStatus.js';

const periodOf = p => p.accountSnapshot?.period || p.accountingPeriod || p.date?.slice(0, 7);
const orderOf = p => /^REC-(\d{4})-(\d+)$/.exec(p.receiptFolio || '');

export function nextReceiptFolio(c, year = new Date().getFullYear()) {
  let max = 0;
  for (const p of [...(c.paymentReports || []), ...(c.removedReceipts || [])]) {
    const match = orderOf(p);
    if (Number(match?.[1]) === year) max = Math.max(max, Number(match[2]));
  }
  return `REC-${year}-${String(max + 1).padStart(3, '0')}`;
}

export function correctReceipt(c, payment, fields, stamp) {
  const removing = fields == null;
  if (payment.status !== 'APROBADO' || !payment.receiptFolio) return { error: 'Selecciona un recibo aprobado con folio.' };
  const amount = removing ? 0 : Number(fields.amount);
  if (!removing && (!Number.isSafeInteger(amount) || amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(fields.date))) {
    return { error: 'Ingresa una fecha válida y un monto mayor que cero en pesos.' };
  }
  const delta = amount - Number(payment.amount);
  const period = periodOf(payment);
  const active = c.activePeriod;
  const currentPeriod = active?.year && active?.month && `${active.year}-${String(active.month).padStart(2,'0')}`;
  let units = c.units || [];
  let target;
  if (delta) {
    if (!currentPeriod || period !== currentPeriod) return { error: 'El abono pertenece a otro período contable. Para corregir su importe se debe revisar el cierre de ese período.' };
    const matches = units.filter(u => payment.unitId ? u.id === payment.unitId : String(u.number) === String(payment.unitNumber));
    if (matches.length !== 1) return { error: 'No se pudo identificar una única unidad para ajustar el saldo.' };
    target = matches[0];
    const paidAmount = getUnitFinancials(target).paidAmount + delta;
    if (!Number.isSafeInteger(paidAmount) || paidAmount < 0) return { error: 'El abono registrado en la unidad es insuficiente para realizar esta corrección. Revisa su cuenta corriente.' };
    const corrected = { ...target, paidAmount };
    corrected.paid = getUnitFinancials(corrected).isFullyPaid;
    units = units.map(u => u === target ? corrected : u);
  }
  const originalOrder = orderOf(payment);
  const reports = c.paymentReports.flatMap(p => {
    if (p.id === payment.id) {
      if (removing) return [];
      const snapshot = p.accountSnapshot;
      return [{ ...p, amount, date: fields.date, owner: fields.owner, transferNumber: fields.transferNumber,
        notes: fields.notes, correctedAt: stamp, accountingPeriod: period,
        ...(delta && snapshot?.after != null ? { accountSnapshot: { ...snapshot, after: Number(snapshot.after) - delta } } : {}) }];
    }
    // El folio sigue el orden de contabilización, incluso si la fecha bancaria se corrige.
    if (!delta || p.status !== 'APROBADO' || !p.accountSnapshot || periodOf(p) !== period ||
        !(p.unitId ? p.unitId === target.id : String(p.unitNumber) === String(target.number))) return [p];
    const order = orderOf(p);
    const later = order && originalOrder && (Number(order[1]) > Number(originalOrder[1]) ||
      (order[1] === originalOrder[1] && Number(order[2]) > Number(originalOrder[2])));
    if (!later) return [p];
    return [{ ...p, accountSnapshot: { ...p.accountSnapshot,
      before: Number(p.accountSnapshot.before) - delta, after: Number(p.accountSnapshot.after) - delta } }];
  });
  const community = { ...c, units, paymentReports: reports };
  if (removing) community.removedReceipts = [...(c.removedReceipts || []),
    { id: payment.id, receiptFolio: payment.receiptFolio, removedAt: stamp }];
  return { community };
}

// Al sincronizar dos sesiones, una copia antigua no debe restaurar un recibo eliminado.
export function mergeReceiptCorrections(base, incoming) {
  if (!incoming) return base;
  let result = base;
  for (const marker of incoming.removedReceipts || []) {
    if (result.removedReceipts?.some(p => p.id === marker.id)) continue;
    const existing = result.paymentReports?.find(p => p.id === marker.id);
    if (existing) {
      const applied = correctReceipt(result, existing, null, marker.removedAt);
      if (applied.community) result = applied.community;
    } else {
      result = { ...result, removedReceipts: [...(result.removedReceipts || []), marker] };
    }
  }
  for (const incomingPayment of incoming.paymentReports || []) {
    if (!incomingPayment.correctedAt) continue;
    const existing = result.paymentReports?.find(p => p.id === incomingPayment.id);
    if (!existing || (existing.correctedAt || '') >= incomingPayment.correctedAt) continue;
    const applied = correctReceipt(result, existing, incomingPayment, incomingPayment.correctedAt);
    if (applied.community) result = applied.community;
  }
  for (const incomingPayment of incoming.paymentReports || []) {
    if (!incomingPayment.resolvedAt || incomingPayment.status === 'APROBADO') continue;
    const existing = result.paymentReports?.find(p => p.id === incomingPayment.id);
    if (!existing || existing.status === 'APROBADO' || (existing.resolvedAt || '') >= incomingPayment.resolvedAt) continue;
    const reports = (result.paymentReports || []).map(p =>
      p.id === incomingPayment.id
        ? {
            ...p,
            status: incomingPayment.status,
            resolutionType: incomingPayment.resolutionType,
            resolutionNote: incomingPayment.resolutionNote,
            linkedReceiptFolio: incomingPayment.linkedReceiptFolio,
            notifiedResident: incomingPayment.notifiedResident,
            notifiedEmails: incomingPayment.notifiedEmails,
            resolvedAt: incomingPayment.resolvedAt
          }
        : p
    );
    result = { ...result, paymentReports: reports };
  }
  const sent = new Map((incoming.paymentReports || []).filter(p => p.receiptMailLog?.length).map(p => [p.id, p.receiptMailLog]));
  if (sent.size) {
    const reports = (result.paymentReports || []).map(p => mergeReceiptMailLog(p, sent.get(p.id)));
    if (reports.some((p, index) => p !== result.paymentReports[index])) result = { ...result, paymentReports: reports };
  }
  return result;
}
