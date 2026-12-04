import { unitDocumentName } from '../../utils/unitDocumentName.js';
import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../../services/supabase';
import { onlineSyncService } from '../../services/onlineSyncService';
import { formatCLP } from '../../utils/formatters';

export const debtFields = {
  previousDebt:'Saldo anterior', currentCharge:'Gasto del mes', extraCharge:'Cobro extra', creditBalance:'Saldo a favor'
};
const evidenceTypes = ['Regularización por conciliación','Condonación','Registro de deuda','Corrección de cobro'];
const supported = {'application/pdf':'PDF','image/jpeg':'JPG','image/png':'PNG'};
const localDate = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago'}).format(new Date());
function readAttachment(file) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(',')[1]);
    reader.onerror=()=>reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}
async function request(community,unit,action,data={}) {
  const login=onlineSyncService.getStaffCredentials();
  if (!supabase || !login?.rut || !login.password) throw new Error('Ingresa en línea con tu cuenta administradora.');
  const result=await supabase.rpc('aranpro_unit_debt_evidence',{
    p_rut:login.rut,p_password:login.password,p_community:community,p_unit:unit,p_action:action,p_data:data
  });
  if(result.error) throw new Error(result.error.code==='PGRST202'?'Falta activar el expediente de deuda en Supabase.':result.error.message);
  return result.data;
}
function Amounts({before,after}) {
  return Object.entries(after).map(([field,amount])=><p key={field}>{debtFields[field]} · {formatCLP(before[field])} → <strong>{formatCLP(amount)}</strong></p>);
}
export default function UnitDebtEvidenceDialog({community,task,onClose,onSaved}) {
  const {communityId,unit,changes,before,period}=task;
  const historical=!Object.keys(changes).length;
  const [history,setHistory]=useState(null);
  const [kind,setKind]=useState('Regularización por conciliación');
  const [date,setDate]=useState(localDate);
  const [reason,setReason]=useState('');
  const [amount,setAmount]=useState('');
  const [file,setFile]=useState(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const inProgress=useRef(false);
  const requestId=useRef(crypto.randomUUID());
  useEffect(()=>{
    let active=true;
    request(communityId,unit.id,'list').then(items=>{if(active)setHistory(items);}).catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[communityId,unit.id]);
  async function download(id) {
    try {
      const doc=await request(communityId,unit.id,'download',{id});
      const blob=new Blob([Uint8Array.from(atob(doc.content),c=>c.charCodeAt(0))],{type:doc.mime});
      const href=URL.createObjectURL(blob), link=document.createElement('a');
      const ext = {'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg'}[doc.mime];
      const base = String(doc.filename || 'Respaldo_de_deuda').replace(/\.(pdf|png|jpe?g)$/i, '');
      link.href=href;link.download=unitDocumentName(base,community,unit) + '.' + ext;link.click();setTimeout(()=>URL.revokeObjectURL(href),30000);
    } catch(err){setError(err.message);}
  }
  async function save(e) {
    e.preventDefault();if(inProgress.current)return;
    if(!file || !supported[file.type] || !file.size || file.size>5242880) {setError('Selecciona un PDF, JPG o PNG de hasta 5 MB.');return;}
    inProgress.current=true;setBusy(true);setError('');
    try {
      const patch={...task.pendingUnitChanges};
      delete patch.paid;
      for(const field of Object.keys(changes)) delete patch[field];
      const expected=Object.fromEntries(Object.keys(patch).map(field=>[field,unit[field]??null]));
      const saved=await request(communityId,unit.id,'save',{id:requestId.current,kind,date,reason,amount:historical?amount:'',historical,
        period:period??null,baseRevision:unit.debtAdjustmentRevision||0,before,changes,patch,expected,filename:file.name,mime:file.type,content:await readAttachment(file)});
      onSaved(saved);
    } catch(err){setError(err.message);} finally {inProgress.current=false;setBusy(false);}
  }
  const control='mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2';
  return <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/70 p-4">
    <section role="dialog" aria-modal="true" aria-labelledby="debt-proof-title" className="w-full max-w-xl max-h-[90dvh] overflow-auto rounded-2xl bg-white shadow-xl">
      <header className="flex items-center justify-between bg-[#0F3D2E] text-white p-5">
        <h2 id="debt-proof-title" className="font-bold">Expediente de deuda · Unidad {unit.number}</h2>
        <button type="button" disabled={busy} onClick={onClose}>Cerrar</button></header>
      <form onSubmit={save} className="p-5 space-y-4 text-sm"><fieldset disabled={busy} className="space-y-3">
        <h3 className="font-bold">{historical?'Respaldar un ajuste ya aplicado':'Respaldar y aplicar ajuste'}</h3>
        <div className="rounded-xl bg-emerald-50 p-3">{historical?'El documento se agregará al expediente. La deuda y los pagos conservarán sus valores actuales.':<Amounts before={before} after={changes}/>}</div>
        <div className="grid sm:grid-cols-2 gap-3"><label>Tipo de movimiento<select className={control} value={kind} onChange={e=>setKind(e.target.value)}>{evidenceTypes.map(k=><option key={k}>{k}</option>)}</select></label>
        <label>Fecha del ajuste<input required className={control} type="date" value={date} onChange={e=>setDate(e.target.value)}/></label></div>
        {historical && <label className="block">Monto del ajuste según respaldo (opcional, CLP)<input className={control} type="number" min="0" step="1" value={amount} onChange={e=>setAmount(e.target.value)}/></label>}
        <label className="block">Motivo del movimiento<textarea required maxLength={2500} className={control} value={reason} onChange={e=>setReason(e.target.value)}/></label>
        <label className="block">Informe, acta o fotografía · PDF, JPG o PNG, hasta 5 MB<input className={control} required type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={e=>setFile(e.target.files[0])}/></label>
        <button className="w-full rounded-xl bg-[#0F3D2E] p-3 font-bold text-white">{busy?'Guardando…':historical?'Guardar solo el respaldo':'Guardar ajuste y respaldo'}</button>
      </fieldset>{error && <p className="text-red-700" role="alert">{error}</p>}</form>
      <section className="border-t p-5 text-sm"><h3 className="font-bold mb-3">Historial de ajustes documentados</h3>
        {history?.length===0 && <p>Aún no hay respaldos para esta unidad.</p>}
        {history?.map(entry=><article key={entry.id} className="border-t py-3 space-y-1">
          <strong>{entry.date} · {entry.kind}</strong><p>{entry.actor}{entry.historical?' · Registrado posteriormente':''}</p>
          <Amounts before={entry.before} after={entry.after}/>{entry.amount!=null && <p>Monto documentado · {formatCLP(entry.amount)}</p>}
          <p className="whitespace-pre-wrap">{entry.reason}</p><button onClick={()=>download(entry.id)} className="text-emerald-800 underline">Descargar {entry.filename}</button>
        </article>)}</section>
    </section></div>;
}
