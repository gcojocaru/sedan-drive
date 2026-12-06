import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drivingAudio, engineTone, firingPulses, RPM0, trafficVoices, tyreSound, impactSound, chimeNotes, sensorPeriod, ambienceMix } from '../driving-audio.js';

test('the engine note follows the revs; the throttle makes it louder, brighter and rougher, and draws in air', () => {
  const idle = engineTone(800), cruise = engineTone(2000, 0), pull = engineTone(2000, 1), high = engineTone(5500, 1);
  assert.ok(idle.frequency > 20 && idle.frequency < 30, 'four cylinders firing at 800 rpm: ' + idle.frequency);
  assert.equal(pull.frequency, cruise.frequency);
  assert.ok(pull.gain > cruise.gain && pull.cutoff > cruise.cutoff && pull.drive > cruise.drive, 'load opens it up');
  assert.ok(pull.intake > 0 && cruise.intake === 0, 'intake hiss only with the throttle open');
  assert.ok(Math.abs(high.rate / idle.rate - 5500 / 800) < 1e-9 && high.gain > pull.gain);
});

test('the exhaust pulses: four an engine cycle, each cylinder a little different, no offset, peak 1', () => {
  const rate = 8000, cycles = 6, p = firingPulses(rate, cycles, () => 0.5), gap = rate * 60 / RPM0 / 2;
  assert.equal(p.length, Math.round(gap * 4 * cycles));
  const peaks = Array.from({ length: 4 * cycles }, (_, f) => Math.max(...p.subarray(Math.round(f * gap), Math.round(f * gap + 0.004 * rate))));
  assert.ok(peaks.every(x => x > 0.6), 'a pulse at every firing: ' + peaks.map(x => x.toFixed(2)));
  assert.ok(new Set(peaks.slice(0, 4).map(x => x.toFixed(3))).size === 4, 'no two cylinders alike');
  for (let f = 4; f < peaks.length; f++) assert.ok(Math.abs(peaks[f] - peaks[f - 4]) < 1e-4, 'each cylinder steady from cycle to cycle (the loop has no seam)');
  assert.ok(Math.abs(p.reduce((a, x) => a + x, 0) / p.length) < 1e-6 && Math.max(...p.map(Math.abs)) === 1);
  const rough = firingPulses(rate, cycles); assert.notDeepEqual(rough.subarray(0, 50), p.subarray(0, 50), 'firings vary');
});

test('the car\'s own voice: five cylinders loop five pulses a cycle, and a diesel strains and draws less air', () => {
  const rate = 8000, cycles = 6, five = firingPulses(rate, cycles, () => 0.5, { cyl: 5 }), gap = rate * 120 / RPM0 / 5;
  assert.equal(five.length, Math.round(gap * 5 * cycles), 'two revolutions hold five firings');
  const peaks = Array.from({ length: 5 * cycles }, (_, f) => Math.max(...five.subarray(Math.round(f * gap), Math.round(f * gap + 0.004 * rate))));
  assert.ok(peaks.every(x => x > 0.6), 'a pulse at every firing');
  assert.ok(new Set(peaks.slice(0, 5).map(x => x.toFixed(3))).size === 5, 'no two cylinders alike: the warble');
  assert.deepEqual(firingPulses(rate, cycles, () => 0.5), firingPulses(rate, cycles, () => 0.5, {}), 'no voice is the stock four, to the sample');
  const petrol = engineTone(2000, 1), tdi = engineTone(2000, 1, { diesel: 1, cutoff: 340 });
  assert.ok(tdi.drive > petrol.drive && tdi.cutoff < petrol.cutoff && tdi.intake < petrol.intake, 'the diesel strains harder, duller, drawing less air');
});

