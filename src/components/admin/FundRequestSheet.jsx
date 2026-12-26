import React from 'react';
import { FinanceHeader, FinanceHero, FinanceSigningBlock } from '../common/FinanceStationery';
import { formatCLP } from '../../utils/formatters';

export const DEFAULT_SALUTATION = 'Señoras integrantes del Comité de Administración:';
export const DEFAULT_ARGUMENT =
  'Por medio de la presente, ARANPRO solicita al Comité de Administración evaluar y autorizar los egresos que se detallan a continuación, sujetos a aprobación y disponibilidad de fondos de la comunidad.';
export const DEFAULT_CONDITIONS =
  'Los fondos deberán destinarse exclusivamente a los conceptos aprobados. La administración conservará las boletas, facturas, comprobantes o recibos de entrega de cada egreso y rendirá documentadamente el total utilizado, restituyendo cualquier saldo no ocupado.';

export const requestedTotal = (r) =>
  (r?.detail?.items || []).reduce((sum, item) => sum + Number(item.amount || 0), 0);

export const requestedByFund = (r) => {
  const items = r?.detail?.items || [];
  const reserve = items
    .filter((i) => i.fundSource === 'fondo_reserva')
    .reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const ordinary = items
    .filter((i) => i.fundSource !== 'fondo_reserva')
    .reduce((sum, i) => sum + Number(i.amount || 0), 0);
  return { ordinary, reserve, total: ordinary + reserve };
};

export const renderedTotal = (r) =>
  (r?.expenses || []).reduce((sum, item) => sum + Number(item.amount || 0), 0);

function underThousandToWords(n) {
  const units = [
    '',
    'un',
    'dos',
    'tres',
    'cuatro',
    'cinco',
    'seis',
    'siete',
    'ocho',
    'nueve',
    'diez',
    'once',
    'doce',
    'trece',
    'catorce',
    'quince',
    'dieciséis',
    'diecisiete',
    'dieciocho',
    'diecinueve',
    'veinte',
    'veintiún',
    'veintidós',
    'veintitrés',
    'veinticuatro',
    'veinticinco',
    'veintiséis',
    'veintisiete',
    'veintiocho',
    'veintinueve',
  ];
  const tens = [
    '',
    'diez',
    'veinte',
    'treinta',
    'cuarenta',
    'cincuenta',
    'sesenta',
    'setenta',
    'ochenta',
    'noventa',
  ];
  const hundreds = [
    '',
    'ciento',
    'doscientos',
    'trescientos',
    'cuatrocientos',
    'quinientos',
    'seiscientos',
    'setecientos',
    'ochocientos',
    'novecientos',
  ];

  if (n === 0) return '';
  if (n === 100) return 'cien';
  const c = Math.floor(n / 100);
  const rem = n % 100;
  let rest = '';
  if (rem > 0 && rem < 30) {
    rest = units[rem];
  } else if (rem >= 30) {
    const d = Math.floor(rem / 10);
    const u = rem % 10;
    rest = u === 0 ? tens[d] : `${tens[d]} y ${units[u]}`;
  }
  return [hundreds[c], rest].filter(Boolean).join(' ');
}

