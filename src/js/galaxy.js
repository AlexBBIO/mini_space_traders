// The galaxy: dealing a run from its seed, worlds joining and growing, and the ledger of what is made and wanted.
function newGame(day) { // day: 'YYYY-MM-DD' deals that day's galaxy; nothing deals a random one
  const seed = day ? 'day:' + day : 'r' + Math.random().toString(36).slice(2, 10);
  [RM, RP, RE, RS] = ['map', 'plan', 'event', 'noise'].map(k => stream(hash(seed + '/' + k)));
  G = { seed, day: day || null, sec: 0, overAt: 0, t: 0, credits: 60, delivered: 0, earned: 0, planets: [], dormant: [], dust: [], next: null, routes: [], ships: [], reserve: 4, cooling: [], licences: 3,
    bought: { ship: 0, lic: 0 }, week: 0, offer: null, took: { hold: 0, eng: 0, depot: 0, gate: 0 }, kit: { depot: 0, gate: 0 }, gates: [], cap: 6, accel: 12, nextPlanetT: 60, rush: null, crunch: null, nextRushT: 75,
    over: null, sel: null, nextId: 1, floats: [], active: 0, warned: new Set(), pool: [0, 0, 0, 0, 0], nextGood: null, nextGrowT: Infinity, diagT: 0, diag: GOODS.map(() => ({ dry: 0, flatOut: 0, overAsked: 0, crunch: 0, unlinked: 0, sellerElsewhere: 0, held: 0 })) };
  makeGalaxy();
  for (const p of G.planets) { p.accS = 1; p.wants.forEach((g, i) => p.accD[g] = i ? rnd(.4, .9, RP) : rnd(.9, .99, RP)); } // no slow start: every world has a unit ready and places its first order within a few seconds
}
function makeGalaxy() { // every world in the galaxy exists from the start, scattered over a disc with three spiral arms; most are dormant until the network reaches them
  const spots = [], xy = (r, a) => [Math.cos(a) * r, Math.sin(a) * r], twist = rnd(0, 6.2832, RM), ARMS = 3, WIND = 2.5;
  const add = (r, a, gap) => { const [x, y] = xy(r, a); if (spots.every(q => Math.hypot(x - q.x, y - q.y) > gap)) { spots.push({ r, ang: a, x, y }); return true; } return false; };
  for (let tries = 0; tries < 3000 && spots.length < 64; tries++) { // scattered across the disc, thicker along the arms, so any patch of it is a cluster of neighbours and not a single file
    const t = RM(), r = 300 + t * 810; add(r, RM() < .65 ? twist + (tries % ARMS) * 6.2832 / ARMS + t * WIND + rnd(-.5, .5, RM) : rnd(0, 6.2832, RM), 230); }
  for (let i = 0; i < 1100; i++) { const r = 230 + RM() * 930, a = twist + (i % ARMS) * 6.2832 / ARMS + (r - 300) / 800 * WIND + rnd(-.2, .2, RM) + rnd(-.14, .14, RM);
    G.dust.push({ r, ang: a, w: orbW(r), a: rnd(.25, .8, RM), s: RM() < .25 ? 2.5 : 1.5 }); }
  const home = spots.slice().sort((p, q) => Math.abs(p.r - 600) - Math.abs(q.r - 600))[0];
  { const left = spots.filter(p => p !== home), order = [home]; let cx = home.x, cy = home.y; // roughly the order the network will reach them: always the world nearest the middle of those already in
    while (left.length) { left.sort((p, q) => Math.hypot(p.x - cx, p.y - cy) - Math.hypot(q.x - cx, q.y - cy)); const p = left.shift(); order.push(p); cx += (p.x - cx) / order.length; cy += (p.y - cy) / order.length; }
    spots.splice(0, spots.length, ...order); }
  const g0 = shuffle([0, 1, 2, 3], RM), used = [0, 0, 0, 0, 0];
  spots.forEach((sp, i) => { let good; // goods are dealt out evenly along that order, with Fuel first appearing a little way out
    if (i < 4) good = g0[i]; else if (i === 6) good = 4; else { const n = i < 6 ? 4 : 5, mn = Math.min(...used.slice(0, n)); good = pick(used.slice(0, n).map((c, g) => c === mn ? g : -1).filter(g => g >= 0), RM); }
    used[good]++;
    G.dormant.push({ id: G.nextId++, name: nameIt(), r: sp.r, ang: sp.ang, level: 1, grewAt: -99, news: [], since: {}, w: orbW(sp.r), good, stock: 0, depot: false, items: [], purgeT: 4, accS: 0,
      over: 0, born: 0, bornS: 0, wants: [], rate: {}, accD: {}, orders: {}, res: {}, x: sp.x, y: sp.y }); });
  for (let i = 0; i < 4; i++) { G.dormant[0].level = 2; activate(G.dormant[0]); } // the player starts with the home world and its three nearest neighbours, each making two units
  shuffle(G.planets.slice(), RP).forEach((p, i) => { for (let k = i < 2 ? 2 : 1; k > 0; k--) { const g = spareFor(p); if (g != null) buyUnit(p, g); } }); // they buy six of those eight units: SPARE is left over for whoever joins next
  setNext();
}
function activate(p) { // a dormant world joins the network: its output adds matching demand to the ledger
  G.dormant.splice(G.dormant.indexOf(p), 1); p.born = G.t; p.bornS = G.sec; p.accS = rnd(.3, .8, RP); G.planets.push(p); G.active = Math.max(G.active, p.good + 1); G.pool[p.good] += p.level;
}
function nextWorld() { // the dormant world nearest the middle of the network wakes next, so the network grows as a cluster and not a chain
  const n = G.planets.length, cx = G.planets.reduce((s, p) => s + p.x, 0) / n, cy = G.planets.reduce((s, p) => s + p.y, 0) / n;
  let best = null, bd = Infinity; for (const d of G.dormant) { const m = Math.hypot(d.x - cx, d.y - cy); if (m < bd) { bd = m; best = d; } } return best;
}
function setNext() { // which world joins next (the nearest the middle of the network) and what it will sell. Both are settled as soon as the last one has joined, and shown on the map
  const d = G.planets.length < MAXP ? nextWorld() : null;
  if (d) { if (G.nextGood == null) G.nextGood = chooseGood(); d.good = G.nextGood; }
  G.next = d;
}
function chooseGood() { // the good the network makes least of, so long as the newcomer will find something else to buy. Fuel first appears with the seventh world
  const all = [...Array(G.planets.length >= 6 ? 5 : 4).keys()], sup = all.map(g => G.planets.reduce((n, p) => n + (p.good === g ? p.level : 0), 0));
  const ok = all.filter(g => G.pool.some((v, h) => h !== g && v > 0)), c = ok.length ? ok : all, mn = Math.min(...c.map(g => sup[g]));
  return pick(c.filter(g => sup[g] === mn), RP);
}
function place(p) { p.x = Math.cos(p.ang) * p.r; p.y = Math.sin(p.ang) * p.r; }
function nameIt() {
  for (;;) { let n = pick(SYL, RM) + pick(SYL, RM); if (RM() < .3) n += pick(SYL, RM);
    n = n[0].toUpperCase() + n.slice(1); if (!G.planets.some(p => p.name === n) && !G.dormant.some(p => p.name === n)) return n; }
}
/* The ledger. G.pool[g] is the units of good g that are made but that nobody buys yet. It adds up to SPARE at all times, and only its mix
   changes. Nothing a world already buys is ever taken away.
   - A world joins at level 1: its one unit goes into the pool, and it starts buying one unit of another good out of the pool.
   - A world grows a level: it makes one more unit (into the pool) and buys one more unit (out of the pool), of a new good or more of one it has.
   - Now and then a world grows by wanting the good the next newcomer will sell, before that world has joined. That good is then one unit short
     until it arrives: pool[g] is -1 for that while, and never lower. */