test('toggling driving sounds survives a new area and works without Web Audio', t => {
  const items = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: k => items.get(k) ?? null, setItem: (k, v) => items.set(k, v),
  } });
  t.after(() => previous ? Object.defineProperty(globalThis, 'sessionStorage', previous) : delete globalThis.sessionStorage);
  const first = drivingAudio();
  first.activate();
  first.update(8, true, false);
  first.tuningStatic();
  first.tuningStatic.start(0.5);
  first.tuningStatic.setVolume(0.25);
  first.tuningStatic.stop();
  first.traffic([{ id: 1, x: 5, z: 0, h: 0, v: 10, braking: false, still: 0, paint: 3 }], { x: 0, z: 0, fx: 1, fz: 0, vx: 0, vz: 0 });
  first.update(8, false, true, { hb: true, steer: 0.3 });
  first.impact(12, 'car'); first.horn(true); first.horn(false);
  first.honkAt({ id: 1, x: 5, z: 0, h: 0, v: 0 }, { x: 0, z: 0, fx: 1, fz: 0, vx: 0, vz: 0 });
  assert.equal(typeof first.park, 'function'); first.park(true); first.park(false); // parked radio mode (no Web Audio: safe no-ops)
  assert.equal(typeof first.hold, 'function'); first.hold(true); first.hold(false); // photo mode (no Web Audio: safe no-ops)
  assert.equal(first.toggleMute(), true);
  assert.equal(drivingAudio().toggleMute(), false);
  assert.equal(drivingAudio().toggleMute(), true);
  const volvo = drivingAudio({ cyl: 5, turbo: 0.5 }), tdi = drivingAudio({ diesel: 1, cutoff: 340 }); // a voice is only sound: nothing here needs Web Audio
  volvo.activate(); tdi.activate(); volvo.update(12, true, false); tdi.impact(8, 'wall'); volvo.horn(true); volvo.horn(false);
});

// a listener at the origin facing east (+x), standing still
const ear = (extra = {}) => ({ x: 0, z: 0, fx: 1, fz: 0, vx: 0, vz: 0, wet: 0, ...extra });
const car = (extra = {}) => ({ id: 1, x: 30, z: 0, h: 0, v: 0, braking: false, still: 0, paint: 3, ...extra });

test('a passing car sounds higher coming and lower going', () => {
  const [coming] = trafficVoices([car({ h: Math.PI, v: 14 })], ear()), [going] = trafficVoices([car({ v: 14 })], ear());
  assert.ok(Math.abs(coming.frequency / going.frequency - (343 + 14) / (343 - 14)) < 1e-9);
  const [still] = trafficVoices([car()], ear()), [drivingAt] = trafficVoices([car()], ear({ vx: 14 })); // the listener moving towards a parked car
  assert.ok(drivingAt.frequency > still.frequency);
});

test('a car reversing (another player backing off) sounds like one going that fast, and every number is finite', () => {
  const [back] = trafficVoices([car({ v: -6, brake: 0 })], ear()), [fwd] = trafficVoices([car({ h: Math.PI, v: 6 })], ear());
  for (const k of ['frequency', 'cutoff', 'gain', 'hiss', 'pan', 'near']) assert.ok(Number.isFinite(back[k]), k + ' is ' + back[k]);
  assert.ok(back.hiss > 0); assert.ok(Math.abs(back.frequency - fwd.frequency) < 1e-9, 'the same travel, the same pitch');
});

test('traffic is panned to its side of the listener and fades with distance', () => {
  const [north] = trafficVoices([car({ x: 0, z: -20 })], ear()), [south] = trafficVoices([car({ x: 0, z: 20 })], ear());
  assert.ok(north.pan < -0.7 && south.pan > 0.7, 'facing east, north is on the left');
  const [ahead] = trafficVoices([car()], ear());
  assert.ok(Math.abs(ahead.pan) < 1e-9);
  const voices = trafficVoices([5, 20, 60, 90, 40, 10].map((x, id) => car({ id, x, v: 8 })), ear(), 4);
  assert.deepEqual(voices.map(v => v.id), [0, 5, 1, 4], 'the four nearest, loudest first, none beyond 80 m');
  assert.ok(voices[0].gain > voices[1].gain && voices[1].gain > voices[3].gain);
});

test('tyres hiss with speed, more on a wet road, and cars honk at a player in their way', () => {
  const [parked] = trafficVoices([car()], ear()), [fast] = trafficVoices([car({ v: 16 })], ear()), [wet] = trafficVoices([car({ v: 16 })], ear({ wet: 1 }));
  assert.ok(parked.hiss === 0 && fast.hiss > 0 && wet.hiss > fast.hiss * 2);
  const me = {}, held = car({ ahead: me, still: 4 });
  assert.ok(trafficVoices([held], ear({ me }))[0].honk);
  assert.ok(!trafficVoices([{ ...held, still: 1 }], ear({ me }))[0].honk, 'not straight away');
  assert.ok(!trafficVoices([{ ...held, ahead: car() }], ear({ me }))[0].honk, 'not at another car');
});

