// The cars you can drive on the real map, in the order the picker and the multiplayer design number use (0 sedan,
// 1 VAZ, then the Sketchfab models). Each entry returns buildCar()'s shape: the procedural sedan, the VAZ loader, or
// sketchfab-car.js for a .glb. A model file lives in models/ with its licence and author in models/README.md.
import { buildCar } from './sedan-model.js';
import { loadVaz } from './vaz-model.js';
import { loadGlbCar } from './sketchfab-car.js';

export const CARS = [
  { id: 'sedan', name: 'Sedan (Logan-style)', kind: 'sedan', colour: 0x7a0f1c }, // (colour: the stand-in's paint)
  { id: 'vaz', name: 'VAZ-2101 Zhiguli', kind: 'vaz', url: './models/vaz-2101.glb', colour: 0xd6c7a5 },
  { id: 'skoda', name: '2000 Škoda Octavia', kind: 'glb', url: './models/skoda-octavia.glb', colour: 0x2e4a6b,
    paint: '^primary$', head: '^front$', tail: '^(back|far_rear)' },
  { id: 'mazda', name: '2020 Mazda CX-5', kind: 'glb', url: './models/mazda-cx-5.glb', colour: 0x8c1b1b,
    paint: '^Paint_Color$', glass: '^Index_0_2$', head: '^Index_0_2_SS$', tail: '^Index_0_2_SS$', noInside: true },
  { id: 'volvo', name: 'Volvo S60 R', kind: 'glb', url: './models/volvo-s60r.glb', colour: 0x1f3a5f,
    paint: '^body$', glass: '^(window|windows_int|lglass)$', head: '^hlight$', tail: '^TLIGHT$' },
  { id: 'dacia', name: 'Dacia Logan MCV', kind: 'glb', url: './models/dacia-logan-mcv.glb', colour: 0x3d5a3a,
    paint: '^body1$', glass: '^window$', head: '^MaterialLowAndHighBeam$|^MaterialHighBeam$', tail: '^MaterialBrake$', brakeRev: '^MaterialReverse$',
    wheels: { copy: 'WheelMesh', at: ['SuspensionFrontLeft', 'SuspensionFrontRight', 'SuspensionBackLeft', 'SuspensionBackRight'] } }
];

export const carOf = id => CARS.find(c => c.id === id) ?? CARS[0];
export const carType = id => Math.max(0, CARS.findIndex(c => c.id === id));
export const colourOf = type => CARS[type]?.colour ?? CARS[0].colour;

export function loadCar(id) {
  const c = carOf(id);
  return c.kind === 'sedan' ? Promise.resolve(buildCar()) : c.kind === 'vaz' ? loadVaz(c.url) : loadGlbCar(c.url, c);
}
