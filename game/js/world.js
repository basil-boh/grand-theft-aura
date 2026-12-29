// The Somerset block: roads, malls, wet ground, trees, street furniture, light-up.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STORES, addStore, buildStores, buildDecor } from './stores.js';
import { FOOT, HILL, OZ, SZ, OH, SH, KILL, GRANGE, PAVE, FULL, LOW, HALLS, inPoly } from './osm.js';

export const boxes = [];      // solid AABBs {x0,x1,z0,z1,h}
export const polys = [];      // solid polygons {pts,h,x0,x1,z0,z1}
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
${slabs === 3 ? `{ vec2 q=vW.xz/vec2(1.2,.6);q.x+=.5*mod(floor(q.y),2.);vec2 f=fract(q),fw=fwidth(vW.xz/vec2(1.2,.6))+.006;float j=smoothstep(0.,fw.x,f.x)*smoothstep(0.,fw.y,f.y);float l=dot(diffuseColor.rgb,vec3(.33));vec3 a=mix(vec3(.40,.37,.35),vec3(.34,.39,.43),step(23.,vW.x));diffuseColor.rgb=a*(.8+.3*h21(floor(q)))*(.75+l)*mix(.5,1.,j);}` : slabs ? `{ vec2 sz=${slabs === 2 ? 'vec2(.45,1.8)' : 'vec2(1.5,.75)'};vec2 sp=vW.xz/sz;sp${slabs === 2 ? '.y+=.5*mod(floor(sp.x),2.)' : '.x+=.5*mod(floor(sp.y),2.)'};vec2 si=floor(sp),sf=fract(sp),fw=fwidth(vW.xz/sz)+.004;float tone=h21(si);
 vec2 jn=smoothstep(vec2(0.),fw+.012,sf)*smoothstep(vec2(0.),fw+.012,1.-sf);
 vec3 lum=vec3(dot(diffuseColor.rgb,vec3(.33)));
 ${slabs === 2 ? 'vec3 sc=mix(vec3(.62,.50,.38),vec3(.34,.26,.20),step(.62,tone))*(.85+.3*h21(si+3.));' : `vec2 bp=vec2(vW.x+vW.z*.32,vW.z-vW.x*.12);float band=max(step(.90,fract(bp.x/9.)),step(.86,fract(bp.y/6.)));float dk=step(.80,h21(floor(vec2(bp.x/3.,bp.y/2.))));
 vec3 sc=mix(vec3(.46,.48,.55),vec3(.24,.25,.30),dk);sc=mix(sc,vec3(.86,.87,.92),band)*(.86+.28*tone);`}
 diffuseColor.rgb=mix(sc*.55,sc*(lum*1.6+.35),jn.x*jn.y)*mix(1.,.6,gPud);}` : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor*.75,.06,gPud);')
      .replace('#include <normal_fragment_maps>', 'vec3 flatN=normal;\n#include <normal_fragment_maps>\nvec3 bumpN=normal;normal=normalize(mix(normal,flatN,gPud*.93));')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ // warm pools of light under every street lamp, on the same 24 m grid the lamps stand on
 float oz=vW.x<-143.?-10.+.135*(vW.x+143.):vW.x<-22.?.083*(vW.x+22.):vW.x<72.?0.:-.064*(vW.x-72.);float zo=vW.z-oz,zs=vW.z-(102.-.13*vW.x);
 float lx=abs(mod(vW.x+12.,24.)-12.);float a=0.;
 float r0=length(vec2(lx,zo+7.2));a+=1./(1.+r0*r0*.045);
 r0=length(vec2(lx,zo-7.2));a+=1./(1.+r0*r0*.045);
 r0=length(vec2(lx,zs+5.9));a+=1./(1.+r0*r0*.05);
 r0=length(vec2(lx,zs-5.9));a+=1./(1.+r0*r0*.05);
 totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.82,.62)*a*1.45;
 for(int i=0;i<3;i++){vec2 c=i==0?vec2(0.,140.):i==1?vec2(17.,144.):vec2(34.,140.);r0=length(vW.xz-c);totalEmissiveRadiance+=diffuseColor.rgb*vec3(.86,.93,1.)*1.7/(1.+r0*r0*.02);}
 for(int i=0;i<3;i++){vec2 c=i==0?vec2(4.,-22.):i==1?vec2(3.,-36.):vec2(-1.,-54.);r0=length(vW.xz-c);totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.72,.42)*1.6/(1.+r0*r0*.05);}
${slabs === 3 ? 'totalEmissiveRadiance+=diffuseColor.rgb*.75;' : ''}
 // spill from shopfronts
 float sp=exp(-max(0.,13.5-abs(zo))*.28)*step(abs(zo),15.);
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
 diffuseColor.rgb=mix(fc,uStyle==2?vec3(.02):vec3(.30,.36,.44),gGl);if(uStyle==2)gRoom=pow(max(gRoom,0.),vec3(1.35))*1.25;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(.72,uStyle==2?.16:.07,gGl);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=(uStyle==2?.12:.72)*gGl;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance+=gRoom*gGl;
