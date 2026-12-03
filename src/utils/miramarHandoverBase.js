import { cleanRut } from './formatters';

export const MIRAMAR_NOV_2026_HISTORY_ID = 'hist-miramar-2026-11';

export const MIRAMAR_NOV_2026_EXPENSES = [
  {
    id: 'hexp-miramar-2026-11-1-1',
    period: '2026-11',
    periodLabel: 'Noviembre 2026',
    administrationType: 'previous',
    administrationName: 'Administración Anterior',
    category: '1) Gastos de Administración',
    description: '1.1 Honorarios de Administración',
    provider: 'Administración Anterior',
    providerRut: '',
    documentType: 'Rendición Traspaso',
    documentNumber: 'Ítem 1.1',
    date: '2026-11-30',
    amount: 340731,
    fundSource: 'ordinario',
    status: 'pagado',
    paymentDate: '2026-11-30',
    paymentReference: 'CIERRE-NOV-2026',
    paymentMethod: 'transferencia',
    approvedByCommittee: true,
    approvedAt: '2026-12-01',
    approvedBy: 'Cierre Administración Anterior (01-12-2026)',
    receiptUrl: '',
    receiptNotes: 'Gasto común Noviembre 2026 cerrado por Administración Anterior.'
  },
  {
    id: 'hexp-miramar-2026-11-1-2',
    period: '2026-11',
    periodLabel: 'Noviembre 2026',
    administrationType: 'previous',
    administrationName: 'Administración Anterior',
    category: '1) Gastos de Administración',
    description: '1.2 Banco',
    provider: 'Entidad Bancaria',
    providerRut: '',
    documentType: 'Cargo Bancario',
    documentNumber: 'Ítem 1.2',
    date: '2026-11-30',
    amount: 37778,
    fundSource: 'ordinario',
    status: 'pagado',
    paymentDate: '2026-11-30',
    paymentReference: 'CIERRE-NOV-2026',
    paymentMethod: 'transferencia',
    approvedByCommittee: true,
    approvedAt: '2026-12-01',
    approvedBy: 'Cierre Administración Anterior (01-12-2026)',
    receiptUrl: '',
    receiptNotes: 'Gasto común Noviembre 2026 cerrado por Administración Anterior.'
  },
  {
    id: 'hexp-miramar-2026-11-2-1',
    period: '2026-11',
    periodLabel: 'Noviembre 2026',
    administrationType: 'previous',
    administrationName: 'Administración Anterior',
    category: '2) Gastos de Mantención',
    description: '2.1 Mantención aseo, retiro de basura',
    provider: 'Servicio Aseo y Retiro',
    providerRut: '',
    documentType: 'Rendición Traspaso',
    documentNumber: 'Ítem 2.1',
    date: '2026-11-30',
    amount: 100000,
    fundSource: 'ordinario',
    status: 'pagado',
    paymentDate: '2026-11-30',
    paymentReference: 'CIERRE-NOV-2026',
    paymentMethod: 'transferencia',
    approvedByCommittee: true,
    approvedAt: '2026-12-01',
    approvedBy: 'Cierre Administración Anterior (01-12-2026)',
    receiptUrl: '',
    receiptNotes: 'Gasto común Noviembre 2026 cerrado por Administración Anterior.'
  },
  {
    id: 'hexp-miramar-2026-11-2-2',
    period: '2026-11',
    periodLabel: 'Noviembre 2026',
    administrationType: 'previous',
    administrationName: 'Administración Anterior',
    category: '2) Gastos de Mantención',
    description: '2.2 Mantención área común',
    provider: 'Mantención Áreas Comunes',
    providerRut: '',
    documentType: 'Rendición Traspaso',
    documentNumber: 'Ítem 2.2',
    date: '2026-11-30',
    amount: 50000,
    fundSource: 'ordinario',
    status: 'pagado',
    paymentDate: '2026-11-30',
    paymentReference: 'CIERRE-NOV-2026',
    paymentMethod: 'transferencia',
    approvedByCommittee: true,
    approvedAt: '2026-12-01',
    approvedBy: 'Cierre Administración Anterior (01-12-2026)',
    receiptUrl: '',
    receiptNotes: 'Gasto común Noviembre 2026 cerrado por Administración Anterior.'
  },
  {
    id: 'hexp-miramar-2026-11-2-3',
    period: '2026-11',
    periodLabel: 'Noviembre 2026',
    administrationType: 'previous',
    administrationName: 'Administración Anterior',
    category: '2) Gastos de Mantención',
    description: '2.3 Insumos de aseo y otros mes de octubre y noviembre',
    provider: 'Insumos Aseo',
    providerRut: '',
    documentType: 'Rendición Traspaso',
    documentNumber: 'Ítem 2.3',
    date: '2026-11-30',
    amount: 23500,
    fundSource: 'ordinario',
    status: 'pagado',
    paymentDate: '2026-11-30',
    paymentReference: 'CIERRE-NOV-2026',
    paymentMethod: 'transferencia',
    approvedByCommittee: true,
    approvedAt: '2026-12-01',
    approvedBy: 'Cierre Administración Anterior (01-12-2026)',
    receiptUrl: '',
    receiptNotes: 'Gasto común Noviembre 2026 cerrado por Administración Anterior.'
  },
  {
    id: 'hexp-miramar-2026-11-3-1',
    period: '2026-11',
    periodLabel: 'Noviembre 2026',
    administrationType: 'previous',
    administrationName: 'Administración Anterior',
    category: '3) Gastos de Uso y Consumo',
    description: '3.1 Luz',
    provider: 'CGE / Consumo Eléctrico Común',
    providerRut: '',
    documentType: 'Rendición Traspaso',
    documentNumber: 'Ítem 3.1',
    date: '2026-11-30',
    amount: 66800,
    fundSource: 'ordinario',
    status: 'pagado',
    paymentDate: '2026-11-30',
    paymentReference: 'CIERRE-NOV-2026',
    paymentMethod: 'transferencia',
    approvedByCommittee: true,
    approvedAt: '2026-12-01',
    approvedBy: 'Cierre Administración Anterior (01-12-2026)',
    receiptUrl: '',
    receiptNotes: 'Gasto común Noviembre 2026 cerrado por Administración Anterior.'
  },
  {
    id: 'hexp-miramar-2026-11-3-2',
    period: '2026-11',
    periodLabel: 'Noviembre 2026',
    administrationType: 'previous',
    administrationName: 'Administración Anterior',
    category: '3) Gastos de Uso y Consumo',
    description: '3.2 Agua',
    provider: 'Aguas del Valle / Agua Común',
    providerRut: '',
    documentType: 'Rendición Traspaso',
    documentNumber: 'Ítem 3.2',
    date: '2026-11-30',
    amount: 23975,
    fundSource: 'ordinario',
    status: 'pagado',
    paymentDate: '2026-11-30',
    paymentReference: 'CIERRE-NOV-2026',
    paymentMethod: 'transferencia',
    approvedByCommittee: true,
    approvedAt: '2026-12-01',
    approvedBy: 'Cierre Administración Anterior (01-12-2026)',
    receiptUrl: '',
    receiptNotes: 'Gasto común Noviembre 2026 cerrado por Administración Anterior.'
  },
  {
    id: 'hexp-miramar-2026-11-3-3',
    period: '2026-11',
    periodLabel: 'Noviembre 2026',
    administrationType: 'previous',
    administrationName: 'Administración Anterior',
    category: '3) Gastos de Uso y Consumo',
    description: '3.3 Internet cámaras',
    provider: 'Servicio Internet CCTV',
    providerRut: '',
    documentType: 'Rendición Traspaso',
    documentNumber: 'Ítem 3.3',
    date: '2026-11-30',
    amount: 10000,
    fundSource: 'ordinario',
    status: 'pagado',
    paymentDate: '2026-11-30',
    paymentReference: 'CIERRE-NOV-2026',
    paymentMethod: 'transferencia',
    approvedByCommittee: true,
    approvedAt: '2026-12-01',
    approvedBy: 'Cierre Administración Anterior (01-12-2026)',
    receiptUrl: '',
    receiptNotes: 'Gasto común Noviembre 2026 cerrado por Administración Anterior.'
  },
  {
    id: 'hexp-miramar-2026-11-4-1',
    period: '2026-11',
    periodLabel: 'Noviembre 2026',
    administrationType: 'previous',
    administrationName: 'Administración Anterior',
    category: '4) Gastos Extraordinarios',
    description: '4.1 Visita y revisión de portón (cambio de baterías fotocelda)',
    provider: 'Servicio Técnico Portón',
    providerRut: '',
    documentType: 'Rendición Traspaso',
    documentNumber: 'Ítem 4.1',
    date: '2026-11-30',
    amount: 10000,
    fundSource: 'ordinario',
    status: 'pagado',
    paymentDate: '2026-11-30',
    paymentReference: 'CIERRE-NOV-2026',
    paymentMethod: 'transferencia',
    approvedByCommittee: true,
    approvedAt: '2026-12-01',
    approvedBy: 'Cierre Administración Anterior (01-12-2026)',
    receiptUrl: '',
    receiptNotes: 'Gasto común Noviembre 2026 cerrado por Administración Anterior.'
  }
];

