// Drawing the map.
const ORDER = [3, 4, 2, 5, 1, 6, 0, 7];
const STARS = Array.from({ length: 110 }, () => [Math.random(), Math.random(), Math.random()]);

function glyph(kind, x, y, r, hollow) {
  ctx.beginPath();
  if (kind === 0) { ctx.moveTo(x, y - r * 1.15); ctx.lineTo(x + r * 1.1, y + r * .8); ctx.lineTo(x - r * 1.1, y + r * .8); }
  else if (kind === 1) ctx.arc(x, y, r, 0, 6.2832);
  else if (kind === 2) ctx.rect(x - r * .88, y - r * .88, r * 1.76, r * 1.76);
  else if (kind === 3) { ctx.moveTo(x, y - r * 1.25); ctx.lineTo(x + r * 1.05, y); ctx.lineTo(x, y + r * 1.25); ctx.lineTo(x - r * 1.05, y); }
  else for (let i = 0; i < 6; i++) { const a = i * 1.0472; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r * 1.12); }
  ctx.closePath(); if (hollow) { ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.stroke(); } else ctx.fill();
}
function laneOffsets() { // routes sharing a planet pair run side by side
  const m = new Map();
  for (const r of G.routes) { r.off = [];
    for (let k = 0; k < r.stops.length - 1; k++) { const a = r.stops[k].id, b = r.stops[k + 1].id, key = a < b ? a + '-' + b : b + '-' + a;
      if (!m.has(key)) m.set(key, []); m.get(key).push([r, k]); } }
  for (const l of m.values()) l.forEach(([r, k], i) => r.off[k] = (i - (l.length - 1) / 2) * 7 * U);
}
function segPts(r, k) {
  let a = r.stops[k], b = r.stops[k + 1]; const flip = a.id > b.id; if (flip) [a, b] = [b, a];
  const ax = sx(a.x), ay = sy(a.y), bx = sx(b.x), by = sy(b.y), d = Math.hypot(bx - ax, by - ay) || 1, o = (r.off && r.off[k]) || 0, nx = -(by - ay) / d * o, ny = (bx - ax) / d * o; // a route drawn this frame has no side-by-side offset yet
  const c = bend(a, b);
  return { ax: ax + nx, ay: ay + ny, bx: bx + nx, by: by + ny, cx: sx(c.cx) + nx, cy: sy(c.cy) + ny, nx, ny };
}

