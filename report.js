// ==================== FORMULARIO OFICIAL CRUZ ROJA (ENKETO / ee.ifrc.org) ====================
// Construye la URL oficial prerrellenada con los datos recogidos por la app.

export const OFFICIAL_FORM_URL = 'https://ee.ifrc.org/x/78vOh2Op';
const FORM_ROOT = '/av5oxb8e5PyQE7edWELKqW';

// Códigos exactos de las 8 provincias de Andalucía en `provincias_puntos`
export const ANDALUSIA_PROVINCE_CODES = {
  'Almería': 'Prov_4',
  'Cádiz': 'Prov_11',
  'Córdoba': 'Prov_14',
  'Granada': 'Prov_18',
  'Huelva': 'Prov_21',
  'Jaén': 'Prov_23',
  'Málaga': 'Prov_29',
  'Sevilla': 'Prov_41',
};

export function extractUniqueOperators(distributions) {
  const seen = new Set();
  const names = [];
  for (const d of distributions || []) {
    const raw = (d.operator_label || '').trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(raw);
    }
  }
  return names;
}

export function getIsoDate(createdAt) {
  const d = createdAt ? new Date(createdAt) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Genera el enlace oficial de Enketo con los campos prerrellenados mediante `?d[xpath]=valor`.
 * Enketo exige `%20` para espacios (no `+`), por lo que usamos `encodeURIComponent`.
 */
export function buildPrefilledFormUrl({ intervention, distributions, staffUser }) {
  const stats = intervention?.stats || {
    total_personas: 0,
    personas: { hombre: 0, mujer: 0, nino: 0, nina: 0 },
    productos: { agua: 0, barrita: 0, manta: 0, toallitas: 0, manta_sirius: 0 },
  };
  const prod = stats.productos || {};
  const operators = extractUniqueOperators(distributions);
  const fechaIso = getIsoDate(intervention?.created_at);
  const provCode = ANDALUSIA_PROVINCE_CODES[intervention?.province || ''] || '';

  const pairs = [];
  const add = (relPath, val) => {
    if (val === undefined || val === null || val === '') return;
    const fullPath = `${FORM_ROOT}${relPath}`;
    pairs.push(`d[${fullPath}]=${encodeURIComponent(String(val))}`);
  };

  // SECCIÓN 0 — Enlace con el registro
  if (staffUser?.name) {
    add('/enlace_registro/cumplimenta', staffUser.name.trim());
  }
  add('/enlace_registro/fecha_incidencia', fechaIso);
  if (provCode) {
    add('/enlace_registro/provincias_puntos', provCode);
  }

  // SECCIÓN 1 y 2 — Equipo movilizado (total + 1er interviniente)
  if (operators.length > 0) {
    add('/equipo_movilizado/total_intervinientes', operators.length);
    add('/relacion_nominal/intervinientes/interviniente_nombre', operators[0]);
  }

  // SECCIÓN 3 — Material entregado (todos enteros)
  add('/materiales_grupo/mantas_polares_entrada', Math.max(0, Math.round(prod.manta || 0)));
  add('/materiales_grupo/mantas_isotermicas_entrada', Math.max(0, Math.round(prod.manta_sirius || 0)));
  add('/materiales_grupo/agua_litros_entrada', Math.max(0, Math.round(prod.agua || 0)));
  add('/materiales_grupo/barritas_entrada', Math.max(0, Math.round(prod.barrita || 0)));
  add('/materiales_grupo/toallas_entrada', Math.max(0, Math.round(prod.toallitas || 0)));

  return `${OFFICIAL_FORM_URL}?${pairs.join('&')}`;
}