export function numberToSpanishPesos(amount) {
  const n = Math.round(Math.abs(Number(amount || 0)));
  if (!Number.isFinite(n) || n === 0) return 'Cero pesos';
  if (n >= 1000000000) return `${formatCLP(n)} pesos`;

  const millions = Math.floor(n / 1000000);
  const thousands = Math.floor((n % 1000000) / 1000);
  const rest = n % 1000;
  const parts = [];

  if (millions === 1) {
    parts.push('un millón');
  } else if (millions > 1) {
    parts.push(`${underThousandToWords(millions)} millones`);
  }

  if (thousands === 1) {
    parts.push('mil');
  } else if (thousands > 1) {
    parts.push(`${underThousandToWords(thousands)} mil`);
  }

  if (rest > 0) {
    parts.push(rest === 1 ? 'un' : underThousandToWords(rest));
  }

  const exactMillions = millions > 0 && thousands === 0 && rest === 0;
  const sentence = `${parts.join(' ')} ${exactMillions ? 'de pesos' : 'pesos'}`.trim();
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

const formatDate = (value) => {
  if (!value) return '';
  const clean = String(value).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean.split('-').reverse().join('/');
  return clean;
};

export function FundRequestSheet({ community, company, request: r, report = false }) {
  const requested = requestedTotal(r);
  const fundSplit = requestedByFund(r);
  const spent = renderedTotal(r);
  const delivered = Number(r.delivery?.amount || 0);
  const detail = r.detail || {};

  const communityName = community?.bankInfo?.holderName || community?.name || 'Comunidad';
  const communityRut = community?.rut || community?.bankInfo?.rut || '';
  const addressLine = [community?.address, community?.city].filter(Boolean).join(', ');
  const bankName = community?.bankInfo?.bank || '';
  const accountType = community?.bankInfo?.accountType || 'Cuenta corriente';
  const accountNumber = community?.bankInfo?.accountNumber || '';

  const salutation = String(detail.salutation || '').trim() || DEFAULT_SALUTATION;
  const argumentText =
    String(detail.argument || '').trim() ||
    (String(detail.purpose || '').trim()
      ? `Por medio de la presente, ARANPRO solicita al Comité de Administración evaluar y autorizar los egresos correspondientes a «${String(detail.purpose).trim()}», conforme al detalle y respaldo que se indica a continuación.`
      : DEFAULT_ARGUMENT);
  const conditionsText = String(detail.conditions || '').trim() || DEFAULT_CONDITIONS;

  const outcome = r.decision?.outcome || '';
  const check = (target) => (outcome === target ? '☑' : '☐');

  const resolvedAmount = r.decision
    ? formatCLP(r.decision.amount)
    : Number(detail.proposedAmount || 0) > 0
      ? formatCLP(detail.proposedAmount)
      : '$__________________';

  const resolvedCheque =
    r.delivery?.reference ||
    String(detail.proposedCheque || '').trim() ||
    '__________________';

  const resolvedDate =
    formatDate(r.decision?.date) ||
    formatDate(detail.proposedDate) ||
    '____ / ____ / ________';

  const resolvedNote =
    String(r.decision?.note || '').trim() ||
    String(detail.proposedNote || '').trim() ||
    '';

  return (
    <div id="fund-document">
      <article className="fund-sheet bg-white text-[12.5px] leading-snug text-slate-800 p-5 space-y-3">
        <FinanceHeader
          community={community}
          title={report ? 'Rendición documentada de fondos' : 'Solicitud de autorización de egresos'}
          reference={r.folio}
        />

        {/* Ficha formal de identificación institucional y bancaria */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs space-y-1">
          <div className="flex flex-wrap gap-x-3 gap-y-0.5">
            <span>
              <strong className="text-slate-900">Comunidad:</strong> {communityName}
            </span>
            {communityRut && (
              <>
                <span className="text-slate-300">|</span>
                <span>
                  <strong className="text-slate-900">RUT:</strong> {communityRut}
                </span>
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-0.5">
            {addressLine && (
              <span>
                <strong className="text-slate-900">Dirección:</strong> {addressLine}
              </span>
            )}
            {addressLine && bankName && <span className="text-slate-300">|</span>}
            {bankName && (
              <span>
                <strong className="text-slate-900">Banco:</strong> {bankName}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-0.5">
            <span>
              <strong className="text-slate-900">Fecha de solicitud:</strong> {formatDate(detail.date)}
            </span>
            {accountNumber && (
              <>
                <span className="text-slate-300">|</span>
                <span>
                  <strong className="text-slate-900">{accountType} N.º:</strong> {accountNumber}
                </span>
              </>
            )}
            {detail.purpose && (
              <>
                <span className="text-slate-300">|</span>
                <span>
                  <strong className="text-slate-900">Materia:</strong> {detail.purpose}
                </span>
              </>
            )}
          </div>
        </div>

        <FinanceHero
          items={
            report
              ? [
                  ['Fondo entregado', formatCLP(delivered)],
                  ['Rendido con respaldo', formatCLP(spent)],
                  ['Reintegrado', formatCLP(r.settlement?.returned || 0)],
                ]
              : [
                  ['Total solicitado', formatCLP(requested)],
                  ['Responsable de rendir', detail.responsible || company?.adminName || 'Administración'],
                  ['Folio / Emisión', `${r.folio} · ${formatDate(detail.date)}`],
                ]
          }
        />

        {/* Vocativo y argumentación formal */}
        {report ? (
          <div className="space-y-1">
            <p className="font-bold text-slate-900">{salutation}</p>
            <p className="text-justify">
              Se presenta al Comité de Administración la rendición documentada de los gastos pagados y respaldados con
              cargo a la solicitud <strong>{r.folio}</strong> ({detail.purpose}), adjuntando sus respectivos
              comprobantes tributarios o recibos verificados en la contabilidad de la comunidad.
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            <p className="font-bold text-slate-900">{salutation}</p>
            <p className="text-justify whitespace-pre-line">{argumentText}</p>
          </div>
        )}

        {/* Tabla numerada de partidas */}
        <table className="w-full border-collapse text-left text-xs">
          <thead className="bg-[#0f3d2e] text-white">
            <tr>
              <th className="py-2 px-2.5 w-11">N.º</th>
              <th className="py-2 px-2.5">Concepto y destino de los fondos</th>
              <th className="py-2 px-2.5 w-36">Imputación</th>
              {report && <th className="py-2 px-2.5">Fecha · Proveedor · Documento</th>}
              <th className="py-2 px-2.5 text-right whitespace-nowrap">Monto (CLP)</th>
            </tr>
          </thead>
          <tbody>
            {(report ? r.expenses : detail.items || []).map((row, i) => {
              const isRes = row.fundSource === 'fondo_reserva';
              return (
                <tr
                  key={row.id || i}
                  className={i % 2 === 1 ? 'bg-slate-50/70 border-b border-slate-200' : 'border-b border-slate-200'}
                >
                  <td className="py-1.5 px-2.5 font-bold text-slate-600">{String(i + 1).padStart(2, '0')}</td>
                  <td className="py-1.5 px-2.5 text-slate-900">{row.concept}</td>
                  <td className="py-1.5 px-2.5">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                        isRes
                          ? 'bg-amber-100 text-amber-900 border border-amber-200'
                          : 'bg-emerald-50 text-[#0f3d2e] border border-emerald-200'
                      }`}
                    >
                      {isRes ? 'Fondo de Reserva' : 'Gasto Común'}
                    </span>
                  </td>
                  {report && (
                    <td className="py-1.5 px-2.5 text-slate-600">
                      {formatDate(row.date)} · {row.provider} · {row.documentNumber}
                    </td>
                  )}
                  <td className="py-1.5 px-2.5 text-right font-semibold whitespace-nowrap text-slate-900">
                    {formatCLP(row.amount)}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            {!report && fundSplit.reserve > 0 && (
              <>
                <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                  <td className="py-1.5 px-2.5" colSpan={3}>
                    Subtotal con cargo a Gasto Común Ordinario del mes
                  </td>
                  <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                    {formatCLP(fundSplit.ordinary)}
                  </td>
                </tr>
                <tr className="bg-amber-50 text-amber-950 font-semibold border-b border-amber-200">
                  <td className="py-1.5 px-2.5" colSpan={3}>
                    Subtotal con cargo a Fondo de Reserva (No se prorratea en cobro de Gasto Común)
                  </td>
                  <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                    {formatCLP(fundSplit.reserve)}
                  </td>
                </tr>
              </>
            )}
            <tr className="bg-[#0f3d2e] text-white font-bold">
              <td className="py-2 px-2.5" colSpan={report ? 4 : 3}>
                {report
                  ? `TOTAL RENDIDO CON RESPALDO • ${numberToSpanishPesos(spent)}`
                  : `TOTAL SOLICITADO • ${numberToSpanishPesos(requested)}`}
              </td>
              <td className="py-2 px-2.5 text-right whitespace-nowrap text-[#e7cfad] text-[13px]">
                {formatCLP(report ? spent : requested)}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* Condiciones y Resolución del Comité */}
        {report ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs space-y-1">
            <p className="font-bold text-[#0f3d2e] text-[13px]">
              {r.settlement ? 'Estado de conciliación: Rendición cerrada y conciliada' : 'Estado: Rendición en curso'}
            </p>
            <p>
              <strong>Entrega registrada:</strong> {r.delivery?.method} N.º {r.delivery?.reference} ·{' '}
              {r.delivery?.bank} · {formatDate(r.delivery?.date)} por {formatCLP(delivered)}.
            </p>
            <p>
              <strong>Saldo pendiente de justificar o reintegrar:</strong>{' '}
              {formatCLP(delivered - spent - Number(r.settlement?.returned || 0))}
            </p>
            {r.settlement && (
              <p>
                <strong>Conciliación bancaria:</strong> {formatDate(r.settlement.date)} · Cartola{' '}
                {r.settlement.statement}
                {r.settlement.returnRef ? ` · Operación de reintegro ${r.settlement.returnRef}` : ''}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-2.5 text-xs">
            <div>
              <h4 className="font-bold text-[#0f3d2e] text-[13px]">Condiciones de autorización y rendición</h4>
              <p className="text-justify text-slate-700 mt-0.5 whitespace-pre-line">{conditionsText}</p>
            </div>

            <div className="rounded-xl border border-emerald-900/20 bg-emerald-50/60 p-3 space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <strong className="text-[#0f3d2e]">Resolución del comité:</strong>
                <span className="font-semibold">{check('aprobada')} Aprobada</span>
                <span className="font-semibold">{check('modificada')} Aprobada con modificaciones</span>
                <span className="font-semibold">{check('rechazada')} Rechazada</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5">
                <span>
                  <strong>Monto autorizado:</strong> {resolvedAmount}
                </span>
                <span className="text-slate-300">|</span>
                <span>
                  <strong>Cheque / Operación N.º:</strong> {resolvedCheque}
                </span>
                <span className="text-slate-300">|</span>
                <span>
                  <strong>Fecha:</strong> {resolvedDate}
                </span>
              </div>
              {r.decision?.members && (
                <div>
                  <strong>Autorizado por / Acta:</strong> {r.decision.members}
                </div>
              )}
              <div>
                <strong>Observaciones:</strong>{' '}
                {resolvedNote || '________________________________________________________________________'}
              </div>
            </div>
          </div>
        )}

        <div className="pt-1 text-center">
          <div className="text-[11px] font-black tracking-wider uppercase text-[#0f3d2e]">
            Solicitante y autorización conjunta
          </div>
          <p className="text-[10.5px] text-slate-500 mt-0.5">
            Dos integrantes habilitados del Comité de Administración deben autorizar la solicitud. Esta autorización no
            reemplaza las firmas bancarias ni acredita por sí sola un retiro de fondos.
          </p>
        </div>

        <FinanceSigningBlock
          company={company}
          roles={['Firma integrante del comité', 'Firma integrante del comité']}
          label={`${r.folio} · ${report ? 'Rendición documentada de fondos' : 'Solicitud de autorización de egresos'}`}
        />
      </article>
    </div>
  );
}
