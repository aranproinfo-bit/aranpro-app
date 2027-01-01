import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import capture from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import { resendMailService } from './resendService';
import { DOMAIN_CONFIG } from '../config/domains';
import { formatCLP, formatDate, getMonthName, generateCommunityEmailProposal } from '../utils/formatters';
import { getUnitFinancials } from '../utils/unitFinancials';
import { unitDocumentName, paymentDocumentName } from '../utils/unitDocumentName';
import { resolveHandoverBillingBase } from '../utils/miramarHandoverBase';
import { IndividualExpenseBillSheet, PortalCode, getCommunityInitials } from '../components/common/IndividualExpenseBill';
import { AccountingPageSheet, periodKey } from '../components/common/AccountingPage';
import AccountingSignature from '../components/common/AccountingSignature';
import {
  FinanceHeader,
  FinanceHero,
  FinanceResidentClosingBand,
  FinanceFooter
} from '../components/common/FinanceStationery';
import accountingCss from '../components/common/communityAccounting.css?raw';
import receiptCss from '../components/common/paymentReceipt.css?raw';
import financeClosingCss from '../components/common/financeClosing.css?raw';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidRecipientEmail(value) {
  return typeof value === 'string' && EMAIL_RE.test(value.trim()) && !value.includes('demo.');
}

export function parseEmailList(raw) {
  if (!raw) return [];
  const source = Array.isArray(raw) ? raw.join(',') : String(raw);
  const seen = new Set();
  for (const part of source.split(/[,;\s]+/)) {
    const clean = part.trim();
    if (isValidRecipientEmail(clean)) {
      seen.add(clean);
    }
  }
  return Array.from(seen);
}

/**
 * Extrae todos los correos válidos de una unidad (soportando múltiples correos separados por coma o punto y coma,
 * como en Condominio Miramar Casa 1 y Casa 32, además de pagadores/arrendatarios registrados).
 */
export function extractUnitEmails(unit) {
  if (!unit) return [];
  const ordered = [];
  const pushUnique = (list) => {
    for (const em of list) {
      if (!ordered.some((existing) => existing.toLowerCase() === em.toLowerCase())) {
        ordered.push(em);
      }
    }
  };

  if (!unit.payerSameAsOwner && Array.isArray(unit.additionalUsers)) {
    for (const sub of unit.additionalUsers) {
      pushUnique(parseEmailList(sub?.email));
    }
  }
  pushUnique(parseEmailList(unit.payerEmail));
  pushUnique(parseEmailList(unit.email));
  if (Array.isArray(unit.additionalUsers)) {
    for (const sub of unit.additionalUsers) {
      pushUnique(parseEmailList(sub?.email));
    }
  }
  return ordered;
}

export function getUnitLabelSingular(communityType) {
  if (communityType === 'Edificio') return 'Depto.';
  if (communityType === 'Mixto') return 'Unidad';
  if (communityType === 'Locales Comerciales') return 'Local';
  return 'Casa';
}

export function getUnitFullName(community, unit) {
  const label = `${getUnitLabelSingular(community?.type)} ${unit?.number ?? ''}`.trim();
  return unit?.tower ? `${unit.tower} • ${label}` : label;
}

export function getLatestApprovedUnitPayment(community, unit) {
  if (!community || !unit) return null;
  const matches = (community.paymentReports || [])
    .filter(
      (p) =>
        p.status === 'APROBADO' &&
        Boolean(p.receiptFolio) &&
        (p.unitId === unit.id || String(p.unitNumber) === String(unit.number))
    )
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  return matches[0] || null;
}

/**
 * Catálogo completo de las 6 Cartas Legales de Cobranza y Corte de Suministro (Ley N° 21.442)
 */
export const COLLECTION_LETTER_TYPES = {
  sin_abono_mes: {
    id: 'sin_abono_mes',
    shortLabel: 'Sin Pago/Abono Mes ($0)',
    title: 'Aviso de período sin pago ni abono registrado',
    formalHeading: 'NOTIFICACIÓN DE RECAUDACIÓN SIN PAGO NI ABONO ACREDITADO EN EL PERÍODO',
    badge: 'Sin Abono ($0)',
    tone: 'amber',
    defaultNoticeDays: 5,
    filePrefix: 'Aviso_Sin_Pago_Ni_Abono_Mes',
    recommendedFor: 'Unidades con deuda que no han realizado pagos ni abonos ($0) este mes'
  },
  recordatorio_mes: {
    id: 'recordatorio_mes',
    shortLabel: '1. Recordatorio Mes (1m)',
    title: 'Carta de recordatorio de pago',
    formalHeading: 'AVISO RECORDATORIO DE PAGO DE GASTOS COMUNES · PERÍODO EN CURSO',
    badge: '1 Mes · Preventivo',
    tone: 'emerald',
    defaultNoticeDays: 5,
    filePrefix: 'Carta_Recordatorio_Pago',
    recommendedFor: 'Deudores solo del mes en curso (sin atraso anterior)'
  },
  primer_aviso_mora: {
    id: 'primer_aviso_mora',
    shortLabel: '2. 1° Aviso Mora (+1m)',
    title: 'Primer aviso formal de morosidad',
    formalHeading: 'PRIMER AVISO FORMAL DE MOROSIDAD Y SALDO VENCIDO DE GASTOS COMUNES',
    badge: '1° Aviso · Atraso',
    tone: 'amber',
    defaultNoticeDays: 5,
    filePrefix: 'Primer_Aviso_Morosidad',
    recommendedFor: 'Deudores que arrastran más de 1 mes impago'
  },
  segundo_aviso_mora: {
    id: 'segundo_aviso_mora',
    shortLabel: '3. 2° Aviso Mora (+2m)',
    title: 'Segundo aviso formal de morosidad',
    formalHeading: 'SEGUNDO AVISO FORMAL DE MOROSIDAD Y OFRECIMIENTO DE CONVENIO (LEY N° 21.442)',
    badge: '2° Aviso · Convenio',
    tone: 'amber',
    defaultNoticeDays: 5,
    filePrefix: 'Segundo_Aviso_Morosidad',
    recommendedFor: 'Reiteración formal previa a cobranza prejudicial'
  },
  prejudicial: {
    id: 'prejudicial',
    shortLabel: '4. Prejudicial (3+m)',
    title: 'Carta de cobranza prejudicial',
    formalHeading: 'REQUERIMIENTO EXTRAJUDICIAL DE PAGO · MÉRITO EJECUTIVO ART. 32 LEY N° 21.442',
    badge: '⚡ Prejudicial',
    tone: 'rose',
    defaultNoticeDays: 5,
    filePrefix: 'Carta_Cobranza_Prejudicial',
    recommendedFor: 'Unidades con 3 o más meses de morosidad acumulada'
  },
  corte_aviso_1: {
    id: 'corte_aviso_1',
    shortLabel: '5. 1° Aviso Corte Art. 20',
    title: 'Primer aviso de suspensión de suministro',
    formalHeading: 'PRIMER AVISO LEGAL DE SUSPENSIÓN DE SUMINISTRO ELÉCTRICO · ARTS. 20 Y 36 LEY N° 21.442',
    badge: '🔌 1° Aviso Corte',
    tone: 'rose',
    defaultNoticeDays: 5,
    filePrefix: 'Primer_Aviso_Corte_Suministro',
    recommendedFor: 'Notificación preventiva de corte por 3+ cuotas impagas'
  },
  corte_aviso_2: {
    id: 'corte_aviso_2',
    shortLabel: '6. 2° Aviso Final Corte',
    title: 'Segundo aviso y orden final de suspensión de suministro',
    formalHeading: 'SEGUNDO AVISO Y NOTIFICACIÓN FINAL DE CORTE DE SUMINISTRO · ARTS. 20 Y 36 LEY N° 21.442',
    badge: '🚨 2° Aviso Final Corte',
    tone: 'rose',
    defaultNoticeDays: 3,
    filePrefix: 'Segundo_Aviso_Final_Corte_Suministro',
    recommendedFor: 'Último aviso perentorio previo a ejecutar el corte eléctrico'
  }
};

