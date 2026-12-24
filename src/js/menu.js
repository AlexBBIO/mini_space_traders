// The title, the pause menu and settings, and moving round any full-screen card with the keyboard.
const VIEWS = ['pause', 'settings', 'help', 'confirm'], menus = []; // menus: the open views, each on top of the last
let menuOn = false, screenKey = '', byKeys = false, isFull = false, onConfirm = null;
const runLabel = s => (s.day ? 'Daily · ' + dayName(s.day) : 'Random') + ' · ' + fmtT(s.t) + ' · ' + s.delivered + ' delivered';

function openMenu(view) {
  if (view === 'pause') { drag = pull2 = pan = pinch = null; ptrs.clear(); saveAway(); if (!started) return; } // saving can find that the run has moved to another window
  if (view === 'help' && !$('view-help').querySelector('ul')) $('help-title').after($('how').cloneNode(true));
  if (view === 'help') $('view-help').querySelector('ul').hidden = false;
  menus.push({ view, from: document.activeElement }); syncMenu(); syncScreen();
}
function menuBack() { const m = menus.pop(); syncMenu(); syncScreen(); if (byKeys && m && m.from) m.from.focus(); }
function closeMenu() { menus.length = 0; syncMenu(); }
function syncMenu() {
  const top = menus.length ? menus[menus.length - 1].view : ''; menuOn = !!top; $('menu').hidden = !top;
  for (const v of VIEWS) $('view-' + v).hidden = v !== top;
  syncSettings();
}
function confirmFirst(title, text, action, then) { $('confirm-title').textContent = title; $('confirm-text').textContent = text; $('confirm-yes').textContent = action; onConfirm = then; openMenu('confirm'); }

// the title
function syncContinue() { const s = readSave(); $('continue').hidden = !s; $('continue-note').textContent = s ? runLabel(s) : ''; $('start').className = s ? 'go alt' : 'go'; }
function showTitle(note) {
  clearTimeout(overTimer); closeMenu(); syncContinue(); $('over').hidden = true; $('intro').hidden = false; $('toasts').textContent = '';
  $('title-note').textContent = note || ''; $('title-note').hidden = !note;
  $('day-note').textContent = `Today’s galaxy (${dayName(today())}) is the same for everyone. A new one arrives at midnight UTC.`;
  const best = +store.get('ol-best'), played = best || store.get('ol-played'); $('best').textContent = best ? `Best run: ${best} delivered.` : '';
  $('how').hidden = !!played; $('t-help').hidden = !played; $('t-quit').hidden = !window.desktop; // someone new sees how to play at once
}
function newRun(m) { // asks first if it would end a saved run
  const s = readSave(); if (!s) return begin(m);
  confirmFirst('Start a new run?', `This ends your saved run (${runLabel(s)}).`, 'Start new run', () => begin(m));
}
function resumeRun() {
  if (!loadRun()) return showTitle('The saved run could not be loaded.');
  enterRun(); setSpeed(0); saveRun(true); toast('Your run is paused where you left it.');
}
const quitToTitle = () => { started = false; showTitle(); syncScreen(); lbLoad(); };
$('continue').addEventListener('click', resumeRun);
$('start').addEventListener('click', () => newRun('daily')); $('start-random').addEventListener('click', () => newRun('random'));
$('t-help').addEventListener('click', () => openMenu('help')); $('t-settings').addEventListener('click', () => openMenu('settings'));
$('t-quit').addEventListener('click', () => window.desktop.quit()); $('over-title').addEventListener('click', quitToTitle);

