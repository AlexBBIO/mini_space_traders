// A run from start to collapse, and the frame loop.
let last = performance.now(), manual = false;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (started && !G.over && !manual) { for (let i = 0; i < speed && !G.offer; i++) step(dt); logTick(dt); }
  aimCamera(false); render(); syncHud(); requestAnimationFrame(frame);
}
let mode = 'daily', overTimer = 0; // daily: today's galaxy, the same for everyone. random: a fresh one each run
function begin(m) { if (m) mode = m; clearTimeout(overTimer); audioStart(); newGame(mode === 'daily' ? today() : null); logStart(); placing = false; sig = ''; started = true; $('intro').hidden = true; $('over').hidden = true; $('toasts').innerHTML = ''; ping = null;
  $('s-mode').textContent = G.day ? 'Daily · ' + dayName(G.day) : 'Random'; setSpeed(1); aimCamera(true); }
$('start').addEventListener('click', () => begin('daily')); $('start-random').addEventListener('click', () => begin('random'));
$('again').addEventListener('click', () => begin()); $('again-other').addEventListener('click', () => begin(mode === 'daily' ? 'random' : 'daily')); $('copy-log').addEventListener('click', logCopy);
$('day-note').textContent = `Today’s galaxy (${dayName(today())}) is the same for everyone: the same worlds, goods and events. A new one arrives at midnight UTC.`;
try { const b = +localStorage.getItem('ol-best'); if (b) $('best').textContent = `Best run: ${b} delivered.`; } catch (e) {}

function endGame() {
  let best = 0; try { best = +localStorage.getItem('ol-best') || 0; } catch (e) {}
  const isBest = G.delivered > best; if (isBest) try { localStorage.setItem('ol-best', G.delivered); } catch (e) {}
  let dayBest = 0; if (G.day) { try { const d = JSON.parse(localStorage.getItem('ol-day') || '{}'); if (d.day === G.day) dayBest = +d.best || 0; } catch (e) {}
    if (G.delivered > dayBest) try { localStorage.setItem('ol-day', JSON.stringify({ day: G.day, best: G.delivered })); } catch (e) {} }
  G.overAt = performance.now(); for (const s of G.ships) s.burn = 0; // the collapse plays out on the map (see render) before the summary appears
  sfx('over'); logEnd(); lbReset(); $('copy-msg').textContent = '';
  $('o-title').textContent = `Trade collapsed at ${G.over.name}`;
  $('o-text').innerHTML = `Its orders for ${G.over.wants.filter(g => ordersOf(G.over, g)).map(gn).join(' and ')} went unfilled for too long.`;
  $('o-time').textContent = fmtT(G.t); $('o-del').textContent = G.delivered; $('o-earn').textContent = '◈' + G.earned;
  $('o-best').textContent = (!G.day ? '' : G.delivered > dayBest ? (dayBest ? 'Your best in today’s galaxy. ' : '') : `Your best today: ${dayBest} delivered. `) + (isBest ? 'New best run.' : `Best run: ${best} delivered.`);
  $('again').textContent = G.day ? 'Try today’s galaxy again' : 'New random galaxy'; $('again-other').textContent = G.day ? 'Random galaxy' : 'Today’s galaxy';
  overTimer = setTimeout(() => { $('over').hidden = false; $('again').focus(); }, 1900);
}
