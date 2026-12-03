export function receiptMailVersion(payment) {
  const snapshot = payment.accountSnapshot;
  return JSON.stringify([payment.receiptFolio, payment.amount, payment.date, payment.unitNumber,
    payment.owner, payment.transferNumber, snapshot?.period, snapshot?.before, snapshot?.after]);
}

export function lastReceiptMail(payment, recipient) {
  const version = receiptMailVersion(payment);
  return payment.receiptMailLog?.filter(entry => entry.version === version &&
    entry.to.toLowerCase() === recipient.toLowerCase()).at(-1);
}

export function mergeReceiptMailLog(payment, incoming) {
  if (!incoming?.length) return payment;
  const known = new Set(payment.receiptMailLog?.map(entry => entry.messageId));
  const added = incoming.filter(entry => entry.messageId && !known.has(entry.messageId));
  return added.length ? { ...payment, receiptMailLog: [...(payment.receiptMailLog || []), ...added]
    .sort((a, b) => a.sentAt.localeCompare(b.sentAt)) } : payment;
}
