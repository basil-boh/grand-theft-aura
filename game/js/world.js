// The Somerset block: roads, malls, wet ground, trees, street furniture, light-up.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const boxes = [];      // solid AABBs {x0,x1,z0,z1,h}
export const posts = [];      // solid circles {x,z,r}
export const lampSpots = [];  // positions for the pooled street lights
export const uniforms = { uTime: { value: 0 }, uMir: { value: null }, uMirM: { value: new THREE.Matrix4() } };
export const grounds = [];    // hidden while the mirror renders

const T = new THREE.TextureLoader();
export const rnd = (s => () => ((s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296)(77);
const tex = (n, srgb) => { const t = T.load(`assets/${n}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };

/* ---------- materials ---------- */
const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.5+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.2;}
`;
function wet(name, { scale = 3, tint = 0xffffff, puddle = 1, rough = 1, slabs = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex(name + '_d', true), normalMap: tex(name + '_n'), roughnessMap: tex(name + '_r'), color: tint, roughness: rough, envMapIntensity: .55 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec4 vMir;uniform mat4 uMirM;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;vMir=uMirM*vec4(vW,1.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW;varying vec4 vMir;uniform sampler2D uMir;uniform float uTime;${NOISE}
float gPud;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
gPud=${slabs === 3 ? '.42+.14*fbm(vW.xz*.3)' : `smoothstep(.47,.63,fbm(vW.xz*.16))*${puddle.toFixed(2)}`};
diffuseColor.rgb*=mix(.72,.36,gPud)*(.8+.4*fbm(vW.xz*.05+9.));
${slabs === 3 ? `{ vec2 q=vW.xz/vec2(1.2,.6);q.x+=.5*mod(floor(q.y),2.);vec2 f=fract(q),fw=fwidth(vW.xz/vec2(1.2,.6))+.006;float j=smoothstep(0.,fw.x,f.x)*smoothstep(0.,fw.y,f.y);float l=dot(diffuseColor.rgb,vec3(.33));vec3 a=mix(vec3(.40,.37,.35),vec3(.34,.39,.43),step(45.2,vW.x));diffuseColor.rgb=a*(.8+.3*h21(floor(q)))*(.75+l)*mix(.5,1.,j);}` : slabs ? `{ vec2 sz=${slabs === 2 ? 'vec2(.45,1.8)' : 'vec2(1.5,.75)'};vec2 sp=vW.xz/sz;sp${slabs === 2 ? '.y+=.5*mod(floor(sp.x),2.)' : '.x+=.5*mod(floor(sp.y),2.)'};vec2 si=floor(sp),sf=fract(sp),fw=fwidth(vW.xz/sz)+.004;float tone=h21(si);
 vec2 jn=smoothstep(vec2(0.),fw+.012,sf)*smoothstep(vec2(0.),fw+.012,1.-sf);
 vec3 lum=vec3(dot(diffuseColor.rgb,vec3(.33)));
 ${slabs === 2 ? 'vec3 sc=mix(vec3(.62,.50,.38),vec3(.34,.26,.20),step(.62,tone))*(.85+.3*h21(si+3.));' : `vec2 bp=vec2(vW.x+vW.z*.32,vW.z-vW.x*.12);float band=max(step(.90,fract(bp.x/9.)),step(.86,fract(bp.y/6.)));float dk=step(.80,h21(floor(vec2(bp.x/3.,bp.y/2.))));
 vec3 sc=mix(vec3(.46,.48,.55),vec3(.24,.25,.30),dk);sc=mix(sc,vec3(.86,.87,.92),band)*(.86+.28*tone);`}
 diffuseColor.rgb=mix(sc*.55,sc*(lum*1.6+.35),jn.x*jn.y)*mix(1.,.6,gPud);}` : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor*.75,.06,gPud);')
      .replace('#include <normal_fragment_maps>', 'vec3 flatN=normal;\n#include <normal_fragment_maps>\nvec3 bumpN=normal;normal=normalize(mix(normal,flatN,gPud*.93));')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ // warm pools of light under every street lamp, on the same 24 m grid the lamps stand on
 float lx=abs(mod(vW.x+12.,24.)-12.);float a=0.;
 float r0=length(vec2(lx,vW.z+8.));a+=1./(1.+r0*r0*.045);
 r0=length(vec2(lx,vW.z-8.));a+=1./(1.+r0*r0*.045);
 r0=length(vec2(lx,vW.z-70.));a+=1./(1.+r0*r0*.05);
 r0=length(vec2(lx,vW.z-80.));a+=1./(1.+r0*r0*.05);
 totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.82,.62)*a*1.45;
 for(int i=0;i<3;i++){vec2 c=i==0?vec2(9.,107.):i==1?vec2(31.,111.):vec2(53.,107.);r0=length(vW.xz-c);totalEmissiveRadiance+=diffuseColor.rgb*vec3(.86,.93,1.)*1.7/(1.+r0*r0*.02);}
${slabs === 3 ? 'totalEmissiveRadiance+=diffuseColor.rgb*.75;' : ''}
 // spill from shopfronts
 float sp=exp(-max(0.,21.-abs(vW.z))*.28)*step(abs(vW.z),21.5);
 totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.86,.72)*sp*1.5;}`)
      .replace('#include <opaque_fragment>', `
{ vec3 vd=normalize(cameraPosition-vW);float fr=pow(1.-clamp(vd.y,0.,1.),3.);
 vec2 mu=vMir.xy/vMir.w+(bumpN.xy-flatN.xy)*mix(.10,.012,gPud);
 float rip=sin(vW.x*9.+uTime*1.7)*sin(vW.z*8.-uTime*1.3)*.0012*gPud;mu+=rip;
 float lod=mix(4.2,.4,gPud);
 vec3 mc=textureLod(uMir,mu,lod).rgb*.5+textureLod(uMir,mu+vec2(0.,.012),lod+.8).rgb*.3+textureLod(uMir,mu-vec2(0.,.02),lod+1.2).rgb*.2;
 float k=mix(.13,.62,gPud)*(.22+.78*fr);
 outgoingLight=mix(outgoingLight,min(mc,vec3(6.)),k);}
#include <opaque_fragment>`);
  };
  m.userData.scale = scale; return m;
}
function facade(o) {
  const u = { uCell: { value: new THREE.Vector2(...(o.cell || [4, 3.8])) }, uFrame: { value: new THREE.Vector4(...(o.frame || [.08, .5, .1, 0])) }, uLit: { value: o.lit ?? .6 }, uGlow: { value: o.glow ?? 1 }, uDepth: { value: o.depth ?? 5 }, uFC: { value: new THREE.Color(o.color ?? 0x888888) }, uStyle: { value: o.style ?? 0 } };
  const m = new THREE.MeshStandardMaterial({ roughness: .5, envMapIntensity: 1.1 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vWN;varying vec2 vM;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;vWN=normal;vM=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW;varying vec3 vWN;varying vec2 vM;uniform vec2 uCell;uniform vec4 uFrame;uniform float uLit,uGlow,uDepth;uniform vec3 uFC;uniform int uStyle;${NOISE}
float gGl;vec3 gRoom;
vec3 pal(float t){return .55+.45*cos(6.283*(t+vec3(0.,.33,.67)));}
vec3 rail(vec2 p,vec2 rid,float r,float r2){ // clothes rails, folded shelves, wall-washed plaster
 vec3 c=mix(vec3(.72,.68,.62),vec3(.55,.42,.30),step(.42,r2))*(.45+.55*smoothstep(3.6,.6,abs(p.y-2.4)*1.6));
 float gx=p.x/.115,gi=floor(gx),grp=floor(gi/7.),len=.62+.3*h21(vec2(grp,rid.x+4.)),row=step(.2,h21(vec2(grp,rid.x+1.3))),gf=fract(gx);
 vec3 cl=mix(mix(vec3(.07),vec3(.6,.57,.5),h21(vec2(grp,6.))),pal(h21(vec2(grp,rid.x+9.))),step(.55,h21(vec2(grp,2.)))*.5)*(.5+.5*h21(vec2(gi,3.)))*(.6+.4*sin(gf*3.14));
 c=mix(c,cl,step(1.78-len,p.y)*step(p.y,1.78)*row);c=mix(c,vec3(.07),step(1.80,p.y)*step(p.y,1.835));
 float s2=step(2.15,p.y)*step(p.y,2.5)*step(.25,fract(p.x/.42));c=mix(c,mix(vec3(.7),pal(h21(vec2(floor(p.x/.42),rid.x))),.3)*.6,s2);
 return c+step(2.95,p.y)*step(p.y,3.5)*step(.3,fract(p.x/6.+.5))*step(fract(p.x/6.+.5),.7)*mix(vec3(.9),pal(r),.5)*.7;}
void room(){
 vec2 g=vM/uCell,id=floor(g),f=fract(g),aa=fwidth(g)+1e-5;
 vec2 lo=uFrame.xy/uCell,hi=1.-uFrame.xz/uCell;
 vec2 e=smoothstep(lo-aa,lo+aa,f)*(1.-smoothstep(hi-aa,hi+aa,f));gGl=e.x*e.y;
 float far=clamp(max(aa.x,aa.y)*1.6-.25,0.,1.);gGl=mix(gGl,(hi.x-lo.x)*(hi.y-lo.y),far);
 float bays=uStyle==2?1.:uStyle==3?1.:3.;vec2 rc=vec2(uCell.x*bays,uCell.y),rg=vM/rc,rid=floor(rg),rf=fract(rg);
 float r=h21(rid+17.),r2=h21(vec2(rid.x*7.31+dot(vWN.xz,vec2(13.7,29.3)),rid.y*3.7+5.71));bool fash=uStyle==2&&r2<.7;
 vec3 V=normalize(vW-cameraPosition),N=normalize(vWN),T=vec3(N.z,0.,-N.x);
 vec3 d=vec3(dot(V,T),V.y,max(.02,-dot(V,N)));d+=step(abs(d),vec3(1e-4))*1e-3;
 vec3 rs=vec3(rc,uDepth*(.7+.6*r2)),p=vec3(rf*rc,0.);
 vec3 t3=(step(0.,d)*rs-p)/d;float t=min(t3.x,min(t3.y,t3.z));vec3 h=p+d*t;
 vec3 warm=mix(vec3(1.,.78,.52),vec3(.86,.94,1.),step(.55,r2));vec3 wall=mix(vec3(.50,.46,.42),pal(r*3.),uStyle==2?.16:.05);
 vec3 c;
 if(t==t3.y){ if(d.y>0.){vec2 q=fract(h.xz/vec2(1.4,1.8));float l=step(.36,q.x)*step(q.x,.64)*step(.2,q.y)*step(q.y,.8);c=vec3(.26)+l*2.6;}
   else c=vec3(.24,.2,.17)*(1.+.3*step(.5,fract(h.x))); }
 else if(t==t3.z){ c=wall*.85;
   if(fash)c=rail(h.xy,rid,r,r2);
   else if(uStyle==2){vec2 q=h.xy/vec2(.26,.52);vec2 qi=floor(q),qf=fract(q);float it=h21(vec2(floor(qi.x/3.),qi.y)+id*7.),ht=.4+.5*h21(qi+id*2.);vec3 good=mix(vec3(.5,.46,.42),pal(it),.34)*(.3+.6*h21(qi*3.+id));c=mix(vec3(.20,.15,.11)*(.4+.6*qf.y),good,step(.1,qf.x)*step(.08,qf.y)*step(qf.y,ht)*step(.18,it));c*=.8+.5*qf.y;c*=1.-.55*step(2.7,h.y);if(h.y>2.75){float br=.35+.25*step(.3,fract(h.x*.33))*step(3.,h.y)*step(h.y,3.5);c=mix(vec3(.5),pal(r),.6)*br*1.5;}}
   else {float pic=step(.25,fract(h.x*.45+r))*step(fract(h.x*.45+r),.7)*step(1.2,h.y)*step(h.y,2.3);c=mix(c,pal(r2*5.)*.6,pic*step(.4,r));} }
 else {vec2 sq=vec2(h.z*4.6,h.y*1.9);float sh=step(.08,fract(sq.y))*step(fract(sq.y),.4+.5*h21(floor(sq)+id))*step(.1,fract(sq.x))*step(h.y,2.6);float it=h21(floor(vec2(h.z*1.3,h.y*1.55))+id);if(fash)c=rail(h.zy,rid+3.,r,r2)*.8;else c=uStyle==2?mix(vec3(.13,.10,.08),mix(vec3(.5,.47,.44),pal(it),.25)*(.2+.4*h21(floor(vec2(h.z*4.6,h.y*1.55))+id)),sh):wall*.55;}
 c*=.62+.38*smoothstep(0.,1.3,h.y);
 // people-height clutter
 float cz=uDepth*.45,tt=cz/d.z;vec3 q=p+d*tt;if(tt<t&&q.y<1.05+.5*h21(vec2(floor(q.x/.9),r*9.))&&h21(vec2(floor(q.x/.9),r))>.45)c=mix(vec3(.3,.27,.24),pal(h21(vec2(floor(q.x/.9),r2))),.22)*(.25+.4*q.y);
 c*=warm*exp(-h.z*.07);
 float on=step(r,uLit);gRoom=c*mix(.035,1.,on)*uGlow;
 if(uStyle==3){float cu=step(f.x,.28+r2*.5);gRoom=mix(gRoom,warm*vec3(.8,.62,.5)*.55*on*uGlow,cu*.85);}
 gRoom=mix(gRoom,warm*.42*uGlow*uLit*mix(.6,1.3,r),far);
}`)
      .replace('#include <map_fragment>', `room();
 vec2 gid=floor(vM/uCell);vec3 fc=uFC*(.82+.3*fbm(vM*.35));
 if(uStyle==1){fc=mix(uFC,pal(h21(gid)*.8)*.8,step(.55,h21(gid+9.))*.8);}
 diffuseColor.rgb=mix(fc,vec3(.30,.36,.44),gGl);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(.72,.07,gGl);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=.72*gGl;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance+=gRoom*gGl;
if(uStyle==1)totalEmissiveRadiance+=fc*(1.-gGl)*.34*step(.7,h21(gid+4.));`);
  };
  return m;
}
const std = (c, r = .7, m = 0, e) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...e });
const glow = (c, k = 3) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });

/* ---------- static batching ---------- */
const batch = new Map();
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), EU = new THREE.Euler(), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export function put(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  M4.compose(V3(x, y, z), Q.setFromEuler(EU.set(rx, ry, rz)), V3(s, s, s)); g.applyMatrix4(M4);
  if (!batch.has(mat)) batch.set(mat, []); batch.get(mat).push(g);
}
const box = (x, y, z, w, h, d, mat, ry = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, n = g.attributes.normal, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) { const a = Math.abs(n.getX(i)) > .5, b = Math.abs(n.getY(i)) > .5; uv.setXY(i, (a ? p.getZ(i) : p.getX(i)) / 3, (b ? p.getZ(i) : p.getY(i)) / 3); }
  put(g, mat, x, y, z, 0, ry, 0);
};
const cyl = (x, y, z, r0, r1, h, mat, seg = 12) => put(new THREE.CylinderGeometry(r0, r1, h, seg), mat, x, y, z);
function flush(scene) {
  for (const [mat, gs] of batch) {
    const m = new THREE.Mesh(mergeGeometries(gs), mat); m.castShadow = !mat.isMeshBasicMaterial && !mat.userData.scale; m.receiveShadow = true; m.matrixAutoUpdate = false;
    if (mat.userData.scale) grounds.push(m);
    scene.add(m);
  } batch.clear();
}
/* ground slab with world-metre UVs */
function slab(x0, x1, z0, z1, y, mat, kerb) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  const p = g.attributes.position, uv = g.attributes.uv, s = mat.userData.scale || 3; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / s, p.getZ(i) / s);
  put(g, mat);
  if (kerb) for (const [a, b, c, d] of [[x0, x1, z0, z0], [x0, x1, z1, z1], [x0, x0, z0, z1], [x1, x1, z0, z1]]) box((a + b) / 2, y / 2, (c + d) / 2, Math.max(.24, b - a), y + .01, Math.max(.24, d - c), kerb);
}
/* facade quads: u runs along the wall tangent in metres */
function walls(x0, x1, z0, z1, y0, y1, mat, faces = 'nsew') {
  const quad = (a, b, n) => {
    const t = [n[2], 0, -n[0]], g = new THREE.BufferGeometry(), P = [], U = [], N = [];
    for (const [q, y] of [[a, y0], [b, y0], [b, y1], [a, y0], [b, y1], [a, y1]]) { P.push(q[0], y, q[1]); U.push(q[0] * t[0] + q[1] * t[2], y - y0); N.push(...n); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); put(g, mat);
  };
  if (faces.includes('s')) quad([x0, z1], [x1, z1], [0, 0, 1]);
  if (faces.includes('n')) quad([x1, z0], [x0, z0], [0, 0, -1]);
  if (faces.includes('e')) quad([x1, z1], [x1, z0], [1, 0, 0]);
  if (faces.includes('w')) quad([x0, z0], [x0, z1], [-1, 0, 0]);
}

/* ---------- signs ---------- */
export function textTex(draw, w = 1024, h = 256) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function fit(g, s, w, h, fam = 'Anton, Impact, sans-serif', max = 1) { let z = h * .74 * max; do { g.font = `${z}px ${fam}`; z *= .94; } while (g.measureText(s).width > w * .9); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, w / 2, h * .53); }
let SC;
export function sign(s, x, y, z, w, h, ry, bg, fg, k = 1.7, fam) {
  const t = textTex((g, W, H) => { if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W, H); } g.fillStyle = fg; fit(g, s, W, H, fam); }, 1024, Math.max(64, Math.round(1024 * h / w)));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(k, k, k), transparent: !bg, alphaTest: bg ? 0 : .1 }));
  m.position.set(x, y, z); m.rotation.y = ry; m.matrixAutoUpdate = false; m.updateMatrix(); SC.add(m);
  if (bg) box(x - Math.sin(ry) * .12, y, z - Math.cos(ry) * .12, w + .12, h + .12, .2, DK, ry); return m;
}
const DK = std(0x17181b, .45, .5), STEEL = std(0x6f757c, .38, .8), WHITE = std(0xdcdcd6, .55), WARM = glow(0xffd29a, 2.6), COOL = glow(0xe6f0ff, 2.2);
export const mats = { DK, STEEL, WHITE, WARM, COOL };

/* ---------- trees ---------- */
function leafTex() {
  const t = textTex((g, W, H) => {
    g.clearRect(0, 0, W, H); for (let i = 0; i < 210; i++) {
      const a = rnd() * 6.28, r = Math.sqrt(rnd()) * W * .42, x = W / 2 + Math.cos(a) * r, y = H / 2 + Math.sin(a) * r, L = 20 + rnd() * 22;
      g.save(); g.translate(x, y); g.rotate(rnd() * 6.28); g.fillStyle = `hsl(${88 + rnd() * 34},${34 + rnd() * 22}%,${17 + rnd() * 20}%)`;
      g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(0, -L * .55, L, 0); g.quadraticCurveTo(0, L * .55, -L, 0); g.fill(); g.strokeStyle = 'rgba(210,230,150,.25)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.stroke(); g.restore();
    }
  }, 512, 512); return t;
}
function trees(scene, list) {
  const tr = [], lf = [];
  const limb = (a, b, r0, r1) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), 8, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.clone().normalize())); g.translate(...a.clone().add(b).multiplyScalar(.5).toArray()); tr.push(g); };
  const fork = V3(.1, 4.2, 0); limb(V3(0, 0, 0), fork, .38, .27); const tips = [];
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + rnd() * .4, b = V3(Math.cos(a) * (1.9 + rnd()), 6.4 + rnd() * 1.2, Math.sin(a) * (1.9 + rnd())); limb(fork, b, .17, .1); for (let j = 0; j < 2; j++) { const c = V3(b.x * (1.6 + rnd() * .5) + rnd() - .5, b.y + .8 + rnd() * 1.6, b.z * (1.6 + rnd() * .5) + rnd() - .5); limb(b, c, .09, .04); tips.push(c); } tips.push(b.clone().add(V3(0, 1.4, 0))); }
  tips.push(V3(0, 9, 0), V3(1, 8.6, -1), V3(-1, 8.8, 1)); const cen = V3(0, 6.6, 0);
  for (let i = 0; i < 16; i++) { const a = i * 2.4, r = Math.sqrt(i / 16) * 3.6; tips.push(V3(Math.cos(a) * r, 9.6 - r * r * .13 + rnd() * .7, Math.sin(a) * r)); }
  for (const t of tips) for (let i = 0; i < 12; i++) {
    const s = 1.3 + rnd() * .9, g = new THREE.PlaneGeometry(s, s), p = t.clone().add(V3(rnd() - .5, (rnd() - .5) * .75, rnd() - .5).multiplyScalar(2.7));
    g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 3, rnd() * 6, rnd() * 3))); g.translate(p.x, p.y, p.z);
    const n = p.clone().sub(cen).normalize(), N = g.attributes.normal; for (let k = 0; k < 4; k++) N.setXYZ(k, n.x, n.y + .25, n.z); lf.push(g);
  }
  const bark = new THREE.MeshStandardMaterial({ map: tex('bark_d', true), normalMap: tex('bark_n'), roughness: .95 });
  const leaf = new THREE.MeshStandardMaterial({ map: leafTex(), alphaTest: .45, side: THREE.DoubleSide, roughness: .7, color: 0x8f9c78 });
  leaf.onBeforeCompile = s => { s.uniforms.uTime = uniforms.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat w=uTime*1.1+instanceMatrix[3].x*.4;transformed.x+=sin(w+position.y+position.z)*.07;transformed.z+=cos(w*.8+position.x)*.06;\n#endif'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(.20,.13,.07);'); };
  for (const [gs, mt, sh] of [[tr, bark, true], [lf, leaf, true]]) {
    const im = new THREE.InstancedMesh(mergeGeometries(gs), mt, list.length); im.castShadow = sh; im.receiveShadow = true;
    list.forEach(([x, z, s = 1], i) => im.setMatrixAt(i, M4.compose(V3(x, .1, z), Q.setFromEuler(EU.set(0, i * 2.4, 0)), V3(s, s * (.95 + (i % 5) * .04), s)))); im.computeBoundingSphere(); scene.add(im);
  }
  for (const [x, z] of list) posts.push({ x, z, r: .45 });
}

/* ---------- sky ---------- */
function sky(scene) {
  const t = T.load('assets/sky.jpg'); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: t } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D t;varying vec3 d;void main(){vec3 n=normalize(d);float v=acos(clamp(n.y,-1.,1.))/3.14159;v=min(v,.468);
      float u=atan(n.z,n.x)/6.28318-.13;vec3 c=textureGrad(t,vec2(u,1.-v*2048./1100.),vec2(.0003,0.),vec2(0.,.0003)).rgb;
      c=pow(c,vec3(1.5))*vec3(.40,.44,.80)*.62;c=mix(c,vec3(.07,.06,.13),smoothstep(.02,-.06,n.y));gl_FragColor=vec4(c,1.);}` }));
  m.renderOrder = -1; m.frustumCulled = false; scene.add(m); return m;
}

/* ---------- LED screens ---------- */
const screens = [];
function led(x, y, z, w, h, ry, slides) {
  const tx = slides.map(([a, b, c1, c2]) => textTex((g, W, H) => {
    const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.globalAlpha = .16; g.fillStyle = '#fff'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(W * rnd(), H * rnd(), H * .1 + rnd() * H * .3, 0, 7); g.fill(); } g.globalAlpha = 1;
    g.fillStyle = '#fff'; g.save(); g.translate(0, -H * .1); fit(g, a, W, H, undefined, .8); g.restore(); g.save(); g.translate(0, H * .3); fit(g, b, W, H, '"Barlow Condensed", Arial, sans-serif', .24); g.restore();
  }, 1024, Math.round(1024 * h / w)));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx[0], color: new THREE.Color(1.5, 1.5, 1.5) })); m.position.set(x, y, z); m.rotation.y = ry; SC.add(m);
  box(x - Math.sin(ry) * .2, y, z - Math.cos(ry) * .2, w + .5, h + .5, .3, DK, ry); screens.push({ m, tx, o: rnd() * 5 });
}