if(uStyle==1)totalEmissiveRadiance+=fc*(1.-gGl)*.34*step(.7,h21(gid+4.));`);
  };
  return m;
}
const std = (c, r = .7, m = 0, e) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...e });
const glow = (c, k = 3) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });

/* ---------- placement frames: detailed sets are modelled square, then dropped onto their surveyed position ---------- */
let XF = null; const frames = new Map(), mat4 = () => new THREE.Matrix4();
const frame = (lx, lz, wx, wz, ry = 0) => mat4().makeTranslation(wx, 0, wz).multiply(mat4().makeRotationY(ry)).multiply(mat4().makeTranslation(-lx, 0, -lz));
export const ATR = frame(21, 21, -1.5, 13.3), STREET = frame(45.2, 41, 22.7, 53.9, .1236), LINKW = frame(16, 53.5, -34.2, 57, Math.PI / 2), TUBEF = frame(32, 0, -6.2, -3.3, .591), EMER = frame(33, -20.85, -23.5, -13.15);
export const at = (F, x, z) => { const v = new THREE.Vector3(x, 0, z).applyMatrix4(F); return [v.x, v.z]; };
const within = (F, fn) => { const o = XF; XF = F; fn(); XF = o; };
const framed = root => ({ add(...o) { if (!XF) return root.add(...o); let g = frames.get(XF); if (!g) { g = new THREE.Group(); XF.decompose(g.position, g.quaternion, g.scale); root.add(g); frames.set(XF, g); } g.add(...o); } });
export const addPoly = (pts, h) => polys.push({ pts, h, carve: h === 30, x0: Math.min(...pts.map(p => p[0])), x1: Math.max(...pts.map(p => p[0])), z0: Math.min(...pts.map(p => p[1])), z1: Math.max(...pts.map(p => p[1])) });
const solidAt = (x0, x1, z0, z1, h) => XF ? addPoly([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(p => at(XF, ...p)), h) : boxes.push({ x0, x1, z0, z1, h });
const post = o => { if (XF) [o.x, o.z] = at(XF, o.x, o.z); posts.push(o); }, spot = v => { if (XF) v.applyMatrix4(XF); lampSpots.push(v); };

/* ---------- static batching ---------- */
const batch = new Map();
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), EU = new THREE.Euler(), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export function put(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  M4.compose(V3(x, y, z), Q.setFromEuler(EU.set(rx, ry, rz)), V3(s, s, s)); g.applyMatrix4(M4); if (XF) g.applyMatrix4(XF);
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
/* arbitrary pavement polygon with world-metre UVs, and its kerb */
function polySlab(pts, y, mat, kerb) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], -p[1])))); g.rotateX(-Math.PI / 2); g.translate(0, y, 0);
  const p = g.attributes.position, uv = g.attributes.uv, s = mat.userData.scale || 3; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / s, p.getZ(i) / s); put(g, mat);
  if (kerb) pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); box((a[0] + b[0]) / 2, y / 2, (a[1] + b[1]) / 2, L + .1, y + .01, .24, kerb, -Math.atan2(b[1] - a[1], b[0] - a[0])); });
}
/* edges of a footprint with outward normals */
function edges(pts) { let A = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; A += p[0] * q[1] - q[0] * p[1]; }); const s = A > 0 ? 1 : -1; return pts.map((a, i) => { const b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / L * s, -(b[0] - a[0]) / L * s]; return { a, b, L, n, ry: Math.atan2(n[0], n[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; }); }
const hallWall = new THREE.MeshStandardMaterial({ roughness: .55, emissive: 0xffffff, emissiveIntensity: .2 }); { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#b9ac9a'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(${i % 2 ? '255,245,225' : '80,66,50'},.05)`; g.fillRect((i * 97) % 256, (i * 57) % 251, 14 + i % 30, 2); } g.fillStyle = '#6d6356'; g.fillRect(0, 0, 256, 3); g.fillRect(0, 0, 3, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 1.4, 1 / 1.4); t.anisotropy = 8; hallWall.map = hallWall.emissiveMap = t; }
const ADS = [['JAWLINE GYM', 'CHEW HARDER, BRO', '#101418', '#d13b2f'], ['BTO BAKERY', 'READY IN 5 YEARS', '#f3dfc0', '#8a4a22'], ['AURA LOAN', 'TERMS VERY JIALAT', '#123a63', '#f0b429'], ['HAWKER HERO', 'CHOPE WITH HONOUR', '#c23b2a', '#fff1d0'], ['MRT YOGA', 'STRETCH DURING FAULT', '#1f6b5a', '#e9f4da'], ['COLD AIRCON', 'BRING JACKET', '#cfe6f2', '#1c4f7a'], ['ERP PERFUME', 'SMELLS EXPENSIVE', '#2a1f3d', '#e6b8d0']], adMat = []; let adN = 0;
function adverts(a, b, n) { within(null, () => lightBoxes(a, b, n)); }
function lightBoxes(a, b, n) { // light boxes wherever a wall is left over between shops
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L; pieces(a, b, .15, 4.35, (s0, s1, h0) => { if (h0 > 1 || s1 - s0 < 2.2) return; const k = Math.max(1, Math.round((s1 - s0) / 4.2)); for (let i = 0; i < k; i++) { const s = s0 + (i + .5) * (s1 - s0) / k, i0 = adN++ % ADS.length, [t, u, bg, fg] = ADS[i0], ry = Math.atan2(n[0], n[1]), x = a[0] + tx * s, z = a[1] + tz * s;
    adMat[i0] ??= new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 1.15, 1.15), map: textTex((g, W, H) => { const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0, bg); q.addColorStop(1, fg); g.fillStyle = bg; g.fillRect(0, 0, W, H); g.globalAlpha = .35; g.fillStyle = q; g.fillRect(0, 0, W, H); g.globalAlpha = .9; g.fillStyle = fg; g.beginPath(); g.arc(W * .5, H * .44, W * .3, 0, 7); g.fill(); g.globalAlpha = 1; g.fillStyle = bg; for (let j = 0; j < 5; j++) { g.beginPath(); g.ellipse(W * .5, H * .44, W * (.25 - j * .05), W * (.06 + (j + i0) % 3 * .06), j * .62 + i0, 0, 7); j % 2 ? g.fill() : (g.lineWidth = 9, g.strokeStyle = bg, g.stroke()); } g.textAlign = 'center'; g.fillStyle = fg; let z = H * .11; do { g.font = `${z}px Anton, Impact`; z *= .95; } while (g.measureText(t).width > W * .86); g.fillText(t, W / 2, H * .15); g.font = `600 ${H * .05}px "Barlow Condensed", Arial`; g.fillText(u, W / 2, H * .82); g.fillText('LEVEL 4 · BESIDE THE TOILET', W / 2, H * .92); }, 384, 576) });
    const m = new THREE.PlaneGeometry(1.5, 2.25); put(m, adMat[i0], x + n[0] * .09, 1.85, z + n[1] * .09, 0, ry, 0); box(x + n[0] * .04, 1.85, z + n[1] * .04, 1.62, 2.37, .07, DK, ry); } });
}
const lerp2 = (a, b, k) => a + (b - a) * k;
/* openings: the toob through both frontages, and the Emerald Hill escalator hall */
const OPEN = [{ x: 5.17, z: 13.65, hw: 4, y0: 6.95, y1: 13.65 }, { x: -12.8, z: -13.12, hw: 4, y0: 6.95, y1: 13.65 }, { x: -7, z: -25.2, hw: 1.62, y0: 0, y1: 6 }];
/* split a wall (world a to b) around openings and walk-in shops */
function pieces(a, b, y0, y1, emit) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, hs = []; for (const o of OPEN.concat(STORES.map(S => ({ x: S.x, z: S.z, hw: S.w / 2, y0: 0, y1: 4.35 })))) { const dx = o.x - a[0], dz = o.z - a[1], c = dx * tx + dz * tz; if (Math.abs(dx * tz - dz * tx) < .35 && c > 0 && c < L && o.y0 < y1 && o.y1 > y0) hs.push([Math.max(0, c - o.hw), Math.min(L, c + o.hw), Math.max(y0, o.y0), Math.min(y1, o.y1)]); }
  const put = (s0, s1, h0, h1) => { if (s1 - s0 > .01 && h1 - h0 > .01) emit(s0, s1, h0, h1); }; let s = 0; for (const [l, k, h0, h1] of hs.sort((p, q) => p[0] - q[0])) { put(s, l, y0, y1); put(l, k, y0, h0); put(l, k, h1, y1); s = k; } put(s, L, y0, y1);
}
function edgeWall(e, y0, y1, mat) {
  const t = [e.n[1], -e.n[0]], f = (e.b[0] - e.a[0]) * t[0] + (e.b[1] - e.a[1]) * t[1] > 0, a = f ? e.a : e.b, b = f ? e.b : e.a, g = new THREE.BufferGeometry(), P = [], U = [], N = [], u0 = a[0] * t[0] + a[1] * t[1];
  pieces(a, b, y0, y1, (s0, s1, h0, h1) => { for (const [s, y] of [[s0, h0], [s1, h0], [s1, h1], [s0, h0], [s1, h1], [s0, h1]]) { P.push(lerp2(a[0], b[0], s / e.L), y, lerp2(a[1], b[1], s / e.L)); U.push(Math.round(u0 / 6) * 6 + s, y - y0); N.push(e.n[0], 0, e.n[1]); } });
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); put(g, mat);
}
const cap = (pts, y, mat) => { const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], -p[1])))); g.rotateX(-Math.PI / 2); put(g, mat, 0, y, 0); };
/* facade quads: u runs along the wall tangent in metres */
function walls(x0, x1, z0, z1, y0, y1, mat, faces = 'nsew') {
  const quad = (a, b, n) => {
    const t = [n[2], 0, -n[0]], g = new THREE.BufferGeometry(), P = [], U = [], N = [];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), W = q => XF ? at(XF, ...q) : q; pieces(W(a), W(b), y0, y1, (s0, s1, h0, h1) => { for (const [s, y] of [[s0, h0], [s1, h0], [s1, h1], [s0, h0], [s1, h1], [s0, h1]]) { const q = [lerp2(a[0], b[0], s / L), lerp2(a[1], b[1], s / L)]; P.push(q[0], y, q[1]); U.push(q[0] * t[0] + q[1] * t[2], y - y0); N.push(...n); } }); if (!P.length) return;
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
  for (const [x, z] of list) post({ x, z, r: .45 });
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
  scene = framed(scene);
  const WL = glow(0xf2f6ff, 3.2), WHT = std(0xe6e9f2, .35, .1), BLACK = std(0x0c0d10, .3, .4), P = Math.PI;
  for (const s of [1, -1]) within(s > 0 ? ATR : EMER, () => { // both frontages
    const f = s * 20.85, ry = s > 0 ? P : 0, o = d => f - s * d;
    letters([['orchard', '#ffffff'], ['getaway', 'rainbow']], s > 0 ? 35.6 : 31, 6.95, o(3.05), 13, 1.7, ry, { k: 2.3 });
    letters([['orchard', '#ffffff'], ['getaway', 'rainbow']], 32, 4.0, o(.08), 8.4, 1.05, ry, { k: 2.2 });
    for (const x of [26.6, 37.4]) { const t = textTex((g, W, H) => { g.fillStyle = '#d8231f'; g.fillRect(0, 0, W, H * .74); g.fillStyle = '#0c7a4d'; g.fillRect(0, H * .74, W, H * .26); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(W * .24, H * .1, W * .52, H * .46, W * .12); g.fill(); g.fillStyle = '#d8231f'; g.fillRect(W * .31, H * .19, W * .38, H * .17); for (const q of [.36, .64]) { g.beginPath(); g.arc(W * q, H * .47, W * .04, 0, 7); g.fill(); } g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.moveTo(W * .34, H * .57); g.lineTo(W * .24, H * .68); g.moveTo(W * .66, H * .57); g.lineTo(W * .76, H * .68); g.stroke(); g.fillStyle = '#fff'; g.font = `800 ${H * .2}px Arial`; g.textAlign = 'center'; g.fillText('MRT', W / 2, H * .94); }, 256, 320); const m = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.3), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.4, 1.4, 1.4) })); m.position.set(x, 4.0, o(.1)); m.rotation.y = ry; scene.add(m); }
    for (let i = 0; i < 6; i++) box(24 + i * 3.6, 5.4, o(1.7), 3.9, .05, .07, WL, (i % 2 ? .5 : -.5)); box(33, 5.72, o(3.2), 24, .07, .07, WL); box(33, 6.05, o(3.1), 24, .5, .12, BLACK);
    // back-lit fashion posters
    for (const [x, seed] of s > 0 ? [[41, 5]] : [[24.6, 1]]) { const t = textTex((g, W, H) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#f6d58c'); gr.addColorStop(1, '#c98a3c'); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.fillStyle = '#5a3a18'; g.font = `600 ${H * .075}px "Barlow Condensed", Arial`; g.textAlign = 'center'; g.fillText(seed > 2 ? 'NEW SEASON  ·  SAME BTO QUEUE' : 'EMPOWERING WALKERS SINCE 1965', W / 2, H * .11); for (let i = 0; i < 6; i++) { const x = W * (.13 + i * .148), h = H * (.5 + ((i * seed) % 3) * .05); g.fillStyle = ['#2a2230', '#3c2b2b', '#1d2633'][i % 3]; g.beginPath(); g.arc(x, H - h, H * .048, 0, 7); g.fill(); g.beginPath(); g.roundRect(x - W * .05, H - h + H * .06, W * .1, H * .27, 14); g.fill(); g.fillRect(x - W * .036, H - h + H * .28, W * .03, H * .5); g.fillRect(x + W * .008, H - h + H * .28, W * .03, H * .5); } }, 768, 512); const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.25, 1.2, 1.1) })); m.position.set(x, 9.4, o(.12)); m.rotation.y = ry; scene.add(m); box(x, 9.4, o(.02), 6.3, 4.3, .12, BLACK); }
  });
  /* the tube */
  XF = TUBEF;
  const { x: X, y: Y } = TUBE, R = 3.15, C = Y + 2.05, len = 41.8;
  const tg = new THREE.CylinderGeometry(R, R, len, 40, 1, true, 0, P * 2); tg.rotateX(P / 2); const tm = new THREE.Mesh(tg, new THREE.MeshPhysicalMaterial({ color: 0x6f93a0, roughness: .03, metalness: .2, transparent: true, opacity: .17, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 })); tm.position.set(X, C, 0); scene.add(tm);
  const belly = new THREE.CylinderGeometry(R + .02, R + .02, len, 24, 1, true, -P * .29, P * .58); belly.rotateX(P / 2); put(belly, BLACK, X, C, 0);
  const rib = new THREE.TorusGeometry(R - .03, .06, 8, 40); for (let z = -20; z <= 20; z += 2) put(rib, WHT, X, C, z); for (const a of [.35, P - .35]) box(X + Math.cos(a) * R * .985, C + Math.sin(a) * R * .985, 0, .06, .06, len, WHT);
  const col = (x0, z0, x1, z1) => { const a = V3(x0, Y, z0), b = V3(x1, Y + 3.9, z1), d = b.clone().sub(a), g = new THREE.CylinderGeometry(.13, .15, d.length(), 14); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize())); const m = a.add(b).multiplyScalar(.5); put(g, WHT, X + m.x, m.y, m.z); };
  for (let z = -18; z <= 18; z += 4) for (const s of [-1, 1]) { col(s * 2.35, z, s * 1.75, z + 1.5); col(s * 2.35, z + .4, s * 1.75, z - 1.1); } for (const s of [-1, 1]) { box(X + s * 1.75, Y + 3.95, 0, .3, .26, len, WHT); box(X + s * 2.42, Y + .05, 0, .05, .06, len, WL); box(X + s * 2.42, Y + 1.12, 0, .05, .05, len, STEEL); box(X + s * 2.42, Y + .58, 0, .02, 1.05, len, gl); }
  { // colour ticks along the skirting, like the real one
    const cs = [0xff4a4a, 0xffd34a, 0x4ad0ff, 0xffffff]; const ms = cs.map(c => glow(c, 2)); for (let i = 0; i < 80; i++) box(X + 2.36, Y + .06, -20 + i * .5, .05, .05, .34, ms[i % 4]); }
  const LOC = `vec2 loc(vec2 p){p-=vec2(-6.2,-3.3);return vec2(${Math.cos(.591).toFixed(5)}*p.x-${Math.sin(.591).toFixed(5)}*p.y+32.,${Math.sin(.591).toFixed(5)}*p.x+${Math.cos(.591).toFixed(5)}*p.y);}`;
  const sh = (fs) => new THREE.ShaderMaterial({ uniforms: { uTime: uniforms.uTime }, vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: `varying vec3 w;uniform float uTime;${NOISE}${WAVE}${LOC}${fs}`, side: THREE.DoubleSide });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(3.2, len).rotateX(P / 2), sh('void main(){gl_FragColor=vec4(waveC(loc(w.xz),uTime)*1.05,1.);}')); ceil.position.set(X, Y + 4.05, 0);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(5, len).rotateX(-P / 2), sh(`void main(){vec3 v=normalize(w-cameraPosition),r=reflect(v,vec3(0.,1.,0.));float t=${(4.05).toFixed(2)}/max(r.y,.02);vec3 h=w+r*t;h.xz=loc(h.xz);vec2 wl=loc(w.xz);float fr=.14+.72*pow(1.-clamp(-v.y,0.,1.),2.2);
   float in_=smoothstep(1.66,1.55,abs(h.x-32.));vec2 q=fract(wl/vec2(1.25,1.25));float j=step(.008,q.x)*step(.008,q.y);float side=smoothstep(.3,.0,abs(fract(h.z/4.)-.5)-.18)*.16;
   vec3 c=vec3(.045,.05,.085)*(.8+.3*vn(wl*3.))+waveC(h.xz,uTime)*in_*fr*.8+vec3(.35,.4,.75)*side*(1.-in_)*fr;gl_FragColor=vec4(c*mix(.6,1.,j),1.);}`)); fl.position.set(X, Y, 0); scene.add(ceil, fl);
  for (const z of [-18.6, 18.6]) for (const r of [0, P]) { letters([['the ', '#ffffff', .55], ['toob', 'rainbow', 1.2], ['  viewing gallery', '#ffffff', .5]], X, Y + 3.25, z + (r ? -.09 : .09), 3.2, .5, r, { bg: '#07070a', k: 1.5 }); }
  for (const z of [-15, -5, 5, 15]) { const p = V3(X, Y + 3.5, z); p.c = 0x86a4ff; spot(p); }
  XF = LINKW; /* linkway: the 313 stretch of Discovery Walk, kiosks along its south wall */
  const PAN = std(0x8d8f93, .28, .75); box(16, 7.15, 53.5, 10, .14, 65, PAN); for (let z = 22; z < 86; z += 3) { box(16, 6.95, z, 10, .3, .14, STEEL); for (const x of [13, 19]) cyl(x, 7.05, z + 1.5, .12, .12, .04, WL, 12); } for (const z of [21.1, 85.9]) box(16, 6.4, z, 10, 1.9, .3, BLACK); for (const x of [10.95, 21.05]) box(x, 6.3, 53.5, .1, 1.9, 65, PAN);
  letters([['orchard', '#ffffff'], ['getaway', 'rainbow']], 16, 6.35, 20.9, 7, .95, P, { k: 2 }); letters([['313 ', '#ff4b6b'], ['linkway', '#ffffff']], 16, 6.35, 86.1, 7.6, .9, 0, { k: 1.8 });
  for (const [z, p] of [[33, [['orchard', '#ffffff'], ['getaway', 'rainbow']]], [60, [['orchid', '#ffffff'], ['central', '#ff5b45']]], [76, [['orchard', '#ffffff'], ['getaway', 'rainbow']]]]) for (const r of [0, P]) letters(p, 16, 4.25, z + (r ? -.09 : .09), 3.4, .5, r, { bg: '#08080b', k: 1.5 }); for (const z of [33, 60, 76]) for (const s of [-1.2, 1.2]) cyl(16 + s, 5.7, z, .015, .015, 2.4, STEEL, 6);
  const fb = []; for (let k = 0; k < 10; k++) for (let z = 22; z < 85; z += .3) { const L = .5 + .45 * Math.sin(z * .7 + k) ** 2 + rnd() * .3; for (let y = 0; y < L; y += .15) fb.push([12 + k * .9 + (rnd() - .5) * .12, 6.82 - y, z + (rnd() - .5) * .12]); }
  { const im = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.021, 0), new THREE.MeshBasicMaterial(), fb.length), c = new THREE.Color(); fb.forEach((p, i) => { im.setMatrixAt(i, M4.makeTranslation(...p)); im.setColorAt(i, c.set(rnd() < .1 ? 0x5f86ff : 0xfff0cf).multiplyScalar(2.2 + rnd() * 3.4)); }); im.computeBoundingSphere(); scene.add(im); }
  for (const z of [25, 36, 47, 58, 69, 80]) { const p = V3(16, 6, z); p.c = 0xfff0d8; spot(p); }
  // food kiosks against the 313 wall
  const K = [['MISS PHO GOOD', '#39ff6a', 27.5], ['TIM HOTEH', '#ff4a4a', 36], ['DON\'T JUDGE 7-11PM', '#ff9a3d', 44.6], ['MUJI-CAN', '#ffd7a8', 63], ['KOI FISH THÉ', '#7fe0c0', 73]];
  for (const [n, c, z] of K) { for (let i = 0; i < 24; i++) box(11.16, 2.5, z - 2.9 + i * .25, .12, 4.4, .13, wood); box(12, .75, z, 1.1, 1.15, 5.2, BLACK); box(12, 1.36, z, 1.25, .07, 5.4, slabM); box(11.4, 2.5, z, .1, .9, 4.6, glow(0xffdba8, .9)); box(12.2, 3.5, z, 1.7, .1, 5.8, BLACK); box(12.95, 3.42, z, .06, .05, 5.6, glow(c, 2.4)); letters([[n, c]], 13.08, 4.05, z, 4.6, .8, P / 2, { k: 2.6 }); solid(11, 12.7, z - 2.7, z + 2.7, 2); }
  for (const z of [31.8, 40.3, 68, 78]) { for (let i = 0; i < 3; i++) cyl(13.6, .65, z - 1.6 + i * 1.6, .03, .03, 1, STEEL, 10); box(13.6, 1.13, z, .06, .06, 3.3, STEEL); box(13.6, .7, z, .04, .04, 3.3, STEEL); post({ x: 13.6, z, r: .15 }); }
  XF = null; /* kerbside: street signs, bollards */
  const flat = (draw, w, h, x, y, z, k = 1) => { for (const r of [0, P]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: textTex(draw, 1024, Math.round(1024 * h / w)), roughness: .45, emissive: 0xffffff, emissiveIntensity: .32 * k })); m.material.emissiveMap = m.material.map; m.position.set(x, y, z + (r ? -.045 : .045)); m.rotation.y = r; scene.add(m); } box(x, y, z, w + .06, h + .05, .07, STEEL); };
  const road = n => (g, W, H) => { g.fillStyle = '#0d5b3c'; g.fillRect(0, 0, W, H); g.fillStyle = '#f4f4ee'; fit(g, n, W, H, '"Barlow Condensed", Arial'); };
  const keep = (g, W, H) => { g.fillStyle = '#1440b8'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; for (const x of [.16, .5, .84]) g.fillRect(W * x - 12, H * .1, 24, H * .38); g.textAlign = 'center'; g.font = `700 ${H * .24}px Arial`; g.fillText('↑', W * .33, H * .38); g.fillText('↓', W * .67, H * .38); g.font = `600 ${H * .15}px "Barlow Condensed", Arial`; g.fillText('Keep Left', W / 2, H * .7); g.fillText('While Crossing', W / 2, H * .88); };
  for (const [x, z, n, k] of [[-4.6, OZ(-5) + 8.9, 'ORCHARD RD', 1], [180, OZ(180) + 8.9, 'ORCHARD RD', 1], [-13, OZ(-13) - 8.9, 'ORCHARD RD', 1], [-170, OZ(-170) + 8.9, 'GRANGE RD', 0], [188, 4.4, 'KILLINEY RD', 0], [9, -10.4, 'EMERALD HILL', 0], [-14, SZ(-14) - 7.7, 'SOMERSET RD', 1], [150, SZ(150) - 7.7, 'SOMERSET RD', 0], [117.6, -13, 'CUPPAGE RD', 0]]) { cyl(x, 1.75, z, .055, .055, 3.3, STEEL, 12); box(x, .2, z, .34, .1, .34, STEEL); flat(road(n), 1.35, .3, x + .72, 2.55, z); if (k) flat(keep, .78, .92, x + .44, 3.25, z); post({ x, z, r: .12 }); }
  for (let x = -96; x < 180; x += 2.6) for (const s of [1, -1]) { const z = OZ(x) + s * 8.75; if (Math.abs(x + 8.5) < 3 || Math.abs(x - 184) < 3 || (s < 0 && Math.abs(x - 121) < 6) || Math.abs(((x % 24) + 24) % 24) < .7) continue; cyl(x, .62, z, .085, .085, .95, STEEL, 14); cyl(x, 1.1, z, .09, .085, .03, WHT, 14); }
}

