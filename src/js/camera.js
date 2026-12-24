// Canvas size and camera: fitting the network, zooming, and world-to-screen positions.
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1), b = cv.getBoundingClientRect();
  DPR = dpr; W = b.width; H = b.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); cam.fast = 45; // refit quickly after the window changes size
}
const sideDock = matchMedia('(min-width: 900px), (min-width: 560px) and (max-height: 500px)');
// Give the diagram more space without changing the distances the freighters fly.
const MAP_SPACING = 1.22;
const markerScale = zoom => Math.max(.72, Math.min(1.2, zoom * .9));
const labelTop = p => pr * SCALE[p.level - 1] + 5;
const buysWidth = (p, heading) => p.wants.length ? heading + 15 + p.wants.reduce((sum, g) => sum + 4 + 10 * unitsOf(p, g), 0) : 0;
// Centre the ordinary two-tag row. Extra inventory grows from the depot's edge, leaving the name and demand glyphs anchored.
const rowHalfWidth = (buys, depotHeading, hasDepot) => (buys + (hasDepot ? (buys ? 5 : 0) + depotHeading + 14 + 27 : 0)) / 2;
function fitView() {
  const dock = $('dock-area'), hint = $('hint');
  viewTop = $('hud-top').offsetHeight + 4;
  viewBot = Math.max(viewTop + 1, sideDock.matches ? H - 8 : H - dock.offsetHeight - 4);
  viewRight = Math.max(1, sideDock.matches ? W - dock.offsetWidth : W);
  const left = Math.min(44, viewRight * .13), right = viewRight - 4;
  const hintBottom = hint.hidden ? 0 : (hint.offsetTop || 0) + hint.offsetHeight;
  const top = Math.max(viewTop, hintBottom) + 3, bottom = viewBot - 3;
  const width = Math.max(1, right - left), height = Math.max(1, bottom - top);
  const worlds = G.next ? [...G.planets, G.next] : G.planets;
  const xs = worlds.map(p => p.x), ys = worlds.map(p => p.y);
  const maxFit = 1.35 * MAP_SPACING;
  const scale = markerScale(Math.min(maxFit, width / Math.max(1, Math.max(...xs) - Math.min(...xs)),
    height / Math.max(1, Math.max(...ys) - Math.min(...ys))));
  // Reserve a stable footprint for each world. Incoming orders and depot stock never move the camera.
  ctx.font = '700 8px Figtree, system-ui, sans-serif';
  const buysHeading = scale < .85 ? -8 : ctx.measureText('BUYS').width;
  const depotHeading = ctx.measureText('DEPOT').width;
  ctx.font = '700 ' + Math.max(12, 11 / scale) + 'px Figtree, system-ui, sans-serif';
  const bounds = G.planets.map(p => {
    const radius = pr * SCALE[p.level - 1];
    const buys = buysWidth(p, buysHeading), rowLeft = rowHalfWidth(buys, depotHeading, p.depot);
    const half = Math.max(ctx.measureText(p.name).width / 2, radius + 12);
    const rowRight = p.depot ? rowLeft + GOODS.length * 21 - 27 : rowLeft;
    const belowTag = buys ? 25 + 2 * 9.5 + 5.5 : p.depot ? 18 : 0;
    return { x: p.x, y: p.y, left: (Math.max(half, rowLeft) + 3) * scale, right: (Math.max(half, rowRight) + 3) * scale,
      above: (radius + 20) * scale, below: (labelTop(p) + 16 + belowTag) * scale };
  });
  if (G.next) {
    ctx.font = '600 10px Figtree, system-ui, sans-serif';
    const half = ctx.measureText(G.next.name + ' · next to join').width / 2 + 2;
    bounds.push({ x: G.next.x, y: G.next.y, left: half, right: half,
      above: 15 * Math.max(.75, scale), below: 20 * Math.max(.75, scale) + 10 });
  }
  // Fit the outer edges of the labels. Use up to 22% of the spare space on the less constrained axis.
  let fitX = maxFit, fitY = maxFit;
  for (const a of bounds) for (const b of bounds) {
    if (b.x > a.x) fitX = Math.min(fitX, (width - a.left - b.right) / (b.x - a.x));
    if (b.y > a.y) fitY = Math.min(fitY, (height - a.above - b.below) / (b.y - a.y));
  }
  const min = Math.min(width, height) / (2 * (GAL_R + 80) * MAP_SPACING);
  const s = Math.max(min, Math.min(fitX, fitY));
  const ax = Math.max(1, Math.min(MAP_SPACING, fitX / s)), ay = Math.max(1, Math.min(MAP_SPACING, fitY / s));
  const x0 = Math.min(...bounds.map(p => p.x * s * ax - p.left)), x1 = Math.max(...bounds.map(p => p.x * s * ax + p.right));
  const y0 = Math.min(...bounds.map(p => p.y * s * ay - p.above)), y1 = Math.max(...bounds.map(p => p.y * s * ay + p.below));
  return { s, ax, ay, mx: (x0 + x1) / (2 * s * ax), my: (y0 + y1) / (2 * s * ay),
    vx: (left + right) / 2, vy: (top + bottom) / 2, min };
}
function aimCamera(snap) {
  // Keep the projection and label bounds steady from picking up a route through its drop.
  if (!snap && !G.over && (drag || pull2)) return;
  const f = fitView();
  if (G.over) { f.mx = G.over.x; f.my = G.over.y; f.s = Math.min(1.5, Math.max(.85, f.s * 1.4)); cam.manual = false; } // the view closes in on the world where trade collapsed
  if (snap || !cam.manual) { const k = snap ? 1 : cam.fast > 0 ? .16 : .03, k2 = snap ? 1 : cam.fast > 0 ? .25 : .08; if (cam.fast > 0) cam.fast--;
    cam.manual = false; cam.s += (f.s - cam.s) * k; cam.ax += (f.ax - cam.ax) * k; cam.ay += (f.ay - cam.ay) * k;
    cam.cx += (f.vx - f.mx * cam.s * cam.ax - cam.cx) * k2; cam.cy += (f.vy - f.my * cam.s * cam.ay - cam.cy) * k2; }
  else { const m = GAL_R * cam.s; cam.cx = Math.max(f.vx - m * cam.ax, Math.min(f.vx + m * cam.ax, cam.cx)); cam.cy = Math.max(f.vy - m * cam.ay, Math.min(f.vy + m * cam.ay, cam.cy)); }
  U = markerScale(cam.s); nameFont = Math.max(12, 11 / U);
}
function zoomAt(mx, my, f) { // zoom about a screen point, out as far as the whole galaxy; the Fit button hands the camera back to the automatic view
  const ns = Math.max(fitView().min, Math.min(3.2 * MAP_SPACING, cam.s * f));
  cam.cx = mx - (mx - cam.cx) * ns / cam.s; cam.cy = my - (my - cam.cy) * ns / cam.s; cam.s = ns; cam.manual = true; if (LOG.run) LOG.run.zoomedOrPanned = true;
}
const sx = x => cam.cx + x * cam.s * cam.ax, sy = y => cam.cy + y * cam.s * cam.ay;