/* ---------- multi-colour lettering ---------- */
export const RAIN = ['#ff3b30', '#ff8a00', '#ffd400', '#3ecf4a', '#18b5ff', '#5b6cff', '#d64bd6'];
export function letters(parts, x, y, z, w, h, ry, { bg, k = 1.9 } = {}) { // parts: [text, colour | 'rainbow', relative size]
  const t = textTex((g, W, H) => { if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W, H); } const F = q => `700 ${q}px Quicksand, "Varela Round", Arial`; let z = H * .8; const L = []; for (const [s, c, r = 1] of parts) [...s].forEach((ch, i) => L.push([ch, c === 'rainbow' ? RAIN[i % 7] : c, r])); const wid = () => L.reduce((a, l) => { g.font = F(z * l[2]); return a + g.measureText(l[0]).width; }, 0); while (wid() > W * .93) z *= .95; let px = (W - wid()) / 2; g.textBaseline = 'alphabetic'; for (const [ch, c, r] of L) { g.font = F(z * r); g.fillStyle = c; g.fillText(ch, px, H * .5 + z * .3); px += g.measureText(ch).width; } }, 1024, Math.max(64, Math.round(1024 * h / w)));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(k, k, k), transparent: !bg, alphaTest: bg ? 0 : .08 })); m.position.set(x, y, z); m.rotation.y = ry; SC.add(m); if (bg) box(x - Math.sin(ry) * .07, y, z - Math.cos(ry) * .07, w + .06, h + .06, .1, DK, ry); return m;
}
export const TUBE = { x: 32, y: 8.25, hw: 2.15, z: 20.4 };
const WAVE = `float wv(vec2 p,float t){float a=0.;for(int i=0;i<4;i++){float f=float(i);a+=smoothstep(.10,0.,abs(fract(p.x*.42+sin(p.y*(.35+f*.13)+t*(.3+f*.1)+f*2.)*.22+f*.27)-.5))*(.5+.2*f);}return a;}
vec3 waveC(vec2 p,float t){float g=.5+.5*sin(p.y*.22+t*.25+sin(p.x*1.3+t*.2));return mix(vec3(.10,.22,1.05),vec3(.22,.62,1.5),g)+vec3(.35,.45,.6)*wv(p,t)*.5;}`;
/* orchardgetaway: twin black malls, the glass tube across Orchard Road, and the fairy-lit linkway */
function gateway(scene, { DK, STEEL, slabM, wood, gl, solid, glow }) {
  const WL = glow(0xf2f6ff, 3.2), WHT = std(0xe6e9f2, .35, .1), BLACK = std(0x0c0d10, .3, .4), P = Math.PI;
  for (const s of [1, -1]) { // both frontages
    const f = s * 20.85, ry = s > 0 ? P : 0, o = d => f - s * d;
    letters([['orchard', '#ffffff'], ['getaway', 'rainbow']], 33, 6.95, o(3.05), 13, 1.7, ry, { k: 2.3 });
    letters([['orchard', '#ffffff'], ['getaway', 'rainbow']], 32, 4.0, o(.08), 8.4, 1.05, ry, { k: 2.2 });
    for (const x of [26.6, 37.4]) { const t = textTex((g, W, H) => { g.fillStyle = '#d8231f'; g.fillRect(0, 0, W, H * .74); g.fillStyle = '#0c7a4d'; g.fillRect(0, H * .74, W, H * .26); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(W * .24, H * .1, W * .52, H * .46, W * .12); g.fill(); g.fillStyle = '#d8231f'; g.fillRect(W * .31, H * .19, W * .38, H * .17); for (const q of [.36, .64]) { g.beginPath(); g.arc(W * q, H * .47, W * .04, 0, 7); g.fill(); } g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.moveTo(W * .34, H * .57); g.lineTo(W * .24, H * .68); g.moveTo(W * .66, H * .57); g.lineTo(W * .76, H * .68); g.stroke(); g.fillStyle = '#fff'; g.font = `800 ${H * .2}px Arial`; g.textAlign = 'center'; g.fillText('MRT', W / 2, H * .94); }, 256, 320); const m = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.3), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.4, 1.4, 1.4) })); m.position.set(x, 4.0, o(.1)); m.rotation.y = ry; scene.add(m); }
    for (let i = 0; i < 6; i++) box(24 + i * 3.6, 5.4, o(1.7), 3.9, .05, .07, WL, (i % 2 ? .5 : -.5)); box(33, 5.72, o(3.2), 24, .07, .07, WL); box(33, 6.05, o(3.1), 24, .5, .12, BLACK);
    // back-lit fashion posters
    for (const [x, seed] of [[24.6, 1], [41, 5]]) { const t = textTex((g, W, H) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#f6d58c'); gr.addColorStop(1, '#c98a3c'); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.fillStyle = '#5a3a18'; g.font = `600 ${H * .075}px "Barlow Condensed", Arial`; g.textAlign = 'center'; g.fillText(seed > 2 ? 'NEW SEASON  ·  SAME BTO QUEUE' : 'EMPOWERING WALKERS SINCE 1965', W / 2, H * .11); for (let i = 0; i < 6; i++) { const x = W * (.13 + i * .148), h = H * (.5 + ((i * seed) % 3) * .05); g.fillStyle = ['#2a2230', '#3c2b2b', '#1d2633'][i % 3]; g.beginPath(); g.arc(x, H - h, H * .048, 0, 7); g.fill(); g.beginPath(); g.roundRect(x - W * .05, H - h + H * .06, W * .1, H * .27, 14); g.fill(); g.fillRect(x - W * .036, H - h + H * .28, W * .03, H * .5); g.fillRect(x + W * .008, H - h + H * .28, W * .03, H * .5); } }, 768, 512); const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.25, 1.2, 1.1) })); m.position.set(x, 9.4, o(.12)); m.rotation.y = ry; scene.add(m); box(x, 9.4, o(.02), 6.3, 4.3, .12, BLACK); }
  }
  /* the tube */
  const { x: X, y: Y } = TUBE, R = 3.15, C = Y + 2.05, len = 41.8;
  const tg = new THREE.CylinderGeometry(R, R, len, 40, 1, true, 0, P * 2); tg.rotateX(P / 2); const tm = new THREE.Mesh(tg, new THREE.MeshPhysicalMaterial({ color: 0x6f93a0, roughness: .03, metalness: .2, transparent: true, opacity: .17, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 })); tm.position.set(X, C, 0); scene.add(tm);
  const belly = new THREE.CylinderGeometry(R + .02, R + .02, len, 24, 1, true, -P * .29, P * .58); belly.rotateX(P / 2); put(belly, BLACK, X, C, 0);
  const rib = new THREE.TorusGeometry(R - .03, .06, 8, 40); for (let z = -20; z <= 20; z += 2) put(rib, WHT, X, C, z); for (const a of [.35, P - .35]) box(X + Math.cos(a) * R * .985, C + Math.sin(a) * R * .985, 0, .06, .06, len, WHT);
  const col = (x0, z0, x1, z1) => { const a = V3(x0, Y, z0), b = V3(x1, Y + 3.9, z1), d = b.clone().sub(a), g = new THREE.CylinderGeometry(.13, .15, d.length(), 14); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize())); const m = a.add(b).multiplyScalar(.5); put(g, WHT, X + m.x, m.y, m.z); };
  for (let z = -18; z <= 18; z += 4) for (const s of [-1, 1]) { col(s * 2.35, z, s * 1.75, z + 1.5); col(s * 2.35, z + .4, s * 1.75, z - 1.1); } for (const s of [-1, 1]) { box(X + s * 1.75, Y + 3.95, 0, .3, .26, len, WHT); box(X + s * 2.42, Y + .05, 0, .05, .06, len, WL); box(X + s * 2.42, Y + 1.12, 0, .05, .05, len, STEEL); box(X + s * 2.42, Y + .58, 0, .02, 1.05, len, gl); }
  { // colour ticks along the skirting, like the real one
    const cs = [0xff4a4a, 0xffd34a, 0x4ad0ff, 0xffffff]; const ms = cs.map(c => glow(c, 2)); for (let i = 0; i < 80; i++) box(X + 2.36, Y + .06, -20 + i * .5, .05, .05, .34, ms[i % 4]); }
  const sh = (fs) => new THREE.ShaderMaterial({ uniforms: { uTime: uniforms.uTime }, vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: `varying vec3 w;uniform float uTime;${NOISE}${WAVE}${fs}`, side: THREE.DoubleSide });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(3.2, len).rotateX(P / 2), sh('void main(){gl_FragColor=vec4(waveC(w.xz,uTime)*1.05,1.);}')); ceil.position.set(X, Y + 4.05, 0);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(5, len).rotateX(-P / 2), sh(`void main(){vec3 v=normalize(w-cameraPosition),r=reflect(v,vec3(0.,1.,0.));float t=${(4.05).toFixed(2)}/max(r.y,.02);vec3 h=w+r*t;float fr=.14+.72*pow(1.-clamp(-v.y,0.,1.),2.2);
   float in_=smoothstep(1.66,1.55,abs(h.x-32.));vec2 q=fract(w.xz/vec2(1.25,1.25));float j=step(.008,q.x)*step(.008,q.y);float side=smoothstep(.3,.0,abs(fract(h.z/4.)-.5)-.18)*.16;
   vec3 c=vec3(.045,.05,.085)*(.8+.3*vn(w.xz*3.))+waveC(h.xz,uTime)*in_*fr*.8+vec3(.35,.4,.75)*side*(1.-in_)*fr;gl_FragColor=vec4(c*mix(.6,1.,j),1.);}`)); fl.position.set(X, Y, 0); scene.add(ceil, fl);
  for (const z of [-18.6, 18.6]) for (const r of [0, P]) { letters([['the ', '#ffffff', .55], ['toob', 'rainbow', 1.2], ['  viewing gallery', '#ffffff', .5]], X, Y + 3.25, z + (r ? -.09 : .09), 3.2, .5, r, { bg: '#07070a', k: 1.5 }); }
  for (const z of [-20.7, 20.7]) box(X, Y + 1.9, z, 5, 4, .12, glow(0xffe3c0, .8)); for (const z of [-15, -5, 5, 15]) { const p = V3(X, Y + 3.5, z); p.c = 0x86a4ff; lampSpots.push(p); }
  /* linkway between the malls */
  const PAN = std(0x8d8f93, .28, .75); box(16, 7.15, 41, 10, .14, 39.6, PAN); for (let z = 22; z < 61; z += 3) { box(16, 6.95, z, 10, .3, .14, STEEL); for (const x of [13, 19]) cyl(x, 7.05, z + 1.5, .12, .12, .04, WL, 12); } for (const z of [21.1, 60.9]) box(16, 6.4, z, 10, 1.7, .3, BLACK);
  letters([['orchard', '#ffffff'], ['getaway', 'rainbow']], 16, 6.35, 20.9, 7, .95, P, { k: 2 }); letters([['313 ', '#ff4b6b'], ['linkway to Somerset', '#ffffff']], 16, 6.35, 61.1, 7.6, .9, 0, { k: 1.8 });
  for (const [z, p] of [[33, [['orchard', '#ffffff'], ['getaway', 'rainbow']]], [46, [['orchid', '#ffffff'], ['central', '#ff5b45']]]]) for (const r of [0, P]) letters(p, 16, 4.25, z + (r ? -.09 : .09), 3.4, .5, r, { bg: '#08080b', k: 1.5 }); for (const z of [33, 46]) for (const s of [-1.2, 1.2]) cyl(16 + s, 5.7, z, .015, .015, 2.4, STEEL, 6);
  const fb = []; for (let k = 0; k < 10; k++) for (let z = 22; z < 60; z += .24) { const L = .5 + .45 * Math.sin(z * .7 + k) ** 2 + rnd() * .3; for (let y = 0; y < L; y += .15) fb.push([12 + k * .9 + (rnd() - .5) * .12, 6.82 - y, z + (rnd() - .5) * .12]); }
  { const im = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.021, 0), new THREE.MeshBasicMaterial(), fb.length), c = new THREE.Color(); fb.forEach((p, i) => { im.setMatrixAt(i, M4.makeTranslation(...p)); im.setColorAt(i, c.set(rnd() < .1 ? 0x5f86ff : 0xfff0cf).multiplyScalar(2.2 + rnd() * 3.4)); }); im.computeBoundingSphere(); scene.add(im); }
  for (const z of [25, 34, 43, 52]) { const p = V3(16, 6, z); p.c = 0xfff0d8; lampSpots.push(p); }
  // food kiosks against the 313 wall
  const K = [['MISS PHO GOOD', '#39ff6a', 27.5], ['TIM HOTEH', '#ff4a4a', 36], ['DON\'T JUDGE 7-11PM', '#ff9a3d', 47], ['MUJI-CAN', '#ffd7a8', 55]];
  for (const [n, c, z] of K) { for (let i = 0; i < 24; i++) box(11.16, 2.5, z - 2.9 + i * .25, .12, 4.4, .13, wood); box(12, .75, z, 1.1, 1.15, 5.2, BLACK); box(12, 1.36, z, 1.25, .07, 5.4, slabM); box(11.4, 2.5, z, .1, .9, 4.6, glow(0xffdba8, .9)); box(12.2, 3.5, z, 1.7, .1, 5.8, BLACK); box(12.95, 3.42, z, .06, .05, 5.6, glow(c, 2.4)); letters([[n, c]], 13.08, 4.05, z, 4.6, .8, P / 2, { k: 2.6 }); solid(11, 12.7, z - 2.7, z + 2.7, 2); }
  for (const z of [31.6, 41, 51.4]) { for (let i = 0; i < 3; i++) cyl(13.6, .65, z - 1.6 + i * 1.6, .03, .03, 1, STEEL, 10); box(13.6, 1.13, z, .06, .06, 3.3, STEEL); box(13.6, .7, z, .04, .04, 3.3, STEEL); posts.push({ x: 13.6, z, r: .15 }); }
  /* kerbside: street signs, bollards */
  const flat = (draw, w, h, x, y, z, k = 1) => { for (const r of [0, P]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: textTex(draw, 1024, Math.round(1024 * h / w)), roughness: .45, emissive: 0xffffff, emissiveIntensity: .32 * k })); m.material.emissiveMap = m.material.map; m.position.set(x, y, z + (r ? -.045 : .045)); m.rotation.y = r; scene.add(m); } box(x, y, z, w + .06, h + .05, .07, STEEL); };
  const road = n => (g, W, H) => { g.fillStyle = '#0d5b3c'; g.fillRect(0, 0, W, H); g.fillStyle = '#f4f4ee'; fit(g, n, W, H, '"Barlow Condensed", Arial'); };
  const keep = (g, W, H) => { g.fillStyle = '#1440b8'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; for (const x of [.16, .5, .84]) g.fillRect(W * x - 12, H * .1, 24, H * .38); g.textAlign = 'center'; g.font = `700 ${H * .24}px Arial`; g.fillText('↑', W * .33, H * .38); g.fillText('↓', W * .67, H * .38); g.font = `600 ${H * .15}px "Barlow Condensed", Arial`; g.fillText('Keep Left', W / 2, H * .7); g.fillText('While Crossing', W / 2, H * .88); };
  for (const [x, z, n, k] of [[-16.6, 9.9, 'ORCHARD RD', 1], [56.4, 9.9, 'ORCHARD RD', 1], [-23.4, -9.9, 'ORCHARD RD', 1], [-71, 10.2, 'EXETER RD', 0], [81, 10.2, 'KILLINEY RD', 0], [20, 68.6, 'SOMERSET RD', 1], [-70, 68.4, 'SOMERSET RD', 0]]) { cyl(x, 1.75, z, .055, .055, 3.3, STEEL, 12); box(x, .2, z, .34, .1, .34, STEEL); flat(road(n), 1.35, .3, x + .72, 2.55, z); if (k) flat(keep, .78, .92, x + .44, 3.25, z); posts.push({ x, z, r: .12 }); }
  for (let x = -62; x < 78; x += 2.6) for (const z of [9.7, -9.7]) { if (Math.abs(x + 20) < 3 || Math.abs(x - 60) < 3 || Math.abs(((x % 24) + 24) % 24) < .7) continue; cyl(x, .62, z, .085, .085, .95, STEEL, 14); cyl(x, 1.1, z, .09, .085, .03, WHT, 14); }
}

