// Generador del Informe de Intervención (.docx) basado en la plantilla oficial Cruz Roja – Renfe

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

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

function directChildren(el, localName) {
  return Array.from(el.childNodes).filter(
    (n) => n.nodeType === 1 && n.localName === localName
  );
}

function setCellText(doc, tc, text) {
  const ps = directChildren(tc, 'p');
  if (ps.length === 0) return;

  const p0 = ps[0];
  for (let i = 1; i < ps.length; i++) {
    tc.removeChild(ps[i]);
  }

  const pPr = directChildren(p0, 'pPr')[0] || null;
  const firstR = directChildren(p0, 'r')[0] || null;
  const firstRPr = firstR ? directChildren(firstR, 'rPr')[0] || null : null;
  const rPrClone = firstRPr ? firstRPr.cloneNode(true) : null;

  Array.from(p0.childNodes).forEach((child) => {
    if (child !== pPr) p0.removeChild(child);
  });

  const val = String(text ?? '');
  if (val !== '') {
    const r = doc.createElementNS(W_NS, 'w:r');
    if (rPrClone) r.appendChild(rPrClone);
    const t = doc.createElementNS(W_NS, 'w:t');
    t.setAttribute('xml:space', 'preserve');
    t.textContent = val;
    r.appendChild(t);
    p0.appendChild(r);
  }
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

export async function generateInterventionDocx({ intervention, distributions, bloque1 = {}, bloque42 = null }) {
  if (typeof window.JSZip === 'undefined') {
    throw new Error('No se pudo cargar la librería JSZip para generar el documento Word.');
  }

  const res = await fetch('./plantilla_informe.docx?v=4');
  if (!res.ok) {
    throw new Error('No se pudo cargar la plantilla oficial del informe.');
  }
  const buffer = await res.arrayBuffer();
  const zip = await window.JSZip.loadAsync(buffer);
  const xmlStr = await zip.file('word/document.xml').async('string');

  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlStr, 'application/xml');
  const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
  const tables = directChildren(body, 'tbl');

  const stats = intervention.stats || {
    total_personas: 0,
    personas: { hombre: 0, mujer: 0, nino: 0, nina: 0 },
    productos: { agua: 0, barrita: 0, manta: 0, toallitas: 0, manta_sirius: 0 },
  };
  const p = stats.personas;
  const prod = stats.productos;

  // ── BLOQUE 1 (tables[1]): 12 filas, columna 1 = valor ──
  const b1Table = tables[1];
  const b1Rows = directChildren(b1Table, 'tr');
  const b1Values = [
    bloque1.codigo_renfe || '',
    bloque1.codigo_cre || '',
    formatDateES(bloque1.fecha || ''),
    bloque1.hora_alerta || '',
    bloque1.hora_desactivacion || '',
    bloque1.punto_operativo || '',
    bloque1.coa || '',
    bloque1.tipo_incidencia || '',
    bloque1.trenes_afectados || '',
    bloque1.ubicacion || '',
    bloque1.personas_afectadas || '',
    bloque1.enlace_renfe || '',
  ];
  b1Values.forEach((val, idx) => {
    if (b1Rows[idx]) {
      const tcs = directChildren(b1Rows[idx], 'tc');
      if (tcs[1]) setCellText(doc, tcs[1], val);
    }
  });

  // ── BLOQUE 2 (tables[2]): Composición del equipo movilizado ──
  const b2Table = tables[2];
  let b2Rows = directChildren(b2Table, 'tr');
  const operators = extractUniqueOperators(distributions);

  // Añadir filas extra si hay más operadores que filas en la plantilla
  const availableDataRows = b2Rows.length - 1;
  if (operators.length > availableDataRows && availableDataRows > 0) {
    const templateRow = b2Rows[b2Rows.length - 1];
    for (let i = availableDataRows; i < operators.length; i++) {
      const cloned = templateRow.cloneNode(true);
      b2Table.appendChild(cloned);
    }
    b2Rows = directChildren(b2Table, 'tr');
  }

  operators.forEach((opName, idx) => {
    const row = b2Rows[idx + 1];
    if (!row) return;
    const tcs = directChildren(row, 'tc');
    if (tcs[0]) setCellText(doc, tcs[0], String(idx + 1));
    if (tcs[1]) setCellText(doc, tcs[1], opName);
  });

  // ── BLOQUE 4.2 (tables[6]): Actuaciones realizadas (7 filas) ──
  const b42Rows = directChildren(tables[6], 'tr');
  const totalMenores = (p.nino || 0) + (p.nina || 0);
  const b42Data = bloque42 || buildDefaultBloque42(stats);

  BLOQUE42_ITEMS.forEach((item, idx) => {
    const row = b42Rows[idx + 1];
    if (!row) return;
    const entry = b42Data[item.key] || { checked: false, obs: '' };
    const tcs = directChildren(row, 'tc');
    if (tcs[0]) setCellText(doc, tcs[0], entry.checked ? '☑' : '☐');
    if (tcs[2]) setCellText(doc, tcs[2], entry.obs || '');
  });

  // ── BLOQUE 5.1 (tables[7]): Personas atendidas ──
  if (stats.total_personas > 0) {
    const b51Rows = directChildren(tables[7], 'tr');
    const resumenPersonas = `Hombres: ${p.hombre}, Mujeres: ${p.mujer}, Niños: ${p.nino}, Niñas: ${p.nina}`;
    if (b51Rows[1]) {
      const tcs = directChildren(b51Rows[1], 'tc');
      setCellText(doc, tcs[1], String(stats.total_personas));
      setCellText(doc, tcs[2], resumenPersonas);
    }
    if (b51Rows[5]) {
      const tcs = directChildren(b51Rows[5], 'tc');
      setCellText(doc, tcs[1], String(stats.total_personas));
      setCellText(doc, tcs[2], resumenPersonas);
    }
  }

  // ── BLOQUE 5.2 (tables[8]): Personas en situación de especial vulnerabilidad ──
  const b52Rows = directChildren(tables[8], 'tr');
  if (b52Rows[2]) {
    const tcs = directChildren(b52Rows[2], 'tc');
    setCellText(doc, tcs[1], String(totalMenores));
    if (totalMenores > 0) {
      setCellText(doc, tcs[2], `Niños: ${p.nino}, Niñas: ${p.nina}`);
    }
  }

  // ── BLOQUE 6 (tables[9]): Material empleado ──
  const b6Rows = directChildren(tables[9], 'tr');
  const materialRows = [
    { rowIdx: 1, qty: prod.manta || 0, unit: UNIT_COSTS.manta },
    { rowIdx: 2, qty: prod.manta_sirius || 0, unit: UNIT_COSTS.manta_sirius },
    { rowIdx: 3, qty: prod.agua || 0, unit: UNIT_COSTS.agua },
    { rowIdx: 4, qty: prod.barrita || 0, unit: UNIT_COSTS.barrita },
    { rowIdx: 5, qty: prod.toallitas || 0, unit: UNIT_COSTS.toallitas },
  ];

  let subtotalMaterial = 0;
  for (const item of materialRows) {
    const cost = item.qty * item.unit;
    subtotalMaterial += cost;
    const tcs = directChildren(b6Rows[item.rowIdx], 'tc');
    setCellText(doc, tcs[2], String(item.qty));
    setCellText(doc, tcs[4], formatEuro(cost));
  }

  // Fila 8: Subtotal material (a)
  if (b6Rows[8]) {
    const tcs = directChildren(b6Rows[8], 'tc');
    setCellText(doc, tcs[4], formatEuro(subtotalMaterial));
  }

  // También rellenamos la fila (a) del cuadro resumen 7.4 (tables[13])
  if (tables[13]) {
    const b74Rows = directChildren(tables[13], 'tr');
    if (b74Rows[1]) {
      const tcs = directChildren(b74Rows[1], 'tc');
      setCellText(doc, tcs[1], formatEuro(subtotalMaterial));
    }
  }

  // Serializar XML y descargar .docx
  const serializer = new XMLSerializer();
  const updatedXml = serializer.serializeToString(doc);
  zip.file('word/document.xml', updatedXml);

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });

  const datePrefix = getFileDatePrefix(bloque1.fecha, intervention.created_at);
  const placeName = sanitizeFilenamePart(bloque1.ubicacion || intervention.location || intervention.title);
  const filename = `${datePrefix} Intervención Renfe ${placeName}.docx`;

  const mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const file = new File([blob], filename, { type: mimeType });

  // En móvil (iPhone / Android), abrir la hoja nativa de compartir (WhatsApp, Correo, Archivos...)
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const shareData = {
      files: [file],
      title: filename.replace(/\.docx$/i, ''),
      text: `Informe de Intervención Renfe - CRE (${placeName})`,
    };
    const canShareFiles = typeof navigator.canShare === 'function'
      ? navigator.canShare({ files: [file] })
      : true;

    if (canShareFiles) {
      try {
        await navigator.share(shareData);
        return { filename, shared: true };
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return { filename, shared: false, cancelled: true };
        }
        // Si falla compartir por otro motivo, descargar directamente como respaldo
      }
    }
  }

  // Respaldo en ordenador o navegadores sin Web Share de archivos: descarga directa
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);

  return { filename, shared: false };
}
