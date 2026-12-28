import { supabase } from './supabase';
import { onlineSyncService } from './onlineSyncService';

const cleanId = (id) => String(id || '').replace(/^hexp-/, '');

export const normalizeFundSource = (val) => {
  if (val === 'fondo_reserva') return 'fondo_reserva';
  if (val === 'fondo_operaciones') return 'fondo_operaciones';
  if (val === 'historico_sin_duplicar') return 'historico_sin_duplicar';
  return 'ordinario';
};

export const fundSourceLabel = (val) => {
  if (val === 'fondo_reserva') return 'Fondo de Reserva';
  if (val === 'fondo_operaciones') return 'Fondo de Operaciones';
  if (val === 'historico_sin_duplicar') return 'Mes Anterior / Reemplazo';
  return 'Gasto Común Ordinario';
};

const PERIOD_MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

export const formatAccountingPeriodLabel = (periodKey) => {
  const m = String(periodKey || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return '';
  const yr = Number(m[1]);
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12) return periodKey;
  return `${PERIOD_MONTH_NAMES[mo - 1]} ${yr}`;
};

export const getActivePeriodKey = (community) => {
  const yr = Number(community?.activePeriod?.year || new Date().getFullYear());
  const mo = Number(community?.activePeriod?.month || new Date().getMonth() + 1);
  return `${yr}-${String(mo).padStart(2, '0')}`;
};

const getCommunityExpensePool = (community) => [
  ...(Array.isArray(community?.expenses) ? community.expenses : []),
  ...(Array.isArray(community?.scheduledExpenses) ? community.scheduledExpenses : []),
  ...(Array.isArray(community?.historicalExpenses) ? community.historicalExpenses : []),
];

const nextCorrelativeFolio = (rows, dateStr) => {
  const year = /^\d{4}/.test(String(dateStr || ''))
    ? String(dateStr).slice(0, 4)
    : String(new Date().getFullYear());
  const maxSeq = (rows || []).reduce((max, row) => {
    const numSeq = Number(row?.folioSeq);
    if (Number.isFinite(numSeq) && numSeq > max) return numSeq;
    const match = String(row?.folio || '').match(/(\d+)\s*$/);
    const parsed = match ? Number(match[1]) : 0;
    return parsed > max ? parsed : max;
  }, 0);
  const seq = maxSeq + 1;
  return {
    folioSeq: seq,
    folio: `SF-${year}-${String(seq).padStart(3, '0')}`,
  };
};

const matchesPoolExpense = (pool, entry) => {
  if (entry?.directOnly || entry?.fundSource === 'historico_sin_duplicar') return true;
  const targetId = cleanId(entry?.sharedExpenseId || entry?.id);
  const expectedAmount = Number(entry?.fullReceiptAmount || entry?.amount || 0);
  return pool.some(
    (e) =>
      cleanId(e.id) === targetId &&
      Number(e.amount) === expectedAmount
  );
};

function buildRequestDetail(data, actor) {
  const items = Array.isArray(data.items) ? data.items : [];
  const purpose = String(data.purpose || '').trim();
  const responsible = String(data.responsible || '').trim();
  const date = String(data.date || '').trim();
  if (!items.length || !purpose || !responsible || !date) {
    throw new Error('Completa fecha, responsable, materia y partidas.');
  }
  const cleanItems = items.map((item) => {
    const concept = String(item?.concept || '').trim();
    const amount = Math.round(Number(item?.amount || 0));
    if (!concept || !Number.isFinite(amount) || amount <= 0) {
      throw new Error('Cada partida requiere un concepto y un monto positivo en pesos.');
    }
    const fundSource = normalizeFundSource(item?.fundSource);
    const sourceExpenseId = item?.sourceExpenseId ? String(item.sourceExpenseId) : '';
    const category = item?.category ? String(item.category) : '';
    const provider = item?.provider ? String(item.provider) : '';
    const documentNumber = item?.documentNumber ? String(item.documentNumber) : '';
    return {
      concept,
      amount,
      fundSource: fundSource === 'historico_sin_duplicar' ? 'fondo_operaciones' : fundSource,
      ...(sourceExpenseId ? { sourceExpenseId } : {}),
      ...(category ? { category } : {}),
      ...(provider ? { provider } : {}),
      ...(documentNumber ? { documentNumber } : {}),
    };
  });

  const rawProposedAmount = String(data.proposedAmount ?? '').trim();
  const proposedAmount = rawProposedAmount ? Math.max(0, Math.round(Number(rawProposedAmount) || 0)) : 0;
  const targetPeriod = /^\d{4}-\d{2}$/.test(String(data.targetPeriod || '').trim())
    ? String(data.targetPeriod).trim()
    : '';

  return {
    date,
    purpose,
    responsible,
    ...(targetPeriod ? { targetPeriod, targetPeriodLabel: formatAccountingPeriodLabel(targetPeriod) } : {}),
    salutation: String(data.salutation || '').trim(),
    argument: String(data.argument || '').trim(),
    conditions: String(data.conditions || '').trim(),
    proposedAmount: proposedAmount > 0 ? proposedAmount : null,
    proposedCheque: String(data.proposedCheque || '').trim(),
    proposedDate: String(data.proposedDate || '').trim(),
    proposedNote: String(data.proposedNote || '').trim(),
    items: cleanItems,
    actor: actor || responsible,
  };
}

