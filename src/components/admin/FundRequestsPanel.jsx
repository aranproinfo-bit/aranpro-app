import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileCheck,
  FilePlus2,
  Link2,
  Pencil,
  PlusCircle,
  Printer,
  RotateCcw,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  formatAccountingPeriodLabel,
  fundRequestAction,
  fundSourceLabel,
  getActivePeriodKey,
  normalizeFundSource,
} from '../../services/fundRequests';
import { formatCLP } from '../../utils/formatters';
import { printDocumentDirectly } from '../../utils/printDocument';
import { useCommunity } from '../../context/CommunityContext';
import {
  DEFAULT_ARGUMENT,
  DEFAULT_CONDITIONS,
  DEFAULT_SALUTATION,
  FundRequestSheet,
  numberToSpanishPesos,
  renderedByFund,
  renderedTotal,
  requestedByFund,
  requestedTotal,
} from './FundRequestSheet';

const control = 'block w-full mt-1 border border-slate-300 rounded-lg px-3 py-2 bg-white text-sm';
const primary =
  'bg-[#0f3d2e] hover:bg-[#16523e] text-white font-bold px-4 py-2 rounded-lg disabled:opacity-50 cursor-pointer';
const secondary =
  'border border-slate-300 hover:bg-slate-50 rounded-lg bg-white px-3 py-2 text-sm font-bold cursor-pointer';
const amberBtn =
  'border border-amber-300 hover:bg-amber-100 rounded-lg bg-amber-50 text-amber-950 px-3 py-2 text-sm font-bold cursor-pointer';
const skyBtn =
  'border border-sky-300 hover:bg-sky-100 rounded-lg bg-sky-50 text-sky-950 px-3 py-2 text-sm font-bold cursor-pointer';
const dangerBtn =
  'border border-red-200 hover:bg-red-50 text-red-700 rounded-lg bg-white px-3 py-2 text-sm font-bold cursor-pointer';
const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago' }).format(new Date());
const cleanId = (id) => String(id || '').replace(/^hexp-/, '');

const readPDFBase64 = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
    reader.onerror = () => reject(new Error('No se pudo leer el PDF.'));
    reader.readAsDataURL(file);
  });

const readDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de respaldo.'));
    reader.readAsDataURL(file);
  });

const fundBadgeClass = (fs) => {
  if (fs === 'fondo_reserva') return 'bg-amber-100 text-amber-900 border border-amber-200';
  if (fs === 'fondo_operaciones') return 'bg-sky-100 text-sky-950 border border-sky-200';
  if (fs === 'historico_sin_duplicar') return 'bg-slate-200 text-slate-800 border border-slate-300';
  return 'bg-emerald-50 text-[#0f3d2e] border border-emerald-200';
};

function buildAccountingPeriodOptions(community, ensureKey = '') {
  const activeKey = getActivePeriodKey(community);
  const [actYr, actMo] = activeKey.split('-').map(Number);
  const list = [];
  for (let offset = -2; offset <= 8; offset += 1) {
    const dt = new Date(actYr, actMo - 1 + offset, 1);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const label = formatAccountingPeriodLabel(key);
    let tag = '';
    if (offset === 0) tag = ' (Mes actual en curso)';
    else if (offset === 1) tag = ' (Próximo mes — se carga al abrirlo)';
    else if (offset > 1) tag = ' (Mes futuro programado)';
    else tag = ' (Mes anterior / Histórico)';
    list.push({ key, label: `${label}${tag}`, isCurrent: offset === 0, isFuture: offset > 0, isPast: offset < 0 });
  }
  if (ensureKey && /^\d{4}-\d{2}$/.test(ensureKey) && !list.some((p) => p.key === ensureKey)) {
    list.push({
      key: ensureKey,
      label: `${formatAccountingPeriodLabel(ensureKey)} (${ensureKey > activeKey ? 'Mes futuro' : 'Otro período'})`,
      isCurrent: ensureKey === activeKey,
      isFuture: ensureKey > activeKey,
      isPast: ensureKey < activeKey,
    });
    list.sort((a, b) => a.key.localeCompare(b.key));
  }
  return list;
}

function Field({ label, hint, children, ...props }) {
  return (
    <label className="block text-sm font-semibold text-slate-800">
      <span>{label}</span>
      {hint && <span className="block text-xs font-normal text-slate-500 mt-0.5">{hint}</span>}
      {children || <input className={control} required {...props} />}
    </label>
  );
}

function expenseToRequestItem(exp) {
  const labelParts = [
    exp.provider,
    exp.description,
    exp.documentNumber && exp.documentNumber !== 'S/N' ? `Doc. ${exp.documentNumber}` : '',
  ].filter(Boolean);
  return {
    concept: labelParts.join(' — ') || 'Gasto pendiente de pago',
    amount: String(Math.round(Number(exp.amount || 0))),
    fundSource: normalizeFundSource(exp.fundSource),
    sourceExpenseId: exp.id,
    category: exp.category || '',
    provider: exp.provider || '',
    documentNumber: exp.documentNumber || '',
  };
}

