// Saving: a loaded run must play on exactly as the original would have, luck included, and a saved run can never lead back to an earlier moment.
// Then the menus: every screen worked by keyboard alone, and volumes and choices remembered.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
(async () => {
  const checks = [], ok = (name, pass) => checks.push((pass ? 'pass ' : 'FAIL ') + name);
  const server = http.createServer((req, res) => { if (req.url !== '/') { res.statusCode = 404; return res.end(); } res.setHeader('content-type', 'text/html'); res.end(fs.readFileSync(path.join(__dirname, '..', 'dist', 'index.html'))); });
  await new Promise(r => server.listen(0, r)); const url = `http://localhost:${server.address().port}/`;
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1200, height: 800 } }), errs = [];
  const open = async () => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(url); return p; };
  const shown = (p, id) => p.locator('#' + id).isVisible(), t = p => p.evaluate(() => __ol.G.t), focus = p => p.evaluate(() => document.activeElement.id);
  let pg = await open();

  // a busy run, saved, then played on twice: once as it was, once from the save
  const same = await pg.evaluate(() => {
    const o = __ol; o.begin('daily'); o.manual = true; o.G.credits = 9000;
    const play = s => { for (let i = 0; i < s * 20; i++) { o.step(.05); for (const p of o.G.planets) p.over = 0; } };
    const P = o.G.planets; o.createRoute([P[0], P[1], P[2]]); o.createRoute([P[2], P[3], P[0]]); for (const k of ['ship', 'ship', 'hold', 'eng', 'lic']) o.buy(k);
    o.buildDepot(P[2]); o.G.routes.forEach(r => { o.addShip(r); o.addShip(r); }); play(200); o.createRoute([P[4], P[1]]); o.removeShip(o.G.routes[0]); play(100.35);
    o.saveRun(true); const size = localStorage.getItem('ol-save').length, at = o.G.t, cargo = o.G.ships.reduce((n, s) => n + s.cargo.length, 0);
    play(150); const a = JSON.stringify(o.pack(o.G)); const loaded = o.loadRun(), back = o.G.t; play(150); const b = JSON.stringify(o.pack(o.G));
    return { loaded, resumedAt: back === at, same: a === b, size, cargo, delivered: o.G.delivered };
  });
  console.log(JSON.stringify(same));
  ok('a loaded run is at the moment it was saved', same.loaded && same.resumedAt && same.cargo > 0);
  ok('and plays on exactly as the original', same.same);
  const old = await pg.evaluate(() => { const o = __ol; o.saveRun(true); const s = JSON.parse(localStorage.getItem('ol-save')); delete s.game[0].licences; localStorage.setItem('ol-save', JSON.stringify(s)); o.loadRun(); return o.G.licences; });
  ok('state the save has never heard of gets its starting value', old === 3);
  await pg.evaluate(() => localStorage.clear()); await pg.close();

  // the title, by keyboard alone
  pg = await open(); const key = k => pg.keyboard.press(k), frame = () => pg.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  ok('someone new sees how to play, and nothing to continue', await shown(pg, 'how') && !await shown(pg, 'continue') && !await shown(pg, 't-help'));
  await key('Enter'); ok('Enter finds the first button', await focus(pg) === 'start'); await key('Enter'); await frame();
  ok('and starts a run', !await shown(pg, 'intro'));
  await pg.evaluate(() => { const P = __ol.G.planets; __ol.createRoute([P[0], P[1]]); });
  await key('Escape'); ok('Esc first lets go of the selected route', !await shown(pg, 'menu') && await pg.evaluate(() => !__ol.G.sel));
  await key('3'); await pg.waitForTimeout(500); await key('Escape'); await frame();
  ok('then opens the menu', await shown(pg, 'view-pause') && await focus(pg) === 'm-resume');
  const t0 = await t(pg); await key('1'); await pg.waitForTimeout(300); ok('the run stands still behind it', await t(pg) === t0);
  await key('ArrowDown'); await key('Enter'); await frame(); ok('arrows reach the settings', await shown(pg, 'view-settings') && await focus(pg) === 'set-music');
  await key('ArrowLeft'); await key('ArrowLeft'); await key('ArrowDown'); for (let i = 0; i < 10; i++) await key('ArrowLeft');
  ok('and change the volumes', await pg.textContent('#set-music-v') === '80' && await pg.textContent('#set-sfx-v') === 'Off');
  await key('ArrowDown'); await key('Enter'); await pg.waitForFunction(() => document.fullscreenElement); ok('fullscreen turns on', await pg.getAttribute('#set-full', 'aria-checked') === 'true');
  await key('Enter'); await pg.waitForFunction(() => !document.fullscreenElement);
  await key('Escape'); await frame(); ok('Esc goes back one step', await shown(pg, 'view-pause') && await focus(pg) === 'm-settings');
  await key('Escape'); await frame(); ok('and then to the run, at the speed it had', !await shown(pg, 'menu') && await pg.getAttribute('#sp3', 'aria-pressed') === 'true');
  await pg.waitForTimeout(300); ok('which carries on', await t(pg) > t0);

  // quitting, reloading and resuming
  await pg.click('#menu-btn'); await pg.click('#m-quit'); const left = await t(pg);
  ok('quitting offers to continue', await shown(pg, 'continue') && /Daily/.test(await pg.textContent('#continue-note')));
  await pg.click('#start'); ok('a new run asks before ending the saved one', await shown(pg, 'view-confirm')); await key('Escape'); await frame();
  await pg.reload(); ok('volumes are remembered', await pg.evaluate(() => document.getElementById('set-music').value + '/' + document.getElementById('set-sfx').value) === '80/0');
  await pg.click('#continue'); ok('the run resumes where it was left, paused', await t(pg) === left && await pg.getAttribute('#sp0', 'aria-pressed') === 'true' && await pg.evaluate(() => __ol.G.routes.length === 1 && __ol.G.ships[0].route === __ol.G.routes[0]));
  await key('Space'); await pg.waitForTimeout(700); const before = await t(pg); await pg.reload(); await pg.click('#continue');
  ok('reloading mid-run never goes back in time', await t(pg) >= before);

  // two windows
  const two = await open(); await two.click('#continue'); await pg.waitForSelector('#title-note:not([hidden])');
  ok('opening the run elsewhere takes it from this window', /another window/.test(await pg.textContent('#title-note')));
  await two.evaluate(() => { __ol.G.planets[0].over = 5; }); await two.click('#sp1'); await two.waitForSelector('#over:not([hidden])');
  ok('a finished run cannot be continued, here or there', await two.evaluate(() => localStorage.getItem('ol-save') === null) && !await shown(pg, 'continue'));
  await two.click('#over-title'); await two.waitForSelector('#intro:not([inert])'); ok('the summary leads to the title', await shown(two, 'intro') && !await shown(two, 'continue') && await shown(two, 't-help'));

  // damage, and a daily run from days ago
  await two.evaluate(() => { __ol.begin('daily'); const s = JSON.parse(localStorage.getItem('ol-save')); s.game.length = 5; localStorage.setItem('ol-save', JSON.stringify(s)); });
  const bad = await open(); await bad.click('#continue'); ok('a damaged save says so and is dropped', /could not be loaded/.test(await bad.textContent('#title-note')) && !await shown(bad, 'continue'));
  await bad.click('#start'); await bad.evaluate(() => { __ol.G.day = '2020-01-02'; __ol.G.planets[0].over = 5; }); await bad.waitForSelector('#over:not([hidden])');
  ok('a daily finished days later is offered the all-time board', /all-time/.test(await bad.textContent('#lb-label')));

  // the desktop app's own fullscreen and quit
  const app = await ctx.newPage(); app.on('pageerror', e => errs.push(e.message));
  await app.addInitScript(() => { window.calls = []; let cb; window.desktop = { setFullscreen: v => { calls.push(v); cb(v); }, onFullscreen: f => { cb = f; f(true); }, quit: () => calls.push('quit') }; });
  await app.goto(url); await app.click('#t-settings'); const was = await app.getAttribute('#set-full', 'aria-checked'); await app.click('#set-full'); const now = await app.getAttribute('#set-full', 'aria-checked');
  await app.click('#settings-back'); await app.click('#t-quit');
  ok('the desktop app is asked for fullscreen and to quit', was === 'true' && now === 'false' && await app.evaluate(() => JSON.stringify(calls)) === '[false,"quit"]');

  // a browser that refuses to store anything
  const none = await b.newPage(); none.on('pageerror', e => errs.push(e.message)); await none.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
  await none.goto(url); await none.click('#start'); await none.click('#menu-btn'); await none.click('#m-quit');
  ok('without storage, quitting warns first', await none.locator('#view-confirm').isVisible()); await none.click('#confirm-yes'); ok('and then quits', await none.locator('#intro').isVisible());
  ok('no page errors' + (errs.length ? ': ' + errs.join('; ') : ''), !errs.length);
  console.log(checks.join('\n')); await b.close(); server.close(); process.exit(checks.some(c => c.startsWith('FAIL')) ? 1 : 0);
})();
