import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

let pushDialogExternal = null;

/**
 * Muestra un modal corporativo ARANPRO desde cualquier componente o utilidad.
 */
export function showCorporateAlert(input, options = {}) {
  const payload =
    typeof input === 'string'
      ? {
          title: options.title || 'Aviso del Sistema',
          message: input,
          tone: options.tone || 'warning'
        }
      : {
          title: input?.title || 'Aviso del Sistema',
          message: String(input?.message ?? ''),
          tone: input?.tone || 'warning'
        };

  if (pushDialogExternal) {
    pushDialogExternal(payload);
  }
}

/**
 * Host global montado una sola vez en App.jsx.
 * Intercepta `window.alert` para que ningún mensaje en toda la aplicación
 * aparezca con el diálogo nativo oscuro del navegador.
 */
export function CorporateDialogHost() {
  const [queue, setQueue] = useState([]);

  useEffect(() => {
    pushDialogExternal = (dialog) => {
      setQueue((prev) => [...prev, { id: Date.now() + Math.random(), ...dialog }]);
    };

    const originalAlert = window.alert;
    window.alert = (message) => {
      const text = String(message ?? '').trim();
      const isSuccess = /^✅|éxito|guardado|actualizado|listo/i.test(text);
      const isError = /^❌|error|falló|inválido|revise/i.test(text);
      pushDialogExternal?.({
        title: isSuccess ? 'Operación Completada' : isError ? 'Revisión Requerida' : 'Aviso ARANPRO',
        message: text,
        tone: isSuccess ? 'success' : isError ? 'warning' : 'info'
      });
    };

    return () => {
      pushDialogExternal = null;
      window.alert = originalAlert;
    };
  }, []);

  const current = queue[0] || null;

  useEffect(() => {
    if (!current) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        setQueue((prev) => prev.slice(1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [current]);

  if (!current) return null;

  const dismiss = () => setQueue((prev) => prev.slice(1));

  const Icon =
    current.tone === 'success'
      ? CheckCircle2
      : current.tone === 'info'
        ? Info
        : AlertCircle;

  const iconWrapClass =
    current.tone === 'success'
      ? 'bg-emerald-50 text-[#0F3D2E] border-emerald-200'
      : current.tone === 'info'
        ? 'bg-[#F5F4EF] text-[#0F3D2E] border-[#D4B895]'
        : 'bg-amber-50 text-amber-800 border-amber-300';

  return (
    <div
      className="fixed inset-0 z-[9999] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="aranpro-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#D4B895] overflow-hidden">
        {/* Cabecera Corporativa ARANPRO */}
        <div className="bg-[#0F3D2E] px-5 py-3.5 flex items-center justify-between gap-3 border-b border-[#D4B895]/40">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-[#D4B895] block">
              ARANPRO • Gestión Integral
            </span>
            <h3 id="aranpro-dialog-title" className="text-sm font-black text-white leading-tight">
              {current.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={dismiss}
            className="p-1.5 rounded-xl text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Cerrar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cuerpo del mensaje */}
        <div className="p-5 bg-[#FAF9F5]">
          <div className="flex items-start gap-3.5">
            <div className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${iconWrapClass}`}>
              <Icon className="w-5 h-5" />
            </div>
            <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line font-medium pt-0.5">
              {current.message}
            </p>
          </div>
        </div>

        {/* Pie con acción corporativa */}
        <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex justify-end">
          <button
            type="button"
            autoFocus
            onClick={dismiss}
            className="px-6 py-2.5 rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] text-white text-xs font-black tracking-wide shadow-xs transition-colors cursor-pointer border border-[#D4B895]/40"
          >
            Aceptar
          </button>
        </div>
      </div>
    </div>
  );
}
