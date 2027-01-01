import { certificateDocumentName } from '../../utils/unitDocumentName.js';
import { CommunityCertificate, printCommunityCertificate } from '../common/CommunityCertificate';
import { verificationUrl } from '../../services/documentRegistry';
import { NotificationCenterBell } from '../common/NotificationCenterBell';
import { PaymentReceipt } from '../common/AccountingPage';
import IndividualExpenseBill from '../common/IndividualExpenseBill';
import React, { useState, useMemo } from 'react';
import { useCommunity } from '../../context/CommunityContext';
import { formatCLP, formatDate, getMonthName, cleanRut } from '../../utils/formatters';
import { AranproLogo } from '../common/MauranLogo';
import { ExpenseReportModal } from '../common/ExpenseReportModal';
import { isCommunityModuleEnabled } from '../../utils/communityModules';
import { resolveHandoverBillingBase } from '../../utils/miramarHandoverBase';
import { 
  Building2, Home, User, CheckCircle2, AlertCircle, Eye, 
  Download, ArrowUpRight, DollarSign, FileText, Send, 
  CreditCard, Copy, Check, ShieldCheck, ChevronDown, ChevronUp, LogOut,
  Megaphone, FolderOpen, KeyRound, Printer, Menu, X, Globe, Shield, Plus,
  FileCheck, Award, Share2, Sparkles, ExternalLink
} from 'lucide-react';

