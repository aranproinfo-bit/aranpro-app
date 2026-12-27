import React, { useState, useMemo } from 'react';
import { useCommunity } from '../../context/CommunityContext';
import {
  Wrench, CheckCircle2, Clock, ShieldCheck,
  FileText, Plus, MessageCircle, AlertCircle,
  Printer, Download, Sparkles, Shield, Droplets, Zap, Flame,
  Check, X, Edit3, Trash2, Home, EyeOff, RotateCcw, Hammer, Info, ArrowRight
} from 'lucide-react';
import { formatCLP, formatDate } from '../../utils/formatters';
import { downloadHtmlDocument } from '../../utils/printDocument';
import {
  MaintenanceOfficialLogSheet,
  printGovernanceDocument
} from '../common/GovernanceStationery';
import { AranproConfirmModal } from '../common/AranproConfirmModal';

const FREQUENCY_LABEL_BY_MONTHS = {
  1: 'Mensual',
  2: 'Bimensual',
  3: 'Trimestral',
  6: 'Semestral',
  12: 'Anual',
  24: 'Bianual (Cada 2 años)'
};

const HOUSE_CONDO_TEMPLATES = [
  {
    name: 'Iluminación Vial, Fotoceldas y Tableros Eléctricos Comunes',
    category: 'Certificación SEC',
    frequency: 'Semestral',
    frequencyMonths: 6,
    estimatedCost: 75000,
    legalRequirement: 'Art. 40 Ley N° 21.442 / Pliegos Técnicos RIC SEC',
    scopeDescription: 'Revisión de luminarias de calles interiores, fotoceldas, automáticos diferenciales y puesta a tierra del tablero común.'
  },
  {
    name: 'Cámaras CCTV, Citofonía y Control de Acceso',
    category: 'Acceso & Seguridad',
    frequency: 'Semestral',
    frequencyMonths: 6,
    estimatedCost: 65000,
    legalRequirement: 'Art. 40 Ley N° 21.442 - Conservación de sistemas de seguridad',
    scopeDescription: 'Limpieza de lentes, verificación de grabación NVR/disco, respaldo UPS y revisión de citofonía de portería.'
  },
  {
    name: 'Red de Riego Automático y Áreas Verdes Comunes',
    category: 'Otro',
    frequency: 'Trimestral',
    frequencyMonths: 3,
    estimatedCost: 45000,
    legalRequirement: 'Art. 40 Ley N° 21.442 - Conservación de bienes comunes',
    scopeDescription: 'Revisión de programador, electroválvulas, aspersores, matrices de riego y poda preventiva.'
  }
];

function isBuildingOnlySystem(maint) {
  const txt = `${maint?.id || ''} ${maint?.name || ''} ${maint?.category || ''} ${maint?.scopeDescription || ''}`.toLowerCase();
  return (
    txt.includes('bomba') ||
    txt.includes('estanque') ||
    txt.includes('ascensor') ||
    txt.includes('red húmeda') ||
    txt.includes('red humeda') ||
    txt.includes('sello verde') ||
    txt.includes('shaft')
  );
}

function getTodayIso() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago' }).format(new Date());
}

function computeUrgencyInfo(maint) {
  if (maint?.notApplicable) {
    return { daysRemaining: null, isUrgent: false, isUpcoming: false, isValid: false };
  }
  let days = maint?.daysRemaining;
  if (maint?.nextDueDate) {
    const dueMs = new Date(`${maint.nextDueDate.slice(0, 10)}T12:00:00`).getTime();
    const nowMs = new Date(`${getTodayIso()}T12:00:00`).getTime();
    if (!Number.isNaN(dueMs) && !Number.isNaN(nowMs)) {
      days = Math.round((dueMs - nowMs) / (1000 * 60 * 60 * 24));
    }
  }
  const isUrgent = days !== undefined && days !== null ? days <= 10 : maint?.status === 'URGENTE';
  const isUpcoming =
    !isUrgent &&
    (days !== undefined && days !== null ? days > 10 && days <= 30 : maint?.status === 'PROXIMO');
  return {
    daysRemaining: days ?? 30,
    isUrgent,
    isUpcoming,
    isValid: !isUrgent && !isUpcoming
  };
}

