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

const getCommunityExpensePool = (community) => [
  ...(Array.isArray(community?.expenses) ? community.expenses : []),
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
  const targetId = cleanId(entry?.id);
  return pool.some(
    (e) =>
      cleanId(e.id) === targetId &&
      Number(e.amount) === Number(entry.amount)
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

  return {
    date,
    purpose,
    responsible,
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
    const live = pool.find((e) => cleanId(e.id) === cleanId(data.expenseId));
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
    const concept = String(data.concept || eligible.description || 'Gasto rendido').trim();
    const alreadyUsed =
      !data.directEntry &&
      rows.some((r) => (r.expenses || []).some((e) => !e.directOnly && cleanId(e.id) === linkedId));
    if (alreadyUsed) {
      throw new Error('Este comprobante ya está vinculado a una solicitud.');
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

    const entry = {
      ...info,
      id: linkedId || `rend-${Date.now()}`,
      itemIndex: typeof data.itemIndex === 'number' ? data.itemIndex : undefined,
      concept,
      requestedAmount,
      amount: Math.round(Number(eligible.amount)),
      variance: Math.round(Number(eligible.amount)) - requestedAmount,
      requestedFundSource,
      fundSource: finalFundSource,
      directOnly: Boolean(data.directEntry),
      periodOrigin: eligible.period || 'activo',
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
  } else if (action === 'unlink' && (current.stage === 'por rendir' || current.stage === 'rendida')) {
    const targetId = cleanId(data.expenseId);
    const nextExpenses = (current.expenses || []).filter((e) => cleanId(e.id) !== targetId);
    if (nextExpenses.length === (current.expenses || []).length) {
      throw new Error('El comprobante no está vinculado.');
    }
    updated = {
      ...current,
      stage: 'por rendir',
      settlement: null,
      expenses: nextExpenses,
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
