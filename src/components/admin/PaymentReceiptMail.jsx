import React, { useRef, useState } from 'react';
import { Mail } from 'lucide-react';
import capture from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import { notificationService, paymentReceiptRecipient } from '../../services/notificationService';
import { lastReceiptMail, receiptMailVersion } from '../../utils/receiptMailStatus';

async function receiptPdf(frame) {
  const doc = frame?.contentDocument;
  const sheet = doc?.querySelector('.sheet');
  if (!sheet) throw new Error('Espera a que cargue el recibo y vuelve a intentar.');
  await Promise.all(Array.from(doc.images, image => image.decode()));
  await doc.fonts.ready;
  let portalLinks = [];
  const canvas = await capture(sheet, {
    scale: 2, windowWidth: 1024, windowHeight: 1056,
    useCORS: true, backgroundColor: '#ffffff', logging: false,
    onclone(clone, clonedSheet) {
      // Aplicar las mismas reglas de impresión que usa el botón Imprimir.
      for (const style of clone.styleSheets) {
        for (const rule of style.cssRules) {
          if (rule.media?.mediaText === 'print') rule.media.mediaText = 'all';
        }
      }
      const bounds = clonedSheet.getBoundingClientRect();
      portalLinks = Array.from(clonedSheet.querySelectorAll('.receipt-portal a'), link => {
        const rect = link.getBoundingClientRect();
        return { x: (rect.left - bounds.left) / bounds.width, y: (rect.top - bounds.top) / bounds.height,
          w: rect.width / bounds.width, h: rect.height / bounds.height, url: link.href };
      });
    }
  });
  const pdf = new jsPDF({ unit: 'mm', orientation: 'landscape', format: [215.9, 139.7], compress: true });
  const scale = Math.min(215.9 / canvas.width, 139.7 / canvas.height);
  const width = canvas.width * scale;
  const height = canvas.height * scale;
  const left = (215.9 - width) / 2;
  pdf.addImage(canvas, 'PNG', left, 0, width, height);
  for (const link of portalLinks) {
    pdf.link(left + link.x * width, link.y * height, link.w * width, link.h * height, { url: link.url });
  }
  return pdf.output('datauristring').split(',')[1];
}

export default function PaymentReceiptMail({ community, payment, frame, onAccepted }) {
  const email = paymentReceiptRecipient(community, payment);
  const lock = useRef(false);
  const [status, setStatus] = useState('ready');
  const [error, setError] = useState('');
  const previous = lastReceiptMail(payment, email);

  async function send() {
    if (!email || lock.current) return;
    lock.current = true;
    setStatus('sending');
    setError('');
    let pdf;
    try {
      pdf = await receiptPdf(frame.current);
      const result = await notificationService.emailPaymentReceipt({ community, payment, to: email, pdf });
      if (!result?.success || !result.id) throw new Error(result?.error || 'El proveedor no confirmó el envío.');
      onAccepted({ messageId: result.id, sentAt: new Date().toISOString(), to: email, version: receiptMailVersion(payment) });
      setStatus('sent');
    } catch (err) {
      setError(pdf ? err.message || 'No se pudo enviar el recibo.' : 'No se pudo preparar el PDF. Vuelve a abrir el recibo y comprueba que sus imágenes estén cargadas.');
      setStatus('ready');
    } finally {
      lock.current = false;
    }
  }

  return (
    <div className="border-b border-slate-200 px-4 py-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>{email ? `Destinatario de la unidad ${payment.unitNumber} · ${email}` : 'Revisa la unidad y su correo en Nómina & Saldos para habilitar el envío.'}</p>
        <button type="button" onClick={send} disabled={!email || status !== 'ready'}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#103f32] px-2.5 py-1.5 text-xs font-bold text-white disabled:opacity-60">
          <Mail aria-hidden="true" className="w-3.5 h-3.5" />
          {status === 'sending' ? 'Enviando…' : status === 'sent' ? 'Enviado' : previous ? 'Reenviar por correo' : 'Enviar por correo'}
        </button>
      </div>
      <p role="status" className={error ? 'text-red-700' : 'text-emerald-800'}>
        {error || (previous ? `Enviado a ${previous.to} · ${new Date(previous.sentAt).toLocaleString('es-CL')}` : '')}
      </p>
    </div>
  );
}
