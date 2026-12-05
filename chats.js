/* ====== CHATS Y DERIVACIONES ======
   Los datos no están en esta página: se piden a un servicio que exige la clave de chats. */
const API_CRM = window.CRM_API || 'https://n8n.consultorarz.com/webhook/werchow-crm';
const CLAVE_KEY = 'werchow_clave_chats';
const POR_PAGINA = 30;
const TIPOS_AVISO = {
  guardia_sepelio: ['Guardia · emergencia', 'urgente'],
  ventas_sepelio: ['Ventas · sepelio', 'nuevo'],
  ventas_sepelio_cons: ['Ventas · sepelio (actualización)', 'nuevo'],
  ventas_adhesion: ['Ventas · afiliación', 'convertido'],
  ventas_adhesion_cons: ['Ventas · afiliación (actualización)', 'convertido'],
  ventas_interes_cons: ['Ventas · solo consultó', 'solo'],
};
const ENTREGA = { read: 'Leído', delivered: 'Entregado', sent: 'Enviado, sin confirmar entrega', accepted: 'En camino', failed: 'No se entregó', undelivered: 'No se entregó' };
const ADJUNTOS = { audio: 'Audio', image: 'Imagen', document: 'Documento', video: 'Video', sticker: 'Sticker', contacts: 'Contacto', interactive: 'Formulario', reaction: 'Reacción', edit: 'Mensaje editado', revoke: 'Mensaje borrado', unsupported: 'Mensaje no compatible', system: 'Aviso del sistema' };

const $id = id => document.getElementById(id);
const priv = { chats: { pagina: 0, q: '', pedido: 0 }, deriv: { pagina: 0, tipo: '', pedido: 0 }, hilo: 0, aviso: 0 };
let claveChats = '';
try { claveChats = sessionStorage.getItem(CLAVE_KEY) || ''; } catch (e) {}