export function normalizeCollectionLetterType(type, fin) {
  if (type === 'preventiva') {
    return (fin?.previousDebt || 0) > 0 || (fin?.monthsInDebt || 0) >= 2
      ? 'primer_aviso_mora'
      : 'recordatorio_mes';
  }
  if (COLLECTION_LETTER_TYPES[type]) return type;
  const months = fin?.monthsInDebt || 1;
  if (months >= 3) return 'prejudicial';
  if (months >= 2 || (fin?.previousDebt || 0) > 0) return 'primer_aviso_mora';
  return 'recordatorio_mes';
}

export function resolveAutoCollectionLetterType(fin, threePlusStrategy = 'corte_aviso_1') {
  const months = fin?.monthsInDebt || ((fin?.previousDebt || 0) > 0 ? 2 : 1);
  if (months >= 3) return COLLECTION_LETTER_TYPES[threePlusStrategy] ? threePlusStrategy : 'corte_aviso_1';
  if (months >= 2 || (fin?.previousDebt || 0) > 0) return 'primer_aviso_mora';
  return 'recordatorio_mes';
}

/**
 * Catálogo unificado de documentos despachables por correo desde la plataforma (individual y masivamente)
 */
export const UNIT_DISPATCH_DOCUMENT_OPTIONS = [
  {
    id: 'colilla',
    category: 'contable',
    label: 'Colilla Individual de Cobro del Mes',
    shortBadge: 'Colilla Mes',
    description: 'Liquidación detallada del período con desglose de gastos, saldo anterior, QR y datos bancarios.',
    defaultScope: 'ALL'
  },
  {
    id: 'estado_cuenta',
    category: 'contable',
    label: 'Estado de Cuenta / Cartola de la Unidad',
    shortBadge: 'Estado Cuenta',
    description: 'Extracto contable con saldo inicial, cargos del mes, abonos registrados y saldo al corte.',
    defaultScope: 'ALL'
  },
  {
    id: 'ultimo_recibo',
    category: 'contable',
    label: 'Último Recibo Oficial de Pago (Foliado)',
    shortBadge: 'Recibo Pago',
    description: 'Comprobante oficial timbrado del último abono conciliado y aprobado para la unidad.',
    defaultScope: 'CON_RECIBO'
  },
  {
    id: 'auto_cobranza',
    category: 'cobranza_auto',
    label: '⚡ Envío Inteligente de Cartas según Tramo de Deuda',
    shortBadge: 'Auto por Mora',
    description: 'Envía automáticamente Recordatorio a 1 mes, 1° Aviso a 2 meses y Prejudicial / Aviso de Corte a 3+ meses.',
    defaultScope: 'CON_DEUDA',
    bulkOnly: true
  },
  {
    id: 'sin_abono_mes',
    category: 'cobranza',
    label: 'Aviso Especial: Sin Pago ni Abono Registrado este Mes ($0)',
    shortBadge: 'Sin Abono ($0)',
    description: 'Documento individual para vecinos con deuda que no han realizado ningún pago ni abono ($0) en el mes.',
    defaultScope: 'DEUDA_SIN_ABONO'
  },
  {
    id: 'recordatorio_mes',
    category: 'cobranza',
    label: '1. Carta Recordatorio de Pago (Mes en Curso · 1 Mes)',
    shortBadge: 'Recordatorio 1m',
    description: 'Aviso preventivo para residentes que únicamente mantienen pendiente el mes en curso.',
    defaultScope: 'SOLO_MES'
  },
  {
    id: 'primer_aviso_mora',
    category: 'cobranza',
    label: '2. Carta Primer Aviso Formal de Morosidad (+1 Mes)',
    shortBadge: '1° Aviso Mora',
    description: 'Primer requerimiento formal para unidades que arrastran saldo vencido de meses anteriores.',
    defaultScope: 'CON_ATRASO'
  },
  {
    id: 'segundo_aviso_mora',
    category: 'cobranza',
    label: '3. Carta Segundo Aviso de Morosidad y Convenio',
    shortBadge: '2° Aviso Mora',
    description: 'Reiteración formal con invitación a suscribir Convenio de Pago antes de acciones mayores.',
    defaultScope: 'CON_ATRASO'
  },
  {
    id: 'prejudicial',
    category: 'cobranza',
    label: '4. Carta de Cobranza Prejudicial (3+ Meses · Art. 32)',
    shortBadge: 'Prejudicial',
    description: 'Requerimiento extrajudicial formal previo a cobro ejecutivo conforme al Art. 32 Ley N° 21.442.',
    defaultScope: 'MORA_3_MAS'
  },
  {
    id: 'corte_aviso_1',
    category: 'corte',
    label: '5. Primer Aviso de Corte de Suministro (3+ Meses · Art. 20)',
    shortBadge: '1° Aviso Corte',
    description: 'Notificación legal preventiva de suspensión eléctrica por acumular 3 o más cuotas impagas.',
    defaultScope: 'MORA_3_MAS'
  },
  {
    id: 'corte_aviso_2',
    category: 'corte',
    label: '6. Segundo Aviso Final de Corte de Suministro (3+ Meses)',
    shortBadge: '2° Aviso Corte',
    description: 'Última notificación perentoria previa a ejecutar la orden de suspensión de suministro eléctrico.',
    defaultScope: 'MORA_3_MAS'
  }
];

/**
 * Componente oficial de 1 página para todas las 6 Cartas de Cobranza y Corte de Suministro.
 * Usado tanto en la vista previa / impresión PDF en pantalla como en la generación automática del PDF adjunto por correo.
 */
