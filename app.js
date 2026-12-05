/* ====== CONFIG ====== */
const SHEET_ID = '11FC4UKZGh3-2SoQHmenUeB2l-oGtEjQ0zFjXjYTG7og';
const PASSWORD = 'werchow2026'; // clave de acceso — cambiala acá cuando quieras

const MESES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];


/* ====== TEMA CLARO/OSCURO (botón manual, persiste en localStorage) ====== */
const THEME_KEY = 'werchow_theme';
function systemPrefersDark() { return window.matchMedia('(prefers-color-scheme: dark)').matches; }
function activeTheme() { let t = null; try { t = localStorage.getItem(THEME_KEY); } catch (e) {} return t || (systemPrefersDark() ? 'dark' : 'light'); }
function applyTheme(theme, persist) {
  document.documentElement.setAttribute('data-theme', theme);
  if (persist) { try { localStorage.setItem(THEME_KEY, theme); } catch (e) {} }
  markTheme(theme);
}
function markTheme(theme) { document.querySelectorAll('#theme-seg button').forEach(b => { const on = b.dataset.theme === theme; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); }); }
document.documentElement.setAttribute('data-theme', activeTheme());
markTheme(activeTheme());
document.getElementById('theme-seg').addEventListener('click', e => {
  const btn = e.target.closest('button[data-theme]');
  if (btn) applyTheme(btn.dataset.theme, true);
});

/* ====== GATE ====== */
const gateEl = document.getElementById('gate');
const appEl = document.getElementById('app');

function unlock() {
  gateEl.classList.add('hidden');
  appEl.classList.add('ready');
  boot();
}
document.getElementById('gate-form').addEventListener('submit', e => { e.preventDefault(); tryUnlock(); });
function tryUnlock() {
  const input = document.getElementById('gate-input');
  if (input.value.trim() === PASSWORD) {
    try { sessionStorage.setItem('werchow_unlocked', '1'); } catch (e) {}
    unlock();
  } else {
    document.getElementById('gate-err').textContent = 'Clave incorrecta. Probá de nuevo.';
    input.select();
  }
}

/* ====== VIEW NAV ====== */
const VIEW_TITLES = { resumen: 'Resumen', comparar: 'Comparar por período', distribucion: 'Distribución', crm: 'Contactos', chats: 'Chats', derivaciones: 'Derivaciones' };
let alCambiarVista = () => {};
document.getElementById('nav').addEventListener('click', e => {
  const btn = e.target.closest('button[data-view]');
  if (!btn) return;
  goToView(btn.dataset.view);
});
function goToView(name) {
  document.querySelectorAll('#nav button').forEach(b => { const on = b.dataset.view === name; b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  document.getElementById('month-control').hidden = name !== 'resumen';
  window.scrollTo(0, 0);
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
  document.getElementById('topbar-title').textContent = VIEW_TITLES[name] || '';
  alCambiarVista(name);
}
document.getElementById('emerg-chip').addEventListener('click', () => {
  goToView('crm');
  document.querySelector('#crm-tabs button[data-tab="emerg"]').click();
  const sel = document.getElementById('crm-estado');
  const pend = [...sel.options].find(o => /pendiente/i.test(o.value));
  if (pend) { sel.value = pend.value; renderCrm(); }
});

/* ====== DATA FETCH ====== */
// Usamos /export?format=csv&gid=... en vez de /gviz/tq: el endpoint gviz
// devuelve filas corruptas (columnas enteras pegoteadas en una sola celda)
// para las pestañas con filas agrupadas de esta planilla.
const GIDS = {
  'Leads': 529628834,
  'Leads_Asesoramiento': 1657565566,
  'Leads_Emergencia_Sepelio': 283150958,
  'Leads_Sepelio_Interes': 1522551385,
  'Resumen Mensual': 588282422,
};
function csvUrl(sheetName) {
  return `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${GIDS[sheetName]}`;
}
// fetch() propio (en vez del download:true de PapaParse) para poder ponerle
// timeout y reintentos — Google a veces responde con un 307 lento o se cae
// una sola vez en redes de celular; sin esto, cualquier hiccup tira todo el panel.
async function fetchCsvText(sheetName, { timeoutMs = 12000, retries = 2 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(csvUrl(sheetName), { signal: controller.signal, cache: 'no-store' });
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
      if (attempt < retries) await new Promise(r => setTimeout(r, 700 * (attempt + 1)));
    }
  }
  throw lastErr;
}
async function fetchSheet(sheetName, opts) {
  const text = await fetchCsvText(sheetName);
  return new Promise((resolve, reject) => {
    Papa.parse(text, Object.assign({ skipEmptyLines: true, complete: res => resolve(res.data), error: reject }, opts || {}));
  });
}

function parseFecha(s) {
  if (!s) return null;
  s = String(s).trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +(m[6] || 0));
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  const d = new Date(s);
  return isNaN(d) ? null : d;
}
function monthKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
function monthLabel(key) { const [y, m] = key.split('-'); return MESES[+m - 1] + ' ' + y; }
function mondayOf(d) {
  const dt = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (dt.getDay() + 6) % 7;
  dt.setDate(dt.getDate() - day);
  return dt;
}
function fmtDM(d) { return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); }
function weekKey(d) { const m = mondayOf(d); return m.getFullYear() + '-' + String(m.getMonth() + 1).padStart(2, '0') + '-' + String(m.getDate()).padStart(2, '0'); }
function weekLabel(key) {
  const d = new Date(key + 'T00:00:00');
  const end = new Date(d); end.setDate(end.getDate() + 6);
  return fmtDM(d) + '–' + fmtDM(end);
}

