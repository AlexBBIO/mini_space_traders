// Freighters: flying a lane, and choosing what to load and where to go.
function bend(a, b, side) { // control point of the lane between two worlds, bowed out just enough to clear the star
  const lo = a.id < b.id ? a : b, hi = lo === a ? b : a, ux = hi.x - lo.x, uy = hi.y - lo.y, L = Math.hypot(ux, uy) || 1, nx = -uy / L, ny = ux / L;
  const m = lo.x * nx + lo.y * ny, t0 = -(lo.x * ux + lo.y * uy) / (L * L), sgn = side || (m >= 0 ? 1 : -1); let h = 0;
  if (t0 > 0 && t0 < 1 && m * sgn < CLEAR) { const tc = Math.max(.22, Math.min(.78, t0)); h = Math.min(3.2 * CLEAR, (CLEAR - m * sgn) / (2 * tc * (1 - tc))); }
  return { cx: (a.x + b.x) / 2 + nx * sgn * h, cy: (a.y + b.y) / 2 + ny * sgn * h, sgn };
}
const laneLen = (a, b, c) => (Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.cx - a.x, c.cy - a.y) + Math.hypot(b.x - c.cx, b.y - c.cy)) / 2;
const HANDLING_TIME = .13, ARRIVAL_DELAY = .25;
function flightSeconds(len) { return 2 * Math.sqrt((len - 2 * Math.min(.45 * len, DOCK_R)) / G.accel); }
function stepShip(s, dt) {
  if (s.state === 'dock') { if (s.trail.length) s.trail.shift(); s.x = s.at.x + s.ox; s.y = s.at.y + s.oy; s.dockT -= dt; if (s.dockT <= 0) dockAction(s); return; }
  const a = s.from || s.route.stops[s.prev], b = s.route.stops[s.idx], c = bend(a, b, s.side), len = laneLen(a, b, c) || 1;
  const e = Math.min(.45, DOCK_R / len); // it flies from just off one world to just off the next
  s.tau = Math.min(1, s.tau + dt / flightSeconds(len)); // a constant burn: speed up to the midpoint, then brake, so trip time grows with the square root of distance
  const kk = s.tau < .5 ? 2 * s.tau * s.tau : 1 - 2 * (1 - s.tau) ** 2, t = e + (1 - 2 * e) * kk, u = 1 - t;
  s.x = u * u * a.x + 2 * u * t * c.cx + t * t * b.x; s.y = u * u * a.y + 2 * u * t * c.cy + t * t * b.y;
  s.trT += dt; if (s.trT >= .09) { s.trT = 0; s.trail.push([s.x, s.y]); if (s.trail.length > 16) s.trail.shift(); } // where it has just been, for the wake drawn behind it
  const dx = u * (c.cx - a.x) + t * (b.x - c.cx), dy = u * (c.cy - a.y) + t * (b.y - c.cy), d = Math.hypot(dx, dy) || 1; s.hx = dx / d; s.hy = dy / d;
  // attitude: nose along the lane while speeding up, then it flips and flies tail-first to brake. The drive only lights once the ship is lined up
  const want = Math.atan2(s.hy, s.hx) + (s.tau >= .5 ? Math.PI : 0), da = ((((want - s.face + Math.PI) % 6.2832) + 6.2832) % 6.2832) - Math.PI, turn = 2.6 * dt;
  s.face += Math.abs(da) <= turn ? da : Math.sign(da) * turn; s.burn = Math.abs(da) < .3 && s.tau < .985 ? 1 : 0;
  if (s.tau >= 1) { s.ox = s.x - b.x; s.oy = s.y - b.y; s.at = b; s.state = 'dock'; s.dockT = ARRIVAL_DELAY; s.burn = 0; s.from = null; s.route.lastArrival = G.t; }
}
/* How a freighter decides what to do at a stop. Every unit it loads is tied to one specific open order (or to a depot that
   will pass it on), so two freighters never load for the same order, and it only loads for stops ahead of it. */
const side = (r, i, d) => d > 0 ? r.stops.slice(i + 1) : r.stops.slice(0, i).reverse(); // the stops in one direction, nearest first
const takes = (r, g, q) => buysOn(r, g, q) || relays(r, g, q); // this route can sell g at another stop, or hand it to a depot further along
const isSource = (r, q) => takes(r, q.good, q) // a stop worth waiting at: its own good sells along this route,
  || (q.depot && (q.items.some(g => takes(r, g, q)) || G.routes.some(r1 => r1 !== r && r1.stops.includes(q) && r1.stops.some(a => a !== q && takes(r, a.good, q))))); // or its depot is fed goods this route carries on
