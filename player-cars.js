// Other players' cars as they really are: the nearest few are drawn with the full car model (whichever car-catalog.js
// entry their design number names, in the paint its driver chose), rigged and merged like the driven car; the rest keep
// their stand-in among the traffic cars (traffic-cars.js). Their usernames float above them while they are near enough
// to read. make(type) → a car in buildCar()'s shape, or a promise of one (type: the car-catalog.js index); a model is
// made the first time it's needed and kept for the next car of its type.
import * as THREE from 'three';
import { rigCar, syncCar, repaint, lean, steerFor } from './drive-core.js';
import { mergeStatic } from './car-merge.js';
import { blobTex } from './world-kit.js';

const REACH = 120; // m from the camera: further off, the stand-in is as good
const TAU = 2 * Math.PI;
// → sync(cars, lit, eye, look) → the Set of cars it drew. cars: multiplayer.js cars ({ id, x, z, h, v, s, y, braking });
// lit: lamps on; eye: the camera's place; look(car) → { type, hex } (hex: the paint, null the factory's).
export function playerCars(scene, make, { max = 3, height } = {}) {
  const group = new THREE.Group(); group.name = 'player_cars'; scene.add(group);
  const shown = new Map(), spare = [], labels = new Map(), spareLabels = [], drawn = new Set(); // shown: car id → its model; spare: pools of models by type
  const shade = new THREE.MeshBasicMaterial({ map: blobTex(0.35, 0.6), transparent: true, depthWrite: false });
  function makeLabel() {
    const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 64;
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
    sprite.center.set(0.5, 0); sprite.scale.set(4, 1, 1); sprite.name = 'driver_name'; group.add(sprite);
    return { canvas, texture, sprite, username: '' };
  }
  function nameLabel(label, username) {
    if (label.username === username) return;
    const ctx = label.canvas.getContext('2d'); ctx.clearRect(0, 0, 256, 64); ctx.font = '600 28px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const width = ctx.measureText(username).width, scale = Math.min(1, 220 / width);
    ctx.save(); ctx.translate(128, 32); ctx.scale(scale, scale); ctx.lineJoin = 'round'; ctx.lineWidth = 7; ctx.strokeStyle = '#101820'; ctx.strokeText(username, 0, 0); ctx.fillStyle = '#fff'; ctx.fillText(username, 0, 0); ctx.restore();
    label.texture.needsUpdate = true; label.username = username;
  }
  function build(type) {
    const slot = { type, rig: null, hex: undefined, st: { pos: new THREE.Vector3(), h: 0, steer: 0, spin: 0, roll: 0, pitch: 0 } };
    Promise.resolve().then(() => make(type)).then(C => {
      const rig = rigCar(C), under = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.1), shade);
      under.rotation.x = -Math.PI / 2; under.position.set(-0.05, 0.07, 0); under.renderOrder = 2; C.car.add(under); // the contact shadow
      mergeStatic(C.car); C.car.visible = false; group.add(C.car); slot.rig = rig;
    }).catch(() => {}); // (a model that doesn't load: its cars keep their stand-ins)
    return slot;
  }
  const far = (c, eye) => (c.x - eye.x) ** 2 + (c.z - eye.z) ** 2;
  return function sync(cars, lit, eye, look) {
    drawn.clear();
    const cap = typeof max === 'function' ? Math.max(0, Math.floor(max())) : max;
    const near = cap ? cars.filter(c => far(c, eye) < REACH * REACH).sort((a, b) => far(a, eye) - far(b, eye)).slice(0, cap) : [];
    const readable = cars.filter(c => far(c, eye) < REACH * REACH), readableIds = new Set(readable.map(c => c.id));
    for (const [id, label] of labels) if (!readableIds.has(id)) { labels.delete(id); label.sprite.visible = false; spareLabels.push(label); }
    for (const c of readable) {
      let label = labels.get(c.id); if (!label) { label = spareLabels.pop() ?? makeLabel(); labels.set(c.id, label); }
      nameLabel(label, c.username); label.sprite.position.set(c.x, c.y + 1.4, c.z); label.sprite.visible = true;
    }
    for (const [id, slot] of shown) if (!near.some(c => c.id === id)) { shown.delete(id); if (slot.rig) slot.rig.car.visible = false; (spare[slot.type] ||= []).push(slot); }
    for (const c of near) {
      const L = look(c), type = L.type; let slot = shown.get(c.id);
      if (!slot) shown.set(c.id, slot = (spare[type] ||= []).pop() ?? build(type));
      if (!slot.rig) continue; // (still being made: the stand-in shows meanwhile)
      if (slot.hex !== L.hex) repaint(slot.rig.C, slot.hex = L.hex);
      const st = slot.st, now = performance.now() / 1000, dt = slot.id === c.id ? now - slot.t : 0;
      if (dt > 0 && dt < 0.25) { // the wheels steer and the body leans and dips by how it really moves (lean, steerFor)
        const turn = (((c.h - st.h) % TAU + 3 * Math.PI) % TAU - Math.PI) / dt, want = steerFor(turn, c.v);
        st.v = c.v; lean(st, turn, (c.v - slot.v) / dt, dt); if (want !== null) st.steer += (want - st.steer) * Math.min(1, dt * 8);
      } else Object.assign(st, { steer: 0, roll: 0, pitch: 0, rw: 0, pw: 0 }); // (a model handed to another car starts level)
      slot.id = c.id; slot.t = now; slot.v = c.v;
      st.pos.set(c.x, 0, c.z); st.h = c.h; st.spin = c.s / 0.308;
      syncCar(slot.rig, st, { braking: c.braking, reversing: c.v < -0.3 }, lit, height && ((x, z) => height(x, z, c.y)));
      slot.rig.car.visible = true; drawn.add(c);
    }
    return drawn;
  };
}
