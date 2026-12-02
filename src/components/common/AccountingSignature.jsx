import React from 'react';
import { getSignatureImgStyle } from '../../utils/signatureStyle';

export default function AccountingSignature({
  company,
  showIdentification = false,
  compact = false
}) {
  const name =
    company?.adminName ||
    company?.administratorName ||
    'Administración ARANPRO';
  const sigStyle = getSignatureImgStyle(company?.signatureScale, 'compact');

  if (compact) {
    return (
      <div className="official-seal-box">
        <div className="seal-row">
          <img
            src="/brand/ARANPRO_sello_circular_integral_transparente.png"
            alt="Sello Oficial ARANPRO"
          />
          <div>
            <div className="seal-title">Sello Oficial de Administración</div>
            <div className="seal-sub">Ley N.º 21.442 de Copropiedad Inmobiliaria</div>
          </div>
        </div>
        <div className="sig-block">
          {company?.signatureDataUrl ? (
            <img
              src={company.signatureDataUrl}
              alt="Firma del administrador"
              style={{ ...sigStyle, margin: '0 auto 0.5mm' }}
            />
          ) : null}
          <div className="sig-line">{name}</div>
          <div className="sig-role">
            {showIdentification
              ? [
                  company?.adminRut &&
                    company.adminRut !== '14.882.140-K' &&
                    `RUT ${company.adminRut}`,
                  company?.rnacNumber && `RNAC MINVU ${company.rnacNumber}`
                ]
                  .filter(Boolean)
                  .join(' · ') || 'ARANPRO Gestión Integral · Administración'
              : 'ARANPRO Gestión Integral · Administración'}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="auth"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: '3mm',
        marginTop: 'auto',
        padding: '1.5mm 0',
        breakInside: 'avoid',
        color: '#19382e'
      }}
    >
      <img
        src="/brand/ARANPRO_sello_circular_integral_transparente.png"
        alt="Sello Oficial ARANPRO"
        style={{ width: '11mm', height: '11mm', objectFit: 'contain' }}
      />
      <div style={{ fontSize: '8.4pt' }}>
        <b style={{ display: 'block', textTransform: 'uppercase', fontSize: '7.8pt' }}>
          Sello Oficial de Administración
        </b>
        <span className="small">Ley N.º 21.442 de Copropiedad Inmobiliaria</span>
      </div>
      <div className="sign" style={{ textAlign: 'center' }}>
        {company?.signatureDataUrl && (
          <img
            src={company.signatureDataUrl}
            alt="Firma del administrador"
            style={{ ...sigStyle, margin: '0 auto 0.6mm' }}
          />
        )}
        <div
          className="signature"
          style={{
            width: '43mm',
            borderTop: '1px solid #64786c',
            paddingTop: '1mm',
            fontSize: '8.4pt'
          }}
        >
          <b>{name}</b>
          {showIdentification && (
            <div style={{ fontSize: '7.5pt' }}>
              {[
                company?.adminRut &&
                  company.adminRut !== '14.882.140-K' &&
                  'RUT ' + company.adminRut,
                company?.rnacNumber && 'RNAC MINVU ' + company.rnacNumber
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
