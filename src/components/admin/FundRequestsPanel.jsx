import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FilePlus2, Printer } from 'lucide-react';
import { fundRequestAction } from '../../services/fundRequests';
import { formatCLP } from '../../utils/formatters';
import { printDocumentDirectly } from '../../utils/printDocument';
import { FundRequestSheet, requestedTotal, renderedTotal } from './FundRequestSheet';

const control = 'block w-full mt-1 border border-slate-300 rounded-lg px-3 py-2 bg-white text-sm';
const primary = 'bg-[#0f3d2e] text-white font-bold px-4 py-2 rounded-lg disabled:opacity-50';
const secondary = 'border border-slate-300 rounded-lg bg-white px-3 py-2 text-sm font-bold';
const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago'}).format(new Date());
const cleanId = id => String(id).replace(/^hexp-/,'');
const readPDF = file => new Promise((resolve,reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.split(',')[1]);
  reader.onerror = () => reject(new Error('No se pudo leer el PDF.'));
  reader.readAsDataURL(file);
});
function Field({label, children, ...props}) {
  return <label className="block text-sm font-semibold">{label}{children || <input className={control} required {...props}/>}</label>;
}
function NewRequest({company,onSave,onCancel}) {
  const [items,setItems] = useState([{concept:'',amount:''}]);
  function change(i,key,value) {setItems(items.map((row,n)=>n===i?{...row,[key]:value}:row));}
  return <form className="space-y-4" onSubmit={e=>{e.preventDefault();onSave('create',{...Object.fromEntries(new FormData(e.currentTarget)),items,id:crypto.randomUUID()});}}>
    <h3 className="font-bold text-lg">Nueva solicitud al comité</h3>
    <div className="grid sm:grid-cols-2 gap-3"><Field label="Fecha de solicitud" type="date" name="date" defaultValue={today()}/>
    <Field label="Responsable de rendir" name="responsible" defaultValue={company?.adminName}/></div>
    <Field label="¿Para qué se solicitan los fondos?" name="purpose"/>
    {items.map((item,i)=><div className="grid grid-cols-[minmax(0,2fr)_minmax(90px,1fr)_auto] gap-2 items-end" key={i}>
      <Field label={'Concepto '+(i+1)} value={item.concept} onChange={e=>change(i,'concept',e.target.value)}/>
      <Field label="Monto CLP" type="number" min="1" step="1" value={item.amount} onChange={e=>change(i,'amount',e.target.value)}/>
      {items.length>1 && <button type="button" className={secondary} aria-label={'Quitar concepto '+(i+1)} onClick={()=>setItems(items.filter((_,n)=>n!==i))}>×</button>}
    </div>)}
    <button type="button" className={secondary} onClick={()=>setItems([...items,{concept:'',amount:''}])}>+ Agregar concepto</button>
    <div className="flex flex-wrap items-center gap-3"><b>Total solicitado {formatCLP(items.reduce((s,i)=>s+Number(i.amount),0))}</b><button className={primary}>Guardar solicitud</button><button type="button" className={secondary} onClick={onCancel}>Cancelar</button></div>
  </form>;
}
function ProcessRequest({r,community,used,onSave,onNewExpense,onDownload,onProof}) {
  const [decision,setDecision] = useState('aprobada');
  const [selectedExpense,setSelectedExpense] = useState('');
  const pool=[...(community.expenses||[]),...(community.historicalExpenses||[])];
  const eligible=pool.filter(e=>e.status==='pagado' && e.receiptUrl && e.provider && e.documentNumber && !used.has(cleanId(e.id)));
  const outstanding=Number(r.delivery?.amount||0)-renderedTotal(r);
  const submit=action=>e=>{e.preventDefault();onSave(action,Object.fromEntries(new FormData(e.currentTarget)));};
  return <div className="space-y-4">
    <div className="rounded-xl bg-emerald-50 p-4"><strong>{r.folio} · {r.detail.purpose}</strong><p>{r.detail.responsible} · {r.detail.date} · {r.stage}</p>
    <p>Solicitado {formatCLP(requestedTotal(r))}{r.decision && ' · Autorizado '+formatCLP(r.decision.amount)}{r.delivery && ' · Entregado '+formatCLP(r.delivery.amount)}</p>
    {r.delivery && <p>{r.delivery.method} {r.delivery.reference} · {r.delivery.bank} · Rendido {formatCLP(renderedTotal(r))} · Saldo por rendir {formatCLP(outstanding-(r.settlement?.returned||0))}</p>}
    {r.signed && <button className="underline" onClick={onDownload}>Descargar autorización adjunta</button>}</div>
    {r.stage==='solicitada' && <form onSubmit={submit('decide')} className="space-y-3"><h3 className="font-bold">Registrar resolución del comité</h3>
      <div className="grid sm:grid-cols-2 gap-3"><Field label="Resolución"><select className={control} name="decision" value={decision} onChange={e=>setDecision(e.target.value)}><option value="aprobada">Aprobada según solicitud</option><option value="modificada">Aprobada con modificaciones</option><option value="rechazada">Rechazada</option></select></Field>
      <Field label="Fecha de resolución" type="date" min={r.detail.date} defaultValue={today()} name="date"/></div>
      <Field label="Integrantes que resolvieron o referencia al acta" name="members"/>
      {decision==='modificada' && <Field label="Monto autorizado CLP" type="number" min="1" name="amount" defaultValue={requestedTotal(r)}/>}
      <Field label="Observaciones del comité" name="note" required={decision==='modificada'}/>
      <Field label="Acta o solicitud firmada (PDF opcional, hasta 5 MB)" type="file" name="pdf" required={false} accept="application/pdf"/>
      <button className={primary}>Guardar resolución</button></form>}
    {r.stage==='autorizada' && <form onSubmit={submit('deliver')} className="space-y-3"><h3 className="font-bold">Registrar entrega de fondos</h3>
      <div className="grid sm:grid-cols-2 gap-3"><Field label="Medio"><select className={control} name="method"><option>Cheque</option><option>Transferencia</option></select></Field>
      <Field label="Banco" name="bank" defaultValue={community.bankInfo?.bank}/><Field label="Número de cheque u operación" name="reference"/>
      <Field label="Fecha de entrega" type="date" name="date" min={r.decision.date} defaultValue={today()}/><Field label="Monto entregado CLP" name="amount" type="number" min="1" max={r.decision.amount} defaultValue={r.decision.amount}/></div>
      <button className={primary}>Registrar entrega</button></form>}
    {r.expenses.length>0 && <ul className="divide-y">{r.expenses.map(e=><li key={e.id} className="py-2 flex gap-2 justify-between"><span>{e.concept} · {e.provider} · {e.documentNumber} · {formatCLP(e.amount)} {e.matches===false && <strong className="text-amber-800">Difiere de la nómina actual</strong>} <button className="underline" onClick={()=>onProof(e.id)}>Ver respaldo</button></span>
      {r.stage==='por rendir' && <button className="underline" onClick={()=>onSave('unlink',{expenseId:e.id})}>Desvincular</button>}</li>)}</ul>}
    {r.stage==='por rendir' && <><form className="space-y-3" onSubmit={submit('link')}><h3 className="font-bold">Rendir con un comprobante</h3>
      <p className="text-sm">Elige un gasto pagado de la nómina o del histórico. Si aún no existe, regístralo con su boleta, factura o recibo y luego vincúlalo aquí.</p>
      <button type="button" onClick={()=>onNewExpense(r)} className={secondary}>+ Registrar gasto con respaldo</button>
      <Field label="Gasto respaldado"><select className={control} required name="expenseId" value={selectedExpense} onChange={e=>setSelectedExpense(e.target.value)}><option value="">Seleccionar gasto</option>{eligible.map(e=><option key={e.id} value={e.id}>{e.date} · {e.provider} · {e.documentNumber} · {formatCLP(e.amount)}</option>)}</select></Field>
      <Field label="Imputar a la partida"><select className={control} name="concept">{r.detail.items.map((i,n)=><option key={n}>{i.concept}</option>)}</select></Field>
      <button className={primary} disabled={!eligible.some(e=>e.id===selectedExpense)}>Vincular comprobante</button></form>
      <details className="border-t pt-3"><summary className="font-bold cursor-pointer">Conciliar con cartola y cerrar rendición</summary>
      <form onSubmit={submit('close')} className="mt-3 space-y-3"><p>Contrasta el cargo de {formatCLP(r.delivery.amount)} con {r.delivery.method.toLowerCase()} {r.delivery.reference} en {r.delivery.bank}.</p>
      <Field label="Cartola y referencia del movimiento cotejado" name="statement"/><Field label="Fecha de conciliación" type="date" min={r.delivery.date} name="date" defaultValue={today()}/>
      <Field label={'Monto efectivamente devuelto (saldo '+formatCLP(outstanding)+')'} type="number" name="returned" min="0" max={outstanding} defaultValue={outstanding===0?0:''}/>
      {outstanding>0 && <Field label="N.º de operación del reintegro" name="returnRef"/>}<button className={primary}>Cerrar rendición</button></form></details></>}
  </div>;
}
export default function FundRequestsPanel({community,company,onNewExpense,onUpdateCommunity}) {
  const [rows,setRows]=useState([]),[active,setActive]=useState(''),[creating,setCreating]=useState(false);
  const [error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[preview,setPreview]=useState('');
  const locked=useRef(false);
  const communityRef=useRef(community);
  communityRef.current=community;
  const makeContext=useCallback(()=>({
    community:communityRef.current,
    actor:company?.adminName || 'Administración',
    onSaveRequests:(nextList)=>{
      communityRef.current={...communityRef.current,fundRequests:nextList};
      if(typeof onUpdateCommunity==='function') onUpdateCommunity(communityRef.current.id,{fundRequests:nextList});
    }
  }),[company?.adminName,onUpdateCommunity]);
  const refresh=useCallback(async()=>{setLoading(true);try{setRows(await fundRequestAction(community.id,'list',{},makeContext()));setError('');}catch(e){setError(e.message);}finally{setLoading(false);}},[community.id,makeContext]);
  useEffect(()=>{void refresh();},[refresh]);
  const r=rows.find(x=>x.id===active);
  async function save(action,data) {
    if(locked.current)return;
    locked.current=true;setBusy(true);setError('');
    try {
      if(data.pdf instanceof File){if(data.pdf.size>5242880)throw new Error('Elige un PDF de hasta 5 MB.');data.pdf=data.pdf.size?await readPDF(data.pdf):'';}
      const id=await fundRequestAction(community.id,action,action==='create'?data:{...data,id:r.id,revision:r.revision},makeContext());
      setCreating(false);setActive(id);if(action==='create')setPreview('request');await refresh();
    } catch(e){setError(e.message);}finally{locked.current=false;setBusy(false);}
  }
  async function proof(expenseId) {
    try {
      const file=await fundRequestAction(community.id,'proof',{id:r.id,expenseId},makeContext());
      const url=new URL(file.url);
      const anchor=document.createElement('a');
      if (url.protocol==='https:') {anchor.href=url.href;anchor.target='_blank';anchor.rel='noopener noreferrer';}
      else if (/^data:(application\/pdf|image\/(?:jpeg|png|webp));base64,/i.test(file.url)) {
        anchor.href=file.url;anchor.download=file.name || 'Respaldo';
      } else throw new Error('El enlace del respaldo no es compatible. Revisa el archivo original.');
      anchor.click();
    } catch(e){setError(e.message);}
  }
  async function download() {
    try{const content=await fundRequestAction(community.id,'download',{id:r.id},makeContext());
      const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(content),c=>c.charCodeAt(0))],{type:'application/pdf'}));
      const a=document.createElement('a');a.href=url;a.download=r.folio+'_Autorizacion.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    }catch(e){setError(e.message);}
  }
  return <section className="space-y-4 bg-white p-5 rounded-2xl border border-slate-200">
    <header className="flex justify-between gap-3 flex-wrap"><div><h2 className="font-black text-xl text-[#0f3d2e]">Fondos por rendir</h2><p>Solicitudes al comité, entrega de fondos y conciliación de comprobantes.</p></div>
    <div className="flex gap-2 items-start"><button onClick={refresh} className={secondary} disabled={busy}>Actualizar</button><button className={primary} disabled={loading||busy} onClick={()=>{setCreating(true);setPreview('');}}><FilePlus2 className="inline w-4 h-4"/> Nueva solicitud</button></div></header>
    {error && <p role="alert" className="text-red-800 bg-red-50 p-3 rounded-lg">{error}</p>}
    <fieldset disabled={busy||loading} className="space-y-4">
    {!creating && rows.length>0 && <Field label="Expediente"><select className={control} value={active} onChange={e=>{setActive(e.target.value);setPreview('');}}><option value="">Seleccionar solicitud</option>{rows.map(x=><option key={x.id} value={x.id}>{x.folio} · {x.detail.purpose} · {x.stage}</option>)}</select></Field>}
    {loading && <p>Cargando solicitudes…</p>}
    {!loading && !error && !creating && !rows.length && <p>Aún no hay solicitudes para esta comunidad.</p>}
    {creating ? <NewRequest company={company} onSave={save} onCancel={()=>setCreating(false)}/> : r && <>
      <div className="flex gap-2"><button className={secondary} onClick={()=>setPreview('request')}>Ver solicitud / PDF</button>
      {r.delivery && <button className={secondary} onClick={()=>setPreview('report')}>Ver rendición / PDF</button>}</div>
      {preview && <><div className="border rounded-xl"><FundRequestSheet community={community} company={company} request={r} report={preview==='report'}/></div>
        <button className={primary} onClick={()=>printDocumentDirectly('fund-document',[preview==='report'?'Rendicion_de_fondos':'Solicitud_de_fondos',r.folio,community.name].join('_'),{pdfStyle:'neutral',useBundledStyles:true,waitForAssets:true,pageSize:'letter portrait',margin:'9mm',extraStyles:'.fund-sheet{min-height:250mm;display:flex;flex-direction:column;padding:2mm;font-size:10pt;gap:2.5mm}.fund-sheet>*{margin:0}.fund-sheet .finance-signing{margin-top:auto;break-inside:avoid}.fund-sheet tr{break-inside:avoid}.fund-sheet thead{display:table-header-group}'})}><Printer className="inline w-4 h-4"/> Imprimir / Guardar PDF</button>
        <button className={secondary} onClick={()=>setPreview('')}>Cerrar vista previa</button></>}
      <ProcessRequest key={r.id+'-'+r.revision} r={r} community={community} used={new Set(rows.flatMap(x=>x.expenses.map(e=>e.id)))} onSave={save} onNewExpense={onNewExpense} onDownload={download} onProof={proof}/>
    </>}
    </fieldset></section>;
}
