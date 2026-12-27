import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Cloud, RefreshCw, ShieldCheck } from 'lucide-react';
import { supabase } from '../../services/supabase';
import { useCommunity } from '../../context/CommunityContext';


export function CloudSyncButton({ theme = 'dark', compact = false, dialogRef, hiddenIndicator = false }) {
  const {
    cloudSyncStatus = 'online',
    cloudRevision = 0,
    triggerImmediateCloudSync, syncCounts, cacheWarning, syncIssue, reviewCloudVersion, keepLocalAndSyncCloud, downloadLocal, downloadRecovery, hasRecovery, initializeEmptyCloud
  } = useCommunity();

  const stateDialog = useRef(null);
  const ownDialog = useRef(null);
  const dialog = dialogRef ?? ownDialog;
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState('aranpro.info@gmail.com');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // 'replace_cloud' | 'init_empty' | null

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setUser(data?.session?.user || null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function run(action) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      await action();
    } catch (e) {
      setNotice(e.message || 'No se pudo contactar con Supabase.');
    } finally {
      setBusy(false);
    }
  }

  async function connect() {
    const cleanEmail = email.trim();
    const { error } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: { emailRedirectTo: window.location.origin }
    });
    if (error) throw error;
    setOtpSent(true);
    setNotice(`Enviamos un código de verificación a ${cleanEmail}.`);
  }

  async function verifyCode(e) {
    e.preventDefault();
    if (!otpCode.trim()) return;
    await run(async () => {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: otpCode.trim(),
        type: 'email'
      });
      if (error) throw error;
      setOtpCode('');
      setOtpSent(false);
      setNotice('Cuenta verificada para firma oficial.');
    });
  }

  const isSyncing = cloudSyncStatus === 'syncing' || busy;
  const isOffline = cloudSyncStatus === 'offline' || cloudSyncStatus === 'error';
  const statusText = {online:'En línea',idle:'Por conectar',offline:'Sin sincronizar',syncing:'Sincronizando',pending:'Cambios pendientes',review:'Revisar datos',empty:'Nube vacía'}[cloudSyncStatus] || 'Sin sincronizar';
  const activeRevision = cloudRevision || '—';
  const isDark = theme === 'dark';

  return (
    <div className={hiddenIndicator ? 'hidden' : 'relative inline-flex items-center group'}>
      {!hiddenIndicator && (
        <>
          <button
            type="button"
            onClick={() => {
              stateDialog.current?.showModal();
              if (triggerImmediateCloudSync) void triggerImmediateCloudSync();
            }}
            aria-label="Estado de conexión en la nube"
            className={`h-9 rounded-xl px-2.5 text-[11px] font-bold inline-flex items-center gap-2 transition-all cursor-default select-none ${
              isDark
                ? 'bg-emerald-950/80 text-emerald-100 border border-emerald-400/25 hover:border-emerald-400/45'
                : 'bg-emerald-50/90 text-[#0F3D2E] border border-emerald-200 hover:border-emerald-300'
            }`}
          >
            <span className="relative flex h-2 w-2 shrink-0">
              {!isOffline && (
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    cloudSyncStatus !== 'online' ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                />
              )}
              <span
                className={`relative inline-flex rounded-full h-2 w-2 ${
                  isOffline ? 'bg-rose-500' : cloudSyncStatus !== 'online' ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
              />
            </span>
            {isSyncing ? (
              <RefreshCw className={`w-3.5 h-3.5 animate-spin ${isDark ? 'text-[#D4B895]' : 'text-[#0F3D2E]'}`} />
            ) : (
              <Cloud className={`w-3.5 h-3.5 ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`} />
            )}
            {!compact && (
              <span className="whitespace-nowrap">
                {statusText}
              </span>
            )}
          </button>

          {/* Pestaña flotante informativa al pasar el cursor */}
          <div className="pointer-events-none opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-150 absolute right-0 top-full mt-2 w-60 rounded-xl bg-[#0A291F] text-white p-2.5 shadow-xl border border-[#D4B895]/50 z-50 text-left">
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                ● {statusText}
              </span>
              <span className="text-[9.5px] font-mono px-1.5 py-0.2 rounded bg-white/10 text-[#D4B895]">
                Rev #{activeRevision}
              </span>
            </div>
            <p className="text-[11px] text-white/85 leading-snug font-normal">
              Sincronización automática en tiempo real entre computadores y celulares de la comunidad.
            </p>
          </div>
        </>
      )}

      {!hiddenIndicator && createPortal(<dialog ref={stateDialog} className="m-auto w-[min(34rem,94vw)] rounded-2xl bg-white p-5 text-slate-800 backdrop:bg-slate-900/50">
        <div className="flex justify-between items-center"><h2 className="font-bold text-lg">Sincronización de administración</h2><button onClick={()=>stateDialog.current.close()}>Cerrar</button></div>
        <p className="my-3">{statusText} · Revisión {activeRevision}</p>
        {cloudSyncStatus==='online' && <ul className="my-3 text-sm">{syncCounts().map(c=><li key={c.id}><b>{c.name}</b> · {c.count} registros de pago sincronizados</li>)}</ul>}
        {cacheWarning && <p role="alert">El navegador no pudo guardar la copia local completa. Descarga una copia antes de cerrar si hay cambios pendientes.</p>}
        {syncIssue && <div className="my-3 rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 space-y-2.5">
          <p className="text-xs font-bold text-amber-950">Cambios en este equipo y en Supabase requieren confirmación. Se pausó el envío automático para proteger ambas copias.</p>
          <table className="w-full my-2 text-left text-xs"><caption>Registros de pago por comunidad</caption><thead><tr><th>Comunidad</th><th>Este equipo</th><th>Supabase</th></tr></thead><tbody>{syncIssue.communities.map(c=><tr key={c.id}><td>{c.name}</td><td>{c.here??'Ausente'}</td><td>{c.there??'Ausente'}</td></tr>)}</tbody></table>
          {syncIssue.payments.length>0 && <p className="text-xs">Pagos que conviene cotejar por folio: {syncIssue.payments.map(p=>p.folio).join(', ')}</p>}
          {keepLocalAndSyncCloud && <button type="button" className="block w-full rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold px-4 py-2.5 text-xs cursor-pointer" onClick={()=>void run(keepLocalAndSyncCloud)}>Conservar el avance actual de este equipo y sincronizar a Supabase</button>}
          {confirmAction === 'replace_cloud' ? (
            <div className="rounded-xl border border-rose-200 bg-white p-2.5 space-y-2">
              <p className="text-xs text-rose-800 font-semibold">Se descargará primero un respaldo JSON de este equipo y luego se cargará la versión de Supabase. ¿Confirmas continuar?</p>
              <div className="flex gap-2">
                <button type="button" className="px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-bold cursor-pointer" onClick={()=>{setConfirmAction(null); void reviewCloudVersion();}}>Sí, descargar respaldo y cargar nube</button>
                <button type="button" className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer" onClick={()=>setConfirmAction(null)}>Cancelar</button>
              </div>
            </div>
          ) : (
            <button type="button" className="block underline text-xs text-slate-600 cursor-pointer" onClick={()=>setConfirmAction('replace_cloud')}>Guardar copia local y reemplazar por versión anterior de Supabase</button>
          )}
        </div>}
        {cloudSyncStatus==='offline' && <p>Comprueba la conexión e ingresa con tu cuenta de administración para reintentar.</p>}
        {cloudSyncStatus==='empty' && (
          confirmAction === 'init_empty' ? (
            <div className="my-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 space-y-2">
              <p className="text-xs font-semibold text-[#0F3D2E]">¿Crear el espacio en Supabase con las comunidades y pagos actuales de este equipo?</p>
              <div className="flex gap-2">
                <button type="button" className="px-3 py-1.5 rounded-lg bg-[#0F3D2E] text-white text-xs font-bold cursor-pointer" onClick={()=>{setConfirmAction(null); initializeEmptyCloud();}}>Confirmar creación</button>
                <button type="button" className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold cursor-pointer" onClick={()=>setConfirmAction(null)}>Cancelar</button>
              </div>
            </div>
          ) : (
            <button type="button" className="underline text-xs font-bold text-[#0F3D2E] cursor-pointer" onClick={()=>setConfirmAction('init_empty')}>Crear espacio con los datos de este equipo</button>
          )
        )}
        <button className="block my-2 underline" onClick={downloadLocal}>Descargar copia de este equipo</button>
        {hasRecovery && <button className="block my-2 underline" onClick={()=>void run(downloadRecovery)}>Descargar copia anterior a la sincronización</button>}
        {notice && <p role="status">{notice}</p>}
      </dialog>,document.body)}

      {/* Diálogo reservado únicamente cuando un módulo externo requiere invocar firma explícita */}
      {dialogRef &&
        createPortal(
          <dialog
            ref={dialog}
            aria-label="Autorización de Firma Digital"
            className="m-auto w-[min(26rem,calc(100%-2rem))] max-w-[94vw] bg-white border border-slate-200 text-slate-800 rounded-2xl shadow-xl p-5 space-y-4 text-sm backdrop:bg-slate-900/50"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block">
                  Registro Oficial Supabase
                </span>
                <h2 className="text-base font-bold text-emerald-950">Autorización de Firma QR</h2>
              </div>
              <button
                type="button"
                onClick={() => dialog.current?.close()}
                className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                Cerrar
              </button>
            </div>

            {user ? (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase text-emerald-700 block">Emisor Conectado</span>
                  <p className="font-bold text-slate-900 truncate text-xs">{user.email}</p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(connect);
                  }}
                  className="space-y-2.5"
                >
                  <label className="block text-xs font-bold text-slate-700">
                    Correo de firma autorizada
                    <input
                      type="email"
                      required
                      disabled={busy}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="block mt-1 border border-slate-300 rounded-xl w-full p-2 text-sm font-normal"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy}
                    className="block w-full bg-[#0F3D2E] hover:bg-[#0A291F] text-white py-2 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    {busy ? 'Enviando…' : 'Enviar código de firma'}
                  </button>
                </form>

                {otpSent && (
                  <form onSubmit={verifyCode} className="pt-2 border-t border-slate-100 space-y-2">
                    <input
                      type="text"
                      placeholder="Código numérico recibido"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      className="block border border-slate-300 rounded-xl w-full p-2 text-sm font-mono text-center"
                    />
                    <button
                      type="submit"
                      disabled={busy || !otpCode.trim()}
                      className="w-full py-2 bg-amber-100 hover:bg-amber-200 text-[#0F3D2E] font-bold text-xs rounded-xl cursor-pointer"
                    >
                      Confirmar Código
                    </button>
                  </form>
                )}
              </div>
            )}

            <p role="status" className="empty:hidden rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700">
              {busy ? 'Conectando…' : notice}
            </p>
          </dialog>,
          document.body
        )}
    </div>
  );
}
