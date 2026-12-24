// The selected route's supply, demand and fleet reading.
// Observations use game time, so selecting a route, pausing or changing speed cannot age its statistics.
function sampleFleet(r) {
  const cutoff = G.t - 60;
  for (const events of [r.sold, r.handoffs]) {
    while (events.length && events[0][0] <= cutoff) events.shift();
  }
  const ships = shipsOn(r);
  if (!ships.length) return;
  // A waiting job needs actual freight and an unreserved order. Depot buffer top-ups
  // alone are never evidence that a freighter is missing.
  let ready = 0;
  for (const p of r.stops) {
    ready += waitingUnits(r, p);
    if (ready >= 2) break;
  }
  const idle = s => s.state === 'dock' && !s.cargo.length;
  r.fleetSamples.push({ t: G.t, waiting: ready >= 2, busy: !ships.some(idle),
    recallIdle: idle(ships[ships.length - 1]), arrived: r.lastArrival > G.t - 1 });
  while (r.fleetSamples.length && r.fleetSamples[0].t <= cutoff) r.fleetSamples.shift();
}

// Freight can change lines only at a depot. An origin can load any staffed line
// through it. When inspecting an unstaffed line, show its potential trading partners.
function freightReach(origin, routes, allowBoarding) {
  const worlds = new Set([origin]), visited = new Set();
  const next = allowBoarding || origin.depot ? [origin] : [];
  for (const stop of next) for (const r of routes) {
    if (visited.has(r) || !r.stops.includes(stop)) continue;
    visited.add(r);
    for (const p of r.stops) {
      if (!worlds.has(p) && p.depot) next.push(p);
      worlds.add(p);
    }
  }
  return worlds;
}

// Estimate the sustainable rate available at each buyer. Share each seller's
// capacity among its reachable buyers, giving first claim to the least-covered
// demand. Rebalancing accounts for buyers with alternative suppliers.
function shareSupply(pools, needs) {
  const allocated = new Map([...needs.keys()].map(p => [p, 0]));
  for (let pass = 0; pass < 12; pass++) {
    let change = 0;
    for (const pool of pools) {
      for (const [p, previous] of pool.share) allocated.set(p, allocated.get(p) - previous);
      const coverage = p => allocated.get(p) / needs.get(p);
      const order = pool.buyers.slice().sort((a, b) => coverage(a) - coverage(b));
      let rate = pool.capacity, weight = 0, level = 0;
      for (const p of order) {
        if (weight && rate / weight < coverage(p)) break;
        rate += allocated.get(p); weight += needs.get(p); level = rate / weight;
      }
      for (const p of order) {
        const share = Math.max(0, level * needs.get(p) - allocated.get(p));
        change = Math.max(change, Math.abs(share - (pool.share.get(p) || 0)));
        pool.share.set(p, share); allocated.set(p, allocated.get(p) + share);
      }
    }
    if (change < .0001) break;
  }
  return allocated;
}

function routeBalance(r) {
  const staffed = new Set(G.ships.map(s => s.route));
  const other = G.routes.filter(q => q !== r && staffed.has(q));
  const network = other.concat(r);
  const sides = r.stops.map(p => freightReach(p, other, false));
  const origins = G.planets.map(p => ({ p, reach: freightReach(p, network, true) }));
  const rows = [];
  for (let g = 0; g < G.active; g++) {
    const needs = new Map(G.planets.filter(p => p.wants.includes(g)).map(p => [p, demandRate(p, g)]));
    const pools = [], served = new Set();
    for (const { p: seller, reach } of origins) {
      if (seller.good !== g) continue;
      const buyers = [...needs.keys()].filter(b => b !== seller && reach.has(b));
      if (!buyers.length) continue;
      pools.push({ buyers, capacity: supplyRate(seller), share: new Map() });
      for (const b of buyers) {
        if (sides.some((side, i) => side.has(seller) && (seller === r.stops[i] || !side.has(b)) &&
          sides.some((far, j) => j !== i && far.has(b) && (b === r.stops[j] || !far.has(seller))))) served.add(b);
      }
    }
    if (!served.size) continue;
    const allocated = shareSupply(pools, needs);
    const row = { g, supply: 0, demand: 0, short: [], delivered: 0, relayed: 0 };
    for (const b of served) {
      row.supply += allocated.get(b); row.demand += needs.get(b);
      if (allocated.get(b) + .0005 < needs.get(b)) row.short.push(b.name);
    }
    row.delivered = r.sold.filter(([t, good]) => good === g && t > G.t - 60).length;
    row.relayed = r.handoffs.filter(([t, good]) => good === g && t > G.t - 60).length;
    rows.push(row);
  }
  return rows;
}