/* ---------- inside orchardgetaway and orchid central ---------- */
export const inMall = (x, z) => x > 21 && x < 76 && z > 21 && z < 61;
function mallInside(scene, { F, solid, wood, slabM, gl, glow, std }) {
  const P = Math.PI, lit = (c, e = .3, r = .5, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: c, emissiveIntensity: e });
  const STONE = lit(0xb9ab98, .22, .6), GREY = lit(0x6f7176, .2, .45), PALE = lit(0xe3dfd6, .3, .5), DARK = lit(0x26272c, .15, .4), TIMB = lit(0x6b2f1c, .28, .55), LINE = glow(0xfff4e2, 3), LUM = glow(0xfff0dc, .95), RAIL = STEEL;
  const pic = (draw, w, h, x, y, z, ry, k = 1.1, px = 768) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTex(draw, px, Math.round(px * h / w)), color: new THREE.Color(k, k, k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };
  const say = (g, s, x, y, z, c, f = 'Anton, Impact') => { g.font = f.replace(/^(\d+ )?/, (_, w) => `${w || ''}${z}px `); g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  /* solids: everything that is not hall */
  for (const b of [[21, 24.5, 21, 37], [21, 24.5, 43, 61], [41.5, 45.2, 21, 36], [41.5, 45.2, 46, 61], [24.5, 28, 21, 22], [38, 41.5, 21, 22], [24.5, 28, 60, 61], [38, 41.5, 60, 61], [45.2, 76, 21, 34], [45.2, 76, 48, 61], [75, 76, 34, 36], [75, 76, 46, 48]]) solid(...b, 30);
  /* --- gateway atrium: x 24.5-41.5, z 21-61 --- */
  for (const [y0, y1] of [[.15, 4.35], [5.7, 9.9], [10.6, 14]]) { const d = y0 < 1; for (const [a, b] of d ? [[21, 37], [43, 61]] : [[21, 61]]) walls(20, 24.5, a, b, y0, y1, F.shop, 'e'); for (const [a, b] of d ? [[21, 36], [46, 61]] : [[21, 61]]) walls(41.5, 46, a, b, y0, y1, F.shop, 'w'); }
  for (const x of [24.4, 41.6]) for (const [y, h] of [[5, 1.4], [10.25, .8]]) box(x, y, 41, .3, h, 40, PALE); for (const z of [21.5, 60.5]) { box(33, 9, z, 17, 9.3, .3, STONE); for (const x of [26.2, 39.8]) box(x, 2.2, z, 3.6, 4.4, .3, STONE); } for (const z of [36.8, 43.2]) box(22.7, 2.3, z, 3.6, 4.5, .3, STONE); box(22.7, 4.5, 40, 3.6, .2, 6.4, PALE);
  for (const z of [24, 30.5, 48, 54.5]) { box(24.7, 2.3, z, .6, 4.4, 1.1, STONE); box(41.3, 2.3, z, .6, 4.4, 1.1, z < 40 ? GREY : STONE); }
  box(33, 14.2, 41, 17.4, .3, 40, PALE); for (let z = 24; z < 60; z += 4) { box(33, 14, z, 9, .05, .16, LINE); for (const x of [26, 40]) cyl(x, 14, z, .14, .14, .05, LINE, 12); }
  // curved balconies with blue back-lit glass
  const blue = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: uniforms.uTime }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float uTime;void main(){float j=smoothstep(0.,.03,abs(fract(u.x/1.5)-.5)-.46+.03);float g=pow(clamp(1.-u.y,0.,1.),1.8);vec3 c=mix(vec3(.10,.17,.30),vec3(.03,.10,2.1),g*(.85+.15*sin(uTime*.6+u.x*.4)));gl_FragColor=vec4(c*(1.-j*.75),1.);}' });
  const edge = { w: (z, k) => 28 + k * .5 + 1.5 * Math.sin(z * .21 + k), e: (z, k) => 41.4 - Math.max(0, Math.min(1, (z - 36) / 5)) * (2.6 + 1.1 * Math.sin(z * .26 + k * 2)) };
  for (const [k, y] of [[0, 5.35], [1, 10.1]]) for (const s of ['w', 'e']) {
    const wall = s === 'w' ? 24.4 : 41.6, sh = new THREE.Shape(), pt = []; for (let z = 21.5; z <= 60.5; z += .5) pt.push([edge[s](z, k), z]); sh.moveTo(wall, 21.5); pt.forEach(p => sh.lineTo(p[0], p[1])); sh.lineTo(wall, 60.5); const g = new THREE.ExtrudeGeometry(sh, { depth: .35, bevelEnabled: false }); g.rotateX(P / 2); put(g, PALE, 0, y + .35, 0);
    const V = [], U = [], I = []; let L = 0; pt.forEach((p, i) => { if (i) L += Math.hypot(p[0] - pt[i - 1][0], p[1] - pt[i - 1][1]); V.push(p[0], y + .36, p[1], p[0], y + 1.75, p[1]); U.push(L, 0, L, 1); if (i) { const a = i * 2; I.push(a - 2, a - 1, a, a, a - 1, a + 1); } }); const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setIndex(I); scene.add(new THREE.Mesh(q, blue));
    for (let i = 4; i < pt.length; i += 6) { const cx = pt[i][0] + (s === 'w' ? -.8 : .8); if (Math.abs(cx - wall) > .5) cyl(cx, y - .02, pt[i][1], .11, .11, .05, LINE, 12); }
  }
  // light-up floor with rainbow tile borders
  const tiles = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 38.4).rotateX(-P / 2), new THREE.ShaderMaterial({ uniforms: { uTime: uniforms.uTime }, polygonOffset: true, polygonOffsetFactor: -3, vertexShader: 'varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 w;uniform float uTime;${NOISE}void main(){vec2 q=(w.xz+vec2(1.8,19.2))/1.2,i=floor(q),f=fract(q);float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y));float r=h21(i),t=.5+.5*sin(uTime*1.4+r*6.28+i.y*.55);vec3 c=mix(vec3(.10,.10,1.25),vec3(.38,.80,1.05),smoothstep(.45,.9,t));c=mix(vec3(.05,.03,1.5),c,smoothstep(.02,.32,e));c*=.8+.25*vn(w.xz*14.);c=mix(vec3(.16,.14,.13),c,smoothstep(.045,.06,e));gl_FragColor=vec4(c,1.);}` })); tiles.position.set(33, .165, 41); scene.add(tiles); grounds.push(tiles);
  { const cs = [0xe0282e, 0xf07a1c, 0xb51f63, 0x24346b, 0x2f9b4a, 0xf2b21c, 0x7a2b8c, 0xd8432a].map(c => { const m = lit(c, .35, .25); m.userData.flat = 1; return m; }); let n = 0; for (const x of [30.95, 35.05]) for (let z = 21.95; z < 60; z += .5) { const g = new THREE.PlaneGeometry(.42, .5); g.rotateX(-P / 2); put(g, cs[(n * 5 + (n >> 2)) % 8], x, .166, z); n++; } }
  // the big round column
  { const x = 28.2, z = 30, r = 1.25; cyl(x, 7.1, z, r, r, 14, PALE, 48); for (const y of [1.5, 2.9, 4.9, 6.5, 8, 9.5]) cyl(x, y, z, r + .006, r + .006, .02, GREY, 48); cyl(x, 3.95, z, r + .03, r + .03, .62, glow(0x2f62ff, 1.7), 48); cyl(x, .3, z, r + .06, r + .06, .3, GREY, 48); posts.push({ x, z, r: r + .05 }); }
  // penguins on ice
  const pt = (emp) => { const t = textTex((g, W, H) => { const w = g.createLinearGradient(0, 0, W, 0), b = emp ? '#0d0f16' : '#777d86', f = emp ? '#f4f1ea' : '#b9bdc3'; for (const [p, c] of [[0, b], [emp ? .27 : .18, b], [emp ? .33 : .36, f], [emp ? .67 : .64, f], [emp ? .73 : .82, b], [1, b]]) w.addColorStop(p, c); g.fillStyle = w; g.fillRect(0, 0, W, H); if (emp) { const y = g.createRadialGradient(W / 2, H * .27, 4, W / 2, H * .27, W * .2); y.addColorStop(0, 'rgba(255,190,40,.95)'); y.addColorStop(1, 'rgba(255,200,60,0)'); g.fillStyle = y; g.fillRect(0, 0, W, H); g.fillStyle = '#0b0c12'; g.fillRect(0, 0, W, H * .17); g.fillStyle = '#ffb52a'; for (const u of [.29, .71]) { g.beginPath(); g.ellipse(W * u, H * .2, W * .055, H * .055, 0, 0, 7); g.fill(); } } else { g.fillStyle = '#15171c'; g.fillRect(0, 0, W, H * .22); g.fillStyle = '#f4f4f0'; for (const u of [.4, .6]) { g.beginPath(); g.ellipse(W * u, H * .13, W * .085, H * .06, 0, 0, 7); g.fill(); } } g.fillStyle = '#000'; for (const u of emp ? [.42, .58] : [.41, .59]) { g.beginPath(); g.arc(W * u, H * (emp ? .09 : .12), W * .013, 0, 7); g.fill(); } }, 512, 512); return new THREE.MeshPhysicalMaterial({ map: t, roughness: .35, clearcoat: .6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .16 }); };
  const EM = pt(true), CH = pt(false), beak = std(0x17171b, .3), flip = std(0x10121a, .4), flipC = std(0x6d737c, .6), prof = [[0, 0], [.27, .01], [.36, .14], [.385, .36], [.36, .62], [.29, .88], [.205, 1.05], [.175, 1.14], [.195, 1.24], [.175, 1.37], [.10, 1.46], [0, 1.485]];
  const lathe = new THREE.LatheGeometry(new THREE.SplineCurve(prof.map(p => new THREE.Vector2(...p))).getPoints(40).map(p => (p.x = Math.max(0, p.x), p)), 40);
  const penguin = (x, z, s, ry, emp) => { const g = new THREE.Group(), add = (geo, m, px, py, pz, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.rotation.set(rx, 0, rz); o.castShadow = o.receiveShadow = true; g.add(o); }; add(lathe, emp ? EM : CH, 0, 0, 0); add(new THREE.ConeGeometry(.045, .26, 12), beak, 0, 1.28, -.28, -P / 2 - .15); for (const k of [-1, 1]) { const f = new THREE.SphereGeometry(.5, 16, 12); f.scale(.1, .72, .28); add(f, emp ? flip : flipC, k * .36, .66, .03, .08, k * .2); const t = new THREE.SphereGeometry(.12, 12, 8); t.scale(.8, .35, 1.2); add(t, beak, k * .14, .03, -.24); } g.position.set(x, .62, z); g.scale.setScalar(s); g.rotation.y = ry; scene.add(g); };
  box(26.7, .4, 34.2, 3, .5, 4.6, lit(0xdfeaf5, .35, .2)); for (const [z, x] of [[32.6, 26.2], [33.6, 26.6], [34.7, 26.3], [35.8, 26.7]]) { const g = new THREE.IcosahedronGeometry(.55, 1); g.scale(1.3, .35, 1); put(g, lit(0xeaf4ff, .35, .25), x, .62, z); }
  penguin(26.3, 33, 1.5, -P / 2 - .25, true); penguin(26.9, 34.2, .92, -P / 2, false); penguin(26.8, 35.2, .74, -P / 2 - .5, false); penguin(27.2, 36, .6, -P / 2 + .3, false); solid(25.1, 28.4, 31.8, 36.6, 1.6);
  letters([['orchard', '#ffffff'], ['getaway', 'rainbow']], 28.24, 1.0, 34.2, 4.4, .72, P / 2, { k: 1.8 }); for (const z of [31.9, 36.5]) box(26.8, .7, z, 3, 1.05, .03, gl); box(28.38, .55, 34.2, .03, .8, 4.7, gl); box(28.38, .98, 34.2, .06, .05, 4.8, RAIL);
  // escalator up to the toob
  { const x = 39.6, z0 = 34, z1 = 22.6, y1 = 8.2, len = Math.hypot(z0 - z1, y1 - .15), an = Math.atan2(y1 - .15, z0 - z1), g = new THREE.BoxGeometry(1.7, .45, len); put(g, DARK, x, (y1 + .15) / 2 - .15, (z0 + z1) / 2, an, 0, 0); for (let i = 0; i < 40; i++) { const t = (i + .5) / 40; box(x, .3 + t * (y1 - .15), z0 + (z1 - z0) * t, 1.1, .07, .26, i % 2 ? STEEL : GREY); } for (const s of [-.75, .75]) { put(new THREE.BoxGeometry(.03, .8, len), gl, x + s, (y1 + .15) / 2 + .6, (z0 + z1) / 2, an); put(new THREE.BoxGeometry(.1, .08, len + .3), DK, x + s, (y1 + .15) / 2 + 1.05, (z0 + z1) / 2, an); put(new THREE.BoxGeometry(.04, .05, len), LINE, x + s, (y1 + .15) / 2 + .16, (z0 + z1) / 2, an); } box(x, 8.05, 22.2, 3.6, .25, 1.4, PALE); solid(38.6, 40.6, 22, 34, 3); letters([['↑ the ', '#ffffff', .7], ['toob', 'rainbow', 1.1]], x, 3.5, 34.3, 2.2, .5, 0, { bg: '#07070a', k: 1.5 }); }
  // noodle mural next to the portal
  pic((g, W, H) => { g.fillStyle = '#f2b410'; g.fillRect(0, 0, W, H); g.lineWidth = 12; g.strokeStyle = '#111'; const el = (x, y, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(W * x, H * y, W * a, H * b, 0, 0, 7); g.fill(); g.stroke(); }; el(.36, .72, .33, .36, '#f6f1e4'); for (const x of [.24, .47]) { el(x, .62, .08, .13, '#fff'); el(x + .01, .64, .035, .06, '#1a1a1a'); } el(.36, .84, .13, .09, '#d6281f'); for (let i = 0; i < 9; i++) { g.strokeStyle = i % 2 ? '#fff0c0' : '#e8c878'; g.lineWidth = 15; g.beginPath(); g.moveTo(W * (.62 + i * .022), H * .1); g.bezierCurveTo(W * (.55 + i * .03), H * .4, W * (.78 + i * .01), H * .5, W * (.6 + i * .035), H * .97); g.stroke(); } g.strokeStyle = '#111'; g.lineWidth = 7; g.fillStyle = '#c4211b'; for (const a of [0, .07]) { g.beginPath(); g.moveTo(W * .5, H * (.12 + a)); g.lineTo(W * .98, H * (.02 + a)); g.lineTo(W * .98, H * (.05 + a)); g.lineTo(W * .5, H * (.16 + a)); g.closePath(); g.fill(); g.stroke(); } for (let i = 0; i < 6; i++) { g.fillStyle = ['#2c8fd1', '#d6281f', '#fff'][i % 3]; g.beginPath(); g.ellipse(W * (.12 + i * .1), H * (.32 - .06 * Math.sin(i)), W * .03, H * .1, i * .6 - 1.4, 0, 7); g.fill(); g.stroke(); } say(g, 'MEE SO HUNGRY', W * .34, H * .13, H * .13, '#111'); }, 9, 3.6, 41.44 - .5, 2.4, 52, -P / 2, .85, 1024); box(41.3, 2.4, 52, .3, 3.9, 9.3, DARK);
  /* --- portal and orchid central street: x 45-76, z 34-48 --- */
  for (const z of [35.8, 46.2]) box(43.3, 2.6, z, 3.9, 5.2, .4, STONE); box(43.3, 5.35, 41, 3.9, .4, 10.6, GREY); box(43.3, 9.6, 46.9, 3.4, 8, 1.4, STONE); letters([['orchid', '#ff9a3a'], ['central', '#ff3b30']], 41.2, 4.72, 41, 5, .75, -P / 2, { bg: '#0a0a0c', k: 1.7 }); letters([['orchard', '#ffffff'], ['getaway', 'rainbow']], 45.6, 6.1, 41, 5, .75, P / 2, { bg: '#0a0a0c', k: 1.7 });
  walls(45.2, 76, 30, 34, .15, 4.35, F.shop, 's'); box(60.6, 4.75, 33.9, 30.8, .8, .4, PALE);
  box(60.6, 5.25, 36.6, 30.8, .16, 5.6, TIMB); for (let z = 34.1; z < 39.4; z += .22) box(60.6, 5.13, z, 30.8, .09, .09, TIMB); for (let i = 0; i < 15; i++) box(47 + i * 2, 5.05, 35.2 + (i * 1.7) % 3.6, 3.4, .06, .09, LINE); for (let x = 48; x < 75; x += 5) cyl(x, 5.06, 37, .16, .16, .05, WARM, 12);
  { const g = new THREE.PlaneGeometry(30.8, 14.6); put(g, PALE, 60.6, 12.6, 39.45); box(60.6, 5.28, 39.5, 30.8, .1, .12, LINE); for (let x = 48; x < 75; x += 4.5) { put(new THREE.SphereGeometry(.17, 14, 10), WHITE, x, 6.1, 39.6); box(x + 2, 9, 39.5, .04, 7, .05, GREY); } }
  for (const [x, z, y, s] of [[52, 39.5, 8.4, 2.6], [55, 39.5, 8.4, 2.6], [68, 39.5, 8.4, 2.6]]) pic((g, W, H) => { g.fillStyle = '#e60012'; g.fillRect(0, 0, W, H); say(g, 'UNI', W / 2, H * .3, H * .4, '#fff'); say(g, 'QLOH', W / 2, H * .71, H * .36, '#fff'); }, s, s, x, y, z + .06, 0, 1.2, 256);
  for (const x of [47.2, 54.6, 62, 69.4]) { box(x, 2.3, 34.3, 1.5, 4.4, .8, PALE); pic((g, W, H) => { const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0, '#c9d8ff'); q.addColorStop(1, '#8fb4ff'); g.fillStyle = q; g.fillRect(0, 0, W, H); ['MOG', 'BELONG', 'SG', 'MORE', 'AURA', 'LAH LAH', 'ONG'].forEach((s, i) => say(g, s, W / 2, H * (.09 + i * .138), H * .125, i % 2 ? '#ff2e63' : '#e01f4f')); }, 1.05, 2.1, x, 1.85, 34.73, 0, 1.25, 256); pic((g, W, H) => { g.fillStyle = '#e60012'; g.fillRect(0, 0, W, H); say(g, 'UNI QLOH', W / 2, H * .54, H * .62, '#fff'); }, .95, .36, x, 3.5, 34.73, 0, 1.5, 256); }
  // right-hand colonnade: luminous wall, piers and purple confetti banners
  box(60.6, 6, 47.9, 30.8, 11.6, .2, LUM); for (let x = 46; x < 76; x += 1.9) box(x, 6, 47.76, .05, 11.6, .06, GREY); for (const y of [2.6, 5.4, 8.6]) box(60.6, y, 47.76, 30.8, .05, .06, GREY); box(60.6, 6.6, 46.6, 30.8, .3, 2.6, GREY);
  const conf = (seed) => (g, W, H) => { g.fillStyle = '#1c1440'; g.fillRect(0, 0, W, H); const cs = ['#7c4dff', '#ffd166', '#ef476f', '#4cc9f0', '#2ec4a6', '#b388ff']; let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 74; i++) { g.save(); g.translate(R() * W, R() * H); g.rotate(R() * 6); g.fillStyle = g.strokeStyle = cs[i % 6]; g.globalAlpha = .85; const r = 8 + R() * W * .14; g.lineWidth = 5; g.beginPath(); if (i % 5 === 0) g.arc(0, 0, r, 0, 7), g.fill(); else if (i % 5 === 1) g.arc(0, 0, r, 0, 7), g.stroke(); else if (i % 5 === 2) g.fillRect(-r / 2, -r / 2, r, r); else if (i % 5 === 3) { for (let k = 0; k < 16; k++) { const a = k / 16 * 6.28, q = k % 2 ? r : r * .5; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.stroke(); } else g.fillRect(-r, -3, r * 2, 6); g.restore(); } g.globalAlpha = 1; g.save(); g.translate(W * .5, H * .4); g.rotate(-P / 2); say(g, 'orchardgetaway', 0, 0, W * .3, '#fff', '700 Quicksand, Arial'); g.font = `700 ${W * .3}px Quicksand, Arial`; g.lineWidth = 10; g.fillText('orchardgetaway', 0, 0); g.restore(); };
  for (let i = 0, x = 48; x < 75; x += 4.5, i++) { box(x, 3.3, 45.8, .7, 6.4, .9, GREY); solid(x - .35, x + .35, 45.35, 46.25, 6); pic(conf(77 + i * 991), 1.1, 5.6, x + .98, 3.1, 46.1, 0, .85, 256).rotation.y = P; pic(conf(17 + i * 771), .85, 5.6, x - .37, 3.1, 45.8, -P / 2, .85, 256); cyl(x + 2.2, 6.43, 46, .14, .14, .05, WARM, 12); }
  box(75.4, 4.6, 41, .3, 1.9, 14, PALE);
  // skylight and bridges
  { const sk = glow(0x9fc4e8, .75); box(60.6, 20, 43.7, 30.8, .1, 8.6, sk); for (let x = 46; x < 76; x += 2.2) box(x, 19.7, 43.7, .14, .4, 8.6, STEEL); for (const z of [41.5, 44.5]) box(60.6, 19.7, z, 30.8, .3, .12, STEEL); box(60.6, 15.9, 47.9, 30.8, 8.2, .2, PALE); for (const x of [45.3, 75.9]) box(x, 12.8, 41, .3, 15, 14, PALE); }
  for (const [x, y, a] of [[53, 8, .16], [64, 8, -.12], [58, 13, -.1], [70, 13, .14]]) { box(x, y, 43.6, 2.6, .4, 8.9, PALE, a); box(x, y - .22, 43.6, 1.6, .04, 8.4, LINE, a); for (const s of [-1.28, 1.28]) { const px = x + s * Math.cos(a), pz = 43.6 - s * Math.sin(a); box(px, y + .75, pz, .04, 1.05, 8.9, gl, a); box(px, y + 1.3, pz, .07, .06, 8.9, STEEL, a); } }
  // hanging promo and sale banners
  for (const [x, z, r] of [[60, 42.6, P / 2]]) for (const k of [0, P]) pic((g, W, H) => { g.fillStyle = '#ece9e2'; g.fillRect(0, 0, W, H); say(g, 'SAMSENG', W / 2, H * .07, H * .035, '#111'); say(g, 'Galaxy Z Fold Laundry', W / 2, H * .15, H * .035, '#333', '600 Arial'); g.fillStyle = '#20222a'; g.save(); g.translate(W / 2, H * .45); g.rotate(-.35); g.fillRect(-W * .3, -H * .1, W * .28, H * .2); g.fillStyle = '#343846'; g.fillRect(.01 * W, -H * .1, W * .28, H * .2); g.restore(); g.fillStyle = '#0c0c0e'; g.fillRect(0, H * .8, W, H * .2); say(g, "don't miss out.", W / 2, H * .87, H * .035, '#fff', '600 Arial'); say(g, 'Buy now lah.', W / 2, H * .93, H * .035, '#fff', '600 Arial'); }, 2.6, 6.2, x + (k ? -.03 : .03), 10.6, z, k ? -P / 2 : P / 2, 1, 512).material.side = THREE.FrontSide;
  for (const x of [50, 57, 66, 73]) { cyl(x, 2.7, 39.7, .05, .05, 5, STEEL, 8); for (const k of [P / 2, -P / 2]) pic((g, W, H) => { g.fillStyle = '#c9101b'; g.fillRect(0, 0, W, H); g.fillStyle = '#0c5b37'; g.fillRect(0, 0, W, H * .12); say(g, 'SALE', W / 2, H * .3, H * .24, '#fff'); say(g, 'EVERYTHING', W / 2, H * .52, H * .1, '#fff'); say(g, 'ALSO SALE', W / 2, H * .64, H * .1, '#ffd447'); say(g, '2026', W / 2, H * .84, H * .16, '#fff'); }, 1, 1.9, x + (k > 0 ? .02 : -.02), 3.9, 40.25, k, 1, 256).material.side = THREE.FrontSide; posts.push({ x, z: 39.7, r: .12 }); }
  // digital totems, A-boards
  const totem = (x, z, ry, i) => { box(x, .3, z, 1.2, .3, .6, DARK, ry); box(x, 1.55, z, 1.1, 2.3, .16, DARK, ry); for (const s of [0, P]) { const a = ry + s; pic((g, W, H) => { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#fbf3ea'); q.addColorStop(1, '#f7b3a4'); g.fillStyle = q; g.fillRect(0, 0, W, H); [['$39', 'Jawline facial'], ['$98', 'Hunter eyes'], ['$110', 'Mewing 1-to-1'], ['$65', 'Aura top-up']].forEach(([p, t], k) => { say(g, p, W * .24, H * (.18 + k * .17), H * .07, '#d6303c'); say(g, t, W * .64, H * (.18 + k * .17), H * .04, '#333', '600 Arial'); g.strokeStyle = '#d99'; g.strokeRect(W * .4, H * (.115 + k * .17), W * .52, H * .13); }); say(g, 'GLOW UP LAH', W / 2, H * .9, H * .075, '#b01c3a'); }, .96, 2.1, x + Math.sin(a) * .09, 1.57, z + Math.cos(a) * .09, a, 1.15, 384).material.side = THREE.FrontSide; } posts.push({ x, z, r: .5 }); };
  totem(38.6, 47.4, -P / 2, 0); totem(47.4, 44.4, -P / 2, 1); totem(29.4, 56, P / 2, 2);
  for (const [x, z, t, c] of [[50.5, 40.6, "IT'S OUR TIME", '#bcd935'], [71, 40.6, 'KOPI SHINE', '#f0a23c']]) for (const s of [1, -1]) { const m = pic((g, W, H) => { g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, W, H); g.strokeStyle = '#111'; g.lineWidth = 14; g.strokeRect(0, 0, W, H); say(g, t, W / 2, H * .14, H * .1, '#1a2a4a'); g.fillStyle = c; g.beginPath(); g.ellipse(W * .45, H * .66, W * .26, H * .14, -.3, 0, 7); g.fill(); g.fillStyle = '#2b6fd6'; g.save(); g.translate(W * .6, H * .44); g.rotate(.6); g.fillRect(-W * .1, -H * .15, W * .2, H * .3); g.restore(); }, .8, 1.15, x + s * .17, .72, z, s * P / 2, .8, 256); m.rotation.order = 'YXZ'; m.rotation.x = -.26; m.material.side = THREE.DoubleSide; }
  // noodle bar tables and stools
  const st = (x, z) => { cyl(x, .62, z, .17, .17, .05, DK, 14); for (let i = 0; i < 4; i++) cyl(x + Math.cos(i * 1.57 + .78) * .15, .38, z + Math.sin(i * 1.57 + .78) * .15, .016, .02, .46, DK, 6); }; for (const z of [49.4, 52, 54.6]) { box(39.8, .98, z, .75, .05, .75, wood); cyl(39.8, .56, z, .04, .04, .82, DK, 8); for (const s of [-.72, .72]) st(39.8, z + s); for (const s of [-.15, .18]) cyl(39.8 + s, 1.05, z, .07, .05, .09, WHITE, 12); solid(39.4, 40.2, z - .4, z + .4, 1); }
  for (const p of [[29, 9, 26], [37, 9, 26], [33, 8, 36], [33, 8, 46], [33, 8, 55], [43, 4.8, 41], [50, 7, 42.5], [57, 7, 42.5], [64, 7, 42.5], [71, 7, 42.5]]) { const v = V3(...p); v.c = p[0] < 42 ? 0xcdd6ff : 0xfff1df; lampSpots.push(v); }
}

/* ================= build ================= */
export function buildWorld(scene) {
  SC = scene; sky(scene);
  const road = wet('road', { scale: 4, tint: 0x8d8f96 }), gran = wet('granite', { scale: 3.2, tint: 0xb9b2ac, puddle: .28, slabs: 1 }), pave = wet('paver', { scale: 3, tint: 0xb5aaa2, puddle: .4, slabs: 1 }), plaza = wet('conc', { scale: 5, tint: 0xb4b4ba, puddle: .85 });
  const link = wet('granite', { scale: 3, puddle: .3, slabs: 2 }); const kerb = std(0x8b8a86, .8), grass = new THREE.MeshStandardMaterial({ map: tex('grass_d', true), normalMap: tex('grass_n'), roughness: .95, color: 0xa9bf93 }); grass.userData.scale = 2.5;
  slab(-420, 420, -170, 260, 0, road);
  // pavements
  slab(-420, 420, -21, -9, .15, gran, kerb);
  for (const [a, b] of [[-420, -84], [-72, 82], [94, 420]]) { slab(a, b, 9, 21, .15, gran, kerb); slab(a, b, 61, 69, .15, pave, kerb); }
  slab(-420, 420, 81, 89, .15, pave, kerb);
  for (const [a, b] of [[-90, -84], [-72, -66], [76, 82], [94, 100]]) slab(a, b, 21, 61, .15, pave);
  slab(11, 21, 21, 61, .15, link); slab(-12, 76, 89, 132, .15, plaza);
  slab(-90, -66, 89, 132, .16, grass); slab(76, 100, 89, 132, .16, grass);

  // road paint
  const paint = std(0xd9d9d2, .6), yel = std(0xd9a820, .6); paint.polygonOffset = yel.polygonOffset = true; paint.polygonOffsetFactor = yel.polygonOffsetFactor = -2; paint.userData.flat = 1;
  const line = (x, z, w, d, m = paint) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); put(g, m, x, .012, z); };
  for (let x = -288; x < 290; x += 8) { for (const z of [-4.5, 0, 4.5]) line(x, z, 3, .13); if (x < -86 || (x > -70 && x < 80) || x > 96) line(x, 75, 3, .13); }
  for (const z of [-8.6, -8.3, 8.6, 8.3]) line(0, z, 600, .1, yel);
  for (let z = 24; z < 60; z += 6) { line(-78, z, .13, 2.6); line(88, z, .13, 2.6); }
  for (const x of [-20, 60]) for (let z = -8; z < 9; z += 1.15) line(x, z, 4.4, .6);
  for (const x of [16]) for (let z = 69.8; z < 81; z += 1.15) line(x, z, 4.4, .6);
  for (const cx of [-78, 88]) for (let x = -5; x < 6; x += 1.15) { line(cx + x, 15, .6, 4); line(cx + x, 65, .6, 4); }

  /* buildings */
  const F = {
    mall: facade({ cell: [3.2, 4.4], frame: [.05, .55, .06], lit: .78, glow: .62, color: 0x6d757d, depth: 7 }),
    oc: facade({ cell: [2.6, 3.6], frame: [.16, .7, .3], lit: .55, glow: .62, color: 0x4a4750, style: 1 }),
    hotel: facade({ cell: [3.6, 3.4], frame: [.75, 1, .45], lit: .38, glow: .6, color: 0x7d746a, style: 3, depth: 4.5 }),
    off: facade({ cell: [1.8, 3.8], frame: [.06, .9, .05], lit: .42, glow: .55, color: 0x2c333b, depth: 6 }),
    hdb: facade({ cell: [3.4, 2.9], frame: [.5, 1.1, .35], lit: .5, glow: .6, color: 0xa79f92, style: 3, depth: 4 }),
    gate: facade({ cell: [4.8, 4.6], frame: [.05, 1.5, .08], lit: .5, glow: .5, color: 0x101216, depth: 7 }),
    shop: facade({ cell: [6, 4.2], frame: [.12, .16, .1], lit: 2, glow: 1.15, color: 0x24262a, style: 2, depth: 7 }),
  };
  const roof = std(0x55565a, .9), slabM = std(0xd4d2cc, .6), wood = std(0x7c5234, .6);
  const solid = (x0, x1, z0, z1, h) => boxes.push({ x0, x1, z0, z1, h });
  function bld(x0, x1, z0, z1, h, mat, { shops = '', tower, faces, gaps } = {}) {
    if (!gaps) solid(x0, x1, z0, z1, h);
    walls(x0, x1, z0, z1, shops ? 5.4 : .1, h, mat, faces); box((x0 + x1) / 2, h + .2, (z0 + z1) / 2, x1 - x0 + .5, .5, z1 - z0 + .5, roof);
    if (shops) {
      if (gaps) { // hollow, walk-in building: shopfront segments either side of each doorway
        for (const s of 'nsew') { const ns = 'ns'.includes(s); let a = ns ? x0 : z0; const end = ns ? x1 : z1, seg = (p, q) => q > p && (ns ? walls(p, q, z0, z1, .15, 4.35, F.shop, s) : walls(x0, x1, p, q, .15, 4.35, F.shop, s)); for (const [t, p, q] of gaps) if (t === s) { seg(a, p); a = q; const w = q - p; if (w >= 40) continue; const m = (p + q) / 2, k = s === 'n' ? z0 + .2 : s === 's' ? z1 - .2 : s === 'w' ? x0 + .2 : x1 - .2; ns ? box(m, 3.98, k, w, .75, .4, DK) : box(k, 3.98, m, .4, .75, w, DK); } seg(a, end); }
        for (const z of [z0 + .15, z1 - .15]) box((x0 + x1) / 2, 4.9, z, x1 - x0 + .1, 1.1, .4, DK); for (const [x, s] of [[x0 + .15, 'w'], [x1 - .15, 'e']]) if (!gaps.some(g => g[0] === s && g[2] - g[1] >= 40)) box(x, 4.9, (z0 + z1) / 2, .4, 1.1, z1 - z0, DK);
      } else { walls(x0, x1, z0, z1, .15, 4.35, F.shop); box((x0 + x1) / 2, 4.9, (z0 + z1) / 2, x1 - x0 + .1, 1.1, z1 - z0 + .1, DK); }
      for (const s of shops) { // covered walkway canopy with downlights
        const zc = s === 's' ? z1 + 1.7 : z0 - 1.7; box((x0 + x1) / 2, 5.55, zc, x1 - x0, .22, 3.4, slabM); box((x0 + x1) / 2, 5.46, s === 's' ? z1 + 3.38 : z0 - 3.38, x1 - x0, .1, .06, WARM);
        for (let x = x0 + 3; x < x1; x += 6) cyl(x, 5.42, zc, .13, .13, .04, WARM, 10);
      }
    }
    if (tower) { const [a, b, c, d, H, m2] = tower; walls(a, b, c, d, h, H, m2); box((a + b) / 2, H + .3, (c + d) / 2, b - a + .3, .6, d - c + .3, roof); for (let i = 0; i < 3; i++) box(a + 3 + i * 5, H + 1.6, (c + d) / 2, 2.4, 2.4, 3, roof); }
    if (rnd() > .4) box(x0 + 6, h + 1.3, (z0 + z1) / 2, 5, 2, 4, roof);
  }
  // south side of Orchard
  bld(-66, 11, 21, 61, 27, F.mall, { shops: 'ns', tower: [-58, -14, 28, 54, 74, F.off] });
  bld(21, 45, 21, 61, 30, F.gate, { shops: 'ns', gaps: [['n', 28, 38], ['s', 28, 38], ['w', 37, 43], ['e', 21, 61]], tower: [23, 43, 26, 56, 78, F.off] }); bld(45.2, 76, 21, 61, 46, F.oc, { shops: 'ns', gaps: [['w', 21, 61], ['e', 36, 46]] });
  bld(-150, -90, 21, 61, 24, F.hotel, { shops: 'ns', tower: [-140, -104, 28, 54, 82, F.hotel] });
  bld(100, 152, 21, 61, 30, F.mall, { shops: 'ns', tower: [108, 140, 28, 54, 66, F.off] });
  // north side
  bld(-150, -92, -62, -21, 30, F.off, { shops: 's', tower: [-140, -110, -56, -30, 92, F.off] });
  bld(-89, -31, -62, -21, 22, F.mall, { shops: 's', tower: [-80, -40, -56, -30, 70, F.hotel] });
  bld(-28, 20, -62, -21, 34, F.oc, { shops: 's' });
  bld(21, 45, -62, -21, 26, F.gate, { shops: 's', tower: [23, 43, -56, -28, 88, F.hotel] }); bld(45.2, 80, -62, -21, 26, F.mall, { shops: 's', tower: [50, 76, -56, -32, 60, F.off] });
  bld(83, 152, -62, -21, 28, F.off, { shops: 's', tower: [100, 130, -56, -30, 64, F.off] });
  // Somerset Road south
  bld(-66, -12, 89, 126, 19, F.oc, { shops: 'n' });
  bld(-150, -92, 92, 106, 44, F.hdb); bld(100, 152, 92, 106, 50, F.hdb); bld(-150, -92, 116, 128, 52, F.hdb); bld(100, 152, 116, 130, 38, F.hdb);
  bld(-30, 90, 134, 148, 47, F.hdb);
  // skyline
  for (let i = 0; i < 74; i++) { const a = i / 74 * 6.28 + rnd() * .05, r = 215 + rnd() * 150, x = Math.cos(a) * r * 1.25, z = 30 + Math.sin(a) * r * .9; if (Math.abs(z) < 34 || (z > 48 && z < 100 && Math.abs(x) < 420 && Math.abs(z - 75) < 26)) continue; const w = 13 + rnd() * 15, h = 34 + rnd() * 92, m = [F.off, F.hotel, F.hdb][i % 3]; walls(x - w, x + w, z - 10, z + 10, 0, h, m); box(x, h, z, w * 2, 1, 20, roof); }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * (172 + i * 42); bld(x - 19, x + 19, -52, -21, 24 + rnd() * 34, [F.mall, F.off, F.hotel][i % 3], { shops: 's' }); bld(x - 19, x + 19, 21, 58, 24 + rnd() * 40, [F.hotel, F.oc, F.off][i % 3], { shops: 'n' }); bld(x - 19, x + 19, 90, 112, 30 + rnd() * 30, F.hdb); }

  /* names */
  sign('323@SOMERSAULT', -28, 14, 20.85, 30, 3.6, Math.PI, null, '#ffffff', 2.4);
  sign('323', -62, 22, 20.8, 6, 3.4, Math.PI, '#e4002b', '#fff', 1.7);
  sign('ORCHID CENTRAL', 60.5, 38, 20.8, 26, 3.6, Math.PI, null, '#ffe9f4', 2.6);
  sign('*SKAPE', -39, 14.6, 88.8, 20, 5, Math.PI, null, '#ffec3d', 2.4);
  sign('MANDARIN ORANGE GALLERY', -60, 13, -20.8, 34, 3, 0, null, '#ffd7a0', 2.3);
  sign('THE HAIRYN', -4, 26, -20.8, 24, 4, 0, null, '#fff', 2.2);
  sign('CINELEISURELY', 62, 14, -20.8, 26, 3.4, 0, null, '#9fe9ff', 2.4);
  sign('CENTREPOINTLESS', 122, 14, 20.8, 32, 3.4, Math.PI, null, '#fff', 2.2);
  sign('LUCKY PLAZARR', -121, 14, -20.8, 28, 3.6, 0, null, '#ffdf5e', 2.4);
  sign('BLK 323 · VOID DECK', 30, 4.2, 133.8, 14, 1.3, Math.PI, '#8a2f2a', '#fff', 1.1);
  const shops = [['UNIQLOH', '#e60012', '#fff'], ['BUBBLE TEH', '#fff3dc', '#7a3d12'], ['YA KUN KNOT', '#5b2a12', '#ffd9a0'], ['DON DON DONKEY', '#ffd400', '#0a3bb0'], ['GONG CHAR-LIE', '#8d1b2c', '#fff'], ['SEPHORAH', '#0b0b0b', '#fff'], ['TOAST BOK', '#f2ead8', '#1d5b34'], ['FAIRPRIZE', '#e2231a', '#fff'], ['JIAK LIAO BEE', '#fff', '#d0161f'], ['PAIK LAH CHICKEN', '#c4262e', '#fff'], ['MIXWHOA', '#e60026', '#fff'], ['KOPI O KOSONG', '#22150e', '#ffbf6b'], ['CASH CONVERT-AH', '#ffd900', '#111'], ['SKIN FADE $12', '#0c2340', '#fff'], ['MALA HOW SPICY', '#7a0f16', '#ffcf3d'], ['LAO BAN SOUP', '#f7f2e4', '#b5121b']];
  let si = 0; for (const [z, r, rows] of [[20.88, Math.PI, [[-66, 11], [44, 76], [-150, -90], [100, 150]]], [-20.88, 0, [[-150, -92], [-89, -31], [-28, 20], [44, 80], [83, 150]]], [61.12, 0, [[-66, 11], [21, 76]]]]) for (const [a, b] of rows) for (let x = a + 6; x < b - 4; x += 11) { const [t, bg, fg] = shops[si++ % shops.length]; sign(t, x, 4.9, z, 7.4, .95, r, bg, fg, 1.35); }

  led(-46, 18.5, 20.6, 15, 8.4, Math.PI, [['MOG OR BE MOGGED', 'SOMERSET. TONIGHT.', '#ff2d6b', '#5a1bd8'], ['NO DANCING', 'FINE $1000 · TOWN COUNCIL REMINDS YOU', '#d3131f', '#5c0610'], ['TEH PENG $2', 'AURA +50. SCIENTIFICALLY PROVEN.', '#f08a24', '#8b2c0a']]);
  led(62, 20.6, -20.6, 15, 8, 0, [['LOW CRIME ≠ NO CRINGE', 'LOW CRIME DOES NOT MEAN NO CRINGE', '#0b49c2', '#07163f'], ['JAWLINE GYM', 'CHEW HARDER, BRO · LEVEL 4', '#111', '#c21f3a'], ['GSS 70% OFF', 'YOUR DIGNITY NOT INCLUDED', '#00a47a', '#083e52']]);
  led(-39, 10, 88.7, 9, 3.6, Math.PI, [['DANCE? DOWNSTAIRS PLS', 'THANK YOU FOR YOUR COOPERATION', '#7b2ff7', '#f107a3'], ['SELIPAR SALE', '1-FOR-1 · VERY AERODYNAMIC', '#0e9f6e', '#123']]);
  led(3, 18, -20.6, 13, 7, 0, [['AURA LOAN', 'APPROVED IN 5 MINS. TERMS VERY JIALAT.', '#ffb703', '#d62828'], ['STAND LEFT', 'ON THE ESCALATOR. HOW MANY TIMES.', '#023047', '#219ebc']]);

  /* MRT entrance at Discovery Walk */
  const gl = new THREE.MeshPhysicalMaterial({ color: 0xcfe3ea, roughness: .05, metalness: 0, transparent: true, opacity: .25, depthWrite: false, side: THREE.DoubleSide });
  { const x = 4, z = 15.4; box(x, 3.4, z, 9, .22, 4.6, slabM); box(x, 3.26, z, 8.4, .06, .3, COOL); for (const [a, b] of [[-4.2, -2], [-4.2, 2], [4.2, -2], [4.2, 2]]) cyl(x + a, 1.75, z + b, .1, .1, 3.3, STEEL);
    box(x, 1.3, z - 2, 8.4, 2.2, .06, gl); box(x, 1.3, z + 2, 8.4, 2.2, .06, gl); box(x + 4.1, 1.3, z, .06, 2.2, 4, gl); for (let i = 0; i < 10; i++) box(x - 3 + i * .62, .16 - i * .012, z, .5, .04, 3.6, i % 2 ? STEEL : DK);
    solid(x - 2.6, x + 4.3, z - 2.1, z + 2.1, 3.4); sign('SOMERSET  NS23', x, 3.9, z - 2.32, 8.4, .75, Math.PI, '#d42e12', '#fff', 1.5, '"Barlow Condensed", Arial'); sign('SOMERSET  NS23', x, 3.9, z + 2.32, 8.4, .75, 0, '#d42e12', '#fff', 1.5, '"Barlow Condensed", Arial'); }
  // Discovery walk canopy lights
  slab(21, 76, 21, 61, .152, wet('granite', { scale: 3, slabs: 3 })); mallInside(scene, { F, solid, wood, slabM, gl, glow, std });
  gateway(scene, { F, DK, STEEL, slabM, wood, gl, solid, glow });

  const CREAM = std(0xb9b4a6, .6, .2), fluted = (() => { const s = new THREE.Shape(); for (let i = 0; i <= 72; i++) { const a = i / 72 * 6.2832, r = .2 + (i % 2 ? .012 : 0); i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(r, 0); } const g = new THREE.ExtrudeGeometry(s, { depth: 2.8, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, -1.4, 0); return g; })();
  /* lamps on the 24 m grid used by the ground shader */
  const lamp = (x, z, dir) => { cyl(x, 4, z, .07, .11, 8, STEEL, 10); put(fluted, CREAM, x, 1.55, z); cyl(x, .2, z, .3, .34, .12, STEEL, 16); box(x, 7.95, z + dir * 1, .12, .1, 2.2, STEEL); box(x, 7.86, z + dir * 1.8, .3, .06, .9, WARM); posts.push({ x, z, r: .2 }); lampSpots.push(new THREE.Vector3(x, 7.4, z + dir * 1.8)); };
  for (let x = -288; x <= 288; x += 24) { lamp(x, -9.9, 1); lamp(x, 9.9, -1); if (Math.abs(x + 78) > 7 && Math.abs(x - 88) > 7) { lamp(x, 68.2, 1); lamp(x, 81.8, -1); } }

  // skate-park floodlights and festoon bulbs (matching pools live in the ground shader)
  for (const [x, z] of [[9, 107], [31, 111], [53, 107]]) { cyl(x, 4.5, z, .08, .12, 9, STEEL, 10); for (let i = 0; i < 4; i++) box(x + Math.cos(i * 1.57) * .4, 9, z + Math.sin(i * 1.57) * .4, .36, .2, .36, COOL); posts.push({ x, z, r: .22 }); for (const [a, b] of [[-3, -3], [3, -2]]) lampSpots.push(new THREE.Vector3(x + a, 6.5, z + b)); }
  /* trees & planters */
  const tl = []; for (let x = -276; x <= 276; x += 12) { if (Math.abs(x) % 24 === 0 || x === 36) continue; for (const z of [-11.6, 11.6]) if (!(z > 0 && (Math.abs(x + 78) < 9 || Math.abs(x - 88) < 9))) tl.push([x, z, .95 + rnd() * .25]); }
  for (let x = -270; x <= 270; x += 18) if (Math.abs(x + 78) > 9 && Math.abs(x - 88) > 9 && Math.abs(x - 16) > 4) tl.push([x + 5, 87, .8 + rnd() * .2]);
  for (const p of [[-82, 98], [-74, 108], [-80, 118], [84, 97], [92, 109], [83, 121], [70, 128], [-6, 128], [30, 129], [52, 129], [71, 96]]) tl.push([p[0], p[1], 1.1]);
  trees(scene, tl);
  const hedge = []; const soil = std(0x3a2d22, 1);
  for (const [x, z] of tl) if (Math.abs(z) < 12) { box(x, .28, z, 4.6, .32, 1.7, kerb); box(x, .45, z, 4.4, .02, 1.5, soil); for (let i = 0; i < 26; i++) hedge.push([x - 2.1 + rnd() * 4.2, .62 + rnd() * .22, z - .6 + rnd() * 1.2]); solid(x - 2.3, x + 2.3, z - .85, z + .85, .5); }
  { const g = new THREE.PlaneGeometry(.75, .75), g2 = g.clone().rotateY(1.57), lm = new THREE.MeshStandardMaterial({ map: leafTex(), alphaTest: .4, side: THREE.DoubleSide, roughness: .8, color: 0x93a07c }), im = new THREE.InstancedMesh(mergeGeometries([g, g2]), lm, hedge.length); hedge.forEach((p, i) => im.setMatrixAt(i, M4.compose(V3(...p), Q.setFromEuler(EU.set(rnd() - .5, rnd() * 6, 0)), V3(1, 1, 1)))); im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); }

  /* Christmas-to-New-Year light-up over Orchard Road */
  const bulbs = []; const cols = [0xffc46b, 0xfff0d0, 0xff5a7a, 0x7ad0ff];
  for (let x = -264; x <= 264; x += 24) {
    const X = x + 12; if (X === 36) continue; for (const s of [-1, 1]) cyl(X, 4.6, s * 9.4, .06, .08, 9, STEEL, 8);
    for (let k = 0; k < 3; k++) for (let i = 0; i <= 44; i++) { const t = i / 44, z = -9.4 + 18.8 * t; bulbs.push([X + (k - 1) * .5, 9 + Math.sin(t * Math.PI) * (3 - k * 1), z, k === 1 ? 1 : i % 5 ? 0 : 2]); }
    for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283, r = i % 8 < 4 ? 1.5 - (i % 4) * .27 : .69 + (i % 4) * .27; bulbs.push([X, 13.4 + Math.sin(a + 1.57) * r, Math.cos(a + 1.57) * r, 0]); }
  }
  for (const [a, b] of [[[-8, 91], [9, 107]], [[9, 107], [31, 111]], [[31, 111], [53, 107]], [[53, 107], [74, 92]], [[16, 90], [9, 107]], [[16, 90], [31, 111]], [[44, 90], [31, 111]], [[44, 90], [53, 107]]]) for (let i = 0; i <= 30; i++) { const t = i / 30; bulbs.push([a[0] + (b[0] - a[0]) * t, 7.6 - Math.sin(t * Math.PI) * 1.9, a[1] + (b[1] - a[1]) * t, i % 6 ? 0 : 1]); }
  { const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.075, 0), new THREE.MeshBasicMaterial(), bulbs.length), c = new THREE.Color(); bulbs.forEach((b, i) => { im.setMatrixAt(i, M4.makeTranslation(b[0], b[1], b[2])); im.setColorAt(i, c.set(cols[b[3]]).multiplyScalar(3.4)); }); im.computeBoundingSphere(); scene.add(im); }

  /* skate park */
  const con = new THREE.MeshStandardMaterial({ map: tex('conc_d', true), normalMap: tex('conc_n'), roughness: .8, color: 0xc4c2c6 }), cope = std(0xd23a5a, .4, .3);
  const quarter = (x, z, w, ry) => { const s = new THREE.Shape(); s.moveTo(0, 0); for (let i = 0; i <= 12; i++) { const a = i / 12 * 1.35; s.lineTo(2.6 * Math.sin(a), 2.6 * (1 - Math.cos(a))); } s.lineTo(3.8, 2.03); s.lineTo(3.8, 0); const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); put(g, con, x, .15, z, 0, ry); };
  quarter(62, 112, 20, 0); quarter(-2, 114, 16, Math.PI); solid(64, 66, 102, 122, 2); solid(-6, -4, 106, 122, 2);
  box(30, .4, 116, 9, .5, 2, con); box(30, .66, 115, 9, .05, .06, cope); solid(25.5, 34.5, 115, 117, .5); box(44, .32, 108, 6, .35, 3, con); solid(41, 47, 106.5, 109.5, .4);
  for (const x of [12, 18]) cyl(x, .5, 118, .03, .03, .7, cope, 8); box(15, .87, 118, 7, .06, .06, cope); sign('SOMERSET SKATE PARK', 30, 3.1, 131, 14, 1.6, Math.PI, '#101318', '#ffec3d', 1.5);
  // graffiti wall
  { const t = textTex((g, W, H) => { g.fillStyle = '#26242c'; g.fillRect(0, 0, W, H); const c = ['#ff2e63', '#08d9d6', '#ffe14d', '#7b2ff7', '#3ddc84']; for (let i = 0; i < 70; i++) { g.fillStyle = c[i % 5]; g.globalAlpha = .55; g.beginPath(); g.ellipse(rnd() * W, rnd() * H, 20 + rnd() * 90, 10 + rnd() * 40, rnd() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; g.font = 'italic 170px Anton, Impact'; g.lineWidth = 22; g.strokeStyle = '#0c0b10'; g.textAlign = 'center'; ['STEADY', 'BOM', 'PI PI'].forEach((s, i) => { const x = W * (.2 + i * .31); g.strokeText(s, x, H * .74); g.fillStyle = c[i]; g.fillText(s, x, H * .74); }); }, 2048, 256);
    const m = new THREE.Mesh(new THREE.BoxGeometry(34, 3, .3), new THREE.MeshStandardMaterial({ map: t, roughness: .8 })); m.position.set(30, 1.6, 131.5); m.receiveShadow = true; scene.add(m); solid(13, 47, 131.2, 131.8, 3); }

  /* small furniture */
  const bench = (x, z, ry = 0) => { box(x, .5, z, 2, .08, .5, wood, ry); for (const s of [-.8, .8]) box(x + Math.cos(ry) * s, .3, z - Math.sin(ry) * s, .08, .36, .44, STEEL, ry); };
  for (const x of [-54, -30, 6, 40, 66, -110, 118]) { bench(x, -14.5); bench(x + 4, 13.6); }
  for (const [x, z] of [[4, 96], [14, 96], [40, 97], [54, 97]]) bench(x, z);
  const bin = std(0x2f6b46, .5); for (const [x, z] of [[-58, 13], [28, 13], [-10, -13], [72, -13], [24, 92], [-70, 64]]) { cyl(x, .65, z, .28, .25, 1, bin, 16); cyl(x, 1.18, z, .31, .31, .08, DK, 16); posts.push({ x, z, r: .35 }); }
  // bus stop
  { const x = -46, z = 12.6; box(x, 2.9, z + 1.1, 11, .14, 2.6, slabM); box(x, 2.8, z + 1.1, 10, .05, .12, COOL); for (const a of [-5, 5]) cyl(x + a, 1.5, z + 2.1, .07, .07, 2.8, STEEL); box(x, .6, z + 1.9, 7, .08, .45, STEEL); sign('08121  Somerset Stn', x, 3.3, z - .2, 5, .55, Math.PI, '#0a7d4b', '#fff', 1.3, '"Barlow Condensed", Arial'); }
  // kopi cart
  { const x = 25, z = 15.8; box(x, .75, z, 2.6, 1.1, 1.2, std(0xb3202c, .4)); box(x, 1.34, z, 2.8, .08, 1.4, STEEL); for (const a of [-1.2, 1.2]) cyl(x + a, 1.9, z, .04, .04, 1.2, STEEL); box(x, 2.55, z, 3.2, .1, 1.9, std(0xffd34d, .5)); box(x, 2.47, z, 2.4, .05, .1, WARM); for (let i = 0; i < 5; i++) cyl(x - .9 + i * .4, 1.5, z - .2, .07, .055, .22, i % 2 ? std(0xc47b3e, .3) : WHITE, 12); sign('UNCLE KOPI · TEH PENG', x, 2.85, z - .98, 3.2, .5, Math.PI, '#fff3dc', '#7a1b12', 1.4); solid(x - 1.4, x + 1.4, z - .7, z + .7, 2.5); }
  // no-dancing signs and traffic lights
  for (const [x, z, r] of [[-12, 13, Math.PI], [36, 13, Math.PI], [8, 91, Math.PI], [-24, -13, 0]]) { cyl(x, 1.2, z, .035, .035, 2.2, STEEL, 8); for (const s of [0, Math.PI]) sign('NO DANCING $1000', x, 2.1, z + (s ? -.16 : .16), 1.1, .5, s, '#fff', '#c8102e', .9); }
  for (const [x, z] of [[-23, -9.4], [-17, 9.4], [57, -9.4], [63, 9.4]]) { cyl(x, 1.9, z, .06, .07, 3.6, DK, 8); box(x, 3.4, z, .34, .95, .3, DK); cyl(x, 3.12, z, .1, .1, .32, glow(0x2dff8a, 3), 10); posts.push({ x, z, r: .2 }); }
  flush(scene);
  return {
    update(t) { uniforms.uTime.value = t; for (const s of screens) { const i = Math.floor(t / 5 + s.o) % s.tx.length; if (s.m.material.map !== s.tx[i]) s.m.material.map = s.tx[i]; } }
  };
}

/* ---------- planar reflection for the wet ground ---------- */
export class Mirror {
  constructor(y = .08) { this.y = y; this.cam = new THREE.PerspectiveCamera(); this.rt = new THREE.WebGLRenderTarget(960, 540, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); uniforms.uMir.value = this.rt.texture; this.p = new THREE.Plane(); this.v = new THREE.Vector4(); this.q = new THREE.Vector4(); }
  size(w, h) { this.rt.setSize(Math.max(64, w >> 1), Math.max(64, h >> 1)); }
  render(r, scene, cam, hide) {
    const c = this.cam, y = this.y; cam.updateMatrixWorld();
    const p = V3().setFromMatrixPosition(cam.matrixWorld), f = V3(0, 0, -1).transformDirection(cam.matrixWorld), u = V3(0, 1, 0).transformDirection(cam.matrixWorld);
    c.position.set(p.x, 2 * y - p.y, p.z); c.up.set(u.x, -u.y, u.z); c.lookAt(p.x + f.x, 2 * y - p.y - f.y, p.z + f.z);
    c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix);
    uniforms.uMirM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // oblique near plane so nothing under the ground leaks in
    this.p.set(V3(0, 1, 0), -y).applyMatrix4(c.matrixWorldInverse); const P = c.projectionMatrix.elements, v = this.v.set(this.p.normal.x, this.p.normal.y, this.p.normal.z, this.p.constant), q = this.q;
    q.x = (Math.sign(v.x) + P[8]) / P[0]; q.y = (Math.sign(v.y) + P[9]) / P[5]; q.z = -1; q.w = (1 + P[10]) / P[14]; v.multiplyScalar(2 / v.dot(q)); P[2] = v.x; P[6] = v.y; P[10] = v.z + 1; P[14] = v.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    for (const g of grounds) g.visible = false; for (const h of hide) h.visible = false;
    const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt); r.clear(); r.render(scene, c); r.setRenderTarget(null); r.shadowMap.autoUpdate = sh;
    for (const g of grounds) g.visible = true; for (const h of hide) h.visible = true;
  }
}
