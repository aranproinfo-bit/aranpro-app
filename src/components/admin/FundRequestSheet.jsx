import React from 'react';
import { FinanceHeader, FinanceHero, FinanceSigningBlock } from '../common/FinanceStationery';
import { formatCLP } from '../../utils/formatters';
import { formatAccountingPeriodLabel, fundSourceLabel, getActivePeriodKey } from '../../services/fundRequests';

export const DEFAULT_SALUTATION = 'Señoras integrantes del Comité de Administración:';
export const DEFAULT_ARGUMENT =
  'Por medio de la presente, ARANPRO solicita al Comité de Administración evaluar y autorizar los egresos que se detallan a continuación, sujetos a aprobación y disponibilidad de fondos de la comunidad.';
export const DEFAULT_CONDITIONS =
  'Los fondos deberán destinarse exclusivamente a los conceptos aprobados. La administración conservará las boletas, facturas, comprobantes o recibos de entrega de cada egreso y rendirá documentadamente el total utilizado, cuadrando cualquier variación o saldo resultante.';

export const requestedTotal = (r) =>
  (r?.detail?.items || []).reduce((sum, item) => sum + Number(item.amount || 0), 0);

export const requestedByFund = (r) => {
  const items = r?.detail?.items || [];
  const reserve = items
    .filter((i) => i.fundSource === 'fondo_reserva')
    .reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const operational = items
    .filter((i) => i.fundSource === 'fondo_operaciones')
    .reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const ordinary = items
    .filter((i) => i.fundSource !== 'fondo_reserva' && i.fundSource !== 'fondo_operaciones')
    .reduce((sum, i) => sum + Number(i.amount || 0), 0);
  return { ordinary, operational, reserve, total: ordinary + operational + reserve };
};

export const renderedTotal = (r) =>
  (r?.expenses || []).reduce((sum, item) => sum + Number(item.amount || 0), 0);

export const renderedByFund = (r) => {
  const items = r?.expenses || [];
  let reserve = items
    .filter((i) => !i.isExcessTransferOut && i.fundSource === 'fondo_reserva')
    .reduce((sum, i) => sum + Number(i.amount || 0), 0);
  let operational = items
    .filter((i) => !i.isExcessTransferOut && i.fundSource === 'fondo_operaciones')
    .reduce((sum, i) => sum + Number(i.amount || 0), 0);
  let historical = items
    .filter((i) => !i.isExcessTransferOut && i.fundSource === 'historico_sin_duplicar')
    .reduce((sum, i) => sum + Number(i.amount || 0), 0);
  let ordinary = items
    .filter(
      (i) =>
        !i.isExcessTransferOut &&
        i.fundSource !== 'fondo_reserva' &&
        i.fundSource !== 'fondo_operaciones' &&
        i.fundSource !== 'historico_sin_duplicar'
    )
    .reduce((sum, i) => sum + Number(i.amount || 0), 0);

  const transferredOut = items
    .filter((i) => i.isExcessTransferOut)
    .reduce((sum, i) => sum + Math.abs(Number(i.amount || 0)), 0);

  // Descontar el excedente traspasado a otro fondo sin dejar ninguna categoría en negativo
  let rem = transferredOut;
  for (const outItem of items.filter((i) => i.isExcessTransferOut)) {
    const amt = Math.abs(Number(outItem.amount || 0));
    if (outItem.fundSource === 'fondo_operaciones' && operational > 0) {
      const d = Math.min(operational, amt, rem);
      operational -= d;
      rem -= d;
    } else if (outItem.fundSource === 'fondo_reserva' && reserve > 0) {
      const d = Math.min(reserve, amt, rem);
      reserve -= d;
      rem -= d;
    } else if (outItem.fundSource === 'historico_sin_duplicar' && historical > 0) {
      const d = Math.min(historical, amt, rem);
      historical -= d;
      rem -= d;
    } else if (ordinary > 0) {
      const d = Math.min(ordinary, amt, rem);
      ordinary -= d;
      rem -= d;
    }
  }
  if (rem > 0 && operational > 0) {
    const d = Math.min(operational, rem);
    operational -= d;
    rem -= d;
  }
  if (rem > 0 && ordinary > 0) {
    const d = Math.min(ordinary, rem);
    ordinary -= d;
    rem -= d;
  }
  if (rem > 0 && reserve > 0) {
    const d = Math.min(reserve, rem);
    reserve -= d;
    rem -= d;
  }
  if (rem > 0 && historical > 0) {
    const d = Math.min(historical, rem);
    historical -= d;
    rem -= d;
  }

  return {
    ordinary,
    operational,
    reserve,
    historical,
    transferredOut,
    grossTotal: ordinary + operational + reserve + historical + transferredOut,
    total: ordinary + operational + reserve + historical,
  };
};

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

