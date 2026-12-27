import './governanceStationery.css';
import React from 'react';
import { Printer, Download, X, Scale } from 'lucide-react';
import governanceCssRaw from './governanceStationery.css?raw';
import { PortalCode, getCommunityInitials } from './IndividualExpenseBill';
import { normalizeSignatureScale } from '../../utils/signatureStyle';
import { DOMAIN_CONFIG } from '../../config/domains';
import { formatCLP, formatDate, formatRut } from '../../utils/formatters';
import { printDocumentDirectly, downloadHtmlDocument } from '../../utils/printDocument';

export const cleanCommunityLabel = (name = '') => {
  const trimmed = String(name || 'Condominio').trim();
  const withoutPrefix = trimmed.replace(/^(condominio|comunidad)\s+/i, '').trim();
  return withoutPrefix ? `Condominio ${withoutPrefix}` : 'Condominio';
};

export const printGovernanceDocument = (elementOrId, documentTitle, options = {}) => {
  printDocumentDirectly(elementOrId, documentTitle, {
    pdfStyle: 'neutral',
    margin: '7mm 10mm',
    extraStyles: `@page { size: letter portrait; margin: 7mm 10mm !important; }\n${governanceCssRaw}\n${options.extraStyles || ''}`,
    ...options
  });
};

const getOriginPrefix = () => {
  if (typeof window !== 'undefined' && window.location?.origin && !window.location.origin.startsWith('null')) {
    return '';
  }
  return '';
};

