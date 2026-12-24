// Toast messages, and pointing out the world one is about.
let ping = null; // the world a clicked notification is pointing out, ringed for a few seconds
function showWorld(p) { if (!G.planets.includes(p)) return; ping = { p, at: performance.now() };
  const x = sx(p.x), y = sy(p.y); if (cam.manual && (x < 40 || x > viewRight - 40 || y < viewTop + 40 || y > viewBot - 40)) { cam.cx += viewRight / 2 - x; cam.cy += (viewTop + viewBot) / 2 - y; } } // bring it into view if the player has panned away
function toast(msg, warn, world) { // world: the one the message is about; clicking the message points it out
  if (!started) return; const el = document.createElement(world ? 'button' : 'div'); el.className = 'toast' + (warn ? ' warn' : ''); el.innerHTML = msg; // only ever the game's own text and generated world names
  if (world) { el.type = 'button'; el.title = 'Show ' + world.name; el.addEventListener('click', () => showWorld(world)); }
  $('toasts').appendChild(el); while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  setTimeout(() => el.remove(), 5200);
}
const fmtT = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
