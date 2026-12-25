// Does every upgrade help? The crude player runs the same galaxies again and again, taking only one kind of upgrade each time, and none at all.
// It is slow and proves nothing pass-or-fail, so npm test leaves it out:   npm run build && node tests/upgrade-balance.js [galaxies, 40]
// The last rows play the real offers: the first of the pair, and each kind whenever it is offered.
const fs = require('fs'), path = require('path'), os = require('os');
const { Worker, isMainThread, parentPort } = require('worker_threads');
const play = require('./player.js'), KINDS = ['hold', 'eng', 'depot', 'gate'];
const POLICIES = { 'no upgrades': () => null, ...Object.fromEntries(KINDS.map(k => ['only ' + k, k])), 'real offers, first of the pair': offer => offer[0],
  ...Object.fromEntries(KINDS.map(k => [`real offers, ${k} when offered`, offer => offer.includes(k) ? k : offer[0]])) };

function game(day) { // the built game with an inert page, dealing the galaxy of a given day
  const html = fs.readFileSync(path.join(__dirname, '..', 'dist', 'index.html'), 'utf8'), noop = () => {};
  const el = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'children' ? [] : k === 'getBoundingClientRect' ? () => ({ width: 1280, height: 800 }) : k === 'measureText' ? s => ({ width: s.length * 6 })
    : k in t && k !== 'name' && k !== 'length' ? t[k] : k === 'offsetHeight' || k === 'offsetWidth' ? 200 : el, set: () => true, apply: () => el });
  class Day extends Date { constructor(...a) { super(...(a.length ? a : [day + 'T12:00:00Z'])); } }
  const scope = { Date: Day, window: {}, document: { getElementById: () => el, createElement: () => el, addEventListener: noop }, location: { protocol: 'file:' }, ResizeObserver: class { observe() {} },
    requestAnimationFrame: noop, matchMedia: () => ({ matches: false }), getComputedStyle: () => ({ getPropertyValue: () => '#000' }), clearTimeout: noop, setTimeout: noop, addEventListener: noop, performance };
  new Function(...Object.keys(scope), html.match(/<script>([\s\S]*?)<\/script>/)[1])(...Object.values(scope)); // a vm context would look up every global the slow way, at several times the cost
  const o = scope.window.__ol; o.manual = true; return o;
}
const dayOf = i => new Date(Date.UTC(2030, 0, 1 + i)).toISOString().slice(0, 10);
if (!isMainThread) {
  parentPort.on('message', ([name, i]) => { const o = game(dayOf(i)), p = POLICIES[name];
    const only = typeof p === 'string'; // "only" ignores the offer and takes its own kind every week
    const r = play(o, offer => { if (!only) return p(offer); o.G.offer = [p]; return p; }, 3600); parentPort.postMessage([name, i, r.t, r.del]); });
} else {
  const n = +process.argv[2] || 40, names = Object.keys(POLICIES).filter(k => !process.argv[3] || new RegExp(process.argv[3]).test(k)), todo = names.flatMap(k => Array.from({ length: n }, (_, i) => [k, i])), got = Object.fromEntries(names.map(k => [k, []]));
  const report = () => {
    const mid = a => a.slice().sort((x, y) => x - y)[a.length >> 1], clock = t => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`, base = got[names[0]];
    for (const k of names) { const a = got[k], d = a.map((r, i) => Math.log(r[0] / base[i][0])), m = d.reduce((x, y) => x + y, 0) / n, se = Math.sqrt(d.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1) / n);
      console.log(`${k.padEnd(34)} survives ${clock(mid(a.map(r => r[0])))} (median), delivers ${mid(a.map(r => r[1]))}, against "${names[0]}": ${(100 * (Math.exp(m) - 1)).toFixed(0)}% longer (±${(196 * se).toFixed(0)}), longer in ${a.filter((r, i) => r[0] > base[i][0]).length} of ${n}`); } };
  let left = todo.length;
  for (let w = 0; w < os.cpus().length; w++) { const k = new Worker(__filename), next = () => { const job = todo.shift(); if (job) k.postMessage(job); else k.terminate(); };
    k.on('message', ([name, i, t, del]) => { got[name][i] = [t, del]; next(); if (!--left) report(); }); k.on('error', e => { console.error(e); process.exit(1); }); next(); }
}