/* ---------- escalators: s runs in metres from the top landing (0) to the foot (L) ---------- */
export const BELT = 1.35, STEP = .4, ESC = [{ x: 16.2, z: 17.3, dx: 0, dz: 1, up: true }, { x: 17.7, z: 17.3, dx: 0, dz: 1, up: false }, { x: -14.4, z: -24.4, dx: 1, dz: 0, up: true }, { x: -14.4, z: -25.9, dx: 1, dz: 0, up: false }].map(e => ({ ...e, L: 12.4 }));
const FLAT = .8; export const escY = (e, s) => 8.25 - 8.1 * Math.min(1, Math.max(0, (s - FLAT) / (e.L - 2 * FLAT)));
export const escStep = (e, s, t) => { const o = (e.up ? -1 : 1) * BELT * t, c = Math.round((s - o) / STEP) * STEP + o; return escY(e, c); }; // height of the tread under s
let moveSteps = () => { }, storeTick = () => { };
function escalators(scene) {
  const P = Math.PI, lit = (c, e = .3, r = .5, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: c, emissiveIntensity: e }), LINE = glow(0xfff4e2, 3), PALE = lit(0xe3dfd6, .3, .5), STONE = lit(0xb9ab98, .22, .6), FLOOR = lit(0x6f7176, .2, .35), BLACK = std(0x0c0d10, .3, .4), RUB = std(0x101114, .55), STEELY = lit(0x8d9298, .12, .3, .7);
  const gl = new THREE.MeshPhysicalMaterial({ color: 0xbfd8e2, roughness: .04, metalness: 0, transparent: true, opacity: .2, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 });
  // one side profile, extruded across the escalator
  const strip = (e, lo, hi, w, off, mat, pad = .35) => { const ss = [-pad, FLAT, e.L - FLAT, e.L + pad], sh = new THREE.Shape(ss.map(s => new THREE.Vector2(s, escY(e, s) + lo)).concat([...ss].reverse().map(s => new THREE.Vector2(s, escY(e, s) + hi)))), g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false }); g.translate(0, 0, off - w / 2); put(g, mat, e.x, 0, e.z, 0, -Math.atan2(e.dz, e.dx)); };
  for (const e of ESC) {
    strip(e, -.85, -.32, 1.36, 0, BLACK, .1);
    for (const k of [-1, 1]) { strip(e, -.4, .1, .13, k * .61, STEELY); strip(e, .1, .13, .05, k * .6, LINE); strip(e, .13, .95, .025, k * .62, gl); strip(e, .95, 1.04, .09, k * .62, RUB, .5); }
    for (const s of [-.12, e.L + .12]) box(e.x + e.dx * s, escY(e, s) + .012, e.z + e.dz * s, e.dx ? .62 : 1.08, .03, e.dx ? 1.08 : .62, STEELY); // comb plates
  }
  { // the moving steps
    const tread = textTex((g, W, H) => { g.fillStyle = '#4a4d52'; g.fillRect(0, 0, W, H); g.fillStyle = '#1d1f23'; for (let x = 0; x < W; x += 8) g.fillRect(x, 0, 3, H); g.fillStyle = '#e8b800'; g.fillRect(0, 0, W, 9); g.fillRect(0, H - 9, W, 9); g.fillRect(0, 0, 14, H); g.fillRect(W - 14, 0, 14, H); }, 512, 200), rise = textTex((g, W, H) => { g.fillStyle = '#34373c'; g.fillRect(0, 0, W, H); g.fillStyle = '#15171a'; for (let x = 0; x < W; x += 8) g.fillRect(x, 0, 3, H); }, 512, 150);
    const m = t => new THREE.MeshStandardMaterial({ map: t, roughness: .45, metalness: .35, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .22 }), R = m(rise), n = Math.round(ESC[0].L / STEP), geo = new THREE.BoxGeometry(1.06, .36, STEP - .006); geo.translate(0, -.18, 0);
    const im = new THREE.InstancedMesh(geo, [R, R, m(tread), R, R, R], n * ESC.length); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.receiveShadow = true; scene.add(im);
    const M = new THREE.Matrix4(), q = ESC.map(e => new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), Math.atan2(e.dx, e.dz))), p = V3(), one = V3(1, 1, 1);
    moveSteps = t => { ESC.forEach((e, k) => { const o = (e.up ? -1 : 1) * BELT * t; for (let i = 0; i < n; i++) { const s = (((i * STEP + o) % e.L) + e.L) % e.L; im.setMatrixAt(k * n + i, M.compose(p.set(e.x + e.dx * s, escY(e, s), e.z + e.dz * s), q[k], one)); } }); im.instanceMatrix.needsUpdate = true; }; moveSteps(0);
  }
  boxes.push({ x0: 15.5, x1: 18.4, z0: 17.3, z1: 29.55, h: 2.6 }, { x0: -7.2, x1: -2.15, z0: -26.6, z1: -23.7, h: 2.6 });
  const plate = (pts, hole, d, mat, x, y, z) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); s.holes.push(new THREE.Path(hole.map(p => new THREE.Vector2(...p)))); put(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), mat, x, y, z); }, ell = (cx, lim = -99) => Array.from({ length: 48 }, (_, i) => { const a = i / 48 * P * 2; return [Math.max(lim, cx + Math.cos(a) * 3.76), 10.3 + Math.sin(a) * 3.13]; });
  /* orchardgetaway landing: a bridge behind the frontage, open to the toob */
  plate([[2, 4.35], [8.95, 4.35], [8.95, 13.65], [2, 13.65]], ell(5.27, 2.06), .3, STONE, 0, 0, 13.65); box(13.97, 9, 13.8, 10.05, 9.3, .3, STONE); plate([[.9, 6.8], [9.45, 6.8], [9.45, 13.8], [.9, 13.8]], ell(5.1), .16, BLACK, 0, 0, 13.36);
  box(10.5, 8.09, 15.62, 17, .3, 3.36, FLOOR); box(10.5, 7.9, 17.32, 17, .5, .1, PALE); box(8.72, 7.93, 17.39, 13.4, .06, .03, LINE); box(8.72, 8.8, 17.28, 13.4, 1.05, .03, gl); box(8.72, 9.35, 17.28, 13.4, .06, .08, STEELY); for (let x = 2.2; x < 15.5; x += 2.2) box(x, 8.8, 17.28, .05, 1.1, .06, STEELY);
  for (const r of [0, P]) letters([['↑ the ', '#ffffff', .7], ['toob', 'rainbow', 1.1]], 16.95, 3.6, 29.7 + (r ? -.09 : .09), 2.6, .56, r, { bg: '#07070a', k: 1.5 }); for (const x of [15.7, 18.2]) cyl(x, 4.9, 29.7, .015, .015, 2.2, STEEL, 6);
  /* Emerald Hill side: the toob runs into a lit hall, and the escalators come out on the walkway */
  plate([[-17.05, 6.8], [-8.55, 6.8], [-8.55, 13.8], [-17.05, 13.8]], ell(-12.75), .16, BLACK, 0, 0, -13.14);
  { const R = 3.24, g = new THREE.CylinderGeometry(R, R, 1, 40, 1, true); g.rotateX(P / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) > 0 ? (-13.2 + 3.3 + Math.sin(.591) * p.getX(i)) / Math.cos(.591) : -20.6); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: .6, side: THREE.BackSide, emissive: 0x2b3350, emissiveIntensity: .5 })); m.position.set(-6.2, 10.3, -3.3); m.rotation.y = .591; scene.add(m); }
  within(TUBEF, () => { box(27.75, 10.1, -20.6, 3.5, 4.2, .16, STONE); box(36, 10.1, -20.6, 3, 4.2, .16, STONE); box(32, 12.5, -20.6, 5.2, 1.3, .16, STONE); });
  cap([[-22.5, -17.1], [-14.35, -22.6], [-14.35, -26.85], [-22.5, -26.85]], 8.235, FLOOR); { const g = new THREE.ShapeGeometry(new THREE.Shape([[-22.5, -17.1], [-13, -23.6], [-6.9, -23.6], [-6.9, -26.9], [-22.5, -26.9]].map(p => new THREE.Vector2(...p)))); g.rotateX(P / 2); put(g, PALE, 0, 11.9, 0); }
  const WALL = std(0x9a8f80, .7, 0, { emissive: 0x9a8f80, emissiveIntensity: .13 }), WOOD = std(0x6b3a22, .6, 0, { emissive: 0x6b3a22, emissiveIntensity: .2 }); box(-22.5, 10, -22, .16, 4, 10, WALL); box(-14.7, 6, -26.95, 15.6, 12, .16, WALL); box(-10.3, 6, -23.5, 6.8, 12, .16, WALL); for (let x = -22.3; x < -14.6; x += .3) box(x, 10, -26.84, .14, 3.6, .08, WOOD); box(-7.15, 8.95, -25.2, .16, 5.9, 3.4, STONE); box(-14.45, 4, -25.2, .1, 8.2, 3.4, STONE); box(-10.6, .13, -25.2, 7.4, .06, 3.4, FLOOR);
  for (const x of [-20.5, -18.3, -16.1, -13.9, -11.7, -9.5]) box(x, 11.86, -25.2, .14, .05, 2.6, LINE); for (const x of [-20, -16.6]) spotAt(x, 11.4, -24.8, 0x3d3830); spotAt(-9.6, 11.2, -25.2, 0x3d3830); spotAt(-3.4, 4.6, -25.2); spotAt(12, 11.6, 16);
  letters([['the ', '#ffffff', .55], ['toob', 'rainbow', 1.2], ['  viewing gallery', '#ffffff', .5]], -18.2, 10.4, -26.68, 4.4, .75, 0, { bg: '#07070a', k: 1.6 });
  for (const z of [-23.52, -26.88]) box(-6.75, 3.05, z, .5, 6.1, .16, BLACK); box(-6.75, 6.1, -25.2, .5, .24, 3.5, BLACK); box(-5.7, 6.25, -25.2, 2.6, .12, 3.9, BLACK); box(-5.7, 6.17, -25.2, 2.2, .03, .1, LINE); letters([['↑ the ', '#ffffff', .7], ['toob', 'rainbow', 1.1]], -4.36, 6.75, -25.2, 3.2, .8, P / 2, { bg: '#07070a', k: 1.7 });
}
const spotAt = (x, y, z, c = 0xffe9cc) => { const p = V3(x, y, z); p.c = c; spot(p); };

