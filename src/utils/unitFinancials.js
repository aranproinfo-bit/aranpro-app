export const getUnitFinancials = (unit) => {
  if (!unit) {
    return {
      currentCharge: 0,
      extraCharge: 0,
      previousDebt: 0,
      creditBalance: 0,
      repactacionActive: false,
      repactedInstallment: 0,
      repactacionTotal: 0,
      repactacionPaidInstallments: 0,
      repactacionTotalInstallments: 0,
      repactacionAlreadyPaidAmount: 0,
      repactacionRemainingBeforeThisMonth: 0,
      repactacionRemainingAfterThisMonth: 0,
      grossPeriodCharge: 0,
      totalBilledThisPeriod: 0,
      paidAmount: 0,
      netDifference: 0,
      pendingDebt: 0,
      favorBalance: 0,
      isFullyPaid: true
    };
  }

  const currentCharge = parseFloat(unit.currentCharge) || 0;
  const extraCharge = parseFloat(unit.extraCharge) || 0;
  const previousDebt = parseFloat(unit.previousDebt) || 0;
  const creditBalance = parseFloat(unit.creditBalance) || 0;

  const repactacionActive = Boolean(unit.repactacion?.active);
  const repactacionTotal = repactacionActive ? (parseFloat(unit.repactacion?.totalHistoricalDebt) || 0) : 0;
  const repactedInstallment = repactacionActive ? (parseFloat(unit.repactacion?.installmentAmount) || 0) : 0;
  const repactacionTotalInstallments = repactacionActive ? (parseInt(unit.repactacion?.totalInstallments) || 0) : 0;
  const repactacionPaidInstallments = repactacionActive ? (parseInt(unit.repactacion?.paidInstallments) || 0) : 0;
  const repactacionAlreadyPaidAmount = repactacionPaidInstallments * repactedInstallment;
  const repactacionRemainingBeforeThisMonth = Math.max(0, repactacionTotal - repactacionAlreadyPaidAmount);
  const currentInstallmentDue = repactacionActive && repactacionRemainingBeforeThisMonth > 0
    ? Math.min(repactedInstallment, repactacionRemainingBeforeThisMonth)
    : 0;

  // Total exigible en la colilla del mes (Gasto del mes + Cobro Extra + Saldo Anterior + Cuota Repactada - Saldo a Favor anterior)
  const grossPeriodCharge = currentCharge + extraCharge + previousDebt + currentInstallmentDue;
  const totalBilledThisPeriod = Math.max(0, grossPeriodCharge - creditBalance);
  const leftoverCreditFromBefore = Math.max(0, creditBalance - grossPeriodCharge);

  const paidAmount = parseFloat(unit.paidAmount) || 0;
  const netDifference = totalBilledThisPeriod - paidAmount;

  const pendingDebt = netDifference > 0 ? netDifference : 0;
  const favorBalance = netDifference < 0
    ? Math.abs(netDifference) + leftoverCreditFromBefore
    : leftoverCreditFromBefore;

  const isFullyPaid = pendingDebt === 0 && (totalBilledThisPeriod > 0 ? paidAmount >= totalBilledThisPeriod : true);

  const repactacionRemainingAfterThisMonth = isFullyPaid && currentInstallmentDue > 0
    ? Math.max(0, repactacionRemainingBeforeThisMonth - currentInstallmentDue)
    : repactacionRemainingBeforeThisMonth;

  // Antigüedad de la deuda en meses (1 mes, 2 meses, 3 meses o más)
  let monthsInDebt = 0;
  if (pendingDebt > 0) {
    const baseMonthlyQuota = currentCharge > 0 ? currentCharge : 40000;
    if (previousDebt <= 0) {
      monthsInDebt = 1; // Solo debe la cuota del mes en curso
    } else {
      const pastQuotasOwed = Math.ceil(previousDebt / baseMonthlyQuota);
      monthsInDebt = Math.max(1, 1 + pastQuotasOwed);
    }
  }

  return {
    currentCharge,
    extraCharge,
    previousDebt,
    creditBalance,
    repactacionActive,
    repactedInstallment: currentInstallmentDue,
    repactacionTotal,
    repactacionPaidInstallments,
    repactacionTotalInstallments,
    repactacionAlreadyPaidAmount,
    repactacionRemainingBeforeThisMonth,
    repactacionRemainingAfterThisMonth,
    grossPeriodCharge,
    totalBilledThisPeriod,
    paidAmount,
    netDifference,
    pendingDebt,
    favorBalance,
    isFullyPaid,
    monthsInDebt
  };
};
