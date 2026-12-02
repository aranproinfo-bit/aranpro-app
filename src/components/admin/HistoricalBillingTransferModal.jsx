import React, { useState, useMemo } from 'react';
import {
  X,
  Plus,
  Trash2,
  Upload,
  Download,
  Archive,
  CheckCircle2,
  ClipboardPaste,
  Calendar,
  AlertCircle
} from 'lucide-react';
import { formatCLP } from '../../utils/formatters';

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

const EXPENSE_CATEGORIES = [
  'Servicios Básicos (Uso y Consumo)',
  'Mantención y Reparaciones',
  'Administración y Honorarios',
  'Aseo e Insumos',
  'Seguridad y Accesos',
  'Remuneraciones y Leyes Sociales',
  'Seguros y Gastos Legales',
  'Gastos Generales'
];

function cleanMoney(raw) {
  if (typeof raw === 'number') return Math.round(raw);
  const digits = String(raw || '').replace(/[^0-9-]/g, '');
  return Math.max(0, parseInt(digits, 10) || 0);
}

function parsePastedExpenseLines(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items = [];
  for (const line of lines) {
    const cols = line.includes('\t')
      ? line.split('\t').map((c) => c.trim())
      : line.includes(';')
        ? line.split(';').map((c) => c.trim())
        : line.split(',').map((c) => c.trim());

    if (cols.length === 0) continue;
    // Ignorar fila de encabezados si no tiene dígitos en monto
    if (/^(categor|concepto|glosa|descripci|fecha)/i.test(cols[0]) && cleanMoney(cols[cols.length - 1]) === 0) {
      continue;
    }

    if (cols.length === 2) {
      // Formato ultra simple: Glosa ; Monto
      const amount = cleanMoney(cols[1]);
      if (!amount && !cols[0]) continue;
      items.push({
        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        category: 'Gastos Generales',
        description: cols[0] || 'Gasto informado en traspaso',
        provider: 'Según rendición anterior',
        documentNumber: 'S/N',
        amount: String(amount),
        fundSource: 'ordinario'
      });
    } else if (cols.length === 3) {
      // Proveedor ; Glosa ; Monto
      const amount = cleanMoney(cols[2]);
      items.push({
        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        category: 'Gastos Generales',
        provider: cols[0] || 'Proveedor',
        description: cols[1] || 'Gasto traspaso',
        documentNumber: 'S/N',
        amount: String(amount),
        fundSource: 'ordinario'
      });
    } else {
      // Categoría ; Glosa ; Proveedor ; Folio ; Monto (; Fondo)
      const amount = cleanMoney(cols[4] ?? cols[cols.length - 1]);
      const fundRaw = String(cols[5] || '').toLowerCase();
      items.push({
        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        category: cols[0] || 'Gastos Generales',
        description: cols[1] || 'Gasto traspaso',
        provider: cols[2] || 'Proveedor',
        documentNumber: cols[3] || 'S/N',
        amount: String(amount),
        fundSource: fundRaw.includes('reserva') ? 'fondo_reserva' : 'ordinario'
      });
    }
  }
  return items;
}

function makeEmptyRow() {
  return {
    id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    category: 'Servicios Básicos (Uso y Consumo)',
    description: '',
    provider: '',
    documentNumber: '',
    amount: '',
    fundSource: 'ordinario'
  };
}

function getPreviousYearMonth(offsetBack = 1) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - offsetBack);
  return { month: d.getMonth() + 1, year: d.getFullYear() };
}

