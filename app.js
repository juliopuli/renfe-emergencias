import { APP_VERSION, SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js?v=2.0.0';
import { PERSON_TYPES, PRODUCTS, PERSON_LABELS, PRODUCT_LABELS } from './icons.js?v=2.0.0';
import {
  extractUniqueOperators,
  getIsoDate,
  buildPrefilledFormUrl,
} from './report.js?v=2.0.0';

// ==================== STORAGE KEYS ====================
const STORAGE_ACTIVE_INT = 'renfe_active_intervention_v1';
const STORAGE_OPERATOR_ALIAS = 'renfe_operator_alias_v1';
const STORAGE_OFFLINE_QUEUE = 'renfe_offline_queue_v1';
const STORAGE_INVALID_PIN_ITEMS = 'renfe_invalid_pin_items_v1';
const STORAGE_SESSION_COUNTS = 'renfe_session_counts_v1';
const STORAGE_ADMIN_PIN = 'renfe_admin_pin_session_v1';
const STORAGE_BIOMETRIC_CRED = 'renfe_biometric_cred_v1';
const STORAGE_BIOMETRIC_DISMISSED = 'renfe_biometric_dismissed_v1';

// ==================== STATE ====================
const state = {
  pinInput: '',
  adminPinEntry: '',
  activeIntervention: loadJson(STORAGE_ACTIVE_INT, null),
  operatorAlias: localStorage.getItem(STORAGE_OPERATOR_ALIAS) || '',
  selectedPerson: null,
  selectedProducts: new Set(),
  offlineQueue: loadJson(STORAGE_OFFLINE_QUEUE, []),
  invalidPinItems: loadJson(STORAGE_INVALID_PIN_ITEMS, []),
  sessionCounts: loadJson(STORAGE_SESSION_COUNTS, {}),
  adminPin: sessionStorage.getItem(STORAGE_ADMIN_PIN) || '',
  adminUser: null, // { id, name, role, province }
  adminInterventions: [],
  staffList: [],
  revealedStaffPins: new Set(),
  activeAdminTab: 'interventions',
  adminPollTimer: null,
  syncInProgress: false,
};

// ==================== DOM REFS ====================
const views = {
  operatorWelcome: document.getElementById('view-operator-welcome'),
  operatorPin: document.getElementById('view-operator-pin'),
  operatorDist: document.getElementById('view-operator-distribute'),
  adminLogin: document.getElementById('view-admin-login'),
  adminDashboard: document.getElementById('view-admin-dashboard'),
};

const welcomeNameForm = document.getElementById('welcome-name-form');
const operatorNameInput = document.getElementById('operator-name-input');
const welcomeNameError = document.getElementById('welcome-name-error');
const pinOperatorChip = document.getElementById('pin-operator-chip');

const pinBoxes = Array.from(document.querySelectorAll('#pin-dots .pin-box'));
const pinErrorEl = document.getElementById('pin-error');
const btnJoinPin = document.getElementById('btn-join-pin');

const distScreenEl = document.querySelector('.dist-screen');
const distPinBadge = document.getElementById('dist-pin-badge');
const distTitle = document.getElementById('dist-title');
const syncStatusPill = document.getElementById('sync-status-pill');
const syncStatusText = document.getElementById('sync-status-text');
const sessionCounterEl = document.getElementById('session-counter');
const personGridEl = document.getElementById('person-grid');
const productGridEl = document.getElementById('product-grid');
const btnSaveDist = document.getElementById('btn-save-distribution');
const btnSaveSub = document.getElementById('btn-save-sub');

const adminPinBoxes = Array.from(document.querySelectorAll('#admin-pin-dots .pin-box'));
const adminKeypadEl = document.getElementById('admin-keypad');
const btnAdminLoginSubmit = document.getElementById('btn-admin-login-submit');
const btnBiometricLogin = document.getElementById('btn-biometric-login');
const adminLoginError = document.getElementById('admin-login-error');

const biometricPromptBanner = document.getElementById('biometric-prompt-banner');
const biometricSettingsCard = document.getElementById('biometric-settings-card');
const biometricStatusHint = document.getElementById('biometric-status-hint');
const btnEnableBiometricTab = document.getElementById('btn-enable-biometric-tab');
const btnDisableBiometricTab = document.getElementById('btn-disable-biometric-tab');

let biometricAvailable = false;

const createIntForm = document.getElementById('create-intervention-form');
const createIntError = document.getElementById('create-int-error');
const createIntHint = document.getElementById('create-int-hint');
const intProvinceWrap = document.getElementById('int-province-wrap');
const intProvinceSelect = document.getElementById('int-province');
const filterIntProvince = document.getElementById('filter-int-province');
const toggleShowClosed = document.getElementById('toggle-show-closed');
const toggleShowClosedLabel = document.getElementById('toggle-show-closed-label');
const newPinBanner = document.getElementById('new-pin-banner');
const revealTitle = document.getElementById('reveal-title');
const revealPin = document.getElementById('reveal-pin');
const interventionsListEl = document.getElementById('interventions-list');
const adminLastSyncEl = document.getElementById('admin-last-sync');

const adminPanelTitle = document.getElementById('admin-panel-title');
const adminPanelSubtitle = document.getElementById('admin-panel-subtitle');
const tabBtnStaff = document.getElementById('tab-btn-staff');
const adminTabButtons = Array.from(document.querySelectorAll('.admin-tab'));
const adminTabPanels = {
  interventions: document.getElementById('admin-tab-interventions'),
  staff: document.getElementById('admin-tab-staff'),
  pin: document.getElementById('admin-tab-pin'),
};

const staffCreateTitle = document.getElementById('staff-create-title');
const staffCreateHint = document.getElementById('staff-create-hint');
const createStaffForm = document.getElementById('create-staff-form');
const staffNameInput = document.getElementById('staff-name');
const staffRoleSelect = document.getElementById('staff-role');
const staffProvinceWrap = document.getElementById('staff-province-wrap');
const staffProvinceSelect = document.getElementById('staff-province');
const staffPinInput = document.getElementById('staff-pin');
const createStaffError = document.getElementById('create-staff-error');
const staffListEl = document.getElementById('staff-list');
const staffCountHint = document.getElementById('staff-count-hint');

const changePinForm = document.getElementById('change-pin-form');
const cpCurrentInput = document.getElementById('cp-current');
const cpNewInput = document.getElementById('cp-new');
const cpConfirmInput = document.getElementById('cp-confirm');
const changePinError = document.getElementById('change-pin-error');

const staffPinModal = document.getElementById('staff-pin-modal');
const staffPinModalRole = document.getElementById('staff-pin-modal-role');
const staffPinModalTitle = document.getElementById('staff-pin-modal-title');
const staffPinModalForm = document.getElementById('staff-pin-modal-form');
const staffNewPinInput = document.getElementById('staff-new-pin-input');
const staffPinModalError = document.getElementById('staff-pin-modal-error');
const btnSaveStaffPin = document.getElementById('btn-save-staff-pin');

let activePinTargetStaff = null;

const editIntModal = document.getElementById('edit-int-modal');
const editIntModalBadge = document.getElementById('edit-int-modal-badge');
const editIntForm = document.getElementById('edit-int-form');
const editIntLocationInput = document.getElementById('edit-int-location');
const editIntProvinceWrap = document.getElementById('edit-int-province-wrap');
const editIntProvinceSelect = document.getElementById('edit-int-province');
const editIntError = document.getElementById('edit-int-error');
const btnSaveEditInt = document.getElementById('btn-save-edit-int');

let activeEditIntervention = null;

const editStatsModal = document.getElementById('edit-stats-modal');
const editStatsBadge = document.getElementById('edit-stats-badge');
const editStatsForm = document.getElementById('edit-stats-form');
const editStatsTotalPreview = document.getElementById('edit-stats-total-preview');
const editStatsError = document.getElementById('edit-stats-error');
const btnSaveEditStats = document.getElementById('btn-save-edit-stats');

let activeEditStatsIntervention = null;

const detailModal = document.getElementById('detail-modal');
const detailPinBadge = document.getElementById('detail-pin-badge');
const detailModalTitle = document.getElementById('detail-modal-title');
const detailModalBody = document.getElementById('detail-modal-body');

let activeDetailId = null;
let detailPollTimer = null;

const officialFormModal = document.getElementById('official-form-modal');
const officialFormBadge = document.getElementById('official-form-badge');
const officialFormTitle = document.getElementById('official-form-title');
const officialFormBody = document.getElementById('official-form-body');
const officialFormError = document.getElementById('official-form-error');
const btnOfficialFormPrimary = document.getElementById('btn-official-form-primary');
const btnOfficialFormCloseOnly = document.getElementById('btn-official-form-close-only');

let officialFormState = null; // { intervention, distributions, shouldClose, prefilledUrl }

const deleteIntModal = document.getElementById('delete-int-modal');
const deleteIntBadge = document.getElementById('delete-int-badge');
const deleteIntSummary = document.getElementById('delete-int-summary');
const deleteIntError = document.getElementById('delete-int-error');
const btnConfirmDeleteInt = document.getElementById('btn-confirm-delete-int');
let pendingDeleteIntv = null;

const invalidPinModal = document.getElementById('invalid-pin-modal');
const invalidPinBadge = document.getElementById('invalid-pin-badge');
const invalidPinBody = document.getElementById('invalid-pin-body');

const toastEl = document.getElementById('toast');
let toastTimer = null;

// ==================== SUPABASE RPC CLIENT ====================
async function callRpc(fnName, params = {}, timeoutMs = 5500) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
      },
      body: JSON.stringify(params),
      signal: controller.signal,
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : {};
    if (!res.ok) {
      throw new Error(data.message || data.error || `Error HTTP ${res.status}`);
    }
    return data;
  } finally {
    clearTimeout(id);
  }
}

// ==================== UTILITIES ====================
function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('Error saving to localStorage:', err);
  }
}

