// Una revisión sólo describe la copia completa de administración que realmente se recibió.
export const hasWorkspace = value => Array.isArray(value?.communities) && Array.isArray(value?.certificates)
  && !!value.companySettings && typeof value.companySettings === 'object';
export const sameWorkspace = (a,b) => !!a && !!b && a.communities===b.communities && a.certificates===b.certificates && a.companySettings===b.companySettings;
const equal = (a,b) => a===b || JSON.stringify(a)===JSON.stringify(b);

export function localPaymentDifferences(local, remote, seeds) {
  const different=[];
  for(const c of local.communities) {
    const other=remote.communities.find(item=>item.id===c.id);
    const demo=seeds.find(item=>item.id===c.id);
    for(const payment of c.paymentReports||[]) {
      if(demo?.paymentReports?.some(item=>equal(item,payment))) continue;
      if(other?.removedReceipts?.some(item=>item.id===payment.id)) continue;
      const found=other?.paymentReports?.find(item=>item.id===payment.id);
      if(!found || ['amount','unitId','unitNumber','transferNumber','receiptFolio','status'].some(k=>String(found[k]??'')!==String(payment[k]??''))) {
        different.push({community:c.name,folio:payment.receiptFolio||payment.id,unit:payment.unitNumber,amount:payment.amount});
      }
    }
  }
  return different;
}

// Sólo combinar cambios independientes. La unidad contable de conflicto es la comunidad completa.
export function reconcileWorkspaces(base, local, remote) {
  if(!base || !hasWorkspace(remote)) return null;
  let conflict=false;
  function choose(before, here, there) {
    if(equal(before,here)) return there;
    if(equal(before,there)||equal(here,there)) return here;
    conflict=true;
    return undefined;
  }
  function records(key) {
    const maps=[base,local,remote].map(s=>new Map(s[key].map(x=>[x.id,x])));
    if(maps.some((map,i)=>map.size!==[base,local,remote][i][key].length || map.has(undefined))) {
      return choose(base[key],local[key],remote[key]);
    }
    return [...new Set([...maps[2].keys(),...maps[1].keys()])]
      .map(id=>choose(...maps.map(m=>m.get(id)))).filter(Boolean);
  }
  const merged={communities:records('communities'),certificates:records('certificates'),
    companySettings:choose(base.companySettings,local.companySettings,remote.companySettings)};
  return conflict?null:merged;
}

export function cachedWorkspace(storage, fallback) {
  const communities=storage.getItem('condo_communities');
  if(communities===null) return null;
  const snapshot={communities:JSON.parse(communities),
    companySettings:JSON.parse(storage.getItem('condo_company_settings')||'null')??fallback.companySettings,
    certificates:JSON.parse(storage.getItem('condo_certificates')||'null')??fallback.certificates};
  if(!hasWorkspace(snapshot)) throw new Error('La copia local necesita revisión.');
  return snapshot;
}

const IDB_LIVE_RECEIPT_MARKER = '__IDB_LIVE__';

function openWorkspaceRecoveryDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const open = indexedDB.open('aranpro-workspace-recovery', 1);
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains('copies')) {
        open.result.createObjectStore('copies');
      }
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}

export async function saveLiveWorkspaceIdb(entry) {
  const db = await openWorkspaceRecoveryDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction('copies', 'readwrite');
      tx.objectStore('copies').put(entry, 'live-workspace');
      tx.oncomplete = () => resolve(true);
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function loadLiveWorkspaceIdb() {
  const db = await openWorkspaceRecoveryDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('copies', 'readonly');
      const req = tx.objectStore('copies').get('live-workspace');
      let result = null;
      req.onsuccess = () => { result = req.result || null; };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/**
 * Compacta adjuntos base64 pesados (> 24 KB) únicamente para caber en el límite de 5 MB de localStorage,
 * mientras IndexedDB ('live-workspace') y Supabase conservan el 100% de los PDFs e imágenes originales.
 */
export function stripHeavyInlineDataForLocalStorage(communities) {
  if (!Array.isArray(communities)) return communities;
  const compactStr = (val) =>
    typeof val === 'string' && val.startsWith('data:') && val.length > 24000
      ? IDB_LIVE_RECEIPT_MARKER
      : val;
  return communities.map((c) => ({
    ...c,
    expenses: Array.isArray(c.expenses)
      ? c.expenses.map((e) =>
          typeof e?.receiptUrl === 'string' && e.receiptUrl.startsWith('data:') && e.receiptUrl.length > 24000
            ? { ...e, receiptUrl: IDB_LIVE_RECEIPT_MARKER, _hasIdbReceipt: true }
            : e
        )
      : c.expenses,
    scheduledExpenses: Array.isArray(c.scheduledExpenses)
      ? c.scheduledExpenses.map((e) =>
          typeof e?.receiptUrl === 'string' && e.receiptUrl.startsWith('data:') && e.receiptUrl.length > 24000
            ? { ...e, receiptUrl: IDB_LIVE_RECEIPT_MARKER, _hasIdbReceipt: true }
            : e
        )
      : c.scheduledExpenses,
    documents: Array.isArray(c.documents)
      ? c.documents.map((d) =>
          typeof d?.fileUrl === 'string' && d.fileUrl.startsWith('data:') && d.fileUrl.length > 24000
            ? { ...d, fileUrl: IDB_LIVE_RECEIPT_MARKER }
            : d
        )
      : c.documents,
    fundRequests: Array.isArray(c.fundRequests)
      ? c.fundRequests.map((fr) => ({
          ...fr,
          attachmentUrl: compactStr(fr.attachmentUrl),
          voucherUrl: compactStr(fr.voucherUrl)
        }))
      : c.fundRequests,
    unidentifiedPayments: Array.isArray(c.unidentifiedPayments)
      ? c.unidentifiedPayments.map((up) =>
          typeof up?.receiptImg === 'string' && up.receiptImg.startsWith('data:') && up.receiptImg.length > 24000
            ? { ...up, receiptImg: IDB_LIVE_RECEIPT_MARKER, _hasIdbReceipt: true }
            : up
        )
      : c.unidentifiedPayments
  }));
}

export function hasCompactedIdbMarkers(communities) {
  if (!Array.isArray(communities)) return false;
  return communities.some((c) =>
    (c.expenses || []).some((e) => e?.receiptUrl === IDB_LIVE_RECEIPT_MARKER) ||
    (c.scheduledExpenses || []).some((e) => e?.receiptUrl === IDB_LIVE_RECEIPT_MARKER) ||
    (c.documents || []).some((d) => d?.fileUrl === IDB_LIVE_RECEIPT_MARKER) ||
    (c.fundRequests || []).some((fr) => fr?.attachmentUrl === IDB_LIVE_RECEIPT_MARKER || fr?.voucherUrl === IDB_LIVE_RECEIPT_MARKER) ||
    (c.unidentifiedPayments || []).some((up) => up?.receiptImg === IDB_LIVE_RECEIPT_MARKER)
  );
}

export async function recoveryCopy(snapshot) {
  const db = await openWorkspaceRecoveryDb();
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('copies',snapshot?'readwrite':'readonly');
      const store=tx.objectStore('copies');
      const read=store.get('before-sync');
      let entry;
      read.onsuccess=()=>{
        entry=read.result;
        if(snapshot&&!entry){entry={savedAt:new Date().toISOString(),snapshot};store.put(entry,'before-sync');}
      };
      tx.oncomplete=()=>resolve(entry);
      tx.onabort=()=>reject(tx.error);
      tx.onerror=()=>reject(tx.error);
    });
  } finally {db.close();}
}

