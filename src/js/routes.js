// What the player does to routes: open, extend, change, close, and staff them.
function createRoute(stops) {
  if (G.licences <= 0) { toast(`No free route licence. Buy one for ◈${cost('lic')} or remove a route.`); return null; }
  G.licences--; sfx('route'); if (LOG.run && !manual) LOG.run.routesOpened++; let n = 1; while (G.routes.some(r => r.n === n)) n++;
  const r = { id: G.nextId++, n, stops: stops.slice(), born: G.t, sold: [], handoffs: [], fleetSamples: [] }; G.routes.push(r); G.sel = r;
  if (G.reserve > 0) addShip(r); else toast('Route opened, but no freighter is in reserve to fly it.');
  return r;
}
const shipsOn = r => G.ships.filter(s => s.route === r);
function addShip(r) {
  if (G.reserve <= 0) return false;
  // A freighter recalled to the reserve needs REDEPLOY seconds before it can work again, so recalling and reassigning one is no shortcut across a route.
  // Fresh freighters go out first; if only recalled ones are left, the one that has waited longest goes and sits out the rest of its wait at the dock.
  G.cooling = G.cooling.filter(t => t > G.t).sort((a, b) => a - b);
  const wait = G.cooling.length >= G.reserve ? G.cooling.shift() - G.t : 0;
  G.reserve--; r.fleetSamples.length = 0;
  const idx = shipsOn(r).length % 2 ? r.stops.length - 1 : 0, p = r.stops[idx];
  G.ships.push({ route: r, idx, prev: idx, dir: idx ? -1 : 1, cargo: [], state: 'dock', at: p, ox: 0, oy: -DOCK_R, dockT: .3 + wait, x: p.x, y: p.y, hx: 1, hy: 0, tau: 0, face: -1.5708, burn: 0, glow: 0, trail: [], trT: 0 });
  return true;
}
function removeShip(r) { const l = shipsOn(r); if (!l.length) return; l[l.length - 1].cargo.forEach(release); G.ships.splice(G.ships.indexOf(l[l.length - 1]), 1); G.reserve++; G.cooling.push(G.t + REDEPLOY); r.fleetSamples.length = 0; }
function removeRoute(r) {
  for (const s of shipsOn(r)) { s.cargo.forEach(release); G.cooling.push(G.t + REDEPLOY); }
  G.reserve += shipsOn(r).length; G.ships = G.ships.filter(s => s.route !== r);
  if (LOG.run && !manual) LOG.run.routesRemoved++;
  G.routes.splice(G.routes.indexOf(r), 1); G.licences++; if (G.sel === r) G.sel = null;
}
function extendRoute(r, add, atStart) {
  add = add.filter(p => !r.stops.includes(p)).slice(0, MAX_STOPS - r.stops.length); if (!add.length) return;
  r.fleetSamples.length = 0;
  if (atStart) { r.stops.unshift(...add.slice().reverse()); for (const s of shipsOn(r)) { s.idx += add.length; s.prev += add.length; } }
  else r.stops.push(...add);
}
function insertStop(r, k, p) { // put a world into a route between stops k and k + 1; freighters on that leg divert to it
  if (k < 0 || k >= r.stops.length - 1 || r.stops.includes(p)) return false;
  if (r.stops.length >= MAX_STOPS) { toast(`A route can have ${MAX_STOPS} stops at most.`); return false; }
  for (const s of shipsOn(r)) { const onLeg = s.state === 'fly' && s.prev !== s.idx && Math.min(s.prev, s.idx) === k;
    if (onLeg) { s.from = { id: 0, x: s.x, y: s.y }; s.idx = s.prev = k + 1; s.tau = 0; s.side = bend(s.from, p).sgn; } else { if (s.idx > k) s.idx++; if (s.prev > k) s.prev++; } }
  r.stops.splice(k + 1, 0, p); r.fleetSamples.length = 0; sfx('route'); return true;
}
function removeStop(r, p) { // take one world off a route; freighters at it or bound for it carry on to the next stop that is left
  const k = r.stops.indexOf(p); if (k < 0) return false;
  if (r.stops.length <= 2) { toast('A route needs two worlds. Remove the route to close it.'); return false; }
  r.stops.splice(k, 1);
  r.fleetSamples.length = 0;
  for (const s of shipsOn(r)) {
    for (const c of s.cargo) if (c.to === p) { release(c); c.to = null; c.relay = false; } // units bound for it look for another buyer at the next stop
    if (!(s.state === 'dock' ? s.at === p : s.prev === k || s.idx === k)) { if (s.idx > k) s.idx--; if (s.prev > k) s.prev--; continue; }
    let j = s.state === 'fly' && s.idx !== k ? s.idx - (s.idx > k) : s.dir > 0 ? k : k - 1; // keep its heading if that stop is still on the route, else the next one along
    j = Math.max(0, Math.min(r.stops.length - 1, j));
    s.from = { id: 0, x: s.x, y: s.y }; s.idx = s.prev = j; s.state = 'fly'; s.at = null; s.tau = 0; s.side = bend(s.from, r.stops[j]).sgn; // it flies there from wherever it is
  }
  sfx('route'); if (LOG.run && !manual) LOG.run.stopsRemoved++; return true;
}
