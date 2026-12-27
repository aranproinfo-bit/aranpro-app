import { ResidentInstallHint } from './ResidentInstallHint';
import AccountingSignature from './AccountingSignature';
import React, { useRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useCommunity } from '../../context/CommunityContext';
import { formatCLP as money, getMonthName } from '../../utils/formatters';
import { DOMAIN_CONFIG } from '../../config/domains';
import { paidToSupplier, periodCharges } from '../../utils/expenseBilling';
import { exportExpenseReportExcel, summarizeOwnFundConcept } from '../../utils/exportExpenseReportExcel';
import { PortalCode, getCommunityInitials } from './IndividualExpenseBill';
import stationery from './communityAccounting.css?raw';
import reportStyle from './expenseReport.css?raw';

const dateLabel = (value) =>
  value?.slice(0, 10).split('-').reverse().join('/') || 'Sin fecha';
const total = (list, pick) =>
  list.reduce((sum, item) => sum + (Number(pick(item)) || 0), 0);
const pension = (e) =>
  /previred|cotizaciones previsionales/i.test([e.provider, e.documentType].join(' '));

function Line({ label, value, strong, tone }) {
  return (
    <div className={'line ' + (strong ? 'net ' : '') + (tone ? `line-${tone}` : '')}>
      <span>{label}</span>
      <span>{money(value)}</span>
    </div>
  );
}