const resolveAdminMeta = (company = {}) => {
  const adminName = company?.adminName || company?.administratorName || 'John Andrés Arancibia Maureira';
  const rawAdminRut = company?.adminRut;
  const adminRut = rawAdminRut && !String(rawAdminRut).includes('14.882.140') ? rawAdminRut : '16.012.871-2';
  const rnacNumber =
    company?.rnacNumber && company.rnacNumber !== '48.912' && !/tr[aá]mite/i.test(String(company.rnacNumber))
      ? company.rnacNumber
      : '2026121713';
  const phone = company?.phone || '+56 9 5811 8504';
  const websiteRaw = company?.website || 'aranpro.cl';
  const website = String(websiteRaw).replace(/^https?:\/\//, '');
  const companyRut =
    company?.companyRut && !String(company.companyRut).includes('76.999.888') ? company.companyRut : '';
  return {
    adminName,
    adminRut,
    rnacNumber,
    phone,
    website,
    companyRut,
    signatureDataUrl: company?.signatureDataUrl || '',
    signatureScale: company?.signatureScale || 1.25
  };
};

const resolveCommunityMeta = (community = {}) => {
  const cleanName = cleanCommunityLabel(community?.name);
  const rut = community?.rut || community?.bankInfo?.rut || '65.184.920-K';
  const city = community?.city || 'La Serena';
  const address = community?.address || 'Domicilio Comunitario Registrado';
  return {
    cleanName,
    shortName: cleanName.replace(/^Condominio\s+/i, ''),
    rut,
    city,
    address,
    logo: community?.documentLogo || ''
  };
};

export function GovernanceHeader({
  community,
  folio,
  instrument,
  norm,
  ribbonRight = 'LIBRO OFICIAL DE ASAMBLEAS Y ACTAS',
  title,
  subtitle,
  urgent = false
}) {
  const comm = resolveCommunityMeta(community);
  const initials = getCommunityInitials(comm.cleanName);

  return (
    <>
      <div className={`gov-ribbon ${urgent ? 'is-urgent' : ''}`}>
        <span>REPÚBLICA DE CHILE · LEY N° 21.442 DE COPROPIEDAD INMOBILIARIA</span>
        <span>{ribbonRight}</span>
      </div>

      <div className="gov-header">
        <div className="gov-comm">
          {comm.logo ? (
            <img className="gov-comm-logo" src={comm.logo} alt={`Logo ${comm.cleanName}`} />
          ) : (
            <div className="gov-mono">{initials}</div>
          )}
          <div>
            <span className="gov-kicker">Copropiedad Emisora</span>
            <strong className="gov-comm-name">{comm.cleanName}</strong>
            <small className="gov-comm-sub">RUT {comm.rut} · {comm.city}</small>
          </div>
        </div>

        <div className="gov-center-logo">
          <img
            src={`${getOriginPrefix()}/brand/ARANPRO_logo_gobierno_pizarra_oro.svg`}
            alt="ARANPRO Gestión Integral"
          />
        </div>

        <div className={`gov-folio-box ${urgent ? 'is-urgent' : ''}`}>
          <div className="gov-folio-top">{folio}</div>
          <div className="gov-folio-row"><span>Instrumento:</span> <b>{instrument}</b></div>
          <div className="gov-folio-row"><span>Norma:</span> <b>{norm}</b></div>
        </div>
      </div>

      <div className={`gov-title-band ${urgent ? 'is-urgent' : ''}`}>
        <h1>{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
    </>
  );
}

export function GovernanceClosingBand({
  community,
  company,
  qrTitle = 'Portal y Respaldos',
  qrDescription = 'Escanea el QR o ingresa al portal para descargar actas, poderes y antecedentes oficiales.',
  leftSigner = null,
  middleSigner = null,
  showQr = true,
  adminRoleLabel = 'Ministro de Fe · Administración',
  tailDocLabel = 'Documento Oficial'
}) {
  const comm = resolveCommunityMeta(community);
  const admin = resolveAdminMeta(company);
  const portalUrl = DOMAIN_CONFIG.getResidentLoginUrl(community?.slug);

  const renderSigner = (signer) => (
    <div className="gov-signer-box">
      <div className="gov-sign-space">
        {signer.hint ? (
          <span style={{ fontSize: '7.1pt', color: '#64748b', fontStyle: 'italic' }}>{signer.hint}</span>
        ) : null}
      </div>
      <span className="gov-signer-name">{signer.name}</span>
      <span className="gov-signer-role">{signer.role}</span>
    </div>
  );

  const bandClass = !showQr && leftSigner && middleSigner
    ? 'gov-closing-band signers-3'
    : !showQr && (leftSigner || middleSigner)
      ? 'gov-closing-band signers-2'
      : 'gov-closing-band';

  return (
    <div className="gov-closing-wrap">
      <div className={bandClass}>
        {showQr ? (
          <div className="gov-qr-box">
            <div className="gov-qr-svg">
              <PortalCode url={portalUrl} label="Portal Residentes ARANPRO" sizePx={58} />
            </div>
            <div className="gov-qr-text">
              <b>{qrTitle}</b>
              <p>{qrDescription}</p>
            </div>
          </div>
        ) : leftSigner ? (
          renderSigner(leftSigner)
        ) : null}

        {middleSigner ? renderSigner(middleSigner) : null}

        <div className="gov-signer-box">
          <div className="gov-sign-space">
            <img
              className="gov-seal"
              src={`${getOriginPrefix()}/brand/ARANPRO_sello_circular_integral_transparente.png`}
              alt="Sello ARANPRO"
            />
            <div className="gov-seal-copy">
              <strong>{adminRoleLabel}</strong>
              <small>Ley N° 21.442 Copropiedad</small>
            </div>
            {admin.signatureDataUrl ? (
              <img
                className="gov-autograph"
                src={admin.signatureDataUrl}
                alt="Firma Administrador"
                style={{
                  height: `${(10 * normalizeSignatureScale(admin.signatureScale)).toFixed(1)}mm`,
                  maxWidth: `${Math.round(35 * normalizeSignatureScale(admin.signatureScale))}mm`
                }}
              />
            ) : null}
          </div>
          <span className="gov-signer-name">{admin.adminName}</span>
          <span className="gov-signer-role">
            RUT {admin.adminRut} · RNAC MINVU N° {admin.rnacNumber} · Administración
          </span>
        </div>
      </div>

      <div className="gov-tail">
        <span>{comm.cleanName} · {comm.address}, {comm.city}</span>
        <b>{tailDocLabel} · Ley N° 21.442</b>
        <span>ARANPRO · {admin.phone} · {admin.website}</span>
      </div>
    </div>
  );
}

/** MODAL COMPARTIDO DE VISTA PREVIA E IMPRESIÓN PARA DOCUMENTOS DE GOBIERNO */
export function GovernancePreviewModal({
  isOpen,
  onClose,
  title,
  subtitle,
  printableId,
  fileName,
  children
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl border border-slate-300 overflow-hidden flex flex-col max-h-[94vh]">
        <div className="px-5 py-3.5 bg-[#2F3739] text-white flex items-center justify-between gap-3 shrink-0 border-b-2 border-[#C5A272]">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="p-2 bg-white/10 rounded-xl border border-[#C5A272]/40 shrink-0">
              <Scale className="w-4 h-4 text-[#E8D5B8]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-white truncate">{title}</h3>
              {subtitle ? <p className="text-[11px] text-[#E8D5B8] truncate">{subtitle}</p> : null}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => printGovernanceDocument(printableId, fileName)}
              className="px-3.5 py-2 bg-[#C5A272] hover:bg-[#b59160] text-[#1E2528] font-black text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir / PDF Oficial</span>
            </button>
            <button
              type="button"
              onClick={() => downloadHtmlDocument(printableId, `${fileName}.html`)}
              className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-xl cursor-pointer transition-colors"
              title="Descargar copia HTML"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-white/75 hover:text-white hover:bg-white/10 rounded-xl cursor-pointer transition-colors"
              title="Cerrar vista previa"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-200/80">
          <div className="gov-preview-paper">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   01 · CITACIÓN OFICIAL A ASAMBLEA DE COPROPIETARIOS (LEY N° 21.442 + D.S. 7)
   ============================================================================ */
export function AssemblyCitationSheet({
  community,
  company,
  selectedTopic,
  additionalTopics = [],
  assemblyDate,
  assemblyTime1st,
  assemblyTime2nd,
  assemblyLocation,
  assemblyFormat = 'mixta',
  virtualMeetingUrl = '',
  paymentDeadlineDate
}) {
  const comm = resolveCommunityMeta(community);
  const category = selectedTopic?.category || 'ordinaria';
  const isOrdinaria = category === 'ordinaria';
  const isCalificada = category === 'extraordinaria_calificada';
  const quorumConstDesc = isCalificada
    ? '66% derechos (Art. 15°)'
    : isOrdinaria
      ? '33% derechos (Art. 15°)'
      : '>50% derechos (Art. 15°)';
  const approvalShort = isCalificada
    ? '66% total condominio'
    : isOrdinaria
      ? '50%+1 presentes hábiles'
      : '>50% total condominio';
  const folioCode = `CIT-ASAM-${(assemblyDate || new Date().toISOString().slice(0, 10)).slice(0, 4)}-01`;
  const sessionTime = assemblyTime2nd || assemblyTime1st || '19:30';
  const modalityLabel =
    assemblyFormat === 'presencial'
      ? 'Presencial'
      : assemblyFormat === 'virtual'
        ? 'Telemática'
        : 'Mixta (Presencial / Virtual)';

  return (
    <div id="assembly-citation-printable-doc" data-pdf-style="neutral">
      <div className="gov-sheet gov-sheet-single">
      <GovernanceHeader
        community={community}
        folio={`FOLIO N° ${folioCode}`}
        instrument={isOrdinaria ? 'Citación Única' : 'Citación Extraord.'}
        norm="Arts. 15°–17° Ley 21.442"
        ribbonRight="LIBRO OFICIAL DE ASAMBLEAS Y ACTAS"
        title={`Citación Oficial a ${selectedTopic?.assemblyType || 'Asamblea Ordinaria'}`}
        subtitle="Sesión en Citación Única · Decreto Supremo N° 7 del Ministerio de Vivienda y Urbanismo"
      />

      <div className="gov-ledger">
        <div className="gov-ledger-row">
          <div className="gov-cell">
            <span className="lbl">Fecha y Hora de Sesión</span>
            <strong>{formatDate(assemblyDate)} · {sessionTime} hrs</strong>
          </div>
          <div className="gov-cell">
            <span className="lbl">Sesión y Modalidad</span>
            <strong>{modalityLabel}</strong>
          </div>
          <div className="gov-cell">
            <span className="lbl">Quórum Constitución</span>
            <strong>{quorumConstDesc}</strong>
          </div>
          <div className="gov-cell">
            <span className="lbl">Anticipación Legal</span>
            <strong>5 a 15 días (Art. 16°)</strong>
          </div>
        </div>
        <div className="gov-ledger-row cols-3">
          <div className="gov-cell">
            <span className="lbl">Lugar Presencial y Acreditación</span>
            <b>{assemblyLocation || `Sede Social ${comm.cleanName}`}</b>
            <small>{comm.address} · Acreditación desde {assemblyTime1st || '19:00'} hrs</small>
          </div>
          <div className="gov-cell">
            <span className="lbl">Conexión Telemática (Art. 15°)</span>
            <b>{assemblyFormat === 'presencial' ? 'Solo Asistencia Presencial' : (virtualMeetingUrl || 'meet.aranpro.cl').replace(/^https?:\/\//, '')}</b>
            <small>Envío personal / correo inscrito (Art. 9° y 16°)</small>
          </div>
          <div className="gov-cell">
            <span className="lbl">Corte Habilidad Electoral (Art. 5°)</span>
            <b>Hasta el {formatDate(paymentDeadlineDate || assemblyDate)}</b>
            <small>Gastos comunes, reserva y convenios al día</small>
          </div>
        </div>
      </div>

      <div className="gov-intro">
        En cumplimiento de los <strong>Artículos 15°, 16° y 17° de la Ley N° 21.442 sobre Copropiedad Inmobiliaria</strong> y su Reglamento (<strong>D.S. N° 7 del MINVU</strong>), el Comité de Administración junto con la Administración Titular de <strong>{comm.cleanName}</strong> (RUT {comm.rut}) citan formalmente a todos los copropietarios a sesionar en <strong>{selectedTopic?.assemblyType || 'Asamblea Ordinaria'}</strong> en citación única. Esta convocatoria se despacha dentro del plazo legal de <strong>entre 5 y 15 días corridos</strong> de anticipación a los correos y domicilios inscritos en el Registro de Copropietarios.
      </div>

      <div className="gov-section-title">
        <span>1. Orden del Día / Tabla de Materias a Tratar</span>
        <span className="sub">Solo votables materias citadas (Art. 16°)</span>
      </div>

      <div className="gov-agenda-list">
        <div className="gov-agenda-item">
          <div className="gov-agenda-num">1</div>
          <div className="gov-agenda-main">
            <b>{selectedTopic?.name || 'Materia Principal de Convocatoria'}</b>
            <p>{selectedTopic?.description}</p>
          </div>
          <div className="gov-pill">{approvalShort}</div>
        </div>
        {additionalTopics.slice(0, 3).map((top, idx) => (
          <div className="gov-agenda-item" key={top.id || idx}>
            <div className="gov-agenda-num">{idx + 2}</div>
            <div className="gov-agenda-main">
              <b>{top.title}</b>
              <p>{top.description}</p>
            </div>
            <div className="gov-pill">{approvalShort}</div>
          </div>
        ))}
      </div>

      <div className="gov-legal-box">
        <div className="gov-legal-head">2. Reglas de Quórum, Habilidad y Representación (Ley N° 21.442 y D.S. N° 7 MINVU)</div>
        <div className="gov-legal-grid">
          <div className="gov-legal-rule">
            <strong>• Quórum en Citación Única (Art. 15°):</strong> La Asamblea Ordinaria se constituye válidamente en <strong>citación única con al menos el 33% de los derechos</strong> del condominio y acuerda por <strong>mayoría absoluta (50%+1) de los presentes</strong>. Las asambleas extraordinarias exigen quórum calificado (&gt;50% o 66% del total según materia).
          </div>
          <div className="gov-legal-rule">
            <strong>• Calidad de Copropietario Hábil (Art. 2° N° 8 y Art. 5°):</strong> Solo votan los copropietarios al día en gastos comunes, fondo de reserva, multas y cuotas extraordinarias, o con convenio vigente al {formatDate(paymentDeadlineDate || assemblyDate)}. Quienes registren mora conservan únicamente derecho a voz.
          </div>
          <div className="gov-legal-rule">
            <strong>• Representación Supletoria del Arrendatario (Art. 5° y D.S. N° 7):</strong> Si el propietario no asiste ni otorga poder escrito, <strong>la ley presume que su representación (voz y voto) la ejerce el arrendatario u ocupante</strong> de la unidad, salvo oposición expresa por escrito al Administrador y Comité <em>(materias de 66% exigen poder expreso)</em>.
          </div>
          <div className="gov-legal-rule">
            <strong>• Registro y Domicilio Legal (Art. 9° y Art. 16°):</strong> Para notificaciones y envío de citaciones rige el correo electrónico o domicilio inscrito en el Registro de Copropietarios. A falta de registro actualizado, se presume de derecho como domicilio válido la respectiva unidad.
          </div>
        </div>
      </div>

      <GovernanceClosingBand
        community={community}
        company={company}
        qrTitle="Antecedentes y Poder Simple"
        qrDescription="Escanea el QR o ingresa a residentes.aranpro.cl para descargar respaldos contables y el formato oficial de Poder Simple (Art. 16°)."
        middleSigner={{
          hint: 'Firma y Visto Bueno Convocante',
          name: 'Presidente Comité de Administración',
          role: `${comm.cleanName} · Art. 16° Ley N° 21.442`
        }}
        tailDocLabel={`Citación Oficial ${folioCode}`}
      />
      </div>
    </div>
  );
}

/* ============================================================================
   02 · CERTIFICADO / BORRADOR OFICIAL DE QUÓRUM Y VOTACIÓN DE ASAMBLEA
   ============================================================================ */
export function AssemblyQuorumCertificateSheet({
  community,
  company,
  selectedTopic,
  additionalTopics = [],
  assemblyDate,
  assemblyTime1st,
  assemblyTime2nd,
  assemblyLocation,
  assemblyFormat = 'mixta',
  quorumStats = {},
  committeePresidentName = 'Presidente Comité de Administración',
  committeeSecretaryName = 'Secretario/a de Asamblea'
}) {
  const comm = resolveCommunityMeta(community);
  const folioCode = `CERT-QUO-${(assemblyDate || new Date().toISOString().slice(0, 10)).slice(0, 4)}-01`;
  const sessionTime = assemblyTime2nd || assemblyTime1st || '19:30';
  const stats = {
    totalUnitsCount: quorumStats.totalUnitsCount || 16,
    presentCount: quorumStats.presentCount || 0,
    presentTotalShare: Number(quorumStats.presentTotalShare || 0),
    presentHabilesCount: quorumStats.presentHabilesCount || 0,
    presentHabilesShare: Number(quorumStats.presentHabilesShare || 0),
    presentInhabilesCount: quorumStats.presentInhabilesCount || 0,
    presentInhabilesShare: Number(quorumStats.presentInhabilesShare || 0),
    isConstituted: Boolean(quorumStats.isConstituted),
    votesFavorCount: quorumStats.votesFavorCount || 0,
    votesFavorShare: Number(quorumStats.votesFavorShare || 0),
    votesAgainstCount: quorumStats.votesAgainstCount || 0,
    votesAgainstShare: Number(quorumStats.votesAgainstShare || 0),
    votesAbstainCount: quorumStats.votesAbstainCount || 0,
    votesAbstainShare: Number(quorumStats.votesAbstainShare || 0),
    isApproved: Boolean(quorumStats.isApproved)
  };

  return (
    <div id="assembly-minutes-draft-doc" data-pdf-style="neutral">
      <div className="gov-sheet gov-sheet-single">
      <GovernanceHeader
        community={community}
        folio={`FOLIO N° ${folioCode}`}
        instrument="Certificado Quórum"
        norm="Arts. 5° y 15° Ley 21.442"
        ribbonRight="REGISTRO DE ASISTENCIA Y ESCRUTINIO"
        title={`Acta de Quórum y Votación · ${selectedTopic?.assemblyType || 'Asamblea'}`}
        subtitle="Certificación de Constitución Legal, Derechos Hábiles y Resultado de Escrutinio"
      />

      <div className="gov-ledger">
        <div className="gov-ledger-row">
          <div className="gov-cell">
            <span className="lbl">Fecha y Hora Inicio</span>
            <strong>{formatDate(assemblyDate)} · {sessionTime} hrs</strong>
          </div>
          <div className="gov-cell">
            <span className="lbl">Modalidad / Sede</span>
            <strong>{String(assemblyFormat).toUpperCase()}</strong>
          </div>
          <div className={`gov-cell ${stats.isConstituted ? 'tone-emerald' : 'tone-rose'}`}>
            <span className="lbl">Constitución Art. 15°</span>
            <strong>{stats.isConstituted ? 'VÁLIDA' : 'SIN QUÓRUM'} ({stats.presentTotalShare.toFixed(2)}%)</strong>
          </div>
          <div className={`gov-cell ${stats.isApproved ? 'tone-emerald' : 'tone-amber'}`}>
            <span className="lbl">Resultado Moción</span>
            <strong>{stats.isApproved ? 'APROBADA' : 'NO APROBADA'} ({stats.votesFavorShare.toFixed(2)}%)</strong>
          </div>
        </div>
        <div className="gov-ledger-row cols-2">
          <div className="gov-cell">
            <span className="lbl">Lugar de Celebración</span>
            <b>{assemblyLocation || `Sede Social ${comm.cleanName}`}</b>
          </div>
          <div className="gov-cell">
            <span className="lbl">Materia Principal en Votación</span>
            <b>{selectedTopic?.name || 'Moción Principal'}</b>
          </div>
        </div>
      </div>

      <div className="gov-section-title">
        <span>1. Acreditación de Asistencia y Derechos (Art. 5° y Art. 15°)</span>
        <span className="sub">Base total del condominio: {stats.totalUnitsCount} unidades (100,00% alícuota)</span>
      </div>

      <table className="gov-table">
        <thead>
          <tr>
            <th>Categoría de Acreditación en Sala</th>
            <th style={{ width: '16%', textAlign: 'center' }}>Unidades</th>
            <th style={{ width: '18%', textAlign: 'right' }}>% Alícuota</th>
            <th style={{ width: '24%', textAlign: 'center' }}>Facultad Legal</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Asistentes Totales Acreditados</strong> (Propietarios, Apoderados y Arrendatarios)</td>
            <td style={{ textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}>{stats.presentCount}</td>
            <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 700 }}>{stats.presentTotalShare.toFixed(2)}%</td>
            <td style={{ textAlign: 'center' }}><span className="gov-pill">Cómputo Constitución</span></td>
          </tr>
          <tr>
            <td><strong>Copropietarios Hábiles con Derecho a Voto</strong> (Al día en obligaciones Art. 5°)</td>
            <td style={{ textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}>{stats.presentHabilesCount}</td>
            <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 700 }}>{stats.presentHabilesShare.toFixed(2)}%</td>
            <td style={{ textAlign: 'center' }}><span className="gov-pill ok">Con Voz y Voto</span></td>
          </tr>
          <tr>
            <td><strong>Copropietarios Inhábiles</strong> (Mora sin convenio vigente al corte electoral)</td>
            <td style={{ textAlign: 'center', fontFamily: 'monospace' }}>{stats.presentInhabilesCount}</td>
            <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>{stats.presentInhabilesShare.toFixed(2)}%</td>
            <td style={{ textAlign: 'center' }}><span className="gov-pill warn">Solo Derecho a Voz</span></td>
          </tr>
        </tbody>
      </table>

      <div className="gov-section-title">
        <span>2. Escrutinio de la Moción Principal y Materias Complementarias</span>
        <span className="sub">{selectedTopic?.legalArticle || 'Art. 15° Ley N° 21.442'}</span>
      </div>

      <table className="gov-table">
        <thead>
          <tr>
            <th>Opción de Votación Registrada</th>
            <th style={{ width: '16%', textAlign: 'center' }}>Unidades</th>
            <th style={{ width: '18%', textAlign: 'right' }}>% Derechos</th>
            <th style={{ width: '24%', textAlign: 'center' }}>Cómputo</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Votos a Favor de la Moción</strong></td>
            <td style={{ textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}>{stats.votesFavorCount}</td>
            <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 700 }}>{stats.votesFavorShare.toFixed(2)}%</td>
            <td style={{ textAlign: 'center' }}><span className="gov-pill ok">Afirmativo</span></td>
          </tr>
          <tr>
            <td><strong>Votos en Contra</strong></td>
            <td style={{ textAlign: 'center', fontFamily: 'monospace' }}>{stats.votesAgainstCount}</td>
            <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>{stats.votesAgainstShare.toFixed(2)}%</td>
            <td style={{ textAlign: 'center' }}><span className="gov-pill danger">Negativo</span></td>
          </tr>
          <tr>
            <td><strong>Abstenciones / No Emitidos</strong></td>
            <td style={{ textAlign: 'center', fontFamily: 'monospace' }}>{stats.votesAbstainCount}</td>
            <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>{stats.votesAbstainShare.toFixed(2)}%</td>
            <td style={{ textAlign: 'center' }}><span className="gov-pill">Abstención</span></td>
          </tr>
        </tbody>
      </table>

      {additionalTopics.length > 0 ? (
        <div className="gov-intro" style={{ marginTop: '2mm', fontSize: '8.2pt' }}>
          <strong>Puntos Complementarios en Tabla:</strong>{' '}
          {additionalTopics.map((t, i) => `${i + 2}. ${t.title}`).join(' · ')}
        </div>
      ) : null}

      <div className="gov-legal-box">
        <div className="gov-legal-head">3. Resolución Oficial y Certificación de Quórum</div>
        <div className="gov-legal-rule">
          {stats.isConstituted ? (
            <span>
              <strong>CONSTITUCIÓN:</strong> Se certifica que concurre el <strong>{stats.presentTotalShare.toFixed(2)}%</strong> de los derechos del condominio, cumpliéndose el quórum legal en citación única (<strong>Art. 15° Ley N° 21.442</strong>).{' '}
            </span>
          ) : (
            <span>
              <strong>CONSTITUCIÓN:</strong> No se alcanzó el quórum mínimo legal de constitución exigido por el Art. 15° de la Ley N° 21.442.{' '}
            </span>
          )}
          {stats.isApproved ? (
            <span>
              <strong>RESOLUCIÓN:</strong> La moción resulta <strong>FORMALMENTE APROBADA</strong> con <strong>{stats.votesFavorShare.toFixed(2)}%</strong> de derechos, adquiriendo fuerza obligatoria para todos los copropietarios y ocupantes conforme al <strong>{selectedTopic?.legalArticle || 'Art. 15° Ley N° 21.442'}</strong>.
            </span>
          ) : (
            <span>
              <strong>RESOLUCIÓN:</strong> La moción <strong>NO RESULTA APROBADA</strong> al no reunir el porcentaje de votos afirmativos requerido ({selectedTopic?.approvalPct || 50}%).
            </span>
          )}
        </div>
      </div>

      <GovernanceClosingBand
        community={community}
        company={company}
        showQr={false}
        leftSigner={{
          hint: 'Firma Convocante',
          name: committeePresidentName,
          role: `Presidente Comité · ${comm.cleanName}`
        }}
        middleSigner={{
          hint: 'Certifica Acta y Escrutinio',
          name: committeeSecretaryName,
          role: 'Secretario/a de Asamblea · Art. 20°'
        }}
        tailDocLabel={`Acta Quórum ${folioCode}`}
      />
      </div>
    </div>
  );
}

/* ============================================================================
   03 · GUÍA OFICIAL DE PARTICIPACIÓN, HABILIDAD Y VOTO (LEY N° 21.442 + D.S. 7)
   ============================================================================ */
export function AssemblyVotingGuideSheet({ community, company, unitsCount = 16 }) {
  const comm = resolveCommunityMeta(community);
  const avgShare = (100 / (unitsCount || 1)).toFixed(2);
  const currentYear = new Date().getFullYear();

  return (
    <div id="voting-brochure-printable-doc" data-pdf-style="neutral">
      <div className="gov-sheet gov-sheet-single">
      <GovernanceHeader
        community={community}
        folio={`GUÍA VECINAL ${currentYear}`}
        instrument="Guía de Votación"
        norm="Ley 21.442 · D.S. N° 7"
        ribbonRight="INSTRUCTIVO DE PARTICIPACIÓN COMUNITARIA"
        title={`¿Cómo Funciona tu Voto en la Asamblea de ${comm.cleanName}?`}
        subtitle="Guía Práctica de Alícuotas, Habilidad Electoral, Poderes y Quórums Vigentes"
      />

      <div className="gov-ledger">
        <div className="gov-ledger-row">
          <div className="gov-cell">
            <span className="lbl">Unidades del Condominio</span>
            <strong>{unitsCount} unidades (100%)</strong>
          </div>
          <div className="gov-cell">
            <span className="lbl">Alícuota Referencial</span>
            <strong>~{avgShare}% por unidad</strong>
          </div>
          <div className="gov-cell">
            <span className="lbl">Plazo Citación Única</span>
            <strong>5 a 15 días corridos</strong>
          </div>
          <div className="gov-cell">
            <span className="lbl">Modalidades Válidas</span>
            <strong>Presencial / Telemática</strong>
          </div>
        </div>
      </div>

      <div className="gov-section-title">
        <span>1. Derechos y Reglas Esenciales del Copropietario</span>
        <span className="sub">Marco legal aplicable: Ley N° 21.442 y D.S. N° 7 MINVU</span>
      </div>

      <div className="gov-agenda-list">
        <div className="gov-agenda-item">
          <div className="gov-agenda-num">1</div>
          <div className="gov-agenda-main">
            <b>Tu Alícuota (Prorrateo) determina el peso de tu voto (Art. 15°)</b>
            <p>En las asambleas de copropietarios los acuerdos no se miden por cabeza sino por el porcentaje de derechos sobre los bienes comunes asignado en el Reglamento de Copropiedad. En {comm.cleanName} equivale en promedio a un <strong>{avgShare}%</strong> por unidad.</p>
          </div>
          <div className="gov-pill">Derechos %</div>
        </div>
        <div className="gov-agenda-item">
          <div className="gov-agenda-num">2</div>
          <div className="gov-agenda-main">
            <b>Mantente al Día para ser Copropietario Hábil con Derecho a Voto (Art. 5°)</b>
            <p>Solo los copropietarios sin deuda vencida en gastos comunes, fondo común de reserva y multas (o con convenio de pago al día) pueden votar. Quienes mantengan saldo en mora conservan derecho a participar y a voz, pero la ley prohíbe computar su voto.</p>
          </div>
          <div className="gov-pill ok">Voz y Voto</div>
        </div>
        <div className="gov-agenda-item">
          <div className="gov-agenda-num">3</div>
          <div className="gov-agenda-main">
            <b>Poder Simple y Representación Supletoria del Arrendatario (Art. 5° y Art. 16°)</b>
            <p>Si no puedes asistir, puedes otorgar <strong>Poder Simple</strong> a un familiar, vecino o tercero. Además, si el propietario no asiste ni designa apoderado por escrito, el Art. 5° y el D.S. N° 7 presumen que su representación la ejerce el arrendatario u ocupante de la unidad, salvo oposición escrita previa.</p>
          </div>
          <div className="gov-pill">Art. 5° y 16°</div>
        </div>
      </div>

      <div className="gov-section-title">
        <span>2. Quórums de Constitución y Aprobación en Citación Única (Art. 15° Ley 21.442)</span>
        <span className="sub">Sin segunda citación abierta de la antigua ley</span>
      </div>

      <table className="gov-table">
        <thead>
          <tr>
            <th>Tipo de Asamblea / Materia</th>
            <th style={{ width: '24%' }}>Quórum Constitución</th>
            <th style={{ width: '26%' }}>Quórum Aprobación</th>
            <th style={{ width: '22%' }}>Poder Arrendatario</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Asamblea Ordinaria</strong> (Cuentas, Presupuesto, Comité, Reglamento Interno)</td>
            <td><strong>33% de derechos</strong> (única)</td>
            <td>50% + 1 de presentes hábiles</td>
            <td>Presunto salvo oposición</td>
          </tr>
          <tr>
            <td><strong>Extraordinaria Mayoría Absoluta</strong> (Gastos &gt; 6 cuotas, Remoción, Retribución)</td>
            <td><strong>&gt; 50% del condominio</strong></td>
            <td>&gt; 50% total derechos</td>
            <td>Presunto salvo oposición</td>
          </tr>
          <tr>
            <td><strong>Extraordinaria Mayoría Reforzada</strong> (Reforma Reglamento, Enajenación Bienes)</td>
            <td><strong>66% del condominio</strong></td>
            <td>66% total derechos</td>
            <td><strong>Exige Poder Expreso</strong></td>
          </tr>
        </tbody>
      </table>

      {excludedMaintenances.length > 0 && (
        <div style={{ marginTop: '3mm', padding: '2mm 3mm', background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '1.5mm', fontSize: '7.5pt', color: '#334155' }}>
          <strong>Constancia técnica de instalaciones no aplicables por tipología del condominio ({excludedMaintenances.length}):</strong>{' '}
          {excludedMaintenances.map((m) => m.name).join(' · ')}.
        </div>
      )}

      <div className="gov-legal-box">
        <div className="gov-legal-head">Tu participación activa protege la plusvalía y la buena administración</div>
        <div className="gov-legal-rule">
          Asistir o emitir poder oportuno permite alcanzar los quórums legales en una sola citación, evitar prórrogas costosas y decidir democráticamente el presupuesto, mantenciones preventivas (Art. 40°) y normas de convivencia de {comm.cleanName}.
        </div>
      </div>

      <GovernanceClosingBand
        community={community}
        company={company}
        qrTitle="Descarga Poder Simple y Actas"
        qrDescription="Escanea el QR o visita residentes.aranpro.cl para revisar estados financieros, descargar el formulario de Poder Simple y confirmar asistencia."
        middleSigner={{
          hint: 'Difusión Comunitaria',
          name: 'Comité de Administración',
          role: `${comm.cleanName} · Ley N° 21.442`
        }}
        tailDocLabel={`Guía de Participación ${currentYear}`}
      />
      </div>
    </div>
  );
}

/* ============================================================================
   04 · ACTA OFICIAL DE ASAMBLEA FOLIADA / PROTOCOLIZABLE (ARTS. 15°-20° Y 44°)
   ============================================================================ */
export function AssemblyFoliatedMinutesSheet({ community, company, minute }) {
  if (!minute) return null;
  const comm = resolveCommunityMeta(community);
  const admin = resolveAdminMeta(company);

  return (
    <div id="assembly-minute-printable-doc" data-pdf-style="neutral">
      <div className="gov-sheet gov-sheet-flow">
      <GovernanceHeader
        community={community}
        folio={`FOLIO N° ${minute.folio || 'ACTA-01'}`}
        instrument="Acta Protocolizable"
        norm={minute.legalArticle || 'Arts. 15°–20° Ley 21.442'}
        ribbonRight="LIBRO FOLIADO DE ACTAS DE ASAMBLEA"
        title={minute.type || 'Acta Oficial de Asamblea de Copropietarios'}
        subtitle={`Protocolización y Custodia Legal · ${comm.cleanName} · ${comm.city}`}
      />

      <div className="gov-ledger">
        <div className="gov-ledger-row">
          <div className="gov-cell">
            <span className="lbl">Fecha y Hora de Sesión</span>
            <strong>{formatDate(minute.date)} · {minute.time || '19:30 hrs'}</strong>
          </div>
          <div className="gov-cell">
            <span className="lbl">Unidades Concurrentes</span>
            <strong>{minute.totalUnitsPresent || 0} de {minute.totalUnitsCount || 16} unidades</strong>
          </div>
          <div className="gov-cell tone-emerald">
            <span className="lbl">Quórum Acreditado</span>
            <strong>{minute.quorumAchieved || 0}% derechos</strong>
          </div>
          <div className="gov-cell">
            <span className="lbl">Lugar / Modalidad</span>
            <strong>{minute.place || 'Sede Comunitaria'}</strong>
          </div>
        </div>
      </div>

      <div className="gov-intro">
        En la ciudad de <strong>{comm.city}</strong>, a <strong>{formatDate(minute.date)}</strong>, siendo las <strong>{minute.time || '19:30 hrs'}</strong>, en <strong>{minute.place || comm.address}</strong>, se constituyó válidamente la <strong>{minute.type}</strong> de <strong>{comm.cleanName}</strong> (RUT {comm.rut}), convocada en citación única conforme a lo preceptuado en los <strong>Artículos 15°, 16°, 17°, 20° y 44° de la Ley N° 21.442 sobre Copropiedad Inmobiliaria</strong> y su Reglamento (D.S. N° 7 MINVU).
      </div>

      <div className="gov-legal-box" style={{ marginTop: '2.2mm' }}>
        <div className="gov-legal-head">1. Certificación Legal de Asistencia y Quórum (Art. 15°)</div>
        <div className="gov-legal-rule">
          El Presidente del Comité de Administración junto con la Administración General certifican la asistencia válida de <strong>{minute.totalUnitsPresent} copropietarios hábiles</strong> debidamente acreditados en la nómina de sala, representativos de un <strong>{minute.quorumAchieved}%</strong> de los derechos totales sobre los bienes de dominio común del condominio, reuniéndose el quórum legal exigido para sesionar y adoptar acuerdos vinculantes.
        </div>
      </div>

      <div className="gov-section-title">
        <span>2. Tabla de Materias Tratadas en la Sesión</span>
        <span className="sub">Orden del día según citación formal</span>
      </div>

      <div className="gov-agenda-list">
        {(minute.agendaItems || []).map((item, idx) => (
          <div className="gov-agenda-item" key={idx} style={{ gridTemplateColumns: 'auto 1fr' }}>
            <div className="gov-agenda-num">{idx + 1}</div>
            <div className="gov-agenda-main">
              <b>{String(item).replace(/^\d+\.\s*/, '')}</b>
            </div>
          </div>
        ))}
      </div>

      <div className="gov-section-title">
        <span>3. Acuerdos y Resoluciones Adoptadas</span>
        <span className="sub">Fuerza obligatoria · Art. 15° y Art. 20° Ley 21.442</span>
      </div>

      <div className="gov-cards">
        {(minute.resolutions || []).map((res, idx) => (
          <div className="gov-card" key={idx}>
            <div className="gov-card-head">
              <strong>ACUERDO OFICIAL N° {idx + 1}</strong>
              <span className="gov-pill ok">Aprobado en Sala</span>
            </div>
            <div className="gov-card-body">{res}</div>
          </div>
        ))}
      </div>

      <div className="gov-legal-box">
        <div className="gov-legal-head">4. Constancia de Cierre y Reducción a Escritura Pública (Art. 15° y 20°)</div>
        <div className="gov-legal-rule">
          {minute.notes || 'Habiéndose agotado los puntos de la tabla, se cierra la sesión extendiéndose la presente acta en el Libro Oficial Foliado.'}{' '}
          Se faculta al Administrador Titular y/o al Comité de Administración para reducir total o parcialmente la presente acta a escritura pública ante Notario Público e inscribir las personerías pertinentes cuando la ley así lo exija.
        </div>
      </div>

      <GovernanceClosingBand
        community={community}
        company={company}
        showQr={false}
        leftSigner={{
          hint: 'Firma y V°B° Asamblea',
          name: minute.presidentName || 'Presidente Comité de Administración',
          role: `Presidente Comité · RUT ${minute.presidentRut ? formatRut(minute.presidentRut) : '—'}`
        }}
        middleSigner={{
          hint: 'Certifica Redacción de Acta',
          name: minute.secretaryName || 'Secretario/a de Asamblea',
          role: `Secretario/a · RUT ${minute.secretaryRut ? formatRut(minute.secretaryRut) : '—'}`
        }}
        tailDocLabel={`Acta Oficial Folio ${minute.folio || 'ACTA-01'}`}
        adminRoleLabel={`Administrador · RNAC ${admin.rnacNumber}`}
      />
      </div>
    </div>
  );
}

/* ============================================================================
   05 · CARTA PODER SIMPLE OFICIAL DE REPRESENTACIÓN (ART. 16° Y D.S. N° 7)
   ============================================================================ */
export function SimpleProxyFormSheet({ community, company }) {
  const comm = resolveCommunityMeta(community);
  const currentYear = new Date().getFullYear();

  return (
    <div id="proxy-legal-template-doc" data-pdf-style="neutral">
      <div className="gov-sheet gov-sheet-single">
      <GovernanceHeader
        community={community}
        folio={`PODER-ART16-${currentYear}`}
        instrument="Mandato Simple"
        norm="Arts. 5° y 16° Ley 21.442"
        ribbonRight="REGISTRO DE ACREDITACIONES Y PODERES"
        title="Carta Poder Simple de Representación en Asamblea"
        subtitle={`Instrumento Oficial de Acreditación · ${comm.cleanName} · D.S. N° 7 MINVU`}
      />

      <div className="gov-intro">
        En la ciudad de <strong>{comm.city}</strong>, a ______ de _______________________ de <strong>{currentYear}</strong>, mediante el presente instrumento y en conformidad con lo dispuesto en los <strong>Artículos 5°, 15° y 16° de la Ley N° 21.442 sobre Copropiedad Inmobiliaria</strong> y su Reglamento (D.S. N° 7 MINVU), se otorga mandato de representación ante la Asamblea de Copropietarios de <strong>{comm.cleanName}</strong> (RUT {comm.rut}), ubicado en <strong>{comm.address}, {comm.city}</strong>.
      </div>

      <div className="gov-section-title">
        <span>1. Individualización del Copropietario Mandante</span>
        <span className="sub">Debe coincidir con el Registro de Copropietarios</span>
      </div>
      <div className="gov-form-block">
        <div className="gov-form-line">
          <span>Nombre Completo Titular:</span> <span className="gov-blank long" />
        </div>
        <div className="gov-form-line">
          <span>Cédula de Identidad / RUT:</span> <span className="gov-blank" />
          <span>Unidad / Casa / Depto N°:</span> <span className="gov-blank" />
        </div>
        <div className="gov-form-line">
          <span>Correo Electrónico Inscrito:</span> <span className="gov-blank" />
          <span>Teléfono Contacto:</span> <span className="gov-blank" />
        </div>
      </div>

      <div className="gov-section-title">
        <span>2. Individualización del Apoderado / Representante</span>
        <span className="sub">Mayor de edad debidamente identificado</span>
      </div>
      <div className="gov-form-block">
        <div className="gov-form-line">
          <span>Nombre Completo Apoderado:</span> <span className="gov-blank long" />
        </div>
        <div className="gov-form-line">
          <span>Cédula de Identidad / RUT:</span> <span className="gov-blank" />
          <span>Teléfono / Correo:</span> <span className="gov-blank" />
        </div>
        <div className="gov-checkbox-row">
          <strong>Calidad del Apoderado:</strong>
          <span className="gov-checkbox"><i /> Arrendatario/a u Ocupante</span>
          <span className="gov-checkbox"><i /> Cónyuge / Familiar</span>
          <span className="gov-checkbox"><i /> Otro Copropietario</span>
          <span className="gov-checkbox"><i /> Tercero Mandatario</span>
        </div>
      </div>

      <div className="gov-section-title">
        <span>3. Alcance del Mandato y Declaración Legal</span>
        <span className="sub">Válido para citación única y votaciones de tabla</span>
      </div>
      <div className="gov-form-block">
        <div className="gov-checkbox-row" style={{ marginBottom: '1.6mm' }}>
          <strong>Asambleas Autorizadas:</strong>
          <span className="gov-checkbox"><i /> Asamblea Ordinaria</span>
          <span className="gov-checkbox"><i /> Extraordinaria</span>
          <span className="gov-checkbox"><i /> Consulta Escrita</span>
          <span className="gov-checkbox"><i /> Facultad expresa Quórum 66% (Art. 15°)</span>
        </div>
        <div className="gov-legal-rule">
          Confiere facultad amplia con derecho a <strong>voz y voto</strong> para deliberar y votar sobre la totalidad de las materias incluidas en la citación oficial, elección o renovación de autoridades del Condominio y aprobación de acuerdos, obligándose el mandante a respetar íntegramente las resoluciones válidamente adoptadas. <strong>Nota Art. 5° y D.S. N° 7 MINVU:</strong> Si la unidad cuenta con arrendatario u ocupante, la representación supletoria aplica de pleno derecho salvo oposición escrita o nombramiento expreso distinto mediante este instrumento. Para materias de quórum reforzado del 66% se requiere autorización expresa.
        </div>
      </div>

      <div className="gov-legal-box" style={{ marginTop: '2mm' }}>
        <div className="gov-legal-head">4. Requisitos Obligatorios de Acreditación</div>
        <div className="gov-legal-rule">
          1) Adjuntar copia legible de la <strong>Cédula Nacional de Identidad por ambos lados</strong> del Copropietario Mandante y exhibir cédula vigente del Apoderado al momento del registro. 2) Entregar o cargar en el Portal de Residentes antes del inicio de la sesión para su validación en el Registro Oficial de Asistencia.
        </div>
      </div>

      <GovernanceClosingBand
        community={community}
        company={company}
        qrTitle="Enviar Poder en Línea"
        qrDescription="Escanea el QR para subir este poder firmado y copia de cédula a través de residentes.aranpro.cl."
        middleSigner={{
          hint: 'Firma del Copropietario Mandante',
          name: 'Copropietario Titular de la Unidad',
          role: 'RUT: _______________________'
        }}
        adminRoleLabel="Recepción y Registro Administración"
        tailDocLabel={`Carta Poder Simple Art. 16°`}
      />
      </div>
    </div>
  );
}

