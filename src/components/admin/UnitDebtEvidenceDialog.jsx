import { unitDocumentName } from '../../utils/unitDocumentName.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { supabase } from '../../services/supabase';
import { onlineSyncService } from '../../services/onlineSyncService';
import { formatCLP } from '../../utils/formatters';
import { getUnitFinancials } from '../../utils/unitFinancials';

export const debtFields = {
  previousDebt: 'Saldo anterior',
  currentCharge: 'Gasto del mes',
  extraCharge: 'Cobro extra',
  creditBalance: 'Saldo a favor',
};

const evidenceTypes = [
  'Corrección de cobro',
  'Regularización por conciliación',
  'Condonación',
  'Registro de deuda',
];

const supported = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
};

const localDate = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago' }).format(new Date());

function readAttachment(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

async function rpcRequest(community, unit, action, data = {}) {
  const login = onlineSyncService.getStaffCredentials();
  if (!supabase || !login?.rut || !login.password) {
    throw new Error('Ingresa en línea con tu cuenta administradora.');
  }
  const result = await supabase.rpc('aranpro_unit_debt_evidence', {
    p_rut: login.rut,
    p_password: login.password,
    p_community: community,
    p_unit: unit,
    p_action: action,
    p_data: data,
  });
  if (result.error) {
    throw new Error(
      result.error.code === 'PGRST202'
        ? 'Falta activar el expediente de deuda en Supabase.'
        : result.error.message
    );
  }
  return result.data;
}

function Amounts({ before = {}, after = {} }) {
  const entries = Object.entries(after || {});
  if (!entries.length) return null;
  return entries.map(([field, amount]) => (
    <p key={field}>
      {debtFields[field] || field} · {formatCLP(Number(before?.[field] || 0))} →{' '}
      <strong>{formatCLP(Number(amount || 0))}</strong>
    </p>
  ));
}

export default function UnitDebtEvidenceDialog({
  community,
  company,
  task,
  onClose,
  onSaved,
}) {
  const { communityId, period } = task;
  // Usamos siempre la versión viva de la unidad en la comunidad para reflejar ediciones al instante
  const liveUnit = useMemo(() => {
    return (
      (community?.units || []).find((u) => u.id === task.unit.id) || task.unit
    );
  }, [community?.units, task.unit]);

  // Valores editables en directo dentro del mismo Expediente de Deuda
  const [draftBalances, setDraftBalances] = useState(() => ({
    previousDebt: String(
      task.changes?.previousDebt !== undefined
        ? task.changes.previousDebt
        : Number(liveUnit.previousDebt || 0)
    ),
    currentCharge: String(
      task.changes?.currentCharge !== undefined
        ? task.changes.currentCharge
        : Number(liveUnit.currentCharge || 0)
    ),
    extraCharge: String(
      task.changes?.extraCharge !== undefined
        ? task.changes.extraCharge
        : Number(liveUnit.extraCharge || 0)
    ),
    creditBalance: String(
      task.changes?.creditBalance !== undefined
        ? task.changes.creditBalance
        : Number(liveUnit.creditBalance || 0)
    ),
  }));

  const [remoteHistory, setRemoteHistory] = useState([]);
  const [editingEntryId, setEditingEntryId] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [kind, setKind] = useState(
    Object.keys(task.changes || {}).length
      ? 'Corrección de cobro'
      : 'Regularización por conciliación'
  );
  const [date, setDate] = useState(localDate);
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const inProgress = useRef(false);
  const requestId = useRef(crypto.randomUUID());

  useEffect(() => {
    let active = true;
    rpcRequest(communityId, liveUnit.id, 'list')
      .then((items) => {
        if (active && Array.isArray(items)) setRemoteHistory(items);
      })
      .catch(() => {
        // Si está offline o la función aún no está en Supabase, operamos con el historial del workspace
        if (active) setRemoteHistory([]);
      });
    return () => {
      active = false;
    };
  }, [communityId, liveUnit.id]);

  // Calcula dinámicamente qué campos de deuda están cambiando respecto al estado actual de la unidad
  const { activeBefore, activeChanges } = useMemo(() => {
    const beforeObj = {};
    const changesObj = {};
    for (const field of Object.keys(debtFields)) {
      const currentVal = Math.max(0, Math.round(Number(liveUnit[field] || 0)));
      const nextVal = Math.max(0, Math.round(Number(draftBalances[field] || 0)));
      if (nextVal !== currentVal) {
        beforeObj[field] = currentVal;
        changesObj[field] = nextVal;
      }
    }
    return { activeBefore: beforeObj, activeChanges: changesObj };
  }, [liveUnit, draftBalances]);

  const hasBalanceChanges = Object.keys(activeChanges).length > 0;

  // Historial unificado (entradas remotas + entradas locales + ediciones/eliminaciones aplicadas)
  const history = useMemo(() => {
    const overrides = liveUnit.debtEvidenceOverrides || {};
    const localEntries = Array.isArray(liveUnit.debtEvidenceLog)
      ? liveUnit.debtEvidenceLog
      : [];
    const seen = new Set();
    const merged = [];

    for (const entry of [...localEntries, ...remoteHistory]) {
      if (!entry?.id || seen.has(entry.id)) continue;
      seen.add(entry.id);
      const ov = overrides[entry.id];
      if (ov?.deleted) continue;
      merged.push(ov ? { ...entry, ...ov } : entry);
    }

    return merged.sort((a, b) =>
      String(b.recordedAt || b.date || '').localeCompare(
        String(a.recordedAt || a.date || '')
      )
    );
  }, [remoteHistory, liveUnit.debtEvidenceLog, liveUnit.debtEvidenceOverrides]);

  async function download(entry) {
    try {
      if (entry.localAttachmentData) {
        const blob = new Blob(
          [Uint8Array.from(atob(entry.localAttachmentData), (c) => c.charCodeAt(0))],
          { type: entry.mime || 'application/pdf' }
        );
        const href = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const ext =
          { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' }[
            entry.mime
          ] || 'pdf';
        const base = String(entry.filename || 'Respaldo_de_deuda').replace(
          /\.(pdf|png|jpe?g)$/i,
          ''
        );
        link.href = href;
        link.download = unitDocumentName(base, community, liveUnit) + '.' + ext;
        link.click();
        setTimeout(() => URL.revokeObjectURL(href), 30000);
        return;
      }
      const doc = await rpcRequest(communityId, liveUnit.id, 'download', {
        id: entry.id,
      });
      const blob = new Blob(
        [Uint8Array.from(atob(doc.content), (c) => c.charCodeAt(0))],
        { type: doc.mime }
      );
      const href = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const ext = {
        'application/pdf': 'pdf',
        'image/png': 'png',
        'image/jpeg': 'jpg',
      }[doc.mime];
      const base = String(doc.filename || 'Respaldo_de_deuda').replace(
        /\.(pdf|png|jpe?g)$/i,
        ''
      );
      link.href = href;
      link.download = unitDocumentName(base, community, liveUnit) + '.' + ext;
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 30000);
    } catch (err) {
      setError(err.message);
    }
  }

  function startEditEntry(entry) {
    setEditingEntryId(entry.id);
    setKind(entry.kind || 'Corrección de cobro');
    setDate(String(entry.date || localDate()).slice(0, 10));
    setReason(entry.reason || '');
    setAmount(entry.amount != null ? String(entry.amount) : '');
    setFile(null);
    setError('');
    setNotice('');
  }

  function cancelEditEntry() {
    setEditingEntryId('');
    setReason('');
    setAmount('');
    setFile(null);
    setError('');
  }

  function handleDeleteEntry(entryId) {
    const nextOverrides = {
      ...(liveUnit.debtEvidenceOverrides || {}),
      [entryId]: {
        ...(liveUnit.debtEvidenceOverrides?.[entryId] || {}),
        deleted: true,
        deletedAt: new Date().toISOString(),
      },
    };
    const nextLocalLog = (liveUnit.debtEvidenceLog || []).filter(
      (x) => x.id !== entryId
    );
    setConfirmDeleteId('');
    if (editingEntryId === entryId) cancelEditEntry();
    onSaved({
      keepOpen: true,
      unitUpdates: {
        debtEvidenceOverrides: nextOverrides,
        debtEvidenceLog: nextLocalLog,
      },
    });
    setNotice('Registro eliminado del historial de la unidad.');
  }

  async function save(e) {
    e.preventDefault();
    if (inProgress.current) return;

    if (file && (!supported[file.type] || !file.size || file.size > 5242880)) {
      setError('El archivo opcional debe ser un PDF, JPG o PNG de hasta 5 MB.');
      return;
    }

    if (!editingEntryId && !hasBalanceChanges && !file && !String(amount).trim()) {
      setError(
        'Modifica alguno de los montos de deuda arriba, ingresa un monto documentado o adjunta un archivo de respaldo.'
      );
      return;
    }

    inProgress.current = true;
    setBusy(true);
    setError('');
    setNotice('');

    try {
      const actorName =
        company?.adminName ||
        company?.administratorName ||
        'Administración ARANPRO';
      const parsedDocAmount =
        String(amount ?? '').trim() !== ''
          ? Math.max(0, Math.round(Number(amount || 0)))
          : null;

      const baseUnitChanges = {
        ...(task.pendingUnitChanges || {}),
      };
      delete baseUnitChanges.paid;
      for (const f of Object.keys(debtFields)) {
        delete baseUnitChanges[f];
      }

      const nextRev =
        Math.max(Number(liveUnit.debtAdjustmentRevision || 0), remoteHistory.length) +
        (hasBalanceChanges ? 1 : 0);

      const mergedUnitCandidate = {
        ...liveUnit,
        ...baseUnitChanges,
        ...activeChanges,
      };
      const fin = getUnitFinancials(mergedUnitCandidate);

      // CASO A: Edición de un registro ya existente en el Historial
      if (editingEntryId) {
        const existingEntry = history.find((h) => h.id === editingEntryId);
        let attachmentFields = {};
        if (file) {
          attachmentFields = {
            filename: file.name,
            mime: file.type,
            localAttachmentData: await readAttachment(file),
          };
        }

        const patchEntry = {
          kind,
          date,
          reason: reason.trim(),
          amount: parsedDocAmount,
          ...(hasBalanceChanges
            ? { before: activeBefore, after: activeChanges, historical: false }
            : {}),
          ...attachmentFields,
          editedAt: new Date().toISOString(),
          actor: actorName,
        };

        const isLocalOnly = (liveUnit.debtEvidenceLog || []).some(
          (x) => x.id === editingEntryId
        );
        const nextLocalLog = isLocalOnly
          ? (liveUnit.debtEvidenceLog || []).map((x) =>
              x.id === editingEntryId ? { ...x, ...patchEntry } : x
            )
          : liveUnit.debtEvidenceLog || [];

        const nextOverrides = isLocalOnly
          ? liveUnit.debtEvidenceOverrides || {}
          : {
              ...(liveUnit.debtEvidenceOverrides || {}),
              [editingEntryId]: {
                ...(existingEntry || {}),
                ...(liveUnit.debtEvidenceOverrides?.[editingEntryId] || {}),
                ...patchEntry,
              },
            };

        const unitUpdates = {
          ...baseUnitChanges,
          ...(hasBalanceChanges
            ? {
                ...activeChanges,
                paid: fin.isFullyPaid,
                debtAdjustmentRevision: nextRev,
              }
            : {}),
          debtEvidenceLog: nextLocalLog,
          debtEvidenceOverrides: nextOverrides,
        };

        setEditingEntryId('');
        setReason('');
        setAmount('');
        setFile(null);

        onSaved({
          keepOpen: !task.pendingUnitChanges,
          unitUpdates,
        });
        setNotice('Ajuste y monto actualizados correctamente.');
        return;
      }

      // CASO B: Nuevo ajuste o respaldo
      // Si adjuntó archivo, intentamos guardar también en la tabla de evidencia de Supabase;
      // si no adjuntó archivo (corrección rápida de monto) o si hay desfase de revisión en nube,
      // guardamos de inmediato en el expediente sincronizado del workspace sin bloquear al administrador.
      let savedViaRpc = false;
      if (file) {
        try {
          const contentBase64 = await readAttachment(file);
          const expected = Object.fromEntries(
            Object.keys(baseUnitChanges).map((field) => [
              field,
              liveUnit[field] ?? null,
            ])
          );
          const rpcRes = await rpcRequest(communityId, liveUnit.id, 'save', {
            id: requestId.current,
            kind,
            date,
            reason: reason.trim(),
            amount: !hasBalanceChanges && parsedDocAmount != null ? String(parsedDocAmount) : '',
            historical: !hasBalanceChanges,
            period: period ?? community?.activePeriod ?? null,
            baseRevision: Number(liveUnit.debtAdjustmentRevision || 0),
            before: activeBefore,
            changes: activeChanges,
            patch: baseUnitChanges,
            expected,
            filename: file.name,
            mime: file.type,
            content: contentBase64,
          });
          savedViaRpc = true;
          requestId.current = crypto.randomUUID();
          const refreshed = await rpcRequest(
            communityId,
            liveUnit.id,
            'list'
          ).catch(() => null);
          if (Array.isArray(refreshed)) setRemoteHistory(refreshed);

          const unitUpdates = {
            ...baseUnitChanges,
            ...(hasBalanceChanges
              ? {
                  ...activeChanges,
                  paid: fin.isFullyPaid,
                  debtAdjustmentRevision:
                    rpcRes?.unit?.debtAdjustmentRevision ?? nextRev,
                }
              : {}),
          };
          onSaved({ keepOpen: false, unitUpdates });
          return;
        } catch {
          // Fallback limpio al expediente del workspace para nunca bloquear la corrección
          savedViaRpc = false;
        }
      }

      if (!savedViaRpc) {
        const localEntry = {
          id: crypto.randomUUID(),
          date,
          recordedAt: new Date().toISOString(),
          kind,
          reason: reason.trim(),
          actor: actorName,
          historical: !hasBalanceChanges,
          before: activeBefore,
          after: activeChanges,
          amount: parsedDocAmount,
          ...(file
            ? {
                filename: file.name,
                mime: file.type,
                localAttachmentData: await readAttachment(file),
              }
            : {}),
        };

        const unitUpdates = {
          ...baseUnitChanges,
          ...(hasBalanceChanges
            ? {
                ...activeChanges,
                paid: fin.isFullyPaid,
                debtAdjustmentRevision: nextRev,
              }
            : {}),
          debtEvidenceLog: [localEntry, ...(liveUnit.debtEvidenceLog || [])],
        };

        onSaved({ keepOpen: false, unitUpdates });
      }
    } catch (err) {
      setError(err.message || 'No se pudo guardar la corrección.');
    } finally {
      inProgress.current = false;
      setBusy(false);
    }
  }

  const control =
    'mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm';

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/75 backdrop-blur-xs p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="debt-proof-title"
        className="w-full max-w-2xl max-h-[92dvh] overflow-auto rounded-3xl bg-white shadow-2xl border border-slate-200"
      >
        <header className="flex items-center justify-between bg-[#0F3D2E] text-white px-6 py-4 border-b border-[#D4B895]/30 sticky top-0 z-10">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#D4B895] block">
              {community?.name || 'Comunidad'} · {liveUnit.owner || 'Titular'}
            </span>
            <h2 id="debt-proof-title" className="font-black text-base">
              Expediente y Corrección de Deuda · Unidad {liveUnit.number}
            </h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
          >
            Cerrar
          </button>
        </header>

        <form onSubmit={save} className="p-6 space-y-4 text-sm">
          <fieldset disabled={busy} className="space-y-4">
            {/* BLOQUE 1: EDICIÓN DIRECTA DE LOS MONTOS DE DEUDA Y COBRO DE LA UNIDAD */}
            <div className="rounded-2xl border-2 border-[#0F3D2E]/20 bg-slate-50/80 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="font-black text-xs uppercase tracking-wider text-[#0F3D2E]">
                  1. Editar o corregir montos vigentes de la Unidad {liveUnit.number}
                </h3>
                <span className="text-[11px] text-slate-500">
                  Modifica directamente el monto que necesites corregir
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div>
                  <label className="font-bold text-rose-700 block mb-1">
                    Saldo Anterior ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={draftBalances.previousDebt}
                    onChange={(e) =>
                      setDraftBalances({
                        ...draftBalances,
                        previousDebt: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-rose-300 bg-white font-mono font-black text-rose-700"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Gasto del Mes ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={draftBalances.currentCharge}
                    onChange={(e) =>
                      setDraftBalances({
                        ...draftBalances,
                        currentCharge: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="font-bold text-amber-800 block mb-1">
                    Cobro Extra ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={draftBalances.extraCharge}
                    onChange={(e) =>
                      setDraftBalances({
                        ...draftBalances,
                        extraCharge: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono font-bold text-amber-800"
                  />
                </div>
                <div>
                  <label className="font-bold text-emerald-800 block mb-1">
                    Saldo a Favor ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={draftBalances.creditBalance}
                    onChange={(e) =>
                      setDraftBalances({
                        ...draftBalances,
                        creditBalance: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono font-bold text-emerald-800"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 p-3 text-xs text-emerald-950">
                {hasBalanceChanges ? (
                  <div className="space-y-0.5">
                    <strong className="block text-[#0F3D2E] mb-1">
                      Cambio que se aplicará al guardar:
                    </strong>
                    <Amounts before={activeBefore} after={activeChanges} />
                  </div>
                ) : (
                  <p>
                    {editingEntryId
                      ? 'Estás editando un registro del historial. Si también necesitas corregir el Saldo Anterior u otro monto vigente de la unidad, cámbialo arriba.'
                      : 'Si deseas corregir el Saldo Anterior u otro monto de la unidad, edítalo directamente en las casillas superiores.'}
                  </p>
                )}
              </div>
            </div>

            {/* BLOQUE 2: DATOS DEL AJUSTE / CORRECCIÓN Y RESPALDO OPCIONAL */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-xs uppercase tracking-wider text-[#0F3D2E]">
                  {editingEntryId
                    ? '2. Editando registro seleccionado del historial'
                    : hasBalanceChanges
                      ? '2. Motivo de la corrección o ajuste de deuda'
                      : '2. Registrar constancia o respaldo en el expediente'}
                </h3>
                {editingEntryId && (
                  <button
                    type="button"
                    onClick={cancelEditEntry}
                    className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                  >
                    Cancelar edición de registro
                  </button>
                )}
              </div>

              <div className="grid sm:grid-cols-2 gap-3 text-xs font-semibold text-slate-700">
                <label>
                  Tipo de movimiento
                  <select
                    className={control}
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                  >
                    {evidenceTypes.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Fecha del ajuste
                  <input
                    required
                    className={control}
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </label>
              </div>

              {(!hasBalanceChanges || editingEntryId) && (
                <label className="block text-xs font-semibold text-slate-700">
                  Monto del ajuste documentado (opcional, CLP)
                  <input
                    className={control}
                    type="number"
                    min="0"
                    step="1"
                    placeholder="Ej: 47277"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </label>
              )}

              <label className="block text-xs font-semibold text-slate-700">
                Motivo de la corrección o movimiento *
                <textarea
                  required
                  rows={2}
                  maxLength={2500}
                  placeholder="Ej: Corrección de monto de saldo anterior digitado por error en Casa 4."
                  className={control}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Informe, acta o comprobante (Opcional · PDF, JPG o PNG, hasta 5 MB)
                <input
                  className={control}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>

              <button className="w-full rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] p-3 font-black text-white text-sm cursor-pointer">
                {busy
                  ? 'Guardando…'
                  : editingEntryId
                    ? hasBalanceChanges
                      ? 'Guardar corrección de registro y actualizar saldo'
                      : 'Guardar cambios del registro'
                    : hasBalanceChanges
                      ? 'Aplicar corrección de deuda y guardar en expediente'
                      : 'Guardar registro en expediente'}
              </button>
            </div>
          </fieldset>

          {error && (
            <p
              className="text-rose-800 bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs font-semibold"
              role="alert"
            >
              {error}
            </p>
          )}
          {notice && (
            <p
              className="text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs font-semibold"
              role="status"
            >
              {notice}
            </p>
          )}
        </form>

        {/* BLOQUE 3: HISTORIAL CON BOTONES PARA EDITAR O ELIMINAR AJUSTES */}
        <section className="border-t border-slate-200 px-6 py-5 text-sm bg-slate-50/50">
          <h3 className="font-black text-xs uppercase tracking-wider text-[#0F3D2E] mb-3">
            Historial de ajustes documentados ({history.length})
          </h3>

          {history.length === 0 && (
            <p className="text-xs text-slate-500">
              Aún no hay ajustes registrados para esta unidad.
            </p>
          )}

          <div className="space-y-3">
            {history.map((entry) => (
              <article
                key={entry.id}
                className={`rounded-2xl border p-3.5 bg-white space-y-1.5 text-xs ${
                  editingEntryId === entry.id
                    ? 'border-2 border-[#0F3D2E]'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <strong className="text-slate-900 text-sm">
                      {entry.date} · {entry.kind}
                    </strong>
                    <p className="text-[11px] text-slate-500">
                      {entry.actor}
                      {entry.historical ? ' · Constancia documental' : ''}
                      {entry.editedAt ? ' · (Editado)' : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditEntry(entry)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-[#0F3D2E] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(entry.id)}
                      className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                      title="Eliminar registro"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <Amounts before={entry.before} after={entry.after} />

                {entry.amount != null && (
                  <p className="font-semibold text-[#0F3D2E]">
                    Monto documentado · {formatCLP(entry.amount)}
                  </p>
                )}

                <p className="whitespace-pre-wrap text-slate-700">{entry.reason}</p>

                {entry.filename && (
                  <button
                    type="button"
                    onClick={() => download(entry)}
                    className="text-[#0F3D2E] font-bold underline cursor-pointer pt-0.5 inline-block"
                  >
                    Descargar {entry.filename}
                  </button>
                )}

                {confirmDeleteId === entry.id && (
                  <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-300 flex items-center justify-between gap-2">
                    <span className="font-bold text-amber-950">
                      ¿Eliminar este registro del historial?
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(entry.id)}
                        className="px-2.5 py-1 rounded-lg bg-rose-700 text-white font-bold cursor-pointer"
                      >
                        Sí, eliminar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId('')}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 font-bold cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      </section>
    </div>
  );
}
