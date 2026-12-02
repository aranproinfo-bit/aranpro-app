import { CommitteeGuide, guideTitles, printCommitteeGuide } from './CommitteeGuides';
import { ContractDetailsForm } from './ContractDetailsForm';
import React, { useState, useMemo, useEffect } from 'react';
import {
  CheckSquare, ShieldCheck, Mail, MessageCircle, Copy, Printer,
  Eye, RefreshCw, ChevronDown, BookOpen, PenTool, Scale, Check, X, FolderArchive
} from 'lucide-react';
import { ManagementContract, managementContractPrintStyles } from './ManagementContract';
import { printDocumentDirectly } from '../../../utils/printDocument';
import { formatCLP } from '../../../utils/formatters';
import { AranproPdfStyleSelector, useAranproPdfStyle } from '../../common/MauranLogo';
import { TransitionChecklistPrint, TransitionChecklistScreen, transitionChecklistPrintStyles } from './TransitionChecklist';
import { activeProposalConditions } from '../../../utils/proposalConditions';
import {
  TerminationNoticeSheet,
  AssemblyClausesPrint,
  TransitionPackagePrint,
  terminationNoticePrintStyles,
  assemblyClausesPrintStyles,
  transitionPackagePrintStyles
} from './Step5TransitionDocuments';

