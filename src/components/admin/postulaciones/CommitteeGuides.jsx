import React from 'react';
import { CanonicalPdfHeader, CanonicalPdfPageFooter, CanonicalPdfFinalSignature, canonicalPortraitPrintStyles } from '../../common/CanonicalPdfParts';
import { printDocumentDirectly } from '../../../utils/printDocument';

export const guideTitles = { comite: 'Guía del Comité, Asambleas y Quórums (Ley N° 21.442)' };

const scopedGuideStyles = canonicalPortraitPrintStyles
  .replace(/@page\s*\{[^}]*\}/g, '')
  .replace(/(^|})([^{}]+)\{/g, (_match, end, selectors) => `${end}${selectors.split(',').map((s) => `.committee-guide-doc ${s.trim()}`).join(', ')}{`);

export const committeeGuidePrintStyles = `${canonicalPortraitPrintStyles}
  .dossier-page + .dossier-page { break-before: page !important; page-break-before: always !important; }
  .page-2 table { font-size: 10.5px !important; line-height: 1.3 !important; }
  .page-2 table td, .page-2 table th { padding: 6.5px !important; }
`;

export function printCommitteeGuide(kind, proposal = {}) {
  printDocumentDirectly(
    'printable-guide-comite',
    `ARANPRO_Guia_Comite_Asambleas_${(proposal.targetCondo || 'Comunidad').replace(/[^a-zA-Z0-9]/g, '_')}`,
    {
      pageSize: 'letter portrait',
      fitPage: false,
      margin: '0',
      extraStyles: committeeGuidePrintStyles
    }
  );
}