function generateUUID() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function escapeHtml(str) {
  return String(str || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatTime(iso) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function showToast(message, type = 'default', duration = 2200) {
  toastEl.textContent = message;
  toastEl.className = `toast ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, duration);
}

function vibrate(ms = 25) {
  if (navigator.vibrate) {
    try {
      navigator.vibrate(ms);
    } catch {
      // ignore
    }
  }
}

function showView(viewName) {
  Object.entries(views).forEach(([key, el]) => {
    el.classList.toggle('active', key === viewName);
  });

  if (viewName === 'adminDashboard') {
    startAdminPolling();
  } else {
    stopAdminPolling();
  }
}

// ==================== VIEW 1: OPERATOR PIN ====================
function renderPinBoxes() {
  pinBoxes.forEach((box, idx) => {
    const char = state.pinInput[idx] || '';
    box.textContent = char;
    box.classList.toggle('filled', Boolean(char));
    box.classList.toggle('active-slot', idx === state.pinInput.length);
  });
  btnJoinPin.disabled = state.pinInput.length < 4;
}

function showPinError(msg) {
  if (!msg) {
    pinErrorEl.classList.add('hidden');
    pinErrorEl.textContent = '';
    return;
  }
  pinErrorEl.textContent = msg;
  pinErrorEl.classList.remove('hidden');
}

function handleKeypadPress(key) {
  showPinError('');
  vibrate(15);

  if (key === 'clear') {
    state.pinInput = '';
  } else if (key === 'back') {
    state.pinInput = state.pinInput.slice(0, -1);
  } else if (/^\d$/.test(key) && state.pinInput.length < 4) {
    state.pinInput += key;
  }

  renderPinBoxes();
}

function handleWelcomeSubmit(e) {
  e.preventDefault();
  welcomeNameError.classList.add('hidden');
  const name = operatorNameInput.value.trim();
  if (!name) {
    welcomeNameError.textContent = 'Por favor, escribe tu nombre para continuar';
    welcomeNameError.classList.remove('hidden');
    operatorNameInput.focus();
    return;
  }
  state.operatorAlias = name;
  localStorage.setItem(STORAGE_OPERATOR_ALIAS, name);
  pinOperatorChip.textContent = name;
  state.pinInput = '';
  showPinError('');
  renderPinBoxes();
  showView('operatorPin');
}

async function joinInterventionByPin() {
  if (state.pinInput.length < 4) return;

  const enteredPin = state.pinInput;
  btnJoinPin.disabled = true;
  btnJoinPin.textContent = 'Comprobando PIN...';
  showPinError('');

  const enterOfflineMode = () => {
    state.activeIntervention = {
      id: null,
      pin: enteredPin,
      title: 'Intervención (sin cobertura)',
      status: 'active',
      offline_unverified: true,
    };
    saveJson(STORAGE_ACTIVE_INT, state.activeIntervention);
    state.pinInput = '';
    renderPinBoxes();
    openDistributionScreen();
    showToast(`Sin cobertura: trabajando en local con PIN ${enteredPin}`, 'warning', 3200);
  };

  if (!navigator.onLine) {
    enterOfflineMode();
    btnJoinPin.textContent = 'Entrar en intervención';
    renderPinBoxes();
    return;
  }

  try {
    const data = await callRpc('operator_join', { p_pin: enteredPin }, 5500);
    if (!data.ok) {
      showPinError(data.error || 'PIN no válido');
      vibrate(80);
      return;
    }

    state.activeIntervention = { ...data.intervention, offline_unverified: false };
    saveJson(STORAGE_ACTIVE_INT, state.activeIntervention);
    state.pinInput = '';
    renderPinBoxes();
    openDistributionScreen();
    showToast(`Conectado a PIN ${state.activeIntervention.pin}`, 'success');
  } catch {
    // Error de red o sin cobertura real: permitir entrar y guardar en local
    enterOfflineMode();
  } finally {
    btnJoinPin.textContent = 'Entrar en intervención';
    renderPinBoxes();
  }
}

// ==================== VIEW 2: OPERATOR DISTRIBUTION ====================
function buildDistributionGrids() {
  personGridEl.innerHTML = PERSON_TYPES.map((p) => `
    <button type="button" class="tile-btn ${p.colorClass}" data-person="${p.id}" role="radio" aria-checked="false">
      <span class="tile-check" aria-hidden="true">✓</span>
      <span class="tile-icon">${p.svg}</span>
      <span class="tile-label">${p.label}</span>
    </button>
  `).join('');

  productGridEl.innerHTML = PRODUCTS.map((prod) => `
    <button type="button" class="tile-btn ${prod.colorClass} ${prod.wide ? 'tile-wide' : ''}" data-product="${prod.id}" aria-pressed="false">
      <span class="tile-check" aria-hidden="true">✓</span>
      <span class="tile-icon">${prod.svg}</span>
      <span class="tile-label">${prod.label}</span>
    </button>
  `).join('');

  personGridEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-person]');
    if (!btn) return;
    vibrate(18);
    state.selectedPerson = btn.dataset.person;
    updateDistributionUI();
  });

  productGridEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-product]');
    if (!btn) return;
    vibrate(18);
    const id = btn.dataset.product;
    if (state.selectedProducts.has(id)) {
      state.selectedProducts.delete(id);
    } else {
      state.selectedProducts.add(id);
    }
    updateDistributionUI();
  });
}

function openDistributionScreen() {
  if (!state.activeIntervention) {
    showView('operatorPin');
    return;
  }
  distPinBadge.textContent = `PIN ${state.activeIntervention.pin}`;
  distTitle.textContent = state.activeIntervention.title;
  resetDistributionSelections();
  updateSessionCounter();
  updateSyncStatusUI();
  showView('operatorDist');
  syncOfflineQueue();
}

function resetDistributionSelections() {
  state.selectedPerson = null;
  state.selectedProducts.clear();
  updateDistributionUI();
}

function updateDistributionUI() {
  personGridEl.querySelectorAll('[data-person]').forEach((btn) => {
    const isSel = btn.dataset.person === state.selectedPerson;
    btn.classList.toggle('selected', isSel);
    btn.setAttribute('aria-checked', String(isSel));
  });

  productGridEl.querySelectorAll('[data-product]').forEach((btn) => {
    const isSel = state.selectedProducts.has(btn.dataset.product);
    btn.classList.toggle('selected', isSel);
    btn.setAttribute('aria-pressed', String(isSel));
  });

  const hasPerson = Boolean(state.selectedPerson);
  const prodCount = state.selectedProducts.size;
  const ready = hasPerson && prodCount > 0;

  btnSaveDist.disabled = !ready;

  if (ready) {
    const prodNames = Array.from(state.selectedProducts).map((id) => PRODUCT_LABELS[id]);
    btnSaveSub.textContent = `${PERSON_LABELS[state.selectedPerson]} · ${prodNames.join(', ')}`;
  } else if (!hasPerson && prodCount === 0) {
    btnSaveSub.textContent = 'Selecciona persona y productos';
  } else if (!hasPerson) {
    btnSaveSub.textContent = 'Falta seleccionar tipo de persona';
  } else {
    btnSaveSub.textContent = 'Selecciona al menos un producto';
  }
}

function updateSessionCounter() {
  if (!state.activeIntervention) return;
  const count = state.sessionCounts[state.activeIntervention.pin] || 0;
  sessionCounterEl.textContent = `${count} ${count === 1 ? 'registrado' : 'registrados'}`;
}

function updateSyncStatusUI() {
  const pending = state.offlineQueue.length;
  const invalidCount = state.invalidPinItems.length;
  const online = navigator.onLine;

  syncStatusPill.classList.remove('online', 'offline', 'pending');

  if (invalidCount > 0) {
    syncStatusPill.classList.add('offline');
    syncStatusText.textContent = `⚠️ PIN erróneo (${invalidCount})`;
  } else if (!online) {
    syncStatusPill.classList.add('offline');
    syncStatusText.textContent = pending > 0 ? `Sin red (${pending} pend.)` : 'Sin cobertura';
  } else if (pending > 0) {
    syncStatusPill.classList.add('pending');
    syncStatusText.textContent = `Sincronizando (${pending})...`;
  } else {
    syncStatusPill.classList.add('online');
    syncStatusText.textContent = 'En línea';
  }
}

async function handleSaveDistribution() {
  if (!state.activeIntervention || !state.selectedPerson || state.selectedProducts.size === 0) {
    return;
  }

  const personLabel = PERSON_LABELS[state.selectedPerson];
  const selectedList = Array.from(state.selectedProducts);
  const payload = {
    client_uuid: generateUUID(),
    pin: state.activeIntervention.pin,
    operator_label: state.operatorAlias,
    person_type: state.selectedPerson,
    products: {
      agua: state.selectedProducts.has('agua'),
      barrita: state.selectedProducts.has('barrita'),
      manta: state.selectedProducts.has('manta'),
      toallitas: state.selectedProducts.has('toallitas'),
      manta_sirius: state.selectedProducts.has('manta_sirius'),
    },
    recorded_at: new Date().toISOString(),
  };

  // Instant optimistic reset so operator can tap the next passenger immediately
  const pin = state.activeIntervention.pin;
  state.sessionCounts[pin] = (state.sessionCounts[pin] || 0) + 1;
  saveJson(STORAGE_SESSION_COUNTS, state.sessionCounts);
  updateSessionCounter();

  resetDistributionSelections();
  vibrate(35);

  distScreenEl.classList.remove('just-saved');
  void distScreenEl.offsetWidth;
  distScreenEl.classList.add('just-saved');
  window.scrollTo({ top: 0, behavior: 'smooth' });

  const shortSummary = `${personLabel} · ${selectedList.map((id) => PRODUCT_LABELS[id]).join(', ')}`;

  if (!navigator.onLine) {
    enqueueOffline(payload);
    showToast(`Guardado local (sin red): ${shortSummary}`, 'warning', 2000);
    return;
  }

  showToast(`✓ Guardado: ${shortSummary}`, 'success', 1700);

  try {
    const res = await callRpc('record_distributions_batch', { p_items: [payload] }, 4500);
    const failedItem = (res.failed || [])[0];
    if (failedItem) {
      if (failedItem.status === 404) {
        addInvalidPinItems([payload]);
        openInvalidPinModal(payload.pin);
        return;
      }
      if (failedItem.status === 409) {
        showToast(failedItem.error || 'La intervención ha sido cerrada por el gestor', 'warning', 3200);
        return;
      }
      enqueueOffline(payload);
    }
  } catch {
    enqueueOffline(payload);
    showToast('Sin cobertura: guardado en cola local', 'warning', 2200);
  }
}

function enqueueOffline(item) {
  state.offlineQueue.push({ ...item, allow_closed_sync: true });
  saveJson(STORAGE_OFFLINE_QUEUE, state.offlineQueue);
  updateSyncStatusUI();
}

function addInvalidPinItems(items) {
  const existingUuids = new Set(state.invalidPinItems.map((i) => i.client_uuid));
  for (const it of items) {
    if (!existingUuids.has(it.client_uuid)) {
      state.invalidPinItems.push(it);
      existingUuids.add(it.client_uuid);
    }
  }
  saveJson(STORAGE_INVALID_PIN_ITEMS, state.invalidPinItems);
  updateSyncStatusUI();
}

function summarizeItems(items) {
  const s = {
    total: items.length,
    hombre: 0,
    mujer: 0,
    nino: 0,
    nina: 0,
    agua: 0,
    barrita: 0,
    manta: 0,
    toallitas: 0,
    manta_sirius: 0,
  };
  for (const it of items) {
    if (s[it.person_type] !== undefined) s[it.person_type]++;
    const pr = it.products || {};
    if (pr.agua) s.agua++;
    if (pr.barrita) s.barrita++;
    if (pr.manta) s.manta++;
    if (pr.toallitas) s.toallitas++;
    if (pr.manta_sirius) s.manta_sirius++;
  }
  return s;
}

function openInvalidPinModal(targetPin = null) {
  const items = targetPin
    ? state.invalidPinItems.filter((i) => i.pin === targetPin)
    : state.invalidPinItems;

  const wrongPin = targetPin || items[0]?.pin || state.activeIntervention?.pin || '----';
  const s = summarizeItems(items);

  invalidPinBadge.textContent = `PIN introducido: ${wrongPin}`;

  const rowsHtml = items.length === 0
    ? '<p class="section-hint">No había entregas registradas con este PIN.</p>'
    : `
      <table class="log-table">
        <thead>
          <tr>
            <th>Hora</th>
            <th>Persona</th>
            <th>Productos entregados</th>
          </tr>
        </thead>
        <tbody>
          ${items.map((it) => {
            const pr = it.products || {};
            const prods = [];
            if (pr.agua) prods.push('Agua');
            if (pr.barrita) prods.push('Barrita');
            if (pr.manta) prods.push('Manta');
            if (pr.toallitas) prods.push('Toallitas');
            if (pr.manta_sirius) prods.push('Manta térmica');
            return `
              <tr>
                <td>${formatTime(it.recorded_at)}</td>
                <td><strong>${escapeHtml(PERSON_LABELS[it.person_type] || it.person_type)}</strong></td>
                <td>${escapeHtml(prods.join(', '))}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;

  invalidPinBody.innerHTML = `
    <div class="inline-error" style="text-align:left;">
      El <strong>PIN ${escapeHtml(wrongPin)}</strong> que introdujiste sin cobertura no corresponde a ninguna intervención activa.
      <strong>Contacte con un gestor</strong> para verificar el PIN correcto. Tus registros están a salvo en el dispositivo.
    </div>

    <div class="stats-strip">
      <div class="stat-box highlight"><span class="stat-val">${s.total}</span><span class="stat-lbl">Personas atendidas</span></div>
      <div class="stat-box"><span class="stat-val">${s.hombre}</span><span class="stat-lbl">Hombres</span></div>
      <div class="stat-box"><span class="stat-val">${s.mujer}</span><span class="stat-lbl">Mujeres</span></div>
      <div class="stat-box"><span class="stat-val">${s.nino}</span><span class="stat-lbl">Niños</span></div>
      <div class="stat-box"><span class="stat-val">${s.nina}</span><span class="stat-lbl">Niñas</span></div>
    </div>

    <div class="mini-chips">
      <span class="mini-chip">💧 Agua: <strong>${s.agua}</strong></span>
      <span class="mini-chip">⚡ Barrita: <strong>${s.barrita}</strong></span>
      <span class="mini-chip">🧣 Manta: <strong>${s.manta}</strong></span>
      <span class="mini-chip">🧻 Toallitas: <strong>${s.toallitas}</strong></span>
      <span class="mini-chip">✨ Manta térmica: <strong>${s.manta_sirius}</strong></span>
    </div>

    ${items.length > 0 ? `
      <form id="fix-pin-resend-form" class="card" style="padding:14px;display:flex;flex-direction:column;gap:10px;">
        <div class="field">
          <label for="fix-pin-input">¿Ya tienes el PIN correcto del gestor? Introdúcelo para subir estas ${s.total} entregas:</label>
          <input id="fix-pin-input" type="text" inputmode="numeric" maxlength="6" placeholder="PIN correcto de 4 dígitos" required />
        </div>
        <div id="fix-pin-error" class="inline-error hidden"></div>
        <button type="submit" class="btn-primary">Subir entregas con el PIN correcto</button>
      </form>
    ` : ''}

    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button type="button" id="btn-copy-invalid-summary" class="btn-secondary">📋 Copiar resumen</button>
      ${items.length > 0 ? '<button type="button" id="btn-discard-invalid" class="btn-danger-sm">Descartar registros</button>' : ''}
    </div>

    <div>
      <h3 style="margin:0 0 8px;font-size:0.96rem;">Detalle de entregas registradas (${items.length})</h3>
      ${rowsHtml}
    </div>
  `;

  const copyBtn = document.getElementById('btn-copy-invalid-summary');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      const txt = [
        `REPARTO SIN COBERTURA - PIN ERRÓNEO: ${wrongPin}`,
        `Operador: ${state.operatorAlias || 'Sin nombre'}`,
        `Personas atendidas: ${s.total} (Hombres: ${s.hombre}, Mujeres: ${s.mujer}, Niños: ${s.nino}, Niñas: ${s.nina})`,
        `Productos: Agua ${s.agua}, Barrita ${s.barrita}, Manta ${s.manta}, Toallitas ${s.toallitas}, Manta térmica ${s.manta_sirius}`,
      ].join('\n');
      copyText(txt);
    });
  }

  const discardBtn = document.getElementById('btn-discard-invalid');
  if (discardBtn) {
    discardBtn.addEventListener('click', () => {
      if (!window.confirm(`¿Seguro que quieres descartar estas ${items.length} entregas del PIN ${wrongPin}?`)) return;
      const toRemove = new Set(items.map((i) => i.client_uuid));
      state.invalidPinItems = state.invalidPinItems.filter((i) => !toRemove.has(i.client_uuid));
      saveJson(STORAGE_INVALID_PIN_ITEMS, state.invalidPinItems);
      invalidPinModal.classList.add('hidden');
      updateSyncStatusUI();
      showToast('Registros descartados');
    });
  }

  const fixForm = document.getElementById('fix-pin-resend-form');
  if (fixForm) {
    fixForm.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const fixErr = document.getElementById('fix-pin-error');
      fixErr.classList.add('hidden');
      const newPin = document.getElementById('fix-pin-input').value.trim();
      if (newPin.length < 4) {
        fixErr.textContent = 'Introduce un PIN válido de 4 dígitos';
        fixErr.classList.remove('hidden');
        return;
      }

      try {
        const joinRes = await callRpc('operator_join', { p_pin: newPin }, 6000);
        if (!joinRes.ok) {
          fixErr.textContent = joinRes.error || 'Ese PIN tampoco es válido';
          fixErr.classList.remove('hidden');
          return;
        }

        const fixedBatch = items.map((it) => ({ ...it, pin: newPin, allow_closed_sync: true }));
        const batchRes = await callRpc('record_distributions_batch', { p_items: fixedBatch }, 8000);
        const syncedSet = new Set(batchRes.synced || []);

        state.invalidPinItems = state.invalidPinItems.filter((i) => !syncedSet.has(i.client_uuid));
        saveJson(STORAGE_INVALID_PIN_ITEMS, state.invalidPinItems);

        // Actualizar también la intervención activa al PIN correcto
        state.activeIntervention = { ...joinRes.intervention, offline_unverified: false };
        saveJson(STORAGE_ACTIVE_INT, state.activeIntervention);
        distPinBadge.textContent = `PIN ${state.activeIntervention.pin}`;
        distTitle.textContent = state.activeIntervention.title;

        invalidPinModal.classList.add('hidden');
        updateSyncStatusUI();
        showToast(`✓ ${syncedSet.size} entregas subidas al PIN ${newPin}`, 'success', 3500);
      } catch {
        fixErr.textContent = 'Sin conexión para reenviar. Inténtalo de nuevo con cobertura.';
        fixErr.classList.remove('hidden');
      }
    });
  }

  invalidPinModal.classList.remove('hidden');
}

async function syncOfflineQueue(manual = false) {
  updateSyncStatusUI();

  if (manual && state.invalidPinItems.length > 0) {
    openInvalidPinModal();
    return;
  }

  if (state.syncInProgress || !navigator.onLine) {
    if (manual && state.offlineQueue.length === 0) {
      showToast('Sin cobertura en este momento', 'warning', 1800);
    }
    return;
  }

  // 1. Si el operador entró sin cobertura con un PIN sin verificar, comprobarlo al recuperar red
  if (state.activeIntervention?.offline_unverified) {
    try {
      const check = await callRpc('operator_join', { p_pin: state.activeIntervention.pin }, 5000);
      if (check.ok && check.intervention) {
        state.activeIntervention = { ...check.intervention, offline_unverified: false };
        saveJson(STORAGE_ACTIVE_INT, state.activeIntervention);
        distPinBadge.textContent = `PIN ${state.activeIntervention.pin}`;
        distTitle.textContent = state.activeIntervention.title;
      } else if (check.status === 404 && state.offlineQueue.length === 0) {
        state.activeIntervention.offline_unverified = false;
        saveJson(STORAGE_ACTIVE_INT, state.activeIntervention);
        openInvalidPinModal(state.activeIntervention.pin);
      }
    } catch {
      return; // Aún sin conexión real
    }
  }

  if (state.offlineQueue.length === 0) {
    if (manual) {
      showToast('Todo sincronizado con la nube', 'success', 1500);
    }
    return;
  }

  state.syncInProgress = true;
  updateSyncStatusUI();

  try {
    const batch = state.offlineQueue.map((item) => ({ ...item, allow_closed_sync: true }));
    const data = await callRpc('record_distributions_batch', { p_items: batch }, 7000);
    const syncedSet = new Set(data.synced || []);
    const failed404Uuids = new Set(
      (data.failed || []).filter((f) => f.status === 404).map((f) => f.client_uuid)
    );

    const invalidFound = state.offlineQueue.filter((item) => failed404Uuids.has(item.client_uuid));
    state.offlineQueue = state.offlineQueue.filter(
      (item) => !syncedSet.has(item.client_uuid) && !failed404Uuids.has(item.client_uuid)
    );
    saveJson(STORAGE_OFFLINE_QUEUE, state.offlineQueue);

    if (syncedSet.size > 0) {
      showToast(`✓ ${syncedSet.size} registros sincronizados`, 'success', 2200);
    }

    if (invalidFound.length > 0) {
      addInvalidPinItems(invalidFound);
      openInvalidPinModal(invalidFound[0].pin);
    }
  } catch {
    // Keep in queue for next retry
  } finally {
    state.syncInProgress = false;
    updateSyncStatusUI();
  }
}

// ==================== VIEW 3 & 4: GESTOR / ADMIN / SUPERADMIN ====================
const ROLE_LABELS = {
  superadmin: 'SuperAdmin',
  admin: 'Admin',
  gestor: 'Gestor',
};

function applyAdminRoleUI() {
  const user = state.adminUser;
  if (!user) return;

  const isSuper = user.role === 'superadmin';
  const isAdmin = user.role === 'admin';
  const roleLabel = ROLE_LABELS[user.role] || user.role;

  adminPanelTitle.textContent = `Panel de ${roleLabel}`;
  adminPanelSubtitle.textContent = isSuper
    ? `${user.name} · Todas las provincias`
    : `${user.name} · ${user.province}`;

  // Tab de usuarios solo para SuperAdmin y Admin
  tabBtnStaff.classList.toggle('hidden', !isSuper && !isAdmin);
  tabBtnStaff.textContent = isSuper ? '👥 Gestores / Admin' : `👥 Gestores (${user.province})`;

  // Alta de intervención: SuperAdmin elige provincia; Admin/Gestor usan su provincia
  intProvinceWrap.classList.toggle('hidden', !isSuper);
  filterIntProvince.classList.toggle('hidden', !isSuper);
  if (!isSuper) {
    filterIntProvince.value = '';
    createIntHint.textContent = `Provincia asignada: ${user.province}. Indica el lugar y se generará el PIN.`;
  } else {
    createIntHint.textContent = 'Indica el lugar y la provincia de Andalucía para generar el PIN.';
  }

  // Alta de staff: configuración según rol
  if (isSuper) {
    staffCreateTitle.textContent = 'Dar de alta Gestor, Admin o SuperAdmin';
    staffCreateHint.textContent = 'Puedes asignar cualquier perfil y provincia. Deja el PIN vacío para generarlo automáticamente.';
    staffRoleSelect.disabled = false;
    staffProvinceSelect.disabled = false;
    updateStaffProvinceVisibility();
  } else if (isAdmin) {
    staffCreateTitle.textContent = `Dar de alta Gestor en ${user.province}`;
    staffCreateHint.textContent = `Como Admin de ${user.province}, puedes crear y ver gestores de tu provincia.`;
    staffRoleSelect.value = 'gestor';
    staffRoleSelect.disabled = true;
    staffProvinceWrap.classList.remove('hidden');
    staffProvinceSelect.value = user.province;
    staffProvinceSelect.disabled = true;
  }

  updateBiometricUI();
  switchAdminTab('interventions');
}

function updateStaffProvinceVisibility() {
  if (!state.adminUser || state.adminUser.role !== 'superadmin') return;
  const isTargetSuper = staffRoleSelect.value === 'superadmin';
  staffProvinceWrap.classList.toggle('hidden', isTargetSuper);
}

function switchAdminTab(tabName) {
  if (tabName === 'staff' && state.adminUser?.role === 'gestor') {
    tabName = 'interventions';
  }
  state.activeAdminTab = tabName;
  adminTabButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  Object.entries(adminTabPanels).forEach(([key, panel]) => {
    panel.classList.toggle('hidden', key !== tabName);
  });

  if (tabName === 'staff') {
    state.revealedStaffPins.clear();
    loadStaffList();
  } else if (tabName === 'interventions') {
    loadAdminInterventions();
  } else if (tabName === 'pin') {
    changePinError.classList.add('hidden');
  }
}

// ==================== BIOMETRIC AUTH (WEBAUTHN: FACE ID / TOUCH ID / HUELLA) ====================
function bytesToBase64(bytes) {
  let bin = '';
  for (const b of new Uint8Array(bytes)) bin += String.fromCharCode(b);
  return btoa(bin);
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function detectBiometricSupport() {
  try {
    if (window.PublicKeyCredential && typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
      biometricAvailable = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }
  } catch {
    biometricAvailable = false;
  }
  updateBiometricUI();
}

function getSavedBiometric() {
  return loadJson(STORAGE_BIOMETRIC_CRED, null);
}

function updateBiometricUI() {
  const saved = getSavedBiometric();

  // Botón en pantalla de login de Gestor
  if (biometricAvailable && saved && saved.credIdB64 && saved.pin) {
    btnBiometricLogin.textContent = `🔐 Entrar con Huella / Face ID (${saved.userName || 'Gestor'})`;
    btnBiometricLogin.classList.remove('hidden');
  } else {
    btnBiometricLogin.classList.add('hidden');
  }

  // Banner de activación rápida y tarjeta de ajustes dentro del panel
  if (!biometricAvailable || !state.adminUser) {
    biometricPromptBanner.classList.add('hidden');
    biometricSettingsCard.classList.add('hidden');
    return;
  }

  biometricSettingsCard.classList.remove('hidden');
  const isEnabledForCurrent = Boolean(saved && saved.userId === state.adminUser.id);

  if (isEnabledForCurrent) {
    biometricPromptBanner.classList.add('hidden');
    biometricStatusHint.textContent = `Activo en este dispositivo para ${state.adminUser.name}.`;
    btnEnableBiometricTab.textContent = 'Actualizar Huella / Face ID';
    btnDisableBiometricTab.classList.remove('hidden');
  } else {
    const dismissed = localStorage.getItem(STORAGE_BIOMETRIC_DISMISSED) === String(state.adminUser.id);
    biometricPromptBanner.classList.toggle('hidden', dismissed);
    biometricStatusHint.textContent = 'Actívalo para entrar con tu huella o Face ID sin teclear el PIN cada vez.';
    btnEnableBiometricTab.textContent = 'Activar Huella / Face ID en este dispositivo';
    btnDisableBiometricTab.classList.toggle('hidden', !saved);
  }
}

async function enableBiometricForCurrentUser() {
  if (!biometricAvailable || !state.adminUser || !state.adminPin) {
    showToast('Este dispositivo o navegador no soporta acceso biométrico', 'warning');
    return;
  }

  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userIdBytes = new TextEncoder().encode(`renfe-cre-staff-${state.adminUser.id}`);

    const cred = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: 'Renfe - CRE',
          id: window.location.hostname,
        },
        user: {
          id: userIdBytes,
          name: `${state.adminUser.name} (${state.adminUser.role})`,
          displayName: state.adminUser.name,
        },
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' },
          { alg: -257, type: 'public-key' },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
        attestation: 'none',
      },
    });

    if (!cred) return;

    saveJson(STORAGE_BIOMETRIC_CRED, {
      credIdB64: bytesToBase64(cred.rawId),
      userId: state.adminUser.id,
      userName: state.adminUser.name,
      role: state.adminUser.role,
      pin: state.adminPin,
    });
    localStorage.removeItem(STORAGE_BIOMETRIC_DISMISSED);
    updateBiometricUI();
    showToast('✓ Huella / Face ID activado en este dispositivo', 'success', 3000);
  } catch (err) {
    if (err && err.name === 'NotAllowedError') {
      showToast('Activación cancelada', 'default', 1800);
    } else {
      showToast('No se pudo activar la biometría en este dispositivo', 'error', 2800);
    }
  }
}

function disableBiometricOnDevice() {
  localStorage.removeItem(STORAGE_BIOMETRIC_CRED);
  updateBiometricUI();
  showToast('Acceso biométrico desactivado en este dispositivo');
}

async function loginWithBiometric() {
  const saved = getSavedBiometric();
  if (!saved || !saved.credIdB64 || !saved.pin) return;

  adminLoginError.classList.add('hidden');
  btnBiometricLogin.disabled = true;

  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: window.location.hostname,
        allowCredentials: [
          {
            id: base64ToBytes(saved.credIdB64),
            type: 'public-key',
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });

    if (!assertion) return;

    const data = await callRpc('admin_login', { p_admin_pin: saved.pin }, 6000);
    if (!data.ok || !data.user) {
      localStorage.removeItem(STORAGE_BIOMETRIC_CRED);
      updateBiometricUI();
      adminLoginError.textContent = 'Tu PIN ha cambiado. Introdúcelo con el teclado para volver a activar la biometría.';
      adminLoginError.classList.remove('hidden');
      return;
    }

    state.adminPin = saved.pin;
    state.adminUser = data.user;
    sessionStorage.setItem(STORAGE_ADMIN_PIN, saved.pin);
    state.adminPinEntry = '';
    renderAdminPinBoxes();
    showView('adminDashboard');
    applyAdminRoleUI();
    showToast(`Bienvenido, ${data.user.name} (${ROLE_LABELS[data.user.role]})`, 'success', 2200);
  } catch (err) {
    if (err && err.name !== 'NotAllowedError') {
      adminLoginError.textContent = 'No se pudo verificar la huella / Face ID. Usa tu PIN de 6 dígitos.';
      adminLoginError.classList.remove('hidden');
    }
  } finally {
    btnBiometricLogin.disabled = false;
  }
}

function syncSavedBiometricPinIfSelf(newPin) {
  const saved = getSavedBiometric();
  if (saved && state.adminUser && saved.userId === state.adminUser.id) {
    saved.pin = newPin;
    saveJson(STORAGE_BIOMETRIC_CRED, saved);
  }
}

function renderAdminPinBoxes() {
  adminPinBoxes.forEach((box, idx) => {
    const hasChar = idx < state.adminPinEntry.length;
    box.textContent = hasChar ? '•' : '';
    box.classList.toggle('filled', hasChar);
    box.classList.toggle('active-slot', idx === state.adminPinEntry.length);
  });
  btnAdminLoginSubmit.disabled = state.adminPinEntry.length < 6;
}

function handleAdminKeypadPress(key) {
  adminLoginError.classList.add('hidden');
  vibrate(15);

  if (key === 'clear') {
    state.adminPinEntry = '';
  } else if (key === 'back') {
    state.adminPinEntry = state.adminPinEntry.slice(0, -1);
  } else if (/^\d$/.test(key) && state.adminPinEntry.length < 6) {
    state.adminPinEntry += key;
  }

  renderAdminPinBoxes();
}

async function openAdminArea() {
  if (state.adminPin) {
    try {
      const data = await callRpc('admin_login', { p_admin_pin: state.adminPin }, 5000);
      if (data.ok && data.user) {
        state.adminUser = data.user;
        showView('adminDashboard');
        applyAdminRoleUI();
        return;
      }
    } catch {
      // fall through to login
    }
    state.adminPin = '';
    state.adminUser = null;
    sessionStorage.removeItem(STORAGE_ADMIN_PIN);
  }
  adminLoginError.classList.add('hidden');
  state.adminPinEntry = '';
  renderAdminPinBoxes();
  updateBiometricUI();
  showView('adminLogin');
}

async function handleAdminLogin() {
  if (state.adminPinEntry.length < 6) return;
  adminLoginError.classList.add('hidden');
  const pin = state.adminPinEntry;

  btnAdminLoginSubmit.disabled = true;
  btnAdminLoginSubmit.textContent = 'Comprobando PIN...';

  try {
    const data = await callRpc('admin_login', { p_admin_pin: pin }, 6000);
    if (!data.ok || !data.user) {
      adminLoginError.textContent = data.error || 'PIN incorrecto';
      adminLoginError.classList.remove('hidden');
      state.adminPinEntry = '';
      renderAdminPinBoxes();
      vibrate(80);
      return;
    }

    state.adminPin = pin;
    state.adminUser = data.user;
    sessionStorage.setItem(STORAGE_ADMIN_PIN, pin);
    state.adminPinEntry = '';
    renderAdminPinBoxes();
    showView('adminDashboard');
    applyAdminRoleUI();
    showToast(`Bienvenido, ${data.user.name} (${ROLE_LABELS[data.user.role]})`, 'success', 2200);
  } catch {
    adminLoginError.textContent = 'Error de conexión con Supabase';
    adminLoginError.classList.remove('hidden');
  } finally {
    btnAdminLoginSubmit.textContent = 'Entrar al panel';
    renderAdminPinBoxes();
  }
}

async function loadStaffList() {
  if (!state.adminPin || !state.adminUser || state.adminUser.role === 'gestor') return;
  try {
    const data = await callRpc('admin_list_staff', { p_admin_pin: state.adminPin }, 6000);
    if (!data.ok) return;
    state.staffList = data.staff || [];
    renderStaffList();
  } catch {
    showToast('No se pudo cargar la lista de usuarios', 'error');
  }
}

function renderStaffList() {
  staffCountHint.textContent = `${state.staffList.length} ${state.staffList.length === 1 ? 'usuario' : 'usuarios'}`;
  if (state.staffList.length === 0) {
    staffListEl.innerHTML = '<div class="empty-state">No hay usuarios dados de alta todavía.</div>';
    return;
  }

  staffListEl.innerHTML = state.staffList.map((u) => {
    const isSelf = state.adminUser && u.id === state.adminUser.id;
    const roleLabel = ROLE_LABELS[u.role] || u.role;
    const canDelete = !isSelf && (
      state.adminUser?.role === 'superadmin' ||
      (state.adminUser?.role === 'admin' && u.role === 'gestor' && u.province === state.adminUser.province)
    );
    const canChangePin = isSelf || canDelete;

    const canViewPin = !u.pin_masked;
    const isRevealed = canViewPin && state.revealedStaffPins.has(u.id);
    const displayedPin = isRevealed ? u.pin : '******';
    const pendingFirstLogin = !isSelf && canViewPin && u.has_logged_in === false;

    return `
      <article class="staff-card">
        <div class="staff-info">
          <div class="staff-name-row">
            <span class="staff-name">${escapeHtml(u.name)}${isSelf ? ' (Tú)' : ''}</span>
            <span class="role-badge role-${escapeHtml(u.role)}">${escapeHtml(roleLabel)}</span>
            ${pendingFirstLogin ? '<span class="section-hint">· Pendiente 1er acceso</span>' : ''}
          </div>
          <span class="staff-province">📍 ${escapeHtml(u.role === 'superadmin' ? 'Todas las provincias' : u.province)}</span>
        </div>
        <div class="staff-pin-actions">
          <span class="staff-pin-pill" title="${canViewPin ? (isRevealed ? 'PIN visible' : 'Pulsa Ver PIN para mostrarlo') : 'PIN oculto por seguridad'}">PIN ${escapeHtml(displayedPin)}</span>
          ${canViewPin ? `<button type="button" class="btn-secondary" data-staff-action="toggle-pin" data-id="${u.id}">${isRevealed ? '🙈 Ocultar' : '👁️ Ver PIN'}</button>` : ''}
          ${canViewPin ? `<button type="button" class="btn-secondary" data-staff-action="copy" data-pin="${escapeHtml(u.pin)}">Copiar</button>` : ''}
          ${canChangePin ? `<button type="button" class="btn-secondary" data-staff-action="change-pin" data-id="${u.id}">🔑 Cambiar PIN</button>` : ''}
          ${canDelete ? `<button type="button" class="btn-danger-sm" data-staff-action="delete" data-id="${u.id}" data-name="${escapeHtml(u.name)}">Eliminar</button>` : ''}
        </div>
      </article>
    `;
  }).join('');
}

async function handleCreateStaff(e) {
  e.preventDefault();
  createStaffError.classList.add('hidden');

  const name = staffNameInput.value.trim();
  const role = state.adminUser?.role === 'admin' ? 'gestor' : staffRoleSelect.value;
  const province = state.adminUser?.role === 'admin'
    ? state.adminUser.province
    : (role === 'superadmin' ? 'Todas' : staffProvinceSelect.value);
  const customPin = staffPinInput.value.trim();

  if (!name) {
    createStaffError.textContent = 'Escribe el nombre del usuario';
    createStaffError.classList.remove('hidden');
    return;
  }
  if (customPin !== '' && !/^\d{6}$/.test(customPin)) {
    createStaffError.textContent = 'El PIN debe tener exactamente 6 dígitos numéricos (o déjalo vacío)';
    createStaffError.classList.remove('hidden');
    return;
  }

  try {
    const data = await callRpc('admin_create_staff', {
      p_admin_pin: state.adminPin,
      p_name: name,
      p_role: role,
      p_province: province,
      p_custom_pin: customPin,
    }, 6000);

    if (!data.ok) {
      createStaffError.textContent = data.error || 'No se pudo dar de alta el usuario';
      createStaffError.classList.remove('hidden');
      return;
    }

    createStaffForm.reset();
    if (state.adminUser?.role === 'admin') {
      staffRoleSelect.value = 'gestor';
      staffProvinceSelect.value = state.adminUser.province;
    } else {
      updateStaffProvinceVisibility();
    }
    showToast(`✓ Alta realizada · PIN ${data.staff.pin}`, 'success', 3200);
    await loadStaffList();
  } catch {
    createStaffError.textContent = 'Error de conexión con la nube';
    createStaffError.classList.remove('hidden');
  }
}

function openStaffPinModal(staffUser) {
  activePinTargetStaff = staffUser;
  staffPinModalError.classList.add('hidden');
  staffPinModalRole.textContent = `${ROLE_LABELS[staffUser.role] || staffUser.role} · ${staffUser.role === 'superadmin' ? 'Todas' : staffUser.province}`;
  staffPinModalTitle.textContent = `Cambiar PIN de ${staffUser.name}`;
  staffNewPinInput.value = '';
  staffPinModal.classList.remove('hidden');
  setTimeout(() => staffNewPinInput.focus(), 60);
}

async function handleStaffPinModalSubmit(e) {
  e.preventDefault();
  if (!activePinTargetStaff) return;

  staffPinModalError.classList.add('hidden');
  const newPin = staffNewPinInput.value.trim();
  if (newPin !== '' && !/^\d{6}$/.test(newPin)) {
    staffPinModalError.textContent = 'El PIN debe tener exactamente 6 dígitos numéricos (o déjalo vacío para generar uno automático)';
    staffPinModalError.classList.remove('hidden');
    return;
  }

  btnSaveStaffPin.disabled = true;
  try {
    const data = await callRpc('admin_update_staff_pin', {
      p_admin_pin: state.adminPin,
      p_staff_id: activePinTargetStaff.id,
      p_new_pin: newPin,
    }, 6000);

    if (!data.ok) {
      staffPinModalError.textContent = data.error || 'No se pudo cambiar el PIN';
      staffPinModalError.classList.remove('hidden');
      return;
    }

    if (data.is_self) {
      state.adminPin = data.new_pin;
      sessionStorage.setItem(STORAGE_ADMIN_PIN, state.adminPin);
      syncSavedBiometricPinIfSelf(state.adminPin);
    }

    const targetName = activePinTargetStaff.name;
    staffPinModal.classList.add('hidden');
    activePinTargetStaff = null;
    showToast(`✓ Nuevo PIN de ${targetName}: ${data.new_pin}`, 'success', 3500);
    await loadStaffList();
  } catch {
    staffPinModalError.textContent = 'Error de conexión con la nube';
    staffPinModalError.classList.remove('hidden');
  } finally {
    btnSaveStaffPin.disabled = false;
  }
}

async function handleDeleteStaff(id, name) {
  if (!window.confirm(`¿Eliminar el acceso de "${name}"?`)) return;
  try {
    const data = await callRpc('admin_delete_staff', {
      p_admin_pin: state.adminPin,
      p_staff_id: id,
    }, 6000);
    if (!data.ok) {
      showToast(data.error || 'No se pudo eliminar', 'error');
      return;
    }
    showToast(`Usuario "${name}" eliminado`, 'success');
    await loadStaffList();
  } catch {
    showToast('Error de conexión', 'error');
  }
}

async function handleChangeOwnPin(e) {
  e.preventDefault();
  changePinError.classList.add('hidden');

  const currentPin = cpCurrentInput.value.trim();
  const newPin = cpNewInput.value.trim();
  const confirmPin = cpConfirmInput.value.trim();

  if (newPin !== confirmPin) {
    changePinError.textContent = 'El nuevo PIN y la confirmación no coinciden';
    changePinError.classList.remove('hidden');
    return;
  }
  if (!/^\d{6}$/.test(newPin)) {
    changePinError.textContent = 'El nuevo PIN debe tener exactamente 6 dígitos numéricos';
    changePinError.classList.remove('hidden');
    return;
  }

  try {
    const data = await callRpc('admin_change_own_pin', {
      p_current_pin: currentPin,
      p_new_pin: newPin,
    }, 6000);

    if (!data.ok) {
      changePinError.textContent = data.error || 'No se pudo cambiar el PIN';
      changePinError.classList.remove('hidden');
      return;
    }

    state.adminPin = data.new_pin;
    sessionStorage.setItem(STORAGE_ADMIN_PIN, state.adminPin);
    syncSavedBiometricPinIfSelf(state.adminPin);
    changePinForm.reset();
    showToast('✓ PIN actualizado correctamente', 'success', 2800);
  } catch {
    changePinError.textContent = 'Error de conexión con la nube';
    changePinError.classList.remove('hidden');
  }
}

async function loadAdminInterventions(silent = false) {
  if (!state.adminPin) return;
  try {
    const data = await callRpc('admin_list_interventions', { p_admin_pin: state.adminPin }, 6000);
    if (!data.ok) {
      if (data.status === 401) {
        state.adminPin = '';
        sessionStorage.removeItem(STORAGE_ADMIN_PIN);
        showView('adminLogin');
      }
      return;
    }

    state.adminInterventions = data.interventions || [];
    renderInterventionsList();
    adminLastSyncEl.textContent = `Actualizado ${formatTime(new Date().toISOString())}`;
  } catch {
    if (!silent) {
      showToast('No se pudieron actualizar las intervenciones', 'error');
    }
  }
}

function renderInterventionsList() {
  const filterProv = filterIntProvince.value;
  const provFiltered = filterProv
    ? state.adminInterventions.filter((i) => i.province === filterProv)
    : state.adminInterventions;

  const closedCount = provFiltered.filter((i) => i.status === 'closed').length;
  toggleShowClosedLabel.textContent = closedCount > 0
    ? `Mostrar cerradas (${closedCount})`
    : 'Mostrar cerradas';

  const showClosed = toggleShowClosed.checked;
  const list = showClosed
    ? provFiltered
    : provFiltered.filter((i) => i.status !== 'closed');

  if (list.length === 0) {
    const closedHint = (!showClosed && closedCount > 0)
      ? `<p>Hay ${closedCount} ${closedCount === 1 ? 'intervención cerrada' : 'intervenciones cerradas'}. Activa el interruptor <strong>Mostrar cerradas</strong> para verlas.</p>`
      : '<p>Da de alta una intervención arriba para obtener un PIN para los operadores.</p>';

    interventionsListEl.innerHTML = `
      <div class="empty-state">
        <strong>No hay intervenciones activas${filterProv ? ` en ${escapeHtml(filterProv)}` : ''}.</strong>
        ${closedHint}
      </div>
    `;
    return;
  }

  interventionsListEl.innerHTML = list.map((intv) => {
    const s = intv.stats;
    const isClosed = intv.status === 'closed';
    const metaParts = [];
    if (intv.province) metaParts.push(`🏛️ ${escapeHtml(intv.province)}`);
    if (intv.train_number) metaParts.push(`🚆 ${escapeHtml(intv.train_number)}`);
    if (intv.location && intv.location !== intv.title) metaParts.push(`📍 ${escapeHtml(intv.location)}`);
    metaParts.push(`🕒 ${formatDateTime(intv.created_at)}`);

    return `
      <article class="int-card ${isClosed ? 'closed' : ''}" data-int-id="${intv.id}">
        <div class="int-card-top">
          <div class="int-title-group">
            <h3>${escapeHtml(intv.title)}</h3>
            <div class="int-meta">${metaParts.map((m) => `<span>${m}</span>`).join('')}</div>
          </div>
          <div class="int-pin-block">
            <span class="int-pin-big" title="PIN para operadores">PIN ${escapeHtml(intv.pin)}</span>
            <span class="status-badge ${isClosed ? 'closed' : 'active'}">
              ${isClosed ? 'Cerrada' : 'Activa'}
            </span>
          </div>
        </div>

        <div class="stats-strip">
          <div class="stat-box highlight">
            <span class="stat-val">${s.total_personas}</span>
            <span class="stat-lbl">Personas atendidas</span>
          </div>
          <div class="stat-box">
            <span class="stat-val">${s.personas.hombre}</span>
            <span class="stat-lbl">Hombres</span>
          </div>
          <div class="stat-box">
            <span class="stat-val">${s.personas.mujer}</span>
            <span class="stat-lbl">Mujeres</span>
          </div>
          <div class="stat-box">
            <span class="stat-val">${s.personas.nino}</span>
            <span class="stat-lbl">Niños</span>
          </div>
          <div class="stat-box">
            <span class="stat-val">${s.personas.nina}</span>
            <span class="stat-lbl">Niñas</span>
          </div>
        </div>

        <div class="mini-chips">
          <span class="mini-chip">💧 Agua: <strong>${s.productos.agua}</strong></span>
          <span class="mini-chip">⚡ Barrita: <strong>${s.productos.barrita}</strong></span>
          <span class="mini-chip">🧣 Manta: <strong>${s.productos.manta}</strong></span>
          <span class="mini-chip">🧻 Toallitas: <strong>${s.productos.toallitas}</strong></span>
          <span class="mini-chip">✨ Manta térmica: <strong>${s.productos.manta_sirius}</strong></span>
        </div>

        <div class="int-actions">
          <button type="button" class="btn-secondary" data-action="detail" data-id="${intv.id}">
            Ver detalle en vivo
          </button>
          <button type="button" class="btn-secondary" data-action="copy" data-pin="${escapeHtml(intv.pin)}">
            Copiar PIN
          </button>
          ${(state.adminUser?.role === 'admin' || state.adminUser?.role === 'superadmin') ? `
            <button type="button" class="btn-secondary" data-action="edit" data-id="${intv.id}">
              ✏️ Editar
            </button>
          ` : ''}
          ${isClosed ? `
            <button type="button" class="btn-secondary" data-action="edit-stats" data-id="${intv.id}">
              📊 Editar totales
            </button>
            <button type="button" class="btn-secondary" data-action="official-form" data-id="${intv.id}">
              📋 Formulario oficial ↗
            </button>
          ` : ''}
          <button type="button" class="btn-secondary" data-action="toggle-status" data-id="${intv.id}" data-next="${isClosed ? 'active' : 'closed'}">
            ${isClosed ? 'Reabrir intervención' : 'Cerrar intervención'}
          </button>
          ${state.adminUser?.role === 'superadmin' ? `
            <button type="button" class="btn-secondary" data-action="delete-int" data-id="${intv.id}" style="color:var(--danger);border-color:#FECACA;">
              🗑️ Eliminar
            </button>
          ` : ''}
        </div>
      </article>
    `;
  }).join('');
}

async function handleCreateIntervention(e) {
  e.preventDefault();
  createIntError.classList.add('hidden');

  const location = document.getElementById('int-location').value.trim();
  const province = state.adminUser?.role === 'superadmin'
    ? intProvinceSelect.value
    : (state.adminUser?.province || '');

  if (!location) {
    createIntError.textContent = 'Escribe el lugar de la intervención';
    createIntError.classList.remove('hidden');
    return;
  }

  try {
    const data = await callRpc('admin_create_intervention', {
      p_admin_pin: state.adminPin,
      p_title: location,
      p_train_number: '',
      p_location: location,
      p_notes: '',
      p_province: province,
    }, 6000);

    if (!data.ok) {
      createIntError.textContent = data.error || 'Error al crear intervención';
      createIntError.classList.remove('hidden');
      return;
    }

    createIntForm.reset();
    revealTitle.textContent = data.intervention.title;
    revealPin.textContent = data.intervention.pin;
    newPinBanner.classList.remove('hidden');
    showToast(`Intervención creada · PIN ${data.intervention.pin}`, 'success', 3000);
    await loadAdminInterventions();
  } catch {
    createIntError.textContent = 'Error de conexión con la nube';
    createIntError.classList.remove('hidden');
  }
}

function stopDetailPolling() {
  if (detailPollTimer) {
    clearInterval(detailPollTimer);
    detailPollTimer = null;
  }
  activeDetailId = null;
}

function closeInterventionDetail() {
  stopDetailPolling();
  detailModal.classList.add('hidden');
}

async function openInterventionDetail(id) {
  stopDetailPolling();
  activeDetailId = id;
  detailModalBody.innerHTML = '<p>Cargando datos en vivo...</p>';
  detailModal.classList.remove('hidden');

  await refreshInterventionDetail(id, false);

  detailPollTimer = setInterval(() => {
    if (activeDetailId === id && !detailModal.classList.contains('hidden')) {
      refreshInterventionDetail(id, true);
    } else {
      stopDetailPolling();
    }
  }, 3000);
}

async function refreshInterventionDetail(id, silent = false) {
  try {
    const data = await callRpc('admin_get_intervention_detail', {
      p_admin_pin: state.adminPin,
      p_id: id,
    }, 6000);

    // Si el usuario ya cerró el modal o abrió otra intervención, ignorar respuesta tardía
    if (activeDetailId !== id) return;

    if (!data.ok) {
      if (!silent) {
        detailModalBody.innerHTML = `<p class="inline-error">${escapeHtml(data.error || 'Error al cargar')}</p>`;
      }
      return;
    }

    const intv = data.intervention;
    const dists = data.distributions || [];
    const s = intv.stats;
    const prevScroll = detailModalBody.scrollTop;

    detailPinBadge.textContent = `PIN ${intv.pin} · 🟢 En vivo (${formatTime(new Date().toISOString())})`;
    detailModalTitle.textContent = intv.title;

    const rowsHtml = dists.length === 0
      ? '<p class="section-hint">Aún no se han registrado entregas en esta intervención.</p>'
      : `
        <table class="log-table">
          <thead>
            <tr>
              <th>Hora</th>
              <th>Persona</th>
              <th>Productos</th>
              <th>Operador</th>
            </tr>
          </thead>
          <tbody>
            ${dists.map((d) => {
              const items = [];
              if (d.agua) items.push('Agua');
              if (d.barrita) items.push('Barrita');
              if (d.manta) items.push('Manta');
              if (d.toallitas) items.push('Toallitas');
              if (d.manta_sirius) items.push('Manta térmica');
              return `
                <tr>
                  <td>${formatTime(d.recorded_at)}</td>
                  <td><strong>${escapeHtml(PERSON_LABELS[d.person_type] || d.person_type)}</strong></td>
                  <td>${escapeHtml(items.join(', '))}</td>
                  <td>${escapeHtml(d.operator_label || '—')}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      `;

    detailModalBody.innerHTML = `
      <div class="int-meta">
        ${intv.province ? `<span>🏛️ ${escapeHtml(intv.province)}</span>` : ''}
        ${intv.train_number ? `<span>🚆 ${escapeHtml(intv.train_number)}</span>` : ''}
        ${intv.location && intv.location !== intv.title ? `<span>📍 ${escapeHtml(intv.location)}</span>` : ''}
        <span>🕒 Alta: ${formatDateTime(intv.created_at)}</span>
        ${intv.closed_at ? `<span>🔒 Cierre: ${formatDateTime(intv.closed_at)}</span>` : ''}
      </div>
      ${intv.notes ? `<p style="margin:0;color:var(--text-muted);font-size:0.9rem;">📝 ${escapeHtml(intv.notes)}</p>` : ''}

      <div class="stats-strip">
        <div class="stat-box highlight"><span class="stat-val">${s.total_personas}</span><span class="stat-lbl">Total personas</span></div>
        <div class="stat-box"><span class="stat-val">${s.personas.hombre}</span><span class="stat-lbl">Hombres</span></div>
        <div class="stat-box"><span class="stat-val">${s.personas.mujer}</span><span class="stat-lbl">Mujeres</span></div>
        <div class="stat-box"><span class="stat-val">${s.personas.nino}</span><span class="stat-lbl">Niños</span></div>
        <div class="stat-box"><span class="stat-val">${s.personas.nina}</span><span class="stat-lbl">Niñas</span></div>
      </div>

      <div class="mini-chips">
        <span class="mini-chip">💧 Agua: <strong>${s.productos.agua}</strong></span>
        <span class="mini-chip">⚡ Barrita energética: <strong>${s.productos.barrita}</strong></span>
        <span class="mini-chip">🧣 Manta: <strong>${s.productos.manta}</strong></span>
        <span class="mini-chip">🧻 Toallitas refrescantes: <strong>${s.productos.toallitas}</strong></span>
        <span class="mini-chip">✨ Manta térmica: <strong>${s.productos.manta_sirius}</strong></span>
      </div>

      <div>
        <h3 style="margin:0 0 8px;font-size:0.98rem;">Últimos registros (${dists.length})</h3>
        ${rowsHtml}
      </div>
    `;

    if (silent) {
      detailModalBody.scrollTop = prevScroll;
    }
  } catch {
    if (!silent) {
      detailModalBody.innerHTML = '<p class="inline-error">Error de conexión al cargar el detalle</p>';
    }
  }
}

function openEditInterventionModal(intv) {
  activeEditIntervention = intv;
  editIntError.classList.add('hidden');
  editIntModalBadge.textContent = `PIN ${intv.pin}`;
  editIntLocationInput.value = intv.location || intv.title || '';

  const isSuper = state.adminUser?.role === 'superadmin';
  editIntProvinceWrap.classList.toggle('hidden', !isSuper);
  if (isSuper && intv.province) {
    editIntProvinceSelect.value = intv.province;
  }

  editIntModal.classList.remove('hidden');
  setTimeout(() => editIntLocationInput.focus(), 60);
}

async function handleEditInterventionSubmit(e) {
  e.preventDefault();
  if (!activeEditIntervention) return;

  editIntError.classList.add('hidden');
  const location = editIntLocationInput.value.trim();
  if (!location) {
    editIntError.textContent = 'El lugar de intervención es obligatorio';
    editIntError.classList.remove('hidden');
    return;
  }

  const province = state.adminUser?.role === 'superadmin'
    ? editIntProvinceSelect.value
    : (activeEditIntervention.province || '');

  btnSaveEditInt.disabled = true;
  try {
    const data = await callRpc('admin_update_intervention', {
      p_admin_pin: state.adminPin,
      p_id: activeEditIntervention.id,
      p_location: location,
      p_province: province,
    }, 6000);

    if (!data.ok) {
      editIntError.textContent = data.error || 'No se pudo actualizar la intervención';
      editIntError.classList.remove('hidden');
      return;
    }

    editIntModal.classList.add('hidden');
    activeEditIntervention = null;
    showToast('✓ Intervención actualizada', 'success');
    await loadAdminInterventions();
  } catch {
    editIntError.textContent = 'Error de conexión con la nube';
    editIntError.classList.remove('hidden');
  } finally {
    btnSaveEditInt.disabled = false;
  }
}

function updateEditStatsTotalPreview() {
  const h = Math.max(0, parseInt(document.getElementById('es-hombre').value || '0', 10) || 0);
  const m = Math.max(0, parseInt(document.getElementById('es-mujer').value || '0', 10) || 0);
  const no = Math.max(0, parseInt(document.getElementById('es-nino').value || '0', 10) || 0);
  const na = Math.max(0, parseInt(document.getElementById('es-nina').value || '0', 10) || 0);
  editStatsTotalPreview.textContent = String(h + m + no + na);
}

function openEditStatsModal(intv) {
  activeEditStatsIntervention = intv;
  editStatsError.classList.add('hidden');
  editStatsBadge.textContent = `PIN ${intv.pin} · ${intv.title}`;

  const s = intv.stats || {
    personas: { hombre: 0, mujer: 0, nino: 0, nina: 0 },
    productos: { agua: 0, barrita: 0, manta: 0, toallitas: 0, manta_sirius: 0 },
  };
  document.getElementById('es-hombre').value = s.personas?.hombre ?? 0;
  document.getElementById('es-mujer').value = s.personas?.mujer ?? 0;
  document.getElementById('es-nino').value = s.personas?.nino ?? 0;
  document.getElementById('es-nina').value = s.personas?.nina ?? 0;
  document.getElementById('es-agua').value = s.productos?.agua ?? 0;
  document.getElementById('es-barrita').value = s.productos?.barrita ?? 0;
  document.getElementById('es-manta').value = s.productos?.manta ?? 0;
  document.getElementById('es-toallitas').value = s.productos?.toallitas ?? 0;
  document.getElementById('es-manta-sirius').value = s.productos?.manta_sirius ?? 0;

  updateEditStatsTotalPreview();
  editStatsModal.classList.remove('hidden');
}

async function handleEditStatsSubmit(e) {
  e.preventDefault();
  if (!activeEditStatsIntervention) return;

  editStatsError.classList.add('hidden');
  btnSaveEditStats.disabled = true;

  const num = (id) => Math.max(0, parseInt(document.getElementById(id).value || '0', 10) || 0);
  const payloadStats = {
    personas: {
      hombre: num('es-hombre'),
      mujer: num('es-mujer'),
      nino: num('es-nino'),
      nina: num('es-nina'),
    },
    productos: {
      agua: num('es-agua'),
      barrita: num('es-barrita'),
      manta: num('es-manta'),
      toallitas: num('es-toallitas'),
      manta_sirius: num('es-manta-sirius'),
    },
  };

  try {
    const data = await callRpc('admin_update_closed_stats', {
      p_admin_pin: state.adminPin,
      p_id: activeEditStatsIntervention.id,
      p_stats: payloadStats,
    }, 6000);

    if (!data.ok) {
      editStatsError.textContent = data.error || 'No se pudieron guardar los nuevos totales';
      editStatsError.classList.remove('hidden');
      return;
    }

    editStatsModal.classList.add('hidden');
    activeEditStatsIntervention = null;
    showToast('✓ Totales actualizados y guardados', 'success', 2600);
    await loadAdminInterventions();
  } catch {
    editStatsError.textContent = 'Error de conexión con la nube';
    editStatsError.classList.remove('hidden');
  } finally {
    btnSaveEditStats.disabled = false;
  }
}

// ==================== FORMULARIO OFICIAL CRUZ ROJA (ENKETO PRERRELLENADO) ====================
async function openOfficialFormModal(intervention, shouldClose = false) {
  showToast('Preparando resumen para formulario oficial...', 'default', 1200);
  let detailIntv = intervention;
  let distributions = [];
  try {
    const detailRes = await callRpc('admin_get_intervention_detail', {
      p_admin_pin: state.adminPin,
      p_id: intervention.id,
    }, 8000);
    if (detailRes.ok) {
      detailIntv = detailRes.intervention;
      distributions = detailRes.distributions || [];
    }
  } catch {
    // Continuar con los datos en memoria si falla el detalle
  }

  const prefilledUrl = buildPrefilledFormUrl({
    intervention: detailIntv,
    distributions,
    staffUser: state.adminUser,
  });

  officialFormState = {
    intervention: detailIntv,
    distributions,
    shouldClose,
    prefilledUrl,
  };

  const s = detailIntv.stats || {
    total_personas: 0,
    personas: { hombre: 0, mujer: 0, nino: 0, nina: 0 },
    productos: { agua: 0, barrita: 0, manta: 0, toallitas: 0, manta_sirius: 0 },
  };
  const pr = s.productos || {};
  const ops = extractUniqueOperators(distributions);
  const fechaIso = getIsoDate(detailIntv.created_at);

  officialFormBadge.textContent = `PIN ${detailIntv.pin} · ${detailIntv.title}`;
  officialFormTitle.textContent = shouldClose
    ? 'Cerrar y enviar formulario oficial'
    : 'Formulario oficial de Cruz Roja';
  officialFormError.classList.add('hidden');

  const opsHtml = ops.length === 0
    ? '<p class="section-hint" style="margin:0;">No hay operadores registrados aún en esta intervención.</p>'
    : `
      <div class="stack-sm">
        ${ops.map((name, idx) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;background:#fff;border:1px solid var(--border);border-radius:10px;">
            <span style="font-size:0.88rem;font-weight:600;">
              ${idx + 1}. ${escapeHtml(name)}
              ${idx === 0 ? '<span style="font-size:0.72rem;color:#059669;background:#ECFDF5;padding:2px 6px;border-radius:999px;margin-left:4px;">Auto-relleno</span>' : ''}
            </span>
            <button type="button" class="btn-secondary" data-copy-op="${escapeHtml(name)}" style="padding:5px 10px;font-size:0.78rem;">
              Copiar
            </button>
          </div>
        `).join('')}
      </div>
      ${ops.length > 1 ? '<p style="margin:6px 0 0;font-size:0.78rem;color:var(--text-muted);">El 1.er interviniente se rellena solo; usa <strong>Copiar</strong> para pegar del 2.º en adelante en la Sección 2.</p>' : ''}
    `;

  officialFormBody.innerHTML = `
    <div class="wizard-info-pill">
      ${shouldClose
        ? 'Al pulsar <strong>Cerrar y abrir formulario oficial</strong>, se cerrará la intervención y se abrirá <strong>ee.ifrc.org</strong> con estos datos ya rellenos.'
        : 'Se abrirá el formulario oficial de Cruz Roja (<strong>ee.ifrc.org</strong>) con estos datos ya rellenos. Completa el resto de secciones y pulsa <strong>Enviar</strong>.'}
    </div>

    <div class="wizard-row-card">
      <div class="wizard-row-title">Datos que se rellenan automáticamente</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 10px;font-size:0.84rem;color:var(--text-main);">
        <div><span style="color:var(--text-muted);">Cumplimenta:</span><br><strong>${escapeHtml(state.adminUser?.name || '—')}</strong></div>
        <div><span style="color:var(--text-muted);">Fecha:</span><br><strong>${escapeHtml(fechaIso)}</strong></div>
        <div><span style="color:var(--text-muted);">Provincia:</span><br><strong>${escapeHtml(detailIntv.province || '—')}</strong></div>
        <div><span style="color:var(--text-muted);">Nº intervinientes:</span><br><strong>${ops.length}</strong></div>
      </div>
    </div>

    <div class="wizard-row-card">
      <div class="wizard-row-title">Sección 3 — Material entregado (auto-relleno)</div>
      <div class="mini-chips" style="margin-top:4px;">
        <span class="mini-chip">🧣 Mantas polares: <strong>${pr.manta || 0}</strong></span>
        <span class="mini-chip">✨ Mantas isotérmicas: <strong>${pr.manta_sirius || 0}</strong></span>
        <span class="mini-chip">💧 Agua (L/ud.): <strong>${pr.agua || 0}</strong></span>
        <span class="mini-chip">⚡ Barritas: <strong>${pr.barrita || 0}</strong></span>
        <span class="mini-chip">🧻 Toallitas: <strong>${pr.toallitas || 0}</strong></span>
      </div>
      <p style="margin:6px 0 0;font-size:0.76rem;color:var(--text-muted);">Revisa los litros de agua en la Sección 3 si las botellas repartidas no son de 1 L.</p>
    </div>

    <div class="wizard-row-card">
      <div class="wizard-row-title">Personas atendidas (referencia)</div>
      <div class="mini-chips" style="margin-top:4px;">
        <span class="mini-chip">Total: <strong>${s.total_personas || 0}</strong></span>
        <span class="mini-chip">Hombres: <strong>${s.personas?.hombre || 0}</strong></span>
        <span class="mini-chip">Mujeres: <strong>${s.personas?.mujer || 0}</strong></span>
        <span class="mini-chip">Niños: <strong>${s.personas?.nino || 0}</strong></span>
        <span class="mini-chip">Niñas: <strong>${s.personas?.nina || 0}</strong></span>
      </div>
    </div>

    <div class="wizard-row-card">
      <div class="wizard-row-title">Sección 2 — Relación nominal del equipo</div>
      ${opsHtml}
    </div>
  `;

  btnOfficialFormPrimary.disabled = false;
  btnOfficialFormCloseOnly.disabled = false;
  btnOfficialFormPrimary.textContent = shouldClose
    ? '🔒 Cerrar y abrir formulario oficial ↗'
    : '📋 Abrir formulario oficial prerrellenado ↗';
  btnOfficialFormCloseOnly.classList.toggle('hidden', !shouldClose);
  officialFormModal.classList.remove('hidden');
}

async function handleOfficialFormPrimary() {
  if (!officialFormState) return;
  const { intervention, shouldClose, prefilledUrl } = officialFormState;
  officialFormError.classList.add('hidden');

  // Abrir el formulario oficial síncronamente dentro del clic del usuario para evitar bloqueo de popups en móviles
  window.open(prefilledUrl, '_blank', 'noopener');

  if (!shouldClose) {
    showToast('📋 Formulario oficial abierto prerrellenado', 'success', 2800);
    return;
  }

  btnOfficialFormPrimary.disabled = true;
  btnOfficialFormCloseOnly.disabled = true;
  try {
    const res = await callRpc('admin_set_intervention_status', {
      p_admin_pin: state.adminPin,
      p_id: intervention.id,
      p_status: 'closed',
    }, 6000);
    if (!res.ok) {
      officialFormError.textContent = res.error || 'No se pudo cerrar la intervención';
      officialFormError.classList.remove('hidden');
      return;
    }
    officialFormState.shouldClose = false;
    btnOfficialFormPrimary.textContent = '📋 Abrir formulario oficial prerrellenado ↗';
    btnOfficialFormCloseOnly.classList.add('hidden');
    showToast('✓ Intervención cerrada y formulario abierto', 'success', 3000);
    await loadAdminInterventions();
  } catch {
    officialFormError.textContent = 'Error de conexión con la nube al cerrar';
    officialFormError.classList.remove('hidden');
  } finally {
    btnOfficialFormPrimary.disabled = false;
    btnOfficialFormCloseOnly.disabled = false;
  }
}

async function handleOfficialFormCloseOnly() {
  if (!officialFormState) return;
  const { intervention } = officialFormState;
  officialFormError.classList.add('hidden');
  btnOfficialFormPrimary.disabled = true;
  btnOfficialFormCloseOnly.disabled = true;
  try {
    const res = await callRpc('admin_set_intervention_status', {
      p_admin_pin: state.adminPin,
      p_id: intervention.id,
      p_status: 'closed',
    }, 6000);
    if (!res.ok) {
      officialFormError.textContent = res.error || 'No se pudo cerrar la intervención';
      officialFormError.classList.remove('hidden');
      return;
    }
    officialFormModal.classList.add('hidden');
    officialFormState = null;
    showToast('✓ Intervención cerrada. Puedes abrir el formulario en «Mostrar cerradas».', 'success', 3200);
    await loadAdminInterventions();
  } catch {
    officialFormError.textContent = 'Error de conexión con la nube';
    officialFormError.classList.remove('hidden');
  } finally {
    btnOfficialFormPrimary.disabled = false;
    btnOfficialFormCloseOnly.disabled = false;
  }
}

function openDeleteInterventionModal(intv) {
  pendingDeleteIntv = intv;
  deleteIntBadge.textContent = `PIN ${intv.pin}`;
  const totalPers = intv.stats?.total_personas || 0;
  deleteIntSummary.textContent = `"${intv.title}" (${totalPers} ${totalPers === 1 ? 'persona registrada' : 'personas registradas'})`;
  deleteIntError.classList.add('hidden');
  btnConfirmDeleteInt.disabled = false;
  btnConfirmDeleteInt.textContent = '🗑️ Sí, eliminar todo';
  deleteIntModal.classList.remove('hidden');
}

async function confirmDeleteIntervention() {
  if (!pendingDeleteIntv) return;
  const target = pendingDeleteIntv;
  deleteIntError.classList.add('hidden');
  btnConfirmDeleteInt.disabled = true;
  btnConfirmDeleteInt.textContent = 'Eliminando...';

  try {
    const res = await callRpc('admin_delete_intervention', {
      p_admin_pin: state.adminPin,
      p_id: target.id,
    }, 8000);

    if (!res.ok) {
      deleteIntError.textContent = res.error || 'No se pudo eliminar la intervención';
      deleteIntError.classList.remove('hidden');
      btnConfirmDeleteInt.disabled = false;
      btnConfirmDeleteInt.textContent = '🗑️ Sí, eliminar todo';
      return;
    }

    deleteIntModal.classList.add('hidden');
    pendingDeleteIntv = null;
    showToast(`🗑️ Intervención "${target.title}" y todo su contenido eliminados`, 'success', 3200);
    await loadAdminInterventions();
  } catch {
    deleteIntError.textContent = 'Error de conexión con la nube';
    deleteIntError.classList.remove('hidden');
    btnConfirmDeleteInt.disabled = false;
    btnConfirmDeleteInt.textContent = '🗑️ Sí, eliminar todo';
  }
}

async function toggleInterventionStatus(id, nextStatus) {
  const intv = state.adminInterventions.find((item) => item.id === id);
  if (nextStatus === 'closed' && intv) {
    openOfficialFormModal(intv, true);
    return;
  }
  try {
    const data = await callRpc('admin_set_intervention_status', {
      p_admin_pin: state.adminPin,
      p_id: id,
      p_status: nextStatus,
    }, 6000);
    if (data.ok) {
      showToast('Intervención reabierta', 'success');
      await loadAdminInterventions();
    }
  } catch {
    showToast('Error al cambiar estado', 'error');
  }
}

function startAdminPolling() {
  stopAdminPolling();
  state.adminPollTimer = setInterval(() => {
    loadAdminInterventions(true);
  }, 5000);
}

function stopAdminPolling() {
  if (state.adminPollTimer) {
    clearInterval(state.adminPollTimer);
    state.adminPollTimer = null;
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`PIN ${text} copiado`, 'success', 1600);
  } catch {
    showToast(`PIN: ${text}`, 'default', 2200);
  }
}

// ==================== EVENT WIRING ====================
function bindEvents() {
  welcomeNameForm.addEventListener('submit', handleWelcomeSubmit);

  document.getElementById('btn-back-to-welcome').addEventListener('click', () => {
    operatorNameInput.value = state.operatorAlias;
    welcomeNameError.classList.add('hidden');
    showView('operatorWelcome');
  });

  document.querySelector('.keypad').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-key]');
    if (!btn) return;
    handleKeypadPress(btn.dataset.key);
  });

  window.addEventListener('keydown', (e) => {
    if (views.operatorPin.classList.contains('active')) {
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        handleKeypadPress(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleKeypadPress('back');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleKeypadPress('clear');
      } else if (e.key === 'Enter' && state.pinInput.length >= 4) {
        e.preventDefault();
        joinInterventionByPin();
      }
    } else if (views.adminLogin.classList.contains('active')) {
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        handleAdminKeypadPress(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleAdminKeypadPress('back');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleAdminKeypadPress('clear');
      } else if (e.key === 'Enter' && state.adminPinEntry.length === 6) {
        e.preventDefault();
        handleAdminLogin();
      }
    }
  });

  adminKeypadEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-admin-key]');
    if (!btn) return;
    handleAdminKeypadPress(btn.dataset.adminKey);
  });
  btnAdminLoginSubmit.addEventListener('click', handleAdminLogin);
  btnBiometricLogin.addEventListener('click', loginWithBiometric);

  document.getElementById('btn-enable-biometric-banner').addEventListener('click', enableBiometricForCurrentUser);
  document.getElementById('btn-dismiss-biometric-banner').addEventListener('click', () => {
    if (state.adminUser) {
      localStorage.setItem(STORAGE_BIOMETRIC_DISMISSED, String(state.adminUser.id));
    }
    biometricPromptBanner.classList.add('hidden');
  });
  btnEnableBiometricTab.addEventListener('click', enableBiometricForCurrentUser);
  btnDisableBiometricTab.addEventListener('click', disableBiometricOnDevice);

  btnJoinPin.addEventListener('click', joinInterventionByPin);

  btnSaveDist.addEventListener('click', handleSaveDistribution);
  syncStatusPill.addEventListener('click', () => syncOfflineQueue(true));

  document.getElementById('btn-exit-intervention').addEventListener('click', () => {
    state.activeIntervention = null;
    localStorage.removeItem(STORAGE_ACTIVE_INT);
    resetDistributionSelections();
    pinOperatorChip.textContent = state.operatorAlias || 'Operador';
    showView(state.operatorAlias ? 'operatorPin' : 'operatorWelcome');
  });

  document.getElementById('btn-goto-admin').addEventListener('click', openAdminArea);
  document.getElementById('btn-goto-admin-from-pin').addEventListener('click', openAdminArea);
  document.getElementById('btn-back-to-operator').addEventListener('click', () => {
    if (state.activeIntervention) {
      openDistributionScreen();
    } else {
      showView('operatorWelcome');
    }
  });

  document.getElementById('btn-admin-to-operator').addEventListener('click', () => {
    if (state.activeIntervention) {
      openDistributionScreen();
    } else {
      showView('operatorWelcome');
    }
  });

  document.getElementById('btn-admin-logout').addEventListener('click', () => {
    state.adminPin = '';
    state.adminUser = null;
    sessionStorage.removeItem(STORAGE_ADMIN_PIN);
    showView('operatorWelcome');
    showToast('Sesión de gestión cerrada');
  });

  document.getElementById('btn-admin-refresh').addEventListener('click', () => {
    if (state.activeAdminTab === 'staff') {
      loadStaffList();
    } else {
      loadAdminInterventions(false);
    }
  });

  adminTabButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchAdminTab(btn.dataset.tab));
  });
  filterIntProvince.addEventListener('change', renderInterventionsList);
  toggleShowClosed.addEventListener('change', renderInterventionsList);
  staffRoleSelect.addEventListener('change', updateStaffProvinceVisibility);
  createStaffForm.addEventListener('submit', handleCreateStaff);
  changePinForm.addEventListener('submit', handleChangeOwnPin);

  staffListEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-staff-action]');
    if (!btn) return;
    if (btn.dataset.staffAction === 'toggle-pin') {
      const id = Number(btn.dataset.id);
      if (state.revealedStaffPins.has(id)) {
        state.revealedStaffPins.delete(id);
      } else {
        state.revealedStaffPins.add(id);
      }
      renderStaffList();
    } else if (btn.dataset.staffAction === 'copy') {
      copyText(btn.dataset.pin);
    } else if (btn.dataset.staffAction === 'change-pin') {
      const target = state.staffList.find((u) => u.id === Number(btn.dataset.id));
      if (target) openStaffPinModal(target);
    } else if (btn.dataset.staffAction === 'delete') {
      handleDeleteStaff(Number(btn.dataset.id), btn.dataset.name);
    }
  });

  staffPinModalForm.addEventListener('submit', handleStaffPinModalSubmit);
  document.getElementById('btn-close-staff-pin-modal').addEventListener('click', () => {
    staffPinModal.classList.add('hidden');
    activePinTargetStaff = null;
  });

  createIntForm.addEventListener('submit', handleCreateIntervention);

  document.getElementById('btn-copy-pin').addEventListener('click', () => copyText(revealPin.textContent.trim()));
  document.getElementById('btn-close-reveal').addEventListener('click', () => newPinBanner.classList.add('hidden'));

  interventionsListEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'detail') {
      openInterventionDetail(Number(btn.dataset.id));
    } else if (action === 'copy') {
      copyText(btn.dataset.pin);
    } else if (action === 'edit') {
      const intv = state.adminInterventions.find((item) => item.id === Number(btn.dataset.id));
      if (intv) openEditInterventionModal(intv);
    } else if (action === 'edit-stats') {
      const intv = state.adminInterventions.find((item) => item.id === Number(btn.dataset.id));
      if (intv) openEditStatsModal(intv);
    } else if (action === 'official-form') {
      const intv = state.adminInterventions.find((item) => item.id === Number(btn.dataset.id));
      if (intv) openOfficialFormModal(intv, false);
    } else if (action === 'toggle-status') {
      toggleInterventionStatus(Number(btn.dataset.id), btn.dataset.next);
    } else if (action === 'delete-int') {
      const intv = state.adminInterventions.find((item) => item.id === Number(btn.dataset.id));
      if (intv) openDeleteInterventionModal(intv);
    }
  });

  editIntForm.addEventListener('submit', handleEditInterventionSubmit);
  document.getElementById('btn-close-edit-int-modal').addEventListener('click', () => {
    editIntModal.classList.add('hidden');
    activeEditIntervention = null;
  });

  editStatsForm.addEventListener('submit', handleEditStatsSubmit);
  ['es-hombre', 'es-mujer', 'es-nino', 'es-nina'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateEditStatsTotalPreview);
  });
  document.getElementById('btn-close-edit-stats-modal').addEventListener('click', () => {
    editStatsModal.classList.add('hidden');
    activeEditStatsIntervention = null;
  });

  document.getElementById('btn-close-detail').addEventListener('click', closeInterventionDetail);
  detailModal.addEventListener('click', (e) => {
    if (e.target === detailModal) closeInterventionDetail();
  });

  btnOfficialFormPrimary.addEventListener('click', handleOfficialFormPrimary);
  btnOfficialFormCloseOnly.addEventListener('click', handleOfficialFormCloseOnly);
  document.getElementById('btn-close-official-form').addEventListener('click', () => {
    officialFormModal.classList.add('hidden');
    officialFormState = null;
  });
  officialFormBody.addEventListener('click', (e) => {
    const copyBtn = e.target.closest('[data-copy-op]');
    if (copyBtn) copyText(copyBtn.dataset.copyOp);
  });

  btnConfirmDeleteInt.addEventListener('click', confirmDeleteIntervention);
  ['btn-cancel-delete-int', 'btn-close-delete-int-modal'].forEach((id) => {
    document.getElementById(id).addEventListener('click', () => {
      deleteIntModal.classList.add('hidden');
      pendingDeleteIntv = null;
    });
  });

  document.getElementById('btn-close-invalid-pin').addEventListener('click', () => {
    invalidPinModal.classList.add('hidden');
  });

  window.addEventListener('online', () => {
    updateSyncStatusUI();
    syncOfflineQueue();
  });
  window.addEventListener('offline', updateSyncStatusUI);

  setInterval(() => {
    if (state.offlineQueue.length > 0 && navigator.onLine) {
      syncOfflineQueue();
    }
  }, 12000);
}

const installPwaModal = document.getElementById('install-pwa-modal');
const installPwaBody = document.getElementById('install-pwa-body');
let deferredInstallPrompt = null;

// ==================== PWA INSTALL PROMPT (?instalar=1) ====================
function isRunningStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function isIOSDevice() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function openInstallPwaModal() {
  if (isRunningStandalone()) return;

  if (deferredInstallPrompt) {
    installPwaBody.innerHTML = `
      <p style="margin:0;font-size:0.92rem;color:var(--text);">
        Instala <strong>Renfe - CRE</strong> en la pantalla de inicio de tu teléfono para abrirla con un toque y usarla incluso sin cobertura en la vía.
      </p>
      <button id="btn-trigger-native-install" type="button" class="btn-primary btn-lg">
        📲 Añadir a pantalla de inicio ahora
      </button>
      <button id="btn-dismiss-install-inner" type="button" class="btn-secondary">Ahora no</button>
    `;
    document.getElementById('btn-trigger-native-install').addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice.catch(() => null);
      deferredInstallPrompt = null;
      installPwaModal.classList.add('hidden');
      if (choice && choice.outcome === 'accepted') {
        showToast('✓ App «Renfe - CRE» añadida a tu pantalla de inicio', 'success', 3200);
      }
    });
  } else if (isIOSDevice()) {
    installPwaBody.innerHTML = `
      <p style="margin:0;font-size:0.92rem;color:var(--text);">
        En <strong>iPhone / iPad (Safari)</strong> sigue estos 2 pasos para instalar <strong>Renfe - CRE</strong>:
      </p>
      <div class="card" style="padding:12px 14px;background:#F8FAFC;display:flex;flex-direction:column;gap:8px;font-size:0.9rem;">
        <div><strong>1.</strong> Pulsa el botón <strong>Compartir</strong> (cuadrado con flecha hacia arriba <strong>↑</strong>) en la barra inferior de Safari.</div>
        <div><strong>2.</strong> Desliza hacia abajo y pulsa <strong>«Añadir a pantalla de inicio»</strong> → <strong>Añadir</strong>.</div>
      </div>
      <button id="btn-dismiss-install-inner" type="button" class="btn-primary">Entendido</button>
    `;
  } else {
    installPwaBody.innerHTML = `
      <p style="margin:0;font-size:0.92rem;color:var(--text);">
        Para añadir <strong>Renfe - CRE</strong> a tu pantalla de inicio:
      </p>
      <div class="card" style="padding:12px 14px;background:#F8FAFC;display:flex;flex-direction:column;gap:8px;font-size:0.9rem;">
        <div><strong>1.</strong> Pulsa el menú de tu navegador (<strong>⋮</strong> arriba a la derecha en Chrome/Android).</div>
        <div><strong>2.</strong> Elige <strong>«Añadir a pantalla de inicio»</strong> o <strong>«Instalar aplicación»</strong>.</div>
      </div>
      <button id="btn-dismiss-install-inner" type="button" class="btn-primary">Entendido</button>
    `;
  }

  const dismissInner = document.getElementById('btn-dismiss-install-inner');
  if (dismissInner) {
    dismissInner.addEventListener('click', () => installPwaModal.classList.add('hidden'));
  }

  installPwaModal.classList.remove('hidden');
}

function setupInstallPromptFlow() {
  const wantsInstall = new URLSearchParams(window.location.search).get('instalar') === '1';

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (wantsInstall && !isRunningStandalone()) {
      openInstallPwaModal();
    }
  });

  document.getElementById('btn-close-install-modal').addEventListener('click', () => {
    installPwaModal.classList.add('hidden');
  });

  if (wantsInstall && !isRunningStandalone()) {
    // Dar un pequeño margen por si Android dispara beforeinstallprompt
    setTimeout(() => {
      if (installPwaModal.classList.contains('hidden')) {
        openInstallPwaModal();
      }
    }, 600);
  }
}

// ==================== PWA SERVICE WORKER ====================
function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service worker registration failed:', err);
    });
  }
}

// ==================== BOOTSTRAP ====================
function init() {
  const verEl = document.getElementById('app-version-tag');
  if (verEl) verEl.textContent = `v${APP_VERSION}`;
  operatorNameInput.value = state.operatorAlias;
  pinOperatorChip.textContent = state.operatorAlias || 'Operador';
  buildDistributionGrids();
  renderPinBoxes();
  bindEvents();
  detectBiometricSupport();
  setupInstallPromptFlow();
  registerServiceWorker();

  if (state.activeIntervention) {
    openDistributionScreen();
  } else {
    showView('operatorWelcome');
  }
}

init();
