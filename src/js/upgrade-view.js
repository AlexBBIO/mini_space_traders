// What the player sees of the upgrades: the weekly pick panel, the buttons for placing depots and wormholes, and wormholes on the map. The rules are in upgrades.js.
const ART = (d, more = '') => `<svg viewBox="0 0 44 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${d}${more}</svg>`;
const UPGRADE_VIEW = {
  hold: { name: 'Bigger holds', art: ART('<rect x="5" y="8" width="26" height="16" rx="3"/><path d="M36 10 L42 16 L36 22"/>', '<g stroke="none"><circle cx="12" cy="16" r="3" fill="var(--g1)"/><rect x="17" y="13.2" width="5.6" height="5.6" fill="var(--g2)"/><path d="M26.5 12.6 L29 18.6 H24 Z" fill="var(--g0)"/></g>'),
    text: () => `Every freighter carries ${G.cap + HOLD_STEP}, up from ${G.cap}. Worlds save up one more unit for busy spells.` },
  eng: { name: 'Faster engines', art: ART('<rect x="17" y="10" width="17" height="12" rx="3"/><path d="M38 12 L42 16 L38 20"/>', '<path d="M13 12 L2 16 L13 20 Z" fill="var(--star)" stroke="none"/>'),
    text: () => `Every freighter flies faster: trips take ${Math.round(100 * (1 - Math.sqrt(G.accel / (G.accel + ENGINE_STEP))))}% less time.` },
  depot: { name: 'Depot', art: ART('<circle cx="14" cy="16" r="8"/><rect x="25" y="10" width="15" height="12" rx="3"/><path d="M29 16 H36"/>'),
    text: () => `Build it at a world. Routes can hand goods over there, and that world can carry ${DEPOT_ORDERS} more orders.` },
  gate: { name: 'Wormhole', art: ART('<path d="M9 16 H35" stroke="var(--gate)" stroke-width="5" opacity=".45"/><ellipse cx="9" cy="16" rx="4.5" ry="11" stroke="var(--gate)"/><ellipse cx="35" cy="16" rx="4.5" ry="11" stroke="var(--gate)"/>'),
    text: () => `Link two worlds. Any freighter flying between them takes ${WORMHOLE_TIME} seconds, however far it is.` },
};
let pickShown = '', pickAt = 0;
function syncPick() { // called every frame with the rest of the HUD
  const show = started && G.offer && !G.over ? G.seed + G.week + G.offer : '';
  if (show === pickShown) return; pickShown = show; $('pick').hidden = !show; if (!show) return;
  $('pick').querySelector('.pick-cards').innerHTML = G.offer.map(k => { const u = UPGRADE_VIEW[k]; return `<button data-k="${k}">${u.art}<b>${u.name}</b><span>${u.text()}</span></button>`; }).join('');
  placing = false; pickAt = performance.now(); sfx('event'); $('pick').focus({ preventScroll: true }); // the panel takes the focus and not a card, so a key pressed as it appears cannot choose
}
$('pick').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || performance.now() - pickAt < 400) return; // nor can a click that was meant for the map
  const k = b.dataset.k; if (takeUpgrade(k) && k in G.kit) placing = k;
});
// The kit: depots and wormholes. A button starts placing, and the same mode picks one up again.
const placed = k => k === 'gate' ? G.gates.length : G.planets.filter(p => p.depot).length;
function syncKit() {
  for (const k of ['depot', 'gate']) { const b = $('place-' + k), n = G.kit[k]; b.disabled = !n && !placed(k); b.classList.toggle('ready', n > 0); b.lastElementChild.textContent = n ? n + ' to place' : placed(k) ? 'move' : 'none'; b.setAttribute('aria-pressed', placing === k); }
}
for (const k of ['depot', 'gate']) $('place-' + k).addEventListener('click', () => { placing = placing === k ? false : k; });
function placingHint() {
  const move = placed(placing) > 0;
  if (placing === 'depot') return (G.kit.depot ? 'Click a world to build a depot.' : '') + (move ? ' Click a depot to move it.' : '') + ' Esc cancels.';
  return (G.kit.gate ? 'Drag between two worlds or click a lane.' : '') + (move ? ' Click a wormhole to move it.' : '') + ' Esc cancels.';
}
function placeAt(x, y) { // a press on the map while placing. A wormhole can also start a drag from a world
  const p = planetAt(x, y);
  if (placing === 'depot') { if (p && p.depot) takeDepot(p); else if (p && buildDepot(p)) placing = G.kit.depot > 0 && placing; return; }
  if (p) { drag = { stops: [p], ext: null, gate: true }; return; }
  const near = G.gates.findIndex(w => curveNear(gatePts(w), x, y)); if (near >= 0) { takeGate(near); return; }
  const l = laneAt(x, y); if (l) placeGate(l.r.stops[l.k], l.r.stops[l.k + 1]);
}
function placeGate(a, b) { const i = gateAt(a, b); if (i >= 0) takeGate(i); else if (openGate(a, b)) placing = G.kit.gate > 0 && placing; }
// Wormholes on the map: a glowing lane with a mouth at each end
const worldById = id => G.planets.find(p => p.id === id), gatePts = w => segPts({ stops: [worldById(w.a), worldById(w.b)] }, 0);
const curveAt = (s, t) => { const u = 1 - t; return [u * u * s.ax + 2 * u * t * s.cx + t * t * s.bx, u * u * s.ay + 2 * u * t * s.cy + t * t * s.by]; };
const curveNear = (s, x, y) => { for (let i = 0; i <= 20; i++) { const [px, py] = curveAt(s, i / 20); if (Math.hypot(px - x, py - y) < 14) return true; } return false; };
function drawGates() {
  ctx.save(); ctx.strokeStyle = C.gate; ctx.lineCap = 'round';
  for (const w of G.gates) {
    const s = gatePts(w), L = Math.hypot(s.bx - s.ax, s.by - s.ay) || 1, U1 = Math.max(.7, U);
    const line = () => { ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.quadraticCurveTo(s.cx, s.cy, s.bx, s.by); ctx.stroke(); };
    ctx.globalAlpha = .2; ctx.lineWidth = 15 * U1; line();
    ctx.globalAlpha = .7; ctx.lineWidth = 7 * U1; ctx.setLineDash([1, 17 * U1]); ctx.lineDashOffset = CALM.matches ? 0 : -G.t * 26; line(); ctx.setLineDash([]);
    ctx.globalAlpha = 1; ctx.lineWidth = 2.2 * U1;
    for (const [id, end] of [[w.a, 0], [w.b, 1]]) { // each mouth stands just clear of its world, square to the lane
      const p = worldById(id), t = Math.min(.4, (pr * SCALE[p.level - 1] + 13) * U / L), [x, y] = curveAt(s, end ? 1 - t : t), [x2, y2] = curveAt(s, end ? 1 - t - .02 : t + .02);
      ctx.beginPath(); ctx.ellipse(x, y, 4 * U1, 11 * U1, Math.atan2(y2 - y, x2 - x), 0, 6.2832); ctx.stroke(); }
  }
  ctx.restore();
}
