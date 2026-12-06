// A solo replay samples the driver's actual path, including height on bridges. Each row is
// [seconds since GO, world x, world z, ground height, heading]. Long runs keep a coarser trace.
import { courseKey, crossingFraction, FINISH_RADIUS } from './race.js';
import { pointAt } from './geom.js';
import { keep, stored, storedKeys, forget } from './storage.js';

const MAX_POINTS = 2048, PREFIX = 'sedan-race-ghost-v1:';
// Ghosts kept, the newest: each is 30–120 KB of the browser's ~5 MB, which the online sign-in is kept in too, and a full
// storage there quietly loses the profile.
export const GHOSTS = 20;
const snap = n => Math.round(n * 1000) / 1000;
export function ghostKey(area, course) {
  // Endpoints alone can describe different streets after a map update.
  let hash = 2166136261;
  for (const [x, z] of course.route.pts) {
    hash = Math.imul(hash ^ Math.round(x * 10), 16777619);
    hash = Math.imul(hash ^ Math.round(z * 10), 16777619);
  }
  return PREFIX + area + ':' + courseKey(course) + ':' + (hash >>> 0);
}

function between(a, b, t) {
  const f = b[0] > a[0] ? (t - a[0]) / (b[0] - a[0]) : 0;
  const turn = Math.atan2(Math.sin(b[4] - a[4]), Math.cos(b[4] - a[4]));
  return [t, a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2]),
    a[3] + f * (b[3] - a[3]), a[4] + f * turn];
}

export function ghostRecorder(course) {
  const [x, z, nx, nz] = pointAt(course.route.pts, course.route.cum, course.metres / 2);
  const gate = {x, z, nx, nz, halfWidth: FINISH_RADIUS};
  let samples = [], previous, interval = 0.1, split = null;
  function add(row) {
    if (samples.length === MAX_POINTS) {
      samples = samples.filter((_, i) => i % 2 === 0);
      interval *= 2;
    }
    samples.push([row[0], ...row.slice(1).map(snap)]);
  }
  return {
    get split() { return split; },
    sample(t, x, z, y, h, finishTime = null) {
      let row = [t, x, z, y, h];
      if (finishTime !== null && previous) row = between(previous, row, finishTime);
      if (previous && split === null) {
        const f = crossingFraction(gate, previous[1], previous[2], row[1], row[2]);
        if (f !== null) split = previous[0] + f * (row[0] - previous[0]);
      }
      if (finishTime !== null) {
        if (samples.at(-1)?.[0] === finishTime) samples.pop();
        add(row);
        return { time: finishTime, split, samples };
      }
      if (!samples.length || t - samples.at(-1)[0] >= interval) add(row);
      previous = row;
    }
  };
}

// Compare against the ghost loaded at GO, even when this finish sets a new best.
export function soloSplits(time, halfway, ghost) {
  const rows = [];
  if (halfway != null) {
    const second = time - halfway;
    rows.push({ label: 'First half', time: halfway, gap: ghost?.split != null ? halfway - ghost.split : null });
    rows.push({ label: 'Second half', time: second, gap: ghost?.split != null ? second - (ghost.time - ghost.split) : null });
  }
  if (ghost) rows.push({ label: 'Finish', time, gap: time - ghost.time });
  return rows;
}

export function ghostAt(run, t) {
  if (!run || t < 0 || t > run.time) return null;
  const rows = run.samples;
  let lo = 0, hi = rows.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if (rows[mid][0] <= t) lo = mid; else hi = mid;
  }
  return between(rows[lo], rows[hi], t);
}

function valid(run) {
  return Number.isFinite(run?.time) && run.time > 0 &&
    (run.split === null || (Number.isFinite(run.split) && run.split >= 0 && run.split <= run.time)) &&
    Array.isArray(run.samples) && run.samples.length >= 2 && run.samples.length <= MAX_POINTS &&
    run.samples.every((row, i, rows) => Array.isArray(row) && row.length === 5 && row.every(Number.isFinite) &&
      (i ? row[0] > rows[i - 1][0] : row[0] === 0)) && run.samples.at(-1)[0] === run.time;
}

// Keep the latest course available for an immediate rematch even when browser storage is full.
let recentKey, recentRun;
export function loadGhost(key) {
  const saved = stored(key), recent = key === recentKey ? recentRun : null;
  return valid(saved) && (!recent || saved.time < recent.time) ? saved : recent;
}
export function saveGhost(key, run) {
  if (!valid(run)) return false;
  const best = loadGhost(key);
  if (best && best.time <= run.time) return false;
  recentKey = key; recentRun = run;
  const write = () => {
    const saved = stored(key);
    if (valid(saved) && run.time >= saved.time) return;
    const old = storedKeys(PREFIX).filter(k => k !== key).map(k => [k, stored(k)?.at || 0]).sort((a, b) => b[1] - a[1]);
    for (const [k] of old.slice(GHOSTS - 1)) forget(k); // (room first, then the new one)
    keep(key, { ...run, at: Date.now() });
  };
  if (globalThis.navigator?.locks) navigator.locks.request(key, write).catch(write);
  else write();
  return true;
}
