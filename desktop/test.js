// Runs the packaged app in desktop/out and plays it: node test.js, after npm run package. `node test.js shot.png` also saves a screenshot.
const { _electron } = require('playwright-core'), fs = require('fs'), os = require('os'), path = require('path');
const out = (...p) => path.join(__dirname, 'out', ...p);
const exe = { win32: () => out('win-unpacked', 'Orbit Lanes.exe'), darwin: () => out('mac-universal', 'Orbit Lanes.app', 'Contents', 'MacOS', 'Orbit Lanes'), linux: () => out('linux-unpacked', 'orbit-lanes') }[process.platform]();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-lanes-')), checks = [], ok = (name, pass) => { checks.push(pass); console.log((pass ? 'ok   ' : 'FAIL ') + name); };
const args = ['--user-data-dir=' + profile, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])]; // Linux build machines do not allow the sandbox
async function launch() {
  const app = await _electron.launch({ executablePath: exe, args }), pg = await app.firstWindow(), errs = [];
  pg.on('pageerror', e => errs.push(e.message)); await pg.waitForSelector('#start'); return { app, pg, errs };
}
const until = async (fn, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (await fn()) return true; await new Promise(r => setTimeout(r, 100)); } return false; };
(async () => {
  let { app, pg, errs } = await launch();
  ok('both fonts are inside', await pg.evaluate(async () => { await Promise.all(['700 14px Figtree', '700 14px Unbounded'].map(f => document.fonts.load(f))); return [...document.fonts].filter(f => f.status === 'loaded').length === 2; }));
  ok('it cannot reach the internet', await pg.evaluate(() => fetch('https://example.com', { mode: 'no-cors' }).then(() => false, () => true)));
  ok('the test hook is absent', await pg.evaluate(() => window.__ol === undefined));
  await pg.click('#start'); await pg.click('#sp3');
  ok('the game plays', await until(() => pg.evaluate(() => document.getElementById('s-time').textContent !== '0:00' && document.getElementById('intro').hidden)));
  const fps = await pg.evaluate(() => new Promise(done => { let n = 0; const t0 = performance.now(), f = t => { n++; t - t0 < 3000 ? requestAnimationFrame(f) : done(Math.round(n * 1000 / (t - t0))); }; requestAnimationFrame(f); }));
  console.log('     ' + fps + ' frames a second on this machine');
  if (process.argv[2]) await pg.screenshot({ path: process.argv[2] });
  const full = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen());
  await pg.evaluate(() => { window.seen = []; window.desktop.onFullscreen(on => window.seen.push(on)); window.desktop.setFullscreen(true); addEventListener('pagehide', () => localStorage.setItem('ol-kept', 'yes')); });
  ok('it goes fullscreen, and tells the page', await until(async () => await full() && await pg.evaluate(() => window.seen.at(-1) === true)));
  await pg.keyboard.press('Escape'); await new Promise(r => setTimeout(r, 500)); ok('Esc stays in fullscreen', await full());
  ok('no page errors' + (errs.length ? ': ' + errs.join('; ') : ''), !errs.length);
  const gone = new Promise(r => app.once('close', r)); await pg.evaluate(() => window.desktop.quit()); await gone; ok('it quits when the page asks', true);
  ({ app, pg } = await launch());
  ok('what the page saves as it closes is there next time', await pg.evaluate(() => localStorage.getItem('ol-kept') === 'yes'));
  ok('it reopens in fullscreen', await until(full));
  await app.close(); process.exit(checks.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