function render() {
  const now = performance.now(), ko = G.over ? (now - G.overAt) / 1000 : -1; // ko: seconds since trade collapsed
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
  if (ko >= 0 && ko < .5 && !CALM.matches) { const m = 7 * (1 - ko / .5) ** 2; ctx.translate((Math.random() - .5) * 2 * m, (Math.random() - .5) * 2 * m); } // a short jolt as it goes
  ctx.fillStyle = C.line; for (const [a, b, c] of STARS) ctx.fillRect(a * W, b * H, c < .2 ? 2 : 1, c < .2 ? 2 : 1);
  // spiral-arm dust, the galactic core, and the dormant worlds the network has not reached yet
  ctx.fillStyle = C.muted; for (const d of G.dust) { const x = sx(Math.cos(d.ang) * d.r), y = sy(Math.sin(d.ang) * d.r); if (x < 0 || x > W || y < 0 || y > H) continue; ctx.globalAlpha = d.a * .75; ctx.fillRect(x, y, d.s, d.s); }
  ctx.fillStyle = C.star; for (const [k, a] of [[1.5, .07], [1.1, .09], [.75, .12], [.45, .2], [.2, .9]]) { ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(cam.cx, cam.cy, CORE * k * cam.s, 0, 6.2832); ctx.fill(); }
  ctx.globalAlpha = 1; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const d of G.dormant) { const x = sx(d.x), y = sy(d.y); if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue; const nx = d === G.next, k = Math.max(.75, U);
    ctx.fillStyle = C.bg; ctx.strokeStyle = nx ? C.g[d.good] : C.lane; ctx.lineWidth = nx ? 2 : 1.3; ctx.beginPath(); ctx.arc(x, y, (nx ? 7 : 4.5) * k, 0, 6.2832); ctx.fill(); ctx.stroke();
    if (nx) { ctx.fillStyle = C.g[d.good]; glyph(d.good, x, y, 3 * k); ctx.setLineDash([3, 4]); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(x, y, (13 + Math.sin(G.t * 3) * 1.5) * k, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]); }
    if (nx || d === hoverD) { ctx.font = '600 10px Figtree, system-ui, sans-serif'; ctx.fillStyle = C.muted; ctx.fillText(nx ? d.name + ' · next to join' : d.name, x, y + 20 * k + 4); } }
  // lanes
  drawGates(); laneOffsets(); ctx.lineCap = 'round';
  const selectedRoute = pull2 ? pull2.r : G.sel;
  for (const pass of [0, 1]) for (const r of G.routes) { const sel = r === selectedRoute; if (sel !== !!pass) continue;
    ctx.globalAlpha = sel || !selectedRoute ? 1 : .38; ctx.strokeStyle = sel ? C.ink : C.lane; ctx.lineWidth = (sel ? 3.5 : 2) * Math.max(.7, U); ctx.beginPath();
    for (let k = 0; k < r.stops.length - 1; k++) { const s = segPts(r, k); ctx.moveTo(s.ax, s.ay); ctx.quadraticCurveTo(s.cx, s.cy, s.bx, s.by); } ctx.stroke();
    const s = segPts(r, 0), mx = (s.ax + 2 * s.cx + s.bx) / 4, my = (s.ay + 2 * s.cy + s.by) / 4;
    ctx.fillStyle = sel ? C.ink : C.bg; ctx.globalAlpha = 1; const B = Math.max(.8, U); ctx.beginPath(); ctx.arc(mx, my, 7.5 * B, 0, 6.2832); ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = sel ? C.bg : C.ink; ctx.font = `700 ${10 * B}px Figtree, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(r.n, mx, my + .5);
  }
  if (pull2 && pull2.moved && G.routes.includes(pull2.r) && pull2.k < pull2.r.stops.length - 1) { const a = pull2.r.stops[pull2.k], b = pull2.r.stops[pull2.k + 1], ok = pullOk(hover), mx = ok ? sx(hover.x) : mouse.x, my = ok ? sy(hover.y) : mouse.y;
    ctx.strokeStyle = pull2.r.stops.length >= MAX_STOPS ? C.danger : C.ink; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(sx(a.x), sy(a.y)); ctx.lineTo(mx, my); ctx.lineTo(sx(b.x), sy(b.y)); ctx.stroke(); ctx.setLineDash([]); }
  if (drag) { const bad = drag.gate ? !G.kit.gate : !drag.ext && G.licences <= 0;
    ctx.strokeStyle = bad ? C.danger : drag.gate ? C.gate : C.ink; ctx.lineWidth = 2.5; ctx.setLineDash([6, 6]); ctx.beginPath();
    drag.stops.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](sx(p.x), sy(p.y))); ctx.lineTo(mouse.x, mouse.y); ctx.stroke(); ctx.setLineDash([]); }
  // freighters (drawn under the worlds, so a docked freighter tucks in behind its world)
  const rows = G.cap > 8 ? 3 : 2, cols = Math.ceil(G.cap / rows), L = cols * 5.4 + 3, hh = rows * 2.9 + .2;
  for (const s of G.ships) {
    const leg = s.state === 'fly' && s.prev !== s.idx ? segPts(s.route, Math.min(s.prev, s.idx)) : null, a = leg && s.route.stops[s.prev], b = leg && s.route.stops[s.idx];
    const at = (wx, wy) => { let x = sx(wx), y = sy(wy); // a point on its lane, moved aside where routes run side by side
      if (leg) { const f = Math.min(1, Math.min(Math.hypot(wx - a.x, wy - a.y), Math.hypot(wx - b.x, wy - b.y)) * cam.s / 26); x += leg.nx * f; y += leg.ny * f; } return [x, y]; };
    const [x, y] = at(s.x, s.y), n = s.trail.length;
    if (n) { ctx.strokeStyle = C.star; ctx.lineCap = 'butt'; let [px, py] = at(s.trail[0][0], s.trail[0][1]); // a fading wake behind it: long at full speed, short near a world
      for (let i = 1; i <= n; i++) { const [qx, qy] = i < n ? at(s.trail[i][0], s.trail[i][1]) : [x, y]; ctx.globalAlpha = .6 * (i / n) ** 1.4; ctx.lineWidth = (1 + 3.5 * i / n) * U;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(qx, qy); ctx.stroke(); px = qx; py = qy; }
      ctx.globalAlpha = 1; ctx.lineCap = 'round'; }
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(Math.sin(s.face) * cam.ay, Math.cos(s.face) * cam.ax)); ctx.scale(U, U);
    s.glow += (s.burn - s.glow) * .18; if (s.glow > .02) { const f = s.glow * (.82 + .18 * Math.sin(now * .05 + s.x)); // the drive plume, flickering
      ctx.fillStyle = C.star; ctx.globalAlpha = .22 * s.glow; ctx.beginPath(); ctx.arc(-L / 2 - 7, 0, 12 * f, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = .95 * s.glow; ctx.beginPath(); ctx.moveTo(-L / 2 - 2, -3); ctx.quadraticCurveTo(-L / 2 - 8 * f, -2.6, -L / 2 - 17 * f, 0); ctx.quadraticCurveTo(-L / 2 - 8 * f, 2.6, -L / 2 - 2, 3); ctx.fill(); ctx.globalAlpha = 1; }
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.moveTo(-L / 2, -2.6); ctx.lineTo(-L / 2 - 3, -3.8); ctx.lineTo(-L / 2 - 3, 3.8); ctx.lineTo(-L / 2, 2.6); ctx.fill(); // engine bell
    ctx.fillStyle = C.bg; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.roundRect(-L / 2, -hh, L, hh * 2, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.ink;
    ctx.beginPath(); ctx.moveTo(L / 2 + .5, -4.5); ctx.lineTo(L / 2 + 6, 0); ctx.lineTo(L / 2 + .5, 4.5); ctx.fill();
    s.cargo.forEach((c, i) => { ctx.fillStyle = C.g[c.g]; glyph(c.g, -L / 2 + 4.2 + Math.floor(i / rows) * 5.4, (i % rows - (rows - 1) / 2) * 5.4, 2.05); });
    ctx.restore();
  }
  // planets
  for (const p of G.planets) {
    const P = pr * SCALE[p.level - 1];
    const x = sx(p.x), y = sy(p.y), age = G.t - p.born, pop = Math.min(1, age / .5), R = P * (0.4 + 0.6 * pop);
    ctx.save(); ctx.translate(x, y); ctx.scale(U, U); ctx.translate(-x, -y); // everything about this world is drawn at the current scale
    const ga = G.t - p.grewAt; if (ga < 1.6) { ctx.globalAlpha = 1 - ga / 1.6; ctx.strokeStyle = C.g[p.good]; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, P + ga * 34, 0, 6.2832); ctx.stroke(); ctx.globalAlpha = 1; } // a ring when it grows, as when it joined
    if (age < 1.6) { ctx.globalAlpha = 1 - age / 1.6; ctx.strokeStyle = C.g[p.good]; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, P + age * 34, 0, 6.2832); ctx.stroke(); ctx.globalAlpha = 1; }
    if (G.rush && G.rush.p === p) { ctx.strokeStyle = C.g[G.rush.g]; ctx.lineWidth = 2; ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.arc(x, y, P + 19 + Math.sin(G.t * 4) * 1.5, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.g[G.rush.g]; ctx.font = '700 10px Figtree, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('PAYS ×2', x, y - P - 28); }
    if (G.crunch && G.crunch.p === p) { ctx.strokeStyle = C.danger; ctx.lineWidth = 2; ctx.setLineDash([2, 5]); ctx.beginPath(); ctx.arc(x, y, P + 19 + Math.sin(G.t * 4) * 1.5, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.danger; ctx.font = '700 10px Figtree, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('OUTPUT DOWN', x, y - P - 28); }
    p.news = p.news.filter(n => G.t - n.t < NEW_T); const nw = p.news[p.news.length - 1];
    if (nw) { const left = Math.min(1, (NEW_T - (G.t - nw.t)) / 3), busy = (G.rush && G.rush.p === p) || (G.crunch && G.crunch.p === p); ctx.strokeStyle = ctx.fillStyle = C.g[nw.g]; // a change in what it wants: rings in that good's colour and a label, for half a minute
      for (let i = 0; i < 2; i++) { const ph = (performance.now() / 1500 + i * .5) % 1; ctx.globalAlpha = (1 - ph) * .9 * left; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, P + 5 + ph * 30, 0, 6.2832); ctx.stroke(); }
      ctx.globalAlpha = left; ctx.font = '700 10px Figtree, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const txt = nw.more ? 'WANTS MORE' : 'NOW BUYS', w = ctx.measureText(txt).width, ly = y - P - (busy ? 41 : 28);
      ctx.fillText(txt, x - 7, ly); glyph(nw.g, x + w / 2 + 1, ly - .5, 4); ctx.globalAlpha = 1; }
    ctx.fillStyle = C.bg; ctx.beginPath(); ctx.arc(x, y, R + 2.5, 0, 6.2832); ctx.fill();
    ctx.fillStyle = C.g[p.good]; ctx.beginPath(); ctx.arc(x, y, R, 0, 6.2832); ctx.fill();
    ctx.fillStyle = C.bg; // one glyph on the world for each unit it makes
    if (p.level === 1) glyph(p.good, x, y, R * .42); else if (p.level === 2) { glyph(p.good, x - R * .36, y, R * .29); glyph(p.good, x + R * .36, y, R * .29); }
    else { glyph(p.good, x, y - R * .38, R * .27); glyph(p.good, x - R * .4, y + R * .28, R * .27); glyph(p.good, x + R * .4, y + R * .28, R * .27); }
    if (ping && ping.p === p) { const age = (performance.now() - ping.at) / 1000; if (age > 4) ping = null; else { ctx.strokeStyle = C.ink; // rings spreading out from the world a notification pointed at
      for (let i = 0; i < 2; i++) { const ph = (age * .9 + i * .5) % 1; ctx.globalAlpha = (1 - ph) * Math.min(1, 4 - age); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, R + 6 + ph * 34 * Math.max(.75, U), 0, 6.2832); ctx.stroke(); } ctx.globalAlpha = 1; } }
    if (selectedRoute && selectedRoute.stops.includes(p)) { ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, R + 3.5, 0, 6.2832); ctx.stroke(); }
    if (p === hover || (drag && drag.stops.includes(p))) { ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, R + 3.5, 0, 6.2832); ctx.stroke(); }
    for (const q of drag ? drag.stops : hover ? [hover] : []) if (q !== p && p.wants.includes(q.good)) { ctx.strokeStyle = C.g[q.good]; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, P + 17, 0, 6.2832); ctx.stroke(); }
    if (p.over > 0) { ctx.strokeStyle = C.danger; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(x, y, P + 3.5, -1.5708, -1.5708 + p.over * 6.2832); ctx.stroke(); }
    const ts = Math.max(3.6, P * .34);
    for (let i = 0; i < p.stock; i++) { // goods waiting to ship fan out over the top of the world
      const a = -1.5708 + (ORDER[i] - 3.5) * .6, tx = x + Math.cos(a) * (P + 10.5), ty = y + Math.sin(a) * (P + 10.5);
      ctx.fillStyle = C.bg; ctx.beginPath(); ctx.arc(tx, ty, ts + 2, 0, 6.2832); ctx.fill(); ctx.fillStyle = C.g[p.good]; glyph(p.good, tx, ty, ts); }
    const by = y + labelTop(p);
    ctx.font = '700 8px Figtree, system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const kinds = [...new Set(p.items)], tw = U < .85 ? -8 : ctx.measureText('BUYS').width, dw = ctx.measureText('DEPOT').width, pw = buysWidth(p, tw), w2 = dw + 14 + (kinds.length ? kinds.length * 21 : 27);
    const px = x - rowHalfWidth(pw, dw, p.depot), py = by + 16;
    if (p.wants.length) { ctx.fillStyle = C.bg; ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(px, py, pw, 17, 8.5); ctx.fill(); ctx.stroke(); } // a world that buys nothing yet has no tag
    ctx.fillStyle = C.muted; if (tw > 0 && p.wants.length) ctx.fillText('BUYS', px + 7, py + 9);
    const firstOrderY = y + (py - y + 25) * U;
    const visibleRows = Math.max(1, 1 + Math.floor(((viewBot - firstOrderY) / U - 5.5) / 9.5));
    let slot = px + tw + 10; p.wants.forEach(g => { const u = unitsOf(p, g), gx = slot + 2 + 5 * u; ctx.strokeStyle = C.g[g]; // one glyph in the tag for each unit wanted; orders stack under the middle of them
      for (let k = 0; k < u; k++) { const cx = slot + 7 + 10 * k, fresh = p.news.some(n => n.g === g && n.k === k);
        if (fresh) { ctx.fillStyle = C.g[g]; ctx.globalAlpha = .65 + .35 * Math.sin(performance.now() / 160); ctx.beginPath(); ctx.arc(cx, py + 8.5, 7.5, 0, 6.2832); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = C.bg; glyph(g, cx, py + 8.5, 4.2); } // the new unit: a solid, blinking disc
        else glyph(g, cx, py + 8.5, 4.2, true); } slot += 4 + 10 * u;
      const orders = ordersOf(p, g);
      for (let k = 0; k < orders; k++) { const oy = py + 25 + k * 9.5;
        if (orders > visibleRows && k === visibleRows - 1) { // Only shorten a column where it meets the controls.
          ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = C.g[g]; ctx.fillText('+' + (orders - k), gx, oy); ctx.restore(); break;
        }
        ctx.fillStyle = C.bg; ctx.beginPath(); ctx.arc(gx, oy, 5.5, 0, 6.2832); ctx.fill();
        if (k < resOf(p, g)) { ctx.globalAlpha = .45; ctx.fillStyle = C.g[g]; glyph(g, gx, oy, 3.4); ctx.globalAlpha = 1; } // tinted: a unit is on its way
        ctx.strokeStyle = C.g[g]; glyph(g, gx, oy, 3.4, true); } });
    if (p.depot) { // a square tag beside it lists the goods this world's depot is holding for other routes
      const qx = px + pw + (pw ? 5 : 0), qy = py;
      ctx.fillStyle = C.bg; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.roundRect(qx, qy, w2, 17, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.ink; ctx.fillText('DEPOT', qx + 7, qy + 9); ctx.font = '700 9px Figtree, system-ui, sans-serif';
      kinds.forEach((g, i) => { const gx = qx + dw + 17 + i * 21; ctx.fillStyle = C.g[g]; glyph(g, gx, qy + 8.5, 3.6); ctx.fillStyle = C.ink; ctx.fillText(p.items.filter(v => v === g).length, gx + 6, qy + 9); });
      if (!kinds.length) { ctx.fillStyle = C.muted; ctx.fillText('empty', qx + dw + 12, qy + 9); }
    }
    ctx.restore();
  }
  // Keep names above neighbouring world graphics when their orbits bring them close.
  ctx.save(); ctx.scale(U, U);
  ctx.font = `700 ${nameFont}px Figtree, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.strokeStyle = C.bg; ctx.lineWidth = 4; ctx.lineJoin = 'round';
  for (const p of G.planets) {
    const x = sx(p.x) / U, y = sy(p.y) / U + labelTop(p) + 8;
    ctx.strokeText(p.name, x, y); ctx.fillStyle = p.over > 0 ? C.danger : C.ink; ctx.fillText(p.name, x, y);
  }
  ctx.restore();
  for (const p of G.planets) { // when zoomed in, a marker at the screen edge points to any off-screen world that is new or in trouble
    const x = sx(p.x), y = sy(p.y); if ((x > 0 && x < viewRight && y > viewTop - 8 && y < viewBot) || !(p.over > 0 || G.t - p.born < 12 || p.news.length)) continue;
    const ex = Math.max(26, Math.min(viewRight - 26, x)), ey = Math.max(viewTop + 16, Math.min(viewBot - 16, y)), a = Math.atan2(y - ey, x - ex), col = p.over > 0 ? C.danger : C.ink;
    ctx.fillStyle = C.bg; ctx.beginPath(); ctx.arc(ex, ey, 14, 0, 6.2832); ctx.fill(); ctx.fillStyle = C.g[p.good]; ctx.beginPath(); ctx.arc(ex, ey, 9.5, 0, 6.2832); ctx.fill();
    ctx.fillStyle = C.bg; glyph(p.good, ex, ey, 4); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(ex, ey, 12.5, 0, 6.2832); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(ex + Math.cos(a) * 21, ey + Math.sin(a) * 21); ctx.lineTo(ex + Math.cos(a + .5) * 15, ey + Math.sin(a + .5) * 15); ctx.lineTo(ex + Math.cos(a - .5) * 15, ey + Math.sin(a - .5) * 15); ctx.fill();
  }
  for (const f of G.floats) { ctx.globalAlpha = 1 - Math.max(0, f.t); ctx.fillStyle = C.ink; ctx.font = '700 12px Figtree, system-ui, sans-serif'; ctx.textAlign = 'center';
    const fx = sx(f.p.x) + (pr + 18) * U, fy = sy(f.p.y) - (pr + 6) * U - Math.max(0, f.t) * 18; ctx.lineJoin = 'round'; ctx.strokeStyle = C.bg; ctx.lineWidth = 4;
    if (f.g == null) { ctx.strokeText(f.text, fx, fy); ctx.fillText(f.text, fx, fy); }
    else { const w1 = ctx.measureText(f.text).width, w2 = ctx.measureText(GOODS[f.g]).width, x0 = fx - (w1 + w2) / 2; ctx.textAlign = 'left'; // "now buys" in ink, the good in its colour
      ctx.strokeText(f.text, x0, fy); ctx.fillText(f.text, x0, fy); ctx.strokeText(GOODS[f.g], x0 + w1, fy); ctx.fillStyle = C.g[f.g]; ctx.fillText(GOODS[f.g], x0 + w1, fy); } } ctx.globalAlpha = 1;
  if (ko >= 0) { const p = G.over, x = sx(p.x), y = sy(p.y), k = Math.max(.75, U), R = pr * SCALE[p.level - 1] * U; // trade has collapsed: the map dims, shock rings roll out from the world, and it is left lit in red
    ctx.fillStyle = C.bg; ctx.globalAlpha = Math.min(.5, ko * .45); ctx.fillRect(-20, -20, W + 40, H + 40);
    ctx.strokeStyle = C.danger;
    for (let i = 0; i < 3; i++) { const ph = (ko - i * .28) / 1.5; if (ph <= 0 || ph >= 1) continue;
      ctx.globalAlpha = (1 - ph) ** 1.4; ctx.lineWidth = 1 + 5 * (1 - ph); ctx.beginPath(); ctx.arc(x, y, R + (10 + 260 * (1 - (1 - ph) ** 2)) * k, 0, 6.2832); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.fillStyle = C.bg; ctx.beginPath(); ctx.arc(x, y, R + 2.5, 0, 6.2832); ctx.fill();
    ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(x, y, R * (1 + .3 * Math.exp(-ko * 5)), 0, 6.2832); ctx.fill();
    ctx.fillStyle = C.bg; glyph(p.good, x, y, R * .42);
    ctx.font = `700 ${nameFont * U}px Figtree, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.strokeStyle = C.bg; ctx.lineWidth = 4;
    ctx.strokeText(p.name, x, y + R + 13 * U); ctx.fillStyle = C.danger; ctx.fillText(p.name, x, y + R + 13 * U); }
}
