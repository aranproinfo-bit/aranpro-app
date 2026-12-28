import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mail,
  Send,
  FileText,
  CheckCircle2,
  AlertCircle,
  Users,
  User,
  Paperclip,
  ClipboardList,
  Eye,
  Zap,
  X,
  RefreshCw
} from 'lucide-react';
import { formatCLP } from '../../utils/formatters';
import { getUnitFinancials } from '../../utils/unitFinancials';
import { receiptMailVersion } from '../../utils/receiptMailStatus';
import {
  COLLECTION_LETTER_TYPES,
  UNIT_DISPATCH_DOCUMENT_OPTIONS,
  extractUnitEmails,
  parseEmailList,
  getUnitFullName,
  getLatestApprovedUnitPayment,
  resolveAutoCollectionLetterType,
  buildUnitDocumentEmailContent,
  sendUnitDocumentInPlatform
} from '../../services/unitDocumentEmailService';

const AUDIENCE_FILTERS = [
  { id: 'ALL', label: 'Todas las unidades' },
  { id: 'CON_DEUDA', label: 'Todos los deudores' },
  { id: 'SOLO_MES', label: 'Solo mes en curso (1m)' },
  { id: 'CON_ATRASO', label: 'Más de 1 mes (Con atraso)' },
  { id: 'MORA_3_MAS', label: '3+ meses (Corte Art. 20)' },
  { id: 'CON_RECIBO', label: 'Con recibo de pago' }
];

const waitMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function UnitDocumentsDispatchModal({
  isOpen,
  initialMode = 'single', // 'single' | 'bulk'
  initialUnit = null,
  initialDocType = 'colilla',
  initialAudience = '',
  community,
  companySettings,
  communityTotals,
  onClose,
  onAddUnitNote,
  onRecordReceiptMail,
  onOpenPreviewDocument
}) {
  const [mode, setMode] = useState(initialMode);
  const [selectedUnitId, setSelectedUnitId] = useState(initialUnit?.id || '');
  const [docType, setDocType] = useState(initialDocType || 'colilla');
  const [audienceScope, setAudienceScope] = useState('ALL');
  const [noticeDays, setNoticeDays] = useState(5);
  const [attachPdf, setAttachPdf] = useState(true);
  const [logInBitacora, setLogInBitacora] = useState(true);
  const [customNote, setCustomNote] = useState('');
  const [singleRecipientInput, setSingleRecipientInput] = useState('');
  const [singleSubjectInput, setSingleSubjectInput] = useState('');
  const [autoTwoMonthDoc, setAutoTwoMonthDoc] = useState('primer_aviso_mora');
  const [autoThreePlusDoc, setAutoThreePlusDoc] = useState('corte_aviso_1');
  const [excludedUnitIds, setExcludedUnitIds] = useState({});

  const [isSending, setIsSending] = useState(false);
  const [progressInfo, setProgressInfo] = useState({ current: 0, total: 0, currentLabel: '' });
  const [singleResult, setSingleResult] = useState(null);
  const [bulkReport, setBulkReport] = useState(null);
  const cancelRef = useRef(false);

  const units = useMemo(() => community?.units || [], [community?.units]);

  const activeUnit = useMemo(() => {
    if (!units.length) return null;
    return units.find((u) => u.id === selectedUnitId) || initialUnit || units[0];
  }, [units, selectedUnitId, initialUnit]);

  // Sincronizar estado inicial cada vez que se abre el modal
  useEffect(() => {
    if (!isOpen || !community) return;
    setMode(initialMode);
    const targetU = initialUnit || community.units?.[0] || null;
    setSelectedUnitId(targetU?.id || '');

    let startDoc = initialDocType || 'colilla';
    if (initialMode === 'single' && startDoc === 'auto_cobranza' && targetU) {
      startDoc = resolveAutoCollectionLetterType(getUnitFinancials(targetU), 'corte_aviso_1');
    }
    setDocType(startDoc);

    const docMeta = UNIT_DISPATCH_DOCUMENT_OPTIONS.find((d) => d.id === startDoc);
    setAudienceScope(initialAudience || docMeta?.defaultScope || 'ALL');
    const letterMeta = COLLECTION_LETTER_TYPES[startDoc];
    setNoticeDays(letterMeta?.defaultNoticeDays || 5);
    setAttachPdf(true);
    setLogInBitacora(Boolean(COLLECTION_LETTER_TYPES[startDoc]) || startDoc === 'auto_cobranza');
    setCustomNote('');
    setExcludedUnitIds({});
    setSingleResult(null);
    setBulkReport(null);
    cancelRef.current = false;
  }, [isOpen, initialMode, initialUnit, initialDocType, initialAudience, community]);

  // Actualizar destinatario y asunto sugerido en modo individual cuando cambia la unidad o el tipo de documento
  useEffect(() => {
    if (!isOpen || !community || !activeUnit) return;
    setSingleRecipientInput(extractUnitEmails(activeUnit).join(', '));
  }, [isOpen, community, activeUnit]);

  useEffect(() => {
    if (!isOpen || !community || !activeUnit) return;
    const effectiveDoc =
      docType === 'auto_cobranza'
        ? resolveAutoCollectionLetterType(getUnitFinancials(activeUnit), autoThreePlusDoc)
        : docType;
    const preview = buildUnitDocumentEmailContent({
      docType: effectiveDoc,
      community,
      companySettings,
      unit: activeUnit,
      noticeDays,
      customNote: '',
      hasPdfAttachment: attachPdf
    });
    setSingleSubjectInput(preview.subject);
    setSingleResult(null);
  }, [isOpen, community, companySettings, activeUnit, docType, noticeDays, attachPdf, autoThreePlusDoc]);

  const handleSelectDocType = (nextDocId) => {
    setDocType(nextDocId);
    setSingleResult(null);
    setBulkReport(null);
    const letterMeta = COLLECTION_LETTER_TYPES[nextDocId];
    if (letterMeta?.defaultNoticeDays) {
      setNoticeDays(letterMeta.defaultNoticeDays);
    }
    const isLetter = Boolean(COLLECTION_LETTER_TYPES[nextDocId]) || nextDocId === 'auto_cobranza';
    setLogInBitacora(isLetter);

    if (mode === 'bulk') {
      const opt = UNIT_DISPATCH_DOCUMENT_OPTIONS.find((d) => d.id === nextDocId);
      if (opt?.defaultScope) {
        setAudienceScope(opt.defaultScope);
        setExcludedUnitIds({});
      }
    }
  };

  // Contadores por segmento para las píldoras de audiencia masiva
  const audienceCounts = useMemo(() => {
    const counts = {
      ALL: 0,
      CON_DEUDA: 0,
      SOLO_MES: 0,
      CON_ATRASO: 0,
      MORA_3_MAS: 0,
      CON_RECIBO: 0
    };
    for (const u of units) {
      const f = getUnitFinancials(u);
      const hasRec = Boolean(getLatestApprovedUnitPayment(community, u));
      counts.ALL += 1;
      if (f.pendingDebt > 0) {
        counts.CON_DEUDA += 1;
        if ((f.previousDebt || 0) > 0 || f.monthsInDebt >= 2) {
          counts.CON_ATRASO += 1;
        } else {
          counts.SOLO_MES += 1;
        }
        if (f.monthsInDebt >= 3) {
          counts.MORA_3_MAS += 1;
        }
      }
      if (hasRec) counts.CON_RECIBO += 1;
    }
    return counts;
  }, [units, community]);

  // Unidades filtradas en modo masivo
  const bulkCandidateRows = useMemo(() => {
    return units
      .map((u) => {
        const fin = getUnitFinancials(u);
        const emails = extractUnitEmails(u);
        const latestPayment = getLatestApprovedUnitPayment(community, u);

        let resolvedDoc = docType;
        if (docType === 'auto_cobranza') {
          if (fin.monthsInDebt >= 3) {
            resolvedDoc = autoThreePlusDoc;
          } else if ((fin.previousDebt || 0) > 0 || fin.monthsInDebt >= 2) {
            resolvedDoc = autoTwoMonthDoc;
          } else {
            resolvedDoc = 'recordatorio_mes';
          }
        }

        const resolvedLabel =
          COLLECTION_LETTER_TYPES[resolvedDoc]?.shortLabel ||
          UNIT_DISPATCH_DOCUMENT_OPTIONS.find((d) => d.id === resolvedDoc)?.shortBadge ||
          resolvedDoc;

        return {
          unit: u,
          fin,
          emails,
          latestPayment,
          resolvedDoc,
          resolvedLabel,
          canSendDoc: resolvedDoc === 'ultimo_recibo' ? Boolean(latestPayment) : true
        };
      })
      .filter(({ fin, latestPayment }) => {
        if (audienceScope === 'CON_DEUDA') return fin.pendingDebt > 0;
        if (audienceScope === 'SOLO_MES') return fin.pendingDebt > 0 && (fin.previousDebt || 0) <= 0 && fin.monthsInDebt <= 1;
        if (audienceScope === 'CON_ATRASO') return fin.pendingDebt > 0 && ((fin.previousDebt || 0) > 0 || fin.monthsInDebt >= 2);
        if (audienceScope === 'MORA_3_MAS') return fin.pendingDebt > 0 && fin.monthsInDebt >= 3;
        if (audienceScope === 'CON_RECIBO') return Boolean(latestPayment);
        return true;
      });
  }, [units, community, audienceScope, docType, autoTwoMonthDoc, autoThreePlusDoc]);

  const sendableBulkRows = useMemo(
    () =>
      bulkCandidateRows.filter(
        (r) => r.emails.length > 0 && r.canSendDoc && !excludedUnitIds[r.unit.id]
      ),
    [bulkCandidateRows, excludedUnitIds]
  );

  const missingEmailBulkCount = useMemo(
    () => bulkCandidateRows.filter((r) => r.emails.length === 0).length,
    [bulkCandidateRows]
  );

  if (!isOpen || !community) return null;

  const isLetterSelected = Boolean(COLLECTION_LETTER_TYPES[docType]) || docType === 'auto_cobranza';

  const recordDispatchSideEffects = ({ unit, effectiveDocType, recipients, payment, messageId }) => {
    if (effectiveDocType === 'ultimo_recibo' && payment && onRecordReceiptMail && messageId) {
      onRecordReceiptMail(community.id, payment.id, {
        messageId,
        sentAt: new Date().toISOString(),
        to: recipients[0],
        version: receiptMailVersion(payment)
      });
    }

    if (logInBitacora && onAddUnitNote) {
      const fin = getUnitFinancials(unit);
      const docTitle =
        COLLECTION_LETTER_TYPES[effectiveDocType]?.title ||
        UNIT_DISPATCH_DOCUMENT_OPTIONS.find((d) => d.id === effectiveDocType)?.label ||
        'Documento oficial';
      const isCollectionDoc = Boolean(COLLECTION_LETTER_TYPES[effectiveDocType]);
      onAddUnitNote(community.id, unit.id, {
        type: isCollectionDoc ? 'Cobranza' : 'Notificación Correo',
        text: `Envío directo desde plataforma: "${docTitle}"${attachPdf ? ' (con PDF oficial adjunto)' : ''} despachado a ${recipients.join(', ')}. ${
          isCollectionDoc
            ? `Saldo notificado: ${formatCLP(fin.pendingDebt)} · Plazo otorgado: ${noticeDays} ${noticeDays <= 5 ? 'días hábiles' : 'días corridos'}.`
            : ''
        }`.trim(),
        date: new Date().toISOString().split('T')[0],
        author: companySettings?.administratorName || 'Administración ARANPRO'
      });
    }
  };

  const handleSendSingle = async () => {
    if (!activeUnit || isSending) return;
    const parsedRecipients = parseEmailList(singleRecipientInput);
    if (parsedRecipients.length === 0) {
      setSingleResult({
        success: false,
        error: 'Ingresa al menos un correo electrónico válido para enviar el documento.'
      });
      return;
    }

    const effectiveDoc =
      docType === 'auto_cobranza'
        ? resolveAutoCollectionLetterType(getUnitFinancials(activeUnit), autoThreePlusDoc)
        : docType;
    const latestPay = getLatestApprovedUnitPayment(community, activeUnit);

    if (effectiveDoc === 'ultimo_recibo' && !latestPay) {
      setSingleResult({
        success: false,
        error: 'Esta unidad aún no registra un recibo de pago aprobado para enviar.'
      });
      return;
    }

    setIsSending(true);
    setSingleResult(null);
    setProgressInfo({
      current: 1,
      total: 1,
      currentLabel: `${attachPdf ? 'Generando PDF oficial y enviando' : 'Enviando correo'} a ${parsedRecipients.join(', ')}…`
    });

    try {
      const res = await sendUnitDocumentInPlatform({
        docType: effectiveDoc,
        community,
        companySettings,
        unit: activeUnit,
        communityTotals,
        payment: latestPay,
        toEmails: parsedRecipients,
        noticeDays,
        attachPdf,
        customSubject: singleSubjectInput,
        customNote
      });

      if (!res?.success) {
        setSingleResult({
          success: false,
          error: res?.error || 'El servidor de correo no pudo completar el envío.'
        });
      } else {
        recordDispatchSideEffects({
          unit: activeUnit,
          effectiveDocType: effectiveDoc,
          recipients: parsedRecipients,
          payment: latestPay,
          messageId: res.id
        });
        setSingleResult({
          success: true,
          recipients: parsedRecipients,
          attachedFilename: res.attachedFilename,
          messageId: res.id
        });
      }
    } catch (err) {
      setSingleResult({
        success: false,
        error: err?.message || 'Ocurrió un error al preparar o enviar el documento.'
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleSendBulk = async (rowsToProcess = sendableBulkRows) => {
    if (!rowsToProcess.length || isSending) return;
    cancelRef.current = false;
    setIsSending(true);
    setBulkReport(null);

    const sentItems = [];
    const failedItems = [];

    for (let i = 0; i < rowsToProcess.length; i++) {
      if (cancelRef.current) break;
      const item = rowsToProcess[i];
      const unitName = getUnitFullName(community, item.unit);

      setProgressInfo({
        current: i + 1,
        total: rowsToProcess.length,
        currentLabel: `${unitName} (${item.unit.owner}) · ${item.resolvedLabel}`
      });

      try {
        const res = await sendUnitDocumentInPlatform({
          docType: item.resolvedDoc,
          community,
          companySettings,
          unit: item.unit,
          communityTotals,
          payment: item.latestPayment,
          toEmails: item.emails,
          noticeDays,
          attachPdf,
          customNote
        });

        if (res?.success) {
          recordDispatchSideEffects({
            unit: item.unit,
            effectiveDocType: item.resolvedDoc,
            recipients: item.emails,
            payment: item.latestPayment,
            messageId: res.id
          });
          sentItems.push({
            ...item,
            attachedFilename: res.attachedFilename,
            messageId: res.id
          });
        } else {
          failedItems.push({
            ...item,
            error: res?.error || 'Rechazado por el proveedor de correo'
          });
        }
      } catch (err) {
        failedItems.push({
          ...item,
          error: err?.message || 'Error generando PDF o enviando correo'
        });
      }

      // Espaciamiento suave para respetar límite de tasa de Resend (2 req/seg con adjuntos PDF)
      if (i < rowsToProcess.length - 1 && !cancelRef.current) {
        await waitMs(560);
      }
    }

    setBulkReport({
      sentItems,
      failedItems,
      cancelled: cancelRef.current
    });
    setIsSending(false);
  };

  const activeUnitFin = activeUnit ? getUnitFinancials(activeUnit) : null;
  const activeUnitLatestReceipt = activeUnit ? getLatestApprovedUnitPayment(community, activeUnit) : null;
  const recommendedSingleLetter = activeUnitFin
    ? resolveAutoCollectionLetterType(activeUnitFin, 'corte_aviso_1')
    : 'recordatorio_mes';

  const singleDocOptions = UNIT_DISPATCH_DOCUMENT_OPTIONS.filter((d) => !d.bulkOnly);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSending) onClose?.();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/80 backdrop-blur-xs overflow-hidden no-print"
    >
      <div className="w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[94vh]">
        {/* CABECERA CORPORATIVA ARANPRO */}
        <div className="flex-shrink-0 p-4 sm:p-5 bg-[#0F3D2E] text-white border-b-2 border-[#D4B895] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 border border-[#D4B895]/40 flex items-center justify-center text-[#D4B895] shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-[#D4B895] block">
                Despacho Directo en Plataforma (Sin salir a correo externo) • {community.name}
              </span>
              <h3 className="text-sm sm:text-base font-black text-white">
                {mode === 'single'
                  ? `Enviar Documento por Correo • ${activeUnit ? getUnitFullName(community, activeUnit) : ''}`
                  : 'Centro de Envío Masivo de Cartas de Cobranza, Colillas y Recibos'}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Conmutador Individual <-> Masivo */}
            <div className="inline-flex rounded-xl bg-black/25 p-0.5 border border-[#D4B895]/35 text-xs font-bold">
              <button
                type="button"
                disabled={isSending}
                onClick={() => {
                  setMode('single');
                  if (docType === 'auto_cobranza') {
                    setDocType(recommendedSingleLetter);
                  }
                  setBulkReport(null);
                }}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'single'
                    ? 'bg-[#D4B895] text-[#0A291F] font-black shadow-xs'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                Por Unidad
              </button>
              <button
                type="button"
                disabled={isSending}
                onClick={() => {
                  setMode('bulk');
                  const opt = UNIT_DISPATCH_DOCUMENT_OPTIONS.find((d) => d.id === docType);
                  if (opt?.defaultScope) setAudienceScope(opt.defaultScope);
                  setSingleResult(null);
                }}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'bulk'
                    ? 'bg-[#D4B895] text-[#0A291F] font-black shadow-xs'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Envío Masivo
              </button>
            </div>

            <button
              type="button"
              disabled={isSending}
              onClick={onClose}
              className="p-1.5 text-white/70 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
              title="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* CUERPO CON SCROLL */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#F8FAF8] space-y-4 text-xs">
          {/* BARRA DE PROGRESO EN VIVO CUANDO ESTÁ ENVIANDO */}
          {isSending && (
            <div className="p-4 rounded-2xl bg-[#0F3D2E] text-white border border-[#D4B895] shadow-md space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-[#D4B895] animate-spin shrink-0" />
                  <strong className="text-xs sm:text-sm text-[#D4B895]">
                    Despachando desde ARANPRO ({progressInfo.current} de {progressInfo.total})…
                  </strong>
                </div>
                {mode === 'bulk' && progressInfo.total > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      cancelRef.current = true;
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Detener lote
                  </button>
                )}
              </div>
              <p className="text-xs text-white/90 truncate">{progressInfo.currentLabel}</p>
              <div className="w-full h-2.5 bg-white/15 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#D4B895] transition-all duration-300"
                  style={{
                    width: `${
                      progressInfo.total > 0
                        ? Math.round((progressInfo.current / progressInfo.total) * 100)
                        : 25
                    }%`
                  }}
                />
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* MODO 1: ENVÍO INMEDIATO A UNA UNIDAD INDIVIDUAL                          */}
          {/* ========================================================================= */}
          {mode === 'single' && activeUnit && activeUnitFin && (
            <div className="space-y-4">
              {/* Selector de Unidad + Estado Financiero Rápido */}
              <div className="p-3.5 bg-white rounded-2xl border border-slate-200 shadow-2xs grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                    Unidad Seleccionada
                  </label>
                  <select
                    value={activeUnit.id}
                    disabled={isSending}
                    onChange={(e) => setSelectedUnitId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900 text-xs"
                  >
                    {units.map((u) => {
                      const f = getUnitFinancials(u);
                      return (
                        <option key={u.id} value={u.id}>
                          {getUnitFullName(community, u)} — {u.owner} (
                          {f.pendingDebt > 0 ? `Deuda ${formatCLP(f.pendingDebt)}` : 'Al Día'})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                    Correo(s) Destino (puedes separar varios con coma)
                  </label>
                  <input
                    type="text"
                    value={singleRecipientInput}
                    disabled={isSending}
                    onChange={(e) => setSingleRecipientInput(e.target.value)}
                    placeholder="ejemplo@correo.cl, segundo@correo.cl"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs text-slate-900"
                  />
                </div>
              </div>

              {/* Selección de Cualquier Documento Disponible para la Unidad */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-[#0F3D2E]">
                    1. Elige el Documento a Enviar por Correo
                  </h4>
                  <span className="text-[11px] font-semibold text-slate-600">
                    Situación actual:{' '}
                    {activeUnitFin.pendingDebt > 0 ? (
                      <strong className="text-rose-700">
                        Debe {formatCLP(activeUnitFin.pendingDebt)} ({activeUnitFin.monthsInDebt} mes
                        {activeUnitFin.monthsInDebt === 1 ? '' : 'es'})
                      </strong>
                    ) : activeUnitFin.favorBalance > 0 ? (
                      <strong className="text-emerald-700">
                        Saldo a Favor +{formatCLP(activeUnitFin.favorBalance)}
                      </strong>
                    ) : (
                      <strong className="text-emerald-700">Al Día ($0)</strong>
                    )}
                  </span>
                </div>

                {/* Bloque A: Colilla, Estado de Cuenta y Recibo */}
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                    Colillas, Estados de Cuenta y Comprobantes de Pago
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {singleDocOptions
                      .filter((d) => d.category === 'contable')
                      .map((opt) => {
                        const isSelected = docType === opt.id;
                        const isDisabled = opt.id === 'ultimo_recibo' && !activeUnitLatestReceipt;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={isDisabled || isSending}
                            onClick={() => handleSelectDocType(opt.id)}
                            className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between ${
                              isDisabled
                                ? 'bg-slate-50 border-slate-200 opacity-50 cursor-not-allowed'
                                : isSelected
                                ? 'bg-[#0F3D2E] text-white border-[#0F3D2E] ring-2 ring-[#D4B895] cursor-pointer'
                                : 'bg-[#F8FAF8] hover:bg-[#F5F4EF] text-slate-800 border-slate-200 cursor-pointer'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <span className="font-black text-[11.5px]">{opt.shortBadge}</span>
                                {opt.id === 'ultimo_recibo' && (
                                  <span
                                    className={`text-[9.5px] px-1.5 py-0.5 rounded font-bold ${
                                      activeUnitLatestReceipt
                                        ? isSelected
                                          ? 'bg-[#D4B895] text-[#0A291F]'
                                          : 'bg-emerald-100 text-emerald-800'
                                        : 'bg-slate-200 text-slate-600'
                                    }`}
                                  >
                                    {activeUnitLatestReceipt
                                      ? activeUnitLatestReceipt.receiptFolio
                                      : 'Sin recibo'}
                                  </span>
                                )}
                              </div>
                              <p
                                className={`text-[10.5px] leading-snug ${
                                  isSelected ? 'text-white/85' : 'text-slate-500'
                                }`}
                              >
                                {opt.id === 'ultimo_recibo' && activeUnitLatestReceipt
                                  ? `Último pago aprobado: ${formatCLP(activeUnitLatestReceipt.amount)} (${activeUnitLatestReceipt.receiptFolio})`
                                  : opt.description}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                  </div>
                </div>

                {/* Bloque B: Las 6 Cartas de Cobranza y Corte de Suministro */}
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                    Cartas de Cobranza, Morosidad y Corte de Suministro (Ley N° 21.442)
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {singleDocOptions
                      .filter((d) => d.category === 'cobranza' || d.category === 'corte')
                      .map((opt) => {
                        const isSelected = docType === opt.id;
                        const isRecommended =
                          activeUnitFin.pendingDebt > 0 && recommendedSingleLetter === opt.id;
                        const isPowerCut = opt.category === 'corte';
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={isSending}
                            onClick={() => handleSelectDocType(opt.id)}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                              isSelected
                                ? isPowerCut
                                  ? 'bg-rose-900 text-white border-rose-900 ring-2 ring-rose-300'
                                  : 'bg-[#0F3D2E] text-white border-[#0F3D2E] ring-2 ring-[#D4B895]'
                                : isPowerCut
                                ? 'bg-rose-50/50 hover:bg-rose-50 text-slate-900 border-rose-200'
                                : 'bg-white hover:bg-[#F5F4EF] text-slate-900 border-slate-200'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <span className="font-black text-[11px]">{opt.label}</span>
                              </div>
                              <p
                                className={`text-[10px] leading-snug ${
                                  isSelected ? 'text-white/85' : 'text-slate-500'
                                }`}
                              >
                                {opt.description}
                              </p>
                            </div>
                            {isRecommended && (
                              <span
                                className={`mt-2 inline-block w-max text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                                  isSelected
                                    ? 'bg-[#D4B895] text-[#0A291F]'
                                    : 'bg-amber-100 text-amber-900 border border-amber-300'
                                }`}
                              >
                                ★ Sugerida según mora ({activeUnitFin.monthsInDebt}m)
                              </span>
                            )}
                          </button>
                        );
                      })}
                  </div>
                </div>
              </div>

              {/* Configuración del Envío (Asunto, Plazo, PDF Adjunto, Bitácora y Nota) */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className={isLetterSelected ? 'md:col-span-2' : 'md:col-span-3'}>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                      Asunto del Correo
                    </label>
                    <input
                      type="text"
                      value={singleSubjectInput}
                      disabled={isSending}
                      onChange={(e) => setSingleSubjectInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-xs text-slate-900"
                    />
                  </div>

                  {isLetterSelected && (
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                        Plazo en la Carta
                      </label>
                      <select
                        value={noticeDays}
                        disabled={isSending}
                        onChange={(e) => setNoticeDays(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-xs text-slate-900"
                      >
                        <option value={3}>3 días hábiles</option>
                        <option value={5}>5 días hábiles</option>
                        <option value={10}>10 días corridos</option>
                        <option value={15}>15 días corridos</option>
                      </select>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                    Nota adicional opcional en el cuerpo del correo
                  </label>
                  <input
                    type="text"
                    value={customNote}
                    disabled={isSending}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder="Opcional: ej. En caso de requerir convenio de pago en cuotas, responda directamente a este correo."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-xs text-slate-800"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={attachPdf}
                      disabled={isSending}
                      onChange={(e) => setAttachPdf(e.target.checked)}
                      className="rounded border-slate-300 text-[#0F3D2E]"
                    />
                    <Paperclip className="w-3.5 h-3.5 text-[#0F3D2E]" />
                    Adjuntar documento oficial en PDF con sello y firma ARANPRO
                  </label>

                  <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={logInBitacora}
                      disabled={isSending}
                      onChange={(e) => setLogInBitacora(e.target.checked)}
                      className="rounded border-slate-300 text-[#0F3D2E]"
                    />
                    <ClipboardList className="w-3.5 h-3.5 text-amber-700" />
                    Dejar constancia automática en Bitácora de la unidad
                  </label>
                </div>
              </div>

              {/* Resultado del envío individual */}
              {singleResult && (
                <div
                  className={`p-3.5 rounded-2xl border flex items-start gap-3 ${
                    singleResult.success
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : 'bg-rose-50 border-rose-300 text-rose-950'
                  }`}
                >
                  {singleResult.success ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5">
                    <strong className="block text-xs">
                      {singleResult.success
                        ? `¡Documento enviado con éxito a ${singleResult.recipients.join(', ')}!`
                        : 'No se pudo completar el envío'}
                    </strong>
                    <p className="text-[11px] opacity-90">
                      {singleResult.success
                        ? `${
                            singleResult.attachedFilename
                              ? `PDF adjuntado: ${singleResult.attachedFilename} • `
                              : ''
                          }ID Despacho: ${singleResult.messageId || 'Confirmado'}`
                        : singleResult.error}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* MODO 2: ENVÍO MASIVO DE CARTAS, COLILLAS, ESTADOS Y RECIBOS               */}
          {/* ========================================================================= */}
          {mode === 'bulk' && (
            <div className="space-y-4">
              {/* Paso 1: Elegir qué documento enviar masivamente */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-[#0F3D2E]">
                  1. ¿Qué documento deseas enviar masivamente por correo?
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {UNIT_DISPATCH_DOCUMENT_OPTIONS.map((opt) => {
                    const isSelected = docType === opt.id;
                    const isAuto = opt.id === 'auto_cobranza';
                    const isPowerCut = opt.category === 'corte';
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isSending}
                        onClick={() => handleSelectDocType(opt.id)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? isPowerCut
                              ? 'bg-rose-900 text-white border-rose-900 ring-2 ring-rose-300'
                              : 'bg-[#0F3D2E] text-white border-[#0F3D2E] ring-2 ring-[#D4B895]'
                            : isAuto
                            ? 'bg-[#F5F4EF] hover:bg-[#ece9df] text-[#0F3D2E] border-[#D4B895]'
                            : 'bg-white hover:bg-slate-50 text-slate-900 border-slate-200'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="font-black text-[11px]">{opt.label}</span>
                          </div>
                          <p
                            className={`text-[10px] leading-snug ${
                              isSelected ? 'text-white/85' : 'text-slate-500'
                            }`}
                          >
                            {opt.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Reglas configurables cuando se elige Envío Inteligente Automático por Tramo */}
                {docType === 'auto_cobranza' && (
                  <div className="p-3 rounded-xl bg-[#F5F4EF] border border-[#D4B895] grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                    <div>
                      <span className="text-[10px] font-black uppercase text-[#0F3D2E] block">
                        Deudores de 1 Mes (Mes actual)
                      </span>
                      <span className="text-[11px] font-bold text-slate-700 block mt-1">
                        → 1. Carta Recordatorio de Pago
                      </span>
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-[#0F3D2E] block mb-1">
                        Deudores de 2 Meses (Con atraso)
                      </label>
                      <select
                        value={autoTwoMonthDoc}
                        disabled={isSending}
                        onChange={(e) => setAutoTwoMonthDoc(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-[11px]"
                      >
                        <option value="primer_aviso_mora">2. Primer Aviso de Morosidad</option>
                        <option value="segundo_aviso_mora">3. Segundo Aviso de Morosidad</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-rose-900 block mb-1">
                        Deudores de 3+ Meses (Art. 20)
                      </label>
                      <select
                        value={autoThreePlusDoc}
                        disabled={isSending}
                        onChange={(e) => setAutoThreePlusDoc(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-rose-300 bg-white font-bold text-[11px] text-rose-900"
                      >
                        <option value="prejudicial">4. Carta de Cobranza Prejudicial</option>
                        <option value="corte_aviso_1">5. Primer Aviso de Corte de Suministro</option>
                        <option value="corte_aviso_2">6. Segundo Aviso Final de Corte</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* Paso 2: Segmento de Destinatarios y Opciones del Lote */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-[#0F3D2E]">
                    2. Destinatarios Seleccionados ({sendableBulkRows.length} unidades listas para enviar)
                  </h4>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isSending}
                      onClick={() => setExcludedUnitIds({})}
                      className="text-[11px] font-bold text-[#0F3D2E] hover:underline cursor-pointer"
                    >
                      Marcar todas
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      disabled={isSending}
                      onClick={() => {
                        const next = {};
                        bulkCandidateRows.forEach((r) => {
                          next[r.unit.id] = true;
                        });
                        setExcludedUnitIds(next);
                      }}
                      className="text-[11px] font-bold text-slate-500 hover:underline cursor-pointer"
                    >
                      Desmarcar todas
                    </button>
                  </div>
                </div>

                {/* Píldoras de Segmentación Rápida */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {AUDIENCE_FILTERS.map((f) => {
                    const active = audienceScope === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        disabled={isSending}
                        onClick={() => {
                          setAudienceScope(f.id);
                          setExcludedUnitIds({});
                        }}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                          active
                            ? 'bg-[#0F3D2E] text-[#D4B895] border border-[#D4B895]'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        {f.label} ({audienceCounts[f.id] || 0})
                      </button>
                    );
                  })}
                </div>

                {/* Opciones de Plazo, Nota, PDF Adjunto y Bitácora */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                  {isLetterSelected && (
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                        Plazo en las Cartas
                      </label>
                      <select
                        value={noticeDays}
                        disabled={isSending}
                        onChange={(e) => setNoticeDays(Number(e.target.value))}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-bold text-xs"
                      >
                        <option value={3}>3 días hábiles</option>
                        <option value={5}>5 días hábiles</option>
                        <option value={10}>10 días corridos</option>
                        <option value={15}>15 días corridos</option>
                      </select>
                    </div>
                  )}
                  <div className={isLetterSelected ? 'md:col-span-2' : 'md:col-span-3'}>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                      Nota adicional común en los correos (opcional)
                    </label>
                    <input
                      type="text"
                      value={customNote}
                      disabled={isSending}
                      onChange={(e) => setCustomNote(e.target.value)}
                      placeholder="Opcional: mensaje complementario de la administración..."
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={attachPdf}
                      disabled={isSending}
                      onChange={(e) => setAttachPdf(e.target.checked)}
                      className="rounded border-slate-300 text-[#0F3D2E]"
                    />
                    <Paperclip className="w-3.5 h-3.5 text-[#0F3D2E]" />
                    Adjuntar PDF oficial personalizado a cada unidad
                  </label>

                  <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={logInBitacora}
                      disabled={isSending}
                      onChange={(e) => setLogInBitacora(e.target.checked)}
                      className="rounded border-slate-300 text-[#0F3D2E]"
                    />
                    <ClipboardList className="w-3.5 h-3.5 text-amber-700" />
                    Registrar envío automáticamente en la Bitácora de cada unidad
                  </label>

                  {missingEmailBulkCount > 0 && (
                    <span className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                      ⚠️ {missingEmailBulkCount} unidad(es) del filtro no tienen correo registrado
                    </span>
                  )}
                </div>

                {/* Tabla de Revisión Previa de Unidades a Despachar */}
                <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {bulkCandidateRows.length === 0 ? (
                    <div className="p-6 text-center text-slate-500">
                      No hay unidades que coincidan con el filtro seleccionado.
                    </div>
                  ) : (
                    bulkCandidateRows.map((row) => {
                      const hasEmail = row.emails.length > 0;
                      const eligible = hasEmail && row.canSendDoc;
                      const checked = eligible && !excludedUnitIds[row.unit.id];
                      return (
                        <label
                          key={row.unit.id}
                          className={`px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                            eligible ? 'hover:bg-slate-50 cursor-pointer' : 'bg-slate-50/70 opacity-60'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!eligible || isSending}
                              onChange={() =>
                                setExcludedUnitIds((prev) => ({
                                  ...prev,
                                  [row.unit.id]: !prev[row.unit.id]
                                }))
                              }
                              className="rounded border-slate-300 text-[#0F3D2E]"
                            />
                            <strong className="text-slate-900 whitespace-nowrap">
                              {getUnitFullName(community, row.unit)}
                            </strong>
                            <span className="text-slate-700 font-medium truncate max-w-[180px]">
                              {row.unit.owner}
                            </span>
                            {row.fin.pendingDebt > 0 ? (
                              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-mono font-bold text-[10px]">
                                -{formatCLP(row.fin.pendingDebt)} ({row.fin.monthsInDebt}m)
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                Al Día
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-[#F5F4EF] border border-[#D4B895] text-[#0F3D2E] font-black text-[10px]">
                              {row.resolvedLabel}
                            </span>
                            <span className="font-mono text-[10.5px] text-slate-500 truncate max-w-[230px]">
                              {!row.canSendDoc
                                ? 'Sin recibo aprobado'
                                : hasEmail
                                ? row.emails.join(', ')
                                : '⚠️ Sin correo'}
                            </span>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Reporte final del lote masivo */}
              {bulkReport && (
                <div
                  className={`p-4 rounded-2xl border space-y-2 ${
                    bulkReport.failedItems.length === 0
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : 'bg-amber-50 border-amber-300 text-amber-950'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                      <strong className="text-xs sm:text-sm">
                        {bulkReport.cancelled ? 'Despacho detenido por el usuario: ' : '¡Despacho masivo finalizado! '}
                        {bulkReport.sentItems.length} enviado(s) con éxito
                        {bulkReport.failedItems.length > 0
                          ? ` • ${bulkReport.failedItems.length} con error`
                          : ''}
                      </strong>
                    </div>

                    {bulkReport.failedItems.length > 0 && !isSending && (
                      <button
                        type="button"
                        onClick={() => handleSendBulk(bulkReport.failedItems)}
                        className="px-3 py-1.5 rounded-xl bg-[#0F3D2E] text-[#D4B895] font-black text-xs cursor-pointer"
                      >
                        Reintentar {bulkReport.failedItems.length} fallido(s)
                      </button>
                    )}
                  </div>

                  {bulkReport.failedItems.length > 0 && (
                    <div className="text-[11px] space-y-1 pt-1">
                      {bulkReport.failedItems.map((f) => (
                        <div key={f.unit.id} className="text-rose-800">
                          • <strong>{getUnitFullName(community, f.unit)}</strong> ({f.emails.join(', ')}): {f.error}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* PIE DE ACCIONES FIJO */}
        <div className="flex-shrink-0 p-3.5 sm:p-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSending}
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
            >
              Cerrar
            </button>

            {mode === 'single' && activeUnit && onOpenPreviewDocument && (
              <button
                type="button"
                disabled={isSending}
                onClick={() =>
                  onOpenPreviewDocument({
                    unit: activeUnit,
                    docType,
                    noticeDays,
                    payment: activeUnitLatestReceipt
                  })
                }
                className="px-3.5 py-2 rounded-xl bg-[#F5F4EF] hover:bg-[#eae6dc] text-[#0F3D2E] border border-[#D4B895] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                Ver / Imprimir PDF antes
              </button>
            )}
          </div>

          {mode === 'single' ? (
            <button
              type="button"
              disabled={isSending || !activeUnit}
              onClick={handleSendSingle}
              className="px-5 py-2.5 rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] disabled:opacity-60 text-white border border-[#D4B895] font-black text-xs flex items-center gap-2 shadow-md cursor-pointer"
            >
              <Send className="w-4 h-4 text-[#D4B895]" />
              {isSending
                ? 'Enviando desde ARANPRO…'
                : `Enviar Ahora a ${activeUnit ? getUnitFullName(community, activeUnit) : 'Unidad'}`}
            </button>
          ) : (
            <button
              type="button"
              disabled={isSending || sendableBulkRows.length === 0}
              onClick={() => handleSendBulk()}
              className="px-5 py-2.5 rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] disabled:opacity-60 text-white border border-[#D4B895] font-black text-xs flex items-center gap-2 shadow-md cursor-pointer"
            >
              <Zap className="w-4 h-4 text-[#D4B895]" />
              {isSending
                ? `Enviando (${progressInfo.current}/${progressInfo.total})…`
                : `Despachar ${sendableBulkRows.length} Correo(s) con PDF Ahora`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