function buffered(d, g) { let n = d.items.filter(v => v === g).length; for (const o of G.ships) for (const c of o.cargo) if (c.relay && c.to === d && c.g === g) n++; return n; }
function jobs(r, q) { // what a freighter on route r could usefully load at world q, as [good, destination, isRelay, fromDepot]
  const out = [], others = r.stops.filter(z => z !== q);
  // a unit goes to a depot when orders beyond it, on other routes, outnumber what that depot already holds or has coming. A depot also keeps a couple
  // of units ahead of demand for each good it passes on, which is what makes a relay quick enough to be worth building
  const relay = (z, g) => z.depot && z.items.length < DEPOT_CAP && onward(z, g, r) && buffered(z, g) < onwardOpen(z, g, r) + AHEAD;
  if (q.stock > 0) { const g = q.good; for (const z of others) { if (open(z, g) > 0) out.push([g, z, false, false]); else if (relay(z, g)) out.push([g, z, true, false]); } }
  if (q.depot) for (const g of new Set(q.items)) for (const z of others) { if (open(z, g) > 0) out.push([g, z, false, true]); else if (relay(z, g)) out.push([g, z, true, true]); }
  return out;
}
function waitingUnits(r, p) {
  const destinations = new Map();
  for (const [g, dest, relay] of jobs(r, p)) {
    if (!destinations.has(g)) destinations.set(g, new Map());
    const qty = relay ? Math.max(0, onwardOpen(dest, g, r) - buffered(dest, g)) : open(dest, g);
    destinations.get(g).set(dest, qty);
  }
  let ready = 0;
  for (const [g, demand] of destinations) {
    const stock = (p.good === g ? p.stock : 0) + p.items.filter(item => item === g).length;
    ready += Math.min(stock, [...demand.values()].reduce((sum, qty) => sum + qty, 0));
  }
  return ready;
}
function collectFromDepot(p) {
  for (let k = p.items.length - 1; k >= 0; k--) {
    const g = p.items[k];
    if (!ordersOf(p, g)) continue;
    if (open(p, g) === 0) {
      // The local unit fills a booked order immediately. Its inbound unit
      // replaces it in the freed depot slot instead of selling a second time.
      for (const ship of G.ships) {
        const inbound = ship.cargo.find(c => !c.relay && c.to === p && c.g === g);
        if (inbound) { release(inbound); inbound.relay = true; break; }
      }
    }
    p.items.splice(k, 1);
    settleOrder(p, g);
  }
}

function freightSnapshot(ship) {
  const r = ship.route, stops = r.stops, stock = [], demand = [], depotRoom = [], offers = [];
  for (const [i, p] of stops.entries()) {
    depotRoom[i] = DEPOT_CAP - p.items.length;
    for (const [g, dest, relay, fromDepot] of jobs(r, p)) {
      const j = stops.indexOf(dest), source = i * GOODS.length + g, order = j * GOODS.length + g;
      if (fromDepot && p.good === g && p.stock) continue; // ship locally produced stock first
      stock[source] = (p.good === g ? p.stock : 0) + p.items.filter(item => item === g).length;
      demand[order] = relay ? Math.max(0, onwardOpen(dest, g, r) + AHEAD - buffered(dest, g)) : open(dest, g);
      offers.push({ from: i, to: j, g, relay, source, order });
    }
  }
  for (const s of G.ships) for (const c of s.cargo) {
    if (c.relay && stops.includes(c.to)) depotRoom[stops.indexOf(c.to)]--;
  }
  // Forecast what other ships already at or approaching a pickup can claim.
  // Only cargo actually loaded is reserved in the real order book.
  const peerDemand = demand.slice(), peerDepotRoom = depotRoom.slice();
  for (const peer of G.ships) {
    if (peer === ship || peer.route !== r || peer.idx === ship.idx) continue;
    const aboard = peer.cargo.filter(c => c.to !== stops[peer.idx]);
    const committed = aboard.find(c => c.to && stops.includes(c.to));
    const dir = committed && Math.sign(stops.indexOf(committed.to) - peer.idx);
    const pickups = offers.filter(o => o.from === peer.idx && (!dir || Math.sign(o.to - o.from) === dir));
    pickups.sort((a, b) => a.relay - b.relay || Math.abs(a.to - a.from) - Math.abs(b.to - b.from));
    let room = G.cap - aboard.length;
    for (const o of pickups) {
      const n = Math.min(room, stock[o.source], peerDemand[o.order], o.relay ? Math.max(0, peerDepotRoom[o.to]) : Infinity);
      room -= n; stock[o.source] -= n; peerDemand[o.order] -= n;
      if (o.relay) peerDepotRoom[o.to] -= n;
    }
  }
  const travel = stops.slice(1).map((p, i) => {
    const len = laneLen(stops[i], p, bend(stops[i], p));
    return flightSeconds(len) + ARRIVAL_DELAY; // first dock action after arrival
  });
  return { stock, demand, depotRoom, offers, travel };
}

