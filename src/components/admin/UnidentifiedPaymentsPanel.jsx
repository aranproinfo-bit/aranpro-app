import React, { useState, useMemo, useEffect } from 'react';
import { useCommunity } from '../../context/CommunityContext';
import { formatCLP, formatDate } from '../../utils/formatters';
import { AranproConfirmModal } from '../common/AranproConfirmModal';
import {
  HelpCircle,
  Plus,
  Search,
  CheckCircle2,
  Home,
  Edit3,
  Trash2,
  Eye,
  Upload,
  X,
  Printer,
  Mail,
  Landmark,
  Sparkles,
  Clock,
  ArrowRight
} from 'lucide-react';

const BANK_OPTIONS = [
  'Transferencia Bancaria',
  'Banco Santander',
  'BancoEstado / CajaVecina',
  'Banco de Chile / Edwards',
  'Banco BCI / MACH',
  'Scotiabank',
  'Banco Itaú',
  'Banco Falabella',
  'Banco BICE / Security',
  'Depósito en Efectivo / Sucursal',
  'Otro Medio Bancario'
];

const getUnitLabelSingular = (type) => {
  if (type === 'Edificio') return 'Depto.';
  if (type === 'Locales Comerciales') return 'Local';
  if (type === 'Oficinas') return 'Oficina';
  if (type === 'Parcelas') return 'Parcela';
  return 'Casa';
};

