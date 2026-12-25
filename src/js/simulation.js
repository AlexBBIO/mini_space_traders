// The clock: supply, demand, the timetable of events, and trouble.
/* Diagnostics, kept per good in seconds of game time. "dry" is the moment a player notices: three or more orders are waiting at buyers that are linked
   to a seller, yet no linked seller has stock and nothing is on its way. The other counters say why: the linked sellers are flat out (flatOut), and
   are asked for more than they make (overAsked); one is in a supply crunch (crunch); or a unit is ready but held back by the ledger (held, which would
   be a fault). sellerElsewhere: dry while another seller of the good sits on no route. unlinked: orders waiting at a buyer no route links to a seller. */
function diagTick(gap, dt) {
  for (let g = 0; g < G.active; g++) { const d = G.diag[g], buyers = G.planets.filter(p => ordersOf(p, g) > 0); if (!buyers.length) continue;
    if (buyers.some(b => !reachers(b, g).length && !fedBy(b, g))) d.unlinked += dt;
    const linked = buyers.filter(b => reachers(b, g).length); if (linked.reduce((n, b) => n + ordersOf(b, g), 0) < 3) continue;
    const sellers = [...new Set(linked.flatMap(b => reachers(b, g)))];
    if (sellers.some(s => s.stock > 0) || G.ships.some(o => o.cargo.some(c => c.g === g))) continue;
    d.dry += dt; if (sellers.some(s => G.crunch && G.crunch.p === s)) d.crunch += dt;
    if (sellers.some(s => s.accS >= 1 && s.rc > s.stock && gap[g] <= 0)) d.held += dt; else if (sellers.every(s => s.accS < 1)) { d.flatOut += dt; if (sellers.some(s => faced(s) > out(s))) d.overAsked += dt; }
    if (G.planets.some(s => s.good === g && !sellers.includes(s) && !G.routes.some(r => r.stops.includes(s)))) d.sellerElsewhere += dt; }
}
function plan(s) { // the run's timetable: worlds joining and growing, and events. It is worked through once a second, on whole seconds only, so a day's galaxy unfolds the same at any frame rate
  if (s >= G.nextPlanetT && G.planets.length < MAXP && G.dormant.length) { awaken(); G.nextPlanetT = s + 70 + G.planets.length * 2; G.nextGrowT = G.planets.length < MAXP && G.dormant.length ? G.nextPlanetT - 35 : s + 75; } // a world grows midway between arrivals
  if (s >= G.nextGrowT) { grow(); G.nextGrowT = G.planets.length < MAXP && G.dormant.length ? Infinity : s + 75; }
  if (s % WEEK === 0) G.offer = offerFor(G.seed, ++G.week); // the frame loop holds the clock until it is answered
  if (G.rush && s >= G.rush.until) G.rush = null;
  if (G.crunch && s >= G.crunch.until) G.crunch = null;
  if (!G.rush && !G.crunch && s >= G.nextRushT) { // events knock a balanced network off balance for a while
    const c = G.planets.filter(p => s - p.bornS > 20 && p.wants.length);
    if (c.length) { const p = pick(c, RE);
      if (RE() < .5) { const g = pick(p.wants, RE); G.rush = { p, g, until: s + 30 }; logEvent('surge: ' + GOODS[g], p.name); toast(`Demand surge at ${p.name}: it wants ${gn(g)} much faster for a while, and pays double.`, false, p); }
      else { G.crunch = { p, until: s + 35 }; logEvent('crunch: ' + GOODS[p.good], p.name); toast(`Supply crunch at ${p.name}: its ${gn(p.good)} output has dropped for a while.`, true, p); }
      sfx('event'); }
    G.nextRushT = s + Math.round(rnd(55, 80, RE));
  }
}
const tempoNow = () => .9 / Math.max(.8, 16 * .999 ** G.t); // .9: supply and demand both accrue 10% slower than first tuned
const demandRate = (p, g) => (p.rate[g] || 0) * (G.rush && G.rush.p === p && G.rush.g === g ? 2.5 : 1);
const supplyRate = p => out(p) * (G.crunch && G.crunch.p === p ? .2 : 1);
function step(dt) {
  const previousSecond = G.sec;
  G.t += dt;
  for (const p of G.planets) { p.ang += p.w * dt; place(p); }
  for (const p of G.dormant) { p.ang += p.w * dt; place(p); }
  for (const d of G.dust) d.ang += d.w * dt;
  while (G.sec < Math.floor(G.t)) plan(++G.sec);
  for (const d of G.planets) if (d.depot) { d.purgeT -= dt; // keep stock that this world or an onward route can use
    if (d.purgeT <= 0) { d.purgeT = 4; const i = d.items.findIndex(g => !d.wants.includes(g) && !onward(d, g, null)); if (i >= 0) d.items.splice(i, 1); } }
  const tempo = tempoNow(), gap = [0, 0, 0, 0, 0]; // tempo: units per second for a mid-size world, rising all run. gap: per good, orders that have no unit made for them yet
  for (const p of G.planets) { p.rc = reach(p); gap[p.good] -= Math.min(p.stock, p.rc); for (const g of new Set(p.items)) gap[g] -= Math.min(p.items.filter(v => v === g).length, onwardOpen(p, g, null)); for (const g of p.wants) gap[g] += ordersOf(p, g); } // stock no route can deliver, and depot goods nobody beyond needs, do not count against the orders
  for (const o of G.ships) for (const c of o.cargo) gap[c.g]--;
  for (const p of G.planets) for (const g of p.wants) { // demand leads: each good a world buys ticks up at its fixed rate, faster during a surge
    p.accD[g] += demandRate(p, g) * tempo * dt;
    if (p.accD[g] >= 1) { if (totalOrders(p) < crit(p) + ORD_ROOM) { p.orders[g] = ordersOf(p, g) + 1; gap[g]++; p.accD[g] -= rnd(.8, 1.2, RS); } else p.accD[g] = 1; } }
  for (const p of G.planets) if (p.depot && p.items.length) collectFromDepot(p);
  for (let n = G.planets.length, k0 = Math.floor(RS() * n), k = 0; k < n; k++) { // supply follows, just in time: a world readies units at its fixed rate
    const p = G.planets[(k0 + k) % n], g = p.good;
    p.accS = Math.min(1 + G.took.hold, p.accS + supplyRate(p) * tempo * dt * (gap[g] >= 2 ? 1.6 : 1)); // Bigger holds let a world save up more than one unit. temporary catch-up production is above the sustainable rate
    if (p.accS >= 1 && gap[g] > 0 && p.stock < SLOTS) {
      if (p.stock < p.rc) { p.stock++; gap[g]--; p.accS -= rnd(.8, 1.2, RS); }
      else if (p.stock < READY) { p.stock++; p.accS -= rnd(.8, 1.2, RS); } } } // nothing it can reach is waiting, but somewhere orders for its good are: it keeps a couple of units on show, ready for a route
  G.diagT += dt; if (G.diagT >= 1) { diagTick(gap, G.diagT); G.diagT = 0; }
  for (const p of G.planets) {
    if (totalOrders(p) >= crit(p)) { p.over += dt / 60; if (!G.warned.has(p.id)) { G.warned.add(p.id); toast(`${p.name} has ${crit(p)} or more orders waiting. Trade collapses if that lasts a minute. It pays ◈${DISTRESS_PREMIUM} extra per delivery until then.`, true, p); sfx('warn'); } }
    else { p.over = Math.max(0, p.over - dt / 15); if (p.over === 0) G.warned.delete(p.id); }
    if (p.over >= 1 && !G.over) { G.over = p; endGame(); }
  }
  for (const s of G.ships) stepShip(s, dt);
  if (G.sec !== previousSecond) for (const r of G.routes) sampleFleet(r);
  for (const f of G.floats) f.t += dt; G.floats = G.floats.filter(f => f.t < 1);
}
