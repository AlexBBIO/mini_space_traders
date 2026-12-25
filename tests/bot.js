const { chromium } = require('playwright');
const path = require('path'), play = require('./player.js');
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1200, height: 800 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  const html = require('fs').readFileSync(path.join(__dirname, '..', 'dist', 'game.html'), 'utf8');
  await pg.setContent('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><style>[hidden]{display:none!important}</style><body style="margin:0">' + html + '</body></html>');
  await pg.click('#start');
  // bot runs
  for (let run = 0; run < 6; run++) {
    const res = await pg.evaluate(play => { // a different galaxy each run, taking the first upgrade of every pair
      __ol.begin('random'); __ol.manual = true; return new Function('return ' + play)()(__ol, offer => offer[0], 3600); }, play.toString());
    console.log(JSON.stringify(res));
  }
  await pg.waitForTimeout(2300); // the collapse plays out before the summary appears
  await pg.evaluate(() => { document.getElementById('over').hidden = true; __ol.G.sel = __ol.G.routes[1]; });
  await pg.waitForTimeout(700);
  await pg.screenshot({ path: path.join(__dirname, 'over.png') });
  const dep = await pg.evaluate(() => { document.getElementById('again').click(); __ol.manual = true; const o = __ol, G = o.G;
    for (let i = 0; i < 20 * 50; i++) o.step(0.05); // wait for a fourth world
    G.kit.depot = 2; G.nextPlanetT = 1e9; G.nextRushT = 1e9; const [a, c, d, b] = G.planets;
    for (const q of G.planets) { q.wants = []; q.rate = {}; q.accD = {}; q.orders = {}; q.res = {}; } b.wants = [a.good]; b.rate[a.good] = 1.2; b.accD[a.good] = 0;
    const ok1 = o.buildDepot(c), ok2 = o.buildDepot(d); G.routes.slice().forEach(o.removeRoute);
    o.createRoute([a, c]); o.createRoute([c, d]); o.createRoute([d, b]); let peak1 = 0, peak2 = 0; const before = G.delivered;
    for (let i = 0; i < 20 * 150; i++) { o.step(0.05); peak1 = Math.max(peak1, c.items.length); peak2 = Math.max(peak2, d.items.length); }
    return { ok1, ok2, chainDelivered: G.delivered - before, peak1, peak2, astock: a.stock, ships: G.ships.length, planets: G.planets.length }; });
  console.log('depot relay', JSON.stringify(dep));
  await pg.waitForTimeout(300); await pg.screenshot({ path: path.join(__dirname, 'depot.png') });
  // fresh game screenshot mid-play
  await pg.evaluate(() => { document.getElementById('again').click(); __ol.manual = true; const o = __ol, G = o.G;
    o.createRoute([G.planets[0], G.planets[1]]); o.createRoute([G.planets[0], G.planets[2], G.planets[1]]);
    for (let i = 0; i < 20 * 150; i++) o.step(0.05); });
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: path.join(__dirname, 'play.png') });
  await pg.setViewportSize({ width: 400, height: 760 }); await pg.emulateMedia({ colorScheme: 'dark' });
  await pg.waitForTimeout(500);
  await pg.screenshot({ path: path.join(__dirname, 'phone.png') });
  console.log('errors', errs);
  await b.close();
})();
