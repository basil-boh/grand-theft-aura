import { OZ, SZ } from './osm.js';
// Cars, taxis and buses built from stacked rounded outlines.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { textTex } from './world.js';
import { blob } from './chars.js';

const N = 56;
function ring(hl, hw, n, y, xo = 0) { const r = []; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); const px = Math.sign(c) * Math.abs(c) ** (2 / n) * hl, pz = Math.sign(s) * Math.abs(s) ** (2 / n) * hw; r.push([px + xo, typeof y === 'function' ? y(px / hl) : y, pz]); } return r; }
function loft(rings, cap) {
  const P = [], I = []; for (const r of rings) for (const p of r) P.push(...p);
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N, c = a + N, d = b + N; I.push(a, c, b, b, c, d); }
  if (cap) { const r = rings.at(-1), o = (rings.length - 1) * N; for (let i = 0; i < N / 2 - 1; i++) { const a = o + i, b = o + i + 1, c = o + N - 1 - i, d = o + N - 2 - i; I.push(a, c, b, b, c, d); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const glass = new THREE.MeshPhysicalMaterial({ color: 0x0b1116, roughness: .04, metalness: .3, envMapIntensity: 1.6, clearcoat: 1 }), black = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: .75 }), rim = new THREE.MeshStandardMaterial({ color: 0xb9bdc4, metalness: .95, roughness: .25 }), chrome = rim;
