/* ---------- run log: each run's pacing is saved so difficulty can be tuned from real play: to this page's own database inside Claude, to the site's api/runs when hosted.
   The end screen can also copy the record, which works anywhere ---------- */
const LOG = { db: null, run: null, id: '', busy: false, dirty: false, next: 30, api: /^https?:$/.test(location.protocol) && !(window.claude && window.claude.use) };
if (window.claude && window.claude.use) window.claude.use('db').then(d => { LOG.db = d; }, () => {});
function logStart() {
  LOG.id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); LOG.next = 30;
  LOG.run = { version: 32, galaxy: G.day ? 'daily ' + G.day : 'random', seed: G.seed, stopsRemoved: 0, audioDrops: 0, started: new Date().toISOString(), window: W + 'x' + H, ended: false, seconds: 0, delivered: 0, earned: 0, realSecondsAtSpeed: { paused: 0, x1: 0, x2: 0, x3: 0 },
    routesOpened: 0, routesRemoved: 0, zoomedOrPanned: false, music: A.music, soundEffects: A.sfx, purchases: [], events: [], timeline: [] };
}
const fedBy = (p, g) => G.routes.some(r => r.stops.includes(p) && (r.stops.some(z => z.good === g) // some route brings g to p: straight from a seller, or through a depot that another route with a seller reaches
  || r.stops.some(d => d.depot && G.routes.some(r2 => r2 !== r && r2.stops.includes(d) && r2.stops.some(z => z.good === g)))));
function logSample() {
  const tot = G.planets.map(totalOrders);
  LOG.run.timeline.push({ t: Math.round(G.t), routeDetail: logRoutes(), worlds: G.planets.length, routes: G.routes.length, routesIdle: G.routes.filter(r => !shipsOn(r).length || !trades(r)).length, freighters: G.ships.length, reserve: G.reserve,
    credits: G.credits, hold: G.cap, engineLevel: G.took.eng, wormholes: G.gates.length, depots: G.planets.filter(p => p.depot).length, openOrders: tot.reduce((a, b) => a + b, 0), worstWorldOrders: Math.max(...tot),
    worldsInTrouble: G.planets.filter(p => p.over > 0).length, stock: G.planets.reduce((n, p) => n + p.stock, 0), delivered: G.delivered, midWorldUnitsPerMin: +(tempoNow() * 60).toFixed(1),
    goods: GOODS.map((name, g) => { const sellers = G.planets.filter(p => p.good === g), buyers = G.planets.filter(p => p.wants.includes(g)); if (!sellers.length && !buyers.length) return null; // per good: is it short because of supply, or because nothing links buyer to seller?
      return { good: name, sellers: sellers.length, buyers: buyers.length, supplyRate: +sellers.reduce((n, p) => n + out(p), 0).toFixed(2), demandRate: +buyers.reduce((n, p) => n + p.rate[g], 0).toFixed(2), stock: sellers.reduce((n, p) => n + p.stock, 0), inDepots: G.planets.reduce((n, z) => n + z.items.filter(v => v === g).length, 0), inTransit: G.ships.reduce((n, o) => n + o.cargo.filter(c => c.g === g).length, 0),
        sellerDetail: sellers.map(p => ({ world: p.name, level: p.level, makes: out(p), askedFor: +faced(p).toFixed(2), stock: p.stock, onRoutes: G.routes.filter(r => r.stops.includes(p)).length })),
        secondsSoFar: Object.fromEntries(Object.entries(G.diag[g]).map(([k, v]) => [k, Math.round(v)])), // see diagTick for what each counter means
        ordersWaiting: buyers.reduce((n, p) => n + ordersOf(p, g), 0), buyersWithNoRouteToASeller: buyers.filter(p => !fedBy(p, g)).length }; }).filter(Boolean) });
}
function logSave() {
  const r = LOG.run; if (!(LOG.db || LOG.api) || !r || manual) return; if (LOG.busy) { LOG.dirty = true; return; } LOG.busy = true;
  r.seconds = Math.round(G.t); r.delivered = G.delivered; r.earned = G.earned; r.music = A.music; r.soundEffects = A.sfx; r.saved = new Date().toISOString();
  const body = LOG.db ? '' : JSON.stringify({ id: LOG.id, run: r }); // keepalive lets a save outlive the page, but browsers refuse it for bodies over 64 KB, so a long run's record goes as an ordinary request
  const sent = LOG.db ? LOG.db.doc('runs/' + LOG.id).set(JSON.parse(JSON.stringify(r)))
    : fetch('api/runs', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: body.length < 60000 }).then(a => { if (a.status === 404 || a.status === 503) LOG.api = false; }); // no log store on this site: stop trying
  sent.catch(() => {}).then(() => { LOG.busy = false; if (LOG.dirty) { LOG.dirty = false; logSave(); } });
}
function logTick(dt) { // called every frame of a live run
  const r = LOG.run; if (!r || r.ended || manual) return; r.realSecondsAtSpeed[speed ? 'x' + speed : 'paused'] += dt;
  if (G.t >= LOG.next) { LOG.next += 30; logSample(); if (r.timeline.length % 2 === 0) logSave(); }
}
const logRoutes = () => G.routes.map(r => ({ route: r.n, stops: r.stops.map(p => `${p.name} (${GOODS[p.good]} x${p.level}${p.depot ? ', depot' : ''})`), freighters: shipsOn(r).length,
  carrying: GOODS.map((name, g) => [name, shipsOn(r).reduce((n, o) => n + o.cargo.filter(c => c.g === g).length, 0)]).filter(e => e[1]).map(e => e.join(' x')).join(', '),
  deliveredLastMinute: r.sold.filter(e => e[0] > G.t - 60).length }));
