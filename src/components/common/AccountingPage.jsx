import { ResidentInstallHint } from './ResidentInstallHint';
import AccountingSignature from './AccountingSignature';
import React, { useRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PortalCode, getCommunityInitials } from './IndividualExpenseBill';
import { DOMAIN_CONFIG } from '../../config/domains';
import { formatCLP, getMonthName } from '../../utils/formatters';
import css from './communityAccounting.css?raw';
import receiptCss from './paymentReceipt.css?raw';

export const periodKey = (p) =>
  p?.year && p?.month ? p.year + '-' + String(p.month).padStart(2, '0') : '';
const periodName = (key) =>
  key ? getMonthName(Number(key.slice(5))) + ' de ' + key.slice(0, 4) : '';
const date = (d) => d?.slice(0, 10).split('-').reverse().join('/') || 'Sin informar';
const amount = (n) => formatCLP(Math.abs(n));
const balance = (n) => (n < 0 ? amount(n) + ' a favor' : amount(n));

export function AccountingPageSheet({ community, company, title, reference, hero, children }) {
  const url = DOMAIN_CONFIG.getResidentLoginUrl(community.slug);
  const cleanUrlText = url.replace(/^https?:\/\//, '').split('?')[0];

  return (
    <main className="sheet">
      <div className="mast-header">
        <div className="identity">
          {community.documentLogo ? (
            <img className="symbol" src={community.documentLogo} alt="Logo comunidad" />
          ) : (
            <div className="symbol-badge">{getCommunityInitials(community.name)}</div>
          )}
          <div>
            <span className="k">Comunidad</span>
            <b>{community.name}</b>
            <div className="small">{community.city}</div>
          </div>
        </div>

        <div className="header-title">
          <h1>{title}</h1>
          {reference ? <span className="period-pill">{reference}</span> : null}
        </div>

        <div className="ap-wrap">
          <img
            className="ap"
            src="/brand/ARANPRO_logo_horizontal_transparente_trimmed.png"
            alt="ARANPRO"
          />
        </div>
      </div>

      <div className={'hero ' + (hero.length === 4 ? 'hero-4' : '')}>
        {hero.map(([label, value]) => (
          <div key={label}>
            <span className="k">{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      {children}

      <div className="closing-band">
        <div className="payment-guide-box">
          <PortalCode url={url} label="Consultar portal de residentes" sizePx={68} />
          <div>
            <h2>Consulta tus recibos en el portal</h2>
            <p style={{ marginTop: 0, fontSize: '8.6pt', lineHeight: 1.35, color: '#19382e' }}>
              Escanea el QR o visita{' '}
              <a href={url} target="_blank" rel="noreferrer">
                {cleanUrlText}
              </a>
              . Entra a <b>Mis Pagos y Recibos</b> y selecciona <b>Ver Recibo Oficial</b>.
            </p>
            <ResidentInstallHint />
          </div>
        </div>

        <AccountingSignature company={company} compact={true} />
      </div>

      <div className="foot">
        <span>{community.name}</span>
        <span>
          {title} · {reference} · Página 1 de 1
        </span>
      </div>
    </main>
  );
}

export function AccountingPage({ community, company, title, reference, hero, children, onClose, renderActions, sheet, extraCss = '' }) {
  const frame = useRef(null);
  const doc = (
    <html lang="es">
      <head>
        <meta charSet="utf-8" />
        <base href={window.location.origin + '/'} />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <title>{[title, community.name, reference].filter(Boolean).join(' · ')}</title>
        <style>{css + extraCss}</style>
      </head>
      <body>
        {sheet ?? <AccountingPageSheet
          community={community}
          company={company}
          title={title}
          reference={reference}
          hero={hero}
        >
          {children}
        </AccountingPageSheet>}
      </body>
    </html>
  );

  async function print() {
    const docEl = frame.current.contentDocument;
    await Promise.all([...docEl.images].map((i) => i.decode().catch(() => {})));
    frame.current.contentWindow.print();
  }

  return (
    <div className="bg-white rounded-xl overflow-hidden w-full max-w-4xl mx-auto">
      <div className="flex justify-end items-center gap-4 p-3 bg-[#103f32] text-white text-sm font-bold">
        <button onClick={print} className="cursor-pointer">
          Imprimir / Guardar PDF
        </button>
        {onClose && (
          <button onClick={onClose} className="cursor-pointer">
            Cerrar
          </button>
        )}
      </div>
      {renderActions?.(frame)}
      <iframe
        ref={frame}
        title={title}
        className="w-full border-0 h-[75vh]"
        srcDoc={'<!doctype html>' + renderToStaticMarkup(doc)}
      />
    </div>
  );
}

export function PaymentReceipt({ payment, community, company, onClose, renderActions }) {
  const snapshot = payment.accountSnapshot;
  const portal = DOMAIN_CONFIG.getResidentLoginUrl(community.slug);
  const official = Boolean(payment.receiptFolio) && payment.status !== 'PENDIENTE';
  const title = official ? 'Recibo de pago' : 'Registro de pago';
  const details = [
    ['Unidad', payment.unitNumber],
    ['A nombre de', payment.owner],
    ['Operación', payment.transferNumber],
    ['Período del cobro', snapshot?.period && periodName(snapshot.period)]
  ].filter(([, value]) => value != null && String(value).trim() !== '');
  const sheet = (
    <main className="sheet receipt">
      <header className="receipt-head">
        <div className="receipt-identity">
          {community.documentLogo
            ? <img src={community.documentLogo} alt="Logo de la comunidad" />
            : <b className="receipt-initials">{getCommunityInitials(community.name)}</b>}
          <div><strong>{community.name}</strong>{community.city && <small>{community.city}</small>}</div>
        </div>
        <img className="receipt-brand" src="/brand/ARANPRO_logo_horizontal_transparente_trimmed.png" alt="ARANPRO Gestión Integral" />
      </header>
      <div className="receipt-body">
        <div className="receipt-stub">
          <div className="receipt-folio"><small>Folio</small><b>{payment.receiptFolio || 'Sin registrar'}</b></div>
          <div className="receipt-amount"><small>{official ? 'Monto recibido' : 'Monto informado'}</small><strong>{amount(payment.amount)}</strong></div>
          <div><small>Fecha del pago</small><b>{date(payment.date)}</b></div>
        </div>
        <section className="receipt-detail">
          <h1>{title}</h1>
          <p>{official ? 'Abono registrado en la cuenta de gastos comunes de la unidad.' : 'Movimiento informado a la administración de la comunidad.'}</p>
          <dl>{details.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
          {snapshot?.before != null && snapshot?.after != null && (
            <div className="receipt-balance">
              <div><small>Saldo anterior</small><b>{balance(snapshot.before)}</b></div>
              <div><small>{snapshot.after < 0 ? 'Saldo a favor' : 'Saldo tras el pago'}</small><b>{amount(snapshot.after)}</b></div>
            </div>
          )}
        </section>
      </div>
      <footer className="receipt-end">
        <div className="receipt-portal">
          <PortalCode url={portal} label="Consultar mis pagos y recibos" sizePx={60} />
          <div><strong>Mis pagos y recibos</strong>
            <p>Escanea el QR para consultar tu cuenta. Desde el menú de tu celular puedes instalar la app.</p>
            <a href={portal}>{new URL(portal).host}</a>
          </div>
        </div>
        <AccountingSignature company={company} compact />
      </footer>
    </main>
  );
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 overflow-y-auto p-3 grid items-start sm:items-center">
      <AccountingPage community={community} title={title} reference={payment.receiptFolio}
        onClose={onClose} renderActions={renderActions} sheet={sheet} extraCss={receiptCss} />
    </div>
  );
}