const head = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.8, 4.3) }), tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, .015, .01) });
const wheelG = (() => { const t = new THREE.CylinderGeometry(.33, .33, .23, 26).rotateX(Math.PI / 2), out = [[t, black]]; const r = new THREE.CylinderGeometry(.22, .22, .24, 20).rotateX(Math.PI / 2); out.push([r, rim]); const sp = []; for (let i = 0; i < 5; i++) sp.push(new THREE.BoxGeometry(.05, .4, .25).rotateZ(i * Math.PI / 5)); out.push([mergeGeometries(sp), black]); return out; })();
const lightT = textTex((g, W, H) => { const r = g.createRadialGradient(W * .1, H / 2, 5, W * .25, H / 2, W * .75); r.addColorStop(0, 'rgba(255,240,215,.75)'); r.addColorStop(.5, 'rgba(255,235,205,.18)'); r.addColorStop(1, 'rgba(255,235,205,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(0, H * .38); g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(0, H * .62); g.fill(); }, 256, 128);
const beamM = new THREE.MeshBasicMaterial({ map: lightT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .55, polygonOffset: true, polygonOffsetFactor: -6 });

const paint = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .35, metalness: .35, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.3 });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/* bus liveries: everything on the flanks and ends is painted, with a matching emissive layer for lit windows */
const busCache = {};
function busTex(sbs) {
  if (busCache[sbs]) return busCache[sbs]; const PUR = '#7a1f8c', ORG = '#f0652a', LIME = '#a5dc1d', base = sbs ? '#f1eff4' : LIME, out = {};
  const mat = (draw, W, H) => { const a = textTex((g, w, h) => draw(g, w, h, false), W, H), e = textTex((g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); draw(g, w, h, true); }, W, H); return new THREE.MeshPhysicalMaterial({ map: a, emissiveMap: e, emissive: 0xffffff, emissiveIntensity: 1, roughness: .28, clearcoat: 1, clearcoatRoughness: .06, polygonOffset: true, polygonOffsetFactor: -1 }); };
  const glassBox = (g, x, y, w, h, em, r = 12) => { if (em) { const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, '#6d6248'); q.addColorStop(.25, '#3a3428'); q.addColorStop(1, '#14120f'); g.fillStyle = q; } else g.fillStyle = '#10151a'; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); if (em) { g.fillStyle = '#e8dcb8'; g.fillRect(x + 8, y + 10, w - 16, 5); } };
  const heads = (g, x, y, w, n, em) => { g.fillStyle = em ? '#060505' : '#05070a'; for (let i = 0; i < n; i++) { const c = x + w * (i + .5) / n; g.beginPath(); g.arc(c, y - 20, 15, 0, 7); g.fill(); g.beginPath(); g.roundRect(c - 24, y - 8, 48, 60, 14); g.fill(); } };
  const side = flip => (g, W, H, em) => { // f = 0 at the front of the bus
    const X = f => flip ? W * (1 - f) : W * f, R = (f0, f1, y0, y1, fn) => { const a = X(f0), b = X(f1); fn(Math.min(a, b), H * y0, Math.abs(b - a), H * (y1 - y0)); };
    if (!em) { g.fillStyle = base; g.fillRect(0, 0, W, H); if (sbs) { const sw = (c, pts) => { g.fillStyle = c; g.beginPath(); g.moveTo(X(pts[0][0]), H * pts[0][1]); for (let i = 1; i < pts.length; i += pts[i].length > 2 ? 1 : 1) { const q = pts[i]; q.length > 2 ? g.bezierCurveTo(X(q[0]), H * q[1], X(q[2]), H * q[3], X(q[4]), H * q[5]) : g.lineTo(X(q[0]), H * q[1]); } g.fill(); };
        sw(ORG, [[0, 0], [1, 0], [1, .66], [.86, .60, .70, .42, .50, .36], [.34, .30, .16, .10, 0, .055]]); sw(PUR, [[0, .90], [.35, .90, .55, .86, .68, .74], [.80, .64, .92, .66, 1, .69], [1, 1], [0, 1]]); sw('#ffffff', [[.40, .33], [.62, .37, .80, .52, 1, .66], [1, .69], [.80, .56, .62, .42, .40, .36]]); }
      else { g.fillStyle = '#8fc414'; g.fillRect(0, H * .93, W, H * .07); } }
    const N = 9; if (!em) { g.fillStyle = '#0a0d10'; R(.005, sbs ? .97 : .93, .085, .325, (x, y, w, h) => { g.beginPath(); g.roundRect(x, y, w, h, 26); g.fill(); }); R(sbs ? .27 : .24, .93, .50, .70, (x, y, w, h) => { g.beginPath(); g.roundRect(x, y, w, h, 18); g.fill(); }); }
    for (let i = 0; i < N; i++) R(.012 + i * .102, .012 + i * .102 + .097, .1, .31, (x, y, w, h) => { glassBox(g, x, y, w, h, em); if ((i * 7) % 3) heads(g, x, y + h * .72, w, 2, em); }); for (let i = 0; i < 6; i++) R((sbs ? .28 : .25) + i * .108, (sbs ? .28 : .25) + i * .108 + .102, .51, .69, (x, y, w, h) => { glassBox(g, x, y, w, h, em); if (i % 3 !== 1) heads(g, x, y + h * .76, w, 2, em); });
    const door = f => R(f, f + .10, .47, .955, (x, y, w, h) => { if (!em) { g.fillStyle = '#17191d'; g.fillRect(x, y, w, h); } glassBox(g, x + 8, y + 10, w / 2 - 12, h - 20, em, 6); glassBox(g, x + w / 2 + 4, y + 10, w / 2 - 12, h - 20, em, 6); if (!em) { g.fillStyle = '#f2c230'; g.fillRect(x + w / 2 - 22, y + h * .3, 5, h * .45); g.fillRect(x + w / 2 + 17, y + h * .3, 5, h * .45); } });
    if (!flip) { door(.03); door(.40); } else R(.03, .13, .5, .7, (x, y, w, h) => glassBox(g, x, y, w, h, em));
    if (em) g.globalAlpha = .22; g.textAlign = 'center'; g.textBaseline = 'middle'; const tx = X(sbs ? .30 : .52);
    if (sbs) { g.font = `800 ${H * .11}px "Barlow Condensed", Arial`; g.fillStyle = ORG; g.fillText('SBS', tx - 120, H * .415); g.fillStyle = PUR; g.font = `700 ${H * .125}px "Barlow Condensed", Arial`; g.fillText('Tranzzit', tx + 95, H * .42); }
    else { g.font = `800 ${H * .125}px "Barlow Condensed", Arial`; g.fillStyle = '#1a1a1a'; g.fillText('SG', tx - 122, H * .415); g.fillText('BUS', tx + 122, H * .415); g.fillStyle = '#e3262e'; g.save(); g.translate(tx, H * .415); const s = H * .0013; g.scale(s, s); g.beginPath(); g.moveTo(0, 38); g.bezierCurveTo(-75, -12, -36, -62, 0, -24); g.bezierCurveTo(36, -62, 75, -12, 0, 38); g.fill(); g.restore(); } g.globalAlpha = 1;
  };
  const end = front => (g, W, H, em) => {
    if (!em) { g.fillStyle = base; g.fillRect(0, 0, W, H); if (sbs) { g.fillStyle = ORG; g.fillRect(0, 0, W, H * (front ? .045 : .42)); g.fillStyle = PUR; g.beginPath(); g.moveTo(0, H * (front ? .86 : .68)); g.quadraticCurveTo(W / 2, H * (front ? .97 : .68), W, H * (front ? .86 : .68)); g.lineTo(W, H); g.lineTo(0, H); g.fill(); } g.fillStyle = '#080a0d'; if (front) { g.beginPath(); g.roundRect(W * .03, H * .05, W * .94, H * .735, 70); g.fill(); } }
    if (front) { glassBox(g, W * .06, H * .065, W * .88, H * .25, em, 60); glassBox(g, W * .06, H * .475, W * .88, H * .29, em, 60); if (em) { g.fillStyle = '#000'; g.fillRect(W * .02, H * .33, W * .96, H * .135); }
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff8c1a'; g.font = `700 ${H * .055}px "Barlow Condensed", Arial`; if (sbs) { g.fillText('SOMERSET STN', W * .39, H * .378); g.font = `600 ${H * .038}px "Barlow Condensed", Arial`; g.fillText('WAIT LONG LONG', W * .39, H * .428); } else { g.fillText('TOA PAYOH INT', W * .39, H * .378); g.font = `600 ${H * .038}px "Barlow Condensed", Arial`; g.fillText('STANDING ONLY', W * .39, H * .428); } g.font = `800 ${H * .1}px "Barlow Condensed", Arial`; g.fillText(sbs ? '65' : '145', W * .82, H * .402);
      if (!em) { g.strokeStyle = '#000'; g.lineWidth = 7; g.beginPath(); g.moveTo(W * .5, H * .76); g.lineTo(W * .3, H * .56); g.moveTo(W * .5, H * .76); g.lineTo(W * .72, H * .57); g.stroke(); } }
    else { glassBox(g, W * .1, H * .09, W * .8, H * .2, em, 26); if (!em) { g.fillStyle = '#17191d'; g.fillRect(W * .12, H * .72, W * .76, H * .14); g.fillStyle = '#fff'; g.font = `800 ${H * .07}px "Barlow Condensed", Arial`; g.textAlign = 'center'; g.fillText(sbs ? '65' : '145', W * .5, H * .4); } }
    if (!em) { g.fillStyle = '#0c0c0e'; g.fillRect(W * .34, H * .925, W * .32, H * .045); g.fillStyle = '#fff'; g.font = `700 ${H * .036}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sbs ? 'SBS 7529 C' : 'SG 5145 H', W / 2, H * .949); }
  };
  out.L = mat(side(false), 2048, 700); out.R = mat(side(true), 2048, 700); out.F = mat(end(true), 512, 896); out.B = mat(end(false), 512, 896); return busCache[sbs] = out;
}
const taxiCache = {};
function taxiTex(yel) {
  if (taxiCache[yel]) return taxiCache[yel]; const M = (d, W, H, k = 0) => { const t = textTex(d, W, H); return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .35, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: k, polygonOffset: true, polygonOffsetFactor: -2 }); };
  const logo = M((g, W, H) => { g.fillStyle = yel ? '#1261d6' : '#eef3ff'; g.beginPath(); g.roundRect(20, 12, 104, H - 24, 24); g.fill(); g.fillStyle = yel ? '#fff' : '#0b3fae'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = '700 58px Quicksand, Arial'; g.fillText('zag', 72, H * .42); g.font = '700 18px "Barlow Condensed", Arial'; g.fillText('BOOK NOW', 72, H * .74); g.textAlign = 'left'; g.font = 'italic 700 74px "Barlow Condensed", Arial'; g.fillStyle = yel ? '#16397f' : '#fff'; g.fillText('COMFORT', 156, H * .5); const w = g.measureText('COMFORT').width; g.fillStyle = '#ff7a1a'; g.fillText('DELAYGRO', 160 + w, H * .5); }, 760, 150, .12);
  const plate = M((g, W, H) => { g.fillStyle = '#0a0a0c'; g.beginPath(); g.roundRect(0, 0, W, H, 8); g.fill(); g.fillStyle = '#fff'; g.font = `700 ${H * .74}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(yel ? 'SHC 7056 H' : 'SHC 8888 S', W / 2, H * .55); }, 384, 80, .15); return taxiCache[yel] = { logo, plate };
}
export function makeCar(kind = 'sedan', color = 0xb0b4ba) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); const wheels = []; let L = 4.5, W = 1.84, wb = 1.38;
  if (kind === 'bus') {
    L = 11.8; W = 2.5; wb = 3.4; const sbs = color === 'sbs', p = paint(sbs ? 0xe9e7ec : 0x9ed41c), hl = L / 2, hw = W / 2;
    body.add(mesh(loft([ring(hl - .05, hw - .06, 14, .28), ring(hl, hw, 14, .45), ring(hl, hw, 14, 4.05), ring(hl - .12, hw - .12, 12, 4.25), ring(hl - .3, hw - .3, 10, 4.32)], true), p));
    const T = busTex(sbs); for (const s of [1, -1]) { const m = mesh(new THREE.PlaneGeometry(L - .7, 3.78), T[s > 0 ? 'R' : 'L'], 0, 2.2, s * (hw + .012)); if (s < 0) m.rotation.y = Math.PI; body.add(m); }
    for (const [m, x, r] of [[T.F, hl + .012, 1], [T.B, -hl - .012, -1]]) { const q = mesh(new THREE.PlaneGeometry(2.16, 3.78), m, x, 2.2, 0); q.rotation.y = r * Math.PI / 2; body.add(q); }
    body.add(mesh(loft([ring(hl - .1, hw - .1, 12, 4.19), ring(hl - .3, hw - .3, 10, 4.34)], true), sbs ? paint(0xf0652a) : p));
    for (const z of [-.86, .86]) { body.add(mesh(B(.06, .15, .34), head, hl + .02, .82, z), mesh(B(.06, .42, .14), tail, -hl - .02, 1.05, z * 1.12)); const a = mesh(B(.5, .05, .05), black, hl + .2, 2.55, z * 1.28), mm = mesh(B(.08, .42, .22), black, hl + .42, 2.35, z * 1.3); body.add(a, mm); }
  } else {
    const suv = kind === 'suv', van = kind === 'van', sp = kind === 'super', hl = L / 2, hw = W / 2, bh = sp ? .72 : suv ? .98 : .86, p = paint(color);
    const nose = sp ? .3 : .13; const top = u => bh - (u > .3 ? (u - .3) ** 1.5 * nose * 1.7 : 0) - (u < -.55 ? (-.55 - u) * .08 : 0);
    body.add(mesh(loft([ring(hl - .12, hw - .1, 6, .2), ring(hl - .02, hw - .02, 6, .32), ring(hl, hw, 6, u => top(u) * .62), ring(hl - .03, hw - .015, 6, u => top(u) * .86), ring(hl - .12, hw - .09, 5.5, u => top(u) * .97), ring(hl - .32, hw - .24, 5, u => top(u) * 1.0)], true), p));
    const ch = sp ? .42 : suv ? .66 : van ? .95 : .56, x0 = sp ? -.25 : van ? -.35 : -.28, tx = kind === 'taxi', yel = tx && color === 0xf2cf12, a = sp ? 1.25 : van ? 1.75 : tx ? 1.68 : 1.45, b = sp ? .62 : van ? 1.45 : yel ? .58 : tx ? .74 : .82;
    const y0 = bh - .06, y1 = bh + ch; body.add(mesh(loft([ring(a, hw - .13, 4.6, y0, x0), ring((a + b) / 2 + .05, hw - .2, 4.4, (y0 + y1) / 2 + .04, x0 - .02), ring(b, hw - .33, 4, y1 - .03, x0 - .07)]), glass));
    body.add(mesh(loft([ring(b + .02, hw - .32, 4, y1 - .05, x0 - .07), ring(b - .03, hw - .37, 4, y1 + .015, x0 - .07), ring(b - .3, hw - .6, 3.6, y1 + .035, x0 - .07)], true), kind === 'super' ? black : p));
    for (const s of [1, -1]) { const pl = mesh(B(.07, ch + .02, .05), black, x0 + .02, (y0 + y1) / 2, s * (hw - .215)); pl.rotation.x = -s * .33; body.add(pl); body.add(mesh(B(.2, .12, .16), p, x0 + a - .42, bh + .06, s * (hw + .03))); body.add(mesh(B(.2, .025, .02), chrome, .15, bh * .8, s * (hw - .012)), mesh(B(.2, .025, .02), chrome, -.8, bh * .8, s * (hw - .012))); }
    for (const z of [-.6, .6]) { const h = mesh(B(.16, sp ? .06 : .1, .36), head, hl - .13, top(.97) * .78, z); h.rotation.y = z > 0 ? .3 : -.3; const t = mesh(B(.12, .1, .42), tail, -hl + .07, bh * .76, z); body.add(h, t); }
    body.add(mesh(B(.06, .16, 1.1), black, hl - .02, .42, 0), mesh(B(.03, .11, .5), new THREE.MeshStandardMaterial({ color: 0xf2f2f2 }), -hl - .005, .5, 0));
    if (tx) { const T = taxiTex(yel); for (const s of [1, -1]) { const q = mesh(new THREE.PlaneGeometry(1.7, .336), T.logo, -.1, .58, s * (hw + .008)); if (s < 0) q.rotation.y = Math.PI; body.add(q); } for (const [x, r] of [[hl + .015, 1], [-hl - .03, -1]]) { const q = mesh(new THREE.PlaneGeometry(.52, .11), T.plate, x, .5, 0); q.rotation.y = r * Math.PI / 2; body.add(q); }
      body.add(mesh(B(.05, yel ? .1 : .22, yel ? 1.35 : .8), black, hl - .012, yel ? .34 : .5, 0)); if (!yel) for (let i = 0; i < 4; i++) body.add(mesh(B(.03, .015, .74), chrome, hl + .012, .43 + i * .045, 0)); for (const s of [1, -1]) for (const x of [-.32]) { const pl = mesh(B(.05, ch - .04, .04), p, x, (y0 + y1) / 2, s * (hw - .2)); pl.rotation.x = -s * .33; body.add(pl); } }
    if (kind === 'taxi') { const t = textTex((c, w, h) => { c.fillStyle = '#063'; c.fillStyle = '#0b2a12'; c.fillRect(0, 0, w, h); c.fillStyle = yel ? '#5dff7a' : '#ff5a4a'; c.font = `800 ${h * .7}px "Barlow Condensed", Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('TAXI', w / 2, h * .54); }, 256, 80), m = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(2, 2, 2) }); body.add(mesh(B(.22, .2, .78), black, x0, y1 + .12, 0)); for (const s of [1, -1]) { const q = mesh(new THREE.PlaneGeometry(.74, .17), m, x0 + s * .115, y1 + .12, 0); q.rotation.y = s * Math.PI / 2; body.add(q); } }
    if (sp) { body.add(mesh(B(.3, .04, 1.6), black, -hl + .2, bh + .2, 0), mesh(B(.1, .2, .05), black, -hl + .25, bh + .08, .5), mesh(B(.1, .2, .05), black, -hl + .25, bh + .08, -.5)); }
  }
  const sc = kind === 'bus' ? 1.45 : 1; for (const x of kind === 'bus' ? [3.5, -2.5, -3.85] : [wb, -wb]) for (const s of [1, -1]) { const w = new THREE.Group(); for (const [q, m] of wheelG) w.add(mesh(q, m)); w.scale.setScalar(sc); w.position.set(x, .33 * sc, s * (W / 2 - .1)); const arch = mesh(new THREE.CylinderGeometry(.41 * sc, .41 * sc, .06, 26).rotateX(Math.PI / 2), black, x, .35 * sc, s * (W / 2 - .022)); body.add(arch); w.userData.front = x > 0; g.add(w); wheels.push(w); }
  g.traverse(o => { if (o.isMesh && !o.material.isMeshBasicMaterial) o.castShadow = o.receiveShadow = true; });
  const bm = mesh(new THREE.PlaneGeometry(9, 4.6).rotateX(-Math.PI / 2), beamM, L / 2 + 4.4, .03, 0); g.add(bm, blob(L * 1.25, W * 1.6));
  return { g, body, wheels, L, W, kind, speed: 0, steer: 0, yaw: 0, color };
}
export function spinWheels(c, dt) { for (const w of c.wheels) { w.rotation.order = 'YXZ'; w.rotation.z -= c.speed * dt / .33; if (w.userData.front) w.rotation.y = c.steer * .5; } }

/* ambient traffic on looped polylines */
export class Path {
  constructor(pts, loop) { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])), loop, 'catmullrom', .02); this.len = c.getLength(); this.n = Math.ceil(this.len * 1.5); c.arcLengthDivisions = this.n; c.updateArcLengths(); this.p = c.getSpacedPoints(this.n); this.loop = loop; }
  at(d, out) { d = ((d % this.len) + this.len) % this.len; const f = d / this.len * this.n, i = Math.floor(f); return out.lerpVectors(this.p[i], this.p[Math.min(this.n, i + 1)], f - i); }
}
const corner = (x0, z0, x1, z1, cx, cz) => { const o = []; for (let i = 0; i <= 5; i++) { const t = i / 5, u = 1 - t; o.push([u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * z0 + 2 * u * t * cz + t * t * z1]); } return o; };
const ox = (x0, x1, o) => { const p = []; for (let x = x0; x <= x1; x += 12) p.push([x, OZ(x) + o]); return p; }, sx = (x0, x1, o) => { const p = []; for (let x = x0; x >= x1; x -= 16) p.push([x, SZ(x) + o]); return p; };
/* one-way, as in real life: east along Orchard Road, then south down Killiney, west along Somerset Road, south down Grange */
export const paths = [
  new Path(ox(-380, 380, -3.4)), new Path(ox(-380, 380, .15)),
  new Path([...ox(-380, 180, 3.7), ...corner(186, OZ(186) + 3.7, 200.6, 10, 200.4, OZ(196) + 3.7), [198.6, 25], [193.6, 42.4], [189, 60], ...corner(186.5, 68, 172, SZ(172) - .5, 184, SZ(184) - .5), ...sx(156, -206, -.5), ...corner(-226, SZ(-226) - .5, -246, 141, -241, SZ(-241) - .5), [-269, 191], [-292, 244]])
];
