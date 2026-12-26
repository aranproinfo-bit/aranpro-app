import { supabase } from './supabase';
import { onlineSyncService } from './onlineSyncService';

const cleanId = (id) => String(id || '').replace(/^hexp-/, '');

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
  const targetId = cleanId(entry?.id);
  return pool.some((e) => (
    cleanId(e.id) === targetId &&
    Number(e.amount) === Number(entry.amount) &&
    String(e.provider || 'Comunidad') === String(entry.provider || 'Comunidad')
  ));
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
    const fundSource = item?.fundSource === 'fondo_reserva' ? 'fondo_reserva' : 'ordinario';
    const sourceExpenseId = item?.sourceExpenseId ? String(item.sourceExpenseId) : '';
    const category = item?.category ? String(item.category) : '';
    const provider = item?.provider ? String(item.provider) : '';
    const documentNumber = item?.documentNumber ? String(item.documentNumber) : '';
    return {
      concept,
      amount,
      fundSource,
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
    throw new Error('Falta activar las solicitudes de fondos en Supabase.');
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

  if (action === 'create') {
    const detail = buildRequestDetail(data, context?.actor);
    const { folio, folioSeq } = nextCorrelativeFolio(rows, detail.date);
    const id = data.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `sf-${Date.now()}`);
    const newRow = {
      id,
      folio,
      folioSeq,
      stage: 'solicitada',
      revision: 1,
      detail,
      decision: null,
      delivery: null,
      settlement: null,
      signed: false,
      signedPdf: '',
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
    if (current.stage !== 'solicitada') {
      throw new Error('Solo se pueden eliminar solicitudes en borrador antes de ser resueltas por el comité.');
    }
    const nextRows = rows.filter((r) => r.id !== current.id);
    if (typeof onSaveRequests === 'function') onSaveRequests(nextRows);
    return '';
  }

  const info = {
    actor: context?.actor || current.detail?.responsible || 'Administración',
    recordedAt: new Date().toISOString(),
  };

  let updated = { ...current };

  if (action === 'update' && current.stage === 'solicitada') {
    const detail = buildRequestDetail(data, context?.actor);
    updated = {
      ...current,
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
      signed: Boolean(data.pdf),
      signedPdf: data.pdf || '',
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
      amount > Number(current.decision?.amount || 0) ||
      !reference ||
      !bank ||
      !['Cheque', 'Transferencia'].includes(method) ||
      !date ||
      date < current.decision.date
    ) {
      throw new Error('Revisa fecha, banco, referencia y monto entregado.');
    }
    const dup = rows.some((r) => (
      r.id !== current.id &&
      r.delivery &&
      String(r.delivery.reference || '').trim().toLowerCase() === reference.toLowerCase() &&
      String(r.delivery.bank || '').trim().toLowerCase() === bank.toLowerCase() &&
      r.delivery.method === method
    ));
    if (dup) throw new Error('Este comprobante o referencia ya está registrado. Actualiza el listado.');

    updated = {
      ...current,
      stage: 'por rendir',
      delivery: { ...info, date, reference, method, bank, amount },
      revision: Number(current.revision || 1) + 1,
    };
  } else if (action === 'link' && current.stage === 'por rendir') {
    const linkedId = cleanId(data.expenseId);
    const eligible = pool.find((e) => cleanId(e.id) === linkedId);
    if (!eligible || Number(eligible.amount || 0) <= 0) {
      throw new Error('Selecciona un gasto válido de la nómina o del histórico.');
    }
    if (!(current.detail.items || []).some((i) => i.concept === data.concept)) {
      throw new Error('Selecciona una partida solicitada.');
    }
    const alreadyUsed = rows.some((r) => (r.expenses || []).some((e) => cleanId(e.id) === linkedId));
    if (alreadyUsed) {
      throw new Error('Este comprobante o gasto ya está vinculado a una solicitud. Actualiza el listado.');
    }
    const spent = (current.expenses || []).reduce((s, e) => s + Number(e.amount || 0), 0);
    if (spent + Number(eligible.amount) > Number(current.delivery?.amount || 0)) {
      throw new Error('El gasto supera el saldo entregado disponible en esta solicitud.');
    }
    const entry = {
      ...info,
      id: linkedId,
      concept: data.concept,
      amount: Number(eligible.amount),
      fundSource: eligible.fundSource === 'fondo_reserva' ? 'fondo_reserva' : 'ordinario',
      periodOrigin: eligible.period || 'activo',
      description: eligible.description || '',
      documentNumber: eligible.documentNumber || 'S/N',
      date: eligible.date || current.detail.date,
      provider: eligible.provider || 'Comunidad',
      receipt: { url: eligible.receiptUrl || '', name: eligible.fileName || 'Respaldo' },
      matches: true,
    };
    updated = {
      ...current,
      expenses: [...(current.expenses || []), entry],
      revision: Number(current.revision || 1) + 1,
    };
  } else if (action === 'unlink' && current.stage === 'por rendir') {
    const targetId = cleanId(data.expenseId);
    const nextExpenses = (current.expenses || []).filter((e) => cleanId(e.id) !== targetId);
    if (nextExpenses.length === (current.expenses || []).length) {
      throw new Error('El gasto no está vinculado.');
    }
    updated = {
      ...current,
      expenses: nextExpenses,
      revision: Number(current.revision || 1) + 1,
    };
  } else if (action === 'close' && current.stage === 'por rendir') {
    const spent = (current.expenses || []).reduce((s, e) => s + Number(e.amount || 0), 0);
    const mismatch = (current.expenses || []).some((e) => !matchesPoolExpense(pool, e));
    if (mismatch) {
      throw new Error('Un comprobante cambió en la nómina. Revisa la rendición antes de cerrar.');
    }
    const expectedReturn = Number(current.delivery?.amount || 0) - spent;
    const returned = Math.round(Number(data.returned ?? -1));
    const returnRef = String(data.returnRef || '').trim();
    const statement = String(data.statement || '').trim();
    const date = String(data.date || '').trim();
    if (
      returned !== expectedReturn ||
      (expectedReturn > 0 && !returnRef) ||
      !statement ||
      !date ||
      date < current.delivery.date
    ) {
      throw new Error('Coteja la cartola y registra la devolución exacta del saldo antes del cierre.');
    }
    updated = {
      ...current,
      stage: 'rendida',
      settlement: { ...info, date, returned: expectedReturn, returnRef, statement },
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
    const isMissingBackend =
      error.code === 'PGRST202' ||
      error.code === '42883' ||
      error.code === '42P01' ||
      /aranpro_funds|schema cache|fund_requests/i.test(String(error.message || ''));
    if (!isMissingBackend) {
      if (error.code === '23505') throw new Error('Este comprobante o referencia ya está registrado. Actualiza el listado.');
      if (error.code === 'P0002') throw new Error('El registro aún no está sincronizado. Actualiza y vuelve a intentar.');
      throw new Error(error.message);
    }
  }
  return runWorkspaceFundAction(action, data, context || {});
}
