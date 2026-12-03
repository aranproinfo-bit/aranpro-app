import assert from 'node:assert/strict';
import { correctReceipt, mergeReceiptCorrections, nextReceiptFolio } from '../src/utils/receiptCorrections.js';

const unit = { id: 'u', number: 50, paidAmount: 505000, currentCharge: 25000, paid: true };
const original = { id: 'p', receiptFolio: 'REC-2026-004', unitId: 'u', unitNumber: 50, amount: 500000,
  status: 'APROBADO', date: '2026-12-02', accountSnapshot: { period: '2026-12', before: 25000, after: -475000 } };
const later = { ...original, id: 'next', receiptFolio: 'REC-2026-005', amount: 5000, accountSnapshot: { period: '2026-12', before: -475000, after: -480000 } };
const c = { units: [unit], activePeriod: { month: 12, year: 2026 }, paymentReports: [later, original] };
const changed = correctReceipt(c, original, { ...original, amount: 10000 }, 't1').community;
assert.equal(changed.units[0].paidAmount, 15000);
assert.equal(changed.units[0].paid, false);
assert.deepEqual(changed.paymentReports.map(p => p.accountSnapshot.after), [10000, 15000]);
const deleted = correctReceipt(changed, changed.paymentReports[1], null, 't2').community;
assert.equal(deleted.units[0].paidAmount, 5000);
assert.deepEqual(deleted.paymentReports.map(p => p.id), ['next']);
assert.equal(deleted.paymentReports[0].accountSnapshot.after, 20000);
assert.equal(nextReceiptFolio(deleted, 2026), 'REC-2026-006');
const lastDeleted = correctReceipt(deleted, deleted.paymentReports[0], null, 't3').community;
assert.equal(nextReceiptFolio(lastDeleted, 2026), 'REC-2026-006');
assert.equal(nextReceiptFolio(lastDeleted, 2027), 'REC-2027-001');
assert.deepEqual(mergeReceiptCorrections(c, deleted).units, deleted.units);
assert.deepEqual(mergeReceiptCorrections(c, changed).paymentReports, changed.paymentReports);
assert.equal(mergeReceiptCorrections(deleted, c), deleted);
assert.equal(mergeReceiptCorrections(deleted, deleted), deleted);
assert.ok(correctReceipt({...c, activePeriod: {year: 2027, month: 1}}, original, null, 't').error);
assert.ok(correctReceipt(c, original, {...original, amount: -1}, 't').error);
const legacy = {...original, unitId: undefined, accountSnapshot: undefined};
assert.equal(correctReceipt({...c,paymentReports:[legacy]},legacy,null,'t').community.units[0].paidAmount,5000);
console.log('OK: corrección, reversa, recibos posteriores, sincronización, folios y registros anteriores.');
