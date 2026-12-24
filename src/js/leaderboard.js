/* ---------- leaderboard. On the hosted site it talks to the scores API (api/scores). Opened as a Claude artifact it uses
   the artifact's own database instead. Anywhere else (a file opened from disk) it stays hidden. ---------- */
const LB = { mode: '', top: [], day: '', daily: [], posted: false, note: '', seq: 0 }; // top: the all-time board. daily: the board for the galaxy of `day`
// A day's board takes runs until the day after. A saved daily run finished later than that counts on the all-time board only.
const lbDay = () => G.day && G.day >= new Date(Date.now() - 864e5).toISOString().slice(0, 10) ? G.day : null;
const lbClean = n => String(n).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim();
function lbRender(rank) { // the title card shows today's board once anyone is on it, else the all-time one; the summary shows the board for the galaxy just played
  const now = today(), intro = LB.day === now && LB.daily.length ? LB.daily : LB.top, over = !lbDay() ? LB.top : LB.day === lbDay() ? LB.daily : [];
  $('lb-intro-h').textContent = intro === LB.top ? 'Top runs, all galaxies' : 'Today’s galaxy: top runs'; $('lb-label').textContent = lbDay() ? 'Add this run to today’s leaderboard' : 'Add this run to the all-time leaderboard';
  for (const [id, n, list] of [['lb-intro', 5, intro], ['lb-over', 10, over]]) { const box = $(id), ol = box.querySelector('ol'); box.hidden = id === 'lb-intro' ? !LB.mode || !list.length : !LB.mode && !LB.note; ol.textContent = '';
    list.slice(0, n).forEach((e, i) => { const li = document.createElement('li'); if (id === 'lb-over' && rank === i + 1) li.className = 'me';
      for (const [cls, txt] of [['n', (i + 1) + '. ' + e.name], ['v', e.delivered + ' delivered · ' + fmtT(e.seconds)]]) { const sp = document.createElement('span'); sp.className = cls; sp.textContent = txt; li.appendChild(sp); }
      ol.appendChild(li); }); }
  $('lb-form').hidden = !LB.mode; $('lb-note').hidden = !!LB.mode || !LB.note; $('lb-note').textContent = LB.note;
}
const lbColl = day => day ? 'scores-' + day : 'scores'; // in the artifact's database each day's galaxy has a collection of its own
async function lbTopFromDb(day) { // the artifact's database: the best twenty runs, highest first
  const snap = await LOG.db.collection(lbColl(day)).orderBy('delivered', 'desc').limit(20).get();
  return snap.docs.map(d => Object.assign({ id: d.id }, d.data())).filter(e => typeof e.name === 'string' && e.delivered >= 0);
}
async function lbLoad(day) { // fetch the all-time board and the board for one day's galaxy (today's unless told otherwise)
  day = day || today(); const q = ++LB.seq, stale = () => q !== LB.seq; // a newer load or a posted score overtakes this one
  if (/^https?:$/.test(location.protocol)) try { const r = await fetch('api/scores?day=' + day), d = await r.json(); if (stale()) return; // a page opened from disk has no API to ask
    if (r.ok && Array.isArray(d.top)) { LB.mode = 'api'; LB.top = d.top; LB.day = d.day || day; LB.daily = Array.isArray(d.daily) ? d.daily : []; return lbRender(); }
    if (r.status === 503 && d.error) { LB.note = d.error; return lbRender(); } // hosted, but no database is connected yet: say so instead of hiding
  } catch (e) {}
  try { if (!LOG.db && window.claude && window.claude.use) LOG.db = await window.claude.use('db');
    if (LOG.db && LOG.db.collection) { const top = await lbTopFromDb(), daily = await lbTopFromDb(day).catch(() => []); if (stale()) return; LB.top = top; LB.daily = daily; LB.day = day; LB.mode = 'db'; } } catch (e) {}
  if (!stale()) lbRender();
}
function lbReset() { LB.posted = false; $('lb-post').disabled = false; $('lb-msg').textContent = ''; try { $('lb-name').value = localStorage.getItem('ol-name') || ''; } catch (e) {} lbRender(); if (!LB.note) lbLoad(lbDay()); } // the boards are fetched afresh at the end of every run
async function lbPost(name) { // answers { rank, top, day, daily }: rank is on the day's board for a daily run, on the all-time board otherwise
  const run = { name, delivered: G.delivered, seconds: Math.round(G.t) }; if (lbDay()) run.day = lbDay();
  if (LB.mode === 'api') { const r = await fetch('api/scores', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(run) }), d = await r.json(); if (!r.ok) throw d; return d; }
  const row = Object.assign({ at: Date.now() }, run); let ref = await LOG.db.collection(lbColl()).add(row), daily = null; // a daily run counts on both boards
  if (lbDay()) { ref = await LOG.db.collection(lbColl(lbDay())).add(row); daily = await lbTopFromDb(lbDay()); }
  const top = await lbTopFromDb(), k = (daily || top).findIndex(e => e.id === ref.id);
  return { top, day: lbDay(), daily, rank: k < 0 ? null : k + 1 };
}
$('lb-form').addEventListener('submit', e => {
  e.preventDefault(); const name = lbClean($('lb-name').value), msg = $('lb-msg'); if (LB.posted || !G.over || !LB.mode) return; if (!name) { msg.textContent = 'Enter a name first.'; return; }
  LB.posted = true; LB.seq++; $('lb-post').disabled = true; msg.textContent = 'Posting…'; try { localStorage.setItem('ol-name', name); } catch (err) {}
  const where = lbDay() ? ' in today’s galaxy' : '';
  lbPost(name).then(d => { LB.top = d.top || LB.top; if (d.day && Array.isArray(d.daily)) { LB.day = d.day; LB.daily = d.daily; } lbRender(d.rank);
      msg.textContent = d.rank ? (d.rank <= 10 ? `Posted. You are number ${d.rank}${where}.` : `Posted. You are number ${d.rank}${where}; the board shows the top ten.`) : 'Posted.'; })
    .catch(d => { LB.posted = false; $('lb-post').disabled = false; msg.textContent = (d && d.error) || 'The score could not be posted. Try again.'; });
});