export function UnidentifiedPaymentsPanel({
  community,
  onOpenPaymentReceipt,
  onSendPaymentReceiptEmail,
  externalPrefill = null,
  onClearExternalPrefill,
  compact = false
}) {
  const {
    getUnitFinancials,
    setActiveReceipt,
    registerUnidentifiedPayment,
    updateUnidentifiedPayment,
    deleteUnidentifiedPayment,
    assignUnidentifiedPaymentToUnit
  } = useCommunity();

  const [activeListTab, setActiveListTab] = useState('PENDING'); // 'PENDING' | 'ASSIGNED'
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [assigningItem, setAssigningItem] = useState(null);
  const [itemPendingDelete, setItemPendingDelete] = useState(null);
  const [feedbackBanner, setFeedbackBanner] = useState(null);

  const defaultDate = () => new Date().toISOString().split('T')[0];

  const [formState, setFormState] = useState({
    amount: '',
    date: defaultDate(),
    bank: community?.bankInfo?.bank || 'Transferencia Bancaria',
    transferNumber: '',
    senderName: '',
    senderRut: '',
    rawGlosa: '',
    notes: '',
    receiptImg: '',
    fileName: ''
  });
  const [formError, setFormError] = useState('');

  // Estado del modal de asignación a unidad
  const [unitSearch, setUnitSearch] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [assignPayerName, setAssignPayerName] = useState('');
  const [assignNotes, setAssignNotes] = useState('');
  const [saveHabitualPayer, setSaveHabitualPayer] = useState(true);
  const [assignError, setAssignError] = useState('');

  const unitLabel = getUnitLabelSingular(community?.type);

  const allUnidentified = useMemo(
    () => (Array.isArray(community?.unidentifiedPayments) ? community.unidentifiedPayments : []),
    [community?.unidentifiedPayments]
  );

  const pendingList = useMemo(
    () => allUnidentified.filter((item) => item && item.status === 'POR_IDENTIFICAR'),
    [allUnidentified]
  );

  const assignedList = useMemo(
    () => allUnidentified.filter((item) => item && item.status === 'ASIGNADO'),
    [allUnidentified]
  );

  const pendingTotal = useMemo(
    () => pendingList.reduce((acc, item) => acc + (parseFloat(item.amount) || 0), 0),
    [pendingList]
  );

  // Abrir formulario precargado desde "Registro Rápido de Cartola" o "Subir Cartola Auto-Match"
  useEffect(() => {
    if (!externalPrefill) return;
    setEditingItem(null);
    setFormError('');
    setFormState({
      amount: externalPrefill.amount ? String(externalPrefill.amount) : '',
      date: externalPrefill.date || defaultDate(),
      bank: externalPrefill.bank || community?.bankInfo?.bank || 'Transferencia Bancaria',
      transferNumber: externalPrefill.transferNumber || '',
      senderName: externalPrefill.senderName || '',
      senderRut: externalPrefill.senderRut || '',
      rawGlosa: externalPrefill.rawGlosa || '',
      notes: externalPrefill.notes || '',
      receiptImg: '',
      fileName: ''
    });
    setShowFormModal(true);
    if (onClearExternalPrefill) onClearExternalPrefill();
  }, [externalPrefill, community?.bankInfo?.bank, onClearExternalPrefill]);

  const openCreateModal = () => {
    setEditingItem(null);
    setFormError('');
    setFormState({
      amount: '',
      date: defaultDate(),
      bank: community?.bankInfo?.bank || 'Transferencia Bancaria',
      transferNumber: '',
      senderName: '',
      senderRut: '',
      rawGlosa: '',
      notes: '',
      receiptImg: '',
      fileName: ''
    });
    setShowFormModal(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFormError('');
    setFormState({
      amount: String(item.amount || ''),
      date: item.date || defaultDate(),
      bank: item.bank || community?.bankInfo?.bank || 'Transferencia Bancaria',
      transferNumber: item.transferNumber || '',
      senderName: item.senderName || '',
      senderRut: item.senderRut || '',
      rawGlosa: item.rawGlosa || '',
      notes: item.notes || '',
      receiptImg: item.receiptImg || '',
      fileName: item.fileName || ''
    });
    setShowFormModal(true);
  };

  const handleFileAttachment = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      setFormState((prev) => ({
        ...prev,
        receiptImg: String(evt.target?.result || ''),
        fileName: file.name
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveForm = (e) => {
    if (e) e.preventDefault();
    const numericAmount = Math.round(parseFloat(formState.amount) || 0);
    if (numericAmount <= 0) {
      setFormError('Ingresa un monto válido mayor a $0.');
      return;
    }
    if (!formState.date) {
      setFormError('Selecciona la fecha en que aparece el abono en la cartola.');
      return;
    }

    if (editingItem) {
      updateUnidentifiedPayment(community.id, editingItem.id, {
        ...formState,
        amount: numericAmount
      });
      setFeedbackBanner({
        tone: 'emerald',
        text: `Pago por identificar ${editingItem.folio} actualizado correctamente (${formatCLP(numericAmount)}).`
      });
    } else {
      const res = registerUnidentifiedPayment(community.id, {
        ...formState,
        amount: numericAmount
      });
      if (!res?.ok) {
        setFormError(res?.error || 'No se pudo registrar el pago.');
        return;
      }
      setActiveListTab('PENDING');
      setFeedbackBanner({
        tone: 'emerald',
        text: `Registrado como Pago No Identificado (${res.folio} • ${formatCLP(numericAmount)}). Puedes cerrar el mes con tranquilidad y asignarlo a su unidad apenas se identifique.`
      });
    }
    setShowFormModal(false);
    setEditingItem(null);
  };

  const openAssignModal = (item) => {
    setAssigningItem(item);
    setUnitSearch('');
    setSelectedUnitId('');
    setAssignPayerName(item.senderName || '');
    setAssignNotes('');
    setSaveHabitualPayer(Boolean(item.senderName && item.senderName.trim().length >= 4));
    setAssignError('');
  };

  // Unidades ordenadas sugiriendo primero las que coinciden en deuda o cuota con el monto del pago no identificado
  const candidateUnits = useMemo(() => {
    if (!community?.units) return [];
    const targetAmt = assigningItem ? Math.round(parseFloat(assigningItem.amount) || 0) : 0;
    const q = unitSearch.trim().toLowerCase();

    return community.units
      .map((u) => {
        const fin = getUnitFinancials(u);
        const exactDebtMatch = targetAmt > 0 && Math.abs(fin.pendingDebt - targetAmt) <= 10;
        const exactQuotaMatch =
          targetAmt > 0 &&
          !exactDebtMatch &&
          (Math.abs(fin.currentCharge - targetAmt) <= 10 || Math.abs(fin.totalBilledThisPeriod - targetAmt) <= 10);
        return {
          unit: u,
          fin,
          exactDebtMatch,
          exactQuotaMatch
        };
      })
      .filter(({ unit }) => {
        if (!q) return true;
        const num = String(unit.number || '').toLowerCase();
        const owner = String(unit.owner || '').toLowerCase();
        const rut = String(unit.rut || '').toLowerCase();
        const subMatch = (unit.additionalUsers || []).some((au) =>
          String(au.name || '').toLowerCase().includes(q)
        );
        return num.includes(q) || owner.includes(q) || rut.includes(q) || subMatch;
      })
      .sort((a, b) => {
        if (a.exactDebtMatch !== b.exactDebtMatch) return a.exactDebtMatch ? -1 : 1;
        if (a.exactQuotaMatch !== b.exactQuotaMatch) return a.exactQuotaMatch ? -1 : 1;
        if ((a.fin.pendingDebt > 0) !== (b.fin.pendingDebt > 0)) return a.fin.pendingDebt > 0 ? -1 : 1;
        return (parseInt(a.unit.number, 10) || 0) - (parseInt(b.unit.number, 10) || 0);
      });
  }, [community?.units, assigningItem, unitSearch, getUnitFinancials]);

  const selectedUnitEntry = useMemo(
    () => candidateUnits.find((c) => c.unit.id === selectedUnitId) ||
          (community?.units || [])
            .filter((u) => u.id === selectedUnitId)
            .map((u) => ({ unit: u, fin: getUnitFinancials(u) }))[0] ||
          null,
    [candidateUnits, selectedUnitId, community?.units, getUnitFinancials]
  );

  const previewAfterAssign = useMemo(() => {
    if (!selectedUnitEntry || !assigningItem) return null;
    const currentPaid = parseFloat(selectedUnitEntry.unit.paidAmount) || 0;
    const nextPaid = currentPaid + (parseFloat(assigningItem.amount) || 0);
    return getUnitFinancials({ ...selectedUnitEntry.unit, paidAmount: nextPaid });
  }, [selectedUnitEntry, assigningItem, getUnitFinancials]);

  const handleConfirmAssign = (e) => {
    if (e) e.preventDefault();
    if (!assigningItem || !selectedUnitId) {
      setAssignError('Selecciona la vivienda a la que pertenece este pago.');
      return;
    }
    const targetUnit = (community.units || []).find((u) => u.id === selectedUnitId);
    const res = assignUnidentifiedPaymentToUnit(community.id, assigningItem.id, {
      unitId: selectedUnitId,
      payerName: assignPayerName.trim() || assigningItem.senderName || targetUnit?.owner || '',
      notes: assignNotes.trim(),
      saveAsHabitualPayer: saveHabitualPayer
    });

    if (!res?.ok) {
      setAssignError(res?.error || 'No se pudo asignar el pago.');
      return;
    }

    setFeedbackBanner({
      tone: 'emerald',
      text: `¡Pago ${assigningItem.folio} (${formatCLP(assigningItem.amount)}) asignado a ${unitLabel} ${targetUnit?.number} (${targetUnit?.owner})! Se emitió el Recibo Oficial ${res.receiptFolio}.`,
      paymentId: res.paymentId,
      receiptFolio: res.receiptFolio
    });
    setAssigningItem(null);
  };

  const findLinkedReport = (itemOrId) => {
    const reportId = typeof itemOrId === 'string' ? itemOrId : itemOrId?.paymentReportId;
    const folio = typeof itemOrId === 'object' ? itemOrId?.receiptFolio : null;
    return (community?.paymentReports || []).find(
      (p) => (reportId && p.id === reportId) || (folio && p.receiptFolio === folio)
    ) || null;
  };

  if (!community) return null;

  return (
    <div className="space-y-3">
      {/* TARJETA / PANEL DE PAGOS NO IDENTIFICADOS EN CARTOLA */}
      <div
        className={`rounded-2xl border shadow-xs overflow-hidden transition-all ${
          pendingList.length > 0
            ? 'bg-gradient-to-r from-[#F5F4EF] via-white to-amber-50/50 border-[#D4B895]'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`p-2.5 rounded-xl border shrink-0 mt-0.5 ${
                pendingList.length > 0
                  ? 'bg-[#0F3D2E] text-[#D4B895] border-[#D4B895]/60'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-black text-slate-900 tracking-tight">
                  Pagos en Cartola No Identificados (Depósitos por Asignar)
                </h4>
                {pendingList.length > 0 ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-100 text-amber-950 border border-amber-300">
                    {pendingList.length} por identificar • {formatCLP(pendingTotal)}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    0 pendientes
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Registra aquí abonos de la cartola sin coincidencia en las unidades. <strong>Cuadran tu saldo bancario hoy, no bloquean el cierre de mes</strong> y quedan guardados para asignarlos a su vivienda y emitir recibo apenas aparezca el vecino.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!compact && (pendingList.length > 0 || assignedList.length > 0) && (
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setActiveListTab('PENDING')}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    activeListTab === 'PENDING'
                      ? 'bg-[#0F3D2E] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Por Identificar ({pendingList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveListTab('ASSIGNED')}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    activeListTab === 'ASSIGNED'
                      ? 'bg-[#0F3D2E] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ya Asignados ({assignedList.length})
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={openCreateModal}
              className="px-3.5 py-2 bg-[#0F3D2E] hover:bg-[#0A291F] text-white border border-[#D4B895] font-black text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#D4B895]" />
              <span>Registrar Pago No Identificado</span>
            </button>
          </div>
        </div>

        {/* AVISO DE ACCIÓN RECIENTE CON ACCESO DIRECTO AL RECIBO OFICIAL */}
        {feedbackBanner && (
          <div className="mx-4 mb-3 p-3 rounded-xl bg-emerald-50 border border-emerald-300 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-[#0F3D2E]">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{feedbackBanner.text}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {feedbackBanner.paymentId && (() => {
                const rep = findLinkedReport(feedbackBanner.paymentId);
                if (!rep) return null;
                return (
                  <>
                    {onOpenPaymentReceipt && (
                      <button
                        type="button"
                        onClick={() => onOpenPaymentReceipt(rep)}
                        className="px-3 py-1 rounded-lg bg-[#0F3D2E] hover:bg-[#0A291F] text-white border border-[#D4B895] font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-[#D4B895]" />
                        <span>Ver Recibo {rep.receiptFolio}</span>
                      </button>
                    )}
                    {onSendPaymentReceiptEmail && (
                      <button
                        type="button"
                        onClick={() => onSendPaymentReceiptEmail(rep)}
                        className="px-3 py-1 rounded-lg bg-white hover:bg-emerald-100 text-[#0F3D2E] border border-[#0F3D2E]/30 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5 text-[#0F3D2E]" />
                        <span>Enviar por Correo</span>
                      </button>
                    )}
                  </>
                );
              })()}
              <button
                type="button"
                onClick={() => setFeedbackBanner(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-emerald-100 cursor-pointer"
                title="Cerrar aviso"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* TABLA DE PAGOS POR IDENTIFICAR O YA ASIGNADOS */}
        {((!compact && (pendingList.length > 0 || assignedList.length > 0)) ||
          (compact && pendingList.length > 0)) && (() => {
          const rowsToShow = compact
            ? pendingList
            : activeListTab === 'ASSIGNED'
            ? assignedList
            : pendingList;

          if (rowsToShow.length === 0) {
            return (
              <div className="px-4 pb-4 text-center text-xs text-slate-400">
                {activeListTab === 'ASSIGNED'
                  ? 'Aún no hay pagos identificados en el historial.'
                  : 'No hay pagos pendientes por identificar en este momento.'}
              </div>
            );
          }

          return (
            <div className="border-t border-slate-200/80 overflow-x-auto bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F5F4EF] border-b border-[#D4B895]/40 text-[#0F3D2E] font-bold uppercase tracking-wider text-[10.5px]">
                  <tr>
                    <th className="px-4 py-2.5">Folio / Fecha Cartola</th>
                    <th className="px-4 py-2.5">Período Ingreso</th>
                    <th className="px-4 py-2.5">Remitente / Glosa en Cartola</th>
                    <th className="px-4 py-2.5">Banco / N° Operación</th>
                    <th className="px-4 py-2.5 text-right">Monto CLP</th>
                    <th className="px-4 py-2.5 text-center">Respaldo</th>
                    <th className="px-4 py-2.5 text-center">Acción / Destino</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rowsToShow.map((item) => {
                    const isPending = item.status === 'POR_IDENTIFICAR';
                    const linkedReport = !isPending ? findLinkedReport(item) : null;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3">
                          <span className="font-mono font-black text-[#0F3D2E] block">{item.folio}</span>
                          <span className="text-[11px] text-slate-500">{formatDate(item.date)}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            <Clock className="w-3 h-3 text-slate-500" />
                            {item.originPeriodLabel || item.originPeriod || 'Período actual'}
                          </span>
                        </td>
                        <td className="px-4 py-3 max-w-[260px]">
                          <div className="font-bold text-slate-900 truncate" title={item.senderName || item.rawGlosa}>
                            {item.senderName || item.rawGlosa || 'Sin nombre identificable en cartola'}
                          </div>
                          {item.senderRut && (
                            <span className="text-[10.5px] font-mono text-slate-500 block">
                              RUT: {item.senderRut}
                            </span>
                          )}
                          {item.rawGlosa && item.senderName && (
                            <span className="text-[10.5px] font-mono text-slate-500 block truncate" title={item.rawGlosa}>
                              Glosa: {item.rawGlosa}
                            </span>
                          )}
                          {item.notes && (
                            <span className="text-[10.5px] text-slate-500 italic block truncate" title={item.notes}>
                              Nota: {item.notes}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600">
                          <span className="font-sans font-semibold text-slate-800 block text-[11px]">
                            {item.bank || 'Transferencia'}
                          </span>
                          <span className="text-[10.5px] text-slate-500">{item.transferNumber || 'S/N'}</span>
                        </td>
                        <td className="px-4 py-3 text-right font-black font-mono text-sm text-[#0F3D2E]">
                          {formatCLP(item.amount)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {item.receiptImg ? (
                            <button
                              type="button"
                              onClick={() =>
                                setActiveReceipt({
                                  documentType: 'Abono en Cartola por Identificar',
                                  documentNumber: item.folio,
                                  provider: item.senderName || item.rawGlosa || 'Remitente por identificar',
                                  date: item.date,
                                  amount: item.amount,
                                  category: `Cartola ${item.originPeriodLabel || ''}`,
                                  description: item.notes || item.rawGlosa || 'Respaldo de abono en cartola bancaria.',
                                  receiptUrl: item.receiptImg
                                })
                              }
                              className="text-xs text-[#0F3D2E] font-bold hover:underline inline-flex items-center cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 mr-1" />
                              Ver
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">Cartola</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {isPending ? (
                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openAssignModal(item)}
                                className="px-3 py-1.5 bg-[#0F3D2E] hover:bg-[#0A291F] text-white border border-[#D4B895] font-black text-xs rounded-xl inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                              >
                                <Home className="w-3.5 h-3.5 text-[#D4B895]" />
                                <span>Asignar a {unitLabel}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-200 cursor-pointer"
                                title="Editar datos del abono no identificado"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setItemPendingDelete(item)}
                                className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg border border-rose-200 cursor-pointer"
                                title="Eliminar registro"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center gap-1">
                              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-black bg-emerald-100 text-emerald-900 border border-emerald-300">
                                ✓ {unitLabel} {item.assignedUnitNumber} • {item.receiptFolio}
                              </span>
                              <span className="text-[10px] text-slate-500">
                                {item.assignedOwner}
                              </span>
                              {linkedReport && onOpenPaymentReceipt && (
                                <button
                                  type="button"
                                  onClick={() => onOpenPaymentReceipt(linkedReport)}
                                  className="mt-0.5 px-2.5 py-0.5 bg-[#F5F4EF] hover:bg-[#D4B895]/30 text-[#0F3D2E] border border-[#D4B895] font-bold text-[11px] rounded-lg inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Printer className="w-3 h-3" />
                                  <span>Ver Recibo</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })()}
      </div>

      {/* MODAL 1: REGISTRAR O EDITAR PAGO NO IDENTIFICADO */}
      {showFormModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowFormModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/80 backdrop-blur-xs overflow-y-auto"
        >
          <div className="w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-[#D4B895] overflow-hidden my-6">
            <div className="px-5 py-4 bg-[#0F3D2E] text-white border-b border-[#D4B895]/40 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#D4B895]/20 text-[#D4B895] border border-[#D4B895]/40">
                  <Landmark className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#D4B895] block">
                    Conciliación de Cartola • {community.name}
                  </span>
                  <h3 className="text-base font-black text-white">
                    {editingItem
                      ? `Editar Pago No Identificado (${editingItem.folio})`
                      : 'Registrar Pago No Identificado en Cartola'}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="p-1.5 text-white/70 hover:text-white rounded-xl hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto text-xs">
              <div className="p-3 rounded-2xl bg-[#F5F4EF] border border-[#D4B895]/70 text-slate-700 leading-relaxed">
                <strong className="text-[#0F3D2E] block font-black mb-0.5">
                  ¿Cómo funciona este registro para el cierre de mes?
                </strong>
                El monto quedará contabilizado inmediatamente en el saldo real de la cuenta bancaria del condominio y consignado en el Acta de Cierre. <strong>Podrás cerrar el mes sin problemas</strong> y asignarlo a su {unitLabel.toLowerCase()} cuando el vecino envíe su comprobante.
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-bold">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-black text-[#0F3D2E] mb-1">
                    Monto del Abono en Cartola ($ CLP) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    autoFocus
                    placeholder="Ej: 22783"
                    value={formState.amount}
                    onChange={(e) => setFormState({ ...formState, amount: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-black font-mono text-slate-900 rounded-xl border-2 border-[#0F3D2E] focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Fecha en Cartola Bancaria *
                  </label>
                  <input
                    type="date"
                    required
                    value={formState.date}
                    onChange={(e) => setFormState({ ...formState, date: e.target.value })}
                    className="w-full px-3 py-2 font-semibold rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#0F3D2E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Banco / Medio de Ingreso
                  </label>
                  <select
                    value={formState.bank}
                    onChange={(e) => setFormState({ ...formState, bank: e.target.value })}
                    className="w-full px-3 py-2 font-semibold rounded-xl border border-slate-300 bg-white focus:outline-hidden focus:border-[#0F3D2E]"
                  >
                    {BANK_OPTIONS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    N° Operación / Referencia Cartola
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: TEF-0948210 o Sucursal 482"
                    value={formState.transferNumber}
                    onChange={(e) => setFormState({ ...formState, transferNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#0F3D2E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Nombre Remitente (si aparece en cartola)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: María Soto / Empresa SpA / Sin datos"
                    value={formState.senderName}
                    onChange={(e) => setFormState({ ...formState, senderName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#0F3D2E]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    RUT Remitente (si aparece en cartola)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: 15.820.341-9"
                    value={formState.senderRut}
                    onChange={(e) => setFormState({ ...formState, senderRut: e.target.value })}
                    className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#0F3D2E]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Glosa Bancaria Original (texto del extracto)
                </label>
                <input
                  type="text"
                  placeholder="Ej: ABONO TEF TERCEROS / DEPOSITO CAJA VECINA S/D"
                  value={formState.rawGlosa}
                  onChange={(e) => setFormState({ ...formState, rawGlosa: e.target.value })}
                  className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#0F3D2E]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Observaciones o Antecedentes
                </label>
                <textarea
                  rows={2}
                  placeholder="Ej: Se consultó en el grupo de WhatsApp de la comunidad a quién pertenece este depósito..."
                  value={formState.notes}
                  onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#0F3D2E]"
                />
              </div>

              {/* Adjuntar imagen/PDF opcional de la cartola */}
              <div className="p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-bold text-slate-700 block">
                    Captura o Respaldo de Cartola (opcional)
                  </span>
                  <span className="text-[11px] text-slate-500 truncate block">
                    {formState.fileName || (formState.receiptImg ? 'Respaldo adjunto' : 'Sin archivo adjunto')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {formState.receiptImg && (
                    <button
                      type="button"
                      onClick={() => setFormState({ ...formState, receiptImg: '', fileName: '' })}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-bold cursor-pointer"
                    >
                      Quitar
                    </button>
                  )}
                  <label className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-[#0F3D2E] border border-slate-300 font-bold inline-flex items-center gap-1 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Adjuntar</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={handleFileAttachment}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] text-white border border-[#D4B895] font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#D4B895]" />
                  <span>{editingItem ? 'Guardar Cambios' : 'Guardar Pago por Identificar'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: IDENTIFICAR Y ASIGNAR PAGO A UNA VIVIENDA */}
      {assigningItem && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setAssigningItem(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/80 backdrop-blur-xs overflow-y-auto"
        >
          <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-[#D4B895] overflow-hidden my-6">
            <div className="px-5 py-4 bg-[#0F3D2E] text-white border-b border-[#D4B895]/40 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#D4B895] block">
                  Conciliación Definitiva • Folio {assigningItem.folio}
                </span>
                <h3 className="text-base sm:text-lg font-black text-white">
                  Asignar Pago de {formatCLP(assigningItem.amount)} a una {unitLabel}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAssigningItem(null)}
                className="p-1.5 text-white/70 hover:text-white rounded-xl hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmAssign} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto text-xs">
              {/* Resumen del depósito en cartola */}
              <div className="p-3.5 rounded-2xl bg-[#F5F4EF] border border-[#D4B895] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-black text-[#0F3D2E]">{assigningItem.folio}</span>
                    <span className="text-[11px] font-bold px-2 py-0.2 rounded-md bg-white border border-slate-200 text-slate-700">
                      Fecha Cartola: {formatDate(assigningItem.date)}
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.2 rounded-md bg-amber-100 border border-amber-300 text-amber-950">
                      Ingreso: {assigningItem.originPeriodLabel || assigningItem.originPeriod}
                    </span>
                  </div>
                  <div className="text-slate-700 font-semibold">
                    {assigningItem.senderName || assigningItem.rawGlosa || 'Remitente sin identificar en glosa'}
                    {assigningItem.senderRut ? ` (${assigningItem.senderRut})` : ''}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    {assigningItem.bank} • N° Op: {assigningItem.transferNumber || 'S/N'}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Monto a Imputar</span>
                  <span className="text-xl font-black font-mono text-[#0F3D2E]">
                    {formatCLP(assigningItem.amount)}
                  </span>
                </div>
              </div>

              {assignError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-bold">
                  {assignError}
                </div>
              )}

              {/* Selector inteligente de unidad */}
              <div className="space-y-2">
                <label className="block font-black text-slate-800">
                  1. Selecciona la {unitLabel} a la que corresponde este pago *
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder={`Buscar por N° de ${unitLabel.toLowerCase()}, propietario o RUT...`}
                    value={unitSearch}
                    onChange={(e) => setUnitSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#0F3D2E] font-semibold"
                  />
                </div>

                <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-2xl divide-y divide-slate-100 bg-white">
                  {candidateUnits.map(({ unit, fin, exactDebtMatch, exactQuotaMatch }) => {
                    const isSelected = selectedUnitId === unit.id;
                    return (
                      <button
                        key={unit.id}
                        type="button"
                        onClick={() => {
                          setSelectedUnitId(unit.id);
                          if (!assignPayerName.trim()) {
                            setAssignPayerName(assigningItem.senderName || unit.owner || '');
                          }
                          setAssignError('');
                        }}
                        className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#0F3D2E] text-white'
                            : 'hover:bg-emerald-50/60 text-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`font-black ${isSelected ? 'text-[#D4B895]' : 'text-[#0F3D2E]'}`}>
                              {unit.tower ? `${unit.tower} • ` : ''}{unitLabel} {unit.number}
                            </span>
                            <span className="font-bold truncate">{unit.owner}</span>
                            {(exactDebtMatch || exactQuotaMatch) && (
                              <span
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-black ${
                                  isSelected
                                    ? 'bg-[#D4B895] text-[#0F3D2E]'
                                    : 'bg-amber-100 text-amber-950 border border-amber-300'
                                }`}
                              >
                                <Sparkles className="w-2.5 h-2.5" />
                                {exactDebtMatch ? 'Coincide con su deuda' : 'Coincide con su cuota'}
                              </span>
                            )}
                          </div>
                          {unit.rut && (
                            <span className={`text-[10.5px] font-mono block ${isSelected ? 'text-white/75' : 'text-slate-400'}`}>
                              RUT: {unit.rut}
                            </span>
                          )}
                        </div>
                        <div className="text-right shrink-0 font-mono">
                          {fin.pendingDebt > 0 ? (
                            <span className={`font-black ${isSelected ? 'text-[#D4B895]' : 'text-rose-700'}`}>
                              Debe {formatCLP(fin.pendingDebt)}
                            </span>
                          ) : fin.favorBalance > 0 ? (
                            <span className={`font-bold ${isSelected ? 'text-emerald-200' : 'text-emerald-700'}`}>
                              +{formatCLP(fin.favorBalance)} a favor
                            </span>
                          ) : (
                            <span className={`font-bold ${isSelected ? 'text-emerald-200' : 'text-emerald-700'}`}>
                              Al Día ($0)
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Datos de recibo y pagador habitual */}
              {selectedUnitEntry && (
                <div className="space-y-3 pt-1 border-t border-slate-100">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Nombre del Pagador en Recibo Oficial
                      </label>
                      <input
                        type="text"
                        value={assignPayerName}
                        onChange={(e) => setAssignPayerName(e.target.value)}
                        placeholder={selectedUnitEntry.unit.owner}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#0F3D2E]"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Nota de Conciliación (opcional)
                      </label>
                      <input
                        type="text"
                        value={assignNotes}
                        onChange={(e) => setAssignNotes(e.target.value)}
                        placeholder="Ej: Confirmado por comprobante enviado por WhatsApp"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#0F3D2E]"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveHabitualPayer}
                      onChange={(e) => setSaveHabitualPayer(e.target.checked)}
                      className="rounded text-[#0F3D2E] focus:ring-[#0F3D2E]"
                    />
                    <span className="font-semibold text-slate-700">
                      🧠 Recordar a <strong>{assignPayerName || selectedUnitEntry.unit.owner}</strong> como pagador habitual de {unitLabel} {selectedUnitEntry.unit.number} para futuras cartolas
                    </span>
                  </label>

                  {/* Vista previa del saldo resultante */}
                  {previewAfterAssign && (
                    <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 block">
                          Saldo de {unitLabel} {selectedUnitEntry.unit.number} tras imputar {formatCLP(assigningItem.amount)}
                        </span>
                        <div className="flex items-center gap-2 mt-0.5 font-mono text-xs">
                          <span className="text-slate-600">
                            Antes:{' '}
                            {selectedUnitEntry.fin.pendingDebt > 0
                              ? `Debe ${formatCLP(selectedUnitEntry.fin.pendingDebt)}`
                              : 'Al Día'}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-emerald-700" />
                          <strong className="text-emerald-950 font-black">
                            {previewAfterAssign.favorBalance > 0
                              ? `Saldo a Favor +${formatCLP(previewAfterAssign.favorBalance)}`
                              : previewAfterAssign.pendingDebt > 0
                              ? `Queda pendiente ${formatCLP(previewAfterAssign.pendingDebt)}`
                              : 'Queda AL DÍA ($0)'}
                          </strong>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-[#0F3D2E] text-[#D4B895] font-black text-[11px] shrink-0">
                        Emite Recibo Foliado
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setAssigningItem(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!selectedUnitId}
                  className="px-5 py-2.5 rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] disabled:opacity-50 text-white border border-[#D4B895] font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#D4B895]" />
                  <span>Confirmar Asignación y Emitir Recibo Oficial</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CORPORATIVO PARA ELIMINAR PAGO NO IDENTIFICADO */}
      <AranproConfirmModal
        isOpen={Boolean(itemPendingDelete)}
        type="danger"
        title="¿Eliminar pago no identificado?"
        message={
          itemPendingDelete
            ? `Se eliminará el registro ${itemPendingDelete.folio} por ${formatCLP(itemPendingDelete.amount)} (${itemPendingDelete.senderName || itemPendingDelete.rawGlosa || 'Sin remitente'}).\n\nUsa esta opción solo si el movimiento fue ingresado por error o no corresponde a un pago de copropietarios.`
            : ''
        }
        confirmText="Sí, eliminar registro"
        cancelText="Cancelar"
        onCancel={() => setItemPendingDelete(null)}
        onConfirm={() => {
          if (itemPendingDelete) {
            deleteUnidentifiedPayment(community.id, itemPendingDelete.id);
          }
          setItemPendingDelete(null);
        }}
      />
    </div>
  );
}