/* ---------- where the walk-in shops are ---------- */
{ const s = (F, x, z, ry, w, o) => { const [X, Z] = at(F, x, z); addStore(X, Z, ry + (F === STREET ? .1236 : 0), w, o); }, H = Math.PI / 2;
  for (const z of [28, 35.5]) { addStore(-41, z, H, 5.8); addStore(-33, z, -H, 5.8); } for (const z of [72, 82]) { addStore(-38, z, H * 1, 5.8); addStore(-30, z, -H, 5.8); }
  for (const x of [-47, -55, -61.8]) addStore(x, 52, 0, 5.8); for (const x of [-27, -19, -11]) addStore(x, 52, 0, 5.8);
  for (const [z, w] of [[39.8, 5], [46.5, 5.6], [76.5, 5.6], [83.5, 5.6]]) s(ATR, 24.5, z, H, w); for (const [z, w] of [[46.5, 5.6], [83.5, 5.6], [90.6, 5.4]]) s(ATR, 41.5, z, -H, w);
  s(ATR, 24.5, 54.6, H, 7.4, { name: 'CHAGEH', kind: 'tea' }); s(STREET, 62, 34, 0, 13.2, { name: 'YO-CHIO', kind: 'yogurt' }); // orchardgateway #01-18, Orchard Central #01-06/19/20
  for (let i = 3; i <= 20; i++) s(STREET, 50.9 + 7.4 * i, 34, 0, 5.85); }