export const Step5TransitionPanel = ({
  onSaveContract,
  proposalConfig = {},
  setProposalConfig = () => {},
  empresaForm = {},
  signatureImage = '',
  signatureScale = 1,
  companySettings = {},
  showAlert = () => {},
  handleShareWhatsApp = () => {},
  handleShareEmail = () => {},
  sendingEmailStep = null,
  getStepMessages = () => ({}),
  handleCopyStepMessage = () => {},
  pendingAction = null,
  onConsumePendingAction = () => {}
}) => {
  const [selectedGuide, setSelectedGuide] = useState('comite');
  const [isOpen, setIsOpen] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState('carta'); // 'carta' | 'checklist' | 'acta' | 'guias'
  const [actaOrContract, setActaOrContract] = useState('acta'); // 'acta' | 'contrato'
  const [expandedMsg, setExpandedMsg] = useState(false);
  const [previewStep5Modal, setPreviewStep5Modal] = useState(null);
  const [copiedClause, setCopiedClause] = useState(false);
  const [pdfStyle, setPdfStyle] = useAranproPdfStyle('alt4');
  const [transitionStatus, setTransitionStatus] = useState({});
  const [transitionNotes, setTransitionNotes] = useState({});

  // Variables calculadas
  const condo = proposalConfig.targetCondo?.trim() || 'Comunidad';
  const city = proposalConfig.targetCity?.trim() || empresaForm.city || 'La Serena';
  const adminName = empresaForm.adminName || 'John Andrés Arancibia Maureira';
  const adminRut = (empresaForm.adminRut && empresaForm.adminRut !== '14.882.140-K') ? empresaForm.adminRut : '16.012.871-2';
  const phone = empresaForm.phone || '+56 9 5811 8504';
  const email = empresaForm.email || 'contacto@aranpro.cl';
  const website = empresaForm.website || 'https://aranpro.cl';
  const feeStr = !proposalConfig.unknownDetails && Number(proposalConfig.proposedMonthlyFee) > 0 ? formatCLP(Number(proposalConfig.proposedMonthlyFee)) : 'por definir';
  const terms = activeProposalConditions(proposalConfig);
  const effectiveSignature = signatureImage || companySettings?.signatureDataUrl || '';
  const effectiveSignatureScale = Number(companySettings?.signatureScale) || Number(signatureScale) || 1;

  // Fechas referenciales para el Kit
  const noticeDate = proposalConfig.transitionNoticeDate?.trim() || new Date().toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
  const endDate = proposalConfig.transitionEndDate?.trim() || (() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
  })();

  const outgoingAdmin = proposalConfig.outgoingAdminName?.trim() || '';
  const committeePresident = proposalConfig.committeePresidentName?.trim() || '';

  // La carta es un documento neutro del Comité: usa líneas limpias cuando un campo aún no se llena
  const terminationNotice = {
    condo: proposalConfig.targetCondo?.trim() || '',
    city: proposalConfig.targetCity?.trim() || '',
    date: proposalConfig.transitionNoticeDate?.trim() || '',
    endDate: proposalConfig.transitionEndDate?.trim() || '',
    agreementReference: proposalConfig.transitionAgreementReference?.trim() || '',
    outgoingAdmin,
    committeePresident
  };

  // Acciones de impresión directa 1:1 con la Vista Previa
  const handlePrintTerminationNotice = () => {
    const filename = `Carta_Termino_Administracion_${condo.replace(/[^a-zA-Z0-9]/g, '_')}`;
    printDocumentDirectly('printable-termination-notice', filename, {
      pageSize: 'letter portrait',
      fitPage: false,
      margin: '0',
      pdfStyle: 'neutral',
      extraStyles: terminationNoticePrintStyles
    });
  };

  const handlePrintTransitionChecklist = () => {
    const filename = `ARANPRO_Pauta_Checklist_Traspaso_3Pags_${condo.replace(/[^a-zA-Z0-9]/g, '_')}`;
    printDocumentDirectly('printable-transition-checklist', filename, {
      pageSize: 'letter portrait',
      fitPage: false,
      margin: '0',
      pdfStyle,
      extraStyles: transitionChecklistPrintStyles
    });
  };

  const handlePrintContract = () => {
    const filename = `ARANPRO_Contrato_Servicios_Administracion_${condo.replace(/[^a-zA-Z0-9]/g, '_')}`;
    printDocumentDirectly('printable-management-contract', filename, {
      pageSize: 'letter portrait',
      fitPage: false,
      margin: '0',
      extraStyles: managementContractPrintStyles,
      pdfStyle
    });
  };

  const handlePrintLegalGuides = () => printCommitteeGuide(selectedGuide, proposalConfig);

  const handlePrintClauses = () => {
    const filename = `ARANPRO_Minuta_Clausulas_Libro_Actas_${condo.replace(/[^a-zA-Z0-9]/g, '_')}`;
    printDocumentDirectly('printable-assembly-clauses', filename, {
      pageSize: 'letter portrait',
      fitPage: false,
      margin: '0',
      pdfStyle,
      extraStyles: assemblyClausesPrintStyles
    });
  };

  const handlePrintTransitionPackage = () => {
    const filename = `ARANPRO_Kit_Oficial_Traspaso_y_Asesoria_${condo.replace(/[^a-zA-Z0-9]/g, '_')}`;
    printDocumentDirectly('printable-transition-package', filename, {
      pageSize: 'letter portrait',
      fitPage: false,
      margin: '0',
      extraStyles: transitionPackagePrintStyles,
      pdfStyle
    });
  };

  useEffect(() => {
    if (!pendingAction || pendingAction.section !== 'flujo' || pendingAction.step !== 5) return;
    setIsOpen(true);
    const k = pendingAction.docKey;
    if (k === 'carta') setActiveSubTab('carta');
    else if (k === 'checklist') setActiveSubTab('checklist');
    else if (k === 'contrato') { setActiveSubTab('acta'); setActaOrContract('contrato'); }
    else if (k === 'clausulas') { setActiveSubTab('acta'); setActaOrContract('acta'); }
    else if (k === 'guias') setActiveSubTab('guias');

    if (pendingAction.mode === 'preview' && k) {
      setPreviewStep5Modal(k);
    } else if (pendingAction.mode === 'print' && k) {
      const t = setTimeout(() => {
        if (k === 'carta') handlePrintTerminationNotice();
        else if (k === 'checklist') handlePrintTransitionChecklist();
        else if (k === 'contrato') handlePrintContract();
        else if (k === 'clausulas') handlePrintClauses();
        else if (k === 'guias') handlePrintLegalGuides();
        else if (k === 'kit') handlePrintTransitionPackage();
      }, 160);
      onConsumePendingAction?.();
      return () => clearTimeout(t);
    }
    onConsumePendingAction?.();
  }, [pendingAction?.nonce]);

  // Texto plano para copiar al portapapeles y pegar en Word / Acta digital
  const assemblyClausesText = useMemo(() => {
    return `PROPUESTA DE ACUERDOS PARA EL LIBRO OFICIAL DE ACTAS (LEY N° 21.442 & D.S. N° 7 MINVU)
COMUNIDAD: ${(proposalConfig.targetCondo?.trim() || '____________________').toUpperCase()}
CIUDAD / COMUNA: ${(proposalConfig.targetCity?.trim() || '____________________').toUpperCase()}
FECHA DE ACUERDO: ____________________

PRIMERO: TÉRMINO Y CESE DE FUNCIONES DE LA ADMINISTRACIÓN SALIENTE.
La Asamblea o el Comité de Administración, en ejercicio de sus facultades legales (Arts. 15°, 17° y 18° Ley N° 21.442), acuerda poner término a las funciones de ${outgoingAdmin || '____________________'}, fijando como fecha de cese el ${proposalConfig.transitionEndDate?.trim() || '____________________'}. Se requerirá rendición final documentada conforme al Art. 21° y entrega mediante Acta de Traspaso de libros, conciliaciones, respaldos contables, carpetas laborales, pólizas, llaves y accesos institucionales, revocándose sus poderes bancarios y digitales.

SEGUNDO: DESIGNACIÓN DE NUEVA ADMINISTRACIÓN TITULAR E INSCRIPCIÓN RNAC.
Se acuerda designar como Administrador(a) del condominio a ${empresaForm.adminName?.trim() || '____________________'}, RUT ${empresaForm.adminRut?.trim() || '____________________'}, quien acepta el encargo a contar del ${terms.startDate || '____________________'}. La gestión se regirá por la Ley N° 21.442, el D.S. N° 7 del MINVU, el Reglamento de Copropiedad y los acuerdos legítimos de la Asamblea y del Comité.

TERCERO: HONORARIOS MENSUALES, VIGENCIA Y CONDICIONES OPERATIVAS.
Se aprueban honorarios mensuales de administración por ${feeStr}, bajo modalidad y vigencia inicial de ${terms.contractDuration || '____________________'}, conforme al Contrato de Prestación de Servicios suscrito con el Comité, sin perjuicio de la facultad legal permanente de remoción establecida en el Artículo 18° de la Ley N° 21.442.

CUARTO: FACULTADES ADMINISTRATIVAS, LABORALES, TRIBUTARIAS Y BANCARIAS.
Se faculta al Administrador(a) designado(a) para ejercer todas las atribuciones del Artículo 20° de la Ley N° 21.442, representar a la Comunidad ante SII, Dirección del Trabajo, Previred, municipalidades y empresas de servicios, y operar las cuentas bancarias exclusivas del condominio bajo esquema de firmas conjuntas/autorización del Comité: ____________________.

QUINTO: MANDATO ESPECIAL DE REDUCCIÓN A ESCRITURA PÚBLICA Y REGISTRO (ART. 18°).
Se faculta al portador de copia autorizada de la presente acta y/o a don(ña) ____________________, RUT ____________________, para reducirla a escritura pública ante Notario Público conforme al Artículo 18° de la Ley N° 21.442, tramitar la actualización de apoderados bancarios e incorporar el nombramiento en el Registro Nacional de Administradores de Condominios.`;
  }, [proposalConfig.targetCondo, proposalConfig.targetCity, outgoingAdmin, empresaForm.adminName, empresaForm.adminRut, feeStr, terms.startDate, terms.contractDuration, proposalConfig.transitionEndDate]);

  const handleCopyClauses = () => {
    navigator.clipboard.writeText(assemblyClausesText);
    setCopiedClause(true);
    showAlert?.('✓ Cláusulas Copiadas', 'El texto canónico para el Libro de Actas ha sido copiado al portapapeles listo para transcribir.', 'success');
    setTimeout(() => setCopiedClause(false), 3000);
  };

  return (
    <div className="p-5 md:p-6 rounded-3xl shadow-xs bg-teal-50/70 border border-teal-200 hover:border-teal-300 transition-all space-y-4">
      {/* 1. ENCABEZADO UNIFICADO CON LOS PASOS 1, 2, 3 Y 4 */}
      <div className="flex flex-col gap-2.5 border-b border-teal-200/60 pb-3">
        <div className="flex items-center justify-between gap-3 cursor-pointer select-none w-full" onClick={() => setIsOpen(!isOpen)}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-teal-200 text-teal-900 flex items-center justify-center font-black text-lg shrink-0 shadow-xs">
              5
            </div>
            <h4 className="text-base font-black text-slate-900 leading-snug">
              Paso 5: Notificación al Saliente, Pauta de Traspaso & Cláusulas del Acta
            </h4>
          </div>
          <ChevronDown className={`w-5 h-5 text-slate-500 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pl-0 sm:pl-[52px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-[#0F3D2E] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
              ★ PASO 5 • ADJUDICACIÓN & RECEPCIÓN FORMAL
            </span>
            <span className="text-[10px] font-bold text-slate-500">
              Ley N° 21.442 & D.S. N° 7 MINVU
            </span>
            <span className="text-[11px] font-mono font-bold text-[#0F3D2E] bg-[#F5F4EF] border border-[#D4B895] px-2.5 py-0.5 rounded-xl">
              {proposalConfig.targetCondo || 'Comunidad'}
            </span>
          </div>
          <AranproPdfStyleSelector value={pdfStyle} onChange={setPdfStyle} compact />
        </div>
      </div>

      {isOpen && (
        <>
          <p className="text-xs text-slate-600 leading-relaxed">
            <strong>Cuándo usarlo:</strong> Una vez acordado el cambio de administración, entrega al Comité este kit para <strong>notificar al administrador saliente</strong>, auditar la entrega con la <strong>Pauta de Traspaso de 3 páginas</strong>, transcribir la <strong>Minuta del Libro de Actas</strong> y suscribir el <strong>Contrato de Administración</strong>.
          </p>

          {/* BARRA DE CONFIGURACIÓN DE NOMBRES Y PLAZOS */}
          <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-black uppercase text-[#0F3D2E] tracking-wider block">
                Datos para Personalizar la Notificación y el Expediente de Traspaso ({condo}):
              </span>
              <span className="text-[10px] text-slate-400 font-mono">Actualización en tiempo real</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                  Administrador(a) Saliente *
                </label>
                <input
                  type="text"
                  placeholder="Ej: Manuel Soto Henríquez"
                  value={proposalConfig.outgoingAdminName || ''}
                  onChange={(e) => setProposalConfig({ ...proposalConfig, outgoingAdminName: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-slate-800 font-bold text-xs focus:outline-none focus:ring-1 focus:ring-[#0F3D2E]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                  Presidente(a) del Comité *
                </label>
                <input
                  type="text"
                  placeholder="Ej: Claudio Morales Fuentes"
                  value={proposalConfig.committeePresidentName || ''}
                  onChange={(e) => setProposalConfig({ ...proposalConfig, committeePresidentName: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-slate-800 font-bold text-xs focus:outline-none focus:ring-1 focus:ring-[#0F3D2E]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                  Fecha Notificación (Preaviso)
                </label>
                <input
                  type="text"
                  placeholder="Ej: 2 de diciembre de 2026"
                  value={proposalConfig.transitionNoticeDate || ''}
                  onChange={(e) => setProposalConfig({ ...proposalConfig, transitionNoticeDate: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-[#0F3D2E]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                  Último Día de Gestión (30 Días)
                </label>
                <input
                  type="text"
                  placeholder="Ej: 31 de diciembre de 2026"
                  value={proposalConfig.transitionEndDate || ''}
                  onChange={(e) => setProposalConfig({ ...proposalConfig, transitionEndDate: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-[#0F3D2E]"
                />
              </div>

              <div className="sm:col-span-2 md:col-span-4">
                <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                  Antecedente del Acuerdo de Término (Recomendado)
                </label>
                <input
                  type="text"
                  placeholder="Ej: Asamblea Ordinaria de fecha 30 de noviembre de 2026, Acta N° 12"
                  value={proposalConfig.transitionAgreementReference || ''}
                  onChange={(e) => setProposalConfig({ ...proposalConfig, transitionAgreementReference: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-[#0F3D2E]"
                />
              </div>
            </div>
          </div>

          {/* SELECTOR DE SUBPESTAÑAS */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 pb-2">
            {[
              { id: 'carta', label: '1. Carta de Notificación (Preaviso 30 Días)', icon: Mail },
              { id: 'checklist', label: '2. Checklist de Traspaso (3 Págs)', icon: CheckSquare },
              { id: 'acta', label: '3. Minuta Acta & Contrato', icon: BookOpen },
              { id: 'guias', label: '4. Guía Comité & Quórums', icon: Scale }
            ].map((tab) => {
              const TabIcon = tab.icon;
              const isAct = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSubTab(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    isAct
                      ? 'bg-[#0F3D2E] text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                  }`}
                >
                  <TabIcon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* CONTENIDO DE LA SUBPESTAÑA ACTIVA */}
          <div className="space-y-4">
            {/* ==================== SUBTAB 1: CARTA DE PREAVISO (MISMO ÁRBOL 1:1) ==================== */}
            {activeSubTab === 'carta' && (
              <div className="space-y-3 animate-in fade-in">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">
                      Carta de Término de Funciones y Preaviso de 30 Días al Administrador Saliente
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Formato neutro sin logo comercial (para firma directa del Comité de Administración • Arts. 20° y 21° Ley N° 21.442).
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewStep5Modal('carta')}
                      className="px-3.5 py-2 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#D4B895]" />
                      <span>Vista Previa Carta</span>
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintTerminationNotice}
                      className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-[#0F3D2E]" />
                      <span>Imprimir Carta</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto bg-slate-200/70 p-3 rounded-2xl border border-slate-300 max-h-[620px]">
                  <TerminationNoticeSheet terminationNotice={terminationNotice} />
                </div>
              </div>
            )}

            {/* ==================== SUBTAB 2: CHECKLIST DE TRASPASO (3 PÁGS) ==================== */}
            {activeSubTab === 'checklist' && (
              <div className="space-y-3 animate-in fade-in">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">
                      Pauta y Checklist Oficial de Recepción de Antecedentes (7 Bloques A–G)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Las marcas y observaciones ingresadas aquí se reflejan en tiempo real en las 3 páginas del PDF.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewStep5Modal('checklist')}
                      className="px-3.5 py-2 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#D4B895]" />
                      <span>Ver Checklist (3 Págs)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintTransitionChecklist}
                      className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-[#0F3D2E]" />
                      <span>Imprimir Checklist</span>
                    </button>
                  </div>
                </div>

                <TransitionChecklistScreen status={transitionStatus} setStatus={setTransitionStatus} notes={transitionNotes} setNotes={setTransitionNotes} />
              </div>
            )}

            {/* ==================== SUBTAB 3: MINUTA ACTA & CONTRATO ==================== */}
            {activeSubTab === 'acta' && (
              <div className="space-y-3 animate-in fade-in">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">
                      Formalización Legal: Minuta para el Libro de Actas & Contrato de Administración
                    </span>
                    <span className="text-[11px] text-slate-500">
                      La personería ante bancos y notarías se acredita mediante el <strong>Acta reducida a Escritura Pública (Art. 18°)</strong>.
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setActaOrContract('acta')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        actaOrContract === 'acta' ? 'bg-[#0F3D2E] text-white' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Minuta Libro de Actas
                    </button>
                    <button
                      type="button"
                      onClick={() => setActaOrContract('contrato')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        actaOrContract === 'contrato' ? 'bg-[#0F3D2E] text-white' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Contrato de Administración
                    </button>
                  </div>
                </div>

                {actaOrContract === 'acta' ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap justify-end items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyClauses}
                        className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedClause ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedClause ? '¡Texto Copiado!' : 'Copiar Texto Plano'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewStep5Modal('clausulas')}
                        className="px-3.5 py-2 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#D4B895]" />
                        <span>Vista Previa Minuta (1 Pág)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handlePrintClauses}
                        className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-[#0F3D2E]" />
                        <span>Imprimir Minuta</span>
                      </button>
                    </div>

                    <div className="overflow-x-auto bg-slate-200/70 p-3 rounded-2xl border border-slate-300 max-h-[620px]">
                      <AssemblyClausesPrint
                        proposalConfig={proposalConfig}
                        empresaForm={empresaForm}
                        terms={terms}
                        feeStr={feeStr}
                        signature={effectiveSignature}
                        signatureScale={effectiveSignatureScale}
                        pdfStyle={pdfStyle}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex justify-end items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewStep5Modal('contrato')}
                        className="px-3.5 py-2 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#D4B895]" />
                        <span>Ver Contrato Completo</span>
                      </button>
                      <button
                        type="button"
                        onClick={handlePrintContract}
                        className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-[#0F3D2E]" />
                        <span>Imprimir Contrato</span>
                      </button>
                    </div>
                    <ContractDetailsForm onSave={onSaveContract} proposalConfig={proposalConfig} setProposalConfig={setProposalConfig} empresaForm={empresaForm} companySettings={companySettings} />
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-700 space-y-2 leading-relaxed">
                      <p><strong>Contrato de Administración (24 cláusulas y anexo):</strong> La frecuencia de visitas, atención de emergencias y condiciones se toman de la propuesta para esta comunidad. Honorario mensual: {feeStr}. Completa los datos de individualización y acuerdos antes de firmar.</p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ==================== SUBTAB 4: GUÍAS LEGALES ==================== */}
            {activeSubTab === 'guias' && (
              <div className="space-y-3 animate-in fade-in">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">
                      Guía Práctica del Comité, Asambleas y Quórums en Citación Única (2 Págs)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Material de apoyo para entregar al Comité: atribuciones colegiadas (Art. 17°) y tabla maestra de quórums (Art. 15° Ley N° 21.442).
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewStep5Modal('guias')}
                      className="px-3.5 py-2 bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#D4B895]" />
                      <span>Ver Guía (2 Págs)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintLegalGuides}
                      className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-[#0F3D2E]" />
                      <span>Imprimir Guía</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto bg-slate-200/70 p-3 rounded-2xl border border-slate-300 max-h-[650px]">
                  <CommitteeGuide
                    kind={selectedGuide}
                    proposalConfig={proposalConfig}
                    empresaForm={empresaForm}
                    signature={effectiveSignature}
                    signatureScale={effectiveSignatureScale}
                    pdfStyle={pdfStyle}
                  />
                </div>
              </div>
            )}
          </div>

          {/* BOTONES DE ACCIÓN INMEDIATA PASO 5 */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewStep5Modal('kit')}
                className="px-3.5 py-2 bg-white hover:bg-slate-100 text-[#0F3D2E] border border-[#0F3D2E]/30 font-bold text-xs rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <FolderArchive className="w-3.5 h-3.5 text-[#0F3D2E]" />
                <span>Ver / Imprimir Kit Completo (7 Págs)</span>
              </button>

              <button
                type="button"
                onClick={() => handleShareWhatsApp(5)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Compartir Kit por WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={() => handleShareEmail(5)}
                disabled={sendingEmailStep === 5}
                className="px-4 py-2 bg-[#0F3D2E] hover:bg-[#0A291F] disabled:bg-slate-400 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {sendingEmailStep === 5 ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Enviando por Correo...</span>
                  </>
                ) : (
                  <>
                    <Mail className="w-3.5 h-3.5 text-[#D4B895]" />
                    <span>Enviar Kit por Correo (PDF 7 Págs)</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleCopyStepMessage(5)}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar Texto</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setExpandedMsg(!expandedMsg)}
              className="text-[11px] font-bold text-[#0F3D2E] hover:underline flex items-center gap-1 cursor-pointer ml-auto"
            >
              {expandedMsg ? 'Ocultar Texto Propuesto' : 'Ver Texto Propuesto'}
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${expandedMsg ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {expandedMsg && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 text-xs animate-in fade-in">
              <span className="font-bold text-slate-700 text-[11px] uppercase tracking-wide block">
                Mensaje para Compartir el Kit de Asesoría Legal y Pauta de Traspaso
              </span>
              <pre className="whitespace-pre-wrap font-sans text-slate-800 text-xs bg-white p-3 rounded-xl border border-slate-200 leading-relaxed max-h-48 overflow-y-auto">
                {getStepMessages(5)?.whatsapp}
              </pre>
            </div>
          )}

          {/* ==================== MODAL DE VISTA PREVIA DEL PASO 5 ==================== */}
          {previewStep5Modal && (
            <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-3 md:p-6 overflow-y-auto animate-in fade-in">
              <div className="bg-white rounded-3xl max-w-5xl w-full p-4 md:p-6 shadow-2xl border border-slate-200 max-h-[94vh] flex flex-col relative">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 mb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-xl bg-[#0F3D2E] text-[#D4B895] flex items-center justify-center font-bold text-sm shadow-xs">
                      ★5
                    </span>
                    <div>
                      <h4 className="text-sm md:text-base font-black text-slate-900">
                        {previewStep5Modal === 'carta' && 'Vista Previa: Carta de Notificación de Término (1 Pág Carta)'}
                        {previewStep5Modal === 'checklist' && 'Vista Previa: Pauta y Checklist de Traspaso (3 Págs Carta)'}
                        {previewStep5Modal === 'contrato' && 'Vista Previa: Contrato de Administración (24 Cláusulas y Anexo)'}
                        {previewStep5Modal === 'clausulas' && 'Vista Previa: Minuta de Acuerdos para Libro de Actas (1 Pág Carta)'}
                        {previewStep5Modal === 'guias' && guideTitles[selectedGuide]}
                        {previewStep5Modal === 'kit' && 'Vista Previa: Kit Oficial Integral de Transición (7 Págs Carta)'}
                      </h4>
                      <p className="text-[10.5px] text-slate-500 font-mono">
                        {condo} • Ley N° 21.442 sobre Copropiedad Inmobiliaria
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (previewStep5Modal === 'carta') handlePrintTerminationNotice();
                        if (previewStep5Modal === 'checklist') handlePrintTransitionChecklist();
                        if (previewStep5Modal === 'contrato') handlePrintContract();
                        if (previewStep5Modal === 'clausulas') handlePrintClauses();
                        if (previewStep5Modal === 'guias') handlePrintLegalGuides();
                        if (previewStep5Modal === 'kit') handlePrintTransitionPackage();
                      }}
                      className="px-3.5 py-1.5 bg-[#0F3D2E] hover:bg-[#0A291F] text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-[#D4B895]" />
                      <span>Imprimir / Descargar PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewStep5Modal(null)}
                      className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <div className="overflow-y-auto flex-1 pr-1 bg-slate-200/80 p-2 md:p-4 rounded-2xl flex flex-col items-center gap-4">
                  {previewStep5Modal === 'carta' && (
                    <div className="overflow-x-auto max-w-full">
                      <TerminationNoticeSheet terminationNotice={terminationNotice} />
                    </div>
                  )}

                  {previewStep5Modal === 'checklist' && (
                    <div className="overflow-x-auto max-w-full">
                      <TransitionChecklistPrint
                        printableId="preview-transition-checklist"
                        condo={proposalConfig.targetCondo?.trim() || ''}
                        outgoingAdmin={outgoingAdmin}
                        committeePresident={committeePresident}
                        endDate={proposalConfig.transitionEndDate?.trim() || ''}
                        city={city}
                        adminName={adminName}
                        adminRut={adminRut}
                        phone={phone}
                        email={email}
                        website={website}
                        signature={effectiveSignature}
                        signatureScale={effectiveSignatureScale}
                        companyRut={empresaForm.companyRut}
                        pdfStyle={pdfStyle}
                        status={transitionStatus}
                        notes={transitionNotes}
                      />
                    </div>
                  )}

                  {previewStep5Modal === 'contrato' && (
                    <div className="overflow-x-auto max-w-full">
                      <ManagementContract
                        companySettings={companySettings}
                        proposalConfig={proposalConfig}
                        empresaForm={empresaForm}
                        signature={effectiveSignature}
                        signatureScale={effectiveSignatureScale}
                        pdfStyle={pdfStyle}
                      />
                    </div>
                  )}

                  {previewStep5Modal === 'guias' && (
                    <div className="overflow-auto max-w-full">
                      <CommitteeGuide
                        kind={selectedGuide}
                        proposalConfig={proposalConfig}
                        empresaForm={empresaForm}
                        signature={effectiveSignature}
                        signatureScale={effectiveSignatureScale}
                        pdfStyle={pdfStyle}
                      />
                    </div>
                  )}

                  {previewStep5Modal === 'clausulas' && (
                    <div className="overflow-x-auto max-w-full">
                      <AssemblyClausesPrint
                        proposalConfig={proposalConfig}
                        empresaForm={empresaForm}
                        terms={terms}
                        feeStr={feeStr}
                        signature={effectiveSignature}
                        signatureScale={effectiveSignatureScale}
                        pdfStyle={pdfStyle}
                      />
                    </div>
                  )}

                  {previewStep5Modal === 'kit' && (
                    <div className="overflow-x-auto max-w-full">
                      <TransitionPackagePrint
                        printableId={null}
                        proposalConfig={proposalConfig}
                        empresaForm={empresaForm}
                        terms={terms}
                        feeStr={feeStr}
                        noticeDate={noticeDate}
                        endDate={endDate}
                        outgoingAdmin={outgoingAdmin}
                        committeePresident={committeePresident}
                        status={transitionStatus}
                        notes={transitionNotes}
                        signature={effectiveSignature}
                        signatureScale={effectiveSignatureScale}
                        pdfStyle={pdfStyle}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* ========================================================================= */}
      {/* SECCIÓN OCULTA: ELEMENTOS CANÓNICOS IMPRIMIBLES 1:1 CON LA VISTA PREVIA    */}
      {/* ========================================================================= */}
      <div className="hidden" aria-hidden="true">
        <TerminationNoticeSheet
          printableId="printable-termination-notice"
          terminationNotice={terminationNotice}
        />

        <TransitionChecklistPrint
          endDate={proposalConfig.transitionEndDate?.trim() || ''}
          condo={proposalConfig.targetCondo?.trim() || ''}
          outgoingAdmin={outgoingAdmin}
          committeePresident={committeePresident}
          city={city}
          adminName={adminName}
          adminRut={adminRut}
          phone={phone}
          email={email}
          website={website}
          signature={effectiveSignature}
          signatureScale={effectiveSignatureScale}
          companyRut={empresaForm.companyRut}
          pdfStyle={pdfStyle}
          status={transitionStatus}
          notes={transitionNotes}
        />

        <div id="printable-legal-advisory-sheet" data-pdf-style={pdfStyle}>
          <div id="printable-guide-comite" data-pdf-style={pdfStyle}>
            <CommitteeGuide
              kind="comite"
              proposalConfig={proposalConfig}
              empresaForm={empresaForm}
              signature={effectiveSignature}
              signatureScale={effectiveSignatureScale}
              pdfStyle={pdfStyle}
            />
          </div>
        </div>

        <div id="printable-management-contract" data-pdf-style={pdfStyle}>
          <ManagementContract
            companySettings={companySettings}
            proposalConfig={proposalConfig}
            empresaForm={empresaForm}
            signature={effectiveSignature}
            signatureScale={effectiveSignatureScale}
            pdfStyle={pdfStyle}
          />
        </div>

        <AssemblyClausesPrint
          printableId="printable-assembly-clauses"
          proposalConfig={proposalConfig}
          empresaForm={empresaForm}
          terms={terms}
          feeStr={feeStr}
          signature={effectiveSignature}
          signatureScale={effectiveSignatureScale}
          pdfStyle={pdfStyle}
        />

        <TransitionPackagePrint
          printableId="printable-transition-package"
          proposalConfig={proposalConfig}
          empresaForm={empresaForm}
          terms={terms}
          feeStr={feeStr}
          noticeDate={noticeDate}
          endDate={endDate}
          outgoingAdmin={outgoingAdmin}
          committeePresident={committeePresident}
          status={transitionStatus}
          notes={transitionNotes}
          signature={effectiveSignature}
          signatureScale={effectiveSignatureScale}
          pdfStyle={pdfStyle}
        />
      </div>
    </div>
  );
};
