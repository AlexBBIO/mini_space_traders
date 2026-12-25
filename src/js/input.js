// Keyboard, mouse and touch.
let delArm = null; // the route a first press of Delete has marked for removal
addEventListener('keydown', e => {
  if (!started || G.offer || e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON' && e.code === 'Space') return;
  if (e.code === 'Space') { e.preventDefault(); setSpeed(speed ? 0 : lastSpeed); }
  else if (['1', '2', '3'].includes(e.key)) setSpeed(+e.key);
  else if (G.sel && (e.key === '+' || e.key === '=')) addShip(G.sel);
  else if (G.sel && e.key === '-') removeShip(G.sel);
  else if (G.sel && (e.key === 'Delete' || e.key === 'Backspace')) { const now = performance.now(); // a second press within three seconds, so a stray key cannot close a route
    if (delArm && delArm.r === G.sel && now - delArm.at < 3000) { delArm = null; removeRoute(G.sel); } else { delArm = { r: G.sel, at: now }; toast(`Press ${e.key === 'Delete' ? 'Delete' : 'Backspace'} again to remove route ${G.sel.n}.`); } }
  else if (e.key === 'Escape') { G.sel = null; placing = false; }
});

function planetAt(x, y) { let best = null, bd = pr * U + 11; for (const p of G.planets) { const d = Math.hypot(sx(p.x) - x, sy(p.y) - y); if (d < bd) { bd = d; best = p; } } return best; }
function dormantAt(x, y) { let best = null, bd = 14; for (const p of G.dormant) { const d = Math.hypot(sx(p.x) - x, sy(p.y) - y); if (d < bd) { bd = d; best = p; } } return best; }
function routeAt(x, y) {
  const l = laneAt(x, y); return l ? l.r : null;
}
function laneAt(x, y) { // the route leg under the pointer
  let best = null, bd = 12;
  for (const r of G.routes) for (let k = 0; k < r.stops.length - 1; k++) { const s = segPts(r, k);
    for (let i = 0; i <= 14; i++) { const t = i / 14, u = 1 - t, d = Math.hypot(u * u * s.ax + 2 * u * t * s.cx + t * t * s.bx - x, u * u * s.ay + 2 * u * t * s.cy + t * t * s.by - y);
      if (d < bd) { bd = d; best = { r, k }; } } }
  return best;
}
const pos = e => { const b = cv.getBoundingClientRect(); mouse.x = e.clientX - b.left; mouse.y = e.clientY - b.top; };
const ptrs = new Map(); let pan = null, pinch = null, lastPtr = '', pull2 = null; // pull2: a lane being dragged out to a world, to add it as a stop
const pullOk = p => pull2 && p && G.routes.includes(pull2.r) && !pull2.r.stops.includes(p) && pull2.r.stops.length < MAX_STOPS;
function addDragStop(p) {
  if (!drag || !p || drag.stops.includes(p) || drag.ext?.stops.includes(p)) return;
  if (drag.gate) { drag.stops = [drag.stops[0], p]; return; } // a wormhole links the first world and the latest one
  const max = drag.ext ? MAX_STOPS - drag.ext.stops.length + 1 : MAX_STOPS;
  if (drag.stops.length < max) drag.stops.push(p);
}
const gap = () => { const [a, b] = [...ptrs.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
cv.addEventListener('pointerdown', e => {
  lastPtr = e.pointerType; if (!started || G.over || e.button === 2) return; pos(e); ptrs.set(e.pointerId, { x: mouse.x, y: mouse.y });
  if (ptrs.size === 2) { drag = null; pan = null; pull2 = null; pinch = gap(); return; }
  if (placing) { placeAt(mouse.x, mouse.y); if (drag) cv.setPointerCapture(e.pointerId); return; }
  const p = planetAt(mouse.x, mouse.y);
  if (p) { cv.setPointerCapture(e.pointerId); const r = G.sel; let ext = null, atStart = false;
    if (r && r.stops.length < MAX_STOPS) { if (r.stops[r.stops.length - 1] === p) ext = r; else if (r.stops[0] === p) { ext = r; atStart = true; } }
    drag = { stops: [p], ext, atStart }; return; }
  const l = laneAt(mouse.x, mouse.y);
  if (l) { pull2 = { r: l.r, k: l.k, x: mouse.x, y: mouse.y, moved: false }; cv.setPointerCapture(e.pointerId); } else { pan = { x: mouse.x, y: mouse.y, moved: 0 }; cv.setPointerCapture(e.pointerId); }
});
cv.addEventListener('pointermove', e => {
  pos(e); if (!started) return; if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: mouse.x, y: mouse.y });
  if (pinch && ptrs.size === 2) { const g = gap(); zoomAt(g.x, g.y, g.d / pinch.d); if (cam.manual) { cam.cx += g.x - pinch.x; cam.cy += g.y - pinch.y; } pinch = g; return; }
  if (pan) { const dx = mouse.x - pan.x, dy = mouse.y - pan.y; pan.moved += Math.abs(dx) + Math.abs(dy); pan.x = mouse.x; pan.y = mouse.y;
    if (pan.moved > 5) { cam.manual = true; cam.cx += dx; cam.cy += dy; cv.style.cursor = 'grabbing'; } return; }
  hover = planetAt(mouse.x, mouse.y);
  if (pull2 && Math.hypot(mouse.x - pull2.x, mouse.y - pull2.y) > 6) pull2.moved = true;
  hoverD = hover ? null : dormantAt(mouse.x, mouse.y);
  cv.style.cursor = hover || routeAt(mouse.x, mouse.y) ? 'pointer' : 'grab';
  addDragStop(hover);
});
function drop() { if (!drag) return; const d = drag; drag = null;
  if (d.stops.length < 2) return; if (d.gate) placeGate(...d.stops); else if (d.ext) extendRoute(d.ext, d.stops.slice(1), d.atStart); else createRoute(d.stops); }
function pointerEnd(e, cancel) {
  ptrs.delete(e.pointerId);
  if (pinch) { if (ptrs.size < 2) pinch = null; return; }
  if (pan) { if (pan.moved <= 5 && !cancel) G.sel = null; pan = null; return; }
  if (pull2) {
    const l = pull2; pull2 = null;
    if (cancel || !G.routes.includes(l.r)) return;
    G.sel = l.r;
    if (l.moved) { pos(e); const p = planetAt(mouse.x, mouse.y); if (p && !l.r.stops.includes(p)) insertStop(l.r, l.k, p); }
    return;
  }
  if (cancel) drag = null;
  else if (drag) { pos(e); addDragStop(planetAt(mouse.x, mouse.y)); drop(); }
}
cv.addEventListener('contextmenu', e => { e.preventDefault(); if (!started || G.over || lastPtr === 'touch') return; // right-click a world on the selected route to take it off (a long press on a touch screen does nothing: use the route panel)
  pos(e); drag = null; pull2 = null; const p = planetAt(mouse.x, mouse.y); if (p && G.sel && G.sel.stops.includes(p)) removeStop(G.sel, p); });
cv.addEventListener('pointerup', e => pointerEnd(e, false)); cv.addEventListener('pointercancel', e => pointerEnd(e, true));
cv.addEventListener('pointerleave', () => { if (!drag) hover = null; hoverD = null; });
cv.addEventListener('wheel', e => { if (!started) return; e.preventDefault(); pos(e); zoomAt(mouse.x, mouse.y, Math.exp(-e.deltaY * (e.ctrlKey ? .012 : .0016))); }, { passive: false });
const midZoom = f => zoomAt(viewRight / 2, (viewTop + viewBot) / 2, f);
$('z-in').addEventListener('click', () => midZoom(1.35)); $('z-out').addEventListener('click', () => midZoom(1 / 1.35));
$('z-fit').addEventListener('click', () => { if (cam.manual) { cam.manual = false; cam.fast = 45; } });