function fleetVerdict(r, rows) {
  if (!rows.length) return 'No trade';
  const count = shipsOn(r).length;
  if (!count) return 'Needs a ship';
  const samples = r.fleetSamples;
  if (!samples.length || G.t - samples[0].t < 40) return 'Measuring';
  const recent = samples.filter(s => s.t > G.t - 15);
  const busyQueue = s => s.waiting && s.busy;
  const fraction = (list, test) => list.filter(test).length / Math.max(1, list.length);
  if (fraction(samples, busyQueue) >= .6 && fraction(recent, busyQueue) >= .6) return 'Likely needs +1';
  if (count > 1 && fraction(samples, s => s.recallIdle) >= .8 && fraction(recent, s => s.recallIdle) >= .8 &&
      fraction(samples, s => s.waiting) < .15 && samples.some(s => s.arrived)) return 'Likely 1 spare';
  if (rows.some(row => row.short.length) && fraction(recent, s => !s.busy && !s.waiting) >= .5) return 'Supply limited';
  if (samples.filter(s => s.arrived).length < 2) return samples.some(s => s.busy) ? 'Measuring' : 'Light traffic';
  return 'Keeping up';
}

let liveSig = '', liveT = 0;
function routeLive(r) {
  const rows = routeBalance(r);
  const limited = rows.filter(row => row.short.length);
  const balance = limited.length ? limited.map(row => GOODS[row.g]).join(', ') + ' short' : 'Supply matched';
  const fleet = fleetVerdict(r, rows);
  const headline = rows.length ? balance : 'No matching trade';
  const summary = `<div class="route-summary"><b class="${limited.length ? 'short' : ''}">${headline}</b><span>Fleet · ${fleet}</span></div>`;
  if (!rows.length) return summary;
  const body = rows.map(row => {
    const moved = row.delivered + row.relayed;
    const shortage = row.short.length ? 'Short at ' + row.short.join(', ') : 'Supply covers demand';
    return `<tr><th scope="row">${GSVG[row.g]}${GOODS[row.g]}</th><td title="${shortage}" class="${row.short.length ? 'short' : ''}">${perMin(row.supply)}</td><td>${perMin(row.demand)}</td><td title="${row.delivered} delivered · ${row.relayed} handed to a depot">${moved}</td></tr>`;
  }).join('');
  return summary + `<table class="route-rates" aria-label="Route supply and demand per game minute, and units moved in the past minute"><thead><tr><th scope="col">Good</th><th scope="col" title="Estimated sustainable units per game minute at these buyers, including shared supply">Supply/min</th><th scope="col" title="Current buyer demand per game minute">Need/min</th><th scope="col" title="Units delivered or handed to a depot by this route in the last 60 game seconds">Moved/60s</th></tr></thead><tbody>${body}</tbody></table>`;
}
function syncLive() { const el = $('rlive'); if (!el || !G.sel) return; const now = performance.now(); if (now - liveT < 250) return; liveT = now; // a few times a second is plenty, and it leaves the panel's buttons alone
  const h = routeLive(G.sel); if (h !== liveSig) { liveSig = h; el.innerHTML = h; }
}
