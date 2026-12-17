import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FilePlus2, Pencil, Printer, Trash2 } from 'lucide-react';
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
  requestedTotal,
} from './FundRequestSheet';

const control = 'block w-full mt-1 border border-slate-300 rounded-lg px-3 py-2 bg-white text-sm';
const primary = 'bg-[#0f3d2e] hover:bg-[#16523e] text-white font-bold px-4 py-2 rounded-lg disabled:opacity-50 cursor-pointer';
const secondary = 'border border-slate-300 hover:bg-slate-50 rounded-lg bg-white px-3 py-2 text-sm font-bold cursor-pointer';
const dangerBtn = 'border border-red-200 hover:bg-red-50 text-red-700 rounded-lg bg-white px-3 py-2 text-sm font-bold cursor-pointer';
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago' }).format(new Date());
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

function RequestForm({ company, initialRequest = null, onSave, onCancel }) {
  const detail = initialRequest?.detail || {};
  const [items, setItems] = useState(
    detail.items?.length
      ? detail.items.map((row) => ({ concept: row.concept || '', amount: String(row.amount || '') }))
      : [{ concept: '', amount: '' }]
  );
  const [proposedAmount, setProposedAmount] = useState(
    detail.proposedAmount ? String(detail.proposedAmount) : ''
  );

  const total = items.reduce((s, i) => s + Number(i.amount || 0), 0);
  const hasPrefill = Boolean(
    detail.proposedAmount || detail.proposedCheque || detail.proposedDate || detail.proposedNote
  );

  function change(i, key, value) {
    setItems(items.map((row, n) => (n === i ? { ...row, [key]: value } : row)));
  }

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
          placeholder="Ej: Egresos operativos diciembre 2026 y reemplazo de cheque"
          defaultValue={detail.purpose || ''}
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
        hint="Redacta el motivo o contexto de los egresos (por ejemplo, si un cheque reemplaza a otro anulado o el objetivo de las partidas)."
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
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-[#0f3d2e]">Detalle numerado de conceptos y montos</span>
          <button
            type="button"
            className={secondary}
            onClick={() => setItems([...items, { concept: '', amount: '' }])}
          >
            + Agregar concepto
          </button>
        </div>

        {items.map((item, i) => (
          <div
            className="grid grid-cols-[38px_minmax(0,2fr)_minmax(110px,1fr)_auto] gap-2 items-end"
            key={i}
          >
            <div className="h-[38px] flex items-center justify-center rounded-lg bg-emerald-950/10 text-[#0f3d2e] font-black text-xs">
              {String(i + 1).padStart(2, '0')}
            </div>
            <Field
              label={`Concepto y destino ${String(i + 1).padStart(2, '0')}`}
              placeholder="Ej: Mejoramiento del portón del condominio."
              value={item.concept}
              onChange={(e) => change(i, 'concept', e.target.value)}
            />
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

      <details
        open={hasPrefill}
        className="rounded-xl border border-slate-200 bg-white p-3.5"
      >
        <summary className="cursor-pointer text-sm font-bold text-[#0f3d2e]">
          Datos opcionales para pre-llenar el cuadro de Resolución del Comité en el PDF (cheques, fecha u observaciones)
        </summary>
        <p className="text-xs text-slate-500 mt-1 mb-3">
          Si dejas estos campos vacíos, el documento imprimirá líneas en blanco para que el Comité los complete a mano al firmar. Si ya tienes definidos los números de cheque o una constancia, complétalos aquí para que salgan impresos.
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
              placeholder="Ej: El cheque de jardinero reemplaza al anterior que no se pudo cobrar."
              defaultValue={detail.proposedNote || ''}
            />
          </Field>
        </div>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div>
          <b className="text-base text-[#0f3d2e]">Total solicitado: {formatCLP(total)}</b>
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

function ProcessRequest({ r, community, used, onSave, onNewExpense, onDownload, onProof }) {
  const [decision, setDecision] = useState('aprobada');
  const [selectedExpense, setSelectedExpense] = useState('');
  const pool = [...(community.expenses || []), ...(community.historicalExpenses || [])];
  const eligible = pool.filter(
    (e) =>
      e.status === 'pagado' &&
      e.receiptUrl &&
      e.provider &&
      e.documentNumber &&
      !used.has(cleanId(e.id))
  );
  const outstanding = Number(r.delivery?.amount || 0) - renderedTotal(r);
  const submit = (action) => (e) => {
    e.preventDefault();
    onSave(action, Object.fromEntries(new FormData(e.currentTarget)));
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-emerald-50 p-4 border border-emerald-200/70">
        <strong>
          {r.folio} · {r.detail.purpose}
        </strong>
        <p className="text-sm text-slate-700">
          {r.detail.responsible} · {r.detail.date} · Estado: <b className="uppercase">{r.stage}</b>
        </p>
        <p className="text-sm">
          Solicitado {formatCLP(requestedTotal(r))}
          {r.decision && ' · Autorizado ' + formatCLP(r.decision.amount)}
          {r.delivery && ' · Entregado ' + formatCLP(r.delivery.amount)}
        </p>
        {r.delivery && (
          <p className="text-sm">
            {r.delivery.method} {r.delivery.reference} · {r.delivery.bank} · Rendido{' '}
            {formatCLP(renderedTotal(r))} · Saldo por rendir{' '}
            {formatCLP(outstanding - (r.settlement?.returned || 0))}
          </p>
        )}
        {r.signed && (
          <button className="underline text-sm font-bold text-[#0f3d2e] mt-1 cursor-pointer" onClick={onDownload}>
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

      {r.expenses.length > 0 && (
        <ul className="divide-y rounded-xl border border-slate-200 px-4">
          {r.expenses.map((e) => (
            <li key={e.id} className="py-2.5 flex gap-2 justify-between text-sm">
              <span>
                <b>{e.concept}</b> · {e.provider} · Doc. {e.documentNumber} · {formatCLP(e.amount)}{' '}
                {e.matches === false && (
                  <strong className="text-amber-800">Difiere de la nómina actual</strong>
                )}{' '}
                <button className="underline text-[#0f3d2e] font-semibold cursor-pointer" onClick={() => onProof(e.id)}>
                  Ver respaldo
                </button>
              </span>
              {r.stage === 'por rendir' && (
                <button
                  className="underline text-red-700 cursor-pointer"
                  onClick={() => onSave('unlink', { expenseId: e.id })}
                >
                  Desvincular
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {r.stage === 'por rendir' && (
        <>
          <form className="space-y-3 rounded-xl border border-slate-200 p-4" onSubmit={submit('link')}>
            <h3 className="font-bold text-[#0f3d2e]">Conciliar y rendir con comprobante de gasto común</h3>
            <p className="text-sm text-slate-600">
              Elige un gasto pagado de la nómina del gasto común o del histórico. Si aún no existe en la nómina, regístralo con su boleta, factura o recibo y luego vincúlalo aquí.
            </p>
            <button type="button" onClick={() => onNewExpense(r)} className={secondary}>
              + Registrar gasto común con respaldo
            </button>
            <Field label="Gasto respaldado en nómina">
              <select
                className={control}
                required
                name="expenseId"
                value={selectedExpense}
                onChange={(e) => setSelectedExpense(e.target.value)}
              >
                <option value="">Seleccionar gasto pagado</option>
                {eligible.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.date} · {e.provider} · {e.documentNumber} · {formatCLP(e.amount)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Imputar a la partida autorizada">
              <select className={control} name="concept">
                {r.detail.items.map((i, n) => (
                  <option key={n} value={i.concept}>
                    {String(n + 1).padStart(2, '0')} · {i.concept} ({formatCLP(i.amount)})
                  </option>
                ))}
              </select>
            </Field>
            <button className={primary} disabled={!eligible.some((e) => e.id === selectedExpense)}>
              Vincular comprobante a la solicitud
            </button>
          </form>

          <details className="border border-slate-200 rounded-xl p-4">
            <summary className="font-bold cursor-pointer text-[#0f3d2e]">
              Conciliar con cartola bancaria y cerrar rendición
            </summary>
            <form onSubmit={submit('close')} className="mt-3 space-y-3">
              <p className="text-sm text-slate-600">
                Contrasta el cargo de {formatCLP(r.delivery.amount)} con{' '}
                {r.delivery.method.toLowerCase()} {r.delivery.reference} en {r.delivery.bank}.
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
              {outstanding > 0 && (
                <Field label="N.º de operación del reintegro" name="returnRef" />
              )}
              <button className={primary}>Cerrar rendición conciliada</button>
            </form>
          </details>
        </>
      )}
    </div>
  );
}

export default function FundRequestsPanel({ community, company, onNewExpense, onUpdateCommunity }) {
  const [rows, setRows] = useState([]);
  const [active, setActive] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState('');
  const locked = useRef(false);
  const communityRef = useRef(community);
  communityRef.current = community;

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
      const payload =
        action === 'create' ? data : { ...data, id: r.id, revision: r.revision };
      const id = await fundRequestAction(community.id, action, payload, makeContext());
      setCreating(false);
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

  return (
    <section className="space-y-4 bg-white p-5 rounded-2xl border border-slate-200">
      <header className="flex justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-black text-xl text-[#0f3d2e]">Fondos por rendir y autorización de egresos</h2>
          <p className="text-sm text-slate-600">
            Solicitudes formales numeradas al Comité, entrega de fondos y conciliación con gastos comunes.
          </p>
        </div>
        <div className="flex gap-2 items-start">
          <button onClick={refresh} className={secondary} disabled={busy}>
            Actualizar
          </button>
          <button
            className={primary}
            disabled={loading || busy}
            onClick={() => {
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
        <p role="alert" className="text-red-800 bg-red-50 border border-red-200 p-3 rounded-lg text-sm font-medium">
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
          <p className="text-sm text-slate-500">Aún no hay solicitudes registradas para esta comunidad.</p>
        )}

        {creating ? (
          <RequestForm
            company={company}
            onSave={save}
            onCancel={() => setCreating(false)}
          />
        ) : editing && r ? (
          <RequestForm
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
                used={new Set(rows.flatMap((x) => x.expenses.map((e) => e.id)))}
                onSave={save}
                onNewExpense={onNewExpense}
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