export function HistoricalBillingTransferModal({
  isOpen,
  onClose,
  initialMode = 'cobro_traspaso', // 'cobro_traspaso' | 'historico_multimes'
  currentCommunity,
  onSaveInheritedActiveBilling,
  onSaveHistoricalPeriods,
  onExportHistoricalCsv
}) {
  const [mode, setMode] = useState(initialMode);

  // --- ESTADO PESTAÑA 1: MES CERRADO POR ADMIN ANTERIOR QUE DEBO COBRAR AHORA ---
  const defaultCollectPeriod = useMemo(() => getPreviousYearMonth(1), []);
  const [collectMonth, setCollectMonth] = useState(
    currentCommunity?.activePeriod?.originType === 'previous_admin'
      ? currentCommunity.activePeriod.month
      : defaultCollectPeriod.month
  );
  const [collectYear, setCollectYear] = useState(
    currentCommunity?.activePeriod?.originType === 'previous_admin'
      ? currentCommunity.activePeriod.year
      : defaultCollectPeriod.year
  );
  const [collectDueDate, setCollectDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 10);
    return currentCommunity?.activePeriod?.dueDate || d.toISOString().slice(0, 10);
  });
  const [collectReservePct, setCollectReservePct] = useState(
    String(currentCommunity?.reserveFundPercentage ?? 5)
  );
  const [previousAdminName, setPreviousAdminName] = useState(
    currentCommunity?.activePeriod?.closedByAdminName || 'Administración Anterior'
  );
  const [handoverNote, setHandoverNote] = useState(
    currentCommunity?.activePeriod?.handoverNote ||
      'Gastos comunes determinados y cerrados por la administración saliente; recaudación en cuenta del condominio a cargo de ARANPRO según Acta de Traspaso.'
  );
  const [billingAction, setBillingAction] = useState('prorated'); // 'prorated' | 'equal' | 'keep_units'
  const [replaceExistingActive, setReplaceExistingActive] = useState(true);
  const [collectRows, setCollectRows] = useState(() => [makeEmptyRow(), makeEmptyRow(), makeEmptyRow()]);
  const [collectPasteBoxOpen, setCollectPasteBoxOpen] = useState(false);
  const [collectPasteText, setCollectPasteText] = useState('');

  // --- ESTADO PESTAÑA 2: CARGAR 3 O MÁS MESES HISTÓRICOS CERRADOS ---
  const [histAdminName, setHistAdminName] = useState('Administración Anterior');
  const [historicalMonths, setHistoricalMonths] = useState(() => {
    return [1, 2, 3].map((back) => {
      const ym = getPreviousYearMonth(back);
      return {
        id: `hm-${back}`,
        month: ym.month,
        year: ym.year,
        adminType: 'previous',
        reservePct: String(currentCommunity?.reserveFundPercentage ?? 5),
        totalCollected: '',
        notes: 'Cierre histórico recibido en carpeta de traspaso.',
        pasteOpen: false,
        pasteText: '',
        rows: [makeEmptyRow(), makeEmptyRow()]
      };
    });
  });
  const [csvImportFeedback, setCsvImportFeedback] = useState('');

  if (!isOpen || !currentCommunity) return null;

  const collectTotals = (() => {
    const ordinary = collectRows
      .filter((r) => r.fundSource !== 'fondo_reserva')
      .reduce((sum, r) => sum + cleanMoney(r.amount), 0);
    const reserveSpent = collectRows
      .filter((r) => r.fundSource === 'fondo_reserva')
      .reduce((sum, r) => sum + cleanMoney(r.amount), 0);
    const pct = Math.max(0, parseFloat(collectReservePct) || 0);
    const reserveContribution = Math.round(ordinary * (pct / 100));
    return {
      ordinary,
      reserveSpent,
      reserveContribution,
      grandTotal: ordinary + reserveContribution
    };
  })();

  const handleApplyCollectPaste = () => {
    const parsed = parsePastedExpenseLines(collectPasteText);
    if (parsed.length > 0) {
      setCollectRows((prev) => {
        const nonEmpty = prev.filter((r) => r.description.trim() || cleanMoney(r.amount) > 0);
        return [...nonEmpty, ...parsed];
      });
      setCollectPasteText('');
      setCollectPasteBoxOpen(false);
    }
  };

  const handleSubmitInheritedCollect = (e) => {
    e.preventDefault();
    const validRows = collectRows.filter((r) => r.description.trim() || cleanMoney(r.amount) > 0);
    if (validRows.length === 0) {
      window.alert('Agrega al menos 1 gasto del período (o pega las filas desde Excel) antes de guardar.');
      return;
    }

    onSaveInheritedActiveBilling?.({
      month: Number(collectMonth),
      year: Number(collectYear),
      dueDate: collectDueDate,
      reserveFundPercentage: Math.max(0, parseFloat(collectReservePct) || 0),
      closedByAdminName: previousAdminName.trim() || 'Administración Anterior',
      handoverNote: handoverNote.trim(),
      billingAction,
      replaceExisting: replaceExistingActive,
      expenses: validRows.map((r) => ({
        category: r.category,
        description: r.description.trim() || 'Gasto cierre administración anterior',
        provider: r.provider.trim() || 'Según respaldo traspaso',
        documentNumber: r.documentNumber.trim() || 'S/N',
        amount: cleanMoney(r.amount),
        fundSource: r.fundSource
      }))
    });
    onClose?.();
  };

  const handleAddHistoricalMonthCard = () => {
    const last = historicalMonths[historicalMonths.length - 1];
    let nextM = last ? last.month - 1 : 10;
    let nextY = last ? last.year : new Date().getFullYear();
    if (nextM < 1) {
      nextM = 12;
      nextY -= 1;
    }
    setHistoricalMonths((prev) => [
      ...prev,
      {
        id: `hm-${Date.now()}`,
        month: nextM,
        year: nextY,
        adminType: 'previous',
        reservePct: String(currentCommunity?.reserveFundPercentage ?? 5),
        totalCollected: '',
        notes: 'Cierre histórico recibido en traspaso.',
        pasteOpen: false,
        pasteText: '',
        rows: [makeEmptyRow(), makeEmptyRow()]
      }
    ]);
  };

  const handleSubmitHistoricalMonths = (e) => {
    e.preventDefault();
    const prepared = historicalMonths
      .map((m) => {
        const validRows = m.rows.filter((r) => r.description.trim() || cleanMoney(r.amount) > 0);
        return {
          month: Number(m.month),
          year: Number(m.year),
          periodKey: `${m.year}-${String(m.month).padStart(2, '0')}`,
          periodLabel: `${MONTH_NAMES[Number(m.month) - 1]} ${m.year}`,
          adminType: m.adminType,
          adminName:
            m.adminType === 'previous'
              ? histAdminName.trim() || 'Administración Anterior'
              : 'ARANPRO Gestión Integral',
          reserveFundPercentage: Math.max(0, parseFloat(m.reservePct) || 0),
          totalCollected: m.totalCollected !== '' ? cleanMoney(m.totalCollected) : null,
          notes: m.notes.trim(),
          expenses: validRows.map((r) => ({
            category: r.category,
            description: r.description.trim() || 'Gasto período histórico',
            provider: r.provider.trim() || 'Según carpeta traspaso',
            documentNumber: r.documentNumber.trim() || 'S/N',
            amount: cleanMoney(r.amount),
            fundSource: r.fundSource
          }))
        };
      })
      .filter((p) => p.expenses.length > 0);

    if (prepared.length === 0) {
      window.alert('Ingresa al menos 1 gasto en alguno de los meses históricos antes de guardar.');
      return;
    }

    onSaveHistoricalPeriods?.(prepared);
    onClose?.();
  };

  // Importar archivo CSV completo con columna Período (YYYY-MM)
  const handleCsvFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '');
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const grouped = new Map();

      for (const line of lines) {
        const cols = (line.includes(';') ? line.split(';') : line.split(',')).map((c) =>
          c.replace(/^"|"$/g, '').trim()
        );
        if (cols.length < 3) continue;
        // Esperado: Periodo(YYYY-MM) ; Admin(Anterior/Actual) ; Categoria ; Glosa ; Proveedor ; Folio ; Monto
        const periodMatch = /^(\d{4})-(\d{1,2})$/.exec(cols[0]);
        if (!periodMatch) continue;
        const year = Number(periodMatch[1]);
        const month = Number(periodMatch[2]);
        if (month < 1 || month > 12) continue;
        const key = `${year}-${String(month).padStart(2, '0')}`;
        const isPrev = !/actual|aranpro/i.test(cols[1] || '');
        const amount = cleanMoney(cols[6] ?? cols[cols.length - 1]);
        if (!grouped.has(key)) {
          grouped.set(key, {
            id: `hm-csv-${key}`,
            month,
            year,
            adminType: isPrev ? 'previous' : 'current',
            reservePct: String(currentCommunity?.reserveFundPercentage ?? 5),
            totalCollected: '',
            notes: 'Importado desde planilla CSV.',
            pasteOpen: false,
            pasteText: '',
            rows: []
          });
        }
        grouped.get(key).rows.push({
          id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          category: cols[2] || 'Gastos Generales',
          description: cols[3] || 'Gasto histórico',
          provider: cols[4] || 'Proveedor',
          documentNumber: cols[5] || 'S/N',
          amount: String(amount),
          fundSource: 'ordinario'
        });
      }

      if (grouped.size > 0) {
        const importedMonths = Array.from(grouped.values());
        setHistoricalMonths(importedMonths);
        setCsvImportFeedback(`✓ Se cargaron ${importedMonths.length} mes(es) desde el archivo CSV. Revisa y presiona Guardar.`);
      } else {
        setCsvImportFeedback('⚠ Formato no reconocido. Usa primera columna YYYY-MM (ej: 2026-10;Anterior;Categoría;Glosa;Proveedor;Folio;Monto).');
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl max-w-5xl w-full border border-slate-200 overflow-hidden my-4 flex flex-col max-h-[93vh]">
        {/* Cabecera */}
        <div className="p-4 sm:p-5 bg-[#0F3D2E] text-white flex items-center justify-between gap-3 shrink-0">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-[#D4B895] block">
              Recepción Operativa de Comunidad • {currentCommunity.name}
            </span>
            <h3 className="text-base sm:text-lg font-black text-white">
              Carga de Gastos de Administración Anterior e Historial Mensual
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Selector claro de las 2 situaciones reales */}
        <div className="bg-slate-100 p-2 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMode('cobro_traspaso')}
            className={`p-3 rounded-2xl text-left transition-all cursor-pointer border ${
              mode === 'cobro_traspaso'
                ? 'bg-white border-[#0F3D2E] shadow-xs'
                : 'bg-transparent border-transparent hover:bg-white/60 text-slate-600'
            }`}
          >
            <div className="text-xs font-black text-[#0F3D2E]">
              1. Mes Cerrado por Admin. Anterior que Debo Cobrar Ahora
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Ej: El administrador anterior cerró Noviembre y tú debes recaudarlo dejando constancia legal en colillas y rendición.
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode('historico_multimes')}
            className={`p-3 rounded-2xl text-left transition-all cursor-pointer border ${
              mode === 'historico_multimes'
                ? 'bg-white border-[#0F3D2E] shadow-xs'
                : 'bg-transparent border-transparent hover:bg-white/60 text-slate-600'
            }`}
          >
            <div className="text-xs font-black text-[#0F3D2E]">
              2. Subir Meses Históricos Ya Cerrados (3 o más meses) / CSV
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Carga Octubre, Noviembre, Diciembre u otros meses previos para que los vecinos los consulten en su Portal.
            </div>
          </button>
        </div>

        {/* ==================== MODO 1: MES CERRADO POR ADMIN ANTERIOR A COBRAR AHORA ==================== */}
        {mode === 'cobro_traspaso' && (
          <form onSubmit={handleSubmitInheritedCollect} className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>Resguardo de Responsabilidad (Art. 21° Ley N° 21.442):</strong> Al activar este modo, la <strong>Colilla Individual</strong>, la <strong>Rendición General PDF</strong> y el <strong>Portal de Vecinos</strong> indicarán expresamente que estos gastos fueron determinados y cerrados por la <strong>Administración Anterior</strong> y que <strong>ARANPRO</strong> solo ejecuta su recaudación conforme al traspaso.
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mes de Gasto a Cobrar *</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={collectMonth}
                    onChange={(e) => setCollectMonth(Number(e.target.value))}
                    className="px-2.5 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                  >
                    {MONTH_NAMES.map((m, idx) => (
                      <option key={m} value={idx + 1}>{m}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="2020"
                    max="2035"
                    value={collectYear}
                    onChange={(e) => setCollectYear(Number(e.target.value))}
                    className="px-2.5 py-2 rounded-xl border border-slate-300 bg-white font-mono font-bold text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Vencimiento de Pago *</label>
                <input
                  type="date"
                  required
                  value={collectDueDate}
                  onChange={(e) => setCollectDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">% Fondo de Reserva</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={collectReservePct}
                  onChange={(e) => setCollectReservePct(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                  title="Pon 0 si el administrador anterior ya incluyó el fondo dentro de los ítems"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Administración que Cerró *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Administración Anterior"
                  value={previousAdminName}
                  onChange={(e) => setPreviousAdminName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white font-bold text-slate-900"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-4">
                <label className="block font-bold text-slate-700 mb-1">Glosa Legal Visible en Colillas y Rendición</label>
                <input
                  type="text"
                  value={handoverNote}
                  onChange={(e) => setHandoverNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800"
                />
              </div>
            </div>

            {/* Herramientas de carga rápida */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-black text-slate-900 uppercase tracking-wider">
                Detalle de Gastos de {MONTH_NAMES[collectMonth - 1]} {collectYear}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCollectPasteBoxOpen(!collectPasteBoxOpen)}
                  className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Pegar desde Excel / Lista</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCollectRows((prev) => [...prev, makeEmptyRow()])}
                  className="px-3 py-1.5 rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#D4B895]" />
                  <span>+ Agregar Fila</span>
                </button>
              </div>
            </div>

            {collectPasteBoxOpen && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-300 space-y-2">
                <p className="text-[11px] text-slate-600">
                  Pega líneas desde Excel separadas por tabulación o punto y coma (acepta <strong>Glosa ; Monto</strong> o <strong>Categoría ; Glosa ; Proveedor ; Folio ; Monto</strong>):
                </p>
                <textarea
                  rows={4}
                  value={collectPasteText}
                  onChange={(e) => setCollectPasteText(e.target.value)}
                  placeholder={`Luz común alumbrado; 118500\nAgua áreas verdes; 42000\nMantención portón eléctrico; 65000`}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-white font-mono text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCollectPasteBoxOpen(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 font-bold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyCollectPaste}
                    className="px-3.5 py-1.5 rounded-lg bg-[#0F3D2E] text-white font-bold cursor-pointer"
                  >
                    Cargar Filas Pegadas
                  </button>
                </div>
              </div>
            )}

            {/* Tabla editable de ítems */}
            <div className="border border-slate-200 rounded-2xl overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead className="bg-slate-100 text-slate-600 text-[10.5px] uppercase">
                  <tr>
                    <th className="p-2 w-48">Categoría</th>
                    <th className="p-2">Glosa / Concepto *</th>
                    <th className="p-2 w-40">Proveedor</th>
                    <th className="p-2 w-24">N° Doc</th>
                    <th className="p-2 w-32">Monto ($) *</th>
                    <th className="p-2 w-28">Fondo</th>
                    <th className="p-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {collectRows.map((row, idx) => (
                    <tr key={row.id}>
                      <td className="p-1.5">
                        <select
                          value={row.category}
                          onChange={(e) => {
                            const next = [...collectRows];
                            next[idx] = { ...row, category: e.target.value };
                            setCollectRows(next);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px]"
                        >
                          {EXPENSE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          placeholder="Ej: Consumo eléctrico espacios comunes"
                          value={row.description}
                          onChange={(e) => {
                            const next = [...collectRows];
                            next[idx] = { ...row, description: e.target.value };
                            setCollectRows(next);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          placeholder="Ej: CGE"
                          value={row.provider}
                          onChange={(e) => {
                            const next = [...collectRows];
                            next[idx] = { ...row, provider: e.target.value };
                            setCollectRows(next);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          placeholder="Folio"
                          value={row.documentNumber}
                          onChange={(e) => {
                            const next = [...collectRows];
                            next[idx] = { ...row, documentNumber: e.target.value };
                            setCollectRows(next);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          min="0"
                          placeholder="0"
                          value={row.amount}
                          onChange={(e) => {
                            const next = [...collectRows];
                            next[idx] = { ...row, amount: e.target.value };
                            setCollectRows(next);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-right"
                        />
                      </td>
                      <td className="p-1.5">
                        <select
                          value={row.fundSource}
                          onChange={(e) => {
                            const next = [...collectRows];
                            next[idx] = { ...row, fundSource: e.target.value };
                            setCollectRows(next);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px]"
                        >
                          <option value="ordinario">Ordinario</option>
                          <option value="fondo_reserva">Reserva</option>
                        </select>
                      </td>
                      <td className="p-1.5 text-center">
                        {collectRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setCollectRows(collectRows.filter((_, i) => i !== idx))}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Resumen de cobro y modo de emisión */}
            <div className="p-4 rounded-2xl bg-[#F5F4EF] border border-[#D4B895] grid grid-cols-1 lg:grid-cols-2 gap-4 items-center">
              <div className="space-y-1">
                <div className="text-[11px] text-slate-600">
                  Gastos Ordinarios: <strong>{formatCLP(collectTotals.ordinary)}</strong> + Fondo Reserva ({collectReservePct || 0}%): <strong>{formatCLP(collectTotals.reserveContribution)}</strong>
                </div>
                <div className="text-base font-black text-[#0F3D2E]">
                  Total a Cobrar en {MONTH_NAMES[collectMonth - 1]} {collectYear}: {formatCLP(collectTotals.grandTotal)}
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={replaceExistingActive}
                    onChange={(e) => setReplaceExistingActive(e.target.checked)}
                  />
                  <span>Reemplazar gastos actuales en borrador de este período</span>
                </label>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">¿Cómo aplicar el cobro a las {currentCommunity.units?.length || 0} unidades?</label>
                <select
                  value={billingAction}
                  onChange={(e) => setBillingAction(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                >
                  <option value="prorated">Emitir y calcular cuotas según % Alícuota de cada unidad</option>
                  <option value="equal">Emitir y dividir en Partes Iguales entre las unidades</option>
                  <option value="keep_units">Solo cargar gastos (mantener cuotas individuales ya cargadas en Unidades)</option>
                </select>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-[#D4B895]" />
                <span>Guardar Mes de Traspaso y Dejar Listo para Cobro</span>
              </button>
            </div>
          </form>
        )}

        {/* ==================== MODO 2: MESES HISTÓRICOS CERRADOS (3 O MÁS MESES + CSV) ==================== */}
        {mode === 'historico_multimes' && (
          <form onSubmit={handleSubmitHistoricalMonths} className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
            {/* Barra de CSV + Nombre Admin Anterior */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
              <div className="flex-1 max-w-md">
                <label className="block font-bold text-slate-800 mb-1">
                  Nombre de la Administración Anterior (para meses de traspaso)
                </label>
                <input
                  type="text"
                  value={histAdminName}
                  onChange={(e) => setHistAdminName(e.target.value)}
                  placeholder="Ej: Administración Anterior"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#0F3D2E]" />
                  <span>Importar CSV Histórico</span>
                  <input type="file" accept=".csv,.txt" onChange={handleCsvFileUpload} className="hidden" />
                </label>

                {onExportHistoricalCsv && (
                  <button
                    type="button"
                    onClick={onExportHistoricalCsv}
                    className="px-3 py-2 rounded-xl bg-[#F5F4EF] hover:bg-[#e8e3d6] text-[#0F3D2E] border border-[#D4B895] font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#0F3D2E]" />
                    <span>Exportar Historial Actual (CSV)</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleAddHistoricalMonthCard}
                  className="px-3.5 py-2 rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 text-[#D4B895]" />
                  <span>+ Agregar Otro Mes</span>
                </button>
              </div>
            </div>

            {csvImportFeedback && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold">
                {csvImportFeedback}
              </div>
            )}

            {/* Tarjetas por cada mes histórico a cargar */}
            <div className="space-y-4">
              {historicalMonths.map((mCard, mIdx) => {
                const monthTotal = mCard.rows.reduce((s, r) => s + cleanMoney(r.amount), 0);
                return (
                  <div key={mCard.id} className="p-4 rounded-2xl border border-slate-200 bg-white shadow-2xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-[#0F3D2E] text-[#D4B895] font-black flex items-center justify-center">
                          {mIdx + 1}
                        </span>
                        <select
                          value={mCard.month}
                          onChange={(e) => {
                            const next = [...historicalMonths];
                            next[mIdx] = { ...mCard, month: Number(e.target.value) };
                            setHistoricalMonths(next);
                          }}
                          className="px-2.5 py-1.5 rounded-xl border border-slate-300 font-bold text-slate-900 bg-slate-50"
                        >
                          {MONTH_NAMES.map((mn, i) => (
                            <option key={mn} value={i + 1}>{mn}</option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min="2020"
                          max="2035"
                          value={mCard.year}
                          onChange={(e) => {
                            const next = [...historicalMonths];
                            next[mIdx] = { ...mCard, year: Number(e.target.value) };
                            setHistoricalMonths(next);
                          }}
                          className="w-20 px-2.5 py-1.5 rounded-xl border border-slate-300 font-mono font-bold text-slate-900 bg-slate-50"
                        />
                        <select
                          value={mCard.adminType}
                          onChange={(e) => {
                            const next = [...historicalMonths];
                            next[mIdx] = { ...mCard, adminType: e.target.value };
                            setHistoricalMonths(next);
                          }}
                          className={`px-2.5 py-1.5 rounded-xl border font-bold ${
                            mCard.adminType === 'previous'
                              ? 'bg-amber-50 border-amber-300 text-amber-900'
                              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          }`}
                        >
                          <option value="previous">Cerrado por Administración Anterior</option>
                          <option value="current">Cerrado por ARANPRO</option>
                        </select>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-black text-[#0F3D2E]">
                          Subtotal: {formatCLP(monthTotal)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...historicalMonths];
                            next[mIdx] = { ...mCard, pasteOpen: !mCard.pasteOpen };
                            setHistoricalMonths(next);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold cursor-pointer"
                        >
                          Pegar Excel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...historicalMonths];
                            next[mIdx] = { ...mCard, rows: [...mCard.rows, makeEmptyRow()] };
                            setHistoricalMonths(next);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold cursor-pointer"
                        >
                          + Gasto
                        </button>
                        {historicalMonths.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setHistoricalMonths(historicalMonths.filter((_, i) => i !== mIdx))}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Quitar este mes"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {mCard.pasteOpen && (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <textarea
                          rows={3}
                          value={mCard.pasteText}
                          onChange={(e) => {
                            const next = [...historicalMonths];
                            next[mIdx] = { ...mCard, pasteText: e.target.value };
                            setHistoricalMonths(next);
                          }}
                          placeholder={`Pega líneas: Glosa ; Monto  (o Categoría ; Glosa ; Proveedor ; Folio ; Monto)`}
                          className="w-full p-2 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const parsed = parsePastedExpenseLines(mCard.pasteText);
                              if (parsed.length > 0) {
                                const nonEmpty = mCard.rows.filter((r) => r.description.trim() || cleanMoney(r.amount) > 0);
                                const next = [...historicalMonths];
                                next[mIdx] = { ...mCard, rows: [...nonEmpty, ...parsed], pasteText: '', pasteOpen: false };
                                setHistoricalMonths(next);
                              }
                            }}
                            className="px-3 py-1 rounded-lg bg-[#0F3D2E] text-white font-bold cursor-pointer"
                          >
                            Cargar en {MONTH_NAMES[mCard.month - 1]}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      {mCard.rows.map((row, rIdx) => (
                        <div key={row.id} className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
                          <select
                            value={row.category}
                            onChange={(e) => {
                              const nextRows = [...mCard.rows];
                              nextRows[rIdx] = { ...row, category: e.target.value };
                              const next = [...historicalMonths];
                              next[mIdx] = { ...mCard, rows: nextRows };
                              setHistoricalMonths(next);
                            }}
                            className="sm:col-span-3 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px]"
                          >
                            {EXPENSE_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>{cat}</option>
                            ))}
                          </select>
                          <input
                            type="text"
                            placeholder="Glosa / concepto del gasto"
                            value={row.description}
                            onChange={(e) => {
                              const nextRows = [...mCard.rows];
                              nextRows[rIdx] = { ...row, description: e.target.value };
                              const next = [...historicalMonths];
                              next[mIdx] = { ...mCard, rows: nextRows };
                              setHistoricalMonths(next);
                            }}
                            className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                          />
                          <input
                            type="text"
                            placeholder="Proveedor"
                            value={row.provider}
                            onChange={(e) => {
                              const nextRows = [...mCard.rows];
                              nextRows[rIdx] = { ...row, provider: e.target.value };
                              const next = [...historicalMonths];
                              next[mIdx] = { ...mCard, rows: nextRows };
                              setHistoricalMonths(next);
                            }}
                            className="sm:col-span-2 px-2 py-1.5 rounded-lg border border-slate-200 bg-white"
                          />
                          <input
                            type="number"
                            min="0"
                            placeholder="Monto $"
                            value={row.amount}
                            onChange={(e) => {
                              const nextRows = [...mCard.rows];
                              nextRows[rIdx] = { ...row, amount: e.target.value };
                              const next = [...historicalMonths];
                              next[mIdx] = { ...mCard, rows: nextRows };
                              setHistoricalMonths(next);
                            }}
                            className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-right"
                          />
                          <div className="sm:col-span-1 flex justify-end">
                            {mCard.rows.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextRows = mCard.rows.filter((_, i) => i !== rIdx);
                                  const next = [...historicalMonths];
                                  next[mIdx] = { ...mCard, rows: nextRows };
                                  setHistoricalMonths(next);
                                }}
                                className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Archive className="w-4 h-4 text-[#D4B895]" />
                <span>Guardar Meses Históricos y Publicar en Portal de Vecinos</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
