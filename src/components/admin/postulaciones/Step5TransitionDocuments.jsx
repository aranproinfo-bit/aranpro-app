import React from 'react';
import {
  CanonicalPdfHeader,
  CanonicalPdfPageFooter,
  CanonicalPdfFinalSignature,
  canonicalPortraitPrintStyles
} from '../../common/CanonicalPdfParts';
import { TransitionChecklistPrint, transitionChecklistPrintStyles } from './TransitionChecklist';
import { CommitteeGuide, committeeGuidePrintStyles } from './CommitteeGuides';

const LINE_BLANK = '________________________';
const cleanOrBlank = (v, blank = LINE_BLANK) => (typeof v === 'string' && v.trim() ? v.trim() : blank);

const scopedCanonical = canonicalPortraitPrintStyles
  .replace(/@page\s*\{[^}]*\}/g, '')
  .replace(/(^|})([^{}]+)\{/g, (_match, end, selectors) => `${end}${selectors.split(',').map((s) => `.step5-canonical-doc ${s.trim()}`).join(', ')}{`);

export const terminationNoticePrintStyles = `
  @page { size: letter portrait; margin: 0 !important; }
  .aranpro-print-watermark { display: none !important; }
  .termination-letter-sheet {
    width: 215.9mm !important;
    height: 279.4mm !important;
    min-height: 279.4mm !important;
    max-height: 279.4mm !important;
    padding: 15mm 18mm 14mm 18mm !important;
    box-sizing: border-box !important;
    background: #ffffff !important;
    color: #0f172a !important;
    display: flex !important;
    flex-direction: column !important;
    justify-content: space-between !important;
    overflow: hidden !important;
    page-break-after: avoid !important;
    break-after: avoid !important;
  }
  .termination-letter-sheet .sig-block {
    page-break-inside: avoid !important;
    break-inside: avoid !important;
  }
`;

export const assemblyClausesPrintStyles = `${canonicalPortraitPrintStyles}
  .dossier-page + .dossier-page { break-before: page !important; page-break-before: always !important; }
`;

export const transitionPackagePrintStyles = `${canonicalPortraitPrintStyles}
  ${transitionChecklistPrintStyles}
  ${committeeGuidePrintStyles}
  .dossier-page + .dossier-page { break-before: page !important; page-break-before: always !important; }
`;

/**
 * 1. CARTA DE TÉRMINO DE FUNCIONES Y PREAVISO AL ADMINISTRADOR SALIENTE
 * Documento neutro emitido por el Comité de Administración (intencionalmente sin logo ARANPRO).
 * Único árbol compartido 1:1 entre pantalla, modal de Vista Previa e impresión PDF.
 */
