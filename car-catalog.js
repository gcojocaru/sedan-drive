// The cars you can drive on the real map, in the order the picker and the multiplayer design number use (0 sedan,
// 1 VAZ, then the Sketchfab models). Each entry returns buildCar()'s shape: the procedural sedan, the VAZ loader, or
// sketchfab-car.js for a .glb. A model file lives in models/ with its licence and author in models/README.md.
// Each car carries props, its driving character: power on the engine's force, top the clamp on its speed (m/s),
// brake on how hard the brakes bite. The sedan is the stock car (all 1), so the test track, which drives the sedan's
// tune directly, keeps comparable lap times. stats are the real car's rated figures, for the picker only — the drive
// follows props, and hp orders the cars the same way power does. voice is the engine's sound: cyl cylinders (the
// firing loop and its warble), diesel clatter (0–1), rough firings, the exhaust's tone (cutoff) and a turbo whistle
// (0–1); without one the engine sounds like the stock sedan. The model loaders are imported only when a car is
// asked for, so this module stays plain enough for the Node tests.
export const CARS = [
  { id: 'sedan', name: 'Sedan (Logan-style)', kind: 'sedan', colour: 0x7a0f1c, // (colour: the stand-in's paint)
    props: { power: 1, top: 50, brake: 1 }, stats: { engine: '1.6 MPI', hp: 90, nm: 128, nought: 11.5 }, voice: { cyl: 4 } },
  { id: 'vaz', name: 'VAZ-2101 Zhiguli', kind: 'vaz', url: './models/vaz-2101.glb', colour: 0xd6c7a5,
    props: { power: 0.72, top: 39, brake: 0.9 }, stats: { engine: '1.2', hp: 62, nm: 87, nought: 20 }, // 62 hp and 140 km/h when new
    voice: { cyl: 4, rough: 0.2, cutoff: 330 } }, // a thrashy old four: tappet rattle and a muffled exhaust
  { id: 'skoda', name: '2000 Škoda Octavia', kind: 'glb', url: './models/skoda-octavia.glb', colour: 0x2e4a6b,
    props: { power: 1.05, top: 47, brake: 1.1 }, stats: { engine: '1.9 TDI', hp: 110, nm: 235, nought: 10.6 },
    voice: { cyl: 4, diesel: 1, cutoff: 340 }, // the TDI's clatter
    paint: '^primary$' }, // (its body material is `primary`; `negru` is the black trim, and bigger)
  { id: 'mazda', name: '2020 Mazda CX-5', kind: 'glb', url: './models/mazda-cx-5.glb', colour: 0x8c1b1b,
    props: { power: 1.3, top: 50, brake: 1.05 }, stats: { engine: '2.5 Skyactiv-G', hp: 194, nm: 258, nought: 9.3 },
    voice: { cyl: 4, rough: 0.05, cutoff: 460 }, // a modern, refined four
    paint: '^Paint_Color$', glass: '^Index_0_2$', head: '^Index_0_2_SS$', tail: '^Index_0_2_SS$', noInside: true },
  { id: 'volvo', name: 'Volvo S60 R', kind: 'glb', url: './models/volvo-s60r.glb', colour: 0x1f3a5f,
    props: { power: 1.5, top: 55, brake: 1.25 }, stats: { engine: '2.5 turbo five', hp: 300, nm: 400, nought: 5.8 },
    voice: { cyl: 5, turbo: 0.5 }, // the inline five's warble, and a whistle as the turbo spools
    paint: '^body$', glass: '^(window|windows_int|lglass)$', head: '^hlight$', tail: '^TLIGHT$' },
  { id: 'dacia', name: 'Dacia Logan MCV', kind: 'glb', url: './models/dacia-logan-mcv.glb', colour: 0x3d5a3a,
    props: { power: 0.88, top: 44, brake: 1 }, stats: { engine: '1.5 dCi', hp: 85, nm: 200, nought: 13 },
    voice: { cyl: 4, diesel: 0.55, cutoff: 360 }, // a modern common-rail: a softer clatter than the old TDI
    paint: '^body1$', glass: '^window$', head: '^MaterialLowAndHighBeam$|^MaterialHighBeam$', tail: '^MaterialBrake$', brakeRev: '^MaterialReverse$',
    wheels: { copy: 'WheelMesh', at: ['SuspensionFrontLeft', 'SuspensionFrontRight', 'SuspensionBackLeft', 'SuspensionBackRight'] } }
];

export const carOf = id => CARS.find(c => c.id === id) ?? CARS[0];
export const carType = id => Math.max(0, CARS.findIndex(c => c.id === id));
export const colourOf = type => CARS[type]?.colour ?? CARS[0].colour;

// A car's driving character made safe to use: an unknown id or an entry without props drives like the stock sedan.
export function carProps(id) {
  const p = carOf(id).props || {};
  return { power: p.power ?? 1, top: p.top ?? 50, brake: p.brake ?? 1 };
}

// The car's engine voice made safe: an unknown id or an entry without one sounds like the stock sedan's four.
export function carVoice(id) {
  const v = carOf(id).voice || {}, ok = x => Number.isFinite(x) && x >= 0 ? x : undefined;
  return { cyl: v.cyl === 5 ? 5 : 4, diesel: Math.min(1, ok(v.diesel) ?? 0), rough: ok(v.rough), cutoff: ok(v.cutoff), turbo: Math.min(1, ok(v.turbo) ?? 0) };
}

// Rated in-game top speed in km/h, shared by the picker and race grid.
export const ratedKmh = id => Math.round(carProps(id).top * 3.6);

// What the picker says about a car, in plain words: how the engine feels, how the brakes bite, its rated top speed.
export function carSpec(id) {
  const p = carProps(id);
  const eng = p.power >= 1.35 ? 'Strong' : p.power >= 1.05 ? 'Peppy' : p.power >= 0.95 ? 'Average' : p.power >= 0.82 ? 'Modest' : 'Tired';
  const brk = p.brake >= 1.15 ? 'strong brakes' : p.brake >= 1.02 ? 'good brakes' : p.brake >= 0.95 ? 'average brakes' : 'soft brakes';
  return eng + ' engine, ' + brk + ', top speed ' + ratedKmh(id) + ' km/h';
}

// The car's rated figures as the maker gave them (display only, the drive follows props): '' when the entry has none.
export function carStats(id) {
  const s = carOf(id).stats;
  return s ? s.engine + ' · ' + s.hp + ' hp · ' + s.nm + ' Nm · 0–100 km/h in ' + s.nought + ' s' : '';
}

export function loadCar(id) {
  const c = carOf(id);
  return c.kind === 'sedan' ? import('./sedan-model.js').then(m => m.buildCar())
    : c.kind === 'vaz' ? import('./vaz-model.js').then(m => m.loadVaz(c.url))
    : import('./sketchfab-car.js').then(m => m.loadGlbCar(c.url, c));
}