function runWorkspaceFundAction(action, data = {}, context = {}) {
  const community = context?.community;
  const onSaveRequests = context?.onSaveRequests;
  if (!community) {
    throw new Error('Selecciona una comunidad activa para gestionar solicitudes de fondos.');
  }

  const rows = Array.isArray(community.fundRequests) ? community.fundRequests : [];
  const pool = getCommunityExpensePool(community);

  if (action === 'movements') {
    const out = [];
    for (const r of rows) {
      if (r.delivery) {
        out.push({
          folio: r.folio,
          kind: 'Entrega',
          reference: r.delivery.reference,
          amount: Number(r.delivery.amount || 0),
        });
      }
      if (Number(r.settlement?.returned || 0) > 0) {
        out.push({
          folio: r.folio,
          kind: 'Devolución',
          reference: r.settlement.returnRef,
          amount: Number(r.settlement.returned || 0),
        });
      }
      if (Number(r.settlement?.reimbursed || 0) > 0 && r.settlement?.reimburseRef) {
        out.push({
          folio: r.folio,
          kind: 'Reembolso',
          reference: r.settlement.reimburseRef,
          amount: Number(r.settlement.reimbursed || 0),
        });
      }
    }
    return out;
  }

  if (action === 'list') {
    return rows
      .map((r) => ({
        ...r,
        signed: Boolean(r.signed || r.signedPdf),
        expenses: (r.expenses || []).map((e) => ({
          ...e,
          matches: matchesPoolExpense(pool, e),
        })),
      }))
      .sort((a, b) => Number(b.folioSeq || 0) - Number(a.folioSeq || 0));
  }

  const info = {
    actor: context?.actor || 'Administración',
    recordedAt: new Date().toISOString(),
  };

  if (action === 'create') {
    const detail = buildRequestDetail(data, context?.actor);
    const autoFolio = nextCorrelativeFolio(rows, detail.date);
    const customFolio = String(data.customFolio || '').trim();
    const folio = customFolio || autoFolio.folio;
    const customSeqMatch = customFolio.match(/(\d+)\s*$/);
    const folioSeq = customSeqMatch ? Math.max(autoFolio.folioSeq, Number(customSeqMatch[1])) : autoFolio.folioSeq;
    const id =
      data.id ||
      (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `sf-${Date.now()}`);

    const requestedSum = (detail.items || []).reduce((s, i) => s + Number(i.amount || 0), 0);
    const fastTrack = Boolean(data.fastTrackDelivery);
    let stage = 'solicitada';
    let decision = null;
    let delivery = null;

    if (fastTrack) {
      const delivAmount = Math.round(Number(data.deliveryAmount || detail.proposedAmount || requestedSum));
      const delivDate = String(data.deliveryDate || detail.proposedDate || detail.date).trim();
      const delivRef = String(data.deliveryReference || detail.proposedCheque || folio).trim();
      const delivBank = String(data.deliveryBank || community?.bankInfo?.bank || 'Banco Comunidad').trim();
      const delivMethod = data.deliveryMethod === 'Transferencia' ? 'Transferencia' : 'Cheque';
      const members = String(data.decisionMembers || 'Comité de Administración').trim();
      if (!Number.isFinite(delivAmount) || delivAmount <= 0) {
        throw new Error('Ingresa un monto autorizado/entregado válido para pasar directo a rendición.');
      }
      stage = 'por rendir';
      decision = {
        ...info,
        date: delivDate,
        outcome: delivAmount === requestedSum ? 'aprobada' : 'modificada',
        amount: delivAmount,
        members,
        note: detail.proposedNote || 'Solicitud registrada con autorización y entrega de fondos efectuada.',
      };
      delivery = {
        ...info,
        date: delivDate,
        reference: delivRef,
        method: delivMethod,
        bank: delivBank,
        amount: delivAmount,
      };
    }

    const newRow = {
      id,
      folio,
      folioSeq,
      stage,
      revision: 1,
      detail,
      decision,
      delivery,
      settlement: null,
      signed: Boolean(data.pdf),
      signedPdf: data.pdf || '',
      expenses: [],
      createdAt: new Date().toISOString(),
    };
    const nextRows = [newRow, ...rows];
    if (typeof onSaveRequests === 'function') onSaveRequests(nextRows);
    return id;
  }

  const idx = rows.findIndex((x) => x.id === data.id);
  if (idx === -1) throw new Error('El registro aún no está sincronizado. Actualiza y vuelve a intentar.');
  const current = rows[idx];

  if (action === 'proof') {
    const linked = (current.expenses || []).find((e) => cleanId(e.id) === cleanId(data.expenseId));
    const baseId = cleanId(linked?.sharedExpenseId || data.expenseId);
    const live = pool.find((e) => cleanId(e.id) === baseId);
    const url = linked?.receipt?.url || live?.receiptUrl || '';
    const name = linked?.receipt?.name || live?.fileName || 'Respaldo';
    if (!url) throw new Error('No se encontró el archivo de respaldo de este gasto.');
    return { url, name };
  }

  if (action === 'download') {
    if (!current.signedPdf) throw new Error('No hay PDF de autorización adjunto.');
    return current.signedPdf;
  }

  if (Number(current.revision || 1) !== Number(data.revision || 1)) {
    throw new Error('La solicitud cambió. Actualiza el listado.');
  }

  if (action === 'delete') {
    if (current.stage !== 'solicitada' && (current.expenses || []).length > 0) {
      throw new Error('Desvincula primero los comprobantes rendidos antes de eliminar esta solicitud.');
    }
    const nextRows = rows.filter((r) => r.id !== current.id);
    if (typeof onSaveRequests === 'function') onSaveRequests(nextRows);
    return '';
  }

  let updated = { ...current };

  if (action === 'update' && (current.stage === 'solicitada' || current.stage === 'autorizada' || current.stage === 'por rendir')) {
    const detail = buildRequestDetail(data, context?.actor);
    const customFolio = String(data.customFolio || '').trim();
    updated = {
      ...current,
      ...(customFolio ? { folio: customFolio } : {}),
      detail,
      revision: Number(current.revision || 1) + 1,
    };
  } else if (action === 'decide' && current.stage === 'solicitada') {
    const outcome = data.decision;
    const members = String(data.members || '').trim();
    const date = String(data.date || '').trim();
    if (!['aprobada', 'modificada', 'rechazada'].includes(outcome) || !members || !date || date < current.detail.date) {
      throw new Error('Revisa la resolución, su fecha y quién autorizó.');
    }
    const requested = (current.detail.items || []).reduce((s, i) => s + Number(i.amount || 0), 0);
    const amount = outcome === 'rechazada' ? 0 : outcome === 'aprobada' ? requested : Math.round(Number(data.amount || 0));
    const note = String(data.note || '').trim();
    if (outcome === 'modificada' && (!Number.isFinite(amount) || amount <= 0 || !note)) {
      throw new Error('Indica monto y modificaciones aprobadas.');
    }
    updated = {
      ...current,
      stage: amount === 0 ? 'rechazada' : 'autorizada',
      signed: Boolean(data.pdf || current.signedPdf),
      signedPdf: data.pdf || current.signedPdf || '',
      decision: { ...info, date, outcome, amount, members, note },
      revision: Number(current.revision || 1) + 1,
    };
  } else if (action === 'deliver' && current.stage === 'autorizada') {
    const amount = Math.round(Number(data.amount || 0));
    const reference = String(data.reference || '').trim();
    const bank = String(data.bank || '').trim();
    const method = data.method;
    const date = String(data.date || '').trim();
    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !reference ||
      !bank ||
      !['Cheque', 'Transferencia', 'Efectivo / Caja Chica'].includes(method) ||
      !date
    ) {
      throw new Error('Revisa fecha, banco, referencia y monto entregado.');
    }
    updated = {
      ...current,
      stage: 'por rendir',
      delivery: { ...info, date, reference, method, bank, amount },
      revision: Number(current.revision || 1) + 1,
    };
  } else if (action === 'link' && current.stage === 'por rendir') {
    const linkedId = cleanId(data.expenseId);
    const eligible = data.directEntry || pool.find((e) => cleanId(e.id) === linkedId);
    if (!eligible || Number(eligible.amount || 0) <= 0) {
      throw new Error('Ingresa o selecciona un comprobante con monto válido en pesos.');
    }
    const fullReceiptAmt = Math.round(Number(eligible.amount));
    const coveredAmt =
      data.coveredAmount !== undefined && Number(data.coveredAmount) > 0
        ? Math.round(Number(data.coveredAmount))
        : fullReceiptAmt;

    if (coveredAmt <= 0 || coveredAmt > fullReceiptAmt) {
      throw new Error('El monto imputado a este fondo no puede superar el total de la boleta.');
    }

    const concept = String(data.concept || eligible.description || 'Gasto rendido').trim();
    if (!data.directEntry) {
      const alreadyAllocated = rows.reduce(
        (sum, r) =>
          sum +
          (r.expenses || [])
            .filter((e) => !e.directOnly && cleanId(e.sharedExpenseId || e.id) === linkedId)
            .reduce((s, e) => s + Number(e.amount || 0), 0),
        0
      );
      if (alreadyAllocated + coveredAmt > fullReceiptAmt) {
        throw new Error(
          alreadyAllocated >= fullReceiptAmt
            ? 'Este comprobante ya está vinculado por su monto total.'
            : `Solo quedan $${(fullReceiptAmt - alreadyAllocated).toLocaleString('es-CL')} por imputar de este comprobante.`
        );
      }
    }

    const matchedItem =
      typeof data.itemIndex === 'number' && current.detail.items?.[data.itemIndex]
        ? current.detail.items[data.itemIndex]
        : (current.detail.items || []).find((i) => i.concept === concept);

    const requestedAmount =
      data.requestedAmount !== undefined
        ? Math.round(Number(data.requestedAmount || 0))
        : Math.round(Number(matchedItem?.amount || 0));
    const requestedFundSource = normalizeFundSource(
      data.requestedFundSource || matchedItem?.fundSource || 'ordinario'
    );
    const finalFundSource = normalizeFundSource(data.fundSource || eligible.fundSource || requestedFundSource);
    const isPartial = coveredAmt < fullReceiptAmt;

    const entryTargetPeriod = /^\d{4}-\d{2}$/.test(String(data.targetPeriod || eligible.targetPeriod || current.detail?.targetPeriod || '').trim())
      ? String(data.targetPeriod || eligible.targetPeriod || current.detail?.targetPeriod).trim()
      : getActivePeriodKey(community);

    const entry = {
      ...info,
      id: isPartial ? `${linkedId || 'rend'}-${Date.now()}` : linkedId || `rend-${Date.now()}`,
      ...(linkedId ? { sharedExpenseId: linkedId } : {}),
      itemIndex: typeof data.itemIndex === 'number' ? data.itemIndex : undefined,
      concept,
      requestedAmount,
      amount: coveredAmt,
      ...(isPartial
        ? {
            fullReceiptAmount: fullReceiptAmt,
            splitOtherAmount: fullReceiptAmt - coveredAmt,
            splitWithFolio: String(data.splitWithFolio || 'Otro fondo / Caja Chica'),
          }
        : {}),
      variance: coveredAmt - requestedAmount,
      requestedFundSource,
      fundSource: finalFundSource,
      directOnly: Boolean(data.directEntry),
      periodOrigin: eligible.period || (entryTargetPeriod !== getActivePeriodKey(community) ? entryTargetPeriod : 'activo'),
      targetPeriod: entryTargetPeriod,
      targetPeriodLabel: formatAccountingPeriodLabel(entryTargetPeriod),
      description: eligible.description || concept,
      documentType: eligible.documentType || 'Boleta / Comprobante',
      documentNumber: eligible.documentNumber || 'S/N',
      date: eligible.date || current.delivery?.date || current.detail.date,
      provider: eligible.provider || 'Proveedor',
      providerRut: eligible.providerRut || '',
      receipt: {
        url: eligible.receiptUrl || '',
        name: eligible.fileName || (eligible.receiptUrl ? 'Respaldo adjunto' : ''),
      },
      notes: String(data.notes || eligible.receiptNotes || '').trim(),
      matches: true,
    };

    updated = {
      ...current,
      expenses: [...(current.expenses || []), entry],
      revision: Number(current.revision || 1) + 1,
    };
  } else if (action === 'link_split' && current.stage === 'por rendir') {
    const linkedId = cleanId(data.expenseId);
    const eligible = data.directEntry || pool.find((e) => cleanId(e.id) === linkedId);
    if (!eligible || Number(eligible.amount || 0) <= 0) {
      throw new Error('Ingresa un comprobante con monto válido en pesos.');
    }
    const fullReceiptAmt = Math.round(Number(data.fullReceiptAmount || eligible.amount || 0));
    const primaryAmt = Math.round(Number(data.primaryAmount || 0));
    const secondaryAmt = Math.round(Number(data.secondaryAmount || 0));
    if (primaryAmt <= 0 || secondaryAmt <= 0 || primaryAmt + secondaryAmt !== fullReceiptAmt) {
      throw new Error('La suma de ambos fondos debe coincidir exactamente con el valor total de la boleta.');
    }

    const concept = String(data.concept || eligible.description || 'Gasto rendido').trim();
    const matchedItem =
      typeof data.itemIndex === 'number' && current.detail.items?.[data.itemIndex]
        ? current.detail.items[data.itemIndex]
        : (current.detail.items || []).find((i) => i.concept === concept);
    const requestedAmount =
      data.requestedAmount !== undefined
        ? Math.round(Number(data.requestedAmount || 0))
        : Math.round(Number(matchedItem?.amount || 0));
    const requestedFundSource = normalizeFundSource(
      data.requestedFundSource || matchedItem?.fundSource || 'ordinario'
    );
    const finalFundSource = normalizeFundSource(data.fundSource || eligible.fundSource || requestedFundSource);

    // Resolver o crear el segundo fondo (ej. Caja Chica $100.000)
    let secondaryReq = null;
    let isNewSecondary = false;

    if (data.newSecondaryFund) {
      isNewSecondary = true;
      const nf = data.newSecondaryFund;
      const secTotalAmt = Math.round(Number(nf.amount || 0));
      if (!Number.isFinite(secTotalAmt) || secTotalAmt < secondaryAmt) {
        throw new Error(
          `El monto del nuevo fondo de Caja Chica debe ser al menos $${secondaryAmt.toLocaleString('es-CL')}.`
        );
      }
      const secDate = String(nf.date || eligible.date || current.detail.date).trim();
      const autoFolio = nextCorrelativeFolio(rows, secDate);
      const customFolio = String(nf.customFolio || '').trim();
      const secFolio = customFolio || autoFolio.folio;
      const seqMatch = customFolio.match(/(\d+)\s*$/);
      const secSeq = seqMatch ? Math.max(autoFolio.folioSeq, Number(seqMatch[1])) : autoFolio.folioSeq;
      const secPurpose = String(nf.purpose || 'Fondo de Caja Chica Operacional').trim();
      const secMethod = nf.method || 'Transferencia';
      const secBank = String(nf.bank || community?.bankInfo?.bank || 'Banco Comunidad').trim();
      const secRef = String(nf.reference || secFolio).trim();
      const secId =
        typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `sf-${Date.now()}-cc`;

      secondaryReq = {
        id: secId,
        folio: secFolio,
        folioSeq: secSeq,
        stage: 'por rendir',
        revision: 1,
        detail: {
          date: secDate,
          purpose: secPurpose,
          responsible: current.detail.responsible || info.actor,
          salutation: current.detail.salutation || '',
          argument: `Fondo de Caja Chica habilitado para cubrir gastos operacionales, notariales e imprevistos menores de ${community.name || 'la comunidad'}.`,
          conditions: current.detail.conditions || '',
          proposedAmount: secTotalAmt,
          proposedCheque: secRef,
          proposedDate: secDate,
          proposedNote: 'Fondo entregado para rendición documentada con boletas.',
          items: [
            {
              concept: secPurpose,
              amount: secTotalAmt,
              fundSource: finalFundSource === 'historico_sin_duplicar' ? 'fondo_operaciones' : finalFundSource,
            },
          ],
          actor: info.actor,
        },
        decision: {
          ...info,
          date: secDate,
          outcome: 'aprobada',
          amount: secTotalAmt,
          members: 'Comité de Administración',
          note: 'Fondo de Caja Chica autorizado y entregado.',
        },
        delivery: {
          ...info,
          date: secDate,
          reference: secRef,
          method: secMethod,
          bank: secBank,
          amount: secTotalAmt,
        },
        settlement: null,
        signed: false,
        signedPdf: '',
        expenses: [],
        createdAt: new Date().toISOString(),
      };
    } else {
      secondaryReq = rows.find((x) => x.id === data.secondaryRequestId);
      if (!secondaryReq || secondaryReq.id === current.id) {
        throw new Error('Selecciona el segundo fondo o Caja Chica donde se imputará la diferencia.');
      }
    }

    const splitGroupId = `split-${Date.now()}`;
    const splitTargetPeriod = /^\d{4}-\d{2}$/.test(String(data.targetPeriod || eligible.targetPeriod || current.detail?.targetPeriod || '').trim())
      ? String(data.targetPeriod || eligible.targetPeriod || current.detail?.targetPeriod).trim()
      : getActivePeriodKey(community);
    const commonFields = {
      ...info,
      ...(linkedId ? { sharedExpenseId: linkedId } : {}),
      splitGroupId,
      fullReceiptAmount: fullReceiptAmt,
      fundSource: finalFundSource,
      directOnly: Boolean(data.directEntry),
      periodOrigin: eligible.period || (splitTargetPeriod !== getActivePeriodKey(community) ? splitTargetPeriod : 'activo'),
      targetPeriod: splitTargetPeriod,
      targetPeriodLabel: formatAccountingPeriodLabel(splitTargetPeriod),
      description: eligible.description || concept,
      documentType: eligible.documentType || 'Boleta / Comprobante',
      documentNumber: eligible.documentNumber || 'S/N',
      date: eligible.date || current.delivery?.date || current.detail.date,
      provider: eligible.provider || 'Proveedor',
      providerRut: eligible.providerRut || '',
      receipt: {
        url: eligible.receiptUrl || '',
        name: eligible.fileName || (eligible.receiptUrl ? 'Respaldo adjunto' : ''),
      },
      matches: true,
    };

    const primaryEntry = {
      ...commonFields,
      id: `${linkedId || 'rend'}-p1-${Date.now()}`,
      itemIndex: typeof data.itemIndex === 'number' ? data.itemIndex : undefined,
      concept,
      requestedAmount,
      amount: primaryAmt,
      variance: primaryAmt - requestedAmount,
      requestedFundSource,
      splitWithFolio: secondaryReq.folio,
      splitWithRequestId: secondaryReq.id,
      splitOtherAmount: secondaryAmt,
      notes: String(
        data.notes ||
          `Boleta total $${fullReceiptAmt.toLocaleString('es-CL')}: cubierto $${primaryAmt.toLocaleString('es-CL')} en ${current.folio} y $${secondaryAmt.toLocaleString('es-CL')} en ${secondaryReq.folio}.`
      ).trim(),
    };

    const secItemIdx =
      typeof data.secondaryItemIndex === 'number' && secondaryReq.detail?.items?.[data.secondaryItemIndex]
        ? data.secondaryItemIndex
        : isNewSecondary
          ? 0
          : undefined;
    const secMatchedItem = secItemIdx !== undefined ? secondaryReq.detail?.items?.[secItemIdx] : null;

    const secondaryEntry = {
      ...commonFields,
      id: `${linkedId || 'rend'}-p2-${Date.now()}`,
      itemIndex: secItemIdx,
      concept: secMatchedItem?.concept || `Complemento boleta (${current.folio}): ${concept}`,
      requestedAmount: 0,
      amount: secondaryAmt,
      variance: secondaryAmt,
      requestedFundSource: normalizeFundSource(secMatchedItem?.fundSource || finalFundSource),
      splitWithFolio: current.folio,
      splitWithRequestId: current.id,
      splitOtherAmount: primaryAmt,
      notes: String(
        data.notes ||
          `Complemento de boleta total $${fullReceiptAmt.toLocaleString('es-CL')} ($${primaryAmt.toLocaleString('es-CL')} rendidos en ${current.folio} + $${secondaryAmt.toLocaleString('es-CL')} en ${secondaryReq.folio}).`
      ).trim(),
    };

    const fallbackSecAmt =
      Number(secondaryReq.delivery?.amount || 0) ||
      Number(secondaryReq.decision?.amount || 0) ||
      (secondaryReq.detail?.items || []).reduce((s, i) => s + Number(i.amount || 0), 0);

    const updatedSecondary = {
      ...secondaryReq,
      stage: 'por rendir',
      settlement: null,
      delivery: secondaryReq.delivery || {
        ...info,
        date: secondaryReq.detail?.proposedDate || secondaryReq.detail?.date || primaryEntry.date,
        reference: secondaryReq.detail?.proposedCheque || secondaryReq.folio,
        method: 'Cheque',
        bank: community?.bankInfo?.bank || 'Banco Comunidad',
        amount: fallbackSecAmt,
      },
      expenses: [...(secondaryReq.expenses || []), secondaryEntry],
      revision: Number(secondaryReq.revision || 1) + 1,
    };

    updated = {
      ...current,
      expenses: [...(current.expenses || []), primaryEntry],
      revision: Number(current.revision || 1) + 1,
    };

    let nextRows = rows.map((r, i) => {
      if (i === idx) return updated;
      if (!isNewSecondary && r.id === updatedSecondary.id) return updatedSecondary;
      return r;
    });
    if (isNewSecondary) {
      nextRows = [updatedSecondary, ...nextRows];
    }
    if (typeof onSaveRequests === 'function') onSaveRequests(nextRows);
    return current.id;
  } else if (action === 'unlink' && (current.stage === 'por rendir' || current.stage === 'rendida')) {
    const targetId = cleanId(data.expenseId);
    const removedEntry = (current.expenses || []).find((e) => cleanId(e.id) === targetId);
    if (!removedEntry) {
      throw new Error('El comprobante no está vinculado.');
    }
    const nextExpenses = (current.expenses || []).filter((e) => cleanId(e.id) !== targetId);
    updated = {
      ...current,
      stage: 'por rendir',
      settlement: null,
      expenses: nextExpenses,
      revision: Number(current.revision || 1) + 1,
    };

    if (removedEntry.splitGroupId) {
      const nextRows = rows.map((r, i) => {
        if (i === idx) return updated;
        const hasTwin = (r.expenses || []).some((e) => e.splitGroupId === removedEntry.splitGroupId);
        if (!hasTwin) return r;
        const filteredTwinExpenses = (r.expenses || []).filter((e) => e.splitGroupId !== removedEntry.splitGroupId);
        return {
          ...r,
          stage: r.stage === 'solicitada' ? 'solicitada' : 'por rendir',
          settlement: null,
          expenses: filteredTwinExpenses,
          revision: Number(r.revision || 1) + 1,
        };
      });
      if (typeof onSaveRequests === 'function') onSaveRequests(nextRows);
      return current.id;
    }
  } else if (action === 'transfer_excess' && current.stage === 'por rendir') {
    const delivered = Number(current.delivery?.amount || 0);
    const spent = (current.expenses || []).reduce((s, e) => s + Number(e.amount || 0), 0);
    const currentExcess = Math.round(spent - delivered);
    if (currentExcess <= 0) {
      throw new Error('Esta solicitud no presenta excedente de gasto por cubrir.');
    }

    const transferAmt = Math.round(Number(data.transferAmount || currentExcess));
    if (!Number.isFinite(transferAmt) || transferAmt <= 0 || transferAmt > currentExcess) {
      throw new Error(
        `Ingresa un monto de excedente válido entre $1 y $${currentExcess.toLocaleString('es-CL')}.`
      );
    }

    const transferDate = String(data.date || current.delivery?.date || current.detail.date).trim();
    const reasonNote = String(
      data.reasonNote || `Excedente de boletas rendidas sobre ${current.delivery?.method || 'cheque'} N.º ${current.delivery?.reference || current.folio}`
    ).trim();
    const chosenFundSource = normalizeFundSource(data.fundSource || 'fondo_operaciones');
    const targetMode = data.targetMode || 'existing_fund'; // 'existing_fund' | 'new_petty_cash' | 'request_new_authorization'

    let targetReq = null;
    let isNewTarget = false;

    if (targetMode === 'request_new_authorization') {
      isNewTarget = true;
      const autoFolio = nextCorrelativeFolio(rows, transferDate);
      const customFolio = String(data.customFolio || '').trim();
      const newFolio = customFolio || autoFolio.folio;
      const seqMatch = customFolio.match(/(\d+)\s*$/);
      const newSeq = seqMatch ? Math.max(autoFolio.folioSeq, Number(seqMatch[1])) : autoFolio.folioSeq;
      const newId =
        typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `sf-exc-${Date.now()}`;
      const newPurpose = String(
        data.newPurpose || `Cobertura de excedente respaldado en rendición ${current.folio}`
      ).trim();

      targetReq = {
        id: newId,
        folio: newFolio,
        folioSeq: newSeq,
        stage: 'solicitada',
        revision: 1,
        detail: {
          date: transferDate,
          purpose: newPurpose,
          responsible: current.detail.responsible || info.actor,
          salutation: current.detail.salutation || '',
          argument: `En la rendición documentada de ${current.folio} (${current.delivery?.method || 'Cheque'} N.º ${current.delivery?.reference || ''} por $${delivered.toLocaleString('es-CL')}), los comprobantes reales sumaron $${spent.toLocaleString('es-CL')}, originando una diferencia respaldada de $${transferAmt.toLocaleString('es-CL')} (${reasonNote}). Dado que el monto del documento de pago original ya emitido no puede variarse, se solicita autorizar la cobertura/reembolso de dicho excedente.`,
          conditions: current.detail.conditions || '',
          proposedAmount: transferAmt,
          proposedCheque: '',
          proposedDate: transferDate,
          proposedNote: `Cubre excedente ya respaldado en expediente ${current.folio} (sin duplicar gasto en Nómina).`,
          items: [
            {
              concept: `${newPurpose} (${reasonNote})`,
              amount: transferAmt,
              fundSource: chosenFundSource === 'historico_sin_duplicar' ? 'fondo_operaciones' : chosenFundSource,
            },
          ],
          actor: info.actor,
        },
        decision: null,
        delivery: null,
        settlement: null,
        signed: false,
        signedPdf: '',
        expenses: [],
        createdAt: new Date().toISOString(),
      };
    } else if (targetMode === 'new_petty_cash') {
      isNewTarget = true;
      const nf = data.newFund || {};
      const secTotalAmt = Math.round(Number(nf.amount || transferAmt));
      if (!Number.isFinite(secTotalAmt) || secTotalAmt < transferAmt) {
        throw new Error(
          `El monto del nuevo fondo de Caja Chica debe ser al menos $${transferAmt.toLocaleString('es-CL')}.`
        );
      }
      const secDate = String(nf.date || transferDate).trim();
      const autoFolio = nextCorrelativeFolio(rows, secDate);
      const customFolio = String(nf.customFolio || '').trim();
      const secFolio = customFolio || autoFolio.folio;
      const seqMatch = customFolio.match(/(\d+)\s*$/);
      const secSeq = seqMatch ? Math.max(autoFolio.folioSeq, Number(seqMatch[1])) : autoFolio.folioSeq;
      const secPurpose = String(nf.purpose || 'Fondo de Caja Chica Operacional').trim();
      const secMethod = nf.method || 'Transferencia';
      const secBank = String(nf.bank || community?.bankInfo?.bank || 'Banco Comunidad').trim();
      const secRef = String(nf.reference || secFolio).trim();
      const secId =
        typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `sf-${Date.now()}-cc`;

      targetReq = {
        id: secId,
        folio: secFolio,
        folioSeq: secSeq,
        stage: 'por rendir',
        revision: 1,
        detail: {
          date: secDate,
          purpose: secPurpose,
          responsible: current.detail.responsible || info.actor,
          salutation: current.detail.salutation || '',
          argument: `Fondo de Caja Chica habilitado para cubrir gastos operacionales y diferencias respaldadas de ${community.name || 'la comunidad'}.`,
          conditions: current.detail.conditions || '',
          proposedAmount: secTotalAmt,
          proposedCheque: secRef,
          proposedDate: secDate,
          proposedNote: 'Fondo entregado para rendición documentada.',
          items: [
            {
              concept: secPurpose,
              amount: secTotalAmt,
              fundSource: chosenFundSource === 'historico_sin_duplicar' ? 'fondo_operaciones' : chosenFundSource,
            },
          ],
          actor: info.actor,
        },
        decision: {
          ...info,
          date: secDate,
          outcome: 'aprobada',
          amount: secTotalAmt,
          members: 'Comité de Administración',
          note: 'Fondo de Caja Chica autorizado y entregado.',
        },
        delivery: {
          ...info,
          date: secDate,
          reference: secRef,
          method: secMethod,
          bank: secBank,
          amount: secTotalAmt,
        },
        settlement: null,
        signed: false,
        signedPdf: '',
        expenses: [],
        createdAt: new Date().toISOString(),
      };
    } else {
      targetReq = rows.find((x) => x.id === data.targetRequestId);
      if (!targetReq || targetReq.id === current.id) {
        throw new Error('Selecciona el fondo o Caja Chica donde se cargará el excedente.');
      }
    }

    const transferGroupId = `exc-trf-${Date.now()}`;

    const outEntry = {
      ...info,
      id: `exc-out-${Date.now()}`,
      splitGroupId: transferGroupId,
      isExcessTransferOut: true,
      directOnly: true,
      concept: `Excedente de gasto cargado a ${targetReq.folio} (${targetReq.detail?.purpose || 'Caja Chica'})`,
      description: `Excedente de gasto cargado a ${targetReq.folio}${reasonNote ? ` · ${reasonNote}` : ''}`,
      requestedAmount: 0,
      amount: -transferAmt,
      variance: -transferAmt,
      requestedFundSource: chosenFundSource,
      fundSource: chosenFundSource,
      periodOrigin: 'traspaso_excedente',
      documentType: targetMode === 'request_new_authorization' ? 'Solicitud de cobertura' : 'Traspaso a Fondo',
      documentNumber: targetReq.folio,
      date: transferDate,
      provider: targetReq.detail?.purpose || targetReq.folio,
      providerRut: '',
      receipt: { url: '', name: '' },
      splitWithFolio: targetReq.folio,
      splitWithRequestId: targetReq.id,
      notes: `Diferencia de $${transferAmt.toLocaleString('es-CL')} sobre ${current.delivery?.method || 'cheque'} N.º ${current.delivery?.reference || ''} traspasada a ${targetReq.folio}.`,
      matches: true,
    };

    const inEntry = {
      ...info,
      id: `exc-in-${Date.now()}`,
      splitGroupId: transferGroupId,
      isExcessTransferIn: true,
      directOnly: true,
      itemIndex: isNewTarget ? 0 : undefined,
      concept: `Cobertura de excedente respaldado en ${current.folio} (${reasonNote})`,
      description: `Cobertura de excedente respaldado en ${current.folio} (${reasonNote})`,
      requestedAmount: targetMode === 'request_new_authorization' ? transferAmt : 0,
      amount: transferAmt,
      variance: targetMode === 'request_new_authorization' ? 0 : transferAmt,
      requestedFundSource: chosenFundSource,
      fundSource: chosenFundSource,
      periodOrigin: 'traspaso_excedente',
      documentType: `Expediente ${current.folio}`,
      documentNumber: current.delivery?.reference || current.folio,
      date: transferDate,
      provider: `Respaldos en ${current.folio}`,
      providerRut: '',
      receipt: { url: '', name: '' },
      splitWithFolio: current.folio,
      splitWithRequestId: current.id,
      notes: `Cubre excedente de boletas ya registradas y respaldadas en ${current.folio} (sin duplicar gasto en Nómina).`,
      matches: true,
    };

    const fallbackTargetAmt =
      Number(targetReq.delivery?.amount || 0) ||
      Number(targetReq.decision?.amount || 0) ||
      (targetReq.detail?.items || []).reduce((s, i) => s + Number(i.amount || 0), 0);

    const updatedTarget =
      targetMode === 'request_new_authorization'
        ? {
            ...targetReq,
            expenses: [inEntry],
          }
        : {
            ...targetReq,
            stage: 'por rendir',
            settlement: null,
            delivery: targetReq.delivery || {
              ...info,
              date: targetReq.detail?.proposedDate || targetReq.detail?.date || transferDate,
              reference: targetReq.detail?.proposedCheque || targetReq.folio,
              method: 'Transferencia',
              bank: community?.bankInfo?.bank || 'Banco Comunidad',
              amount: fallbackTargetAmt,
            },
            expenses: [...(targetReq.expenses || []), inEntry],
            revision: Number(targetReq.revision || 1) + 1,
          };

    const nextCurrentExpenses = [...(current.expenses || []), outEntry];
    const nextCurrentSpent = nextCurrentExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const nextNetDiff = delivered - nextCurrentSpent;
    const shouldCloseNow = Boolean(data.closeImmediately) && nextNetDiff === 0;

    updated = {
      ...current,
      expenses: nextCurrentExpenses,
      ...(shouldCloseNow
        ? {
            stage: 'rendida',
            settlement: {
              ...info,
              date: transferDate,
              delivered,
              spent: nextCurrentSpent,
              netDiff: 0,
              returned: 0,
              returnRef: '',
              reimbursed: 0,
              reimburseRef: targetReq.folio,
              balanceDisposition: `Excedente de $${transferAmt.toLocaleString('es-CL')} cargado a ${targetReq.folio}`,
              statement:
                String(data.statement || '').trim() ||
                `Rendición cuadrada al 100%: ${current.delivery?.method || 'Cheque'} ${current.delivery?.reference || ''} ($${delivered.toLocaleString('es-CL')}) + excedente de $${transferAmt.toLocaleString('es-CL')} cargado a ${targetReq.folio}.`,
            },
          }
        : {}),
      revision: Number(current.revision || 1) + 1,
    };

    let nextRows = rows.map((r, i) => {
      if (i === idx) return updated;
      if (!isNewTarget && r.id === updatedTarget.id) return updatedTarget;
      return r;
    });
    if (isNewTarget) {
      nextRows = [updatedTarget, ...nextRows];
    }
    if (typeof onSaveRequests === 'function') onSaveRequests(nextRows);
    return current.id;
  } else if (action === 'set_target_period') {
    const nextPeriod = String(data.targetPeriod || '').trim();
    if (!/^\d{4}-\d{2}$/.test(nextPeriod)) {
      throw new Error('Selecciona un período contable válido (AAAA-MM).');
    }
    const nextLabel = formatAccountingPeriodLabel(nextPeriod);
    const activeKey = getActivePeriodKey(community);
    const nextExpItems = data.updateRenderedItems
      ? (current.expenses || []).map((e) =>
          e.isExcessTransferOut || e.fundSource === 'historico_sin_duplicar'
            ? e
            : {
                ...e,
                targetPeriod: nextPeriod,
                targetPeriodLabel: nextLabel,
                periodOrigin: nextPeriod === activeKey ? 'activo' : nextPeriod,
              }
        )
      : current.expenses || [];

    updated = {
      ...current,
      detail: {
        ...current.detail,
        targetPeriod: nextPeriod,
        targetPeriodLabel: nextLabel,
      },
      expenses: nextExpItems,
      revision: Number(current.revision || 1) + 1,
    };
  } else if (action === 'reopen' && current.stage === 'rendida') {
    updated = {
      ...current,
      stage: 'por rendir',
      settlement: null,
      revision: Number(current.revision || 1) + 1,
    };
  } else if (action === 'close' && current.stage === 'por rendir') {
    const spent = (current.expenses || []).reduce((s, e) => s + Number(e.amount || 0), 0);
    if ((current.expenses || []).length === 0) {
      throw new Error('Registra al menos un comprobante rendido antes de cerrar la rendición.');
    }
    const delivered = Number(current.delivery?.amount || 0);
    const netDiff = delivered - spent; // > 0 sobró dinero a devolver; < 0 se gastó más (reembolso); === 0 cuadrado exacto
    const returned = netDiff > 0 ? Math.max(0, Math.round(Number(data.returned ?? 0))) : 0;
    const reimbursed = netDiff < 0 ? Math.max(0, Math.round(Number(data.reimbursed ?? 0))) : 0;
    const returnRef = String(data.returnRef || '').trim();
    const reimburseRef = String(data.reimburseRef || '').trim();
    const balanceDisposition = String(data.balanceDisposition || '').trim();
    const statement = String(data.statement || 'Rendición cuadrada con respaldos').trim();
    const date = String(data.date || '').trim();
    if (!date) {
      throw new Error('Indica la fecha de cierre de la rendición.');
    }
    updated = {
      ...current,
      stage: 'rendida',
      settlement: {
        ...info,
        date,
        delivered,
        spent,
        netDiff,
        returned,
        returnRef,
        reimbursed,
        reimburseRef,
        balanceDisposition,
        statement,
      },
      revision: Number(current.revision || 1) + 1,
    };
  } else {
    throw new Error('Esta operación no corresponde al estado actual de la solicitud.');
  }

  const nextRows = rows.map((r, i) => (i === idx ? updated : r));
  if (typeof onSaveRequests === 'function') onSaveRequests(nextRows);
  return current.id;
}

