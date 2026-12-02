import React from 'react';
import {
  Users,
  ClipboardList,
  Scale,
  Megaphone,
  ShieldCheck,
  Wrench,
  Hammer,
  Briefcase,
  Check
} from 'lucide-react';

export const OPTIONAL_COMMUNITY_MODULES = [
  {
    key: 'remuneraciones',
    label: 'RR.HH. & Remuneraciones',
    shortDesc: 'Contratos, liquidaciones, Previred y vacaciones. Ocúltalo si la comunidad no tiene personal contratado directo.',
    icon: Users,
    highlightNoStaff: true
  },
  {
    key: 'mantenciones',
    label: 'Mantenciones Preventivas',
    shortDesc: 'Calendario técnico y bitácora Art. 40° (bombas, portón, ascensores, red húmeda).',
    icon: Wrench
  },
  {
    key: 'obras_mayores',
    label: 'Obras Mayores y Recuperación',
    shortDesc: 'Control de inversiones con cargo a fondos y recuperación en cuotas mensuales.',
    icon: Hammer
  },
  {
    key: 'comite',
    label: 'Comité de Administración',
    shortDesc: 'Actas de sesiones del Comité, circulares oficiales, corte eléctrico SEC y tareas.',
    icon: ClipboardList
  },
  {
    key: 'asambleas',
    label: 'Asambleas, Quórum & Consultas',
    shortDesc: 'Citaciones en citación única, calculadora de quórum, poderes y urna digital.',
    icon: Scale
  },
  {
    key: 'comunicados',
    label: 'Avisos, Visitas, Reclamos & Multas',
    shortDesc: 'Diario mural, libro oficial de reclamos, avisos de visita e infracciones.',
    icon: Megaphone
  },
  {
    key: 'certificados',
    label: 'Certificados Oficiales + QR',
    shortDesc: 'Emisión de certificados de gastos comunes al día, residencia y no deuda.',
    icon: ShieldCheck
  },
  {
    key: 'traspaso',
    label: 'Rendición Anual & Traspaso',
    shortDesc: 'Expediente anual Art. 21° y protocolo de recepción o entrega de comunidad.',
    icon: Briefcase
  }
];

export const DEFAULT_COMMUNITY_MODULES = OPTIONAL_COMMUNITY_MODULES.reduce((acc, m) => {
  acc[m.key] = true;
  return acc;
}, {});

export function normalizeCommunityModules(raw) {
  const out = { ...DEFAULT_COMMUNITY_MODULES };
  if (raw && typeof raw === 'object') {
    for (const m of OPTIONAL_COMMUNITY_MODULES) {
      if (typeof raw[m.key] === 'boolean') {
        out[m.key] = raw[m.key];
      }
    }
  }
  return out;
}

export function isCommunityModuleEnabled(community, moduleKey) {
  if (!community) return true;
  // Módulos troncales siempre habilitados
  if (['resumen', 'unidades', 'gastos', 'emision', 'ajustes'].includes(moduleKey)) {
    return true;
  }
  const map = community.enabledModules;
  if (!map || typeof map !== 'object') return true;
  return map[moduleKey] !== false;
}

export function CommunityModulesPicker({ value, onChange, compact = false }) {
  const modules = normalizeCommunityModules(value);

  const handleToggle = (key) => {
    onChange?.({
      ...modules,
      [key]: !modules[key]
    });
  };

  const applyPresetNoStaff = () => {
    onChange?.({
      ...DEFAULT_COMMUNITY_MODULES,
      ...modules,
      remuneraciones: false
    });
  };

  const applyPresetAll = () => {
    onChange?.({ ...DEFAULT_COMMUNITY_MODULES });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-slate-600">
          Los módulos base (<strong>Dashboard, Unidades, Gastos/Histórico, Cierre del Mes y Ajustes</strong>) permanecen siempre activos. Activa o desactiva el resto cuando quieras:
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={applyPresetNoStaff}
            className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold transition-colors cursor-pointer"
          >
            Sin Personal (Ocultar RR.HH.)
          </button>
          <button
            type="button"
            onClick={applyPresetAll}
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-[11px] font-bold transition-colors cursor-pointer"
          >
            Activar Todos
          </button>
        </div>
      </div>

      <div className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-4'} gap-2.5`}>
        {OPTIONAL_COMMUNITY_MODULES.map((mod) => {
          const Icon = mod.icon;
          const active = modules[mod.key] !== false;
          return (
            <button
              key={mod.key}
              type="button"
              onClick={() => handleToggle(mod.key)}
              className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 cursor-pointer ${
                active
                  ? 'bg-emerald-50/70 border-emerald-300 text-slate-900 shadow-2xs'
                  : 'bg-slate-50 border-slate-200 text-slate-400 opacity-80 hover:opacity-100'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5 border ${
                  active
                    ? 'bg-[#0F3D2E] border-[#0F3D2E] text-[#D4B895]'
                    : 'bg-white border-slate-300 text-transparent'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#0F3D2E]' : 'text-slate-400'}`} />
                  <span className={`text-xs font-black truncate ${active ? 'text-slate-900' : 'text-slate-500 line-through'}`}>
                    {mod.label}
                  </span>
                </div>
                {!compact && (
                  <p className="text-[10.5px] text-slate-500 leading-snug mt-1">
                    {mod.shortDesc}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