export function TerminationNoticeSheet({
  terminationNotice = {},
  printableId = null
}) {
  const currentYear = new Date().getFullYear();
  const city = cleanOrBlank(terminationNotice.city, '________________');
  const noticeDate = cleanOrBlank(terminationNotice.date, `____ de ____________ de ${currentYear}`);
  const outgoingAdmin = cleanOrBlank(terminationNotice.outgoingAdmin, '____________________________________');
  const condo = cleanOrBlank(terminationNotice.condo, '____________________________________');
  const endDate = cleanOrBlank(terminationNotice.endDate, `____ de ____________ de ${currentYear}`);
  const committeePresident = cleanOrBlank(terminationNotice.committeePresident, '____________________________________');
  const agreementRef = typeof terminationNotice.agreementReference === 'string' ? terminationNotice.agreementReference.trim() : '';

  return (
    <div {...(printableId ? { id: printableId } : {})} data-pdf-style="neutral">
      <div
        data-pdf-style="neutral"
        className="dossier-page termination-letter-sheet bg-white text-slate-900 shadow-md mx-auto"
        style={{
          width: '215.9mm',
          minHeight: '279.4mm',
          padding: '15mm 18mm 14mm 18mm',
          boxSizing: 'border-box',
          fontFamily: "'Times New Roman', Georgia, serif",
          fontSize: '10.6pt',
          lineHeight: 1.34,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between'
        }}
      >
        <div>
          <div style={{ borderBottom: '1.5px solid #1e293b', paddingBottom: '8px', marginBottom: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', fontFamily: 'Arial, sans-serif' }}>
            <div>
              <div style={{ fontSize: '9.5pt', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: '#0f172a' }}>
                Comité de Administración • {condo}
              </div>
              <div style={{ fontSize: '8pt', color: '#475569' }}>
                Comunicación Oficial conforme a los Artículos 17°, 18°, 20° y 21° de la Ley N° 21.442 sobre Copropiedad Inmobiliaria
              </div>
            </div>
            <div style={{ fontSize: '9pt', color: '#334155', textAlign: 'right' }}>
              {city}, {noticeDate}
            </div>
          </div>

          <div style={{ marginBottom: '12px' }}>
            <p style={{ margin: 0 }}>Señor(a)</p>
            <p style={{ margin: 0, fontWeight: 700 }}>{outgoingAdmin}</p>
            <p style={{ margin: 0 }}>Administrador(a) de {condo}</p>
            <p style={{ margin: 0, fontWeight: 700 }}>Presente</p>
          </div>

          <p style={{ margin: '0 0 11px 0', padding: '6px 10px', background: '#f8fafc', borderLeft: '3px solid #334155', fontFamily: 'Arial, sans-serif', fontSize: '9.3pt' }}>
            <strong>REF.:</strong> Notificación formal de término de funciones de administración, plazo de aviso de 30 días y requerimiento de entrega documentada (Arts. 20° y 21° Ley N° 21.442).
          </p>

          <p style={{ margin: '0 0 7px 0' }}>De nuestra consideración:</p>

          <p style={{ margin: '0 0 7px 0', textAlign: 'justify' }}>
            Por medio de la presente, y en cumplimiento del acuerdo adoptado por los órganos de administración de la Comunidad{agreementRef ? <> según consta en <strong>{agreementRef}</strong></> : ''}, notificamos formalmente a usted el término de la prestación de sus servicios como Administrador(a) de <strong>{condo}</strong>.
          </p>

          <p style={{ margin: '0 0 7px 0', textAlign: 'justify' }}>
            Con el propósito de resguardar una transición ordenada y conforme al plazo de aviso aplicable, sus funciones se extenderán por <strong>30 días corridos a contar de la notificación del presente instrumento</strong>, fijándose como último día efectivo de su gestión el <strong>{endDate}</strong>.
          </p>

          <p style={{ margin: '0 0 6px 0', textAlign: 'justify' }}>
            En estricto apego a los <strong>Artículos 20° y 21° de la Ley N° 21.442</strong> y su Reglamento (<strong>D.S. N° 7 del MINVU</strong>), solicitamos preparar y poner a disposición del Comité, al término de su mandato, los siguientes antecedentes y cierres obligatorios:
          </p>

          <ol style={{ margin: '0 0 8px 0', paddingLeft: '20px', textAlign: 'justify', listStyleType: 'decimal' }}>
            <li style={{ marginBottom: '3px' }}>
              <strong>Rendición Final Documentada (Art. 21°):</strong> Balance de ingresos y egresos al corte del {endDate}, cartolas bancarias íntegras, conciliaciones, estado del Fondo Común de Reserva, nómina de morosidad y cuentas por pagar a proveedores.
            </li>
            <li style={{ marginBottom: '3px' }}>
              <strong>Libros y Archivo Legal Comunitario:</strong> Libro de Actas de Asambleas y del Comité, Registro actualizado de Copropietarios, Arrendatarios y Ocupantes (Art. 9°), Reglamento de Copropiedad, pólizas vigentes, planos, certificaciones técnicas (gas SEC, ascensores, bombas) y bitácoras de mantención.
            </li>
            <li style={{ marginBottom: '3px' }}>
              <strong>Expedientes Laborales y Previsionales:</strong> Contratos y anexos del personal, liquidaciones de remuneraciones, certificados de pago de cotizaciones en Previred al día, control de feriados y finiquitos cuando corresponda.
            </li>
            <li style={{ marginBottom: '3px' }}>
              <strong>Continuidad Digital y Revocación de Mandatos:</strong> Traspaso formal de usuarios administradores, casillas institucionales, respaldos de plataforma contable y coordinación para actualizar apoderados ante instituciones bancarias, SII, Dirección del Trabajo y Registro Nacional (RNAC).
            </li>
            <li>
              <strong>Fondos Físicos y Activos bajo Custodia:</strong> Arqueo y restitución de caja chica, documentos en cartera, talonarios, timbres, llaves maestras, controles y dispositivos del condominio.
            </li>
          </ol>

          <p style={{ margin: '0 0 7px 0', textAlign: 'justify' }}>
            Como Comité de Administración facilitaremos todas las coordinaciones necesarias para suscribir el <strong>Acta de Entrega y Recepción</strong> en la fecha de corte indicada. Se deja expresa constancia de que la recepción material de carpetas, fondos o accesos <strong>no constituye aprobación de cuentas ni liberación de responsabilidad</strong> respecto de la gestión saliente, quedando sujeta a la revisión legal y contable correspondiente.
          </p>

          <p style={{ margin: '0 0 6px 0', textAlign: 'justify' }}>
            Agradeciendo su disposición para llevar adelante este proceso con transparencia y colaboración, le saluda atentamente,
          </p>
        </div>

        <div className="sig-block" style={{ paddingTop: '14px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '28px', fontSize: '9.6pt', fontFamily: 'Arial, sans-serif' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ height: '38px' }} />
              <div style={{ borderTop: '1px solid #0f172a', paddingTop: '5px' }}>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>{committeePresident}</div>
                <div style={{ fontSize: '8.5pt', color: '#334155' }}>Presidente(a) Comité de Administración</div>
                <div style={{ fontSize: '8pt', color: '#64748b' }}>{condo}</div>
              </div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ height: '38px' }} />
              <div style={{ borderTop: '1px solid #0f172a', paddingTop: '5px' }}>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>Recibí Conforme Notificación</div>
                <div style={{ fontSize: '8.5pt', color: '#334155' }}>Nombre y RUT: ________________________</div>
                <div style={{ fontSize: '8pt', color: '#64748b' }}>Fecha y firma: ____ / ____ / {currentYear}</div>
              </div>
            </div>
          </div>
          <div style={{ marginTop: '10px', paddingTop: '5px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', fontSize: '7.5pt', color: '#64748b', fontFamily: 'monospace' }}>
            <span>Documento emitido por el Comité de Administración • Ejemplar para archivo y cargo de recepción</span>
            <span>Ley N° 21.442 • Pág. 1 de 1</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 2. MINUTA CANÓNICA DE CLÁUSULAS PARA EL LIBRO DE ACTAS (NOMBRAMIENTO Y PODERES)
 * Identidad Familia 1 (CanonicalPdfHeader + doble filete verde/champán + pie firmado) en 1 página Carta exacta.
 */
export function AssemblyClausesPrint({
  proposalConfig = {},
  empresaForm = {},
  terms = {},
  feeStr = 'por definir',
  signature = '',
  signatureScale = 1,
  pdfStyle = 'alt4',
  printableId = null,
  pageOffset = 0,
  totalPagesOverride = null,
  footerLabel = 'Minuta Libro de Actas'
}) {
  const condo = cleanOrBlank(proposalConfig.targetCondo, 'Comunidad');
  const city = cleanOrBlank(proposalConfig.targetCity || empresaForm.city, 'La Serena');
  const outgoingAdmin = cleanOrBlank(proposalConfig.outgoingAdminName, '________________________');
  const endDate = cleanOrBlank(proposalConfig.transitionEndDate, '________________');
  const adminName = cleanOrBlank(empresaForm.adminName, 'John Andrés Arancibia Maureira');
  const adminRut = cleanOrBlank(
    empresaForm.adminRut && empresaForm.adminRut !== '14.882.140-K' ? empresaForm.adminRut : '16.012.871-2'
  );
  const rnac = typeof empresaForm.rnacNumber === 'string' && empresaForm.rnacNumber.trim() ? empresaForm.rnacNumber.trim() : 'Vigente MINVU';
  const phone = empresaForm.phone || '+56 9 5811 8504';
  const email = empresaForm.email || 'contacto@aranpro.cl';
  const website = empresaForm.website || 'https://aranpro.cl';
  const startDate = cleanOrBlank(terms.startDate, '________________');
  const duration = cleanOrBlank(terms.contractDuration, '12 meses renovables');
  const pageNum = pageOffset + 1;
  const totalPages = totalPagesOverride || 1;

  const clauses = [
    {
      num: 'PRIMERO',
      title: 'Término y cese de funciones de la administración saliente',
      body: `La Asamblea o el Comité de Administración, en ejercicio de sus facultades legales (Arts. 15°, 17° y 18° Ley N° 21.442), acuerda poner término a las funciones de ${outgoingAdmin}, fijando como fecha de cese el ${endDate}. Se requerirá rendición final documentada conforme al Art. 21° y entrega mediante Acta de Traspaso de libros, conciliaciones, respaldos contables, carpetas laborales, pólizas, llaves y accesos institucionales, revocándose sus poderes bancarios y digitales.`
    },
    {
      num: 'SEGUNDO',
      title: 'Designación de nueva Administración Titular e inscripción RNAC',
      body: `Se acuerda designar como Administrador(a) del condominio a ${adminName}, RUT ${adminRut} (${empresaForm.provisionalName || 'ARANPRO Gestión Integral'}, inscripción RNAC ${rnac}), quien acepta el encargo a contar del ${startDate}. La gestión se regirá por la Ley N° 21.442, el D.S. N° 7 del MINVU, el Reglamento de Copropiedad y los acuerdos legítimos de la Asamblea y del Comité.`
    },
    {
      num: 'TERCERO',
      title: 'Honorarios mensuales, vigencia y condiciones operativas',
      body: `Se aprueban honorarios mensuales de administración por ${feeStr}, bajo modalidad y vigencia inicial de ${duration}, conforme al Contrato de Prestación de Servicios suscrito con el Comité, sin perjuicio de la facultad legal permanente de remoción establecida en el Artículo 18° de la Ley N° 21.442.`
    },
    {
      num: 'CUARTO',
      title: 'Facultades administrativas, laborales, tributarias y bancarias',
      body: `Se faculta al Administrador(a) designado(a) para ejercer todas las atribuciones del Artículo 20° de la Ley N° 21.442, representar a la Comunidad ante SII, Dirección del Trabajo, Previred, municipalidades y empresas de servicios, y operar las cuentas bancarias exclusivas del condominio bajo esquema de firmas conjuntas/autorización del Comité con tope y controles definidos por éste: ____________________________.`
    },
    {
      num: 'QUINTO',
      title: 'Mandato especial de reducción a escritura pública y registro (Art. 18°)',
      body: `Se faculta al portador de copia autorizada de la presente acta y/o a don(ña) ____________________________, RUT ________________, para reducirla a escritura pública ante Notario Público conforme al inciso segundo del Artículo 18° de la Ley N° 21.442, tramitar la actualización de apoderados bancarios e incorporar el nombramiento en el Registro Nacional de Administradores de Condominios.`
    }
  ];

  return (
    <div {...(printableId ? { id: printableId } : {})} className="step5-canonical-doc" data-pdf-style={pdfStyle}>
      <style>{`${scopedCanonical}
        .step5-canonical-doc .dossier-page { width: 215.9mm; box-sizing: border-box; font-family: Arial, sans-serif; margin-left: auto; margin-right: auto; }
      `}</style>
      <div
        data-pdf-style={pdfStyle}
        className="dossier-page bg-white flex flex-col justify-between text-slate-900 shadow-md relative overflow-hidden"
      >
        <div className="space-y-2.5">
          <CanonicalPdfHeader
            badge="MINUTA LIBRO DE ACTAS"
            description="Acuerdos de nombramiento y poderes"
            community={condo}
            page={pageNum}
            email={email}
            phone={phone}
            city={city}
          />

          <div className="text-center py-0.5">
            <h2 className="text-[13px] font-black text-slate-900 uppercase tracking-tight">
              PROPUESTA DE ACUERDOS PARA TRANSCRIPCIÓN EN EL LIBRO OFICIAL DE ACTAS
            </h2>
            <p className="text-[9.5px] font-bold text-[#0F3D2E]">
              Cese de administración anterior, designación de nueva administración y facultades (Arts. 15°, 17°, 18°, 20° y 21° Ley N° 21.442)
            </p>
          </div>

          <div className="grid grid-cols-4 border border-slate-300 rounded-lg overflow-hidden text-[8.8px] bg-slate-50">
            <div className="p-1.5 border-r border-slate-200">
              <strong className="block text-[7.5px] text-slate-500 uppercase">Comunidad</strong>
              <span className="font-bold text-slate-900">{condo}</span>
            </div>
            <div className="p-1.5 border-r border-slate-200">
              <strong className="block text-[7.5px] text-slate-500 uppercase">Órgano y Fecha Sesión</strong>
              <span className="font-semibold text-slate-800">Asamblea / Comité • ____/____/202__</span>
            </div>
            <div className="p-1.5 border-r border-slate-200">
              <strong className="block text-[7.5px] text-slate-500 uppercase">Quórum Acreditado</strong>
              <span className="font-semibold text-slate-800">______% derechos hábiles</span>
            </div>
            <div className="p-1.5">
              <strong className="block text-[7.5px] text-slate-500 uppercase">Folio Libro de Actas</strong>
              <span className="font-semibold text-slate-800">Acta N° ________</span>
            </div>
          </div>

          <div className="space-y-1.5">
            {clauses.map((c) => (
              <div key={c.num} className="border border-slate-200 rounded-lg p-2 bg-white">
                <div className="flex items-center justify-between border-b border-slate-100 pb-0.5 mb-1">
                  <span className="text-[9.5px] font-black text-[#0F3D2E] uppercase">
                    {c.num}: {c.title}
                  </span>
                </div>
                <p className="text-[9px] text-slate-700 leading-snug text-justify m-0">
                  {c.body}
                </p>
              </div>
            ))}
          </div>

          <div className="p-2 bg-emerald-50/80 border border-emerald-200 rounded-lg text-[8.6px] text-slate-700 leading-snug">
            <strong className="text-[#0F3D2E]">Nota de formalización notarial y bancaria:</strong> Conforme al Art. 18° de la Ley N° 21.442, el nombramiento acordado por Asamblea debe reducirse a escritura pública y mantenerse copia en el archivo de documentos del condominio. El Administrador rendirá cuenta mensual al Comité y anual a la Asamblea Ordinaria (Art. 21°).
          </div>
        </div>

        <div className="space-y-1.5 pt-1">
          <CanonicalPdfFinalSignature
            companyRut={empresaForm.companyRut}
            phone={phone}
            email={email}
            website={website}
            signature={signature}
            signatureScale={signatureScale}
            adminName={adminName}
            adminRut={adminRut}
          />
          <CanonicalPdfPageFooter
            website={website}
            label={footerLabel}
            page={pageNum}
            totalPages={totalPages}
            city={city}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * 3. KIT OFICIAL INTEGRAL DE TRANSICIÓN Y RECEPCIÓN (PASO 5 COMPLETO — 7 PÁGINAS CARTA)
 * Compila Portada Ejecutiva + Pauta Checklist (3 págs.) + Minuta Libro de Actas (1 pág.) + Guía Comité (2 págs.)
 * tanto para impresión directa como para envío automático por correo (proposalPdfGenerator.js).
 */
export function TransitionPackagePrint({
  proposalConfig = {},
  empresaForm = {},
  terms = {},
  feeStr = 'por definir',
  noticeDate = '',
  endDate = '',
  outgoingAdmin = '',
  committeePresident = '',
  status = {},
  notes = {},
  signature = '',
  signatureScale = 1,
  pdfStyle = 'alt4',
  printableId = 'printable-transition-package'
}) {
  const condo = cleanOrBlank(proposalConfig.targetCondo, 'Comunidad');
  const city = cleanOrBlank(proposalConfig.targetCity || empresaForm.city, 'La Serena');
  const adminName = empresaForm.adminName || 'John Andrés Arancibia Maureira';
  const adminRut = (empresaForm.adminRut && empresaForm.adminRut !== '14.882.140-K') ? empresaForm.adminRut : '16.012.871-2';
  const phone = empresaForm.phone || '+56 9 5811 8504';
  const email = empresaForm.email || 'contacto@aranpro.cl';
  const website = empresaForm.website || 'https://aranpro.cl';
  const totalKitPages = 7;

  const roadmapSteps = [
    {
      step: 'Etapa 1 • Notificación Formal al Saliente',
      norm: 'Arts. 18° y 20° Ley N° 21.442',
      detail: 'El Comité despacha la Carta de Término (ejemplar neutro independiente) fijando fecha de corte, preaviso de 30 días y requerimiento de rendición documentada.'
    },
    {
      step: 'Etapa 2 • Auditoría y Pauta de Traspaso (7 Bloques A–G)',
      norm: 'Art. 21° Ley N° 21.442 y D.S. N° 7',
      detail: 'Levantamiento físico y digital de libros legales, conciliaciones bancarias, Fondo de Reserva, carpetas laborales Previred, pólizas, mantenciones críticas y llaves.'
    },
    {
      step: 'Etapa 3 • Acta de Nombramiento y Escritura Pública',
      norm: 'Arts. 15° y 18° Ley N° 21.442',
      detail: 'Transcripción de los 5 acuerdos canónicos en el Libro de Actas, reducción a escritura pública ante Notario y habilitación de apoderados bancarios y RNAC.'
    },
    {
      step: 'Etapa 4 • Puesta en Marcha y Gobierno Colegiado',
      norm: 'Arts. 14°, 15° y 17° Ley N° 21.442',
      detail: 'Activación del portal ARANPRO 24/7 para residentes, diagnóstico técnico constructivo Día 1 y coordinación mensual con el Comité de Administración.'
    }
  ];

  return (
    <div id={printableId} className="step5-canonical-doc" data-pdf-style={pdfStyle}>
      <style>{`${scopedCanonical}
        .step5-canonical-doc .dossier-page { width: 215.9mm; box-sizing: border-box; font-family: Arial, sans-serif; margin-left: auto; margin-right: auto; }
        .step5-canonical-doc .dossier-page + .dossier-page { margin-top: 12px; }
        @media print { .step5-canonical-doc .dossier-page + .dossier-page { margin-top: 0 !important; } }
      `}</style>

      {/* PÁGINA 1 DE 7: PORTADA EJECUTIVA E ÍNDICE OPERATIVO DEL KIT */}
      <div
        data-pdf-style={pdfStyle}
        className="dossier-page bg-white flex flex-col justify-between text-slate-900 shadow-md relative overflow-hidden"
      >
        <div className="space-y-3.5">
          <CanonicalPdfHeader
            badge="KIT DE TRANSICIÓN"
            description="Expediente ejecutivo Paso 5"
            community={condo}
            page={1}
            email={email}
            phone={phone}
            city={city}
          />

          <div className="p-5 rounded-2xl text-white space-y-1.5" style={{ backgroundColor: '#0F3D2E', borderBottom: '3px solid #D4B895' }}>
            <span className="inline-block text-[9px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full" style={{ backgroundColor: '#D4B895', color: '#0F3D2E' }}>
              Protocolo Blindado Ley N° 21.442 & D.S. N° 7 MINVU
            </span>
            <h1 className="text-[17px] font-black leading-tight text-white">
              KIT OFICIAL DE TRANSICIÓN, RECEPCIÓN Y FORMALIZACIÓN DE ADMINISTRACIÓN
            </h1>
            <p className="text-[10.5px] text-emerald-100 leading-snug">
              Instrumentos técnicos y jurídicos preparados para acompañar al Comité de Administración de <strong>{condo}</strong> en un cambio de administración ordenado, trazable y sin interrupción operativa.
            </p>
          </div>

          <div className="grid grid-cols-3 border border-slate-300 rounded-xl overflow-hidden text-[9.5px] bg-slate-50">
            <div className="p-2.5 border-r border-slate-200">
              <strong className="block text-[8px] text-slate-500 uppercase">Comunidad Destinataria</strong>
              <span className="font-bold text-slate-900">{condo}</span>
              <span className="block text-[8.5px] text-slate-500">{city}</span>
            </div>
            <div className="p-2.5 border-r border-slate-200">
              <strong className="block text-[8px] text-slate-500 uppercase">Fechas Referenciales de Traspaso</strong>
              <span className="font-semibold text-slate-800">Aviso: {noticeDate || 'Por definir'}</span>
              <span className="block text-[8.5px] text-slate-600">Corte: {endDate || '30 días corridos'}</span>
            </div>
            <div className="p-2.5">
              <strong className="block text-[8px] text-slate-500 uppercase">Administración Entrante</strong>
              <span className="font-bold text-[#0F3D2E]">{adminName}</span>
              <span className="block text-[8.5px] text-slate-600">RUT {adminRut} • Honorario: {feeStr}</span>
            </div>
          </div>

          {/* ÍNDICE DE DOCUMENTOS INCLUIDOS EN EL EXPEDIENTE */}
          <div className="border border-slate-300 rounded-xl overflow-hidden text-[9.5px]">
            <div className="bg-[#0F3D2E] text-white px-3 py-1.5 font-bold uppercase flex justify-between">
              <span>1. Contenido Foliado del Presente Kit Oficial</span>
              <span className="text-[#D4B895] text-[8.5px]">7 Páginas Tamaño Carta</span>
            </div>
            <table className="w-full text-left border-collapse bg-white">
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="p-2 font-bold text-[#0F3D2E] w-24">Pág. 1</td>
                  <td className="p-2"><strong>Portada Ejecutiva y Hoja de Ruta Legal del Traspaso</strong> — Secuencia operativa paso a paso para el Comité.</td>
                </tr>
                <tr>
                  <td className="p-2 font-bold text-[#0F3D2E]">Págs. 2 a 4</td>
                  <td className="p-2"><strong>Pauta y Checklist Oficial de Recepción de Antecedentes (Bloques A–G)</strong> — Control documental, financiero, laboral, técnico y digital.</td>
                </tr>
                <tr>
                  <td className="p-2 font-bold text-[#0F3D2E]">Pág. 5</td>
                  <td className="p-2"><strong>Minuta de Cláusulas Legales para el Libro de Actas</strong> — Redacción lista para transcribir cese, nombramiento, poderes y escritura pública.</td>
                </tr>
                <tr>
                  <td className="p-2 font-bold text-[#0F3D2E]">Págs. 6 a 7</td>
                  <td className="p-2"><strong>Guía Práctica del Comité, Asambleas y Quórums en Citación Única</strong> — Facultades colegiadas Art. 17° y tabla maestra Art. 15° Ley N° 21.442.</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* CRONOGRAMA DE 4 ETAPAS */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-black text-slate-900 uppercase">
              2. Hoja de Ruta Recomendada para el Cambio de Administración
            </div>
            <div className="grid grid-cols-2 gap-2 text-[9px]">
              {roadmapSteps.map((r) => (
                <div key={r.step} className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/80 space-y-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <strong className="text-[#0F3D2E]">{r.step}</strong>
                    <span className="text-[7.5px] font-mono text-slate-500">{r.norm}</span>
                  </div>
                  <p className="text-slate-700 leading-snug m-0">{r.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-1.5 pt-1">
          <div className="border-t border-slate-200 flex justify-between items-center py-1 text-[9px] text-slate-600">
            <span>Nota: La Carta de Notificación al Administrador Saliente y el Contrato Marco de 24 Cláusulas se emiten en ejemplares separados para firma independiente.</span>
            <strong className="text-[#0F3D2E] shrink-0 ml-2">Continúa en página 2 →</strong>
          </div>
          <CanonicalPdfFinalSignature
            companyRut={empresaForm.companyRut}
            phone={phone}
            email={email}
            website={website}
            signature={signature}
            signatureScale={signatureScale}
            adminName={adminName}
            adminRut={adminRut}
          />
          <CanonicalPdfPageFooter
            website={website}
            label="Kit Oficial de Transición"
            page={1}
            totalPages={totalKitPages}
            city={city}
          />
        </div>
      </div>

      {/* PÁGINAS 2 A 4: PAUTA & CHECKLIST DE TRASPASO (3 PÁGINAS) */}
      <TransitionChecklistPrint
        printableId={null}
        condo={proposalConfig.targetCondo?.trim() || ''}
        outgoingAdmin={outgoingAdmin}
        committeePresident={committeePresident}
        endDate={proposalConfig.transitionEndDate?.trim() || ''}
        city={city}
        adminName={adminName}
        adminRut={adminRut}
        phone={phone}
        email={email}
        website={website}
        signature={signature}
        signatureScale={signatureScale}
        companyRut={empresaForm.companyRut}
        pdfStyle={pdfStyle}
        status={status}
        notes={notes}
        pageOffset={1}
        totalPagesOverride={totalKitPages}
        footerLabel="Kit Oficial de Transición • Pauta"
      />

      {/* PÁGINA 5: MINUTA DE CLÁUSULAS PARA EL LIBRO DE ACTAS */}
      <AssemblyClausesPrint
        printableId={null}
        proposalConfig={proposalConfig}
        empresaForm={empresaForm}
        terms={terms}
        feeStr={feeStr}
        signature={signature}
        signatureScale={signatureScale}
        pdfStyle={pdfStyle}
        pageOffset={4}
        totalPagesOverride={totalKitPages}
        footerLabel="Kit Oficial de Transición • Minuta Acta"
      />

      {/* PÁGINAS 6 Y 7: GUÍA PRÁCTICA DEL COMITÉ Y QUÓRUMS */}
      <CommitteeGuide
        proposalConfig={proposalConfig}
        empresaForm={empresaForm}
        signature={signature}
        signatureScale={signatureScale}
        pdfStyle={pdfStyle}
        pageOffset={5}
        totalPagesOverride={totalKitPages}
        footerLabel="Kit Oficial de Transición • Guía Comité"
      />
    </div>
  );
}
