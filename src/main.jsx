import React, { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Auto-recuperación ante despliegues nuevos en Cloudflare Pages cuando cambia el hash de un chunk
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    const lastReload = Number(sessionStorage.getItem('aranpro_chunk_reload_ts') || 0);
    if (Date.now() - lastReload > 15000) {
      sessionStorage.setItem('aranpro_chunk_reload_ts', String(Date.now()));
      window.location.reload();
    }
  });
}

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Error inesperado al renderizar la interfaz.'
    };
  }

  componentDidCatch(error, info) {
    console.error('[ARANPRO AppErrorBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F4EF] text-[#0F3D2E] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-3xl border-2 border-[#D4B895] shadow-xl p-6 space-y-4 text-center">
            <span className="inline-block px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-widest bg-[#0F3D2E] text-[#D4B895]">
              ARANPRO • Protección de Sesión
            </span>
            <h1 className="text-lg font-black text-slate-900">
              Se actualizó la aplicación en segundo plano
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Tus datos locales y en la nube están protegidos. Haz clic en recargar para abrir la versión actualizada sin perder tu sesión.
            </p>
            {this.state.errorMessage && (
              <p className="text-[11px] font-mono text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-2.5 break-words">
                {this.state.errorMessage}
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, errorMessage: '' });
                  window.location.reload();
                }}
                className="px-4 py-2.5 rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] text-white text-xs font-black cursor-pointer"
              >
                Recargar aplicación ahora
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
)