export function CommitteeGuide({
  proposalConfig = {},
  empresaForm = {},
  signature = '',
  signatureScale = 1,
  pdfStyle = 'alt4',
  pageOffset = 0,
  totalPagesOverride = null,
  footerLabel = 'Guía para comités'
}) {
  const condo = proposalConfig.targetCondo?.trim() || 'Comunidad';
  const city = proposalConfig.targetCity?.trim() || empresaForm.city || 'La Serena';
  const email = empresaForm.email || 'contacto@aranpro.cl';
  const phone = empresaForm.phone || '+56 9 5811 8504';
  const website = empresaForm.website || 'https://aranpro.cl';
  const adminName = empresaForm.adminName || 'John Andrés Arancibia Maureira';
  const adminRut = (empresaForm.adminRut && empresaForm.adminRut !== '14.882.140-K') ? empresaForm.adminRut : '16.012.871-2';
  const totalPages = totalPagesOverride || 2;
  const page1 = pageOffset + 1;
  const page2 = pageOffset + 2;

  return (
    <div className="committee-guide-doc" data-pdf-style={pdfStyle}>
      <style>{`${scopedGuideStyles}
        .committee-guide-doc .dossier-page { width: 215.9mm; box-sizing: border-box; font-family: Arial, sans-serif; }
        .committee-guide-doc .dossier-page + .dossier-page { margin-top: 12px; }
        @media print { .committee-guide-doc .dossier-page + .dossier-page { margin-top: 0 !important; } }
      `}</style>

      {/* PÁGINA 1 DE 2: EL COMITÉ DE ADMINISTRACIÓN (LEY 21.442 & D.S. N° 7 MINVU) */}
      <div
        data-pdf-style={pdfStyle}
        className="dossier-page page-1 bg-white flex flex-col justify-between text-slate-900 text-xs shadow-md mx-auto leading-relaxed relative overflow-hidden"
      >
        <div className="space-y-3 relative z-10">
          <CanonicalPdfHeader badge="GUÍA PARA COMITÉS" description="Gobierno y atribuciones" page={page1} community={condo} email={email} phone={phone} city={city} />

          <div>
            <h4 className="text-sm font-black text-slate-900 uppercase tracking-tight">
              EL COMITÉ DE ADMINISTRACIÓN BAJO LA LEY N° 21.442 Y EL DECRETO SUPREMO N° 7 MINVU
            </h4>
            <p className="text-[10px] text-slate-500">
              Orientaciones prácticas para organizar el trabajo colegiado, respaldar acuerdos y respetar las competencias legales de la asamblea.
            </p>
          </div>

          {/* SECCIÓN 1: COMPOSICIÓN Y MANDATO */}
          <div className="border border-slate-300 rounded-xl overflow-hidden text-[10px]">
            <div className="bg-[#0F3D2E] text-white px-3 py-1.5 font-bold flex justify-between">
              <span>1. ESTRUCTURA, REQUISITOS Y DURACIÓN DEL MANDATO</span>
              <span className="text-[9px] text-[#D4B895]">Art. 17° Ley N° 21.442</span>
            </div>
            <div className="p-3 bg-slate-50 space-y-1.5 text-slate-700">
              <p>• <strong>Quiénes pueden integrarlo:</strong> Personas naturales propietarias en el condominio, sus cónyuges, convivientes civiles o cualquier otro mandatario con poder suficiente otorgado ante notario, y los representantes de personas jurídicas propietarias (todos al día como copropietarios hábiles conforme al Art. 5°).</p>
              <p>• <strong>Duración del mandato:</strong> Hasta 3 años en funciones (permaneciendo mientras no se designe reemplazante), con posibilidad de reelección por acuerdo de la asamblea.</p>
              <p>• <strong>Composición colegiada:</strong> Mínimo 3 miembros (salvo que el número de unidades no lo permita), presidido por el miembro que designe la asamblea o, en subsidio, el propio Comité.</p>
            </div>
          </div>

          {/* SECCIÓN 2: ATRIBUCIONES DEL COMITÉ */}
          <div className="border border-emerald-300 rounded-xl overflow-hidden text-[10px]">
            <div className="bg-emerald-800 text-white px-3 py-1.5 font-bold flex justify-between">
              <span>2. FACULTADES Y DEBERES PRINCIPALES DEL COMITÉ</span>
              <span className="text-[9px] text-emerald-200">Arts. 17°, 20° y 21° Ley N° 21.442</span>
            </div>
            <div className="p-3 bg-white space-y-1.5 text-slate-700">
              <p>• <strong>Representación permanente de la Asamblea:</strong> Tiene la representación de la asamblea con todas sus facultades, excepto aquellas reservadas a sesiones extraordinarias (Art. 17° inc. 1).</p>
              <p>• <strong>Normas de convivencia y multas:</strong> Dictar normas que faciliten el buen orden y administración del condominio e imponer las multas contempladas en el Reglamento de Copropiedad.</p>
              <p>• <strong>Fiscalización financiera y laboral:</strong> Revisar mensualmente la cuenta documentada, conciliaciones bancarias y pago de cotizaciones previsionales; autorizar contrataciones o términos laborales conforme al Art. 20° N° 10.</p>
              <p>• <strong>Acuerdos y custodia legal:</strong> Sesiona con la asistencia de la mayoría de sus miembros y acuerda por mitad más uno de los asistentes. El Presidente custodia el Libro de Actas; las solicitudes de vecinos se responden en máximo 20 días corridos.</p>
            </div>
          </div>

          {/* SECCIÓN 3: MATERIAS RESERVADAS A LA ASAMBLEA */}
          <div className="border border-rose-300 rounded-xl overflow-hidden text-[10px]">
            <div className="bg-rose-900 text-white px-3 py-1.5 font-bold flex justify-between">
              <span>3. MATERIAS RESERVADAS A ASAMBLEA EXTRAORDINARIA</span>
              <span className="text-[9px] text-rose-200">Art. 15° Ley N° 21.442</span>
            </div>
            <div className="p-3 bg-white space-y-1.5 text-slate-700">
              <p>• <strong>Modificación del Reglamento de Copropiedad:</strong> Exige Asamblea Extraordinaria (mayoría absoluta o reforzada del 66% según la materia) y reducción del acta a escritura pública e inscripción en el CBR.</p>
              <p>• <strong>Gastos extraordinarios mayores:</strong> Obras, alteraciones o gastos extraordinarios que superen en 12 meses el equivalente a 6 cuotas ordinarias mensuales del condominio.</p>
              <p>• <strong>Bienes de dominio común:</strong> Enajenación, arrendamiento, cesión de derechos de uso y goce exclusivo, reconstrucción o demolición del condominio.</p>
            </div>
          </div>
        </div>

        <div className="pt-2 space-y-1 relative z-10">
          <div className="border-t border-slate-200 flex justify-between items-center py-1 text-[9px] text-slate-600">
            <span>Continúa: cuadro oficial de materias y quórums en citación única</span>
            <strong className="text-[#0F3D2E]">Continúa en página {page2} →</strong>
          </div>
          <CanonicalPdfPageFooter website={website} label={footerLabel} page={page1} totalPages={totalPages} city={city} />
        </div>
      </div>

      {/* PÁGINA 2 DE 2: CUADRO DE MATERIAS Y QUÓRUMS EN CITACIÓN ÚNICA (ART. 15° LEY 21.442) */}
      <div
        data-pdf-style={pdfStyle}
        className="dossier-page page-2 bg-white flex flex-col justify-between text-slate-900 text-xs shadow-md mx-auto leading-relaxed relative overflow-hidden"
      >
        <div className="space-y-3 relative z-10">
          <CanonicalPdfHeader badge="GUÍA PARA COMITÉS" description="Asambleas y quórums" page={page2} community={condo} email={email} phone={phone} city={city} />

          <div>
            <h4 className="text-sm font-black text-slate-900 uppercase tracking-tight">
              CUADRO MAESTRO DE ASAMBLEAS Y QUÓRUMS EN CITACIÓN ÚNICA (ART. 15° LEY N° 21.442)
            </h4>
            <p className="text-[10px] text-slate-500">
              La Ley N° 21.442 eliminó la antigua doble citación: verifique siempre el quórum de constitución y el quórum de acuerdo según la materia.
            </p>
          </div>

          {/* TABLA MAESTRA DE QUÓRUMS */}
          <div className="border border-slate-300 rounded-xl overflow-hidden text-[10px]">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#0F3D2E] text-white">
                <tr>
                  <th className="p-2 font-bold w-36">Tipo de Sesión</th>
                  <th className="p-2 font-bold">Materias Principales (Art. 15° Ley N° 21.442)</th>
                  <th className="p-2 font-bold text-center w-28">Constitución</th>
                  <th className="p-2 font-bold text-center w-28">Acuerdo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                <tr>
                  <td className="p-2.5 font-bold text-[#0F3D2E] bg-emerald-50/40">
                    ORDINARIA<br />
                    <span className="text-[8.5px] font-normal text-slate-500">Citación única (mín. 1/año)</span>
                  </td>
                  <td className="p-2.5 text-slate-700">
                    Rendición de cuentas documentada y balance anual; elección o renovación del Comité; <strong>designación o remoción del Administrador</strong>; aprobación de presupuesto anual; actualización del plan de emergencia y materias de interés común.
                  </td>
                  <td className="p-2.5 text-center font-bold text-slate-800 bg-slate-50">
                    Mínimo 33% de los derechos
                  </td>
                  <td className="p-2.5 text-center font-bold text-emerald-800 bg-emerald-50/60">
                    Mayoría absoluta de asistentes
                  </td>
                </tr>

                <tr>
                  <td className="p-2.5 font-bold text-blue-900 bg-blue-50/40">
                    EXTRAORDINARIA MAYORÍA ABSOLUTA
                  </td>
                  <td className="p-2.5 text-slate-700">
                    Modificación del Reglamento de Copropiedad (salvo materias de 66%); remoción total o parcial del Comité; gastos o inversiones extraordinarias mayores a 6 cuotas ordinarias en 12 meses; uso excepcional del Fondo de Reserva permitido por ley; alteraciones de bienes comunes.
                  </td>
                  <td className="p-2.5 text-center font-bold text-slate-800 bg-slate-50">
                    Mayoría absoluta (&gt;50%) derechos
                  </td>
                  <td className="p-2.5 text-center font-bold text-blue-900 bg-blue-50/60">
                    Mayoría absoluta (&gt;50%) del total
                  </td>
                </tr>

                <tr>
                  <td className="p-2.5 font-bold text-purple-900 bg-purple-50/40">
                    EXTRAORDINARIA MAYORÍA REFORZADA
                  </td>
                  <td className="p-2.5 text-slate-700">
                    Reforma del Reglamento sobre reconstrucción, demolición o cambio de destino; delegación de facultades permitidas al Comité; enajenación, arrendamiento o concesión de bienes comunes; retribución al Comité mediante descuento en gastos comunes; obras de ampliación o seguros adicionales.
                  </td>
                  <td className="p-2.5 text-center font-bold text-slate-800 bg-slate-50">
                    Al menos 66% de los derechos
                  </td>
                  <td className="p-2.5 text-center font-bold text-purple-900 bg-purple-50/60">
                    Al menos 66% del total
                  </td>
                </tr>

                <tr>
                  <td className="p-2.5 font-bold text-amber-900 bg-amber-50/40">
                    CONSULTA POR ESCRITO<br />
                    <span className="text-[8.5px] font-normal text-slate-500">Art. 15° y D.S. N° 7</span>
                  </td>
                  <td className="p-2.5 text-slate-700" colSpan="3">
                    Exige remitir los antecedentes con anticipación legal, realizar sesión informativa previa, acreditar identidad de votantes hábiles, respetar el mismo quórum de acuerdo de la materia respectiva y levantar acta formal.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* NOTA DE HABILIDAD Y REPRESENTACIÓN */}
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-300 text-[9.5px] text-slate-700 space-y-1">
            <span className="font-bold text-[#0F3D2E] block uppercase">Reglas clave de votación y representación (Arts. 5°, 9° y 16° Ley N° 21.442 + D.S. N° 7 MINVU):</span>
            <p>• <strong>Copropietarios hábiles:</strong> Solo ejercen derecho a voto y optan a cargos quienes se encuentren al día en gastos comunes, fondo de reserva y convenios vigentes. La citación se despacha con 5 a 15 días corridos de anticipación.</p>
            <p>• <strong>Representación supletoria del arrendatario:</strong> Si el propietario no asiste ni otorga poder escrito, la ley presume su representación por el arrendatario u ocupante salvo oposición expresa previa por escrito (las materias de mayoría reforzada de 66% requieren poder expreso del propietario).</p>
          </div>
        </div>

        <div className="pt-2 space-y-1 relative z-10">
          <CanonicalPdfFinalSignature companyRut={empresaForm.companyRut} phone={phone} email={email} website={website} signature={signature} signatureScale={signatureScale} adminName={adminName} adminRut={adminRut} />
          <CanonicalPdfPageFooter website={website} label={footerLabel} page={page2} totalPages={totalPages} city={city} />
        </div>
      </div>
    </div>
  );
}