function spareFor(p) { // the good p should buy its next unit of: whichever other good has most to spare, preferring one it does not buy yet
  const can = G.pool.map((v, g) => g).filter(g => g !== p.good && G.pool[g] > 0); if (!can.length) return null;
  const top = Math.max(...can.map(g => G.pool[g])), best = can.filter(g => G.pool[g] === top), fresh = best.filter(g => !p.wants.includes(g));
  return pick(fresh.length ? fresh : best, RP);
}
function buyUnit(p, g) { // p wants one more unit of g from now on
  const more = p.wants.includes(g); if (!more) { p.wants.push(g); p.rate[g] = 0; p.accD[g] = rnd(-.2, .5, RP); }
  p.rate[g] += WANT; G.pool[g]--; p.since[g] = G.t; if (started && G.t - p.born > 1) { G.floats.push({ p, text: more ? 'wants more ' : 'now buys ', g, t: -1.5 }); p.news.push({ g, k: unitsOf(p, g) - 1, t: G.t, more }); } // news: the new unit is pointed out on the map for a while
}
function grow() { // one world goes up a level
  for (const p of shuffle(G.planets.filter(p => p.level < MAX_LEVEL && G.sec - p.bornS > 40), RP)) {
    const ahead = G.next && G.nextGood !== p.good && G.pool[G.nextGood] === 0 && G.nextPlanetT - G.sec < 45 && RP() < .4; // it wants what the next world will bring
    G.pool[p.good]++; const g = ahead ? G.nextGood : spareFor(p);
    if (g == null || (G.next && !G.pool.some((v, h) => h !== G.nextGood && v - (h === g) > 0))) { G.pool[p.good]--; continue; } // nothing to buy, or it would leave the next newcomer nothing to buy
    p.level++; p.grewAt = G.t; buyUnit(p, g); sfx('join'); logEvent('grew to level ' + p.level + ', wants ' + GOODS[g] + (ahead ? ' (ahead of supply)' : ''), p.name);
    toast(ahead ? `${p.name} has grown. It wants ${gn(g)}, which is short until ${G.next.name} joins.` : `${p.name} has grown: it makes more ${gn(p.good)} and wants more ${gn(g)}.`, ahead, p); return; }
}
function awaken() {
  if (!G.dormant.includes(G.next)) setNext(); const p = G.next; if (!p) return; activate(p); // the one the map has been pointing at
  const g = spareFor(p); if (g != null) buyUnit(p, g); // it arrives buying one unit of something the network has spare
  G.nextGood = null; setNext();
  sfx('join'); logEvent('joined: ' + GOODS[p.good], p.name);
  toast(`${p.name} joins the network, selling ${gn(p.good)}.`, false, p);
}
