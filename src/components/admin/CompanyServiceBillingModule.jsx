import React, { useEffect, useMemo, useRef, useState } from 'react';
import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import { useCommunity } from '../../context/CommunityContext';
import { formatCLP, formatDate } from '../../utils/formatters';
import { printDocumentDirectly } from '../../utils/printDocument';
import { getSignatureImgStyle } from '../../utils/signatureStyle';
import { numberToSpanishPesos } from './FundRequestSheet';
import {
  Building2,
  CheckCircle2,
  Copy,
  DollarSign,
  ExternalLink,
  Eye,
  FileCheck2,
  FilePlus2,
  Landmark,
  Link2,
  Pencil,
  Printer,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const EXPENSE_CATEGORIES = [
  'Administración y Seguros',
  'Mantención Periódica',
  'Reparaciones e Imprevistos',
  'Aseo y Áreas Verdes',
  'Servicios Básicos (Uso y Consumo)',
  'Sueldos y Previsión',
];

const todayISO = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago' }).format(new Date());

function formatPeriodText(month, year) {
  const m = Number(month) || new Date().getMonth() + 1;
  const y = Number(year) || new Date().getFullYear();
  return `${MONTH_NAMES[m - 1] || 'Mes'} ${y} (${String(m).padStart(2, '0')}/${y})`;
}

export function computeNextServiceBillFolio(invoices = [], lastSeq = 0, dateStr = '') {
  const year = /^\d{4}/.test(String(dateStr || ''))
    ? String(dateStr).slice(0, 4)
    : String(new Date().getFullYear());
  const maxFromRows = (invoices || []).reduce((max, row) => {
    const seq = Number(row?.folioSeq);
    if (Number.isFinite(seq) && seq > max) return seq;
    const m = String(row?.folio || '').match(/(\d+)\s*$/);
    const parsed = m ? Number(m[1]) : 0;
    return parsed > max ? parsed : max;
  }, 0);
  const nextSeq = Math.max(Number(lastSeq || 0), maxFromRows) + 1;
  return {
    folioSeq: nextSeq,
    folio: `BOL-${year}-${String(nextSeq).padStart(3, '0')}`,
  };
}

export function computeBillAmounts(items = [], taxMode = 'directo', retentionRate = 15.25) {
  const subtotal = (items || []).reduce(
    (sum, it) => sum + Math.max(0, Math.round(Number(it?.amount || 0))),
    0
  );
  if (taxMode === 'retencion_sii') {
    const rate = Math.max(0, Math.min(50, Number(retentionRate) || 0));
    const retention = Math.round((subtotal * rate) / 100);
    return {
      subtotal,
      retentionRate: rate,
      retentionAmount: retention,
      payableAmount: subtotal - retention,
      expenseTotal: subtotal,
    };
  }
  return {
    subtotal,
    retentionRate: 0,
    retentionAmount: 0,
    payableAmount: subtotal,
    expenseTotal: subtotal,
  };
}

/**
 * Plantilla Oficial Imprimible y Exportable a PDF (1 Hoja Carta) con formato y logo ARANPRO
 */
export function AranproServiceBillSheet({ bill, community, company }) {
  if (!bill) return null;
  const adminName =
    company?.adminName || company?.administratorName || 'John Andrés Arancibia Maureira';
  const adminRut =
    company?.adminRut && company.adminRut !== '14.882.140-K'
      ? company.adminRut
      : '16.012.871-2';
  const companyRut =
    company?.companyRut && !String(company.companyRut).includes('76.999.888')
      ? company.companyRut
      : '';
  const issuerRut = companyRut || adminRut;
  const rnacNumber =
    company?.rnacNumber && company.rnacNumber !== '48.912'
      ? company.rnacNumber
      : '2026121713';

  const commName =
    community?.bankInfo?.holderName || bill.communityHolderName || bill.communityName || 'Comunidad';
  const commRut = community?.rut || community?.bankInfo?.rut || bill.communityRut || '';
  const commAddress =
    [community?.address, community?.city].filter(Boolean).join(', ') ||
    bill.communityAddress ||
    '';

  const totals = computeBillAmounts(bill.items, bill.taxMode, bill.retentionRate);
  const isPaid = bill.paymentStatus === 'pagado';
  const isVoid = bill.status === 'anulada';
  const bank = company?.billingBankInfo || {};

  return (
    <article
      className="service-bill-sheet bg-white text-slate-800 relative overflow-hidden"
      style={{
        fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
        borderLeft: '10px solid #0F3D2E',
        padding: '24px 30px 22px 30px',
        minHeight: '980px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: '14px',
      }}
    >
      {/* Filete interior dorado característico de ARANPRO */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: '2px',
          top: 0,
          bottom: 0,
          width: '3.5px',
          backgroundColor: '#D4B895',
        }}
      />

      <div className="space-y-4">
        {/* ENCABEZADO CORPORATIVO ARANPRO + RECUADRO FOLIO CORRELATIVO */}
        <div className="service-bill-header flex items-start justify-between gap-4 pb-3.5 border-b-2 border-[#0F3D2E]">
          <div className="space-y-1.5">
            <img
              src="/brand/ARANPRO_logo_horizontal_transparente_trimmed.png"
              alt="ARANPRO Gestión Integral"
              style={{ height: '48px', width: 'auto', objectFit: 'contain' }}
            />
            <div className="text-[11px] leading-snug text-slate-600 pt-0.5">
              <p className="font-black text-[#0F3D2E] text-xs uppercase tracking-wide">
                {company?.provisionalName || 'ARANPRO • Gestión Integral de Condominios'}
              </p>
              <p>
                <strong>Titular:</strong> {adminName} • <strong>RUT:</strong> {issuerRut}
              </p>
              <p>
                <strong>Acreditación:</strong> RNAC MINVU Vigente N° {rnacNumber} • Ley N° 21.442
              </p>
              <p>
                {[
                  company?.address,
                  company?.city || 'La Serena, Coquimbo',
                  company?.phone || '+56 9 5811 8504',
                  company?.email || 'contacto@aranpro.cl',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </div>

          {/* Recuadro Folio Oficial Numerado y Correlativo */}
          <div
            className="shrink-0 rounded-2xl text-center px-5 py-3 border-2"
            style={{
              borderColor: isVoid ? '#b91c1c' : '#0F3D2E',
              backgroundColor: isVoid ? '#fef2f2' : '#FDFBF7',
              minWidth: '215px',
            }}
          >
            <span className="block text-[10px] font-black uppercase tracking-widest text-[#0F3D2E]">
              RUT: {issuerRut}
            </span>
            <strong className="block text-xs font-black uppercase tracking-wider text-[#0F3D2E] mt-1">
              {bill.docKindLabel || 'Boleta de Servicios'}
            </strong>
            <span className="block text-lg font-black font-mono text-[#0F3D2E] mt-1 tracking-tight">
              N° {bill.folio}
            </span>
            <div className="mt-1.5 pt-1.5 border-t border-[#D4B895]/60 flex items-center justify-center gap-1.5">
              <span
                className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider"
                style={{
                  backgroundColor: isVoid
                    ? '#fee2e2'
                    : isPaid
                      ? '#dcfce7'
                      : '#fef3c7',
                  color: isVoid ? '#991b1b' : isPaid ? '#14532d' : '#92400e',
                }}
              >
                {isVoid ? 'ANULADA' : isPaid ? '● PAGADA' : '○ PENDIENTE DE PAGO'}
              </span>
            </div>
          </div>
        </div>

        {/* FICHA DEL RECEPTOR (COMUNIDAD FACTURADA) Y PERÍODO */}
        <section className="rounded-2xl border border-slate-200 bg-slate-50/90 p-3.5 text-xs grid grid-cols-12 gap-y-2 gap-x-4">
          <div className="col-span-8">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Comunidad / Cliente Receptor
            </span>
            <strong className="text-sm font-black text-[#0F3D2E]">{commName}</strong>
            {commAddress && <span className="block text-[11px] text-slate-600">{commAddress}</span>}
          </div>
          <div className="col-span-4 text-right">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              RUT Comunidad
            </span>
            <strong className="text-xs font-mono font-black text-slate-900">
              {commRut || 'En registro'}
            </strong>
            <span className="block text-[11px] text-slate-600 mt-0.5">
              <strong>Emisión:</strong> {formatDate(bill.date)}
            </span>
          </div>

          <div className="col-span-12 pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span>
              <strong className="text-[#0F3D2E]">Período Gasto Común Imputado:</strong>{' '}
              {bill.periodText || `${bill.periodMonth}/${bill.periodYear}`}
            </span>
            <span>
              <strong className="text-[#0F3D2E]">Categoría Contable:</strong>{' '}
              {bill.expenseCategory || 'Administración y Seguros'} (
              {bill.fundSource === 'fondo_reserva' ? 'Fondo de Reserva' : 'Gasto Ordinario'})
            </span>
          </div>
        </section>

        {/* FRANJA EJECUTIVA DE TOTALES */}
        <section
          className="rounded-2xl px-4 py-3 text-white grid grid-cols-3 gap-4"
          style={{ backgroundColor: '#0F3D2E' }}
        >
          <div>
            <span className="text-[10px] uppercase tracking-wider text-[#D4B895] font-bold block">
              Total Gasto Común
            </span>
            <strong className="text-xl font-black text-white">
              {formatCLP(totals.expenseTotal)}
            </strong>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-[#D4B895] font-bold block">
              Líquido a Pagar
            </span>
            <strong className="text-xl font-black text-[#D4B895]">
              {formatCLP(totals.payableAmount)}
            </strong>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-[#D4B895] font-bold block">
              Medio / Referencia
            </span>
            <strong className="text-xs font-bold text-white block mt-1 truncate">
              {isPaid
                ? `${(bill.paymentMethod || 'Transferencia').toUpperCase()}${bill.paymentReference ? ' · ' + bill.paymentReference : ''}`
                : 'Por cancelar según convenio'}
            </strong>
          </div>
        </section>

        {/* TABLA NUMERADA DE SERVICIOS PRESTADOS */}
        <section>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr style={{ backgroundColor: '#0F3D2E', color: '#ffffff' }}>
                <th className="py-2 px-3 text-left w-12 rounded-tl-xl">Ítem</th>
                <th className="py-2 px-3 text-left">
                  Descripción detallada de los servicios profesionales
                </th>
                <th className="py-2 px-3 text-right w-32 rounded-tr-xl">Monto (CLP)</th>
              </tr>
            </thead>
            <tbody>
              {(bill.items || []).map((item, idx) => (
                <tr
                  key={idx}
                  className={
                    idx % 2 === 1
                      ? 'bg-slate-50/80 border-b border-slate-200'
                      : 'bg-white border-b border-slate-200'
                  }
                >
                  <td className="py-2.5 px-3 font-mono font-black text-[#0F3D2E]">
                    {String(idx + 1).padStart(2, '0')}
                  </td>
                  <td className="py-2.5 px-3 text-slate-800 leading-relaxed">{item.concept}</td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                    {formatCLP(item.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              {bill.taxMode === 'retencion_sii' && (
                <>
                  <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                    <td colSpan={2} className="py-1.5 px-3 text-right">
                      Monto Bruto Honorarios
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono">
                      {formatCLP(totals.subtotal)}
                    </td>
                  </tr>
                  <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                    <td colSpan={2} className="py-1.5 px-3 text-right">
                      Retención Impuesto SII ({totals.retentionRate}%)
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono text-rose-700">
                      - {formatCLP(totals.retentionAmount)}
                    </td>
                  </tr>
                </>
              )}
              <tr style={{ backgroundColor: '#0F3D2E', color: '#ffffff' }} className="font-black">
                <td colSpan={2} className="py-2.5 px-3 rounded-bl-xl">
                  TOTAL {bill.taxMode === 'retencion_sii' ? 'LÍQUIDO A PAGAR' : 'SERVICIOS'} •{' '}
                  <span style={{ color: '#D4B895' }}>
                    {numberToSpanishPesos(totals.payableAmount)}
                  </span>
                </td>
                <td
                  className="py-2.5 px-3 text-right font-mono text-sm whitespace-nowrap rounded-br-xl"
                  style={{ color: '#D4B895' }}
                >
                  {formatCLP(totals.payableAmount)}
                </td>
              </tr>
            </tfoot>
          </table>
        </section>

        {/* DATOS DE PAGO / CONCILIACIÓN Y OBSERVACIONES */}
        <section className="grid grid-cols-12 gap-3 text-[11px]">
          <div className="col-span-7 rounded-xl border border-slate-200 bg-[#FDFBF7] p-3 space-y-1">
            <strong className="text-[#0F3D2E] uppercase tracking-wider text-[10px] block">
              Datos de Pago / Transferencia ARANPRO
            </strong>
            {bank.accountNumber ? (
              <p className="text-slate-700 leading-relaxed">
                <strong>Banco:</strong> {bank.bank || 'Por informar'} ·{' '}
                <strong>{bank.accountType || 'Cuenta'}:</strong> {bank.accountNumber}
                <br />
                <strong>Titular:</strong> {bank.holderName || adminName} · <strong>RUT:</strong>{' '}
                {bank.rut || issuerRut}
                <br />
                <strong>Correo confirmación:</strong> {bank.email || company?.email || 'contacto@aranpro.cl'}
              </p>
            ) : (
              <p className="text-slate-700 leading-relaxed">
                <strong>Beneficiario:</strong> {adminName} (RUT {issuerRut})
                <br />
                <strong>Contacto / Comprobantes:</strong> {company?.email || 'contacto@aranpro.cl'} ·{' '}
                {company?.phone || '+56 9 5811 8504'}
              </p>
            )}
          </div>

          <div className="col-span-5 rounded-xl border border-emerald-900/20 bg-emerald-50/60 p-3 space-y-1">
            <strong className="text-[#0F3D2E] uppercase tracking-wider text-[10px] block">
              Estado Contable & Conciliación
            </strong>
            {isPaid ? (
              <p className="text-slate-700 leading-relaxed">
                <strong>Estado:</strong> Cancelado el {formatDate(bill.paymentDate || bill.date)}
                <br />
                <strong>Medio:</strong> {(bill.paymentMethod || 'Transferencia').toUpperCase()}{' '}
                {bill.paymentReference ? `(${bill.paymentReference})` : ''}
              </p>
            ) : (
              <p className="text-slate-700 leading-relaxed">
                <strong>Estado:</strong> Emitida pendiente de pago por la comunidad.
                {bill.paymentReference ? (
                  <>
                    <br />
                    <strong>Ref.:</strong> {bill.paymentReference}
                  </>
                ) : null}
              </p>
            )}
          </div>

          {bill.notes && (
            <div className="col-span-12 rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-700">
              <strong className="text-[#0F3D2E]">Observaciones / Respaldo Comité:</strong>{' '}
              {bill.notes}
            </div>
          )}
        </section>
      </div>

      {/* PIE DE PÁGINA CON SELLO OFICIAL ARANPRO Y FIRMA PROPORCIONAL */}
      <div className="service-bill-footer pt-3 border-t-2 border-slate-200 space-y-2.5">
        <div className="flex items-end justify-between gap-6">
          <div className="flex items-center gap-3">
            <img
              src="/brand/ARANPRO_sello_circular_integral_transparente.png"
              alt="Sello Oficial ARANPRO"
              style={{ width: '58px', height: '58px', objectFit: 'contain' }}
            />
            <div className="text-[10.5px] leading-snug text-slate-600">
              <strong className="text-[#0F3D2E] block uppercase tracking-wide text-[11px]">
                Sello Oficial de Administración
              </strong>
              <span>RNAC MINVU Vigente N° {rnacNumber} • Ley N° 21.442</span>
              <span className="block text-[10px] text-slate-500">
                Respaldo contable válido para rendición mensual de Gastos Comunes
              </span>
            </div>
          </div>

          <div className="text-center min-w-[235px]">
            <div className="min-h-[54px] flex items-end justify-center pb-1">
              {company?.signatureDataUrl ? (
                <img
                  src={company.signatureDataUrl}
                  alt="Firma Administrador"
                  className="mx-auto"
                  style={getSignatureImgStyle(company?.signatureScale, 'standard')}
                />
              ) : null}
            </div>
            <div className="border-t border-slate-700 pt-1">
              <strong className="block text-xs font-black text-slate-900">{adminName}</strong>
              <span className="block text-[10px] font-semibold text-[#0F3D2E]">
                RUT {issuerRut} • Administrador RNAC MINVU N° {rnacNumber}
              </span>
            </div>
          </div>
        </div>

        <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between text-[9.5px] text-slate-500 font-mono">
          <span>ARANPRO Gestión Integral · aranpro.cl</span>
          <strong className="text-[#0F3D2E]">
            {bill.folio} · {commName}
          </strong>
          <span>{company?.phone || '+56 9 5811 8504'}</span>
        </div>
      </div>
    </article>
  );
}

export function CompanyServiceBillingModule({
  initialCommunityId = '',
  onClearInitialCommunity,
  onSelectCommunityToManage,
}) {
  const {
    communities,
    companySettings,
    setCompanySettings,
    addExpense,
    updateExpense,
  } = useCommunity();

  const [notice, setNotice] = useState(null);
  const showAlert = (title, message, tone = 'success', commId = '') => {
    setNotice({ title, message, tone, commId });
  };

  const invoices = Array.isArray(companySettings?.serviceInvoices)
    ? companySettings.serviceInvoices
    : [];

  const activeCommunities = useMemo(
    () => communities.filter((c) => c.handoverStatus !== 'ENTREGADA'),
    [communities]
  );

  const defaultComm =
    activeCommunities.find((c) => c.id === initialCommunityId) ||
    activeCommunities[0] ||
    communities[0] ||
    null;

  const [creating, setCreating] = useState(Boolean(initialCommunityId));
  const [editingBill, setEditingBill] = useState(null);
  const [previewBill, setPreviewBill] = useState(null);
  const [captureBill, setCaptureBill] = useState(null);
  const [busyId, setBusyId] = useState('');
  const [filterCommunityId, setFilterCommunityId] = useState('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [showBankConfig, setShowBankConfig] = useState(false);

  const captureRef = useRef(null);

  // Estado del formulario de emisión / edición
  const makeInitialForm = (comm = defaultComm, existing = null) => {
    if (existing) {
      return {
        communityId: existing.communityId || comm?.id || '',
        date: existing.date || todayISO(),
        periodMonth: existing.periodMonth || comm?.activePeriod?.month || new Date().getMonth() + 1,
        periodYear: existing.periodYear || comm?.activePeriod?.year || new Date().getFullYear(),
        docKindLabel: existing.docKindLabel || 'Boleta de Servicios',
        taxMode: existing.taxMode || 'directo',
        retentionRate: existing.retentionRate || 15.25,
        expenseCategory: existing.expenseCategory || 'Administración y Seguros',
        fundSource: existing.fundSource || 'ordinario',
        paymentStatus: existing.paymentStatus || 'pagado',
        paymentMethod: existing.paymentMethod || 'cheque',
        paymentReference: existing.paymentReference || '',
        paymentDate: existing.paymentDate || existing.date || todayISO(),
        approvedByCommittee:
          existing.approvedByCommittee !== undefined ? Boolean(existing.approvedByCommittee) : true,
        notes: existing.notes || '',
        autoLinkExpense: true,
        items:
          Array.isArray(existing.items) && existing.items.length
            ? existing.items.map((it) => ({
                concept: it.concept || '',
                amount: String(it.amount || ''),
              }))
            : [{ concept: '', amount: '' }],
      };
    }

    const pMonth = comm?.activePeriod?.month || new Date().getMonth() + 1;
    const pYear = comm?.activePeriod?.year || new Date().getFullYear();
    const monthName = (MONTH_NAMES[pMonth - 1] || 'mes').toLowerCase();
    return {
      communityId: comm?.id || '',
      date: todayISO(),
      periodMonth: pMonth,
      periodYear: pYear,
      docKindLabel: 'Boleta de Servicios',
      taxMode: 'directo',
      retentionRate: 15.25,
      expenseCategory: 'Administración y Seguros',
      fundSource: 'ordinario',
      paymentStatus: 'pagado',
      paymentMethod: 'cheque',
      paymentReference: '',
      paymentDate: todayISO(),
      approvedByCommittee: true,
      notes: '',
      autoLinkExpense: true,
      items: [
        {
          concept: `Honorarios profesionales de administración integral de condominio correspondientes a ${monthName} de ${pYear}.`,
          amount: '',
        },
      ],
    };
  };

  const [form, setForm] = useState(() => makeInitialForm(defaultComm, null));

  useEffect(() => {
    if (initialCommunityId) {
      const target = communities.find((c) => c.id === initialCommunityId);
      if (target) {
        setEditingBill(null);
        setForm(makeInitialForm(target, null));
        setCreating(true);
      }
      if (typeof onClearInitialCommunity === 'function') {
        onClearInitialCommunity();
      }
    }
  }, [initialCommunityId]);

  // Datos bancarios de cobro ARANPRO
  const [bankForm, setBankForm] = useState(() => ({
    bank: companySettings?.billingBankInfo?.bank || 'Banco Estado',
    accountType: companySettings?.billingBankInfo?.accountType || 'Cuenta Corriente',
    accountNumber: companySettings?.billingBankInfo?.accountNumber || '',
    holderName:
      companySettings?.billingBankInfo?.holderName ||
      companySettings?.adminName ||
      'John Andrés Arancibia Maureira',
    rut:
      companySettings?.billingBankInfo?.rut ||
      companySettings?.companyRut ||
      companySettings?.adminRut ||
      '16.012.871-2',
    email: companySettings?.billingBankInfo?.email || companySettings?.email || 'contacto@aranpro.cl',
  }));

  const saveBankConfig = (e) => {
    e.preventDefault();
    setCompanySettings((prev) => ({
      ...prev,
      billingBankInfo: bankForm,
    }));
    setShowBankConfig(false);
    if (typeof showAlert === 'function') {
      showAlert(
        'Datos de cobro guardados',
        'Tu cuenta receptora aparecerá automáticamente en todas las boletas de servicios ARANPRO.',
        'success'
      );
    }
  };

  const nextPreviewFolio = useMemo(
    () =>
      computeNextServiceBillFolio(
        invoices,
        companySettings?.serviceInvoiceLastSeq || 0,
        form.date
      ).folio,
    [invoices, companySettings?.serviceInvoiceLastSeq, form.date]
  );

  // Verifica en vivo si una boleta sigue vinculada al gasto común activo o histórico de su comunidad
  const getLinkState = (bill) => {
    const comm = communities.find((c) => c.id === bill.communityId);
    if (!comm) return { status: 'missing_comm', comm: null, expense: null };
    const expId = bill.linkedExpenseId || `exp-aranpro-${bill.id}`;
    const activeExp = (comm.expenses || []).find(
      (e) => e.id === expId || e.linkedServiceBillId === bill.id || e.documentNumber === bill.folio
    );
    if (activeExp) return { status: 'active', comm, expense: activeExp };
    const histExp = (comm.historicalExpenses || []).find(
      (e) =>
        String(e.id).replace(/^hexp-/, '') === expId ||
        e.linkedServiceBillId === bill.id ||
        e.documentNumber === bill.folio
    );
    if (histExp) return { status: 'historical', comm, expense: histExp };
    return { status: 'unlinked', comm, expense: null };
  };

  // Genera un PDF liviano (~95 KB) en DataURL Base64 desde el contenedor de captura
  const renderBillPdfDataUrl = async (billToRender) => {
    setCaptureBill(billToRender);
    await new Promise((r) => setTimeout(r, 120));
    const el = captureRef.current;
    if (!el) return '';
    try {
      const canvas = await html2canvas(el, {
        scale: 1.75,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        logging: false,
      });
      const imgData = canvas.toDataURL('image/jpeg', 0.9);
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'pt',
        format: 'letter',
      });
      pdf.addImage(imgData, 'JPEG', 0, 0, 612, 792, undefined, 'FAST');
      return pdf.output('datauristring');
    } catch (err) {
      console.warn('[CompanyServiceBillingModule] No se pudo capturar PDF adjunto:', err);
      return '';
    } finally {
      setCaptureBill(null);
    }
  };

  // Vincula o actualiza la boleta en el Gasto Común del mes de la comunidad requerida
  const syncBillToCommunityExpense = async (bill, { silent = false } = {}) => {
    const comm = communities.find((c) => c.id === bill.communityId);
    if (!comm) {
      if (!silent && typeof showAlert === 'function') {
        showAlert('Comunidad no encontrada', 'Selecciona una comunidad activa para vincular el gasto.', 'warning');
      }
      return bill;
    }

    setBusyId(bill.id);
    try {
      const pdfDataUrl = await renderBillPdfDataUrl(bill);
      const totals = computeBillAmounts(bill.items, bill.taxMode, bill.retentionRate);
      const expId = bill.linkedExpenseId || `exp-aranpro-${bill.id}`;
      const existingActive = (comm.expenses || []).find(
        (e) => e.id === expId || e.linkedServiceBillId === bill.id || e.documentNumber === bill.folio
      );

      const summaryConcepts = (bill.items || [])
        .map((it) => it.concept.trim())
        .filter(Boolean)
        .join(' · ');

      const issuerRut =
        (companySettings?.companyRut &&
        !String(companySettings.companyRut).includes('76.999.888')
          ? companySettings.companyRut
          : companySettings?.adminRut) || '16.012.871-2';

      const cleanCommSlug = (comm.name || 'Comunidad').replace(/[^a-zA-Z0-9_-]/g, '_');
      const expensePayload = {
        id: existingActive ? existingActive.id : expId,
        linkedServiceBillId: bill.id,
        category: bill.expenseCategory || 'Administración y Seguros',
        description:
          summaryConcepts ||
          `${bill.docKindLabel || 'Boleta de Servicios'} ARANPRO (${bill.periodText})`,
        provider: companySettings?.provisionalName || 'ARANPRO • Gestión Integral',
        providerRut: issuerRut,
        documentType: bill.docKindLabel || 'Boleta de Servicios',
        documentNumber: bill.folio,
        date: bill.date,
        amount: totals.expenseTotal,
        fundSource: bill.fundSource || 'ordinario',
        isRecurring: true,
        status: bill.paymentStatus === 'pagado' ? 'pagado' : 'pendiente',
        paymentDate:
          bill.paymentStatus === 'pagado' ? bill.paymentDate || bill.date : '',
        paymentMethod: bill.paymentMethod || 'transferencia',
        paymentReference: bill.paymentReference || bill.folio,
        approvedByCommittee: Boolean(bill.approvedByCommittee),
        approvedAt: bill.approvedByCommittee ? bill.date : null,
        receiptUrl: pdfDataUrl || existingActive?.receiptUrl || '',
        fileName: `${bill.folio}_${cleanCommSlug}.pdf`,
        receiptNotes: [
          `Boleta correlativa ${bill.folio} emitida desde Mi Empresa (${bill.periodText}).`,
          bill.notes,
        ]
          .filter(Boolean)
          .join(' '),
      };

      if (existingActive) {
        updateExpense(comm.id, existingActive.id, expensePayload);
      } else {
        addExpense(comm.id, expensePayload);
      }

      const updatedBill = {
        ...bill,
        linkedExpenseId: expensePayload.id,
        linkedAt: new Date().toISOString(),
      };

      setCompanySettings((prev) => ({
        ...prev,
        serviceInvoices: (prev?.serviceInvoices || []).map((b) =>
          b.id === updatedBill.id ? updatedBill : b
        ),
      }));

      if (!silent && typeof showAlert === 'function') {
        showAlert(
          existingActive
            ? 'Gasto común actualizado con éxito'
            : 'Boleta vinculada al Gasto Común',
          `La boleta ${bill.folio} (${formatCLP(totals.expenseTotal)}) quedó registrada con su PDF oficial ARANPRO en Gastos & Respaldos de ${comm.name}.`,
          'success',
          comm.id
        );
      }

      return updatedBill;
    } finally {
      setBusyId('');
    }
  };

  const handleSaveBill = async (e) => {
    e.preventDefault();
    const comm = communities.find((c) => c.id === form.communityId);
    if (!comm) {
      if (typeof showAlert === 'function') {
        showAlert('Selecciona una comunidad', 'Elige la comunidad destinataria de la boleta.', 'warning');
      }
      return;
    }

    const cleanItems = (form.items || [])
      .map((it) => ({
        concept: String(it.concept || '').trim(),
        amount: Math.round(Number(it.amount || 0)),
      }))
      .filter((it) => it.concept && it.amount > 0);

    if (!cleanItems.length) {
      if (typeof showAlert === 'function') {
        showAlert(
          'Agrega al menos un servicio con monto',
          'Cada línea debe tener una descripción y un monto positivo en pesos.',
          'warning'
        );
      }
      return;
    }

    const totals = computeBillAmounts(cleanItems, form.taxMode, form.retentionRate);
    const periodText = formatPeriodText(form.periodMonth, form.periodYear);

    let savedBill;
    let nextSeqToStore = Number(companySettings?.serviceInvoiceLastSeq || 0);

    if (editingBill) {
      savedBill = {
        ...editingBill,
        communityId: comm.id,
        communityName: comm.name,
        communityHolderName: comm.bankInfo?.holderName || comm.name,
        communityRut: comm.rut || comm.bankInfo?.rut || '',
        communityAddress: [comm.address, comm.city].filter(Boolean).join(', '),
        date: form.date,
        periodMonth: Number(form.periodMonth),
        periodYear: Number(form.periodYear),
        periodText,
        docKindLabel: form.docKindLabel,
        taxMode: form.taxMode,
        retentionRate: Number(form.retentionRate) || 0,
        expenseCategory: form.expenseCategory,
        fundSource: form.fundSource,
        paymentStatus: form.paymentStatus,
        paymentMethod: form.paymentMethod,
        paymentReference: String(form.paymentReference || '').trim(),
        paymentDate: form.paymentStatus === 'pagado' ? form.paymentDate || form.date : '',
        approvedByCommittee: Boolean(form.approvedByCommittee),
        notes: String(form.notes || '').trim(),
        items: cleanItems,
        totalAmount: totals.expenseTotal,
        payableAmount: totals.payableAmount,
        updatedAt: new Date().toISOString(),
      };

      setCompanySettings((prev) => ({
        ...prev,
        serviceInvoices: (prev?.serviceInvoices || []).map((b) =>
          b.id === savedBill.id ? savedBill : b
        ),
      }));
    } else {
      const { folio, folioSeq } = computeNextServiceBillFolio(
        invoices,
        companySettings?.serviceInvoiceLastSeq || 0,
        form.date
      );
      nextSeqToStore = folioSeq;
      const id =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `sb-${Date.now()}`;

      savedBill = {
        id,
        folio,
        folioSeq,
        status: 'emitida',
        communityId: comm.id,
        communityName: comm.name,
        communityHolderName: comm.bankInfo?.holderName || comm.name,
        communityRut: comm.rut || comm.bankInfo?.rut || '',
        communityAddress: [comm.address, comm.city].filter(Boolean).join(', '),
        date: form.date,
        periodMonth: Number(form.periodMonth),
        periodYear: Number(form.periodYear),
        periodText,
        docKindLabel: form.docKindLabel,
        taxMode: form.taxMode,
        retentionRate: Number(form.retentionRate) || 0,
        expenseCategory: form.expenseCategory,
        fundSource: form.fundSource,
        paymentStatus: form.paymentStatus,
        paymentMethod: form.paymentMethod,
        paymentReference: String(form.paymentReference || '').trim(),
        paymentDate: form.paymentStatus === 'pagado' ? form.paymentDate || form.date : '',
        approvedByCommittee: Boolean(form.approvedByCommittee),
        notes: String(form.notes || '').trim(),
        items: cleanItems,
        totalAmount: totals.expenseTotal,
        payableAmount: totals.payableAmount,
        linkedExpenseId: '',
        createdAt: new Date().toISOString(),
      };

      setCompanySettings((prev) => ({
        ...prev,
        serviceInvoiceLastSeq: nextSeqToStore,
        serviceInvoices: [savedBill, ...(prev?.serviceInvoices || [])],
      }));
    }

    setCreating(false);
    setEditingBill(null);

    if (form.autoLinkExpense || editingBill?.linkedExpenseId) {
      const finalLinked = await syncBillToCommunityExpense(savedBill, { silent: false });
      setPreviewBill(finalLinked);
    } else {
      setPreviewBill(savedBill);
    }
  };

  const handleQuickMarkPaid = async (bill) => {
    const updated = {
      ...bill,
      paymentStatus: 'pagado',
      paymentDate: todayISO(),
      updatedAt: new Date().toISOString(),
    };
    setCompanySettings((prev) => ({
      ...prev,
      serviceInvoices: (prev?.serviceInvoices || []).map((b) =>
        b.id === bill.id ? updated : b
      ),
    }));
    const linkState = getLinkState(updated);
    if (linkState.status === 'active') {
      await syncBillToCommunityExpense(updated, { silent: false });
    }
  };

  const handleDuplicateNextMonth = (bill) => {
    const comm = communities.find((c) => c.id === bill.communityId) || defaultComm;
    let nextMonth = (Number(bill.periodMonth) || 12) + 1;
    let nextYear = Number(bill.periodYear) || new Date().getFullYear();
    if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    const nextMonthName = (MONTH_NAMES[nextMonth - 1] || 'mes').toLowerCase();
    setEditingBill(null);
    setForm({
      ...makeInitialForm(comm, bill),
      date: todayISO(),
      periodMonth: nextMonth,
      periodYear: nextYear,
      paymentReference: '',
      paymentDate: todayISO(),
      autoLinkExpense: true,
      items: (bill.items || []).map((it) => ({
        concept: String(it.concept || '').replace(
          /\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\s+de\s+\d{4}/i,
          `${nextMonthName} de ${nextYear}`
        ),
        amount: String(it.amount || ''),
      })),
    });
    setCreating(true);
  };

  const handleDeleteUnlinked = (bill) => {
    setCompanySettings((prev) => ({
      ...prev,
      serviceInvoices: (prev?.serviceInvoices || []).filter((b) => b.id !== bill.id),
    }));
    setConfirmDeleteId('');
    if (previewBill?.id === bill.id) setPreviewBill(null);
  };

  const filteredInvoices = useMemo(() => {
    const sorted = [...invoices].sort(
      (a, b) => Number(b.folioSeq || 0) - Number(a.folioSeq || 0)
    );
    if (filterCommunityId === 'ALL') return sorted;
    return sorted.filter((b) => b.communityId === filterCommunityId);
  }, [invoices, filterCommunityId]);

  const kpis = useMemo(() => {
    const activeRows = invoices.filter((b) => b.status !== 'anulada');
    const totalBilled = activeRows.reduce((s, b) => s + Number(b.totalAmount || 0), 0);
    const totalPaid = activeRows
      .filter((b) => b.paymentStatus === 'pagado')
      .reduce((s, b) => s + Number(b.payableAmount || b.totalAmount || 0), 0);
    const linkedCount = activeRows.filter((b) => {
      const st = getLinkState(b).status;
      return st === 'active' || st === 'historical';
    }).length;
    return { count: activeRows.length, totalBilled, totalPaid, linkedCount };
  }, [invoices, communities]);

  const formTotals = computeBillAmounts(form.items, form.taxMode, form.retentionRate);

  const addQuickTemplateLine = (kind) => {
    const monthName = (MONTH_NAMES[(Number(form.periodMonth) || 1) - 1] || 'mes').toLowerCase();
    const presets = {
      honorarios: `Honorarios profesionales de administración integral de condominio correspondientes a ${monthName} de ${form.periodYear}.`,
      tramites: `Gestión administrativa extraordinaria, trámites documentales y representación ante entidades (${monthName} ${form.periodYear}).`,
      inspeccion: `Supervisión e inspección técnica de infraestructura, mantenciones y recepción de trabajos en terreno.`,
    };
    const text = presets[kind] || '';
    setForm((prev) => {
      const hasEmptyFirst =
        prev.items.length === 1 && !prev.items[0].concept.trim() && !prev.items[0].amount;
      return {
        ...prev,
        items: hasEmptyFirst
          ? [{ concept: text, amount: '' }]
          : [...prev.items, { concept: text, amount: '' }],
      };
    });
  };

  return (
    <div className="space-y-6">
      {/* Contenedor oculto de ancho fijo Carta para capturar PDF oficial de respaldo */}
      {captureBill && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '-9999px',
            top: 0,
            width: '794px',
            backgroundColor: '#ffffff',
            zIndex: -1,
          }}
        >
          <div ref={captureRef}>
            <AranproServiceBillSheet
              bill={captureBill}
              community={communities.find((c) => c.id === captureBill.communityId)}
              company={companySettings}
            />
          </div>
        </div>
      )}

      {/* AVISO CORPORATIVO DE CONFIRMACIÓN Y ACCESO DIRECTO A GASTOS COMUNES */}
      {notice && (
        <div
          className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs ${
            notice.tone === 'warning'
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-emerald-50 border-emerald-300 text-[#0F3D2E]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-700" />
            <div className="text-xs space-y-0.5">
              <strong className="block text-sm font-black">{notice.title}</strong>
              <p className="text-slate-700">{notice.message}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {notice.commId && onSelectCommunityToManage && (
              <button
                type="button"
                onClick={() => onSelectCommunityToManage(notice.commId, 'gastos')}
                className="px-3.5 py-2 rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] text-[#D4B895] font-black text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <span>Ver en Gastos Comunes</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="p-1.5 rounded-lg hover:bg-black/5 text-slate-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* BARRA SUPERIOR DE KPIs Y ACCIONES */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-white p-4 rounded-3xl border border-slate-200 shadow-xs">
        <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
            Próximo Folio Correlativo
          </span>
          <strong className="text-xl font-black font-mono text-[#0F3D2E] mt-0.5 block">
            {nextPreviewFolio}
          </strong>
          <span className="text-[11px] text-slate-500">Numeración única ARANPRO</span>
        </div>

        <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
            Total Emitido ({kpis.count})
          </span>
          <strong className="text-xl font-black text-slate-900 mt-0.5 block">
            {formatCLP(kpis.totalBilled)}
          </strong>
          <span className="text-[11px] text-slate-500">Servicios y honorarios</span>
        </div>

        <div className="p-3.5 bg-emerald-50/70 rounded-2xl border border-emerald-100">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
            Recaudado / Pagado
          </span>
          <strong className="text-xl font-black text-emerald-950 mt-0.5 block">
            {formatCLP(kpis.totalPaid)}
          </strong>
          <span className="text-[11px] text-emerald-800">Con comprobante emitido</span>
        </div>

        <div className="p-3.5 bg-[#FDFBF7] rounded-2xl border border-[#D4B895]/60 flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#0F3D2E] block">
              Vinculadas a Gasto Común
            </span>
            <strong className="text-xl font-black text-[#0F3D2E] mt-0.5 block">
              {kpis.linkedCount} / {kpis.count}
            </strong>
          </div>
          <span className="text-[11px] text-slate-600">Con respaldo PDF automático</span>
        </div>
      </div>

      {/* PANEL PRINCIPAL */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-[#0F3D2E] bg-[#D4B895]/35 px-2.5 py-0.5 rounded-full">
              Facturación & Respaldo Interno ARANPRO
            </span>
            <h2 className="text-xl font-black text-slate-900 mt-1">
              Boletas Correlativas de Servicios para Comunidades
            </h2>
            <p className="text-xs text-slate-500">
              Emite tu boleta numerada con logo, timbre y firma oficial ARANPRO y vincúlala en un clic al Gasto Común del mes con su PDF de respaldo adjunto.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowBankConfig((v) => !v)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Landmark className="w-3.5 h-3.5 text-[#0F3D2E]" />
              <span>Cuenta de Cobro ARANPRO</span>
            </button>

            {!creating && !editingBill && (
              <button
                type="button"
                onClick={() => {
                  setEditingBill(null);
                  setForm(makeInitialForm(defaultComm, null));
                  setCreating(true);
                }}
                className="px-4 py-2.5 rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] text-[#D4B895] font-black text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>+ Emitir Nueva Boleta ({nextPreviewFolio})</span>
              </button>
            )}
          </div>
        </div>

        {/* CONFIGURACIÓN RÁPIDA DE CUENTA BANCARIA ARANPRO PARA IMPRIMIR EN LAS BOLETAS */}
        {showBankConfig && (
          <form
            onSubmit={saveBankConfig}
            className="rounded-2xl border border-[#D4B895] bg-[#FDFBF7] p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <strong className="text-xs font-black uppercase tracking-wider text-[#0F3D2E]">
                Datos Bancarios de Recepción ARANPRO (se imprimen en cada boleta)
              </strong>
              <button
                type="button"
                onClick={() => setShowBankConfig(false)}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Banco</label>
                <input
                  type="text"
                  value={bankForm.bank}
                  onChange={(e) => setBankForm({ ...bankForm, bank: e.target.value })}
                  placeholder="Ej: Banco Santander / Banco Estado"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Tipo de Cuenta</label>
                <input
                  type="text"
                  value={bankForm.accountType}
                  onChange={(e) => setBankForm({ ...bankForm, accountType: e.target.value })}
                  placeholder="Cuenta Corriente / Vista"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Número de Cuenta</label>
                <input
                  type="text"
                  value={bankForm.accountNumber}
                  onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
                  placeholder="Ej: 0-000-1234567-8"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Titular</label>
                <input
                  type="text"
                  value={bankForm.holderName}
                  onChange={(e) => setBankForm({ ...bankForm, holderName: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">RUT Titular</label>
                <input
                  type="text"
                  value={bankForm.rut}
                  onChange={(e) => setBankForm({ ...bankForm, rut: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Correo Comprobantes</label>
                <input
                  type="email"
                  value={bankForm.email}
                  onChange={(e) => setBankForm({ ...bankForm, email: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] text-white font-bold text-xs cursor-pointer"
              >
                Guardar Datos Bancarios ARANPRO
              </button>
            </div>
          </form>
        )}

        {/* FORMULARIO DE EMISIÓN / EDICIÓN */}
        {(creating || editingBill) && (
          <form
            onSubmit={handleSaveBill}
            className="rounded-2xl border-2 border-[#0F3D2E]/20 bg-slate-50/70 p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-black text-[#0F3D2E]">
                  {editingBill
                    ? `Editar ${editingBill.docKindLabel || 'Boleta'} ${editingBill.folio}`
                    : `Nueva Boleta de Servicios Correlativa • Folio ${nextPreviewFolio}`}
                </h3>
                <p className="text-xs text-slate-500">
                  Al guardar se genera el documento oficial ARANPRO y, si dejas marcada la casilla inferior, queda cargado directamente en los Gastos Comunes de la comunidad.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#0F3D2E] text-[#D4B895] font-mono font-black text-xs">
                {editingBill ? editingBill.folio : nextPreviewFolio}
              </span>
            </div>

            {/* 1. Comunidad, Período y Fecha */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Comunidad Destinataria *
                </label>
                <select
                  required
                  value={form.communityId}
                  onChange={(e) => {
                    const comm = communities.find((c) => c.id === e.target.value);
                    const pMonth = comm?.activePeriod?.month || form.periodMonth;
                    const pYear = comm?.activePeriod?.year || form.periodYear;
                    setForm({
                      ...form,
                      communityId: e.target.value,
                      periodMonth: pMonth,
                      periodYear: pYear,
                    });
                  }}
                  className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl font-bold text-slate-900"
                >
                  {communities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.bankInfo?.rut ? `(RUT ${c.bankInfo.rut})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Fecha de Emisión *</label>
                <input
                  type="date"
                  required
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl font-semibold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Mes Gasto Común Imputado
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={form.periodMonth}
                    onChange={(e) => setForm({ ...form, periodMonth: Number(e.target.value) })}
                    className="px-2.5 py-2.5 bg-white border border-slate-300 rounded-xl font-semibold"
                  >
                    {MONTH_NAMES.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={2024}
                    max={2035}
                    value={form.periodYear}
                    onChange={(e) => setForm({ ...form, periodYear: Number(e.target.value) })}
                    className="px-2.5 py-2.5 bg-white border border-slate-300 rounded-xl font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Título del Comprobante</label>
                <select
                  value={form.docKindLabel}
                  onChange={(e) => setForm({ ...form, docKindLabel: e.target.value })}
                  className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl font-semibold"
                >
                  <option value="Boleta de Servicios">Boleta de Servicios</option>
                  <option value="Comprobante de Honorarios">Comprobante de Honorarios</option>
                  <option value="Nota de Cobro de Servicios">Nota de Cobro de Servicios</option>
                </select>
              </div>
            </div>

            {/* 2. Líneas de Servicios Numeradas */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-xs font-black uppercase tracking-wider text-[#0F3D2E]">
                  Detalle de Servicios Prestados a la Comunidad
                </strong>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => addQuickTemplateLine('honorarios')}
                    className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#0F3D2E] border border-emerald-200 text-[11px] font-bold cursor-pointer"
                  >
                    + Honorarios Mensuales
                  </button>
                  <button
                    type="button"
                    onClick={() => addQuickTemplateLine('tramites')}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                  >
                    + Gestión / Trámites
                  </button>
                  <button
                    type="button"
                    onClick={() => addQuickTemplateLine('inspeccion')}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                  >
                    + Supervisión Técnica
                  </button>
                </div>
              </div>

              {form.items.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-[36px_minmax(0,1fr)_140px_auto] gap-2 items-center text-xs"
                >
                  <span className="h-9 rounded-lg bg-[#0F3D2E]/10 text-[#0F3D2E] font-mono font-black flex items-center justify-center">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <input
                    type="text"
                    required
                    placeholder="Descripción del servicio (ej: Honorarios de administración diciembre 2026)"
                    value={item.concept}
                    onChange={(e) => {
                      const next = form.items.map((row, n) =>
                        n === idx ? { ...row, concept: e.target.value } : row
                      );
                      setForm({ ...form, items: next });
                    }}
                    className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-medium"
                  />
                  <input
                    type="number"
                    required
                    min={1}
                    step={1}
                    placeholder="Monto CLP"
                    value={item.amount}
                    onChange={(e) => {
                      const next = form.items.map((row, n) =>
                        n === idx ? { ...row, amount: e.target.value } : row
                      );
                      setForm({ ...form, items: next });
                    }}
                    className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-right"
                  />
                  {form.items.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          items: form.items.filter((_, n) => n !== idx),
                        })
                      }
                      className="px-2.5 py-2 rounded-xl border border-slate-200 hover:bg-rose-50 text-rose-600 font-bold cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setForm({ ...form, items: [...form.items, { concept: '', amount: '' }] })
                  }
                  className="px-3 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                >
                  + Agregar otra línea de servicio
                </button>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <label className="font-semibold text-slate-600">Modalidad:</label>
                  <select
                    value={form.taxMode}
                    onChange={(e) => setForm({ ...form, taxMode: e.target.value })}
                    className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                  >
                    <option value="directo">Monto Directo / Neto Exento</option>
                    <option value="retencion_sii">Con desglose Retención SII</option>
                  </select>
                  {form.taxMode === 'retencion_sii' && (
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="40"
                      value={form.retentionRate}
                      onChange={(e) => setForm({ ...form, retentionRate: e.target.value })}
                      className="w-20 px-2 py-1.5 bg-slate-50 border border-slate-300 rounded-lg font-mono text-right"
                      title="Porcentaje retención SII"
                    />
                  )}
                </div>
              </div>
            </div>

            {/* 3. Estado de Pago, Categoría Contable y Observaciones */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Estado del Pago</label>
                <select
                  value={form.paymentStatus}
                  onChange={(e) => setForm({ ...form, paymentStatus: e.target.value })}
                  className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl font-bold"
                >
                  <option value="pagado">● Pagado (Listo para conciliar)</option>
                  <option value="pendiente">○ Pendiente de pago</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Medio de Pago</label>
                <select
                  value={form.paymentMethod}
                  onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                  className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl font-semibold"
                >
                  <option value="cheque">Cheque</option>
                  <option value="transferencia">Transferencia Bancaria</option>
                  <option value="efectivo">Efectivo / Caja</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  N° Cheque / Operación (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej: Cheque 499 o Transf."
                  value={form.paymentReference}
                  onChange={(e) => setForm({ ...form, paymentReference: e.target.value })}
                  className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl font-mono"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Categoría en Gasto Común
                </label>
                <select
                  value={form.expenseCategory}
                  onChange={(e) => setForm({ ...form, expenseCategory: e.target.value })}
                  className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl font-semibold"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">
                  Observaciones / Referencia de Autorización Comité (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej: Autorizado según Solicitud de Egresos SF-2026-001 del Comité de Administración."
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Fondo a Imputar</label>
                <select
                  value={form.fundSource}
                  onChange={(e) => setForm({ ...form, fundSource: e.target.value })}
                  className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl font-semibold"
                >
                  <option value="ordinario">Gasto Común Ordinario</option>
                  <option value="fondo_reserva">Fondo de Reserva</option>
                </select>
              </div>
            </div>

            {/* Casillas de vinculación directa y visación */}
            <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.autoLinkExpense}
                  onChange={(e) => setForm({ ...form, autoLinkExpense: e.target.checked })}
                  className="mt-0.5 w-4 h-4 accent-[#0F3D2E]"
                />
                <span>
                  <strong className="text-[#0F3D2E] block">
                    Vincular automáticamente al Gasto Común del mes de la comunidad seleccionada
                  </strong>
                  <span className="text-slate-600">
                    Inserta o actualiza el egreso en <b>Nómina & Respaldos</b> con el PDF oficial ARANPRO ya adjunto para vecinos, cierre mensual y conciliación de Fondos por rendir.
                  </span>
                </span>
              </label>

              <label className="flex items-center gap-2 shrink-0 font-bold text-[#0F3D2E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.approvedByCommittee}
                  onChange={(e) =>
                    setForm({ ...form, approvedByCommittee: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#0F3D2E]"
                />
                <span>Visado por Comité</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
              <div>
                <span className="text-xs text-slate-500 block">
                  Total Gasto Común: <b>{formatCLP(formTotals.expenseTotal)}</b>
                  {form.taxMode === 'retencion_sii' &&
                    ` · Líquido a pagar: ${formatCLP(formTotals.payableAmount)}`}
                </span>
                {formTotals.payableAmount > 0 && (
                  <span className="text-[11px] font-semibold text-[#0F3D2E]">
                    {numberToSpanishPesos(formTotals.payableAmount)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCreating(false);
                    setEditingBill(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={Boolean(busyId)}
                  className="px-5 py-2.5 rounded-xl bg-[#0F3D2E] hover:bg-[#0A291F] text-[#D4B895] font-black text-xs cursor-pointer disabled:opacity-50"
                >
                  {editingBill
                    ? 'Guardar Cambios y Actualizar PDF'
                    : `Emitir ${nextPreviewFolio}${form.autoLinkExpense ? ' y Vincular a Gasto Común' : ''}`}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* FILTRO Y REGISTRO HISTÓRICO CORRELATIVO DE BOLETAS EMITIDAS */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-900">
              Registro Correlativo de Boletas Emitidas ({filteredInvoices.length})
            </h3>
            {communities.length > 1 && (
              <select
                value={filterCommunityId}
                onChange={(e) => setFilterCommunityId(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700"
              >
                <option value="ALL">Todas las comunidades</option>
                {communities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {filteredInvoices.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 p-8 text-center space-y-2">
              <FileCheck2 className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-700">
                Aún no has emitido boletas de servicios correlativas
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Haz clic en <b>+ Emitir Nueva Boleta ({nextPreviewFolio})</b> para generar tu primera boleta con formato oficial ARANPRO y cargarla automáticamente al Gasto Común de la comunidad.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 overflow-hidden">
              {filteredInvoices.map((bill) => {
                const link = getLinkState(bill);
                const isBusy = busyId === bill.id;
                const isPaid = bill.paymentStatus === 'pagado';
                return (
                  <div
                    key={bill.id}
                    className="p-4 bg-white hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg bg-[#0F3D2E] text-[#D4B895] font-mono font-black text-xs">
                          {bill.folio}
                        </span>
                        <strong className="text-sm font-black text-slate-900">
                          {link.comm?.name || bill.communityName}
                        </strong>
                        <span className="text-xs text-slate-500">
                          · {bill.periodText || `${bill.periodMonth}/${bill.periodYear}`} · Emitida{' '}
                          {formatDate(bill.date)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            isPaid
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {isPaid
                            ? `● PAGADA${bill.paymentReference ? ' (' + bill.paymentReference + ')' : ''}`
                            : '○ PENDIENTE'}
                        </span>
                        {link.status === 'active' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-[#0F3D2E] border border-emerald-200">
                            ✓ Vinculada a Gasto Común
                          </span>
                        ) : link.status === 'historical' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            ✓ Archivada en Cierre Histórico
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200">
                            Sin vincular al Gasto Común
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 truncate">
                        {(bill.items || []).map((i) => i.concept).join(' · ')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <strong className="text-base font-black text-[#0F3D2E] font-mono mr-2">
                        {formatCLP(bill.totalAmount)}
                      </strong>

                      <button
                        type="button"
                        onClick={() => setPreviewBill(bill)}
                        className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#0F3D2E]" />
                        <span>Ver / PDF</span>
                      </button>

                      {link.status !== 'historical' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => syncBillToCommunityExpense(bill, { silent: false })}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                            link.status === 'active'
                              ? 'border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-[#0F3D2E]'
                              : 'bg-[#0F3D2E] hover:bg-[#0A291F] text-[#D4B895]'
                          }`}
                          title="Crear o sincronizar gasto y respaldo PDF en Gastos Comunes de la comunidad"
                        >
                          {link.status === 'active' ? (
                            <>
                              <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                              <span>Sincronizar Gasto</span>
                            </>
                          ) : (
                            <>
                              <Link2 className="w-3.5 h-3.5" />
                              <span>Vincular a Gasto Común</span>
                            </>
                          )}
                        </button>
                      )}

                      {!isPaid && (
                        <button
                          type="button"
                          onClick={() => handleQuickMarkPaid(bill)}
                          className="px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold cursor-pointer"
                        >
                          ✓ Marcar Pagada
                        </button>
                      )}

                      {link.status !== 'historical' && (
                        <button
                          type="button"
                          onClick={() => {
                            const comm =
                              communities.find((c) => c.id === bill.communityId) || defaultComm;
                            setCreating(false);
                            setEditingBill(bill);
                            setForm(makeInitialForm(comm, bill));
                          }}
                          className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                          title="Editar boleta"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDuplicateNextMonth(bill)}
                        className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                        title="Duplicar para el próximo mes"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>

                      {onSelectCommunityToManage && link.comm && (
                        <button
                          type="button"
                          onClick={() => onSelectCommunityToManage(link.comm.id, 'gastos')}
                          className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-[#0F3D2E] cursor-pointer"
                          title={`Abrir Gastos Comunes de ${link.comm.name}`}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {link.status === 'unlinked' && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(bill.id)}
                          className="p-1.5 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                          title="Eliminar boleta no vinculada"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {confirmDeleteId === bill.id && (
                      <div className="w-full mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-300 flex items-center justify-between text-xs">
                        <span className="font-bold text-amber-950">
                          ¿Eliminar la boleta no vinculada {bill.folio}?
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleDeleteUnlinked(bill)}
                            className="px-3 py-1 rounded-lg bg-rose-700 text-white font-bold cursor-pointer"
                          >
                            Sí, eliminar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId('')}
                            className="px-3 py-1 rounded-lg bg-white border border-slate-300 font-bold cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* MODAL DE VISTA PREVIA E IMPRESIÓN PDF OFICIAL ARANPRO (1 HOJA CARTA) */}
      {previewBill && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewBill(null);
          }}
        >
          <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full border border-[#D4B895] overflow-hidden my-auto max-h-[94vh] flex flex-col">
            <div className="px-5 py-3.5 bg-[#0F3D2E] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-white/10 text-[#D4B895] rounded-xl">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-black">
                    {previewBill.docKindLabel || 'Boleta de Servicios'} • {previewBill.folio}
                  </h4>
                  <p className="text-[11px] text-[#D4B895]">
                    Formato corporativo oficial ARANPRO en 1 hoja Carta · Vinculable con respaldo directo al Gasto Común
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {getLinkState(previewBill).status !== 'historical' && (
                  <button
                    type="button"
                    disabled={busyId === previewBill.id}
                    onClick={() => syncBillToCommunityExpense(previewBill, { silent: false })}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>
                      {getLinkState(previewBill).status === 'active'
                        ? 'Actualizar en Gasto Común'
                        : 'Vincular a Gasto Común'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    printDocumentDirectly(
                      'aranpro-service-bill-printable',
                      `${previewBill.folio}_${(previewBill.communityName || 'Comunidad').replace(/\s+/g, '_')}`,
                      {
                        pdfStyle: 'neutral',
                        useBundledStyles: true,
                        waitForAssets: true,
                        pageSize: 'letter portrait',
                        margin: '7mm 9mm',
                        extraStyles:
                          '#aranpro-service-bill-printable{border:none!important;border-radius:0!important;box-shadow:none!important;max-width:100%!important;width:100%!important;margin:0!important;padding:0!important}.service-bill-sheet{min-height:256mm!important;box-sizing:border-box;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}',
                      }
                    )
                  }
                  className="px-4 py-2 bg-[#D4B895] hover:bg-[#c5a67e] text-[#0F3D2E] font-black text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir / Guardar PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPreviewBill(null)}
                  className="p-2 text-white/75 hover:text-white hover:bg-white/10 rounded-xl cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100">
              <div
                id="aranpro-service-bill-printable"
                className="bg-white max-w-[794px] mx-auto rounded-2xl shadow-md overflow-hidden"
              >
                <AranproServiceBillSheet
                  bill={previewBill}
                  community={communities.find((c) => c.id === previewBill.communityId)}
                  company={companySettings}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CompanyServiceBillingModule;
