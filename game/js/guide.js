// Shows the way: arrows along the ground, a light beam on the target, and a marker that sticks to the edge of the screen.
import * as THREE from 'three';
export function makeGuide({ scene, camera, yAt }) {
  const N = 26, s = new THREE.Shape(); [[-.5, -.62], [0, .12], [.5, -.62], [.5, .02], [0, .8], [-.5, .02]].forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y));
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, .62, .02), transparent: true, opacity: .92, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), trail = new THREE.InstancedMesh(new THREE.ShapeGeometry(s).rotateX(Math.PI / 2), mat, N); trail.frustumCulled = false; trail.renderOrder = 2; trail.visible = false; scene.add(trail);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, 46, 24, 1, true).translate(0, 23, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { a: { value: 1 }, c: { value: new THREE.Color(1, .55, .08) } }, vertexShader: 'varying float h,e;void main(){h=uv.y;vec3 n=normalize(normalMatrix*normal);e=abs(n.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float h,e;uniform vec3 c;uniform float a;void main(){gl_FragColor=vec4(c*pow(1.-h,1.6)*e*e*.5*a,1.);}' })); beam.visible = false; scene.add(beam);
  const GOLD = new THREE.Color(1.9, .62, .02), RED = new THREE.Color(1.9, .12, .3), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), v = new THREE.Vector3(), pin = document.getElementById('pin'), pinA = pin.querySelector('i'), pinT = pin.querySelector('span');
  const ahead = (pts, d) => { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d <= L || i === pts.length - 1) { const k = L ? Math.min(1, d / L) : 1; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; } d -= L; } return pts[0]; };
  return {
    parts: [trail, beam], ahead,
    ground(route, goal, own, time, driving, far) { // arrows run towards the target
      mat.color.copy(own ? RED : GOLD); beam.material.uniforms.c.value.setRGB(...(own ? [1, .12, .3] : [1, .55, .08])); beam.material.uniforms.a.value = Math.min(1, Math.max(.12, (far - 6) / 30)); beam.visible = !!goal; if (goal) beam.position.set(goal.x, goal.y || 0, goal.z);
      if (!route || !goal || route.L < 4) { trail.visible = false; return; } const gap = driving ? 6 : 2.3, size = driving ? 2.6 : 1, from = driving ? 7 : 1.7, end = Math.min(route.L - 1.2, from + gap * N), pts = route.p; let n = 0, d = from + (time * (driving ? 7 : 2.2)) % gap, base = 0;
      for (let i = 1; i < pts.length && n < N; i++) { const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = Math.atan2(b[0] - a[0], b[1] - a[1]); while (d <= base + L && d < end && n < N) { const k = (d - base) / (L || 1), x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k, f = Math.min(1, (d - from) / gap, (end - d) / (gap * 4)) * size; s3.setScalar(Math.max(.001, f)); m4.compose(p3.set(x, yAt(x, z, a[2] || b[2]) + .05, z), q.setFromAxisAngle(up, ry), s3); trail.setMatrixAt(n++, m4); d += gap; } base += L; }
      trail.count = n; trail.visible = n > 0; trail.instanceMatrix.needsUpdate = true;
    },
    pin(goal, own, label, near) { // on screen: above the target. Off screen: on an oval, pointing at it
      if (!goal || near) { pin.hidden = true; return; } pin.hidden = false; pin.classList.toggle('own', own); v.set(goal.x, (goal.y || .15) + 2.75, goal.z).applyMatrix4(camera.matrixWorldInverse); const back = v.z > -.1, x0 = v.x, y0 = v.y; let x, y; if (!back) { v.applyMatrix4(camera.projectionMatrix); x = v.x; y = -v.y; } else { const l = Math.hypot(x0, y0) || 1; x = x0 / l * 9; y = Math.max(.25, -y0 / l) * 9; }
      const ox = .74, oy = .56, r = Math.hypot(x / ox, y / oy), out = back || r > 1.12; if (out) { x /= r; y /= r; } pin.classList.toggle('out', out); if (out) pinA.style.transform = `rotate(${Math.atan2(y * innerHeight, x * innerWidth) - Math.PI / 2}rad)`; else pinA.style.transform = '';
      pin.style.transform = `translate(${((x + 1) / 2 * innerWidth).toFixed(1)}px,${((y + 1) / 2 * innerHeight).toFixed(1)}px) translate(-50%,${out ? '-50%' : '-100%'})`; if (pinT.textContent !== label) pinT.textContent = label;
    },
    hide() { trail.visible = beam.visible = false; pin.hidden = true; }
  };
}
