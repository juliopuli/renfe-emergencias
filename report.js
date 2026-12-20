// Generador del Informe de Intervención en PDF EDITABLE (AcroForm)
// basado exactamente en la plantilla oficial Cruz Roja – Renfe (plantilla_informe.pdf + pdf_fields.json)

export const BLOQUE1_FIELDS = [
  { key: 'codigo_renfe', label: 'Código de incidencia Renfe', placeholder: 'Ej: INC-2026-001' },
  { key: 'codigo_cre', label: 'Código interno CRE', placeholder: 'Ej: INT_051_14102026_001_28' },
  { key: 'fecha', label: 'Fecha de la incidencia', type: 'date' },
  { key: 'hora_alerta', label: 'Hora de alerta a CRE (COSD)', type: 'time' },
  { key: 'hora_desactivacion', label: 'Hora de desactivación', type: 'time' },
  { key: 'punto_operativo', label: 'Punto operativo CRE responsable', placeholder: 'Ej: Antequera (Málaga)' },
  { key: 'coa', label: 'COA responsable', placeholder: 'Ej: Andalucía' },
  { key: 'tipo_incidencia', label: 'Tipo de incidencia', placeholder: 'Ej: Fallo eléctrico en catenaria' },
  { key: 'trenes_afectados', label: 'Tren(es) afectado(s)', placeholder: 'Ej: AVE 02142 (1 tren)' },
  { key: 'ubicacion', label: 'Ubicación (PK / estación / GPS)', placeholder: 'Lugar de intervención' },
  { key: 'personas_afectadas', label: 'Nº estimado de personas afectadas', type: 'number', placeholder: 'Ej: 350' },
  { key: 'enlace_renfe', label: 'Persona enlace de Renfe en terreno', placeholder: 'Nombre y teléfono' },
];

export const BLOQUE42_ITEMS = [
  { key: 'alimentos', label: 'Suministro urgente y distribución de alimentos y bebidas' },
  { key: 'abrigo', label: 'Suministro urgente y distribución de elementos de abrigo' },
  { key: 'vulnerabilidad', label: 'Identificación de personas en situación de vulnerabilidad' },
  { key: 'acompanamiento', label: 'Acompañamiento y orientación a personas viajeras' },
  { key: 'sanitaria', label: 'Alerta sanitaria y primeros auxilios básicos' },
  { key: 'pap', label: 'Primeros auxilios psicológicos (PAP): contención emocional, escucha activa, acompañamiento psicosocial' },
  { key: 'pavaff', label: 'Coordinación con el Plan de Asistencia a Víctimas de Accidentes Ferroviarios (PAVAFF) — si procede' },
];

export function buildDefaultBloque42(stats) {
  const p = stats?.personas || { hombre: 0, mujer: 0, nino: 0, nina: 0 };
  const prod = stats?.productos || { agua: 0, barrita: 0, manta: 0, toallitas: 0, manta_sirius: 0 };

  const alimentosParts = [];
  if (prod.agua > 0) alimentosParts.push(`Agua: ${prod.agua} ud.`);
  if (prod.barrita > 0) alimentosParts.push(`Barritas energéticas: ${prod.barrita} ud.`);

  const abrigoParts = [];
  if (prod.manta > 0) abrigoParts.push(`Mantas: ${prod.manta} ud.`);
  if (prod.manta_sirius > 0) abrigoParts.push(`Mantas térmicas: ${prod.manta_sirius} ud.`);

  const totalMenores = (p.nino || 0) + (p.nina || 0);

  return {
    alimentos: { checked: alimentosParts.length > 0, obs: alimentosParts.join(', ') },
    abrigo: { checked: abrigoParts.length > 0, obs: abrigoParts.join(', ') },
    vulnerabilidad: {
      checked: totalMenores > 0,
      obs: totalMenores > 0 ? `Menores atendidos: ${totalMenores} (${p.nino} niños, ${p.nina} niñas)` : '',
    },
    acompanamiento: { checked: false, obs: '' },
    sanitaria: { checked: false, obs: '' },
    pap: { checked: false, obs: '' },
    pavaff: { checked: false, obs: '' },
  };
}

const UNIT_COSTS = {
  manta: 4.69,
  manta_sirius: 2.35,
  agua: 0.53,
  barrita: 0.50,
  toallitas: 6.03,
};

