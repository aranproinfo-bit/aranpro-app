import { formatCLP as money, getMonthName } from './formatters';
import { paidToSupplier, periodCharges } from './expenseBilling';

const esc = (val) =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const dateLabel = (value) =>
  value?.slice(0, 10).split('-').reverse().join('/') || 'Sin fecha';

/**
 * Resume una glosa larga a una sola frase corta para filas compactas informativas.
 */
export function summarizeOwnFundConcept(description, maxLen = 68) {
  const raw = String(description || 'Gasto operacional').replace(/\s+/g, ' ').trim();
  const firstSentence = raw.split(/\.\s+/)[0].replace(/\.$/, '').trim();
  const base = firstSentence.length >= 16 ? firstSentence : raw;
  if (base.length <= maxLen) return base;
  return `${base.slice(0, maxLen - 1).trimEnd()}…`;
}

/**
 * Exporta la Rendición General de Gastos en formato Excel (.xls con ajuste automático
 * a 1 sola hoja de impresión vertical y bloque compacto diferenciado para Fondo de Operaciones).
 */
export function exportExpenseReportExcel(community, companySettings = {}) {
  if (!community) return;

  const period = community.activePeriod || {};
  const periodLabel = [getMonthName(period.month), period.year].filter(Boolean).join(' de ') || 'Período actual';
  const cutoff =
    community.reportClosedAt ||
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago' }).format(new Date());
  const expenses = community.expenses || [];

  const ordinaryGroups = new Map();
  const operationalDirectItems = [];
  const reserveDirectItems = [];

  for (const e of expenses) {
    if (e.fundSource === 'fondo_operaciones' && !e.isFundRecovery && !e.reimburseFund) {
      operationalDirectItems.push(e);
      continue;
    }
    if (e.fundSource === 'fondo_reserva' && !e.isFundRecovery && !e.reimburseFund) {
      reserveDirectItems.push(e);
      continue;
    }
    const cat = e.isFundRecovery
      ? 'Reposición Fondo de Reserva (Trabajos Mayores)'
      : e.category?.trim() || 'Gastos operacionales generales';
    if (!ordinaryGroups.has(cat)) ordinaryGroups.set(cat, []);
    ordinaryGroups.get(cat).push(e);
  }

  const sumAmt = (list) => list.reduce((s, item) => s + (Number(item.amount) || 0), 0);
  const charges = periodCharges(community);
  const base = charges.reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const reserveRate = community.reserveFundPercentage ?? 5;
  const contribution = Math.round((base * reserveRate) / 100);
  const spent = sumAmt(expenses);
  const paid = expenses.reduce((s, e) => s + (Number(paidToSupplier(e, cutoff)) || 0), 0);
  const operationalTotal = sumAmt(operationalDirectItems);
  const reserveDirectTotal = sumAmt(reserveDirectItems);

  const statusText = (e) => {
    const p = paidToSupplier(e, cutoff);
    return p && p >= Number(e.amount) ? 'Pagado' : p ? 'Parcial' : 'Por pagar';
  };

  let ordinaryRowsHtml = '';
  for (const [cat, items] of ordinaryGroups.entries()) {
    const catTotal = sumAmt(items);
    ordinaryRowsHtml += `
      <tr>
        <td colspan="4" style="background:#E6EEE8;color:#103F32;font-weight:700;border-top:1px solid #B5C7BC;border-bottom:1px solid #B5C7BC;padding:4px 6px;font-size:8.5pt;">
          ${esc(cat)} · ${items.length} ${items.length === 1 ? 'documento' : 'documentos'}
        </td>
        <td colspan="2" align="right" style="background:#E6EEE8;color:#103F32;font-weight:700;border-top:1px solid #B5C7BC;border-bottom:1px solid #B5C7BC;padding:4px 6px;font-size:8.5pt;">
          Subtotal ${esc(money(catTotal))}
        </td>
      </tr>
    `;
    for (const e of items) {
      const st = statusText(e);
      const stBg = st === 'Pagado' ? '#E4F3E8' : '#FFF0C7';
      const stColor = st === 'Pagado' ? '#17533B' : '#704D13';
      ordinaryRowsHtml += `
        <tr>
          <td style="padding:3px 5px;border-bottom:1px solid #E2E8F0;font-size:8pt;white-space:nowrap;">${esc(dateLabel(e.date))}</td>
          <td style="padding:3px 5px;border-bottom:1px solid #E2E8F0;font-size:8pt;">
            <b>${esc(e.provider || 'Sin proveedor')}</b>${e.providerRut ? ` · ${esc(e.providerRut)}` : ''}
            <br/><span style="color:#52665B;font-size:7.5pt;">${esc([e.documentType, e.documentNumber, e.receiptUrl ? 'Adjunto' : 'Sin adjunto'].filter(Boolean).join(' · '))}</span>
          </td>
          <td style="padding:3px 5px;border-bottom:1px solid #E2E8F0;font-size:8pt;">${esc(e.description || '')}</td>
          <td align="center" style="padding:3px 5px;border-bottom:1px solid #E2E8F0;font-size:7.5pt;background:${stBg};color:${stColor};font-weight:700;">${esc(st)}</td>
          <td align="center" style="padding:3px 5px;border-bottom:1px solid #E2E8F0;font-size:7.5pt;color:#174232;">Cobro GC</td>
          <td align="right" style="padding:3px 5px;border-bottom:1px solid #E2E8F0;font-size:8.5pt;font-weight:700;white-space:nowrap;">${esc(money(e.amount))}</td>
        </tr>
      `;
    }
  }

  let operationalHtml = '';
  if (operationalDirectItems.length > 0) {
    operationalHtml += `
      <tr><td colspan="6" style="height:6px;"></td></tr>
      <tr>
        <td colspan="4" style="background:#DBEAFE;color:#0C4A6E;font-weight:700;border-top:1.5px solid #0284C7;border-bottom:1px solid #93C5FD;padding:3px 6px;font-size:8pt;">
          FONDO DE OPERACIONES · INFORMATIVO (NO SE COBRA EN GASTO COMÚN NI RESERVA) · ${operationalDirectItems.length} ${operationalDirectItems.length === 1 ? 'ítem' : 'ítems'}
        </td>
        <td colspan="2" align="right" style="background:#DBEAFE;color:#0C4A6E;font-weight:700;border-top:1.5px solid #0284C7;border-bottom:1px solid #93C5FD;padding:3px 6px;font-size:8pt;">
          Subtotal ${esc(money(operationalTotal))}
        </td>
      </tr>
    `;
    for (const e of operationalDirectItems) {
      operationalHtml += `
        <tr style="background:#F0F7FF;">
          <td style="padding:2px 5px;border-bottom:1px solid #BFDBFE;font-size:7.5pt;color:#0C4A6E;white-space:nowrap;">${esc(dateLabel(e.date))}</td>
          <td colspan="2" style="padding:2px 5px;border-bottom:1px solid #BFDBFE;font-size:7.5pt;color:#0F172A;">
            ${esc(summarizeOwnFundConcept(e.description, 75))}
          </td>
          <td align="center" style="padding:2px 5px;border-bottom:1px solid #BFDBFE;font-size:7pt;color:#0369A1;">
            Doc. ${esc(e.documentNumber || 'S/N')} · ${esc(statusText(e))}
          </td>
          <td align="center" style="padding:2px 5px;border-bottom:1px solid #BFDBFE;font-size:7pt;font-weight:700;color:#0369A1;">
            Sin cobro GC
          </td>
          <td align="right" style="padding:2px 5px;border-bottom:1px solid #BFDBFE;font-size:7.5pt;font-weight:700;color:#0C4A6E;white-space:nowrap;">
            ${esc(money(e.amount))}
          </td>
        </tr>
      `;
    }
  }

  let reserveDirectHtml = '';
  if (reserveDirectItems.length > 0) {
    reserveDirectHtml += `
      <tr><td colspan="6" style="height:6px;"></td></tr>
      <tr>
        <td colspan="4" style="background:#FEF3C7;color:#78350F;font-weight:700;border-top:1.5px solid #D97706;border-bottom:1px solid #FCD34D;padding:3px 6px;font-size:8pt;">
          FONDO DE RESERVA · CARGO DIRECTO SIN COBRO EN GASTO COMÚN · ${reserveDirectItems.length} ${reserveDirectItems.length === 1 ? 'ítem' : 'ítems'}
        </td>
        <td colspan="2" align="right" style="background:#FEF3C7;color:#78350F;font-weight:700;border-top:1.5px solid #D97706;border-bottom:1px solid #FCD34D;padding:3px 6px;font-size:8pt;">
          Subtotal ${esc(money(reserveDirectTotal))}
        </td>
      </tr>
    `;
    for (const e of reserveDirectItems) {
      reserveDirectHtml += `
        <tr style="background:#FFFBEB;">
          <td style="padding:2px 5px;border-bottom:1px solid #FDE68A;font-size:7.5pt;color:#78350F;white-space:nowrap;">${esc(dateLabel(e.date))}</td>
          <td colspan="2" style="padding:2px 5px;border-bottom:1px solid #FDE68A;font-size:7.5pt;color:#0F172A;">
            ${esc(summarizeOwnFundConcept(e.description, 75))}
          </td>
          <td align="center" style="padding:2px 5px;border-bottom:1px solid #FDE68A;font-size:7pt;color:#92400E;">
            Doc. ${esc(e.documentNumber || 'S/N')} · ${esc(statusText(e))}
          </td>
          <td align="center" style="padding:2px 5px;border-bottom:1px solid #FDE68A;font-size:7pt;font-weight:700;color:#92400E;">
            Sin cobro GC
          </td>
          <td align="right" style="padding:2px 5px;border-bottom:1px solid #FDE68A;font-size:7.5pt;font-weight:700;color:#78350F;white-space:nowrap;">
            ${esc(money(e.amount))}
          </td>
        </tr>
      `;
    }
  }

  const adminName = companySettings?.adminName || companySettings?.administratorName || 'ARANPRO Gestión Integral';

  const workbookHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:x="urn:schemas-microsoft-com:office:excel"
xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<!--[if gte mso 9]><xml>
<x:ExcelWorkbook>
  <x:ExcelWorksheets>
    <x:ExcelWorksheet>
      <x:Name>Rendicion ${esc(periodLabel).slice(0, 20)}</x:Name>
      <x:WorksheetOptions>
        <x:FitToPage/>
        <x:Print>
          <x:ValidPrinterInfo/>
          <x:PaperSizeIndex>1</x:PaperSizeIndex>
          <x:FitWidth>1</x:FitWidth>
          <x:FitHeight>1</x:FitHeight>
          <x:HorizontalResolution>600</x:HorizontalResolution>
          <x:VerticalResolution>600</x:VerticalResolution>
        </x:Print>
        <x:PageBreakZoom>100</x:PageBreakZoom>
      </x:WorksheetOptions>
    </x:ExcelWorksheet>
  </x:ExcelWorksheets>
</x:ExcelWorkbook>
</xml><![endif]-->
<style>
  @page {
    size: letter portrait;
    margin: 0.32in 0.32in 0.32in 0.32in;
    mso-header-margin: 0.15in;
    mso-footer-margin: 0.15in;
    mso-page-orientation: portrait;
  }
  body { font-family: "Segoe UI", Calibri, Arial, sans-serif; color: #1A302A; }
  table { border-collapse: collapse; width: 100%; }
</style>
</head>
<body>
  <table>
    <colgroup>
      <col width="82" />
      <col width="195" />
      <col width="235" />
      <col width="92" />
      <col width="86" />
      <col width="96" />
    </colgroup>
    <tr>
      <td colspan="4" style="font-size:13pt;font-weight:900;color:#103F32;padding:4px 6px;border-bottom:2px solid #103F32;">
        RENDICIÓN GENERAL DE GASTOS · ${esc(community.name || 'Comunidad')}
      </td>
      <td colspan="2" align="right" style="font-size:8.5pt;font-weight:700;color:#7C5B2F;padding:4px 6px;border-bottom:2px solid #103F32;">
        Período: ${esc(periodLabel)} · Corte ${esc(dateLabel(cutoff))}
      </td>
    </tr>
    <tr>
      <td colspan="2" style="background:#103F32;color:#FFFFFF;padding:6px 8px;">
        <span style="font-size:7pt;color:#E2DFCD;">GASTOS DEL PERÍODO</span><br/>
        <b style="font-size:12pt;">${esc(money(spent))}</b>
      </td>
      <td style="background:#103F32;color:#FFFFFF;padding:6px 8px;">
        <span style="font-size:7pt;color:#E2DFCD;">PAGOS REGISTRADOS</span><br/>
        <b style="font-size:11pt;">${esc(money(paid))}</b>
      </td>
      <td style="background:#103F32;color:#FFFFFF;padding:6px 8px;">
        <span style="font-size:7pt;color:#E2DFCD;">PENDIENTE DE PAGO</span><br/>
        <b style="font-size:11pt;">${esc(money(spent - paid))}</b>
      </td>
      <td colspan="2" align="right" style="background:#103F32;color:#CEAA78;padding:6px 8px;">
        <span style="font-size:7pt;color:#E2DFCD;">TOTAL A PRORRATEAR (GC + RESERVA)</span><br/>
        <b style="font-size:12pt;">${esc(money(base + contribution))}</b>
      </td>
    </tr>
    <tr><td colspan="6" style="height:6px;"></td></tr>
    <tr>
      <th align="left" style="background:#F5F4EF;color:#103F32;font-size:8pt;padding:4px 5px;border-bottom:1.5px solid #496859;">Fecha</th>
      <th align="left" style="background:#F5F4EF;color:#103F32;font-size:8pt;padding:4px 5px;border-bottom:1.5px solid #496859;">Proveedor y documento</th>
      <th align="left" style="background:#F5F4EF;color:#103F32;font-size:8pt;padding:4px 5px;border-bottom:1.5px solid #496859;">Concepto / destino</th>
      <th align="center" style="background:#F5F4EF;color:#103F32;font-size:8pt;padding:4px 5px;border-bottom:1.5px solid #496859;">Estado</th>
      <th align="center" style="background:#F5F4EF;color:#103F32;font-size:8pt;padding:4px 5px;border-bottom:1.5px solid #496859;">Imputación</th>
      <th align="right" style="background:#F5F4EF;color:#103F32;font-size:8pt;padding:4px 5px;border-bottom:1.5px solid #496859;">Importe</th>
    </tr>
    ${ordinaryRowsHtml}
    ${operationalHtml}
    ${reserveDirectHtml}
    <tr><td colspan="6" style="height:8px;"></td></tr>
    <tr>
      <td colspan="4" align="right" style="padding:3px 6px;font-size:8.5pt;color:#1A302A;">Cobros ordinarios del mes (Gasto Común):</td>
      <td colspan="2" align="right" style="padding:3px 6px;font-size:8.5pt;font-weight:700;color:#103F32;">${esc(money(base))}</td>
    </tr>
    <tr>
      <td colspan="4" align="right" style="padding:3px 6px;font-size:8.5pt;color:#1A302A;">Aporte Fondo de Reserva (${esc(reserveRate)}%):</td>
      <td colspan="2" align="right" style="padding:3px 6px;font-size:8.5pt;font-weight:700;color:#103F32;">${esc(money(contribution))}</td>
    </tr>
    <tr>
      <td colspan="4" align="right" style="background:#E8EFE9;padding:5px 6px;font-size:9.5pt;font-weight:900;color:#103F32;border-top:1.5px solid #103F32;">TOTAL A PRORRATEAR ENTRE UNIDADES:</td>
      <td colspan="2" align="right" style="background:#E8EFE9;padding:5px 6px;font-size:10pt;font-weight:900;color:#103F32;border-top:1.5px solid #103F32;">${esc(money(base + contribution))}</td>
    </tr>
    ${
      operationalTotal + reserveDirectTotal > 0
        ? `<tr>
            <td colspan="6" style="padding:4px 6px;font-size:7.5pt;color:#0C4A6E;background:#F0F7FF;border-top:1px solid #BFDBFE;">
              Nota: Los egresos cubiertos con Fondo de Operaciones (${esc(money(operationalTotal))})${
                reserveDirectTotal > 0 ? ` o Fondo de Reserva (${esc(money(reserveDirectTotal))})` : ''
              } se informan con su respaldo y NO se cobran en el Gasto Común ni descuentan del aporte de Reserva.
            </td>
          </tr>`
        : ''
    }
    <tr>
      <td colspan="6" align="right" style="padding:6px 6px 2px;font-size:7.5pt;color:#52665B;">
        Emitido por ${esc(adminName)} · Ley N° 21.442 · ${esc(community.name || '')}
      </td>
    </tr>
  </table>
</body>
</html>`;

  const filenameBase = ['Rendicion_Gastos', community.name, period.year, period.month]
    .filter(Boolean)
    .join('_')
    .replace(/[^\p{L}\d_-]/gu, '_');

  const blob = new Blob(['\uFEFF' + workbookHtml], {
    type: 'application/vnd.ms-excel;charset=utf-8'
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenameBase}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
