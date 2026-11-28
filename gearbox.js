// The automatic gearbox and engine speed of the driven car (drive-core.js step() runs it), also used to give the
// traffic's engines believable revs (driving-audio.js). Pure, tested in Node.

export const WHEEL = 0.308; // m, the wheel radius (drive-core.js spins the wheels by it)
// Overall ratios (gearbox × final drive) of the five forward gears and reverse; engine rpm at idle and the most it turns.
export const GEARS = [13.9, 8.2, 5.6, 4.2, 3.3], REVERSE = 13, IDLE = 800, REDLINE = 6200;
const PER = 60 / (2 * Math.PI * WHEEL); // engine rpm per m/s at an overall ratio of 1
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Engine rpm at road speed v (m/s) in gear (1–5, or -1 for reverse), with the clutch in.
export const rpmAt = (v, gear) => Math.abs(v) * PER * (gear < 0 ? REVERSE : GEARS[gear - 1]);
// The gear a car at speed v settles in: the highest that keeps the engine at `low` rpm or more.
export function settledGear(v, low = 1500) { for (let g = GEARS.length; g > 1; g--) if (rpmAt(v, g) >= low) return g; return 1; }

// One step (dt s) of the gearbox of st = { v, gear, rpm, shift, pedal, load, acc }, with the throttle at thr (0–1).
// The pedal follows the throttle over about a second (a held key floors it; letting go lifts it at once), and with how
// fast the car is gaining speed (acc, m/s², smoothed) sets the shift points: gently the box changes up at 2400 rpm,
// flat out and pulling hard at 5400, and it changes down as the revs fall (sooner with the pedal down and the car
// pulling: a kickdown). Flat out but no longer gaining speed it changes up as if driven gently, so it doesn't sit at
// high revs. A shift takes a quarter of a second, the drive cut meanwhile. Pulling away the
// torque converter lets the engine run up to 2700 rpm before the wheels catch up. Returns the share of the drive that
// reaches the wheels: less while shifting, and following the engine's torque, best at about 3800 rpm.
export function gearbox(st, thr, dt) {
  const v = st.v;
  st.pedal = (st.pedal ?? 0) + clamp(thr - (st.pedal ?? 0), -4 * dt, 1.2 * dt);
  st.acc = (st.acc ?? 0) + ((v - (st.vWas ?? v)) / dt - (st.acc ?? 0)) * Math.min(1, 3 * dt); st.vWas = v;
  const push = st.pedal * clamp(st.acc / 1.5, 0.25, 1); // how hard the driver is asking, as the box reads it
  if (v < -0.3) st.gear = -1; else if (!(st.gear > 0)) { st.gear = settledGear(v); st.shift = 0; }
  st.shift = Math.max(0, (st.shift || 0) - dt);
  if (st.gear > 0 && !st.shift) {
    const up = 2400 + 3000 * push, down = 1150 + 2200 * push;
    if (st.gear < GEARS.length && rpmAt(v, st.gear) > up) { st.gear++; st.shift = 0.25; }
    else if (st.gear > 1 && rpmAt(v, st.gear) < down && rpmAt(v, st.gear - 1) < up - 400) { st.gear--; st.shift = 0.2; }
  }
  const stall = IDLE + 1900 * st.pedal * Math.max(0, 1 - Math.abs(v) / 9), want = clamp(Math.max(rpmAt(v, st.gear), stall), IDLE, REDLINE);
  st.rpm = (st.rpm ?? want) + (want - (st.rpm ?? want)) * Math.min(1, dt * (st.shift ? 10 : 16)); // through a shift the revs swing over
  const share = st.shift ? 0.35 : 1;
  st.load = thr * share;
  return share * clamp(1 - 0.18 * ((st.rpm - 3800) / 2800) ** 2, 0.75, 1);
}

// Engine braking (m/s²) in the current gear with the throttle shut: stronger in the low gears and at high revs.
export const engineDrag = st => st.gear > 0 ? 0.05 * GEARS[st.gear - 1] * Math.min(1, st.rpm / 2500) : 0;