const fundBadgeClass = (fs) => {
  if (fs === 'fondo_reserva') return 'bg-amber-100 text-amber-900 border border-amber-200';
  if (fs === 'fondo_operaciones') return 'bg-sky-100 text-sky-900 border border-sky-200';
  if (fs === 'historico_sin_duplicar') return 'bg-slate-200 text-slate-800 border border-slate-300';
  return 'bg-emerald-50 text-[#0f3d2e] border border-emerald-200';
};

export function FundRequestSheet({ community, company, request: r, report = false }) {
  const requested = requestedTotal(r);
  const fundSplit = requestedByFund(r);
  const spent = renderedTotal(r);
  const renderedSplit = renderedByFund(r);
  const delivered = Number(r.delivery?.amount || 0);
  const netBalance = delivered - spent; // >0 sobró a devolver, <0 se gastó más, 0 cuadrado exacto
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

  const balanceHeroLabel =
    netBalance === 0
      ? 'Cuadratura exacta'
      : netBalance > 0
        ? 'Saldo a favor comunidad'
        : 'Mayor gasto rendido';
  const balanceHeroValue =
    netBalance === 0
      ? '$0 (Cuadrado)'
      : netBalance > 0
        ? formatCLP(netBalance)
        : `+${formatCLP(Math.abs(netBalance))}`;

  return (
    <div id="fund-document">
      <article className="fund-sheet bg-white text-[12.5px] leading-snug text-slate-800 p-5 space-y-3">
        <FinanceHeader
          community={community}
          title={report ? 'Rendición y cuadratura documentada de fondos' : 'Solicitud de autorización de egresos'}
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
                  ['Total real rendido', formatCLP(spent)],
                  [balanceHeroLabel, balanceHeroValue],
                  ['Comprobantes', `${(r.expenses || []).length} respaldos`],
                ]
              : [
                  ['Total solicitado', formatCLP(requested)],
                  ['Responsable de rendir', detail.responsible || company?.adminName || 'Administración'],
                  ['Folio / Emisión', `${r.folio} · ${formatDate(detail.date)}`],
                ]
          }
        />

        {/* Vocativo y argumentación formal */}
        {detail.targetPeriod && detail.targetPeriod !== getActivePeriodKey(community) && (
          <div className="rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-1.5 text-[11.5px] text-indigo-950 font-semibold">
            📅 Período contable de imputación de esta rendición:{' '}
            <strong>{detail.targetPeriodLabel || formatAccountingPeriodLabel(detail.targetPeriod)}</strong> (los gastos
            respaldados en este expediente se imputan a ese período sin recargar el mes en curso).
          </div>
        )}
        {report ? (
          <div className="space-y-1">
            <p className="font-bold text-slate-900">{salutation}</p>
            <p className="text-justify">
              Se presenta al Comité de Administración la rendición y cuadratura documentada de los fondos entregados con
              cargo a la solicitud <strong>{r.folio}</strong> ({detail.purpose}), detallando el valor real según boleta
              o comprobante tributario, las variaciones respecto al monto estimado y el fondo contable definitivo donde
              quedó registrado cada respaldo.
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            <p className="font-bold text-slate-900">{salutation}</p>
            <p className="text-justify whitespace-pre-line">{argumentText}</p>
          </div>
        )}

        {/* Tabla numerada de partidas */}
        {report ? (
          <table className="w-full border-collapse text-left text-[11.5px]">
            <thead className="bg-[#0f3d2e] text-white">
              <tr>
                <th className="py-2 px-2 w-9">N.º</th>
                <th className="py-2 px-2">Partida rendida · Proveedor y Respaldo</th>
                <th className="py-2 px-2 w-36">Fondo Registrado</th>
                <th className="py-2 px-2 text-right whitespace-nowrap">Solicitado</th>
                <th className="py-2 px-2 text-right whitespace-nowrap">Rendido Real</th>
                <th className="py-2 px-2 text-right whitespace-nowrap">Variación</th>
              </tr>
            </thead>
            <tbody>
              {(r.expenses || []).map((row, i) => {
                if (row.isExcessTransferOut) {
                  return (
                    <tr key={row.id || i} className="bg-sky-50/90 border-b border-sky-200 text-sky-950">
                      <td className="py-1.5 px-2 font-bold text-sky-800">⇄</td>
                      <td className="py-1.5 px-2" colSpan={2}>
                        <div className="font-bold">{row.description || row.concept}</div>
                        <div className="text-[10px] text-sky-800">
                          {row.notes || `Ajuste de cuadratura traspasado a ${row.splitWithFolio}`}
                        </div>
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono text-sky-700 whitespace-nowrap">Traspaso</td>
                      <td className="py-1.5 px-2 text-right font-mono font-bold text-sky-900 whitespace-nowrap">
                        −{formatCLP(Math.abs(Number(row.amount || 0)))}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono font-semibold text-sky-800 whitespace-nowrap">
                        En {row.splitWithFolio}
                      </td>
                    </tr>
                  );
                }
                const reqAmt = Number(row.requestedAmount || 0);
                const realAmt = Number(row.amount || 0);
                const fullBoleta = Number(row.fullReceiptAmount || 0);
                const isSplit = fullBoleta > realAmt;
                const diff = reqAmt > 0 ? realAmt - reqAmt : 0;
                return (
                  <tr
                    key={row.id || i}
                    className={i % 2 === 1 ? 'bg-slate-50/70 border-b border-slate-200' : 'border-b border-slate-200'}
                  >
                    <td className="py-1.5 px-2 font-bold text-slate-600">{String(i + 1).padStart(2, '0')}</td>
                    <td className="py-1.5 px-2 text-slate-900">
                      <div className="font-bold">{row.description || row.concept}</div>
                      <div className="text-[10.5px] text-slate-600">
                        {formatDate(row.date)} · {row.provider || 'Comunidad'} · {row.documentType || 'Doc.'}{' '}
                        {row.documentNumber || 'S/N'}
                        {row.receipt?.url ? ' · Con respaldo adjunto' : ''}
                      </div>
                      {isSplit && (
                        <div className="text-[10px] font-semibold text-sky-900 bg-sky-50 border border-sky-200 rounded px-1.5 py-0.5 mt-0.5 inline-block">
                          Boleta total {formatCLP(fullBoleta)} · Cubierto en {r.folio}: {formatCLP(realAmt)} +{' '}
                          {formatCLP(row.splitOtherAmount || fullBoleta - realAmt)} en{' '}
                          {row.splitWithFolio || 'otro fondo'}
                        </div>
                      )}
                      {row.targetPeriod && row.targetPeriod !== getActivePeriodKey(community) && (
                        <div className="text-[10px] font-bold text-indigo-900 bg-indigo-50 border border-indigo-200 rounded px-1.5 py-0.5 mt-0.5 ml-1 inline-block">
                          📅 Imputado a {row.targetPeriodLabel || formatAccountingPeriodLabel(row.targetPeriod)}
                        </div>
                      )}
                    </td>
                    <td className="py-1.5 px-2">
                      <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${fundBadgeClass(row.fundSource)}`}>
                        {fundSourceLabel(row.fundSource)}
                      </span>
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono text-slate-500 whitespace-nowrap">
                      {reqAmt > 0 ? formatCLP(reqAmt) : 'Adicional'}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                      {formatCLP(realAmt)}
                    </td>
                    <td
                      className={`py-1.5 px-2 text-right font-mono font-semibold whitespace-nowrap ${
                        diff === 0 ? 'text-slate-400' : diff > 0 ? 'text-amber-800' : 'text-emerald-700'
                      }`}
                    >
                      {reqAmt === 0
                        ? `+${formatCLP(realAmt)}`
                        : diff === 0
                          ? 'Exacto'
                          : `${diff > 0 ? '+' : '−'}${formatCLP(Math.abs(diff))}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              {renderedSplit.ordinary > 0 && (
                <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                  <td className="py-1 px-2" colSpan={4}>
                    Imputado a Nómina Gasto Común Ordinario (se prorratea en cuota del mes)
                  </td>
                  <td className="py-1 px-2 text-right whitespace-nowrap" colSpan={2}>
                    {formatCLP(renderedSplit.ordinary)}
                  </td>
                </tr>
              )}
              {renderedSplit.operational > 0 && (
                <tr className="bg-sky-50 text-sky-950 font-semibold border-b border-sky-200">
                  <td className="py-1 px-2" colSpan={4}>
                    Imputado a Fondo de Operaciones (registrado con respaldo · NO se cobra en Gasto Común)
                  </td>
                  <td className="py-1 px-2 text-right whitespace-nowrap" colSpan={2}>
                    {formatCLP(renderedSplit.operational)}
                  </td>
                </tr>
              )}
              {renderedSplit.reserve > 0 && (
                <tr className="bg-amber-50 text-amber-950 font-semibold border-b border-amber-200">
                  <td className="py-1 px-2" colSpan={4}>
                    Imputado a Fondo de Reserva Art. 14 (registrado con respaldo · NO se cobra en Gasto Común)
                  </td>
                  <td className="py-1 px-2 text-right whitespace-nowrap" colSpan={2}>
                    {formatCLP(renderedSplit.reserve)}
                  </td>
                </tr>
              )}
              {renderedSplit.historical > 0 && (
                <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                  <td className="py-1 px-2" colSpan={4}>
                    Conciliado con período anterior / reemplazo de cheque (sin nuevo cargo en el mes)
                  </td>
                  <td className="py-1 px-2 text-right whitespace-nowrap" colSpan={2}>
                    {formatCLP(renderedSplit.historical)}
                  </td>
                </tr>
              )}
              <tr className="bg-[#0f3d2e] text-white font-bold">
                <td className="py-2 px-2.5" colSpan={4}>
                  {`TOTAL REAL RENDIDO CON RESPALDO • ${numberToSpanishPesos(spent)}`}
                </td>
                <td className="py-2 px-2.5 text-right whitespace-nowrap text-[#e7cfad] text-[13px]" colSpan={2}>
                  {formatCLP(spent)}
                </td>
              </tr>
            </tfoot>
          </table>
        ) : (
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-[#0f3d2e] text-white">
              <tr>
                <th className="py-2 px-2.5 w-11">N.º</th>
                <th className="py-2 px-2.5">Concepto y destino de los fondos</th>
                <th className="py-2 px-2.5 w-40">Fondo previsto</th>
                <th className="py-2 px-2.5 text-right whitespace-nowrap">Monto (CLP)</th>
              </tr>
            </thead>
            <tbody>
              {(detail.items || []).map((row, i) => (
                <tr
                  key={row.id || i}
                  className={i % 2 === 1 ? 'bg-slate-50/70 border-b border-slate-200' : 'border-b border-slate-200'}
                >
                  <td className="py-1.5 px-2.5 font-bold text-slate-600">{String(i + 1).padStart(2, '0')}</td>
                  <td className="py-1.5 px-2.5 text-slate-900">{row.concept}</td>
                  <td className="py-1.5 px-2.5">
                    <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${fundBadgeClass(row.fundSource)}`}>
                      {fundSourceLabel(row.fundSource)}
                    </span>
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-semibold whitespace-nowrap text-slate-900">
                    {formatCLP(row.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              {(fundSplit.reserve > 0 || fundSplit.operational > 0) && (
                <>
                  {fundSplit.ordinary > 0 && (
                    <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                      <td className="py-1.5 px-2.5" colSpan={3}>
                        Subtotal previsto a Gasto Común Ordinario del mes
                      </td>
                      <td className="py-1.5 px-2.5 text-right whitespace-nowrap">{formatCLP(fundSplit.ordinary)}</td>
                    </tr>
                  )}
                  {fundSplit.operational > 0 && (
                    <tr className="bg-sky-50 text-sky-950 font-semibold border-b border-sky-200">
                      <td className="py-1.5 px-2.5" colSpan={3}>
                        Subtotal previsto a Fondo de Operaciones (sin cobro en Gasto Común)
                      </td>
                      <td className="py-1.5 px-2.5 text-right whitespace-nowrap">{formatCLP(fundSplit.operational)}</td>
                    </tr>
                  )}
                  {fundSplit.reserve > 0 && (
                    <tr className="bg-amber-50 text-amber-950 font-semibold border-b border-amber-200">
                      <td className="py-1.5 px-2.5" colSpan={3}>
                        Subtotal previsto a Fondo de Reserva Art. 14 (sin cobro en Gasto Común)
                      </td>
                      <td className="py-1.5 px-2.5 text-right whitespace-nowrap">{formatCLP(fundSplit.reserve)}</td>
                    </tr>
                  )}
                </>
              )}
              <tr className="bg-[#0f3d2e] text-white font-bold">
                <td className="py-2 px-2.5" colSpan={3}>
                  {`TOTAL SOLICITADO • ${numberToSpanishPesos(requested)}`}
                </td>
                <td className="py-2 px-2.5 text-right whitespace-nowrap text-[#e7cfad] text-[13px]">
                  {formatCLP(requested)}
                </td>
              </tr>
            </tfoot>
          </table>
        )}

        {/* Condiciones y Resolución del Comité */}
        {report ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs space-y-1">
            <p className="font-bold text-[#0f3d2e] text-[13px]">
              {r.settlement ? 'Estado de conciliación: Rendición cerrada y cuadrada' : 'Estado: Rendición y cuadratura en curso'}
            </p>
            <p>
              <strong>Entrega registrada:</strong> {r.delivery?.method} N.º {r.delivery?.reference} · {r.delivery?.bank} ·{' '}
              {formatDate(r.delivery?.date)} por <strong>{formatCLP(delivered)}</strong>.
            </p>
            <p>
              <strong>Resultado de cuadratura:</strong>{' '}
              {netBalance === 0
                ? 'Fondos 100% cuadrados sin saldo pendiente ($0 diferencia).'
                : netBalance > 0
                  ? `Saldo sobrante a favor de la comunidad: ${formatCLP(netBalance)}${
                      r.settlement?.returned > 0
                        ? ` (reintegrado: ${formatCLP(r.settlement.returned)}${r.settlement.returnRef ? ` · Op. ${r.settlement.returnRef}` : ''})`
                        : r.settlement?.balanceDisposition
                          ? ` (${r.settlement.balanceDisposition})`
                          : ''
                    }.`
                  : `Mayor gasto respaldado respecto al monto entregado: ${formatCLP(Math.abs(netBalance))}${
                      r.settlement?.reimbursed > 0
                        ? ` (reembolsado: ${formatCLP(r.settlement.reimbursed)}${r.settlement.reimburseRef ? ` · Op. ${r.settlement.reimburseRef}` : ''})`
                        : r.settlement?.balanceDisposition
                          ? ` (${r.settlement.balanceDisposition})`
                          : ' (a reembolsar o compensar)'
                    }.`}
            </p>
            {r.settlement?.statement && (
              <p>
                <strong>Constancia de cierre ({formatDate(r.settlement.date)}):</strong> {r.settlement.statement}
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
            Solicitante y conformidad del comité
          </div>
          <p className="text-[10.5px] text-slate-500 mt-0.5">
            Dos integrantes habilitados del Comité de Administración suscriben la presente{' '}
            {report ? 'rendición documentada y cuadratura de egresos' : 'solicitud de autorización de fondos'}.
          </p>
        </div>

        <FinanceSigningBlock
          company={company}
          roles={['Firma integrante del comité', 'Firma integrante del comité']}
          label={`${r.folio} · ${report ? 'Rendición y cuadratura de fondos' : 'Solicitud de autorización de egresos'}`}
        />
      </article>
    </div>
  );
}
