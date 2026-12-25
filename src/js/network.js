// What a world has ordered, and which orders the routes and depots can reach.
/* How many open orders put a world in trouble: 2.7 for each unit it makes, rounded, and never fewer than six. A bigger world wants more, so its
   orders come in faster; the limit grows with it, and a level 3 world can carry eight. A depot adds two more. Orders stop arriving ORD_ROOM above the limit. */
const crit = p => Math.max(CRIT, Math.round(CRIT_PER_LEVEL * p.level)) + (p.depot ? DEPOT_ORDERS : 0);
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
/* A relay takes two ships where a direct route takes one, so goods go through a depot only for buyers that need it: those no staffed route links straight
   to a seller, and those whose linked sellers have run out. Without this a depot on a busy network slows it down, because freighters pass on goods that
   would have arrived anyway. */
const linkedSellers = (b, g) => G.planets.filter(s => s.good === g && G.ships.some(o => o.route.stops.includes(s) && o.route.stops.includes(b)));
function beyond(d, g, from, seen) { // the buyers of g that goods left at depot d could go on to: at the stops of the other routes through d, and past any depots on those
  seen = seen || new Set(from ? from.stops : []); seen.add(d); const found = [];
  for (const r2 of G.routes) if (r2 !== from && r2.stops.includes(d)) for (const b of r2.stops) if (!seen.has(b)) { seen.add(b); if (b.wants.includes(g)) found.push(b); if (b.depot) found.push(...beyond(b, g, r2, seen)); }
  return found;
}
const needRelay = (buyers, g) => buyers.reduce((n, b) => n + (linkedSellers(b, g).some(s => s.stock) ? 0 : Math.max(0, open(b, g))), 0); // their open orders that no linked seller has stock for
const onwardOpen = (d, g, from) => needRelay(beyond(d, g, from), g);
function relayRoom(d, g, from, seen) { // how many more units of g depot d could use. It keeps a couple ahead of demand for buyers that have no other source, which is what makes a relay quick enough to be worth building
  const buyers = beyond(d, g, from, seen);
  return needRelay(buyers, g) + (buyers.some(b => !linkedSellers(b, g).length) ? AHEAD : 0) - buffered(d, g);
}
function reach(s) { // open orders for this world's good that its routes can serve: at stops it shares a route with, plus those a depot on its routes can pass goods on to
  const g = s.good, seen = new Set([s]), mine = G.routes.filter(r => r.stops.includes(s)); let n = 0;
  for (const r of mine) for (const b of r.stops) if (!seen.has(b)) { seen.add(b); n += Math.max(0, open(b, g)); }
  for (const r of mine) for (const d of r.stops) if (d.depot && d !== s && onward(d, g, r)) n += Math.max(0, relayRoom(d, g, r, seen));
  return n;
}
const reachers = (b, g) => G.planets.filter(s => s.good === g && G.routes.some(r => r.stops.includes(s) && r.stops.includes(b))); // sellers of g that share a route with buyer b
function faced(s) { // the demand a seller is asked to cover: each buyer it shares a route with, split between the sellers that buyer can draw on
  let n = 0; const seen = new Set(); for (const r of G.routes) if (r.stops.includes(s)) for (const b of r.stops) if (b !== s && !seen.has(b) && b.wants.includes(s.good)) { seen.add(b); n += b.rate[s.good] / reachers(b, s.good).length; } return n;
}
