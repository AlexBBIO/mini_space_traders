// What a world has ordered, and which orders the routes and depots can reach.
/* How many open orders put a world in trouble: 2.7 for each unit it makes, rounded, and never fewer than six. A bigger world wants more, so its
   orders come in faster; the limit grows with it, and a level 3 world can carry eight. Orders stop arriving ORD_ROOM above the limit. */
const crit = p => Math.max(CRIT, Math.round(CRIT_PER_LEVEL * p.level));
const ordersOf = (p, g) => p.orders[g] || 0;
const totalOrders = p => p.wants.reduce((n, g) => n + ordersOf(p, g), 0);
const resOf = (p, g) => p.res[g] || 0, open = (p, g) => ordersOf(p, g) - resOf(p, g); // open = orders with no unit on the way yet
const release = c => { if (c.to && !c.relay && resOf(c.to, c.g) > 0) c.to.res[c.g]--; }; // a unit gives up the order it was loaded for
const buysOn = (r, g, not) => r.stops.some(q => q !== not && q.wants.includes(g)); // a world on this route buys g
function onward(d, g, from, seen) { // can goods left at the depot on world d reach a buyer by a route other than `from`, through further depots if need be?
  seen = seen || new Set(); seen.add(d);
  return G.routes.some(r2 => r2 !== from && r2.stops.includes(d) && (buysOn(r2, g, d) || r2.stops.some(e => e.depot && !seen.has(e) && onward(e, g, r2, seen))));
}
const relays = (r, g, at) => r.stops.some(e => e.depot && e !== at && onward(e, g, r, new Set(at ? [at] : []))); // r can hand g to a depot further along
const trades = r => r.stops.some(a => buysOn(r, a.good, a) || relays(r, a.good, a))
  || r.stops.some(d => d.depot && G.routes.some(r2 => r2 !== r && r2.stops.includes(d)) && GOODS.some((_, g) => g < G.active && (buysOn(r, g, d) || relays(r, g, d))));
function onwardOpen(d, g, from, seen) { // open orders for g that goods left at depot d could go on to fill: at the stops of the other routes through d, and beyond any depots on those
  seen = seen || new Set(from ? from.stops : []); seen.add(d); let n = 0;
  for (const r2 of G.routes) if (r2 !== from && r2.stops.includes(d)) for (const b of r2.stops) if (!seen.has(b)) { seen.add(b); n += Math.max(0, open(b, g)); if (b.depot) n += onwardOpen(b, g, r2, seen); }
  return n;
}
function reach(s) { // open orders for this world's good that its routes can serve: at stops it shares a route with, plus those a depot on its routes can pass goods on to
  const g = s.good, seen = new Set([s]), mine = G.routes.filter(r => r.stops.includes(s)); let n = 0;
  for (const r of mine) for (const b of r.stops) if (!seen.has(b)) { seen.add(b); n += Math.max(0, open(b, g)); }
  for (const r of mine) for (const d of r.stops) if (d.depot && d !== s && onward(d, g, r)) n += Math.max(0, onwardOpen(d, g, r, seen) + AHEAD - buffered(d, g));
  return n;
}
const reachers = (b, g) => G.planets.filter(s => s.good === g && G.routes.some(r => r.stops.includes(s) && r.stops.includes(b))); // sellers of g that share a route with buyer b
function faced(s) { // the demand a seller is asked to cover: each buyer it shares a route with, split between the sellers that buyer can draw on
  let n = 0; const seen = new Set(); for (const r of G.routes) if (r.stops.includes(s)) for (const b of r.stops) if (b !== s && !seen.has(b) && b.wants.includes(s.good)) { seen.add(b); n += b.rate[s.good] / reachers(b, s.good).length; } return n;
}
