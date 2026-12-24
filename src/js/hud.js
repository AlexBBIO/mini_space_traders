// The stat strip, hint, world readout, route list and speed buttons.
let sig = '', infoSig = '';
const perMin = r => (r * tempoNow() * 60).toFixed(1);
const GSVG = ['<path d="M6 1 L11 10 H1 Z"/>', '<circle cx="6" cy="6" r="4.6"/>', '<rect x="1.6" y="1.6" width="8.8" height="8.8"/>', '<path d="M6 .5 L11 6 L6 11.5 L1 6 Z"/>', '<path d="M11 6 L8.5 10.3 H3.5 L1 6 L3.5 1.7 H8.5 Z"/>']
  .map((d, g) => `<svg width="12" height="12" viewBox="0 0 12 12" fill="var(--g${g})" aria-hidden="true">${d}</svg>`);
function syncHud() {
  $('s-cr').textContent = '◈' + G.credits; $('s-del').textContent = G.delivered; $('s-time').textContent = fmtT(G.t);
  syncShop();
  const hint = $('hint'); hint.hidden = !started || !!G.over || !(placing || !G.routes.length);
  hint.textContent = placing ? 'Click or tap a world to build the depot there. Esc cancels.' : 'Drag from a world to one that buys its goods';
  $('z-fit').disabled = !cam.manual;
  const hp = hover, it = !hp && hoverD ? `<b>${hoverD.name}</b> · dormant world${hoverD === G.next ? ' · next to join, selling ' + gn(hoverD.good) : ''}` : hp ? `<b>${hp.name}</b> · makes up to ${perMin(supplyRate(hp))} ${gn(hp.good)} a minute · ${hp.wants.length ? 'wants ' + hp.wants.map(g => perMin(demandRate(hp, g)) + ' ' + gn(g)).join(', ') + ' a minute' : 'buys nothing yet'} · in trouble at ${crit(hp)} open orders${hp.depot ? ` · depot holds ${hp.items.length} of ${DEPOT_CAP}` : ''}${G.sel && G.sel.stops.length > 2 && G.sel.stops.includes(hp) ? ` · right-click to take it off route ${G.sel.n}` : ''}` : '';
  if (it !== infoSig) { infoSig = it; $('info').innerHTML = it; }
  const s = G.routes.map(r => r.id + ':' + r.stops.length + ':' + shipsOn(r).length + ':' + trades(r) + ':' + r.stops.map(p => p.id + '.' + p.wants.join('') + (p.depot ? 'd' : '')).join(',')).join('|') + '/' + (G.sel ? G.sel.id : '') + '/' + G.reserve;
  if (s === sig) return syncLive(); sig = s;
  const chips = G.routes.map(r => { const n = shipsOn(r).length, ok = trades(r);
    return `<button class="chip${r === G.sel ? ' sel' : ''}${n && ok ? '' : ' idle'}" data-r="${r.id}" title="Select route ${r.n}"><i>${r.n}</i>${!ok ? 'no buyer' : n ? n + (n > 1 ? ' ships' : ' ship') : 'no ship'}</button>`; }).join('');
  let h = chips ? '<div class="route-list">' + chips + '</div>' : '';
  if (G.sel) { const r = G.sel, n = shipsOn(r).length;
    h += `<div class="panel"><b class="route-title">Route ${r.n}</b>
      <span class="stepper">Freighters <button data-act="minus" aria-label="Recall a freighter" title="Recall a freighter to the reserve. It needs ${REDEPLOY} seconds before it can fly again" ${n ? '' : 'disabled'}>−</button><b>${n}</b><button data-act="plus" aria-label="Assign a freighter" ${G.reserve ? '' : 'disabled'}>+</button></span>
      <div class="route-path"><span class="stops">${r.stops.map(p => r.stops.length > 2 ? `<button data-stop="${p.id}" title="Take ${p.name} off this route" aria-label="Take ${p.name} off this route">${p.name} <span aria-hidden="true">×</span></button>` : p.name).join(' → ')}</span>
        <button class="rm" data-act="remove">Remove route</button></div>
      <div class="live" id="rlive"></div></div>`; }
  const routes = $('routes'), scrollLeft = routes.querySelector('.route-list')?.scrollLeft || 0;
  routes.innerHTML = h;
  const list = routes.querySelector('.route-list');
  if (list && scrollLeft) list.scrollLeft = scrollLeft;
  liveSig = ''; liveT = 0; syncLive();
}
$('routes').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.r) { const r = G.routes.find(r => r.id === +b.dataset.r); G.sel = G.sel === r ? null : r; }
  else if (b.dataset.stop) { const p = G.sel && G.sel.stops.find(p => p.id === +b.dataset.stop); if (p) removeStop(G.sel, p); }
  else if (G.sel) { const a = b.dataset.act; if (a === 'plus') addShip(G.sel); else if (a === 'minus') removeShip(G.sel); else if (a === 'remove') removeRoute(G.sel); }
});
function setSpeed(v) { if (v) lastSpeed = v; speed = v; for (let i = 0; i < 4; i++) $('sp' + i).setAttribute('aria-pressed', i === v); }
for (let i = 0; i < 4; i++) $('sp' + i).addEventListener('click', () => setSpeed(i === 0 && speed === 0 ? lastSpeed : i));
