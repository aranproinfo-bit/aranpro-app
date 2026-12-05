import assert from 'node:assert/strict';
import {reconcileWorkspaces,localPaymentDifferences,cachedWorkspace} from '../src/utils/workspaceSync.js';
const demo={id:'demo',paymentReports:[{id:'sample',amount:9}]};
const miramar={id:'miramar',paymentReports:[{id:'p1',amount:100,unitNumber:'5'}]};
const ws=communities=>({communities,certificates:[],companySettings:{name:'Mi oficina'}});
const base=ws([demo,miramar]);
const here=ws([miramar]);
const paid={...miramar,paymentReports:[...miramar.paymentReports,{id:'p2',amount:200,unitNumber:'3'}]};
assert.deepEqual(reconcileWorkspaces(base,here,ws([demo,paid])),ws([paid]));
assert.deepEqual(reconcileWorkspaces(base,base,ws([])),ws([]));
assert.deepEqual(reconcileWorkspaces(base,ws([demo,paid]),here),ws([paid]));
assert.equal(reconcileWorkspaces(base,ws([demo,paid]),ws([demo,{...miramar,name:'Otro cambio'}])),null);
assert.deepEqual(localPaymentDifferences(ws([demo]),ws([paid]),[demo]),[]);
assert.equal(localPaymentDifferences(ws([paid]),here,[demo])[0].folio,'p2');
assert.deepEqual(localPaymentDifferences(ws([paid]),ws([{...miramar,removedReceipts:[{id:'p2'}]}]),[]),[]);
assert.deepEqual(cachedWorkspace({getItem:k=>k==='condo_communities'?'[]':null},base),ws([]));
console.log('OK: ejemplos, pagos distintos, comunidad eliminada, nube vacía, conflicto y copia local.');