export async function fundRequestAction(communityId, action, data = {}, context = null) {
  // Usar siempre el almacén sincronizado del espacio de trabajo cuando está presente (soporta Fondo de Operaciones, cuadratura con variaciones e IndexedDB + Supabase workspace sync)
  if (context?.community) {
    if (
      action === 'list' &&
      !Array.isArray(context.community.fundRequests) &&
      supabase &&
      onlineSyncService.getStaffCredentials()?.password
    ) {
      try {
        const login = onlineSyncService.getStaffCredentials();
        const { data: legacyRows, error } = await supabase.rpc('aranpro_funds', {
          p_rut: login.rut,
          p_password: login.password,
          p_community: communityId,
          p_action: 'list',
          p_data: {},
        });
        if (!error && Array.isArray(legacyRows) && legacyRows.length > 0) {
          if (typeof context.onSaveRequests === 'function') context.onSaveRequests(legacyRows);
          return legacyRows;
        }
      } catch {
        // continuar con workspace local
      }
    }
    return runWorkspaceFundAction(action, data, context);
  }

  const login = onlineSyncService.getStaffCredentials();
  if (supabase && login?.password) {
    const { data: result, error } = await supabase.rpc('aranpro_funds', {
      p_rut: login.rut,
      p_password: login.password,
      p_community: communityId,
      p_action: action,
      p_data: data,
    });
    if (!error) return result;
  }
  return runWorkspaceFundAction(action, data, context || {});
}