test('tyres squeal on the handbrake, cornering at the limit and sliding, on hard ground only; ordinary braking is quiet', () => {
  assert.equal(tyreSound(2, true, { hb: true }).squeal, 0, 'not at walking pace');
  assert.equal(tyreSound(15, false, { steer: 0.02 }).squeal, 0, 'not cruising');
  assert.equal(tyreSound(25, true).squeal, 0, 'not braking: the brakes groan instead, as with ABS');
  const handbrake = tyreSound(15, false, { hb: true }).squeal;
  const cornering = tyreSound(14, false, { steer: 0.2 }).squeal, sliding = tyreSound(12, false, { slip: 0.4 }).squeal;
  assert.ok(handbrake > 0.9 && cornering > 0.5 && sliding > 0.9, [handbrake, cornering, sliding].join());
  assert.ok(tyreSound(14, false, { steer: 0.14, grip: 0.65 }).squeal > tyreSound(14, false, { steer: 0.14 }).squeal + 0.5, 'less grip, more squeal for the same turn');
  const grass = tyreSound(15, false, { hb: true, rough: true }), snow = tyreSound(15, false, { hb: true, snow: 1 }), wet = tyreSound(15, false, { hb: true, wet: 1 });
  assert.ok(grass.squeal === 0 && grass.rumble > 0.9 && snow.squeal === 0 && snow.rumble > 0);
  assert.ok(wet.squeal < handbrake && wet.swish > 0 && tyreSound(15, false).swish === 0);
});

test('full brakes from speed groan; part brakes and slow stops are quiet; the road roars with speed', () => {
  assert.ok(tyreSound(25, 1).brake > 0.6 && tyreSound(25, true).brake === tyreSound(25, 1).brake);
  assert.equal(tyreSound(25, 0.6).brake, 0, 'not on a part brake');
  assert.equal(tyreSound(10, 1).brake, 0, 'not from town speeds');
  assert.equal(tyreSound(25, 1, { rough: true }).brake, 0, 'not off the road');
  const slow = tyreSound(8, false).roll, fast = tyreSound(30, false).roll;
  assert.ok(slow > 0 && fast > 3 * slow && fast <= 1 && tyreSound(30, false, { rough: true }).roll === 0);
});

test('the wind rises with speed, on any ground', () => {
  assert.equal(tyreSound(10, false).wind, 0, 'not in town traffic');
  const at60 = tyreSound(17, false).wind, at130 = tyreSound(36, false).wind;
  assert.ok(at60 > 0 && at130 > 10 * at60 && at130 <= 1, [at60, at130].join());
  assert.equal(tyreSound(36, false, { rough: true }).wind, at130);
});

test('crashes sound by how hard and into what', () => {
  assert.equal(impactSound(0.3, 'wall'), null);
  assert.equal(impactSound(1, 'car'), null, 'leaning on it makes no noise');
  const tap = impactSound(2, 'wall'), smash = impactSound(14, 'wall');
  assert.ok(smash.thump > tap.thump && smash.crunch > tap.crunch && smash.cutoff > tap.cutoff && smash.decay > tap.decay);
  assert.ok(smash.ring === 0 && smash.glass === 0, 'a wall neither rings nor breaks glass');
  assert.ok(impactSound(5, 'post').ring > impactSound(5, 'car').ring && impactSound(5, 'car').ring > 0);
  assert.ok(impactSound(5, 'car').glass === 0 && impactSound(14, 'car').glass > 0, 'glass only breaks in a hard hit');
  const thud = impactSound(8, 'person');
  assert.ok(thud.thump > 0 && !thud.crunch && !thud.ring && !thud.glass && thud.cutoff < impactSound(8, 'wall').cutoff, 'a person is a soft thud');
});

