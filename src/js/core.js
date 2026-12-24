// Shared by every other file: constants, seeded randomness, dates and the state of the page.
const $ = id => document.getElementById(id);
const cv = $('c'), ctx = cv.getContext('2d');
const GOODS = ['Ore', 'Water', 'Grain', 'Tech', 'Fuel'];
const gn = g => `<b class="gd" style="color:var(--g${g})">${GOODS[g]}</b>`; // a good's name in its own colour, wherever text mentions it
const READY = 3, MAXP = 14, GAL_R = 1150, CORE = 150, SLOTS = 8, CRIT = 6, CRIT_PER_LEVEL = 2.7, ORD_ROOM = 3, DEPOT_CAP = 12, AHEAD = 2, CLEAR = 215, DOCK_R = 18, MAX_STOPS = 5, REDEPLOY = 6;
const SYL = ['ve', 'sh', 'or', 'u', 'kel', 'ta', 'mi', 'ra', 'zo', 'en', 'il', 'pha', 'no', 'qua', 'bri', 'dax', 'lu', 'ye', 'hal', 'os'];
const orbW = r => .00312 * (300 / r); // the galaxy turns very slowly, its inner parts a little faster: a full turn takes over half an hour
const SCALE = [.74, 1, 1.28], UNIT = .5, RHO = .92, WANT = RHO * UNIT, MAX_LEVEL = 3, SPARE = 2;
/* Everything is counted in units, and every unit can be seen. A world's level (1 to 3) is how many units of its good it makes: it is drawn that
   size, with that many glyphs on it. Each glyph in a world's BUYS tag is one unit it wants. One unit made covers one unit wanted, with a little to
   spare (RHO). So supply and demand can be balanced by counting glyphs. */
const NEW_T = 30, out = p => p.level * UNIT, unitsOf = (p, g) => Math.max(1, Math.round(p.rate[g] / WANT));
/* Randomness. A run is dealt from a seed, so that one day's galaxy is the same for everyone. Four separate streams keep it that way whatever the
   player does and whatever the frame rate: RM lays out the map (worlds, names, goods), RP decides who buys what as worlds join and grow, RE picks
   the events, and RS is the small jitter in when orders and units appear, which is the only one that may differ between two players. */
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const stream = s => { const next = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; next.at = () => s; next.to = v => { s = v; }; return next; }; // at and to: where the stream has got to, for saving a run
let RM = Math.random, RP = Math.random, RE = Math.random, RS = Math.random;
const rnd = (a, b, r = Math.random) => a + r() * (b - a);
const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }; // not sort(): browsers sort differently, and the day's galaxy must not depend on the browser
const today = () => new Date().toISOString().slice(0, 10); // the day's galaxy changes at midnight UTC, at the same moment for everyone
const dayName = d => new Date(d + 'T00:00:00Z').toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
let G, started = false, speed = 1, lastSpeed = 1, drag = null, placing = false, hover = null, hoverD = null, mouse = { x: -99, y: -99 };
const CALM = matchMedia('(prefers-reduced-motion: reduce)'); let DPR = 1;
let W = 0, H = 0, cam = { s: 1, cx: 0, cy: 0, ax: 1, ay: 1, manual: false, fast: 0 }, viewTop = 62, viewBot = 0, viewRight = 0, pr = 14, U = 1, nameFont = 12, C = {};

function readColors() {
  const cs = getComputedStyle(document.documentElement), g = k => cs.getPropertyValue('--' + k).trim();
  C = { bg: g('bg'), ink: g('ink'), muted: g('muted'), line: g('line'), lane: g('lane'), star: g('star'), danger: g('danger'), g: [0, 1, 2, 3, 4].map(i => g('g' + i)) };
}
