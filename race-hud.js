// A race on screen: the start line, the checkered finish line and its beam, and the chevrons along the road to the
// finish. Made when a region is built (like delivery-hud.js), so it belongs to that region's world and is disposed
// with it. Pure three.js; the words live in race-panel.js and drive-map.js.
import * as THREE from 'three';
import { START_RADIUS, FINISH_RADIUS, finishGate } from './race.js';
import { pointAt, trimLine } from './geom.js';
import { FLEET, AXLES, TYRE_RADIUS, streetCarModel } from './traffic-models.js';
import { nearestOn } from './traffic.js';

const CYAN = 0x68e6d3, GOLD = 0xffbd66, ARROWS = 10;

function ring(radius, width, colour) {
  const g = new THREE.RingGeometry(radius - width, radius, 64); g.rotateX(-Math.PI / 2);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.85, depthWrite: false }));
}
// Two rows of checks across the same finite line used for scoring.
function checker(halfWidth) {
  const position = [], colour = [], columns = 24, size = 2 * halfWidth / columns;
  for (let row = 0; row < 2; row++) for (let col = 0; col < columns; col++) {
    const x = (row - 1) * size, z = col * size - halfWidth;
    position.push(x,0,z, x,0,z+size, x+size,0,z+size, x,0,z, x+size,0,z+size, x+size,0,z);
    const shade = (row + col) % 2 ? 0.08 : 0.96;
    for (let k = 0; k < 18; k++) colour.push(shade);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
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

// A scene-only silhouette. It never enters the traffic, collision or standings lists.
function ghostCar() {
  const car = new THREE.Group(), parts = streetCarModel(FLEET[0]);
  const shell = new THREE.MeshBasicMaterial({color: CYAN, transparent: true, opacity: 0.32, depthWrite: false});
  const trim = shell.clone(); trim.color.setHex(0x507d83); trim.opacity = 0.46;
  for (const key of ['body', 'glass', 'head', 'tail', 'detail']) {
    car.add(new THREE.Mesh(parts[key], key === 'glass' || key === 'detail' ? trim : shell));
  }
  const tyre = new THREE.CylinderGeometry(TYRE_RADIUS, TYRE_RADIUS, 0.19, 12).rotateX(Math.PI / 2);
  for (const x of AXLES) for (const z of [-0.75, 0.75]) {
    const wheel = new THREE.Mesh(tyre, trim);
    wheel.position.set(x, TYRE_RADIUS, z); car.add(wheel);
  }
  car.name = 'solo_best_ghost';
  return car;
}

export function raceHud(scene, height = () => 0) {
  const start = new THREE.Group(), finish = new THREE.Group(), startRing = ring(START_RADIUS, 0.6, CYAN), finishRing = checker(FINISH_RADIUS);
  const flatChecks = finishRing.geometry.attributes.position.clone();
  const finishBeam = beam(), chevron = new THREE.Shape([[0.8, 0], [-0.15, 1], [-0.75, 1], [0.22, 0], [-0.75, -1], [-0.15, -1]].map(([x, y]) => new THREE.Vector2(x, y)));
  const arrows = new THREE.InstancedMesh(new THREE.ShapeGeometry(chevron).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.8, depthWrite: false }), ARROWS);
  const place = new THREE.Object3D();
  start.name = 'race_start'; finish.name = 'race_finish'; arrows.name = 'race_route';
  start.add(startRing); finish.add(finishRing); finishBeam.position.y = 45; finish.add(finishBeam);
  arrows.count = 0; arrows.frustumCulled = false; arrows.renderOrder = 2;
  for (const g of [start, finish]) { g.visible = false; scene.add(g); }
  scene.add(arrows);

  let ghost, course = null, clock = 0, along = 0, ahead = null;
  return {
    // a course to show: place both lines and light the route
    show(c) {
      if (ghost) ghost.visible = false;
      course = c; along = 0; ahead = null;
      start.position.set(c.a.x, height(c.a.x, c.a.z) + 0.16, c.a.z); deform(startRing, c.a.x, c.a.z, c.a.y ?? height(c.a.x, c.a.z), height);
      const gate = finishGate(c), points = finishRing.geometry.attributes.position;
      for (let i = 0; i < points.count; i++) {
        const along = flatChecks.getX(i), across = flatChecks.getZ(i);
        points.setXYZ(i, along * gate.nx - across * gate.nz, 0, along * gate.nz + across * gate.nx);
      }
      finish.position.set(c.b.x, height(c.b.x, c.b.z) + 0.16, c.b.z); deform(finishRing, c.b.x, c.b.z, c.b.y ?? height(c.b.x, c.b.z), height);
      start.visible = finish.visible = true; arrows.count = 0;
    },
    // the markers go (the car stays where it is; the race keeps its clock until leave)
    clear() { if (ghost) ghost.visible = false; course = null; ahead = null; start.visible = finish.visible = false; arrows.count = 0; },
    get target() { return course?.b ?? null; },
    get route() { return ahead; },
    // every frame: phase is race.js createRace's phase; night makes the finish beam glow
    update(x, z, dt, night, phase, replay = null) {
      if (course && replay) {
        if (!ghost) { ghost = ghostCar(); scene.add(ghost); }
        ghost.position.set(replay[1], replay[3], replay[2]); ghost.rotation.y = replay[4];
        ghost.visible = true;
      } else if (ghost) ghost.visible = false;
      if (!course) { arrows.count = 0; ahead = null; return; }
      clock += dt;
      const pulse = 0.5 + 0.5 * Math.sin(clock * 2 * Math.PI * 0.6), racing = phase === 'racing', atLine = phase === 'ready' || phase === 'countdown';
      start.visible = atLine;
      startRing.scale.setScalar(1 + 0.08 * pulse); startRing.material.opacity = 0.6 + 0.3 * pulse;
      finish.visible = atLine || racing;
      if (!finish.visible) { arrows.count = 0; ahead = null; return; }
      const toGo = Math.hypot(course.b.x - x, course.b.z - z);
      finishRing.material.opacity = 0.6 + 0.3 * pulse;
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
