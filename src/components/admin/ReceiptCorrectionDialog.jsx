import React, { useState } from 'react';
import { formatCLP } from '../../utils/formatters';

export function ReceiptCorrectionDialog({ payment, removing, onSave, onClose }) {
  const [fields, setFields] = useState({
    amount: payment.amount, date: payment.date?.slice(0, 10) || '',
    owner: payment.owner || '', transferNumber: payment.transferNumber || '', notes: payment.notes || ''
  });
  const [error, setError] = useState('');
  const label = removing ? 'Eliminar recibo' : 'Editar recibo';
  const inputs = [
    ['amount', 'Monto recibido (CLP)', 'number'], ['date', 'Fecha del pago', 'date'],
    ['owner', 'A nombre de', 'text'], ['transferNumber', 'N.º de operación', 'text']
  ];
  function submit(event) {
    event.preventDefault();
    const message = onSave(removing ? null : fields);
    if (message) setError(message);
    else onClose();
  }
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-4"
      onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
      <form role="dialog" aria-modal="true" aria-labelledby="receipt-action-title" onSubmit={submit}
        className="max-h-[90vh] w-full max-w-md overflow-auto rounded-2xl bg-white p-6 shadow-xl">
        <h2 id="receipt-action-title" className="text-lg font-bold text-[#103f32]">{label}</h2>
        <p className="mt-2 text-sm font-semibold">{payment.receiptFolio} · Unidad {payment.unitNumber} · {formatCLP(payment.amount)}</p>
        {removing ? <p className="my-4 text-sm">Se retirará este recibo del historial y se descontarán {formatCLP(payment.amount)} del total abonado por la unidad. Su saldo se recalculará.</p> :
          <div className="my-4 grid grid-cols-2 gap-3">
            {inputs.map(([key, text, type]) => <label key={key} className="text-xs font-semibold text-slate-700">{text}
              <input type={type} value={fields[key]} autoFocus={key === 'amount'} min={key === 'amount' ? '1' : undefined}
                step={key === 'amount' ? '1' : undefined} required={key === 'amount' || key === 'date'}
                onChange={e => setFields({ ...fields, [key]: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm" />
            </label>)}
            <label className="col-span-2 text-xs font-semibold text-slate-700">Observaciones
              <textarea value={fields.notes} onChange={e => setFields({ ...fields, notes: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm" />
            </label>
          </div>}
        {error && <p role="alert" className="my-3 text-sm text-red-700">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button autoFocus={removing} type="button" onClick={onClose} className="rounded-lg border px-3 py-2 text-sm">Cancelar</button>
          <button type="submit" className={`rounded-lg px-3 py-2 text-sm font-bold text-white ${removing ? 'bg-red-700' : 'bg-[#103f32]'}`}>
            {removing ? 'Eliminar y ajustar saldo' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </div>
  );
}