function save(content, type, name) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExpenseReportSheet({ community, companySettings, demo = false }) {
  const name = demo ? 'Comunidad Demostración ARANPRO' : community.name;
  const period = community.activePeriod || {};
  const label = [getMonthName(period.month), period.year].filter(Boolean).join(' de ');
  const cutoff =
    community.reportClosedAt ||
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago' }).format(new Date());
  const expenses = community.expenses || [];
  const ordinaryGroups = new Map();
  const reserveDirectItems = [];
  const operationalDirectItems = [];

  for (const expense of expenses) {
    const isDirectReserve =
      expense.fundSource === 'fondo_reserva' &&
      !expense.isFundRecovery &&
      !expense.reimburseFund;
    if (isDirectReserve) {
      reserveDirectItems.push(expense);
      continue;
    }
    const isDirectOperational =
      expense.fundSource === 'fondo_operaciones' &&
      !expense.isFundRecovery &&
      !expense.reimburseFund;
    if (isDirectOperational) {
      operationalDirectItems.push(expense);
      continue;
    }
    const category = expense.isFundRecovery
      ? 'Reposición Fondo de Reserva (Trabajos Mayores)'
      : expense.category?.trim() || 'Gastos operacionales generales';
    if (!ordinaryGroups.has(category)) ordinaryGroups.set(category, []);
    ordinaryGroups.get(category).push(expense);
  }

  const reserveDirectTotal = total(reserveDirectItems, (e) => e.amount);
  const operationalDirectTotal = total(operationalDirectItems, (e) => e.amount);
  const ordinarySpentTotal = total(
    [...ordinaryGroups.values()].flat(),
    (e) => e.amount
  );
  const isDenseReport = expenses.length >= 12;

  const charges = periodCharges(community);
  const chargesByExpense = new Map(charges.map((charge) => [charge.expense, charge]));
  const previous = charges.filter((charge) => charge.index > 1);
  const base = total(charges, (e) => e.amount);
  const reserveRate = community.reserveFundPercentage ?? 5;
  const contribution = Math.round((base * reserveRate) / 100);
  const spent = total(expenses, (e) => e.amount);
  const paid = total(expenses, (e) => paidToSupplier(e, cutoff));
  const url = DOMAIN_CONFIG.getResidentLoginUrl(demo ? '' : community.slug);
  const cleanUrlText = url.replace(/^https?:\/\//, '').split('?')[0];
  const isPreviousAdminOrigin =
    period.originType === 'previous_admin' ||
    (expenses.length > 0 && expenses.every((e) => e.administrationType === 'previous'));
  const prevAdminName =
    period.closedByAdminName ||
    expenses[0]?.administrationName ||
    'la Administración Anterior';

  function state(e) {
    const payment = paidToSupplier(e, cutoff);
    if (e.status === 'pagado' && pension(e) && !(e.pensionProofVerified && e.receiptUrl))
      return 'Pago por verificar';
    return payment && payment >= Number(e.amount)
      ? 'Pagado'
      : payment
      ? 'Pago parcial'
      : 'Por pagar';
  }

  const proof = (e) =>
    e.receiptUrl ? 'Adjunto' : e.hasReceipt ? 'Registrado' : 'Sin adjunto';

  return (
    <main className={'sheet report' + (isDenseReport ? ' report-dense' : '')}>
      <div className="mast-header">
        <div className="identity">
          {!demo && community.documentLogo ? (
            <img className="symbol" src={community.documentLogo} alt="Logo de la comunidad" />
          ) : (
            <div className="symbol-badge">{getCommunityInitials(name)}</div>
          )}
          <div>
            <span className="k">Comunidad</span>
            <b>{name}</b>
            <div className="small">{!demo && community.city}</div>
          </div>
        </div>

        <div className="header-title">
          <h1>Rendición general de gastos</h1>
          <span className="period-pill">
            Período · {label || 'Sin informar'} · Corte al {dateLabel(cutoff)}
          </span>
        </div>

        <div className="ap-wrap">
          <img
            className="ap"
            src="/brand/ARANPRO_logo_horizontal_transparente_trimmed.png"
            alt="ARANPRO Gestión Integral"
          />
        </div>
      </div>

      <div className="hero hero-4">
        <div>
          <span className="k">Gastos del período</span>
          <strong>{money(spent)}</strong>
        </div>
        <div>
          <span className="k">Pagos registrados</span>
          <strong>{money(paid)}</strong>
        </div>
        <div>
          <span className="k">Pendiente de pago</span>
          <strong>{money(spent - paid)}</strong>
        </div>
        <div>
          <span className="k">Total a prorratear</span>
          <strong>{money(base + contribution)}</strong>
        </div>
      </div>

      {isPreviousAdminOrigin && (
        <div className="handover-origin-notice">
          <b>Constancia de Origen de los Gastos (Art. 21° Ley N° 21.442):</b> Los gastos del
          período <b>{label}</b> detallados en esta rendición fueron determinados y cerrados por{' '}
          <b>{prevAdminName}</b>.{' '}
          {period.handoverNote ||
            'Información transcrita desde la carpeta de traspaso; recaudación gestionada por ARANPRO.'}
        </div>
      )}

      <section>
        <div className="row cap">
          <h2>Facturas, boletas y comprobantes por categoría</h2>
          <span className="small">Estado de los pagos al {dateLabel(cutoff)}</span>
        </div>

        {expenses.length === 0 ? (
          <p>Sin gastos registrados en este período.</p>
        ) : (
          <>
            {ordinaryGroups.size > 0 && (
              <table className="detail">
                <thead>
                  <tr>
                    {[
                      'Fecha',
                      'Proveedor y documento',
                      'Concepto / destino',
                      'Pago al proveedor',
                      'Cobro del mes',
                      'Importe'
                    ].map((text) => (
                      <th key={text}>{text}</th>
                    ))}
                  </tr>
                </thead>
                {[...ordinaryGroups].map(([category, items]) => (
                  <tbody key={category}>
                    <tr className="category">
                      <td colSpan="4">
                        {category} · {items.length} {items.length === 1 ? 'documento' : 'documentos'}
                      </td>
                      <td colSpan="2">Subtotal {money(total(items, (e) => e.amount))}</td>
                    </tr>
                    {items.map((e, i) => {
                      const charge = chargesByExpense.get(e);
                      const amountPaid = paidToSupplier(e, cutoff);
                      const status = state(e);
                      return (
                        <tr key={e.id || i}>
                          <td>{dateLabel(e.date)}</td>
                          <td>
                            <b>{e.provider || 'Sin proveedor'}</b>
                            {e.providerRut ? ` · ${e.providerRut}` : ''}
                            <small>
                              {[e.documentType, e.documentNumber, proof(e)].filter(Boolean).join(' · ')}
                            </small>
                          </td>
                          <td>{e.description}</td>
                          <td>
                            <b className={'status ' + (status === 'Pagado' ? 'settled' : 'pending')}>
                              {status}
                            </b>
                            {status === 'Pago parcial' && (
                              <small>
                                Abono {money(amountPaid)} · Saldo {money(e.amount - amountPaid)}
                              </small>
                            )}
                            {status === 'Pagado' && e.paymentDate && (
                              <small>{dateLabel(e.paymentDate)}</small>
                            )}
                          </td>
                          <td>
                            {!charge ? (
                              'Sin cobro GC'
                            ) : charge.count > 1 ? (
                              <>
                                {'Cuota 1 de ' + charge.count}
                                <small>{money(charge.amount)}</small>
                              </>
                            ) : (
                              'Cobro único'
                            )}
                          </td>
                          <td>{money(e.amount)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                ))}
              </table>
            )}

            {operationalDirectItems.length > 0 && (
              <div className="own-fund-box ops-fund-box">
                <div className="own-fund-head">
                  <span>
                    <b>Fondo de Operaciones</b> · Gastos propios informados (NO se cobran en Gasto Común ni Reserva)
                  </span>
                  <b>Subtotal {money(operationalDirectTotal)}</b>
                </div>
                <table className="own-fund-table">
                  <tbody>
                    {operationalDirectItems.map((e, idx) => (
                      <tr key={e.id || idx}>
                        <td className="of-date">{dateLabel(e.date)}</td>
                        <td className="of-concept">{summarizeOwnFundConcept(e.description, 72)}</td>
                        <td className="of-ref">
                          Doc. {e.documentNumber || 'S/N'} · {state(e)}
                        </td>
                        <td className="of-tag">Sin cobro GC</td>
                        <td className="of-amt">{money(e.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {reserveDirectItems.length > 0 && (
              <div className="own-fund-box res-fund-box">
                <div className="own-fund-head">
                  <span>
                    <b>Fondo de Reserva</b> · Gastos cubiertos directo por Reserva (sin cobro en Gasto Común)
                  </span>
                  <b>Subtotal {money(reserveDirectTotal)}</b>
                </div>
                <table className="own-fund-table">
                  <tbody>
                    {reserveDirectItems.map((e, idx) => (
                      <tr key={e.id || idx}>
                        <td className="of-date">{dateLabel(e.date)}</td>
                        <td className="of-concept">{summarizeOwnFundConcept(e.description, 72)}</td>
                        <td className="of-ref">
                          Doc. {e.documentNumber || 'S/N'} · {state(e)}
                        </td>
                        <td className="of-tag">Fondo Reserva</td>
                        <td className="of-amt">{money(e.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>

      {previous.length > 0 && (
        <section>
          <h2>Cuotas de gastos y reposición de fondos de períodos anteriores</h2>
          {previous.map(({ expense, index, count, amount }) => (
            <Line
              key={expense.id}
              label={[
                expense.provider,
                expense.recoveryProjectName || expense.documentNumber,
                (expense.isFundRecovery ? 'Reposición Fondo · Cuota ' : 'Cuota ') +
                  index +
                  ' de ' +
                  count
              ]
                .filter(Boolean)
                .join(' · ')}
              value={amount}
            />
          ))}
        </section>
      )}

      <section className="twocol">
        <div>
          <h2 className="cap">¿En qué se gastó?</h2>
          {[...ordinaryGroups].map(([group, items]) => (
            <Line key={group} label={group} value={total(items, (e) => e.amount)} />
          ))}
          {(operationalDirectTotal > 0 || reserveDirectTotal > 0) && (
            <Line label="Subtotal gastos comunes del mes" value={ordinarySpentTotal} />
          )}
          {operationalDirectTotal > 0 && (
            <Line
              tone="ops"
              label="Fondo de Operaciones (informativo · sin cobro GC)"
              value={operationalDirectTotal}
            />
          )}
          {reserveDirectTotal > 0 && (
            <Line
              tone="res"
              label="Fondo de Reserva (cargo directo · sin cobro GC)"
              value={reserveDirectTotal}
            />
          )}
          <Line strong label="Total del período" value={spent} />
        </div>

        <div className="bank">
          <h2>¿Qué se distribuye entre las unidades?</h2>
          {(reserveDirectTotal > 0 || operationalDirectTotal > 0) && (
            <>
              <Line label="Total egresos informados del período" value={spent} />
              {operationalDirectTotal > 0 && (
                <div className="line">
                  <span>Asumidos por Fondo de Operaciones (no se cobran)</span>
                  <span>- {money(operationalDirectTotal)}</span>
                </div>
              )}
              {reserveDirectTotal > 0 && (
                <div className="line">
                  <span>Asumidos por Fondo de Reserva (no se cobran)</span>
                  <span>- {money(reserveDirectTotal)}</span>
                </div>
              )}
            </>
          )}
          <Line label="Cobros ordinarios del mes" value={base} />
          <Line label={'Aporte al fondo de reserva · ' + reserveRate + ' %'} value={contribution} />
          <Line strong label="Total a prorratear" value={base + contribution} />
          <p>
            {reserveDirectTotal > 0 || operationalDirectTotal > 0
              ? `Los egresos cubiertos con Fondo de Operaciones o Fondo de Reserva (${money(reserveDirectTotal + operationalDirectTotal)}) quedan respaldados para transparencia comunitaria y NO se recargan en la cuota mensual de gasto común.`
              : 'Se incluye la cuota que corresponde al mes. Los gastos financiados con fondos propios de la comunidad se detallan por separado.'}
          </p>
        </div>
      </section>

      <div className="closing-band">
        <div className="payment-guide-box">
          <PortalCode url={url} label="Consultar respaldos en portal" sizePx={56} />
          <div>
            <h2>Consulta los respaldos del período</h2>
            <p style={{ marginTop: 0, fontSize: '8pt', lineHeight: 1.28, color: '#19382e' }}>
              Escanea el QR o ingresa a{' '}
              <a href={url} target="_blank" rel="noreferrer">
                {cleanUrlText}
              </a>{' '}
              para revisar los gastos y sus comprobantes adjuntos. Para solicitar copia, indica
              período, proveedor y número de documento.
            </p>
            <ResidentInstallHint />
          </div>
        </div>

        <AccountingSignature company={companySettings} compact={true} />
      </div>

      <div className="foot">
        <span>{name}</span>
        <span>Rendición general de gastos · {label} · Página 1 de 1</span>
      </div>
    </main>
  );
}

export const ExpenseReportModal = ({ isOpen, onClose, community }) => {
  const { companySettings } = useCommunity();
  const frame = useRef(null);
  if (!isOpen || !community) return null;

  const demo = community.isDemo || window.location.search.includes('demo');
  const name = demo ? 'Comunidad Demostración ARANPRO' : community.name;
  const period = community.activePeriod || {};
  const label = [getMonthName(period.month), period.year].filter(Boolean).join(' de ');
  const cutoff =
    community.reportClosedAt ||
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago' }).format(new Date());
  const expenses = community.expenses || [];
  const charges = periodCharges(community);
  const chargesByExpense = new Map(charges.map((charge) => [charge.expense, charge]));
  const previous = charges.filter((charge) => charge.index > 1);
  const filename = ['Rendicion_Gastos', name, period.year, period.month]
    .filter(Boolean)
    .join('_')
    .replace(/[^\p{L}\d_-]/gu, '_');

  const proof = (e) =>
    e.receiptUrl ? 'Adjunto' : e.hasReceipt ? 'Registrado' : 'Sin adjunto';

  function state(e) {
    const payment = paidToSupplier(e, cutoff);
    if (e.status === 'pagado' && pension(e) && !(e.pensionProofVerified && e.receiptUrl))
      return 'Pago por verificar';
    return payment && payment >= Number(e.amount)
      ? 'Pagado'
      : payment
      ? 'Pago parcial'
      : 'Por pagar';
  }

  const documentMarkup = (
    <html lang="es">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <base href={window.location.origin + '/'} />
        <title>{filename}</title>
        <style>{stationery + reportStyle}</style>
      </head>
      <body>
        <ExpenseReportSheet
          community={community}
          companySettings={companySettings}
          demo={demo}
        />
      </body>
    </html>
  );

  const html = '<!doctype html>' + renderToStaticMarkup(documentMarkup);

  function csv() {
    const headers = [
      'Fecha',
      'Categoría',
      'Proveedor',
      'RUT proveedor',
      'Tipo documento',
      'Folio',
      'Concepto',
      'Estado',
      'Monto documento',
      'Abono registrado',
      'Fecha pago',
      'Referencia',
      'Método',
      'Respaldo',
      'Origen',
      'Administración responsable',
      'Visado comité',
      'Recurrente',
      'Cuota',
      'Cobro del período'
    ];
    const records = [...expenses, ...previous.map((item) => item.expense)].map((e) => {
      const charge = chargesByExpense.get(e);
      const carry = charge?.index > 1;
      return [
        e.date,
        e.category,
        e.provider,
        e.providerRut,
        e.documentType,
        e.documentNumber,
        e.description,
        carry ? 'Cuota anterior' : state(e),
        carry ? '' : e.amount,
        carry ? '' : paidToSupplier(e, cutoff),
        e.paymentDate,
        e.paymentReference,
        e.paymentMethod,
        proof(e),
        e.fundSource,
        e.administrationName || (period.originType === 'previous_admin' ? period.closedByAdminName : 'ARANPRO'),
        e.approvedByCommittee ? 'Sí' : 'No',
        e.isRecurring ? 'Sí' : 'No',
        charge ? charge.index + '/' + charge.count : '',
        charge?.amount ?? 0
      ];
    });
    save(
      '\uFEFF' +
        [headers, ...records]
          .map((row) =>
            row.map((value) => '"' + String(value ?? '').replaceAll('"', '""') + '"').join(',')
          )
          .join('\r\n'),
      'text/csv;charset=utf-8',
      filename + '.csv'
    );
  }

  async function print() {
    const doc = frame.current.contentDocument;
    await Promise.all([...doc.images].map((i) => i.decode().catch(() => {})));
    frame.current.contentWindow.print();
  }

  return (
    <div
      role="dialog"
      aria-label="Rendición general"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-2"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white">
        <div className="flex flex-wrap items-center gap-3 bg-[#103f32] p-3 text-white text-sm">
          <strong className="mr-auto">Rendición general · {label}</strong>
          <button
            onClick={() => exportExpenseReportExcel(community, companySettings)}
            className="px-3 py-1 rounded-lg bg-[#D4B895] text-[#0F3D2E] font-bold text-xs hover:bg-[#e2c9a9] cursor-pointer"
          >
            Excel (1 Hoja)
          </button>
          <button onClick={csv} className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs cursor-pointer">
            CSV
          </button>
          <button
            onClick={() => save(html, 'text/html;charset=utf-8', filename + '.html')}
            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs cursor-pointer"
          >
            HTML
          </button>
          <button
            onClick={print}
            className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-bold text-xs cursor-pointer"
          >
            Imprimir / Guardar PDF (1 Hoja)
          </button>
          <button onClick={onClose} className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs cursor-pointer">
            Cerrar
          </button>
        </div>
        <iframe
          title="Rendición general de gastos comunes"
          className="w-full flex-1 border-0"
          ref={frame}
          srcDoc={html}
        />
      </div>
    </div>
  );
};
