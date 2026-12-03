/**
 * Estándar único de proporción para la firma manuscrita del administrador
 * en todas las familias de documentos ARANPRO (Carta vertical, Carta horizontal y Talonario).
 *
 * Permite ajustar desde 90% hasta 250% manteniendo siempre la relación de aspecto natural
 * (`width: 'auto'`, `objectFit: 'contain'`), ideal tanto para firmas anchas como rúbricas compactas.
 */
export function normalizeSignatureScale(rawScale) {
  const num = Number(rawScale);
  if (!Number.isFinite(num) || num <= 0) return 1.35;
  return Math.min(2.5, Math.max(0.85, num));
}

/**
 * Devuelve un objeto `style` proporcional para `<img>` de firma manuscrita sin usar `transform: scale()`.
 *
 * Variantes:
 * - 'standard': Documentos Carta estándar (Postulaciones, RR.HH., Contratos, Certificados, Reclamos, Vista Previa)
 * - 'compact': Bandas de cierre de 1 página (Colilla, Rendición, Recibo, Prorrateo, Gobierno, Finanzas)
 * - 'slip': Talonarios media carta (Avisos, Citaciones, Multas 2 por hoja)
 */
export function getSignatureImgStyle(rawScale, variant = 'standard') {
  const s = normalizeSignatureScale(rawScale);

  if (variant === 'slip') {
    return {
      height: `${Math.round(28 * s)}px`,
      maxHeight: '66px',
      width: 'auto',
      maxWidth: `${Math.min(156, Math.round(96 * s))}px`,
      objectFit: 'contain',
      display: 'block'
    };
  }

  if (variant === 'compact') {
    return {
      height: `${(9.2 * s).toFixed(1)}mm`,
      maxHeight: '22mm',
      width: 'auto',
      maxWidth: `${Math.min(54, Math.round(34 * s))}mm`,
      objectFit: 'contain',
      display: 'block'
    };
  }

  return {
    height: `${Math.round(38 * s)}px`,
    maxHeight: '100px',
    width: 'auto',
    maxWidth: `${Math.min(240, Math.round(120 * s))}px`,
    objectFit: 'contain',
    display: 'block'
  };
}