export const PreventiveMaintenanceModule = ({ currentCommunity, onNavigateSubTab }) => {
  const {
    updateMaintenanceRecord,
    addMaintenanceRecord,
    deleteMaintenanceRecord,
    addExpense,
    companySettings
  } = useCommunity();

  const maintenances = currentCommunity?.preventiveMaintenances || [];
  const communityProviders = currentCommunity?.providers || [];
  const isHouseCommunity = (currentCommunity?.type || 'Condominio de Casas') !== 'Edificio';

  // Filtros
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'URGENTE' | 'PROXIMO' | 'VIGENTE' | 'NO_APLICA'
  const [selectedMaint, setSelectedMaint] = useState(null);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [editingMaintId, setEditingMaintId] = useState(null);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [showLogPrintModal, setShowLogPrintModal] = useState(false);
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);
  const [maintPendingDelete, setMaintPendingDelete] = useState(null);
  const [showAccountingGuide, setShowAccountingGuide] = useState(false);

  const activeYear = currentCommunity?.activePeriod?.year || new Date().getFullYear();
  const activeMonth = currentCommunity?.activePeriod?.month || (new Date().getMonth() + 1);
  const defaultStartPeriod = `${activeYear}-${String(activeMonth).padStart(2, '0')}`;

  // Formulario para registrar mantención o trabajo estructural realizado
  const [completeForm, setCompleteForm] = useState({
    interventionType: 'preventiva', // 'preventiva' | 'estructural'
    executionDate: getTodayIso(),
    actualCost: '',
    invoiceNumber: '',
    certificateNumber: '',
    technicianName: '',
    notes: '',
    accountingMode: 'ordinario', // 'solo_bitacora' | 'fondo_reserva' | 'fondo_operaciones' | 'ordinario' | 'obras_cuotas'
    paymentStatus: 'pagado',
    installmentsCount: 6
  });

  // Formulario para crear / editar ficha de mantención
  const emptyMaintForm = {
    name: '',
    category: 'Acceso & Seguridad',
    frequency: 'Trimestral',
    frequencyMonths: 3,
    lastDate: getTodayIso(),
    nextDueDate: '',
    providerName: '',
    providerRut: '',
    providerContact: '',
    providerEmail: '',
    estimatedCost: '',
    legalRequirement: 'Ley N° 21.442 Art. 40',
    scopeDescription: ''
  };
  const [newMaintForm, setNewMaintForm] = useState(emptyMaintForm);

  // Separar sistemas aplicables vs excluidos ("No Aplica")
  const applicableMaintenances = useMemo(
    () => maintenances.filter((m) => !m.notApplicable),
    [maintenances]
  );
  const excludedMaintenances = useMemo(
    () => maintenances.filter((m) => Boolean(m.notApplicable)),
    [maintenances]
  );

  // Detectar si aún hay sistemas típicos de edificio activos en un condominio de casas
  const activeBuildingOnlyItems = useMemo(
    () => (isHouseCommunity ? applicableMaintenances.filter(isBuildingOnlySystem) : []),
    [isHouseCommunity, applicableMaintenances]
  );

  // Contadores y métricas (SOLO sobre sistemas que sí aplican)
  const urgentCount = applicableMaintenances.filter((m) => computeUrgencyInfo(m).isUrgent).length;
  const upcomingCount = applicableMaintenances.filter((m) => computeUrgencyInfo(m).isUpcoming).length;
  const validCount = applicableMaintenances.filter((m) => computeUrgencyInfo(m).isValid).length;
  const totalAnnualBudget = applicableMaintenances.reduce((acc, m) => {
    const freqPerYear = m.frequencyMonths ? 12 / m.frequencyMonths : 1;
    return acc + (Number(m.estimatedCost) || 0) * freqPerYear;
  }, 0);

  // Filtrado de lista
  const filteredMaintenances = useMemo(() => {
    if (statusFilter === 'NO_APLICA') return excludedMaintenances;
    return applicableMaintenances.filter((m) => {
      const info = computeUrgencyInfo(m);
      if (statusFilter === 'ALL') return true;
      if (statusFilter === 'URGENTE') return info.isUrgent;
      if (statusFilter === 'PROXIMO') return info.isUpcoming;
      if (statusFilter === 'VIGENTE') return info.isValid;
      return true;
    });
  }, [statusFilter, applicableMaintenances, excludedMaintenances]);

  const getCategoryIcon = (category) => {
    const cat = (category || '').toLowerCase();
    if (cat.includes('agua') || cat.includes('bomba')) return <Droplets className="w-4 h-4 text-sky-600" />;
    if (cat.includes('seguridad') || cat.includes('acceso') || cat.includes('portón')) return <Shield className="w-4 h-4 text-emerald-600" />;
    if (cat.includes('incendio') || cat.includes('extintor')) return <Flame className="w-4 h-4 text-rose-600" />;
    if (cat.includes('gas') || cat.includes('sec')) return <Zap className="w-4 h-4 text-amber-600" />;
    return <Wrench className="w-4 h-4 text-slate-600" />;
  };

  const getStatusBadge = (m) => {
    if (m.notApplicable) {
      return (
        <span className="px-2.5 py-1 text-[11px] font-bold bg-slate-200/80 text-slate-700 rounded-lg border border-slate-300 inline-flex items-center gap-1">
          <EyeOff className="w-3.5 h-3.5 text-slate-500" />
          <span>No Aplica en Comunidad</span>
        </span>
      );
    }
    const info = computeUrgencyInfo(m);
    if (info.isUrgent) {
      const overdue = info.daysRemaining < 0;
      return (
        <span className="px-2.5 py-1 text-[11px] font-black bg-rose-100 text-rose-800 rounded-lg border border-rose-300 inline-flex items-center gap-1">
          <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          <span>
            {overdue
              ? `Vencida (${Math.abs(info.daysRemaining)} días)`
              : `¡Urgente! (${info.daysRemaining} días)`}
          </span>
        </span>
      );
    }
    if (info.isUpcoming) {
      return (
        <span className="px-2.5 py-1 text-[11px] font-bold bg-amber-100 text-amber-800 rounded-lg border border-amber-300 inline-flex items-center gap-1">
          <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>Próxima ({info.daysRemaining} días)</span>
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 text-[11px] font-bold bg-emerald-100 text-emerald-800 rounded-lg border border-emerald-300 inline-flex items-center gap-1">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
        <span>Al Día ({info.daysRemaining} días)</span>
      </span>
    );
  };

  // Excluir en 1 clic los equipos propios de edificio que no aplican en condominio de casas
  const handleApplyHouseCondoPreset = () => {
    activeBuildingOnlyItems.forEach((item) => {
      updateMaintenanceRecord(currentCommunity.id, item.id, {
        notApplicable: true,
        notApplicableReason: 'No aplica por tipología constructiva (Condominio de Casas).'
      });
    });
  };

  const handleToggleNotApplicable = (maint) => {
    const nextState = !maint.notApplicable;
    updateMaintenanceRecord(currentCommunity.id, maint.id, {
      notApplicable: nextState,
      notApplicableReason: nextState
        ? 'Excluido por administración: instalación no presente en esta comunidad.'
        : ''
    });
  };

  const handleAddQuickTemplate = (tpl) => {
    const today = getTodayIso();
    const nextDate = new Date(`${today}T12:00:00`);
    nextDate.setMonth(nextDate.getMonth() + (tpl.frequencyMonths || 6));
    const nextDueStr = nextDate.toISOString().split('T')[0];
    const diffDays = Math.round((nextDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));

    addMaintenanceRecord(currentCommunity.id, {
      ...tpl,
      lastDate: today,
      nextDueDate: nextDueStr,
      daysRemaining: Math.max(diffDays, 30),
      providerName: '',
      providerRut: '',
      providerContact: '',
      providerEmail: ''
    });
  };

  const handleOpenNewModal = () => {
    setEditingMaintId(null);
    setNewMaintForm({
      ...emptyMaintForm,
      lastDate: getTodayIso()
    });
    setShowNewModal(true);
  };

  const handleOpenEditModal = (maint) => {
    setEditingMaintId(maint.id);
    setNewMaintForm({
      name: maint.name || '',
      category: maint.category || 'Acceso & Seguridad',
      frequency: maint.frequency || 'Trimestral',
      frequencyMonths: maint.frequencyMonths || 3,
      lastDate: maint.lastDate || getTodayIso(),
      nextDueDate: maint.nextDueDate || '',
      providerName: maint.providerName || '',
      providerRut: maint.providerRut || '',
      providerContact: maint.providerContact || '',
      providerEmail: maint.providerEmail || '',
      estimatedCost: maint.estimatedCost ?? '',
      legalRequirement: maint.legalRequirement || 'Ley N° 21.442 Art. 40',
      scopeDescription: maint.scopeDescription || ''
    });
    setShowNewModal(true);
  };

  const handleOpenCompleteModal = (maint, defaultType = 'preventiva') => {
    setSelectedMaint(maint);
    setCompleteForm({
      interventionType: defaultType,
      executionDate: getTodayIso(),
      actualCost: maint.estimatedCost || '',
      invoiceNumber: '',
      certificateNumber: maint.certificateNumber || '',
      technicianName: maint.providerName || '',
      notes: '',
      accountingMode: defaultType === 'estructural' ? 'fondo_reserva' : 'ordinario',
      paymentStatus: 'pagado',
      installmentsCount: 6
    });
    setShowCompleteModal(true);
  };

  const handleSaveCompletedMaintenance = (e) => {
    e.preventDefault();
    if (!selectedMaint) return;

    const execDate = new Date(`${completeForm.executionDate}T12:00:00`);
    const nextDate = new Date(execDate);
    nextDate.setMonth(nextDate.getMonth() + (selectedMaint.frequencyMonths || 3));
    const nextDueDateStr = nextDate.toISOString().split('T')[0];

    const diffTime = nextDate.getTime() - Date.now();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const costNum = parseFloat(completeForm.actualCost) || 0;
    const isStructural = completeForm.interventionType === 'estructural';

    const accountingLabels = {
      solo_bitacora: 'Solo Bitácora Técnica (gasto ya ingresado en Nómina/Solicitud)',
      fondo_reserva: 'Fondo de Reserva (sin cobro GC)',
      fondo_operaciones: 'Fondo de Operaciones (sin cobro GC)',
      ordinario: 'Gasto Común Ordinario',
      obras_cuotas: `Obra Mayor en ${completeForm.installmentsCount} cuotas`
    };

    const historyEntry = {
      id: `srv-${Date.now()}`,
      date: completeForm.executionDate,
      type: isStructural ? 'Estructural / Correctiva' : 'Preventiva Periódica',
      cost: costNum,
      invoiceNumber: completeForm.invoiceNumber || 'S/N',
      technicianName: completeForm.technicianName || selectedMaint.providerName || 'Contratista',
      accountingLabel: accountingLabels[completeForm.accountingMode] || 'Bitácora',
      notes: completeForm.notes || ''
    };

    const existingHistory = Array.isArray(selectedMaint.serviceHistory) ? selectedMaint.serviceHistory : [];

    updateMaintenanceRecord(currentCommunity.id, selectedMaint.id, {
      lastDate: completeForm.executionDate,
      nextDueDate: nextDueDateStr,
      daysRemaining: diffDays > 0 ? diffDays : 30,
      status: 'VIGENTE',
      certificateNumber: completeForm.certificateNumber || selectedMaint.certificateNumber,
      lastCost: costNum || selectedMaint.estimatedCost,
      serviceHistory: [historyEntry, ...existingHistory].slice(0, 12)
    });

    // Crear registro contable según la modalidad elegida (salvo 'solo_bitacora')
    if (completeForm.accountingMode !== 'solo_bitacora' && costNum > 0) {
      const prefixLabel = isStructural ? 'Mantención Estructural / Mejora' : 'Mantención Preventiva';
      const detailNotes = [
        completeForm.notes,
        completeForm.technicianName ? `Ejecutó: ${completeForm.technicianName}` : '',
        completeForm.certificateNumber ? `Cert./Folio técnico: ${completeForm.certificateNumber}` : ''
      ]
        .filter(Boolean)
        .join(' · ');

      if (completeForm.accountingMode === 'obras_cuotas') {
        const installments = Math.max(2, parseInt(completeForm.installmentsCount, 10) || 6);
        addExpense(currentCommunity.id, {
          id: `exp-major-${Date.now()}`,
          category: 'Obras & Reparaciones Mayores',
          description: `${prefixLabel}: ${selectedMaint.name}${completeForm.notes ? ` — ${completeForm.notes}` : ''}`,
          provider: completeForm.technicianName || selectedMaint.providerName || 'Contratista',
          providerRut: selectedMaint.providerRut || '',
          documentType: 'Factura / Boleta',
          documentNumber: completeForm.invoiceNumber || 'S/N',
          date: completeForm.executionDate,
          amount: costNum,
          fundSource: 'fondo_reserva',
          status: completeForm.paymentStatus,
          paymentDate: completeForm.paymentStatus === 'pagado' ? completeForm.executionDate : '',
          approvedByCommittee: true,
          receiptNotes: detailNotes,
          isFundRecovery: true,
          reimburseFund: true,
          recoveryFund: 'fondo_reserva',
          recoveryProjectName: `${prefixLabel} — ${selectedMaint.name}`,
          billingInstallments: installments,
          recoveryStartPeriod: defaultStartPeriod,
          recoveryAgreementNumber: 'Acuerdo Comité de Administración (Art. 14° y 17° Ley 21.442)'
        });
      } else {
        addExpense(currentCommunity.id, {
          description: `${prefixLabel}: ${selectedMaint.name}${completeForm.notes ? ` — ${completeForm.notes}` : ''}`,
          provider: completeForm.technicianName || selectedMaint.providerName || 'Contratista',
          providerRut: selectedMaint.providerRut || '',
          amount: costNum,
          category: isStructural ? 'Reparaciones e Imprevistos' : 'Mantención Periódica',
          fundSource: completeForm.accountingMode, // 'ordinario' | 'fondo_reserva' | 'fondo_operaciones'
          status: completeForm.paymentStatus,
          paymentDate: completeForm.paymentStatus === 'pagado' ? completeForm.executionDate : '',
          approvedByCommittee: true,
          date: completeForm.executionDate,
          documentType: 'Factura Electrónica',
          documentNumber: completeForm.invoiceNumber || 'S/N',
          receiptNotes: detailNotes
        });
      }
    }

    setShowCompleteModal(false);
    setSelectedMaint(null);
  };

  const handleSaveNewOrEditedMaintenance = (e) => {
    e.preventDefault();
    const months = parseInt(newMaintForm.frequencyMonths, 10) || 3;
    let nextDueStr = newMaintForm.nextDueDate;
    if (!nextDueStr) {
      const lastDate = new Date(`${newMaintForm.lastDate}T12:00:00`);
      lastDate.setMonth(lastDate.getMonth() + months);
      nextDueStr = lastDate.toISOString().split('T')[0];
    }
    const diffDays = Math.round(
      (new Date(`${nextDueStr}T12:00:00`).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
    );

    const payload = {
      name: newMaintForm.name.trim(),
      category: newMaintForm.category,
      frequency: FREQUENCY_LABEL_BY_MONTHS[months] || newMaintForm.frequency || `${months} Meses`,
      frequencyMonths: months,
      lastDate: newMaintForm.lastDate,
      nextDueDate: nextDueStr,
      daysRemaining: diffDays,
      status: diffDays <= 10 ? 'URGENTE' : diffDays <= 30 ? 'PROXIMO' : 'VIGENTE',
      providerName: newMaintForm.providerName.trim(),
      providerRut: newMaintForm.providerRut.trim(),
      providerContact: newMaintForm.providerContact.trim(),
      providerEmail: newMaintForm.providerEmail.trim(),
      estimatedCost: parseFloat(newMaintForm.estimatedCost) || 0,
      legalRequirement: newMaintForm.legalRequirement.trim(),
      scopeDescription: newMaintForm.scopeDescription.trim()
    };

    if (editingMaintId) {
      updateMaintenanceRecord(currentCommunity.id, editingMaintId, payload);
    } else {
      addMaintenanceRecord(currentCommunity.id, payload);
    }

    setShowNewModal(false);
    setEditingMaintId(null);
    setNewMaintForm(emptyMaintForm);
  };

  const handleOpenWhatsAppAlert = (maint) => {
    setSelectedMaint(maint);
    setShowWhatsAppModal(true);
  };

  const getWhatsAppMessage = (maint) => {
    if (!maint) return '';
    const info = computeUrgencyInfo(maint);
    return `🚨 *BITÁCORA DE MANTENCIÓN - ${currentCommunity.name.toUpperCase()}* 🚨\n\nEstimado Comité de Administración,\n\nConforme a la *Ley N° 21.442 (Art. 40)* sobre conservación y seguridad de bienes comunes, informamos el estado del siguiente sistema:\n\n🔧 *Instalación:* ${maint.name}\n📋 *Norma:* ${maint.legalRequirement}\n⏱️ *Próxima revisión:* ${formatDate(maint.nextDueDate)} (${info.daysRemaining} días)\n👤 *Proveedor:* ${maint.providerName || 'Por asignar'} ${maint.providerContact ? `(${maint.providerContact})` : ''}\n💰 *Costo referencial:* ${formatCLP(maint.estimatedCost)}\n\n_Administración ARANPRO Gestión Integral_`;
  };

  const copyWhatsAppToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    setCopiedWhatsApp(true);
    setTimeout(() => setCopiedWhatsApp(false), 2500);
  };

  return (
    <div className="space-y-4">
      {/* 1. CABECERA & BARRA RESUMEN LEY 21.442 ART. 40 */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 bg-gradient-to-br from-[#0F3D2E] to-[#14533d] text-white rounded-2xl shadow-xs shrink-0">
            <Wrench className="w-5 h-5 text-[#D4B895]" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-black text-slate-900 tracking-tight">
                Mantenciones de Bienes Comunes &amp; Bitácora Técnica
              </h3>
              <span className="text-[10px] font-bold bg-[#0F3D2E]/10 text-[#0F3D2E] px-2 py-0.5 rounded-full border border-[#0F3D2E]/20 uppercase">
                Ley N° 21.442 • Art. 40
              </span>
              <span className="text-[10px] font-bold bg-[#F5F4EF] text-[#7c5b2f] px-2 py-0.5 rounded-full border border-[#D4B895]/60">
                {currentCommunity?.type || 'Condominio'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Activa solo las instalaciones reales de la comunidad, registra mantenciones preventivas o estructurales y elige a qué fondo imputar el costo.
            </p>
          </div>
        </div>

        {/* Acciones principales */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAccountingGuide((v) => !v)}
            className="px-3 py-2 bg-[#F5F4EF] hover:bg-[#D4B895]/25 text-[#0F3D2E] border border-[#D4B895] font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Info className="w-3.5 h-3.5 text-[#0F3D2E]" />
            <span>¿Mantención u Obra Mayor?</span>
          </button>

          <button
            type="button"
            onClick={handleOpenNewModal}
            className="px-3.5 py-2 bg-gradient-to-r from-[#0F3D2E] to-[#14533d] hover:from-[#0A291F] hover:to-[#0F3D2E] text-[#D4B895] border border-[#D4B895] font-black text-xs rounded-xl flex items-center shadow-xs transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 mr-1 text-[#D4B895]" />
            Nueva Instalación
          </button>

          <button
            type="button"
            onClick={() => setShowLogPrintModal(true)}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 text-[#0F3D2E] border border-slate-300 font-bold text-xs rounded-xl flex items-center shadow-2xs transition-colors cursor-pointer"
            title="Ver e imprimir la Bitácora Oficial con formato legal ARANPRO"
          >
            <Printer className="w-3.5 h-3.5 mr-1.5 text-[#0F3D2E]" />
            Bitácora Oficial (PDF)
          </button>
        </div>
      </div>

      {/* BANNER INTELIGENTE PARA CONDOMINIO DE CASAS (EXCLUIR EQUIPOS DE EDIFICIO EN 1 CLIC) */}
      {activeBuildingOnlyItems.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-300 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-900 border border-amber-200 shrink-0 mt-0.5">
              <Home className="w-4 h-4" />
            </div>
            <div className="text-xs text-amber-950">
              <p className="font-black">
                Detectamos {activeBuildingOnlyItems.length} sistemas típicos de edificio vertical activos en {currentCommunity.name}:
              </p>
              <p className="text-[11px] text-amber-900/90 mt-0.5">
                {activeBuildingOnlyItems.map((m) => m.name).join(' · ')}. Si es un condominio de casas sin sala de bombas ni estanques comunes, márcalos como <strong>&ldquo;No Aplica&rdquo;</strong> para limpiar las alertas y el presupuesto.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleApplyHouseCondoPreset}
            className="px-3.5 py-2 rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-black text-xs shrink-0 inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Check className="w-3.5 h-3.5 text-[#D4B895]" />
            <span>Ajustar a Condominio de Casas (No Aplica)</span>
          </button>
        </div>
      )}

      {/* GUÍA PRÁCTICA: ¿DÓNDE REGISTRAR TRABAJOS COMO PINTURA Y ESTRUCTURA DEL PORTÓN? */}
      {showAccountingGuide && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-[#0F3D2E]/[0.04] via-[#F5F4EF] to-white border border-[#D4B895] space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-black text-[#0F3D2E] uppercase tracking-wide text-[11px] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#0F3D2E]" />
              Criterio práctico Ley N° 21.442: ¿Mantención Art. 40 u Obra Mayor? (Ej: estructura y pintura de portón)
            </span>
            <button
              type="button"
              onClick={() => setShowAccountingGuide(false)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
            <div className="p-2.5 rounded-xl bg-white border border-emerald-200">
              <strong className="text-[#0F3D2E] block mb-0.5">1. Si se cubrió con Fondos Propios (sin recargar cuota)</strong>
              <p className="text-slate-600 leading-snug">
                Usa <strong>Registrar Servicio</strong> en la tarjeta del Portón eligiendo <em>Mantención Estructural</em> + <strong>Fondo de Reserva</strong> (o <em>Solo Bitácora</em> si ya ingresaste el gasto desde Solicitudes de Fondos). Actualiza la bitácora técnica sin subir el Gasto Común.
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-white border border-amber-200">
              <strong className="text-amber-900 block mb-0.5">2. Si se recuperará cobrando en varias cuotas mensuales</strong>
              <p className="text-slate-600 leading-snug">
                Usa <strong>Obras &amp; Cuotas Fondos</strong> (o elige <em>Obra Mayor en Cuotas</em> al registrar el servicio aquí). El sistema prorrateará automáticamente la cuota 1/N cada mes.
              </p>
              {onNavigateSubTab && (
                <button
                  type="button"
                  onClick={() => onNavigateSubTab('cuotas_recuperacion')}
                  className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-bold text-[#0F3D2E] hover:underline cursor-pointer"
                >
                  <span>Ir a Obras &amp; Cuotas Fondos</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="p-2.5 rounded-xl bg-white border border-slate-200">
              <strong className="text-slate-800 block mb-0.5">3. Si es mantención rutinaria del mes</strong>
              <p className="text-slate-600 leading-snug">
                Engrase, regulación o visita preventiva periódica que pagan todos en el mes: regístrala como <strong>Gasto Ordinario del Mes (Cobra GC)</strong>.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SUGERENCIAS RÁPIDAS PARA CONDOMINIOS DE CASAS */}
      {isHouseCommunity && applicableMaintenances.length <= 2 && (
        <div className="px-3.5 py-2.5 rounded-2xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-700 text-[11px]">
            + Plantillas rápidas para Condominio de Casas:
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {HOUSE_CONDO_TEMPLATES.filter(
              (tpl) => !maintenances.some((m) => m.name.toLowerCase() === tpl.name.toLowerCase())
            ).map((tpl) => (
              <button
                key={tpl.name}
                type="button"
                onClick={() => handleAddQuickTemplate(tpl)}
                className="px-2.5 py-1 rounded-lg bg-[#F5F4EF] hover:bg-[#D4B895]/30 text-[#0F3D2E] border border-[#D4B895]/70 text-[10.5px] font-bold cursor-pointer transition-colors"
              >
                + {tpl.name.split(',')[0]}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 2. SEMÁFOROS Y KPIS DE ESTADO (SOLO INSTALACIONES APLICABLES) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          className={`p-4 rounded-2xl border transition-all ${
            urgentCount > 0
              ? 'bg-rose-50/80 border-rose-300 text-rose-950 shadow-xs'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-rose-700">
              Urgentes (≤ 10 días)
            </span>
            <AlertCircle className={`w-4 h-4 ${urgentCount > 0 ? 'text-rose-600' : 'text-slate-400'}`} />
          </div>
          <div className="text-2xl font-black font-mono mt-1 text-rose-700">
            {urgentCount} {urgentCount === 1 ? 'sistema' : 'sistemas'}
          </div>
          <p className="text-[11px] text-rose-800 mt-0.5">
            {urgentCount > 0 ? 'Requiere revisión o actualizar fecha' : 'Sin vencimientos urgentes'}
          </p>
        </div>

        <div className="bg-amber-50/80 p-4 rounded-2xl border border-amber-300 text-amber-950 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-700">
              Próximas (11 a 30 días)
            </span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black font-mono mt-1 text-amber-800">
            {upcomingCount} {upcomingCount === 1 ? 'servicio' : 'servicios'}
          </div>
          <p className="text-[11px] text-amber-800 mt-0.5">
            Programar próxima visita preventiva
          </p>
        </div>

        <div className="bg-emerald-50/80 p-4 rounded-2xl border border-emerald-300 text-emerald-950 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
              Activas &amp; Al Día
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black font-mono mt-1 text-emerald-800">
            {validCount} de {applicableMaintenances.length}
          </div>
          <p className="text-[11px] text-emerald-800 mt-0.5">
            {excludedMaintenances.length > 0
              ? `${excludedMaintenances.length} marcadas como "No Aplica"`
              : '100% instalaciones aplicables'}
          </p>
        </div>

        <div className="bg-gradient-to-br from-[#0F3D2E] to-[#14533d] p-4 rounded-2xl border border-[#D4B895]/30 text-white shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#D4B895]">
              Costo Anual Aplicable
            </span>
            <Sparkles className="w-4 h-4 text-[#D4B895]" />
          </div>
          <div className="text-2xl font-black font-mono mt-1 text-white">
            {formatCLP(totalAnnualBudget)}
          </div>
          <p className="text-[11px] text-white/80 mt-0.5">
            Aprox. {formatCLP(Math.round(totalAnnualBudget / 12))} / mes proyectado
          </p>
        </div>
      </div>

      {/* 3. BARRA DE FILTROS */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            statusFilter === 'ALL'
              ? 'bg-white text-slate-900 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Aplican en {currentCommunity.name} ({applicableMaintenances.length})
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('URGENTE')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            statusFilter === 'URGENTE'
              ? 'bg-rose-600 text-white shadow-2xs'
              : 'text-rose-700 hover:bg-rose-100'
          }`}
        >
          🔴 Urgentes ({urgentCount})
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('PROXIMO')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            statusFilter === 'PROXIMO'
              ? 'bg-amber-600 text-white shadow-2xs'
              : 'text-amber-800 hover:bg-amber-100'
          }`}
        >
          🟡 Próximas ({upcomingCount})
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('VIGENTE')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            statusFilter === 'VIGENTE'
              ? 'bg-emerald-700 text-white shadow-2xs'
              : 'text-emerald-800 hover:bg-emerald-100'
          }`}
        >
          🟢 Al Día ({validCount})
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('NO_APLICA')}
          className={`ml-auto px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
            statusFilter === 'NO_APLICA'
              ? 'bg-slate-700 text-white shadow-2xs'
              : 'text-slate-600 hover:bg-slate-200/80'
          }`}
        >
          <EyeOff className="w-3.5 h-3.5" />
          <span>No Aplican ({excludedMaintenances.length})</span>
        </button>
      </div>

      {/* 4. LISTADO DE MANTENCIONES EN TARJETAS TÉCNICAS */}
      {filteredMaintenances.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
          <Wrench className="w-9 h-9 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">
            {statusFilter === 'NO_APLICA'
              ? 'No hay instalaciones marcadas como "No Aplica".'
              : 'No hay instalaciones en este filtro.'}
          </p>
          <p className="text-xs text-slate-500">
            Puedes cambiar de pestaña o agregar una nueva instalación común con el botón superior.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredMaintenances.map((maint) => {
            const info = computeUrgencyInfo(maint);
            const lastHistory = Array.isArray(maint.serviceHistory) && maint.serviceHistory.length > 0
              ? maint.serviceHistory[0]
              : null;

            return (
              <div
                key={maint.id}
                className={`p-4 rounded-2xl border transition-all shadow-xs flex flex-col justify-between space-y-3 ${
                  maint.notApplicable
                    ? 'bg-slate-50/90 border-slate-200 opacity-85'
                    : info.isUrgent
                      ? 'bg-white border-rose-400 ring-2 ring-rose-100'
                      : info.isUpcoming
                        ? 'bg-white border-amber-300'
                        : 'bg-white border-slate-200'
                }`}
              >
                <div>
                  {/* Encabezado: Categoría, Semáforo y Controles de Ficha */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start space-x-2.5 min-w-0">
                      <div className="p-2 bg-slate-100 rounded-xl shrink-0 mt-0.5">
                        {getCategoryIcon(maint.category)}
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          {maint.category} • Frecuencia {maint.frequency}
                        </span>
                        <h4 className="text-sm font-black text-slate-900 tracking-tight leading-snug">
                          {maint.name}
                        </h4>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      {getStatusBadge(maint)}
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(maint)}
                          className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                          title="Editar proveedor, fechas, frecuencia o costo estimado"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleNotApplicable(maint)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                            maint.notApplicable
                              ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900'
                              : 'bg-slate-100 hover:bg-amber-100 text-slate-600 hover:text-amber-900'
                          }`}
                          title={
                            maint.notApplicable
                              ? 'Volver a activar esta instalación en la comunidad'
                              : 'Marcar como "No Aplica" en esta comunidad (ej. condominio de casas)'
                          }
                        >
                          {maint.notApplicable ? (
                            <>
                              <RotateCcw className="w-3 h-3" />
                              <span>Reactivar</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" />
                              <span>No aplica</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setMaintPendingDelete(maint)}
                          className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                          title="Eliminar ficha permanentemente"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Exigencia legal y alcance */}
                  <div className="mt-2.5 p-2.5 bg-slate-50 rounded-xl border border-slate-100 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-slate-600 shrink-0">Norma Legal:</span>
                      <span className="font-bold text-[#0F3D2E] text-right truncate">{maint.legalRequirement}</span>
                    </div>
                    {maint.scopeDescription && (
                      <p className="text-[11px] text-slate-600 line-clamp-2">
                        {maint.scopeDescription}
                      </p>
                    )}
                    {maint.notApplicable && maint.notApplicableReason && (
                      <p className="text-[10.5px] font-semibold text-amber-800 pt-1 border-t border-slate-200/70">
                        Constancia: {maint.notApplicableReason}
                      </p>
                    )}
                  </div>

                  {/* Fechas y Cronograma */}
                  {!maint.notApplicable && (
                    <div className="grid grid-cols-2 gap-2 mt-2.5 text-xs">
                      <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                        <span className="text-[10px] text-slate-500 block">Última Intervención:</span>
                        <span className="font-bold text-slate-800 font-mono">
                          {maint.lastDate ? formatDate(maint.lastDate) : 'Sin registro'}
                        </span>
                      </div>
                      <div
                        className={`p-2 rounded-xl border ${
                          info.isUrgent
                            ? 'bg-rose-50 border-rose-300'
                            : info.isUpcoming
                              ? 'bg-amber-50 border-amber-300'
                              : 'bg-emerald-50 border-emerald-200'
                        }`}
                      >
                        <span className="text-[10px] text-slate-500 block">Próximo Control:</span>
                        <span className="font-black text-slate-900 font-mono">
                          {maint.nextDueDate ? formatDate(maint.nextDueDate) : 'Por definir'}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Último trabajo registrado en bitácora */}
                  {lastHistory && (
                    <div className="mt-2 px-2.5 py-1.5 rounded-xl bg-[#F5F4EF]/80 border border-[#D4B895]/60 text-[10.5px] text-slate-700">
                      <div className="flex items-center justify-between font-bold text-[#0F3D2E]">
                        <span>Último registro: {lastHistory.type}</span>
                        <span className="font-mono">{formatCLP(lastHistory.cost)}</span>
                      </div>
                      <div className="text-[10px] text-slate-600 truncate">
                        {formatDate(lastHistory.date)} · {lastHistory.accountingLabel}
                        {lastHistory.notes ? ` · ${lastHistory.notes}` : ''}
                      </div>
                    </div>
                  )}

                  {/* Datos del Proveedor y Presupuesto */}
                  <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                    <div className="min-w-0 pr-2">
                      <span className="text-[10px] text-slate-500 block">Proveedor / Especialista:</span>
                      <div className="font-bold text-slate-900 truncate">
                        {maint.providerName || 'Sin proveedor fijo asignado'}
                      </div>
                      {maint.providerContact && (
                        <div className="text-[11px] text-slate-500 font-mono truncate">{maint.providerContact}</div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[10px] text-slate-500 block">
                        {maint.lastCost ? 'Último / Est.:' : 'Costo Estimado:'}
                      </span>
                      <span className="text-sm font-black text-emerald-700 font-mono">
                        {formatCLP(maint.lastCost || maint.estimatedCost)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Botones de Acción de la Ficha Técnica */}
                {!maint.notApplicable ? (
                  <div className="pt-2 border-t border-slate-100 grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenCompleteModal(maint, 'preventiva')}
                      className="py-1.5 px-2 bg-[#0F3D2E] hover:bg-[#0A291F] text-white text-[11px] font-black rounded-xl transition-all flex items-center justify-center gap-1 cursor-pointer shadow-xs"
                      title="Registrar mantención periódica de rutina"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#D4B895] shrink-0" />
                      <span className="truncate">Mantención</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenCompleteModal(maint, 'estructural')}
                      className="py-1.5 px-2 bg-[#F5F4EF] hover:bg-[#D4B895]/30 text-[#0F3D2E] border border-[#D4B895] text-[11px] font-bold rounded-xl transition-all flex items-center justify-center gap-1 cursor-pointer"
                      title="Registrar reparación estructural, soldadura, pintura o mejora mayor y elegir fondo"
                    >
                      <Hammer className="w-3.5 h-3.5 text-[#0F3D2E] shrink-0" />
                      <span className="truncate">Mejora / Obra</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenWhatsAppAlert(maint)}
                      className="py-1.5 px-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-[11px] font-bold rounded-xl transition-all flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="truncate">Comité</span>
                    </button>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Excluida de alertas y cobros</span>
                    <button
                      type="button"
                      onClick={() => handleToggleNotApplicable(maint)}
                      className="font-bold text-[#0F3D2E] hover:underline cursor-pointer"
                    >
                      Volver a activar →
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL: REGISTRAR MANTENCIÓN O REPARACIÓN ESTRUCTURAL / MEJORA */}
      {showCompleteModal && selectedMaint && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden space-y-4 p-5 my-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 bg-[#0F3D2E] text-[#D4B895] rounded-xl">
                  {completeForm.interventionType === 'estructural' ? (
                    <Hammer className="w-5 h-5" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    Registrar Intervención en Bitácora Técnica
                  </h3>
                  <p className="text-xs text-slate-500">{selectedMaint.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCompleteModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCompletedMaintenance} className="space-y-3 text-xs">
              {/* Selector de tipo de intervención */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">1. Tipo de Trabajo Ejecutado</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCompleteForm((prev) => ({
                        ...prev,
                        interventionType: 'preventiva',
                        accountingMode: prev.accountingMode === 'fondo_reserva' ? 'ordinario' : prev.accountingMode
                      }))
                    }
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      completeForm.interventionType === 'preventiva'
                        ? 'bg-emerald-50 border-[#0F3D2E] text-[#0F3D2E] ring-1 ring-[#0F3D2E]'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-black text-xs">Mantención Preventiva</div>
                    <div className="text-[10px] opacity-80 mt-0.5">Engrase, regulación o revisión periódica</div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setCompleteForm((prev) => ({
                        ...prev,
                        interventionType: 'estructural',
                        accountingMode: prev.accountingMode === 'ordinario' ? 'fondo_reserva' : prev.accountingMode
                      }))
                    }
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      completeForm.interventionType === 'estructural'
                        ? 'bg-[#F5F4EF] border-[#0F3D2E] text-[#0F3D2E] ring-1 ring-[#0F3D2E]'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-black text-xs">Estructural / Pintura / Mejora</div>
                    <div className="text-[10px] opacity-80 mt-0.5">Soldadura, estructura, pintura o reparación mayor</div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Fecha de Ejecución</label>
                  <input
                    type="date"
                    required
                    value={completeForm.executionDate}
                    onChange={(e) => setCompleteForm({ ...completeForm, executionDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Costo del Trabajo ($CLP)</label>
                  <input
                    type="number"
                    required
                    placeholder="250000"
                    value={completeForm.actualCost}
                    onChange={(e) => setCompleteForm({ ...completeForm, actualCost: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">N° Boleta / Factura / Cheque</label>
                  <input
                    type="text"
                    placeholder="Ej: Cheque 497 / Bol. 1042"
                    value={completeForm.invoiceNumber}
                    onChange={(e) => setCompleteForm({ ...completeForm, invoiceNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Maestro / Empresa Ejecutora</label>
                  <input
                    type="text"
                    placeholder="Nombre del contratista o maestro"
                    value={completeForm.technicianName}
                    onChange={(e) => setCompleteForm({ ...completeForm, technicianName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Detalle de Trabajos Realizados</label>
                <textarea
                  rows={2}
                  placeholder="Ej: Refuerzo estructural de marco, soldadura, lijado, anticorrosivo y pintura completa de portón vehicular..."
                  value={completeForm.notes}
                  onChange={(e) => setCompleteForm({ ...completeForm, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              {/* Imputación contable clara */}
              <div className="p-3 bg-[#F5F4EF]/80 rounded-xl border border-[#D4B895] space-y-2">
                <label className="block font-black text-[#0F3D2E] text-xs">
                  2. ¿Cómo se registra contablemente este costo?
                </label>
                <select
                  value={completeForm.accountingMode}
                  onChange={(e) => setCompleteForm({ ...completeForm, accountingMode: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-800"
                >
                  <option value="fondo_reserva">
                    Cargo directo a Fondo de Reserva (Art. 14 · NO se cobra en Gasto Común)
                  </option>
                  <option value="fondo_operaciones">
                    Cargo directo a Fondo de Operaciones (Informativo · NO se cobra en Gasto Común)
                  </option>
                  <option value="ordinario">
                    Gasto Ordinario del Mes (SE COBRA en el Gasto Común de este mes)
                  </option>
                  <option value="obras_cuotas">
                    Obra Mayor con Recuperación en Cuotas mensuales (Obras &amp; Cuotas Fondos)
                  </option>
                  <option value="solo_bitacora">
                    Solo actualizar Bitácora Técnica (el gasto ya fue ingresado en Nómina / Solicitud de Fondos)
                  </option>
                </select>

                {completeForm.accountingMode === 'obras_cuotas' && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-700 mb-0.5">
                        N° de cuotas mensuales a cobrar
                      </label>
                      <select
                        value={completeForm.installmentsCount}
                        onChange={(e) =>
                          setCompleteForm({ ...completeForm, installmentsCount: Number(e.target.value) })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
                      >
                        {[2, 3, 4, 6, 8, 10, 12].map((n) => (
                          <option key={n} value={n}>
                            {n} cuotas ({formatCLP(Math.round((parseFloat(completeForm.actualCost) || 0) / n))}/mes total)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="text-[10.5px] text-slate-600 flex items-center">
                      Se creará automáticamente el plan de recuperación en la pestaña Obras &amp; Cuotas Fondos.
                    </div>
                  </div>
                )}

                {completeForm.accountingMode !== 'solo_bitacora' && (
                  <div className="flex items-center justify-between pt-1 text-[11px]">
                    <span className="font-semibold text-slate-600">Estado del pago al contratista:</span>
                    <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden bg-white">
                      <button
                        type="button"
                        onClick={() => setCompleteForm({ ...completeForm, paymentStatus: 'pagado' })}
                        className={`px-2.5 py-1 text-[10.5px] font-bold cursor-pointer ${
                          completeForm.paymentStatus === 'pagado'
                            ? 'bg-emerald-700 text-white'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        Pagado
                      </button>
                      <button
                        type="button"
                        onClick={() => setCompleteForm({ ...completeForm, paymentStatus: 'pendiente' })}
                        className={`px-2.5 py-1 text-[10.5px] font-bold cursor-pointer ${
                          completeForm.paymentStatus === 'pendiente'
                            ? 'bg-amber-600 text-white'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        Por Pagar
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCompleteModal(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-bold rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-black rounded-xl shadow-xs cursor-pointer flex items-center space-x-1.5"
                >
                  <Check className="w-4 h-4 text-[#D4B895]" />
                  <span>Guardar Registro</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ALERTAR AL COMITÉ POR WHATSAPP */}
      {showWhatsAppModal && selectedMaint && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden space-y-4 p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-emerald-100 text-emerald-800 rounded-xl">
                  <MessageCircle className="w-5 h-5 text-emerald-700" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Aviso WhatsApp para Comité</h3>
                  <p className="text-xs text-slate-500">Informe técnico de instalación común</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowWhatsAppModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 font-mono text-[11px] text-slate-800 whitespace-pre-wrap max-h-60 overflow-y-auto">
              {getWhatsAppMessage(selectedMaint)}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => copyWhatsAppToClipboard(getWhatsAppMessage(selectedMaint))}
                className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 font-bold text-xs rounded-xl flex items-center space-x-1.5 cursor-pointer shadow-2xs"
              >
                {copiedWhatsApp ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>¡Copiado!</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-4 h-4 text-slate-600" />
                    <span>Copiar Texto</span>
                  </>
                )}
              </button>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(getWhatsAppMessage(selectedMaint))}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 bg-[#25D366] hover:bg-[#1EBE5D] text-white font-black text-xs rounded-xl shadow-xs flex items-center space-x-1.5 cursor-pointer transition-all"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Abrir en WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: NUEVA O EDITAR INSTALACIÓN / MANTENCIÓN */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden space-y-4 p-5 my-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-[#0F3D2E] text-white rounded-xl">
                  {editingMaintId ? (
                    <Edit3 className="w-5 h-5 text-[#D4B895]" />
                  ) : (
                    <Plus className="w-5 h-5 text-[#D4B895]" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    {editingMaintId ? 'Editar Ficha de Instalación' : 'Agregar Instalación Común'}
                  </h3>
                  <p className="text-xs text-slate-500">Ley N° 21.442 • Art. 40</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowNewModal(false);
                  setEditingMaintId(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNewOrEditedMaintenance} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nombre de la Instalación o Sistema</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Portón Vehicular Principal y Motor Corredera"
                  value={newMaintForm.name}
                  onChange={(e) => setNewMaintForm({ ...newMaintForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Categoría</label>
                  <select
                    value={newMaintForm.category}
                    onChange={(e) => setNewMaintForm({ ...newMaintForm, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                  >
                    <option value="Acceso & Seguridad">Acceso &amp; Seguridad (Portones / CCTV)</option>
                    <option value="Certificación SEC">Eléctrico / Iluminación / SEC</option>
                    <option value="Seguridad & Incendio">Seguridad &amp; Extintores</option>
                    <option value="Agua & Bombas">Agua &amp; Bombas</option>
                    <option value="Salud & Sanidad">Salud &amp; Sanidad</option>
                    <option value="Ascensores">Ascensores</option>
                    <option value="Otro">Áreas Verdes / Riego / Otro</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Frecuencia de Control</label>
                  <select
                    value={newMaintForm.frequencyMonths}
                    onChange={(e) => {
                      const m = parseInt(e.target.value, 10);
                      setNewMaintForm({
                        ...newMaintForm,
                        frequencyMonths: m,
                        frequency: FREQUENCY_LABEL_BY_MONTHS[m] || `${m} Meses`,
                        nextDueDate: ''
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                  >
                    <option value={1}>Mensual (1 mes)</option>
                    <option value={2}>Bimensual (2 meses)</option>
                    <option value={3}>Trimestral (3 meses)</option>
                    <option value={6}>Semestral (6 meses)</option>
                    <option value={12}>Anual (12 meses)</option>
                    <option value={24}>Bianual (24 meses)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Última Intervención</label>
                  <input
                    type="date"
                    required
                    value={newMaintForm.lastDate}
                    onChange={(e) =>
                      setNewMaintForm({ ...newMaintForm, lastDate: e.target.value, nextDueDate: '' })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Costo Referencial ($CLP)</label>
                  <input
                    type="number"
                    placeholder="65000"
                    value={newMaintForm.estimatedCost}
                    onChange={(e) => setNewMaintForm({ ...newMaintForm, estimatedCost: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold"
                  />
                </div>
              </div>

              {communityProviders.length > 0 && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Autocompletar desde Directorio de Proveedores (opcional)
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const prov = communityProviders.find((p) => p.id === e.target.value);
                      if (prov) {
                        setNewMaintForm((prev) => ({
                          ...prev,
                          providerName: prov.name || prev.providerName,
                          providerRut: prov.rut || prev.providerRut,
                          providerContact: prov.phone || prev.providerContact,
                          providerEmail: prov.email || prev.providerEmail
                        }));
                      }
                    }}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700"
                  >
                    <option value="">Seleccionar proveedor de {currentCommunity.name}...</option>
                    {communityProviders.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} {p.specialty ? `(${p.specialty})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Proveedor / Técnico Asignado</label>
                  <input
                    type="text"
                    placeholder="Nombre empresa o técnico"
                    value={newMaintForm.providerName}
                    onChange={(e) => setNewMaintForm({ ...newMaintForm, providerName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Teléfono / WhatsApp</label>
                  <input
                    type="text"
                    placeholder="+56 9 ..."
                    value={newMaintForm.providerContact}
                    onChange={(e) => setNewMaintForm({ ...newMaintForm, providerContact: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Alcance Técnico / Descripción</label>
                <textarea
                  rows={2}
                  placeholder="Trabajos que contempla esta instalación..."
                  value={newMaintForm.scopeDescription}
                  onChange={(e) => setNewMaintForm({ ...newMaintForm, scopeDescription: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowNewModal(false);
                    setEditingMaintId(null);
                  }}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-bold rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-black rounded-xl shadow-xs cursor-pointer flex items-center space-x-1"
                >
                  <Check className="w-4 h-4 text-[#D4B895]" />
                  <span>{editingMaintId ? 'Guardar Cambios' : 'Agregar Instalación'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CORPORATIVO PARA ELIMINAR FICHA DE MANTENCIÓN */}
      <AranproConfirmModal
        isOpen={Boolean(maintPendingDelete)}
        type="danger"
        title="¿Eliminar ficha de instalación?"
        message={
          maintPendingDelete
            ? `Se eliminará "${maintPendingDelete.name}" del listado técnico de ${currentCommunity.name}.\n\nConsejo: Si solo quieres dejar constancia de que no existe en este condominio (ej. sala de bombas en condominio de casas), puedes usar el botón "No aplica" en vez de eliminarla.`
            : ''
        }
        confirmText="Sí, eliminar ficha"
        cancelText="Cancelar"
        onCancel={() => setMaintPendingDelete(null)}
        onConfirm={() => {
          if (maintPendingDelete) {
            deleteMaintenanceRecord(currentCommunity.id, maintPendingDelete.id);
          }
          setMaintPendingDelete(null);
        }}
      />

      {/* MODAL: VISTA PREVIA E IMPRESIÓN DE LA BITÁCORA OFICIAL */}
      {showLogPrintModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/80 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl border border-slate-300 overflow-hidden flex flex-col my-6 max-h-[92vh]">
            <div className="p-4 bg-[#0F3D2E] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-base font-black tracking-tight text-white flex items-center space-x-2">
                  <ShieldCheck className="w-5 h-5 text-[#D4B895]" />
                  <span>Bitácora Oficial de Mantenciones Preventivas</span>
                </h3>
                <p className="text-xs text-[#D4B895]">
                  {currentCommunity.name} • Ley N° 21.442 • Art. 40
                </p>
              </div>

              <div className="flex items-center space-x-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const commName = (currentCommunity?.name || 'Condominio').replace(/\s+/g, '_');
                    const dateStr = getTodayIso();
                    printGovernanceDocument(
                      'maintenance-official-log-printable',
                      `Bitacora_Mantenciones_Art40_${commName}_${dateStr}`
                    );
                  }}
                  className="px-4 py-2 bg-[#C5A272] hover:bg-[#b59160] text-[#1E2528] font-black text-xs rounded-xl flex items-center space-x-1.5 cursor-pointer shadow-xs transition-all"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir / PDF Oficial</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const commName = (currentCommunity?.name || 'Condominio').replace(/\s+/g, '_');
                    downloadHtmlDocument(
                      'maintenance-official-log-printable',
                      `Bitacora_Mantenciones_${commName}.html`
                    );
                  }}
                  className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs transition-colors cursor-pointer"
                  title="Descargar copia HTML"
                >
                  <Download className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowLogPrintModal(false)}
                  className="p-2 text-white/70 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 sm:p-6 bg-slate-200/80">
              <div className="gov-preview-paper">
                <MaintenanceOfficialLogSheet
                  community={currentCommunity}
                  company={companySettings}
                  maintenances={applicableMaintenances}
                  excludedMaintenances={excludedMaintenances}
                  urgentCount={urgentCount}
                  upcomingCount={upcomingCount}
                  okCount={validCount}
                  totalAnnualBudget={totalAnnualBudget}
                  calculateUrgency={(dueDate) => computeUrgencyInfo({ nextDueDate: dueDate })}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
