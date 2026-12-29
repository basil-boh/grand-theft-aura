// Rocketbox characters: loading, mocap playback, procedural slaps, tumbles.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), TL = new THREE.TextureLoader();
export const clips = {}, models = {};
export const CAST = {
  hero: 'Male_Adult_01',
  dancers: ['Female_Adult_03', 'Male_Adult_10', 'Female_Adult_17', 'Male_Adult_17', 'Female_Adult_13', 'Female_Adult_05'],
  moggers: ['Male_Adult_16', 'Male_Adult_09', 'Male_Adult_06', 'Business_Male_01'], boss: 'Business_Male_05',
  cops: ['Police_Male_07', 'Security_Male_01'],
  civs: ['Female_Adult_06', 'Female_Adult_14', 'Business_Male_03', 'Male_Adult_14', 'Male_Adult_08', 'Female_Adult_02', 'Male_Adult_04', 'Construction_Male_08']
};
export async function loadChars(progress) {
  const hdr = await (await fetch('assets/anims.json')).json(), bin = await (await fetch('assets/anims.bin')).arrayBuffer();
  for (const [n, h] of Object.entries(hdr)) {
    const times = Float32Array.from({ length: h.n }, (_, i) => i / h.fps), pos = new Float32Array(bin.slice(h.off, h.off + h.n * 12)), r = new Int16Array(bin, h.off + h.n * 12, h.n * h.bones.length * 4), tr = [];
    if (/walk|run/.test(n)) for (let i = 0; i < h.n; i++) { pos[i * 3] = pos[0]; pos[i * 3 + 2] = pos[2]; }
    tr.push(new THREE.VectorKeyframeTrack('Bip01.position', times, pos));
    h.bones.forEach((b, i) => tr.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', times, Float32Array.from(r.subarray(i * h.n * 4, (i + 1) * h.n * 4), v => v / 32767))));
    clips[n] = new THREE.AnimationClip(n, (h.n - 1) / h.fps, tr);
  }
  const names = [CAST.hero, ...CAST.dancers, ...CAST.moggers, CAST.boss, ...CAST.cops, ...CAST.civs], L = new GLTFLoader(); let done = 0;
  const t = (f, s) => TL.loadAsync('assets/c/' + f).then(x => { x.flipY = false; if (s) x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x; }).catch(() => null);
  await Promise.all(names.map(async n => {
    const g = (await L.loadAsync(`assets/c/${n}.glb`)).scene, jobs = [];
    g.traverse(o => {
      if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; const k = o.material.name, op = /opacity/.test(k), head = /head/.test(k);
      const m = o.material = new THREE.MeshPhysicalMaterial({ roughness: head ? .52 : .82, metalness: 0, envMapIntensity: .9 }); m.name = k;
      if (head) { m.sheen = .25; m.sheenRoughness = .5; m.sheenColor = new THREE.Color(0xff9a7a); }
      if (op) { m.alphaTest = .35; m.side = THREE.DoubleSide; o.castShadow = false; }
      jobs.push(t(`${k}_color.${op ? 'png' : 'jpg'}`, true).then(x => m.map = x)); if (!op) jobs.push(t(`${k}_normal.jpg`).then(x => m.normalMap = x));
    });
    await Promise.all(jobs); models[n] = g; progress(++done / names.length);
  }));
}
/* shared contact shadow */
const blobT = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
export const blobMat = new THREE.MeshBasicMaterial({ map: blobT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
const blobG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
export const blob = (w, d) => { const m = new THREE.Mesh(blobG, blobMat); m.scale.set(w, 1, d); m.position.y = .015; return m; };

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = V(), v2 = V();
let uid = 0;
export class Char {
  constructor(name, scene) {
    this.id = uid++; this.name = name; this.fem = name[0] === 'F'; this.root = new THREE.Group(); this.pivot = new THREE.Group(); this.pivot.position.y = .95; this.body = clone(models[name]); this.body.position.y = -.95;
    this.pivot.add(this.body); this.root.add(this.pivot, this.shadow = blob(1.1, 1.1)); scene.add(this.root); this.scene = scene;
    this.b = {}; this.body.traverse(o => { if (o.isBone || o.name.startsWith('Bip01')) this.b[o.name.replace('Bip01_', '')] = o; });
    this.mix = new THREE.AnimationMixer(this.body); this.act = null; this.cur = ''; this.pos = this.root.position; this.pos.y = .15; this.yaw = 0; this.fall = null; this.slap = 0; this.vel = V(); this.dead = false;
  }
  play(n, fade = .25, speed = 1, offset) {
    if (this.fem && clips['f' + n.slice(1)]) n = 'f' + n.slice(1); if (this.cur === n) { this.act.timeScale = speed; return this; }
    const a = this.mix.clipAction(clips[n]); a.reset(); a.timeScale = speed; a.time = offset ?? 0; a.setEffectiveWeight(1).play(); if (this.act) { if (fade) a.crossFadeFrom(this.act, fade, false); else this.act.stop(); } this.act = a; this.cur = n; return this;
  }
  face(x, z, k = 1) { this.turn(Math.atan2(x - this.pos.x, z - this.pos.z), k); }
  turn(y, k = 1) { let d = (y - this.yaw) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; this.yaw += d * Math.min(1, k); }
  get fwd() { return V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  aim(bone, dir, w = 1) { // point a biped bone (its +X) along a world direction
    const b = this.b[bone]; if (!b) return; b.updateWorldMatrix(true, false); b.getWorldQuaternion(q1); v1.set(1, 0, 0).applyQuaternion(q1);
    q2.setFromUnitVectors(v1, v2.copy(dir).normalize()); if (w < 1) q2.slerp(q1.clone().identity(), 1 - w);
    b.parent.getWorldQuaternion(q1); b.quaternion.premultiply(q2.premultiply(q1.clone().invert()).multiply(q1));
  }
  twist(bone, a) { const b = this.b[bone]; b.updateWorldMatrix(true, false); q2.setFromAxisAngle(v1.set(0, 1, 0), a); b.parent.getWorldQuaternion(q1); b.quaternion.premultiply(q2.premultiply(q1.clone().invert()).multiply(q1)); }
  /* cartoon launch: spin through the air, land, get up */
  launch(dir, power = 1) { this.fall = { t: 0, v: V(dir.x * 5.4 * power, 3.4 + power * 1.5, dir.z * 5.4 * power), spin: (Math.random() < .5 ? -1 : 1) * (5 + power * 5), ax: V(dir.z, 0, -dir.x), phase: 0, a: 0, y0: .15 }; }
  update(dt, full = true) {
    if (this.fall) {
      const f = this.fall; f.t += dt;
      if (f.phase === 0) {
        f.v.y -= 15 * dt; this.pos.addScaledVector(f.v, dt); f.a += f.spin * dt;
        if (this.pos.y < f.y0 && f.v.y < 0) { this.pos.y = f.y0; f.phase = 1; f.t = 0; f.lie = Math.round((f.a - 1.57) / 6.283) * 6.283 + 1.57; if (f.spin < 0) f.lie = Math.round((f.a + 1.57) / 6.283) * 6.283 - 1.57; f.hit = true; this.onLand?.(); }
      } else if (f.phase === 1) { f.v.multiplyScalar(Math.exp(-5 * dt)); this.pos.x += f.v.x * dt; this.pos.z += f.v.z * dt; f.a += (f.lie - f.a) * Math.min(1, dt * 14); if (f.t > .85) { f.phase = 2; f.t = 0; } }
      else { f.a += (Math.round(f.lie / 6.283) * 6.283 - f.a) * Math.min(1, dt * 9); if (f.t > .5) this.fall = null; }
      const down = f.phase === 1 ? 1 : f.phase === 2 ? 1 - f.t / .5 : 0; this.pivot.position.y = .95 - .74 * Math.max(0, down);
      this.pivot.quaternion.setFromAxisAngle(v1.copy(f.ax).applyAxisAngle(v2.set(0, 1, 0), -this.yaw), f.a);
      if (!this.fall) { this.pivot.quaternion.identity(); this.pivot.position.y = .95; }
    }
    this.root.rotation.y = this.yaw; if (!full) return;
    this.mix.update(dt);
    if (this.fall && this.fall.phase === 0) { this.root.updateMatrixWorld(true); const s = Math.sin(this.fall.t * 21), u = v1.set(0, 1, 0).applyQuaternion(this.pivot.getWorldQuaternion(q1)).clone(), sd = V(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); for (const [a, k] of [['L', 1], ['R', -1]]) { const d = u.clone().multiplyScalar(.6 + .5 * s * k).addScaledVector(sd, k); this.aim(a + '_UpperArm', d); this.aim(a + '_Forearm', d); } }
    if (this.slap > 0) { // 1 -> 0 : wind up, then whip across
      this.slap = Math.max(0, this.slap - dt / (this.slapDur || .42)); const t = 1 - this.slap; let a, up;
      if (t < .32) { const k = t / .32; a = -1.9 * k; up = .1 + .35 * k; } else if (t < .6) { const k = (t - .32) / .28, e = 1 - (1 - k) ** 3; a = -1.9 + 2.9 * e; up = .45 - .4 * e; } else { a = 1; up = .05; }
      const w = t < .1 ? t / .1 : t > .72 ? Math.max(0, (1 - t) / .28) : 1; this.root.updateMatrixWorld(true); this.twist('Spine1', a * .38 * w);
      const y = this.yaw + a * .95, d = V(Math.sin(y), up, Math.cos(y)); this.aim('R_UpperArm', d, w); this.aim('R_Forearm', V(Math.sin(y + .25), up + .12, Math.cos(y + .25)), w); this.aim('R_Hand', V(Math.sin(y + .3), up, Math.cos(y + .3)), w);
    }
    this.post?.(this, dt);
  }
  remove() { this.dead = true; this.scene.remove(this.root); this.mix.stopAllAction(); this.body.traverse(o => o.isSkinnedMesh && o.skeleton.dispose()); }
}