test('a traffic car braking hard screeches', () => {
  assert.ok(trafficVoices([car({ v: 12, brake: 8 })], ear())[0].screech);
  assert.ok(!trafficVoices([car({ v: 12, brake: 3 })], ear())[0].screech, 'not for an ordinary stop');
  assert.ok(!trafficVoices([car({ v: 2, brake: 8 })], ear())[0].screech, 'not at walking pace');
});

test('the results card chimes: short notes, stars rising one by one, a level-up rising, a ruined load falling', () => {
  for (const kind of ['tick', 'coin', 'star', 'level', 'fail']) {
    const notes = chimeNotes(kind);
    assert.ok(notes.length >= 1 && notes.length <= 4, kind);
    for (const [f, t, d] of notes) assert.ok(f > 200 && f < 4000 && t >= 0 && d > 0 && t + d < 1, kind);
  }
  const star = i => chimeNotes('star', i)[0][0];
  assert.ok(star(0) < star(1) && star(1) < star(2));
  const level = chimeNotes('level'), fail = chimeNotes('fail');
  assert.ok(level.at(-1)[0] > level[0][0] && fail.at(-1)[0] < fail[0][0]);
  assert.deepEqual(chimeNotes('nothing'), []);
  assert.equal(typeof drivingAudio().chime, 'function');
});

test('a held corner (85% of the grip) is quiet; braking into it, the tyres squeal; scraping a wall grinds', () => {
  const v = 14, held = Math.atan(0.85 * 15 * 2.63 / v / v); // drive-core.js keeps held keys at this lock
  assert.equal(tyreSound(v, 0, { steer: held }).squeal, 0, 'an ordinary corner');
  assert.equal(tyreSound(v, 0.35, { steer: held }).squeal, 0, 'a touch of brake in it');
  assert.ok(tyreSound(v, 1, { steer: held }).squeal > 0.9, 'full brakes in it');
  assert.equal(tyreSound(v, 0).scrape, 0);
  assert.ok(tyreSound(2, 0, { scrape: true }).scrape > 0.2 && tyreSound(v, 0, { scrape: true }).scrape === 1, 'louder the faster');
  assert.equal(tyreSound(0.5, 0, { scrape: true }).scrape, 0, 'not at a crawl');
});

test('the parking sensors beep faster as the gap closes, and hold one tone inside 0.3 m', () => {
  assert.equal(sensorPeriod(Infinity), Infinity);
  assert.ok(sensorPeriod(1.8) > 0.55 && sensorPeriod(1.8) < 0.7, 'far: slow ' + sensorPeriod(1.8));
  assert.ok(sensorPeriod(1) < sensorPeriod(1.5) && sensorPeriod(0.5) < sensorPeriod(1));
  assert.equal(sensorPeriod(0.2), 0.1); assert.equal(sensorPeriod(0), 0.1);
  assert.ok(chimeNotes('beep').length === 1);
});

test('the city around: a far rumble that fades in the small hours and the country, birds by day and not in rain, sirens in a city', () => {
  const day = ambienceMix({ city: 1, hour: 14 }), late = ambienceMix({ city: 1, hour: 3 }), country = ambienceMix({ city: 0.05, hour: 14 });
  assert.ok(day.hum > 2 * late.hum && day.hum > 3 * country.hum);
  assert.equal(ambienceMix({ hour: 1 }).birds, 0); assert.ok(ambienceMix({ hour: 6.5 }).birds > ambienceMix({ hour: 13 }).birds, 'the dawn chorus');
  assert.ok(country.birds > day.birds); assert.ok(ambienceMix({ hour: 13, rain: 1 }).birds < 0.1 * ambienceMix({ hour: 13 }).birds);
  assert.equal(ambienceMix({ hour: 13 }).rain, 0); assert.ok(ambienceMix({ hour: 13, rain: 1 }).rain > 0);
  assert.equal(country.siren < day.siren, true); assert.equal(ambienceMix({ city: 0 }).siren, 0);
  assert.ok(ambienceMix({ city: 1, hour: 14, speed: 30 }).hum < day.hum, 'the road and the wind cover it at speed');
  assert.ok(ambienceMix({ city: 1, hour: 14, snow: 1 }).hum < day.hum, 'snow muffles the city');
});
