/* Detalle tocable (05/12): barras, anillos y gráficos abren la lista de quién está detrás de cada número.
   <dialog> modal: Escape y el gesto "atrás" de Android lo cierran. Al entrar a una persona, "back()" reabre la lista. */
(() => {
'use strict';
const css = `.drill{--l:var(--line,var(--border,#ddd));--m:var(--muted,var(--ink-3,#666));width:min(560px,100vw);max-width:100vw;max-height:88dvh;padding:0;border:1px solid var(--l);border-radius:18px;background:var(--surface,#fff);color:var(--ink,#222)}
.drill[open]{display:flex;flex-direction:column}.drill::backdrop{background:rgba(8,10,20,.55)}
.drill header{display:flex;gap:12px;align-items:center;padding:14px 16px;border-bottom:1px solid var(--l)}
.drill h2{margin:0;font-size:17px;line-height:1.25}.drill header p{margin:2px 0 0;font-size:13px;color:var(--m)}
.drill .dr-x{font:inherit;font-weight:700;font-size:14px;min-height:44px;padding:0 14px;border-radius:12px;border:1px solid var(--l);background:transparent;color:inherit;cursor:pointer;flex:none}
.drill ul{list-style:none;margin:0;padding:6px 8px 12px;overflow:auto;overscroll-behavior:contain}
.drill li button{display:block;width:100%;text-align:left;font:inherit;color:inherit;background:transparent;border:0;border-bottom:1px solid var(--l);padding:12px 36px 12px 10px;cursor:pointer;position:relative;min-height:56px}
.drill li button::after{content:"›";position:absolute;right:12px;top:50%;transform:translateY(-50%);font-size:24px;color:var(--m)}
.drill li button:hover{background:color-mix(in srgb,var(--ink,#222) 6%,transparent)}
.drill b{display:block;font-size:15px}.drill small{display:block;font-size:12.5px;color:var(--m)}.drill span{display:block;font-size:13.5px;margin-top:3px;overflow-wrap:anywhere}
.drill .dr-msg{padding:28px 16px;text-align:center;color:var(--m)}
.tap{cursor:pointer;border-radius:8px}.tap:hover{background:color-mix(in srgb,var(--ink,#222) 7%,transparent)}
.dn-leg li.tapli,.bars li.tapli{display:block;padding:0}
.tapbtn{width:100%;font:inherit;color:inherit;text-align:left;background:transparent;border:0;cursor:pointer;border-radius:8px}
.dn-leg .tapbtn{display:grid;grid-template-columns:12px 1fr auto 3.2em 12px;gap:8px;align-items:center;min-height:36px;padding:0 4px}
.bars .tapbtn{display:grid;grid-template-columns:minmax(96px,168px) minmax(0,1fr) 76px;align-items:center;gap:12px;min-height:44px;padding:4px 8px}
@media (max-width:520px){.bars .tapbtn{grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;padding:6px 8px}}
.dn-leg .tapbtn::after{content:"›";color:var(--muted,#666);font-size:18px}.dn-arc.tap:hover{background:none;opacity:.8}
.tap-hint{font-size:12.5px;color:var(--muted,var(--ink-3,#666));margin:8px 0 0}
.drill-volver{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(86px + env(safe-area-inset-bottom));z-index:90;font:inherit;font-weight:700;min-height:48px;padding:0 20px;border-radius:999px;border:0;background:#1a2140;color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.35);cursor:pointer}`;
const st = document.createElement('style'); st.textContent = css; document.head.append(st);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let dlg, last = null, pending = false, seq = 0;
function box() {
  if (dlg) return dlg;
  dlg = document.createElement('dialog'); dlg.className = 'drill'; dlg.setAttribute('aria-labelledby', 'drTit');
  dlg.innerHTML = '<header><button type="button" class="dr-x">← Volver</button><div><h2 id="drTit"></h2><p aria-live="polite"></p></div></header><ul></ul>';
  document.body.append(dlg);
  dlg.querySelector('.dr-x').onclick = () => dlg.close();
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  return dlg;
}
async function open(spec) {
  const d = box(), my = ++seq, p = d.querySelector('p'), ul = d.querySelector('ul');
  last = spec; pending = false;
  d.querySelector('h2').textContent = spec.title; p.textContent = spec.sub || '';
  ul.innerHTML = '<li class="dr-msg">Buscando…</li>';
  if (!d.open) d.showModal();
  try {
    const items = await spec.load((t) => { if (my === seq) ul.innerHTML = `<li class="dr-msg">${esc(t)}</li>`; });
    if (my !== seq) return;
    const n = items.length, u = spec.unit || ['persona', 'personas'];
    p.textContent = `${n} ${n === 1 ? u[0] : u[1]}${spec.sub ? ' · ' + spec.sub : ''}`;
    ul.innerHTML = n ? items.slice(0, 300).map((x, i) => `<li><button type="button" data-i="${i}"><b>${esc(x.name || 'Sin nombre')}</b><small>${esc([x.phone, x.when].filter(Boolean).join(' · '))}</small>${x.text ? `<span>${esc(x.text)}</span>` : ''}</button></li>`).join('') + (n > 300 ? '<li class="dr-msg">Se muestran los primeros 300.</li>' : '')
      : '<li class="dr-msg">No hay nadie para mostrar.</li>';
    ul.onclick = (e) => { const b = e.target.closest('button[data-i]'); if (!b) return; pending = true; d.close(); spec.pick(items[+b.dataset.i]); };
    ul.scrollTop = 0;
  } catch (e) { console.error(e); if (my === seq) { ul.innerHTML = `<li class="dr-msg">${esc(e.aviso || 'No pudimos cargar la lista. Volvé y probá de nuevo.')}</li>`; p.textContent = spec.sub || ''; } }
}
function back() { if (pending && last) open(last); }
function reset() { pending = false; seq++; if (dlg && dlg.open) dlg.close(); document.querySelector('.drill-volver')?.remove(); }
/* Para pantallas sin ficha lateral: botón flotante para volver a la lista */
function floating() {
  document.querySelector('.drill-volver')?.remove();
  const b = document.createElement('button'); b.type = 'button'; b.className = 'drill-volver'; b.textContent = '← Volver a la lista';
  b.onclick = () => { b.remove(); back(); }; document.body.append(b);
}
function tap(el, label, fn) {
  if (!el || el.dataset.tapped) return; el.dataset.tapped = '1';
  if (el.tagName === 'LI') {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tapbtn tap'; b.append(...el.childNodes); el.append(b); el.classList.add('tapli'); b.onclick = fn;
    return;
  }
  el.classList.add('tap'); el.addEventListener('click', fn);
  if (el.tagName !== 'BUTTON' && el.tagName !== 'A' && el.tagName !== 'circle') { el.setAttribute('role', 'button'); el.tabIndex = 0; el.title = label; el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } }); }
}
/* anillo: la leyenda es el control accesible; la porción también se puede tocar */
function donut(root, fn) {
  if (!root) return;
  const arcs = [...root.querySelectorAll('.dn-arc')];
  root.querySelectorAll('.dn-leg li').forEach((li) => {
    const label = li.querySelector('span').textContent;
    if (li.querySelector('b').textContent === '0') return;
    const arc = arcs.find((a) => a.textContent.startsWith(label + ':'));
    tap(li, 'Ver ' + label, () => fn(label)); if (arc) tap(arc, label, () => fn(label));
  });
}
/* gráficos de Chart.js */
function chart(options, canvas, fn) {
  canvas.style.cursor = 'pointer';
  const h = canvas.closest('div');
  if (h && !h.nextElementSibling?.classList.contains('tap-hint')) h.insertAdjacentHTML('afterend', '<p class="tap-hint">Tocá una barra o un punto para ver quiénes escribieron.</p>');
  return { ...options, onClick: (e, _x, c) => { const p = c.getElementsAtEventForMode(e, 'index', { intersect: false }, true); if (p.length) fn(p[0].index); } };
}
window.Drill = { open, back, reset, floating, tap, donut, chart };
})();
