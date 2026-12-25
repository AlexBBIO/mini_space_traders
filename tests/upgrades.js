// The weekly upgrade pick: everyone in a day's galaxy is offered the same pairs, the clock waits for an answer, each upgrade does what it says,
// and depots and wormholes can be placed and moved with the mouse.
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1200, height: 800 } }), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.join(__dirname, '..', 'dist', 'index.html'));
  const checks = [], ok = (name, pass) => checks.push((pass ? 'pass ' : 'FAIL ') + name), is = f => pg.evaluate(f);
  const offers = await is(() => { const run = (mode, play) => { const o = __ol; o.begin(mode); o.manual = true; const G = o.G, seen = [];
      while (G.t < 1500) { o.step(play ? .05 : 1 / 60); for (const p of G.planets) p.over = 0; if (G.offer) { seen.push(G.t.toFixed(0) + G.offer); if (play) o.takeUpgrade(G.offer[1]); else G.offer = null; } }
      return seen; };
    return { a: run('daily', false), b: run('daily', true), c: run('random', false), cycle: new Set([1, 2, 3, 4, 5, 6].map(w => __ol.offerFor('x', w).slice().sort().join())).size }; });
  ok('a pick every two minutes', offers.a.length === 12 && offers.a[0].startsWith('120')); ok('the same offers in a day’s galaxy, whatever was taken', offers.a.join() === offers.b.join());
  ok('other galaxies are offered others', offers.a.join() !== offers.c.join()); ok('all six pairs come up before any repeats', offers.cycle === 6);

  await is(() => { __ol.begin('daily'); __ol.manual = true; for (let i = 0; i < 2 * 118 * 10; i++) __ol.step(.05); for (const p of __ol.G.planets) p.over = 0; __ol.manual = false; });
  await pg.waitForSelector('#pick:not([hidden])'); const t = await is(() => __ol.G.t); await pg.waitForTimeout(500);
  ok('the clock waits for an answer', t === await is(() => __ol.G.t)); await pg.keyboard.press('Enter'); await pg.keyboard.press('Space');
  ok('a stray key does not choose', await is(() => !!__ol.G.offer));
  const took = await is(() => __ol.G.offer[0]); await pg.click('.pick-cards button'); await pg.waitForTimeout(100);
  ok('choosing takes the upgrade and lets time run on', await pg.evaluate(k => __ol.G.took[k] === 1 && !__ol.G.offer, took) && await pg.isHidden('#pick') && await is(() => __ol.G.t) > t);

  const effect = await is(() => { const o = __ol; o.begin('daily'); o.manual = true; const G = o.G, was = { cap: G.cap, accel: G.accel }; for (const k of ['hold', 'eng', 'depot', 'gate']) { G.offer = [k, 'x']; o.takeUpgrade(k); }
    G.offer = ['hold', 'eng']; return { cap: G.cap - was.cap, faster: G.accel > was.accel, kit: { ...G.kit }, refused: o.takeUpgrade('gate') || (G.offer = null) }; });
  ok('each upgrade does what it says', effect.cap === 2 && effect.faster && effect.kit.depot === 1 && effect.kit.gate === 1 && !effect.refused);
  const at = i => pg.evaluate(i => { const c = document.getElementById('c').getBoundingClientRect(), [x, y] = __ol.toScreen(__ol.G.planets[i]); return [x + c.x, y + c.y]; }, i);
  const drag = async (i, j) => { await pg.mouse.move(...await at(i)); await pg.mouse.down(); await pg.mouse.move(...await at(j), { steps: 6 }); await pg.mouse.up(); };
  await is(() => { __ol.G.nextPlanetT = 1e9; }); await pg.waitForTimeout(400);
  const time = () => is(() => { const o = __ol, G = o.G, r = o.createRoute([G.planets[0], G.planets[1]]), s = G.ships.at(-1); s.state = 'fly'; s.at = null; s.idx = 1; s.prev = 0; s.tau = 0; let n = 0; while (s.state === 'fly' && n < 9999) { o.step(.05); n++; } o.removeRoute(r); return n * .05; });
  const slow = await time(); await pg.click('#place-gate'); await drag(0, 1);
  ok('dragging between two worlds opens a wormhole', await is(() => __ol.G.gates.length === 1 && __ol.G.kit.gate === 0 && !__ol.G.routes.length)); const fast = await time();
  ok(`a trip through it takes two seconds (${fast.toFixed(1)}, was ${slow.toFixed(1)})`, Math.abs(fast - 2) < .11 && slow > 4);
  await pg.click('#place-gate'); await drag(0, 1); ok('and it can be picked up again', await is(() => __ol.G.gates.length === 0 && __ol.G.kit.gate === 1)); await pg.keyboard.press('Escape');
  await pg.click('#place-depot'); await pg.mouse.click(...await at(2)); ok('a click builds a depot', await is(() => __ol.G.planets[2].depot && !__ol.G.kit.depot));
  await pg.click('#place-depot'); await pg.mouse.click(...await at(2)); await pg.mouse.click(...await at(3)); ok('and it can be moved', await is(() => !__ol.G.planets[2].depot && __ol.G.planets[3].depot && !__ol.G.kit.depot));
  console.log(checks.join('\n')); console.log('errors', errs); await b.close(); process.exit(errs.length || checks.some(c => c.startsWith('FAIL')) ? 1 : 0);
})();
