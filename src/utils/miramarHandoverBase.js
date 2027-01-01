import { cleanRut } from './formatters.js';
import { getUnitFinancials } from './unitFinancials.js';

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

  return reconcileMiramarNovToDecRollover(changed ? next : communities);
}

/**
 * Repara de forma idempotente (una sola vez) el cruce de emisión de Diciembre 2026 en Condominio Miramar
 * donde `issueMonthlyBilling` reemplazó la cuota heredada de Noviembre ($22.783) por la de Diciembre ($25.739)
 * conservando `paidAmount` del ciclo de Noviembre, lo que descontaba dos veces los pagos anteriores.
 *
 * - Consolida cada unidad con su saldo real al cierre de Noviembre (`22783 + previousDebt - creditBalance - paidAmount`)
 *   en `previousDebt` / `creditBalance`, dejando `paidAmount = 0` para el nuevo cobro de Diciembre ($25.739).
 * - Archiva los comprobantes `REC-2026-001..025` en el período histórico `2026-11` (`hist-miramar-2026-11`) con sus
 *   32 `allocationRows` y `totalCollected`, y traslada ese efectivo recaudado a `initialBankBalance` sin duplicarlo.
 */
export function reconcileMiramarNovToDecRollover(communities) {
  if (!Array.isArray(communities)) return communities;

  let changed = false;
  const next = communities.map((c) => {
    if (!isMiramarCommunity(c)) return c;
    if (c.miramarNov2026RolloverFixed) return c;

    const ap = c.activePeriod || {};
    const units = Array.isArray(c.units) ? c.units : [];
    const hasResidualNovPayments =
      ap.year === 2026 &&
      ap.month === 12 &&
      ap.status === 'EMITIDO' &&
      units.length === 32 &&
      units.some((u) => Number(u.currentCharge) !== 22783 && Number(u.currentCharge) > 0) &&
      units.some((u) => Number(u.paidAmount) === 22783 || Number(u.paidAmount) === 45483 || Number(u.paidAmount) === 47277);

    if (!hasResidualNovPayments) {
      return c;
    }

    changed = true;
    const NOV_QUOTA = 22783;
    let novTotalCollected = 0;
    let novUnitsPaidCount = 0;
    const novAllocationRows = [];

    const rolledUnits = units.map((u) => {
      const prevBeforeNov = Number(u.previousDebt) || 0;
      const credBeforeNov = Number(u.creditBalance) || 0;
      const paidInNov = Number(u.paidAmount) || 0;
      const netNovBilled = NOV_QUOTA + prevBeforeNov - credBeforeNov;
      const diffAfterNov = netNovBilled - paidInNov;
      const nextPreviousDebt = diffAfterNov > 0 ? Math.round(diffAfterNov) : 0;
      const nextCreditBalance = diffAfterNov < 0 ? Math.round(Math.abs(diffAfterNov)) : 0;

      novTotalCollected += paidInNov;
      if (nextPreviousDebt === 0) novUnitsPaidCount += 1;

      novAllocationRows.push({
        unitId: u.id,
        number: u.number,
        tower: u.tower || '',
        owner: u.owner,
        sharePercentage: u.sharePercentage,
        currentCharge: NOV_QUOTA,
        extraCharge: 0,
        previousDebt: prevBeforeNov > 0 ? prevBeforeNov : 0,
        repactedInstallment: 0,
        creditBalance: prevBeforeNov < 0 ? Math.abs(prevBeforeNov) + credBeforeNov : credBeforeNov,
        paidAmount: paidInNov,
        pendingDebt: nextPreviousDebt,
        favorBalance: nextCreditBalance
      });

      return {
        ...u,
        previousDebt: nextPreviousDebt,
        creditBalance: nextCreditBalance,
        paidAmount: 0,
        paid: false
      };
    });

    const archivedReports = (c.paymentReports || []).map((p) => ({
      ...p,
      archivedInPeriod: '2026-11',
      accountingPeriod: '2026-11',
      ...(p.accountSnapshot
        ? { accountSnapshot: { ...p.accountSnapshot, period: '2026-11' } }
        : {})
    }));

    const updatedPeriodHistory = (c.periodHistory || []).map((ph) => {
      if (ph?.year === 2026 && ph?.month === 11) {
        return {
          ...ph,
          totalCollected: novTotalCollected,
          unitsPaidCount: novUnitsPaidCount,
          allocationRows: novAllocationRows
        };
      }
      return ph;
    });

    const currentInitBank = parseFloat(c.initialBankBalance) || 0;

    return {
      ...c,
      miramarNov2026RolloverFixed: true,
      initialBankBalance: currentInitBank === 0 ? novTotalCollected : currentInitBank,
      units: rolledUnits,
      paymentReports: archivedReports,
      periodHistory: updatedPeriodHistory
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
  const passthroughFin = (_u, f) => f;
  if (!community) {
    return {
      isHandoverBaseActive: false,
      baseHistory: null,
      billCommunity: community,
      billTotals: activeTotals,
      resolveUnitFin: passthroughFin
    };
  }

  // Mientras el nuevo período (ej. Enero 2027) está EN PROCESO / BORRADOR y aún no ha sido EMITIDO,
  // la colilla vigente en cobro es la del último período cerrado (ej. Diciembre 2026), aunque Enero ya tenga ítems precargados.
  const isCurrentIssued = community.activePeriod?.status === 'EMITIDO';
  if (isCurrentIssued) {
    return {
      isHandoverBaseActive: false,
      baseHistory: null,
      billCommunity: community,
      billTotals: activeTotals,
      resolveUnitFin: passthroughFin
    };
  }

  const pHistory = Array.isArray(community.periodHistory) ? community.periodHistory : [];
  const latestPrev = [...pHistory]
    .filter((p) => p?.year && p?.month)
    .sort((a, b) => (b.year !== a.year ? b.year - a.year : b.month - a.month))[0];

  if (!latestPrev) {
    return {
      isHandoverBaseActive: false,
      baseHistory: null,
      billCommunity: community,
      billTotals: activeTotals,
      resolveUnitFin: passthroughFin
    };
  }

  const pKey = `${latestPrev.year}-${String(latestPrev.month).padStart(2, '0')}`;
  const prevExpenses = (community.historicalExpenses || []).filter((e) => e.period === pKey);
  if (prevExpenses.length === 0) {
    return {
      isHandoverBaseActive: false,
      baseHistory: null,
      billCommunity: community,
      billTotals: activeTotals,
      resolveUnitFin: passthroughFin
    };
  }

  const isPrevAdmin = latestPrev.originType === 'previous_admin';
  const fallbackDueDate =
    isMiramarCommunity(community) && latestPrev.year === 2026 && latestPrev.month === 12
      ? '2027-01-31'
      : community.activePeriod?.dueDate || '2026-12-15';

  const billCommunity = {
    ...community,
    reserveFundPercentage: latestPrev.reserveFundPercentage ?? community.reserveFundPercentage ?? 5,
    reportClosedAt: latestPrev.closedAt || `${pKey}-30`,
    expenses: prevExpenses,
    activePeriod: {
      month: latestPrev.month,
      year: latestPrev.year,
      dueDate: latestPrev.dueDate || fallbackDueDate,
      status: isPrevAdmin ? 'CERRADO ADMIN. ANTERIOR' : 'EMITIDO',
      originType: isPrevAdmin ? 'previous_admin' : 'current',
      closedByAdminName: latestPrev.closedByAdminName || (isPrevAdmin ? 'Administración Anterior' : 'ARANPRO'),
      handoverNote:
        latestPrev.handoverNote ||
        (isPrevAdmin
          ? 'Gasto común cerrado por la Administración Anterior; recaudación gestionada por ARANPRO.'
          : 'Liquidación oficial del último período cerrado vigente en proceso de recaudación.')
    }
  };

  const billTotals = {
    ...(activeTotals || {}),
    totalExpenses: latestPrev.totalExpenses,
    reserveFundPercentage: latestPrev.reserveFundPercentage ?? 5,
    reserveFundAmount: latestPrev.reserveFundAmount,
    grandTotal: latestPrev.grandTotal
  };

  const allocRows = Array.isArray(latestPrev.allocationRows) ? latestPrev.allocationRows : [];
  const resolveUnitFin = (unit, liveFin) => {
    if (!unit) return liveFin;
    const archRow = allocRows.find((r) =>
      r.unitId ? r.unitId === unit.id : String(r.number) === String(unit.number)
    );
    if (!archRow) return liveFin || getUnitFinancials(unit);

    const billCurrentCharge = Number(archRow.currentCharge) || 0;
    const archExtra = Number(archRow.extraCharge) || 0;
    const liveExtra = Number(unit.extraCharge) || 0;
    const billExtraCharge = archExtra + liveExtra;
    const repactedAtClose = Number(archRow.repactedInstallment) || 0;

    // Al cerrar el mes, unit.previousDebt recibió el total pendiente al cierre (cuota del mes cerrado + deuda previa).
    // Desglosamos aquí la cuota del mes cerrado vs la deuda anterior real para que la colilla muestre ambos conceptos por separado.
    const liveNetOpening = (Number(unit.previousDebt) || 0) - (Number(unit.creditBalance) || 0);
    const prePeriodNet = liveNetOpening - (billCurrentCharge + archExtra + repactedAtClose);
    const billPreviousDebt = prePeriodNet > 0 ? Math.round(prePeriodNet) : 0;
    const billCreditBalance = prePeriodNet < 0 ? Math.round(Math.abs(prePeriodNet)) : 0;

    return getUnitFinancials({
      ...unit,
      currentCharge: billCurrentCharge,
      extraCharge: billExtraCharge,
      previousDebt: billPreviousDebt,
      creditBalance: billCreditBalance,
      paidAmount: Number(unit.paidAmount) || 0
    });
  };

  return {
    isHandoverBaseActive: true,
    baseHistory: latestPrev,
    basePeriodKey: pKey,
    billCommunity,
    billTotals,
    resolveUnitFin
  };
}