export const ResidentPortal = ({ onBack, onOpenCertificates, isDemo = false }) => {
  const { 
    currentUser, 
    communities, 
    certificates,
    getUnitFinancials, 
    setActiveReceipt, 
    reportPayment, 
    addAnnouncement, 
    calculateCommunityTotals, 
    changeResidentPassword, 
    logout, 
    companySettings, 
    loginResident 
  } = useCommunity();
  const [activeTab, setActiveTab] = useState('resumen'); // 'resumen' | 'gastos' | 'mis-pagos' | 'certificados' | 'comunicados' | 'cuenta-bancaria'
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showCommitteeAnnForm, setShowCommitteeAnnForm] = useState(false);
  const [committeeAnnForm, setCommitteeAnnForm] = useState({ title: '', content: '', priority: 'Importante' });
  const [showPayModal, setShowPayModal] = useState(false);
  const [showBillModal, setShowBillModal] = useState(false);
  const [showExpenseReportModal, setShowExpenseReportModal] = useState(false);
  const [selectedResidentPeriod, setSelectedResidentPeriod] = useState('auto');
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [activePaymentReceipt, setActivePaymentReceipt] = useState(null);
  const [activeResidentCert, setActiveResidentCert] = useState(null);
  const [copiedBank, setCopiedBank] = useState(false);
  const [showHistoricalPayments, setShowHistoricalPayments] = useState(false);

  // Formulario para informar pago
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    date: new Date().toISOString().split('T')[0],
    transferNumber: '',
    receiptImg: '',
    notes: ''
  });
  const [paymentSubmitted, setPaymentSubmitted] = useState(false);

  const community = useMemo(() => {
    if (!currentUser || currentUser.role !== 'resident') return null;
    return (communities || []).find(c => c.id === currentUser.communityId || c.slug === currentUser.communitySlug) || null;
  }, [communities, currentUser]);

  const unit = useMemo(() => {
    if (!community || !currentUser) return null;
    return (community.units || []).find(u => u.id === currentUser.unitId || String(u.number) === String(currentUser.unitNumber)) || null;
  }, [community, currentUser]);

  const isDemoActive = Boolean(
    isDemo || 
    currentUser?.isDemo || 
    (typeof window !== 'undefined' && window.location.search.includes('demo'))
  );
  const displayCommunityName = isDemoActive ? 'Comunidad Demostración ARANPRO' : (community?.name || 'Comunidad');
  const displayCommunityAddress = isDemoActive ? 'Condominio Piloto Interactivo • Ley N° 21.442' : `${community?.address || ''}, ${community?.city || ''}`;

  // Certificados oficiales de esta unidad (todos los hooks se declaran antes de retornos tempranos)
  const myCertificates = useMemo(() => {
    if (!community || !unit) return [];
    let list = (certificates || []).filter(c =>
      (c.communityId ? c.communityId === community.id : c.communityName === community.name) &&
      (!c.ownerApproval || (currentUser?.rut && [unit.rut,c.requesterRut].some(r => r && cleanRut(r) === cleanRut(currentUser.rut)))) &&
      (String(c.unitNumber) === String(unit.number) || (c.rut && unit.rut && cleanRut(c.rut) === cleanRut(unit.rut)))
    );
    if (list.length === 0 && isDemoActive) {
      list = [
        {
          id: `demo-cert-${unit.number}-1`,
          folio: `CERT-2026-${String(unit.number).padStart(3, '0')}`,
          verificationCode: `VRF-${String(unit.number)}B42`,
          communityName: displayCommunityName,
          applicantName: unit.owner,
          rut: unit.rut || '15.420.312-4',
          unitNumber: unit.number,
          email: 'demo.contacto@aranpro.cl',
          phone: '+56988776655',
          type: 'Certificado de Gastos Comunes al Día (No Deuda)',
          purpose: 'Estudio de Títulos Notarial / Trámites Bancarios y de Crédito',
          date: new Date().toISOString().split('T')[0],
          status: 'EMITIDO',
          debtAmount: 0,
          issuedBy: 'Administración ARANPRO • Especialista Constructor Civil',
          notes: 'Unidad al día auditada conforme Art. 20° y 36° Ley N° 21.442 de Copropiedad Inmobiliaria.'
        },
        {
          id: `demo-cert-${unit.number}-2`,
          folio: `CERT-2026-${String(parseInt(unit.number || '1', 10) + 12).padStart(3, '0')}`,
          verificationCode: `VRF-${String(unit.number)}R88`,
          communityName: displayCommunityName,
          applicantName: unit.owner,
          rut: unit.rut || '15.420.312-4',
          unitNumber: unit.number,
          email: 'demo.contacto@aranpro.cl',
          phone: '+56988776655',
          type: 'Certificado de Residencia y Domicilio',
          purpose: 'Acreditación Domiciliaria • Trámites Municipales y de Licencia',
          date: new Date(Date.now() - 4 * 86400000).toISOString().split('T')[0],
          status: 'EMITIDO',
          debtAmount: 0,
          issuedBy: 'Administración ARANPRO • Especialista Constructor Civil',
          notes: 'Residencia efectiva y registro de copropietario acreditado según Art. 17° Ley 21.442.'
        }
      ];
    }
    return list;
  }, [certificates, unit, community, currentUser?.rut, isDemoActive, displayCommunityName]);

  const availableHistoricalPeriods = useMemo(() => {
    if (!community) return [];
    const histExpenses = community.historicalExpenses || [];
    const pHistory = community.periodHistory || [];
    const keys = Array.from(
      new Set([
        ...histExpenses.map((e) => e.period),
        ...pHistory.map((h) => `${h.year}-${String(h.month).padStart(2, '0')}`)
      ])
    )
      .filter(Boolean)
      .sort()
      .reverse();

    return keys.map((key) => {
      const [yStr, mStr] = key.split('-');
      const year = parseInt(yStr, 10);
      const month = parseInt(mStr, 10);
      const items = histExpenses.filter((e) => e.period === key);
      const histEntry = pHistory.find((h) => h.year === year && h.month === month);
      const isPrev =
        histEntry?.originType === 'previous_admin' ||
        (items.length > 0 && items.every((e) => e.administrationType === 'previous'));
      const adminName =
        histEntry?.closedByAdminName ||
        items[0]?.administrationName ||
        (isPrev ? 'Administración Anterior' : 'ARANPRO Gestión Integral');
      const ordinarySum = items
        .filter((e) => e.fundSource !== 'fondo_reserva' && e.fundSource !== 'fondo_operaciones')
        .reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);
      const resPct = histEntry?.reserveFundPercentage ?? community.reserveFundPercentage ?? 5;
      const grandTotalPeriod =
        histEntry?.grandTotal || Math.round(ordinarySum * (1 + resPct / 100));

      return {
        key,
        month,
        year,
        label: `${getMonthName(month)} ${year}`,
        isPrev,
        adminName,
        handoverNote: histEntry?.handoverNote || items[0]?.receiptNotes || '',
        reserveFundPercentage: resPct,
        closedAt: histEntry?.closedAt || `${key}-28`,
        grandTotal: grandTotalPeriod,
        expenses: items
      };
    });
  }, [community]);

  const effectiveResidentPeriod = useMemo(() => {
    if (selectedResidentPeriod !== 'auto') return selectedResidentPeriod;
    const hasActiveExpenses = (community?.expenses || []).length > 0;
    if (!hasActiveExpenses && availableHistoricalPeriods.length > 0) {
      return availableHistoricalPeriods[0].key;
    }
    return 'active';
  }, [selectedResidentPeriod, community, availableHistoricalPeriods]);

  const activeHistoricalObj = useMemo(() => {
    if (effectiveResidentPeriod === 'active') return null;
    return availableHistoricalPeriods.find((p) => p.key === effectiveResidentPeriod) || null;
  }, [effectiveResidentPeriod, availableHistoricalPeriods]);

  const communityForResidentReport = useMemo(() => {
    if (!community || !activeHistoricalObj) return community;
    return {
      ...community,
      activePeriod: {
        month: activeHistoricalObj.month,
        year: activeHistoricalObj.year,
        dueDate: activeHistoricalObj.closedAt,
        status: 'CERRADO (HISTÓRICO)',
        originType: activeHistoricalObj.isPrev ? 'previous_admin' : 'current',
        closedByAdminName: activeHistoricalObj.adminName,
        handoverNote: activeHistoricalObj.handoverNote
      },
      reserveFundPercentage: activeHistoricalObj.reserveFundPercentage,
      reportClosedAt: activeHistoricalObj.closedAt,
      expenses: activeHistoricalObj.expenses
    };
  }, [community, activeHistoricalObj]);

  const requiresMandatoryPinChange = useMemo(() => {
    if (!unit || !currentUser || currentUser.role !== 'resident') return false;
    if (isDemoActive || currentUser.isSimulatedByAdmin) return false;
    const userRutClean = cleanRut(currentUser.rut || '');
    const matchedSub =
      userRutClean &&
      Array.isArray(unit.additionalUsers) &&
      cleanRut(unit.rut || '') !== userRutClean
        ? unit.additionalUsers.find((sub) => sub.rut && cleanRut(sub.rut) === userRutClean)
        : null;
    const targetRecord = matchedSub || unit;
    if (targetRecord.mustChangePassword) return true;
    const currentPass = String(targetRecord.password || '').trim();
    const unitNumStr = String(unit.number || '').trim();
    if (!currentPass) return true;
    if (currentPass === unitNumStr) return true;
    if (!/^\d{4}$/.test(currentPass)) return true;
    return false;
  }, [unit, currentUser, isDemoActive]);

  const isPasswordModalVisible = Boolean(showPasswordModal || requiresMandatoryPinChange);

  const handleSavePinSubmit = async (e) => {
    e.preventDefault();
    setPasswordError('');
    const pin = newPasswordInput.trim();
    const confirmPin = confirmPasswordInput.trim();
    if (!/^\d{4}$/.test(pin)) {
      setPasswordError('El PIN debe tener exactamente 4 dígitos numéricos (ej.: 4829).');
      return;
    }
    if (pin !== confirmPin) {
      setPasswordError('Los dos PIN ingresados no coinciden.');
      return;
    }
    if (pin === String(unit?.number || '').trim()) {
      setPasswordError('Tu nuevo PIN no puede ser igual al número de tu casa o unidad.');
      return;
    }
    setPasswordSaving(true);
    try {
      await changeResidentPassword(community.id, unit.id, pin);
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      if (requiresMandatoryPinChange && !showPasswordModal) {
        setPasswordSaved(false);
      } else {
        setPasswordSaved(true);
      }
    } finally {
      setPasswordSaving(false);
    }
  };

  if (!currentUser || currentUser.role !== 'resident') {
    return (
      <div className="p-8 text-center text-slate-500">
        No has iniciado sesión como residente.
      </div>
    );
  }

  if (!community || !unit) return null;

  // Cálculos de la comunidad (si el nuevo período está EN PROCESO, mostrar la liquidación cerrada vigente en cobro)
  const commTotals = calculateCommunityTotals(community);
  const handoverBase = resolveHandoverBillingBase(community, commTotals);
  const activeBillComm = isDemoActive ? community : (handoverBase.billCommunity || community);
  const activeBillTotals = isDemoActive ? commTotals : (handoverBase.billTotals || commTotals);
  const totalExpenses = activeBillTotals.totalExpenses;
  const reserveFundAmount = activeBillTotals.reserveFundAmount;
  const grandTotal = activeBillTotals.grandTotal;
  const totalCollected = commTotals.totalCollected;
  const communityCashBalance = commTotals.financialBalance;

  // Cálculos integrales de la unidad (desglosando cuota del último período cerrado vs deuda previa real mientras el nuevo mes está en proceso)
  const rawFin = getUnitFinancials(unit);
  const fin = isDemoActive
    ? rawFin
    : (handoverBase.resolveUnitFin ? handoverBase.resolveUnitFin(unit, rawFin) : rawFin);
  const previousDebt = fin.previousDebt;
  const currentCharge = fin.currentCharge;
  const extraCharge = fin.extraCharge;
  const paidSoFar = fin.paidAmount;
  const totalToPay = fin.pendingDebt;
  const favorBalance = fin.favorBalance;
  const isUpToDate = fin.isFullyPaid;

  // Historial de pagos de esta casa separado entre período activo e histórico de meses anteriores
  const activeResidentPeriodKey = community?.activePeriod?.year && community?.activePeriod?.month
    ? `${community.activePeriod.year}-${String(community.activePeriod.month).padStart(2, '0')}`
    : '';
  const allVisibleUnitPayments = (community.paymentReports || []).filter(
    p => (p.unitId ? p.unitId === unit.id : String(p.unitNumber) === String(unit.number)) &&
         p.resolutionType !== 'RECHAZADO_SILENCIOSO' &&
         p.status !== 'RECHAZADO'
  );
  const unitPayments = allVisibleUnitPayments.filter(p => {
    if (p.status === 'PENDIENTE') return true;
    const pKey = p.archivedInPeriod || p.accountingPeriod || p.accountSnapshot?.period || '';
    return !activeResidentPeriodKey || !pKey || pKey === activeResidentPeriodKey;
  });
  const historicalUnitPayments = allVisibleUnitPayments.filter(p => {
    if (p.status === 'PENDIENTE') return false;
    const pKey = p.archivedInPeriod || p.accountingPeriod || p.accountSnapshot?.period || '';
    return Boolean(activeResidentPeriodKey && pKey && pKey !== activeResidentPeriodKey);
  });

  // Configuración de datos bancarios con aislamiento total para la Demostración
  const demoBankInfo = {
    bank: 'Banco Estado',
    accountType: 'Cuenta Corriente',
    accountNumber: '21000984210',
    holderName: 'Comunidad Demostración ARANPRO',
    rut: '65.201.340-9',
    email: 'demo.pagos@aranpro.cl'
  };
  const displayBankInfo = isDemoActive ? demoBankInfo : (community.bankInfo || demoBankInfo);

  const handleCopyBankInfo = () => {
    const text = `Datos de Transferencia - ${displayCommunityName}:\nBanco: ${displayBankInfo.bank}\nTipo: ${displayBankInfo.accountType}\nN° Cuenta: ${displayBankInfo.accountNumber}\nTitular: ${displayBankInfo.holderName}\nRUT: ${displayBankInfo.rut}\nCorreo Comprobantes: ${displayBankInfo.email}`;
    navigator.clipboard.writeText(text);
    setCopiedBank(true);
    setTimeout(() => setCopiedBank(false), 2500);
  };

  // Compartir Colilla Oficial por WhatsApp o Web Share API
  const handleShareBill = () => {
    const dueDateStr = activeBillComm?.activePeriod?.dueDate ? formatDate(activeBillComm.activePeriod.dueDate) : 'Próximos días';
    const periodLabel = `${getMonthName(activeBillComm?.activePeriod?.month) || activeBillComm?.activePeriod?.month || 'Período Activo'} ${activeBillComm?.activePeriod?.year || '2026'}`;
    const shareText = `*COLILLA OFICIAL DE GASTO COMÚN - ARANPRO*\n` +
      `🏢 *Comunidad:* ${displayCommunityName}\n` +
      `🏠 *Unidad:* Casa N° ${unit.number} (${unit.owner})\n` +
      `📅 *Período:* ${periodLabel}\n` +
      `💰 *Total a Pagar:* ${formatCLP(totalToPay)}\n` +
      `📅 *Vencimiento:* ${dueDateStr}\n\n` +
      `💳 *Datos para Transferencia:*\n` +
      `• Banco: ${displayBankInfo.bank} (${displayBankInfo.accountType})\n` +
      `• N° Cuenta: ${displayBankInfo.accountNumber}\n` +
      `• Titular: ${displayBankInfo.holderName}\n` +
      `• RUT: ${displayBankInfo.rut}\n` +
      `• Correo: ${displayBankInfo.email}\n` +
      `• Asunto requerido: Casa ${unit.number}\n\n` +
      `🌐 *Portal de Residentes:* https://aranpro.cl`;

    if (navigator.share) {
      navigator.share({
        title: `Colilla Gasto Común Casa ${unit.number} - ${displayCommunityName}`,
        text: shareText
      }).catch(() => {
        window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`, '_blank');
      });
    } else {
      window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`, '_blank');
    }
  };

  // Compartir Certificado Oficial por WhatsApp o Web Share API
  const handleShareCertificate = (cert) => {
    const certDateStr = cert.date ? formatDate(cert.date) : 'Emitido';
    const shareText = `*CERTIFICADO OFICIAL ARANPRO (Ley N° 21.442)*\n` +
      `📜 *Tipo:* ${cert.type}\n` +
      `🏢 *Comunidad:* ${displayCommunityName}\n` +
      `🏠 *Unidad:* Casa N° ${cert.unitNumber} (${cert.applicantName})\n` +
      `🔢 *Folio Oficial:* ${cert.folio}\n` +
      `🔐 *Código de Verificación:* ${cert.verificationCode || 'VRF-OK'}\n` +
      `📅 *Fecha de Emisión:* ${certDateStr}\n` +
      `Vigencia: consulte el registro digital\n` +
      `🏛️ *Finalidad:* ${cert.purpose || 'Trámites oficiales y legales'}\n\n` +
      `${verificationUrl(cert) || 'Sin verificación pública'}`;

    if (navigator.share) {
      navigator.share({
        title: `${cert.type} - Casa ${cert.unitNumber}`,
        text: shareText
      }).catch(() => {
        window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`, '_blank');
      });
    } else {
      window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`, '_blank');
    }
  };

  const handlePaymentSubmit = (e) => {
    e.preventDefault();
    reportPayment(community.id, {
      unitId: unit.id,
      unitNumber: unit.number,
      owner: unit.owner,
      amount: paymentForm.amount || totalToPay,
      date: paymentForm.date,
      transferNumber: paymentForm.transferNumber,
      receiptImg: paymentForm.receiptImg || 'https://images.unsplash.com/photo-1554224154-26032ffc0d07?auto=format&fit=crop&w=800&q=80',
      notes: paymentForm.notes
    });
    setPaymentSubmitted(true);
  };

  const totalDocsAndAnn = (community.announcements?.length || 0) + (community.documents?.length || 0);

  const residentTabs = [
    { id: 'resumen', label: 'Mi Vivienda & Resumen', shortLabel: 'Mi Casa', icon: Home, badge: null },
    { id: 'gastos', label: 'Gastos e Histórico', shortLabel: 'Boletas', icon: FileText, badge: (community.expenses?.length || 0) + (availableHistoricalPeriods.length > 0 ? ` + ${availableHistoricalPeriods.length}m` : '') },
    { id: 'mis-pagos', label: 'Mis Pagos y Recibos', shortLabel: 'Mis Pagos', icon: CheckCircle2, badge: unitPayments.length },
    { id: 'certificados', label: 'Mis Certificados Oficiales', shortLabel: 'Certificados', icon: Award, badge: myCertificates.length },
    { id: 'comunicados', label: 'Mural & Documentos', shortLabel: 'Mural', icon: Megaphone, badge: totalDocsAndAnn },
    { id: 'cuenta-bancaria', label: 'Datos para Pagar', shortLabel: 'Banco', icon: CreditCard, badge: null }
  ].filter((tab) => {
    if (tab.id === 'certificados') return isCommunityModuleEnabled(community, 'certificados');
    if (tab.id === 'comunicados') return isCommunityModuleEnabled(community, 'comunicados');
    return true;
  });

  const activeResTabObj = residentTabs.find(t => t.id === activeTab) || residentTabs[0];

  const renderResidentSidebar = (isMobile = false) => (
    <div className="flex flex-col h-full bg-white border-r border-[#E9EBE8]">
      {/* Cabecera de la Comunidad y Casa del Copropietario */}
      <div className="bg-[#0F3D2E] text-white p-4 border-b border-[#D4B895]/25 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#D4B895]/20 border border-[#D4B895]/40 flex items-center justify-center text-[#D4B895] shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="truncate">
              <span className="text-[9px] font-bold text-[#D4B895] tracking-wider uppercase block leading-tight">
                Portal Copropietario • ARANPRO
              </span>
              <h1 className="text-xs font-black text-white truncate">
                {displayCommunityName}
              </h1>
            </div>
          </div>
          {isMobile && (
            <button
              onClick={() => setMobileSidebarOpen(false)}
              className="p-1.5 text-white/70 hover:text-white rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="bg-[#0A291F]/90 border border-white/15 rounded-xl p-3 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-[#D4B895] flex items-center">
              <Home className="w-3.5 h-3.5 mr-1.5 text-[#D4B895]" />
              Unidad N° {unit.number}
            </span>
            <span className={`px-2 py-0.5 text-[9px] font-black rounded-full ${
              isUpToDate ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
            }`}>
              {isUpToDate ? 'AL DÍA' : 'PENDIENTE'}
            </span>
          </div>
          <p className="text-[11px] font-semibold text-white truncate">{unit.owner}</p>
          {unit.isCommittee && (
            <div className="pt-0.5">
              <span className="px-2 py-0.5 text-[9px] font-black bg-[#D4B895] text-[#0F3D2E] rounded-md inline-flex items-center">
                🛡️ {unit.committeeRole || 'Comité de Administración'}
              </span>
            </div>
          )}
          <p className="text-[10px] text-white/60 truncate">{community.address}, {community.city}</p>
        </div>
      </div>

      {/* Navegación Vertical */}
      <div className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
        <span className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
          Menú del Copropietario
        </span>
        {residentTabs.map((tab) => {
          const IconComp = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                if (isMobile) setMobileSidebarOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${
                isActive
                  ? 'bg-[#0F3D2E] text-white shadow-xs'
                  : 'text-[#4A4F4F] hover:bg-[#F5F4EF] hover:text-[#0F3D2E]'
              }`}
            >
              <div className="flex items-center space-x-2.5 min-w-0">
                <IconComp className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#D4B895]' : 'text-slate-400'}`} />
                <span className="truncate">{tab.label}</span>
              </div>
              {tab.badge !== null && (
                <span className={`ml-2 px-2 py-0.5 text-[10px] font-black rounded-full shrink-0 ${
                  isActive ? 'bg-[#D4B895] text-[#0F3D2E]' : 'bg-slate-100 text-slate-600'
                }`}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Acciones Rápidas del Vecino en Cuadrícula 2x2 Compacta */}
      <div className="p-2.5 bg-[#F5F4EF]/90 border-t border-[#E9EBE8] space-y-1.5">
        <span className="px-1 text-[9px] font-bold uppercase tracking-wider text-[#4A4F4F] block">
          Acciones Rápidas • Casa N° {unit.number}
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={() => {
              setMobileSidebarOpen(false);
              setPaymentSubmitted(false);
              setPaymentForm(prev => ({ ...prev, amount: totalToPay > 0 ? totalToPay : '' }));
              setShowPayModal(true);
            }}
            className="px-2 py-2 text-[11px] font-bold bg-[#0F3D2E] hover:bg-[#0A291F] text-white rounded-xl transition-colors flex items-center justify-center shadow-2xs"
          >
            <Send className="w-3.5 h-3.5 mr-1.5 text-[#D4B895] shrink-0" />
            <span className="truncate">Informar Pago</span>
          </button>

          <button
            onClick={() => {
              setMobileSidebarOpen(false);
              setShowBillModal(true);
            }}
            className="px-2 py-2 text-[11px] font-bold bg-white hover:bg-slate-50 text-[#0F3D2E] border border-[#D4B895] rounded-xl transition-colors flex items-center justify-center cursor-pointer"
            title="Ver e imprimir su Colilla Individual de Cobro"
          >
            <Printer className="w-3.5 h-3.5 mr-1.5 text-[#0F3D2E] shrink-0" />
            <span className="truncate">Colilla PDF</span>
          </button>

          <button
            onClick={() => {
              setMobileSidebarOpen(false);
              setShowExpenseReportModal(true);
            }}
            className="px-2 py-2 text-[11px] font-bold bg-[#F5F4EF] hover:bg-[#eae7dd] text-[#0F3D2E] border border-[#D4B895] rounded-xl transition-colors flex items-center justify-center cursor-pointer"
            title="Ver Informe Oficial de Rendición de Gastos Comunes (Ley N° 21.442)"
          >
            <FileCheck className="w-3.5 h-3.5 mr-1.5 text-[#0F3D2E] shrink-0" />
            <span className="truncate">Rendición PDF</span>
          </button>

          <button
            onClick={() => {
              setMobileSidebarOpen(false);
              setPasswordSaved(false);
              setNewPasswordInput('');
              setShowPasswordModal(true);
            }}
            className="px-2 py-2 text-[11px] font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl transition-colors flex items-center justify-center"
          >
            <KeyRound className="w-3.5 h-3.5 mr-1.5 text-[#0F3D2E] shrink-0" />
            <span className="truncate">Mi Clave</span>
          </button>

          <button
            onClick={() => { logout(); onBack(); }}
            className="px-2 py-2 text-[11px] font-bold bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 rounded-xl transition-colors flex items-center justify-center"
            title="Cerrar sesión"
          >
            <LogOut className="w-3.5 h-3.5 mr-1.5 shrink-0" />
            <span className="truncate">Salir</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-100/60 flex flex-col">
      {/* BARRA SUPERIOR FIJA DE CONTROL DE DEMOSTRACIÓN EN VIVO */}
      {isDemoActive && (
        <div className="bg-[#0F3D2E] text-white px-4 py-2.5 shadow-md flex flex-wrap items-center justify-between gap-2 sticky top-0 z-50 border-b-2 border-[#D4B895]">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded bg-[#D4B895] text-[#0F3D2E] font-black text-[10px] tracking-wider uppercase">
              ★ DEMOSTRACIÓN ARANPRO
            </span>
            <span className="text-xs text-white/95">
              Evaluando: <strong className="text-[#D4B895]">{unit.isCommittee ? `🛡️ ${unit.committeeRole || 'Comité'} (Casa ${unit.number})` : `🏠 Copropietario al Día (Casa ${unit.number})`}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            {!unit.isCommittee ? (
              <button
                type="button"
                onClick={() => loginResident(community.slug, '1', '1')}
                className="px-3 py-1.5 bg-white hover:bg-slate-100 text-[#0F3D2E] font-black rounded-xl text-xs shadow-xs transition-transform active:scale-95 cursor-pointer flex items-center gap-1.5"
                title="Cambiar con 1 clic a la vista de Integrante del Comité"
              >
                <span>🛡️ Cambiar a Vista Comité (Casa 1)</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => loginResident(community.slug, '6', '6')}
                className="px-3 py-1.5 bg-[#D4B895] hover:bg-[#c4a885] text-[#0F3D2E] font-black rounded-xl text-xs shadow-xs transition-transform active:scale-95 cursor-pointer flex items-center gap-1.5"
                title="Cambiar con 1 clic a la vista de Copropietario / Residente"
              >
                <span>🏠 Cambiar a Vista Copropietario (Casa 6)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (logout) logout();
                if (onBack) onBack();
              }}
              className="px-2.5 py-1.5 bg-[#0A291F] hover:bg-rose-900 text-white/80 hover:text-white rounded-xl text-xs transition-colors cursor-pointer"
            >
              Salir de Demo
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col lg:flex-row pb-20 lg:pb-0">
      
      {/* Barra Superior Compacta en Celular (< lg) */}
      <div className="lg:hidden sticky top-0 z-30 bg-[#0F3D2E] text-white px-4 py-2.5 border-b border-[#D4B895]/30 flex items-center justify-between shadow-sm">
        <div className="flex items-center space-x-2.5 min-w-0">
          <button
            onClick={() => setMobileSidebarOpen(true)}
            className="p-2 bg-white/10 hover:bg-white/20 text-[#D4B895] rounded-xl flex items-center shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="truncate">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#D4B895] block leading-tight truncate">
              Casa N° {unit.number} • {displayCommunityName}
            </span>
            <span className="text-xs font-black text-white truncate block">
              {activeResTabObj.label}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <NotificationCenterBell theme="dark" compact />
          <button
            onClick={() => { setPasswordSaved(false); setNewPasswordInput(''); setShowPasswordModal(true); }}
            className="px-2.5 py-1.5 bg-white/10 text-[#D4B895] rounded-lg text-[11px] font-bold flex items-center shrink-0"
          >
            <KeyRound className="w-3.5 h-3.5 mr-1" />
            Clave
          </button>
        </div>
      </div>

      {/* Drawer Lateral en Celular (< lg) */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative w-80 max-w-[85vw] h-full z-10 shadow-2xl">
            {renderResidentSidebar(true)}
          </div>
        </div>
      )}

      {/* Panel Lateral Izquierdo Fijo desde el Tope de la Página en Computador (lg+) */}
      <aside className="hidden lg:block w-68 xl:w-72 shrink-0">
        <div className="sticky top-0 h-screen">
          {renderResidentSidebar(false)}
        </div>
      </aside>

      {/* Columna Derecha: Barra Superior del Software + Área Principal */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="hidden lg:flex sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E9EBE8] px-6 h-16 items-center justify-between gap-4 shadow-2xs">
          <div className="flex items-center space-x-3 min-w-0">
            <span className="text-sm font-black text-[#0F3D2E] truncate">{activeResTabObj.label}</span>
            <span className="text-slate-300">•</span>
            <span className="text-xs font-semibold text-slate-600 truncate">
              Casa N° {unit.number} ({unit.owner})
            </span>
          </div>

          <div
            onClick={onBack}
            className="cursor-pointer shrink-0 hover:opacity-90 transition-opacity"
            title="Ir a la página principal de ARANPRO"
          >
            <AranproLogo variant="horizontal" size="sm" />
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            <NotificationCenterBell theme="light" />
            <button
              onClick={onBack}
              className="px-3 py-1.5 text-xs font-bold text-[#4A4F4F] hover:text-[#0F3D2E] hover:bg-[#F5F4EF] rounded-xl transition-colors flex items-center"
            >
              <Globe className="w-3.5 h-3.5 mr-1.5 text-[#0F3D2E]" />
              Ver Web Pública
            </button>
            <span className="px-3.5 py-1.5 bg-[#0F3D2E] text-[#F5F4EF] text-xs font-bold rounded-xl flex items-center">
              <Home className="w-3.5 h-3.5 mr-1.5 text-[#D4B895]" />
              Casa N° {unit.number}
            </span>
            <button
              onClick={() => { logout(); onBack(); }}
              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
              title="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 px-4 sm:px-6 lg:px-8 py-5 space-y-6">

        {activeTab === 'resumen' && (
          <div className="space-y-6">

            {/* 0. RECUADRO DESTACADO DE AVISOS / COMUNICADOS RECIENTES Y PANEL EXCLUSIVO DEL COMITÉ */}
            <div className="bg-white p-5 rounded-3xl border-2 border-[#D4B895]/80 shadow-xs space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-[#0F3D2E] text-[#D4B895] flex items-center justify-center shrink-0">
                    <Megaphone className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center space-x-2 flex-wrap">
                      <h3 className="text-sm sm:text-base font-black text-[#0F3D2E]">
                        Avisos y Comunicados de {displayCommunityName}
                      </h3>
                      {unit.isCommittee && (
                        <span className="px-2 py-0.5 text-[10px] font-black bg-[#0F3D2E] text-[#D4B895] rounded-full">
                          🛡️ Habilitado como {unit.committeeRole || 'Comité'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      Notificaciones oficiales de la Administración y del Comité de Administración.
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2 shrink-0">
                  {unit.isCommittee && (
                    <button
                      onClick={() => setShowCommitteeAnnForm(!showCommitteeAnnForm)}
                      className="px-3.5 py-2 bg-[#0F3D2E] hover:bg-[#0A291F] text-white text-xs font-bold rounded-xl flex items-center shadow-2xs transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1 text-[#D4B895]" />
                      {showCommitteeAnnForm ? 'Cerrar' : 'Publicar Aviso Comité'}
                    </button>
                  )}
                  <button
                    onClick={() => setActiveTab('comunicados')}
                    className="px-3 py-2 bg-[#F5F4EF] hover:bg-[#D4B895]/30 text-[#0F3D2E] text-xs font-bold rounded-xl transition-colors"
                  >
                    Ver Todos ({(community.announcements || []).length}) →
                  </button>
                </div>
              </div>

              {/* Formulario exclusivo habilitado solo si el vecino es Integrante del Comité */}
              {unit.isCommittee && showCommitteeAnnForm && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addAnnouncement(community.id, {
                      ...committeeAnnForm,
                      author: `Comité de Administración (${unit.committeeRole || 'Miembro'} • Unidad ${unit.number} ${unit.owner})`
                    });
                    setCommitteeAnnForm({ title: '', content: '', priority: 'Importante' });
                    setShowCommitteeAnnForm(false);
                  }}
                  className="bg-[#F5F4EF] p-4 rounded-2xl border border-[#D4B895] space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-[#0F3D2E]">
                      📢 Publicar Comunicado Oficial como {unit.committeeRole || 'Comité de Administración'}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500">
                      Llegará de inmediato a toda la comunidad y al Administrador
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        required
                        placeholder="Título del aviso (ej: Citación reunión / Aviso seguridad)"
                        value={committeeAnnForm.title}
                        onChange={(e) => setCommitteeAnnForm({ ...committeeAnnForm, title: e.target.value })}
                        className="w-full px-3.5 py-2 bg-white rounded-xl border border-slate-300 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <select
                        value={committeeAnnForm.priority}
                        onChange={(e) => setCommitteeAnnForm({ ...committeeAnnForm, priority: e.target.value })}
                        className="w-full px-3 py-2 bg-white rounded-xl border border-slate-300 text-xs font-bold"
                      >
                        <option value="Informativo">Informativo</option>
                        <option value="Importante">Importante</option>
                        <option value="Urgente">🚨 Urgente</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      required
                      placeholder="Escribe el comunicado para los vecinos de la comunidad..."
                      value={committeeAnnForm.content}
                      onChange={(e) => setCommitteeAnnForm({ ...committeeAnnForm, content: e.target.value })}
                      className="flex-1 px-3.5 py-2 bg-white rounded-xl border border-slate-300 text-xs"
                    />
                    <button
                      type="submit"
                      className="px-5 py-2 bg-[#0F3D2E] hover:bg-[#0A291F] text-[#F5F4EF] font-bold text-xs rounded-xl shrink-0"
                    >
                      Publicar a la Comunidad
                    </button>
                  </div>
                </form>
              )}

              {/* Lista de los últimos comunicados activos */}
              {(community.announcements && community.announcements.length > 0) ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {community.announcements.slice(0, 2).map((ann) => {
                    const isFromCommittee = (ann.author || '').toLowerCase().includes('comité') || (ann.author || '').toLowerCase().includes('comite');
                    return (
                      <div
                        key={ann.id}
                        className={`p-3.5 rounded-2xl border space-y-1 ${
                          ann.priority === 'Urgente'
                            ? 'bg-rose-50/80 border-rose-200'
                            : isFromCommittee
                            ? 'bg-[#F5F4EF] border-[#D4B895]'
                            : 'bg-slate-50/90 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center space-x-1.5">
                            <span className={`px-2 py-0.5 text-[10px] font-black rounded-full ${
                              ann.priority === 'Urgente'
                                ? 'bg-rose-600 text-white'
                                : ann.priority === 'Importante'
                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}>
                              {ann.priority}
                            </span>
                            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                              isFromCommittee
                                ? 'bg-[#0F3D2E] text-[#D4B895]'
                                : 'bg-white text-[#0F3D2E] border border-slate-200'
                            }`}>
                              {isFromCommittee ? `👥 ${ann.author}` : `🛡️ ${ann.author || 'Administración ARANPRO'}`}
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-semibold">{formatDate(ann.date)}</span>
                        </div>
                        <h4 className="text-xs font-black text-slate-900">{ann.title}</h4>
                        <p className="text-xs text-slate-600 leading-relaxed">{ann.content}</p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">No hay comunicados recientes.</p>
              )}
            </div>
            
            {/* 1. ESTADO DE MI VIVIENDA (CARD DESTACADA CON MONTO A FAVOR / EN CONTRA Y CONVENIO REPACTADO) */}
            <div className={`p-6 sm:p-8 rounded-3xl border shadow-md transition-all ${
              favorBalance > 0
                ? 'bg-emerald-950/20 border-emerald-400 text-slate-900'
                : isUpToDate
                ? 'bg-emerald-950/15 border-emerald-300/80 text-slate-900'
                : 'bg-rose-950/20 border-rose-300/80 text-slate-900'
            }`}>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                
                <div className="space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    {favorBalance > 0 ? (
                      <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-900 border border-emerald-300 flex items-center shadow-2xs">
                        <CheckCircle2 className="w-4 h-4 mr-1 text-emerald-600" />
                        ¡AL DÍA + SALDO A FAVOR!
                      </span>
                    ) : isUpToDate ? (
                      <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center shadow-2xs">
                        <CheckCircle2 className="w-4 h-4 mr-1 text-emerald-600" />
                        ¡ESTADO AL DÍA!
                      </span>
                    ) : paidSoFar > 0 ? (
                      <span className="px-3 py-1 rounded-full text-xs font-black bg-amber-100 text-amber-800 border border-amber-300 flex items-center shadow-2xs">
                        <AlertCircle className="w-4 h-4 mr-1 text-amber-600" />
                        ABONO PARCIAL • SALDO EN CONTRA
                      </span>
                    ) : (
                      <span className="px-3 py-1 rounded-full text-xs font-black bg-rose-100 text-rose-800 border border-rose-300 flex items-center shadow-2xs animate-pulse">
                        <AlertCircle className="w-4 h-4 mr-1 text-rose-600" />
                        MONTO EN CONTRA • PENDIENTE DE PAGO
                      </span>
                    )}
                    <span className="text-xs text-slate-600 font-semibold">
                      Dueño: <strong>{unit.owner}</strong>
                    </span>
                    {currentUser.loggedUserName && currentUser.loggedUserName !== unit.owner && (
                      <span className="px-2 py-0.5 rounded-md bg-[#0F3D2E] text-[#D4B895] text-[10px] font-bold">
                        Sesión activa: {currentUser.loggedUserName} ({currentUser.loggedUserRole})
                      </span>
                    )}
                  </div>

                  <div className="flex items-baseline gap-3 flex-wrap">
                    <h2 className={`text-3xl sm:text-4xl font-black tracking-tight ${
                      favorBalance > 0
                        ? 'text-emerald-700'
                        : totalToPay > 0
                        ? 'text-rose-700'
                        : 'text-slate-900'
                    }`}>
                      {favorBalance > 0
                        ? `+ ${formatCLP(favorBalance)} a Favor`
                        : totalToPay > 0
                        ? `- ${formatCLP(totalToPay)} por Pagar`
                        : '$ 0 (Al Día)'}
                    </h2>
                    {paidSoFar > 0 && (
                      <span className="px-2.5 py-1 rounded-xl bg-white/80 border border-emerald-300 text-emerald-800 text-xs font-bold">
                        Pagado este mes: {formatCLP(paidSoFar)}
                      </span>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600">
                    {favorBalance > 0
                      ? `Pagaste ${formatCLP(paidSoFar)} sobre un cobro de ${formatCLP(fin.totalBilledThisPeriod)}. Te queda un saldo a favor de ${formatCLP(favorBalance)} que se descontará automáticamente en tu próxima colilla.`
                      : isUpToDate
                      ? 'No registras montos pendientes en tu unidad para este período.'
                      : `Gasto del Mes: ${formatCLP(currentCharge)}${extraCharge > 0 ? ` + Cobro Extra: ${formatCLP(extraCharge)}` : ''}${previousDebt > 0 ? ` + Saldo Anterior: ${formatCLP(previousDebt)}` : ''}${fin.repactacionActive && fin.repactedInstallment > 0 ? ` + Cuota Deuda Histórica Repactada: ${formatCLP(fin.repactedInstallment)}` : ''}${paidSoFar > 0 ? ` - Abonado: ${formatCLP(paidSoFar)}` : ''}`
                    }
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={() => {
                      setPaymentSubmitted(false);
                      setPaymentForm(prev => ({ ...prev, amount: totalToPay > 0 ? totalToPay : '' }));
                      setShowPayModal(true);
                    }}
                    className="w-full sm:w-auto px-6 py-3 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold text-sm rounded-2xl shadow-md transition-all flex items-center justify-center cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4 mr-2" />
                    Informar Transferencia
                  </button>

                  <button
                    onClick={() => setShowBillModal(true)}
                    className="w-full sm:w-auto px-5 py-3 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold text-sm rounded-2xl shadow-xs transition-colors flex items-center justify-center cursor-pointer"
                    title="Ver su Colilla Individual de Cobro foliada"
                  >
                    <FileText className="w-4 h-4 mr-2 text-[#0F3D2E]" />
                    Ver Colilla de Cobro
                  </button>

                  <button
                    onClick={handleShareBill}
                    className="w-full sm:w-auto px-4 py-3 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm rounded-2xl shadow-xs transition-colors flex items-center justify-center cursor-pointer"
                    title="Compartir resumen y colilla por WhatsApp o aplicaciones del celular"
                  >
                    <Share2 className="w-4 h-4 mr-2 text-white" />
                    Compartir WhatsApp
                  </button>

                  <button
                    onClick={() => {
                      setSelectedResidentPeriod(
                        handoverBase.isHandoverBaseActive ? handoverBase.basePeriodKey : 'active'
                      );
                      setShowExpenseReportModal(true);
                    }}
                    className="w-full sm:w-auto px-5 py-3 bg-[#F5F4EF] hover:bg-[#eae7dd] text-[#0F3D2E] border border-[#D4B895] font-bold text-sm rounded-2xl shadow-xs transition-colors flex items-center justify-center cursor-pointer"
                    title="Ver Rendición Oficial de Gastos Comunes de la Comunidad (Ley N° 21.442)"
                  >
                    <FileCheck className="w-4 h-4 mr-2 text-[#0F3D2E]" />
                    Ver Rendición de Gastos
                  </button>
                </div>

              </div>

              {(community.activePeriod?.originType === 'previous_admin' || handoverBase.isHandoverBaseActive) && (
                <div className="mt-4 p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs leading-relaxed flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <strong className="block text-amber-900 uppercase tracking-wider text-[11px]">
                      Origen de tu Saldo en Cobro — Gasto Común {handoverBase.isHandoverBaseActive ? `${getMonthName(handoverBase.baseHistory.month)} ${handoverBase.baseHistory.year}` : `${getMonthName(community.activePeriod.month)} ${community.activePeriod.year}`} (Cerrado por Administración Anterior)
                    </strong>
                    <p>
                      {handoverBase.isHandoverBaseActive ? (
                        <>
                          El saldo actualmente en recaudación (pagar hasta el <strong>15-12-2026</strong>) proviene del cierre de <strong>{getMonthName(handoverBase.baseHistory.month)} {handoverBase.baseHistory.year}</strong> emitido por la <strong>{handoverBase.baseHistory.closedByAdminName || 'Administración Anterior'}</strong> (Gastos Comunes: <strong>{formatCLP(handoverBase.baseHistory.totalExpenses)}</strong> + Fondo de Reserva {handoverBase.baseHistory.reserveFundPercentage}%: <strong>{formatCLP(handoverBase.baseHistory.reserveFundAmount)}</strong> = Total Comunidad: <strong>{formatCLP(handoverBase.baseHistory.grandTotal)}</strong>). El período de <strong>{getMonthName(community.activePeriod?.month)} {community.activePeriod?.year}</strong> se encuentra en preparación bajo metodología <strong>ARANPRO</strong>.
                        </>
                      ) : (
                        <>
                          Los gastos comunes del período <strong>{getMonthName(community.activePeriod.month)} {community.activePeriod.year}</strong> fueron determinados y cerrados por <strong>{community.activePeriod.closedByAdminName || 'la Administración Anterior'}</strong>. Su recaudación en la cuenta oficial del condominio es gestionada por <strong>ARANPRO Gestión Integral</strong> conforme al Acta de Traspaso.
                        </>
                      )}
                    </p>
                  </div>
                  {handoverBase.isHandoverBaseActive && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedResidentPeriod(handoverBase.basePeriodKey);
                          setActiveTab('gastos');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] text-[#D4B895] font-black text-xs cursor-pointer"
                      >
                        Ver Desglose Noviembre ({formatCLP(handoverBase.baseHistory.grandTotal)})
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Desglose separado: Gasto del Mes | Saldo Anterior | Cuota Deuda Repactada | Pagado / Saldo */}
              <div className="mt-6 pt-5 border-t border-slate-200/80 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                <div className="bg-white/70 p-2.5 rounded-xl border border-slate-200/70">
                  <span className="text-slate-500 block">Gasto del Mes:</span>
                  <span className="font-black text-slate-900 text-sm">{formatCLP(currentCharge)}</span>
                </div>
                <div className="bg-white/70 p-2.5 rounded-xl border border-slate-200/70">
                  <span className="text-slate-500 block">Saldo Anterior:</span>
                  <span className={`font-black text-sm ${previousDebt > 0 ? 'text-rose-600' : 'text-slate-800'}`}>
                    {formatCLP(previousDebt)}
                  </span>
                </div>
                {fin.repactacionActive ? (
                  <div className="bg-amber-50/90 p-2.5 rounded-xl border border-amber-300">
                    <span className="text-amber-900 font-bold block">
                      Cuota Repactada ({Math.min(fin.repactacionPaidInstallments + 1, fin.repactacionTotalInstallments)}/{fin.repactacionTotalInstallments}):
                    </span>
                    <span className="font-black text-amber-950 text-sm">{formatCLP(fin.repactedInstallment)}</span>
                  </div>
                ) : (
                  <div className="bg-white/70 p-2.5 rounded-xl border border-slate-200/70">
                    <span className="text-slate-500 block">Cobro Individual:</span>
                    <span className="font-bold text-amber-800 text-sm">{formatCLP(extraCharge)}</span>
                  </div>
                )}
                <div className="bg-white/70 p-2.5 rounded-xl border border-slate-200/70">
                  <span className="text-slate-500 block">Total Mes Exigible:</span>
                  <span className="font-black text-[#0F3D2E] text-sm">{formatCLP(fin.totalBilledThisPeriod)}</span>
                </div>
                <div className="bg-white/70 p-2.5 rounded-xl border border-slate-200/70">
                  <span className="text-slate-500 block">Monto Pagado:</span>
                  <span className="font-black text-emerald-700 text-sm">{formatCLP(paidSoFar)}</span>
                </div>
                <div className="bg-white/70 p-2.5 rounded-xl border border-slate-200/70">
                  <span className="text-slate-500 block">Vencimiento:</span>
                  <span className="font-bold text-slate-800 text-sm">{formatDate(community.activePeriod.dueDate)}</span>
                </div>
              </div>

              {/* RECUADRO ESPECIAL: EVOLUCIÓN DE DEUDA HISTÓRICA REPACTADA (SOLO PARA VECINOS CON CONVENIO ACTIVO) */}
              {fin.repactacionActive && (
                <div className="mt-5 p-4 bg-white rounded-2xl border-2 border-amber-300 shadow-2xs space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                        Convenio de Deuda Histórica Repactada (Separada de tu Gasto del Mes)
                      </span>
                      <h4 className="text-sm font-black text-slate-900 mt-1">
                        Evolución y Rebaja de tu Deuda Histórica • {unit.repactacion?.notes || 'Convenio en cuotas'}
                      </h4>
                    </div>
                    <span className="text-xs font-black text-[#0F3D2E] bg-[#F5F4EF] px-3 py-1 rounded-xl border border-[#D4B895]">
                      Cuota Actual: {Math.min(fin.repactacionPaidInstallments + 1, fin.repactacionTotalInstallments)} de {fin.repactacionTotalInstallments} ({formatCLP(fin.repactedInstallment)}/mes)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-slate-500 block">Deuda Histórica Inicial:</span>
                      <span className="font-black text-slate-900 text-sm">{formatCLP(fin.repactacionTotal)}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                      <span className="text-emerald-700 font-semibold block">Total Ya Rebajado ({fin.repactacionPaidInstallments} cuotas):</span>
                      <span className="font-black text-emerald-800 text-sm">- {formatCLP(fin.repactacionAlreadyPaidAmount)}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                      <span className="text-amber-800 font-semibold block">Cuota Cobrada este Mes:</span>
                      <span className="font-black text-amber-950 text-sm">{formatCLP(fin.repactedInstallment)}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#F5F4EF] border border-[#D4B895]">
                      <span className="text-[#0F3D2E] font-semibold block">Saldo Convenio tras este mes:</span>
                      <span className="font-black text-[#0F3D2E] text-sm">
                        {formatCLP(Math.max(0, fin.repactacionRemainingBeforeThisMonth - fin.repactedInstallment))}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Usuarios / Pagadores registrados en esta unidad */}
              {Array.isArray(unit.additionalUsers) && unit.additionalUsers.length > 0 && (
                <div className="mt-4 pt-3 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-700">
                    👥 Usuarios habilitados en esta unidad (Dueño y Pagador/Arrendatario/Familiar):
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-slate-800">
                      Dueño: {unit.owner} ({unit.rut || 'S/RUT'})
                    </span>
                    {unit.additionalUsers.map((sub, i) => (
                      <span key={sub.id || i} className="px-2.5 py-1 rounded-lg bg-[#F5F4EF] border border-[#D4B895] font-bold text-[#0F3D2E]">
                        {sub.role}: {sub.name} ({sub.rut || 'S/RUT'})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 2. DASHBOARD FINANCIERO DE LA COMUNIDAD (NÚMEROS ROJOS O VERDES REALES) */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0F3D2E]">
                    Transparencia Comunitaria
                  </span>
                  <h3 className="text-xl font-black text-slate-900">
                    Estado Real de las Cuentas del Condominio
                  </h3>
                  <p className="text-xs text-slate-500">
                    Período {getMonthName(community.activePeriod.month)} {community.activePeriod.year}
                  </p>
                </div>

                <div className="flex items-center space-x-2 text-xs">
                  <span className="text-slate-400">Balance del período:</span>
                  <span className={`px-2.5 py-1 rounded-full font-bold ${
                    communityCashBalance >= 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}>
                    {communityCashBalance >= 0 ? 'Superávit Operacional' : 'Déficit Temporal'}
                  </span>
                </div>
              </div>

              {/* Macro Indicators Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                
                {/* Gastos Totales */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <span className="text-xs text-slate-500 font-medium block">Total Gastos Operacionales</span>
                  <span className="text-xl font-black text-slate-900 block mt-1">
                    {formatCLP(totalExpenses)}
                  </span>
                  <span className="text-[11px] text-slate-400">Suma de todas las facturas</span>
                </div>

                {/* Fondo de Reserva */}
                <div className="p-4 rounded-2xl bg-[#F5F4EF]/60 border border-[#D4B895]/60">
                  <span className="text-xs text-[#0A291F] font-semibold block">Fondo de Reserva ({community.reserveFundPercentage}%)</span>
                  <span className="text-xl font-black text-indigo-950 block mt-1">
                    {formatCLP(reserveFundAmount)}
                  </span>
                  <span className="text-[11px] text-[#0F3D2E]/80">Ahorro legal Ley 21.442</span>
                </div>

                {/* Recaudado */}
                <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/60">
                  <span className="text-xs text-emerald-700 font-semibold block">Total Recaudado</span>
                  <span className="text-xl font-black text-emerald-900 block mt-1">
                    {formatCLP(totalCollected)}
                  </span>
                  <span className="text-[11px] text-emerald-600/80">
                    {community.units.filter(u => u.paid).length} de {community.totalUnits} casas al día
                  </span>
                </div>

                {/* Saldo en Caja / Números rojos o verdes */}
                <div className={`p-4 rounded-2xl border ${
                  communityCashBalance >= 0
                    ? 'bg-emerald-100/50 border-emerald-300 text-emerald-950'
                    : 'bg-rose-100/50 border-rose-300 text-rose-950'
                }`}>
                  <span className="text-xs font-semibold block">
                    {communityCashBalance >= 0 ? 'Saldo a Favor (Verde)' : 'Diferencia por Recaudar (Rojo)'}
                  </span>
                  <span className="text-xl font-black block mt-1">
                    {formatCLP(communityCashBalance)}
                  </span>
                  <span className="text-[11px] opacity-80">
                    {communityCashBalance >= 0 ? 'Cuentas cubiertas' : 'Pendiente pago de vecinos morosos'}
                  </span>
                </div>

              </div>

              {/* Enlace directo a ver todos los respaldos */}
              <div className="pt-2 flex justify-end">
                <button
                  onClick={() => setActiveTab('gastos')}
                  className="text-xs font-bold text-[#0F3D2E] hover:text-indigo-800 flex items-center"
                >
                  Ver el detalle y boletas de cada gasto →
                </button>
              </div>
            </div>

            {/* 3. TRÁMITES RÁPIDOS Y CERTIFICADOS OFICIALES */}
            <div className="p-6 bg-[#F5F4EF] rounded-3xl border border-[#D4B895]/60 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center space-x-3.5">
                <div className="p-3 bg-white rounded-2xl text-[#0F3D2E] border border-[#D4B895] shadow-2xs shrink-0">
                  <Award className="w-6 h-6 text-[#0F3D2E]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-black text-[#0F3D2E]">Certificados Oficiales de Copropiedad</h4>
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full text-[10px] font-bold">
                      Ley N° 21.442
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Descarga tus certificados al día (Gastos Comunes al Día, Residencia) con folio, timbre y código de verificación.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('certificados')}
                  className="flex-1 sm:flex-none px-4 py-2.5 bg-white hover:bg-slate-50 text-[#0F3D2E] border border-[#D4B895] font-bold text-xs rounded-xl shadow-xs transition-colors text-center cursor-pointer"
                >
                  Ver Mis Certificados ({myCertificates.length})
                </button>
                <button
                  type="button"
                  onClick={onOpenCertificates}
                  className="flex-1 sm:flex-none px-4 py-2.5 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold text-xs rounded-xl shadow-xs transition-colors text-center cursor-pointer"
                >
                  Solicitar Nuevo
                </button>
              </div>
            </div>

          </div>
        )}

        {/* TAB 2: DETALLE DE GASTOS CON RESPALDOS E HISTORIAL DE MESES ANTERIORES */}
        {activeTab === 'gastos' && (() => {
          const displayedExpenses = activeHistoricalObj ? activeHistoricalObj.expenses : (community.expenses || []);
          const displayedTotal = activeHistoricalObj ? activeHistoricalObj.grandTotal : grandTotal;
          const isPrevAdminDisplayed = activeHistoricalObj
            ? activeHistoricalObj.isPrev
            : community.activePeriod?.originType === 'previous_admin';
          const displayedAdminName = activeHistoricalObj
            ? activeHistoricalObj.adminName
            : (community.activePeriod?.originType === 'previous_admin'
                ? (community.activePeriod.closedByAdminName || 'Administración Anterior')
                : 'ARANPRO Gestión Integral');
          const displayedPeriodTitle = activeHistoricalObj
            ? activeHistoricalObj.label
            : `${getMonthName(community.activePeriod?.month)} ${community.activePeriod?.year || ''}`;

          return (
          <div className="space-y-5">
            {/* Selector de Período Actual vs Meses Históricos */}
            {availableHistoricalPeriods.length > 0 && (
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-[#0F3D2E]">
                    Selecciona el Mes a Consultar (Actual e Historial de Meses Anteriores)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {availableHistoricalPeriods.length} mes(es) histórico(s) disponibles
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedResidentPeriod('active')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      effectiveResidentPeriod === 'active'
                        ? 'bg-[#0F3D2E] text-[#D4B895] border-[#0F3D2E] shadow-xs'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {handoverBase.isHandoverBaseActive
                      ? `Período en Preparación (${getMonthName(community.activePeriod?.month)} ${community.activePeriod?.year} • ARANPRO)`
                      : `Período en Cobro (${getMonthName(community.activePeriod?.month)} ${community.activePeriod?.year})`}
                  </button>
                  {availableHistoricalPeriods.map((hp) => (
                    <button
                      key={hp.key}
                      type="button"
                      onClick={() => setSelectedResidentPeriod(hp.key)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                        effectiveResidentPeriod === hp.key
                          ? 'bg-[#0F3D2E] text-[#D4B895] border-[#0F3D2E] shadow-xs'
                          : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      <span>{hp.label}</span>
                      <span
                        className={`text-[9.5px] px-1.5 py-0.5 rounded-full font-bold ${
                          effectiveResidentPeriod === hp.key
                            ? 'bg-white/15 text-white'
                            : hp.isPrev
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {hp.isPrev ? 'Admin. Anterior' : 'ARANPRO'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold text-slate-900">
                    Gastos de {displayedPeriodTitle}
                  </h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                      isPrevAdminDisplayed
                        ? 'bg-amber-50 text-amber-900 border-amber-300'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    }`}
                  >
                    {isPrevAdminDisplayed
                      ? `Cerrado por: ${displayedAdminName}`
                      : 'Gestión ARANPRO'}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {isPrevAdminDisplayed
                    ? `Gastos determinados y cerrados por ${displayedAdminName} según carpeta de traspaso.`
                    : 'Transparencia total: revisa el detalle e informe oficial de gastos comunes del período.'}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="text-left sm:text-right">
                  <span className="text-xs text-slate-400 block">Total Gasto Común del Período</span>
                  <span className="text-xl font-black text-[#0F3D2E]">{formatCLP(displayedTotal)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowExpenseReportModal(true)}
                  className="px-4 py-2.5 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center cursor-pointer"
                  title="Ver y descargar el Informe Oficial de Rendición de Gastos Comunes en PDF"
                >
                  <FileCheck className="w-4 h-4 mr-1.5 text-[#D4B895]" />
                  Rendición Oficial (PDF)
                </button>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                    <tr>
                      <th className="px-5 py-3">Categoría</th>
                      <th className="px-5 py-3">Descripción</th>
                      <th className="px-5 py-3">Proveedor / Doc</th>
                      <th className="px-5 py-3">Fecha</th>
                      <th className="px-5 py-3 text-right">Monto</th>
                      <th className="px-5 py-3 text-center">Respaldo Oficial</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayedExpenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-5 py-3.5">
                          <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#F5F4EF] text-[#0A291F]">
                            {exp.category}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 font-medium text-slate-800 max-w-xs">
                          {exp.description}
                        </td>
                        <td className="px-5 py-3.5 text-slate-500">
                          <div className="font-semibold text-slate-700">{exp.provider}</div>
                          <div className="text-[10px] text-slate-400">{exp.documentType} • {exp.documentNumber}</div>
                        </td>
                        <td className="px-5 py-3.5 text-slate-500">
                          {formatDate(exp.date)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold text-slate-900 text-sm">
                          {formatCLP(exp.amount)}
                        </td>
                        <td className="px-5 py-3.5 text-center">
                          {exp.receiptUrl ? (
                            <button
                              onClick={() => setActiveReceipt(exp)}
                              className="inline-flex items-center px-3 py-1.5 bg-[#F5F4EF] hover:bg-[#eae7dd] text-[#0A291F] font-semibold text-xs rounded-xl border border-[#D4B895] transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 mr-1" />
                              Ver Respaldo
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 font-medium">
                              {isPrevAdminDisplayed ? 'Carpeta Traspaso' : 'Sin adjunto'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  {displayedExpenses.length > 0 && (() => {
                    const subtotalItems = displayedExpenses.reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);
                    const resPctShown = activeHistoricalObj ? activeHistoricalObj.reserveFundPercentage : (community.reserveFundPercentage ?? 5);
                    const resAmtShown = Math.max(0, displayedTotal - subtotalItems);
                    return (
                      <tfoot className="bg-[#FAF9F5] border-t-2 border-[#0F3D2E]/20 text-xs">
                        <tr>
                          <td colSpan={4} className="px-5 py-2.5 text-right font-semibold text-slate-600">
                            Subtotal Gastos del Período:
                          </td>
                          <td className="px-5 py-2.5 text-right font-bold text-slate-900">
                            {formatCLP(subtotalItems)}
                          </td>
                          <td />
                        </tr>
                        <tr>
                          <td colSpan={4} className="px-5 py-2 text-right font-semibold text-slate-600">
                            Fondo de Reserva ({resPctShown}%):
                          </td>
                          <td className="px-5 py-2 text-right font-bold text-slate-800">
                            {formatCLP(resAmtShown)}
                          </td>
                          <td />
                        </tr>
                        <tr className="bg-[#0F3D2E]/5">
                          <td colSpan={4} className="px-5 py-3 text-right font-black text-[#0F3D2E]">
                            TOTAL GASTOS COMUNES {displayedPeriodTitle.toUpperCase()}:
                          </td>
                          <td className="px-5 py-3 text-right font-black text-[#0F3D2E] text-sm">
                            {formatCLP(displayedTotal)}
                          </td>
                          <td />
                        </tr>
                      </tfoot>
                    );
                  })()}
                </table>
              </div>
            </div>
          </div>
          );
        })()}

        {/* NUEVA PESTAÑA: MIS PAGOS Y RECIBOS OFICIALES */}
        {activeTab === 'mis-pagos' && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Mis Pagos del Período en Curso y Recibos Oficiales
                </h3>
                <p className="text-xs text-slate-500">
                  Revisa el estado de tus transferencias del mes actual o consulta tus comprobantes históricos de meses anteriores.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {historicalUnitPayments.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowHistoricalPayments((v) => !v)}
                    className={`px-3.5 py-2.5 font-bold text-xs rounded-xl border transition-colors ${
                      showHistoricalPayments
                        ? 'bg-[#D4B895] text-[#0A291F] border-[#D4B895]'
                        : 'bg-[#F5F4EF] hover:bg-[#eae7dd] text-[#0F3D2E] border-[#D4B895]'
                    }`}
                  >
                    {showHistoricalPayments
                      ? `← Ver Período Actual (${unitPayments.length})`
                      : `📜 Ver Histórico Anterior (${historicalUnitPayments.length})`}
                  </button>
                )}
                <button
                  onClick={() => { setPaymentSubmitted(false); setShowPayModal(true); }}
                  className="px-4 py-2.5 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold text-xs rounded-xl shadow-xs shrink-0"
                >
                  + Informar Nueva Transferencia
                </button>
              </div>
            </div>

            {showHistoricalPayments && (
              <div className="px-4 py-2.5 rounded-xl bg-[#F5F4EF] border border-[#D4B895] text-xs text-[#0F3D2E] font-bold">
                Mostrando comprobantes archivados de períodos anteriores (ya contabilizados en tu saldo anterior).
              </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                    <tr>
                      <th className="px-5 py-3">Folio Recibo</th>
                      <th className="px-5 py-3">Fecha Transferencia</th>
                      <th className="px-5 py-3">N° Operación</th>
                      <th className="px-5 py-3 text-right">Monto</th>
                      <th className="px-5 py-3 text-center">Estado</th>
                      <th className="px-5 py-3 text-center">Comprobante Oficial</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(showHistoricalPayments ? historicalUnitPayments : unitPayments).map((pay) => (
                      <tr key={pay.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-5 py-3.5 font-mono font-bold text-[#0F3D2E]">
                          {pay.receiptFolio || (pay.status === 'YA_REGISTRADO' ? (pay.linkedReceiptFolio || 'CONCILIADO') : pay.status === 'NO_CONSIDERADO' ? 'OBSERVADO' : 'EN REVISIÓN')}
                        </td>
                        <td className="px-5 py-3.5 text-slate-600">
                          {formatDate(pay.date)}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-slate-500">
                          <div>{pay.transferNumber}</div>
                          {pay.status === 'NO_CONSIDERADO' && pay.resolutionNote && (
                            <div className="mt-1 p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-sans text-amber-950 max-w-xs leading-snug">
                              <strong>Mensaje de Administración:</strong> {pay.resolutionNote}
                            </div>
                          )}
                        </td>
                        <td className={`px-5 py-3.5 text-right font-black text-sm ${pay.status === 'NO_CONSIDERADO' ? 'text-slate-400 line-through' : 'text-emerald-700'}`}>
                          {formatCLP(pay.amount)}
                        </td>
                        <td className="px-5 py-3.5 text-center">
                          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            pay.status === 'APROBADO'
                              ? 'bg-emerald-100 text-emerald-800'
                              : pay.status === 'YA_REGISTRADO'
                                ? 'bg-sky-100 text-sky-900'
                                : pay.status === 'NO_CONSIDERADO'
                                  ? 'bg-orange-100 text-orange-900'
                                  : 'bg-amber-100 text-amber-800'
                          }`}>
                            {pay.status === 'YA_REGISTRADO'
                              ? 'YA REGISTRADO'
                              : pay.status === 'NO_CONSIDERADO'
                                ? 'IMAGEN NO CORRESPONDE'
                                : pay.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-center">
                          {pay.status === 'APROBADO' ? (
                            <button
                              onClick={() => setActivePaymentReceipt({ ...pay, communityName: displayCommunityName })}
                              className="inline-flex items-center px-3 py-1.5 bg-[#F5F4EF] hover:bg-[#D4B895]/30 text-[#0F3D2E] font-bold text-xs rounded-xl border border-[#D4B895]"
                            >
                              <Printer className="w-3.5 h-3.5 mr-1.5" />
                              Ver Recibo Oficial
                            </button>
                          ) : pay.status === 'NO_CONSIDERADO' ? (
                            <button
                              type="button"
                              onClick={() => { setPaymentSubmitted(false); setShowPayModal(true); }}
                              className="inline-flex items-center px-3 py-1.5 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold text-xs rounded-xl"
                            >
                              + Subir Comprobante Correcto
                            </button>
                          ) : pay.status === 'YA_REGISTRADO' ? (
                            (() => {
                              const linked = pay.linkedReceiptFolio
                                ? (community.paymentReports || []).find(r => r.receiptFolio === pay.linkedReceiptFolio && r.status === 'APROBADO')
                                : null;
                              return linked ? (
                                <button
                                  type="button"
                                  onClick={() => setActivePaymentReceipt({ ...linked, communityName: displayCommunityName })}
                                  className="inline-flex items-center px-3 py-1.5 bg-[#F5F4EF] hover:bg-[#D4B895]/30 text-[#0F3D2E] font-bold text-xs rounded-xl border border-[#D4B895]"
                                >
                                  <Printer className="w-3.5 h-3.5 mr-1.5" />
                                  Ver Recibo {linked.receiptFolio}
                                </button>
                              ) : (
                                <span className="text-sky-800 font-semibold text-[11px]">Contabilizado en su cuenta</span>
                              );
                            })()
                          ) : (
                            <span className="text-slate-400 italic">Pendiente validación</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {(showHistoricalPayments ? historicalUnitPayments : unitPayments).length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-5 py-8 text-center text-slate-400">
                          {showHistoricalPayments
                            ? 'No hay pagos archivados de períodos anteriores.'
                            : 'Aún no registras transferencias informadas en este período en curso.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* NUEVA PESTAÑA: MURAL DE AVISOS Y CARPETA DE DOCUMENTOS DE LA COMUNIDAD */}
        {activeTab === 'comunicados' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* Mural de Avisos Oficiales */}
            <div className="space-y-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-3">
                    <div className="p-2.5 bg-[#F5F4EF] text-[#0F3D2E] rounded-xl">
                      <Megaphone className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Mural de Avisos y Comunicados</h3>
                      <p className="text-xs text-slate-500">Informaciones oficiales de la Administración y del Comité para {displayCommunityName}</p>
                    </div>
                  </div>
                  {unit.isCommittee && (
                    <span className="px-2.5 py-1 text-[10px] font-black bg-[#0F3D2E] text-[#D4B895] rounded-full shrink-0">
                      🛡️ {unit.committeeRole || 'Comité'}
                    </span>
                  )}
                </div>

                {unit.isCommittee && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      addAnnouncement(community.id, {
                        ...committeeAnnForm,
                        author: `Comité de Administración (${unit.committeeRole || 'Miembro'} • Unidad ${unit.number} ${unit.owner})`
                      });
                      setCommitteeAnnForm({ title: '', content: '', priority: 'Importante' });
                    }}
                    className="bg-[#F5F4EF] p-4 rounded-2xl border border-[#D4B895] space-y-3"
                  >
                    <span className="text-xs font-black text-[#0F3D2E] block">
                      📢 Publicar Nuevo Comunicado del Comité a la Comunidad
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          required
                          placeholder="Título del comunicado..."
                          value={committeeAnnForm.title}
                          onChange={(e) => setCommitteeAnnForm({ ...committeeAnnForm, title: e.target.value })}
                          className="w-full px-3 py-2 bg-white rounded-xl border border-slate-300 text-xs font-bold"
                        />
                      </div>
                      <div>
                        <select
                          value={committeeAnnForm.priority}
                          onChange={(e) => setCommitteeAnnForm({ ...committeeAnnForm, priority: e.target.value })}
                          className="w-full px-3 py-2 bg-white rounded-xl border border-slate-300 text-xs font-bold"
                        >
                          <option value="Informativo">Informativo</option>
                          <option value="Importante">Importante</option>
                          <option value="Urgente">🚨 Urgente</option>
                        </select>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      required
                      placeholder="Escribe el mensaje que se mostrará de inmediato en el Dashboard de la comunidad..."
                      value={committeeAnnForm.content}
                      onChange={(e) => setCommitteeAnnForm({ ...committeeAnnForm, content: e.target.value })}
                      className="w-full px-3 py-2 bg-white rounded-xl border border-slate-300 text-xs"
                    />
                    <button
                      type="submit"
                      className="w-full py-2.5 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold text-xs rounded-xl transition-colors"
                    >
                      Publicar Comunicado Oficial del Comité
                    </button>
                  </form>
                )}
              </div>

              {([...(community.announcements || [])].sort((a, b) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0))).map(ann => (
                <div key={ann.id} className={`bg-white p-5 rounded-2xl border shadow-xs space-y-2 ${ann.isPinned ? 'border-2 border-[#D4B895] bg-amber-50/15' : 'border-slate-200'}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <span className={`px-2.5 py-0.5 text-[10px] font-bold rounded-full ${
                        ann.priority === 'Urgente'
                          ? 'bg-rose-100 text-rose-800'
                          : ann.priority === 'Importante'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-50 text-emerald-800'
                      }`}>
                        {ann.priority}
                      </span>
                      {ann.isPinned && (
                        <span className="px-2 py-0.5 text-[9.5px] font-black rounded-md bg-[#0F3D2E] text-[#D4B895]">
                          📌 FIJADO
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-400">{formatDate(ann.date)}</span>
                  </div>
                  <h4 className="text-sm font-black text-slate-900">{ann.title}</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">{ann.content}</p>
                  <div className="pt-1 text-[11px] font-semibold text-[#0F3D2E] flex justify-between">
                    <span>Publicado por: {ann.author || 'Administración ARANPRO'}</span>
                    {ann.expiresAt && <span className="text-amber-700 font-bold">Vigente hasta: {formatDate(ann.expiresAt)}</span>}
                  </div>
                </div>
              ))}
            </div>

            {/* Carpeta de Documentos Oficiales */}
            <div className="space-y-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center space-x-3">
                <div className="p-2.5 bg-[#F5F4EF] text-[#0F3D2E] rounded-xl">
                  <FolderOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Biblioteca Legal de la Comunidad</h3>
                  <p className="text-xs text-slate-500">Reglamento de Copropiedad, Plan de Emergencia y Actas (Ley 21.442)</p>
                </div>
              </div>

              <div className="space-y-3">
                {(community.documents || []).map(doc => (
                  <div key={doc.id} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between gap-3">
                    <div className="flex items-center space-x-3">
                      <FileText className="w-5 h-5 text-[#0F3D2E] shrink-0" />
                      <div>
                        <h4 className="text-xs font-bold text-slate-900">{doc.title}</h4>
                        <p className="text-[11px] text-slate-400">{doc.category} • Actualizado: {formatDate(doc.date)}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setActiveReceipt({
                        documentType: doc.category,
                        documentNumber: doc.date,
                        provider: community.name,
                        date: doc.date,
                        amount: 0,
                        category: doc.category,
                        description: doc.title,
                        receiptUrl: doc.fileUrl
                      })}
                      className="px-3 py-1.5 bg-[#F5F4EF] hover:bg-[#D4B895]/30 text-[#0F3D2E] border border-[#D4B895] rounded-xl text-xs font-bold shrink-0"
                    >
                      Consultar
                    </button>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

        {/* TAB: MIS CERTIFICADOS OFICIALES (Ley N° 21.442) */}
        {activeTab === 'certificados' && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center space-x-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[#0F3D2E] text-[#D4B895] flex items-center justify-center shrink-0 shadow-xs">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-black text-[#0F3D2E]">Mis Certificados Oficiales</h3>
                    <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 rounded-full text-[10px] font-black uppercase tracking-wider">
                      Ley N° 21.442
                    </span>
                    {isDemoActive && (
                      <span className="px-2 py-0.5 bg-[#D4B895] text-[#0F3D2E] rounded-md text-[10px] font-black uppercase">
                        Demostración
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    Certificaciones legales emitidas para la Casa N° {unit.number} ({unit.owner}) con firma electrónica, folio institucional y validez oficial.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenCertificates}
                  className="px-4 py-2.5 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#D4B895]" />
                  Solicitar Nuevo Certificado
                </button>
              </div>
            </div>

            {/* Listado de Certificados */}
            <div className="space-y-4">
              {myCertificates.length === 0 ? (
                <div className="bg-white p-10 rounded-3xl border border-slate-200 text-center space-y-3">
                  <Award className="w-12 h-12 text-slate-300 mx-auto" />
                  <h4 className="text-sm font-bold text-slate-700">No registras certificados emitidos</h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Cuando la administración emita certificados para tu unidad (como Certificado de Gastos al Día o de Residencia), podrás consultarlos, descargarlos e imprimirlos cuantas veces los necesites mientras se encuentren vigentes.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenCertificates}
                    className="mt-2 px-5 py-2.5 bg-[#0F3D2E] text-white font-bold text-xs rounded-xl inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#D4B895]" />
                    Solicitar Certificado en Línea
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {myCertificates.map((cert) => {
                    const isRevoked = cert.status === 'ANULADO' || cert.revoked === true;
                    const isIssued = cert.status === 'EMITIDO' && !isRevoked;
                    const emitDate = new Date(cert.date || Date.now());
                    const validUntil = cert.expiresAt
                      ? new Date(`${String(cert.expiresAt).slice(0, 10)}T23:59:59`)
                      : new Date(emitDate.getTime() + 30 * 24 * 60 * 60 * 1000);
                    const isValid = isIssued && validUntil >= new Date();

                    return (
                      <div
                        key={cert.id}
                        className="bg-white rounded-3xl border-2 border-slate-200/90 hover:border-[#D4B895] p-5 shadow-xs transition-all space-y-4 flex flex-col justify-between"
                      >
                        <div className="space-y-3">
                          {/* Cabecera de la tarjeta */}
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-1 bg-[#F5F4EF] text-[#0F3D2E] rounded-lg text-[11px] font-black font-mono border border-[#D4B895]/50">
                                {cert.folio || 'CERT-OFICIAL'}
                              </span>
                              <span className="text-[11px] font-mono text-slate-500">
                                Verif:{' '}
                                <strong className="text-slate-800">
                                  {cert.registered && cert.verificationCode
                                    ? `${String(cert.verificationCode).slice(0, 8)}…`
                                    : 'Sin registro'}
                                </strong>
                              </span>
                            </div>
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                              isRevoked
                                ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                : isIssued && isValid
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : isIssued && !isValid
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-amber-100 text-amber-800'
                            }`}>
                              {isRevoked
                                ? '✕ ANULADO'
                                : isIssued && isValid
                                ? '✓ EMITIDO • VIGENTE'
                                : isIssued && !isValid
                                ? 'VENCIDO (30 DÍAS)'
                                : cert.ownerApproval === 'denied' ? 'RECHAZADO POR TITULAR'
                                : cert.ownerApproval === 'pending' ? 'PENDIENTE DEL TITULAR' : 'EN TRÁMITE'}
                            </span>
                          </div>

                          {/* Título del certificado */}
                          <div>
                            <h4 className="text-sm font-black text-slate-900 leading-snug">
                              {cert.type}
                            </h4>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {cert.purpose || 'Para trámites oficiales / bancarios / notariales'}
                            </p>
                          </div>

                          {/* Datos descriptivos */}
                          <div className="bg-slate-50 rounded-2xl p-3 text-xs space-y-1.5 border border-slate-100">
                            <div className="flex justify-between">
                              <span className="text-slate-500">Titular Solicitante:</span>
                              <span className="font-bold text-slate-800">{cert.applicantName}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Unidad:</span>
                              <span className="font-bold text-[#0F3D2E]">Casa N° {cert.unitNumber}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">{isIssued ? 'Fecha de emisión' : 'Fecha de solicitud'}</span>
                              <span className="font-semibold text-slate-700">{formatDate(cert.date)}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Válido Hasta:</span>
                              <span className="font-bold text-emerald-700">
                                {isIssued ? validUntil.toLocaleDateString('es-CL') + ' (30 días)' : 'Pendiente de emisión'}
                              </span>
                            </div>
                            {cert.notes && (
                              <div className="pt-1 border-t border-slate-200/60 text-[11px] text-slate-600 italic">
                                "{cert.notes}"
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Botones de acción */}
                        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveResidentCert(cert)}
                            disabled={Boolean(cert.ownerApproval && (!isIssued || !cert.registered))}
                            className="px-3.5 py-2 bg-[#0F3D2E] hover:bg-[#0A291F] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#D4B895]" />
                            Ver Oficial PDF
                          </button>

                          <button
                            type="button"
                            onClick={() => handleShareCertificate(cert)}
                            disabled={Boolean(cert.ownerApproval && (!isIssued || !cert.registered))}
                            className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                            title="Compartir datos y verificación del certificado por WhatsApp"
                          >
                            <Share2 className="w-3.5 h-3.5 text-emerald-700" />
                            WhatsApp
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Banner Informativo sobre Ley 21.442 */}
            <div className="bg-[#F5F4EF] p-5 rounded-3xl border border-[#D4B895]/60 flex flex-col sm:flex-row items-center gap-4 text-xs text-[#0F3D2E]">
              <div className="w-10 h-10 rounded-xl bg-white border border-[#D4B895] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-[#0F3D2E]" />
              </div>
              <div className="flex-1 space-y-1">
                <p className="font-bold">Validez Legal de los Certificados ARANPRO:</p>
                <p className="text-slate-600 leading-relaxed">
                  Emitidos en conformidad con los Arts. 20°, 24° y 36° de la Ley N° 21.442 sobre Copropiedad Inmobiliaria. Cada certificado cuenta con folio institucional único y código alfanumérico verificable por notarías, bancos e instituciones públicas.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: DATOS DE CUENTA BANCARIA PARA TRANSFERENCIAS */}
        {activeTab === 'cuenta-bancaria' && (
          <div className="max-w-2xl mx-auto bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-md space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center space-x-3">
                <div className="p-3 bg-[#F5F4EF] text-[#0F3D2E] rounded-xl shrink-0">
                  <CreditCard className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-bold text-slate-900">Cuenta Bancaria de la Comunidad</h3>
                    {isDemoActive && (
                      <span className="px-2 py-0.5 text-[10px] font-black bg-[#D4B895] text-[#0F3D2E] rounded-md uppercase">
                        Datos Demo Oficial
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">Exclusiva para el pago de gastos comunes de {displayCommunityName}</p>
                </div>
              </div>
              <button
                onClick={handleCopyBankInfo}
                className="px-3.5 py-2 bg-[#F5F4EF] hover:bg-[#eae7dd] text-[#0F3D2E] border border-[#D4B895] rounded-xl text-xs font-bold flex items-center transition-colors shrink-0 cursor-pointer"
              >
                {copiedBank ? <Check className="w-4 h-4 mr-1.5 text-emerald-600" /> : <Copy className="w-4 h-4 mr-1.5" />}
                {copiedBank ? '¡Copiado!' : 'Copiar Datos'}
              </button>
            </div>

            <div className="space-y-3 bg-slate-50 p-6 rounded-2xl border border-slate-200 text-sm">
              <div className="flex justify-between py-1 border-b border-slate-200/60">
                <span className="text-slate-500 font-medium">Banco:</span>
                <span className="font-bold text-slate-900">{displayBankInfo.bank}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/60">
                <span className="text-slate-500 font-medium">Tipo de Cuenta:</span>
                <span className="font-bold text-slate-900">{displayBankInfo.accountType}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/60">
                <span className="text-slate-500 font-medium">N° de Cuenta:</span>
                <span className="font-bold text-[#0F3D2E] font-mono text-base">{displayBankInfo.accountNumber}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/60">
                <span className="text-slate-500 font-medium">Titular:</span>
                <span className="font-bold text-slate-900">{displayBankInfo.holderName}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/60">
                <span className="text-slate-500 font-medium">RUT Titular:</span>
                <span className="font-bold text-slate-900">{displayBankInfo.rut}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500 font-medium">Email Comprobantes:</span>
                <span className="font-bold text-slate-900">{displayBankInfo.email}</span>
              </div>
            </div>

            <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 text-xs text-amber-800 space-y-1">
              <p className="font-bold">⚠️ Muy importante al realizar la transferencia:</p>
              <p>Indica en el asunto o mensaje de la transferencia tu <strong>Número de Casa ({unit.number})</strong> para que podamos identificar y validar tu pago con mayor rapidez.</p>
            </div>

            <div className="pt-2 text-center">
              <button
                onClick={() => { setPaymentSubmitted(false); setShowPayModal(true); }}
                className="w-full py-3.5 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold text-sm rounded-2xl shadow-md transition-colors cursor-pointer"
              >
                Ya transferí: Informar mi pago a la administración
              </button>
            </div>
          </div>
        )}

        </div>
      </div>

      {/* BARRA INFERIOR DE ACCESO RÁPIDO MÓVIL PWA (< lg) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-200 px-1 py-1.5 grid grid-cols-6 gap-0.5 shadow-lg">
        {residentTabs.map((item) => {
          const IconComp = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`relative flex flex-col items-center justify-center py-1 px-0.5 rounded-xl text-[9px] font-bold transition-colors ${
                active ? 'text-[#0F3D2E] bg-[#F5F4EF]' : 'text-slate-500'
              }`}
            >
              <div className="relative">
                <IconComp className={`w-4 h-4 mb-0.5 ${active ? 'text-[#0F3D2E]' : 'text-slate-400'}`} />
                {item.badge !== null && item.badge > 0 && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-[#D4B895] rounded-full ring-1 ring-white" />
                )}
              </div>
              <span className="truncate max-w-full text-center leading-tight">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* MODAL INFORMAR PAGO */}
      {showPayModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden relative">
            <button
              onClick={() => setShowPayModal(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-600 rounded-full"
            >
              ✕
            </button>

            <div className="p-6 bg-slate-50 border-b border-slate-200">
              <h3 className="text-lg font-bold text-slate-900">Informar Comprobante de Pago</h3>
              <p className="text-xs text-slate-500">Casa N° {unit.number} • {unit.owner}</p>
            </div>

            {paymentSubmitted ? (
              <div className="p-8 text-center space-y-4">
                <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h4 className="text-lg font-bold text-slate-900">¡Pago Informado con Éxito!</h4>
                <p className="text-sm text-slate-600">
                  La administración cotejará la transferencia con la cartola bancaria de la comunidad y emitirá tu Recibo Oficial de Pago.
                </p>
                <button
                  onClick={() => setShowPayModal(false)}
                  className="px-6 py-2.5 bg-[#0F3D2E] text-white border-b border-[#0F3D2E] text-xs font-semibold rounded-xl"
                >
                  Entendido
                </button>
              </div>
            ) : (
              <form onSubmit={handlePaymentSubmit} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Monto Transferido ($ CLP) *</label>
                  <input
                    type="number"
                    required
                    placeholder={totalToPay.toString()}
                    value={paymentForm.amount}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha de Transferencia *</label>
                    <input
                      type="date"
                      required
                      value={paymentForm.date}
                      onChange={(e) => setPaymentForm({ ...paymentForm, date: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">N° de Operación / Folio</label>
                    <input
                      type="text"
                      placeholder="Ej: 9948210"
                      value={paymentForm.transferNumber}
                      onChange={(e) => setPaymentForm({ ...paymentForm, transferNumber: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Adjuntar Comprobante (Foto, Captura o PDF desde tu celular/PC)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <label className="flex-1 cursor-pointer flex items-center justify-center px-3.5 py-2.5 rounded-xl border-2 border-dashed border-[#D4B895] bg-[#F5F4EF]/60 hover:bg-[#F5F4EF] text-[#0F3D2E] text-xs font-bold transition-colors">
                      <span>📎 Subir Foto / PDF del Comprobante</span>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          if (file.type.startsWith('image/')) {
                            const reader = new FileReader();
                            reader.onload = (ev) => {
                              const img = new Image();
                              img.onload = () => {
                                const maxSide = 1200;
                                let { width, height } = img;
                                if (width > maxSide || height > maxSide) {
                                  if (width >= height) {
                                    height = Math.round((height * maxSide) / width);
                                    width = maxSide;
                                  } else {
                                    width = Math.round((width * maxSide) / height);
                                    height = maxSide;
                                  }
                                }
                                const canvas = document.createElement('canvas');
                                canvas.width = width;
                                canvas.height = height;
                                const ctx = canvas.getContext('2d');
                                ctx.drawImage(img, 0, 0, width, height);
                                const compressed = canvas.toDataURL('image/jpeg', 0.76);
                                setPaymentForm(prev => ({ ...prev, receiptImg: compressed, fileName: file.name }));
                              };
                              img.onerror = () => {
                                setPaymentForm(prev => ({ ...prev, receiptImg: ev.target.result, fileName: file.name }));
                              };
                              img.src = ev.target.result;
                            };
                            reader.readAsDataURL(file);
                          } else {
                            const reader = new FileReader();
                            reader.onload = (ev) => {
                              setPaymentForm(prev => ({ ...prev, receiptImg: ev.target.result, fileName: file.name }));
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </label>
                    {paymentForm.receiptImg && (
                      <button
                        type="button"
                        onClick={() => setPaymentForm(prev => ({ ...prev, receiptImg: '', fileName: '' }))}
                        className="px-3 py-2 text-xs font-semibold text-rose-600 bg-rose-50 rounded-xl border border-rose-200"
                      >
                        Quitar archivo
                      </button>
                    )}
                  </div>
                  {paymentForm.fileName && (
                    <div className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                      ✓ Archivo adjunto: {paymentForm.fileName}
                    </div>
                  )}
                  <input
                    type="text"
                    placeholder="O pega un enlace URL al comprobante (opcional)"
                    value={paymentForm.receiptImg?.startsWith('data:') ? '' : paymentForm.receiptImg}
                    onChange={(e) => setPaymentForm({ ...paymentForm, receiptImg: e.target.value, fileName: '' })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Comentarios / Observaciones</label>
                  <textarea
                    rows={2}
                    placeholder="Indica cualquier detalle relevante para la administración..."
                    value={paymentForm.notes}
                    onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold text-sm rounded-xl shadow-md transition-colors"
                >
                  Registrar Notificación de Pago
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL COLILLA DE COBRO (IMPRIMIBLE / DESCARGABLE) */}
      {showBillModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/80 backdrop-blur-xs">
          <IndividualExpenseBill
            community={
              isDemoActive
                ? { ...community, name: displayCommunityName, bankInfo: demoBankInfo, documentLogo: null, slug: null }
                : handoverBase.billCommunity
            }
            unit={unit}
            fin={fin}
            totals={isDemoActive ? commTotals : handoverBase.billTotals}
            company={companySettings}
          >              <button
                  type="button"
                  onClick={handleShareBill}
                  className="px-3.5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl flex items-center cursor-pointer shadow-xs"
                  title="Compartir por WhatsApp o celular"
                >
                  <Share2 className="w-3.5 h-3.5 mr-1.5 text-white" />
                  Compartir WhatsApp
                </button><button
                type="button"
                onClick={() => setShowBillModal(false)}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl cursor-pointer"
              >
                Cerrar
              </button>
          </IndividualExpenseBill>
        </div>
      )}

      {/* MODAL RECIBO OFICIAL DE PAGO FOLIADO PARA EL VECINO */}
      {activePaymentReceipt && <PaymentReceipt payment={activePaymentReceipt} community={isDemoActive ? {...community,name:displayCommunityName,documentLogo:null,slug:null} : community} company={companySettings} onClose={()=>setActivePaymentReceipt(null)}/>}
      {/* MODAL CERTIFICADO OFICIAL TIMBRADO Y VERIFICABLE (PDF / IMPRIMIBLE) */}
      {activeResidentCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/80 backdrop-blur-xs">
          <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white rounded-3xl shadow-2xl border border-[#D4B895] p-5 sm:p-8 space-y-6">
            <CommunityCertificate
              id="resident-certificate-printable-doc"
              cert={activeResidentCert}
              community={community}
              company={companySettings}
            />

            {/* Botones de acción del Modal (no impresos) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 no-print">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    printCommunityCertificate('resident-certificate-printable-doc', certificateDocumentName(community, activeResidentCert));
                  }}
                  className="px-4 py-2.5 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold text-xs rounded-xl flex items-center cursor-pointer shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5 mr-1.5 text-[#D4B895]" />
                  Imprimir / Guardar PDF
                </button>
                {verificationUrl(activeResidentCert) && (
                  <button
                    type="button"
                    onClick={() => window.open(verificationUrl(activeResidentCert), '_blank', 'noopener,noreferrer')}
                    className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-[#0F3D2E] font-bold text-xs rounded-xl flex items-center cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 mr-1.5 text-[#0F3D2E]" />
                    Verificar QR
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleShareCertificate(activeResidentCert)}
                  className="px-3.5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl flex items-center cursor-pointer shadow-xs"
                >
                  <Share2 className="w-3.5 h-3.5 mr-1.5 text-white" />
                  Compartir WhatsApp
                </button>
              </div>

              <button
                type="button"
                onClick={() => setActiveResidentCert(null)}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl cursor-pointer"
              >
                Cerrar
              </button>
            </div>

          </div>
        </div>
      )}

      {/* MODAL CAMBIAR MI CLAVE / PIN OBLIGATORIO DE 4 DÍGITOS (VECINO) */}
      {isPasswordModalVisible && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl border border-[#D4B895] overflow-hidden">
            <div className="bg-[#0F3D2E] px-5 py-4 flex items-center justify-between gap-2 border-b border-[#D4B895]/40">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#D4B895] block">
                  {requiresMandatoryPinChange ? 'Seguridad • Primer Ingreso Obligatorio' : 'Seguridad de tu Cuenta'}
                </span>
                <h3 className="text-sm font-black text-white">
                  {requiresMandatoryPinChange ? 'Crea tu PIN Personal de 4 Dígitos' : 'Cambiar mi PIN de Acceso'}
                </h3>
              </div>
              {!requiresMandatoryPinChange && (
                <button
                  type="button"
                  onClick={() => {
                    setShowPasswordModal(false);
                    setPasswordError('');
                    setConfirmPasswordInput('');
                  }}
                  className="text-white/75 hover:text-white p-1 rounded-lg cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="p-6 space-y-4">
              {passwordSaved && !requiresMandatoryPinChange ? (
                <div className="py-4 text-center space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                  <p className="text-sm font-bold text-slate-900">¡PIN de 4 dígitos actualizado con éxito!</p>
                  <p className="text-xs text-slate-500">
                    Usa este nuevo PIN en tu próximo ingreso al portal.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPasswordModal(false);
                      setPasswordSaved(false);
                    }}
                    className="px-5 py-2.5 bg-[#0F3D2E] text-white text-xs font-bold rounded-xl cursor-pointer"
                  >
                    Listo
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSavePinSubmit} className="space-y-4">
                  {requiresMandatoryPinChange && (
                    <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs leading-relaxed">
                      <strong>Cambio obligatorio:</strong> Aún tienes la clave inicial de tu vivienda. Crea un <strong>PIN personal de 4 números</strong> para proteger tus datos y continuar.
                    </div>
                  )}

                  {passwordError && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                      {passwordError}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nuevo PIN de 4 dígitos (Casa {unit.number}) *
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      pattern="\d{4}"
                      maxLength={4}
                      required
                      autoFocus
                      placeholder="••••"
                      value={newPasswordInput}
                      onChange={(e) => {
                        setPasswordError('');
                        setNewPasswordInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-center text-xl tracking-[0.6em] font-mono font-black text-[#0F3D2E]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Confirmar PIN de 4 dígitos *
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      pattern="\d{4}"
                      maxLength={4}
                      required
                      placeholder="••••"
                      value={confirmPasswordInput}
                      onChange={(e) => {
                        setPasswordError('');
                        setConfirmPasswordInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-center text-xl tracking-[0.6em] font-mono font-black text-[#0F3D2E]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={passwordSaving}
                    className="w-full py-3 bg-[#0F3D2E] hover:bg-[#0A291F] disabled:opacity-60 text-white font-black text-xs rounded-xl shadow-xs cursor-pointer"
                  >
                    {passwordSaving ? 'Guardando PIN...' : 'Guardar PIN de 4 Dígitos y Continuar'}
                  </button>

                  {requiresMandatoryPinChange && (
                    <button
                      type="button"
                      onClick={logout}
                      className="w-full py-1.5 text-[11px] font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
                    >
                      Cerrar sesión
                    </button>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL INFORME OFICIAL DE RENDICIÓN DE GASTOS COMUNES (LEY N° 21.442) */}
      <ExpenseReportModal
        isOpen={showExpenseReportModal}
        onClose={() => setShowExpenseReportModal(false)}
        community={communityForResidentReport}
      />
      </div>
    </div>
  );
};
