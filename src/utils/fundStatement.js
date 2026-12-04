// Se apartan sólo movimientos que coinciden en referencia y monto con una entrega o devolución.
export function splitFundStatement(text, ledger) {
  const matches = [];
  const remaining = [];
  for (const line of text.split(/\r?\n/)) {
    const withoutDate = line.replace(/\b(?:\d{4}[/-]\d{1,2}[/-]\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/g,' ');
    const match = ledger.find(row => {
      const ref = String(row.reference || '').trim().toLowerCase();
      if (!ref) return false;
      const escaped = ref.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      const reference = new RegExp('(^|[^\\p{L}\\p{N}-])'+escaped+'(?=$|[^\\p{L}\\p{N}-])','iu');
      if (!reference.test(withoutDate)) return false;
      const rest = withoutDate.replace(reference,' ');
      const amounts = rest.match(/(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{2})?/g) || [];
      return amounts.some(value => Number(value.replaceAll('.','').replace(',','.')) === Number(row.amount));
    });
    if (match) matches.push({folio:match.folio,kind:match.kind,line});
    else remaining.push(line);
  }
  return { text:remaining.join('\n'), matches };
}
