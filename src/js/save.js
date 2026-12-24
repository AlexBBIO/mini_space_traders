/* Saving a run and picking it up again. There is one saved run. It is written every few seconds of play, when the menu opens and when the page is
   left, and removed when the run collapses, so quitting always leads back to the latest moment and never to an earlier one. That, and saving where
   the random streams have got to, keeps the daily board fair: closing the game cannot undo a mistake or deal different luck.
   The whole of G is written, whatever it holds, so new state needs no code here if it is plain data kept in G (ids, not functions) and newGame gives
   it a default: a save from before it existed gets that default. State added to every world, route or freighter needs a default in loadRun. */
const SAVE_V = 1, SAVE_EVERY = 5, TAB = Math.random().toString(36).slice(2); // SAVE_V goes up when an older save needs changing before it can be loaded
const SAVE = { next: 0, claimed: false }; // claimed: this window holds the saved run
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
function pack(root) { // an object as a flat list. Worlds, routes and freighters point at one another, so every reference is written as a place in the list
  const list = [root], at = new Map([[root, 0]]), nodes = [];
  const val = v => {
    if (v === null || typeof v === 'string' || typeof v === 'boolean' || Number.isFinite(v)) return v;
    if (v === undefined || typeof v === 'number') return { $: String(v) }; // Infinity and NaN, which JSON cannot write
    if (typeof v !== 'object') throw new Error('cannot save a ' + typeof v);
    if (!at.has(v)) { at.set(v, list.length); list.push(v); } return { $: at.get(v) };
  };
  for (let i = 0; i < list.length; i++) { const o = list[i]; // the list grows as it is walked
    nodes.push(Array.isArray(o) ? Array.from(o, val) : o instanceof Set ? { $set: [...o].map(val) } : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)]))); }
  return nodes;
}
function unpack(nodes) {
  const made = nodes.map(n => Array.isArray(n) ? [] : n.$set ? new Set() : {});
  const val = v => { if (v === null || typeof v !== 'object') return v; if (typeof v.$ === 'string') return v.$ === 'undefined' ? undefined : Number(v.$);
    if (!(v.$ in made)) throw new Error('damaged save'); return made[v.$]; };
  nodes.forEach((n, i) => { const o = made[i]; if (Array.isArray(n)) for (const v of n) o.push(val(v)); else if (n.$set) for (const v of n.$set) o.add(val(v)); else for (const k in n) o[k] = val(n[k]); });
  return made[0];
}
function saveRun(claim) { // answers whether the run is safely stored. claim: this window is starting or resuming it
  if (!started || G.over) return false;
  if (claim) SAVE.claimed = store.set('ol-save-by', TAB);
  else if (SAVE.claimed && store.get('ol-save-by') !== TAB) { runTaken(); return false; } // played on, or finished, in another window: this copy is out of date
  SAVE.next = G.t + SAVE_EVERY;
  const ok = SAVE.claimed && store.set('ol-save', JSON.stringify({ v: SAVE_V, mode, day: G.day, t: G.t, delivered: G.delivered, speed: lastSpeed,
    streams: [RM, RP, RE, RS].map(r => r.at()), log: { id: LOG.id, next: LOG.next, run: LOG.run }, game: pack(G) }));
  if (claim && !ok) store.del('ol-save'); // never leave the run before this one behind
  return ok;
}
function readSave() { try { const s = JSON.parse(store.get('ol-save')); return s && s.v <= SAVE_V && Array.isArray(s.game) ? s : null; } catch (e) { return null; } }
function dropSave() { if (SAVE.claimed && store.get('ol-save-by') === TAB) { store.del('ol-save'); store.del('ol-save-by'); } SAVE.claimed = false; }
function loadRun() { // puts the saved run in place of the current one; false if there is none to load
  const s = readSave(); if (!s) return false;
  try {
    const g = unpack(s.game); if (!g.planets.length || s.streams.length !== 4) throw new Error('damaged save');
    newGame(s.day); const fresh = G; G = Object.assign({}, fresh, g, { bought: Object.assign({}, fresh.bought, g.bought) }); // anything the save has never heard of keeps its starting value
    [RM, RP, RE, RS].forEach((r, i) => r.to(s.streams[i]));
    mode = s.mode; Object.assign(LOG, s.log); if (LOG.run) LOG.run.resumed = (LOG.run.resumed || 0) + 1;
    lastSpeed = s.speed || 1; return true;
  } catch (e) { store.del('ol-save'); return false; }
}
function runTaken() { SAVE.claimed = false; started = false; showTitle('That run was opened in another window.'); }
const saveAway = () => { if (started && !G.over && !manual) saveRun(); };
addEventListener('pagehide', saveAway);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveAway(); });
addEventListener('storage', e => { // another window changed the saved run
  if (e.key === 'ol-save-by' && SAVE.claimed && started && !G.over && e.newValue !== TAB) runTaken();
  else if (e.key === 'ol-save' && !started) syncContinue(); });
