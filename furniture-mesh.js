// Static street furniture. Each repeated part is drawn in one batch for the entire area.
import * as THREE from 'three';
import { parkedCars } from './traffic-cars.js';
import { makeTex, ripple } from './world-kit.js';

function busPlate() {
  const map = makeTex(128, 144, ctx => {
    ctx.fillStyle = '#175ab0'; ctx.fillRect(0,0,128,144);
    ctx.fillStyle = '#fff'; ctx.fillRect(9,9,110,126);
    ctx.fillStyle = '#173753';
    ctx.beginPath(); ctx.roundRect(31,28,66,78,12); ctx.fill();
    ctx.fillRect(35,99,12,14); ctx.fillRect(81,99,12,14);
    ctx.fillStyle = '#fff';
    ctx.fillRect(39,44,50,30); ctx.fillRect(49,35,30,4);
    ctx.fillRect(39,90,9,6); ctx.fillRect(80,90,9,6);
  });
  return new THREE.MeshStandardMaterial({map, roughness:0.65});
}

// → avoid(color) for the parked cars (traffic-cars.js parkedCars)
// pitches (area-props.js): the line markings to lay on each sports pitch
export function addFurniture(scene, objects, height = () => 0, pitches = []) {
  const avoid = parkedCars(scene, objects.filter(o=>o.kind==='car'), height);
  function group(kind, build) {
    const poses = objects.filter(o=>o.kind===kind);
    if (!poses.length) return;
    const group = new THREE.Group(); group.name = 'mapped_' + kind; scene.add(group);
    function part(geometry, material, offsets, tint) { // tint(pose): a colour per object
      const mesh = new THREE.InstancedMesh(geometry, material, poses.length * offsets.length);
      const matrix = new THREE.Matrix4(), offset = new THREE.Matrix4();
      let i=0;
      for (const pose of poses) for (const [lx,y,lz] of offsets) {
        const {x,z,h} = pose;
        matrix.makeRotationY(h).setPosition(x,height(x,z),z);
        if (tint) mesh.setColorAt(i,tint(pose));
        mesh.setMatrixAt(i++,matrix.multiply(offset.makeTranslation(lx,y,lz)));
      }
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    build(part);
  }
  const metal = new THREE.MeshStandardMaterial({color:0x47535a, roughness:0.58, metalness:0.45});
  group('bench', part => {
    const wood = new THREE.MeshStandardMaterial({color:0xb47645, roughness:0.83});
    part(new THREE.BoxGeometry(1.85,0.065,0.105), wood, [[0,0.49,-0.18],[0,0.49,-0.05],[0,0.49,0.08],[0,0.49,0.21]]);
    part(new THREE.BoxGeometry(1.85,0.13,0.055), wood, [[0,0.76,0.25],[0,0.94,0.25]]);
    part(new THREE.BoxGeometry(0.065,0.44,0.42), metal, [[-0.65,0.24,0],[0.65,0.24,0]]);
    part(new THREE.BoxGeometry(0.055,0.54,0.05), metal, [[-0.65,0.72,0.29],[0.65,0.72,0.29]]);
  });
  group('bollard', part => {
    part(new THREE.CylinderGeometry(0.09,0.11,0.88,12),metal,[[0,0.46,0]]);
    part(new THREE.CylinderGeometry(0.099,0.101,0.075,12),new THREE.MeshStandardMaterial({color:0xffdf85}),[[0,0.73,0]]);
  });
  group('bus_stop', part => {
    part(new THREE.CylinderGeometry(0.04,0.045,2.7,10),metal,[[0,1.36,0]]);
    const face = busPlate();
    part(new THREE.BoxGeometry(0.045,0.63,0.56),[face,face,metal,metal,metal,metal],[[0,2.51,0]]);
  });
  group('cafe_table', part => { // a round table, a chair either side (local ±x) facing it, and a parasol in the café's colour
    const white = new THREE.MeshStandardMaterial({color:0xe9e6df, roughness:0.5, metalness:0.2});
    part(new THREE.CylinderGeometry(0.36,0.36,0.03,16),white,[[0,0.74,0]]);
    part(new THREE.CylinderGeometry(0.025,0.025,2.4,8),metal,[[0,1.2,0]]); // (the parasol's pole through the table)
    part(new THREE.CylinderGeometry(0.22,0.24,0.03,12),metal,[[0,0.015,0]]);
    part(new THREE.BoxGeometry(0.4,0.035,0.4),metal,[[0.6,0.46,0],[-0.6,0.46,0]]);
    part(new THREE.BoxGeometry(0.035,0.4,0.38),metal,[[0.8,0.66,0],[-0.8,0.66,0]]);
    part(new THREE.BoxGeometry(0.03,0.45,0.03),metal,[0.6,-0.6].flatMap(x=>[[x-0.17,0.225,-0.17],[x-0.17,0.225,0.17],[x+0.17,0.225,-0.17],[x+0.17,0.225,0.17]]));
    const CANOPY = ['#9e2a24','#2f5b3a','#e6dcc4','#1f3350'].map(c => new THREE.Color(c));
    part(new THREE.ConeGeometry(1.15,0.42,8,1,true),new THREE.MeshStandardMaterial({roughness:0.85, side:THREE.DoubleSide}),[[0,2.32,0]],pose=>CANOPY[pose.colour ?? 0]);
  });
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
  const white = mat(0xf2f2ee, { metalness: 0.3, roughness: 0.4 }), stone = mat(0x9c978d, { roughness: 0.9 });
  const netting = mat(0xffffff, { transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
  const bar = (l, ax) => new THREE.CylinderGeometry(0.05, 0.05, l, 8).rotateZ(ax === 'x' ? Math.PI / 2 : 0).rotateX(ax === 'z' ? Math.PI / 2 : 0);
  const pick = list => pose => list[Math.abs(Math.round(pose.x * 3 + pose.z * 5)) % list.length]; // (a colour per object, from where it stands)
  const BRIGHT = ['#c8312b', '#2d64b8', '#e3b324', '#3c9a4a'].map(c => new THREE.Color(c));
  for (const [kind, W, H, D] of [['goal', 7.32, 2.44, 1.5], ['goal_small', 3, 2, 1]]) group(kind, part => { // posts on local x, the net behind (+z)
    part(bar(H), white, [[-W / 2, H / 2, 0], [W / 2, H / 2, 0]]); part(bar(W, 'x'), white, [[0, H, 0]]);
    part(new THREE.PlaneGeometry(W, H), netting, [[0, H / 2, D]]); part(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), netting, [[0, H, D / 2]]);
    part(new THREE.PlaneGeometry(D, H).rotateY(Math.PI / 2), netting, [[-W / 2, H / 2, D / 2], [W / 2, H / 2, D / 2]]);
  });
  group('hoop', part => { // the pole, an arm out over the court (+x), the board and the ring
    part(new THREE.CylinderGeometry(0.07, 0.08, 3.4, 10), metal, [[0, 1.7, 0]]); part(new THREE.BoxGeometry(1.0, 0.08, 0.08), metal, [[0.5, 3.0, 0]]);
    part(new THREE.BoxGeometry(0.05, 1.05, 1.8), white, [[1.0, 3.35, 0]]);
    part(new THREE.TorusGeometry(0.23, 0.02, 6, 16).rotateX(Math.PI / 2), mat(0xe0601c), [[1.28, 3.05, 0]]);
  });
  group('net', part => { // a tennis net along local x
    part(bar(1.07), metal, [[-6.4, 0.535, 0], [6.4, 0.535, 0]]);
    part(new THREE.PlaneGeometry(12.8, 0.88), mat(0x1c1f22, { transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }), [[0, 0.5, 0]]);
    part(new THREE.BoxGeometry(12.8, 0.06, 0.03), white, [[0, 0.93, 0]]);
  });
  group('swing', part => {
    part(bar(3, 'x'), metal, [[0, 2.2, 0]]);
    for (const t of [-0.3, 0.3]) part(new THREE.BoxGeometry(0.07, 2.3, 0.07).rotateX(t), metal, [[-1.4, 1.1, t * 1.1], [1.4, 1.1, t * 1.1]]);
    part(new THREE.BoxGeometry(0.018, 1.72, 0.018), metal, [[-0.8, 1.34, 0], [-0.4, 1.34, 0], [0.4, 1.34, 0], [0.8, 1.34, 0]]);
    part(new THREE.BoxGeometry(0.46, 0.04, 0.2), mat(0x24272a), [[-0.6, 0.47, 0], [0.6, 0.47, 0]]);
  });
  group('slide', part => { // a ladder up to a platform, the chute down along +x
    part(new THREE.BoxGeometry(0.05, 1.6, 0.05), metal, [[-1.5, 0.8, -0.25], [-1.5, 0.8, 0.25], [-0.9, 0.75, -0.25], [-0.9, 0.75, 0.25]]);
    part(new THREE.BoxGeometry(0.03, 0.03, 0.5), metal, [0.3, 0.6, 0.9, 1.2].map(y => [-1.5, y, 0]));
    part(new THREE.BoxGeometry(0.62, 0.06, 0.6), mat(0x8a5a32), [[-1.2, 1.5, 0]]);
    part(new THREE.BoxGeometry(2.4, 0.05, 0.5).rotateZ(-0.6), mat(0xffffff), [[0.08, 0.82, 0]], pick(BRIGHT));
  });
  group('climber', part => { // a 2 m cube of bars
    part(new THREE.BoxGeometry(0.06, 2, 0.06), mat(0xffffff), [[-1, 1, -1], [-1, 1, 1], [1, 1, -1], [1, 1, 1]], pick(BRIGHT));
    part(new THREE.BoxGeometry(2, 0.06, 0.06), mat(0xffffff), [[0, 1, -1], [0, 1, 1], [0, 2, -1], [0, 2, 1]], pick(BRIGHT));
    part(new THREE.BoxGeometry(0.06, 0.06, 2), mat(0xffffff), [[-1, 1, 0], [1, 1, 0], [-1, 2, 0], [1, 2, 0], [0, 2, 0]], pick(BRIGHT));
  });
  group('stall', part => { // a counter, four poles and a canopy in the stall's colour
    const AWNING = ['#b8322c', '#2f5d8a', '#3d7a45', '#d9a521'].map(c => new THREE.Color(c));
    part(new THREE.BoxGeometry(2.8, 0.9, 0.8), mat(0x8c6a46, { roughness: 0.85 }), [[0, 0.45, -0.5]]);
    part(new THREE.BoxGeometry(0.05, 2.3, 0.05), metal, [[-1.45, 1.15, -0.95], [1.45, 1.15, -0.95], [-1.45, 1.15, 0.95], [1.45, 1.15, 0.95]]);
    part(new THREE.BoxGeometry(3.1, 0.06, 2.1).rotateX(-0.12), mat(0xffffff, { roughness: 0.8 }), [[0, 2.35, 0]], pose => AWNING[pose.colour ?? 0]);
  });
  group('headstone', part => part(new THREE.BoxGeometry(0.6, 0.8, 0.12), mat(0xffffff, { roughness: 0.9 }), [[0, 0.4, 0]], pick(['#9c978d', '#8a8780', '#b1aca2', '#6e6c68'].map(c => new THREE.Color(c)))));
  group('cross', part => { part(new THREE.BoxGeometry(0.1, 1.1, 0.1), stone, [[0, 0.55, 0]]); part(new THREE.BoxGeometry(0.5, 0.1, 0.1), stone, [[0, 0.8, 0]]); });
  group('fountain', part => { // a stone basin of water and a bowl on a column in the middle
    part(new THREE.CylinderGeometry(2.5, 2.6, 0.5, 28, 1, true), mat(0xb5ada0, { roughness: 0.85, side: THREE.DoubleSide }), [[0, 0.25, 0]]);
    part(new THREE.TorusGeometry(2.55, 0.1, 6, 28).rotateX(Math.PI / 2), mat(0xb5ada0, { roughness: 0.85 }), [[0, 0.5, 0]]);
    part(new THREE.CircleGeometry(2.48, 28).rotateX(-Math.PI / 2), ripple(mat(0x3d6c86, { roughness: 0.06, metalness: 0.15 })), [[0, 0.38, 0]]);
    part(new THREE.CylinderGeometry(0.22, 0.32, 1.4, 12), mat(0xb5ada0, { roughness: 0.85 }), [[0, 0.7, 0]]);
    part(new THREE.CylinderGeometry(0.9, 0.35, 0.28, 16), mat(0xb5ada0, { roughness: 0.85 }), [[0, 1.45, 0]]);
  });
  group('statue', part => { // a figure in bronze on a stone plinth
    const bronze = mat(0x5e6b55, { metalness: 0.6, roughness: 0.45 });
    part(new THREE.BoxGeometry(1.2, 1.5, 1.2), stone, [[0, 0.75, 0]]);
    part(new THREE.CapsuleGeometry(0.24, 0.9, 4, 10), bronze, [[0, 2.25, 0]]); part(new THREE.SphereGeometry(0.16, 12, 8), bronze, [[0, 3.0, 0]]);
    part(new THREE.CapsuleGeometry(0.07, 0.6, 3, 6).rotateZ(-0.5), bronze, [[0.2, 2.45, 0.28]]);
  });
  group('bin', part => { part(new THREE.CylinderGeometry(0.22, 0.19, 0.85, 12), mat(0x2f4a3a, { metalness: 0.4 }), [[0, 0.43, 0]]); part(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 12), metal, [[0, 0.87, 0]]); });
  group('post_box', part => { // shortcut: always a red pillar box; country colours (yellow in France, blue in the US) when someone asks
    part(new THREE.CylinderGeometry(0.25, 0.27, 1.15, 14), mat(0xb0201c, { roughness: 0.45, metalness: 0.2 }), [[0, 0.58, 0]]);
    part(new THREE.SphereGeometry(0.26, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xb0201c, { roughness: 0.45, metalness: 0.2 }), [[0, 1.15, 0]]);
    part(new THREE.BoxGeometry(0.04, 0.05, 0.26), mat(0x111111), [[0.25, 0.95, 0]]);
  });
  group('bike_rack', part => { // hoops along local x, a bike in two of them
    part(new THREE.TorusGeometry(0.42, 0.025, 6, 14, Math.PI).rotateY(Math.PI / 2), metal, [-1.2, -0.4, 0.4, 1.2].map(x => [x, 0, 0]));
    const wheel = new THREE.TorusGeometry(0.33, 0.025, 6, 18).rotateY(Math.PI / 2), frame = mat(0xffffff, { metalness: 0.4 });
    part(wheel, mat(0x1b1c1e), [[-0.25, 0.34, -0.52], [-0.25, 0.34, 0.52], [0.95, 0.34, -0.52], [0.95, 0.34, 0.52]]);
    part(new THREE.BoxGeometry(0.03, 0.03, 0.95), frame, [[-0.25, 0.62, 0], [0.95, 0.62, 0]], pick(BRIGHT));
    part(new THREE.BoxGeometry(0.03, 0.5, 0.03).rotateX(0.35), frame, [[-0.25, 0.55, 0.15], [0.95, 0.55, 0.15]], pick(BRIGHT));
    part(new THREE.BoxGeometry(0.03, 0.03, 0.5), metal, [[-0.25, 0.98, -0.42], [0.95, 0.98, -0.42]]);
  });
  group('shelter', part => { // a roof, glass back and ends, a bench along the back (+z); open to the street (-z)
    const glass = mat(0xc9dbe0, { transparent: true, opacity: 0.25, roughness: 0.1, metalness: 0.2, depthWrite: false });
    part(new THREE.BoxGeometry(3.6, 0.08, 1.5), mat(0x30353a, { metalness: 0.4 }), [[0, 2.4, 0.05]]);
    part(new THREE.BoxGeometry(3.6, 2.2, 0.03), glass, [[0, 1.25, 0.72]]); part(new THREE.BoxGeometry(0.03, 2.2, 1.3), glass, [[-1.8, 1.25, 0.08], [1.8, 1.25, 0.08]]);
    part(new THREE.BoxGeometry(0.06, 2.4, 0.06), metal, [[-1.8, 1.2, 0.72], [1.8, 1.2, 0.72], [-1.8, 1.2, -0.6], [1.8, 1.2, -0.6]]);
    part(new THREE.BoxGeometry(2.4, 0.05, 0.38), metal, [[0, 0.48, 0.45]]);
  });
  // advertising and fountains of the street (the posters on them: ad-mesh.js)
  const green = mat(0x24443a, { metalness: 0.45, roughness: 0.5 }), dark = mat(0x34393e, { metalness: 0.5, roughness: 0.45 });
  group('ad_column', part => { // a Morris column: plinth, the drum the posters wrap, a cornice, a dome and its finial
    part(new THREE.CylinderGeometry(0.66, 0.7, 0.55, 20), green, [[0, 0.27, 0]]); part(new THREE.CylinderGeometry(0.58, 0.58, 2.2, 20), green, [[0, 1.65, 0]]);
    part(new THREE.CylinderGeometry(0.7, 0.62, 0.22, 20), green, [[0, 2.86, 0]]);
    part(new THREE.SphereGeometry(0.62, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1), green, [[0, 2.97, 0]]); part(new THREE.SphereGeometry(0.1, 10, 6), green, [[0, 3.5, 0]]);
  });
  group('poster_box', part => { part(new THREE.BoxGeometry(1.3, 1.86, 0.14), dark, [[0, 1.4, 0]]); part(new THREE.BoxGeometry(0.5, 0.48, 0.12), dark, [[0, 0.24, 0]]); });
  group('billboard', part => { part(new THREE.BoxGeometry(4.2, 3.0, 0.24), dark, [[0, 4.0, 0]]); part(new THREE.CylinderGeometry(0.11, 0.13, 2.6, 10), dark, [[-1.3, 1.3, 0], [1.3, 1.3, 0]]); });
  group('board', part => { part(new THREE.BoxGeometry(1.2, 1.5, 0.08), dark, [[0, 1.4, 0]]); part(new THREE.BoxGeometry(0.06, 0.7, 0.06), dark, [[-0.5, 0.35, 0], [0.5, 0.35, 0]]); });
  group('wallace', part => { // a Wallace fountain: plinth, four figures holding up a dome, all in green cast iron
    part(new THREE.CylinderGeometry(0.42, 0.48, 0.55, 8), green, [[0, 0.27, 0]]); part(new THREE.CylinderGeometry(0.3, 0.34, 0.4, 8), green, [[0, 0.75, 0]]);
    part(new THREE.CapsuleGeometry(0.07, 0.9, 3, 6), green, [[0.2, 1.45, 0], [-0.2, 1.45, 0], [0, 1.45, 0.2], [0, 1.45, -0.2]]);
    part(new THREE.CylinderGeometry(0.38, 0.32, 0.14, 8), green, [[0, 2.0, 0]]); part(new THREE.ConeGeometry(0.4, 0.5, 8), green, [[0, 2.32, 0]]);
  });
  group('flagpole', part => { part(new THREE.CylinderGeometry(0.04, 0.07, 9, 8), white, [[0, 4.5, 0]]); part(new THREE.SphereGeometry(0.08, 8, 6), mat(0xc9a43a, { metalness: 0.8, roughness: 0.3 }), [[0, 9.05, 0]]); });
  pitchLines(scene, pitches, height);
  return avoid;
}

// Each pitch's markings, a texture per sport stretched over its box and laid on the ground (draped over a gentle slope).
const LINES = {
  soccer(c, w, h) { c.strokeRect(4, 4, w - 8, h - 8); c.beginPath(); c.moveTo(w / 2, 4); c.lineTo(w / 2, h - 4); c.stroke(); c.beginPath(); c.arc(w / 2, h / 2, h * 0.14, 0, Math.PI * 2); c.stroke();
    for (const x of [4, w - 4]) { const s = x < w / 2 ? 1 : -1; c.strokeRect(Math.min(x, x + s * w * 0.15), h * 0.2, w * 0.15, h * 0.6); c.strokeRect(Math.min(x, x + s * w * 0.05), h * 0.37, w * 0.05, h * 0.26); } },
  basketball(c, w, h) { c.strokeRect(4, 4, w - 8, h - 8); c.beginPath(); c.moveTo(w / 2, 4); c.lineTo(w / 2, h - 4); c.stroke(); c.beginPath(); c.arc(w / 2, h / 2, h * 0.12, 0, Math.PI * 2); c.stroke();
    for (const x of [4, w - 4]) { const s = x < w / 2 ? 1 : -1; c.strokeRect(Math.min(x, x + s * w * 0.2), h * 0.36, w * 0.2, h * 0.28); c.beginPath(); c.arc(x + s * w * 0.05, h / 2, h * 0.45, -Math.PI / 2, Math.PI / 2, s < 0); c.stroke(); } },
  tennis(c, w, h) { c.strokeRect(4, 4, w - 8, h - 8); for (const y of [h * 0.12, h * 0.88]) { c.beginPath(); c.moveTo(4, y); c.lineTo(w - 4, y); c.stroke(); }
    for (const x of [w * 0.27, w * 0.73]) { c.beginPath(); c.moveTo(x, h * 0.12); c.lineTo(x, h * 0.88); c.stroke(); } c.beginPath(); c.moveTo(w * 0.27, h / 2); c.lineTo(w * 0.73, h / 2); c.stroke(); },
  other(c, w, h) { c.strokeRect(4, 4, w - 8, h - 8); },
};
const lineTex = {}, lineMat = {};
function pitchLines(scene, pitches, height) {
  if (!pitches.length) return;
  const group = new THREE.Group(); group.name = 'pitch_lines'; scene.add(group);
  for (const { x, z, h, l, w, sport } of pitches) {
    const map = lineTex[sport] ??= makeTex(512, 256, (c, W, H) => { c.strokeStyle = '#fff'; c.lineWidth = 4; LINES[sport](c, W, H); });
    const g = new THREE.PlaneGeometry(2 * l, 2 * w, Math.ceil(l / 4), Math.ceil(w / 4)).rotateX(-Math.PI / 2).rotateY(h).translate(x, 0, z), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)) + 0.05);
    const mesh = new THREE.Mesh(g, lineMat[sport] ??= new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }));
    mesh.receiveShadow = true; mesh.renderOrder = 1; group.add(mesh);
  }
}
