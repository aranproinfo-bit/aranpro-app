import React, { useRef, useState } from 'react';
import { FileText, X } from 'lucide-react';
import { useCommunity } from '../../context/CommunityContext';
import { formatRut } from '../../utils/formatters';
import { onlineSyncService } from '../../services/onlineSyncService';
import { submitCertificateAction } from './CertificateConsent';
import { certificateRequestTypes } from '../../../shared/certificateRequestTypes.js';

const cleanRut = value => String(value || '').replace(/[^0-9k]/gi,'').toUpperCase();
const inputStyle = 'block w-full mt-1 border border-slate-300 rounded-xl px-3 py-2 text-sm font-normal read-only:bg-slate-50';
const blank = {name:'',rut:'',email:'',phone:''};

export const CertificateModal = ({ onClose, defaultCommunity, defaultUnit, defaultApplicant }) => {
  const { currentUser } = useCommunity();
  const unit = defaultCommunity?.units?.find(u => u.id === currentUser?.unitId && String(u.number) === String(defaultUnit?.number));
  const primary = unit && cleanRut(defaultApplicant?.rut) === cleanRut(unit.rut);
  const registered = primary ? {name:unit.owner || unit.ownerName,rut:unit.rut,email:unit.ownerEmail || unit.email,phone:unit.phone} :
    unit?.additionalUsers?.find(p => cleanRut(p.rut) === cleanRut(defaultApplicant?.rut));
  const [mode,setMode] = useState('self');
  const [person,setPerson] = useState(blank);
  const [proposed,setProposed] = useState({ email:'',phone:'' });
  const [third,setThird] = useState(false);
  const [beneficiary,setBeneficiary] = useState(blank);
  const [enroll,setEnroll] = useState(false);
  const [type,setType] = useState('Certificado de Residencia y Domicilio');
  const [purpose,setPurpose] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [result,setResult] = useState('');
  const attempt = useRef({});
  const newcomer = mode === 'new';
  const contact = mode === 'contact';
  const assisted = currentUser?.isSimulatedByAdmin === true;
  const ownerContact = unit?.ownerEmail || unit?.email || '';
  const multipleContacts = /[,;\s]/.test(ownerContact.trim());
  const applicant = newcomer ? person : registered || defaultApplicant || blank;
  const field = (label,key,values,update,required=true,inputType='text') => <label className="block text-sm font-semibold">{label}
    <input className={inputStyle} required={required} type={inputType} value={values[key] || ''} readOnly={!update}
      maxLength={key==='rut'?16:180} onChange={update ? e=>update({...values,[key]:key==='rut'?formatRut(e.target.value):e.target.value}) : undefined} />
  </label>;
  async function submit(e) {
    e.preventDefault(); if (busy) return;
    setBusy(true); setError('');
    try {
      const session=assisted ? onlineSyncService.getStaffCredentials() : onlineSyncService.getResidentCredentials();
      if (!session?.password || !unit || currentUser?.isDemo) throw new Error(assisted ? 'Vuelve a iniciar sesión en Administración para enviar la solicitud.' : 'Ingresa al portal con tu cuenta de residente para registrar una solicitud.');
      if (!contact && multipleContacts) throw new Error('Antes de enviar, la administración debe seleccionar el correo del titular en Nómina & Saldos → Configurar Unidad / Ficha.');
      if (contact && !proposed.email.trim() && !proposed.phone.trim()) throw new Error('Indica el correo o teléfono que solicitas registrar.');
      if (!newcomer && !contact && !registered?.email) throw new Error('Falta el correo registrado. Elige «Solicitar cambio de contacto» para que la administración lo revise.');
      const form={kind:contact?'contact':'certificate',communityId:defaultCommunity.id,unitId:unit.id,unitNumber:String(unit.number),
        name:applicant.name,rut:applicant.rut,email:contact?proposed.email:applicant.email,phone:contact?proposed.phone:applicant.phone,
        requestEnrollment:newcomer && enroll,type,purpose,beneficiaryName:!contact && third?beneficiary.name:'',beneficiaryRut:!contact && third?beneficiary.rut:''};
      const signature=JSON.stringify(form);
      if (attempt.current.signature!==signature) attempt.current={signature,id:crypto.randomUUID()};
      setResult(await submitCertificateAction({action:assisted?'create-assisted':'create',id:attempt.current.id,form,session:{rutOrUnit:assisted?session.rut:session.rutOrUnit,password:session.password}}));
    } catch(err){setError(err.message);} finally {setBusy(false);}
  }
  return <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F3D2E]/75">
    <section role="dialog" aria-modal="true" aria-labelledby="request-title" className="w-full max-w-xl max-h-[93dvh] overflow-y-auto bg-white rounded-3xl border border-[#D4B895] shadow-2xl">
      <header className="flex items-center gap-3 p-5 bg-[#F5F4EF] border-b border-[#D4B895]">
        <FileText className="text-[#0F3D2E]" /><div className="flex-1"><h2 id="request-title" className="font-bold text-lg text-[#0F3D2E]">Solicitud de certificado oficial</h2>
        {unit && <p className="text-sm">{defaultCommunity.name} · Unidad {unit.number}</p>}</div><button type="button" aria-label="Cerrar" onClick={onClose}><X/></button>
      </header>
      {result ? <div role="status" className="p-6"><p>{result}</p><button onClick={onClose} className="mt-4 font-bold">Entendido</button></div> :
      !unit || currentUser?.isDemo ? <p className="p-6">Ingresa al portal de tu unidad con tu cuenta de residente para solicitar el certificado.</p> :
      <form onSubmit={submit} className="p-5 space-y-4"><fieldset disabled={busy} className="space-y-4">
        <label className="block text-sm font-semibold">¿Quién realiza el trámite?
          <select className={inputStyle} value={mode} onChange={e=>{setMode(e.target.value);setError('');}}>
            <option value="self">{assisted?'En nombre de la persona registrada':'Soy la persona registrada'}</option><option value="new">{assisted?'En nombre de otro residente que solicita incorporación':'Soy otro residente y solicito mi incorporación'}</option>
            <option value="contact">Solicitar cambio de contacto</option>
          </select></label>
        <div className="grid sm:grid-cols-2 gap-3">{field('Nombre del solicitante','name',applicant,newcomer?setPerson:null)}
          {field('RUT del solicitante','rut',applicant,newcomer?setPerson:null)}
          {field(newcomer?'Correo para recibir el certificado':'Correo registrado','email',applicant,newcomer?setPerson:null,!contact,newcomer?'email':'text')}
          {field(newcomer?'Teléfono de contacto':'Teléfono registrado','phone',applicant,newcomer?setPerson:null,false,'tel')}</div>
        {contact ? <><p className="text-sm">La administración revisará los datos propuestos antes de actualizar la ficha de la unidad.</p>
          {field('Nuevo correo propuesto','email',proposed,setProposed,false,'email')}{field('Nuevo teléfono propuesto','phone',proposed,setProposed,false,'tel')}</> :
        <>{newcomer && <label className="block text-sm"><input type="checkbox" required checked={enroll} onChange={e=>setEnroll(e.target.checked)} /> Solicito que el titular autorice mi incorporación como residente.</label>}
          <label className="block text-sm font-semibold">Certificado solicitado<select className={inputStyle} value={type} onChange={e=>setType(e.target.value)}>
          {[...certificateRequestTypes].map(([value,label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label className="block text-sm"><input type="checkbox" checked={third} onChange={e=>setThird(e.target.checked)} /> Solicitar el certificado para otra persona</label>
          {third && <div className="grid sm:grid-cols-2 gap-3">{field('Nombre del beneficiario','name',beneficiary,setBeneficiary)}{field('RUT del beneficiario','rut',beneficiary,setBeneficiary)}</div>}
          <label className="block text-sm font-semibold">Finalidad del certificado<input className={inputStyle} maxLength={400} value={purpose} onChange={e=>setPurpose(e.target.value)}/></label>
          <p className="text-sm text-slate-600">Enviaremos la solicitud a la administración y pediremos autorización al correo registrado del titular de la unidad.</p></>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {multipleContacts && !contact && <p className="text-sm text-amber-800">La ficha contiene varios correos. La administración debe elegir el del titular en Nómina &amp; Saldos → Configurar Unidad / Ficha → Correo del titular para autorizaciones.</p>}
        {assisted && <p className="text-sm">Estás en la vista del administrador. Al enviar registrarás un trámite real y se avisará al titular.</p>}
        <button className="w-full py-3 rounded-xl bg-[#0F3D2E] text-white font-semibold">{busy?'Enviando…':assisted?'Enviar como administración':error?'Reintentar envío':'Enviar solicitud'}</button>
      </fieldset></form>}
    </section></div>;
};
