/* ---------- sound: everything is synthesised in the browser, so there are no audio files ---------- */
const A = { ctx: null, music: true, sfx: true, last: {}, step: 0, nextT: 0, mel: 3 }, BPM = 72, mtof = m => 440 * 2 ** ((m - 69) / 12);
try { A.music = localStorage.getItem('ol-music') !== '0'; A.sfx = localStorage.getItem('ol-sfx') !== '0'; } catch (e) {}
const CHORDS = [[41, 57, 60, 64, 67], [40, 55, 59, 62, 66], [38, 53, 57, 60, 64], [36, 52, 55, 59, 62]], SCALE_M = [67, 69, 72, 74, 76, 79, 81, 84]; // Fmaj9, Em9, Dm9, Cmaj9 (bass note first); C pentatonic for the melody
function audioStart() {
  if (A.ctx) { A.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  let c; try { c = A.ctx = new AC(); } catch (e) { return; }
  const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, lp = (f, to) => { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; if (to) b.connect(to); return b; };
  A.master = gain(.9, c.destination); A.musicBus = gain(0, A.master); A.sfxBus = gain(0, A.master);
  const len = Math.floor(c.sampleRate * 2.8), ir = c.createBuffer(2, len, c.sampleRate); // reverb: a burst of decaying noise
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.8; }
  A.verb = c.createConvolver(); A.verb.buffer = ir; A.verb.connect(gain(.55, A.master)); A.musicBus.connect(gain(.5, A.verb)); A.sfxBus.connect(gain(.35, A.verb));
  A.pad = lp(780, A.musicBus); A.drums = lp(2600, A.musicBus); A.lead = gain(1, A.musicBus); // warm, dull filters are most of the lofi sound
  A.echo = c.createDelay(1.5); A.echo.delayTime.value = 60 / BPM * .75; const fb = lp(1700); A.echo.connect(fb); fb.connect(gain(.38, A.echo)); fb.connect(A.musicBus); A.lead.connect(gain(.5, A.echo));
  A.wob = c.createOscillator(); A.wob.frequency.value = .27; A.wobG = gain(7); A.wob.connect(A.wobG); A.wob.start(); // slow pitch wobble, like a tired tape
  A.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const nd = A.noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const hiss = c.createBufferSource(), hb = c.createBiquadFilter(); hiss.buffer = A.noise; hiss.loop = true; hb.type = 'bandpass'; hb.frequency.value = 3200; hb.Q.value = .4; hiss.connect(hb); hb.connect(gain(.012, A.musicBus)); hiss.start(); // faint tape hiss
  audioPrefs(); A.nextT = c.currentTime + .2; setInterval(schedule, 90);
}
function audioPrefs() {
  for (const [id, on] of [['a-music', A.music], ['a-sfx', A.sfx]]) $(id).setAttribute('aria-pressed', on);
  if (A.ctx) { const t = A.ctx.currentTime; A.musicBus.gain.setTargetAtTime(A.music ? .6 : 0, t, .4); A.sfxBus.gain.setTargetAtTime(A.sfx ? .55 : 0, t, .03); }
  try { localStorage.setItem('ol-music', A.music ? '1' : '0'); localStorage.setItem('ol-sfx', A.sfx ? '1' : '0'); } catch (e) {}
}
function note(m, t, o) { // one enveloped oscillator
  const c = A.ctx, osc = c.createOscillator(), v = c.createGain(), a = o.a || .008; osc.type = o.type || 'sine'; osc.frequency.value = mtof(m); if (o.det) osc.detune.value = o.det; if (o.wob) A.wobG.connect(osc.detune);
  v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(o.g, t + a);
  if (o.hold) { v.gain.setValueAtTime(o.g, t + a + o.hold); v.gain.linearRampToValueAtTime(0, t + a + o.hold + o.d); } else v.gain.exponentialRampToValueAtTime(.0001, t + a + o.d);
  osc.connect(v); v.connect(o.to); osc.start(t); osc.stop(t + a + (o.hold || 0) + o.d + .05);
}
function hit(t, f, q, g, d, type) { // one filtered burst of noise, for hats and the rim
  const c = A.ctx, src = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain(); src.buffer = A.noise; b.type = type; b.frequency.value = f; b.Q.value = q;
  v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0001, t + d); src.connect(b); b.connect(v); v.connect(A.drums); src.start(t, Math.random() * .5, d + .05);
}
function kick(t, g) { const c = A.ctx, k = c.createOscillator(), v = c.createGain(); k.frequency.setValueAtTime(95, t); k.frequency.exponentialRampToValueAtTime(42, t + .16); // soft kick
  v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0001, t + .3); k.connect(v); v.connect(A.drums); k.start(t); k.stop(t + .35); }
