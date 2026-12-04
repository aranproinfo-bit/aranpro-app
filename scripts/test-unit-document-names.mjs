import assert from 'node:assert/strict';
import { certificateDocumentName, paymentDocumentName, unitDocumentName } from '../src/utils/unitDocumentName.js';
import { printNamedFrame } from '../src/utils/printDocument.js';

const houses = { type: 'Casas', name: 'Condominio Miramar' };
const parent = { title: 'Portal ARANPRO', defaultView: new EventTarget() };
for (const number of [3, '30']) {
  const name = unitDocumentName('Colilla_Gasto_Comun', houses, { number }, 2026, 12);
  assert.equal(name, `Colilla_Gasto_Comun_Casa_${number}_Condominio_Miramar_2026_12`);
  const view = new EventTarget();
  const page = { title: 'Colilla individual', images: [] };
  view.focus = () => {};
  view.print = () => {
    assert.equal(page.title, name);
    assert.equal(parent.title, name);
    view.dispatchEvent(new Event('afterprint'));
  };
  await printNamedFrame({ contentWindow: view, contentDocument: page, ownerDocument: parent, isConnected: true }, name);
  assert.equal(parent.title, 'Portal ARANPRO');
}

const building = { name: 'Los Álamos', type: 'Edificio', units: [{ id: 'east', number: '03-B', tower: 'Torre Oriente' }] };
assert.equal(paymentDocumentName(building, { unitId: 'east', unitNumber: '03-B', receiptFolio: 'REC-100', status: 'APROBADO' }),
  'Recibo_de_pago_Depto_03-B_Torre_Oriente_Los_Alamos_REC-100');
assert.equal(certificateDocumentName(houses, { type: 'Residencia', unitNumber: 'Casa 30', folio: 'CERT-31' }),
  'ARANPRO_Residencia_Casa_30_Condominio_Miramar_CERT-31');
assert.equal(unitDocumentName('Convenio', { type: 'Locales Comerciales' }, { number: '2/A' }), 'Convenio_Local_2_A');
console.log('OK: Casa 3, Casa 30, torre, recibo, certificado y títulos durante y después de imprimir.');