function parseResumenRows(rows) {
  const out = [];
  for (let i = 3; i < rows.length; i++) {
    const r = rows[i];
    if (!r[0] || !/^\d{4}-\d{2}$/.test(r[0])) continue;
    out.push({
      mes: r[0],
      conversaciones: +r[1] || 0,
      leadsNuevos: +r[2] || 0,
      adhesiones: +r[3] || 0,
      emergencias: +r[4] || 0,
      calientes: +r[5] || 0,
    });
  }
  return out;
}

/* ====== FORMATO (todo dato que viene de WhatsApp se escapa antes de ir al HTML) ====== */
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const MOTIVOS = { informacion: 'Información', adhesion: 'Afiliación', medico: 'Médico', pagos: 'Pagos', sepelio_consulta: 'Sepelio', sepelio_emergencia: 'Emergencia de sepelio', sucursales: 'Sucursales', enfermeria: 'Enfermería', otro: 'Otro' };
const TEMPS = { frio: 'Frío', tibio: 'Tibio', caliente: 'Caliente', convertido: 'Convertido' };
const motivo = k => MOTIVOS[k] || (k === 'Otros' ? 'Resto' : k);
function localidad(v) {
  const n = norm(v);
  if (!n) return '';
  if (['san salvador', 'san salvador de jujuy', 'capital'].includes(n)) return 'San Salvador';
  if (n === 'jujuy') return 'Jujuy (sin precisar)';
  const FIJAS = { palpala: 'Palpalá', maimara: 'Maimará', volcan: 'Volcán', leon: 'León' };
  return FIJAS[n] || String(v).trim();
}
const nombre = v => { const t = String(v || '').trim(); return !t || /^(cliente|usuario)$/i.test(t) ? '' : t; };
const digitos = v => String(v || '').replace(/\D/g, '');
function telefono(v) { const d = digitos(v), n = d.startsWith('549') ? d.slice(3) : d; return n.length === 10 ? `${n.slice(0, 3)} ${n.slice(3, 6)}-${n.slice(6)}` : d; }
function fechaCorta(v) {
  const d = parseFecha(v);
  if (!d) return esc(v);
  const anio = d.getFullYear() !== new Date().getFullYear() ? '/' + d.getFullYear() : '';
  return `${fmtDM(d)}${anio} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/* ====== STATE ====== */
const state = { leads: [], ases: [], emerg: [], interes: [], resumen: [] };

const SOURCES = [
  { key: 'leads', sheet: 'Leads', label: 'Contactos', opts: { header: true } },
  { key: 'ases', sheet: 'Leads_Asesoramiento', label: 'Para asesorar', opts: { header: true } },
  { key: 'emerg', sheet: 'Leads_Emergencia_Sepelio', label: 'Emergencias sepelio', opts: { header: true } },
  { key: 'interes', sheet: 'Leads_Sepelio_Interes', label: 'Interés sepelio', opts: { header: true } },
  { key: 'resumen', sheet: 'Resumen Mensual', label: 'Resumen mensual', opts: { header: false } },
];

async function boot() {
  const icon = document.getElementById('refresh-icon');
  icon.classList.add('spinning');
  document.getElementById('load-warning')?.remove();

  const results = await Promise.allSettled(SOURCES.map(s => fetchSheet(s.sheet, s.opts)));
  const failed = [];
  results.forEach((r, i) => {
    const src = SOURCES[i];
    if (r.status === 'fulfilled') {
      if (src.key === 'resumen') state.resumen = parseResumenRows(r.value);
      else state[src.key] = r.value.filter(row => row.Telefono);
    } else {
      failed.push(src.label);
      console.error(src.sheet, r.reason);
    }
  });
  icon.classList.remove('spinning');

  if (failed.length === SOURCES.length) {
    document.getElementById('last-update').textContent = 'Error al cargar datos';
    document.getElementById('kpi-row').innerHTML =
      '<div class="error-msg" style="grid-column:1/-1">No se pudieron cargar los datos en vivo (revisá tu conexión). ' +
      '<button class="link-btn" id="retry-btn" style="display:inline">Reintentar</button></div>';
    document.getElementById('retry-btn').addEventListener('click', boot);
    return;
  }

  document.getElementById('last-update').textContent = 'Actualizado ' + new Date().toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  renderAll();

  if (failed.length) {
    const warn = document.createElement('div');
    warn.id = 'load-warning';
    warn.className = 'error-msg';
    warn.setAttribute('role', 'alert');
    warn.innerHTML = `No se pudo actualizar: ${failed.join(', ')}. Se muestran los últimos datos disponibles de eso. ` +
      '<button class="link-btn" id="retry-btn" style="display:inline">Reintentar</button>';
    document.querySelector('.views').prepend(warn);
    document.getElementById('retry-btn').addEventListener('click', boot);
  }
}
document.getElementById('refresh-btn').addEventListener('click', boot);

function renderAll() {
  populateMonthSelect();
  renderEmergChip();
  renderKpis();
  renderTrend();
  renderPeriod();
  renderDistribution();
  renderCrm();
}

/* ====== DETALLE TOCABLE: quién está detrás de cada número ====== */
function fichas(rows, campo) {
  return rows.slice().sort((a, b) => (parseFecha(b[campo]) || 0) - (parseFecha(a[campo]) || 0)).map((r) => {
    const l = state.leads.find((x) => digitos(x.Telefono) === digitos(r.Telefono)) || {};
    return { tel: digitos(r.Telefono), name: nombre(r.Nombre) || nombre(l.Nombre), phone: telefono(r.Telefono), when: r[campo] ? fechaCorta(r[campo]) : '',
      text: [localidad(r.Localidad), (r.Tipo_Consulta || '').split(',').map((s) => s.trim()).filter(Boolean).map(motivo).join(', '), r.Categoria, r.Estado].filter(Boolean).join(' · ') };
  });
}
function verLista(title, rows, campo, sub) {
  Drill.open({ title, sub, unit: ['registro', 'registros'], load: async () => fichas(rows, campo), pick: (x) => { irAlChat(x.tel); Drill.floating(); } });
}
function tocables(id, rows, fn) {
  document.querySelectorAll('#' + id + ' li').forEach((li, i) => { const r = rows[i]; if (r && r.value) Drill.tap(li, 'Ver ' + r.label, () => fn(r, i)); });
}
/* barras agrupadas: "Resto" junta todo lo que no entró en el top */
function porGrupo(id, base, claves, campo, titulo) {
  const top = ordenadas(contar(base, claves), 8), nombres = top.map((r) => r.label).filter((l) => l !== 'Resto');
  tocables(id, top, (r) => verLista(`${titulo}: ${r.label}`, base.filter((x) => [].concat(claves(x)).filter(Boolean).some((k) => (r.label === 'Resto' ? !nombres.includes(k) : k === r.label))), campo, 'todo el historial'));
}
document.getElementById('nav').addEventListener('click', () => Drill.reset());

/* ====== EMERGENCY CHIP ====== */
function renderEmergChip() {
  const pending = state.emerg.filter(r => (r.Estado || '').toLowerCase().includes('pendiente')).length;
  const chip = document.getElementById('emerg-chip');
  document.getElementById('emerg-count').textContent = pending;
  document.getElementById('emerg-text').textContent = pending === 1 ? 'emergencia sin marcar como atendida' : 'emergencias sin marcar como atendidas';
  chip.classList.toggle('show', pending > 0);
}

/* ====== KPIs ====== */
function populateMonthSelect() {
  const sel = document.getElementById('month-select');
  sel.innerHTML = '';
  state.resumen.forEach((r, i) => {
    const opt = document.createElement('option');
    opt.value = i;
    opt.textContent = monthLabel(r.mes) + (r.mes === monthKey(new Date()) ? ' (en curso)' : '');
    sel.appendChild(opt);
  });
  sel.selectedIndex = state.resumen.length - 1;
  sel.onchange = () => { renderKpis(); renderTrend(); };
}

const delMes = (s, mes) => (state[s.source] || []).filter((r) => { const d = parseFecha(r[s.field]); return d && monthKey(d) === mes; });
function renderKpis() {
  const sel = document.getElementById('month-select');
  const idx = +sel.value;
  const cur = state.resumen[idx];
  const prev = state.resumen[idx - 1];
  const row = document.getElementById('kpi-row');
  if (!cur) { row.innerHTML = ''; return; }
  const metrics = SERIES.map(s => [s.label, cur[s.key], prev && prev[s.key], s.ayuda]);
  row.innerHTML = metrics.map(([label, val, prevVal, ayuda], i) => {
    let delta = '';
    if (prev && cur.mes === monthKey(new Date())) {
      // el mes en curso está incompleto: no se compara como si fuera una caída
      delta = `<div class="delta">${monthLabel(prev.mes)} completo: ${prevVal}</div>`;
    } else if (prevVal !== undefined && prevVal !== null) {
      const diff = val - prevVal;
      const cls = diff > 0 ? 'up' : diff < 0 ? 'down' : '';
      const arrow = diff > 0 ? '▲' : diff < 0 ? '▼' : '—';
      delta = `<div class="delta ${cls}">${arrow} ${Math.abs(diff)} contra ${monthLabel(prev.mes)}</div>`;
    }
    return `<div class="kpi" data-k="${i}"><div class="label">${label}</div><div class="value num">${val}</div>${delta}<div class="help">${ayuda}</div></div>`;
  }).join('');
  row.querySelectorAll('.kpi[data-k]').forEach((el) => { const s = SERIES[+el.dataset.k]; if (s.source && cur[s.key]) Drill.tap(el, 'Ver ' + s.label, () => verLista(`${s.label}: ${monthLabel(cur.mes)}`, delMes(s, cur.mes), s.field)); });
}

/* ====== GRÁFICOS DE BARRAS ====== */
const SERIES = [
  { key: 'conversaciones', label: 'Mensajes respondidos', ayuda: 'Mensajes que contestó el Agente IA' },
  { key: 'leadsNuevos', label: 'Contactos nuevos', ayuda: 'Personas que escribieron por primera vez', source: 'leads', field: 'Fecha_Registro' },
  { key: 'adhesiones', label: 'Para asesorar', ayuda: 'En la lista de asesoramiento, según su última consulta', source: 'ases', field: 'Fecha' },
  { key: 'emergencias', label: 'Emergencias de sepelio', ayuda: 'Avisos urgentes registrados', source: 'emerg', field: 'Fecha' },
  { key: 'calientes', label: 'Contactos calientes', ayuda: 'Preguntaron por precio o por afiliarse' },
];
const PERIOD_SERIES = [
  ...SERIES.filter(s => s.source),
  { key: 'interes', label: 'Interés en sepelio', ayuda: 'Consultas sobre el servicio, sin urgencia', source: 'interes', field: 'Fecha' },
];
// rows: [{ label, value, note, mark }]
function barras(id, rows, { total } = {}) {
  const el = document.getElementById(id);
  if (!rows.length) { el.innerHTML = '<li class="sin-datos">Todavía no hay datos.</li>'; return; }
  const max = Math.max(1, ...rows.map(r => r.value));
  el.innerHTML = rows.map(r => {
    const pct = total ? `<small>${r.value && r.value / total < .01 ? '<1' : Math.round(r.value / total * 100)}%</small>` : '';
    return `<li${r.mark ? ' class="marcada"' : ''}><span class="bl">${esc(r.label)}${r.note ? `<small>${esc(r.note)}</small>` : ''}</span>` +
      `<span class="bt" aria-hidden="true"><i style="width:${r.value ? Math.max(1.5, r.value / max * 100) : 0}%"></i></span><span class="bv">${r.value}${pct}</span></li>`;
  }).join('');
}
function chips(id, series, actual, alElegir) {
  const el = document.getElementById(id);
  el.innerHTML = series.map(s => `<button type="button" data-key="${s.key}" aria-pressed="${s.key === actual}" class="${s.key === actual ? 'active' : ''}">${s.label}</button>`).join('');
  el.onclick = e => { const b = e.target.closest('button[data-key]'); if (!b) return; alElegir(b.dataset.key); el.querySelector(`[data-key="${b.dataset.key}"]`).focus(); };
}

let trendKey = 'conversaciones';
function renderTrend() {
  chips('trend-chips', SERIES, trendKey, k => { trendKey = k; renderTrend(); });
  const s = SERIES.find(x => x.key === trendKey);
  document.getElementById('trend-help').textContent = s.ayuda + '. El mes elegido arriba aparece resaltado.';
  const sel = +document.getElementById('month-select').value, hoy = monthKey(new Date());
  const filas = state.resumen.map((r, i) => ({ label: monthLabel(r.mes), value: r[s.key], mes: r.mes, mark: i === sel, note: r.mes === hoy ? 'en curso' : '' })).reverse();
  barras('bars-trend', filas);
  if (s.source) tocables('bars-trend', filas, (f) => verLista(`${s.label}: ${f.label}`, delMes(s, f.mes), s.field));
}

let currentPeriod = 'month', periodKey = 'leadsNuevos';
document.querySelectorAll('#period-seg button').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#period-seg button').forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', b === btn); });
    currentPeriod = btn.dataset.period;
    renderPeriod();
  });
});
function renderPeriod() {
  chips('period-chips', PERIOD_SERIES, periodKey, k => { periodKey = k; renderPeriod(); });
  const s = PERIOD_SERIES.find(x => x.key === periodKey), mensual = currentPeriod === 'month';
  const keyFn = mensual ? monthKey : weekKey, labelFn = mensual ? monthLabel : weekLabel;
  const map = new Map();
  state[s.source].forEach(r => { const d = parseFecha(r[s.field]); if (d) map.set(keyFn(d), (map.get(keyFn(d)) || 0) + 1); });
  // períodos seguidos hasta hoy, incluidos los que quedaron en cero
  const keys = [];
  if (map.size) {
    const primero = [...map.keys()].sort()[0], d = new Date();
    let k = keyFn(d);
    while (k >= primero && keys.length < (mensual ? 24 : 12)) {
      keys.push(k);
      if (mensual) d.setMonth(d.getMonth() - 1, 1); else d.setDate(d.getDate() - 7);
      k = keyFn(d);
    }
  }
  const enCurso = keyFn(new Date());
  const filas = keys.map(k => ({ k, label: labelFn(k), value: map.get(k) || 0, note: k === enCurso ? 'en curso' : '' }));
  barras('bars-period', filas);
  tocables('bars-period', filas, (f) => verLista(`${s.label}: ${f.label}`, state[s.source].filter((r) => { const d = parseFecha(r[s.field]); return d && keyFn(d) === f.k; }), s.field));
  const cerrados = keys.filter(k => k !== enCurso).slice(0, 2);
  const resumen = document.getElementById('period-summary');
  if (cerrados.length < 2) { resumen.textContent = s.ayuda + '.'; return; }
  const [u, a] = cerrados.map(k => map.get(k) || 0), dif = u - a;
  resumen.innerHTML = `<strong>${mensual ? 'Último mes completo' : 'Última semana completa'} (${labelFn(cerrados[0])}): ${u}.</strong> ` +
    (dif ? `Son ${Math.abs(dif)} ${dif > 0 ? 'más' : 'menos'} que ${mensual ? 'en ' + labelFn(cerrados[1]) : 'la semana anterior'} (${a}).` : `Igual que ${mensual ? 'en ' + labelFn(cerrados[1]) : 'la semana anterior'}.`);
}

function ordenadas(map, n) {
  const e = [...map.entries()].sort((a, b) => b[1] - a[1]);
  const top = e.slice(0, n).map(([label, value]) => ({ label, value }));
  const resto = e.slice(n).reduce((t, x) => t + x[1], 0);
  if (resto) top.push({ label: 'Resto', value: resto });
  return top;
}
function contar(rows, fn) { const m = new Map(); rows.forEach(r => [].concat(fn(r)).filter(Boolean).forEach(k => m.set(k, (m.get(k) || 0) + 1))); return m; }
function renderDistribution() {
  barras('bars-tipos', ordenadas(contar(state.leads, r => (r.Tipo_Consulta || '').split(',').map(s => s.trim()).filter(Boolean).map(motivo)), 8));
  const temp = Object.keys(TEMPS).map(k => ({ label: TEMPS[k], value: state.leads.filter(r => norm(r.Temperatura) === k).length }));
  const TCOL = { frio: 'var(--dn-1)', tibio: 'var(--dn-2)', caliente: 'var(--dn-3)', convertido: 'var(--dn-4)' };
  document.getElementById('donut-temp').innerHTML = donutHTML(Object.keys(TEMPS).map((k, i) => ({ label: temp[i].label, value: temp[i].value, color: TCOL[k] })), { centro: 'contactos', titulo: 'Temperatura del contacto' });
  Drill.donut(document.querySelector('#donut-temp .donut'), (label) => verLista(`Temperatura: ${label}`, state.leads.filter((r) => TEMPS[norm(r.Temperatura)] === label), 'Fecha_Registro', 'todo el historial'));
  const conLoc = state.leads.filter(r => localidad(r.Localidad));
  porGrupo('bars-tipos', state.leads, (r) => (r.Tipo_Consulta || '').split(',').map((s) => s.trim()).filter(Boolean).map(motivo), 'Fecha_Registro', 'Motivo');
  barras('bars-localidad', ordenadas(contar(conLoc, r => localidad(r.Localidad)), 8), { total: conLoc.length });
  document.getElementById('loc-help').textContent = `Solo ${conLoc.length} de ${state.leads.length} contactos dijeron de dónde son.`;
  barras('bars-categoria', ordenadas(contar(state.ases, r => (r.Categoria || 'Sin categoría').trim()), 8), { total: state.ases.length });
  porGrupo('bars-localidad', conLoc, (r) => localidad(r.Localidad), 'Fecha_Registro', 'Localidad');
  porGrupo('bars-categoria', state.ases, (r) => (r.Categoria || 'Sin categoría').trim(), 'Fecha', 'Categoría');
  const ICOL = ['var(--dn-1)', 'var(--dn-2)', 'var(--dn-4)'];
  const inter = ordenadas(contar(state.interes, r => (r.Estado || 'Sin estado').trim()), 8);
  document.getElementById('donut-interes').innerHTML = inter.length ? donutHTML(inter.map((r, i) => ({ label: r.label, value: r.value, color: ICOL[i] || 'var(--dn-gris)' })), { centro: 'personas', titulo: 'Interés en sepelio por estado', total: state.interes.length }) : '<p class="sin-datos">Todavía no hay datos.</p>';
  Drill.donut(document.querySelector('#donut-interes .donut'), (label) => verLista(`Interés en sepelio: ${label}`, state.interes.filter((r) => (r.Estado || 'Sin estado').trim() === label), 'Fecha', 'todo el historial'));
}

/* ====== CRM TABLE ====== */
const TABS = {
  ases: { data: () => state.ases, estadoField: 'Estado', filtro: 'Estado',
    columns: ['Fecha', 'Localidad', 'Categoria', 'Horario_Llamada', 'Estado'],
    headers: ['Fecha', 'Localidad', 'Categoría', 'Horario para llamar', 'Estado'] },
  emerg: { data: () => state.emerg, estadoField: 'Estado', filtro: 'Estado',
    columns: ['Fecha', 'Localidad', 'Estado', 'Atendido_Por', 'Fecha_Cierre'],
    headers: ['Fecha', 'Localidad', 'Estado', 'Atendido por', 'Cierre'] },
  interes: { data: () => state.interes, estadoField: 'Estado', filtro: 'Estado',
    columns: ['Fecha', 'Localidad', 'Estado', 'En_Ventas'],
    headers: ['Fecha', 'Localidad', 'Estado', 'En ventas'] },
  leads: { data: () => state.leads, estadoField: 'Temperatura', filtro: 'Temperatura',
    columns: ['Fecha_Registro', 'Localidad', 'Tipo_Consulta', 'Temperatura', 'Ultima_Interaccion'],
    headers: ['Primer contacto', 'Localidad', 'Motivo', 'Temperatura', 'Última vez'] },
};
let activeTab = 'ases';
let crmPage = 0;
const PAGE_SIZE = 25;

document.querySelectorAll('#crm-tabs button').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#crm-tabs button').forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', b === btn); });
    activeTab = btn.dataset.tab;
    crmPage = 0;
    document.getElementById('crm-search').value = '';
    document.getElementById('crm-estado').value = '';
    renderCrm();
  });
});
document.getElementById('crm-search').addEventListener('input', () => { crmPage = 0; renderCrm(); });
document.getElementById('crm-estado').addEventListener('change', () => { crmPage = 0; renderCrm(); });
document.getElementById('crm-prev').addEventListener('click', () => { if (crmPage > 0) { crmPage--; renderCrm(); } });
document.getElementById('crm-next').addEventListener('click', () => { crmPage++; renderCrm(); });

function badgeFor(value) {
  const v = String(value || '').trim();
  if (!v) return '';
  const k = norm(v);
  if (TEMPS[k]) return `<span class="badge ${k}">${TEMPS[k]}</span>`;
  const cls = k.includes('pendiente') ? 'urgente' : k === 'nuevo' ? 'nuevo' : k === 'contactado' ? 'convertido' : 'estado';
  return `<span class="badge ${cls}">${esc(v)}</span>`;
}
function celda(col, r) {
  const v = String(r[col] || '').trim();
  if (col === 'Temperatura' || col === 'Estado') return badgeFor(v);
  if (/^(Fecha|Fecha_Registro|Ultima_Interaccion|Fecha_Cierre)$/.test(col)) return v ? fechaCorta(v) : '';
  if (col === 'Localidad') return esc(localidad(v));
  if (col === 'Tipo_Consulta') return esc(v.split(',').map(s => s.trim()).filter(Boolean).map(motivo).join(', '));
  return esc(v);
}
const WA_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20.5l1.6-5.2A8.5 8.5 0 1 1 21 11.5z"/></svg>';

function renderCrm() {
  const tab = TABS[activeTab];
  let rows = tab.data();

  document.getElementById('crm-estado-label').textContent = tab.filtro;
  const estadoSel = document.getElementById('crm-estado');
  const distinct = [...new Set(rows.map(r => (r[tab.estadoField] || '').trim()).filter(Boolean))].sort();
  const prevVal = estadoSel.value;
  estadoSel.innerHTML = '<option value="">Todos</option>' + distinct.map(d => `<option value="${esc(d)}">${esc(TEMPS[d] || d)}</option>`).join('');
  if (distinct.includes(prevVal)) estadoSel.value = prevVal;

  const search = norm(document.getElementById('crm-search').value);
  const numero = /^[\d\s+-]+$/.test(search) ? digitos(search) : '';
  const estadoFilter = estadoSel.value;
  if (search) rows = rows.filter(r => norm(r.Nombre).includes(search) || norm(localidad(r.Localidad)).includes(search) || (numero && digitos(r.Telefono).includes(numero)));
  if (estadoFilter) rows = rows.filter(r => (r[tab.estadoField] || '').trim() === estadoFilter);

  rows = rows.slice().sort((a, b) => (parseFecha(b.Fecha || b.Fecha_Registro) || 0) - (parseFecha(a.Fecha || a.Fecha_Registro) || 0));

  const total = rows.length;
  const maxPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);
  if (crmPage > maxPage) crmPage = maxPage;
  const pageRows = rows.slice(crmPage * PAGE_SIZE, crmPage * PAGE_SIZE + PAGE_SIZE);

  document.querySelector('#crm-table thead').innerHTML = '<tr><th scope="col">Contacto</th>' + tab.headers.map(h => `<th scope="col">${h}</th>`).join('') + '<th scope="col">WhatsApp</th></tr>';
  const tbody = document.querySelector('#crm-table tbody');
  if (!pageRows.length) {
    tbody.innerHTML = `<tr><td colspan="${tab.headers.length + 2}" class="empty-msg">${search || estadoFilter ? 'Nada coincide con la búsqueda. Borrá el texto o elegí “Todos”.' : 'Todavía no hay registros en esta lista.'}</td></tr>`;
  } else {
    tbody.innerHTML = pageRows.map(r => {
      const nom = nombre(r.Nombre), d = digitos(r.Telefono);
      const solo = /^solo consult/i.test(r.Seguimiento || '') ? ' <span class="badge solo">Solo consultó</span>' : '';
      return `<tr><td class="who"><strong class="${nom ? '' : 'anon'}">${nom ? esc(nom) : 'Sin nombre'}</strong><span class="tel">${esc(telefono(r.Telefono))}</span>${solo}</td>` +
        tab.columns.map((c, i) => { const html = celda(c, r); return `<td data-label="${tab.headers[i]}"${html ? '' : ' class="vacio"'}>${html}</td>`; }).join('') +
        `<td class="act">${d.length >= 10 ? `<a class="wa" href="https://wa.me/${d}" target="_blank" rel="noopener noreferrer" aria-label="Escribir por WhatsApp a ${esc(nom || telefono(r.Telefono))}">${WA_ICON}<span>Escribir</span></a><button type="button" class="ver-chat" data-chat="${d}">Ver chat</button>` : ''}</td></tr>`;
    }).join('');
  }
  document.getElementById('crm-count').textContent = `${total} ${total === 1 ? 'contacto' : 'contactos'} · página ${crmPage + 1} de ${maxPage + 1}`;
  document.getElementById('crm-prev').disabled = crmPage === 0;
  document.getElementById('crm-next').disabled = crmPage >= maxPage;
}
document.getElementById('crm-table').addEventListener('click', e => { const b = e.target.closest('button[data-chat]'); if (b) irAlChat(b.dataset.chat); });
let yaAbierto = false;
try { yaAbierto = sessionStorage.getItem('werchow_unlocked') === '1'; } catch (e) {}
if (yaAbierto) unlock();

/* Anillo (05/12): parte de un total, 2 a 4 partes. Hueco de 2px entre partes, total en el centro, leyenda con número y %,
   detalle al pasar el mouse (title) y descripción para lectores de pantalla. Colores: variables CSS validadas (dataviz). */
function donutHTML(items, o) {
  o = o || {};
  const fmt = (n) => Number(n || 0).toLocaleString('es-AR');
  const xs = items.filter((i) => Number(i.value) > 0), total = o.total != null ? Number(o.total) : xs.reduce((t, i) => t + Number(i.value), 0);
  const pct = (v) => (total ? (v / total < 0.01 && v > 0 ? '<1' : String(Math.round((v / total) * 100))) : '0') + '%';
  const R = 52, C = 2 * Math.PI * R, gap = xs.length > 1 ? 2.2 : 0;
  let off = 0;
  const arcs = xs.map((i) => {
    const full = (Number(i.value) / (total || 1)) * C, len = Math.max(0.6, full - gap);
    const a = `<circle class="dn-arc" cx="60" cy="60" r="${R}" fill="none" stroke="${i.color}" stroke-width="16" stroke-dasharray="${len.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 60 60)"><title>${dnEsc(i.label)}: ${fmt(i.value)} (${pct(i.value)})</title></circle>`;
    off += full; return a;
  }).join('');
  const aria = (o.titulo ? o.titulo + ': ' : '') + items.map((i) => `${i.label} ${fmt(i.value)} (${pct(Number(i.value))})`).join(', ');
  return `<div class="donut"><svg viewBox="0 0 120 120" role="img" aria-label="${dnEsc(aria)}"><circle cx="60" cy="60" r="${R}" fill="none" class="dn-track" stroke-width="16"/>${arcs}`
    + `<text x="60" y="58" text-anchor="middle" class="dn-n">${fmt(total)}</text><text x="60" y="75" text-anchor="middle" class="dn-c">${dnEsc(o.centro || 'total')}</text></svg>`
    + `<ul class="dn-leg">${items.map((i) => `<li><i style="background:${i.color}"></i><span>${dnEsc(i.label)}</span><b>${fmt(i.value)}</b><small>${pct(Number(i.value))}</small></li>`).join('')}</ul></div>`;
}
function dnEsc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