function RequestForm({
  community,
  company,
  initialRequest = null,
  seedFromPending = false,
  onSave,
  onCancel,
}) {
  const detail = initialRequest?.detail || {};
  const pendingExpenses = useMemo(
    () => (community?.expenses || []).filter((e) => e.status !== 'pagado' && Number(e.amount) > 0),
    [community?.expenses]
  );

  const [items, setItems] = useState(() => {
    if (detail.items?.length) {
      return detail.items.map((row) => ({
        concept: row.concept || '',
        amount: String(row.amount || ''),
        fundSource: normalizeFundSource(row.fundSource),
        sourceExpenseId: row.sourceExpenseId || '',
        category: row.category || '',
        provider: row.provider || '',
        documentNumber: row.documentNumber || '',
      }));
    }
    if (seedFromPending && pendingExpenses.length > 0) {
      return pendingExpenses.map(expenseToRequestItem);
    }
    return [{ concept: '', amount: '', fundSource: 'ordinario' }];
  });

  const [customFolio, setCustomFolio] = useState(initialRequest?.folio || '');
  const [targetPeriod, setTargetPeriod] = useState(
    detail.targetPeriod || getActivePeriodKey(community)
  );
  const periodOptions = useMemo(
    () => buildAccountingPeriodOptions(community, targetPeriod),
    [community, targetPeriod]
  );
  const [proposedAmount, setProposedAmount] = useState(
    detail.proposedAmount ? String(detail.proposedAmount) : ''
  );
  const [fastTrackDelivery, setFastTrackDelivery] = useState(false);
  const [deliveryMethod, setDeliveryMethod] = useState('Cheque');
  const [deliveryBank, setDeliveryBank] = useState(community?.bankInfo?.bank || 'Banco Santander');
  const [deliveryReference, setDeliveryReference] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(today());
  const [deliveryAmount, setDeliveryAmount] = useState('');

  const total = items.reduce((s, i) => s + Number(i.amount || 0), 0);
  const reserveTotal = items
    .filter((i) => i.fundSource === 'fondo_reserva')
    .reduce((s, i) => s + Number(i.amount || 0), 0);
  const operationalTotal = items
    .filter((i) => i.fundSource === 'fondo_operaciones')
    .reduce((s, i) => s + Number(i.amount || 0), 0);
  const ordinaryTotal = total - reserveTotal - operationalTotal;

  const hasPrefill = Boolean(
    detail.proposedAmount || detail.proposedCheque || detail.proposedDate || detail.proposedNote
  );

  function change(i, key, value) {
    setItems(items.map((row, n) => (n === i ? { ...row, [key]: value } : row)));
  }

  const alreadyImportedIds = new Set(items.map((it) => it.sourceExpenseId).filter(Boolean));
  const availablePending = pendingExpenses.filter((e) => !alreadyImportedIds.has(e.id));
  const availablePendingTotal = availablePending.reduce((s, e) => s + Number(e.amount || 0), 0);

  const importPendingList = (listToImport) => {
    if (!listToImport.length) return;
    const mapped = listToImport.map(expenseToRequestItem);
    setItems((prev) => {
      const cleaned = prev.filter((r) => r.concept.trim() || Number(r.amount) > 0);
      return [...cleaned, ...mapped];
    });
  };

  return (
    <form
      className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/50 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const formValues = Object.fromEntries(new FormData(e.currentTarget));
        onSave(initialRequest ? 'update' : 'create', {
          ...formValues,
          customFolio: customFolio.trim(),
          targetPeriod,
          proposedAmount,
          items,
          fastTrackDelivery: !initialRequest && fastTrackDelivery,
          deliveryMethod,
          deliveryBank,
          deliveryReference: deliveryReference || formValues.proposedCheque || '',
          deliveryDate: deliveryDate || formValues.proposedDate || formValues.date,
          deliveryAmount: deliveryAmount || proposedAmount || String(total),
          id: initialRequest ? initialRequest.id : crypto.randomUUID(),
        });
      }}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="font-black text-lg text-[#0f3d2e]">
          {initialRequest
            ? `Editar solicitud ${initialRequest.folio}`
            : 'Nueva solicitud formal de autorización de egresos'}
        </h3>
        <span className="text-xs font-semibold text-slate-500">
          {initialRequest ? 'Puedes ajustar partidas o folio' : 'Folio correlativo automático (o personalizado si ya la emitiste)'}
        </span>
      </div>

      {/* IMPORTADOR EN 1 CLIC DE GASTOS PENDIENTES POR PAGAR DEL MES */}
      {pendingExpenses.length > 0 && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong className="text-xs font-black uppercase tracking-wider text-[#0f3d2e] block">
                Gastos del mes pendientes por pagar ({pendingExpenses.length})
              </strong>
              <span className="text-xs text-slate-600">
                Tráelos en 1 clic a esta solicitud y agrega además partidas de Fondo de Operaciones o Fondo de Reserva.
              </span>
            </div>
            {availablePending.length > 0 ? (
              <button
                type="button"
                className={primary + ' text-xs'}
                onClick={() => importPendingList(availablePending)}
              >
                + Cargar todos los pendientes ({formatCLP(availablePendingTotal)})
              </button>
            ) : (
              <span className="text-xs font-bold text-emerald-800">
                ✓ Todos los gastos por pagar ya están incluidos en la solicitud
              </span>
            )}
          </div>

          {availablePending.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {availablePending.map((exp) => (
                <button
                  key={exp.id}
                  type="button"
                  onClick={() => importPendingList([exp])}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  + {exp.provider || 'Proveedor'}: {exp.description} ({formatCLP(exp.amount)})
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid sm:grid-cols-4 gap-3">
        <Field label="Fecha de solicitud" type="date" name="date" defaultValue={detail.date || today()} />
        <Field
          label="Responsable de rendir"
          name="responsible"
          defaultValue={detail.responsible || company?.adminName || ''}
        />
        <Field
          label="Mes donde se rinde e imputa"
          hint="Puedes rendirlo en este mes o en Enero/otro mes."
        >
          <select
            className={control + ' font-bold text-[#0f3d2e]'}
            value={targetPeriod}
            onChange={(e) => setTargetPeriod(e.target.value)}
          >
            {periodOptions.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Folio (opcional)"
          hint="Déjalo vacío para asignar SF-2026-00X automático."
        >
          <input
            className={control}
            placeholder="Automático (ej. SF-2026-001)"
            value={customFolio}
            onChange={(e) => setCustomFolio(e.target.value)}
          />
        </Field>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <Field
          label="Materia / Título breve del expediente"
          hint="Identifica la solicitud en el listado y en la ficha superior."
          name="purpose"
          placeholder="Ej: Actividades navideñas, formalización acta o pago servicios dic."
          defaultValue={
            detail.purpose ||
            (seedFromPending ? 'Pago de gastos pendientes del período y egresos autorizados' : '')
          }
        />
        <Field label="Vocativo formal al Comité" hint="Puedes elegir una fórmula o escribir el encabezado.">
          <>
            <input
              className={control}
              name="salutation"
              list="committee-salutations"
              required
              defaultValue={detail.salutation || DEFAULT_SALUTATION}
            />
            <datalist id="committee-salutations">
              <option value="Señoras integrantes del Comité de Administración:" />
              <option value="Señores integrantes del Comité de Administración:" />
              <option value="Señoras y señores integrantes del Comité de Administración:" />
              <option value="Integrantes del Comité de Administración:" />
            </datalist>
          </>
        </Field>
      </div>

      <Field
        label="Exposición y fundamento formal al Comité"
        hint="Redacta el motivo o contexto de los egresos solicitados."
      >
        <textarea
          className={control}
          rows={3}
          name="argument"
          required
          defaultValue={detail.argument || DEFAULT_ARGUMENT}
        />
      </Field>

      <div className="space-y-2.5 rounded-xl bg-white p-3.5 border border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-sm font-bold text-[#0f3d2e] block">
              Detalle numerado de conceptos, fondo previsto y montos solicitados
            </span>
            <span className="text-xs text-slate-500">
              Al momento de rendir las boletas reales podrás ajustar tanto el monto efectivo (ej. $30.000 → $25.000) como el fondo final donde se registrará.
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              className={secondary}
              onClick={() => setItems([...items, { concept: '', amount: '', fundSource: 'ordinario' }])}
            >
              + Gasto Común
            </button>
            <button
              type="button"
              className={skyBtn}
              onClick={() => setItems([...items, { concept: '', amount: '', fundSource: 'fondo_operaciones' }])}
            >
              + Fondo Operaciones
            </button>
            <button
              type="button"
              className={amberBtn}
              onClick={() => setItems([...items, { concept: '', amount: '', fundSource: 'fondo_reserva' }])}
            >
              + Fondo Reserva
            </button>
          </div>
        </div>

        {items.map((item, i) => (
          <div
            className="grid grid-cols-1 sm:grid-cols-[38px_minmax(0,2fr)_210px_minmax(110px,1fr)_auto] gap-2 items-end pt-1"
            key={i}
          >
            <div className="h-[38px] hidden sm:flex items-center justify-center rounded-lg bg-emerald-950/10 text-[#0f3d2e] font-black text-xs">
              {String(i + 1).padStart(2, '0')}
            </div>
            <Field
              label={`Concepto y destino ${String(i + 1).padStart(2, '0')}`}
              placeholder="Ej: Reducción de acta / Adornos navideños / Agua potable"
              value={item.concept}
              onChange={(e) => change(i, 'concept', e.target.value)}
            />
            <label className="block text-sm font-semibold text-slate-800">
              <span>Fondo previsto</span>
              <select
                className={
                  control +
                  (item.fundSource === 'fondo_reserva'
                    ? ' !bg-amber-50 !border-amber-300 font-bold text-amber-950'
                    : item.fundSource === 'fondo_operaciones'
                      ? ' !bg-sky-50 !border-sky-300 font-bold text-sky-950'
                      : ' font-semibold text-[#0f3d2e]')
                }
                value={item.fundSource || 'ordinario'}
                onChange={(e) => change(i, 'fundSource', e.target.value)}
              >
                <option value="ordinario">Gasto Común Ordinario</option>
                <option value="fondo_operaciones">Fondo de Operaciones (No cobra GC)</option>
                <option value="fondo_reserva">Fondo de Reserva (No cobra GC)</option>
              </select>
            </label>
            <Field
              label="Monto solicitado"
              type="number"
              min="1"
              step="1"
              placeholder="30000"
              value={item.amount}
              onChange={(e) => change(i, 'amount', e.target.value)}
            />
            {items.length > 1 && (
              <button
                type="button"
                className={secondary}
                aria-label={'Quitar concepto ' + (i + 1)}
                onClick={() => setItems(items.filter((_, n) => n !== i))}
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>

      <Field
        label="Condiciones de autorización y rendición"
        hint="Cláusula formal de resguardo documental, anulación de cheques previos o reglas de cuadratura."
      >
        <textarea
          className={control}
          rows={2}
          name="conditions"
          required
          defaultValue={detail.conditions || DEFAULT_CONDITIONS}
        />
      </Field>

      {/* OPCIÓN RÁPIDA PARA SOLICITUDES YA EMITIDAS Y ENTREGADAS (PASAR DIRECTO A RENDIR BOLETAS) */}
      {!initialRequest && (
        <div className="rounded-xl border-2 border-[#D4B895] bg-[#FDFBF7] p-3.5 space-y-3">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={fastTrackDelivery}
              onChange={(e) => {
                setFastTrackDelivery(e.target.checked);
                if (e.target.checked && !deliveryAmount && total > 0) {
                  setDeliveryAmount(String(total));
                }
              }}
              className="mt-1 w-4 h-4 rounded text-[#0f3d2e]"
            />
            <div>
              <span className="text-sm font-black text-[#0f3d2e] flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-600" />
                Esta solicitud ya fue emitida/aprobada y los fondos ya se entregaron (habilitar Rendición de inmediato)
              </span>
              <span className="text-xs text-slate-600 block">
                Ideal para registrar las solicitudes que ya emitiste en PDF/papel y pasar directo a cuadrar sus boletas reales.
              </span>
            </div>
          </label>

          {fastTrackDelivery && (
            <div className="grid sm:grid-cols-4 gap-3 pt-2 border-t border-[#D4B895]/40">
              <Field label="Medio de entrega">
                <select
                  className={control}
                  value={deliveryMethod}
                  onChange={(e) => setDeliveryMethod(e.target.value)}
                >
                  <option value="Cheque">Cheque</option>
                  <option value="Transferencia">Transferencia</option>
                </select>
              </Field>
              <Field label="N.º Cheque(s) / Operación">
                <input
                  className={control}
                  required={fastTrackDelivery}
                  placeholder="Ej: 497, 498, 499"
                  value={deliveryReference}
                  onChange={(e) => setDeliveryReference(e.target.value)}
                />
              </Field>
              <Field label="Fecha de giro / entrega">
                <input
                  className={control}
                  type="date"
                  required={fastTrackDelivery}
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                />
              </Field>
              <Field label="Monto entregado (CLP)">
                <input
                  className={control}
                  type="number"
                  min="1"
                  required={fastTrackDelivery}
                  value={deliveryAmount || (total > 0 ? String(total) : '')}
                  onChange={(e) => setDeliveryAmount(e.target.value)}
                />
              </Field>
            </div>
          )}
        </div>
      )}

      <details open={hasPrefill} className="rounded-xl border border-slate-200 bg-white p-3.5">
        <summary className="cursor-pointer text-sm font-bold text-[#0f3d2e]">
          Datos opcionales para pre-llenar el cuadro de Resolución del Comité en el PDF de Solicitud
        </summary>
        <div className="grid sm:grid-cols-3 gap-3 mt-3">
          <Field label="Monto autorizado a imprimir (CLP)">
            <div className="flex gap-1.5 mt-1">
              <input
                className="block w-full border border-slate-300 rounded-lg px-3 py-2 bg-white text-sm"
                type="number"
                min="0"
                step="1"
                placeholder="Dejar en blanco para línea"
                value={proposedAmount}
                onChange={(e) => setProposedAmount(e.target.value)}
              />
              {total > 0 && (
                <button
                  type="button"
                  className="border border-slate-300 rounded-lg bg-slate-50 px-2.5 text-xs font-bold whitespace-nowrap cursor-pointer"
                  onClick={() => setProposedAmount(String(total))}
                >
                  Usar total
                </button>
              )}
            </div>
          </Field>
          <Field label="Cheque(s) N.º / Operación">
            <input
              className={control}
              name="proposedCheque"
              placeholder="Ej: 497, 498, 499"
              defaultValue={detail.proposedCheque || ''}
            />
          </Field>
          <Field label="Fecha prevista de resolución / giro">
            <input
              className={control}
              type="date"
              name="proposedDate"
              defaultValue={detail.proposedDate || ''}
            />
          </Field>
        </div>
        <div className="mt-3">
          <Field label="Observaciones / Constancia impresa en resolución">
            <input
              className={control}
              name="proposedNote"
              placeholder="Ej: El cheque del jardinero reemplaza al anterior que no se pudo cobrar."
              defaultValue={detail.proposedNote || ''}
            />
          </Field>
        </div>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div>
          <b className="text-base text-[#0f3d2e]">Total solicitado: {formatCLP(total)}</b>
          {(reserveTotal > 0 || operationalTotal > 0) && (
            <span className="block text-xs font-semibold text-slate-700">
              Gasto Común: <b>{formatCLP(ordinaryTotal)}</b>
              {operationalTotal > 0 && ` · Fondo Operaciones: ${formatCLP(operationalTotal)}`}
              {reserveTotal > 0 && ` · Fondo Reserva: ${formatCLP(reserveTotal)}`}
            </span>
          )}
          {total > 0 && <span className="block text-xs text-slate-500">{numberToSpanishPesos(total)}</span>}
        </div>
        <div className="flex gap-2">
          <button className={primary}>
            {initialRequest
              ? 'Guardar cambios en solicitud'
              : fastTrackDelivery
                ? 'Guardar solicitud y pasar a Rendir Boletas'
                : 'Guardar solicitud y ver PDF'}
          </button>
          <button type="button" className={secondary} onClick={onCancel}>
            Cancelar
          </button>
        </div>
      </div>
    </form>
  );
}

/**
 * Formulario en línea para rendir una partida con su monto real de boleta (que puede variar vs lo solicitado),
 * elegir el fondo definitivo (Gasto Común, Fondo de Operaciones, Fondo de Reserva o Mes Anterior sin duplicar),
 * adjuntar la boleta PDF/foto y traspasarlo automáticamente a la Nómina de Respaldos.
 */
function ItemRenditionForm({
  request,
  allRequests = [],
  community,
  item,
  itemIndex,
  sourcePendingExp,
  onConfirm,
  onCancel,
}) {
  const isExtra = item == null;
  const reqAmount = isExtra ? 0 : Math.round(Number(item.amount || 0));
  const initialReal = sourcePendingExp
    ? String(Math.round(Number(sourcePendingExp.amount || reqAmount)))
    : reqAmount > 0
      ? String(reqAmount)
      : '';

  const deliveredInThisReq = Number(request.delivery?.amount || 0);
  const spentSoFarInThisReq = renderedTotal(request);
  const availableInThisReq = Math.max(0, deliveredInThisReq - spentSoFarInThisReq);

  const otherRequests = useMemo(
    () => (allRequests || []).filter((x) => x.id !== request.id && x.stage !== 'rechazada'),
    [allRequests, request.id]
  );

  const [realAmount, setRealAmount] = useState(initialReal);
  const [fundSource, setFundSource] = useState(
    normalizeFundSource(sourcePendingExp?.fundSource || item?.fundSource || 'ordinario')
  );
  const [targetPeriod, setTargetPeriod] = useState(
    item?.targetPeriod || request.detail?.targetPeriod || getActivePeriodKey(community)
  );
  const itemPeriodOptions = useMemo(
    () => buildAccountingPeriodOptions(community, targetPeriod),
    [community, targetPeriod]
  );
  const [description, setDescription] = useState(
    sourcePendingExp?.description || item?.concept || ''
  );
  const [provider, setProvider] = useState(
    sourcePendingExp?.provider || item?.provider || ''
  );
  const [providerRut, setProviderRut] = useState(sourcePendingExp?.providerRut || '');
  const [category, setCategory] = useState(
    sourcePendingExp?.category ||
      item?.category ||
      (fundSource === 'fondo_reserva' ? 'Reparaciones e Imprevistos' : 'Administración y Seguros')
  );
  const [documentType, setDocumentType] = useState(
    sourcePendingExp?.documentType || 'Boleta Electrónica'
  );
  const [documentNumber, setDocumentNumber] = useState(
    sourcePendingExp?.documentNumber || item?.documentNumber || request.delivery?.reference || ''
  );
  const [date, setDate] = useState(
    sourcePendingExp?.date || request.delivery?.date || today()
  );
  const [receiptUrl, setReceiptUrl] = useState(sourcePendingExp?.receiptUrl || '');
  const [fileName, setFileName] = useState(sourcePendingExp?.fileName || '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Estados para dividir una boleta entre este fondo (ej. saldo $6.880) y otro fondo / Caja Chica (ej. $100.000)
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [primaryShare, setPrimaryShare] = useState('');
  const [secondaryRequestId, setSecondaryRequestId] = useState(
    () => otherRequests.find((x) => x.stage === 'por rendir')?.id || otherRequests[0]?.id || '__NEW_CAJA_CHICA__'
  );
  const [newCashPurpose, setNewCashPurpose] = useState('Fondo de Caja Chica Operacional');
  const [newCashAmount, setNewCashAmount] = useState('100000');
  const [newCashMethod, setNewCashMethod] = useState('Transferencia');
  const [newCashRef, setNewCashRef] = useState('');
  const [newCashDate, setNewCashDate] = useState(today());
  const [newCashCustomFolio, setNewCashCustomFolio] = useState('');

  const parsedReal = Math.round(Number(realAmount || 0));
  const variance = reqAmount > 0 ? parsedReal - reqAmount : 0;
  const exceedsAvailable = deliveredInThisReq > 0 && availableInThisReq > 0 && parsedReal > availableInThisReq;

  const parsedPrimaryShare = Math.round(Number(primaryShare || 0));
  const parsedSecondaryShare = splitEnabled ? Math.max(0, parsedReal - parsedPrimaryShare) : 0;
  const splitIsValid =
    !splitEnabled ||
    (parsedPrimaryShare > 0 &&
      parsedSecondaryShare > 0 &&
      parsedPrimaryShare + parsedSecondaryShare === parsedReal &&
      (secondaryRequestId !== '__NEW_CAJA_CHICA__' ||
        Math.round(Number(newCashAmount || 0)) >= parsedSecondaryShare));

  const handleToggleSplit = (checked) => {
    setSplitEnabled(checked);
    if (checked) {
      const suggestedPrimary =
        availableInThisReq > 0 && availableInThisReq < parsedReal
          ? availableInThisReq
          : parsedReal > 1
            ? Math.floor(parsedReal / 2)
            : 0;
      if (suggestedPrimary > 0) setPrimaryShare(String(suggestedPrimary));
      if (!secondaryRequestId) {
        setSecondaryRequestId(
          otherRequests.find((x) => x.stage === 'por rendir')?.id || otherRequests[0]?.id || '__NEW_CAJA_CHICA__'
        );
      }
    }
  };

  return (
    <form
      className="mt-3 rounded-xl border-2 border-[#0f3d2e]/30 bg-[#FDFBF7] p-4 space-y-3 text-xs"
      onSubmit={async (e) => {
        e.preventDefault();
        if (submitting || parsedReal <= 0 || !description.trim() || !splitIsValid) return;
        setSubmitting(true);
        try {
          await onConfirm({
            itemIndex: isExtra ? undefined : itemIndex,
            concept: isExtra ? description.trim() : item.concept,
            requestedAmount: reqAmount,
            requestedFundSource: isExtra ? fundSource : normalizeFundSource(item.fundSource),
            realAmount: parsedReal,
            fundSource,
            targetPeriod,
            description: description.trim(),
            provider: provider.trim() || community?.name || 'Comunidad',
            providerRut: providerRut.trim(),
            category,
            documentType,
            documentNumber: documentNumber.trim() || 'S/N',
            date,
            receiptUrl,
            fileName,
            notes: notes.trim(),
            existingExpenseId: sourcePendingExp?.id || '',
            splitConfig: splitEnabled
              ? {
                  primaryAmount: parsedPrimaryShare,
                  secondaryAmount: parsedSecondaryShare,
                  secondaryRequestId:
                    secondaryRequestId === '__NEW_CAJA_CHICA__' ? '' : secondaryRequestId,
                  newSecondaryFund:
                    secondaryRequestId === '__NEW_CAJA_CHICA__'
                      ? {
                          purpose: newCashPurpose.trim() || 'Fondo de Caja Chica Operacional',
                          amount: Math.round(Number(newCashAmount || 0)),
                          method: newCashMethod,
                          bank: community?.bankInfo?.bank || 'Banco Santander',
                          reference: newCashRef.trim(),
                          date: newCashDate || date,
                          customFolio: newCashCustomFolio.trim(),
                        }
                      : null,
                }
              : null,
          });
        } finally {
          setSubmitting(false);
        }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#D4B895]/50">
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-[#0f3d2e] bg-[#D4B895]/40 px-2 py-0.5 rounded">
            {isExtra ? 'Comprobante adicional en esta rendición' : `Rendición y Cuadratura · Partida ${String(itemIndex + 1).padStart(2, '0')}`}
          </span>
          <h4 className="text-sm font-black text-slate-900 mt-1">
            {isExtra ? 'Registrar nuevo respaldo rendido' : item.concept}
          </h4>
        </div>
        {!isExtra && (
          <div className="text-right">
            <span className="text-[11px] text-slate-500 block">
              Monto solicitado: <strong className="text-slate-800">{formatCLP(reqAmount)}</strong>
            </span>
            {parsedReal > 0 && (
              <span
                className={`text-xs font-black ${
                  variance === 0
                    ? 'text-emerald-700'
                    : variance < 0
                      ? 'text-emerald-800'
                      : 'text-amber-800'
                }`}
              >
                {variance === 0
                  ? '✓ Exacto a lo solicitado ($0 diferencia)'
                  : variance < 0
                    ? `Ahorro / Menor gasto: −${formatCLP(Math.abs(variance))} (quedan disponibles en la solicitud)`
                    : `Mayor valor en boleta: +${formatCLP(variance)} sobre lo solicitado`}
              </span>
            )}
          </div>
        )}
      </div>

      {/* FILA PRINCIPAL: MONTO REAL, FONDO DEFINITIVO Y MES / PERÍODO CONTABLE DE IMPUTACIÓN */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block font-black text-slate-800 mb-1">
            Monto Real según Boleta / Respaldo ($ CLP) *
          </label>
          <input
            type="number"
            min="1"
            step="1"
            required
            value={realAmount}
            onChange={(e) => {
              const nextVal = e.target.value;
              setRealAmount(nextVal);
              const nextNum = Math.round(Number(nextVal || 0));
              if (splitEnabled && availableInThisReq > 0 && availableInThisReq < nextNum && !primaryShare) {
                setPrimaryShare(String(availableInThisReq));
              }
            }}
            placeholder="Ej: 25000 o 85000"
            className="w-full px-3 py-2 rounded-lg border-2 border-[#0f3d2e]/40 bg-white text-sm font-mono font-black text-[#0f3d2e]"
          />
          {deliveredInThisReq > 0 && (
            <span className="text-[10.5px] text-slate-500 mt-0.5 block">
              Saldo disponible por rendir en <b>{request.folio}</b>:{' '}
              <b className="text-[#0f3d2e]">{formatCLP(availableInThisReq)}</b>
            </span>
          )}
        </div>

        <div>
          <label className="block font-black text-slate-800 mb-1">
            ¿Dónde registrar este gasto en la Nómina? *
          </label>
          <select
            value={fundSource}
            onChange={(e) => setFundSource(e.target.value)}
            className={`w-full px-3 py-2 rounded-lg border-2 text-xs font-bold ${
              fundSource === 'fondo_operaciones'
                ? 'bg-sky-50 border-sky-400 text-sky-950'
                : fundSource === 'fondo_reserva'
                  ? 'bg-amber-50 border-amber-400 text-amber-950'
                  : fundSource === 'historico_sin_duplicar'
                    ? 'bg-slate-100 border-slate-400 text-slate-900'
                    : 'bg-emerald-50 border-emerald-400 text-[#0f3d2e]'
            }`}
          >
            <option value="ordinario">
              Gasto Común Ordinario (SÍ se cobra en el mes elegido)
            </option>
            <option value="fondo_operaciones">
              Fondo de Operaciones (Respaldado · NO cobra en GC)
            </option>
            <option value="fondo_reserva">
              Fondo de Reserva Art. 14 (Respaldado · NO cobra en GC)
            </option>
            <option value="historico_sin_duplicar">
              Solo cuadrar solicitud (Sin crear gasto nuevo)
            </option>
          </select>
        </div>

        <div>
          <label className="block font-black text-slate-800 mb-1">
            📅 Mes / Período en que se rinde e imputa *
          </label>
          <select
            value={targetPeriod}
            onChange={(e) => setTargetPeriod(e.target.value)}
            className={`w-full px-3 py-2 rounded-lg border-2 text-xs font-bold ${
              targetPeriod !== getActivePeriodKey(community)
                ? 'bg-indigo-50 border-indigo-400 text-indigo-950'
                : 'bg-white border-slate-300 text-slate-900'
            }`}
          >
            {itemPeriodOptions.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
          {targetPeriod > getActivePeriodKey(community) && (
            <span className="text-[10px] font-bold text-indigo-800 mt-0.5 block">
              ✓ No entra a {formatAccountingPeriodLabel(getActivePeriodKey(community))}; se cargará automático al abrir{' '}
              {formatAccountingPeriodLabel(targetPeriod)}.
            </span>
          )}
        </div>
      </div>

      {/* BLOQUE PARA DIVIDIR UNA BOLETA ENTRE ESTE FONDO Y OTRO FONDO / CAJA CHICA */}
      {parsedReal > 0 && (
        <div
          className={`rounded-xl p-3.5 border transition-all space-y-3 ${
            splitEnabled
              ? 'bg-sky-50/90 border-sky-400'
              : exceedsAvailable
                ? 'bg-amber-50/90 border-amber-300'
                : 'bg-white border-slate-200'
          }`}
        >
          <label className="flex items-start justify-between gap-2.5 cursor-pointer">
            <div className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={splitEnabled}
                onChange={(e) => handleToggleSplit(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded text-[#0f3d2e]"
              />
              <div>
                <span className="font-black text-[#0f3d2e] block text-xs">
                  Dividir esta boleta entre {request.folio} y otro Fondo por Rendir / Caja Chica
                </span>
                <span className="text-[11px] text-slate-600 block">
                  {exceedsAvailable ? (
                    <>
                      En <b>{request.folio}</b> solo quedan <b>{formatCLP(availableInThisReq)}</b> disponibles y la
                      boleta es por <b>{formatCLP(parsedReal)}</b>. Activa esta opción para cubrir{' '}
                      <b>{formatCLP(availableInThisReq)}</b> aquí (dejando {request.folio} 100% cuadrado en $0) y cargar
                      la diferencia de <b>{formatCLP(parsedReal - availableInThisReq)}</b> a tu otro fondo o Caja Chica,
                      creando <b>un solo gasto de {formatCLP(parsedReal)}</b> en la Nómina.
                    </>
                  ) : (
                    <>
                      Úsalo si pagaste una parte de esta boleta con el saldo de <b>{request.folio}</b> y la diferencia
                      con otro fondo o Caja Chica (sin duplicar el gasto en Nómina).
                    </>
                  )}
                </span>
              </div>
            </div>
            {exceedsAvailable && !splitEnabled && (
              <button
                type="button"
                onClick={() => handleToggleSplit(true)}
                className="px-3 py-1.5 rounded-lg bg-[#0f3d2e] hover:bg-[#16523e] text-white font-bold text-[11px] shrink-0 cursor-pointer"
              >
                Dividir con Caja Chica
              </button>
            )}
          </label>

          {splitEnabled && (
            <div className="pt-2.5 border-t border-sky-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    1. Monto cubierto con {request.folio} ($ CLP)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min="1"
                      max={Math.max(1, parsedReal - 1)}
                      required
                      value={primaryShare}
                      onChange={(e) => setPrimaryShare(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-sky-300 bg-white font-mono font-black text-[#0f3d2e]"
                    />
                    {availableInThisReq > 0 && availableInThisReq < parsedReal && parsedPrimaryShare !== availableInThisReq && (
                      <button
                        type="button"
                        onClick={() => setPrimaryShare(String(availableInThisReq))}
                        className="px-2 py-1 rounded-lg bg-white border border-sky-300 text-[10px] font-bold text-sky-900 hover:bg-sky-100 whitespace-nowrap cursor-pointer"
                        title="Usar exactamente el saldo disponible para cuadrar este fondo en $0"
                      >
                        Usar {formatCLP(availableInThisReq)}
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    2. Diferencia al segundo fondo
                  </label>
                  <div className="px-3 py-1.5 rounded-lg bg-white border border-sky-200 font-mono font-black text-sky-900 text-sm">
                    {formatCLP(parsedSecondaryShare)}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    3. Segundo Fondo / Caja Chica destino
                  </label>
                  <select
                    value={secondaryRequestId}
                    onChange={(e) => setSecondaryRequestId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-sky-300 bg-white font-bold text-slate-800"
                  >
                    {otherRequests.map((or) => {
                      const orDeliv = Number(or.delivery?.amount || 0) || requestedTotal(or);
                      const orSpent = renderedTotal(or);
                      const orAvail = orDeliv - orSpent;
                      return (
                        <option key={or.id} value={or.id}>
                          {or.folio} · {or.detail?.purpose} (Disp: {formatCLP(orAvail)})
                        </option>
                      );
                    })}
                    <option value="__NEW_CAJA_CHICA__">
                      + Registrar nuevo Fondo / Caja Chica aquí (ej. $100.000)
                    </option>
                  </select>
                </div>
              </div>

              {secondaryRequestId === '__NEW_CAJA_CHICA__' && (
                <div className="p-3 rounded-xl bg-white border border-sky-300 space-y-2.5">
                  <span className="text-[11px] font-black text-sky-950 block">
                    Datos del Fondo de Caja Chica donde se cargarán los {formatCLP(parsedSecondaryShare)} restantes:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <div className="sm:col-span-2">
                      <label className="block text-[10.5px] font-bold text-slate-700 mb-0.5">
                        Nombre / Materia del Fondo
                      </label>
                      <input
                        type="text"
                        required
                        value={newCashPurpose}
                        onChange={(e) => setNewCashPurpose(e.target.value)}
                        placeholder="Ej: Fondo de Caja Chica Operacional"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-700 mb-0.5">
                        Monto Total Caja Chica ($)
                      </label>
                      <input
                        type="number"
                        min={Math.max(1, parsedSecondaryShare)}
                        required
                        value={newCashAmount}
                        onChange={(e) => setNewCashAmount(e.target.value)}
                        placeholder="100000"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono font-black text-[#0f3d2e]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-700 mb-0.5">
                        Folio (opcional)
                      </label>
                      <input
                        type="text"
                        value={newCashCustomFolio}
                        onChange={(e) => setNewCashCustomFolio(e.target.value)}
                        placeholder="Automático"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-700 mb-0.5">
                        Medio entrega
                      </label>
                      <select
                        value={newCashMethod}
                        onChange={(e) => setNewCashMethod(e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs"
                      >
                        <option value="Transferencia">Transferencia</option>
                        <option value="Cheque">Cheque</option>
                        <option value="Efectivo / Caja Chica">Efectivo / Caja Chica</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-700 mb-0.5">
                        N.º Cheque / Operación
                      </label>
                      <input
                        type="text"
                        value={newCashRef}
                        onChange={(e) => setNewCashRef(e.target.value)}
                        placeholder="Ej: 501 o TEF"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-700 mb-0.5">
                        Fecha entrega
                      </label>
                      <input
                        type="date"
                        value={newCashDate}
                        onChange={(e) => setNewCashDate(e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs"
                      />
                    </div>
                    <div className="flex items-center text-[10.5px] text-emerald-800 font-bold">
                      Saldo libre en Caja Chica tras este gasto:{' '}
                      {formatCLP(Math.max(0, Math.round(Number(newCashAmount || 0)) - parsedSecondaryShare))}
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-lg bg-white/90 border border-sky-200 px-3 py-2 text-[11px] text-sky-950">
                ✓ <b>Resumen de cuadratura combinada:</b> En <b>{request.folio}</b> se rendirán{' '}
                <b>{formatCLP(parsedPrimaryShare)}</b>{' '}
                {availableInThisReq === parsedPrimaryShare && deliveredInThisReq > 0
                  ? '(quedando cuadrado exacto con $0 sobrante)'
                  : ''}{' '}
                y los restantes <b>{formatCLP(parsedSecondaryShare)}</b> quedarán rendidos en{' '}
                <b>
                  {secondaryRequestId === '__NEW_CAJA_CHICA__'
                    ? newCashPurpose || 'la nueva Caja Chica'
                    : otherRequests.find((x) => x.id === secondaryRequestId)?.folio || 'el segundo fondo'}
                </b>
                . En la Nómina del mes se creará <b>un único gasto por {formatCLP(parsedReal)}</b> con su boleta adjunta.
              </div>
            </div>
          )}
        </div>
      )}

      {/* Explicación clara del impacto contable elegido */}
      <div className="rounded-lg bg-white border border-slate-200 px-3 py-2 text-[11px] text-slate-700">
        {fundSource === 'ordinario' && (
          <span>
            📌 <b>Gasto Común Ordinario:</b> Se registrará pagado y visado en la <b>Nómina de Respaldos</b> por{' '}
            <b>{formatCLP(parsedReal)}</b> y se incluirá en el prorrateo del Gasto Común del mes.
          </span>
        )}
        {fundSource === 'fondo_operaciones' && (
          <span>
            🛡️ <b>Fondo de Operaciones (Caja Operacional):</b> Se registrará pagado y con su respaldo en la{' '}
            <b>Nómina de Respaldos</b> y en el <b>Informe de Rendición</b> para transparencia ante los vecinos, pero{' '}
            <b>NO se cobrará en el Gasto Común del mes ni descontará del Fondo de Reserva</b>.
          </span>
        )}
        {fundSource === 'fondo_reserva' && (
          <span>
            🏛️ <b>Fondo de Reserva (Art. 14):</b> Se registrará con respaldo en la <b>Nómina</b> e{' '}
            <b>Informe de Rendición</b> con cargo al Fondo de Reserva acumulado, <b>sin cobrarse en el Gasto Común</b>.
          </span>
        )}
        {fundSource === 'historico_sin_duplicar' && (
          <span>
            🕓 <b>Reemplazo de cheque / Gasto de mes anterior:</b> Cuadra los <b>{formatCLP(parsedReal)}</b> en esta
            solicitud de fondos sin agregar un gasto nuevo a la nómina del mes actual.
          </span>
        )}
      </div>

      {/* DATOS DEL COMPROBANTE / BOLETA */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="sm:col-span-2">
          <label className="block font-bold text-slate-700 mb-1">Glosa / Concepto para la Nómina *</label>
          <input
            type="text"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-700 mb-1">Categoría</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
          >
            <option value="Servicios Básicos (Uso y Consumo)">Servicios Básicos (Uso y Consumo)</option>
            <option value="Aseo y Áreas Verdes">Aseo y Áreas Verdes</option>
            <option value="Mantención Periódica">Mantención Periódica</option>
            <option value="Administración y Seguros">Administración y Seguros</option>
            <option value="Reparaciones e Imprevistos">Reparaciones e Imprevistos</option>
          </select>
        </div>

        <div>
          <label className="block font-bold text-slate-700 mb-1">Proveedor / Emisor Boleta</label>
          <input
            type="text"
            placeholder="Ej: Notaría / Comercio / Prestador"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-700 mb-1">Tipo de Respaldo</label>
          <select
            value={documentType}
            onChange={(e) => setDocumentType(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
          >
            <option value="Boleta Electrónica">Boleta Electrónica</option>
            <option value="Factura Electrónica">Factura Electrónica</option>
            <option value="Boleta / Recibo Notaría">Boleta / Recibo Notaría</option>
            <option value="Recibo Firmado / Comprobante">Recibo Firmado / Comprobante</option>
            <option value="Boleta de Honorarios">Boleta de Honorarios</option>
            <option value="Comprobante Bancario">Comprobante Bancario</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block font-bold text-slate-700 mb-1">N.º Boleta / Folio</label>
            <input
              type="text"
              placeholder="Ej: 48192"
              value={documentNumber}
              onChange={(e) => setDocumentNumber(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Fecha Boleta</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
            />
          </div>
        </div>
      </div>

      {/* ADJUNTAR BOLETA / PDF / FOTO */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
        <div>
          <label className="block font-bold text-slate-700 mb-1">
            Respaldo Digital (Boleta PDF o Fotografía)
          </label>
          <label className="flex items-center justify-between px-3 py-2 rounded-lg border border-dashed border-[#0f3d2e]/40 bg-white hover:bg-emerald-50/50 cursor-pointer">
            <span className="font-bold text-[#0f3d2e] truncate">
              {fileName ? `✓ Adjunto: ${fileName}` : '📎 Subir boleta o comprobante (PDF / Imagen)'}
            </span>
            <input
              type="file"
              accept="application/pdf,image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const dataUrl = await readDataUrl(file);
                setReceiptUrl(dataUrl);
                setFileName(file.name);
              }}
            />
          </label>
        </div>
        <div>
          <label className="block font-bold text-slate-700 mb-1">RUT Proveedor / Nota breve (opcional)</label>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="RUT opcional"
              value={providerRut}
              onChange={(e) => setProviderRut(e.target.value)}
              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono"
            />
            <input
              type="text"
              placeholder="Observación opcional"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
        <button type="button" onClick={onCancel} className={secondary + ' !text-xs'}>
          Cancelar
        </button>
        <button type="submit" disabled={submitting || parsedReal <= 0 || !splitIsValid} className={primary + ' text-xs'}>
          {submitting
            ? 'Guardando…'
            : splitEnabled
              ? `✓ Rendir Boleta Compartida (${formatCLP(parsedPrimaryShare)} + ${formatCLP(parsedSecondaryShare)}) y Registrar ${formatCLP(parsedReal)} en Nómina`
              : sourcePendingExp
                ? `✓ Actualizar gasto en Nómina (${formatCLP(parsedReal)}) y Rendir`
                : fundSource === 'historico_sin_duplicar'
                  ? `✓ Cuadrar Partida (${formatCLP(parsedReal)}) sin duplicar en Nómina`
                  : `✓ Guardar Rendición (${formatCLP(parsedReal)}) y Registrar en Nómina`}
        </button>
      </div>
    </form>
  );
}

function ProcessRequest({
  r,
  allRequests = [],
  community,
  allocatedByExpense = {},
  onSave,
  onChangeTargetPeriod,
  onMoveItemToPeriod,
  onNewExpense,
  onRenderItemWithReceipt,
  onUnlinkRenderedItem,
  onDownload,
  onViewReceipt,
}) {
  const [decision, setDecision] = useState('aprobada');
  const [activeItemFormIdx, setActiveItemFormIdx] = useState(null); // number | 'extra' | null
  const [selectedExpense, setSelectedExpense] = useState('');
  const [selectedItemIdx, setSelectedItemIdx] = useState('0');
  const [partialLinkAmount, setPartialLinkAmount] = useState('');

  // Estados para traspasar o solicitar un excedente de gasto (ej. +$25.000 sobre el cheque ya emitido) a otro fondo / Caja Chica
  const otherFundsForExcess = useMemo(
    () => (allRequests || []).filter((x) => x.id !== r.id && x.stage !== 'rechazada'),
    [allRequests, r.id]
  );
  const [excessTargetChoice, setExcessTargetChoice] = useState(
    () =>
      otherFundsForExcess.find((x) => x.stage === 'por rendir')?.id ||
      otherFundsForExcess[0]?.id ||
      '__NEW_PETTY_CASH__'
  );
  const [excessReason, setExcessReason] = useState(() => {
    const overItems = (r.expenses || []).filter(
      (e) => !e.isExcessTransferOut && Number(e.requestedAmount || 0) > 0 && Number(e.amount) > Number(e.requestedAmount)
    );
    if (overItems.length > 0) {
      return `Mayor valor en ${overItems.map((e) => e.description || e.concept).join(', ')}`;
    }
    return `Diferencia de boletas rendidas sobre ${r.delivery?.method || 'cheque'} N.º ${r.delivery?.reference || r.folio}`;
  });
  const [excessFundSource, setExcessFundSource] = useState(() => {
    const overItem = (r.expenses || []).find(
      (e) => !e.isExcessTransferOut && Number(e.requestedAmount || 0) > 0 && Number(e.amount) > Number(e.requestedAmount)
    );
    return normalizeFundSource(overItem?.fundSource || r.expenses?.[r.expenses.length - 1]?.fundSource || 'fondo_operaciones');
  });
  const [closeAfterExcessTransfer, setCloseAfterExcessTransfer] = useState(true);
  const [newExcessCashPurpose, setNewExcessCashPurpose] = useState('Fondo de Caja Chica Operacional');
  const [newExcessCashAmount, setNewExcessCashAmount] = useState('100000');
  const [newExcessCashMethod, setNewExcessCashMethod] = useState('Transferencia');
  const [newExcessCashRef, setNewExcessCashRef] = useState('');

  const remainingForPoolExp = (e) =>
    Math.max(0, Math.round(Number(e.amount || 0)) - Math.round(Number(allocatedByExpense[cleanId(e.id)] || 0)));

  const currentExpenses = (community.expenses || []).filter(
    (e) => Number(e.amount) > 0 && remainingForPoolExp(e) > 0
  );
  const historicalExpenses = (community.historicalExpenses || []).filter(
    (e) => Number(e.amount) > 0 && remainingForPoolExp(e) > 0
  );

  const delivered = Number(r.delivery?.amount || 0);
  const spent = renderedTotal(r);
  const netBalance = delivered - spent; // >0 sobró dinero; <0 se gastó más; ===0 cuadrado exacto
  const splitReq = requestedByFund(r);
  const splitRend = renderedByFund(r);

  const submit = (action) => (e) => {
    e.preventDefault();
    onSave(action, Object.fromEntries(new FormData(e.currentTarget)));
  };

  return (
    <div className="space-y-4">
      {/* CABECERA Y CUADRATURA EN TIEMPO REAL */}
      <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-[#F5F4EF] p-4 border border-emerald-200 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest bg-[#0f3d2e] text-[#D4B895] px-2.5 py-0.5 rounded-full">
              {r.folio} · Estado: {r.stage}
            </span>
            <h3 className="text-base font-black text-slate-900 mt-1">{r.detail.purpose}</h3>
            <p className="text-xs text-slate-600">
              Responsable: <b>{r.detail.responsible}</b> · Fecha solicitud: <b>{r.detail.date}</b>
              {r.delivery && (
                <>
                  {' '}
                  · Entrega: <b>{r.delivery.method} N.º {r.delivery.reference}</b> ({r.delivery.bank})
                </>
              )}
            </p>
          </div>
          {r.signed && (
            <button
              type="button"
              className="underline text-xs font-bold text-[#0f3d2e] cursor-pointer"
              onClick={onDownload}
            >
              Descargar PDF firmado adjunto
            </button>
          )}
        </div>

        {r.delivery ? (
          <>
          {/* SELECTOR DE MES / PERÍODO CONTABLE DONDE SE RINDE E IMPUTA ESTE FONDO */}
          {(() => {
            const activeKey = getActivePeriodKey(community);
            const currentReqPeriod = r.detail?.targetPeriod || activeKey;
            const reqPeriodOptions = buildAccountingPeriodOptions(community, currentReqPeriod);
            const isFutureOrOther = currentReqPeriod !== activeKey;
            return (
              <div
                className={`rounded-xl p-3 border flex flex-col md:flex-row md:items-center justify-between gap-2.5 text-xs ${
                  isFutureOrOther
                    ? 'bg-indigo-50/90 border-indigo-300 text-indigo-950'
                    : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                <div>
                  <span className="font-black text-xs block text-[#0f3d2e]">
                    📅 Mes / Período donde se rinde e imputa este fondo ({r.folio}):
                  </span>
                  <span className="text-[11px] text-slate-600">
                    {isFutureOrOther ? (
                      <>
                        Los gastos rendidos aquí quedan programados para{' '}
                        <b className="text-indigo-900">{formatAccountingPeriodLabel(currentReqPeriod)}</b>: NO entran al
                        cobro de {formatAccountingPeriodLabel(activeKey)} y aparecerán automáticamente al abrir{' '}
                        {formatAccountingPeriodLabel(currentReqPeriod)}.
                      </>
                    ) : (
                      <>
                        Actualmente se imputa al mes en curso (<b>{formatAccountingPeriodLabel(activeKey)}</b>). Si
                        quieres rendirlo para <b>Enero</b> u otro mes, cámbialo aquí:
                      </>
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={currentReqPeriod}
                    onChange={(e) => onChangeTargetPeriod && onChangeTargetPeriod(r, e.target.value)}
                    className={`px-3 py-1.5 rounded-lg border-2 text-xs font-bold cursor-pointer ${
                      isFutureOrOther
                        ? 'bg-white border-indigo-400 text-indigo-950'
                        : 'bg-slate-50 border-slate-300 text-[#0f3d2e]'
                    }`}
                  >
                    {reqPeriodOptions.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <div className="rounded-xl bg-white border border-slate-200 p-3">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">1. Fondo Entregado</span>
              <strong className="text-base font-black text-slate-900">{formatCLP(delivered)}</strong>
              <span className="text-[10px] text-slate-500 block">Solicitado original: {formatCLP(requestedTotal(r))}</span>
            </div>

            <div className="rounded-xl bg-white border border-emerald-300 p-3">
              <span className="text-[10px] font-bold uppercase text-emerald-800 block">2. Total Real Rendido</span>
              <strong className="text-base font-black text-[#0f3d2e]">{formatCLP(spent)}</strong>
              <span className="text-[10px] text-slate-600 block">{r.expenses.length} comprobante(s) respaldado(s)</span>
            </div>

            <div
              className={`rounded-xl p-3 border ${
                netBalance === 0
                  ? 'bg-[#0f3d2e] text-white border-[#0f3d2e]'
                  : netBalance > 0
                    ? 'bg-amber-50 text-amber-950 border-amber-300'
                    : 'bg-sky-50 text-sky-950 border-sky-300'
              }`}
            >
              <span
                className={`text-[10px] font-bold uppercase block ${
                  netBalance === 0 ? 'text-[#D4B895]' : ''
                }`}
              >
                3. Cuadratura (Entregado vs Boletas)
              </span>
              <strong className="text-base font-black block">
                {netBalance === 0
                  ? '✓ $0 (100% Cuadrado)'
                  : netBalance > 0
                    ? `Sobrante: ${formatCLP(netBalance)}`
                    : `Mayor gasto: +${formatCLP(Math.abs(netBalance))}`}
              </strong>
              <span className={`text-[10px] block ${netBalance === 0 ? 'text-white/80' : 'opacity-80'}`}>
                {netBalance === 0
                  ? 'Listo para cerrar o imprimir acta'
                  : netBalance > 0
                    ? 'Por rendir o reintegrar a la comunidad'
                    : 'Exceso respaldado por reembolsar o compensar'}
              </span>
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-3">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">4. Destino en Nómina</span>
              <div className="text-[11px] space-y-0.5 mt-0.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">Gasto Común:</span>
                  <b className="text-[#0f3d2e]">{formatCLP(splitRend.ordinary)}</b>
                </div>
                <div className="flex justify-between">
                  <span className="text-sky-800">Fondo Operaciones:</span>
                  <b className="text-sky-900">{formatCLP(splitRend.operational)}</b>
                </div>
                <div className="flex justify-between">
                  <span className="text-amber-800">Fondo Reserva:</span>
                  <b className="text-amber-900">{formatCLP(splitRend.reserve)}</b>
                </div>
              </div>
            </div>
          </div>
          </>
        ) : (
          <p className="text-xs text-slate-700">
            Total solicitado: <b>{formatCLP(requestedTotal(r))}</b> (Gasto Común: {formatCLP(splitReq.ordinary)}
            {splitReq.operational > 0 ? ` · Fondo Operaciones: ${formatCLP(splitReq.operational)}` : ''}
            {splitReq.reserve > 0 ? ` · Fondo Reserva: ${formatCLP(splitReq.reserve)}` : ''})
            {r.decision ? ` · Autorizado por Comité: ${formatCLP(r.decision.amount)}` : ''}
          </p>
        )}
      </div>

      {/* PASO A: RESOLUCIÓN DEL COMITÉ */}
      {r.stage === 'solicitada' && (
        <form onSubmit={submit('decide')} className="space-y-3 rounded-xl border border-slate-200 p-4">
          <h3 className="font-bold text-[#0f3d2e]">Paso 1 · Registrar resolución del Comité</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Resolución">
              <select
                className={control}
                name="decision"
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
              >
                <option value="aprobada">Aprobada según solicitud ({formatCLP(requestedTotal(r))})</option>
                <option value="modificada">Aprobada con modificaciones</option>
                <option value="rechazada">Rechazada</option>
              </select>
            </Field>
            <Field
              label="Fecha de resolución"
              type="date"
              min={r.detail.date}
              defaultValue={r.detail.proposedDate || today()}
              name="date"
            />
          </div>
          <Field
            label="Integrantes que autorizaron o referencia"
            name="members"
            defaultValue="Autorización conjunta Comité de Administración"
          />
          {decision === 'modificada' && (
            <Field
              label="Monto autorizado CLP"
              type="number"
              min="1"
              name="amount"
              defaultValue={r.detail.proposedAmount || requestedTotal(r)}
            />
          )}
          <Field
            label="Observaciones del comité"
            name="note"
            required={decision === 'modificada'}
            defaultValue={r.detail.proposedNote || ''}
          />
          <Field
            label="Solicitud firmada escaneada (PDF opcional, hasta 5 MB)"
            type="file"
            name="pdf"
            required={false}
            accept="application/pdf"
          />
          <button className={primary}>Guardar resolución del Comité</button>
        </form>
      )}

      {/* PASO B: ENTREGA DE FONDOS */}
      {r.stage === 'autorizada' && (
        <form onSubmit={submit('deliver')} className="space-y-3 rounded-xl border border-slate-200 p-4">
          <h3 className="font-bold text-[#0f3d2e]">Paso 2 · Registrar entrega de fondos (cheque o transferencia)</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Medio">
              <select className={control} name="method">
                <option value="Cheque">Cheque</option>
                <option value="Transferencia">Transferencia</option>
                <option value="Efectivo / Caja Chica">Efectivo / Caja Chica</option>
              </select>
            </Field>
            <Field label="Banco" name="bank" defaultValue={community.bankInfo?.bank || 'Banco Santander'} />
            <Field
              label="Número de cheque(s) u operación"
              name="reference"
              placeholder="Ej: 497, 498, 499"
              defaultValue={r.detail.proposedCheque || ''}
            />
            <Field
              label="Fecha de entrega"
              type="date"
              name="date"
              defaultValue={r.detail.proposedDate || today()}
            />
            <Field
              label="Monto entregado CLP"
              name="amount"
              type="number"
              min="1"
              defaultValue={r.decision?.amount || requestedTotal(r)}
            />
          </div>
          <button className={primary}>Registrar entrega y abrir Mesa de Rendición</button>
        </form>
      )}

      {/* PASO C: MESA DE RENDICIÓN Y CUADRATURA POR PARTIDA (CON VARIACIÓN DE MONTO Y FONDO) */}
      {r.stage === 'por rendir' && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-black text-base text-[#0f3d2e]">
                Mesa de Rendición y Cuadratura por Partida
              </h3>
              <p className="text-xs text-slate-600">
                Haz clic en <b>«Rendir con Boleta / Ajustar Monto y Fondo»</b> en cada partida para ingresar el valor real de la boleta (aunque sea menor o mayor al solicitado), subir el respaldo y enviarlo a <b>Gasto Común</b>, <b>Fondo de Operaciones</b> o <b>Fondo de Reserva</b>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveItemFormIdx(activeItemFormIdx === 'extra' ? null : 'extra')}
              className={secondary + ' !text-xs inline-flex items-center gap-1'}
            >
              <PlusCircle className="w-3.5 h-3.5 text-[#0f3d2e]" />
              <span>+ Rendir boleta adicional</span>
            </button>
          </div>

          {activeItemFormIdx === 'extra' && (
            <ItemRenditionForm
              request={r}
              allRequests={allRequests}
              community={community}
              item={null}
              itemIndex={undefined}
              sourcePendingExp={null}
              onCancel={() => setActiveItemFormIdx(null)}
              onConfirm={async (payload) => {
                await onRenderItemWithReceipt(r, payload);
                setActiveItemFormIdx(null);
              }}
            />
          )}

          <div className="divide-y divide-slate-200 bg-white rounded-xl border border-slate-200 px-3.5">
            {(r.detail.items || []).map((item, idx) => {
              const linkedForItem = (r.expenses || []).filter((e) =>
                e.itemIndex !== undefined ? e.itemIndex === idx : e.concept === item.concept
              );
              const linkedSum = linkedForItem.reduce((s, e) => s + Number(e.amount || 0), 0);
              const isRendered = linkedForItem.length > 0;
              const diff = linkedSum - Number(item.amount || 0);
              const splitInfoEntry = linkedForItem.find((e) => Number(e.fullReceiptAmount || 0) > Number(e.amount || 0));
              const sourcePendingExp = item.sourceExpenseId
                ? (community.expenses || []).find(
                    (e) => e.id === item.sourceExpenseId && remainingForPoolExp(e) > 0
                  )
                : null;
              const isOpen = activeItemFormIdx === idx;

              return (
                <div key={idx} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-black text-slate-500">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <strong className="text-slate-900">{item.concept}</strong>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${fundBadgeClass(item.fundSource)}`}>
                          Previsto: {fundSourceLabel(item.fundSource)}
                        </span>
                      </div>

                      <div className="text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span>
                          Solicitado: <b>{formatCLP(item.amount)}</b>
                        </span>
                        {isRendered ? (
                          <>
                            <span>
                              · Rendido en {r.folio}: <b className="text-[#0f3d2e]">{formatCLP(linkedSum)}</b>
                            </span>
                            {splitInfoEntry ? (
                              <span className="font-bold text-sky-800 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded">
                                Boleta total {formatCLP(splitInfoEntry.fullReceiptAmount)} (+
                                {formatCLP(
                                  splitInfoEntry.splitOtherAmount ||
                                    splitInfoEntry.fullReceiptAmount - splitInfoEntry.amount
                                )}{' '}
                                en {splitInfoEntry.splitWithFolio || 'otro fondo'})
                              </span>
                            ) : (
                              <span
                                className={`font-bold ${
                                  diff === 0
                                    ? 'text-emerald-700'
                                    : diff < 0
                                      ? 'text-emerald-800'
                                      : 'text-amber-800'
                                }`}
                              >
                                ({diff === 0
                                  ? 'Monto exacto'
                                  : diff < 0
                                    ? `−${formatCLP(Math.abs(diff))} menor a lo solicitado`
                                    : `+${formatCLP(diff)} mayor a lo solicitado`})
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-amber-800 font-semibold">· Pendiente de rendir</span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {isRendered && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Rendida ({fundSourceLabel(linkedForItem[0]?.fundSource)})
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveItemFormIdx(isOpen ? null : idx)}
                        className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer inline-flex items-center gap-1.5 ${
                          isOpen
                            ? 'bg-slate-200 text-slate-800'
                            : isRendered
                              ? 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-300'
                              : 'bg-[#0f3d2e] hover:bg-[#16523e] text-white shadow-2xs'
                        }`}
                      >
                        <FileCheck className="w-3.5 h-3.5" />
                        <span>
                          {isOpen
                            ? 'Cerrar formulario'
                            : isRendered
                              ? '+ Agregar otra boleta a esta partida'
                              : 'Rendir con Boleta / Ajustar Monto y Fondo'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <ItemRenditionForm
                      request={r}
                      allRequests={allRequests}
                      community={community}
                      item={item}
                      itemIndex={idx}
                      sourcePendingExp={sourcePendingExp}
                      onCancel={() => setActiveItemFormIdx(null)}
                      onConfirm={async (payload) => {
                        await onRenderItemWithReceipt(r, payload);
                        setActiveItemFormIdx(null);
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* LISTADO DE COMPROBANTES YA RENDIDOS EN ESTA SOLICITUD */}
      {r.expenses.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-black uppercase tracking-wider text-[#0f3d2e]">
            Comprobantes rendidos y cuadrados en {r.folio} ({r.expenses.length})
          </h4>
          <ul className="divide-y rounded-xl border border-slate-200 px-4 bg-white">
            {r.expenses.map((e) => {
              if (e.isExcessTransferOut) {
                return (
                  <li key={e.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs bg-sky-50/60 -mx-4 px-4">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-sky-200 text-sky-950 text-[10px] font-black">
                          ⇄ EXCEDENTE TRASPASADO A {e.splitWithFolio}
                        </span>
                        <b className="text-sky-950">{e.description || e.concept}</b>
                      </div>
                      <div className="text-sky-900">
                        {e.notes} · Descontado de este cheque:{' '}
                        <b className="font-mono text-sm">−{formatCLP(Math.abs(Number(e.amount || 0)))}</b>
                      </div>
                    </div>
                    {r.stage === 'por rendir' && (
                      <button
                        type="button"
                        className="px-2.5 py-1 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 font-bold cursor-pointer"
                        onClick={() => onUnlinkRenderedItem(r, e)}
                      >
                        Revertir traspaso
                      </button>
                    )}
                  </li>
                );
              }
              const reqAmt = Number(e.requestedAmount || 0);
              const diff = reqAmt > 0 ? Number(e.amount || 0) - reqAmt : 0;
              return (
                <li key={e.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <b className="text-slate-900">{e.description || e.concept}</b>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${fundBadgeClass(e.fundSource)}`}>
                        {fundSourceLabel(e.fundSource)}
                      </span>
                      {e.periodOrigin && e.periodOrigin !== 'activo' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-900 border border-indigo-200">
                          📅 Período {e.targetPeriodLabel || formatAccountingPeriodLabel(e.targetPeriod || e.periodOrigin) || e.periodOrigin}
                        </span>
                      )}
                    </div>
                    <div className="text-slate-600">
                      {e.provider} · {e.documentType || 'Doc.'} <b>{e.documentNumber || 'S/N'}</b> · Fecha: {e.date} ·{' '}
                      Rendido aquí: <b className="text-[#0f3d2e] text-sm">{formatCLP(e.amount)}</b>
                      {Number(e.fullReceiptAmount || 0) > Number(e.amount || 0) ? (
                        <span className="ml-1.5 font-bold text-sky-800">
                          (Boleta total {formatCLP(e.fullReceiptAmount)} · +{formatCLP(e.splitOtherAmount || e.fullReceiptAmount - e.amount)} en {e.splitWithFolio || 'otro fondo'})
                        </span>
                      ) : (
                        reqAmt > 0 &&
                        diff !== 0 && (
                          <span className={`ml-1.5 font-bold ${diff < 0 ? 'text-emerald-700' : 'text-amber-800'}`}>
                            (Solicitado {formatCLP(reqAmt)} · {diff > 0 ? '+' : '−'}{formatCLP(Math.abs(diff))})
                          </span>
                        )
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!e.directOnly && e.fundSource !== 'historico_sin_duplicar' && onMoveItemToPeriod && (() => {
                      const activeKey = getActivePeriodKey(community);
                      const curItemPeriod =
                        /^\d{4}-\d{2}$/.test(String(e.targetPeriod || e.periodOrigin || ''))
                          ? String(e.targetPeriod || e.periodOrigin)
                          : activeKey;
                      const rowPeriodOpts = buildAccountingPeriodOptions(community, curItemPeriod);
                      return (
                        <select
                          value={curItemPeriod}
                          onChange={(ev) => onMoveItemToPeriod(e, ev.target.value)}
                          aria-label="Mes en que se rinde este concepto"
                          title="Elegir el mes en que se rinde e imputa este concepto individual (sin mover los demás ítems de la solicitud)"
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            curItemPeriod !== activeKey
                              ? 'bg-indigo-50 border-indigo-400 text-indigo-950'
                              : 'bg-slate-50 border-slate-300 text-[#0f3d2e] hover:border-[#0f3d2e]'
                          }`}
                        >
                          {rowPeriodOpts.map((opt) => (
                            <option key={opt.key} value={opt.key}>
                              📅 {formatAccountingPeriodLabel(opt.key)}
                              {opt.isCurrent ? ' (Este mes)' : opt.isFuture ? ' (Precargar)' : ' (Histórico)'}
                            </option>
                          ))}
                        </select>
                      );
                    })()}
                    {e.receipt?.url && (
                      <button
                        type="button"
                        className="px-2.5 py-1 rounded-lg bg-[#F5F4EF] hover:bg-[#D4B895]/30 text-[#0f3d2e] border border-[#D4B895] font-bold inline-flex items-center gap-1 cursor-pointer"
                        onClick={() => onViewReceipt(e)}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Ver Boleta</span>
                      </button>
                    )}
                    {r.stage === 'por rendir' && (
                      <button
                        type="button"
                        className="px-2.5 py-1 rounded-lg border border-red-200 hover:bg-red-50 text-red-700 font-bold cursor-pointer"
                        onClick={() => onUnlinkRenderedItem(r, e)}
                      >
                        Quitar / Corregir
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* VINCULAR CON UN GASTO YA CARGADO PREVIAMENTE EN LA NÓMINA O EN EL HISTÓRICO */}
      {r.stage === 'por rendir' && (currentExpenses.length > 0 || historicalExpenses.length > 0) && (
        <details className="rounded-xl border border-slate-200 bg-white p-4">
          <summary className="font-bold text-sm text-[#0f3d2e] cursor-pointer flex items-center gap-1.5">
            <Link2 className="w-4 h-4" />
            <span>¿El gasto o boleta ya lo habías registrado antes en Nómina o Histórico? Vincúlalo aquí</span>
          </summary>
          <form
            className="space-y-3 mt-3 pt-3 border-t border-slate-100"
            onSubmit={(e) => {
              e.preventDefault();
              if (!selectedExpense) return;
              const idxNum = Number(selectedItemIdx);
              const item = r.detail.items?.[idxNum];
              onSave('link', {
                expenseId: selectedExpense,
                itemIndex: Number.isFinite(idxNum) ? idxNum : undefined,
                concept: item?.concept || 'Gasto vinculado',
                requestedAmount: item?.amount || 0,
                requestedFundSource: item?.fundSource || 'ordinario',
                ...(Number(partialLinkAmount) > 0 ? { coveredAmount: Math.round(Number(partialLinkAmount)) } : {}),
              });
              setSelectedExpense('');
              setPartialLinkAmount('');
            }}
          >
            <div className="grid sm:grid-cols-3 gap-3">
              <Field label="Gasto existente en Nómina actual o Histórico">
                <select
                  className={control}
                  required
                  value={selectedExpense}
                  onChange={(e) => setSelectedExpense(e.target.value)}
                >
                  <option value="">Seleccionar gasto existente…</option>
                  {currentExpenses.length > 0 && (
                    <optgroup label="📌 Gastos en Nómina del Mes Actual">
                      {currentExpenses.map((e) => {
                        const rem = remainingForPoolExp(e);
                        const isPart = rem < Math.round(Number(e.amount || 0));
                        return (
                          <option key={e.id} value={e.id}>
                            {e.date} · {e.provider || 'Comunidad'} · {e.description} ·{' '}
                            {isPart
                              ? `Saldo por imputar ${formatCLP(rem)} (de ${formatCLP(e.amount)})`
                              : formatCLP(e.amount)}{' '}
                            [{fundSourceLabel(e.fundSource)}]
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                  {historicalExpenses.length > 0 && (
                    <optgroup label="🕓 Histórico / Meses Anteriores">
                      {historicalExpenses.map((e) => {
                        const rem = remainingForPoolExp(e);
                        const isPart = rem < Math.round(Number(e.amount || 0));
                        return (
                          <option key={e.id} value={e.id}>
                            [{e.periodLabel || e.period || 'Histórico'}] {e.provider || 'Proveedor'} · {e.description} ·{' '}
                            {isPart ? `Saldo ${formatCLP(rem)} (de ${formatCLP(e.amount)})` : formatCLP(e.amount)}
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                </select>
              </Field>

              <Field label="Partida de esta solicitud que cubre">
                <select
                  className={control}
                  value={selectedItemIdx}
                  onChange={(e) => setSelectedItemIdx(e.target.value)}
                >
                  {r.detail.items.map((i, n) => (
                    <option key={n} value={String(n)}>
                      {String(n + 1).padStart(2, '0')} · {i.concept} (Solicitado {formatCLP(i.amount)})
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label="Monto que cubre este fondo (opcional)"
                hint={
                  netBalance > 0
                    ? `Vacío = 100%. Para cuadrar saldo escribe ${netBalance}.`
                    : 'Déjalo vacío para imputar el 100% del gasto.'
                }
              >
                <input
                  type="number"
                  min="1"
                  className={control}
                  required={false}
                  value={partialLinkAmount}
                  onChange={(e) => setPartialLinkAmount(e.target.value)}
                  placeholder="100% del comprobante"
                />
              </Field>
            </div>

            <div className="flex flex-wrap gap-2">
              <button className={primary + ' text-xs'} disabled={!selectedExpense}>
                Vincular gasto existente a la partida
              </button>
              <button type="button" onClick={() => onNewExpense(r)} className={secondary + ' !text-xs'}>
                + Abrir formulario general de Nómina
              </button>
            </div>
          </form>
        </details>
      )}

      {/* CIERRE DE LA RENDICIÓN Y CUADRATURA DE SALDOS (EXACTO, SOBRANTE O EXCEDENTE CARGADO A OTRO FONDO) */}
      {r.stage === 'por rendir' && r.expenses.length > 0 && (
        <div className="border-2 border-[#0f3d2e]/30 rounded-2xl bg-emerald-50/40 p-4 space-y-3.5">
          <h3 className="font-black text-sm text-[#0f3d2e]">
            Cerrar y Cuadrar Rendición de {r.folio}
          </h3>

          {/* BLOQUE ESPECIAL CUANDO HAY EXCEDENTE DE GASTO SOBRE EL CHEQUE YA EMITIDO (ej. +$25.000) */}
          {netBalance < 0 && (() => {
            const excessAmt = Math.abs(netBalance);
            return (
              <div className="rounded-xl border-2 border-sky-400 bg-sky-50/90 p-3.5 space-y-3 text-xs">
                <div>
                  <span className="inline-block px-2 py-0.5 rounded bg-sky-800 text-white text-[10px] font-black uppercase tracking-wider">
                    ⇄ Excedente de gasto: +{formatCLP(excessAmt)} sobre {r.delivery?.method || 'cheque'} ya emitido
                  </span>
                  <p className="text-slate-700 mt-1">
                    El {r.delivery?.method || 'cheque'} N.º <b>{r.delivery?.reference || r.folio}</b> fue emitido por{' '}
                    <b>{formatCLP(delivered)}</b> y los comprobantes rendidos suman <b>{formatCLP(spent)}</b>. Como el
                    monto del cheque no se puede variar, carga estos <b>{formatCLP(excessAmt)}</b> a tu <b>Caja Chica</b>{' '}
                    u otro fondo (o genera una solicitud por el excedente) para dejar <b>{r.folio}</b> 100% cuadrado en{' '}
                    <b>$0</b> sin duplicar gastos en Nómina:
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">
                      1. ¿Dónde cargar los {formatCLP(excessAmt)} de excedente?
                    </label>
                    <select
                      value={excessTargetChoice}
                      onChange={(e) => setExcessTargetChoice(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-sky-300 bg-white font-bold text-slate-800"
                    >
                      {otherFundsForExcess.map((of) => {
                        const ofDeliv = Number(of.delivery?.amount || 0) || requestedTotal(of);
                        const ofSpent = renderedTotal(of);
                        const ofAvail = ofDeliv - ofSpent;
                        return (
                          <option key={of.id} value={of.id}>
                            Cargar a {of.folio} · {of.detail?.purpose} (Disp: {formatCLP(ofAvail)})
                          </option>
                        );
                      })}
                      <option value="__REQUEST_NEW_AUTH__">
                        📄 Solicitar nuevo Fondo al Comité por este excedente ({formatCLP(excessAmt)})
                      </option>
                      <option value="__NEW_PETTY_CASH__">
                        + Crear aquí un Fondo de Caja Chica ya entregado y cargarle {formatCLP(excessAmt)}
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 mb-1">
                      2. Concepto / motivo del excedente
                    </label>
                    <input
                      type="text"
                      value={excessReason}
                      onChange={(e) => setExcessReason(e.target.value)}
                      placeholder="Ej: Mayor valor en boleta rendida"
                      className="w-full px-2.5 py-2 rounded-lg border border-sky-300 bg-white font-semibold text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 mb-1">
                      3. Clasificación contable del excedente
                    </label>
                    <select
                      value={excessFundSource}
                      onChange={(e) => setExcessFundSource(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-sky-300 bg-white font-bold text-slate-800"
                    >
                      <option value="ordinario">Gasto Común Ordinario</option>
                      <option value="fondo_operaciones">Fondo de Operaciones</option>
                      <option value="fondo_reserva">Fondo de Reserva</option>
                    </select>
                  </div>
                </div>

                {excessTargetChoice === '__NEW_PETTY_CASH__' && (
                  <div className="p-3 rounded-xl bg-white border border-sky-300 grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <div className="sm:col-span-2">
                      <label className="block text-[10.5px] font-bold text-slate-700 mb-0.5">
                        Nombre del Fondo de Caja Chica
                      </label>
                      <input
                        type="text"
                        value={newExcessCashPurpose}
                        onChange={(e) => setNewExcessCashPurpose(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-700 mb-0.5">
                        Monto total Caja Chica ($)
                      </label>
                      <input
                        type="number"
                        min={excessAmt}
                        value={newExcessCashAmount}
                        onChange={(e) => setNewExcessCashAmount(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono font-black"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-700 mb-0.5">
                        Medio / N.º operación
                      </label>
                      <div className="flex gap-1">
                        <select
                          value={newExcessCashMethod}
                          onChange={(e) => setNewExcessCashMethod(e.target.value)}
                          className="px-1.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                        >
                          <option value="Transferencia">TEF</option>
                          <option value="Cheque">Cheque</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Ref."
                          value={newExcessCashRef}
                          onChange={(e) => setNewExcessCashRef(e.target.value)}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-slate-800">
                    <input
                      type="checkbox"
                      checked={closeAfterExcessTransfer}
                      onChange={(e) => setCloseAfterExcessTransfer(e.target.checked)}
                      className="w-4 h-4 rounded text-[#0f3d2e]"
                    />
                    <span>Cerrar inmediatamente la rendición de {r.folio} al quedar cuadrada en $0</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      const targetMode =
                        excessTargetChoice === '__REQUEST_NEW_AUTH__'
                          ? 'request_new_authorization'
                          : excessTargetChoice === '__NEW_PETTY_CASH__'
                            ? 'new_petty_cash'
                            : 'existing_fund';
                      onSave('transfer_excess', {
                        transferAmount: excessAmt,
                        targetMode,
                        targetRequestId: targetMode === 'existing_fund' ? excessTargetChoice : '',
                        reasonNote: excessReason,
                        fundSource: excessFundSource,
                        date: today(),
                        closeImmediately: closeAfterExcessTransfer,
                        ...(targetMode === 'new_petty_cash'
                          ? {
                              newFund: {
                                purpose: newExcessCashPurpose || 'Fondo de Caja Chica Operacional',
                                amount: Math.max(excessAmt, Math.round(Number(newExcessCashAmount || excessAmt))),
                                method: newExcessCashMethod,
                                bank: community?.bankInfo?.bank || 'Banco Santander',
                                reference: newExcessCashRef,
                                date: today(),
                              },
                            }
                          : {}),
                      });
                    }}
                    className="px-4 py-2 rounded-xl bg-[#0f3d2e] hover:bg-[#16523e] text-white font-black text-xs shadow-xs cursor-pointer"
                  >
                    {excessTargetChoice === '__REQUEST_NEW_AUTH__'
                      ? `📄 Generar Solicitud por ${formatCLP(excessAmt)} y Cuadrar ${r.folio}`
                      : `⇄ Cargar Excedente (${formatCLP(excessAmt)}) al Fondo y ${closeAfterExcessTransfer ? `Cerrar ${r.folio}` : `Cuadrar ${r.folio}`}`}
                  </button>
                </div>
              </div>
            );
          })()}

          <form onSubmit={submit('close')} className="space-y-3">
            {netBalance < 0 ? (
              <details className="rounded-xl bg-white/80 border border-slate-200 p-3 text-xs">
                <summary className="font-bold text-slate-700 cursor-pointer">
                  O bien: cerrar registrando reembolso bancario directo sin usar Caja Chica ni otra solicitud
                </summary>
                <div className="space-y-3 pt-3 mt-2 border-t border-slate-100">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <Field label="Fecha de cierre de rendición" type="date" name="date" defaultValue={today()} />
                    <Field
                      label="Constancia / Referencia en cartola o acta"
                      name="statement"
                      defaultValue={`Rendición con mayor gasto respaldado por ${formatCLP(Math.abs(netBalance))}`}
                    />
                  </div>
                  <div className="grid sm:grid-cols-3 gap-3 p-3 rounded-xl bg-sky-50 border border-sky-200">
                    <Field
                      label={`Monto reembolsado al responsable (Diferencia ${formatCLP(Math.abs(netBalance))})`}
                      type="number"
                      name="reimbursed"
                      min="0"
                      defaultValue={0}
                    />
                    <Field
                      label="N.º operación de reembolso (opcional)"
                      name="reimburseRef"
                      required={false}
                      placeholder="Si ya se reembolsó"
                    />
                    <Field
                      label="Tratamiento de la diferencia"
                      name="balanceDisposition"
                      required={false}
                      defaultValue="Pendiente de reembolso o compensación con próximo giro"
                    />
                  </div>
                  <button className={secondary + ' !text-xs'}>
                    Cerrar con reembolso directo
                  </button>
                </div>
              </details>
            ) : (
              <>
                <div className="grid sm:grid-cols-2 gap-3">
                  <Field
                    label="Fecha de cierre de rendición"
                    type="date"
                    name="date"
                    defaultValue={today()}
                  />
                  <Field
                    label="Constancia / Referencia en cartola o acta"
                    name="statement"
                    defaultValue={
                      netBalance === 0
                        ? `Rendición cuadrada al 100% con respaldos (${r.delivery?.method} ${r.delivery?.reference})`
                        : `Rendición con saldo a favor de la comunidad por ${formatCLP(netBalance)}`
                    }
                  />
                </div>

                {netBalance > 0 && (
                  <div className="grid sm:grid-cols-3 gap-3 p-3 rounded-xl bg-amber-50 border border-amber-200">
                    <Field
                      label={`Monto reintegrado al banco (Sobrante ${formatCLP(netBalance)})`}
                      type="number"
                      name="returned"
                      min="0"
                      max={netBalance}
                      defaultValue={netBalance}
                    />
                    <Field
                      label="N.º transferencia / depósito reintegro"
                      name="returnRef"
                      required={false}
                      placeholder="Opcional si queda en caja chica"
                    />
                    <Field
                      label="Destino si no se depositó aún"
                      name="balanceDisposition"
                      required={false}
                      placeholder="Ej: Queda en caja chica a rendir"
                    />
                  </div>
                )}

                <button className={primary}>
                  ✓ Confirmar Cuadratura y Cerrar Rendición
                </button>
              </>
            )}
          </form>
        </div>
      )}

      {r.stage === 'rendida' && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-[#0f3d2e]">
            ✓ Esta solicitud se encuentra cerrada y cuadrada ({r.settlement?.date}). Puedes imprimir su Acta de Rendición en PDF arriba o reabrirla si necesitas corregir alguna boleta.
          </span>
          <button
            type="button"
            onClick={() => onSave('reopen', {})}
            className={secondary + ' !text-xs inline-flex items-center gap-1'}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reabrir rendición para editar</span>
          </button>
        </div>
      )}
    </div>
  );
}

export default function FundRequestsPanel({
  community,
  company,
  onNewExpense,
  onUpdateCommunity,
  autoCreateFromPending = false,
  onConsumedAutoCreate,
}) {
  const { setActiveReceipt, moveExpenseToPeriod } = useCommunity();
  const [rows, setRows] = useState([]);
  const [active, setActive] = useState('');
  const [creating, setCreating] = useState(Boolean(autoCreateFromPending));
  const [seedPendingMode, setSeedPendingMode] = useState(Boolean(autoCreateFromPending));
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState('');
  const locked = useRef(false);
  const communityRef = useRef(community);
  communityRef.current = community;

  useEffect(() => {
    if (autoCreateFromPending) {
      setCreating(true);
      setSeedPendingMode(true);
      setEditing(false);
      setPreview('');
      if (typeof onConsumedAutoCreate === 'function') onConsumedAutoCreate();
    }
  }, [autoCreateFromPending, onConsumedAutoCreate]);

  const makeContext = useCallback(
    () => ({
      community: communityRef.current,
      actor: company?.adminName || 'Administración',
      onSaveRequests: (nextList) => {
        communityRef.current = { ...communityRef.current, fundRequests: nextList };
        if (typeof onUpdateCommunity === 'function') {
          onUpdateCommunity(communityRef.current.id, { fundRequests: nextList });
        }
      },
    }),
    [company?.adminName, onUpdateCommunity]
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await fundRequestAction(community.id, 'list', {}, makeContext()));
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [community.id, makeContext]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const r = rows.find((x) => x.id === active);

  async function save(action, data, extraUpdates = null) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      if (data.pdf instanceof File) {
        if (data.pdf.size > 5242880) throw new Error('Elige un PDF de hasta 5 MB.');
        data.pdf = data.pdf.size ? await readPDFBase64(data.pdf) : '';
      }

      let nextExpensesList = extraUpdates?.expenses || null;
      const nextScheduledList = extraUpdates?.scheduledExpenses || null;
      const nextHistoricalList = extraUpdates?.historicalExpenses || null;

      // Si se vincula un gasto existente del mes actual que aún estaba "por pagar", marcarlo pagado
      if (action === 'link' && data.expenseId && !nextExpensesList) {
        const curList = communityRef.current.expenses || [];
        const matchCur = curList.find((e) => e.id === data.expenseId);
        if (matchCur && matchCur.status !== 'pagado') {
          nextExpensesList = curList.map((e) =>
            e.id === matchCur.id
              ? {
                  ...e,
                  status: 'pagado',
                  paymentDate: r?.delivery?.date || today(),
                  paymentMethod: (r?.delivery?.method || 'cheque').toLowerCase(),
                  paymentReference: r?.delivery?.reference || r?.folio || '',
                }
              : e
          );
        }
      }

      if (nextExpensesList) {
        communityRef.current = { ...communityRef.current, expenses: nextExpensesList };
      }
      if (nextScheduledList) {
        communityRef.current = { ...communityRef.current, scheduledExpenses: nextScheduledList };
      }
      if (nextHistoricalList) {
        communityRef.current = { ...communityRef.current, historicalExpenses: nextHistoricalList };
      }

      let savedFundRequests = communityRef.current.fundRequests;
      const ctx = {
        community: communityRef.current,
        actor: company?.adminName || 'Administración',
        onSaveRequests: (nextList) => {
          savedFundRequests = nextList;
          communityRef.current = { ...communityRef.current, fundRequests: nextList };
        },
      };

      const payload =
        action === 'create' ? data : { ...data, id: data.id || r.id, revision: data.revision || r.revision };
      const id = await fundRequestAction(community.id, action, payload, ctx);

      // Persistir en un solo update atómico tanto fundRequests como expenses / scheduledExpenses / historicalExpenses
      if (typeof onUpdateCommunity === 'function') {
        onUpdateCommunity(communityRef.current.id, {
          fundRequests: savedFundRequests,
          ...(nextExpensesList ? { expenses: nextExpensesList } : {}),
          ...(nextScheduledList ? { scheduledExpenses: nextScheduledList } : {}),
          ...(nextHistoricalList ? { historicalExpenses: nextHistoricalList } : {}),
        });
      }

      setCreating(false);
      setSeedPendingMode(false);
      setEditing(false);
      setConfirmDelete(false);
      setActive(action === 'delete' ? '' : id);
      if ((action === 'create' && !data.fastTrackDelivery) || action === 'update') setPreview('request');
      if (action === 'delete') setPreview('');
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  // Rendir partida ajustando monto real de boleta + fondo definitivo y traspasando a Nómina de Respaldos
  async function handleRenderItemWithReceipt(req, payload) {
    const curExpenses = communityRef.current.expenses || [];
    const split = payload.splitConfig || null;

    // Caso especial: Mes anterior / reemplazo de cheque (cuadra la solicitud sin crear gasto nuevo en Nómina)
    if (payload.fundSource === 'historico_sin_duplicar') {
      const directPayload = {
        id: `hist-link-${Date.now()}`,
        amount: payload.realAmount,
        fundSource: 'historico_sin_duplicar',
        period: 'mes_anterior',
        description: payload.description,
        provider: payload.provider,
        providerRut: payload.providerRut,
        documentType: payload.documentType,
        documentNumber: payload.documentNumber,
        date: payload.date,
        receiptUrl: payload.receiptUrl,
        fileName: payload.fileName,
        receiptNotes: payload.notes,
      };
      if (split) {
        await save('link_split', {
          id: req.id,
          revision: req.revision,
          itemIndex: payload.itemIndex,
          concept: payload.concept,
          requestedAmount: payload.requestedAmount,
          requestedFundSource: payload.requestedFundSource,
          fundSource: 'historico_sin_duplicar',
          fullReceiptAmount: payload.realAmount,
          primaryAmount: split.primaryAmount,
          secondaryAmount: split.secondaryAmount,
          secondaryRequestId: split.secondaryRequestId,
          newSecondaryFund: split.newSecondaryFund,
          notes: payload.notes,
          directEntry: directPayload,
        });
      } else {
        await save('link', {
          id: req.id,
          revision: req.revision,
          itemIndex: payload.itemIndex,
          concept: payload.concept,
          requestedAmount: payload.requestedAmount,
          requestedFundSource: payload.requestedFundSource,
          fundSource: 'historico_sin_duplicar',
          notes: payload.notes,
          directEntry: directPayload,
        });
      }
      setNotice(`Partida "${payload.description}" cuadrada por ${formatCLP(payload.realAmount)} sin duplicar gasto en el mes actual.`);
      setTimeout(() => setNotice(''), 6500);
      return;
    }

    let targetExpenseId = payload.existingExpenseId;
    const activeKey = getActivePeriodKey(communityRef.current);
    const chosenPeriod =
      /^\d{4}-\d{2}$/.test(String(payload.targetPeriod || '').trim())
        ? String(payload.targetPeriod).trim()
        : req.detail?.targetPeriod || activeKey;
    const chosenPeriodLabel = formatAccountingPeriodLabel(chosenPeriod);
    const isFuturePeriod = chosenPeriod > activeKey;
    const isPastPeriod = chosenPeriod < activeKey;

    const curScheduled = communityRef.current.scheduledExpenses || [];
    const curHistorical = communityRef.current.historicalExpenses || [];
    let nextExpenses = null;
    let nextScheduled = null;
    let nextHistorical = null;

    const secFolioLabel = split
      ? split.newSecondaryFund
        ? split.newSecondaryFund.purpose || 'Caja Chica'
        : rows.find((x) => x.id === split.secondaryRequestId)?.folio || 'segundo fondo'
      : '';
    const autoSplitNote = split
      ? `Boleta total ${formatCLP(payload.realAmount)} cubierta combinando ${formatCLP(split.primaryAmount)} de ${req.folio} + ${formatCLP(split.secondaryAmount)} de ${secFolioLabel}.`
      : '';

    const baseExpObj = {
      billingInstallments: 1,
      partialPaid: 0,
      pensionProofVerified: false,
      category: payload.category,
      description: payload.description,
      provider: payload.provider,
      providerRut: payload.providerRut,
      documentType: payload.documentType,
      documentNumber: payload.documentNumber,
      date: payload.date,
      amount: payload.realAmount,
      fundSource: payload.fundSource,
      isRecurring: false,
      status: 'pagado',
      paymentDate: req.delivery?.date || payload.date,
      paymentReference: split
        ? `${req.folio} + ${secFolioLabel}`
        : req.delivery?.reference || req.folio,
      paymentMethod: (req.delivery?.method || 'cheque').toLowerCase(),
      approvedByCommittee: true,
      approvedAt: req.decision?.date || today(),
      receiptUrl: payload.receiptUrl || '',
      fileName: payload.fileName || '',
      receiptNotes:
        payload.notes ||
        autoSplitNote ||
        `Rendido desde Solicitud de Fondos ${req.folio} (${fundSourceLabel(payload.fundSource)}${isFuturePeriod ? ` · Imputado a ${chosenPeriodLabel}` : ''}).`,
    };

    if (isFuturePeriod) {
      // Guardar en cola programada para el mes futuro elegido (ej. Enero 2027) sin tocar la Nómina del mes actual
      if (targetExpenseId && curExpenses.some((e) => e.id === targetExpenseId)) {
        const existing = curExpenses.find((e) => e.id === targetExpenseId);
        nextExpenses = curExpenses.filter((e) => e.id !== targetExpenseId);
        nextScheduled = [
          {
            ...existing,
            ...baseExpObj,
            id: targetExpenseId,
            receiptUrl: payload.receiptUrl || existing.receiptUrl || '',
            fileName: payload.fileName || existing.fileName || '',
            targetPeriod: chosenPeriod,
            targetPeriodLabel: chosenPeriodLabel,
          },
          ...curScheduled,
        ];
      } else {
        targetExpenseId = `exp-sf-${Date.now()}`;
        nextScheduled = [
          {
            ...baseExpObj,
            id: targetExpenseId,
            targetPeriod: chosenPeriod,
            targetPeriodLabel: chosenPeriodLabel,
          },
          ...curScheduled,
        ];
      }
    } else if (isPastPeriod) {
      // Guardar directo en el período histórico elegido sin tocar la Nómina del mes actual
      targetExpenseId = `exp-sf-${Date.now()}`;
      nextHistorical = [
        {
          ...baseExpObj,
          id: `hexp-${targetExpenseId}`,
          period: chosenPeriod,
          periodLabel: chosenPeriodLabel,
        },
        ...curHistorical,
      ];
    } else if (targetExpenseId && curExpenses.some((e) => e.id === targetExpenseId)) {
      // Actualizar gasto pendiente existente en el mes actual
      nextExpenses = curExpenses.map((e) =>
        e.id === targetExpenseId
          ? {
              ...e,
              ...baseExpObj,
              id: targetExpenseId,
              receiptUrl: payload.receiptUrl || e.receiptUrl || '',
              fileName: payload.fileName || e.fileName || '',
            }
          : e
      );
    } else {
      // Crear gasto respaldado en la Nómina del mes actual
      targetExpenseId = `exp-sf-${Date.now()}`;
      nextExpenses = [{ ...baseExpObj, id: targetExpenseId }, ...curExpenses];
    }

    const extraUpdates = {
      ...(nextExpenses ? { expenses: nextExpenses } : {}),
      ...(nextScheduled ? { scheduledExpenses: nextScheduled } : {}),
      ...(nextHistorical ? { historicalExpenses: nextHistorical } : {}),
    };

    if (split) {
      await save(
        'link_split',
        {
          id: req.id,
          revision: req.revision,
          expenseId: targetExpenseId,
          fullReceiptAmount: payload.realAmount,
          primaryAmount: split.primaryAmount,
          secondaryAmount: split.secondaryAmount,
          secondaryRequestId: split.secondaryRequestId,
          newSecondaryFund: split.newSecondaryFund,
          itemIndex: payload.itemIndex,
          concept: payload.concept,
          requestedAmount: payload.requestedAmount,
          requestedFundSource: payload.requestedFundSource,
          fundSource: payload.fundSource,
          targetPeriod: chosenPeriod,
          notes: payload.notes || autoSplitNote,
        },
        extraUpdates
      );

      setNotice(
        `✓ Boleta de ${formatCLP(payload.realAmount)} dividida con éxito (${formatCLP(split.primaryAmount)} en ${req.folio} + ${formatCLP(split.secondaryAmount)} en ${secFolioLabel}) e imputada a ${chosenPeriodLabel}.`
      );
      setTimeout(() => setNotice(''), 7500);
      return;
    }

    await save(
      'link',
      {
        id: req.id,
        revision: req.revision,
        expenseId: targetExpenseId,
        itemIndex: payload.itemIndex,
        concept: payload.concept,
        requestedAmount: payload.requestedAmount,
        requestedFundSource: payload.requestedFundSource,
        fundSource: payload.fundSource,
        targetPeriod: chosenPeriod,
        notes: payload.notes,
      },
      extraUpdates
    );

    setNotice(
      isFuturePeriod
        ? `✓ Rendido por ${formatCLP(payload.realAmount)} y programado para «${chosenPeriodLabel}» (${fundSourceLabel(payload.fundSource)}). No se cobrará en ${formatAccountingPeriodLabel(activeKey)}.`
        : `✓ Rendido por ${formatCLP(payload.realAmount)} y registrado en «${chosenPeriodLabel}» bajo «${fundSourceLabel(payload.fundSource)}».`
    );
    setTimeout(() => setNotice(''), 7000);
  }

  // Cambiar el mes/período destino de toda una solicitud (y trasladar automáticamente sus gastos autogenerados si ya tenía boletas rendidas)
  async function handleChangeRequestTargetPeriod(req, nextPeriodKey) {
    const activeKey = getActivePeriodKey(communityRef.current);
    const nextLabel = formatAccountingPeriodLabel(nextPeriodKey);
    const autoIds = new Set(
      (req.expenses || [])
        .map((e) => cleanId(e.sharedExpenseId || e.id))
        .filter((id) => id.startsWith('exp-sf-'))
    );

    let curExp = [...(communityRef.current.expenses || [])];
    let curSched = [...(communityRef.current.scheduledExpenses || [])];
    let curHist = [...(communityRef.current.historicalExpenses || [])];
    let extraUpdates = null;

    if (autoIds.size > 0) {
      const movedRecords = [];
      curExp = curExp.filter((e) => {
        if (autoIds.has(cleanId(e.id))) {
          movedRecords.push({ ...e, id: cleanId(e.id) });
          return false;
        }
        return true;
      });
      curSched = curSched.filter((e) => {
        if (autoIds.has(cleanId(e.id))) {
          const { targetPeriod: _tp, targetPeriodLabel: _tpl, ...cleanRec } = e;
          movedRecords.push({ ...cleanRec, id: cleanId(e.id) });
          return false;
        }
        return true;
      });
      curHist = curHist.filter((e) => {
        if (autoIds.has(cleanId(e.id))) {
          const { period: _p, periodLabel: _pl, ...cleanRec } = e;
          movedRecords.push({ ...cleanRec, id: cleanId(e.id) });
          return false;
        }
        return true;
      });

      if (movedRecords.length > 0) {
        if (nextPeriodKey > activeKey) {
          curSched = [
            ...movedRecords.map((rec) => ({
              ...rec,
              targetPeriod: nextPeriodKey,
              targetPeriodLabel: nextLabel,
            })),
            ...curSched,
          ];
        } else if (nextPeriodKey < activeKey) {
          curHist = [
            ...movedRecords.map((rec) => ({
              ...rec,
              id: `hexp-${rec.id}`,
              period: nextPeriodKey,
              periodLabel: nextLabel,
            })),
            ...curHist,
          ];
        } else {
          curExp = [...movedRecords, ...curExp];
        }
        extraUpdates = {
          expenses: curExp,
          scheduledExpenses: curSched,
          historicalExpenses: curHist,
        };
      }
    }

    await save(
      'set_target_period',
      {
        id: req.id,
        revision: req.revision,
        targetPeriod: nextPeriodKey,
        updateRenderedItems: true,
      },
      extraUpdates
    );

    setNotice(
      nextPeriodKey > activeKey
        ? `📅 Rendición ${req.folio} asignada a «${nextLabel}». Sus comprobantes NO afectan ${formatAccountingPeriodLabel(activeKey)} y pasarán automáticamente a la Nómina al abrir ${nextLabel}.`
        : `📅 Rendición ${req.folio} asignada al período «${nextLabel}».`
    );
    setTimeout(() => setNotice(''), 7000);
  }

  async function handleUnlinkRenderedItem(req, renderedEntry) {
    // Quitar gasto autogenerado (exp-sf-...) de expenses, scheduledExpenses o historicalExpenses según donde esté alojado
    const baseExpId = cleanId(renderedEntry.sharedExpenseId || renderedEntry.id || '');
    const isAutoCreated = baseExpId.startsWith('exp-sf-');
    const extraUpdates = isAutoCreated
      ? {
          expenses: (communityRef.current.expenses || []).filter((e) => cleanId(e.id) !== baseExpId),
          scheduledExpenses: (communityRef.current.scheduledExpenses || []).filter(
            (e) => cleanId(e.id) !== baseExpId
          ),
          historicalExpenses: (communityRef.current.historicalExpenses || []).filter(
            (e) => cleanId(e.id) !== baseExpId
          ),
        }
      : null;

    await save(
      'unlink',
      { id: req.id, revision: req.revision, expenseId: renderedEntry.id },
      extraUpdates
    );
  }

  function handleMoveSingleItemToPeriod(renderedEntry, nextPeriodKey) {
    const baseExpId = cleanId(renderedEntry.sharedExpenseId || renderedEntry.id || '');
    if (!baseExpId || !moveExpenseToPeriod) return;
    moveExpenseToPeriod(community.id, baseExpId, nextPeriodKey);
    const activeKey = getActivePeriodKey(community);
    const nextLabel = formatAccountingPeriodLabel(nextPeriodKey);
    // Actualizar vista inmediata de filas locales
    setRows((prevRows) =>
      prevRows.map((fr) => ({
        ...fr,
        expenses: (fr.expenses || []).map((fe) =>
          cleanId(fe.sharedExpenseId || fe.id) === baseExpId
            ? {
                ...fe,
                targetPeriod: nextPeriodKey,
                targetPeriodLabel: nextLabel,
                periodOrigin: nextPeriodKey === activeKey ? 'activo' : nextPeriodKey,
              }
            : fe
        ),
      }))
    );
    setNotice(
      nextPeriodKey > activeKey
        ? `📅 Ítem «${renderedEntry.description || renderedEntry.concept}» (${formatCLP(renderedEntry.fullReceiptAmount || renderedEntry.amount)}) precargado para «${nextLabel}». Ya se retiró de ${formatAccountingPeriodLabel(activeKey)} y aparecerá automático al abrir ${nextLabel}.`
        : `📅 Ítem «${renderedEntry.description || renderedEntry.concept}» asignado al período «${nextLabel}».`
    );
    setTimeout(() => setNotice(''), 7000);
  }

  function handleViewReceipt(entry) {
    const baseLookupId = cleanId(entry.sharedExpenseId || entry.id);
    const allPool = [
      ...(community.expenses || []),
      ...(community.scheduledExpenses || []),
      ...(community.historicalExpenses || []),
    ];
    const live = allPool.find((e) => cleanId(e.id) === baseLookupId);
    const url = entry?.receipt?.url || live?.receiptUrl || '';
    if (!url) {
      setError('Este ítem aún no tiene archivo PDF o imagen adjunta.');
      return;
    }
    if (setActiveReceipt) {
      setActiveReceipt({
        documentType: entry.documentType || live?.documentType || 'Boleta / Respaldo Rendido',
        documentNumber: entry.documentNumber || live?.documentNumber || 'S/N',
        provider: entry.provider || live?.provider || 'Proveedor',
        providerRut: entry.providerRut || live?.providerRut || '',
        date: entry.date || live?.date || today(),
        paymentDate: r?.delivery?.date || entry.date,
        paymentReference: r?.delivery?.reference || r?.folio,
        amount: entry.amount,
        fundSource: entry.fundSource,
        status: 'pagado',
        approvedByCommittee: true,
        category: live?.category || 'Rendición de Fondos',
        description: entry.description || entry.concept,
        receiptUrl: url,
        fileName: entry?.receipt?.name || live?.fileName || 'Respaldo',
      });
    }
  }

  async function download() {
    try {
      const content = await fundRequestAction(community.id, 'download', { id: r.id }, makeContext());
      const url = URL.createObjectURL(
        new Blob([Uint8Array.from(atob(content), (c) => c.charCodeAt(0))], {
          type: 'application/pdf',
        })
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = r.folio + '_Autorizacion.pdf';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      setError(e.message);
    }
  }

  const pendingCount = (community?.expenses || []).filter(
    (e) => e.status !== 'pagado' && Number(e.amount) > 0
  ).length;

  return (
    <section className="space-y-4 bg-white p-5 rounded-2xl border border-slate-200">
      <header className="flex justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-black text-xl text-[#0f3d2e]">
            Fondos por rendir, autorización y cuadratura de boletas
          </h2>
          <p className="text-sm text-slate-600">
            Registra tus solicitudes numeradas y rinde luego las boletas reales cuadrando variaciones de monto e imputándolas a <b>Gasto Común</b>, <b>Fondo de Operaciones</b> o <b>Fondo de Reserva</b>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 items-start">
          <button onClick={refresh} className={secondary} disabled={busy}>
            Actualizar
          </button>
          {pendingCount > 0 && (
            <button
              type="button"
              className={amberBtn}
              disabled={loading || busy}
              onClick={() => {
                setSeedPendingMode(true);
                setCreating(true);
                setEditing(false);
                setConfirmDelete(false);
                setPreview('');
              }}
            >
              <FilePlus2 className="inline w-4 h-4 mr-1" />
              Solicitud con Pendientes ({pendingCount})
            </button>
          )}
          <button
            className={primary}
            disabled={loading || busy}
            onClick={() => {
              setSeedPendingMode(false);
              setCreating(true);
              setEditing(false);
              setConfirmDelete(false);
              setPreview('');
            }}
          >
            <FilePlus2 className="inline w-4 h-4 mr-1" />
            Nueva solicitud
          </button>
        </div>
      </header>

      {error && (
        <p
          role="alert"
          className="text-red-800 bg-red-50 border border-red-200 p-3 rounded-xl text-sm font-medium"
        >
          {error}
        </p>
      )}

      {notice && (
        <p
          role="status"
          className="text-[#0f3d2e] bg-emerald-50 border border-emerald-300 p-3 rounded-xl text-xs font-bold"
        >
          {notice}
        </p>
      )}

      <fieldset disabled={busy || loading} className="space-y-4">
        {!creating && !editing && rows.length > 0 && (
          <div className="space-y-2">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600">
              Solicitudes registradas ({rows.length})
            </label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {rows.map((x) => {
                const isSelected = x.id === active;
                const xSpent = renderedTotal(x);
                const xDeliv = Number(x.delivery?.amount || 0);
                return (
                  <button
                    key={x.id}
                    type="button"
                    onClick={() => {
                      setActive(x.id);
                      setPreview('');
                      setConfirmDelete(false);
                    }}
                    className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#0f3d2e] text-white border-[#0f3d2e] shadow-sm'
                        : 'bg-slate-50/80 hover:bg-slate-100 text-slate-800 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={`font-mono font-black ${isSelected ? 'text-[#D4B895]' : 'text-[#0f3d2e]'}`}>
                        {x.folio}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          isSelected
                            ? 'bg-white/15 text-white'
                            : x.stage === 'rendida'
                              ? 'bg-emerald-100 text-emerald-900'
                              : x.stage === 'por rendir'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {x.stage}
                      </span>
                    </div>
                    <div className="font-bold text-xs truncate mt-1">{x.detail.purpose}</div>
                    <div className={`text-[11px] mt-1 ${isSelected ? 'text-white/80' : 'text-slate-500'}`}>
                      Solicitado: <b>{formatCLP(requestedTotal(x))}</b>
                      {xDeliv > 0 && ` · Rendido: ${formatCLP(xSpent)}`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {loading && <p className="text-sm text-slate-500">Cargando solicitudes…</p>}
        {!loading && !error && !creating && !rows.length && (
          <p className="text-sm text-slate-500">
            Aún no hay solicitudes registradas en este condominio. Haz clic en <b>Nueva solicitud</b> para registrar tus solicitudes emitidas y cuadrar sus boletas.
          </p>
        )}

        {creating ? (
          <RequestForm
            key={seedPendingMode ? 'seed-pending' : 'blank'}
            community={community}
            company={company}
            seedFromPending={seedPendingMode}
            onSave={save}
            onCancel={() => {
              setCreating(false);
              setSeedPendingMode(false);
            }}
          />
        ) : editing && r ? (
          <RequestForm
            community={community}
            company={company}
            initialRequest={r}
            onSave={save}
            onCancel={() => setEditing(false)}
          />
        ) : (
          r && (
            <>
              <div className="flex flex-wrap gap-2 items-center">
                <button
                  type="button"
                  className={preview === 'request' ? primary : secondary}
                  onClick={() => setPreview(preview === 'request' ? '' : 'request')}
                >
                  Ver PDF Solicitud ({r.folio})
                </button>
                {r.delivery && (
                  <button
                    type="button"
                    className={preview === 'report' ? primary : secondary}
                    onClick={() => setPreview(preview === 'report' ? '' : 'report')}
                  >
                    Ver PDF Rendición y Cuadratura
                  </button>
                )}
                {(r.stage === 'solicitada' || r.stage === 'autorizada' || r.stage === 'por rendir') && (
                  <button
                    type="button"
                    className={secondary}
                    onClick={() => {
                      setEditing(true);
                      setConfirmDelete(false);
                    }}
                  >
                    <Pencil className="inline w-3.5 h-3.5 mr-1" />
                    Editar partidas / folio
                  </button>
                )}
                {(r.stage === 'solicitada' || (r.expenses || []).length === 0) && (
                  <button
                    type="button"
                    className={dangerBtn}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 className="inline w-3.5 h-3.5 mr-1" />
                    Eliminar solicitud
                  </button>
                )}
              </div>

              {confirmDelete && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-amber-950">
                    ¿Confirmas eliminar la solicitud <b>{r.folio}</b> ({r.detail.purpose})?
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="bg-red-700 hover:bg-red-800 text-white font-bold px-3 py-1.5 rounded-lg text-sm cursor-pointer"
                      onClick={() => save('delete', {})}
                    >
                      Sí, eliminar
                    </button>
                    <button
                      type="button"
                      className={secondary}
                      onClick={() => setConfirmDelete(false)}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

              {preview && (
                <>
                  <div className="border border-slate-200 rounded-xl shadow-xs overflow-hidden">
                    <FundRequestSheet
                      community={community}
                      company={company}
                      request={r}
                      report={preview === 'report'}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={primary}
                      onClick={() =>
                        printDocumentDirectly(
                          'fund-document',
                          [
                            preview === 'report'
                              ? 'Rendicion_y_Cuadratura_Fondos'
                              : 'Solicitud_Autorizacion_Egresos',
                            r.folio,
                            community.name,
                          ].join('_'),
                          {
                            pdfStyle: 'neutral',
                            useBundledStyles: true,
                            waitForAssets: true,
                            pageSize: 'letter portrait',
                            margin: '8mm',
                            extraStyles:
                              '.fund-sheet{min-height:254mm;display:flex;flex-direction:column;padding:1.5mm;font-size:9.5pt;gap:2.2mm}.fund-sheet>*{margin:0}.fund-sheet .finance-signing{margin-top:auto;break-inside:avoid}.fund-sheet tr{break-inside:avoid}.fund-sheet thead{display:table-header-group}',
                          }
                        )
                      }
                    >
                      <Printer className="inline w-4 h-4 mr-1" />
                      Imprimir / Guardar PDF (1 Hoja Carta)
                    </button>
                    <button
                      type="button"
                      className={secondary}
                      onClick={() => setPreview('')}
                    >
                      Cerrar vista previa
                    </button>
                  </div>
                </>
              )}

              <ProcessRequest
                key={r.id + '-' + r.revision}
                r={r}
                allRequests={rows}
                community={community}
                allocatedByExpense={rows.reduce((acc, x) => {
                  (x.expenses || []).forEach((e) => {
                    if (e.directOnly) return;
                    const cid = cleanId(e.sharedExpenseId || e.id);
                    acc[cid] = (acc[cid] || 0) + Number(e.amount || 0);
                  });
                  return acc;
                }, {})}
                onSave={save}
                onChangeTargetPeriod={handleChangeRequestTargetPeriod}
                onMoveItemToPeriod={handleMoveSingleItemToPeriod}
                onNewExpense={onNewExpense}
                onRenderItemWithReceipt={handleRenderItemWithReceipt}
                onUnlinkRenderedItem={handleUnlinkRenderedItem}
                onDownload={download}
                onViewReceipt={handleViewReceipt}
              />
            </>
          )
        )}
      </fieldset>
    </section>
  );
}
