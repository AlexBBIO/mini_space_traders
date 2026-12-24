// The desktop build: it must leave out the test hook, which the web build keeps for these scripts, load nothing from the internet, and still play.
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..'), dist = f => path.join(root, 'dist', f);
(async () => {
  const r = spawnSync(process.execPath, ['build.js', '--desktop'], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) { console.log('FAIL desktop build\n' + r.stderr); process.exit(1); }
  const checks = [], ok = (name, pass) => checks.push((pass ? 'ok   ' : 'FAIL ') + name);
  ok('the web build has the test hook', fs.readFileSync(dist('index.html'), 'utf8').includes('__ol'));
  ok('the desktop build does not mention it', !fs.readFileSync(dist('desktop/index.html'), 'utf8').includes('__ol'));
  ok('the desktop build loads nothing from the internet', !/(?:src|href)="https?:|url\(["']?https?:/.test(fs.readFileSync(dist('desktop/index.html'), 'utf8')));
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1200, height: 800 } }), errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + dist('desktop/index.html')); await pg.click('#start'); await pg.click('#sp3'); await pg.waitForTimeout(1500);
  ok('the desktop build plays', await pg.evaluate(() => document.getElementById('s-time').textContent !== '0:00' && document.getElementById('intro').hidden));
  ok('it exposes nothing to the page', await pg.evaluate(() => window.__ol === undefined));
  ok('no page errors' + (errs.length ? ': ' + errs.join('; ') : ''), !errs.length);
  console.log(checks.join('\n')); await b.close(); process.exit(checks.some(c => c.startsWith('FAIL')) ? 1 : 0);
})();