// Pack both legs of a possible trip. A unit occupies one slot on each hop
// between its pickup and its delivery, freeing that slot at the buyer.
function scoreTrip(ship, market, path, turn) {
  const stops = ship.route.stops, stock = market.stock.slice(), demand = market.demand.slice();
  const depotRoom = market.depotRoom.slice(), room = Array(path.length - 1).fill(G.cap);
  const value = Array(path.length).fill(0), handling = Array(path.length).fill(0);
  const queue = stops.map(totalOrders), booked = new Map();
  let firstLoad = null;
  for (const c of ship.cargo) {
    const at = path.findIndex((p, k) => k > 0 && stops[p] === c.to);
    const end = at < 0 ? room.length : at;
    for (let k = 0; k < end; k++) room[k]--;
    if (at > 0) {
      const buyer = path[at], key = buyer * GOODS.length + c.g;
      const n = ordersOf(c.to, c.g) - (booked.get(key) || 0);
      value[at] += c.relay ? RELAY_VALUE : salePrice(c.to, c.g, n, queue[buyer]);
      if (!c.relay) { booked.set(key, (booked.get(key) || 0) + 1); queue[buyer]--; }
      handling[at] += HANDLING_TIME;
    }
  }
  const travelTime = [0];
  for (let k = 1; k < path.length; k++) {
    travelTime.push(travelTime[k - 1] + market.travel[Math.min(path[k - 1], path[k])]);
  }
  const options = [];
  for (let end = 1; end < path.length; end++) {
    for (let start = end <= turn ? 0 : turn; start < end; start++) {
      for (const offer of market.offers) {
        if (offer.from === path[start] && offer.to === path[end]) {
          options.push({ offer, start, end, duration: travelTime[end] - travelTime[start] });
        }
      }
    }
  }
  // Spend hold space on the best return per slot-second. Short loads can reuse
  // the same slot several times. A high-paying sale can justify carrying it farther.
  for (;;) {
    let best = null, bestYield = 0, pay = 0;
    for (const option of options) {
      const { offer: o, start, end, duration } = option;
      if (!stock[o.source] || !demand[o.order] || (o.relay && depotRoom[o.to] <= 0)) continue;
      let space = true;
      for (let k = start; k < end; k++) if (room[k] <= 0) { space = false; break; }
      if (!space) continue;
      const price = o.relay ? RELAY_VALUE : salePrice(stops[o.to], o.g, demand[o.order], queue[o.to]);
      const yieldPerSlot = price / (duration + 2 * HANDLING_TIME);
      if (yieldPerSlot > bestYield) { best = option; bestYield = yieldPerSlot; pay = price; }
    }
    if (!best) break;
    const { offer: o, start, end } = best;
    if (start === 0 && !firstLoad) firstLoad = o;
    for (let k = start; k < end; k++) room[k]--;
    stock[o.source]--; demand[o.order]--;
    if (o.relay) depotRoom[o.to]--; else queue[o.to]--;
    value[end] += pay;
    handling[start] += HANDLING_TIME; handling[end] += HANDLING_TIME;
  }
  // Compare earnings per second through each possible delivery stop. A longer
  // trip can win by making several sales, even if the first hop is empty.
  let elapsed = handling[0], earned = 0, rate = 0;
  for (let k = 1; k < path.length; k++) {
    elapsed += market.travel[Math.min(path[k - 1], path[k])] + handling[k];
    earned += value[k];
    rate = Math.max(rate, earned / elapsed);
  }
  return { dir: Math.sign(path[1] - path[0]), load: firstLoad, rate };
}

