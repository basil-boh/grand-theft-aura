// Mog battle: rhythm face-off with cinematic cameras.
import * as THREE from 'three';
import { play, music } from './audio.js';
const $ = i => document.getElementById(i);
export const POSES = { KeyW: ['W', 'Jawline', 'm_idle_touch_face_01'], KeyA: ['A', 'Hair flip', 'm_idle_touch_hair_01'], KeyS: ['S', 'Flex', 'm_idle_stretch_arms_01'], KeyD: ['D', 'Sigma stare', 'm_gestic_talk_self_assured_01'] };
const ALT = { ArrowUp: 'KeyW', ArrowLeft: 'KeyA', ArrowDown: 'KeyS', ArrowRight: 'KeyD' }, KEYS = Object.keys(POSES);
const YOU = ['You call that a jawline?', 'Bro mewing since Primary 3.', 'NS build. Different.', 'My barber is a heartland uncle.', 'Lighting also bad still win.', 'Go home drink Milo.'];
const auraM = c => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: .5 }, c: { value: new THREE.Color(c) } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float t,k;uniform vec3 c;void main(){float s=sin(u.x*50.+sin(u.y*9.-t*7.)*2.)*.5+.5;float f=pow(max(0.,1.-u.y),1.6)*smoothstep(0.,.06,u.y);gl_FragColor=vec4(c*(.35+s*1.5)*f*k,1.);}' });
export class Mog {
  constructor(G, foe, lvl, done) {
    Object.assign(this, { G, foe, lvl, done, t: -2.6, bar: 50, notes: [], hits: 0, best: 0, combo: 0, over: 0, shot: 0, shotT: 0, taunt: 0 });
    const h = G.hero, d = h.pos.clone().sub(foe.pos).setY(0).normalize(); if (!isFinite(d.x) || d.lengthSq() < .1) d.set(0, 0, 1);
    this.mid = foe.pos.clone().addScaledVector(d, .85); h.pos.copy(foe.pos).addScaledVector(d, 1.7); h.pos.y = foe.pos.y; h.face(foe.pos.x, foe.pos.z); foe.face(h.pos.x, h.pos.z); this.d = d; this.side = new THREE.Vector3(-d.z, 0, d.x);
    h.play('m_idle_neutral_01', .3); foe.play('m_gestic_talk_self_assured_01', .3); h.fall = null; h.slap = 0;
    const n = 14 + lvl * 5, gap = Math.max(.5, .92 - lvl * .13); let t = 1; for (let i = 0; i < n; i++) { this.notes.push({ t, k: KEYS[Math.random() * 4 | 0], el: null }); t += gap * (lvl && Math.random() < .22 ? .62 : 1) * (i % 8 === 7 ? 1.7 : 1); } this.end = t + .6; this.lead = Math.max(.85, 1.25 - lvl * .12);
    this.au = []; for (const [c, col] of [[h, 0xffb52e], [foe, 0x8d3bff]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.85, .55, 3, 40, 1, true), auraM(col)); m.position.copy(c.pos).y += 1.5; G.scene.add(m); this.au.push(m); }
    G.hold3d.visible = false; $('mog').hidden = false; document.body.classList.add('cine'); $('foe').textContent = foe.label; $('notes').innerHTML = ''; $('judge').textContent = ''; this.ui(); G.big('MOG BATTLE', `You vs ${foe.label}`, 2.2, 'gold'); play('boom'); music.mog(.55); this.cam(0, true); setTimeout(() => G.say(foe, foe.taunt || 'You? Mog me? Bro.', 2.4), 500);
  }
  ui() { $('mogfill').style.width = this.bar + '%'; $('mogcombo').textContent = this.combo > 2 ? `${this.combo}x aura chain` : ''; }
  key(code) {
    code = ALT[code] || code; if (!POSES[code] || this.over || this.t < 0) return; const n = this.notes.find(n => !n.done && n.t - this.t < .45); if (!n) return;
    const e = Math.abs(n.t - this.t); if (n.k !== code || e > .24) return this.judge(n, 0); this.judge(n, e < .09 ? 2 : 1);
  }
  judge(n, q) {
    n.done = true; const G = this.G, el = n.el; if (el) { el.classList.add(q ? 'ok' : 'no'); setTimeout(() => el.remove(), 260); } const J = $('judge'); J.textContent = ['Paiseh…', 'Can lah', 'STEADY!'][q]; J.className = 'j' + q; void J.offsetWidth; J.classList.add('pop');
    if (q) { this.combo++; this.hits++; this.best = Math.max(this.best, this.combo); this.bar += (q === 2 ? 5.4 : 3.2) + Math.min(3, this.combo * .2); play(q === 2 ? 'perfect' : 'good'); const c = POSES[n.k][2]; G.hero.play(c, .15, 1.2, c.includes('stretch') ? 1.4 : .7); G.shake = .05 * q; this.push = q; if (this.combo % 6 === 0) G.say(G.hero, YOU[Math.random() * YOU.length | 0], 1.6); }
    else { this.combo = 0; this.bar -= 7 + this.lvl; play('miss'); this.foe.play(['m_gestic_laugh_loud', 'm_idle_touch_hair_01'][Math.random() * 2 | 0], .2); }
    this.bar = Math.max(0, Math.min(100, this.bar)); this.ui(); if (this.bar >= 100) this.finish(true); else if (this.bar <= 0) this.finish(false);
  }
  finish(win) {
    if (this.over) return; this.over = .001; this.win = win; $('notes').innerHTML = ''; const { G, foe } = this; music.mog(0);
    if (win) { play('boom'); play('win'); G.flash(); G.big('MOGGED', `${foe.label} · −9999 aura`, 3, 'gold'); foe.play('m_idle_nervous_02', .3); G.hero.play('m_idle_touch_face_01', .3, .5, .8); G.say(foe, foe.bye || 'I… I need to go gym.', 2.6); }
    else { play('fail'); G.big('KENA MOGGED', 'Go home and reflect', 3, 'red'); G.hero.play('m_gestic_listen_sad_01', .3); foe.play('m_gestic_laugh_loud', .3); }
    this.shot = win ? 1 : 2; this.shotT = 0;
  }
  cam(dt, cut) {
    const { G } = this; this.shotT += dt; if (!this.over && (cut || this.shotT > 3.4)) { this.shot = cut ? 0 : (this.shot + 1) % 4; this.shotT = 0; }
    const s = this.shot, k = this.shotT, h = G.hero, f = this.foe, p = G.camera.position, L = this.look ||= new THREE.Vector3(), y = f.pos.y;
    if (s === 0) { p.copy(this.mid).addScaledVector(this.side, (y > 6 ? 1.7 : 3.9) - k * .16).addScaledVector(this.d, -.5 + k * .24); p.y = y + 1.45; L.copy(this.mid).setY(y + 1.42); }
    else if (s === 1) { p.copy(h.pos).addScaledVector(this.d, -1.85 + k * .1).addScaledVector(this.side, .62); p.y = y + 1.55; L.copy(h.pos).setY(y + 1.6); }
    else if (s === 2) { p.copy(f.pos).addScaledVector(this.d, 1.85 - k * .1).addScaledVector(this.side, .62); p.y = y + 1.55; L.copy(f.pos).setY(y + 1.6); }
    else { const a = k * .28 - .9; p.copy(this.mid).addScaledVector(this.side, -Math.cos(a) * (y > 6 ? 1.6 : 3.3)).addScaledVector(this.d, Math.sin(a) * 3.3); p.y = y + .62; L.copy(this.mid).setY(y + 1.35); }
    if (G.shake > 0) p.add(new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(G.shake)); G.camera.lookAt(L); G.fov(s === 1 || s === 2 ? 26 : y > 6 ? 62 : 33);
  }
  update(dt) {
    this.t += dt; const { G } = this; const cl = this.shot === 1 || this.shot === 2; this.au[0].visible = this.shot !== 2; this.au[1].visible = this.shot !== 1; this.au[0].material.uniforms.k.value = (this.bar / 100) * (cl ? .16 : .55); this.au[1].material.uniforms.k.value = (1 - this.bar / 100) * (cl ? .16 : .55); G.beauty.position.copy(G.camera.position).addScaledVector(this.side, .9).y += .75; G.beauty.intensity = cl ? 7 : 16; for (const a of this.au) a.material.uniforms.t.value += dt;
    const jaw = this.win ? 1.32 : 1 + Math.max(0, this.bar - 50) / 50 * .16; this.jw = THREE.MathUtils.lerp(this.jw || 1, jaw, dt * 4); G.hero.b.MJaw?.scale.setScalar(this.jw);
    if (this.over) { this.over += dt; if (this.over > 3.2) this.close(); }
    else {
      for (const n of this.notes) {
        const e = n.t - this.t; if (n.done || e > this.lead) continue;
        if (!n.el) { const p = POSES[n.k], el = n.el = document.createElement('div'); el.className = 'note'; el.dataset.k = p[0]; el.innerHTML = `<i></i><b>${p[0]}</b><span>${p[1]}</span>`; $('notes').append(el); }
        n.el.style.setProperty('--r', Math.max(0, e / this.lead).toFixed(3)); n.el.classList.toggle('hot', e < .16); if (e < -.24) this.judge(n, 0);
      }
      this.bar = Math.max(0, this.bar - dt * (.5 + this.lvl * .35)); this.ui(); if (this.t > this.end) this.finish(this.bar > 50);
    }
    this.cam(dt);
  }
  close() { for (const a of this.au) { this.G.scene.remove(a); a.geometry.dispose(); a.material.dispose(); } this.G.hero.b.MJaw?.scale.setScalar(1); this.G.beauty.intensity = 0; this.G.hold3d.visible = true; $('mog').hidden = true; document.body.classList.remove('cine'); this.done(this.win, this); }
}