/* ============================================================================
   06 · ACTA DE SESIÓN DE COMITÉ DE ADMINISTRACIÓN (ARTS. 17° Y 20°)
   ============================================================================ */
export function CommitteeMeetingMinutesSheet({ community, company, minute }) {
  if (!minute) return null;
  const comm = resolveCommunityMeta(community);

  return (
    <div id="committee-minute-printable-doc" data-pdf-style="neutral">
      <div className="gov-sheet gov-sheet-flow">
      <GovernanceHeader
        community={community}
        folio={minute.folio || 'COM-ACTA-01'}
        instrument="Acta de Comité"
        norm="Arts. 17° y 20° Ley 21.442"
        ribbonRight="LIBRO OFICIAL DEL COMITÉ DE ADMINISTRACIÓN"
        title="Acta Oficial de Sesión de Comité de Administración"
        subtitle={`${minute.type || 'Sesión Ordinaria'} · ${comm.cleanName} · ${comm.city}`}
      />

      <div className="gov-ledger">
        <div className="gov-ledger-row">
          <div className="gov-cell">
            <span className="lbl">Fecha y Hora</span>
            <strong>{formatDate(minute.date)} · {minute.time || '19:30 hrs'}</strong>
          </div>
          <div className="gov-cell">
            <span className="lbl">Tipo de Sesión</span>
            <strong>{minute.type || 'Sesión Ordinaria'}</strong>
          </div>
          <div className="gov-cell">
            <span className="lbl">Modalidad / Lugar</span>
            <strong>{minute.modality || 'Mixta'}</strong>
          </div>
          <div className="gov-cell">
            <span className="lbl">Asistencia Comité</span>
            <strong>{(minute.attendees || []).length} Integrantes</strong>
          </div>
        </div>
      </div>

      <div className="gov-section-title">
        <span>1. Asistentes a la Sesión (Comité & Administración)</span>
        <span className="sub">{minute.place || comm.address}</span>
      </div>

      <table className="gov-table">
        <thead>
          <tr>
            <th>Nombre Completo</th>
            <th>Cargo / Representación</th>
            <th style={{ width: '13%' }}>Unidad</th>
            <th style={{ width: '17%' }}>RUT</th>
            <th style={{ width: '14%', textAlign: 'center' }}>Estado</th>
          </tr>
        </thead>
        <tbody>
          {(minute.attendees || []).map((att, idx) => (
            <tr key={idx}>
              <td><strong>{att.name}</strong></td>
              <td>{att.role}</td>
              <td>{att.unit || 'Casa'}</td>
              <td style={{ fontFamily: 'monospace' }}>{att.rut ? formatRut(att.rut) : '—'}</td>
              <td style={{ textAlign: 'center' }}>
                <span className="gov-pill ok">{att.status || 'PRESENTE'}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="gov-section-title">
        <span>2. Tabla de Temas Tratados</span>
        <span className="sub">Orden del día de sesión</span>
      </div>

      <div className="gov-agenda-list">
        {(minute.agendaTopics || []).map((topic, idx) => (
          <div className="gov-agenda-item" key={idx} style={{ gridTemplateColumns: 'auto 1fr' }}>
            <div className="gov-agenda-num">{idx + 1}</div>
            <div className="gov-agenda-main">
              <b>{String(topic).replace(/^\d+\.\s*/, '')}</b>
            </div>
          </div>
        ))}
      </div>

      <div className="gov-section-title">
        <span>3. Acuerdos y Resoluciones Aprobadas por el Comité (Art. 17°)</span>
        <span className="sub">{(minute.agreements || []).length} resoluciones</span>
      </div>

      <div className="gov-cards">
        {(minute.agreements || []).map((agr, idx) => (
          <div className="gov-card" key={idx}>
            <div className="gov-card-head">
              <strong>Acuerdo N° {idx + 1}</strong>
              <span className="gov-pill">Art. 17° Ley 21.442</span>
            </div>
            <div className="gov-card-body">{agr}</div>
          </div>
        ))}
      </div>

      {minute.tasks && minute.tasks.length > 0 ? (
        <>
          <div className="gov-section-title">
            <span>4. Compromisos y Tareas Asignadas (Plan de Acción)</span>
            <span className="sub">{minute.tasks.length} compromisos</span>
          </div>
          <table className="gov-table">
            <thead>
              <tr>
                <th>Tarea / Compromiso</th>
                <th style={{ width: '25%' }}>Responsable</th>
                <th style={{ width: '16%' }}>Vencimiento</th>
                <th style={{ width: '15%', textAlign: 'center' }}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {minute.tasks.map((task, idx) => (
                <tr key={idx}>
                  <td><strong>{task.title}</strong></td>
                  <td>{task.assignee}</td>
                  <td style={{ fontFamily: 'monospace' }}>{task.dueDate ? formatDate(task.dueDate) : '—'}</td>
                  <td style={{ textAlign: 'center' }}>
                    <span className={`gov-pill ${task.status === 'CUMPLIDA' ? 'ok' : 'warn'}`}>
                      {task.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}

      <div className="gov-legal-box">
        <div className="gov-legal-head">Fundamento Legal y Validez de Acuerdos (Arts. 17° y 20° Ley N° 21.442)</div>
        <div className="gov-legal-rule">
          {minute.notes || 'Habiéndose tratado todos los puntos de la tabla, se levanta la sesión extendiéndose la presente acta debidamente foliada.'}{' '}
          Los acuerdos adoptados por el Comité de Administración dentro de sus facultades legales y reglamentarias obligan a todos los copropietarios, arrendatarios y ocupantes mientras no sean dejados sin efecto por la Asamblea.
        </div>
      </div>

      <GovernanceClosingBand
        community={community}
        company={company}
        showQr={false}
        leftSigner={{
          hint: 'Firma y V°B° Presidencia',
          name: minute.presidentName || 'Presidente Comité de Administración',
          role: `Presidente Comité · RUT ${minute.presidentRut ? formatRut(minute.presidentRut) : '—'}`
        }}
        middleSigner={{
          hint: 'Firma Secretaría / Tesorería',
          name: minute.secretaryName || 'Secretario/a · Tesorero/a Comité',
          role: `Secretaría Comité · RUT ${minute.secretaryRut ? formatRut(minute.secretaryRut) : '—'}`
        }}
        tailDocLabel={`Acta Comité Folio ${minute.folio || 'COM-01'}`}
      />
      </div>
    </div>
  );
}

/* ============================================================================
   07 · CIRCULAR OFICIAL DEL COMITÉ DE ADMINISTRACIÓN (ART. 17° N° 1)
   ============================================================================ */
export function CommitteeCircularSheet({ community, company, circular }) {
  if (!circular) return null;
  const comm = resolveCommunityMeta(community);

  return (
    <div id="committee-circular-printable-doc" data-pdf-style="neutral">
      <div className="gov-sheet gov-sheet-single">
      <GovernanceHeader
        community={community}
        folio={circular.folio || 'CIRCULAR-COM-01'}
        instrument="Circular Oficial"
        norm="Art. 17° N° 1 Ley 21.442"
        ribbonRight="COMUNICADO OFICIAL DEL COMITÉ"
        title={circular.title || 'Circular Oficial del Comité de Administración'}
        subtitle={`${circular.category || 'Convivencia y Normativa'} · ${comm.cleanName}`}
      />

      <div className="gov-ledger">
        <div className="gov-ledger-row">
          <div className="gov-cell">
            <span className="lbl">Fecha de Emisión</span>
            <strong>{formatDate(circular.date)}</strong>
          </div>
          <div className="gov-cell">
            <span className="lbl">Categoría / Materia</span>
            <strong>{circular.category || 'Administración'}</strong>
          </div>
          <div className="gov-cell">
            <span className="lbl">Destinatarios</span>
            <strong>Toda la Comunidad</strong>
          </div>
          <div className="gov-cell">
            <span className="lbl">Vigencia Legal</span>
            <strong>Inmediata (Art. 17°)</strong>
          </div>
        </div>
        <div className="gov-ledger-row cols-2">
          <div className="gov-cell">
            <span className="lbl">Fundamento Jurídico Invocado</span>
            <b>{circular.legalCitation || 'Arts. 17° y 20° Ley N° 21.442'}</b>
          </div>
          <div className="gov-cell">
            <span className="lbl">Comunidad Emisora</span>
            <b>{comm.cleanName} · {comm.address}, {comm.city}</b>
          </div>
        </div>
      </div>

      <div className="gov-section-title">
        <span>Texto Oficial de la Circular</span>
        <span className="sub">De cumplimiento obligatorio para copropietarios y residentes</span>
      </div>

      <div className="gov-prose-box">
        {circular.body}
      </div>

      <div className="gov-legal-box">
        <div className="gov-legal-head">Fuerza Obligatoria y Canales de Cumplimiento (Ley N° 21.442)</div>
        <div className="gov-legal-rule">
          De conformidad a los <strong>Artículos 17° N° 1, 20° y 36° de la Ley N° 21.442</strong>, las circulares e instrucciones dictadas por el Comité de Administración en resguardo de los bienes comunes, seguridad y convivencia integran la normativa interna del condominio. Su infracción reiterada faculta a la Administración para cursar las multas reglamentarias correspondientes.
        </div>
      </div>

      <GovernanceClosingBand
        community={community}
        company={company}
        qrTitle="Mural Digital y Consultas"
        qrDescription="Escanea el QR o ingresa a residentes.aranpro.cl para revisar comunicados publicados y enviar observaciones."
        middleSigner={{
          hint: 'Por el Comité de Administración',
          name: 'Comité de Administración',
          role: circular.committeeSigners || `${comm.cleanName} · Art. 17°`
        }}
        adminRoleLabel="Ejecución y Custodia · Administración"
        tailDocLabel={`Circular ${circular.folio || 'COM-01'}`}
      />
      </div>
    </div>
  );
}

/* ============================================================================
   08 · OFICIO LEGAL DE SUSPENSIÓN DE SUMINISTRO ELÉCTRICO (ART. 27° LEY 21.442)
   ============================================================================ */
export function ElectricSuspensionOficioSheet({
  community,
  company,
  powerCutForm = {},
  selectedUnit = {},
  totalDebt = 0,
  monthsDue = 3,
  committeeMembers = []
}) {
  const comm = resolveCommunityMeta(community);
  const president =
    committeeMembers.find((m) => String(m.role || '').toLowerCase().includes('presid')) ||
    committeeMembers[0] || {
      name: 'Presidente Comité de Administración',
      role: 'Presidente Comité',
      unitNumber: ''
    };
  const treasurerOrSec =
    committeeMembers.find((m) => /tesor|secret/i.test(String(m.role || ''))) ||
    committeeMembers[1] || {
      name: 'Secretario / Tesorero Comité',
      role: 'Tesorero/a Comité',
      unitNumber: ''
    };

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div id="committee-powercut-printable-doc" data-pdf-style="neutral">
      <div className="gov-sheet gov-sheet-single">
      <GovernanceHeader
        community={community}
        folio={powerCutForm.resolutionFolio || 'RES-COM-CORTE-01'}
        instrument="Oficio Art. 27°"
        norm="Arts. 20° y 27° Ley 21.442"
        ribbonRight="PROCEDIMIENTO ESPECIAL DE MOROSIDAD"
        title="Oficio Formal de Suspensión de Suministro Eléctrico"
        subtitle={`Requerimiento a Concesionaria Eléctrica · Emisión ${formatDate(todayIso)}`}
        urgent={true}
      />

      <div className="gov-ledger" style={{ borderColor: '#FCA5A5' }}>
        <div className="gov-ledger-row cols-2" style={{ background: '#FEF2F2' }}>
          <div className="gov-cell">
            <span className="lbl" style={{ color: '#991B1B' }}>Empresa Destinataria</span>
            <strong>{(powerCutForm.company || 'CGE Distribución Eléctrica S.A.').toUpperCase()}</strong>
            <small>Gerencia Comercial & Operaciones de Distribución · Presente</small>
          </div>
          <div className="gov-cell tone-rose">
            <span className="lbl" style={{ color: '#991B1B' }}>Deuda Certificada y Cuotas</span>
            <strong>{formatCLP(totalDebt)} ({monthsDue} meses impagos)</strong>
            <small>N° Cliente: {powerCutForm.clientNumber || '—'} · Medidor: {powerCutForm.meterNumber || '—'}</small>
          </div>
        </div>
      </div>

      <div className="gov-intro is-urgent">
        <strong>MATERIA:</strong> Solicita suspensión material de suministro eléctrico por morosidad superior a tres cuotas de gastos comunes (<strong>Artículos 20°, 27° y 37° de la Ley N° 21.442 sobre Copropiedad Inmobiliaria</strong>).<br />
        De nuestra consideración: la Administración de <strong>{comm.cleanName}</strong>, contando con el acuerdo expreso del Comité de Administración, solicita ejecutar el corte del suministro de energía eléctrica de la unidad abajo individualizada:
      </div>

      <div className="gov-section-title" style={{ borderLeftColor: '#991B1B', color: '#7F1D1D' }}>
        <span>1. Individualización del Inmueble y Suministro Afectado</span>
        <span className="sub">Antecedentes verificados ante Registro y Cartola</span>
      </div>

      <table className="gov-table">
        <tbody>
          <tr className="is-keyval">
            <td>Condominio / Comunidad</td>
            <td><strong>{comm.cleanName}</strong> (RUT {comm.rut})</td>
          </tr>
          <tr className="is-keyval">
            <td>Dirección del Inmueble</td>
            <td>{comm.address}, {comm.city}</td>
          </tr>
          <tr className="is-keyval">
            <td>Unidad Afectada</td>
            <td><strong>{selectedUnit.tower ? `${selectedUnit.tower} · ` : ''}Casa / Unidad N° {selectedUnit.number || '—'}</strong></td>
          </tr>
          <tr className="is-keyval">
            <td>Copropietario / Ocupante</td>
            <td>{selectedUnit.owner || 'Copropietario Titular'} (RUT: {selectedUnit.rut ? formatRut(selectedUnit.rut) : '—'})</td>
          </tr>
          <tr className="is-keyval">
            <td>N° Cliente Distribuidora</td>
            <td><strong style={{ color: '#991B1B', fontFamily: 'monospace' }}>{powerCutForm.clientNumber || '—'}</strong></td>
          </tr>
          <tr className="is-keyval">
            <td>N° Medidor Eléctrico</td>
            <td><strong style={{ fontFamily: 'monospace' }}>{powerCutForm.meterNumber || '—'}</strong></td>
          </tr>
          <tr className="is-keyval">
            <td>Monto Total Devengado</td>
            <td><strong style={{ color: '#991B1B' }}>{formatCLP(totalDebt)}</strong> ({monthsDue} cuotas continuas o discontinuas impagas)</td>
          </tr>
        </tbody>
      </table>

      <div className="gov-legal-box is-urgent">
        <div className="gov-legal-head">2. Fundamento Legal y Resolución del Comité de Administración</div>
        <div className="gov-legal-rule">
          <strong>1. Artículo 27° Ley N° 21.442:</strong> Habiendo incurrido el copropietario en mora de tres o más cuotas de gastos comunes, el administrador, autorizado por el comité de administración, puede requerir a la empresa distribuidora la suspensión del suministro eléctrico.<br />
          <strong>2. Aviso Previo:</strong> Consta en los registros que se notificó formalmente al deudor otorgando plazo de <strong>{powerCutForm.warningDays || 3} días hábiles</strong> para regularizar o convenir pago sin respuesta.<br />
          <strong>3. Acuerdo del Comité:</strong> <em>"{powerCutForm.notes}"</em> — Ejecútese conforme a normativa SEC vigente.
        </div>
      </div>

      <GovernanceClosingBand
        community={community}
        company={company}
        showQr={false}
        leftSigner={{
          hint: 'Autoriza Comité (Art. 27°)',
          name: president.name,
          role: `${president.role}${president.unitNumber ? ` (${president.unitNumber})` : ''}`
        }}
        middleSigner={{
          hint: 'Autoriza Comité (Art. 27°)',
          name: treasurerOrSec.name,
          role: `${treasurerOrSec.role}${treasurerOrSec.unitNumber ? ` (${treasurerOrSec.unitNumber})` : ''}`
        }}
        tailDocLabel={`Oficio Corte Eléctrico ${powerCutForm.resolutionFolio || 'ART27'}`}
      />
      </div>
    </div>
  );
}

/* ============================================================================
   09 · BITÁCORA OFICIAL DE MANTENCIONES PREVENTIVAS (ART. 40° LEY 21.442)
   ============================================================================ */
export function MaintenanceOfficialLogSheet({
  community,
  company,
  maintenances = [],
  excludedMaintenances = [],
  urgentCount = 0,
  upcomingCount = 0,
  okCount = 0,
  totalAnnualBudget = 0,
  calculateUrgency
}) {
  const comm = resolveCommunityMeta(community);
  const todayIso = new Date().toISOString().slice(0, 10);
  const compliancePct = ((okCount / (maintenances.length || 1)) * 100).toFixed(0);

  return (
    <div id="maintenance-official-log-printable" data-pdf-style="neutral">
      <div className="gov-sheet gov-sheet-flow">
      <GovernanceHeader
        community={community}
        folio={`BIT-MANT-${todayIso.slice(0, 4)}`}
        instrument="Bitácora Art. 40°"
        norm="Art. 40° Ley 21.442 · SEC"
        ribbonRight="PLAN ANUAL DE MANTENCIONES PREVENTIVAS"
        title="Bitácora Oficial de Mantenciones Preventivas y Certificaciones"
        subtitle={`Art. 40° Ley N° 21.442 · D.S. N° 44 (Incendios) · D.S. N° 66 SEC · Emisión ${formatDate(todayIso)}`}
      />

      <div className="gov-ledger">
        <div className="gov-ledger-row">
          <div className="gov-cell">
            <span className="lbl">Sistemas Monitoreados</span>
            <strong>{maintenances.length} equipos críticos</strong>
          </div>
          <div className={`gov-cell ${urgentCount > 0 ? 'tone-rose' : ''}`}>
            <span className="lbl">Urgentes (≤ 10 días)</span>
            <strong>{urgentCount} {urgentCount === 1 ? 'vencimiento' : 'vencimientos'}</strong>
          </div>
          <div className={`gov-cell ${upcomingCount > 0 ? 'tone-amber' : ''}`}>
            <span className="lbl">Próximas (11–30 días)</span>
            <strong>{upcomingCount} por agendar</strong>
          </div>
          <div className="gov-cell tone-emerald">
            <span className="lbl">Al Día / Vigentes</span>
            <strong>{okCount} de {maintenances.length} ({compliancePct}%)</strong>
          </div>
        </div>
        <div className="gov-ledger-row cols-2">
          <div className="gov-cell">
            <span className="lbl">Presupuesto Anual Proyectado de Mantenciones</span>
            <b>{formatCLP(totalAnnualBudget)}</b>
          </div>
          <div className="gov-cell">
            <span className="lbl">Custodia Documental y Certificados</span>
            <b>Repositorio Digital ARANPRO · Inspección Comité y SEC</b>
          </div>
        </div>
      </div>

      <div className="gov-section-title">
        <span>1. Nómina y Bitácora Técnica de Instalaciones Comunes</span>
        <span className="sub">Control obligatorio de periodicidad y certificaciones</span>
      </div>

      <table className="gov-table">
        <thead>
          <tr>
            <th>Sistema / Instalación</th>
            <th>Normativa</th>
            <th>Última</th>
            <th>Vencimiento</th>
            <th>Proveedor Asignado</th>
            <th style={{ textAlign: 'right' }}>Costo Est.</th>
            <th style={{ textAlign: 'center' }}>Estado</th>
          </tr>
        </thead>
        <tbody>
          {maintenances.map((m) => {
            const status = calculateUrgency ? calculateUrgency(m.nextDueDate) : { isUrgent: false, isUpcoming: false };
            return (
              <tr key={m.id}>
                <td>
                  <strong>{m.name}</strong>
                  <div style={{ fontSize: '7.1pt', color: '#5C6262' }}>{m.frequency} · {m.category}</div>
                </td>
                <td style={{ fontFamily: 'monospace', fontSize: '7.4pt' }}>{m.legalRequirement}</td>
                <td style={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}>{formatDate(m.lastDate || m.lastServiceDate)}</td>
                <td style={{ fontFamily: 'monospace', fontWeight: 700, whiteSpace: 'nowrap' }}>{formatDate(m.nextDueDate)}</td>
                <td>
                  <div style={{ fontWeight: 600 }}>{m.providerName || 'Por asignar'}</div>
                  {(m.providerContact || m.providerPhone) ? (
                    <div style={{ fontSize: '7pt', fontFamily: 'monospace', color: '#5C6262' }}>
                      {m.providerContact || m.providerPhone}
                    </div>
                  ) : null}
                </td>
                <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 700, whiteSpace: 'nowrap' }}>
                  {formatCLP(m.estimatedCost)}
                </td>
                <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                  <span className={`gov-pill ${status.isUrgent ? 'danger' : status.isUpcoming ? 'warn' : 'ok'}`}>
                    {status.isUrgent ? '¡Urgente!' : status.isUpcoming ? 'Próximo' : 'Al Día'}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {excludedMaintenances.length > 0 && (
        <div style={{ marginTop: '3mm', padding: '2mm 3mm', background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '1.5mm', fontSize: '7.5pt', color: '#334155' }}>
          <strong>Constancia técnica de instalaciones no aplicables por tipología del condominio ({excludedMaintenances.length}):</strong>{' '}
          {excludedMaintenances.map((m) => m.name).join(' · ')}.
        </div>
      )}

      <div className="gov-legal-box">
        <div className="gov-legal-head">2. Obligación Legal y Custodia Técnica (Art. 40° Ley N° 21.442)</div>
        <div className="gov-legal-grid">
          <div className="gov-legal-rule">
            <strong>• Responsabilidad de Certificación (Art. 40°):</strong> Es deber del Administrador velar por la mantención preventiva y certificación vigente de ascensores, calderas, redes de gas (SEC), sistemas húmedos y extintores (D.S. N° 44) y portones automáticos.
          </div>
          <div className="gov-legal-rule">
            <strong>• Respaldo para Auditoría:</strong> Las órdenes de trabajo, boletas o facturas, fichas técnicas y sellos de inspección se custodian en el archivo digital de la Administración a disposición del Comité, copropietarios y organismos fiscalizadores.
          </div>
        </div>
      </div>

      <GovernanceClosingBand
        community={community}
        company={company}
        showQr={false}
        leftSigner={{
          hint: 'Recepción y Visación Comité',
          name: 'Presidente Comité de Administración',
          role: `${comm.cleanName} · Art. 17° y 40°`
        }}
        tailDocLabel={`Bitácora Mantenciones ${formatDate(todayIso)}`}
      />
      </div>
    </div>
  );
}

/* ============================================================================
   10 · LIBRO OFICIAL DE SUGERENCIAS Y RECLAMOS (ARTS. 20° Y 21° LEY 21.442)
   ============================================================================ */
export function ComplaintsOfficialBookSheet({ community, company, tickets = [] }) {
  const comm = resolveCommunityMeta(community);
  const todayIso = new Date().toISOString().slice(0, 10);
  const pendingCount = tickets.filter((t) => t.status === 'PENDIENTE').length;
  const inProgressCount = tickets.filter((t) => t.status === 'EN_GESTION').length;
  const resolvedCount = tickets.filter((t) => t.status === 'RESUELTO').length;

  return (
    <div id="complaints-official-book-printable" data-pdf-style="neutral">
      <div className="gov-sheet gov-sheet-flow">
      <GovernanceHeader
        community={community}
        folio={`LIB-REC-${todayIso.slice(0, 4)}`}
        instrument="Libro Oficial"
        norm="Arts. 20° y 21° Ley 21.442"
        ribbonRight="LIBRO FOLIADO DE SUGERENCIAS Y RECLAMOS"
        title="Libro Oficial de Sugerencias, Reclamos y Resoluciones"
        subtitle={`Control Trazable de Requerimientos Vecinales · Emisión ${formatDate(todayIso)}`}
      />

      <div className="gov-ledger">
        <div className="gov-ledger-row">
          <div className="gov-cell">
            <span className="lbl">Total Asientos</span>
            <strong>{tickets.length} registros</strong>
          </div>
          <div className={`gov-cell ${pendingCount > 0 ? 'tone-amber' : ''}`}>
            <span className="lbl">Pendientes</span>
            <strong>{pendingCount} sin cierre</strong>
          </div>
          <div className="gov-cell">
            <span className="lbl">En Gestión</span>
            <strong>{inProgressCount} con acción</strong>
          </div>
          <div className="gov-cell tone-emerald">
            <span className="lbl">Resueltos</span>
            <strong>{resolvedCount} conformes</strong>
          </div>
        </div>
      </div>

      <div className="gov-section-title">
        <span>1. Registro Detallado de Asientos y Respuestas Oficiales</span>
        <span className="sub">{tickets.length} asientos foliados correlativamente</span>
      </div>

      <div className="gov-cards">
        {tickets.map((t) => {
          const statusLabel = t.status === 'RESUELTO' ? 'RESUELTO' : t.status === 'EN_GESTION' ? 'EN GESTIÓN' : 'PENDIENTE';
          const statusClass = t.status === 'RESUELTO' ? 'ok' : t.status === 'EN_GESTION' ? 'info' : 'warn';
          return (
            <div className="gov-card" key={t.id}>
              <div className="gov-card-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: '2mm', flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'monospace', fontWeight: 800, background: '#F5F4EF', border: '1px solid #D4B895', padding: '0.3mm 1.5mm', borderRadius: '3px' }}>
                    {t.folio}
                  </span>
                  <span className={`gov-pill ${t.type === 'Reclamo' ? 'danger' : 'ok'}`}>
                    {(t.type || 'Reclamo').toUpperCase()}
                  </span>
                  <strong>{t.unitNumber} · {t.residentName}</strong>
                  {t.implicatedUnitNumber ? (
                    <span className="gov-pill warn">Implicado: {t.implicatedUnitNumber}</span>
                  ) : null}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '2mm', whiteSpace: 'nowrap', fontSize: '7.4pt', color: '#4A4F4F' }}>
                  <span>Ingreso: {formatDate(t.date)}</span>
                  <span className={`gov-pill ${statusClass}`}>{statusLabel}</span>
                </div>
              </div>

              <div className="gov-card-body">
                <strong>{t.title}</strong> <span style={{ color: '#5C6262' }}>({t.category})</span>
                <div style={{ marginTop: '0.8mm', fontStyle: 'italic', color: '#334155' }}>"{t.description}"</div>

                {t.adminResponse ? (
                  <div className="gov-response-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#2F3739', marginBottom: '0.4mm' }}>
                      <span>Respuesta Oficial Administración ARANPRO</span>
                      {t.adminResponseDate ? <span style={{ fontFamily: 'monospace', fontSize: '7pt' }}>{formatDate(t.adminResponseDate)}</span> : null}
                    </div>
                    <div>{t.adminResponse}</div>
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <div className="gov-legal-box">
        <div className="gov-legal-head">2. Validez Probatoria y Custodia Legal (Arts. 20° y 21° Ley N° 21.442)</div>
        <div className="gov-legal-grid">
          <div className="gov-legal-rule">
            <strong>• Respuesta y Fiscalización (Art. 20°):</strong> Corresponde al Administrador velar por el cumplimiento del Reglamento de Copropiedad y dar respuesta formal y trazable a las presentaciones escritas de los copropietarios y residentes.
          </div>
          <div className="gov-legal-rule">
            <strong>• Mérito Probatorio (Art. 21°):</strong> Los asientos, advertencias preventivas y resoluciones registradas integran la bitácora oficial del condominio con mérito probatorio ante el Comité de Administración y el Juzgado de Policía Local competente.
          </div>
        </div>
      </div>

      <GovernanceClosingBand
        community={community}
        company={company}
        showQr={false}
        leftSigner={{
          hint: 'Visación Comité de Administración',
          name: 'Presidente Comité de Administración',
          role: `${comm.cleanName} · Art. 17° y 21°`
        }}
        tailDocLabel={`Libro Oficial Reclamos ${formatDate(todayIso)}`}
      />
      </div>
    </div>
  );
}

/* ============================================================================
   11 · ACTA Y CERTIFICADO DE ESCRUTINIO DE CONSULTA POR ESCRITO (ART. 15° LEY 21.442)
   ============================================================================ */
export function WrittenConsultationCertificateSheet({
  community,
  company,
  consultation = {},
  units = [],
  scrutiny = {}
}) {
  const comm = resolveCommunityMeta(community);
  const folioCode = consultation.folio || `CONS-${new Date().getFullYear()}-01`;
  const votes = consultation.votes || {};
  const quorumRequired = Number(consultation.requiredQuorumPct || 50.0001);
  const inFavorPct = Number(scrutiny.totalInFavorAlicuota || 0);
  const againstPct = Number(scrutiny.totalAgainstAlicuota || 0);
  const abstainPct = Number(scrutiny.totalAbstainAlicuota || 0);
  const participatedPct = inFavorPct + againstPct + abstainPct;
  const inFavorCount = Number(scrutiny.inFavorCount || 0);
  const againstCount = Number(scrutiny.againstCount || 0);
  const abstainCount = Number(scrutiny.abstainCount || 0);
  const pendingCount = Number(scrutiny.pendingCount || 0);
  const isApproved = inFavorPct >= quorumRequired;

  const votedRows = units
    .filter((u) => Boolean(votes[u.number]))
    .map((u) => {
      const voteObj = votes[u.number];
      const share = parseFloat(u.sharePercentage) || (100 / (units.length || 1));
      return {
        number: u.number,
        owner: voteObj.voterName || u.owner || 'Copropietario',
        share,
        value: voteObj.value || 'Abstención',
        timestamp: voteObj.timestamp || consultation.endDate
      };
    });

  return (
    <div id="written-consultation-printable-doc" data-pdf-style="neutral">
      <div className="gov-sheet gov-sheet-flow">
        <GovernanceHeader
          community={community}
          folio={`FOLIO N° ${folioCode}`}
          instrument="Consulta Escrita"
          norm="Art. 15° Ley 21.442 y D.S. N° 7"
          ribbonRight="URNA DIGITAL Y LIBRO OFICIAL DE ACTAS"
          title="Acta y Certificado de Escrutinio · Consulta por Escrito"
          subtitle={consultation.title || 'Consulta Oficial por Escrito a la Comunidad'}
        />

        <div className="gov-ledger">
          <div className="gov-ledger-row">
            <div className="gov-cell">
              <span className="lbl">Período Legal de Votación</span>
              <strong>{formatDate(consultation.startDate)} al {formatDate(consultation.endDate)}</strong>
            </div>
            <div className="gov-cell">
              <span className="lbl">Participación Acreditada</span>
              <strong>{inFavorCount + againstCount + abstainCount} de {units.length} unid. ({participatedPct.toFixed(2)}%)</strong>
            </div>
            <div className="gov-cell">
              <span className="lbl">Quórum Legal Exigido</span>
              <strong>{quorumRequired.toFixed(1)}% derechos totales</strong>
            </div>
            <div className={`gov-cell ${isApproved ? 'tone-emerald' : 'tone-amber'}`}>
              <span className="lbl">Dictamen Escrutinio</span>
              <strong>{isApproved ? 'APROBADA' : consultation.status === 'ACTIVA' ? 'EN PROCESO' : 'NO APROBADA'} ({inFavorPct.toFixed(2)}%)</strong>
            </div>
          </div>
        </div>

        <div className="gov-intro">
          <strong>Materia Sometida a Decisión Escrita:</strong> {consultation.title}. {consultation.description || ''}{' '}
          <em>({consultation.legalBasis || 'Art. 15° Ley N° 21.442 y D.S. N° 7 MINVU'}).</em>
        </div>

        <div className="gov-section-title">
          <span>1. Cuadro Oficial de Escrutinio por Derechos en el Condominio</span>
          <span className="sub">Cómputo ponderado por alícuota sobre 100,00% del dominio común</span>
        </div>

        <table className="gov-table">
          <thead>
            <tr>
              <th>Opción / Estado de Pronunciamiento</th>
              <th style={{ width: '18%', textAlign: 'center' }}>Unidades</th>
              <th style={{ width: '20%', textAlign: 'right' }}>% Alícuota</th>
              <th style={{ width: '24%', textAlign: 'center' }}>Incidencia Legal</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Votos A Favor</strong> (Aprueban la moción consultada)</td>
              <td style={{ textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}>{inFavorCount}</td>
              <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 700 }}>{inFavorPct.toFixed(2)}%</td>
              <td style={{ textAlign: 'center' }}>
                <span className={`gov-pill ${isApproved ? 'ok' : 'warn'}`}>{isApproved ? 'Supera Quórum' : 'Bajo Umbral'}</span>
              </td>
            </tr>
            <tr>
              <td><strong>Votos En Contra</strong> (Rechazan la moción consultada)</td>
              <td style={{ textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}>{againstCount}</td>
              <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 700 }}>{againstPct.toFixed(2)}%</td>
              <td style={{ textAlign: 'center' }}><span className="gov-pill">Cómputo Negativo</span></td>
            </tr>
            <tr>
              <td><strong>Abstenciones Expresas</strong></td>
              <td style={{ textAlign: 'center', fontFamily: 'monospace' }}>{abstainCount}</td>
              <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>{abstainPct.toFixed(2)}%</td>
              <td style={{ textAlign: 'center' }}><span className="gov-pill">Sin Preferencia</span></td>
            </tr>
            <tr>
              <td><strong>Unidades sin Pronunciamiento al Corte</strong></td>
              <td style={{ textAlign: 'center', fontFamily: 'monospace' }}>{pendingCount}</td>
              <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>{Math.max(0, 100 - participatedPct).toFixed(2)}%</td>
              <td style={{ textAlign: 'center' }}><span className="gov-pill warn">No Emitido</span></td>
            </tr>
          </tbody>
        </table>

        {votedRows.length > 0 && (
          <>
            <div className="gov-section-title">
              <span>2. Nómina Nominal Auditada de Votos Emitidos (Art. 5° y Art. 15°)</span>
              <span className="sub">{votedRows.length} sufragios verificados de copropietarios hábiles</span>
            </div>
            <table className="gov-table">
              <thead>
                <tr>
                  <th style={{ width: '14%' }}>Unidad</th>
                  <th>Copropietario / Representante Hábil</th>
                  <th style={{ width: '14%', textAlign: 'right' }}>Alícuota</th>
                  <th style={{ width: '20%', textAlign: 'center' }}>Pronunciamiento</th>
                  <th style={{ width: '18%', textAlign: 'center' }}>Registro</th>
                </tr>
              </thead>
              <tbody>
                {votedRows.slice(0, 14).map((r) => (
                  <tr key={r.number}>
                    <td style={{ fontWeight: 700, fontFamily: 'monospace' }}>Unid. {r.number}</td>
                    <td>{r.owner}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>{r.share.toFixed(2)}%</td>
                    <td style={{ textAlign: 'center' }}>
                      <span className={`gov-pill ${r.value.includes('A Favor') ? 'ok' : r.value.includes('En Contra') ? 'danger' : ''}`}>
                        {r.value}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center', fontFamily: 'monospace', fontSize: '7.2pt' }}>{formatDate(String(r.timestamp).slice(0, 10))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        <div className="gov-legal-box">
          <div className="gov-legal-head">3. Certificación de Formalidades Legales (Art. 15° Ley N° 21.442 y D.S. N° 7 MINVU)</div>
          <div className="gov-legal-grid">
            <div className="gov-legal-rule">
              <strong>• Sesión Informativa Previa y Antecedentes:</strong> Se deja constancia del despacho previo de los antecedentes de la materia consultada y del cumplimiento de las formalidades del Art. 15° y D.S. N° 7 MINVU.
            </div>
            <div className="gov-legal-rule">
              <strong>• Efecto Vinculante y Custodia:</strong> {isApproved ? 'Habiéndose reunido el quórum legal exigido, el acuerdo adoptado por escrito rige con plena fuerza obligatoria para toda la comunidad.' : 'El presente escrutinio certifica fielmente los respaldos electrónicos e individuales custodiados por la Administración.'}
            </div>
          </div>
        </div>

        <GovernanceClosingBand
          community={community}
          company={company}
          showQr={false}
          leftSigner={{
            hint: 'Certificación Comité de Administración',
            name: 'Presidente Comité de Administración',
            role: `${comm.cleanName} · Art. 15° y 17°`
          }}
          tailDocLabel={`Acta Consulta Escrita ${folioCode}`}
        />
      </div>
    </div>
  );
}
