// Everything you hear is synthesised here.
let A, out, amb, dG, mG, eng, engG, nb; export let muted = false;
const osc = (f, t, d, type = 'sine', g = .2, f2, dst = out) => { const o = A.createOscillator(), v = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(v).connect(dst); o.start(t); o.stop(t + d + .02); };
const noise = (t, d, g, fr, q = 1, type = 'bandpass', dst = out) => { const s = A.createBufferSource(), f = A.createBiquadFilter(), v = A.createGain(); s.buffer = nb; s.loop = true; f.type = type; f.frequency.value = fr; f.Q.value = q; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(f).connect(v).connect(dst); s.start(t, Math.random()); s.stop(t + d + .02); };
export function initAudio() {
  if (A) { A.resume(); return; } try { A = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const cmp = A.createDynamicsCompressor(); out = A.createGain(); out.gain.value = .75; out.connect(cmp).connect(A.destination);
  nb = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = A.createBufferSource(), f = A.createBiquadFilter(); amb = A.createGain(); amb.gain.value = .085; s.buffer = nb; s.loop = true; f.type = 'lowpass'; f.frequency.value = 340; s.connect(f).connect(amb).connect(out); s.start();
  dG = A.createGain(); dG.gain.value = 0; dG.connect(out); mG = A.createGain(); mG.gain.value = 0; mG.connect(out);
  eng = A.createOscillator(); eng.type = 'sawtooth'; eng.frequency.value = 50; const ef = A.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 420; engG = A.createGain(); engG.gain.value = 0; eng.connect(ef).connect(engG).connect(out); eng.start();
  next = A.currentTime + .1; setInterval(seq, 60);
}
let step = 0, next = 0;
const R = [0, 0, 3, 0, 5, 0, 3, 7], cow = [0, 3, 0, 7, 5, 3, 0, 10, 0, 3, 0, 12, 10, 7, 5, 3];
function seq() {
  if (A.state !== 'running') { return; } if (next < A.currentTime - .5) next = A.currentTime + .05;
  while (next < A.currentTime + .18) {
    const t = next, s = step % 16, bar = Math.floor(step / 16) % 4;
    // TokTok dance loop
    if (dG.gain.value > .004) { if (s % 4 === 0) osc(150, t, .18, 'sine', .8, 42, dG); if (s % 4 === 2) noise(t, .05, .25, 8500, 1, 'highpass', dG); if (s === 4 || s === 12) noise(t, .13, .5, 1900, .8, 'bandpass', dG); const b = 55 * 2 ** ([0, -4, 3, -2][bar] / 12); if (s % 2) osc(b, t, .13, 'sawtooth', .2, null, dG); if ([0, 3, 6, 10, 12].includes(s)) osc(b * 8 * 2 ** (R[(s + bar) % 8] / 12), t, .16, 'square', .075, null, dG); }
    // mog-battle phonk
    if (mG.gain.value > .004) { if ([0, 6, 10].includes(s)) osc(120, t, .42, 'sine', 1, 34, mG); if (s === 4 || s === 12) noise(t, .2, .7, 1500, .6, 'bandpass', mG); noise(t, .03, .16, 9500, 1, 'highpass', mG); const c = 540 * 2 ** (cow[(s + bar * 4) % 16] / 12) * .75; if (s % 2 === 0 || bar === 3) { osc(c, t, .15, 'square', .11, null, mG); osc(c * 1.48, t, .11, 'square', .07, null, mG); } }
    next += 60 / 128 / 4; step++;
  }
}
const ramp = (g, v, k = .15) => A && g.gain.setTargetAtTime(v, A.currentTime, k);
export const music = { dance: v => ramp(dG, v), mog: v => ramp(mG, v), engine: (v, f) => { if (!A) return; ramp(engG, v, .08); eng.frequency.setTargetAtTime(f, A.currentTime, .06); }, mute() { muted = !muted; if (A) out.gain.value = muted ? 0 : .75; return muted; } };
const sfx = {
  slap: (t, p = 1) => { noise(t, .09, 1.1, 1700, .5); noise(t, .035, 1, 5200, .7, 'highpass'); osc(230, t, .12, 'triangle', .6 * p, 70); osc(90, t + .01, .2, 'sine', .7 * p, 38); },
  whoosh: t => { const s = A.createBufferSource(), f = A.createBiquadFilter(), v = A.createGain(); s.buffer = nb; f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(2600, t + .16); v.gain.setValueAtTime(.001, t); v.gain.linearRampToValueAtTime(.4, t + .09); v.gain.linearRampToValueAtTime(.001, t + .24); s.connect(f).connect(v).connect(out); s.start(t); s.stop(t + .26); },
  thud: t => { osc(95, t, .22, 'sine', .8, 34); noise(t, .1, .35, 300, .7, 'lowpass'); }, coin: t => { osc(988, t, .09, 'square', .09); osc(1319, t + .08, .3, 'square', .09); },
  good: t => { osc(660, t, .1, 'triangle', .28); }, perfect: t => { osc(880, t, .12, 'triangle', .34); osc(1320, t + .03, .2, 'sine', .22); }, miss: t => osc(160, t, .25, 'sawtooth', .16, 80),
  honk: t => { for (const f of [392, 494]) osc(f, t, .34, 'sawtooth', .1); }, chime: t => [659, 831, 988, 1319].forEach((f, i) => osc(f, t + i * .16, .7, 'sine', .15)),
  win: t => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => { osc(f, t + i * .11, .32, 'square', .09); osc(f / 2, t + i * .11, .32, 'triangle', .2); }), fail: t => [392, 370, 349, 262].forEach((f, i) => osc(f, t + i * .24, .4, 'sawtooth', .11, f * .92)),
  whistle: t => { for (let i = 0; i < 2; i++) osc(2350, t + i * .2, .17, 'square', .05, 2500); }, boom: t => { osc(74, t, 1.3, 'sine', 1.2, 24); noise(t, .8, .6, 200, .5, 'lowpass'); }, oi: t => { osc(330, t, .36, 'sawtooth', .3, 170); osc(495, t, .32, 'square', .13, 240); noise(t, .3, .25, 900, 1); },
  ping: t => { osc(1175, t, .08, 'sine', .16); osc(1568, t + .09, .16, 'sine', .14); }, yelp: t => { const f = 480 + Math.random() * 420; osc(f, t, .2, 'triangle', .22, f * 1.7); }, step: t => noise(t, .045, .1, 420, 1.2)
};
export const play = (n, ...a) => { if (A && A.state === 'running') sfx[n](A.currentTime + .004, ...a); };