// the pause menu
$('menu-btn').addEventListener('click', () => openMenu('pause')); $('m-resume').addEventListener('click', closeMenu);
$('m-restart').addEventListener('click', () => confirmFirst('Restart?', G.day && G.day !== today() ? 'This ends the run and starts today’s galaxy.' : G.day ? 'This ends the run and starts the same galaxy again.' : 'This ends the run and deals a new galaxy.', 'Restart', () => begin()));
$('m-settings').addEventListener('click', () => openMenu('settings')); $('m-help').addEventListener('click', () => openMenu('help'));
$('m-quit').addEventListener('click', () => { if (saveRun()) quitToTitle(); else if (started) confirmFirst('Quit without saving?', 'The run could not be saved here, so quitting ends it.', 'Quit', () => { dropSave(); quitToTitle(); }); });
$('confirm-yes').addEventListener('click', () => { const then = onConfirm; menuBack(); then(); });
for (const id of ['settings-back', 'help-back', 'confirm-no']) $(id).addEventListener('click', menuBack);

// settings
function syncSettings() {
  for (const k of ['music', 'sfx']) { const v = Math.round(A[k] * 100); $('set-' + k).value = v; $('set-' + k + '-v').textContent = v || 'Off'; }
  $('row-full').hidden = !window.desktop && !document.fullscreenEnabled; $('set-full').setAttribute('aria-checked', isFull); $('set-full').textContent = isFull ? 'On' : 'Off';
}
for (const k of ['music', 'sfx']) $('set-' + k).addEventListener('input', e => { A[k] = e.target.value / 100; audioStart(); audioPrefs(); syncSettings(); if (k === 'sfx') sfx('deliver', 0); });
$('set-full').addEventListener('click', () => { // the desktop app remembers this itself; a browser only allows it on a click
  if (window.desktop) window.desktop.setFullscreen(!isFull); else (isFull ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); });
if (window.desktop) window.desktop.onFullscreen(on => { isFull = on; syncSettings(); });
else document.addEventListener('fullscreenchange', () => { isFull = !!document.fullscreenElement; syncSettings(); });

/* Any .overlay in #app that is not hidden is a screen: what is behind it cannot be clicked or focused, and the arrow keys move between its controls.
   A controller can drive every screen with moveFocus, a click on the focused control, and menuBack. */
const screenNow = () => menuOn ? $('menu') : [...document.querySelectorAll('#app > .overlay')].filter(o => !o.hidden).pop() || null;
const controls = s => [...s.querySelectorAll('button, input')].filter(b => !b.disabled && b.offsetParent);
const firstControl = s => { const all = controls(s); return all.find(b => b.matches('[data-first], .go:not(.alt)')) || all[0]; };
function syncScreen() { // called every frame
  $('app').classList.toggle('bare', !started);
  const s = screenNow(), key = s ? s.id + (menuOn ? menus[menus.length - 1].view : '') : ''; if (key === screenKey) return; screenKey = key;
  for (const el of $('app').children) el.inert = !!s && el !== s;
  if (s && byKeys && !controls(s).includes(document.activeElement)) { const b = firstControl(s); if (b) b.focus(); }
}
function moveFocus(d) { const s = screenNow(); if (!s) return; const all = controls(s), i = all.indexOf(document.activeElement);
  const b = i < 0 ? firstControl(s) : all[(i + d + all.length) % all.length]; if (b) b.focus(); }
addEventListener('pointerdown', () => { byKeys = false; }, true);
addEventListener('keydown', e => { // ahead of the map's own keys, in input.js
  byKeys = true; const s = screenNow(), t = e.target, take = () => { e.preventDefault(); e.stopPropagation(); };
  if (!s) { if (e.key === 'Escape' && !e.repeat && started && !G.over && !G.sel && !placing) { take(); openMenu('pause'); } return; } // Esc first lets go of a selected route or a depot being placed
  const typing = t.tagName === 'INPUT', d = { ArrowDown: 1, ArrowUp: -1, ArrowRight: typing ? 0 : 1, ArrowLeft: typing ? 0 : -1 }[e.key];
  if (e.key === 'Escape' && menuOn) { take(); if (!e.repeat) menuBack(); }
  else if (d) { take(); moveFocus(d); }
  else if (e.key === 'Enter' && !controls(s).includes(t)) { take(); moveFocus(1); }
  else if (menuOn) e.stopPropagation();
}, true);
