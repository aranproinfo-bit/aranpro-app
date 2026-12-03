import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { formatCLP, getMonthName } from '../../utils/formatters';
import { getCommunityInitials } from './IndividualExpenseBill';
import css from './communityAccounting.css?raw';

export function buildAllocationSheetMarkup({ community, totals, rows, company, unitType, historical }) {
  const period = community?.activePeriod || {};
  const expected = totals?.grandTotal || 0;
  const issued = rows?.reduce((sum, r) => sum + (r.currentCharge || 0), 0) ?? 0;
  const share = rows?.reduce((sum, r) => sum + Number(r.sharePercentage || 0), 0) ?? 0;
  const fields = ['currentCharge', 'extraCharge', 'previousDebt', 'repactedInstallment', 'creditBalance', 'paidAmount', 'pendingDebt', 'favorBalance'];
  const headings = ['Cuota del mes', 'Cargos extra', 'Deuda anterior¹', 'Cuota convenio', 'Crédito anterior', 'Abonos', 'Saldo a pagar', 'Saldo a favor'];
  const month = [getMonthName(period.month), period.year].filter(Boolean).join(' de ');
  const label = community?.billingSplitMode === 'equal' ? 'Partes iguales' : 'Prorrateo por alícuota';
  const adminName = historical
    ? 'Administración del período'
    : company?.adminName || company?.administratorName || 'Administración ARANPRO';
  const adminCredentials = [
    company?.adminRut && company.adminRut !== '14.882.140-K' ? `RUT ${company.adminRut}` : null,
    company?.rnacNumber ? `RNAC N° ${company.rnacNumber}` : null
  ].filter(Boolean).join(' · ') || 'ARANPRO Gestión Integral · Ley N° 21.442';

  const doc = (
    <html lang="es">
      <head>
        <meta charSet="utf-8" />
        {typeof window !== 'undefined' ? <base href={window.location.origin + '/'} /> : null}
        <title>{`Planilla de prorrateo · ${community?.name || 'Comunidad'} · ${month}`}</title>
        <style>{`${css}
          @page { size: letter landscape; margin: 5mm 0; }
          body { background: #ffffff; margin: 0; }
          .sheet { display: flex; flex-direction: column; width: 279.4mm; height: auto; min-height: 0; padding: 1mm 10mm 1mm; }
          .mast-header { grid-template-columns: 0.95fr 1.5fr 0.75fr; padding-bottom: 1.6mm; }
          .header-title h1 { font-size: 15.5pt; }
          .hero.hero-4 { grid-template-columns: 1.25fr 1fr 0.95fr 0.95fr; margin-top: 1.8mm; padding: 1.7mm 3.8mm; }
          .hero div:first-child strong { font-size: 16pt; }
          .hero strong { font-size: 11.2pt; }
          section { margin-top: 1.8mm; }
          h2 { font-size: 10.5pt; }
          .small { margin: 0.5mm 0 1mm; font-size: 7.5pt; }
          table small { display: inline; margin-left: 1.5mm; color: #50675e; font-size: 7.4pt; font-weight: 400; }
          table td, table th { font-size: 8.2pt; padding: 0.85mm 1.3mm; line-height: 1.18; }
          .twocol { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; break-inside: avoid; margin-top: 2mm; }
          .line { display: flex; justify-content: space-between; padding: 0.6mm 0; border-bottom: 1px solid #e1e7e3; font-size: 8.3pt; }
          .bank { background: #f5f7f5; border: 1px solid #d5dfd9; border-radius: 2mm; padding: 1.8mm 3mm; font-size: 8pt; }
          .bank h2 { margin-bottom: 0.6mm; font-size: 9.2pt; }
          .bank p { margin: 0; color: #365047; line-height: 1.28; }
          .alloc-signing { margin-top: 2.5mm; padding-top: 1.8mm; border-top: 1.5px solid #164535; display: grid; grid-template-columns: 1fr 1.35fr; gap: 8mm; align-items: start; break-inside: avoid; }
          .alloc-committee-box { text-align: center; font-size: 8pt; }
          .alloc-committee-line { height: 14mm; border-bottom: 1px solid #64786c; margin-bottom: 0.8mm; }
          .alloc-admin-box { display: flex; align-items: flex-end; justify-content: flex-end; gap: 3.5mm; }
          .alloc-seal { display: flex; align-items: center; gap: 2mm; font-size: 7.4pt; color: #19382e; padding-bottom: 1mm; }
          .alloc-seal img { width: 10.5mm; height: 10.5mm; object-fit: contain; }
          .alloc-sig { text-align: center; min-width: 46mm; }
          .alloc-sig-space { height: 14mm; display: flex; align-items: flex-end; justify-content: center; border-bottom: 1px solid #19382e; margin-bottom: 0.8mm; padding-bottom: 0.4mm; }
          .alloc-sig-space img { height: 12mm; max-height: 13.5mm; width: auto; max-width: 42mm; object-fit: contain; }
          .foot { margin-top: 1.8mm; padding-top: 1mm; border-top: 1px solid #d7dfd9; display: flex; justify-content: space-between; font-size: 7.3pt; color: #50675e; }
          thead { display: table-header-group; }
          tr { break-inside: avoid; }
        `}</style>
      </head>
      <body>
        <main className="sheet">
          {/* Cabecera Familia 3 idéntica a FinanceHeader */}
          <div className="mast-header">
            <div className="identity">
              {community?.documentLogo ? (
                <img className="symbol" src={community.documentLogo} alt="Logo comunidad" />
              ) : (
                <div className="symbol-badge">{getCommunityInitials(community?.name)}</div>
              )}
              <div>
                <span className="k">Comunidad</span>
                <b>{community?.name || 'Condominio'}</b>
                {community?.city ? <div className="small">{community.city}</div> : null}
              </div>
            </div>

            <div className="header-title">
              <h1>Planilla general de prorrateo</h1>
              <span className="period-pill">Período de cobro · {month}</span>
            </div>

            <div className="ap-wrap">
              <img
                className="ap"
                src="/brand/ARANPRO_logo_horizontal_transparente_trimmed.png"
                alt="ARANPRO Gestión Integral"
              />
            </div>
          </div>

          {/* Franja verde FinanceHero de 4 columnas */}
          <div className="hero hero-4">
            <div>
              <span className="k">Total a distribuir</span>
              <strong>{formatCLP(expected)}</strong>
            </div>
            <div>
              <span className="k">Cuotas registradas</span>
              <strong>{rows ? formatCLP(issued) : 'Sin detalle'}</strong>
            </div>
            <div>
              <span className="k">Diferencia de emisión</span>
              <strong>{rows ? formatCLP(issued - expected) : 'Sin detalle'}</strong>
            </div>
            <div>
              <span className="k">Modalidad y padrón</span>
              <strong>{rows ? `${rows.length} unid. · ${label}` : label}</strong>
            </div>
          </div>

          <section>
            <h2>Distribución y saldo por unidad</h2>
            {rows ? (
              <>
                <p className="small">{label} · {rows.length} unidades · Montos en pesos chilenos (Ley N° 21.442)</p>
                <table>
                  <thead>
                    <tr>
                      {['Unidad y titular', 'Alícuota', ...headings].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i}>
                        <td>
                          <b>{unitType} {r.number} {r.tower}</b>
                          <small>{r.owner}</small>
                        </td>
                        <td>{Number(r.sharePercentage || 0).toLocaleString('es-CL', { maximumFractionDigits: 6 })} %</td>
                        {fields.map((k) => (
                          <td key={k}>{r[k] ? formatCLP(r[k]) : '—'}</td>
                        ))}
                      </tr>
                    ))}
                    <tr className="sum">
                      <td>Total</td>
                      <td>{share.toLocaleString('es-CL', { maximumFractionDigits: 6 })} %</td>
                      {fields.map((k) => (
                        <td key={k}>{formatCLP(rows.reduce((sum, r) => sum + (r[k] || 0), 0))}</td>
                      ))}
                    </tr>
                  </tbody>
                </table>
                <p className="small">¹ Deuda anterior fuera de convenio. La cuota del convenio corresponde al importe exigible del período.</p>
              </>
            ) : (
              <p>Este cierre histórico conserva los totales generales. El detalle por unidad no quedó archivado.</p>
            )}
          </section>

          <section className="twocol">
            <div>
              <h2>Origen del monto distribuido</h2>
              {[
                ['Cobros ordinarios del mes', expected - (totals?.reserveFundAmount || 0)],
                ['Aporte al fondo de reserva', totals?.reserveFundAmount || 0],
                ['Total a prorratear', expected]
              ].map(([text, val]) => (
                <div className="line" key={text}>
                  <span>{text}</span>
                  <b>{formatCLP(val)}</b>
                </div>
              ))}
            </div>
            <div className="bank">
              <h2>Control de emisión</h2>
              <p>
                {rows
                  ? issued === expected
                    ? 'La suma de las cuotas coincide exactamente con el monto a distribuir.'
                    : 'La diferencia corresponde a las cuotas registradas menos el total a distribuir. Revise la distribución y el redondeo por unidad.'
                  : 'Resumen del período archivado.'}{' '}
                Los abonos y créditos se aplican individualmente a la cuenta de cada unidad.
              </p>
            </div>
          </section>

          <div className="alloc-signing">
            <div className="alloc-committee-box">
              <div className="alloc-committee-line" />
              <b>Visto Bueno Comité de Administración</b>
              <div className="small">{community?.name || 'Comunidad'} · Art. 17° y 20° Ley N° 21.442</div>
            </div>
            <div className="alloc-admin-box">
              <div className="alloc-seal">
                <img src="/brand/ARANPRO_sello_circular_integral_transparente.png" alt="Sello Oficial ARANPRO" />
                <div>
                  <b style={{ display: 'block', textTransform: 'uppercase', fontSize: '7.5pt' }}>Sello Oficial de Administración</b>
                  <span className="small" style={{ margin: 0 }}>Ley N° 21.442 de Copropiedad Inmobiliaria</span>
                </div>
              </div>
              <div className="alloc-sig">
                <div className="alloc-sig-space">
                  {!historical && company?.signatureDataUrl ? (
                    <img src={company.signatureDataUrl} alt="Firma del administrador" />
                  ) : null}
                </div>
                <b style={{ fontSize: '8.6pt', display: 'block' }}>{adminName}</b>
                <span className="small" style={{ margin: 0 }}>{adminCredentials}</span>
              </div>
            </div>
          </div>

          <footer className="foot">
            <span>{community?.name || 'Comunidad'}</span>
            <span>Planilla general de prorrateo · Ley N° 21.442 · ARANPRO Gestión Integral</span>
          </footer>
        </main>
      </body>
    </html>
  );

  return '<!doctype html>' + renderToStaticMarkup(doc);
}

export function printAllocationSheet(params) {
  const popup = window.open('', '_blank');
  if (!popup) {
    window.alert('Permite abrir la vista de impresión para esta aplicación.');
    return;
  }
  popup.opener = null;
  popup.document.open();
  popup.document.write(buildAllocationSheetMarkup(params));
  popup.document.close();
  Promise.all([...popup.document.images].map((i) => i.decode().catch(() => {}))).then(() => {
    if (!popup.closed) popup.print();
  });
}