function freightPlan(ship) {
  const stops = ship.route.stops, i = ship.idx;
  const committed = ship.cargo.map(c => stops.indexOf(c.to)).filter(idx => idx >= 0 && idx !== i);
  const heading = committed.some(idx => Math.sign(idx - i) === ship.dir) ? ship.dir : committed.length ? -ship.dir : 0;
  if (heading && ship.cargo.length >= G.cap) return { dir: heading, load: null };
  const market = freightSnapshot(ship);
  if (heading && !market.offers.some(o => o.from === i && Math.sign(o.to - i) === heading)) return { dir: heading, load: null };
  if (!committed.length && !market.offers.some(o => market.stock[o.source] > 0 && market.demand[o.order] > 0)) return null;
  let best = null;
  for (const dir of [ship.dir, -ship.dir]) {
    if (heading && dir !== heading) continue;
    const outbound = [i];
    for (let j = i + dir; j >= 0 && j < stops.length; j += dir) {
      outbound.push(j);
      if (committed.some(idx => (idx - j) * dir > 0)) continue;
      const path = outbound.slice();
      for (let k = j - dir; k >= 0 && k < stops.length; k -= dir) path.push(k);
      const plan = scoreTrip(ship, market, path, outbound.length - 1);
      if (plan.rate > 0 && (!best || plan.rate > best.rate || (plan.rate === best.rate && plan.load && !best.load))) best = plan;
    }
  }
  return best;
}
function depart(s) {
  const r = s.route; s.prev = s.idx; s.idx += s.dir; s.state = 'fly'; s.at = null;
  const a = r.stops[s.prev], b = r.stops[s.idx], c = bend(a, b); s.side = c.sgn; s.tau = 0;
}
function dockAction(s) {
  const p = s.at, r = s.route, i = s.idx;
  for (let k = 0; k < s.cargo.length; k++) { // fill booked orders and use available cargo for intermediate buyers
    const c = s.cargo[k], g = c.g, n = ordersOf(p, g);
    if (!n) continue;
    // A healthy stop cannot take a unit still booked for a buyer in distress.
    const bookedForRelief = !c.relay && c.to && c.to !== p && ordersOf(c.to, g) > 0 && totalOrders(c.to) >= crit(c.to);
    if ((c.to === p && !c.relay) || (open(p, g) > 0 && (!bookedForRelief || totalOrders(p) >= crit(p)))) {
      release(c); s.cargo.splice(k, 1); settleOrder(p, g);
      r.sold.push([G.t, g]); while (r.sold[0][0] < G.t - 60) r.sold.shift();
      s.dockT = HANDLING_TIME; return; }
  }
  if (p.depot) for (let k = 0; k < s.cargo.length; k++) { // leave relay goods at this world's depot for another route
    const c = s.cargo[k]; if (c.relay && c.to === p && p.items.length < DEPOT_CAP) { s.cargo.splice(k, 1); p.items.push(c.g); r.handoffs.push([G.t, c.g]); s.dockT = HANDLING_TIME; return; }
  }
  for (let k = 0; k < s.cargo.length; k++) { // a unit whose buyer changed its mind finds another order on this route, waits for one, or is dumped
    const c = s.cargo[k]; if (c.to && (c.to.wants.includes(c.g) || (c.relay && onward(c.to, c.g, r)))) continue;
    c.to = null; c.relay = false; const z = r.stops.find(z => z !== p && open(z, c.g) > 0), e = z ? null : r.stops.find(e => e.depot && e !== p && onward(e, c.g, r));
    if (z) { c.to = z; z.res[c.g] = resOf(z, c.g) + 1; } else if (e) { c.to = e; c.relay = true; }
    else if (!buysOn(r, c.g)) { s.cargo.splice(k, 1); s.dockT = .06; return; }
  }
  const plan = freightPlan(s);
  if (plan) {
    s.dir = plan.dir;
    if (plan.load) {
      const { g, to, relay } = plan.load, dest = r.stops[to];
      if (p.good === g && p.stock) p.stock--; else p.items.splice(p.items.indexOf(g), 1);
      if (!relay) dest.res[g] = resOf(dest, g) + 1;
      s.cargo.push({ g, to: dest, relay }); s.dockT = HANDLING_TIME; return;
    }
    depart(s); return;
  }
  if (!s.cargo.length && !isSource(r, p)) {
    const nearby = side(r, i, s.dir).concat(side(r, i, -s.dir));
    nearby.sort((a, b) => Math.abs(r.stops.indexOf(a) - i) - Math.abs(r.stops.indexOf(b) - i));
    const source = nearby.find(q => isSource(r, q));
    if (source) { s.dir = Math.sign(r.stops.indexOf(source) - i); depart(s); return; }
  }
  s.dockT = .35;
}