export function isMiramarCommunity(c) {
  if (!c) return false;
  const rut = cleanRut(c.communityRut || c.bankInfo?.rut || c.rut || '');
  if (rut === '651743516') return true;
  return /miramar/i.test(String(c.name || ''));
}

/**
 * Inyecta de manera 100% NO DESTRUCTIVA el respaldo histórico de Noviembre 2026
 * de Condominio Miramar ($662.784 + $66.278 Fondo Reserva 10% = $729.062),
 * sin tocar unidades, pagos, abonos (ej. Casa 4), comité ni el período activo de Diciembre.
 */
export function ensureMiramarNovember2026Historical(communities) {
  if (!Array.isArray(communities)) return communities;

  let changed = false;
  const next = communities.map((c) => {
    if (!isMiramarCommunity(c)) return c;

    if (c.miramarNov2026Seeded) {
      return c;
    }

    const existingHist = Array.isArray(c.historicalExpenses) ? c.historicalExpenses : [];
    const existingPeriods = Array.isArray(c.periodHistory) ? c.periodHistory : [];

    const hasSeededHistory = existingPeriods.some((p) => p?.id === MIRAMAR_NOV_2026_HISTORY_ID);
    const hasNovExpenses = existingHist.some((e) => e?.period === '2026-11');

    if (hasSeededHistory && hasNovExpenses) {
      changed = true;
      return { ...c, miramarNov2026Seeded: true };
    }

    changed = true;
    const otherHistExpenses = existingHist.filter((e) => e?.period !== '2026-11');
    const otherPeriodHistory = existingPeriods.filter((p) => !(p?.year === 2026 && p?.month === 11));
    const unitsCount = Array.isArray(c.units) && c.units.length > 0 ? c.units.length : 32;

    const novHistoryEntry = {
      id: MIRAMAR_NOV_2026_HISTORY_ID,
      month: 11,
      year: 2026,
      closedAt: '2026-12-01',
      dueDate: '2026-12-15',
      originType: 'previous_admin',
      closedByAdminName: 'Administración Anterior',
      handoverNote:
        'Gasto común del mes de Noviembre 2026 emitido el 01-12-2026 por la Administración Anterior (pagar hasta 15-12-2026). Publicado como respaldo informativo del saldo en cobro mientras Diciembre 2026 se gestiona bajo metodología ARANPRO.',
      reserveFundPercentage: 10,
      totalExpenses: 662784,
      reserveFundExpenses: 0,
      reserveFundAmount: 66278,
      grandTotal: 729062,
      totalCollected: 0,
      unitsPaidCount: 0,
      unitsCount,
      expenseChecks: {
        totalExpensesCount: MIRAMAR_NOV_2026_EXPENSES.length,
        backedCount: 0,
        approvedCount: MIRAMAR_NOV_2026_EXPENSES.length
      }
    };

    const mergedPeriods = [novHistoryEntry, ...otherPeriodHistory].sort((a, b) => {
      if (b.year !== a.year) return b.year - a.year;
      return b.month - a.month;
    });

    return {
      ...c,
      miramarNov2026Seeded: true,
      historicalExpenses: [...MIRAMAR_NOV_2026_EXPENSES, ...otherHistExpenses],
      periodHistory: mergedPeriods
    };
  });

  return changed ? next : communities;
}

