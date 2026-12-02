// A race on screen: the start line, the checkered finish line and its beam, and the chevrons along the road to the
// finish. Made when a region is built (like delivery-hud.js), so it belongs to that region's world and is disposed
// with it. Pure three.js; the words live in race-panel.js and drive-map.js.
import * as THREE from 'three';
import { START_RADIUS, FINISH_RADIUS } from './race.js';
import { pointAt, trimLine } from './geom.js';
import { nearestOn } from './traffic.js';

const CYAN = 0x68e6d3, GOLD = 0xffbd66, ARROWS = 10;

function ring(radius, width, colour) {
  const g = new THREE.RingGeometry(radius - width, radius, 64); g.rotateX(-Math.PI / 2);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.85, depthWrite: false }));
}
// Alternate light and dark segments round the finish: a checkered line, drawn as one geometry with vertex colours.
function checker(radius, width, segments = 48) {
  const position = [], colour = [], inner = radius - width, p = (r, a) => [Math.cos(a) * r, 0, Math.sin(a) * r];
  for (let i = 0; i < segments; i++) {
    const a0 = i / segments * Math.PI * 2, a1 = (i + 1) / segments * Math.PI * 2, A = p(inner, a0), B = p(radius, a0), C = p(radius, a1), D = p(inner, a1);
    position.push(...A, ...B, ...C, ...A, ...C, ...D);
    const c = i % 2 ? [0.08, 0.1, 0.11] : [0.96, 0.98, 0.96];
    for (let k = 0; k < 6; k++) colour.push(...c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
}
// A beam of light above the finish, out of the fog so it shows from across the area (as delivery-hud.js makes one).
function beam() {
  const g = new THREE.CylinderGeometry(1.5, 1.5, 90, 24, 8, true), up = g.attributes.position, fade = [];
  for (let i = 0; i < up.count; i++) { const f = (0.5 - up.getY(i) / 90) ** 1.6; fade.push(f, f, f); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(fade, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
}
const deform = (mesh, x, z, base, height) => { // lay a ring on the ground it stands on
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, height(x + p.getX(i), z + p.getZ(i)) - base);
  p.needsUpdate = true; mesh.geometry.computeBoundingSphere();
};

export function raceHud(scene, height = () => 0) {
  const start = new THREE.Group(), finish = new THREE.Group(), startRing = ring(START_RADIUS, 0.6, CYAN), finishRing = checker(FINISH_RADIUS, 0.7);
  const finishBeam = beam(), chevron = new THREE.Shape([[0.8, 0], [-0.15, 1], [-0.75, 1], [0.22, 0], [-0.75, -1], [-0.15, -1]].map(([x, y]) => new THREE.Vector2(x, y)));
  const arrows = new THREE.InstancedMesh(new THREE.ShapeGeometry(chevron).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.8, depthWrite: false }), ARROWS);
  const place = new THREE.Object3D();
  start.name = 'race_start'; finish.name = 'race_finish'; arrows.name = 'race_route';
  start.add(startRing); finish.add(finishRing); finishBeam.position.y = 45; finish.add(finishBeam);
  arrows.count = 0; arrows.frustumCulled = false; arrows.renderOrder = 2;
  for (const g of [start, finish]) { g.visible = false; scene.add(g); }
  scene.add(arrows);

  let course = null, clock = 0, along = 0, ahead = null;
  return {
    // a course to show: place both lines and light the route
    show(c) {
      course = c; along = 0; ahead = null;
      start.position.set(c.a.x, height(c.a.x, c.a.z) + 0.16, c.a.z); deform(startRing, c.a.x, c.a.z, c.a.y ?? height(c.a.x, c.a.z), height);
      finish.position.set(c.b.x, height(c.b.x, c.b.z) + 0.16, c.b.z); deform(finishRing, c.b.x, c.b.z, c.b.y ?? height(c.b.x, c.b.z), height);
      start.visible = finish.visible = true; arrows.count = 0;
    },
    // the markers go (the car stays where it is; the race keeps its clock until leave)
    clear() { course = null; ahead = null; start.visible = finish.visible = false; arrows.count = 0; },
    get target() { return course?.b ?? null; },
    get route() { return ahead; },
    // every frame: phase is race.js createRace's phase; night makes the finish beam glow
    update(x, z, dt, night, phase) {
      if (!course) { arrows.count = 0; ahead = null; return; }
      clock += dt;
      const pulse = 0.5 + 0.5 * Math.sin(clock * 2 * Math.PI * 0.6), racing = phase === 'racing', atLine = phase === 'ready' || phase === 'countdown';
      start.visible = atLine;
      startRing.scale.setScalar(1 + 0.08 * pulse); startRing.material.opacity = 0.6 + 0.3 * pulse;
      finish.visible = atLine || racing;
      if (!finish.visible) { arrows.count = 0; ahead = null; return; }
      const toGo = Math.hypot(course.b.x - x, course.b.z - z);
      finishRing.scale.setScalar(1 + 0.06 * pulse); finishRing.material.opacity = 0.6 + 0.3 * pulse;
      finishBeam.material.opacity = (night ? 0.62 : 0.34) * (0.72 + 0.28 * pulse) * Math.min(1, Math.max(0, (toGo - 10) / 28));
      if (!racing) { arrows.count = 0; ahead = null; return; }
      const p = nearestOn(course.route, x, z); along = p.along;
      ahead = along < course.metres - 1 ? trimLine(course.route.pts, along, 0) : null;
      let n = 0;
      for (let d = along + 9; n < ARROWS && d < Math.min(along + 105, course.metres - 4); d += 10, n++) {
        const [px, pz, ux, uz] = pointAt(course.route.pts, course.route.cum, d);
        place.position.set(px, height(px, pz) + 0.12, pz); place.rotation.set(0, Math.atan2(-uz, ux), 0); place.updateMatrix();
        arrows.setMatrixAt(n, place.matrix);
      }
      arrows.count = n; arrows.instanceMatrix.needsUpdate = true;
    }
  };
}
