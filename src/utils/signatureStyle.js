/**
 * Estándar único de proporción para la firma manuscrita del administrador
 * en todas las familias de documentos ARANPRO (Carta vertical, Carta horizontal y Talonario).
 *
 * Evita tanto el achicamiento excesivo por anchos estrechos como el desborde por `transform: scale(...)`.
 */
export function normalizeSignatureScale(rawScale) {
  const num = Number(rawScale);
  if (!Number.isFinite(num) || num <= 0) return 1.0;

  // Compatibilidad con escalas antiguas guardadas en localStorage (1.35 era el valor por defecto previo)
  if (num > 1.26) {
    if (num <= 1.45) return 1.0;
    if (num <= 1.75) return 1.12;
    return 1.22;
  }

  return Math.min(1.25, Math.max(0.85, num));
}

/**
 * Devuelve un objeto `style` proporcional para `<img>` de firma manuscrita sin usar `transform: scale()`,
 * garantizando relación de aspecto real (`width: 'auto'`, `objectFit: 'contain'`) dentro de márgenes limpios.
 *
 * Variantes:
 * - 'standard': Documentos Carta estándar (Postulaciones, RR.HH., Contratos, Certificados, Reclamos) -> ~10.5mm alto × máx 41mm ancho
 * - 'compact': Bandas de cierre de 1 página (Colilla, Rendición, Recibo, Prorrateo, Gobierno, Finanzas) -> ~10mm alto × máx 38mm ancho
 * - 'slip': Talonarios media carta (Avisos, Citaciones, Multas 2 por hoja) -> ~8.6mm alto × máx 35mm ancho
 */
export function getSignatureImgStyle(rawScale, variant = 'standard') {
  const s = normalizeSignatureScale(rawScale);

  if (variant === 'slip') {
    return {
      height: `${Math.round(31 * s)}px`,
      maxHeight: '35px',
      width: 'auto',
      maxWidth: `${Math.round(132 * s)}px`,
      objectFit: 'contain',
      display: 'block'
    };
  }

  if (variant === 'compact') {
    return {
      height: `${(9.8 * s).toFixed(1)}mm`,
      maxHeight: '11.5mm',
      width: 'auto',
      maxWidth: `${Math.round(38 * s)}mm`,
      objectFit: 'contain',
      display: 'block'
    };
  }

  return {
    height: `${Math.round(40 * s)}px`,
    maxHeight: '48px',
    width: 'auto',
    maxWidth: `${Math.round(155 * s)}px`,
    objectFit: 'contain',
    display: 'block'
  };
}