function formatEuro(amount) {
  return `${amount.toFixed(2).replace('.', ',')} €`;
}

function formatDateES(isoOrYmd) {
  if (!isoOrYmd) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrYmd)) {
    const [y, m, d] = isoOrYmd.split('-');
    return `${d}/${m}/${y}`;
  }
  return isoOrYmd;
}

function getFileDatePrefix(bloque1Fecha, createdAt) {
  if (bloque1Fecha && /^\d{4}-\d{2}-\d{2}$/.test(bloque1Fecha)) {
    return bloque1Fecha.replaceAll('-', '_');
  }
  const d = createdAt ? new Date(createdAt) : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}_${m}_${day}`;
}

function sanitizeFilenamePart(str) {
  return String(str || 'Sin ubicación')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

// Reemplaza caracteres fuera de WinAnsi (Helvetica estándar) para evitar errores en pdf-lib
function sanitizeWinAnsi(str) {
  return String(str ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF\u20AC\n]/g, '');
}

function extractUniqueOperators(distributions) {
  const seen = new Set();
  const names = [];
  for (const d of distributions || []) {
    const raw = String(d.operator_label || '').trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(raw);
    }
  }
  return names;
}

export async function generateInterventionPdf({ intervention, distributions, bloque1 = {}, bloque42 = null }) {
  if (typeof window.PDFLib === 'undefined') {
    throw new Error('No se pudo cargar la librería pdf-lib para generar el PDF editable.');
  }

  const [pdfRes, fieldsRes] = await Promise.all([
    fetch('./plantilla_informe.pdf?v=1.4.0'),
    fetch('./pdf_fields.json?v=1.4.0'),
  ]);

  if (!pdfRes.ok || !fieldsRes.ok) {
    throw new Error('No se pudo cargar la plantilla oficial del informe PDF.');
  }

  const [pdfBytes, fieldDefs] = await Promise.all([
    pdfRes.arrayBuffer(),
    fieldsRes.json(),
  ]);

  const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pages = pdfDoc.getPages();
  const form = pdfDoc.getForm();

  const stats = intervention.stats || {
    total_personas: 0,
    personas: { hombre: 0, mujer: 0, nino: 0, nina: 0 },
    productos: { agua: 0, barrita: 0, manta: 0, toallitas: 0, manta_sirius: 0 },
  };
  const p = stats.personas;
  const prod = stats.productos;
  const totalMenores = (p.nino || 0) + (p.nina || 0);
  const b42Data = bloque42 || buildDefaultBloque42(stats);
  const operators = extractUniqueOperators(distributions);

  // Construir mapa de valores pre-rellenos (todos los demás campos quedan vacíos pero 100% editables)
  const textValues = {
    // Bloque 1
    b1_codigo_renfe: bloque1.codigo_renfe || '',
    b1_codigo_cre: bloque1.codigo_cre || '',
    b1_fecha: formatDateES(bloque1.fecha || ''),
    b1_hora_alerta: bloque1.hora_alerta || '',
    b1_hora_desactivacion: bloque1.hora_desactivacion || '',
    b1_punto_operativo: bloque1.punto_operativo || '',
    b1_coa: bloque1.coa || '',
    b1_tipo_incidencia: bloque1.tipo_incidencia || '',
    b1_trenes_afectados: bloque1.trenes_afectados || '',
    b1_ubicacion: bloque1.ubicacion || '',
    b1_personas_afectadas: bloque1.personas_afectadas || '',
    b1_enlace_renfe: bloque1.enlace_renfe || '',
  };

  // Bloque 2: Nombres de los operadores
  operators.slice(0, 9).forEach((opName, idx) => {
    textValues[`b2_nombre_${idx + 1}`] = opName;
  });

  // Bloque 4.2: Observaciones y checkboxes
  const checkboxValues = {};
  for (const item of BLOQUE42_ITEMS) {
    const entry = b42Data[item.key] || { checked: false, obs: '' };
    checkboxValues[`b42_chk_${item.key}`] = Boolean(entry.checked);
    textValues[`b42_obs_${item.key}`] = entry.obs || '';
  }

  // Bloque 5.1: Personas atendidas
  if (stats.total_personas > 0) {
    const resumenPersonas = `Hombres: ${p.hombre}, Mujeres: ${p.mujer}, Niños: ${p.nino}, Niñas: ${p.nina}`;
    textValues.b51_num_1 = String(stats.total_personas);
    textValues.b51_obs_1 = resumenPersonas;
    textValues.b51_num_5 = String(stats.total_personas);
    textValues.b51_obs_5 = resumenPersonas;
  }

  // Bloque 5.2: Menores
  textValues.b52_num_2 = String(totalMenores);
  if (totalMenores > 0) {
    textValues.b52_obs_2 = `Niños: ${p.nino}, Niñas: ${p.nina}`;
  }

  // Bloque 6: Material empleado y costes
  const matKeys = ['manta', 'manta_sirius', 'agua', 'barrita', 'toallitas'];
  let subtotalMaterial = 0;
  for (const key of matKeys) {
    const qty = prod[key] || 0;
    const cost = qty * UNIT_COSTS[key];
    subtotalMaterial += cost;
    textValues[`b6_qty_${key}`] = String(qty);
    textValues[`b6_cost_${key}`] = formatEuro(cost);
  }
  textValues.b6_subtotal = formatEuro(subtotalMaterial);
  textValues.b74_row_1 = formatEuro(subtotalMaterial);

  // Crear todos los 196 campos AcroForm interactivos (editables) en sus posiciones exactas
  const fieldBg = rgb(0.985, 0.992, 1.0);
  const chkBg = rgb(1.0, 1.0, 1.0);
  const chkBorder = rgb(0.45, 0.49, 0.56);
  const textColor = rgb(0.07, 0.09, 0.15);

  for (const f of fieldDefs) {
    const page = pages[f.page];
    if (!page) continue;

    if (f.type === 'checkbox') {
      const cb = form.createCheckBox(f.name);
      cb.addToPage(page, {
        x: f.x,
        y: f.y,
        width: f.w,
        height: f.h,
        backgroundColor: chkBg,
        borderColor: chkBorder,
        borderWidth: 0.8,
        textColor,
      });
      if (checkboxValues[f.name]) {
        cb.check();
      }
    } else {
      const tf = form.createTextField(f.name);
      if (f.type === 'multiline') {
        tf.enableMultiline();
      }
      tf.addToPage(page, {
        x: f.x,
        y: f.y,
        width: f.w,
        height: f.h,
        backgroundColor: fieldBg,
        borderWidth: 0,
        textColor,
      });
      tf.setFontSize(f.type === 'multiline' ? 8.5 : 8.8);
      const val = textValues[f.name];
      if (val !== undefined && val !== '') {
        tf.setText(sanitizeWinAnsi(val));
      }
    }
  }

  // Generar apariencias visuales manteniendo TODOS los campos 100% editables (NO flatten)
  form.updateFieldAppearances(font);

  const outBytes = await pdfDoc.save();
  const blob = new Blob([outBytes], { type: 'application/pdf' });

  const datePrefix = getFileDatePrefix(bloque1.fecha, intervention.created_at);
  const placeName = sanitizeFilenamePart(bloque1.ubicacion || intervention.location || intervention.title);
  const filename = `${datePrefix} Intervención Renfe ${placeName}.pdf`;

  const file = new File([blob], filename, { type: 'application/pdf' });
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');

  // Solo en móvil (iPhone / Android), abrir el menú nativo Compartir (WhatsApp, Correo, Archivos...)
  if (isMobile && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const shareData = {
      files: [file],
      title: filename.replace(/\.pdf$/i, ''),
      text: `Informe de Intervención Renfe - CRE (${placeName})`,
    };
    let canShareFiles = false;
    try {
      canShareFiles = typeof navigator.canShare === 'function'
        ? navigator.canShare({ files: [file] })
        : true;
    } catch {
      canShareFiles = false;
    }

    if (canShareFiles) {
      try {
        await navigator.share(shareData);
        return { filename, shared: true };
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return { filename, shared: false, cancelled: true };
        }
        // Si falla compartir (p. ej. NotAllowedError), continuar con descarga directa
      }
    }
  }

  // En ordenador (o respaldo si no se pudo abrir Compartir): descarga directa del PDF editable
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 5000);

  return { filename, shared: false };
}