export function CollectionLetterSheet({
  community,
  companySettings,
  unit,
  fin: providedFin,
  letterType = 'recordatorio_mes',
  noticeDays = 5
}) {
  const fin = providedFin || getUnitFinancials(unit);
  const normalizedType = normalizeCollectionLetterType(letterType, fin);
  const meta = COLLECTION_LETTER_TYPES[normalizedType] || COLLECTION_LETTER_TYPES.recordatorio_mes;
  const unitFullName = getUnitFullName(community, unit);
  const totalDebt = fin.pendingDebt;
  const monthsCount = fin.monthsInDebt > 0 ? fin.monthsInDebt : (fin.previousDebt > 0 ? 2 : 1);
  const bank = community?.bankInfo || {};
  const isSevere = ['prejudicial', 'corte_aviso_1', 'corte_aviso_2'].includes(normalizedType);
  const daysUnitLabel = noticeDays <= 5 ? 'días hábiles' : 'días corridos';
  const primaryEmail = extractUnitEmails(unit)[0] || unit?.email || 'Sin correo';
  const periodLabel = [getMonthName(community?.activePeriod?.month), community?.activePeriod?.year]
    .filter(Boolean)
    .join(' ');

  const breakdownRows = [
    [`Cuota gasto común (${periodLabel || 'Período actual'})`, fin.currentCharge],
    [
      unit?.extraChargeDescription
        ? `Cargo individual / Multa (${unit.extraChargeDescription})`
        : 'Cargos individuales / Multas',
      fin.extraCharge
    ],
    ['Cuota convenio de pago vigente', fin.repactedInstallment],
    ['Saldo arrastrado períodos anteriores', fin.previousDebt],
    ['Saldo a favor anterior aplicado', -fin.creditBalance],
    ['Pagos / abonos acreditados en el período', -fin.paidAmount],
    ['Total saldo líquido exigible a regularizar', totalDebt]
  ].filter(
    ([label, value]) =>
      value !== 0 ||
      label.startsWith('Total saldo') ||
      (normalizedType === 'sin_abono_mes' && label.startsWith('Pagos / abonos'))
  );

  return (
    <div className="collection-letter closing-record">
      <FinanceHeader
        community={community}
        title={meta.title}
        reference={`${unitFullName} · ${new Date().toLocaleDateString('es-CL')}`}
      />

      <FinanceHero
        items={[
          ['Saldo a regularizar', formatCLP(totalDebt)],
          normalizedType === 'sin_abono_mes'
            ? ['Abonado este mes', formatCLP(fin.paidAmount || 0)]
            : ['Antigüedad mora', `${monthsCount} ${monthsCount === 1 ? 'mes' : 'meses'}`],
          ['Plazo otorgado', `${noticeDays} ${daysUnitLabel}`],
          ['Unidad', unitFullName]
        ]}
      />

      <div className="finance-holder">
        <div>
          <span className="finance-identity-k">Copropietario titular</span>
          <b>{unit?.owner || 'Sin informar'}</b>
        </div>
        <div>
          <span className="finance-identity-k">RUT titular</span>
          <b>{unit?.rut || 'Sin informar'}</b>
        </div>
        <div>
          <span className="finance-identity-k">Notificación y alícuota</span>
          <b>{primaryEmail} · {unit?.sharePercentage || 0}%</b>
        </div>
      </div>

      <div
        className={`mt-2 px-3.5 py-2 rounded-xl border text-[10.5px] font-black uppercase tracking-wider ${
          isSevere
            ? 'bg-rose-50 text-rose-900 border-rose-300'
            : normalizedType === 'recordatorio_mes'
            ? 'bg-[#F5F4EF] text-[#0F3D2E] border-[#D4B895]'
            : 'bg-amber-50 text-amber-950 border-amber-300'
        }`}
        style={{
          marginTop: '8px',
          padding: '7px 12px',
          borderRadius: '10px',
          border: isSevere ? '1px solid #fda4af' : '1px solid #D4B895',
          backgroundColor: isSevere ? '#fff1f2' : '#F5F4EF',
          color: isSevere ? '#881337' : '#0F3D2E',
          fontSize: '9pt',
          fontWeight: 800
        }}
      >
        REF: {meta.formalHeading}
      </div>

      <div className="space-y-2 text-justify text-xs sm:text-[12.5px] text-slate-800 leading-relaxed mt-2">
        {normalizedType === 'sin_abono_mes' && (
          <>
            <p className="m-0">
              Estimado(a) <strong>{unit?.owner || 'Copropietario(a)'}</strong>: junto con saludarle cordialmente, la Administración de{' '}
              <strong>{community?.name}</strong> le informa que, efectuado el corte de recaudación correspondiente al período{' '}
              <strong>{periodLabel || 'en curso'}</strong>, la cuenta individual de la unidad <strong>{unitFullName}</strong>{' '}
              <strong>no registra pagos ni abonos acreditados ($ 0) durante el presente mes</strong>, manteniendo a la fecha un saldo pendiente exigible de{' '}
              <strong>{formatCLP(totalDebt)}</strong>
              {fin.previousDebt > 0
                ? ` (compuesto por la cuota del período actual más un saldo arrastrado de períodos anteriores por ${formatCLP(fin.previousDebt)})`
                : ' correspondiente a la obligación ordinaria del período actual'}
              .
            </p>
          </>
        )}

        {normalizedType === 'recordatorio_mes' && (
          <>
            <p className="m-0">
              Estimado(a) <strong>{unit?.owner || 'Copropietario(a)'}</strong>: junto con saludarle cordialmente, la Administración de{' '}
              <strong>{community?.name}</strong> le informa que, al corte de emisión del presente aviso, la unidad{' '}
              <strong>{unitFullName}</strong> mantiene pendiente de pago la cuota correspondiente al período en curso por un total de{' '}
              <strong>{formatCLP(totalDebt)}</strong>.
            </p>
          </>
        )}

        {normalizedType === 'primer_aviso_mora' && (
          <>
            <p className="m-0">
              Estimado(a) <strong>{unit?.owner || 'Copropietario(a)'}</strong>: por medio de la presente comunicación formal, informamos a usted que la unidad{' '}
              <strong>{unitFullName}</strong> de <strong>{community?.name}</strong> registra obligaciones vencidas de gastos comunes que incluyen arrastre de períodos anteriores, acumulando un saldo exigible de{' '}
              <strong>{formatCLP(totalDebt)}</strong> ({monthsCount} períodos).
            </p>
          </>
        )}

        {normalizedType === 'segundo_aviso_mora' && (
          <>
            <p className="m-0">
              <strong>SEGUNDO REQUERIMIENTO FORMAL:</strong> Estimado(a) <strong>{unit?.owner || 'Copropietario(a)'}</strong>, habiendo transcurrido los plazos ordinarios de recaudación sin registrarse el pago íntegro de la cuenta de la unidad{' '}
              <strong>{unitFullName}</strong>, reiteramos formalmente que su estado de cuenta mantiene una morosidad acumulada de{' '}
              <strong>{formatCLP(totalDebt)}</strong> ({monthsCount} períodos impagos).
            </p>
          </>
        )}

        {normalizedType === 'prejudicial' && (
          <>
            <p className="m-0">
              <strong>DE NUESTRA CONSIDERACIÓN:</strong> La Administración de <strong>{community?.name}</strong> notifica formalmente el presente{' '}
              <strong>Requerimiento Extrajudicial de Pago</strong> respecto de la unidad <strong>{unitFullName}</strong>, cuya cuenta corriente registra un saldo vencido e insoluto de{' '}
              <strong>{formatCLP(totalDebt)}</strong> ({monthsCount} meses de morosidad).
            </p>
          </>
        )}

        {normalizedType === 'corte_aviso_1' && (
          <>
            <p className="m-0">
              <strong>NOTIFICACIÓN PREVENTIVA DE SUSPENSIÓN DE SUMINISTRO (LEY N° 21.442):</strong> Se pone formalmente en conocimiento del titular y/u ocupante de la unidad{' '}
              <strong>{unitFullName}</strong> que su cuenta individual en <strong>{community?.name}</strong> acumula{' '}
              <strong>{monthsCount} períodos impagos</strong> por un monto total exigible de <strong>{formatCLP(totalDebt)}</strong>, configurándose la causal legal prevista en los{' '}
              <strong>artículos 20° y 36° de la Ley N° 21.442 de Copropiedad Inmobiliaria</strong>, que faculta al Administrador, con acuerdo del Comité de Administración, para requerir la suspensión del suministro eléctrico de las unidades que adeuden tres o más cuotas continuas o discontinuas de gastos comunes.
            </p>
          </>
        )}

        {normalizedType === 'corte_aviso_2' && (
          <>
            <p className="m-0">
              <strong>NOTIFICACIÓN FINAL Y PERENTORIA PREVIA A EJECUCIÓN DE CORTE (ARTS. 20° Y 36° LEY N° 21.442):</strong> Habiéndose emitido y despachado previamente los avisos formales de morosidad sin que a esta fecha se haya acreditado el pago ni suscrito un Convenio de Pago respecto de la unidad{' '}
              <strong>{unitFullName}</strong>, la Administración de <strong>{community?.name}</strong> notifica por última vez que mantiene una deuda vencida de{' '}
              <strong>{formatCLP(totalDebt)}</strong> ({monthsCount} períodos impagos), encontrándose dispuesta la orden formal de suspensión de suministro eléctrico conforme a la Ley N° 21.442.
            </p>
          </>
        )}

        {/* Tabla de Liquidación Común a las 6 Cartas */}
        <div className="collection-debt">
          <h4>Liquidación y desglose del estado de cuenta exigible</h4>
          <table>
            <tbody>
              {breakdownRows.map(([label, value]) => (
                <tr
                  className={label.startsWith('Total saldo') ? 'collection-total' : ''}
                  key={label}
                >
                  <td>{label}</td>
                  <td>{formatCLP(value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {normalizedType === 'sin_abono_mes' && (
          <p className="m-0">
            Solicitamos gestionar el pago del saldo pendiente o efectuar un <strong>abono de regularización</strong> (o bien solicitar un{' '}
            <strong>Convenio de Pago</strong> ante esta Administración) dentro de los próximos{' '}
            <strong>{noticeDays} {daysUnitLabel}</strong>, previo al cierre contable mensual, a fin de evitar que la deuda pase íntegra como morosidad al período siguiente
            {monthsCount >= 3 ? ' y prevenir las medidas legales contempladas en los artículos 20° y 36° de la Ley N° 21.442' : ''}
            . En caso de haber realizado ya una transferencia bancaria no reflejada en este corte, rogamos subir o enviar su comprobante indicando{' '}
            <strong>{unitFullName}</strong> para su inmediata conciliación.
          </p>
        )}

        {normalizedType === 'recordatorio_mes' && (
          <p className="m-0">
            El pago oportuno de los gastos comunes permite asegurar el cumplimiento íntegro de los compromisos operacionales, mantenciones preventivas y servicios esenciales de la comunidad. Agradeceremos gestionar su transferencia dentro de los próximos{' '}
            <strong>{noticeDays} {daysUnitLabel}</strong> o informar su comprobante en el portal si ya efectuó el pago.
          </p>
        )}

        {normalizedType === 'primer_aviso_mora' && (
          <p className="m-0">
            Solicitamos regularizar el saldo indicado dentro del plazo de <strong>{noticeDays} {daysUnitLabel}</strong> a fin de evitar la acumulación de nuevos períodos e intereses legales. Si ya realizó una transferencia no reflejada en esta cartola, sírvase remitir el comprobante indicando su unidad para su conciliación inmediata.
          </p>
        )}

        {normalizedType === 'segundo_aviso_mora' && (
          <p className="m-0">
            Con el propósito de facilitar la puesta al día de su unidad antes de pasar a etapa de cobranza prejudicial o medidas del artículo 36 de la Ley N° 21.442, le invitamos a regularizar su saldo o solicitar un{' '}
            <strong>Convenio de Pago en Cuotas</strong> sujeto a aprobación del Comité de Administración dentro de los próximos{' '}
            <strong>{noticeDays} {daysUnitLabel}</strong>.
          </p>
        )}

        {normalizedType === 'prejudicial' && (
          <p className="m-0">
            Se otorga un plazo de <strong>{noticeDays} {daysUnitLabel}</strong> desde la presente notificación para pagar el saldo adeudado o formalizar un convenio de pago autorizado por el Comité de Administración. Se hace presente que, conforme al{' '}
            <strong>artículo 32 de la Ley N° 21.442</strong>, la copia del acta de asamblea o los avisos de cobro de gastos comunes firmados por el administrador gozan de <strong>mérito ejecutivo</strong> para su cobro judicial, además de habilitar las medidas legales por morosidad superior a tres períodos.
          </p>
        )}

        {normalizedType === 'corte_aviso_1' && (
          <p className="m-0">
            Previo a hacer efectiva la solicitud de suspensión del servicio eléctrico, se concede un plazo preventivo de{' '}
            <strong>{noticeDays} {daysUnitLabel}</strong> para cancelar la deuda o suscribir formalmente un{' '}
            <strong>Convenio de Pago</strong>. La regularización dentro de dicho término dejará sin efecto la medida y evitará costos adicionales de corte y reposición de suministro de cargo exclusivo de la unidad morosa.
          </p>
        )}

        {normalizedType === 'corte_aviso_2' && (
          <p className="m-0">
            <strong>PLAZO FINAL IMPRORROGABLE:</strong> Se otorga un último término perentorio de{' '}
            <strong>{noticeDays} {daysUnitLabel}</strong> contados desde la emisión de este aviso para acreditar la transferencia bancaria del total adeudado o la firma efectiva de convenio con pago de pie inicial. Vencido dicho plazo sin respaldo acreditado ante esta Administración, se procederá sin más trámite a ejecutar la suspensión del suministro conforme a derecho, siendo de cargo del propietario los costos de corte y reconexión.
          </p>
        )}
      </div>

      {/* Datos Bancarios Oficiales */}
      <div className="mt-2 px-4 py-2.5 bg-slate-50 rounded-2xl border border-slate-200 text-xs">
        <h4 className="font-black uppercase text-[#0F3D2E] mb-1.5 text-[10.5px] m-0">
          Datos Oficiales de la Comunidad para Transferencia o Depósito
        </h4>
        <div className="collection-bank-grid">
          <div>
            <span className="text-[10px] text-slate-400 block uppercase font-bold">Banco:</span>
            <strong className="text-slate-800">{bank.bank || 'Sin informar'}</strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block uppercase font-bold">Tipo de Cuenta:</span>
            <strong className="text-slate-800">{bank.accountType || 'Cuenta Corriente'}</strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block uppercase font-bold">N° Cuenta:</span>
            <strong className="text-slate-800 font-mono">{bank.accountNumber || 'Por regularizar'}</strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block uppercase font-bold">RUT Titular:</span>
            <strong className="text-slate-800 font-mono">{bank.rut || community?.rut || 'Comunidad'}</strong>
          </div>
        </div>
        <div className="collection-bank-foot">
          <span>Titular: <strong>{bank.holderName || community?.name}</strong></span>
          <span>
            Enviar respaldo a: <strong>{bank.email || companySettings?.email || 'contacto@aranpro.cl'}</strong> indicando{' '}
            <strong>{unitFullName}</strong>
          </span>
        </div>
      </div>

      <FinanceResidentClosingBand
        community={community}
        company={companySettings}
        heading="¿Ya transferiste o requieres convenio? Gestiona en línea"
      />

      <FinanceFooter
        community={community}
        label={`${meta.title} · Ley N° 21.442 · Página 1 de 1`}
      />
    </div>
  );
}

/**
 * Construye la hoja de Estado de Cuenta para exportación directa a PDF por correo
 */
function buildAccountStatementSheet({ community, companySettings, unit, fin }) {
  const period = community?.activePeriod || {};
  const label = [getMonthName(period.month), period.year].filter(Boolean).join(' de ');
  const key = periodKey(period);
  const cutDate = new Intl.DateTimeFormat('es-CL', { timeZone: 'America/Santiago' }).format(new Date());
  const reports = (community?.paymentReports || []).filter((p) => {
    if (!key || p.status !== 'APROBADO') return false;
    const sameUnit = p.unitId === unit.id || String(p.unitNumber) === String(unit.number);
    if (!sameUnit) return false;
    const pPeriod = p.archivedInPeriod || p.accountingPeriod || p.accountSnapshot?.period || '';
    return !pPeriod || pPeriod === key;
  });
  const money = (n) => formatCLP(Math.abs(n));
  const fmtSigned = (n) => (n < 0 ? `${money(n)} a favor` : money(n));
  const showDate = (d) => d?.slice(0, 10).split('-').reverse().join('/') || label;

  let running = (fin.previousDebt || 0) - (fin.creditBalance || 0);
  const open = running;
  const rows = [];
  const pushMove = (text, charge, payment, detail = '', day = label) => {
    if (!charge && !payment) return;
    running += charge - payment;
    rows.push({ text, charge, payment, detail, day, balance: running });
  };

  pushMove('Gasto común del mes', fin.currentCharge, 0, 'Cuota ordinaria del período');
  pushMove('Cargo individual / Multa', fin.extraCharge, 0, unit.extraChargeDescription || '');
  pushMove('Cuota de convenio vigente', fin.repactedInstallment, 0, '');

  const reportedSum = reports.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  if (reportedSum <= fin.paidAmount) {
    pushMove('Abonos conciliados del período', 0, fin.paidAmount - reportedSum);
    for (const p of [...reports].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))) {
      pushMove(
        'Pago acreditado',
        0,
        Number(p.amount) || 0,
        [p.receiptFolio, p.transferNumber].filter(Boolean).join(' · '),
        showDate(p.date)
      );
    }
  } else {
    pushMove('Abonos registrados al corte', 0, fin.paidAmount);
  }

  const totalCharges = rows.reduce((s, r) => s + r.charge, 0);

  return (
    <AccountingPageSheet
      community={community}
      company={companySettings}
      title="Estado de cuenta"
      reference={label}
      hero={[
        [running < 0 ? 'Saldo a favor al corte' : 'Saldo pendiente al corte', money(running)],
        ['Fecha de corte', cutDate],
        ['Unidad', getUnitFullName(community, unit)]
      ]}
    >
      <div className="holder">
        <div>
          <span className="k">Titular</span>
          <b>{unit.owner}</b>
        </div>
        <div>
          <span className="k">Alícuota</span>
          <b>{Number(unit.sharePercentage || 0).toLocaleString('es-CL', { maximumFractionDigits: 4 })} %</b>
        </div>
        {period.dueDate && (
          <div>
            <span className="k">Vencimiento</span>
            <b>{showDate(period.dueDate)}</b>
          </div>
        )}
      </div>
      <section>
        <h2>Movimientos de la cuenta</h2>
        <table className="ledger">
          <thead>
            <tr>
              {['Fecha o período', 'Concepto y referencia', 'Cargo (+)', 'Abono (−)', 'Saldo'].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Inicio del mes</td>
              <td>
                Saldo anterior
                <small>
                  Arrastre {money(fin.previousDebt)} · Crédito {money(fin.creditBalance)}
                </small>
              </td>
              <td>—</td>
              <td>—</td>
              <td>{fmtSigned(open)}</td>
            </tr>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>{r.day}</td>
                <td>
                  {r.text}
                  {r.detail ? <small>{r.detail}</small> : null}
                </td>
                <td>{r.charge ? money(r.charge) : '—'}</td>
                <td>{r.payment ? money(r.payment) : '—'}</td>
                <td>{fmtSigned(r.balance)}</td>
              </tr>
            ))}
            <tr className="sum">
              <td colSpan="2">Totales y saldo al corte</td>
              <td>{money(totalCharges)}</td>
              <td>{money(fin.paidAmount)}</td>
              <td>{fmtSigned(running)}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </AccountingPageSheet>
  );
}

/**
 * Construye la hoja de Recibo de Pago Oficial para exportación directa a PDF por correo
 */
function buildPaymentReceiptSheet({ community, companySettings, payment }) {
  const snapshot = payment.accountSnapshot;
  const portal = DOMAIN_CONFIG.getResidentLoginUrl(community.slug);
  const official = Boolean(payment.receiptFolio) && payment.status !== 'PENDIENTE';
  const title = official ? 'Recibo de pago' : 'Registro de pago';
  const showDate = (d) => d?.slice(0, 10).split('-').reverse().join('/') || 'Sin informar';
  const money = (n) => formatCLP(Math.abs(n));
  const fmtBal = (n) => (n < 0 ? `${money(n)} a favor` : money(n));
  const periodName = (key) => (key ? `${getMonthName(Number(key.slice(5)))} de ${key.slice(0, 4)}` : '');

  const details = [
    ['Unidad', payment.unitNumber],
    ['A nombre de', payment.owner],
    ['Operación', payment.transferNumber],
    ['Período del cobro', snapshot?.period && periodName(snapshot.period)]
  ].filter(([, value]) => value != null && String(value).trim() !== '');

  return (
    <main className="sheet receipt">
      <header className="receipt-head">
        <div className="receipt-identity">
          {community.documentLogo ? (
            <img src={community.documentLogo} alt="Logo de la comunidad" />
          ) : (
            <b className="receipt-initials">{getCommunityInitials(community.name)}</b>
          )}
          <div>
            <strong>{community.name}</strong>
            {community.city && <small>{community.city}</small>}
          </div>
        </div>
        <img
          className="receipt-brand"
          src="/brand/ARANPRO_logo_horizontal_transparente_trimmed.png"
          alt="ARANPRO Gestión Integral"
        />
      </header>
      <div className="receipt-body">
        <div className="receipt-stub">
          <div className="receipt-folio">
            <small>Folio</small>
            <b>{payment.receiptFolio || 'Sin registrar'}</b>
          </div>
          <div className="receipt-amount">
            <small>{official ? 'Monto recibido' : 'Monto informado'}</small>
            <strong>{money(payment.amount)}</strong>
          </div>
          <div>
            <small>Fecha del pago</small>
            <b>{showDate(payment.date)}</b>
          </div>
        </div>
        <section className="receipt-detail">
          <h1>{title}</h1>
          <p>
            {official
              ? 'Abono registrado en la cuenta de gastos comunes de la unidad.'
              : 'Movimiento informado a la administración de la comunidad.'}
          </p>
          <dl>
            {details.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {snapshot?.before != null && snapshot?.after != null && (
            <div className="receipt-balance">
              <div>
                <small>Saldo anterior</small>
                <b>{fmtBal(snapshot.before)}</b>
              </div>
              <div>
                <small>{snapshot.after < 0 ? 'Saldo a favor' : 'Saldo tras el pago'}</small>
                <b>{money(snapshot.after)}</b>
              </div>
            </div>
          )}
        </section>
      </div>
      <footer className="receipt-end">
        <div className="receipt-portal">
          <PortalCode url={portal} label="Consultar mis pagos y recibos" sizePx={60} />
          <div>
            <strong>Mis pagos y recibos</strong>
            <p>Escanea el QR para consultar tu cuenta en el portal de tu comunidad.</p>
            <a href={portal}>{new URL(portal).host}</a>
          </div>
        </div>
        <AccountingSignature company={companySettings} compact />
      </footer>
    </main>
  );
}

/**
 * Renderiza cualquier documento oficial de la unidad en un iframe aislado fuera de pantalla
 * y devuelve su PDF en Base64 listo para adjuntar vía Resend.
 */
export async function generateUnitDocumentPdfBase64({
  docType,
  community,
  companySettings,
  unit,
  communityTotals,
  payment,
  noticeDays = 5
}) {
  const fin = getUnitFinancials(unit);
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://admin.aranpro.cl';

  let reactElement = null;
  let extraCss = '';
  let rootSelector = '.sheet';
  let isReceiptHalfSheet = false;
  let filename = 'Documento_ARANPRO.pdf';

  const periodKeyStr = periodKey(community?.activePeriod);

  if (docType === 'colilla') {
    const { billCommunity, billTotals, resolveUnitFin } = resolveHandoverBillingBase(community, communityTotals);
    const billFin = resolveUnitFin ? resolveUnitFin(unit, fin) : fin;
    const billPeriodKeyStr = periodKey(billCommunity?.activePeriod) || periodKeyStr;
    reactElement = (
      <IndividualExpenseBillSheet
        community={billCommunity}
        unit={unit}
        fin={billFin}
        totals={billTotals}
        company={companySettings}
      />
    );
    extraCss = accountingCss;
    rootSelector = '.sheet';
    filename = `${unitDocumentName('Colilla_Gasto_Comun', billCommunity || community, unit, billPeriodKeyStr)}.pdf`;
  } else if (docType === 'estado_cuenta') {
    reactElement = buildAccountStatementSheet({ community, companySettings, unit, fin });
    extraCss = accountingCss;
    rootSelector = '.sheet';
    filename = `${unitDocumentName('Estado_de_cuenta', community, unit, periodKeyStr)}.pdf`;
  } else if (docType === 'ultimo_recibo') {
    const targetPayment = payment || getLatestApprovedUnitPayment(community, unit);
    if (!targetPayment) {
      throw new Error('La unidad no registra un recibo de pago aprobado para adjuntar.');
    }
    reactElement = buildPaymentReceiptSheet({ community, companySettings, payment: targetPayment });
    extraCss = `${accountingCss}\n${receiptCss}`;
    rootSelector = '.sheet';
    isReceiptHalfSheet = true;
    filename = `${paymentDocumentName(community, targetPayment)}.pdf`;
  } else {
    const letterKey = normalizeCollectionLetterType(docType, fin);
    const meta = COLLECTION_LETTER_TYPES[letterKey] || COLLECTION_LETTER_TYPES.recordatorio_mes;
    reactElement = (
      <div className="letter-pdf-sheet" style={{ width: '794px', padding: '22px 26px', background: '#ffffff', boxSizing: 'border-box' }}>
        <CollectionLetterSheet
          community={community}
          companySettings={companySettings}
          unit={unit}
          fin={fin}
          letterType={letterKey}
          noticeDays={noticeDays}
        />
      </div>
    );
    extraCss = `
      ${financeClosingCss}
      body { margin: 0; padding: 0; background: #ffffff; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; color: #0f172a; }
      .mt-2 { margin-top: 8px; }
      .m-0 { margin: 0; }
      .space-y-2 > * + * { margin-top: 8px; }
      .text-justify { text-align: justify; }
      .text-xs { font-size: 9.5pt; line-height: 1.42; }
      .bg-slate-50 { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 14px; }
      .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
      .uppercase { text-transform: uppercase; }
      .block { display: block; }
    `;
    rootSelector = '.letter-pdf-sheet';
    filename = `${unitDocumentName(meta.filePrefix, community, unit, unit.owner)}.pdf`;
  }

  let markup = renderToStaticMarkup(reactElement);
  markup = markup
    .replace(/src="\/brand\//g, `src="${origin}/brand/`)
    .replace(/src="brand\//g, `src="${origin}/brand/`);

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '1024px';
  iframe.style.height = '1320px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  try {
    const iDoc = iframe.contentDocument || iframe.contentWindow.document;
    iDoc.open();
    iDoc.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><base href="${origin}/"><style>${extraCss}</style></head><body style="margin:0;padding:0;background:#fff;">${markup}</body></html>`);
    iDoc.close();

    await Promise.all(
      Array.from(iDoc.images).map((img) =>
        img.complete
          ? img.decode().catch(() => {})
          : new Promise((resolve) => {
              img.onload = resolve;
              img.onerror = resolve;
              setTimeout(resolve, 2500);
            })
      )
    );
    if (iDoc.fonts?.ready) {
      await iDoc.fonts.ready.catch(() => {});
    }

    const targetNode = iDoc.querySelector(rootSelector) || iDoc.body.firstElementChild;
    if (!targetNode) {
      throw new Error('No se pudo preparar la hoja PDF del documento.');
    }

    const canvas = await capture(targetNode, {
      scale: 1.85,
      windowWidth: 1024,
      windowHeight: 1320,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      onclone(clonedDoc) {
        for (const sheet of clonedDoc.styleSheets) {
          try {
            for (const rule of sheet.cssRules) {
              if (rule.media?.mediaText === 'print') rule.media.mediaText = 'all';
            }
          } catch {
            // Ignorar hojas externas con CORS
          }
        }
      }
    });

    if (isReceiptHalfSheet) {
      const pdf = new jsPDF({ unit: 'mm', orientation: 'landscape', format: [215.9, 139.7], compress: true });
      const scale = Math.min(215.9 / canvas.width, 139.7 / canvas.height);
      const w = canvas.width * scale;
      const h = canvas.height * scale;
      const left = (215.9 - w) / 2;
      pdf.addImage(canvas, 'JPEG', left, 0, w, h, undefined, 'FAST');
      return { filename, base64: pdf.output('datauristring').split(',')[1] };
    }

    const pageW = 215.9;
    const pageH = 279.4;
    const marginMm = 7;
    const usableW = pageW - marginMm * 2;
    const usableH = pageH - marginMm * 2;
    const pdf = new jsPDF({ unit: 'mm', orientation: 'portrait', format: 'letter', compress: true });
    const scale = Math.min(usableW / canvas.width, usableH / canvas.height);
    const drawW = canvas.width * scale;
    const drawH = canvas.height * scale;
    const offsetX = (pageW - drawW) / 2;
    pdf.addImage(canvas, 'JPEG', offsetX, marginMm, drawW, drawH, undefined, 'FAST');
    return { filename, base64: pdf.output('datauristring').split(',')[1] };
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

export function resolveVerifiedCommunitySender(community) {
  const candidates = [community?.email, community?.bankInfo?.email]
    .map((em) => (typeof em === 'string' ? em.trim() : ''))
    .filter((em) => isValidRecipientEmail(em) && /@aranpro\.cl$/i.test(em));
  const senderAddress = candidates[0] || generateCommunityEmailProposal(community?.name) || 'contacto@aranpro.cl';
  const replyTo =
    [community?.bankInfo?.email, community?.email]
      .map((em) => (typeof em === 'string' ? em.trim() : ''))
      .find((em) => isValidRecipientEmail(em)) || 'contacto@aranpro.cl';
  return {
    from: `Administración ${community?.name || 'ARANPRO'} <${senderAddress}>`,
    senderAddress,
    replyTo
  };
}

/**
 * Construye el asunto, texto plano y HTML corporativo ARANPRO para cualquier documento de unidad
 */
export function buildUnitDocumentEmailContent({
  docType,
  community,
  companySettings,
  unit,
  payment,
  noticeDays = 5,
  customNote = '',
  hasPdfAttachment = true
}) {
  const fin = getUnitFinancials(unit);
  const unitFullName = getUnitFullName(community, unit);
  const portalUrl = DOMAIN_CONFIG.getResidentLoginUrl(community?.slug);
  const periodLabel = [getMonthName(community?.activePeriod?.month), community?.activePeriod?.year]
    .filter(Boolean)
    .join(' ');
  const dueStr = community?.activePeriod?.dueDate ? formatDate(community.activePeriod.dueDate) : 'Según colilla';
  const bank = community?.bankInfo || {};
  const daysUnitLabel = noticeDays <= 5 ? 'días hábiles' : 'días corridos';

  let badge = 'ARANPRO · Notificación Oficial';
  let headerBg = '#0F3D2E';
  let accentBorder = '#D4B895';
  let title = '';
  let subject = '';
  let intro = '';
  let details = [];
  let ctaLabel = 'Abrir Portal de mi Comunidad';
  let footerNote = hasPdfAttachment
    ? 'Se adjunta en este correo el documento oficial en formato PDF con respaldo y firma de la Administración.'
    : 'Puede descargar el documento oficial en formato PDF ingresando directamente a su Portal de Comunidad.';

  if (docType === 'colilla') {
    const { billCommunity, resolveUnitFin } = resolveHandoverBillingBase(community, null);
    const billFin = resolveUnitFin ? resolveUnitFin(unit, fin) : fin;
    const billPeriodLabel = [
      getMonthName(billCommunity?.activePeriod?.month),
      billCommunity?.activePeriod?.year
    ]
      .filter(Boolean)
      .join(' ') || periodLabel;
    const billDueStr = billCommunity?.activePeriod?.dueDate
      ? formatDate(billCommunity.activePeriod.dueDate)
      : dueStr;

    badge = `Liquidación de Gastos Comunes · Ley N° 21.442`;
    title = `Colilla de Cobro · ${billPeriodLabel || 'Período Vigente'}`;
    subject = `[Gasto Común ${billPeriodLabel}] ${community?.name} · ${unitFullName} (${
      billFin.favorBalance > 0 ? `Saldo a favor +${formatCLP(billFin.favorBalance)}` : formatCLP(billFin.pendingDebt)
    })`;
    intro = `Estimado(a) ${unit.owner || 'Copropietario(a)'}, enviamos la liquidación individual de gastos comunes correspondiente a ${unitFullName} (${billPeriodLabel}).`;
    details = [
      ['Comunidad', community?.name],
      ['Unidad', `${unitFullName} (${unit.owner})`],
      [`Gasto Común (${billPeriodLabel})`, formatCLP(billFin.currentCharge)],
      billFin.extraCharge > 0
        ? [`Cargo Individual / Multa${unit.extraChargeDescription ? ` (${unit.extraChargeDescription})` : ''}`, formatCLP(billFin.extraCharge)]
        : null,
      billFin.previousDebt > 0 ? ['Saldo Arrastrado Anterior', formatCLP(billFin.previousDebt)] : null,
      billFin.repactedInstallment > 0 ? ['Cuota Convenio Vigente', formatCLP(billFin.repactedInstallment)] : null,
      billFin.paidAmount > 0 ? ['Abonado en el Período', `- ${formatCLP(billFin.paidAmount)}`] : null,
      [
        billFin.favorBalance > 0 ? 'Saldo a Favor Disponible' : 'Total Líquido a Pagar',
        billFin.favorBalance > 0 ? `+ ${formatCLP(billFin.favorBalance)}` : formatCLP(billFin.pendingDebt)
      ],
      ['Fecha de Vencimiento', billDueStr]
    ].filter(Boolean);
    ctaLabel = 'Ver Respaldos e Informar Pago en Línea';
  } else if (docType === 'estado_cuenta') {
    badge = 'ARANPRO · Cartola Contable Individual';
    title = `Estado de Cuenta · ${unitFullName}`;
    subject = `[Estado de Cuenta] ${community?.name} · ${unitFullName} · Corte ${new Date().toLocaleDateString('es-CL')}`;
    intro = `Estimado(a) ${unit.owner || 'Copropietario(a)'}, remitimos el Estado de Cuenta actualizado con todos los cargos y abonos registrados para ${unitFullName}.`;
    details = [
      ['Unidad', `${unitFullName} (${unit.owner})`],
      ['Período de Corte', `${periodLabel} · ${new Date().toLocaleDateString('es-CL')}`],
      ['Total Exigible del Período', formatCLP(fin.totalBilledThisPeriod)],
      ['Total Pagado / Abonado', formatCLP(fin.paidAmount)],
      [
        fin.favorBalance > 0 ? 'Saldo Final a Favor' : 'Saldo Pendiente al Corte',
        fin.favorBalance > 0 ? `+ ${formatCLP(fin.favorBalance)}` : formatCLP(fin.pendingDebt)
      ]
    ];
    ctaLabel = 'Consultar mi Cuenta en el Portal';
  } else if (docType === 'ultimo_recibo') {
    const targetPay = payment || getLatestApprovedUnitPayment(community, unit);
    const folio = targetPay?.receiptFolio || 'REC-OFICIAL';
    badge = 'ARANPRO · Comprobante Oficial de Pago';
    title = `Recibo de Pago ${folio}`;
    subject = `Recibo de pago ${folio} · ${community?.name} · ${unitFullName}`;
    intro = `Estimado(a) ${unit.owner || 'Copropietario(a)'}, adjuntamos el recibo oficial foliado correspondiente al pago conciliado en la cuenta de ${unitFullName}.`;
    details = [
      ['Folio Recibo Oficial', folio],
      ['Unidad', unitFullName],
      ['Monto Acreditado', formatCLP(targetPay?.amount || fin.paidAmount)],
      ['Fecha de Pago', formatDate(targetPay?.date)],
      ['Operación / Referencia', targetPay?.transferNumber || 'Conciliado']
    ];
    ctaLabel = 'Ver mis Pagos y Recibos';
  } else {
    const letterKey = normalizeCollectionLetterType(docType, fin);
    const meta = COLLECTION_LETTER_TYPES[letterKey] || COLLECTION_LETTER_TYPES.recordatorio_mes;
    const months = fin.monthsInDebt > 0 ? fin.monthsInDebt : (fin.previousDebt > 0 ? 2 : 1);
    const isUrgent = ['prejudicial', 'corte_aviso_1', 'corte_aviso_2'].includes(letterKey);

    if (isUrgent) {
      headerBg = '#5c1124';
      accentBorder = '#fda4af';
    }

    badge = `Notificación Legal Ley N° 21.442 · ${meta.badge}`;
    title = `${meta.title} · ${unitFullName}`;

    if (letterKey === 'sin_abono_mes') {
      subject = `Aviso de Recaudación (${periodLabel}): Sin Pago ni Abono Registrado · ${unitFullName} · ${community?.name}`;
      intro = `Estimado(a) ${unit.owner || 'Copropietario(a)'}, junto con saludarle cordialmente desde la Administración de ${community?.name}, le informamos que al corte del período ${periodLabel} su unidad ${unitFullName} no registra pagos ni abonos acreditados ($ 0) en el presente mes, manteniendo un saldo pendiente de ${formatCLP(fin.pendingDebt)}.`;
    } else if (letterKey === 'recordatorio_mes') {
      subject = `Recordatorio de Pago Gastos Comunes (${periodLabel}) · ${unitFullName} · ${community?.name}`;
      intro = `Estimado(a) ${unit.owner || 'Copropietario(a)'}, junto con saludarle cordialmente, le recordamos que la unidad ${unitFullName} mantiene pendiente el pago de la cuota del período en curso (${periodLabel}).`;
    } else if (letterKey === 'primer_aviso_mora') {
      subject = `[1° Aviso de Morosidad] Saldo Pendiente Gastos Comunes · ${unitFullName} · ${community?.name}`;
      intro = `Estimado(a) ${unit.owner || 'Copropietario(a)'}, informamos formalmente que la unidad ${unitFullName} registra saldo vencido de gastos comunes con arrastre de períodos anteriores, solicitando su regularización dentro de ${noticeDays} ${daysUnitLabel}.`;
    } else if (letterKey === 'segundo_aviso_mora') {
      subject = `[2° Aviso Formal de Morosidad] Regularización o Convenio · ${unitFullName} · ${community?.name}`;
      intro = `Estimado(a) ${unit.owner || 'Copropietario(a)'}, reiteramos por segunda vez la notificación de saldo vencido en ${unitFullName}. Dispone de ${noticeDays} ${daysUnitLabel} para regularizar su deuda o solicitar un Convenio de Pago ante la Administración.`;
    } else if (letterKey === 'prejudicial') {
      subject = `[URGENTE · Cobranza Prejudicial] Requerimiento de Pago Art. 32 Ley 21.442 · ${unitFullName}`;
      intro = `Estimado(a) ${unit.owner || 'Copropietario(a)'}, notificamos formalmente Carta de Cobranza Prejudicial respecto de ${unitFullName}, otorgando un plazo de ${noticeDays} ${daysUnitLabel} previo al ejercicio de las acciones ejecutivas previstas en el Art. 32 de la Ley N° 21.442.`;
    } else if (letterKey === 'corte_aviso_1') {
      subject = `[1° AVISO CORTE DE SUMINISTRO] Apercibimiento Legal Art. 20 y 36 Ley 21.442 · ${unitFullName}`;
      intro = `Estimado(a) ${unit.owner || 'Copropietario(a)'}, habiéndose verificado una morosidad de ${months} períodos en ${unitFullName}, notificamos formalmente el Primer Aviso Legal de Suspensión de Suministro Eléctrico (Arts. 20° y 36° Ley N° 21.442). Dispone de ${noticeDays} ${daysUnitLabel} para pagar o suscribir convenio y evitar la medida.`;
    } else {
      subject = `[2° AVISO FINAL · ORDEN DE CORTE DE SUMINISTRO] Plazo Perentorio ${noticeDays} ${daysUnitLabel} · ${unitFullName}`;
      intro = `Estimado(a) ${unit.owner || 'Copropietario(a)'}, notificamos el Segundo Aviso y Orden Final de Suspensión de Suministro Eléctrico para ${unitFullName}. De no acreditarse transferencia o convenio firmado dentro del plazo improrrogable de ${noticeDays} ${daysUnitLabel}, se ejecutará la orden conforme a la Ley N° 21.442.`;
    }

    details = [
      ['Comunidad', community?.name],
      ['Unidad Notificada', `${unitFullName} (${unit.owner})`],
      ['Documento Oficial', meta.title],
      ['Cuota Mes en Curso', formatCLP(fin.currentCharge + fin.extraCharge + fin.repactedInstallment)],
      fin.previousDebt > 0 ? ['Deuda Arrastrada Anterior', formatCLP(fin.previousDebt)] : null,
      letterKey === 'sin_abono_mes' ? ['Pagos / Abonos en este Mes', formatCLP(fin.paidAmount || 0)] : null,
      ['Total Saldo a Regularizar', formatCLP(fin.pendingDebt)],
      ['Períodos en Mora', `${months} ${months === 1 ? 'mes' : 'meses'}`],
      ['Plazo Otorgado', `${noticeDays} ${daysUnitLabel}`]
    ].filter(Boolean);
    ctaLabel = 'Regularizar e Informar Pago en el Portal';
  }

  const showBankBlock = docType !== 'ultimo_recibo';
  const rowsHtml = details
    .map(
      ([label, val]) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:13px;width:40%;">${escapeHtml(label)}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:700;font-size:13px;">${escapeHtml(val)}</td>
      </tr>`
    )
    .join('');

  const customNoteHtml = customNote && customNote.trim()
    ? `<div style="margin:0 0 16px 0;padding:12px 14px;background:#f5f4ef;border-left:4px solid #0f3d2e;border-radius:8px;font-size:13px;color:#1e293b;line-height:1.5;"><strong>Nota de Administración:</strong> ${escapeHtml(customNote.trim())}</div>`
    : '';

  const bankHtml = showBankBlock
    ? `<div style="margin:18px 0;padding:14px 16px;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:10px;font-size:12px;color:#334155;line-height:1.55;">
        <strong style="color:#0f3d2e;display:block;margin-bottom:4px;text-transform:uppercase;font-size:11px;">Datos Oficiales para Transferencia Bancaria:</strong>
        Banco: <strong>${escapeHtml(bank.bank || 'Por informar')}</strong> · Tipo: <strong>${escapeHtml(bank.accountType || 'Cuenta Corriente')}</strong><br/>
        N° Cuenta: <strong>${escapeHtml(bank.accountNumber || 'Por regularizar')}</strong> · RUT: <strong>${escapeHtml(bank.rut || community?.rut || '-')}</strong><br/>
        Titular: <strong>${escapeHtml(bank.holderName || community?.name || '')}</strong><br/>
        Correo comprobantes: <strong>${escapeHtml(bank.email || companySettings?.email || 'contacto@aranpro.cl')}</strong> (indicar <strong>${escapeHtml(unitFullName)}</strong>)
      </div>`
    : '';

  const adminName = companySettings?.administratorName || 'John Andrés Arancibia Maureira';
  const rnac = companySettings?.rnacNumber || '2026121713';

  const html = `
    <div style="background:#f5f4ef;padding:24px 12px;font-family:'Segoe UI',Arial,sans-serif;color:#0f172a;">
      <div style="max-width:620px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #d4b895;">
        <div style="background:${headerBg};padding:22px 24px;border-bottom:4px solid ${accentBorder};color:#ffffff;">
          <div style="font-size:11px;font-weight:800;letter-spacing:1.1px;text-transform:uppercase;color:${accentBorder};">
            ${escapeHtml(badge)}
          </div>
          <h1 style="margin:6px 0 0 0;font-size:19px;line-height:1.25;color:#ffffff;">${escapeHtml(title)}</h1>
          <div style="margin-top:6px;font-size:12.5px;color:#e2e8f0;">
            ${escapeHtml(community?.name || '')} · Administración Certificada RNAC MINVU N° ${escapeHtml(rnac)}
          </div>
        </div>
        <div style="padding:24px;">
          <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(intro)}</p>
          ${customNoteHtml}
          <table style="width:100%;border-collapse:collapse;background:#f8fafc;border-radius:10px;overflow:hidden;margin-bottom:18px;">
            <tbody>${rowsHtml}</tbody>
          </table>
          ${bankHtml}
          <div style="text-align:center;margin:22px 0;">
            <a href="${escapeHtml(portalUrl)}" target="_blank" rel="noreferrer" style="display:inline-block;background:#0f3d2e;color:#d4b895;text-decoration:none;font-weight:800;font-size:13px;padding:12px 26px;border-radius:10px;border:1px solid #d4b895;">
              ${escapeHtml(ctaLabel)} &rarr;
            </a>
          </div>
          <p style="margin:14px 0 0 0;font-size:12px;line-height:1.5;color:#64748b;">${escapeHtml(footerNote)}</p>
        </div>
        <div style="background:#f8fafc;padding:14px 24px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;">
          <strong>${escapeHtml(adminName)}</strong> · ARANPRO Gestión Integral de Condominios (Ley N° 21.442) · RNAC MINVU ${escapeHtml(rnac)}
        </div>
      </div>
    </div>
  `;

  const text = `${title} - ${community?.name}\n\n${intro}\n${
    customNote ? `\nNota: ${customNote}\n` : ''
  }\n${details.map(([k, v]) => `• ${k}: ${v}`).join('\n')}\n\nPortal de Comunidad: ${portalUrl}`;

  return { subject, html, text };
}

const waitMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Envía inmediatamente desde la plataforma (vía Resend Gateway) cualquier documento disponible de una unidad,
 * adjuntando su PDF oficial ARANPRO y reintentando automáticamente si ocurre límite de tasa (HTTP 429).
 */
export async function sendUnitDocumentInPlatform({
  docType,
  community,
  companySettings,
  unit,
  communityTotals,
  payment,
  toEmails,
  noticeDays = 5,
  attachPdf = true,
  customSubject = '',
  customNote = ''
}) {
  const recipients = parseEmailList(toEmails ?? extractUnitEmails(unit));
  if (recipients.length === 0) {
    return {
      success: false,
      error: `La unidad ${getUnitFullName(community, unit)} no tiene un correo electrónico válido registrado.`
    };
  }

  let attachments = [];
  let attachedFilename = '';

  if (attachPdf) {
    const pdfData = await generateUnitDocumentPdfBase64({
      docType,
      community,
      companySettings,
      unit,
      communityTotals,
      payment,
      noticeDays
    });
    attachments = [{ filename: pdfData.filename, content: pdfData.base64 }];
    attachedFilename = pdfData.filename;
  }

  const { from, replyTo } = resolveVerifiedCommunitySender(community);
  const { subject, html, text } = buildUnitDocumentEmailContent({
    docType,
    community,
    companySettings,
    unit,
    payment,
    noticeDays,
    customNote,
    hasPdfAttachment: attachments.length > 0
  });

  const payload = {
    from,
    to: recipients,
    replyTo,
    subject: (customSubject && customSubject.trim()) || subject,
    html,
    text,
    attachments
  };

  let result = await resendMailService.sendSingleEmail(payload);
  if (!result?.success && /429|rate|many/i.test(String(result?.error || ''))) {
    await waitMs(1300);
    result = await resendMailService.sendSingleEmail(payload);
  }

  return {
    ...result,
    recipients,
    attachedFilename,
    resolvedDocType: docType
  };
}

/**
 * Construye un documento HTML multipágina (1 hoja Carta oficial ARANPRO por unidad)
 * para imprimir o guardar en un solo PDF las cartas individuales de un grupo de unidades (ej. las 11 sin abono).
 */
export function buildBatchCollectionLettersPrintHtml({
  community,
  companySettings,
  unitsList = [],
  letterType = 'sin_abono_mes',
  noticeDays = 5
}) {
  if (!community || !unitsList.length) return '';
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://admin.aranpro.cl';

  const pagesMarkup = renderToStaticMarkup(
    <div>
      {unitsList.map((u, idx) => {
        const fin = getUnitFinancials(u);
        const resolvedKey =
          letterType === 'auto_cobranza'
            ? resolveAutoCollectionLetterType(fin, 'corte_aviso_1')
            : normalizeCollectionLetterType(letterType, fin);
        const isLast = idx === unitsList.length - 1;
        return (
          <div
            key={u.id || idx}
            style={{
              padding: '4mm 6mm',
              pageBreakAfter: isLast ? 'avoid' : 'always',
              breakAfter: isLast ? 'avoid' : 'page',
              pageBreakInside: 'avoid',
              breakInside: 'avoid'
            }}
          >
            <CollectionLetterSheet
              community={community}
              companySettings={companySettings}
              unit={u}
              fin={fin}
              letterType={resolvedKey}
              noticeDays={noticeDays}
            />
          </div>
        );
      })}
    </div>
  );

  return pagesMarkup
    .replace(/src="\/brand\//g, `src="${origin}/brand/`)
    .replace(/src="brand\//g, `src="${origin}/brand/`);
}

