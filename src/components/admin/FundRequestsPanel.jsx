import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, FilePlus2, Pencil, PlusCircle, Printer, Trash2 } from 'lucide-react';
import { fundRequestAction } from '../../services/fundRequests';
import { formatCLP } from '../../utils/formatters';
import { printDocumentDirectly } from '../../utils/printDocument';
import {
  DEFAULT_ARGUMENT,
  DEFAULT_CONDITIONS,
  DEFAULT_SALUTATION,
  FundRequestSheet,
  numberToSpanishPesos,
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
const dangerBtn =
  'border border-red-200 hover:bg-red-50 text-red-700 rounded-lg bg-white px-3 py-2 text-sm font-bold cursor-pointer';
const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago' }).format(new Date());
const cleanId = (id) => String(id).replace(/^hexp-/, '');

const readPDF = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('No se pudo leer el PDF.'));
    reader.readAsDataURL(file);
  });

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
    fundSource: exp.fundSource === 'fondo_reserva' ? 'fondo_reserva' : 'ordinario',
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
        fundSource: row.fundSource === 'fondo_reserva' ? 'fondo_reserva' : 'ordinario',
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

  const [proposedAmount, setProposedAmount] = useState(
    detail.proposedAmount ? String(detail.proposedAmount) : ''
  );

  const total = items.reduce((s, i) => s + Number(i.amount || 0), 0);
  const reserveTotal = items
    .filter((i) => i.fundSource === 'fondo_reserva')
    .reduce((s, i) => s + Number(i.amount || 0), 0);
  const ordinaryTotal = total - reserveTotal;

  const hasPrefill = Boolean(
    detail.proposedAmount || detail.proposedCheque || detail.proposedDate || detail.proposedNote
  );

  function change(i, key, value) {
    setItems(items.map((row, n) => (n === i ? { ...row, [key]: value } : row)));
  }

  const alreadyImportedIds = new Set(
    items.map((it) => it.sourceExpenseId).filter(Boolean)
  );
  const availablePending = pendingExpenses.filter((e) => !alreadyImportedIds.has(e.id));
  const availablePendingTotal = availablePending.reduce(
    (s, e) => s + Number(e.amount || 0),
    0
  );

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
          proposedAmount,
          items,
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
          {initialRequest ? 'Mantiene su folio correlativo' : 'Asignación automática de folio correlativo'}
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
                Puedes traerlos en 1 clic a esta solicitud y además agregar abajo partidas adicionales con cargo al Fondo de Reserva.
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

      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Fecha de solicitud" type="date" name="date" defaultValue={detail.date || today()} />
        <Field
          label="Responsable de rendir"
          name="responsible"
          defaultValue={detail.responsible || company?.adminName || ''}
        />
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <Field
          label="Materia / Título breve del expediente"
          hint="Identifica la solicitud en el listado y en la ficha superior."
          name="purpose"
          placeholder="Ej: Pago servicios pendientes diciembre y actividades Fondo de Reserva"
          defaultValue={
            detail.purpose ||
            (seedFromPending ? 'Pago de gastos pendientes del período y egresos autorizados' : '')
          }
        />
        <Field
          label="Vocativo formal al Comité"
          hint="Puedes elegir una fórmula o escribir el encabezado exacto."
        >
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
        hint="Redacta el motivo o contexto de los egresos (y si incluye partidas con cargo al Fondo de Reserva que no se prorratearán en el gasto común)."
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
              Detalle numerado de conceptos, imputación y montos
            </span>
            <span className="text-xs text-slate-500">
              Marca «Fondo de Reserva» en aquellos gastos extraordinarios (ej. Navidad, portón, notaría) que se informarán a la comunidad sin cobrarse en el Gasto Común.
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              className={secondary}
              onClick={() =>
                setItems([...items, { concept: '', amount: '', fundSource: 'ordinario' }])
              }
            >
              + Concepto Gasto Común
            </button>
            <button
              type="button"
              className={amberBtn}
              onClick={() =>
                setItems([...items, { concept: '', amount: '', fundSource: 'fondo_reserva' }])
              }
            >
              + Partida Fondo de Reserva
            </button>
          </div>
        </div>

        {items.map((item, i) => (
          <div
            className="grid grid-cols-1 sm:grid-cols-[38px_minmax(0,2fr)_185px_minmax(110px,1fr)_auto] gap-2 items-end pt-1"
            key={i}
          >
            <div className="h-[38px] hidden sm:flex items-center justify-center rounded-lg bg-emerald-950/10 text-[#0f3d2e] font-black text-xs">
              {String(i + 1).padStart(2, '0')}
            </div>
            <Field
              label={`Concepto y destino ${String(i + 1).padStart(2, '0')}`}
              placeholder="Ej: Reparación portón / Actividades navideñas / Agua potable"
              value={item.concept}
              onChange={(e) => change(i, 'concept', e.target.value)}
            />
            <label className="block text-sm font-semibold text-slate-800">
              <span>Imputación</span>
              <select
                className={
                  control +
                  (item.fundSource === 'fondo_reserva'
                    ? ' !bg-amber-50 !border-amber-300 font-bold text-amber-950'
                    : ' font-semibold text-[#0f3d2e]')
                }
                value={item.fundSource || 'ordinario'}
                onChange={(e) => change(i, 'fundSource', e.target.value)}
              >
                <option value="ordinario">Gasto Común Ordinario</option>
                <option value="fondo_reserva">Fondo de Reserva (No cobra GC)</option>
              </select>
            </label>
            <Field
              label="Monto CLP"
              type="number"
              min="1"
              step="1"
              placeholder="250000"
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
        hint="Cláusula formal de resguardo documental, anulación de cheques previos o reglas de restitución de saldos."
      >
        <textarea
          className={control}
          rows={3}
          name="conditions"
          required
          defaultValue={detail.conditions || DEFAULT_CONDITIONS}
        />
      </Field>

      <details open={hasPrefill} className="rounded-xl border border-slate-200 bg-white p-3.5">
        <summary className="cursor-pointer text-sm font-bold text-[#0f3d2e]">
          Datos opcionales para pre-llenar el cuadro de Resolución del Comité en el PDF (cheques, fecha u observaciones)
        </summary>
        <p className="text-xs text-slate-500 mt-1 mb-3">
          Si dejas estos campos vacíos, el documento imprimirá líneas en blanco para que el Comité los complete a mano al firmar.
        </p>
        <div className="grid sm:grid-cols-3 gap-3">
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
              placeholder="Ej: Las partidas de Fondo de Reserva se informarán en la rendición sin recargo en la cuota mensual."
              defaultValue={detail.proposedNote || ''}
            />
          </Field>
        </div>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div>
          <b className="text-base text-[#0f3d2e]">Total solicitado: {formatCLP(total)}</b>
          {reserveTotal > 0 && (
            <span className="block text-xs font-semibold text-amber-900">
              Gasto Común: {formatCLP(ordinaryTotal)} · Fondo de Reserva (sin cobro en GC):{' '}
              {formatCLP(reserveTotal)}
            </span>
          )}
          {total > 0 && (
            <span className="block text-xs text-slate-500">{numberToSpanishPesos(total)}</span>
          )}
        </div>
        <div className="flex gap-2">
          <button className={primary}>
            {initialRequest ? 'Guardar cambios en solicitud' : 'Guardar solicitud y ver PDF'}
          </button>
          <button type="button" className={secondary} onClick={onCancel}>
            Cancelar
          </button>
        </div>
      </div>
    </form>
  );
}

function ProcessRequest({
  r,
  community,
  used,
  onSave,
  onNewExpense,
  onQuickPayAndLink,
  onQuickCreateAndLink,
  onDownload,
  onProof,
}) {
  const [decision, setDecision] = useState('aprobada');
  const [selectedExpense, setSelectedExpense] = useState('');
  const [selectedConcept, setSelectedConcept] = useState(r.detail.items?.[0]?.concept || '');

  const currentExpenses = (community.expenses || []).filter(
    (e) => Number(e.amount) > 0 && !used.has(cleanId(e.id))
  );
  const historicalExpenses = (community.historicalExpenses || []).filter(
    (e) => Number(e.amount) > 0 && !used.has(cleanId(e.id))
  );

  const outstanding = Number(r.delivery?.amount || 0) - renderedTotal(r);
  const split = requestedByFund(r);
  const submit = (action) => (e) => {
    e.preventDefault();
    onSave(action, Object.fromEntries(new FormData(e.currentTarget)));
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-emerald-50 p-4 border border-emerald-200/70 space-y-1">
        <strong>
          {r.folio} · {r.detail.purpose}
        </strong>
        <p className="text-sm text-slate-700">
          {r.detail.responsible} · {r.detail.date} · Estado: <b className="uppercase">{r.stage}</b>
        </p>
        <p className="text-sm">
          Solicitado {formatCLP(requestedTotal(r))}
          {split.reserve > 0 &&
            ` (Gasto Común ${formatCLP(split.ordinary)} · Fondo Reserva ${formatCLP(split.reserve)})`}
          {r.decision && ' · Autorizado ' + formatCLP(r.decision.amount)}
          {r.delivery && ' · Entregado ' + formatCLP(r.delivery.amount)}
        </p>
        {r.delivery && (
          <p className="text-sm font-semibold text-[#0f3d2e]">
            {r.delivery.method} {r.delivery.reference} · {r.delivery.bank} · Conciliado hasta ahora:{' '}
            {formatCLP(renderedTotal(r))} · Pendiente por vincular:{' '}
            {formatCLP(outstanding - (r.settlement?.returned || 0))}
          </p>
        )}
        {r.signed && (
          <button
            className="underline text-sm font-bold text-[#0f3d2e] mt-1 cursor-pointer"
            onClick={onDownload}
          >
            Descargar autorización firmada adjunta
          </button>
        )}
      </div>

      {r.stage === 'solicitada' && (
        <form onSubmit={submit('decide')} className="space-y-3 rounded-xl border border-slate-200 p-4">
          <h3 className="font-bold text-[#0f3d2e]">Registrar resolución del comité</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Resolución">
              <select
                className={control}
                name="decision"
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
              >
                <option value="aprobada">Aprobada según solicitud</option>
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
            label="Integrantes que resolvieron o referencia al acta"
            name="members"
            placeholder="Ej: Autorización conjunta 2 integrantes del Comité"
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
            label="Acta o solicitud firmada escaneada (PDF opcional, hasta 5 MB)"
            type="file"
            name="pdf"
            required={false}
            accept="application/pdf"
          />
          <button className={primary}>Guardar resolución</button>
        </form>
      )}

      {r.stage === 'autorizada' && (
        <form onSubmit={submit('deliver')} className="space-y-3 rounded-xl border border-slate-200 p-4">
          <h3 className="font-bold text-[#0f3d2e]">Registrar entrega de fondos (cheque o transferencia)</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Medio">
              <select className={control} name="method">
                <option>Cheque</option>
                <option>Transferencia</option>
              </select>
            </Field>
            <Field label="Banco" name="bank" defaultValue={community.bankInfo?.bank} />
            <Field
              label="Número de cheque(s) u operación"
              name="reference"
              defaultValue={r.detail.proposedCheque || ''}
            />
            <Field
              label="Fecha de entrega"
              type="date"
              name="date"
              min={r.decision.date}
              defaultValue={today()}
            />
            <Field
              label="Monto entregado CLP"
              name="amount"
              type="number"
              min="1"
              max={r.decision.amount}
              defaultValue={r.decision.amount}
            />
          </div>
          <button className={primary}>Registrar entrega</button>
        </form>
      )}

      {/* CHECKLIST DE PARTIDAS PARA VINCULAR DE A POCO */}
      {r.stage === 'por rendir' && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
          <div>
            <h3 className="font-bold text-[#0f3d2e]">
              Avance por partida (puedes ir vinculando de a poco)
            </h3>
            <p className="text-xs text-slate-600">
              Cada partida puede conciliarse cuando tengas el pago listo, ya sea con un gasto del mes actual, con un gasto histórico del mes pasado o pasándola directamente al Fondo de Reserva.
            </p>
          </div>

          <div className="divide-y divide-slate-200 bg-white rounded-xl border border-slate-200 px-3">
            {(r.detail.items || []).map((item, idx) => {
              const linkedForConcept = (r.expenses || []).filter(
                (e) => e.concept === item.concept
              );
              const linkedSum = linkedForConcept.reduce(
                (s, e) => s + Number(e.amount || 0),
                0
              );
              const isCovered = linkedSum >= Number(item.amount || 0);
              const isRes = item.fundSource === 'fondo_reserva';
              const sourcePendingExp = item.sourceExpenseId
                ? (community.expenses || []).find(
                    (e) => e.id === item.sourceExpenseId && !used.has(cleanId(e.id))
                  )
                : null;

              return (
                <div
                  key={idx}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-black text-slate-500">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <strong className="text-slate-900">{item.concept}</strong>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          isRes
                            ? 'bg-amber-100 text-amber-900 border border-amber-200'
                            : 'bg-emerald-50 text-[#0f3d2e] border border-emerald-200'
                        }`}
                      >
                        {isRes ? 'Fondo de Reserva' : 'Gasto Común'}
                      </span>
                    </div>
                    <div className="text-slate-500">
                      Solicitado: <b>{formatCLP(item.amount)}</b> · Conciliado:{' '}
                      <b className={isCovered ? 'text-emerald-700' : 'text-amber-800'}>
                        {formatCLP(linkedSum)}
                      </b>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {isCovered ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Conciliada
                      </span>
                    ) : sourcePendingExp ? (
                      <button
                        type="button"
                        onClick={() => onQuickPayAndLink(r, item, sourcePendingExp)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0f3d2e] hover:bg-[#16523e] text-white font-bold cursor-pointer"
                      >
                        ✓ Marcar Pagado y Vincular
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onQuickCreateAndLink(r, item)}
                        className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer inline-flex items-center gap-1 ${
                          isRes
                            ? 'bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300'
                        }`}
                        title="Crea este gasto en la nómina con la imputación indicada y lo deja vinculado a esta solicitud"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>
                          Crear en {isRes ? 'Fondo Reserva' : 'Gastos'} y Vincular
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {r.expenses.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-xs font-black uppercase tracking-wider text-[#0f3d2e]">
            Comprobantes ya vinculados a {r.folio} ({r.expenses.length})
          </h4>
          <ul className="divide-y rounded-xl border border-slate-200 px-4 bg-white">
            {r.expenses.map((e) => (
              <li key={e.id} className="py-2.5 flex flex-wrap gap-2 justify-between text-sm">
                <span>
                  <b>{e.concept}</b> · {e.provider} · Doc. {e.documentNumber || 'S/N'} ·{' '}
                  <b>{formatCLP(e.amount)}</b>{' '}
                  {e.fundSource === 'fondo_reserva' && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 ml-1">
                      Fondo Reserva
                    </span>
                  )}
                  {e.periodOrigin && e.periodOrigin !== 'activo' && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 ml-1">
                      Histórico {e.periodOrigin}
                    </span>
                  )}
                  {e.matches === false && (
                    <strong className="text-amber-800 ml-1">Difiere de la nómina actual</strong>
                  )}{' '}
                  {e.receipt?.url && (
                    <button
                      className="underline text-[#0f3d2e] font-semibold cursor-pointer ml-1"
                      onClick={() => onProof(e.id)}
                    >
                      Ver respaldo
                    </button>
                  )}
                </span>
                {r.stage === 'por rendir' && (
                  <button
                    className="underline text-red-700 text-xs font-bold cursor-pointer"
                    onClick={() => onSave('unlink', { expenseId: e.id })}
                  >
                    Desvincular
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {r.stage === 'por rendir' && (
        <>
          <form
            className="space-y-3 rounded-xl border border-slate-200 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!selectedExpense) return;
              onSave('link', { expenseId: selectedExpense, concept: selectedConcept });
              setSelectedExpense('');
            }}
          >
            <h3 className="font-bold text-[#0f3d2e]">
              Vincular con un gasto existente (mes en curso o mes anterior / traspaso)
            </h3>
            <p className="text-xs text-slate-600">
              Selecciona cualquier gasto del mes actual (Ordinario o Fondo de Reserva) o del histórico del administrador anterior para ir cuadrando esta solicitud paso a paso.
            </p>
            <button type="button" onClick={() => onNewExpense(r)} className={secondary}>
              + Abrir formulario completo de nuevo gasto con respaldo
            </button>

            <Field label="Gasto disponible en nómina actual o histórico">
              <select
                className={control}
                required
                name="expenseId"
                value={selectedExpense}
                onChange={(e) => setSelectedExpense(e.target.value)}
              >
                <option value="">Seleccionar gasto para vincular…</option>
                {currentExpenses.length > 0 && (
                  <optgroup label="📌 Gastos del Mes en Curso">
                    {currentExpenses.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.date} · {e.provider || 'Comunidad'} · {e.description} ·{' '}
                        {formatCLP(e.amount)} [
                        {e.fundSource === 'fondo_reserva' ? 'Fondo Reserva' : 'Gasto Común'} ·{' '}
                        {e.status === 'pagado' ? 'Pagado' : 'Se marcará Pagado'}]
                      </option>
                    ))}
                  </optgroup>
                )}
                {historicalExpenses.length > 0 && (
                  <optgroup label="🕓 Histórico / Meses Anteriores (Traspaso Admin. Anterior)">
                    {historicalExpenses.map((e) => (
                      <option key={e.id} value={e.id}>
                        [{e.periodLabel || e.period || 'Histórico'}] {e.provider || 'Proveedor'} ·{' '}
                        {e.description} · {formatCLP(e.amount)}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </Field>

            <Field label="Imputar a la partida de esta solicitud">
              <select
                className={control}
                name="concept"
                value={selectedConcept}
                onChange={(e) => setSelectedConcept(e.target.value)}
              >
                {r.detail.items.map((i, n) => (
                  <option key={n} value={i.concept}>
                    {String(n + 1).padStart(2, '0')} · {i.concept} ({formatCLP(i.amount)} ·{' '}
                    {i.fundSource === 'fondo_reserva' ? 'Fondo Reserva' : 'Gasto Común'})
                  </option>
                ))}
              </select>
            </Field>

            <button className={primary} disabled={!selectedExpense}>
              Vincular gasto a la solicitud
            </button>
          </form>

          <details className="border border-slate-200 rounded-xl p-4">
            <summary className="font-bold cursor-pointer text-[#0f3d2e]">
              Conciliar con cartola bancaria y cerrar rendición completa
            </summary>
            <form onSubmit={submit('close')} className="mt-3 space-y-3">
              <p className="text-sm text-slate-600">
                Cuando ya hayas terminado de vincular todos los comprobantes de esta solicitud, contrasta el cargo de{' '}
                {formatCLP(r.delivery.amount)} con {r.delivery.method.toLowerCase()}{' '}
                {r.delivery.reference} en {r.delivery.bank}.
              </p>
              <Field label="Cartola y referencia del movimiento cotejado" name="statement" />
              <Field
                label="Fecha de conciliación"
                type="date"
                min={r.delivery.date}
                name="date"
                defaultValue={today()}
              />
              <Field
                label={'Monto efectivamente devuelto (saldo ' + formatCLP(outstanding) + ')'}
                type="number"
                name="returned"
                min="0"
                max={outstanding}
                defaultValue={outstanding === 0 ? 0 : ''}
              />
              {outstanding > 0 && <Field label="N.º de operación del reintegro" name="returnRef" />}
              <button className={primary}>Cerrar rendición conciliada</button>
            </form>
          </details>
        </>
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
  const [rows, setRows] = useState([]);
  const [active, setActive] = useState('');
  const [creating, setCreating] = useState(Boolean(autoCreateFromPending));
  const [seedPendingMode, setSeedPendingMode] = useState(Boolean(autoCreateFromPending));
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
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

  async function save(action, data) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      if (data.pdf instanceof File) {
        if (data.pdf.size > 5242880) throw new Error('Elige un PDF de hasta 5 MB.');
        data.pdf = data.pdf.size ? await readPDF(data.pdf) : '';
      }

      // Si al vincular un gasto del mes actual aún estaba como "por pagar", lo marcamos pagado con la referencia de la entrega
      if (action === 'link' && data.expenseId) {
        const curList = communityRef.current.expenses || [];
        const matchCur = curList.find((e) => e.id === data.expenseId);
        if (matchCur && matchCur.status !== 'pagado') {
          const nextExpenses = curList.map((e) =>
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
          communityRef.current = { ...communityRef.current, expenses: nextExpenses };
          if (typeof onUpdateCommunity === 'function') {
            onUpdateCommunity(communityRef.current.id, { expenses: nextExpenses });
          }
        }
      }

      const payload =
        action === 'create' ? data : { ...data, id: r.id, revision: r.revision };
      const id = await fundRequestAction(community.id, action, payload, makeContext());
      setCreating(false);
      setSeedPendingMode(false);
      setEditing(false);
      setConfirmDelete(false);
      setActive(action === 'delete' ? '' : id);
      if (action === 'create' || action === 'update') setPreview('request');
      if (action === 'delete') setPreview('');
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  // Acción rápida 1: Marcar un gasto pendiente de origen como Pagado y vincularlo en 1 clic
  async function handleQuickPayAndLink(req, item, pendingExp) {
    await save('link', { expenseId: pendingExp.id, concept: item.concept });
  }

  // Acción rápida 2: Crear una partida (ej. Navidad / Portón en Fondo de Reserva) en community.expenses y vincularla en 1 clic
  async function handleQuickCreateAndLink(req, item) {
    if (locked.current) return;
    const isRes = item.fundSource === 'fondo_reserva';
    const newExpId = `exp-sf-${Date.now()}`;
    const newExp = {
      id: newExpId,
      billingInstallments: 1,
      partialPaid: 0,
      pensionProofVerified: false,
      category:
        item.category ||
        (isRes ? 'Reparaciones e Imprevistos' : 'Administración y Seguros'),
      description: item.concept,
      provider: item.provider || community.name || 'Comunidad',
      providerRut: community.rut || community.bankInfo?.rut || '',
      documentType: 'Comprobante / Egreso Autorizado',
      documentNumber: req.delivery?.reference || req.folio,
      date: req.delivery?.date || today(),
      amount: Math.round(Number(item.amount || 0)),
      fundSource: isRes ? 'fondo_reserva' : 'ordinario',
      isRecurring: false,
      status: 'pagado',
      paymentDate: req.delivery?.date || today(),
      paymentReference: req.delivery?.reference || req.folio,
      paymentMethod: (req.delivery?.method || 'cheque').toLowerCase(),
      approvedByCommittee: true,
      approvedAt: req.decision?.date || today(),
      receiptUrl: '',
      fileName: '',
      receiptNotes: `Originado y conciliado desde Solicitud de Fondos ${req.folio}${isRes ? ' (con cargo al Fondo de Reserva, sin cobro en Gasto Común)' : ''}.`,
    };
    const nextExpenses = [newExp, ...(communityRef.current.expenses || [])];
    communityRef.current = { ...communityRef.current, expenses: nextExpenses };
    if (typeof onUpdateCommunity === 'function') {
      onUpdateCommunity(communityRef.current.id, { expenses: nextExpenses });
    }
    await save('link', { expenseId: newExpId, concept: item.concept });
  }

  async function proof(expenseId) {
    try {
      const file = await fundRequestAction(
        community.id,
        'proof',
        { id: r.id, expenseId },
        makeContext()
      );
      const url = new URL(file.url);
      const anchor = document.createElement('a');
      if (url.protocol === 'https:') {
        anchor.href = url.href;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
      } else if (/^data:(application\/pdf|image\/(?:jpeg|png|webp));base64,/i.test(file.url)) {
        anchor.href = file.url;
        anchor.download = file.name || 'Respaldo';
      } else {
        throw new Error('El enlace del respaldo no es compatible. Revisa el archivo original.');
      }
      anchor.click();
    } catch (e) {
      setError(e.message);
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
            Fondos por rendir y autorización de egresos
          </h2>
          <p className="text-sm text-slate-600">
            Solicitudes numeradas con gastos pendientes o Fondo de Reserva, y conciliación paso a paso con mes actual o histórico.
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
          className="text-red-800 bg-red-50 border border-red-200 p-3 rounded-lg text-sm font-medium"
        >
          {error}
        </p>
      )}

      <fieldset disabled={busy || loading} className="space-y-4">
        {!creating && !editing && rows.length > 0 && (
          <Field label="Expediente numerado">
            <select
              className={control}
              value={active}
              onChange={(e) => {
                setActive(e.target.value);
                setPreview('');
                setConfirmDelete(false);
              }}
            >
              <option value="">Seleccionar solicitud ({rows.length})</option>
              {rows.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.folio} · {x.detail.purpose} · {formatCLP(requestedTotal(x))} · ({x.stage})
                </option>
              ))}
            </select>
          </Field>
        )}

        {loading && <p className="text-sm text-slate-500">Cargando solicitudes…</p>}
        {!loading && !error && !creating && !rows.length && (
          <p className="text-sm text-slate-500">
            Aún no hay solicitudes registradas para esta comunidad.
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
                  Ver solicitud formal / PDF
                </button>
                {r.delivery && (
                  <button
                    type="button"
                    className={preview === 'report' ? primary : secondary}
                    onClick={() => setPreview(preview === 'report' ? '' : 'report')}
                  >
                    Ver rendición / PDF
                  </button>
                )}
                {r.stage === 'solicitada' && (
                  <>
                    <button
                      type="button"
                      className={secondary}
                      onClick={() => {
                        setEditing(true);
                        setConfirmDelete(false);
                      }}
                    >
                      <Pencil className="inline w-3.5 h-3.5 mr-1" />
                      Editar solicitud
                    </button>
                    <button
                      type="button"
                      className={dangerBtn}
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 className="inline w-3.5 h-3.5 mr-1" />
                      Eliminar borrador
                    </button>
                  </>
                )}
              </div>

              {confirmDelete && r.stage === 'solicitada' && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-amber-950">
                    ¿Confirmas eliminar el borrador <b>{r.folio}</b> ({r.detail.purpose})?
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="bg-red-700 hover:bg-red-800 text-white font-bold px-3 py-1.5 rounded-lg text-sm cursor-pointer"
                      onClick={() => save('delete', {})}
                    >
                      Sí, eliminar borrador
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
                              ? 'Rendicion_de_fondos'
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
                community={community}
                used={new Set(rows.flatMap((x) => x.expenses.map((e) => cleanId(e.id))))}
                onSave={save}
                onNewExpense={onNewExpense}
                onQuickPayAndLink={handleQuickPayAndLink}
                onQuickCreateAndLink={handleQuickCreateAndLink}
                onDownload={download}
                onProof={proof}
              />
            </>
          )
        )}
      </fieldset>
    </section>
  );
}