/**
 * Mientras el período actual (ej. Diciembre 2026) está en proceso y aún no ha sido emitido por ARANPRO
 * (sin gastos cargados todavía en el período activo), permite respaldar las Colillas y Rendiciones
 * mostrando automáticamente el último cierre de traspaso de la Administración Anterior (ej. Noviembre 2026).
 * En cuanto ARANPRO emita/cierre Diciembre, esta base cede automáticamente el paso al cobro ARANPRO.
 */
export function resolveHandoverBillingBase(community, activeTotals) {
  if (!community) {
    return { isHandoverBaseActive: false, baseHistory: null, billCommunity: community, billTotals: activeTotals };
  }

  const activeExpenses = community.expenses || [];
  const isCurrentIssued = community.activePeriod?.status === 'EMITIDO' && activeExpenses.length > 0;
  if (isCurrentIssued || activeExpenses.length > 0) {
    return { isHandoverBaseActive: false, baseHistory: null, billCommunity: community, billTotals: activeTotals };
  }

  const pHistory = Array.isArray(community.periodHistory) ? community.periodHistory : [];
  const latestPrev = [...pHistory]
    .filter((p) => p?.originType === 'previous_admin')
    .sort((a, b) => (b.year !== a.year ? b.year - a.year : b.month - a.month))[0];

  if (!latestPrev) {
    return { isHandoverBaseActive: false, baseHistory: null, billCommunity: community, billTotals: activeTotals };
  }

  const pKey = `${latestPrev.year}-${String(latestPrev.month).padStart(2, '0')}`;
  const prevExpenses = (community.historicalExpenses || []).filter((e) => e.period === pKey);
  if (prevExpenses.length === 0) {
    return { isHandoverBaseActive: false, baseHistory: null, billCommunity: community, billTotals: activeTotals };
  }

  const billCommunity = {
    ...community,
    reserveFundPercentage: latestPrev.reserveFundPercentage ?? community.reserveFundPercentage ?? 5,
    reportClosedAt: latestPrev.closedAt || `${pKey}-30`,
    expenses: prevExpenses,
    activePeriod: {
      month: latestPrev.month,
      year: latestPrev.year,
      dueDate: latestPrev.dueDate || community.activePeriod?.dueDate || '2026-12-15',
      status: 'CERRADO ADMIN. ANTERIOR',
      originType: 'previous_admin',
      closedByAdminName: latestPrev.closedByAdminName || 'Administración Anterior',
      handoverNote:
        latestPrev.handoverNote ||
        'Gasto común cerrado por la Administración Anterior; recaudación gestionada por ARANPRO.'
    }
  };

  const billTotals = {
    ...(activeTotals || {}),
    totalExpenses: latestPrev.totalExpenses,
    reserveFundPercentage: latestPrev.reserveFundPercentage ?? 10,
    reserveFundAmount: latestPrev.reserveFundAmount,
    grandTotal: latestPrev.grandTotal
  };

  return {
    isHandoverBaseActive: true,
    baseHistory: latestPrev,
    basePeriodKey: pKey,
    billCommunity,
    billTotals
  };
}
