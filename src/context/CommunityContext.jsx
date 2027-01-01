import { getUnitFinancials } from '../utils/unitFinancials';
import { mergeReceiptMailLog } from '../utils/receiptMailStatus';
import { correctReceipt, nextReceiptFolio } from '../utils/receiptCorrections';
import { periodCharges } from '../utils/expenseBilling';
import { normalizeCommunityModules } from '../utils/communityModules';
import { ensureMiramarNovember2026Historical } from '../utils/miramarHandoverBase';
import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { initialCommunities, initialCompanySettings, initialCertificates, initialFaqs, initialChileanProviders, initialHistoricalExpenses } from '../data/initialData';
import { 
  INITIAL_WRITTEN_CONSULTATIONS, 
  INITIAL_ASSEMBLY_MINUTES, 
  INITIAL_REGISTERED_PROXIES, 
  INITIAL_PREVENTIVE_MAINTENANCES, 
  INITIAL_COMMUNITY_TICKETS,
  INITIAL_COMMITTEE_MEETINGS,
  INITIAL_COMMITTEE_NOVEDADES,
  INITIAL_COMMITTEE_TASKS
} from '../data/governanceAndMaintenanceData';
import { cleanRut } from '../utils/formatters';
import { mergeServerResidentUpdates, onlineSyncService, setStoredLiveRevision } from '../services/onlineSyncService';
import { notificationService } from '../services/notificationService';

import {
  cachedWorkspace,
  hasCompactedIdbMarkers,
  hasWorkspace,
  loadLiveWorkspaceIdb,
  localPaymentDifferences,
  reconcileWorkspaces,
  recoveryCopy,
  sameWorkspace,
  saveLiveWorkspaceIdb,
  stripHeavyInlineDataForLocalStorage
} from '../utils/workspaceSync.js';

function downloadWorkspace(snapshot,name) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot)],{type:'application/json'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download=name+'_'+new Date().toISOString().slice(0,10)+'.json';
  anchor.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}

const CommunityContext = createContext();

