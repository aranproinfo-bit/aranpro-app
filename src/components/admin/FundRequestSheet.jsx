import React from 'react';
import { FinanceHeader, FinanceHero, FinanceSigningBlock } from '../common/FinanceStationery';
import { formatCLP } from '../../utils/formatters';

export const requestedTotal = r => r.detail.items.reduce((sum, item) => sum + Number(item.amount), 0);
export const renderedTotal = r => r.expenses.reduce((sum, item) => sum + Number(item.amount), 0);

export function FundRequestSheet({ community, company, request: r, report = false }) {
  const requested = requestedTotal(r);
  const spent = renderedTotal(r);
  const delivered = Number(r.delivery?.amount || 0);
  const date = value => value?.split('-').reverse().join('/');
  return <div id="fund-document"><article className="fund-sheet bg-white text-sm text-slate-800 p-5 space-y-4">
    <FinanceHeader community={community} title={report ? 'Rendición de fondos' : 'Solicitud de fondos'} reference={r.folio}/>
    <div><strong>{community.name}</strong> · {date(r.detail.date)}{community.rut && ' · RUT ' + community.rut}
      <div>{[community.address, community.bankInfo?.bank, community.bankInfo?.accountNumber && 'Cuenta ' + community.bankInfo.accountNumber].filter(Boolean).join(' · ')}</div></div>
    <FinanceHero items={report ? [['Entregado',formatCLP(delivered)],['Rendido con respaldo',formatCLP(spent)],['Devuelto',formatCLP(r.settlement?.returned || 0)]] :
      [['Total solicitado',formatCLP(requested)],['Responsable de rendir',r.detail.responsible],['Fecha de solicitud',date(r.detail.date)]]}/>
    <p>{report ? 'Se presenta al comité el detalle de los gastos respaldados con cargo a los fondos entregados.' :
      'Se solicita al Comité de Administración autorizar la disposición de fondos para los conceptos que se indican a continuación.'}</p>
    <p><strong>Finalidad del fondo</strong><br/>{r.detail.purpose}</p>
    <table className="w-full border-collapse text-left"><thead className="bg-emerald-950 text-white"><tr><th className="p-2 w-12">N.º</th><th className="p-2">Concepto y destino de los fondos</th>{report && <th className="p-2">Fecha · Proveedor · Documento</th>}<th className="p-2 text-right">Monto (CLP)</th></tr></thead>
      <tbody>{(report ? r.expenses : r.detail.items).map((row,i)=><tr key={row.id || i} className="border-b border-slate-200"><td className="p-2 font-semibold text-slate-600">{String(i+1).padStart(2,'0')}</td><td className="p-2">{row.concept}</td>{report && <td className="p-2">{date(row.date)} · {row.provider} · {row.documentNumber}</td>}<td className="p-2 text-right whitespace-nowrap">{formatCLP(row.amount)}</td></tr>)}</tbody>
      <tfoot><tr className="bg-emerald-950 text-white font-bold"><td className="p-2" colSpan={report ? 3 : 2}>{report ? 'TOTAL RENDIDO CON RESPALDO' : 'TOTAL SOLICITADO'}</td><td className="p-2 text-right whitespace-nowrap">{formatCLP(report ? spent : requested)}</td></tr></tfoot></table>
    {report ? <div className="rounded-lg bg-emerald-50 p-3"><b>{r.settlement ? 'Rendición cerrada' : 'Rendición en curso'}</b>
      <p>{r.delivery?.method} {r.delivery?.reference} · {r.delivery?.bank} · {date(r.delivery?.date)}</p>
      <p>Saldo pendiente de justificar o devolver: {formatCLP(delivered-spent-(r.settlement?.returned||0))}</p>
      {r.settlement && <p>Cierre {date(r.settlement.date)} · Cartola {r.settlement.statement}{r.settlement.returnRef && ' · Devolución ' + r.settlement.returnRef}</p>}
    </div> : <div className="rounded-lg bg-emerald-50 p-3 space-y-2"><b>Autorización del comité</b>
      <p>La persona responsable rendirá los gastos mediante facturas, boletas o recibos de entrega y restituirá el saldo sin utilizar.</p>
      {r.decision ? <p>Resolución {r.decision.outcome} · {date(r.decision.date)} · {formatCLP(r.decision.amount)} · {r.decision.members}<br/>{r.decision.note}</p>
        : <><p>☐ Aprobada　 ☐ Aprobada con modificaciones　 ☐ Rechazada</p><p>Monto autorizado ______________　 Fecha ______________　 Cheque N.º ______________</p><p>Observaciones ____________________________________________________</p></>}
    </div>}
    <FinanceSigningBlock company={company} roles={['Integrante del comité 1','Integrante del comité 2']} label={r.folio + ' · ' + (report?'Rendición de fondos':'Solicitud de fondos')}/>
  </article></div>;
}
