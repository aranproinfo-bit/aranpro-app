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

export async function recoveryCopy(snapshot) {
  const db=await new Promise((resolve,reject)=>{
    const open=indexedDB.open('aranpro-workspace-recovery',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('copies');
    open.onsuccess=()=>resolve(open.result);
    open.onerror=()=>reject(open.error);
  });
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

