import React, { useState } from 'react';

export async function submitCertificateAction(payload) {
  const res = await fetch('/api/certificate-request', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(payload) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.message) throw new Error(data.message || 'No se pudo conectar con el servicio de solicitudes.');
  return data.message;
}

export function CertificateConsent({ id }) {
  const [token, enrollment] = window.location.hash.slice(1).split('.');
  const [delivery,setDelivery] = useState('');
  const [resident,setResident] = useState('');
  const [error,setError] = useState('');
  const [result,setResult] = useState('');
  const [busy,setBusy] = useState(false);
  const choice = (title,value,set) => <label className="block my-4 text-sm font-semibold">{title}
    <select required value={value} onChange={e=>set(e.target.value)} className="block border rounded-xl px-3 py-2 mt-2 w-full">
      <option value="">Selecciona tu decisión</option><option value="yes">Autorizo</option><option value="no">Rechazo</option>
    </select></label>;
  return <main className="min-h-screen bg-slate-50 p-5 grid place-items-center"><section className="max-w-lg bg-white p-7 rounded-2xl shadow">
    <h1 className="font-bold text-xl text-[#0F3D2E]">Autorización del titular</h1>
    {result ? <p role="status" className="mt-4">{result}</p> : <form onSubmit={async e=>{
      e.preventDefault(); if (busy) return; setBusy(true); setError('');
      try { setResult(await submitCertificateAction({action:'decide',id,token,delivery:delivery==='yes',enroll:resident==='yes'})); }
      catch(err){setError(err.message);} finally {setBusy(false);}
    }}>
      <p className="mt-3 text-sm">Revisa el solicitante, el beneficiario y el correo de entrega en el aviso de ARANPRO. La referencia de ese correo debe terminar en <strong>{id.replaceAll('-','').slice(-8)}</strong>.</p>
      {choice('Entrega del certificado a la persona indicada',delivery,setDelivery)}
      {enrollment==='alta' && choice('Incorporación del solicitante al registro de residentes',resident,setResident)}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button disabled={busy} className="bg-[#0F3D2E] text-white px-4 py-2 rounded-xl">{busy?'Guardando…':'Confirmar mi decisión'}</button>
    </form>}
  </section></main>;
}