const fechaJujuy = v => v ? new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Jujuy', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(v)).replace(',', '') : '';
const diaJujuy = v => new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Jujuy', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(v));
const horaJujuy = v => new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Jujuy', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(v));
/* texto de WhatsApp: se escapa primero y después se marcan negritas y enlaces */
const formatoWa = t => esc(t)
  .replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:)]/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`)
  .replace(/(^|[\s(])\*([^*\n]+)\*(?=$|[\s).,;:!?])/gm, '$1<strong>$2</strong>');
const insignia = tipo => { const [txt, cls] = TIPOS_AVISO[tipo] || [tipo, 'estado']; return `<span class="badge ${cls}">${esc(txt)}</span>`; };
const quien = r => `<strong class="${nombre(r.nombre) ? '' : 'anon'}">${nombre(r.nombre) ? esc(r.nombre) : 'Sin nombre'}</strong><span class="tel">${esc(telefono(r.telefono))}</span>`;
const botonWa = tel => `<a class="wa" href="https://wa.me/${digitos(tel)}" target="_blank" rel="noopener noreferrer">${WA_ICON}<span>Escribir</span></a>`;

async function pedir(cuerpo) {
  const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 20000);
  try {
    const res = await fetch(API_CRM, { method: 'POST', signal: corte.signal, cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-Clave': claveChats }, body: JSON.stringify(cuerpo) });
    if (res.status === 401 || res.status === 403) { cerrarClave('La clave no es correcta.'); throw new Error('clave'); }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const d = await res.json();
    if (!d.ok) throw new Error(d.error || 'sin datos');
    return d;
  } finally { clearTimeout(reloj); }
}
function falla(el, e, reintentar) {
  if (e.message === 'clave') return;
  el.innerHTML = '<div class="error-msg" role="alert">No se pudo cargar. Revise la conexión. <button type="button" class="link-btn">Reintentar</button></div>';
  el.querySelector('button').onclick = reintentar;
}

/* ---- clave ---- */
function cerrarClave(mensaje) {
  claveChats = '';
  try { sessionStorage.removeItem(CLAVE_KEY); } catch (e) {}
  ['chat-lista', 'chat-hilo', 'der-lista', 'der-detalle'].forEach(i => { $id(i).innerHTML = ''; });
  document.querySelectorAll('.privado').forEach(v => v.classList.add('cerrado'));
  document.querySelectorAll('.llave-err').forEach(e => { e.textContent = mensaje || ''; });
}
function abrirPrivado(vista) {
  const sec = $id('view-' + vista);
  if (!claveChats) { sec.classList.add('cerrado'); return; }
  sec.classList.remove('cerrado');
  if (vista === 'chats') cargarChats(); else cargarDerivaciones();
}
document.querySelectorAll('.llave').forEach(f => f.addEventListener('submit', e => {
  e.preventDefault();
  const v = f.querySelector('input').value.trim();
  if (!v) return;
  claveChats = v;
  try { sessionStorage.setItem(CLAVE_KEY, v); } catch (err) {}
  document.querySelectorAll('.llave input').forEach(i => { i.value = ''; });
  document.querySelectorAll('.llave-err').forEach(x => { x.textContent = ''; });
  document.querySelectorAll('.privado').forEach(s => s.classList.remove('cerrado'));
  abrirPrivado(f.dataset.vista);
  if (f.dataset.vista === 'chats' && priv.pendiente) { verChat(priv.pendiente); priv.pendiente = ''; }
}));
document.querySelectorAll('.cerrar-clave').forEach(b => b.addEventListener('click', () => cerrarClave('')));

function paginador(id, estado, total, cargar, palabra) {
  const max = Math.max(0, Math.ceil(total / POR_PAGINA) - 1), el = $id(id);
  el.innerHTML = `<span>${total} ${total === 1 ? palabra[0] : palabra[1]} · página ${estado.pagina + 1} de ${max + 1}</span><span><button type="button" data-p="-1"${estado.pagina ? '' : ' disabled'}>&larr; Anterior</button> <button type="button" data-p="1"${estado.pagina < max ? '' : ' disabled'}>Siguiente &rarr;</button></span>`;
  el.onclick = e => { const b = e.target.closest('button[data-p]'); if (!b) return; estado.pagina += +b.dataset.p; cargar(); };
}
function marcar(lista, attr, valor) { $id(lista).querySelectorAll('.item').forEach(b => b.setAttribute('aria-current', String(b.dataset[attr] === valor))); }

/* ---- chats ---- */
async function cargarChats() {
  const st = priv.chats, n = ++st.pedido, el = $id('chat-lista');
  el.setAttribute('aria-busy', 'true');
  if (!el.children.length) el.innerHTML = '<p class="cargando">Cargando chats…</p>';
  try {
    const d = await pedir({ op: 'chats', q: st.q, pagina: st.pagina });
    if (n !== st.pedido || !claveChats) return;
    el.innerHTML = d.filas.length ? d.filas.map(r => `<button type="button" class="item" data-tel="${esc(r.telefono)}"><span class="quien">${quien(r)}</span><span class="cuando">${fechaJujuy(r.ultimo)}</span><span class="resto">${esc(r.texto || '')}</span><span class="pie">${r.mensajes} ${r.mensajes === 1 ? 'mensaje' : 'mensajes'}${r.derivado ? ' <span class="badge nuevo">Derivado</span>' : ''}</span></button>`).join('')
      : `<p class="empty-msg">${st.q ? 'Nada coincide con la búsqueda.' : 'Todavía no hay chats.'}</p>`;
    paginador('chat-paginas', st, d.total, cargarChats, ['chat', 'chats']);
  } catch (e) { if (n === st.pedido) falla(el, e, cargarChats); }
  finally { el.removeAttribute('aria-busy'); }
}
async function verChat(tel) {
  const n = ++priv.hilo, el = $id('chat-hilo'), caja = $id('view-chats');
  caja.classList.add('abierto');
  el.innerHTML = '<p class="cargando">Cargando la conversación…</p>';
  marcar('chat-lista', 'tel', tel);
  try {
    const d = await pedir({ op: 'chat', telefono: tel });
    if (n !== priv.hilo || !claveChats) return;
    const hechos = [
      ...d.mensajes.map(m => ({ t: +new Date(m.fecha), m })),
      ...d.derivaciones.map(a => ({ t: +new Date(a.fecha), a })),
    ].sort((a, b) => a.t - b.t);
    let dia = '', html = '';
    hechos.forEach(({ m, a }) => {
      const f = (m || a).fecha, d2 = diaJujuy(f);
      if (d2 !== dia) { dia = d2; html += `<p class="dia">${esc(d2)}</p>`; }
      if (a) { html += `<button type="button" class="marca" data-aviso="${esc(a.id)}">${insignia(a.tipo)}<span>Aviso enviado ${horaJujuy(f)} · ver resumen</span></button>`; return; }
      const adj = ADJUNTOS[m.tipo] ? `<span class="adj">${ADJUNTOS[m.tipo]}</span>` : '';
      if (m.cliente || adj) html += `<div class="globo cliente"><span class="de">Cliente</span>${adj}<p>${formatoWa(m.cliente || '')}</p><span class="hora">${horaJujuy(f)}</span></div>`;
      html += m.agente ? `<div class="globo agente"><span class="de">Agente IA</span><p>${formatoWa(m.agente)}</p><span class="hora">${horaJujuy(f)}</span></div>` : '<p class="sin-resp">Sin respuesta registrada del Agente IA</p>';
    });
    el.innerHTML = `<header class="hilo-cab"><button type="button" class="volver">&larr; Volver</button><div class="quien">${quien(d)}</div>${botonWa(d.telefono)}</header>` +
      `<div class="hilo" tabindex="0" role="log" aria-label="Conversación">${d.total > d.mensajes.length ? `<p class="sin-resp">Se muestran los últimos ${d.mensajes.length} de ${d.total} mensajes.</p>` : ''}${html || '<p class="empty-msg">Este número no tiene mensajes guardados.</p>'}</div>`;
    const hilo = el.querySelector('.hilo');
    hilo.scrollTop = hilo.scrollHeight;
    if (window.matchMedia('(max-width:860px)').matches) { window.scrollTo(0, 0); el.querySelector('.volver').focus(); }
  } catch (e) { if (n === priv.hilo) falla(el, e, () => verChat(tel)); }
}
function irAlChat(tel) { goToView('chats'); if (claveChats) verChat(digitos(tel)); else priv.pendiente = digitos(tel); }

/* ---- derivaciones ---- */
async function cargarDerivaciones() {
  const st = priv.deriv, n = ++st.pedido, el = $id('der-lista');
  el.setAttribute('aria-busy', 'true');
  if (!el.children.length) el.innerHTML = '<p class="cargando">Cargando derivaciones…</p>';
  try {
    const d = await pedir({ op: 'derivaciones', tipo: st.tipo, pagina: st.pagina });
    if (n !== st.pedido || !claveChats) return;
    el.innerHTML = d.filas.length ? d.filas.map(r => `<button type="button" class="item" data-id="${esc(r.id)}"><span class="quien">${quien(r)}</span><span class="cuando">${fechaJujuy(r.fecha)}</span><span class="resto">${esc(r.texto || '')}</span><span class="pie">${insignia(r.tipo)}${r.contactado ? ' <span class="badge convertido">Contactado</span>' : ''}${/fail|undeliv/.test(r.estado || '') ? ' <span class="badge urgente">No se entregó</span>' : ''}</span></button>`).join('')
      : '<p class="empty-msg">No hay derivaciones de este tipo.</p>';
    paginador('der-paginas', st, d.total, cargarDerivaciones, ['derivación', 'derivaciones']);
  } catch (e) { if (n === st.pedido) falla(el, e, cargarDerivaciones); }
  finally { el.removeAttribute('aria-busy'); }
}
function textoAviso(a) {
  const p = a && typeof PLANTILLAS !== 'undefined' && PLANTILLAS[a.plantilla];
  if (!a) return '<p class="error-msg">No se pudo recuperar el texto de este aviso. Intente de nuevo.</p>';
  const valor = i => a.valores[i - 1] == null ? '' : a.valores[i - 1];
  if (!p) return `<div class="aviso">${a.valores.map(v => `<p>${esc(v)}</p>`).join('')}</div>`;
  const cuerpo = esc(p.cuerpo).replace(/\{\{(\d+)\}\}/g, (_, i) => `<strong>${esc(valor(+i))}</strong>`);
  return `<div class="aviso">${p.titulo ? `<p class="aviso-tit">${esc(p.titulo)}</p>` : ''}<p>${cuerpo}</p>${p.pie ? `<p class="aviso-pie">${esc(p.pie)}</p>` : ''}</div>`;
}
async function verAviso(id) {
  const n = ++priv.aviso, el = $id('der-detalle');
  $id('view-derivaciones').classList.add('abierto');
  el.innerHTML = '<p class="cargando">Cargando el aviso…</p>';
  marcar('der-lista', 'id', id);
  try {
    const d = await pedir({ op: 'derivacion', id });
    if (n !== priv.aviso || !claveChats) return;
    const a = d.aviso, destino = d.tipo.startsWith('guardia') ? 'la guardia' : 'ventas';
    const estado = a ? (ENTREGA[a.estado] || a.estado || '') : '';
    el.innerHTML = `<header class="hilo-cab"><button type="button" class="volver">&larr; Volver</button><div class="quien">${quien(d)}</div>${botonWa(d.telefono)}</header>` +
      `<div class="detalle">${insignia(d.tipo)}<dl><dt>Enviado a ${destino}</dt><dd>${fechaJujuy((a && a.enviado) || d.fecha)}</dd>` +
      (estado ? `<dt>Estado</dt><dd>${esc(estado)}${a.leido ? ' · ' + fechaJujuy(a.leido) : ''}</dd>` : '') +
      (d.contactado ? `<dt>Contactado</dt><dd>${fechaJujuy(d.contactado)}</dd>` : '') + '</dl>' +
      `<h2>Mensaje que llegó a ${destino}</h2>${textoAviso(a)}` +
      (d.notas.length ? `<h2>Respuestas del equipo</h2><ul class="notas">${d.notas.map(x => `<li><span>${fechaJujuy(x.fecha)}</span>${esc(x.texto)}</li>`).join('')}</ul>` : '') +
      `<button type="button" class="principal" data-chat="${esc(d.telefono)}">Ver la conversación completa</button></div>`;
    if (window.matchMedia('(max-width:860px)').matches) { window.scrollTo(0, 0); el.querySelector('.volver').focus(); }
  } catch (e) { if (n === priv.aviso) falla(el, e, () => verAviso(id)); }
}

$id('chat-lista').addEventListener('click', e => { const b = e.target.closest('.item'); if (b) verChat(b.dataset.tel); });
$id('der-lista').addEventListener('click', e => { const b = e.target.closest('.item'); if (b) verAviso(b.dataset.id); });
$id('chat-hilo').addEventListener('click', e => {
  if (e.target.closest('.volver')) { $id('view-chats').classList.remove('abierto'); return; }
  const m = e.target.closest('[data-aviso]');
  if (m) { goToView('derivaciones'); verAviso(m.dataset.aviso); }
});
$id('der-detalle').addEventListener('click', e => {
  if (e.target.closest('.volver')) { $id('view-derivaciones').classList.remove('abierto'); return; }
  const c = e.target.closest('[data-chat]');
  if (c) irAlChat(c.dataset.chat);
});
let espera;
$id('chat-buscar').addEventListener('input', e => { clearTimeout(espera); espera = setTimeout(() => { priv.chats.q = e.target.value.trim(); priv.chats.pagina = 0; if (claveChats) cargarChats(); }, 450); });
$id('der-tipos').addEventListener('click', e => {
  const b = e.target.closest('button[data-tipo]');
  if (!b) return;
  $id('der-tipos').querySelectorAll('button').forEach(x => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b); });
  priv.deriv.tipo = b.dataset.tipo; priv.deriv.pagina = 0; cargarDerivaciones();
});
/* al entrar a una de las dos secciones (o al volver a ellas) se pide lo último */
alCambiarVista = vista => {
  if (vista !== 'chats' && vista !== 'derivaciones') return;
  abrirPrivado(vista);
  if (vista === 'chats' && claveChats && priv.pendiente) { verChat(priv.pendiente); priv.pendiente = ''; }
};
$id('refresh-btn').addEventListener('click', () => { const v = document.querySelector('.privado.active'); if (v && claveChats) abrirPrivado(v.id.slice(5)); });