function schedule() { // lofi loop at 72 bpm: a chord every two bars, soft kick and rim, brushed hats, and a sparse wandering melody
  const c = A.ctx; if (!c) return;
  if (c.state !== 'running') { if (!document.hidden) { if (LOG.run && !A.wasDown) LOG.run.audioDrops++; A.wasDown = true; c.resume().catch(() => {}); } return; } A.wasDown = false; // the browser can pause audio on its own; ask for it back
  if (!A.music) { A.nextT = c.currentTime + .2; return; }
  const e8 = 60 / BPM / 2; if (A.nextT < c.currentTime) A.nextT = c.currentTime + .05;
  while (A.nextT < c.currentTime + 1.5) { /* scheduled well ahead, so a busy or throttled page never leaves a gap */ const i = A.step % 16, bar = Math.floor(A.step / 16), ch = CHORDS[bar % 4], t = A.nextT + (i % 2 ? .035 : 0); // a little swing on the off-beats
    if (i === 0) { for (const m of ch.slice(1)) for (const det of [-7, 7]) note(m, t, { type: 'triangle', det, wob: true, a: 1.3, hold: e8 * 16 - 1.6, d: 2.4, g: .05, to: A.pad });
      A.phrase = Math.random() < .7; }
    if (i === 0 || i === 8) note(ch[0], t, { type: 'sine', a: .02, d: 1.5, g: .2, to: A.pad });
    if (i === 0 || i === 8 || (i === 11 && bar % 2)) kick(t, .34);
    if (i === 4 || i === 12) hit(t, 1500, 1.2, .1, .11, 'bandpass');
    hit(t, 7000, .7, i % 2 ? .016 : .03, .045, 'highpass');
    if (A.phrase && Math.random() < (i % 2 ? .16 : .3)) { A.mel = Math.max(0, Math.min(SCALE_M.length - 1, A.mel + pick([-2, -1, -1, 1, 1, 2])));
      note(SCALE_M[A.mel], t, { type: 'sine', d: .9, g: .075, to: A.lead }); note(SCALE_M[A.mel] + 12, t, { type: 'triangle', d: .35, g: .012, to: A.lead }); }
    A.step++; A.nextT += e8; }
}
function sfx(name, arg) { // short, soft interface sounds; skipped while a test is fast-forwarding the simulation
  const c = A.ctx; if (!c || !A.sfx || manual || c.state !== 'running') return; const t = c.currentTime; if (t - (A.last[name] || -9) < (name === 'deliver' ? .07 : .2)) return; A.last[name] = t;
  const n = (m, at, d, g, type) => note(m, t + at, { type: type || 'sine', d, g, to: A.sfxBus });
  if (name === 'deliver') n([72, 76, 79, 81, 84][arg % 5], 0, .4, .1);
  else if (name === 'route') [67, 72, 76].forEach((m, i) => n(m, i * .08, .35, .12, 'triangle'));
  else if (name === 'buy') { n(64, 0, .2, .12, 'triangle'); n(71, .07, .3, .12, 'triangle'); }
  else if (name === 'join') [60, 67, 72, 76, 79].forEach((m, i) => n(m, i * .11, 1, .1));
  else if (name === 'warn') { n(57, 0, .5, .14, 'triangle'); n(53, .24, .7, .14, 'triangle'); }
  else if (name === 'event') [74, 69, 74].forEach((m, i) => n(m, i * .15, .5, .1));
  else if (name === 'over') [67, 64, 60, 55, 48].forEach((m, i) => n(m, i * .3, 1.6, .13, 'triangle'));
}
$('a-music').addEventListener('click', () => { A.music = !A.music; audioStart(); audioPrefs(); });
$('a-sfx').addEventListener('click', () => { A.sfx = !A.sfx; audioStart(); audioPrefs(); });
document.addEventListener('visibilitychange', () => { if (A.ctx) { if (document.hidden) A.ctx.suspend(); else A.ctx.resume().catch(() => {}); } });
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (A.ctx && A.ctx.state !== 'running') A.ctx.resume().catch(() => {}); }, true); // any input wakes paused audio
audioPrefs();