function logEnd() { // what the collapsing world was short of, and whether routes, freighters or stock were the missing piece
  const r = LOG.run, p = G.over; if (!r || !p) return; r.ended = true;
  r.collapse = { world: p.name, level: p.level, ordersLimit: crit(p), joinedAt: Math.round(p.born), goods: p.wants.filter(g => ordersOf(p, g)).map(g => {
    const rs = G.routes.filter(q => q.stops.includes(p) && q.stops.some(z => z !== p && z.good === g)), sellers = [...new Set(rs.flatMap(q => q.stops.filter(z => z !== p && z.good === g)))];
    return { good: GOODS[g], orders: ordersOf(p, g), onTheWay: resOf(p, g), routesToASeller: rs.length, freightersOnThem: rs.reduce((n, q) => n + shipsOn(q).length, 0), stockAtThoseSellers: sellers.reduce((n, z) => n + z.stock, 0),
      crunchAtSeller: !!(G.crunch && sellers.includes(G.crunch.p)), surgeHere: !!(G.rush && G.rush.p === p && G.rush.g === g),
      secondsSinceItLastWantedMore: Math.round(G.t - (p.since[g] || 0)), // was this a demand that had only just appeared?
      onTheBoard: { atSellers: G.planets.reduce((n, z) => n + (z.good === g ? z.stock : 0), 0), inDepots: G.planets.reduce((n, z) => n + z.items.filter(v => v === g).length, 0), inFreighters: G.ships.reduce((n, o) => n + o.cargo.filter(c => c.g === g).length, 0) },
      depotsThatCouldFeedIt: [...new Set(G.routes.filter(q => q.stops.includes(p)).flatMap(q => q.stops.filter(d => d.depot && d !== p && G.routes.some(r2 => r2 !== q && r2.stops.includes(d) && r2.stops.some(z => z.good === g)))))]
        .map(d => ({ depot: d.name, holding: d.items.filter(v => v === g).length, unitsHeadingThere: G.ships.reduce((n, o) => n + o.cargo.filter(c => c.relay && c.to === d && c.g === g).length, 0) })) }; }),
    routes: logRoutes() };
  logSample(); logSave();
}
async function logCopy() { // the run record as text, to paste wherever it is wanted
  const r = LOG.run, msg = $('copy-msg'); if (!r) return; const text = JSON.stringify(r); let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try { ok = document.execCommand('copy'); } catch (e2) {} t.remove(); }
  msg.textContent = ok ? 'Copied.' : 'Could not copy from this page.';
}
const logEvent = (kind, world) => { if (LOG.run && !manual) LOG.run.events.push({ t: Math.round(G.t), kind, world }); };
