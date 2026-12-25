// The weekly upgrade pick: what is offered and when, what each upgrade does, and putting depots and wormholes on the map. The panel itself is in upgrade-view.js.
const WEEK = 120, HOLD_STEP = 2, ENGINE_STEP = 1.2, WORMHOLE_TIME = 2;
const UPGRADES = ['hold', 'eng', 'depot', 'gate'], PAIRS = UPGRADES.flatMap((a, i) => UPGRADES.slice(i + 1).map(b => [a, b]));
/* Every two minutes the run stops and the player takes one of two upgrades. All six pairs come up once, in a shuffled order, before any repeats.
   What is offered depends only on the seed and the week, never on what the player has done, so everyone in a day's galaxy is offered the same.
   All of it is plain data on G: week (picks offered so far), offer (the pair waiting for an answer, or null), took (how many of each were taken),
   kit (depots and wormholes not on the map yet) and gates (wormholes on the map, as pairs of world ids, lower first). */
function offerFor(seed, week) {
  const n = PAIRS.length, r = stream(hash(`${seed}/pick${Math.floor((week - 1) / n)}`));
  return shuffle(shuffle(PAIRS.slice(), r)[(week - 1) % n].slice(), r);
}
function takeUpgrade(k) {
  if (!G.offer || !G.offer.includes(k)) return false;
  G.offer = null; G.took[k]++;
  if (k === 'hold') G.cap += HOLD_STEP; else if (k === 'eng') G.accel += ENGINE_STEP; else G.kit[k]++;
  if (k === 'hold' || k === 'eng') for (const r of G.routes) r.fleetSamples.length = 0;
  sfx('buy'); logUpgrade(k); return true;
}
const logUpgrade = (item, world) => { if (LOG.run && !manual) LOG.run.purchases.push({ t: Math.round(G.t), item, ...(world && { world }) }); };
// Depots
function buildDepot(p) {
  if (!G.kit.depot || p.depot) return false;
  G.kit.depot--; p.depot = true; p.items = []; depotChanged(p); sfx('route'); logUpgrade('depot built', p.name); return true;
}
function takeDepot(p) { // back into the kit, to build somewhere else. What it held is lost
  if (!p.depot) return false;
  G.kit.depot++; p.depot = false; p.items = [];
  for (const s of G.ships) for (const c of s.cargo) if (c.relay && c.to === p) { c.to = null; c.relay = false; } // units bound for it look for a buyer at the next stop
  depotChanged(p); sfx('route'); return true;
}
function depotChanged(p) { for (const r of G.routes) if (r.stops.includes(p)) r.fleetSamples.length = 0; }
// Wormholes: every route that flies directly between the two worlds goes through
const gateAt = (a, b) => G.gates.findIndex(w => w.a === Math.min(a.id, b.id) && w.b === Math.max(a.id, b.id));
function openGate(a, b) {
  if (!G.kit.gate || a === b || gateAt(a, b) >= 0) return false;
  G.kit.gate--; G.gates.push({ a: Math.min(a.id, b.id), b: Math.max(a.id, b.id) }); gatesChanged(); logUpgrade('wormhole opened', a.name + ' to ' + b.name); return true;
}
function takeGate(i) { if (!G.gates[i]) return false; G.gates.splice(i, 1); G.kit.gate++; gatesChanged(); return true; }
function gatesChanged() { for (const r of G.routes) r.fleetSamples.length = 0; sfx('route'); }