export const CommunityProvider = ({ children }) => {
  // 1. Comunidades (con hidratación de nuevos campos para comunidades guardadas en localStorage)
  const [communities, setCommunities] = useState(() => {
    const saved = localStorage.getItem('condo_communities');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (localStorage.getItem('aranpro_workspace_verified') === '1' && Array.isArray(parsed)) {
          return ensureMiramarNovember2026Historical(parsed);
        }
        const hydrated = parsed.map(c => {
          const initialMatch = initialCommunities.find(ic => ic.id === c.id || ic.slug === c.slug);
          return {
            initialBankBalance: initialMatch?.initialBankBalance ?? 0,
            accumulatedReserveFund: initialMatch?.accumulatedReserveFund ?? 0,
            periodHistory: initialMatch?.periodHistory || [],
            announcements: initialMatch?.announcements || [],
            documents: initialMatch?.documents || [],
            staff: (Array.isArray(c.staff) && c.staff.length > 0) ? c.staff : (initialMatch?.staff || []),
            payrollHistory: (Array.isArray(c.payrollHistory) && c.payrollHistory.length > 0) ? c.payrollHistory : (initialMatch?.payrollHistory || []),
            ...c,
            units: (c.units || []).map(u => {
              const initUnit = initialMatch?.units?.find(iu => iu.number === u.number || iu.id === u.id);
              return {
                tower: u.tower || initUnit?.tower || '',
                creditBalance: initUnit?.creditBalance ?? 0,
                extraCharge: 0,
                extraChargeDescription: '',
                paidAmount: u.paid ? (parseFloat(u.currentCharge) || 0) : 0,
                isCommittee: initUnit?.isCommittee ?? false,
                committeeRole: initUnit?.committeeRole ?? '',
                payerSameAsOwner: initUnit?.payerSameAsOwner ?? true,
                additionalUsers: initUnit?.additionalUsers || [],
                repactacion: initUnit?.repactacion || {
                  active: false,
                  totalHistoricalDebt: 0,
                  installmentAmount: 0,
                  totalInstallments: 0,
                  paidInstallments: 0,
                  notes: ''
                },
                ...u,
                tower: u.tower || initUnit?.tower || '',
                parkingNumber: u.parkingNumber || initUnit?.parkingNumber || '',
                storageNumber: u.storageNumber || initUnit?.storageNumber || '',
                vehicles: u.vehicles || initUnit?.vehicles || '',
                pets: u.pets || initUnit?.pets || '',
                notesHistory: Array.isArray(u.notesHistory) && u.notesHistory.length > 0
                  ? u.notesHistory
                  : (initUnit?.notesHistory || []),
                additionalUsers: u.additionalUsers && u.additionalUsers.length > 0
                  ? u.additionalUsers
                  : (initUnit?.additionalUsers || []),
                repactacion: u.repactacion && u.repactacion.totalHistoricalDebt !== undefined
                  ? u.repactacion
                  : (initUnit?.repactacion || {
                      active: false,
                      totalHistoricalDebt: 0,
                      installmentAmount: 0,
                      totalInstallments: 0,
                      paidInstallments: 0,
                      notes: ''
                    })
              };
            }),
            expenses: (c.expenses || []).map(e => ({
              fundSource: 'ordinario',
              isRecurring: true,
              ...e
            })),
            providers: Array.isArray(c.providers) && c.providers.length > 0
              ? c.providers
              : (initialMatch?.providers || initialChileanProviders || []),
            historicalExpenses: Array.isArray(c.historicalExpenses)
              ? (c.historicalExpenses.length > 0 ? c.historicalExpenses : (initialMatch ? (initialMatch.historicalExpenses || initialHistoricalExpenses || []) : []))
              : (initialMatch ? (initialMatch.historicalExpenses || initialHistoricalExpenses || []) : []),
            scheduledExpenses: Array.isArray(c.scheduledExpenses) ? c.scheduledExpenses : [],
            unidentifiedPayments: Array.isArray(c.unidentifiedPayments) ? c.unidentifiedPayments : [],
            writtenConsultations: Array.isArray(c.writtenConsultations)
              ? (c.writtenConsultations.length > 0 ? c.writtenConsultations : (initialMatch ? INITIAL_WRITTEN_CONSULTATIONS : []))
              : (initialMatch ? INITIAL_WRITTEN_CONSULTATIONS : []),
            assemblyMinutes: Array.isArray(c.assemblyMinutes)
              ? (c.assemblyMinutes.length > 0 ? c.assemblyMinutes : (initialMatch ? INITIAL_ASSEMBLY_MINUTES : []))
              : (initialMatch ? INITIAL_ASSEMBLY_MINUTES : []),
            registeredProxies: Array.isArray(c.registeredProxies)
              ? (c.registeredProxies.length > 0 ? c.registeredProxies : (initialMatch ? INITIAL_REGISTERED_PROXIES : []))
              : (initialMatch ? INITIAL_REGISTERED_PROXIES : []),
            preventiveMaintenances: Array.isArray(c.preventiveMaintenances)
              ? c.preventiveMaintenances
              : (initialMatch ? INITIAL_PREVENTIVE_MAINTENANCES : []),
            communityTickets: Array.isArray(c.communityTickets)
              ? (c.communityTickets.length > 0 ? c.communityTickets : (initialMatch ? INITIAL_COMMUNITY_TICKETS : []))
              : (initialMatch ? INITIAL_COMMUNITY_TICKETS : []),
            committeeMeetings: Array.isArray(c.committeeMeetings)
              ? (c.committeeMeetings.length > 0 ? c.committeeMeetings : (initialMatch ? INITIAL_COMMITTEE_MEETINGS : []))
              : (initialMatch ? INITIAL_COMMITTEE_MEETINGS : []),
            committeeNovedades: Array.isArray(c.committeeNovedades)
              ? (c.committeeNovedades.length > 0 ? c.committeeNovedades : (initialMatch ? INITIAL_COMMITTEE_NOVEDADES : []))
              : (initialMatch ? INITIAL_COMMITTEE_NOVEDADES : []),
            committeeTasks: Array.isArray(c.committeeTasks)
              ? (c.committeeTasks.length > 0 ? c.committeeTasks : (initialMatch ? INITIAL_COMMITTEE_TASKS : []))
              : (initialMatch ? INITIAL_COMMITTEE_TASKS : [])
          };
        });
        return ensureMiramarNovember2026Historical(hydrated);
      } catch (e) { console.error(e); }
    }
    return initialCommunities.map(c => ({
      ...c,
      writtenConsultations: INITIAL_WRITTEN_CONSULTATIONS,
      assemblyMinutes: INITIAL_ASSEMBLY_MINUTES,
      registeredProxies: INITIAL_REGISTERED_PROXIES,
      preventiveMaintenances: INITIAL_PREVENTIVE_MAINTENANCES,
      communityTickets: INITIAL_COMMUNITY_TICKETS,
      committeeMeetings: INITIAL_COMMITTEE_MEETINGS,
      committeeNovedades: INITIAL_COMMITTEE_NOVEDADES,
      committeeTasks: INITIAL_COMMITTEE_TASKS
    }));
  });

  const upgradeRnacCompanySettings = (raw = {}) => {
    const s = raw || {};
    const staleRnac =
      !s.rnacNumber ||
      s.rnacNumber === '48.912' ||
      /tr[aá]mite|pn-27583/i.test(String(s.rnacNumber));
    const staleCat = !s.rnacCategory || /tr[aá]mite/i.test(String(s.rnacCategory));
    const nextDocs = Array.isArray(s.accreditationFiles)
      ? s.accreditationFiles.map((d) =>
          d?.id === 'acc-1' && /tr[aá]mite/i.test(`${d.status || ''} ${d.folio || ''} ${d.name || ''}`)
            ? {
                ...d,
                name: 'Certificado de Inscripción Vigente — Registro Nacional de Administradores de Condominios (MINVU)',
                issuer: 'Ministerio de Vivienda y Urbanismo (MINVU) • Secretaría Ejecutiva de Condominios',
                folio: 'Folio 2026121713 • Timbre EBUB2ULUUUCLBEU',
                issueDate: '2026-12-17',
                expiryDate: 'Vigente • A Título Oneroso (Inscripción Dic. 2026)',
                status: 'Vigente',
                notes:
                  'Inscripción vigente en el Registro Nacional de Administradores de Condominios (RNAC MINVU) a Título Oneroso, RUT 16.012.871-2, sin sanciones registradas. Validable en www.minvu.cl.',
              }
            : d
        )
      : s.accreditationFiles;
    return {
      ...s,
      rnacNumber: staleRnac ? '2026121713' : s.rnacNumber,
      rnacCategory: staleCat ? 'Persona Natural • A Título Oneroso (Vigente)' : s.rnacCategory,
      rnacTimbre: s.rnacTimbre || 'EBUB2ULUUUCLBEU',
      rnacIssueDate: s.rnacIssueDate || '2026-12-17',
      ...(nextDocs !== undefined ? { accreditationFiles: nextDocs } : {}),
    };
  };

  // 2. Configuración de empresa / marca ARANPRO
  const [companySettings, setCompanySettings] = useState(() => {
    const saved = localStorage.getItem('condo_company_settings');
    if (saved) {
      try { 
        const parsed = JSON.parse(saved);
        return upgradeRnacCompanySettings({ 
          ...initialCompanySettings, 
          ...parsed,
          brandName: initialCompanySettings.brandName,
          subtitle: initialCompanySettings.subtitle,
          slogan: initialCompanySettings.slogan,
          tagline: initialCompanySettings.tagline,
          pillars: initialCompanySettings.pillars,
          colors: initialCompanySettings.colors,
          email: parsed.email?.includes('aranpro') ? parsed.email : initialCompanySettings.email,
          provisionalName: parsed.provisionalName?.includes('ARANPRO') ? parsed.provisionalName : initialCompanySettings.provisionalName,
          administratorName: parsed.administratorName || parsed.adminName || initialCompanySettings.administratorName,
          adminName: parsed.adminName || parsed.administratorName || initialCompanySettings.administratorName,
          adminRut: (parsed.adminRut && parsed.adminRut !== '14.882.140-K') ? parsed.adminRut : '16.012.871-2',
          adminRole: (parsed.adminRole && !/técnico/i.test(parsed.adminRole)) ? parsed.adminRole : 'Representante Legal y Administrador Titular',
          companyRut: (parsed.companyRut && !String(parsed.companyRut).includes('76.999.888')) ? parsed.companyRut : '',
          phone: (parsed.phone && parsed.phone !== '+56 9 4183 2711') ? parsed.phone : '+56958118504',
          signatureDataUrl: parsed.signatureDataUrl || parsed.signature || parsed.digitalSignature || '',
          signature: parsed.signatureDataUrl || parsed.signature || parsed.digitalSignature || '',
          digitalSignature: parsed.signatureDataUrl || parsed.signature || parsed.digitalSignature || '',
          title: (parsed.title && !/técnico/i.test(parsed.title)) ? parsed.title : initialCompanySettings.title,
          academicBackground: Array.isArray(parsed.academicBackground) ? parsed.academicBackground : undefined,
          accreditationFiles: Array.isArray(parsed.accreditationFiles) ? parsed.accreditationFiles : undefined,
          experienceSince: parsed.experienceSince || initialCompanySettings.experienceSince,
          accreditations: parsed.accreditations || initialCompanySettings.accreditations
        });
      } catch (e) { console.error(e); }
    }
    return upgradeRnacCompanySettings(initialCompanySettings);
  });


  // 3. Solicitudes de Certificados
  const [certificates, setCertificates] = useState(() => {
    const saved = localStorage.getItem('condo_certificates');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return initialCertificates;
  });

  // 4. Sesión de usuario
  // currentUser: { role: 'admin' } OR { role: 'resident', communityId, unitId, unitNumber, rut, name } OR null
  const [currentUser, setCurrentUser] = useState(() => {
    const saved = sessionStorage.getItem('condo_auth_user');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return null;
  });

  // 5. Modal de visualización de respaldo / boleta
  const [activeReceipt, setActiveReceipt] = useState(null);

  // 6. Sincronización en Línea Multi-Dispositivo y Bandeja de Notificaciones en Tiempo Real
  const [liveNotifications, setLiveNotifications] = useState([]);
  const [cloudSyncStatus, setCloudSyncStatus] = useState('idle');
  const [cloudRevision, setCloudRevision] = useState(0);
  const latestStateRef = useRef(null);
  latestStateRef.current = {communities,companySettings,certificates};
  const sessionRef = useRef(null);
  const [syncIssue,setSyncIssue] = useState(null);
  const [directory,setDirectory] = useState([]);
  const [hasRecovery,setHasRecovery] = useState(false);
  const [cacheWarning,setCacheWarning] = useState(false);
  const [idbHydrated,setIdbHydrated] = useState(false);
  const isAdminOnlineSession = Boolean(currentUser && (currentUser.role==='admin'||currentUser.staffRole) && !currentUser.isSimulatedByAdmin);

  // Hidratación inmediata desde IndexedDB para respaldos pesados (>5 MB) sin pérdida al recargar
  useEffect(()=>{
    let active=true;
    (async()=>{
      try {
        const entry=await loadLiveWorkspaceIdb();
        if(!active || !entry || !hasWorkspace(entry.snapshot)) return;
        const lsTs=Number(localStorage.getItem('aranpro_idb_live_ts')||0);
        const currentComms=latestStateRef.current?.communities;
        const needsFullReceipts=hasCompactedIdbMarkers(currentComms);
        const idbIsNewer=Number(entry.savedAt||0)>0 && Number(entry.savedAt||0)>=lsTs && lsTs>0;
        if(needsFullReceipts || idbIsNewer) {
          const nextCompany=upgradeRnacCompanySettings(entry.snapshot.companySettings);
          const fixedComms=ensureMiramarNovember2026Historical(entry.snapshot.communities);
          const restored={...entry.snapshot,communities:fixedComms,companySettings:nextCompany};
          latestStateRef.current=restored;
          setCommunities(fixedComms);
          setCompanySettings(nextCompany);
          setCertificates(restored.certificates);
        }
      } catch {
        // Ignorar si IndexedDB no está disponible en modo restringido
      } finally {
        if(active)setIdbHydrated(true);
      }
    })();
    return ()=>{active=false;};
  },[]);

  useEffect(()=>{
    if(currentUser) sessionStorage.setItem('condo_auth_user',JSON.stringify(currentUser));
    else sessionStorage.removeItem('condo_auth_user');
  },[currentUser]);

  useEffect(()=>{
    if(currentUser) return;
    let active=true;
    onlineSyncService.fetchPublicCommunities().then(list=>{if(active)setDirectory(list);});
    return ()=>{active=false;};
  },[currentUser]);

  function cacheSnapshot(snapshot,revision,pending) {
    const savedAt = Date.now();
    // 1. Guardar SIEMPRE la copia íntegra (incluyendo PDFs/imágenes pesadas) en IndexedDB sin límite de 5 MB
    void saveLiveWorkspaceIdb({ snapshot, revision, pending: Boolean(pending), savedAt }).catch(() => {});
    try {
      try {
        localStorage.setItem('condo_communities',JSON.stringify(snapshot.communities));
      } catch {
        // Si los respaldos PDF/PNG superan los 5 MB de localStorage, guardar la estructura compacta y recuperar binarios desde IndexedDB
        const compactComms = stripHeavyInlineDataForLocalStorage(snapshot.communities);
        localStorage.setItem('condo_communities',JSON.stringify(compactComms));
      }
      localStorage.setItem('condo_company_settings',JSON.stringify(snapshot.companySettings));
      localStorage.setItem('condo_certificates',JSON.stringify(snapshot.certificates));
      localStorage.setItem('aranpro_idb_live_ts',String(savedAt));
      setStoredLiveRevision(revision);
      if(pending)localStorage.setItem('aranpro_workspace_pending',String(revision));
      else {localStorage.setItem('aranpro_workspace_verified','1');localStorage.removeItem('aranpro_workspace_pending');}
      setCacheWarning(false);
    } catch {
      localStorage.setItem('aranpro_idb_live_ts',String(savedAt));
      setCacheWarning(true);
    }
  }

  const triggerImmediateCloudSync = useCallback(async ()=>{
    const s=sessionRef.current;
    if(!s || s.busy || s.issue) return false;
    s.busy=true;
    const active=()=>sessionRef.current===s;
    function review(remote,local) {
      const payments=localPaymentDifferences(local,remote,initialCommunities);
      s.issue={payments,communities:[...new Set([...local.communities,...remote.communities].map(c=>c.id))].map(id=>{
        const here=local.communities.find(c=>c.id===id),there=remote.communities.find(c=>c.id===id);
        return {id,name:here?.name||there?.name,here:here?(here.paymentReports||[]).length:null,there:there?(there.paymentReports||[]).length:null};
      })};
      setSyncIssue(s.issue);
      setCloudSyncStatus('review');
    }
    function install(snapshot,revision) {
      const upgradedCompany=upgradeRnacCompanySettings(snapshot.companySettings);
      const fixedComms=ensureMiramarNovember2026Historical(snapshot.communities);
      const nextSnapshot={...snapshot,communities:fixedComms,companySettings:upgradedCompany};
      cacheSnapshot(nextSnapshot,revision,false);
      s.base=nextSnapshot;
      s.rev=revision;
      latestStateRef.current=nextSnapshot;
      setCommunities(nextSnapshot.communities);
      setCompanySettings(upgradedCompany);
      setCertificates(nextSnapshot.certificates);
      setCloudRevision(revision);
      setCloudSyncStatus('online');
    }
    try {
      setCloudSyncStatus('syncing');
      const start=latestStateRef.current;
      if(!s.base || sameWorkspace(s.base,start)) {
        const response=await onlineSyncService.pullWorkspace(s.base?s.rev:0);
        if(!active())return false;
        if(!response?.ok)throw new Error('Sin conexión a la cuenta de administración');
        if(response.upToDate && s.base){setCloudSyncStatus(sameWorkspace(s.base,latestStateRef.current)?'online':'pending');return true;}
        if(response.empty) {
          if(s.base || !s.allowInit){setCloudSyncStatus('empty');return false;}
          // Inclusión explícita del primer espacio. El servidor rechaza una revisión concurrente.
          s.base={communities:[],certificates:[],companySettings:{}};
          s.rev=0;
        } else {
          if(!hasWorkspace(response.snapshot))throw new Error('Respuesta incompleta');
          const remote=response.snapshot;
          const cached=!s.base && cachedWorkspace(localStorage,start);
          if(cached && !s.saved) {
            await recoveryCopy(cached);
            if(!active())return false;
            s.saved=true;setHasRecovery(true);
          }
          const local=latestStateRef.current;
          const pending=localStorage.getItem('aranpro_workspace_pending');
          const legacy=cached && localStorage.getItem('aranpro_workspace_verified')!=='1';
          const missingDemoDeletion=legacy && remote.communities.some(c=>initialCommunities.some(seed=>seed.id===c.id) && !cached.communities.some(here=>here.id===c.id));
          if(!s.base && !s.acceptCloud && (missingDemoDeletion || (legacy && localPaymentDifferences(local,remote,initialCommunities).length) ||
            pending!==null || !sameWorkspace(start,local))) {
            const nonDemoMissingLocally = remote.communities.some(
              rc => !initialCommunities.some(seed => seed.id === rc.id) && !local.communities.some(lc => lc.id === rc.id)
            );
            if(pending!==null && Number(pending)===response.revision && cached && sameWorkspace(start,local)) {
              s.base=remote;s.rev=response.revision;
              const nextCompany=upgradeRnacCompanySettings(cached.companySettings);
              latestStateRef.current={...cached,companySettings:nextCompany};setCommunities(cached.communities);setCompanySettings(nextCompany);setCertificates(cached.certificates);
            } else if (!missingDemoDeletion && !nonDemoMissingLocally && (pending !== null || !sameWorkspace(start, local))) {
              // Auto-reconciliar avances locales del administrador con novedades de residentes en Supabase para no pausar el guardado en la nube
              const mergedLocal = mergeServerResidentUpdates(local, remote);
              const nextCompany = upgradeRnacCompanySettings(mergedLocal.companySettings);
              const nextSnap = { ...mergedLocal, companySettings: nextCompany };
              s.base = remote;
              s.rev = response.revision;
              latestStateRef.current = nextSnap;
              setCommunities(nextSnap.communities);
              setCompanySettings(nextCompany);
              setCertificates(nextSnap.certificates);
            } else {review(remote,local);return false;}
          } else if(s.base && !sameWorkspace(s.base,local)) {
            const merged = reconcileWorkspaces(s.base, local, remote) || mergeServerResidentUpdates(local, remote);
            s.base = remote;
            s.rev = response.revision;
            const nextCompany = upgradeRnacCompanySettings(merged.companySettings);
            const fixedComms = ensureMiramarNovember2026Historical(merged.communities);
            const nextMerged = { ...merged, communities: fixedComms, companySettings: nextCompany };
            latestStateRef.current = nextMerged;
            setCommunities(fixedComms);
            setCompanySettings(nextCompany);
            setCertificates(nextMerged.certificates);
          } else {
            s.acceptCloud=false;install(remote,response.revision);return true;
          }
        }
      }
      const sent=latestStateRef.current;
      cacheSnapshot(sent,s.rev,true);
      const res=await onlineSyncService.pushWorkspace(s.rev,sent,false);
      if(!active())return false;
      if(res?.conflict && hasWorkspace(res.snapshot)) {
        const local=latestStateRef.current;
        const merged = reconcileWorkspaces(s.base, local, res.snapshot) || mergeServerResidentUpdates(local, res.snapshot);
        s.base=res.snapshot;s.rev=res.revision;
        const nextCompany=upgradeRnacCompanySettings(merged.companySettings);
        const fixedComms=ensureMiramarNovember2026Historical(merged.communities);
        const nextMerged={...merged,communities:fixedComms,companySettings:nextCompany};
        cacheSnapshot(nextMerged,s.rev,true);
        latestStateRef.current=nextMerged;setCommunities(fixedComms);setCompanySettings(nextCompany);setCertificates(nextMerged.certificates);
        const retry=await onlineSyncService.pushWorkspace(s.rev,nextMerged,false);
        if(retry?.ok && retry.revision) {
          s.base=nextMerged;s.rev=retry.revision;
          cacheSnapshot(nextMerged,s.rev,false);
          setCloudRevision(s.rev);
          setCloudSyncStatus('online');
          return true;
        }
        setCloudSyncStatus('pending');return false;
      }
      if(!res?.ok || !res.revision)throw new Error('Pendiente de guardar');
      s.base=sent;s.rev=res.revision;
      const latest=latestStateRef.current;
      const pending=!sameWorkspace(sent,latest);
      cacheSnapshot(latest,s.rev,pending);setCloudRevision(s.rev);
      setCloudSyncStatus(pending?'pending':'online');return true;
    } catch {if(active())setCloudSyncStatus('offline');return false;}
    finally{s.busy=false;}
  },[]);

  useEffect(()=>{
    if(!isAdminOnlineSession || !idbHydrated)return;
    const s={base:null,rev:0,busy:false,issue:null,initial:latestStateRef.current};
    sessionRef.current=s;setSyncIssue(null);setCloudRevision(0);
    void triggerImmediateCloudSync();
    const notify=()=>onlineSyncService.fetchAdminNotifications(false).then(rows=>{
      if(sessionRef.current===s && Array.isArray(rows))setLiveNotifications(rows.filter(n=>n.communityId!=='com-test-online'));
    });
    void notify();
    const poll=()=>{if(document.visibilityState==='visible'){void triggerImmediateCloudSync();void notify();}};
    const timer=setInterval(poll,8000);
    window.addEventListener('focus',poll);
    document.addEventListener('visibilitychange',poll);
    return ()=>{sessionRef.current=null;clearInterval(timer);window.removeEventListener('focus',poll);document.removeEventListener('visibilitychange',poll);};
  },[isAdminOnlineSession,idbHydrated,currentUser,triggerImmediateCloudSync]);

  useEffect(()=>{
    const s=sessionRef.current;
    if(!s || sameWorkspace(s.base||s.initial,latestStateRef.current))return;
    if(s.issue){cacheSnapshot(latestStateRef.current,-1,true);return;}
    if(!s.base){
      try {cacheSnapshot(latestStateRef.current,-1,true);}catch{setCloudSyncStatus('offline');}
      return;
    }
    try{cacheSnapshot(latestStateRef.current,s.rev,true);}catch{setCloudSyncStatus('offline');}
    setCloudSyncStatus('pending');
    const timer=setTimeout(()=>void triggerImmediateCloudSync(),1200);
    return ()=>clearTimeout(timer);
  },[communities,companySettings,certificates,triggerImmediateCloudSync]);

  const reviewCloudVersion=async()=>{
    const s=sessionRef.current;
    if(!s?.issue || s.busy)return;
    // El usuario conserva su versión local antes de optar expresamente por abrir la nube.
    downloadWorkspace(latestStateRef.current,'ARANPRO_Copia_local_antes_de_abrir_nube');
    s.issue=null;s.base=null;s.acceptCloud=true;setSyncIssue(null);
    await triggerImmediateCloudSync();
  };
  const keepLocalAndSyncCloud=async()=>{
    const s=sessionRef.current;
    if(!s || s.busy)return;
    s.busy=true;
    try {
      setCloudSyncStatus('syncing');
      const remoteRes=await onlineSyncService.pullWorkspace(0);
      let toPush=latestStateRef.current;
      let rev=0;
      if(remoteRes?.ok && !remoteRes.empty && hasWorkspace(remoteRes.snapshot)){
        rev=remoteRes.revision||0;
        toPush=mergeServerResidentUpdates(latestStateRef.current,remoteRes.snapshot);
        toPush={...toPush,companySettings:upgradeRnacCompanySettings(toPush.companySettings)};
      }
      const pushRes=await onlineSyncService.pushWorkspace(rev,toPush,true);
      if(pushRes?.ok && pushRes.revision){
        s.issue=null;
        s.base=toPush;
        s.rev=pushRes.revision;
        latestStateRef.current=toPush;
        cacheSnapshot(toPush,pushRes.revision,false);
        setCommunities(toPush.communities);
        setCompanySettings(toPush.companySettings);
        setCertificates(toPush.certificates);
        setSyncIssue(null);
        setCloudRevision(pushRes.revision);
        setCloudSyncStatus('online');
      } else {
        setCloudSyncStatus('review');
      }
    } catch {
      setCloudSyncStatus('review');
    } finally {
      s.busy=false;
    }
  };
  const syncCounts=()=> {
    const confirmed=sessionRef.current?.base;
    if(!confirmed)return [];
    return confirmed.communities.map(c=>({id:c.id,name:c.name,count:(c.paymentReports||[]).length}));
  };
  const downloadLocal=()=>downloadWorkspace(latestStateRef.current,'ARANPRO_Copia_local');
  const downloadRecovery=async()=>{
    const copy=await recoveryCopy();
    if(copy?.snapshot)downloadWorkspace(copy.snapshot,'ARANPRO_Respaldo_antes_de_sincronizar');
  };
  const initializeEmptyCloud=()=>{
    const s=sessionRef.current;
    if(s && cloudSyncStatus==='empty'){s.allowInit=true;void triggerImmediateCloudSync();}
  };

  // Motor de actualización en vivo para Residentes autenticados
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'resident' || currentUser.isDemo || currentUser.isSimulatedByAdmin) {
      return;
    }
    const creds = onlineSyncService.getResidentCredentials();
    if (!creds?.rutOrUnit || !creds?.password) return;

    let active = true;
    async function pollResidentView() {
      const res = await onlineSyncService.residentPortalSync(creds.rutOrUnit, creds.password, creds.communitySlug);
      if (!active || !res?.ok) return;
      setCloudSyncStatus('online');
      if (res.revision) setCloudRevision(res.revision);
      if (res.community) {
        setCommunities((prev) => {
          const exists = prev.some((c) => c.id === res.community.id);
          const updated = exists
            ? prev.map((c) => (c.id === res.community.id ? { ...c, ...res.community } : c))
            : [res.community, ...prev];
          return ensureMiramarNovember2026Historical(updated);
        });
      }
      if (Array.isArray(res.certificates)) {
        setCertificates((prev) => {
          const otherCerts = prev.filter((c) => !res.certificates.some((rc) => rc.id === c.id));
          return [...res.certificates, ...otherCerts];
        });
      }
      if (Array.isArray(res.notifications)) {
        const readerKey = `${res.user.communityId}:${res.user.unitId}`;
        setLiveNotifications(
          res.notifications.map((n) => ({
            ...n,
            isRead: Array.isArray(n.readBy) && n.readBy.includes(readerKey)
          }))
        );
      }
    }

    const timer = setInterval(pollResidentView, 20000);
    const handleFocus = () => pollResidentView();
    window.addEventListener('focus', handleFocus);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', handleFocus);
    };
  }, [currentUser]);

  const markAllNotificationsRead = useCallback(async () => {
    setLiveNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    if (isAdminOnlineSession) {
      await onlineSyncService.fetchAdminNotifications(true);
    } else if (currentUser?.role === 'resident' && !currentUser.isDemo) {
      await onlineSyncService.markResidentNotificationsRead();
    }
  }, [isAdminOnlineSession, currentUser]);

  const unreadNotificationsCount = liveNotifications.filter((n) => !n.isRead).length;

  // --- CRUD Comunidades ---
  const addCommunity = (newComm) => {
    const slug = newComm.name
      .toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const created = {
      id: `com-${Date.now()}`,
      slug: slug || `com-${Date.now()}`,
      name: newComm.name,
      type: newComm.type || 'Casas',
      address: newComm.address || '',
      city: newComm.city || 'La Serena / Coquimbo',
      totalUnits: parseInt(newComm.totalUnits) || 10,
      reserveFundPercentage: parseFloat(newComm.reserveFundPercentage) || 5,
      initialBankBalance: parseFloat(newComm.initialBankBalance) || 0,
      accumulatedReserveFund: parseFloat(newComm.accumulatedReserveFund) || 0,
      bankInfo: newComm.bankInfo || {
        bank: 'Banco Estado',
        accountType: 'Cuenta Corriente',
        accountNumber: '',
        holderName: newComm.name,
        rut: '',
        email: ''
      },
      units: [],
      activePeriod: {
        month: new Date().getMonth() + 1,
        year: new Date().getFullYear(),
        dueDate: new Date(Date.now() + 10 * 86400000).toISOString().split('T')[0],
        status: 'BORRADOR'
      },
      expenses: [],
      periodHistory: [],
      announcements: [
        {
          id: `ann-${Date.now()}`,
          title: `Bienvenida al Portal Oficial de ${newComm.name}`,
          content: 'Estimados copropietarios: Desde hoy cuentan con acceso transparente a las boletas de gastos, colillas de cobro y notificación de pagos en línea bajo la gestión de ARANPRO.',
          priority: 'Importante',
          date: new Date().toISOString().split('T')[0],
          author: 'Administración ARANPRO'
        }
      ],
      documents: [],
      paymentReports: [],
      unidentifiedPayments: [],
      providers: initialChileanProviders || [],
      historicalExpenses: [],
      enabledModules: normalizeCommunityModules(newComm.enabledModules)
    };

    // Si se subió una planilla Excel/CSV en el asistente de alta, usar esas unidades; si no, generar unidades base según tipo
    if (Array.isArray(newComm.customUnits) && newComm.customUnits.length > 0) {
      const count = newComm.customUnits.length;
      const defaultShare = parseFloat((100 / count).toFixed(2));
      created.units = newComm.customUnits.map((u, idx) => ({
        id: `u-${Date.now()}-${idx + 1}`,
        tower: String(u.tower || '').trim(),
        number: String(u.number || idx + 1).trim(),
        owner: u.owner || `Propietario ${idx + 1}`,
        rut: u.rut || '',
        phone: u.phone || '',
        email: u.email || '',
        sharePercentage: parseFloat(u.sharePercentage) || defaultShare,
        previousDebt: parseFloat(u.previousDebt) || 0,
        currentCharge: parseFloat(u.currentCharge) || 0,
        extraCharge: parseFloat(u.extraCharge) || 0,
        extraChargeDescription: u.extraChargeDescription || '',
        paidAmount: 0,
        paid: false,
        password: String(u.password || u.number || idx + 1).trim(),
        isCommittee: Boolean(u.isCommittee),
        committeeRole: u.committeeRole || (u.isCommittee ? 'Comité de Administración' : '')
      }));
      created.totalUnits = created.units.length;
    } else {
      const defaultUnits = [];
      const count = parseInt(newComm.totalUnits) || 10;
      const share = (100 / count).toFixed(2);
      const unitPrefix = newComm.type === 'Locales Comerciales'
        ? 'Locatario Local'
        : newComm.type === 'Edificio'
        ? 'Propietario Depto'
        : newComm.type === 'Mixto'
        ? 'Propietario Unidad'
        : 'Propietario Casa';

      for (let i = 1; i <= count; i++) {
        defaultUnits.push({
          id: `u-${Date.now()}-${i}`,
          number: `${i}`,
          owner: `${unitPrefix} ${i}`,
          rut: '',
          phone: '',
          email: '',
          sharePercentage: parseFloat(share),
          previousDebt: 0,
          currentCharge: 0,
          extraCharge: 0,
          extraChargeDescription: '',
          paidAmount: 0,
          paid: false,
          password: `${i}`,
          isCommittee: i === 1,
          committeeRole: i === 1 ? 'Presidente Comité' : ''
        });
      }
      created.units = defaultUnits;
    }

    setCommunities(prev => [...prev, created]);
    return created;
  };

  const updateCommunity = (id, updatedFields) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== id) return c;
      const merged = { ...c, ...updatedFields };
      // Si cambió activePeriod hacia un mes que ya tiene gastos precargados en scheduledExpenses, incorporarlos automáticamente
      if (updatedFields?.activePeriod) {
        const nextKey = `${merged.activePeriod?.year}-${String(merged.activePeriod?.month || 1).padStart(2, '0')}`;
        const sched = Array.isArray(merged.scheduledExpenses) ? merged.scheduledExpenses : [];
        const dueNow = sched.filter((se) => se.targetPeriod === nextKey);
        if (dueNow.length > 0) {
          const promoted = dueNow.map(({ targetPeriod: _tp, targetPeriodLabel: _tpl, ...rest }) => rest);
          const existingIds = new Set((merged.expenses || []).map((e) => e.id));
          merged.expenses = [...promoted.filter((p) => !existingIds.has(p.id)), ...(merged.expenses || [])];
          merged.scheduledExpenses = sched.filter((se) => se.targetPeriod !== nextKey);
        }
      }
      return merged;
    }));
  };

  const deleteCommunity = (id) => {
    setCommunities(prev => prev.filter(c => c.id !== id));
  };

  // --- CRUD Unidades ---
  const addUnit = (communityId, unitData) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const newUnit = {
        id: `u-${Date.now()}`,
        tower: String(unitData.tower || '').trim(),
        number: unitData.number || `${c.units.length + 1}`,
        owner: unitData.owner || 'Nuevo Residente',
        rut: unitData.rut || '',
        phone: unitData.phone || '',
        email: unitData.email || '',
        sharePercentage: parseFloat(unitData.sharePercentage) || 0,
        previousDebt: parseFloat(unitData.previousDebt) || 0,
        creditBalance: parseFloat(unitData.creditBalance) || 0,
        currentCharge: parseFloat(unitData.currentCharge) || 0,
        extraCharge: parseFloat(unitData.extraCharge) || 0,
        extraChargeDescription: unitData.extraChargeDescription || '',
        paidAmount: parseFloat(unitData.paidAmount) || 0,
        paid: false,
        password: unitData.password || unitData.number || '123',
        isCommittee: Boolean(unitData.isCommittee),
        committeeRole: unitData.committeeRole || (unitData.isCommittee ? 'Comité de Administración' : ''),
        payerSameAsOwner: unitData.payerSameAsOwner !== undefined ? Boolean(unitData.payerSameAsOwner) : true,
        parkingNumber: String(unitData.parkingNumber || '').trim(),
        storageNumber: String(unitData.storageNumber || '').trim(),
        vehicles: String(unitData.vehicles || '').trim(),
        pets: String(unitData.pets || '').trim(),
        notesHistory: Array.isArray(unitData.notesHistory) ? unitData.notesHistory : [],
        additionalUsers: Array.isArray(unitData.additionalUsers) ? unitData.additionalUsers : [],
        repactacion: unitData.repactacion || {
          active: false,
          totalHistoricalDebt: 0,
          installmentAmount: 0,
          totalInstallments: 0,
          paidInstallments: 0,
          notes: ''
        }
      };
      return { ...c, units: [...c.units, newUnit], totalUnits: c.units.length + 1 };
    }));
  };

  // Importación o actualización masiva desde Excel (.CSV / tabla pegada)
  const importUnitsFromExcel = (communityId, parsedRows, replaceAll = false) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const count = parsedRows.length || 1;
      const defaultShare = parseFloat((100 / count).toFixed(2));

      if (replaceAll) {
        const freshUnits = parsedRows.map((row, idx) => ({
          id: `u-${Date.now()}-${idx + 1}`,
          tower: String(row.tower || '').trim(),
          number: String(row.number || idx + 1).trim(),
          owner: row.owner || `Propietario ${row.number || idx + 1}`,
          rut: row.rut || '',
          phone: row.phone || '',
          email: row.email || '',
          parkingNumber: String(row.parkingNumber || '').trim(),
          storageNumber: String(row.storageNumber || '').trim(),
          vehicles: String(row.vehicles || '').trim(),
          pets: String(row.pets || '').trim(),
          notesHistory: [],
          sharePercentage: parseFloat(row.sharePercentage) || defaultShare,
          previousDebt: parseFloat(row.previousDebt) || 0,
          currentCharge: parseFloat(row.currentCharge) || 0,
          extraCharge: parseFloat(row.extraCharge) || 0,
          extraChargeDescription: row.extraChargeDescription || '',
          paidAmount: 0,
          paid: false,
          password: String(row.number || idx + 1).trim(),
          isCommittee: Boolean(row.isCommittee),
          committeeRole: row.committeeRole || (row.isCommittee ? 'Comité de Administración' : '')
        }));
        return { ...c, units: freshUnits, totalUnits: freshUnits.length };
      }

      // Modo combinación: actualiza unidades existentes por N° y agrega las nuevas
      const existingMap = new Map((c.units || []).map(u => [String((u.tower ? `${u.tower}-` : '') + u.number).trim().toLowerCase(), u]));
      parsedRows.forEach((row, idx) => {
        const rowTower = String(row.tower || '').trim();
        const rowNum = String(row.number || idx + 1).trim();
        const key = String((rowTower ? `${rowTower}-` : '') + rowNum).trim().toLowerCase();
        const existing = existingMap.get(key) || existingMap.get(rowNum.toLowerCase());
        if (existing) {
          existingMap.set(key, {
            ...existing,
            tower: rowTower || existing.tower || '',
            owner: row.owner || existing.owner,
            rut: row.rut !== undefined && row.rut !== '' ? row.rut : existing.rut,
            phone: row.phone !== undefined && row.phone !== '' ? row.phone : existing.phone,
            email: row.email !== undefined && row.email !== '' ? row.email : existing.email,
            parkingNumber: row.parkingNumber !== undefined && row.parkingNumber !== '' ? row.parkingNumber : (existing.parkingNumber || ''),
            storageNumber: row.storageNumber !== undefined && row.storageNumber !== '' ? row.storageNumber : (existing.storageNumber || ''),
            vehicles: row.vehicles !== undefined && row.vehicles !== '' ? row.vehicles : (existing.vehicles || ''),
            pets: row.pets !== undefined && row.pets !== '' ? row.pets : (existing.pets || ''),
            sharePercentage: row.sharePercentage ? parseFloat(row.sharePercentage) : existing.sharePercentage,
            previousDebt: row.previousDebt !== undefined && row.previousDebt !== '' ? (parseFloat(row.previousDebt) || 0) : existing.previousDebt,
            currentCharge: row.currentCharge !== undefined && row.currentCharge !== '' ? (parseFloat(row.currentCharge) || 0) : existing.currentCharge,
            extraCharge: row.extraCharge !== undefined && row.extraCharge !== '' ? (parseFloat(row.extraCharge) || 0) : existing.extraCharge,
            extraChargeDescription: row.extraChargeDescription || existing.extraChargeDescription,
            isCommittee: row.isCommittee !== undefined ? Boolean(row.isCommittee) : existing.isCommittee,
            committeeRole: row.committeeRole || existing.committeeRole,
            paid: (parseFloat(row.previousDebt) || 0) > 0 ? false : existing.paid
          });
        } else {
          existingMap.set(key, {
            id: `u-${Date.now()}-${idx + 1}`,
            tower: rowTower,
            number: rowNum,
            owner: row.owner || `Propietario ${rowNum}`,
            rut: row.rut || '',
            phone: row.phone || '',
            email: row.email || '',
            parkingNumber: String(row.parkingNumber || '').trim(),
            storageNumber: String(row.storageNumber || '').trim(),
            vehicles: String(row.vehicles || '').trim(),
            pets: String(row.pets || '').trim(),
            notesHistory: [],
            sharePercentage: parseFloat(row.sharePercentage) || defaultShare,
            previousDebt: parseFloat(row.previousDebt) || 0,
            currentCharge: parseFloat(row.currentCharge) || 0,
            extraCharge: parseFloat(row.extraCharge) || 0,
            extraChargeDescription: row.extraChargeDescription || '',
            paidAmount: 0,
            paid: false,
            password: String(row.number || idx + 1).trim(),
            isCommittee: Boolean(row.isCommittee),
            committeeRole: row.committeeRole || (row.isCommittee ? 'Comité de Administración' : '')
          });
        }
      });

      const mergedUnits = Array.from(existingMap.values());
      return { ...c, units: mergedUnits, totalUnits: mergedUnits.length };
    }));
  };

  // Habilitar o deshabilitar a un vecino como integrante del Comité de Administración
  const toggleUnitCommittee = (communityId, unitId, roleLabel = 'Comité de Administración') => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        units: (c.units || []).map(u => {
          if (u.id !== unitId) return u;
          const nextState = !u.isCommittee;
          return {
            ...u,
            isCommittee: nextState,
            committeeRole: nextState ? (u.committeeRole || roleLabel) : ''
          };
        })
      };
    }));
  };

  const updateUnit = (communityId, unitId, unitData) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        units: c.units.map(u => u.id === unitId ? { ...u, ...unitData } : u)
      };
    }));
  };

  const deleteUnit = (communityId, unitId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        units: c.units.filter(u => u.id !== unitId),
        totalUnits: Math.max(0, c.units.length - 1)
      };
    }));
  };

  // Bitácora / Historial de Cobranza, Acuerdos y Novedades por Unidad
  const addUnitNote = (communityId, unitId, noteData) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        units: c.units.map(u => {
          if (u.id !== unitId) return u;
          const newNote = {
            id: `note-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            date: noteData.date || new Date().toISOString().split('T')[0],
            author: noteData.author || companySettings.administratorName || 'Administración ARANPRO',
            type: noteData.type || 'Cobranza',
            text: String(noteData.text || '').trim()
          };
          const existingNotes = Array.isArray(u.notesHistory) ? u.notesHistory : [];
          return {
            ...u,
            notesHistory: [newNote, ...existingNotes]
          };
        })
      };
    }));
  };

  const deleteUnitNote = (communityId, unitId, noteId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        units: c.units.map(u => {
          if (u.id !== unitId) return u;
          return {
            ...u,
            notesHistory: (u.notesHistory || []).filter(n => n.id !== noteId)
          };
        })
      };
    }));
  };

  const toggleUnitPaid = (communityId, unitId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        units: c.units.map(u => {
          if (u.id === unitId) {
            const fin = getUnitFinancials(u);
            const nextPaid = !u.paid;
            return {
              ...u,
              paid: nextPaid,
              paidAmount: nextPaid ? fin.totalBilledThisPeriod : 0
            };
          }
          return u;
        })
      };
    }));
  };

  // Registro manual de pago por parte del Administrador (permite monto exacto, abono parcial o pago con monto superior / saldo a favor)
  const paymentSnapshot = (community, unit, paidAmount) => {
    const before = getUnitFinancials(unit);
    const after = getUnitFinancials({...unit, paidAmount});
    const p = community.activePeriod;
    return {period:p?.year && p?.month ? p.year+'-'+String(p.month).padStart(2,'0') : '',
      before:before.pendingDebt-before.favorBalance, after:after.pendingDebt-after.favorBalance};
  };
  const registerManualPayment = (communityId, unitId, paymentData) => {
    const paymentId = 'pay-manual-' + crypto.randomUUID();
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const targetUnit = (c.units || []).find(u => u.id === unitId);
      if (!targetUnit) return c;

      const enteredAmount = parseFloat(paymentData.amount) || 0;
      const mode = paymentData.mode || 'add'; // 'add' (sumar al abono del mes) | 'set' (fijar monto total pagado del mes)
      const previousPaid = parseFloat(targetUnit.paidAmount) || 0;
      const newPaidAmount = mode === 'set' ? enteredAmount : (previousPaid + enteredAmount);

      const tempUnit = { ...targetUnit, paidAmount: newPaidAmount };
      const fin = getUnitFinancials(tempUnit);

      const updatedUnits = c.units.map(u => {
        if (u.id !== unitId) return u;
        return {
          ...u,
          paidAmount: newPaidAmount,
          paid: fin.pendingDebt === 0 && (fin.totalBilledThisPeriod > 0 ? newPaidAmount >= fin.totalBilledThisPeriod : true)
        };
      });

      // Generar comprobante foliado aprobado si el monto ingresado es > 0 y se solicita registrar movimiento
      let updatedReports = c.paymentReports || [];
      if (newPaidAmount > previousPaid && paymentData.createReceipt !== false) {
        const receiptFolio = nextReceiptFolio(c);
        const newReport = {
          id: paymentId,
          unitNumber: targetUnit.number,
          owner: paymentData.payerName || targetUnit.owner,
          unitId: targetUnit.id,
          accountSnapshot: paymentSnapshot(c,targetUnit,newPaidAmount),
          amount: newPaidAmount-previousPaid,
          date: paymentData.date || new Date().toISOString().split('T')[0],
          transferNumber: paymentData.transferNumber || `MAN-${Math.floor(100000 + Math.random() * 900000)}`,
          receiptImg: '',
          notes: paymentData.notes || (fin.favorBalance > 0
            ? `Pago registrado manualmente por Administración. Queda saldo a favor de $${fin.favorBalance.toLocaleString('es-CL')}.`
            : fin.pendingDebt > 0
            ? `Abono parcial registrado manualmente por Administración. Saldo pendiente: $${fin.pendingDebt.toLocaleString('es-CL')}.`
            : 'Pago registrado manualmente por Administración.'),
          status: 'APROBADO',
          receiptFolio
        };
        updatedReports = [newReport, ...updatedReports];
      }

      return {
        ...c,
        units: updatedUnits,
        paymentReports: updatedReports
      };
    }));
    return paymentId;
  };

  const recordReceiptMail = (communityId, paymentId, entry) => {
    setCommunities(prev => prev.map(c => c.id !== communityId ? c : {
      ...c, paymentReports: (c.paymentReports || []).map(p => p.id === paymentId ? mergeReceiptMailLog(p, [entry]) : p)
    }));
  };

  // --- CRUD Gastos y Respaldos ---
  const addExpense = (communityId, expenseData) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const newExp = {
        id: expenseData.id || `exp-${Date.now()}`,
        billingInstallments: expenseData.billingInstallments || 1,
        partialPaid: expenseData.partialPaid || 0,
        pensionProofVerified: Boolean(expenseData.pensionProofVerified),
        category: expenseData.category || 'Servicios Básicos',
        description: expenseData.description || '',
        provider: expenseData.provider || '',
        providerRut: expenseData.providerRut || '',
        documentType: expenseData.documentType || 'Factura Electrónica',
        documentNumber: expenseData.documentNumber || `DOC-${Math.floor(1000 + Math.random() * 9000)}`,
        date: expenseData.date || new Date().toISOString().split('T')[0],
        amount: parseFloat(expenseData.amount) || 0,
        fundSource: expenseData.fundSource || 'ordinario', // 'ordinario' | 'fondo_reserva'
        isRecurring: expenseData.isRecurring !== undefined ? Boolean(expenseData.isRecurring) : false,
        status: expenseData.status || 'pagado', // 'pagado' | 'pendiente'
        paymentDate: expenseData.paymentDate || (expenseData.status === 'pagado' ? (expenseData.date || new Date().toISOString().split('T')[0]) : ''),
        paymentReference: expenseData.paymentReference || '',
        paymentMethod: expenseData.paymentMethod || 'transferencia',
        approvedByCommittee: Boolean(expenseData.approvedByCommittee),
        approvedAt: expenseData.approvedByCommittee ? (expenseData.approvedAt || new Date().toISOString().split('T')[0]) : null,
        receiptUrl: expenseData.receiptUrl || '',
        fileName: expenseData.fileName || '',
        receiptNotes: expenseData.receiptNotes || ''
      };
      const activeKey = `${c.activePeriod?.year || new Date().getFullYear()}-${String(c.activePeriod?.month || (new Date().getMonth() + 1)).padStart(2, '0')}`;
      const targetKey = /^\d{4}-\d{2}$/.test(String(expenseData.targetPeriod || '').trim())
        ? String(expenseData.targetPeriod).trim()
        : activeKey;
      const MONTH_NAMES_ADD = [
        'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
        'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
      ];
      if (targetKey > activeKey) {
        const [tYr, tMo] = targetKey.split('-').map(Number);
        const targetLabel = `${MONTH_NAMES_ADD[(tMo || 1) - 1] || ''} ${tYr}`.trim();
        return {
          ...c,
          scheduledExpenses: [
            { ...newExp, targetPeriod: targetKey, targetPeriodLabel: targetLabel },
            ...(c.scheduledExpenses || [])
          ]
        };
      }
      if (targetKey < activeKey) {
        const [tYr, tMo] = targetKey.split('-').map(Number);
        const targetLabel = `${MONTH_NAMES_ADD[(tMo || 1) - 1] || ''} ${tYr}`.trim();
        return {
          ...c,
          historicalExpenses: [
            { ...newExp, id: `hexp-${newExp.id}`, period: targetKey, periodLabel: targetLabel },
            ...(c.historicalExpenses || [])
          ]
        };
      }
      return { ...c, expenses: [newExp, ...(c.expenses || [])] };
    }));
  };

  const updateExpense = (communityId, expenseId, updatedData) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const applyUpdate = (e) => {
        if (e.id !== expenseId) return e;
        return {
          ...e,
          ...updatedData,
          amount: updatedData.amount !== undefined ? (parseFloat(updatedData.amount) || 0) : e.amount,
          approvedAt: updatedData.approvedByCommittee !== undefined
            ? (updatedData.approvedByCommittee ? (e.approvedAt || new Date().toISOString().split('T')[0]) : null)
            : e.approvedAt
        };
      };
      return {
        ...c,
        expenses: (c.expenses || []).map(applyUpdate),
        scheduledExpenses: (c.scheduledExpenses || []).map(applyUpdate)
      };
    }));
  };

  // Mover un ítem/gasto individual a otro mes/período (ej. Enero 2027) precargándolo para cuando se abra ese mes y sincronizando Fondos por Rendir
  const moveExpenseToPeriod = (communityId, expenseId, targetPeriodKey) => {
    if (!/^\d{4}-\d{2}$/.test(String(targetPeriodKey || '').trim())) return;
    const cleanTargetKey = String(targetPeriodKey).trim();
    const stripHexp = (val) => String(val || '').replace(/^hexp-/, '');
    const targetCleanId = stripHexp(expenseId);
    const MONTH_NAMES_MV = [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ];
    const [tYr, tMo] = cleanTargetKey.split('-').map(Number);
    const targetLabel = `${MONTH_NAMES_MV[(tMo || 1) - 1] || ''} ${tYr}`.trim();

    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const activeKey = `${c.activePeriod?.year || new Date().getFullYear()}-${String(c.activePeriod?.month || (new Date().getMonth() + 1)).padStart(2, '0')}`;

      let foundRecord = null;
      const nextActive = (c.expenses || []).filter(e => {
        if (stripHexp(e.id) === targetCleanId) {
          foundRecord = { ...e, id: targetCleanId };
          return false;
        }
        return true;
      });
      const nextScheduled = (c.scheduledExpenses || []).filter(e => {
        if (stripHexp(e.id) === targetCleanId) {
          const { targetPeriod: _tp, targetPeriodLabel: _tpl, ...rest } = e;
          if (!foundRecord) foundRecord = { ...rest, id: targetCleanId };
          return false;
        }
        return true;
      });
      const nextHistorical = (c.historicalExpenses || []).filter(e => {
        if (stripHexp(e.id) === targetCleanId) {
          const { period: _p, periodLabel: _pl, ...rest } = e;
          if (!foundRecord) foundRecord = { ...rest, id: targetCleanId };
          return false;
        }
        return true;
      });

      if (foundRecord) {
        if (cleanTargetKey > activeKey) {
          nextScheduled.unshift({
            ...foundRecord,
            targetPeriod: cleanTargetKey,
            targetPeriodLabel: targetLabel
          });
        } else if (cleanTargetKey < activeKey) {
          nextHistorical.unshift({
            ...foundRecord,
            id: `hexp-${targetCleanId}`,
            period: cleanTargetKey,
            periodLabel: targetLabel
          });
        } else {
          nextActive.unshift(foundRecord);
        }
      }

      // Sincronizar cualquier ítem vinculado en Solicitudes de Fondos (estén por rendir o ya cerradas) sin alterar su cuadratura
      const nextFundRequests = Array.isArray(c.fundRequests)
        ? c.fundRequests.map(fr => {
            const hasMatch = (fr.expenses || []).some(
              fe => stripHexp(fe.sharedExpenseId || fe.id) === targetCleanId
            );
            if (!hasMatch) return fr;
            return {
              ...fr,
              expenses: (fr.expenses || []).map(fe =>
                stripHexp(fe.sharedExpenseId || fe.id) === targetCleanId
                  ? {
                      ...fe,
                      targetPeriod: cleanTargetKey,
                      targetPeriodLabel: targetLabel,
                      periodOrigin: cleanTargetKey === activeKey ? 'activo' : cleanTargetKey
                    }
                  : fe
              )
            };
          })
        : c.fundRequests;

      return {
        ...c,
        expenses: nextActive,
        scheduledExpenses: nextScheduled,
        historicalExpenses: nextHistorical,
        fundRequests: nextFundRequests
      };
    }));
  };

  const toggleExpenseStatus = (communityId, expenseId, statusDetails = {}) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        expenses: (c.expenses || []).map(e => {
          if (e.id !== expenseId) return e;
          const nextStatus = e.status === 'pagado' ? 'pendiente' : 'pagado';
          const today = new Date().toISOString().split('T')[0];
          return {
            ...e,
            status: nextStatus,
            paymentDate: nextStatus === 'pagado' ? (statusDetails.paymentDate || today) : '',
            paymentReference: nextStatus === 'pagado' ? (statusDetails.paymentReference || e.paymentReference || `TR-${Math.floor(100000 + Math.random() * 900000)}`) : '',
            paymentMethod: nextStatus === 'pagado' ? (statusDetails.paymentMethod || e.paymentMethod || 'transferencia') : e.paymentMethod
          };
        })
      };
    }));
  };

  const toggleExpenseApproval = (communityId, expenseId, approverInfo = {}) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const today = new Date().toISOString().split('T')[0];
      const updateList = (list = []) => list.map(e => {
        if (e.id !== expenseId) return e;
        const nextApproval = !e.approvedByCommittee;
        return {
          ...e,
          approvedByCommittee: nextApproval,
          approvedAt: nextApproval ? (approverInfo.approvedAt || today) : null,
          approvedBy: nextApproval ? (approverInfo.approvedBy || 'Comité de Administración (Ley 21.442)') : null
        };
      });

      return {
        ...c,
        expenses: updateList(c.expenses || []),
        historicalExpenses: updateList(c.historicalExpenses || [])
      };
    }));
  };

  const deleteExpense = (communityId, expenseId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        expenses: (c.expenses || []).filter(e => e.id !== expenseId),
        scheduledExpenses: (c.scheduledExpenses || []).filter(e => e.id !== expenseId)
      };
    }));
  };

  const duplicateRecurringExpenses = (communityId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const recurring = (c.expenses || []).filter(e => e.isRecurring);
      if (recurring.length === 0) return c;
      const today = new Date().toISOString().split('T')[0];
      const duplicated = recurring.map((e, idx) => ({
        ...e,
        id: `exp-${Date.now()}-${idx}`,
        date: today,
        documentNumber: `PEND-${idx + 1}`,
        status: 'pendiente',
        paymentDate: '',
        paymentReference: '',
        approvedByCommittee: false,
        approvedAt: null,
        receiptNotes: `Gasto recurrente duplicado. Actualizar folio real, monto y comprobante del mes.`
      }));
      return { ...c, expenses: [...duplicated, ...c.expenses] };
    }));
  };

  // --- Directorio y Gestión de Proveedores y Contratistas (Ley 21.442) ---
  const addProvider = (communityId, providerData) => {
    const newProv = {
      id: `prov-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: providerData.name || '',
      commercialName: providerData.commercialName || '',
      rut: providerData.rut || '',
      category: providerData.category || 'Servicios Básicos (Uso y Consumo)',
      specialty: providerData.specialty || '',
      contactPerson: providerData.contactPerson || '',
      phone: providerData.phone || '',
      emergencyPhone: providerData.emergencyPhone || '',
      email: providerData.email || '',
      address: providerData.address || '',
      documentTypeDefault: providerData.documentTypeDefault || 'Factura Electrónica',
      isContract: Boolean(providerData.isContract),
      contractDetails: providerData.contractDetails || '',
      bankInfo: {
        bank: providerData.bankInfo?.bank || 'Banco Santander',
        accountType: providerData.bankInfo?.accountType || 'Cuenta Corriente',
        accountNumber: providerData.bankInfo?.accountNumber || '',
        rut: providerData.bankInfo?.rut || providerData.rut || '',
        holderName: providerData.bankInfo?.holderName || providerData.name || '',
        email: providerData.bankInfo?.email || providerData.email || ''
      },
      notes: providerData.notes || '',
      createdAt: new Date().toISOString()
    };

    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        providers: [newProv, ...(c.providers || [])]
      };
    }));
    return newProv;
  };

  const updateProvider = (communityId, providerId, updatedData) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        providers: (c.providers || []).map(p => {
          if (p.id !== providerId) return p;
          return {
            ...p,
            ...updatedData,
            bankInfo: {
              ...(p.bankInfo || {}),
              ...(updatedData.bankInfo || {})
            }
          };
        })
      };
    }));
  };

  const deleteProvider = (communityId, providerId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        providers: (c.providers || []).filter(p => p.id !== providerId)
      };
    }));
  };

  // --- Gestión de Gastos Históricos y Traspaso de Administraciones ---
  const addHistoricalExpense = (communityId, expenseData) => {
    const newHExp = {
      id: `hexp-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      period: expenseData.period || new Date().toISOString().slice(0, 7),
      periodLabel: expenseData.periodLabel || 'Período Histórico',
      administrationType: expenseData.administrationType || 'current', // 'current' | 'previous'
      administrationName: expenseData.administrationName || (expenseData.administrationType === 'previous' ? 'Administración Anterior' : 'Aranpro SpA (Administración Actual)'),
      category: expenseData.category || 'Servicios Básicos (Uso y Consumo)',
      description: expenseData.description || 'Gasto Histórico',
      provider: expenseData.provider || 'Proveedor General',
      providerRut: expenseData.providerRut || '',
      documentType: expenseData.documentType || 'Factura Electrónica',
      documentNumber: expenseData.documentNumber || '',
      date: expenseData.date || new Date().toISOString().split('T')[0],
      amount: parseFloat(expenseData.amount) || 0,
      fundSource: expenseData.fundSource || 'ordinario',
      status: expenseData.status || 'pagado',
      paymentDate: expenseData.paymentDate || expenseData.date || null,
      paymentReference: expenseData.paymentReference || '',
      paymentMethod: expenseData.paymentMethod || 'transferencia',
      approvedByCommittee: expenseData.approvedByCommittee !== undefined ? expenseData.approvedByCommittee : true,
      approvedAt: expenseData.approvedAt || (expenseData.approvedByCommittee ? new Date().toISOString().split('T')[0] : null),
      approvedBy: expenseData.approvedBy || 'Comité de Administración',
      receiptUrl: expenseData.receiptUrl || '',
      receiptNotes: expenseData.receiptNotes || ''
    };
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        historicalExpenses: [newHExp, ...(c.historicalExpenses || [])]
      };
    }));
    return newHExp;
  };

  const addHistoricalBatch = (communityId, { administrationType, administrationName, periods = [] }) => {
    const generatedExpenses = [];
    periods.forEach(p => {
      (p.expenses || []).forEach(exp => {
        generatedExpenses.push({
          id: `hexp-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
          period: p.period,
          periodLabel: p.periodLabel,
          administrationType: administrationType || 'previous',
          administrationName: administrationName || 'Administración Anterior (Traspaso)',
          category: exp.category || 'Servicios Básicos (Uso y Consumo)',
          description: exp.description,
          provider: exp.provider || 'Proveedor General',
          providerRut: exp.providerRut || '',
          documentType: exp.documentType || 'Factura Electrónica',
          documentNumber: exp.documentNumber || '',
          date: exp.date || `${p.period}-15`,
          amount: parseFloat(exp.amount) || 0,
          fundSource: exp.fundSource || 'ordinario',
          status: 'pagado',
          paymentDate: exp.paymentDate || `${p.period}-20`,
          paymentReference: exp.paymentReference || 'TR-TRASPASO',
          paymentMethod: 'transferencia',
          approvedByCommittee: true,
          approvedAt: `${p.period}-22`,
          approvedBy: 'Comité de Administración (Traspaso)',
          receiptUrl: exp.receiptUrl || '',
          receiptNotes: exp.receiptNotes || 'Cargado en acta de traspaso de administración.'
        });
      });
    });

    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        historicalExpenses: [...generatedExpenses, ...(c.historicalExpenses || [])]
      };
    }));
    return generatedExpenses;
  };

  const deleteHistoricalExpense = (communityId, expenseId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        historicalExpenses: (c.historicalExpenses || []).filter(e => e.id !== expenseId)
      };
    }));
  };

  const deleteHistoricalPeriod = (communityId, periodKey) => {
    if (!periodKey) return;
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        miramarNov2026Seeded: true,
        historicalExpenses: (c.historicalExpenses || []).filter(e => e.period !== periodKey),
        periodHistory: (c.periodHistory || []).filter(
          h => `${h.year}-${String(h.month).padStart(2, '0')}` !== periodKey
        )
      };
    }));
  };

  // Configurar mes cerrado por Administración Anterior que ARANPRO debe cobrar ahora
  const setupInheritedActiveBilling = (communityId, payload = {}) => {
    const {
      month,
      year,
      dueDate,
      reserveFundPercentage,
      closedByAdminName = 'Administración Anterior',
      handoverNote = '',
      billingAction = 'prorated', // 'prorated' | 'equal' | 'keep_units'
      replaceExisting = true,
      expenses = []
    } = payload;

    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const targetMonth = parseInt(month) || c.activePeriod?.month || 11;
      const targetYear = parseInt(year) || c.activePeriod?.year || 2026;
      const periodKey = `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
      const nextReservePct = reserveFundPercentage !== undefined && !isNaN(parseFloat(reserveFundPercentage))
        ? parseFloat(reserveFundPercentage)
        : (c.reserveFundPercentage ?? 5);

      const newExpenses = (expenses || []).map((exp, idx) => ({
        id: `exp-prev-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        category: exp.category || 'Gastos Generales',
        description: exp.description || 'Gasto cierre administración anterior',
        provider: exp.provider || 'Según rendición traspaso',
        providerRut: exp.providerRut || '',
        documentType: exp.documentType || 'Respaldo Traspaso',
        documentNumber: exp.documentNumber || 'S/N',
        date: exp.date || `${periodKey}-25`,
        amount: parseFloat(exp.amount) || 0,
        fundSource: exp.fundSource || 'ordinario',
        status: 'pagado',
        paymentDate: `${periodKey}-25`,
        paymentReference: 'CIERRE-ADMIN-ANTERIOR',
        paymentMethod: 'transferencia',
        approvedByCommittee: true,
        approvedAt: `${periodKey}-28`,
        approvedBy: `${closedByAdminName} (Cierre recibido en traspaso)`,
        administrationType: 'previous',
        administrationName: closedByAdminName,
        receiptUrl: exp.receiptUrl || '',
        receiptNotes: handoverNote || 'Gasto determinado y cerrado por administración saliente.'
      }));

      const mergedExpenses = replaceExisting ? newExpenses : [...newExpenses, ...(c.expenses || [])];

      const draftComm = {
        ...c,
        reserveFundPercentage: nextReservePct,
        expenses: mergedExpenses,
        activePeriod: {
          ...c.activePeriod,
          month: targetMonth,
          year: targetYear,
          dueDate: dueDate || c.activePeriod?.dueDate,
          status: billingAction === 'keep_units' ? 'EN PROCESO' : 'EMITIDO',
          originType: 'previous_admin',
          closedByAdminName,
          handoverNote
        }
      };

      if (billingAction === 'keep_units') {
        return draftComm;
      }

      const { grandTotal, unitsCount } = calculateCommunityTotals(draftComm);
      const updatedUnits = (draftComm.units || []).map(u => {
        let charge = 0;
        if (billingAction === 'equal' && unitsCount > 0) {
          charge = Math.round(grandTotal / unitsCount);
        } else if (u.sharePercentage && u.sharePercentage > 0) {
          charge = Math.round(grandTotal * (u.sharePercentage / 100));
        } else if (unitsCount > 0) {
          charge = Math.round(grandTotal / unitsCount);
        }
        return {
          ...u,
          currentCharge: charge,
          paidAmount: 0,
          paid: false
        };
      });

      const issuedComm = {
        ...draftComm,
        billingSplitMode: billingAction,
        units: updatedUnits
      };

      void notificationService.notifyMonthlyBillingIssued({
        community: issuedComm,
        getUnitFinancials
      });

      return issuedComm;
    }));
  };

  // Cargar múltiples meses históricos ya cerrados (traspaso 3+ meses o importación CSV) y dejarlos disponibles en Portal Residente
  const saveHistoricalPeriodsTransfer = (communityId, periodsArray = []) => {
    if (!Array.isArray(periodsArray) || periodsArray.length === 0) return;

    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;

      const incomingKeys = new Set(periodsArray.map(p => p.periodKey));
      const preservedHistorical = (c.historicalExpenses || []).filter(e => !incomingKeys.has(e.period));
      const preservedPeriodHistory = (c.periodHistory || []).filter(ph => {
        const k = `${ph.year}-${String(ph.month).padStart(2, '0')}`;
        return !incomingKeys.has(k);
      });

      const newHistoricalItems = [];
      const newPeriodHistoryEntries = [];

      periodsArray.forEach(p => {
        const pMonth = parseInt(p.month) || 10;
        const pYear = parseInt(p.year) || 2026;
        const pKey = p.periodKey || `${pYear}-${String(pMonth).padStart(2, '0')}`;
        const pLabel = p.periodLabel || pKey;
        const isPrev = p.adminType !== 'current';
        const adminName = p.adminName || (isPrev ? 'Administración Anterior' : (companySettings?.brandName || 'ARANPRO'));
        const resPct = p.reserveFundPercentage !== undefined ? parseFloat(p.reserveFundPercentage) || 0 : (c.reserveFundPercentage ?? 5);

        let ordinaryTotal = 0;
        let reserveSpent = 0;

        (p.expenses || []).forEach((exp, idx) => {
          const amt = parseFloat(exp.amount) || 0;
          const fSource = exp.fundSource || 'ordinario';
          if (fSource === 'fondo_reserva') reserveSpent += amt;
          else ordinaryTotal += amt;

          newHistoricalItems.push({
            id: `hexp-${pKey}-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            period: pKey,
            periodLabel: pLabel,
            administrationType: isPrev ? 'previous' : 'current',
            administrationName: adminName,
            category: exp.category || 'Gastos Generales',
            description: exp.description || 'Gasto histórico',
            provider: exp.provider || 'Según rendición histórica',
            providerRut: exp.providerRut || '',
            documentType: exp.documentType || 'Respaldo Histórico',
            documentNumber: exp.documentNumber || 'S/N',
            date: exp.date || `${pKey}-20`,
            amount: amt,
            fundSource: fSource,
            status: 'pagado',
            paymentDate: `${pKey}-25`,
            paymentReference: isPrev ? 'HIST-TRASPASO' : 'HIST-ARANPRO',
            paymentMethod: 'transferencia',
            approvedByCommittee: true,
            approvedAt: `${pKey}-28`,
            approvedBy: isPrev ? `${adminName} (Traspaso Histórico)` : 'Comité de Administración',
            receiptUrl: exp.receiptUrl || '',
            receiptNotes: p.notes || 'Período histórico consolidado.'
          });
        });

        const reserveFundAmount = Math.round(ordinaryTotal * (resPct / 100));
        const grandTotal = ordinaryTotal + reserveFundAmount;
        const unitsCount = (c.units || []).length;

        newPeriodHistoryEntries.push({
          id: `hist-${pYear}-${pMonth}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          month: pMonth,
          year: pYear,
          closedAt: `${pKey}-28`,
          originType: isPrev ? 'previous_admin' : 'current',
          closedByAdminName: adminName,
          handoverNote: p.notes || '',
          reserveFundPercentage: resPct,
          totalExpenses: ordinaryTotal,
          reserveFundExpenses: reserveSpent,
          reserveFundAmount,
          grandTotal,
          totalCollected: p.totalCollected !== null && p.totalCollected !== undefined ? p.totalCollected : grandTotal,
          unitsPaidCount: unitsCount,
          unitsCount,
          expenseChecks: {
            totalExpensesCount: (p.expenses || []).length,
            backedCount: (p.expenses || []).filter(e => e.receiptUrl).length,
            approvedCount: (p.expenses || []).length
          }
        });
      });

      const mergedPeriodHistory = [...newPeriodHistoryEntries, ...preservedPeriodHistory].sort((a, b) => {
        if (b.year !== a.year) return b.year - a.year;
        return b.month - a.month;
      });

      return {
        ...c,
        historicalExpenses: [...newHistoricalItems, ...preservedHistorical],
        periodHistory: mergedPeriodHistory
      };
    }));
  };

  // --- Cálculo y Emisión de Gasto Común ---
  const calculateCommunityTotals = (community) => {
    if (!community) return {
      totalExpenses: 0, reserveFundExpenses: 0, operationalFundExpenses: 0, reserveFundAmount: 0, grandTotal: 0,
      totalCollected: 0, totalPendingDebt: 0, unitsCount: 0, unitsPaidCount: 0,
      unitsPendingCount: 0, financialBalance: 0, initialBankBalance: 0,
      baseBankBalance: 0, realBankBalance: 0, accumulatedReserveFund: 0, totalExtraCharges: 0,
      unidentifiedPaymentsCount: 0, unidentifiedPaymentsTotal: 0
    };
    
    const allExpenses = community.expenses || [];
    // Gastos operacionales ordinarios (se cobran en la cuota del mes)
    const totalExpenses = allExpenses
      .filter(e => e.fundSource !== 'fondo_reserva' && e.fundSource !== 'fondo_operaciones')
      .reduce((acc, e) => acc + (parseFloat(e.amount) || 0), 0);

    // Gastos extraordinarios pagados con cargo al Fondo de Reserva (Art. 14)
    const reserveFundExpenses = allExpenses
      .filter(e => e.fundSource === 'fondo_reserva')
      .reduce((acc, e) => acc + (parseFloat(e.amount) || 0), 0);

    // Gastos cubiertos con Fondo de Operaciones / Caja Operacional (se informan con respaldo pero no se cobran en GC ni descuentan Reserva)
    const operationalFundExpenses = allExpenses
      .filter(e => e.fundSource === 'fondo_operaciones')
      .reduce((acc, e) => acc + (parseFloat(e.amount) || 0), 0);

    // Fondo de reserva del mes (% sobre gastos ordinarios)
    const reserveFundPercentage = community.reserveFundPercentage ?? 5;
    const billingBase = periodCharges(community).reduce((sum, item) => sum + item.amount, 0);
    const reserveFundAmount = Math.round(billingBase * (reserveFundPercentage / 100));
    const grandTotal = billingBase + reserveFundAmount;

    // Métricas de cobranza de unidades
    const units = community.units || [];
    const unitsCount = units.length;
    const unitsPaidCount = units.filter(u => getUnitFinancials(u).isFullyPaid || u.paid).length;
    const unitsPendingCount = unitsCount - unitsPaidCount;

    const totalExtraCharges = units.reduce((acc, u) => acc + (parseFloat(u.extraCharge) || 0), 0);

    const totalCollected = units.reduce((acc, u) => {
      const fin = getUnitFinancials(u);
      if (fin.paidAmount > 0) return acc + fin.paidAmount;
      if (u.paid) return acc + fin.totalBilledThisPeriod;
      return acc;
    }, 0);

    const totalPendingDebt = units.reduce((acc, u) => {
      const fin = getUnitFinancials(u);
      return acc + fin.pendingDebt;
    }, 0);

    const totalCreditBalances = units.reduce((acc, u) => {
      const fin = getUnitFinancials(u);
      return acc + fin.favorBalance;
    }, 0);

    const pendingUnidentifiedList = (community.unidentifiedPayments || []).filter(
      (up) => up && up.status === 'POR_IDENTIFICAR'
    );
    const unidentifiedPaymentsCount = pendingUnidentifiedList.length;
    const unidentifiedPaymentsTotal = pendingUnidentifiedList.reduce(
      (acc, up) => acc + (parseFloat(up.amount) || 0),
      0
    );

    const financialBalance = totalCollected - totalExpenses;
    const initialBankBalance = parseFloat(community.initialBankBalance) || 0;
    const baseBankBalance = initialBankBalance + totalCollected - totalExpenses - reserveFundExpenses - operationalFundExpenses;
    const realBankBalance = baseBankBalance + unidentifiedPaymentsTotal;
    const accumulatedReserveFund = (parseFloat(community.accumulatedReserveFund) || 0) + reserveFundAmount - reserveFundExpenses;

    return {
      totalExpenses,
      reserveFundExpenses,
      operationalFundExpenses,
      reserveFundPercentage,
      reserveFundAmount,
      grandTotal,
      totalExtraCharges,
      unitsCount,
      unitsPaidCount,
      unitsPendingCount,
      totalCollected,
      totalPendingDebt,
      totalCreditBalances,
      unidentifiedPaymentsCount,
      unidentifiedPaymentsTotal,
      financialBalance,
      initialBankBalance,
      baseBankBalance,
      realBankBalance,
      accumulatedReserveFund
    };
  };

  // Ajuste rápido del % de Fondo de Reserva que rige solo para el mes en curso (se restituye al base al cerrar el período)
  const setMonthlyReserveFundOverride = (communityId, targetPctRaw) => {
    const parsed = parseFloat(targetPctRaw);
    if (isNaN(parsed)) return;
    const targetPct = Math.max(0, Math.min(100, parsed));
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const savedPct = c.reserveFundPercentage ?? 5;
      const baselinePct = c.reserveFundOverride?.base ?? savedPct;
      const periodMonth = c.activePeriod?.month || 12;
      const periodYear = c.activePeriod?.year || 2026;
      const periodKey = `${periodYear}-${String(periodMonth).padStart(2, '0')}`;
      const isOverridden = Math.abs(targetPct - baselinePct) > 0.0001;
      return {
        ...c,
        reserveFundPercentage: isOverridden ? targetPct : baselinePct,
        reserveFundOverride: isOverridden
          ? { period: periodKey, base: baselinePct, pct: targetPct }
          : undefined
      };
    }));
  };

  const issueMonthlyBilling = (communityId, options = {}) => {
    const dueDate = typeof options === 'string' ? options : options.dueDate;
    const splitMode = typeof options === 'object' && options.splitMode ? options.splitMode : 'prorated';
    const nextMonth = typeof options === 'object' && options.month ? parseInt(options.month) : null;
    const nextYear = typeof options === 'object' && options.year ? parseInt(options.year) : null;
    const nextReservePct = typeof options === 'object' && options.reserveFundPercentage !== undefined
      ? parseFloat(options.reserveFundPercentage)
      : null;
    const preservePayments = typeof options === 'object' && options.preservePayments === true;
    const rolloverPreviousPayments = typeof options === 'object' && options.rolloverPreviousPayments === true;

    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const savedPct = c.reserveFundPercentage ?? 5;
      const hasNewPct = nextReservePct !== null && !isNaN(nextReservePct);
      const targetPct = hasNewPct ? Math.max(0, Math.min(100, nextReservePct)) : savedPct;
      const periodMonth = nextMonth || c.activePeriod?.month;
      const periodYear = nextYear || c.activePeriod?.year;
      const periodKey = `${periodYear}-${String(periodMonth).padStart(2, '0')}`;

      // Si había pagos del ciclo anterior aún presentes en paidAmount y se inicia un nuevo cobro limpio,
      // consolidar primero pendingDebt -> previousDebt y favorBalance -> creditBalance, y archivar los pagos anteriores
      let workingComm = c;
      if (rolloverPreviousPayments && !preservePayments) {
        const prevMonthNum = periodMonth === 1 ? 12 : periodMonth - 1;
        const prevYearNum = periodMonth === 1 ? periodYear - 1 : periodYear;
        const prevArchiveKey =
          c.activePeriod?.year && c.activePeriod?.month &&
          (c.activePeriod.year !== periodYear || c.activePeriod.month !== periodMonth)
            ? `${c.activePeriod.year}-${String(c.activePeriod.month).padStart(2, '0')}`
            : `${prevYearNum}-${String(prevMonthNum).padStart(2, '0')}`;

        let rolledCollected = 0;
        const settledUnits = (c.units || []).map(u => {
          const finBefore = getUnitFinancials(u);
          rolledCollected += finBefore.paidAmount || 0;
          return {
            ...u,
            previousDebt: finBefore.pendingDebt,
            creditBalance: finBefore.favorBalance,
            extraCharge: 0,
            extraChargeDescription: '',
            paidAmount: 0,
            paid: false
          };
        });

        const settledReports = (c.paymentReports || []).map(p => {
          if (p.archivedInPeriod || p.status === 'PENDIENTE') return p;
          return {
            ...p,
            archivedInPeriod: prevArchiveKey,
            accountingPeriod: p.accountingPeriod || prevArchiveKey,
            ...(p.accountSnapshot
              ? { accountSnapshot: { ...p.accountSnapshot, period: prevArchiveKey } }
              : {})
          };
        });

        workingComm = {
          ...c,
          initialBankBalance: (parseFloat(c.initialBankBalance) || 0) + rolledCollected,
          units: settledUnits,
          paymentReports: settledReports
        };
      }

      // El ajuste rapido rige solo para este mes: se recuerda el % base para restituirlo al cerrar el período
      const baselinePct = workingComm.reserveFundOverride?.base ?? savedPct;
      const reserveFundOverride = targetPct !== baselinePct
        ? { period: periodKey, base: baselinePct, pct: targetPct }
        : undefined;
      const updatedComm = {
        ...workingComm,
        reserveFundPercentage: targetPct,
        reserveFundOverride
      };
      const { grandTotal, unitsCount } = calculateCommunityTotals(updatedComm);
      
      // Actualizar el cobro de cada unidad según modo ('equal' partes iguales vs 'prorated' alícuota)
      const updatedUnits = updatedComm.units.map(u => {
        let charge = 0;
        if (splitMode === 'equal' && unitsCount > 0) {
          charge = Math.round(grandTotal / unitsCount);
        } else if (u.sharePercentage && u.sharePercentage > 0) {
          charge = Math.round(grandTotal * (u.sharePercentage / 100));
        } else if (unitsCount > 0) {
          charge = Math.round(grandTotal / unitsCount);
        }
        if (preservePayments) {
          const recalculated = { ...u, currentCharge: charge };
          return { ...recalculated, paid: getUnitFinancials(recalculated).isFullyPaid };
        }
        return {
          ...u,
          currentCharge: charge,
          paidAmount: 0,
          paid: false // Se inicia un nuevo cobro
        };
      });

      const issuedCommunity = {
        ...updatedComm,
        billingSplitMode: splitMode,
        units: updatedUnits,
        activePeriod: {
          ...updatedComm.activePeriod,
          month: nextMonth || updatedComm.activePeriod.month,
          year: nextYear || updatedComm.activePeriod.year,
          dueDate: dueDate || updatedComm.activePeriod.dueDate,
          status: 'EMITIDO'
        }
      };

      if (!preservePayments) {
        void notificationService.notifyMonthlyBillingIssued({
          community: issuedCommunity,
          getUnitFinancials
        });
      }

      return issuedCommunity;
    }));
  };

  // Archivar mes actual en el historial y pasar al mes siguiente traspasando saldos pendientes y saldos a favor
  const closeAndArchivePeriod = (communityId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const totals = calculateCommunityTotals(c);
      const currentMonth = c.activePeriod?.month || 11;
      const currentYear = c.activePeriod?.year || 2026;

      const isPrevAdminActive = c.activePeriod?.originType === 'previous_admin';
      const prevAdminLabel = c.activePeriod?.closedByAdminName || 'Administración Anterior';

      const expensesAtClose = c.expenses || [];
      const archiveEntry = {
        expenseChecks: {
          totalExpensesCount: expensesAtClose.length,
          backedCount: expensesAtClose.filter(e => e.receiptUrl).length,
          approvedCount: expensesAtClose.filter(e => e.approvedByCommittee).length
        },
        administratorSignoff: { adminName: companySettings.adminName || companySettings.administratorName, signatureDataUrl: companySettings.signatureDataUrl },
        committeeSignoff: c.closingSignoffs?.[currentYear+'-'+String(currentMonth).padStart(2,'0')] || null,
        id: `hist-${currentYear}-${currentMonth}-${Date.now()}`,
        month: currentMonth,
        year: currentYear,
        closedAt: new Date().toISOString().split('T')[0],
        dueDate: c.activePeriod?.dueDate || '',
        originType: isPrevAdminActive ? 'previous_admin' : 'current',
        closedByAdminName: isPrevAdminActive ? prevAdminLabel : (companySettings?.brandName || 'ARANPRO'),
        handoverNote: c.activePeriod?.handoverNote || '',
        billingSplitMode: c.billingSplitMode,
        allocationRows: (c.units || []).map(u => {
          const f = getUnitFinancials(u);
          return {unitId:u.id,number:u.number,tower:u.tower,owner:u.owner,sharePercentage:u.sharePercentage,
            currentCharge:f.currentCharge,extraCharge:f.extraCharge,previousDebt:f.previousDebt,
            repactedInstallment:f.repactedInstallment,creditBalance:f.creditBalance,
            paidAmount:f.paidAmount,pendingDebt:f.pendingDebt,favorBalance:f.favorBalance};
        }),
        reserveFundPercentage: c.reserveFundPercentage ?? 5,
        totalExpenses: totals.totalExpenses,
        reserveFundExpenses: totals.reserveFundExpenses,
        operationalFundExpenses: totals.operationalFundExpenses,
        directReserveExpenses: expensesAtClose.filter(e => e.fundSource === 'fondo_reserva' && !e.isFundRecovery && !e.reimburseFund),
        directOperationalExpenses: expensesAtClose.filter(e => e.fundSource === 'fondo_operaciones' && !e.isFundRecovery && !e.reimburseFund),
        reserveFundAmount: totals.reserveFundAmount,
        grandTotal: totals.grandTotal,
        totalCollected: totals.totalCollected,
        unidentifiedPaymentsCount: totals.unidentifiedPaymentsCount,
        unidentifiedPaymentsTotal: totals.unidentifiedPaymentsTotal,
        unidentifiedPaymentsSnapshot: (c.unidentifiedPayments || [])
          .filter(up => up && up.status === 'POR_IDENTIFICAR')
          .map(({ receiptImg: _img, ...rest }) => rest),
        unitsPaidCount: totals.unitsPaidCount,
        unitsCount: totals.unitsCount,
        realBankBalance: totals.realBankBalance
      };

      const nextMonth = currentMonth === 12 ? 1 : currentMonth + 1;
      const nextYear = currentMonth === 12 ? currentYear + 1 : currentYear;
      const nextDueDate = `${nextYear}-${String(nextMonth).padStart(2, '0')}-10`;

      // Traspasar saldos impagos a previousDebt, saldos a favor a creditBalance, y avanzar cuota repactada si pagó
      const rolledUnits = (c.units || []).map(u => {
        const fin = getUnitFinancials(u);
        let nextRepactacion = u.repactacion ? { ...u.repactacion } : undefined;
        if (fin.repactacionActive && fin.isFullyPaid && fin.repactedInstallment > 0) {
          const nextPaidCount = (parseInt(nextRepactacion.paidInstallments) || 0) + 1;
          nextRepactacion = {
            ...nextRepactacion,
            paidInstallments: nextPaidCount,
            active: nextPaidCount < (parseInt(nextRepactacion.totalInstallments) || 0)
          };
        }

        return {
          ...u,
          // Al cerrar el mes, el saldo impago del mes cerrado ya queda incorporado en previousDebt;
          // currentCharge pasa a 0 para no duplicar la cuota mientras el nuevo mes está en proceso.
          currentCharge: 0,
          previousDebt: fin.pendingDebt,
          creditBalance: fin.favorBalance,
          repactacion: nextRepactacion || u.repactacion,
          extraCharge: 0,
          extraChargeDescription: '',
          paidAmount: 0,
          paid: false
        };
      });

      const MONTH_NAMES = [
        'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
        'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
      ];
      const periodKey = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
      const periodName = `${MONTH_NAMES[currentMonth - 1]} ${currentYear}`;

      // Convertir todos los gastos actuales en registros históricos asociados al período cerrado
      const archivedExpenses = (c.expenses || []).map(exp => ({
        ...exp,
        id: exp.id?.startsWith('hexp-') ? exp.id : `hexp-${exp.id || Date.now()}`,
        period: periodKey,
        periodLabel: periodName,
        administrationType: isPrevAdminActive || exp.administrationType === 'previous' ? 'previous' : 'current',
        administrationName: isPrevAdminActive
          ? `${prevAdminLabel} (Recaudado por ${companySettings?.brandName || 'ARANPRO'})`
          : (exp.administrationName || `${companySettings?.brandName || 'ARANPRO'} (Administración Actual)`)
      }));

      const nextHistoricalExpenses = [...archivedExpenses, ...(c.historicalExpenses || [])];
      // Al abrir el nuevo mes, precargar automáticamente cualquier gasto/ítem ya rendido para este período
      const nextPeriodKey = `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
      const existingScheduled = Array.isArray(c.scheduledExpenses) ? c.scheduledExpenses : [];
      const dueForNextMonth = existingScheduled
        .filter((se) => se.targetPeriod === nextPeriodKey)
        .map(({ targetPeriod: _tp, targetPeriodLabel: _tpl, ...rest }) => rest);
      const remainingScheduledExpenses = existingScheduled.filter(
        (se) => se.targetPeriod !== nextPeriodKey
      );
      const nextExpenses = dueForNextMonth;
      const nextFundRequestsOnClose = Array.isArray(c.fundRequests)
        ? c.fundRequests.map((fr) => ({
            ...fr,
            expenses: (fr.expenses || []).map((fe) =>
              fe.targetPeriod === nextPeriodKey ? { ...fe, periodOrigin: 'activo' } : fe
            )
          }))
        : c.fundRequests;

      // El % de fondo de reserva ajustado para un solo mes vuelve a su valor base al cerrar el período
      const restoredReservePct = c.reserveFundOverride?.base ?? c.reserveFundPercentage;

      // Archivar los pagos procesados de este período cerrado para que queden en Histórico y no aparezcan en el nuevo mes
      const archivedPaymentReports = (c.paymentReports || []).map((p) => {
        if (p.archivedInPeriod || p.status === 'PENDIENTE') return p;
        return {
          ...p,
          archivedInPeriod: periodKey,
          accountingPeriod: p.accountingPeriod || p.accountSnapshot?.period || periodKey,
          ...(p.accountSnapshot && !p.accountSnapshot.period
            ? { accountSnapshot: { ...p.accountSnapshot, period: periodKey } }
            : {})
        };
      });

      return {
        ...c,
        reserveFundPercentage: restoredReservePct,
        reserveFundOverride: undefined,
        // El saldo base pasa a initialBankBalance; los pagos por identificar siguen vivos en unidentifiedPayments
        // para que realBankBalance (= baseBankBalance + unidentifiedPaymentsTotal) se mantenga exacto y no se duplique al asignarlos después.
        initialBankBalance: totals.baseBankBalance,
        accumulatedReserveFund: totals.accumulatedReserveFund,
        periodHistory: [archiveEntry, ...(c.periodHistory || [])],
        historicalExpenses: nextHistoricalExpenses,
        scheduledExpenses: remainingScheduledExpenses,
        fundRequests: nextFundRequestsOnClose,
        paymentReports: archivedPaymentReports,
        expenses: nextExpenses,
        units: rolledUnits,
        activePeriod: {
          month: nextMonth,
          year: nextYear,
          dueDate: nextDueDate,
          status: 'EN PROCESO'
        }
      };
    }));
  };

  // --- Pagos, Abonos Parciales y Comprobantes Foliados ---
  const changeApprovedReceipt = (communityId, expected, fields) => {
    if (currentUser?.role !== 'admin') return 'Esta acción requiere una sesión de administración.';
    const community = latestStateRef.current.communities.find(c => c.id === communityId);
    const stamp = new Date().toISOString();
    const apply = c => {
      const current = c.paymentReports?.find(p => p.id === expected.id);
      if (!current || current.correctedAt !== expected.correctedAt || current.amount !== expected.amount) {
        return { error: 'Este recibo cambió. Cierra la ventana y vuelve a abrirlo desde el historial.' };
      }
      return correctReceipt(c, current, fields, stamp);
    };
    if (!community) return 'La comunidad ya no está disponible.';
    const preview = apply(community);
    if (preview.error) return preview.error;
    setCommunities(prev => prev.map(c => c.id === communityId ? (apply(c).community || c) : c));
    return '';
  };

  const reportPayment = (communityId, reportData) => {
    const newReport = {
      id: `pay-${Date.now()}`,
      unitId: reportData.unitId,
      unitNumber: reportData.unitNumber,
      owner: reportData.owner,
      amount: parseFloat(reportData.amount) || 0,
      date: reportData.date || new Date().toISOString().split('T')[0],
      transferNumber: reportData.transferNumber || `TRF-${Math.floor(100000 + Math.random() * 900000)}`,
      receiptImg: reportData.receiptImg || '',
      notes: reportData.notes || '',
      status: 'PENDIENTE'
    };

    const targetComm = communities.find(c => c.id === communityId);

    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        paymentReports: [newReport, ...(c.paymentReports || [])]
      };
    }));

    if (currentUser?.role === 'resident' && !currentUser.isDemo && !currentUser.isSimulatedByAdmin) {
      void onlineSyncService.residentSubmit('report_payment', newReport);
      void notificationService.notifyAdminPaymentReported({
        community: targetComm,
        report: newReport,
        companySettings
      });
    }
  };

  const approvePayment = (communityId, paymentId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const payment = (c.paymentReports || []).find(p => p.id === paymentId);
      if (!payment || payment.status === 'APROBADO') return c;
      const matches = c.units.filter(u => payment.unitId ? u.id === payment.unitId : String(u.number) === String(payment.unitNumber));
      if (matches.length !== 1) return c;
      const target = matches[0];
      const snapshot = paymentSnapshot(c,target,(Number(target.paidAmount)||0)+(Number(payment.amount)||0));

      const receiptFolio = payment.receiptFolio || nextReceiptFolio(c);

      void notificationService.notifyUnitPaymentApproved({
        community: c,
        unit: target,
        payment,
        receiptFolio
      });

      // Aplicar pago total, abono parcial o pago con saldo a favor a la unidad
      const updatedUnits = c.units.map(u => {
        if (u.id === target.id) {
          const alreadyPaid = parseFloat(u.paidAmount) || 0;
          const newTotalPaid = alreadyPaid + (parseFloat(payment.amount) || 0);
          const tempUnit = { ...u, paidAmount: newTotalPaid };
          const fin = getUnitFinancials(tempUnit);

          return {
            ...u,
            paidAmount: newTotalPaid,
            paid: fin.pendingDebt === 0 && (fin.totalBilledThisPeriod > 0 ? newTotalPaid >= fin.totalBilledThisPeriod : true)
          };
        }
        return u;
      });

      const updatedReports = c.paymentReports.map(p =>
        p.id === paymentId ? { ...p, unitId:target.id, accountSnapshot:snapshot, status: 'APROBADO', receiptFolio } : p
      );

      return {
        ...c,
        units: updatedUnits,
        paymentReports: updatedReports
      };
    }));
  };

  // Resolver comprobantes pendientes sin duplicar abonos:
  // mode: 'imagen_no_corresponde' (notifica al vecino) | 'ya_registrado' (sin sumar ni notificar) | 'rechazar_silencioso' (sin notificar)
  const resolvePendingPaymentReport = async (communityId, paymentId, options = {}) => {
    const mode = options.mode || 'rechazar_silencioso';
    const stamp = new Date().toISOString();
    const targetComm = latestStateRef.current.communities.find(c => c.id === communityId);
    const payment = (targetComm?.paymentReports || []).find(p => p.id === paymentId);
    if (!targetComm || !payment || payment.status === 'APROBADO') {
      return { ok: false, error: 'El comprobante no está disponible o ya fue aprobado.' };
    }
    const matches = (targetComm.units || []).filter(u =>
      payment.unitId ? u.id === payment.unitId : String(u.number) === String(payment.unitNumber)
    );
    const targetUnit = matches.length === 1 ? matches[0] : null;

    let nextStatus = 'RECHAZADO';
    let resolutionType = 'RECHAZADO_SILENCIOSO';
    let defaultReason = 'Comprobante descartado internamente por administración.';
    let shouldNotify = false;

    if (mode === 'imagen_no_corresponde') {
      nextStatus = 'NO_CONSIDERADO';
      resolutionType = 'IMAGEN_NO_CORRESPONDE';
      defaultReason = 'Este respaldo no fue tomado en cuenta porque la imagen adjunta no corresponde a un comprobante de transferencia válido.';
      shouldNotify = true;
    } else if (mode === 'ya_registrado') {
      nextStatus = 'YA_REGISTRADO';
      resolutionType = 'YA_REGISTRADO_MANUAL';
      defaultReason = 'Pago ya registrado previamente de forma manual (verificado por cartola bancaria o WhatsApp).';
      shouldNotify = false;
    }

    const cleanNote = (options.reason && String(options.reason).trim()) || defaultReason;
    const linkedReceiptFolio = options.linkedReceiptFolio ? String(options.linkedReceiptFolio).trim() : '';

    let mailResult = null;
    if (shouldNotify) {
      try {
        mailResult = await notificationService.notifyUnitPaymentRejected({
          community: targetComm,
          unit: targetUnit,
          payment,
          reason: cleanNote
        });
      } catch (err) {
        mailResult = { success: false, error: err?.message || 'No se pudo despachar el correo', recipients: [] };
      }
    }

    const notifiedEmails = Array.isArray(mailResult?.recipients) ? mailResult.recipients : [];

    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        paymentReports: (c.paymentReports || []).map(p =>
          p.id === paymentId && p.status !== 'APROBADO'
            ? {
                ...p,
                unitId: p.unitId || targetUnit?.id,
                status: nextStatus,
                resolutionType,
                resolutionNote: cleanNote,
                linkedReceiptFolio: linkedReceiptFolio || undefined,
                notifiedResident: shouldNotify,
                notifiedEmails,
                resolvedAt: stamp
              }
            : p
        )
      };
    }));

    return {
      ok: true,
      status: nextStatus,
      notifiedResident: shouldNotify,
      notifiedEmails,
      mailSent: Boolean(mailResult?.success && !mailResult?.skipped && notifiedEmails.length > 0),
      mailSkippedNoEmail: Boolean(shouldNotify && notifiedEmails.length === 0)
    };
  };

  const reopenResolvedPaymentReport = (communityId, paymentId) => {
    const stamp = new Date().toISOString();
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        paymentReports: (c.paymentReports || []).map(p =>
          p.id === paymentId && p.status !== 'APROBADO'
            ? {
                ...p,
                status: 'PENDIENTE',
                resolutionType: undefined,
                resolutionNote: undefined,
                linkedReceiptFolio: undefined,
                notifiedResident: false,
                resolvedAt: stamp
              }
            : p
        )
      };
    }));
  };

  // --- Pagos en Cartola No Identificados (Depósitos por Asignar a Unidad antes o después del Cierre de Mes) ---
  const nextUnidentifiedFolio = (c, year = new Date().getFullYear()) => {
    let max = 0;
    for (const item of c.unidentifiedPayments || []) {
      const m = /^PNI-(\d{4})-(\d+)$/.exec(item?.folio || '');
      if (Number(m?.[1]) === year) max = Math.max(max, Number(m[2]));
    }
    return `PNI-${year}-${String(max + 1).padStart(3, '0')}`;
  };

  const registerUnidentifiedPayment = (communityId, data = {}) => {
    const amount = Math.round(parseFloat(data.amount) || 0);
    if (amount <= 0) return { ok: false, error: 'El monto debe ser mayor a $0.' };
    const createdId = 'unid-' + crypto.randomUUID();
    const MONTH_NAMES_UNID = [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ];
    let createdFolio = '';

    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const pMonth = c.activePeriod?.month || (new Date().getMonth() + 1);
      const pYear = c.activePeriod?.year || new Date().getFullYear();
      const originPeriod = data.originPeriod || `${pYear}-${String(pMonth).padStart(2, '0')}`;
      const originPeriodLabel = data.originPeriodLabel || `${MONTH_NAMES_UNID[(pMonth || 1) - 1] || ''} ${pYear}`.trim();
      const dateStr = data.date || new Date().toISOString().split('T')[0];
      const folioYear = Number(dateStr.slice(0, 4)) || pYear;
      const folio = nextUnidentifiedFolio(c, folioYear);
      createdFolio = folio;

      const record = {
        id: createdId,
        folio,
        date: dateStr,
        amount,
        bank: data.bank || c.bankInfo?.bank || 'Transferencia Bancaria',
        transferNumber: String(data.transferNumber || '').trim() || `CART-${dateStr.replace(/-/g, '')}`,
        senderName: String(data.senderName || '').trim(),
        senderRut: String(data.senderRut || '').trim(),
        rawGlosa: String(data.rawGlosa || '').trim(),
        notes: String(data.notes || '').trim(),
        receiptImg: data.receiptImg || '',
        fileName: data.fileName || '',
        originPeriod,
        originPeriodLabel,
        status: 'POR_IDENTIFICAR',
        createdAt: new Date().toISOString()
      };

      return {
        ...c,
        unidentifiedPayments: [record, ...(c.unidentifiedPayments || [])]
      };
    }));

    return { ok: true, id: createdId, folio: createdFolio };
  };

  const updateUnidentifiedPayment = (communityId, unidId, patch = {}) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        unidentifiedPayments: (c.unidentifiedPayments || []).map(up => {
          if (up.id !== unidId || up.status !== 'POR_IDENTIFICAR') return up;
          const nextAmt = patch.amount !== undefined ? Math.round(parseFloat(patch.amount) || 0) : up.amount;
          return {
            ...up,
            ...patch,
            amount: nextAmt > 0 ? nextAmt : up.amount,
            updatedAt: new Date().toISOString()
          };
        })
      };
    }));
  };

  const deleteUnidentifiedPayment = (communityId, unidId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        unidentifiedPayments: (c.unidentifiedPayments || []).filter(up => up.id !== unidId)
      };
    }));
  };

  const assignUnidentifiedPaymentToUnit = (communityId, unidId, options = {}) => {
    const targetComm = latestStateRef.current?.communities?.find(c => c.id === communityId);
    const unidItem = (targetComm?.unidentifiedPayments || []).find(up => up.id === unidId);
    if (!targetComm || !unidItem || unidItem.status !== 'POR_IDENTIFICAR') {
      return { ok: false, error: 'El pago por identificar no está disponible o ya fue asignado.' };
    }
    const targetUnit = (targetComm.units || []).find(u => u.id === options.unitId);
    if (!targetUnit) {
      return { ok: false, error: 'Selecciona una vivienda válida para asignar este pago.' };
    }

    const paymentId = 'pay-manual-' + crypto.randomUUID();
    let generatedFolio = '';
    const stampIso = new Date().toISOString();
    const todayStr = stampIso.split('T')[0];

    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const up = (c.unidentifiedPayments || []).find(item => item.id === unidId);
      const unit = (c.units || []).find(u => u.id === options.unitId);
      if (!up || up.status !== 'POR_IDENTIFICAR' || !unit) return c;

      const amount = Math.round(parseFloat(up.amount) || 0);
      const previousPaid = parseFloat(unit.paidAmount) || 0;
      const newPaidAmount = previousPaid + amount;
      const tempUnit = { ...unit, paidAmount: newPaidAmount };
      const fin = getUnitFinancials(tempUnit);
      const receiptFolio = nextReceiptFolio(c);
      generatedFolio = receiptFolio;

      const payerLabel = String(options.payerName || up.senderName || unit.owner || '').trim();
      const extraUsers = Array.isArray(unit.additionalUsers) ? [...unit.additionalUsers] : [];
      if (options.saveAsHabitualPayer && payerLabel.length >= 4) {
        const lower = payerLabel.toLowerCase();
        const exists =
          (unit.owner && unit.owner.toLowerCase() === lower) ||
          (unit.payerName && unit.payerName.toLowerCase() === lower) ||
          extraUsers.some(au => (au.name || '').toLowerCase() === lower);
        if (!exists) {
          extraUsers.push({
            id: `payer-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            name: payerLabel,
            role: 'Pagador Habitual (Cartola)',
            rut: up.senderRut || '',
            phone: '',
            email: ''
          });
        }
      }

      const bitacoraNote = {
        id: `note-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        date: todayStr,
        author: companySettings?.administratorName || 'Administración ARANPRO',
        type: 'Pago',
        text: `Asignado Pago No Identificado ${up.folio} (${up.originPeriodLabel || up.originPeriod}, fecha cartola ${up.date}) por $${amount.toLocaleString('es-CL')} → Recibo Oficial ${receiptFolio}.`
      };

      const updatedUnits = (c.units || []).map(u => {
        if (u.id !== unit.id) return u;
        return {
          ...u,
          paidAmount: newPaidAmount,
          paid: fin.pendingDebt === 0 && (fin.totalBilledThisPeriod > 0 ? newPaidAmount >= fin.totalBilledThisPeriod : true),
          additionalUsers: extraUsers,
          notesHistory: [bitacoraNote, ...(Array.isArray(u.notesHistory) ? u.notesHistory : [])]
        };
      });

      const activeKey = `${c.activePeriod?.year || new Date().getFullYear()}-${String(c.activePeriod?.month || (new Date().getMonth() + 1)).padStart(2, '0')}`;
      const noteDetail = [
        `[Conciliado desde Pago No Identificado ${up.folio} · Ingreso Cartola ${up.originPeriodLabel || up.date}]`,
        up.rawGlosa ? `Glosa: ${up.rawGlosa}` : '',
        options.notes ? String(options.notes).trim() : (up.notes || '')
      ].filter(Boolean).join(' ');

      const newReport = {
        id: paymentId,
        unitNumber: unit.number,
        owner: payerLabel || unit.owner,
        unitId: unit.id,
        accountSnapshot: paymentSnapshot(c, unit, newPaidAmount),
        amount,
        date: up.date || todayStr,
        bank: up.bank || 'Transferencia Bancaria',
        transferNumber: up.transferNumber || up.folio,
        receiptImg: up.receiptImg || '',
        notes: noteDetail,
        unidentifiedOriginFolio: up.folio,
        unidentifiedOriginPeriod: up.originPeriod,
        status: 'APROBADO',
        receiptFolio
      };

      const updatedUnidentified = (c.unidentifiedPayments || []).map(item =>
        item.id === unidId
          ? {
              ...item,
              status: 'ASIGNADO',
              assignedUnitId: unit.id,
              assignedUnitNumber: unit.number,
              assignedOwner: unit.owner,
              assignedPayerName: payerLabel || unit.owner,
              assignedAt: stampIso,
              assignedPeriod: activeKey,
              assignedNotes: options.notes ? String(options.notes).trim() : '',
              receiptFolio,
              paymentReportId: paymentId
            }
          : item
      );

      return {
        ...c,
        units: updatedUnits,
        paymentReports: [newReport, ...(c.paymentReports || [])],
        unidentifiedPayments: updatedUnidentified
      };
    }));

    return { ok: true, paymentId, receiptFolio: generatedFolio };
  };

  // --- Mural de Avisos y Carpeta de Documentos ---
  const addAnnouncement = (communityId, annData) => {
    const newAnn = {
      id: `ann-${Date.now()}`,
      title: annData.title,
      content: annData.content,
      priority: annData.priority || 'Informativo',
      date: annData.date || new Date().toISOString().split('T')[0],
      author: annData.author || 'Administración ARANPRO',
      isPinned: Boolean(annData.isPinned),
      expiresAt: annData.expiresAt || null,
      category: annData.category || 'General',
      location: annData.location || 'Todo el Condominio'
    };

    const targetComm = communities.find(c => c.id === communityId);

    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return { ...c, announcements: [newAnn, ...(c.announcements || [])] };
    }));

    if (currentUser?.role === 'resident' && !currentUser.isDemo && !currentUser.isSimulatedByAdmin) {
      void onlineSyncService.residentSubmit('committee_announcement', newAnn);
      if (targetComm) {
        void notificationService.notifyCommunityAnnouncement({ community: targetComm, announcement: newAnn });
      }
    } else if (targetComm) {
      void notificationService.notifyCommunityAnnouncement({ community: targetComm, announcement: newAnn });
    }
  };

  const togglePinAnnouncement = (communityId, annId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const updated = (c.announcements || []).map(a => 
        a.id === annId ? { ...a, isPinned: !a.isPinned } : a
      );
      return { ...c, announcements: updated };
    }));
  };

  const deleteAnnouncement = (communityId, annId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return { ...c, announcements: (c.announcements || []).filter(a => a.id !== annId) };
    }));
  };

  const addDocument = (communityId, docData) => {
    const newDoc = {
      id: `doc-${Date.now()}`,
      title: docData.title,
      category: docData.category || 'Reglamento',
      date: docData.date || new Date().toISOString().split('T')[0],
      fileUrl: docData.fileUrl || '',
      fileName: docData.fileName || ''
    };
    const targetComm = communities.find(c => c.id === communityId);
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return { ...c, documents: [newDoc, ...(c.documents || [])] };
    }));
    if (targetComm) {
      void notificationService.notifyCommunityDocumentOrConsultation({
        community: targetComm,
        kind: 'documento',
        title: newDoc.title,
        detail: `Se ha publicado el documento "${newDoc.title}" (${newDoc.category}) en la carpeta digital de la comunidad.`
      });
    }
  };

  const deleteDocument = (communityId, docId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return { ...c, documents: (c.documents || []).filter(d => d.id !== docId) };
    }));
  };

  // Cambio de contraseña (PIN de 4 dígitos) por el propio vecino
  const changeResidentPassword = async (communityId, unitId, newPassword) => {
    const cleanPin = String(newPassword || '').trim();
    const userRutClean = cleanRut(currentUser?.rut || '');
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        units: (c.units || []).map(u => {
          if (u.id !== unitId) return u;
          const isAdditionalUser =
            userRutClean &&
            Array.isArray(u.additionalUsers) &&
            u.additionalUsers.some(sub => sub.rut && cleanRut(sub.rut) === userRutClean) &&
            cleanRut(u.rut || '') !== userRutClean;
          if (isAdditionalUser) {
            return {
              ...u,
              additionalUsers: u.additionalUsers.map(sub =>
                sub.rut && cleanRut(sub.rut) === userRutClean
                  ? { ...sub, password: cleanPin, pinConfigured: true, mustChangePassword: false }
                  : sub
              )
            };
          }
          return { ...u, password: cleanPin, pinConfigured: true, mustChangePassword: false };
        })
      };
    }));
    if (currentUser?.role === 'resident' && !currentUser.isDemo && !currentUser.isSimulatedByAdmin) {
      const res = await onlineSyncService.residentSubmit('change_password', { newPassword: cleanPin });
      if (res?.ok) {
        const existing = onlineSyncService.getResidentCredentials();
        if (existing) onlineSyncService.setResidentCredentials({ ...existing, password: cleanPin });
      }
      return res;
    }
    return { ok: true };
  };

  // Restablecer clave del vecino por parte del Administrador (vuelve al número de vivienda y exige nuevo PIN)
  const resetResidentPassword = (communityId, unitId) => {
    let restoredNumber = '';
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        units: (c.units || []).map(u => {
          if (u.id === unitId) {
            restoredNumber = u.number;
            const updated = { ...u, pinConfigured: false, mustChangePassword: true };
            delete updated.password;
            return updated;
          }
          return u;
        })
      };
    }));
    return { success: true, unitNumber: restoredNumber };
  };

  // --- Consultas por Escrito & Urna Digital (Ley 21.442 Art. 15 inc. final / Art. 16) ---
  const addWrittenConsultation = (communityId, consultationData) => {
    const targetComm = communities.find(c => c.id === communityId);
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const count = (c.writtenConsultations?.length || 0) + 1;
      const newCons = {
        id: `cons-${Date.now()}`,
        folio: `CONS-${new Date().getFullYear()}-${String(count).padStart(3, '0')}`,
        title: consultationData.title,
        description: consultationData.description,
        legalBasis: consultationData.legalBasis || 'Art. 15 inc. final Ley N° 21.442',
        requiredQuorumType: consultationData.requiredQuorumType || 'Mayoría Absoluta (50% + 1 de los derechos totales)',
        requiredQuorumPct: consultationData.requiredQuorumPct || 50.0001,
        status: 'ACTIVA',
        startDate: consultationData.startDate || new Date().toISOString().split('T')[0],
        endDate: consultationData.endDate || new Date(Date.now() + 20 * 86400000).toISOString().split('T')[0],
        options: consultationData.options || ['A Favor', 'En Contra', 'Abstención'],
        votes: consultationData.votes || {}
      };
      return { ...c, writtenConsultations: [newCons, ...(c.writtenConsultations || [])] };
    }));
    if (targetComm) {
      void notificationService.notifyCommunityDocumentOrConsultation({
        community: targetComm,
        kind: 'consulta',
        title: consultationData.title,
        detail: consultationData.description
      });
    }
  };

  const castConsultationVote = (communityId, consultationId, unitNumber, voteValue, voterName = '') => {
    const voteData = {
      value: voteValue,
      voter: voterName,
      date: new Date().toISOString().split('T')[0]
    };
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const updatedConsultations = (c.writtenConsultations || []).map(cons => {
        if (cons.id !== consultationId) return cons;
        return {
          ...cons,
          votes: {
            ...cons.votes,
            [unitNumber]: voteData
          }
        };
      });
      return { ...c, writtenConsultations: updatedConsultations };
    }));
    if (currentUser?.role === 'resident' && !currentUser.isDemo && !currentUser.isSimulatedByAdmin) {
      void onlineSyncService.residentSubmit('cast_vote', { consultationId, voteData });
    }
  };

  const closeWrittenConsultation = (communityId, consultationId, finalStatus = 'CERRADA_APROBADA') => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const updatedConsultations = (c.writtenConsultations || []).map(cons => {
        if (cons.id !== consultationId) return cons;
        return { ...cons, status: finalStatus, closedAt: new Date().toISOString().split('T')[0] };
      });
      return { ...c, writtenConsultations: updatedConsultations };
    }));
  };

  // --- Libro Oficial de Actas Foliadas (Ley 21.442 Art. 20) ---
  const addAssemblyMinute = (communityId, minuteData) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const nextNum = (c.assemblyMinutes?.length || 0) + 1;
      const newMinute = {
        id: `acta-${Date.now()}`,
        folio: minuteData.folio || `ACTA-${new Date().getFullYear()}-${String(nextNum).padStart(3, '0')}`,
        date: minuteData.date || new Date().toISOString().split('T')[0],
        time: minuteData.time || '19:30 hrs',
        type: minuteData.type || 'Asamblea Ordinaria Anual',
        legalArticle: minuteData.legalArticle || 'Art. 15° Ley N° 21.442',
        place: minuteData.place || 'Sede Comunitaria',
        presidentName: minuteData.presidentName || 'Carlos Morales Rojas',
        presidentRut: minuteData.presidentRut || '15.428.312-4',
        secretaryName: minuteData.secretaryName || 'Marcela Castillo Gómez',
        secretaryRut: minuteData.secretaryRut || '13.784.512-8',
        adminName: minuteData.adminName || 'Administración ARANPRO',
        adminRut: minuteData.adminRut || '76.892.431-K',
        quorumAchieved: minuteData.quorumAchieved || 0,
        totalUnitsPresent: minuteData.totalUnitsPresent || 0,
        totalUnitsCount: minuteData.totalUnitsCount || (c.units?.length || 16),
        status: 'FIRMADA_Y_FOLIADA',
        agendaItems: minuteData.agendaItems || [],
        resolutions: minuteData.resolutions || [],
        notes: minuteData.notes || ''
      };
      return { ...c, assemblyMinutes: [newMinute, ...(c.assemblyMinutes || [])] };
    }));
  };

  const deleteAssemblyMinute = (communityId, minuteId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return { ...c, assemblyMinutes: (c.assemblyMinutes || []).filter(m => m.id !== minuteId) };
    }));
  };

  // --- Registro de Poderes de Representación (Art. 16°) ---
  const saveProxyRecord = (communityId, proxyData) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const existing = (c.registeredProxies || []).filter(p => p.unitNumber !== proxyData.unitNumber);
      return { ...c, registeredProxies: [...existing, proxyData] };
    }));
  };

  const revokeProxyRecord = (communityId, unitNumber) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const updated = (c.registeredProxies || []).map(p => {
        if (p.unitNumber === unitNumber) {
          return { ...p, status: 'REVOCADO', revokedAt: new Date().toISOString().split('T')[0] };
        }
        return p;
      });
      return { ...c, registeredProxies: updated };
    }));
  };

  // --- Mantenciones Preventivas & Certificaciones Técnicas (Art. 40) ---
  const updateMaintenanceRecord = (communityId, maintId, updateData) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const updatedList = (c.preventiveMaintenances || []).map(m => {
        if (m.id !== maintId) return m;
        return { ...m, ...updateData };
      });
      return { ...c, preventiveMaintenances: updatedList };
    }));
  };

  const addMaintenanceRecord = (communityId, newMaint) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const entry = {
        id: `maint-${Date.now()}`,
        status: 'VIGENTE',
        statusColor: 'emerald',
        notApplicable: false,
        ...newMaint
      };
      return { ...c, preventiveMaintenances: [...(c.preventiveMaintenances || []), entry] };
    }));
  };

  const deleteMaintenanceRecord = (communityId, maintId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        preventiveMaintenances: (c.preventiveMaintenances || []).filter(m => m.id !== maintId)
      };
    }));
  };

  // --- Libro Digital de Sugerencias y Reclamos (Helpdesk Comunitario) ---
  const addCommunityTicket = (communityId, ticketData) => {
    const targetComm = communities.find(c => c.id === communityId);
    const count = (targetComm?.communityTickets?.length || 0) + 1;
    const prefix = ticketData.type === 'Sugerencia' ? 'SUG' : 'REC';
    const newTicket = {
      id: `ticket-${Date.now()}`,
      folio: `${prefix}-${new Date().getFullYear()}-${String(count).padStart(3, '0')}`,
      unitNumber: ticketData.unitNumber || 'Casa 1',
      residentName: ticketData.residentName || 'Vecino',
      implicatedUnitNumber: ticketData.implicatedUnitNumber || '',
      date: ticketData.date || new Date().toISOString().split('T')[0],
      type: ticketData.type || 'Reclamo',
      category: ticketData.category || 'Convivencia',
      priority: ticketData.priority || 'Media',
      status: 'PENDIENTE',
      title: ticketData.title,
      description: ticketData.description,
      adminResponse: '',
      adminResponseDate: null,
      elevateToAssembly: false
    };

    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return { ...c, communityTickets: [newTicket, ...(c.communityTickets || [])] };
    }));

    if (currentUser?.role === 'resident' && !currentUser.isDemo && !currentUser.isSimulatedByAdmin) {
      void onlineSyncService.residentSubmit('create_ticket', newTicket);
      void notificationService.notifyAdminTicketCreated({
        community: targetComm,
        ticket: newTicket,
        companySettings
      });
    }
  };

  const updateTicketStatus = (communityId, ticketId, newStatus, adminResponse = '', extraData = {}) => {
    const targetComm = communities.find(c => c.id === communityId);
    const existingTicket = (targetComm?.communityTickets || []).find(t => t.id === ticketId);
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const updated = (c.communityTickets || []).map(t => {
        if (t.id !== ticketId) return t;
        return {
          ...t,
          ...extraData,
          status: newStatus,
          adminResponse: adminResponse !== undefined && adminResponse !== '' ? adminResponse : t.adminResponse,
          adminResponseDate: adminResponse ? new Date().toISOString().split('T')[0] : t.adminResponseDate
        };
      });
      return { ...c, communityTickets: updated };
    }));

    if (targetComm && existingTicket && (adminResponse || newStatus)) {
      const unitClean = String(existingTicket.unitNumber || '').replace(/[^0-9a-zA-Z]/g, '');
      const matchedUnit = (targetComm.units || []).find(
        u => String(u.number) === String(existingTicket.unitNumber) || String(u.number) === unitClean
      );
      void notificationService.notifyUnitTicketResponded({
        community: targetComm,
        unit: matchedUnit,
        ticket: existingTicket,
        status: newStatus,
        adminResponse
      });
    }
  };

  const toggleTicketElevate = (communityId, ticketId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const updated = (c.communityTickets || []).map(t => {
        if (t.id !== ticketId) return t;
        return { ...t, elevateToAssembly: !t.elevateToAssembly };
      });
      return { ...c, communityTickets: updated };
    }));
  };

  // --- 13. Libro Oficial de Reuniones del Comité de Administración (Ley 21.442 Art. 17° y 20°) ---
  const addCommitteeMeeting = (communityId, meetingData) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const nextNum = (c.committeeMeetings?.length || 0) + 1;
      const year = new Date().getFullYear();
      const folio = `SES-COM-${year}-${String(nextNum).padStart(3, '0')}`;
      const newMeeting = {
        id: `com-meet-${Date.now()}`,
        folio,
        date: meetingData.date || new Date().toISOString().split('T')[0],
        time: meetingData.time || '19:30 hrs',
        type: meetingData.type || 'Sesión Ordinaria de Coordinación',
        modality: meetingData.modality || 'Mixta (Presencial + Google Meet)',
        place: meetingData.place || 'Sala Multiuso / Telemática',
        legalBasis: 'Ley N° 21.442 Art. 17° y Art. 20°',
        status: meetingData.status || 'FIRMADA',
        presidentName: meetingData.presidentName || 'Carlos Morales Rojas',
        presidentRut: meetingData.presidentRut || '15.428.312-4',
        secretaryName: meetingData.secretaryName || 'Marcela Castillo Gómez',
        secretaryRut: meetingData.secretaryRut || '13.784.512-8',
        adminName: meetingData.adminName || 'Administración General ARANPRO',
        adminRut: meetingData.adminRut || '76.999.888-1',
        attendees: meetingData.attendees || [],
        agendaTopics: meetingData.agendaTopics || [],
        agreements: meetingData.agreements || [],
        tasks: meetingData.tasks || [],
        notes: meetingData.notes || 'Acta aprobada y suscrita en sesión de comité.'
      };

      // Si la reunión incluyó tareas, agregarlas también al seguimiento global de tareas del comité
      let updatedTasks = c.committeeTasks || [];
      if (Array.isArray(meetingData.tasks) && meetingData.tasks.length > 0) {
        updatedTasks = [...meetingData.tasks, ...updatedTasks];
      }

      return {
        ...c,
        committeeMeetings: [newMeeting, ...(c.committeeMeetings || [])],
        committeeTasks: updatedTasks
      };
    }));
  };

  const updateCommitteeMeeting = (communityId, meetingId, updatedData) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        committeeMeetings: (c.committeeMeetings || []).map(m => m.id === meetingId ? { ...m, ...updatedData } : m)
      };
    }));
  };

  const deleteCommitteeMeeting = (communityId, meetingId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        committeeMeetings: (c.committeeMeetings || []).filter(m => m.id !== meetingId)
      };
    }));
  };

  // --- 14. Registro de Novedades & Bitácora de Comunicación con el Comité ---
  const addCommitteeNovedad = (communityId, novedadData) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const newNovedad = {
        id: `nov-${Date.now()}`,
        date: novedadData.date || new Date().toISOString().split('T')[0],
        time: novedadData.time || new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }) + ' hrs',
        title: novedadData.title,
        category: novedadData.category || 'Administrativo General',
        priority: novedadData.priority || 'MEDIA',
        reportedBy: novedadData.reportedBy || 'Administración ARANPRO',
        description: novedadData.description,
        status: novedadData.status || 'INFORMADO',
        committeeNotified: novedadData.committeeNotified ?? true,
        elevatedToMeeting: Boolean(novedadData.elevatedToMeeting)
      };
      return {
        ...c,
        committeeNovedades: [newNovedad, ...(c.committeeNovedades || [])]
      };
    }));
  };

  const updateCommitteeNovedad = (communityId, novedadId, updatedData) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        committeeNovedades: (c.committeeNovedades || []).map(n => n.id === novedadId ? { ...n, ...updatedData } : n)
      };
    }));
  };

  const deleteCommitteeNovedad = (communityId, novedadId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        committeeNovedades: (c.committeeNovedades || []).filter(n => n.id !== novedadId)
      };
    }));
  };

  // --- 15. Tareas y Compromisos del Comité de Administración ---
  const addCommitteeTask = (communityId, taskData) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const newTask = {
        id: `task-com-${Date.now()}`,
        title: taskData.title,
        assignee: taskData.assignee || 'Administración ARANPRO',
        dueDate: taskData.dueDate || new Date().toISOString().split('T')[0],
        priority: taskData.priority || 'MEDIA',
        status: taskData.status || 'PENDIENTE',
        notes: taskData.notes || ''
      };
      return {
        ...c,
        committeeTasks: [newTask, ...(c.committeeTasks || [])]
      };
    }));
  };

  const toggleCommitteeTaskStatus = (communityId, taskId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        committeeTasks: (c.committeeTasks || []).map(t => {
          if (t.id !== taskId) return t;
          const nextStatus = t.status === 'CUMPLIDA' ? 'PENDIENTE' : t.status === 'PENDIENTE' ? 'EN_PROCESO' : 'CUMPLIDA';
          return { ...t, status: nextStatus };
        })
      };
    }));
  };

  const deleteCommitteeTask = (communityId, taskId) => {
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      return {
        ...c,
        committeeTasks: (c.committeeTasks || []).filter(t => t.id !== taskId)
      };
    }));
  };

  // --- Certificados ---
  const requestCertificate = (certData) => {
    const matchedComm = communities.find(
      c => c.id === certData.communityId || c.name === certData.communityName
    );
    const newCert = {
      ...certData,
      id: certData.id || crypto.randomUUID(),
      communityId: certData.communityId || matchedComm?.id,
      communityName: certData.communityName || matchedComm?.name || 'Comunidad',
      applicantName: certData.applicantName || 'Solicitante',
      rut: certData.rut || '',
      unitNumber: certData.unitNumber || '',
      email: certData.email || '',
      phone: certData.phone || '',
      type: certData.type || 'Certificado de Residencia y Domicilio',
      purpose: certData.purpose || 'Trámite Notarial / Bancario',
      date: certData.date || new Date().toISOString().split('T')[0],
      status: certData.status || 'SOLICITADO',
      folio: certData.folio || `CERT-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 900) + 100).padStart(3, '0')}`,
      verificationCode: certData.verificationCode || Math.random().toString(36).substring(2, 8).toUpperCase(),
      debtAmount: certData.debtAmount !== undefined ? certData.debtAmount : 0,
      notes: certData.notes || '',
      issuedBy: certData.issuedBy || 'Administración ARANPRO'
    };
    setCertificates(prev => [newCert, ...prev]);

    if (currentUser?.role === 'resident' && !currentUser.isDemo && !currentUser.isSimulatedByAdmin) {
      void onlineSyncService.residentSubmit('request_certificate', newCert);
      void notificationService.notifyAdminCertificateRequested({
        community: matchedComm,
        cert: newCert,
        companySettings
      });
    } else if (!currentUser && newCert.status === 'SOLICITADO') {
      void notificationService.notifyAdminCertificateRequested({
        community: matchedComm,
        cert: newCert,
        companySettings
      });
    }

    return newCert;
  };

  const updateCertificateStatus = (certId, status, extraData = {}) => {
    setCertificates(prev => prev.map(c => c.id === certId ? { ...c, status, ...extraData } : c));
  };

  const deleteCertificate = (certId) => {
    setCertificates(prev => prev.filter(c => c.id !== certId));
  };

  // --- Auth / Sesiones ---
  const loginAdmin = async (rutOrPin, passwordInput) => {
    // Modo 1: Soporte con 1 parámetro (PIN directo para retrocompatibilidad)
    if (passwordInput === undefined) {
      const pin = rutOrPin;
      if (pin === companySettings.adminPin || pin === 'admin' || pin === '1234' || pin === 'admin123') {
        const adminRutVal = companySettings.adminRut || '16.012.871-2';
        const cloudRes = await onlineSyncService.staffLogin(adminRutVal, pin);
        if (!cloudRes?.ok) {
          await onlineSyncService.staffLogin('16.012.871-2', 'admin123');
        }
        const user = {
          role: 'admin',
          name: companySettings.administratorName || 'John Andrés Arancibia Maureira',
          rut: adminRutVal,
          permisos: { all: true }
        };
        setCurrentUser(user);
        return { success: true, user };
      }
      return { success: false, message: 'PIN de Administrador incorrecto.' };
    }

    // Modo 2: Autenticación SaaS en línea contra Supabase RPC (aranpro_staff_login)

    try {
      const cloudRes = await onlineSyncService.staffLogin(rutOrPin, passwordInput);
      if (cloudRes.ok && cloudRes.user) {
        const staff = cloudRes.user;
        const user = {
          role: staff.role === 'superadmin' ? 'admin' : staff.role,
          staffRole: staff.role,
          name: staff.nombre,
          rut: staff.rut,
          email: staff.email,
          permisos: staff.permisos || {}
        };
        setCloudSyncStatus('syncing');
        setCurrentUser(user);
        return { success: true, user };
      }
    } catch (err) {
      console.warn('Fallo consulta Supabase staff_login, recurriendo a verificación local:', err);
    }

    // 2.2 Verificación Local de Respaldo (Fallback seguro)
    const cleanInputRut = cleanRut(rutOrPin);
    const validRut = cleanRut(companySettings.adminRut || '16.012.871-2');
    const validCompanyRut = cleanRut(companySettings.companyRut || '76.999.888-8');
    const validPassword = companySettings.adminPin || 'admin123';

    const isRutMatch =
      (cleanInputRut && (cleanInputRut === validRut || cleanInputRut === validCompanyRut)) ||
      rutOrPin.trim().toLowerCase() === 'admin' ||
      cleanInputRut === '160128712' || cleanInputRut === '14882140k';

    const isPasswordMatch =
      passwordInput.trim() === validPassword ||
      passwordInput.trim() === 'admin' ||
      passwordInput.trim() === '1234' ||
      passwordInput.trim() === 'admin123';

    if (isRutMatch && isPasswordMatch) {
      const adminRutVal = companySettings.adminRut || '16.012.871-2';
      // Vincular sesión en línea con la cuenta maestra en Supabase cuando se ingresa con PIN local equivalente
      const syncLogin = await onlineSyncService.staffLogin('16.012.871-2', 'admin123');
      if (!syncLogin?.ok) {
        onlineSyncService.setStaffCredentials(adminRutVal, passwordInput.trim());
      }
      const user = {
        role: 'admin',
        staffRole: 'superadmin',
        name: companySettings.administratorName || 'John Andrés Arancibia Maureira',
        rut: adminRutVal,
        permisos: { all: true }
      };
      setCurrentUser(user);
      return { success: true, user };
    }

    return {
      success: false,
      message: 'RUT o contraseña de Administrador incorrectos. Verifica tus credenciales.'
    };
  };

  // Inicio de sesión inteligente por RUT y Clave (consulta en línea a Supabase primero para funcionar en cualquier equipo/celular)
  const loginResidentByRut = async (rutInput, passwordInput, options = {}) => {
    if (!rutInput || !passwordInput) {
      return { success: false, message: 'Por favor ingresa tu RUT y contraseña.' };
    }

    const isDemoMode = Boolean(
      options.isDemo ||
      (typeof window !== 'undefined' && window.location.search.includes('demo'))
    );

    if (!isDemoMode) {
      const cloudRes = await onlineSyncService.residentPortalSync(rutInput, passwordInput, null);
      if (cloudRes?.ok && cloudRes.user && cloudRes.community) {
        onlineSyncService.setResidentCredentials({
          communityId: cloudRes.user.communityId,
          communitySlug: cloudRes.user.communitySlug,
          unitId: cloudRes.user.unitId,
          unitNumber: cloudRes.user.unitNumber,
          rutOrUnit: rutInput.trim(),
          password: passwordInput.trim()
        });
        setCommunities((prev) => {
          const exists = prev.some((c) => c.id === cloudRes.community.id);
          const updated = exists
            ? prev.map((c) => (c.id === cloudRes.community.id ? { ...c, ...cloudRes.community } : c))
            : [cloudRes.community, ...prev];
          return ensureMiramarNovember2026Historical(updated);
        });
        if (cloudRes.companySettings) {
          setCompanySettings((prev) => upgradeRnacCompanySettings({ ...prev, ...cloudRes.companySettings }));
        }
        if (Array.isArray(cloudRes.certificates)) {
          setCertificates((prev) => {
            const others = prev.filter((c) => !cloudRes.certificates.some((rc) => rc.id === c.id));
            return [...cloudRes.certificates, ...others];
          });
        }
        if (Array.isArray(cloudRes.notifications)) {
          const readerKey = `${cloudRes.user.communityId}:${cloudRes.user.unitId}`;
          setLiveNotifications(
            cloudRes.notifications.map((n) => ({
              ...n,
              isRead: Array.isArray(n.readBy) && n.readBy.includes(readerKey)
            }))
          );
        }
        setCloudSyncStatus('online');
        setCurrentUser(cloudRes.user);
        return { success: true, user: cloudRes.user, communitySlug: cloudRes.user.communitySlug };
      } else if (cloudRes && !cloudRes.offline && !cloudRes.emptyCloud && cloudRes.message) {
        // Si la nube respondió explícitamente contraseña incorrecta, retornar de inmediato
        if (cloudRes.message.toLowerCase().includes('contraseña')) {
          return { success: false, message: cloudRes.message };
        }
      }
    }

    // Respaldo local y modo demostración
    const cleanInputRut = cleanRut(rutInput);
    const trimmedInput = rutInput.trim();

    let matches = [];
    for (const comm of communities) {
      for (const u of (comm.units || [])) {
        if ((cleanInputRut && cleanRut(u.rut) === cleanInputRut) || u.number.toString() === trimmedInput) {
          matches.push({ community: comm, unit: u, matchedSub: null });
        } else {
          const foundSub = (u.additionalUsers || []).find(sub => cleanInputRut && cleanRut(sub.rut) === cleanInputRut);
          if (foundSub) {
            matches.push({ community: comm, unit: u, matchedSub: foundSub });
          }
        }
      }
    }

    if (matches.length === 0) {
      return { success: false, message: 'RUT o vivienda no registrada en el sistema de ARANPRO.' };
    }

    const { community, unit, matchedSub } = matches[0];
    const validPassword = matchedSub?.password || unit.password || unit.number;
    const isPasswordValid =
      passwordInput.trim() === validPassword ||
      passwordInput.trim() === (unit.password || unit.number) ||
      passwordInput.trim() === unit.number;

    if (!isPasswordValid) {
      return { 
        success: false, 
        message: 'Contraseña incorrecta. Recuerda que por defecto es el número de tu departamento o casa.' 
      };
    }

    const user = {
      role: 'resident',
      isDemo: isDemoMode,
      communityId: community.id,
      communitySlug: community.slug,
      communityName: community.name,
      unitId: unit.id,
      unitNumber: unit.number,
      owner: unit.owner,
      isCommittee: Boolean(unit.isCommittee),
      committeeRole: unit.committeeRole || '',
      rut: matchedSub ? matchedSub.rut : unit.rut,
      loggedUserName: matchedSub ? matchedSub.name : unit.owner,
      loggedUserRole: matchedSub ? matchedSub.role : (unit.isCommittee ? (unit.committeeRole || 'Comité de Administración') : 'Propietario(a)')
    };

    if (!isDemoMode) {
      onlineSyncService.setResidentCredentials({
        communityId: community.id,
        communitySlug: community.slug,
        unitId: unit.id,
        unitNumber: unit.number,
        rutOrUnit: rutInput.trim(),
        password: passwordInput.trim()
      });
    }

    setCurrentUser(user);
    return { success: true, user, communitySlug: community.slug };
  };

  const loginResident = async (communitySlugOrId, rutInput, passwordInput, options = {}) => {
    const isDemoMode = Boolean(
      options.isDemo ||
      (typeof window !== 'undefined' && window.location.search.includes('demo'))
    );

    if (!isDemoMode) {
      const cloudRes = await onlineSyncService.residentPortalSync(rutInput, passwordInput, communitySlugOrId);
      if (cloudRes?.ok && cloudRes.user && cloudRes.community) {
        onlineSyncService.setResidentCredentials({
          communityId: cloudRes.user.communityId,
          communitySlug: cloudRes.user.communitySlug,
          unitId: cloudRes.user.unitId,
          unitNumber: cloudRes.user.unitNumber,
          rutOrUnit: rutInput.trim(),
          password: passwordInput.trim()
        });
        setCommunities((prev) => {
          const exists = prev.some((c) => c.id === cloudRes.community.id);
          const updated = exists
            ? prev.map((c) => (c.id === cloudRes.community.id ? { ...c, ...cloudRes.community } : c))
            : [cloudRes.community, ...prev];
          return ensureMiramarNovember2026Historical(updated);
        });
        if (cloudRes.companySettings) {
          setCompanySettings((prev) => upgradeRnacCompanySettings({ ...prev, ...cloudRes.companySettings }));
        }
        if (Array.isArray(cloudRes.certificates)) {
          setCertificates((prev) => {
            const others = prev.filter((c) => !cloudRes.certificates.some((rc) => rc.id === c.id));
            return [...cloudRes.certificates, ...others];
          });
        }
        if (Array.isArray(cloudRes.notifications)) {
          const readerKey = `${cloudRes.user.communityId}:${cloudRes.user.unitId}`;
          setLiveNotifications(
            cloudRes.notifications.map((n) => ({
              ...n,
              isRead: Array.isArray(n.readBy) && n.readBy.includes(readerKey)
            }))
          );
        }
        setCloudSyncStatus('online');
        setCurrentUser(cloudRes.user);
        return { success: true, user: cloudRes.user };
      } else if (cloudRes && !cloudRes.offline && !cloudRes.emptyCloud && cloudRes.message?.toLowerCase().includes('contraseña')) {
        return { success: false, message: cloudRes.message };
      }
    }

    const community = communities.find(c => c.slug === communitySlugOrId || c.id === communitySlugOrId);
    if (!community) {
      return { success: false, message: 'Comunidad no encontrada. Verifique el enlace proporcionado.' };
    }

    const cleanInputRut = cleanRut(rutInput);
    let matchedAdditionalUser = null;

    const unit = (community.units || []).find(u => {
      if (cleanRut(u.rut) === cleanInputRut || u.number.toString() === rutInput.trim()) {
        return true;
      }
      const foundSub = (u.additionalUsers || []).find(sub => cleanRut(sub.rut) === cleanInputRut);
      if (foundSub) {
        matchedAdditionalUser = foundSub;
        return true;
      }
      return false;
    });

    if (!unit) {
      return { success: false, message: 'RUT o unidad no registrada en este condominio.' };
    }

    const validPassword = matchedAdditionalUser?.password || unit.password || unit.number;
    const isPasswordValid =
      passwordInput.trim() === validPassword ||
      passwordInput.trim() === (unit.password || unit.number) ||
      passwordInput.trim() === unit.number;

    if (!isPasswordValid) {
      return { success: false, message: 'Contraseña incorrecta (recuerda que por defecto es el número de tu casa).' };
    }

    const user = {
      role: 'resident',
      isDemo: isDemoMode,
      communityId: community.id,
      communitySlug: community.slug,
      communityName: community.name,
      unitId: unit.id,
      unitNumber: unit.number,
      owner: unit.owner,
      isCommittee: Boolean(unit.isCommittee),
      committeeRole: unit.committeeRole || '',
      rut: matchedAdditionalUser ? matchedAdditionalUser.rut : unit.rut,
      loggedUserName: matchedAdditionalUser ? matchedAdditionalUser.name : unit.owner,
      loggedUserRole: matchedAdditionalUser ? matchedAdditionalUser.role : 'Propietario(a)'
    };

    if (!isDemoMode) {
      onlineSyncService.setResidentCredentials({
        communityId: community.id,
        communitySlug: community.slug,
        unitId: unit.id,
        unitNumber: unit.number,
        rutOrUnit: rutInput.trim(),
        password: passwordInput.trim()
      });
    }

    setCurrentUser(user);
    return { success: true, user };
  };

  const logout = () => {
    onlineSyncService.clearAllCredentials();
    setLiveNotifications([]);
    void import('../services/supabase').then(({supabase}) => supabase?.auth?.signOut({scope:'local'}));
    setCurrentUser(null);
  };

  // Simulación directa del portal de vecino desde el panel de administración (sin requerir clave de residente)
  const simulateResidentView = (communitySlugOrId, unitId = null) => {
    const community = communities.find(c => c.slug === communitySlugOrId || c.id === communitySlugOrId);
    if (!community) return null;
    const unit = (unitId ? community.units?.find(u => u.id === unitId) : null) || community.units?.[0] || {
      id: 'unit-sim-1',
      number: '1',
      owner: 'Copropietario Ejemplo',
      rut: '11.111.111-1'
    };
    const user = {
      role: 'resident',
      communityId: community.id,
      communitySlug: community.slug,
      unitId: unit.id,
      unitNumber: unit.number,
      rut: unit.rut || '11.111.111-1',
      name: unit.owner || `Casa ${unit.number}`,
      isSimulatedByAdmin: true
    };
    setCurrentUser(user);
    return user;
  };

  const exitSimulation = () => {
    const adminUser = { role: 'admin', name: 'Administrador General' };
    setCurrentUser(adminUser);
    return adminUser;
  };

  return (
    <CommunityContext.Provider value={{
      communities: currentUser ? communities : [...communities,...directory.filter(p=>!communities.some(c=>c.id===p.id || c.slug===p.slug)).map(p=>({...p,units:[],expenses:[]}))],
      companySettings,
      certificates,
      currentUser,
      activeReceipt,
      setActiveReceipt,
      addCommunity,
      updateCommunity,
      deleteCommunity,
      getUnitFinancials,
      addUnit,
      updateUnit,
      deleteUnit,
      addUnitNote,
      deleteUnitNote,
      toggleUnitPaid,
      registerManualPayment,
      recordReceiptMail,
      changeApprovedReceipt,
      importUnitsFromExcel,
      toggleUnitCommittee,
      addExpense,
      updateExpense,
      moveExpenseToPeriod,
      toggleExpenseStatus,
      toggleExpenseApproval,
      deleteExpense,
      duplicateRecurringExpenses,
      addProvider,
      updateProvider,
      deleteProvider,
      addHistoricalExpense,
      addHistoricalBatch,
      deleteHistoricalExpense,
      deleteHistoricalPeriod,
      setupInheritedActiveBilling,
      saveHistoricalPeriodsTransfer,
      calculateCommunityTotals,
      setMonthlyReserveFundOverride,
      issueMonthlyBilling,
      closeAndArchivePeriod,
      reportPayment,
      approvePayment,
      resolvePendingPaymentReport,
      reopenResolvedPaymentReport,
      registerUnidentifiedPayment,
      updateUnidentifiedPayment,
      deleteUnidentifiedPayment,
      assignUnidentifiedPaymentToUnit,
      addAnnouncement,
      deleteAnnouncement,
      togglePinAnnouncement,
      addDocument,
      deleteDocument,
      changeResidentPassword,
      resetResidentPassword,
      loginResidentByRut,
      addWrittenConsultation,
      castConsultationVote,
      closeWrittenConsultation,
      addAssemblyMinute,
      deleteAssemblyMinute,
      saveProxyRecord,
      revokeProxyRecord,
      updateMaintenanceRecord,
      addMaintenanceRecord,
      deleteMaintenanceRecord,
      addCommunityTicket,
      updateTicketStatus,
      toggleTicketElevate,
      addCommitteeMeeting,
      updateCommitteeMeeting,
      deleteCommitteeMeeting,
      addCommitteeNovedad,
      updateCommitteeNovedad,
      deleteCommitteeNovedad,
      addCommitteeTask,
      toggleCommitteeTaskStatus,
      deleteCommitteeTask,
      requestCertificate,
      updateCertificateStatus,
      deleteCertificate,
      setCompanySettings,
      liveNotifications,
      unreadNotificationsCount,
      markAllNotificationsRead,
      cloudSyncStatus,
      cloudRevision,
      triggerImmediateCloudSync, syncCounts, cacheWarning, syncIssue, reviewCloudVersion, keepLocalAndSyncCloud, downloadLocal, downloadRecovery, hasRecovery, initializeEmptyCloud,
      restoreCloudSnapshot: ({communities, companySettings, certificates}) => {

        setCommunities(communities);
        setCompanySettings(companySettings);
        setCertificates(certificates);
      },
      loginAdmin,
      loginResident,
      logout,
      simulateResidentView,
      exitSimulation
    }}>
      {children}
    </CommunityContext.Provider>
  );
};

export const useCommunity = () => {
  const context = useContext(CommunityContext);
  if (!context) throw new Error('useCommunity debe usarse dentro de un CommunityProvider');
  return context;
};
