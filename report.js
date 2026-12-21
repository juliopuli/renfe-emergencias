// Generador del Informe de Intervención en PDF EDITABLE (AcroForm) — Bloques 1 al 9 (sin Bloque 10)
// Incluye cálculos automáticos de tiempos (Bloque 3), totales de personas (Bloque 5),
// material y costes variables (Bloques 6 y 7.1–7.4).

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

export const BLOQUE3_HITOS = [
  { idx: 1, label: 'Detección de la incidencia (T0)' },
  { idx: 2, label: 'Solicitud de activación (CECON -> COSD)' },
  { idx: 3, label: 'Recepción y validación por el COSD' },
  { idx: 4, label: 'Activación al COA' },
  { idx: 5, label: 'Salida del ERBE desde base' },
  { idx: 6, label: 'Llegada al punto de incidencia' },
  { idx: 7, label: 'Contacto con Enlace Renfe' },
  { idx: 8, label: 'Inicio de prestaciones asistenciales' },
  { idx: 9, label: 'Comunicación de desactivación' },
  { idx: 10, label: 'Regreso a base del ERBE tras desactivación' },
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

export const BLOQUE9_DOCS = [
  { idx: 1, label: 'Tickets de combustible' },
  { idx: 2, label: 'Justificantes de peajes' },
  { idx: 3, label: 'Justificantes de dietas (firmados por persona perceptora)' },
  { idx: 4, label: 'Albaranes o vales de entrega de material a personas usuarias' },
  { idx: 5, label: 'Facturas correspondientes a otros gastos elegibles' },
  { idx: 6, label: 'Partes de situación remitidos al COA durante la intervención' },
  { idx: 7, label: 'Registro en la hoja «5. Registro Intervenciones» del libro Excel de control' },
  { idx: 8, label: 'Otros documentos' },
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

export function extractUniqueOperators(distributions) {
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

const UNIT_COSTS = {
  manta: 4.69,
  manta_sirius: 2.35,
  agua: 0.53,
  barrita: 0.50,
  toallitas: 6.03,
};
const KM_RATE = 0.26;

function parseNum(v) {
  if (v === null || v === undefined || v === '') return 0;
  const n = Number(String(v).replace(',', '.').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function formatEuro(amount) {
  return `${amount.toFixed(2).replace('.', ',')} €`;
}

function formatKm(val) {
  return Number.isInteger(val) ? String(val) : val.toFixed(1).replace('.', ',');
}

function formatDateES(isoOrYmd) {
  if (!isoOrYmd) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrYmd)) {
    const [y, m, d] = isoOrYmd.split('-');
    return `${d}/${m}/${y}`;
  }
  return isoOrYmd;
}

function parseHmToMinutes(hm) {
  const m = String(hm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function diffMinutes(startHm, endHm) {
  const s = parseHmToMinutes(startHm);
  const e = parseHmToMinutes(endHm);
  if (s === null || e === null) return null;
  let d = e - s;
  if (d < 0) d += 24 * 60; // cruce de medianoche
  return d;
}

function computeBloque3Times(bloque3 = {}) {
  const h = (idx) => (bloque3[idx]?.hora || '').trim();
  const tActiv = h(4) || h(2);
  const tSalida = h(5);
  const tLlegada = h(6);
  const tInicio = h(2) || h(1);
  const tFin = h(10) || h(9);

  const puesta = diffMinutes(tActiv, tSalida);
  const despl = diffMinutes(tSalida, tLlegada);
  const totalResp = (puesta !== null && despl !== null)
    ? puesta + despl
    : diffMinutes(tActiv, tLlegada);
  const durMin = diffMinutes(tInicio, tFin);

  let durStr = '';
  if (durMin !== null) {
    const hrs = Math.floor(durMin / 60);
    const mins = durMin % 60;
    durStr = hrs > 0 ? `${hrs} h ${mins} min` : `${mins} min`;
  }

  return {
    puesta: puesta !== null ? String(puesta) : '',
    despl: despl !== null ? String(despl) : '',
    totalResp: totalResp !== null ? String(totalResp) : '',
    duracion: durStr,
  };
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

function sanitizeWinAnsi(str) {
  return String(str ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF\u20AC\n]/g, '');
}

function wrapTextLines(text, font, fontSize, maxW) {
  const lines = [];
  for (const para of text.split('\n')) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (font.widthOfTextAtSize(test, fontSize) <= maxW) {
        cur = test;
      } else {
        if (cur) lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
  }
  return lines;
}

function computeFitFontSize(text, font, width, height, isMultiline) {
  if (!text) return isMultiline ? 8.2 : 8.5;
  const maxW = Math.max(20, width - 4);
  const maxH = Math.max(10, height - 2);
  const candidates = isMultiline ? [8.5, 8.0, 7.5, 7.0, 6.5, 6.0] : [8.6, 8.0, 7.4, 6.8, 6.2, 5.8];

  for (const sz of candidates) {
    if (!isMultiline) {
      if (font.widthOfTextAtSize(text, sz) <= maxW) return sz;
    } else {
      const lines = wrapTextLines(text, font, sz, maxW);
      if (lines.length * (sz * 1.24) <= maxH) return sz;
    }
  }
  return candidates[candidates.length - 1];
}

export async function generateInterventionPdf({ intervention, distributions, reportData = {} }) {
  if (typeof window.PDFLib === 'undefined') {
    throw new Error('No se pudo cargar la librería pdf-lib para generar el PDF.');
  }

  const [pdfRes, fieldsRes] = await Promise.all([
    fetch('./plantilla_informe.pdf?v=1.6.0'),
    fetch('./pdf_fields.json?v=1.6.0'),
  ]);

  if (!pdfRes.ok || !fieldsRes.ok) {
    throw new Error('No se pudo cargar la plantilla oficial del informe PDF.');
  }

  const [pdfBytes, fieldDefs] = await Promise.all([
    pdfRes.arrayBuffer(),
    fieldsRes.json(),
  ]);

  const { PDFDocument, PDFName, StandardFonts, rgb } = window.PDFLib;
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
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

  const bloque1 = reportData.bloque1 || {};
  const bloque2 = Array.isArray(reportData.bloque2) ? reportData.bloque2 : null;
  const bloque3 = reportData.bloque3 || {};
  const bloque41 = reportData.bloque41 || '';
  const bloque42 = reportData.bloque42 || buildDefaultBloque42(stats);
  const bloque5 = reportData.bloque5 || {};
  const bloque6Otros = Array.isArray(reportData.bloque6_otros) ? reportData.bloque6_otros : [];
  const bloque7 = reportData.bloque7 || {};
  const bloque8 = reportData.bloque8 || {};
  const bloque9 = reportData.bloque9 || {};

  const textValues = {
    // ── BLOQUE 1 ──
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

  // ── BLOQUE 2: Equipo movilizado ──
  const teamRows = bloque2 && bloque2.length > 0
    ? bloque2
    : extractUniqueOperators(distributions).map((name) => ({ nombre: name, perfil: '', vinculacion: '', formacion: '' }));

  teamRows.slice(0, 9).forEach((member, idx) => {
    const r = idx + 1;
    textValues[`b2_nombre_${r}`] = member.nombre || '';
    textValues[`b2_perfil_${r}`] = member.perfil || '';
    textValues[`b2_vinc_${r}`] = member.vinculacion || '';
    textValues[`b2_form_${r}`] = member.formacion || '';
  });

  // ── BLOQUE 3: Cronología + Tiempos calculados automáticamente ──
  for (const hito of BLOQUE3_HITOS) {
    const row = bloque3[hito.idx] || {};
    textValues[`b3_hora_${hito.idx}`] = row.hora || '';
    textValues[`b3_obs_${hito.idx}`] = row.obs || '';
  }
  const times = computeBloque3Times(bloque3);
  textValues.b3_tiempo_1 = times.puesta;
  textValues.b3_tiempo_2 = times.despl;
  textValues.b3_tiempo_3 = times.totalResp;
  textValues.b3_tiempo_4 = times.duracion;

  // ── BLOQUE 4.1 & 4.2 ──
  textValues.b41_descripcion = bloque41 || '';
  const checkboxValues = {};
  for (const item of BLOQUE42_ITEMS) {
    const entry = bloque42[item.key] || { checked: false, obs: '' };
    checkboxValues[`b42_chk_${item.key}`] = Boolean(entry.checked);
    textValues[`b42_obs_${item.key}`] = entry.obs || '';
  }

  // ── BLOQUE 5.1 y 5.2 (con cálculos automáticos sin redundancia) ──
  const resumenPersonas = `Hombres: ${p.hombre}, Mujeres: ${p.mujer}, Niños: ${p.nino}, Niñas: ${p.nina}`;
  if (stats.total_personas > 0) {
    textValues.b51_num_1 = String(stats.total_personas);
    textValues.b51_obs_1 = resumenPersonas;
  }
  const sanNum = parseNum(bloque5.sanitaria_num);
  const papNum = parseNum(bloque5.pap_num);
  const vulNum = parseNum(bloque5.vulnerabilidad_num);
  if (bloque5.sanitaria_num) textValues.b51_num_2 = String(bloque5.sanitaria_num);
  if (bloque5.sanitaria_obs) textValues.b51_obs_2 = bloque5.sanitaria_obs;
  if (bloque5.pap_num) textValues.b51_num_3 = String(bloque5.pap_num);
  if (bloque5.pap_obs) textValues.b51_obs_3 = bloque5.pap_obs;
  if (bloque5.vulnerabilidad_num) textValues.b51_num_4 = String(bloque5.vulnerabilidad_num);
  if (bloque5.vulnerabilidad_obs) textValues.b51_obs_4 = bloque5.vulnerabilidad_obs;

  const totalSinDoble = Math.max(stats.total_personas || 0, sanNum, papNum, vulNum);
  if (totalSinDoble > 0) {
    textValues.b51_num_5 = String(totalSinDoble);
    textValues.b51_obs_5 = stats.total_personas > 0 ? resumenPersonas : '';
  }

  // 5.2 Vulnerabilidad (fila 2 Menores automática del reparto)
  if (bloque5.mayores_num) textValues.b52_num_1 = String(bloque5.mayores_num);
  if (bloque5.mayores_obs) textValues.b52_obs_1 = bloque5.mayores_obs;
  textValues.b52_num_2 = String(totalMenores);
  if (totalMenores > 0) {
    textValues.b52_obs_2 = `Niños: ${p.nino}, Niñas: ${p.nina}`;
  }
  if (bloque5.pmr_num) textValues.b52_num_3 = String(bloque5.pmr_num);
  if (bloque5.pmr_obs) textValues.b52_obs_3 = bloque5.pmr_obs;
  if (bloque5.otras_vul_num) textValues.b52_num_4 = String(bloque5.otras_vul_num);
  if (bloque5.otras_vul_obs) textValues.b52_obs_4 = bloque5.otras_vul_obs;

  // ── BLOQUE 6: Material empleado (calculado automáticamente del reparto + otros opcionales) ──
  const matKeys = ['manta', 'manta_sirius', 'agua', 'barrita', 'toallitas'];
  let subtotalMaterial = 0;
  for (const key of matKeys) {
    const qty = prod[key] || 0;
    const cost = qty * UNIT_COSTS[key];
    subtotalMaterial += cost;
    textValues[`b6_qty_${key}`] = String(qty);
    textValues[`b6_cost_${key}`] = formatEuro(cost);
  }
  ['otros1', 'otros2'].forEach((okey, idx) => {
    const row = bloque6Otros[idx] || {};
    const qty = row.qty ? String(row.qty) : '';
    const costNum = parseNum(row.cost);
    if (qty) textValues[`b6_qty_${okey}`] = qty;
    if (costNum > 0) {
      subtotalMaterial += costNum;
      textValues[`b6_cost_${okey}`] = formatEuro(costNum);
    }
  });
  textValues.b6_subtotal = formatEuro(subtotalMaterial);

  // ── BLOQUE 7.1: Vehículos (Km totales, importe 0,26 €/km y subtotal (b) automáticos) ──
  let subtotalDespl = 0;
  const kmMode = bloque7.km_mode === 'sum' ? 'sum' : 'diff';
  const vehiculos = Array.isArray(bloque7.vehiculos) ? bloque7.vehiculos : [];
  vehiculos.slice(0, 4).forEach((v, idx) => {
    const r = idx + 1;
    const kmIda = parseNum(v.km_ida);
    const kmVuelta = parseNum(v.km_vuelta);
    const kmTot = kmMode === 'sum'
      ? (kmIda + kmVuelta)
      : (kmVuelta >= kmIda && kmVuelta > 0 ? (kmVuelta - kmIda) : 0);
    const imp = kmTot * KM_RATE;
    if (v.vehiculo) textValues[`b71_r${r}_c0`] = v.vehiculo;
    if (kmIda > 0) textValues[`b71_r${r}_c1`] = formatKm(kmIda);
    if (kmVuelta > 0) textValues[`b71_r${r}_c2`] = formatKm(kmVuelta);
    if (kmTot > 0) {
      subtotalDespl += imp;
      textValues[`b71_r${r}_c3`] = formatKm(kmTot);
      textValues[`b71_r${r}_c4`] = formatEuro(imp);
    }
  });
  textValues.b71_subtotal = formatEuro(subtotalDespl);

  // ── BLOQUE 7.2: Dietas (subtotal (c) automático) ──
  let subtotalDietas = 0;
  const dietas = Array.isArray(bloque7.dietas) ? bloque7.dietas : [];
  dietas.slice(0, 6).forEach((d, idx) => {
    const r = idx + 1;
    const imp = parseNum(d.importe);
    if (d.persona) textValues[`b72_r${r}_c0`] = d.persona;
    if (d.concepto) textValues[`b72_r${r}_c1`] = d.concepto;
    if (d.unidades) textValues[`b72_r${r}_c2`] = String(d.unidades);
    if (imp > 0) {
      subtotalDietas += imp;
      textValues[`b72_r${r}_c3`] = formatEuro(imp);
    }
  });
  textValues.b72_subtotal = formatEuro(subtotalDietas);

  // ── BLOQUE 7.3: Otros gastos (subtotal (d) automático) ──
  let subtotalOtros = 0;
  const otrosGastos = Array.isArray(bloque7.otros_gastos) ? bloque7.otros_gastos : [];
  otrosGastos.slice(0, 4).forEach((g, idx) => {
    const r = idx + 1;
    const imp = parseNum(g.importe);
    if (g.concepto) textValues[`b73_r${r}_c0`] = g.concepto;
    if (imp > 0) {
      subtotalOtros += imp;
      textValues[`b73_r${r}_c1`] = formatEuro(imp);
    }
    if (g.justificacion) textValues[`b73_r${r}_c2`] = g.justificacion;
  });
  textValues.b73_subtotal = formatEuro(subtotalOtros);

  // ── BLOQUE 7.4: Cuadro resumen (100% automático) ──
  const totalCostes = subtotalMaterial + subtotalDespl + subtotalDietas + subtotalOtros;
  textValues.b74_row_1 = formatEuro(subtotalMaterial);
  textValues.b74_row_2 = formatEuro(subtotalDespl);
  textValues.b74_row_3 = formatEuro(subtotalDietas);
  textValues.b74_row_4 = formatEuro(subtotalOtros);
  textValues.b74_row_5 = formatEuro(totalCostes);

  // ── BLOQUE 8: Incidencias, valoración, lecciones, coordinación ──
  textValues.b8_1 = bloque8.incidencias || '';
  textValues.b8_2 = bloque8.valoracion || '';
  textValues.b8_3 = bloque8.lecciones || '';
  textValues.b8_4 = bloque8.coordinacion || '';

  // ── BLOQUE 9: Documentación adjunta ──
  for (const docItem of BLOQUE9_DOCS) {
    checkboxValues[`b9_chk_${docItem.idx}`] = Boolean(bloque9[docItem.idx]);
  }

  // Bloques 1-9: se estampan fijos (NO editables) directamente en la página.
  // Bloque 10 (b10_*): ÚNICOS campos AcroForm interactivos editables del PDF.
  const textColor = rgb(0.07, 0.09, 0.15);
  const whiteColor = rgb(1.0, 1.0, 1.0);
  const checkColor = rgb(0.11, 0.15, 0.25);

  for (const f of fieldDefs) {
    const page = pages[f.page];
    if (!page) continue;

    // ── BLOQUE 10: ÚNICOS CAMPOS EDITABLES ──
    if (f.name.startsWith('b10_')) {
      const tf = form.createTextField(f.name);
      if (f.type === 'multiline') {
        tf.enableMultiline();
      }
      tf.addToPage(page, {
        x: f.x,
        y: f.y,
        width: f.w,
        height: f.h,
        borderWidth: 0,
        textColor,
      });
      // Hacer el campo 100% transparente (pdf-lib pone blanco por defecto en /MK /BG)
      for (const widget of tf.acroField.getWidgets()) {
        const mk = widget.dict.lookup(PDFName.of('MK'));
        if (mk && typeof mk.delete === 'function') {
          mk.delete(PDFName.of('BG'));
          mk.delete(PDFName.of('BC'));
        }
      }
      tf.setFontSize(8.8);
      continue;
    }

    // ── BLOQUES 1 A 9: ESTAMPADO FIJO (NO EDITABLE) ──
    if (f.type === 'checkbox') {
      if (checkboxValues[f.name]) {
        // Dibujar una marca de verificación (✓) nítida dentro del recuadro ☐ original
        const x0 = f.x + f.w * 0.20;
        const y0 = f.y + f.h * 0.48;
        const x1 = f.x + f.w * 0.43;
        const y1 = f.y + f.h * 0.22;
        const x2 = f.x + f.w * 0.84;
        const y2 = f.y + f.h * 0.78;
        page.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 1.5, color: checkColor });
        page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 1.5, color: checkColor });
      }
      continue;
    }

    const rawVal = textValues[f.name];
    const cleanVal = rawVal !== undefined && rawVal !== '' ? sanitizeWinAnsi(rawVal) : '';
    if (!cleanVal) continue;

    const useFont = f.invert ? boldFont : font;
    const drawColor = f.invert ? whiteColor : textColor;
    const isMulti = f.type === 'multiline';
    const fitSize = computeFitFontSize(cleanVal, useFont, f.w, f.h, isMulti);
    const lineHeight = fitSize * 1.24;

    if (!isMulti) {
      // Centrado verticalmente dentro de la celda
      const baselineY = f.y + (f.h - fitSize * 0.72) / 2;
      page.drawText(cleanVal, {
        x: f.x + 1.5,
        y: baselineY,
        size: fitSize,
        font: useFont,
        color: drawColor,
      });
    } else {
      const lines = wrapTextLines(cleanVal, useFont, fitSize, Math.max(20, f.w - 4));
      const isBigBox = f.h >= 60;
      const totalH = lines.length * lineHeight;
      let startY;
      if (isBigBox) {
        // Cajas grandes (4.1, 8.1-8.4): alineadas arriba con margen
        startY = f.y + f.h - fitSize - 4;
      } else {
        // Celdas de tabla (Bloques 2, 3, 4.2, 5, 7): centradas verticalmente
        startY = f.y + (f.h + totalH) / 2 - fitSize * 0.85;
      }
      lines.forEach((line, idx) => {
        const ly = startY - idx * lineHeight;
        if (ly >= f.y - 1) {
          page.drawText(line, {
            x: f.x + 1.5,
            y: ly,
            size: fitSize,
            font: useFont,
            color: drawColor,
          });
        }
      });
    }
  }

  form.updateFieldAppearances(font);

  const outBytes = await pdfDoc.save();
  const blob = new Blob([outBytes], { type: 'application/pdf' });

  const datePrefix = getFileDatePrefix(bloque1.fecha, intervention.created_at);
  const placeName = sanitizeFilenamePart(bloque1.ubicacion || intervention.location || intervention.title);
  const filename = `${datePrefix} Intervención Renfe ${placeName}.pdf`;

  const file = new File([blob], filename, { type: 'application/pdf' });
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');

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
      }
    }
  }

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
