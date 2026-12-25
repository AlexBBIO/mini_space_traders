// The crude player that tests/bot.js and tests/upgrade-balance.js use. It runs inside the page, so it can only use what it is given.
// o: the game's test hook. choose(offer): which upgrade to take, or null to take none. limit: seconds to play at most.
module.exports = function play(o, choose, limit) {
  const G = o.G, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), log = [];
  const trades = r => r.stops.some(a => r.stops.some(b => a !== b && b.wants.includes(a.good)));
  const load = r => r.stops.reduce((s, p) => s + p.wants.reduce((n, g) => n + (r.stops.some(q => q !== p && q.good === g) ? (p.orders[g] || 0) : 0), 0), 0) / (o.shipsOn(r).length + .5);
  const busiest = () => G.routes.slice().sort((a, b) => load(b) - load(a))[0];
  const place = () => {
    if (G.kit.depot) { // where the most routes meet, then where the most orders wait
      const worth = p => G.routes.filter(r => r.stops.includes(p)).length * 10 + p.wants.reduce((n, g) => n + (p.orders[g] || 0), 0);
      const p = G.planets.filter(p => !p.depot).sort((a, b) => worth(b) - worth(a))[0]; if (p) o.buildDepot(p);
    }
    if (G.kit.gate) { // the leg that costs the fleet the most flying time
      let best = null, most = 0;
      for (const r of G.routes) for (let k = 0; k + 1 < r.stops.length; k++) { const a = r.stops[k], b = r.stops[k + 1], w = Math.sqrt(dist(a, b)) * o.shipsOn(r).length / (r.stops.length - 1);
        if (w > most && !G.gates.some(q => q.a === Math.min(a.id, b.id) && q.b === Math.max(a.id, b.id))) { most = w; best = [a, b]; } }
      if (best) o.openGate(...best);
    }
  };
  for (let sec = 0; sec < limit && !G.over; sec++) {
    for (let i = 0; i < 20; i++) o.step(.05);
    if (G.offer) { const k = choose(G.offer); if (k) o.takeUpgrade(k); else G.offer = null; }
    for (const r of G.routes.slice()) if (!trades(r)) o.removeRoute(r);
    for (const p of G.planets) for (const g of p.wants) { // link every buyer to its nearest seller, and to another with stock to spare when the ones it has cannot keep up
      if (!(p.orders[g] > 0)) continue;
      const linked = G.planets.filter(q => q !== p && q.good === g && G.routes.some(r => r.stops.includes(p) && r.stops.includes(q)));
      if (linked.length && (p.orders[g] < 4 || linked.some(q => q.stock))) continue;
      const q = G.planets.filter(q => q !== p && q.good === g && !linked.includes(q) && (!linked.length || q.stock > 1)).sort((a, b) => dist(a, p) - dist(b, p))[0]; if (!q) continue;
      const end = (r, x) => r.stops.length < 4 && (r.stops[0] === x || r.stops[r.stops.length - 1] === x);
      const r1 = G.routes.find(r => end(r, p) && !r.stops.includes(q)), r2 = G.routes.find(r => end(r, q) && !r.stops.includes(p));
      if (r1) o.extendRoute(r1, [q], r1.stops[0] === p); else if (r2) o.extendRoute(r2, [p], r2.stops[0] === q);
      else { if (G.licences <= 0) o.buy('lic'); if (G.licences > 0) o.createRoute([p, q]); }
    }
    for (const r of G.routes) if (!o.shipsOn(r).length) {
      if (G.reserve <= 0 && !o.buy('ship')) { const big = G.routes.slice().sort((x, y) => o.shipsOn(y).length - o.shipsOn(x).length)[0]; if (o.shipsOn(big).length > 1) o.removeShip(big); }
      if (G.reserve > 0) o.addShip(r); }
    if (G.routes.length) { if (G.reserve <= 0 && G.credits >= o.cost('ship')) o.buy('ship'); if (G.reserve > 0) o.addShip(busiest()); place(); }
    if (sec % 120 === 0) log.push([sec, G.planets.length, G.routes.length, G.ships.length, G.credits, G.delivered]);
  }
  return { t: Math.round(G.t), del: G.delivered, earned: G.earned, ships: G.ships.length, routes: G.routes.length, planets: G.planets.length, cap: G.cap, took: { ...G.took }, log };
};