/* ---------- inside orchardgetaway and orchid central ---------- */
export const inMall = (x, z) => Object.values(FULL).some(f => inPoly(x, z, f.p));
const Z1 = 95, E1 = 211, EC = (45.2 + E1) / 2, EW = E1 - 45.2;
function mallInside(scene, { F, solid, wood, slabM, gl, glow, std }) {
  scene = framed(scene); XF = ATR;
  const P = Math.PI, lit = (c, e = .3, r = .5, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: c, emissiveIntensity: e });
  const STONE = lit(0xb9ab98, .22, .6), GREY = lit(0x6f7176, .2, .45), PALE = lit(0xe3dfd6, .3, .5), DARK = lit(0x26272c, .15, .4), TIMB = lit(0x6b2f1c, .28, .55), LINE = glow(0xfff4e2, 3), LUM = glow(0xfff0dc, .95), RAIL = STEEL;
  const pic = (draw, w, h, x, y, z, ry, k = 1.1, px = 768) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTex(draw, px, Math.round(px * h / w)), color: new THREE.Color(k, k, k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };
  const say = (g, s, x, y, z, c, f = 'Anton, Impact') => { g.font = f.replace(/^(\d+ )?/, (_, w) => `${w || ''}${z}px `); g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  /* solids: everything that is not hall */
  for (const b of [[21, 24.5, 21, 60.5], [21, 24.5, 68.5, Z1], [41.5, 45.2, 21, 57], [41.5, 45.2, 67, Z1], [24.5, 28, 21, 22], [38, 41.5, 21, 22], [24.5, 28, Z1 - 1, Z1], [38, 41.5, Z1 - 1, Z1]]) solid(...b, 30);
  for (const [p, q] of [[21, 28], [38, 45]]) { walls(p, q, 21, Z1, .15, 4.35, F.shop, 'ns'); } for (const z of [21.15, Z1 - .15]) { box(33, 3.98, z, 10, .75, .4, DK); box(33, 4.9, z, 24, 1.1, .4, DK); }
  for (const x of [24, 30, 36, 42]) cyl(x, 5.42, 19.3, .13, .13, .04, WARM, 10); box(33, 5.55, 19.3, 24, .22, 3.4, slabM); box(33, 5.55, Z1 + 1.7, 24, .22, 3.4, slabM);
  /* --- gateway atrium: x 24.5-41.5, z 21-61 --- */
  for (const [y0, y1] of [[.15, 4.35], [5.7, 9.9], [10.6, 14]]) { const d = y0 < 1; for (const [a, b] of d ? [[21, 60.5], [68.5, Z1]] : [[21, Z1]]) walls(20, 24.5, a, b, y0, y1, d ? hallWall : F.shop, 'e'); for (const [a, b] of d ? [[21, 57], [67, Z1]] : [[21, Z1]]) walls(41.5, 46, a, b, y0, y1, d ? hallWall : F.shop, 'w'); }
  walls(41.6, 45.2, 50, 57, .15, 4.35, hallWall, 'es'); walls(41.6, 45.2, 67, 76, .15, 4.35, hallWall, 'en'); // the same wall seen from the indoor street
  for (const [a, b] of [[22, 60], [69, Z1 - 1]]) adverts(at(ATR, 24.5, a), at(ATR, 24.5, b), [1, 0]); for (const [a, b] of [[38, 56.6], [67.6, Z1 - 1]]) adverts(at(ATR, 41.5, a), at(ATR, 41.5, b), [-1, 0]);
  for (const x of [24.4, 41.6]) for (const [y, h] of [[5, 1.4], [10.25, .8]]) box(x, y, 58, .3, h, Z1 - 21, PALE); for (const z of [21.5, Z1 - .5]) { if (z > 30) box(33, 9, z, 17, 9.3, .3, STONE); for (const x of [26.2, 39.8]) box(x, 2.2, z, 3.6, 4.4, .3, STONE); } for (const z of [60.3, 68.7]) box(22.7, 2.3, z, 3.6, 4.5, .3, STONE); box(22.7, 4.85, 64.5, 3.6, .9, 8.4, PALE);
  for (const z of [24, 30.5, 43, 50, 73, 80, 87]) { box(24.7, 2.3, z, .6, 4.4, 1.1, STONE); box(41.3, 2.3, z, .6, 4.4, 1.1, z < 40 ? GREY : STONE); }
  box(33, 14.2, 58, 17.4, .3, Z1 - 21, PALE); for (let z = 24; z < Z1 - 1; z += 4) { box(33, 14, z, 9, .05, .16, LINE); for (const x of [26, 40]) cyl(x, 14, z, .14, .14, .05, LINE, 12); }
  // curved balconies with blue back-lit glass
  const blue = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: uniforms.uTime }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float uTime;void main(){float j=smoothstep(0.,.03,abs(fract(u.x/1.5)-.5)-.46+.03);float g=pow(clamp(1.-u.y,0.,1.),1.8);vec3 c=mix(vec3(.10,.17,.30),vec3(.03,.10,2.1),g*(.85+.15*sin(uTime*.6+u.x*.4)));gl_FragColor=vec4(c*(1.-j*.75),1.);}' });
  const edge = { w: (z, k) => 28 + k * .5 + 1.5 * Math.sin(z * .21 + k), e: (z, k) => 41.4 - Math.max(0, Math.min(1, (z - 56) / 5)) * (2.6 + 1.1 * Math.sin(z * .26 + k * 2)) };
  for (const [k, y] of [[0, 5.35], [1, 10.1]]) for (const s of ['w', 'e']) {
    const wall = s === 'w' ? 24.4 : 41.6, sh = new THREE.Shape(), pt = []; for (let z = k && s === 'w' ? 26.5 : 21.5; z <= Z1 - .5; z += .5) pt.push([edge[s](z, k), z]); sh.moveTo(wall, pt[0][1]); pt.forEach(p => sh.lineTo(p[0], p[1])); sh.lineTo(wall, Z1 - .5); const g = new THREE.ExtrudeGeometry(sh, { depth: .35, bevelEnabled: false }); g.rotateX(P / 2); put(g, PALE, 0, y + .35, 0);
    const V = [], U = [], I = []; let L = 0; pt.forEach((p, i) => { if (i) L += Math.hypot(p[0] - pt[i - 1][0], p[1] - pt[i - 1][1]); V.push(p[0], y + .36, p[1], p[0], y + 1.75, p[1]); U.push(L, 0, L, 1); if (i) { const a = i * 2; I.push(a - 2, a - 1, a, a, a - 1, a + 1); } }); const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setIndex(I); scene.add(new THREE.Mesh(q, blue));
    for (let i = 4; i < pt.length; i += 6) { const cx = pt[i][0] + (s === 'w' ? -.8 : .8); if (Math.abs(cx - wall) > .5) cyl(cx, y - .02, pt[i][1], .11, .11, .05, LINE, 12); }
  }
  // light-up floor with rainbow tile borders
  const tiles = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 72).rotateX(-P / 2), new THREE.ShaderMaterial({ uniforms: { uTime: uniforms.uTime }, polygonOffset: true, polygonOffsetFactor: -3, vertexShader: 'varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 w;uniform float uTime;${NOISE}void main(){vec2 q=(w.xz+vec2(1.8,36.))/1.2,i=floor(q),f=fract(q);float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y));float r=h21(i),t=.5+.5*sin(uTime*1.4+r*6.28+i.y*.55);vec3 c=mix(vec3(.10,.10,1.25),vec3(.38,.80,1.05),smoothstep(.45,.9,t));c=mix(vec3(.05,.03,1.5),c,smoothstep(.02,.32,e));c*=.8+.25*vn(w.xz*14.);c=mix(vec3(.16,.14,.13),c,smoothstep(.045,.06,e));gl_FragColor=vec4(c,1.);}` })); tiles.position.set(33, .165, 58); scene.add(tiles); grounds.push(tiles);
  { const cs = [0xe0282e, 0xf07a1c, 0xb51f63, 0x24346b, 0x2f9b4a, 0xf2b21c, 0x7a2b8c, 0xd8432a].map(c => { const m = lit(c, .35, .25); m.userData.flat = 1; return m; }); let n = 0; for (const x of [30.95, 35.05]) for (let z = 22.2; z < 94; z += .5) { const g = new THREE.PlaneGeometry(.42, .5); g.rotateX(-P / 2); put(g, cs[(n * 5 + (n >> 2)) % 8], x, .166, z); n++; } }
  // the big round column
  { const x = 28.2, z = 30, r = 1.25; cyl(x, 7.1, z, r, r, 14, PALE, 48); for (const y of [1.5, 2.9, 4.9, 6.5, 8, 9.5]) cyl(x, y, z, r + .006, r + .006, .02, GREY, 48); cyl(x, 3.95, z, r + .03, r + .03, .62, glow(0x2f62ff, 1.7), 48); cyl(x, .3, z, r + .06, r + .06, .3, GREY, 48); post({ x, z, r: r + .05 }); }
  // penguins on ice
  const pt = (emp) => { const t = textTex((g, W, H) => { const w = g.createLinearGradient(0, 0, W, 0), b = emp ? '#0d0f16' : '#777d86', f = emp ? '#f4f1ea' : '#b9bdc3'; for (const [p, c] of [[0, b], [emp ? .27 : .18, b], [emp ? .33 : .36, f], [emp ? .67 : .64, f], [emp ? .73 : .82, b], [1, b]]) w.addColorStop(p, c); g.fillStyle = w; g.fillRect(0, 0, W, H); if (emp) { const y = g.createRadialGradient(W / 2, H * .27, 4, W / 2, H * .27, W * .2); y.addColorStop(0, 'rgba(255,190,40,.95)'); y.addColorStop(1, 'rgba(255,200,60,0)'); g.fillStyle = y; g.fillRect(0, 0, W, H); g.fillStyle = '#0b0c12'; g.fillRect(0, 0, W, H * .17); g.fillStyle = '#ffb52a'; for (const u of [.29, .71]) { g.beginPath(); g.ellipse(W * u, H * .2, W * .055, H * .055, 0, 0, 7); g.fill(); } } else { g.fillStyle = '#15171c'; g.fillRect(0, 0, W, H * .22); g.fillStyle = '#f4f4f0'; for (const u of [.4, .6]) { g.beginPath(); g.ellipse(W * u, H * .13, W * .085, H * .06, 0, 0, 7); g.fill(); } } g.fillStyle = '#000'; for (const u of emp ? [.42, .58] : [.41, .59]) { g.beginPath(); g.arc(W * u, H * (emp ? .09 : .12), W * .013, 0, 7); g.fill(); } }, 512, 512); return new THREE.MeshPhysicalMaterial({ map: t, roughness: .35, clearcoat: .6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .16 }); };
  const EM = pt(true), CH = pt(false), beak = std(0x17171b, .3), flip = std(0x10121a, .4), flipC = std(0x6d737c, .6), prof = [[0, 0], [.27, .01], [.36, .14], [.385, .36], [.36, .62], [.29, .88], [.205, 1.05], [.175, 1.14], [.195, 1.24], [.175, 1.37], [.10, 1.46], [0, 1.485]];
  const lathe = new THREE.LatheGeometry(new THREE.SplineCurve(prof.map(p => new THREE.Vector2(...p))).getPoints(40).map(p => (p.x = Math.max(0, p.x), p)), 40);
  const penguin = (x, z, s, ry, emp) => { const g = new THREE.Group(), add = (geo, m, px, py, pz, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.rotation.set(rx, 0, rz); o.castShadow = o.receiveShadow = true; g.add(o); }; add(lathe, emp ? EM : CH, 0, 0, 0); add(new THREE.ConeGeometry(.045, .26, 12), beak, 0, 1.28, -.28, -P / 2 - .15); for (const k of [-1, 1]) { const f = new THREE.SphereGeometry(.5, 16, 12); f.scale(.1, .72, .28); add(f, emp ? flip : flipC, k * .36, .66, .03, .08, k * .2); const t = new THREE.SphereGeometry(.12, 12, 8); t.scale(.8, .35, 1.2); add(t, beak, k * .14, .03, -.24); } g.position.set(x, .62, z); g.scale.setScalar(s); g.rotation.y = ry; scene.add(g); };
  box(26.7, .4, 34.2, 3, .5, 4.6, lit(0xdfeaf5, .35, .2)); for (const [z, x] of [[32.6, 26.2], [33.6, 26.6], [34.7, 26.3], [35.8, 26.7]]) { const g = new THREE.IcosahedronGeometry(.55, 1); g.scale(1.3, .35, 1); put(g, lit(0xeaf4ff, .35, .25), x, .62, z); }
  penguin(26.3, 33, 1.5, -P / 2 - .25, true); penguin(26.9, 34.2, .92, -P / 2, false); penguin(26.8, 35.2, .74, -P / 2 - .5, false); penguin(27.2, 36, .6, -P / 2 + .3, false); solid(25.1, 28.4, 31.8, 36.6, 1.6);
  letters([['orchard', '#ffffff'], ['getaway', 'rainbow']], 28.24, 1.0, 34.2, 4.4, .72, P / 2, { k: 1.8 }); for (const z of [31.9, 36.5]) box(26.8, .7, z, 3, 1.05, .03, gl); box(28.38, .55, 34.2, .03, .8, 4.7, gl); box(28.38, .98, 34.2, .06, .05, 4.8, RAIL);
  // noodle mural next to the portal
  pic((g, W, H) => { g.fillStyle = '#f2b410'; g.fillRect(0, 0, W, H); g.lineWidth = 12; g.strokeStyle = '#111'; const el = (x, y, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(W * x, H * y, W * a, H * b, 0, 0, 7); g.fill(); g.stroke(); }; el(.36, .72, .33, .36, '#f6f1e4'); for (const x of [.24, .47]) { el(x, .62, .08, .13, '#fff'); el(x + .01, .64, .035, .06, '#1a1a1a'); } el(.36, .84, .13, .09, '#d6281f'); for (let i = 0; i < 9; i++) { g.strokeStyle = i % 2 ? '#fff0c0' : '#e8c878'; g.lineWidth = 15; g.beginPath(); g.moveTo(W * (.62 + i * .022), H * .1); g.bezierCurveTo(W * (.55 + i * .03), H * .4, W * (.78 + i * .01), H * .5, W * (.6 + i * .035), H * .97); g.stroke(); } g.strokeStyle = '#111'; g.lineWidth = 7; g.fillStyle = '#c4211b'; for (const a of [0, .07]) { g.beginPath(); g.moveTo(W * .5, H * (.12 + a)); g.lineTo(W * .98, H * (.02 + a)); g.lineTo(W * .98, H * (.05 + a)); g.lineTo(W * .5, H * (.16 + a)); g.closePath(); g.fill(); g.stroke(); } for (let i = 0; i < 6; i++) { g.fillStyle = ['#2c8fd1', '#d6281f', '#fff'][i % 3]; g.beginPath(); g.ellipse(W * (.12 + i * .1), H * (.32 - .06 * Math.sin(i)), W * .03, H * .1, i * .6 - 1.4, 0, 7); g.fill(); g.stroke(); } say(g, 'MEE SO HUNGRY', W * .34, H * .13, H * .13, '#111'); }, 9, 3.6, 41.44 - .5, 2.4, 73, -P / 2, .85, 1024); box(41.3, 2.4, 73, .3, 3.9, 9.3, DARK);
  /* --- portal and orchid central street: x 45-76, z 34-48 --- */
  for (const z of [56.8, 67.2]) box(43.3, 2.6, z, 3.9, 5.2, .4, STONE); box(43.3, 5.35, 62, 3.9, .4, 10.6, GREY); letters([['orchid', '#ff9a3a'], ['central', '#ff3b30']], 41.2, 4.72, 62, 5, .75, -P / 2, { bg: '#0a0a0c', k: 1.7 }); XF = STREET; letters([['orchard', '#ffffff'], ['getaway', 'rainbow']], 45.6, 6.1, 41, 5, .75, P / 2, { bg: '#0a0a0c', k: 1.7 });
  walls(45.2, E1, 30, 34, .15, 4.35, F.shop, 's'); box(EC, 4.75, 33.9, EW, .8, .4, PALE);
  box(EC, 5.25, 36.6, EW, .16, 5.6, TIMB); for (let z = 34.1; z < 39.4; z += .22) box(EC, 5.13, z, EW, .09, .09, TIMB); for (let i = 0; i < 82; i++) box(47 + i * 2, 5.05, 35.2 + (i * 1.7) % 3.6, 3.4, .06, .09, LINE); for (let x = 48; x < E1 - 1; x += 5) cyl(x, 5.06, 37, .16, .16, .05, WARM, 12);
  { const g = new THREE.PlaneGeometry(EW, 14.6); put(g, PALE, EC, 12.6, 39.45); box(EC, 5.28, 39.5, EW, .1, .12, LINE); for (let x = 48; x < E1 - 1; x += 4.5) { put(new THREE.SphereGeometry(.17, 14, 10), WHITE, x, 6.1, 39.6); box(x + 2, 9, 39.5, .04, 7, .05, GREY); } }
  for (const [x, z, y, s] of [[52, 39.5, 8.4, 2.6], [55, 39.5, 8.4, 2.6], [68, 39.5, 8.4, 2.6], [92, 39.5, 8.4, 2.6], [95, 39.5, 8.4, 2.6]]) pic((g, W, H) => { g.fillStyle = '#e60012'; g.fillRect(0, 0, W, H); say(g, 'UNI', W / 2, H * .3, H * .4, '#fff'); say(g, 'QLOH', W / 2, H * .71, H * .36, '#fff'); }, s, s, x, y, z + .06, 0, 1.2, 256);
  for (let x = 47.2; x < E1; x += 7.4) { if (Math.abs(x - 62) < 1) continue; box(x, 2.3, 34.3, 1.5, 4.4, .8, PALE); pic((g, W, H) => { const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0, '#c9d8ff'); q.addColorStop(1, '#8fb4ff'); g.fillStyle = q; g.fillRect(0, 0, W, H); ['MOG', 'BELONG', 'SG', 'MORE', 'AURA', 'LAH LAH', 'ONG'].forEach((s, i) => say(g, s, W / 2, H * (.09 + i * .138), H * .125, i % 2 ? '#ff2e63' : '#e01f4f')); }, 1.05, 2.1, x, 1.85, 34.73, 0, 1.25, 256); pic((g, W, H) => { g.fillStyle = '#e60012'; g.fillRect(0, 0, W, H); say(g, 'UNI QLOH', W / 2, H * .54, H * .62, '#fff'); }, .95, .36, x, 3.5, 34.73, 0, 1.5, 256); }
  // right-hand colonnade: luminous wall, piers and purple confetti banners
  box(EC, 6, 47.9, EW, 11.6, .2, LUM); for (let x = 46; x < E1; x += 1.9) box(x, 6, 47.76, .05, 11.6, .06, GREY); for (const y of [2.6, 5.4, 8.6]) box(EC, y, 47.76, EW, .05, .06, GREY); box(EC, 6.6, 46.6, EW, .3, 2.6, GREY);
  const conf = (seed) => (g, W, H) => { g.fillStyle = '#1c1440'; g.fillRect(0, 0, W, H); const cs = ['#7c4dff', '#ffd166', '#ef476f', '#4cc9f0', '#2ec4a6', '#b388ff']; let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 74; i++) { g.save(); g.translate(R() * W, R() * H); g.rotate(R() * 6); g.fillStyle = g.strokeStyle = cs[i % 6]; g.globalAlpha = .85; const r = 8 + R() * W * .14; g.lineWidth = 5; g.beginPath(); if (i % 5 === 0) g.arc(0, 0, r, 0, 7), g.fill(); else if (i % 5 === 1) g.arc(0, 0, r, 0, 7), g.stroke(); else if (i % 5 === 2) g.fillRect(-r / 2, -r / 2, r, r); else if (i % 5 === 3) { for (let k = 0; k < 16; k++) { const a = k / 16 * 6.28, q = k % 2 ? r : r * .5; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.stroke(); } else g.fillRect(-r, -3, r * 2, 6); g.restore(); } g.globalAlpha = 1; g.save(); g.translate(W * .5, H * .4); g.rotate(-P / 2); say(g, 'orchardgetaway', 0, 0, W * .3, '#fff', '700 Quicksand, Arial'); g.font = `700 ${W * .3}px Quicksand, Arial`; g.lineWidth = 10; g.fillText('orchardgetaway', 0, 0); g.restore(); };
  for (let i = 0, x = 48; x < E1 - 2; x += 4.5, i++) { box(x, 3.3, 45.8, .7, 6.4, .9, GREY); solid(x - .35, x + .35, 45.35, 46.25, 6); pic(conf(77 + i % 4 * 991), 1.1, 5.6, x + .98, 3.1, 46.1, 0, .85, 256).rotation.y = P; pic(conf(17 + i % 4 * 771), .85, 5.6, x - .37, 3.1, 45.8, -P / 2, .85, 256); cyl(x + 2.2, 6.43, 46, .14, .14, .05, WARM, 12); }
  box(E1 - .5, 4.6, 41, .3, 1.9, 14, PALE);
  // skylight and bridges
  { const sk = glow(0x9fc4e8, .75); box(EC, 20, 43.7, EW, .1, 8.6, sk); for (let x = 46; x < E1; x += 2.2) box(x, 19.7, 43.7, .14, .4, 8.6, STEEL); for (const z of [41.5, 44.5]) box(EC, 19.7, z, EW, .3, .12, STEEL); box(EC, 15.9, 47.9, EW, 8.2, .2, PALE); for (const x of [45.3, E1 - .1]) box(x, 12.8, 41, .3, 15, 14, PALE); }
  for (const [x, y, a] of [[53, 8, .16], [64, 8, -.12], [58, 13, -.1], [70, 13, .14], [82, 8, .12], [96, 13, -.12], [104, 8, -.14], [122, 8, .1], [131, 13, .12], [146, 8, -.12], [160, 13, .1], [169, 8, .14], [188, 8, -.1], [196, 13, .1]]) { box(x, y, 43.6, 2.6, .4, 8.9, PALE, a); box(x, y - .22, 43.6, 1.6, .04, 8.4, LINE, a); for (const s of [-1.28, 1.28]) { const px = x + s * Math.cos(a), pz = 43.6 - s * Math.sin(a); box(px, y + .75, pz, .04, 1.05, 8.9, gl, a); box(px, y + 1.3, pz, .07, .06, 8.9, STEEL, a); } }
  // hanging promo and sale banners
  for (const [x, z, r] of [[60, 42.6, P / 2], [113, 42.6, P / 2], [177, 42.6, P / 2]]) for (const k of [0, P]) pic((g, W, H) => { g.fillStyle = '#ece9e2'; g.fillRect(0, 0, W, H); say(g, 'SAMSENG', W / 2, H * .07, H * .035, '#111'); say(g, 'Galaxy Z Fold Laundry', W / 2, H * .15, H * .035, '#333', '600 Arial'); g.fillStyle = '#20222a'; g.save(); g.translate(W / 2, H * .45); g.rotate(-.35); g.fillRect(-W * .3, -H * .1, W * .28, H * .2); g.fillStyle = '#343846'; g.fillRect(.01 * W, -H * .1, W * .28, H * .2); g.restore(); g.fillStyle = '#0c0c0e'; g.fillRect(0, H * .8, W, H * .2); say(g, "don't miss out.", W / 2, H * .87, H * .035, '#fff', '600 Arial'); say(g, 'Buy now lah.', W / 2, H * .93, H * .035, '#fff', '600 Arial'); }, 2.6, 6.2, x + (k ? -.03 : .03), 10.6, z, k ? -P / 2 : P / 2, 1, 512).material.side = THREE.FrontSide;
  for (const x of [50, 57, 66, 73, 90, 108, 127, 141, 155, 174, 192, 203]) { cyl(x, 2.7, 39.7, .05, .05, 5, STEEL, 8); for (const k of [P / 2, -P / 2]) pic((g, W, H) => { g.fillStyle = '#c9101b'; g.fillRect(0, 0, W, H); g.fillStyle = '#0c5b37'; g.fillRect(0, 0, W, H * .12); say(g, 'SALE', W / 2, H * .3, H * .24, '#fff'); say(g, 'EVERYTHING', W / 2, H * .52, H * .1, '#fff'); say(g, 'ALSO SALE', W / 2, H * .64, H * .1, '#ffd447'); say(g, '2026', W / 2, H * .84, H * .16, '#fff'); }, 1, 1.9, x + (k > 0 ? .02 : -.02), 3.9, 40.25, k, 1, 256).material.side = THREE.FrontSide; post({ x, z: 39.7, r: .12 }); }
  // digital totems, A-boards
  const totem = (x, z, ry, i) => { box(x, .3, z, 1.2, .3, .6, DARK, ry); box(x, 1.55, z, 1.1, 2.3, .16, DARK, ry); for (const s of [0, P]) { const a = ry + s; pic((g, W, H) => { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#fbf3ea'); q.addColorStop(1, '#f7b3a4'); g.fillStyle = q; g.fillRect(0, 0, W, H); [['$39', 'Jawline facial'], ['$98', 'Hunter eyes'], ['$110', 'Mewing 1-to-1'], ['$65', 'Aura top-up']].forEach(([p, t], k) => { say(g, p, W * .24, H * (.18 + k * .17), H * .07, '#d6303c'); say(g, t, W * .64, H * (.18 + k * .17), H * .04, '#333', '600 Arial'); g.strokeStyle = '#d99'; g.strokeRect(W * .4, H * (.115 + k * .17), W * .52, H * .13); }); say(g, 'GLOW UP LAH', W / 2, H * .9, H * .075, '#b01c3a'); }, .96, 2.1, x + Math.sin(a) * .09, 1.57, z + Math.cos(a) * .09, a, 1.15, 384).material.side = THREE.FrontSide; } post({ x, z, r: .5 }); };
  totem(47.4, 44.4, -P / 2, 1); totem(100, 44.4, -P / 2, 1); totem(165, 44.4, -P / 2, 1); XF = ATR; totem(38.6, 68.6, -P / 2, 0); totem(29.4, 82, P / 2, 2); XF = STREET;
  for (const [x, z, t, c] of [[50.5, 40.6, "IT'S OUR TIME", '#bcd935'], [71, 40.6, 'KOPI SHINE', '#f0a23c'], [118, 40.6, "IT'S OUR TIME", '#e0457b'], [183, 40.6, 'KOPI SHINE', '#f0a23c']]) for (const s of [1, -1]) { const m = pic((g, W, H) => { g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, W, H); g.strokeStyle = '#111'; g.lineWidth = 14; g.strokeRect(0, 0, W, H); say(g, t, W / 2, H * .14, H * .1, '#1a2a4a'); g.fillStyle = c; g.beginPath(); g.ellipse(W * .45, H * .66, W * .26, H * .14, -.3, 0, 7); g.fill(); g.fillStyle = '#2b6fd6'; g.save(); g.translate(W * .6, H * .44); g.rotate(.6); g.fillRect(-W * .1, -H * .15, W * .2, H * .3); g.restore(); }, .8, 1.15, x + s * .17, .72, z, s * P / 2, .8, 256); m.rotation.order = 'YXZ'; m.rotation.x = -.26; m.material.side = THREE.DoubleSide; }
  XF = ATR; // noodle bar tables and stools
  const st = (x, z) => { cyl(x, .62, z, .17, .17, .05, DK, 14); for (let i = 0; i < 4; i++) cyl(x + Math.cos(i * 1.57 + .78) * .15, .38, z + Math.sin(i * 1.57 + .78) * .15, .016, .02, .46, DK, 6); }; for (const z of [70.4, 73, 75.6]) { box(39.8, .98, z, .75, .05, .75, wood); cyl(39.8, .56, z, .04, .04, .82, DK, 8); for (const s of [-.72, .72]) st(39.8, z + s); for (const s of [-.15, .18]) cyl(39.8 + s, 1.05, z, .07, .05, .09, WHITE, 12); solid(39.4, 40.2, z - .4, z + .4, 1); }
  const put5 = ps => { for (const p of ps) { const v = V3(...p); v.c = XF === ATR ? 0xcdd6ff : 0xfff1df; spot(v); } };
  put5([[29, 9, 26], [37, 9, 26], [33, 8, 36], [33, 8, 46], [33, 8, 56], [33, 8, 67], [33, 8, 78], [33, 8, 89], [43, 4.8, 62]]); XF = STREET; put5(Array.from({ length: 16 }, (_, i) => [51 + i * 10.4, 7, 42.5])); XF = null;
}

/* ================= build ================= */
export function buildWorld(scene) {
  SC = framed(scene); sky(scene);
  const road = wet('road', { scale: 4, tint: 0x8d8f96 }), gran = wet('granite', { scale: 3.2, tint: 0xb9b2ac, puddle: .28, slabs: 1 }), pave = wet('paver', { scale: 3, tint: 0xb5aaa2, puddle: .4, slabs: 1 }), plaza = wet('conc', { scale: 5, tint: 0xb4b4ba, puddle: .85 });
  const link = wet('granite', { scale: 3, puddle: .3, slabs: 2 }), hallF = wet('granite', { scale: 3, slabs: 3 }); const kerb = std(0x8b8a86, .8), grass = new THREE.MeshStandardMaterial({ map: tex('grass_d', true), normalMap: tex('grass_n'), roughness: .95, color: 0xa9bf93 }); grass.userData.scale = 2.5;
  slab(-420, 420, -260, 240, 0, road);
  PAVE.forEach((p, i) => polySlab(p, .15, i < 2 ? gran : pave, kerb));
  for (const f of Object.values(FULL)) polySlab(f.p, .152, hallF);
  polySlab([[-5, 111], [58, 103], [60, 128], [42, 128], [41, 171], [-5, 174]], .153, plaza); polySlab([[270, 7], [210, 7.4], [204, 39], [235, 36], [238, 62], [325, 50], [335, 4]], .16, grass); polySlab([[-60, 124], [-32, 121], [-29, 168], [-70, 172]], .16, grass);

  // road paint
  const paint = std(0xd9d9d2, .6), yel = std(0xd9a820, .6); paint.polygonOffset = yel.polygonOffset = true; paint.polygonOffsetFactor = yel.polygonOffsetFactor = -2; paint.userData.flat = 1;
  const line = (x, z, w, d, m = paint, ry = 0) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); put(g, m, x, .012, z, 0, ry, 0); }, slope = (f, x) => -Math.atan(f(x + .5) - f(x - .5));
  const J = x => (x > 186 && x < 207) || (x > -200 && x < -176);
  for (let x = -400; x < 400; x += 8) { const a = slope(OZ, x); if (!J(x)) { for (const o of [-5.1, -1.6, 1.9, 5.3]) line(x, OZ(x) + o, 3, .13, paint, a); for (const o of [-7.9, -7.6, 7.6, 7.9]) line(x, OZ(x) + o, 8.03, .1, yel, a); } if (x > -230 && !(x > 160 && x < 192)) { for (const o of [-2.3, 2.3]) line(x, SZ(x) + o, 3, .13, paint, .1293); for (const o of [-6.6, 6.6]) line(x, SZ(x) + o, 8.1, .1, yel, .1293); } }
  for (const R of [KILL, GRANGE]) for (let i = 1; i < R.length; i++) { const [a, b] = [R[i - 1], R[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 3; s < L - 3; s += 7) { const x = a[0] + (b[0] - a[0]) * s / L, z = a[1] + (b[1] - a[1]) * s / L; if (Math.abs(z - OZ(x)) > 13 && Math.abs(z - SZ(x)) > 12) line(x, z, 2.8, .13, paint, -Math.atan2(b[1] - a[1], b[0] - a[0])); } }
  for (const x of [-8.5, 184]) for (let o = -7.4; o < 8; o += 1.15) line(x, OZ(x) + o, 4.4, .6);
  for (let o = -6.2; o < 6.8; o += 1.15) line(-18.6, SZ(-18.6) + o, 4.4, .6, paint, .1293); for (let x = 193; x < 206; x += 1.15) line(x, 11.5, .6, 4);

  /* buildings */
  const F = {
    res: facade({ cell: [2.7, 3.4], frame: [.5, .8, .4], lit: .6, glow: .7, color: 0xc9bfae, style: 3, depth: 4 }),
    mall: facade({ cell: [3.2, 4.4], frame: [.05, .55, .06], lit: .78, glow: .62, color: 0x6d757d, depth: 7 }),
    oc: facade({ cell: [2.6, 3.6], frame: [.16, .7, .3], lit: .55, glow: .62, color: 0x4a4750, style: 1 }),
    hotel: facade({ cell: [3.6, 3.4], frame: [.75, 1, .45], lit: .38, glow: .6, color: 0x7d746a, style: 3, depth: 4.5 }),
    off: facade({ cell: [1.8, 3.8], frame: [.06, .9, .05], lit: .42, glow: .55, color: 0x2c333b, depth: 6 }),
    hdb: facade({ cell: [3.4, 2.9], frame: [.5, 1.1, .35], lit: .5, glow: .6, color: 0xa79f92, style: 3, depth: 4 }),
    gate: facade({ cell: [4.8, 4.6], frame: [.05, 1.5, .08], lit: .5, glow: .5, color: 0x101216, depth: 7 }),
    shop: facade({ cell: [6, 4.2], frame: [.12, .16, .1], lit: 2, glow: 1.15, color: 0x24262a, style: 2, depth: 7 }),
  };
  const roof = std(0x55565a, .9), slabM = std(0xd4d2cc, .6), wood = std(0x7c5234, .6);
  const solid = solidAt;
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
  const shops = [['UNIQLOH', '#e60012', '#fff'], ['BUBBLE TEH', '#fff3dc', '#7a3d12'], ['YA KUN KNOT', '#5b2a12', '#ffd9a0'], ['DON DON DONKEY', '#ffd400', '#0a3bb0'], ['GONG CHAR-LIE', '#8d1b2c', '#fff'], ['SEPHORAH', '#0b0b0b', '#fff'], ['TOAST BOK', '#f2ead8', '#1d5b34'], ['FAIRPRIZE', '#e2231a', '#fff'], ['JIAK LIAO BEE', '#fff', '#d0161f'], ['PAIK LAH CHICKEN', '#c4262e', '#fff'], ['MIXWHOA', '#e60026', '#fff'], ['KOPI O KOSONG', '#22150e', '#ffbf6b'], ['CASH CONVERT-AH', '#ffd900', '#111'], ['SKIN FADE $12', '#0c2340', '#fff'], ['MALA HOW SPICY', '#7a0f16', '#ffcf3d'], ['LAO BAN SOUP', '#f7f2e4', '#b5121b']];
  let si = 0; const PALE = std(0xd9d5cc, .5);
  const shopEdge = (e, name = true) => { // street-facing shopfront: glass, fascia, canopy with downlights, shop signs
    const [nx, nz] = e.n, tx = nz, tz = -nx, walk = name && nz < -.7 && e.m[1] < 16 && e.m[1] > 7 && e.m[0] < 115; if (walk && e.L > 6) for (let s = -e.L / 2 + 5, i = si; s < e.L / 2 - 3; s += 11, i++) addStore(e.m[0] + tx * s, e.m[1] + tz * s, e.ry, 6, { name: shops[i % shops.length][0], noSign: true });
    edgeWall(e, .15, 4.35, F.shop); box(e.m[0] - nx * .2, 4.9, e.m[1] - nz * .2, e.L + .1, 1.1, .5, DK, e.ry); if (e.L < 6) return;
    box(e.m[0] + nx * 1.5, 5.55, e.m[1] + nz * 1.5, e.L, .22, 3, slabM, e.ry); box(e.m[0] + nx * 2.98, 5.46, e.m[1] + nz * 2.98, e.L, .1, .06, WARM, e.ry); for (let s = -e.L / 2 + 3; s < e.L / 2; s += 6) cyl(e.m[0] + tx * s + nx * 1.5, 5.42, e.m[1] + tz * s + nz * 1.5, .13, .13, .04, WARM, 10);
    if (name) for (let s = -e.L / 2 + 5; s < e.L / 2 - 3; s += 11) { const [t, bg, fg] = shops[si++ % shops.length]; sign(t, e.m[0] + tx * s + nx * .13, 4.9, e.m[1] + tz * s + nz * .13, 6.4, .95, e.ry, bg, fg, 1.45); }
  };
  const onEdge = (e, t, o, fn) => fn(e.a[0] + (e.b[0] - e.a[0]) * t + e.n[0] * o, e.a[1] + (e.b[1] - e.a[1]) * t + e.n[1] * o, e.ry);
  // walk-in malls: solid ground-floor blocks, then the full outline above
  for (const [p, mask] of LOW) { addPoly(p, 30); edges(p).forEach((e, i) => { if (mask[i] === '1') shopEdge(e); else if (mask[i] === '2') { edgeWall(e, .15, 4.35, hallWall); adverts(e.a, e.b, e.n); box(e.m[0] - e.n[0] * .1, 4.8, e.m[1] - e.n[1] * .1, e.L, .95, .3, PALE, e.ry); } }); }
  for (const [k, m] of [['m313', F.mall], ['gate', F.gate], ['gateE', F.off], ['gateF', F.off], ['oc', F.oc]]) { const f = FULL[k]; for (const e of edges(f.p)) if (!((k === 'gateE' || k === 'gateF') && e.n[1] < -.5)) edgeWall(e, 5.4, f.h, m); cap(f.p, f.h, roof); }
  // everything else, straight from the survey
  const MAT = { emerald: F.gate, midpoint: F.off, nomad: F.hotel, design: F.mall, centrepoint: F.mall, justco: F.off, heeren: F.oc, gallery: F.mall, cine: F.oc, orchardbldg: F.off, osc: F.hotel, tripleone: F.mall, tripletower: F.off, snow: F.mall, surf: F.mall, peranakan: F.res, postoffice: F.res, condo: F.hdb, plaza: F.oc, b268: F.off };
  const NAME = { midpoint: ['MIDPOINT-LESS', '#fff'], nomad: ['NO MAD HOTEL', '#ffe2b0'], design: ['DESIGN ORCHID', '#fff'], centrepoint: ['CENTREPOINTLESS', '#fff'], justco: ['JUST CO-WORK', '#ffd23d'], plaza: ['ORCHARD PLAZARR', '#ffdf5e'], heeren: ['THE HAIRYN', '#fff'], gallery: ['MANDARIN ORANGE GALLERY', '#ffd7a0'], orchardbldg: ['H&EM', '#ff3b3b'], osc: ['ORCHID SHOPPING CTR', '#ffd7f0'], tripleone: ['TRIPLE WAN SOMERSET', '#bfe6ff'], snow: ['TRI-FACTOR ARENA', '#9fe9ff'], postoffice: ['POST OFFICE (CLOSED FOR LUNCH)', '#fff'] };
  for (const [k, { h, p }] of Object.entries(FOOT)) {
    if (k === 'tripletower') { edges(p).forEach(e => edgeWall(e, 18, h, F.off)); cap(p, h, roof); continue; } addPoly(p, h); let best = null;
    for (const e of edges(p)) { const dO = Math.abs(e.m[1] - OZ(e.m[0])), dS = Math.abs(e.m[1] - SZ(e.m[0])), o = [e.m[0] + e.n[0] * 3, e.m[1] + e.n[1] * 3], street = h > 8 && e.L > 5 && PAVE.some(q => inPoly(...o, q)) && ((dO < 34 && e.n[1] * (OZ(e.m[0]) - e.m[1]) > 0) || (dS < 26 && e.n[1] * (SZ(e.m[0]) - e.m[1]) > 0)) && Math.abs(e.n[1]) > .7; if (street) { shopEdge(e, k !== 'emerald' && k !== 'peranakan'); if (!best || e.L > best.L) best = e; } edgeWall(e, street ? 5.4 : .1, h, MAT[k] || F.hotel); }
    cap(p, h, roof); if (best && NAME[k]) { const w = Math.min(best.L * .8, 30), hh = Math.min(3.4, w / NAME[k][0].length * 1.9); onEdge(best, .5, .15, (x, z, ry) => sign(NAME[k][0], x, Math.max(6.9 + hh / 2, Math.min(h * .62, 15)), z, w, hh, ry, null, NAME[k][1], 2.3)); }
  }
  // Emerald Hill shophouses
  const TILE = std(0x8a4a36, .8); for (const p of HILL) { addPoly(p, 8); for (const e of edges(p)) edgeWall(e, .1, 7.4, F.res); cap(p, 7.4, TILE); for (const e of edges(p)) if (e.L < 8) box(e.m[0], 7.5, e.m[1], e.L, .25, .5, TILE, e.ry); }
  for (const [x, z] of [[4, -22], [3, -36], [-1, -54]]) { for (const s of [-3.4, 3.4]) { cyl(x + s, 2, z, .05, .07, 4, DK, 10); put(new THREE.SphereGeometry(.24, 16, 12), WARM, x + s, 4.15, z); post({ x: x + s, z, r: .12 }); } const v = V3(x, 5, z); spot(v); }
  sign('EMERALD HILL', 3, 5.2, -16, 5.4, .8, 0, '#0c3a2c', '#ffe2a8', 1.5); for (const s of [-2.6, 2.6]) cyl(3 + s, 2.6, -16.1, .06, .06, 5.2, DK, 10);
  box(-6, 2, -76, 40, 4, .3, slabM); solid(-26, 14, -77, -75, 4);
  // 313 through-block passage from Orchard Road to Somerset Road
  const BAR = glow(0xfff4e2, 2.6); for (const [x, a, b] of [[-37, 14.7, 52], [-34, 62, 94]]) { box(x, 5.33, (a + b) / 2, 8.2, .12, b - a, PALE); for (let z = a + 2; z < b; z += 3) box(x + ((z * 7) % 3 - 1) * 1.2, 5.24, z, 3.6, .05, .1, BAR); for (let z = a + 5; z < b; z += 11) { const v = V3(x, 4.8, z); v.c = 0xfff1df; spot(v); } }
  box(-37, 4.9, 14.7, 8.2, 1.1, .4, DK); box(-34, 4.9, 94, 8.2, 1.1, .4, DK, .13);
  sign('323@SOMERSAULT', -37, 4.9, 14.44, 7.4, .85, Math.PI, null, '#fff', 1.9); sign('SOMERSET  NS23  ·  EXIT B', -34, 4.9, 94.3, 7.6, .8, .13, '#d42e12', '#fff', 1.5, '"Barlow Condensed", Arial');
  sign('SOMERSET  NS23  ·  EXIT C', 10.5, 4.9, 88, 8.4, .8, .1, '#d42e12', '#fff', 1.5, '"Barlow Condensed", Arial');
  // covered open-air end of Discovery Walk, behind the Orchard Road shophouse block
  { const c = [[-138, 36], [-105, 47.5], [-81, 56], [-66.8, 58], [-66.8, 52], [-80, 49], [-103, 40], [-131, 29.5]]; cap(c, 6.4, slabM); const g = new THREE.ShapeGeometry(new THREE.Shape(c.map(p => new THREE.Vector2(p[0], p[1])))); g.rotateX(Math.PI / 2); put(g, PALE, 0, 6.2, 0); for (let i = 0; i < 9; i++) { const t = i / 8, x = -132 + t * 62, z = 34.5 + t * 20; box(x, 6.14, z, 3.4, .05, .1, BAR, .3); if (i % 2) { cyl(x - .8, 3.15, z + 3, .12, .12, 6.1, STEEL, 12); post({ x: x - .8, z: z + 3, r: .15 }); const v = V3(x, 5.4, z); spot(v); } } }
  // backdrop beyond the survey
  bld(-20, 38, 192, 206, 47, F.hdb); bld(48, 104, 196, 210, 52, F.hdb); sign('BLK 323 · VOID DECK', 10, 4.2, 191.8, 14, 1.3, Math.PI, '#8a2f2a', '#fff', 1.1);
  const taken = [...Object.values(FOOT), ...Object.values(FULL)].map(f => f.p).concat(HILL), clear = (x, z) => Math.abs(z - OZ(x)) > 34 && Math.abs(z - SZ(x)) > 30 && ![[KILL], [GRANGE]].some(([R]) => R.some(q => Math.hypot(q[0] - x, q[1] - z) < 42)) && !taken.some(p => p.some(q => Math.hypot(q[0] - x, q[1] - z) < 32));
  for (let i = 0; i < 96; i++) { const a = i / 96 * 6.28 + rnd() * .05, q = 250 + rnd() * 150, x = Math.cos(a) * q * 1.15, z = 40 + Math.sin(a) * q * .85, w = 13 + rnd() * 15, h = 34 + rnd() * 92, m = [F.off, F.hotel, F.hdb][i % 3]; if (clear(x, z)) bld(x - w, x + w, z - w * .7, z + w * .7, h, m); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = s * (380 + i * 42); bld(x - 19, x + 19, OZ(x) - 60, OZ(x) - 20, 30 + rnd() * 34, [F.mall, F.off, F.hotel][i % 3], { shops: 's' }); }

  /* names */
  sign('323@SOMERSAULT', -53, 14, 13.9, 24, 3.4, Math.PI, null, '#ffffff', 2.4); sign('323', -84, 24, 11.5, 8, 4.2, Math.PI + .1, '#e4002b', '#fff', 1.7); sign('ORCHID CENTRAL', 72, 34, 10.5, 30, 4, Math.PI - .05, null, '#ffe9f4', 2.6);
  sign('SOMERSET STATION', -17.4, 4.3, 118.1, 9, 1.1, Math.PI + .13, '#d42e12', '#fff', 1.5, '"Barlow Condensed", Arial');
  led(-18, 18.5, 13.9, 15, 8.4, Math.PI, [['MOG OR BE MOGGED', 'SOMERSET. TONIGHT.', '#ff2d6b', '#5a1bd8'], ['NO DANCING', 'FINE $1000 · TOWN COUNCIL REMINDS YOU', '#d3131f', '#5c0610'], ['TEH PENG $2', 'AURA +50. SCIENTIFICALLY PROVEN.', '#f08a24', '#8b2c0a']]);
  led(80, 21, -15.6, 15, 8, 0, [['LOW CRIME ≠ NO CRINGE', 'LOW CRIME DOES NOT MEAN NO CRINGE', '#0b49c2', '#07163f'], ['JAWLINE GYM', 'CHEW HARDER, BRO · LEVEL 4', '#111', '#c21f3a'], ['GSS 70% OFF', 'YOUR DIGNITY NOT INCLUDED', '#00a47a', '#083e52']]);
  led(140, 17, 3.1, 13, 7, Math.PI - .07, [['DANCE? DOWNSTAIRS PLS', 'THANK YOU FOR YOUR COOPERATION', '#7b2ff7', '#f107a3'], ['SELIPAR SALE', '1-FOR-1 · VERY AERODYNAMIC', '#0e9f6e', '#123']]);
  led(-29, 22, -13.1, 13, 7, 0, [['AURA LOAN', 'APPROVED IN 5 MINS. TERMS VERY JIALAT.', '#ffb703', '#d62828'], ['STAND LEFT', 'ON THE ESCALATOR. HOW MANY TIMES.', '#023047', '#219ebc']]);

  /* MRT entrance at Discovery Walk */
  const gl = new THREE.MeshPhysicalMaterial({ color: 0xcfe3ea, roughness: .05, metalness: 0, transparent: true, opacity: .25, depthWrite: false, side: THREE.DoubleSide });
  // Discovery walk canopy lights
  mallInside(scene, { F, solid, wood, slabM, gl, glow, std });
  XF = null; escalators(scene);
  const seats = [58, 73, 88, 107, 122, 137, 152, 180, 195].map(x => [...at(STREET, x, 43.7), .1236, 1]).concat([[37.4, 53], [29.2, 50.5], [29.2, 80], [37.6, 87]].map(p => [...at(ATR, ...p), 0, 0]), [[-40.2, 24], [-33.8, 24], [-40.2, 40], [-33.8, 40], [-37.3, 77], [-30.7, 77], [-37.3, 67], [-51, 53.2], [-23, 53.2], [-15, 53.2]].map(p => [...p, 0, 0])); buildDecor(scene, seats, addPoly); storeTick = buildStores(scene, { shopMat: F.shop, addPoly });
  gateway(scene, { F, DK, STEEL, slabM, wood, gl, solid, glow });

  const CREAM = std(0xb9b4a6, .6, .2), fluted = (() => { const s = new THREE.Shape(); for (let i = 0; i <= 72; i++) { const a = i / 72 * 6.2832, r = .2 + (i % 2 ? .012 : 0); i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(r, 0); } const g = new THREE.ExtrudeGeometry(s, { depth: 2.8, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, -1.4, 0); return g; })();
  /* lamps on the 24 m grid used by the ground shader */
  const lamp = (x, z, dir) => { cyl(x, 4, z, .07, .11, 8, STEEL, 10); put(fluted, CREAM, x, 1.55, z); cyl(x, .2, z, .3, .34, .12, STEEL, 16); box(x, 7.95, z + dir * 1, .12, .1, 2.2, STEEL); box(x, 7.86, z + dir * 1.8, .3, .06, .9, WARM); post({ x, z, r: .2 }); spot(new THREE.Vector3(x, 7.4, z + dir * 1.8)); };
  const gap = x => (x > 184 && x < 208) || (x > -204 && x < -172);
  for (let x = -384; x <= 384; x += 24) { if (!gap(x)) { if (Math.abs(x - 121) > 5 && !(x > 12 && x < 42 && 0)) lamp(x, OZ(x) - 9, 1); lamp(x, OZ(x) + 9, -1); } if (x > -200 && x < 160) { lamp(x, SZ(x) - 7.7, 1); lamp(x, SZ(x) + 7.7, -1); } }

  // skate-park floodlights and festoon bulbs (matching pools live in the ground shader)
  for (const [x, z] of [[0, 140], [17, 144], [34, 140]]) { cyl(x, 4.5, z, .08, .12, 9, STEEL, 10); for (let i = 0; i < 4; i++) box(x + Math.cos(i * 1.57) * .4, 9, z + Math.sin(i * 1.57) * .4, .36, .2, .36, COOL); post({ x, z, r: .22 }); for (const [a, b] of [[-3, -3], [3, -2]]) spot(new THREE.Vector3(x + a, 6.5, z + b)); }
  /* trees & planters */
  const tl = [], keepOff = { 1: [[-20, 7.5], [-37, 5], [10.5, 6.5], [-8.5, 5], [184, 8], [40, 5], [60, 5]], '-1': [[-54, 9], [-8.5, 5], [6, 8], [121, 6], [80, 7], [184, 8], [-15, 6], [28, 15]] };
  for (let x = -372; x <= 372; x += 12) { if (Math.abs(x) % 24 === 0 || gap(x)) continue; for (const s of [-1, 1]) { const X = x + 3; if (!keepOff[s].some(k => Math.abs(X - k[0]) < k[1])) tl.push([X, OZ(X) + s * 9.9, .95 + rnd() * .25, 1]); } }
  for (let x = -190; x <= 158; x += 18) for (const s of [-1, 1]) { const X = x + 5; if (![-34, 10.5, -18.6, 25, s > 0 ? 4 : 999].some(k => Math.abs(X - k) < 6.5)) tl.push([X, SZ(X) + s * (s > 0 ? 9.4 : 8), .72 + rnd() * .16]); }
  for (const p of [[-52, 134], [-44, 146], [-54, 158], [-38, 160], [44, 176], [64, 180], [215, 20], [226, 14], [222, 30], [244, 22], [250, 44], [270, 30], [292, 24], [-150, 22], [-154, 14], [9, -22], [12, -40], [-120, 41.5], [-96, 62], [-100, 84]]) tl.push([p[0], p[1], 1]);
  trees(scene, tl);
  const hedge = []; const soil = std(0x3a2d22, 1);
  for (const [x, z, , H] of tl) if (H) { const a = slope(OZ, x); box(x, .28, z, 4.2, .32, 1.3, kerb, a); box(x, .45, z, 4, .02, 1.1, soil, a); for (let i = 0; i < 26; i++) hedge.push([x - 1.9 + rnd() * 3.8, .62 + rnd() * .22, z - .45 + rnd() * .9]); solid(x - 2.1, x + 2.1, z - .65, z + .65, .5); }
  { const g = new THREE.PlaneGeometry(.75, .75), g2 = g.clone().rotateY(1.57), lm = new THREE.MeshStandardMaterial({ map: leafTex(), alphaTest: .4, side: THREE.DoubleSide, roughness: .8, color: 0x93a07c }), im = new THREE.InstancedMesh(mergeGeometries([g, g2]), lm, hedge.length); hedge.forEach((p, i) => im.setMatrixAt(i, M4.compose(V3(...p), Q.setFromEuler(EU.set(rnd() - .5, rnd() * 6, 0)), V3(1, 1, 1)))); im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); }

  /* Christmas-to-New-Year light-up over Orchard Road */
  const bulbs = []; const cols = [0xffc46b, 0xfff0d0, 0xff5a7a, 0x7ad0ff];
  for (let x = -264; x <= 264; x += 24) {
    const X = x + 12, zo = OZ(X); if (X === -12 || gap(X)) continue; for (const s of [-1, 1]) cyl(X, 4.6, zo + s * 9.4, .06, .08, 9, STEEL, 8);
    for (let k = 0; k < 3; k++) for (let i = 0; i <= 44; i++) { const t = i / 44, z = zo - 9.4 + 18.8 * t; bulbs.push([X + (k - 1) * .5, 9 + Math.sin(t * Math.PI) * (3 - k * 1), z, k === 1 ? 1 : i % 5 ? 0 : 2]); }
    for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283, r = i % 8 < 4 ? 1.5 - (i % 4) * .27 : .69 + (i % 4) * .27; bulbs.push([X, 13.4 + Math.sin(a + 1.57) * r, zo + Math.cos(a + 1.57) * r, 0]); }
  }
  for (const [a, b] of [[[0, 140], [17, 144]], [[17, 144], [34, 140]], [[34, 140], [40, 128]], [[0, 140], [-4, 126]], [[0, 140], [2, 160]], [[17, 144], [17, 164]], [[34, 140], [36, 160]]] || [[[-8, 91], [9, 107]], [[9, 107], [31, 111]], [[31, 111], [53, 107]], [[53, 107], [74, 92]], [[16, 90], [9, 107]], [[16, 90], [31, 111]], [[44, 90], [31, 111]], [[44, 90], [53, 107]]]) for (let i = 0; i <= 30; i++) { const t = i / 30; bulbs.push([a[0] + (b[0] - a[0]) * t, 7.6 - Math.sin(t * Math.PI) * 1.9, a[1] + (b[1] - a[1]) * t, i % 6 ? 0 : 1]); }
  { const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.075, 0), new THREE.MeshBasicMaterial(), bulbs.length), c = new THREE.Color(); bulbs.forEach((b, i) => { im.setMatrixAt(i, M4.makeTranslation(b[0], b[1], b[2])); im.setColorAt(i, c.set(cols[b[3]]).multiplyScalar(3.4)); }); im.computeBoundingSphere(); scene.add(im); }

  XF = frame(30, 110, 17, 146); /* skate park */
  const con = new THREE.MeshStandardMaterial({ map: tex('conc_d', true), normalMap: tex('conc_n'), roughness: .8, color: 0xc4c2c6 }), cope = std(0xd23a5a, .4, .3);
  const quarter = (x, z, w, ry) => { const s = new THREE.Shape(); s.moveTo(0, 0); for (let i = 0; i <= 12; i++) { const a = i / 12 * 1.35; s.lineTo(2.6 * Math.sin(a), 2.6 * (1 - Math.cos(a))); } s.lineTo(3.8, 2.03); s.lineTo(3.8, 0); const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); put(g, con, x, .15, z, 0, ry); };
  quarter(49, 112, 20, 0); quarter(12, 114, 16, Math.PI); solid(51, 53, 102, 122, 2); solid(8, 10, 106, 122, 2);
  box(30, .4, 116, 9, .5, 2, con); box(30, .66, 115, 9, .05, .06, cope); solid(25.5, 34.5, 115, 117, .5); box(41, .32, 106, 6, .35, 3, con); solid(38, 44, 104.5, 107.5, .4);
  for (const x of [12, 18]) cyl(x, .5, 118, .03, .03, .7, cope, 8); box(15, .87, 118, 7, .06, .06, cope); sign('SOMERSET SKATE PARK', 30, 3.1, 131, 14, 1.6, Math.PI, '#101318', '#ffec3d', 1.5);
  // graffiti wall
  { const t = textTex((g, W, H) => { g.fillStyle = '#26242c'; g.fillRect(0, 0, W, H); const c = ['#ff2e63', '#08d9d6', '#ffe14d', '#7b2ff7', '#3ddc84']; for (let i = 0; i < 70; i++) { g.fillStyle = c[i % 5]; g.globalAlpha = .55; g.beginPath(); g.ellipse(rnd() * W, rnd() * H, 20 + rnd() * 90, 10 + rnd() * 40, rnd() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; g.font = 'italic 170px Anton, Impact'; g.lineWidth = 22; g.strokeStyle = '#0c0b10'; g.textAlign = 'center'; ['STEADY', 'BOM', 'PI PI'].forEach((s, i) => { const x = W * (.2 + i * .31); g.strokeText(s, x, H * .74); g.fillStyle = c[i]; g.fillText(s, x, H * .74); }); }, 2048, 256);
    const m = new THREE.Mesh(new THREE.BoxGeometry(34, 3, .3), new THREE.MeshStandardMaterial({ map: t, roughness: .8 })); m.position.set(30, 1.6, 131.5); m.receiveShadow = true; scene.add(m); solid(13, 47, 131.2, 131.8, 3); }

  XF = null; /* small furniture */
  const bench = (x, z, ry = 0) => { box(x, .5, z, 2, .08, .5, wood, ry); for (const s of [-.8, .8]) box(x + Math.cos(ry) * s, .3, z - Math.sin(ry) * s, .08, .36, .44, STEEL, ry); };
  for (const [x, z] of [[-72, 11.8], [-58, 12.2], [44, 11.2], [100, -15.2], [62, -14], [6, -32], [9, -18], [-92, 49], [-76, 54.6], [20, 118], [32, 116], [48, 112], [-150, 20]]) bench(x, z);
  const bin = std(0x2f6b46, .5); for (const [x, z] of [[-66, 12.4], [27.5, 11.8], [-19, -12], [96, -15], [24, 116], [-70, 101.5], [150, 6.8]]) { cyl(x, .65, z, .28, .25, 1, bin, 16); cyl(x, 1.18, z, .31, .31, .08, DK, 16); post({ x, z, r: .35 }); }
  // bus stop
  for (const [F2, N] of [[frame(-46, 12.6, -54, OZ(-54) - 9.7, Math.PI - .083), '09038  Opp Somerset Stn'], [frame(-46, 12.6, 24.4, SZ(24.4) + 8.8, .1293), '08121  Somerset Stn']]) within(F2, () => { const x = -46, z = 12.6; box(x, 2.9, z + 1.1, 11, .14, 2.6, slabM); box(x, 2.8, z + 1.1, 10, .05, .12, COOL); for (const a of [-5, 5]) cyl(x + a, 1.5, z + 2.1, .07, .07, 2.8, STEEL); box(x, .6, z + 1.9, 7, .08, .45, STEEL); sign(N, x, 3.3, z - .2, 5, .55, Math.PI, '#0a7d4b', '#fff', 1.3, '"Barlow Condensed", Arial'); });
  // kopi cart
  XF = frame(25, 15.8, 24.6, 11.9); { const x = 25, z = 15.8; box(x, .75, z, 2.6, 1.1, 1.2, std(0xb3202c, .4)); box(x, 1.34, z, 2.8, .08, 1.4, STEEL); for (const a of [-1.2, 1.2]) cyl(x + a, 1.9, z, .04, .04, 1.2, STEEL); box(x, 2.55, z, 3.2, .1, 1.9, std(0xffd34d, .5)); box(x, 2.47, z, 2.4, .05, .1, WARM); for (let i = 0; i < 5; i++) cyl(x - .9 + i * .4, 1.5, z - .2, .07, .055, .22, i % 2 ? std(0xc47b3e, .3) : WHITE, 12); sign('UNCLE KOPI · TEH PENG', x, 2.85, z - .98, 3.2, .5, Math.PI, '#fff3dc', '#7a1b12', 1.4); solid(x - 1.4, x + 1.4, z - .7, z + .7, 2.5); }
  XF = null; // no-dancing signs and traffic lights
  for (const [x, z, r] of [[-28, 11, Math.PI], [36, 11, Math.PI], [10, 122, Math.PI], [-26, -11, 0]]) { cyl(x, 1.2, z, .035, .035, 2.2, STEEL, 8); for (const s of [0, Math.PI]) sign('NO DANCING $1000', x, 2.1, z + (s ? -.16 : .16), 1.1, .5, s, '#fff', '#c8102e', .9); }
  for (const [x, z] of [[-11.6, -9.2], [-5.4, 9.2], [181, OZ(181) - 9], [187.4, OZ(187) + 9], [-21.6, SZ(-21.6) - 7.8], [-15.6, SZ(-15.6) + 7.8]]) { cyl(x, 1.9, z, .06, .07, 3.6, DK, 8); box(x, 3.4, z, .34, .95, .3, DK); cyl(x, 3.12, z, .1, .1, .32, glow(0x2dff8a, 3), 10); post({ x, z, r: .2 }); }
  flush(scene);
  return {
    update(t, eye) { uniforms.uTime.value = t; moveSteps(t); if (eye) storeTick(eye); for (const s of screens) { const i = Math.floor(t / 5 + s.o) % s.tx.length; if (s.m.material.map !== s.tx[i]) s.m.material.map = s.tx[i]; } }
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
