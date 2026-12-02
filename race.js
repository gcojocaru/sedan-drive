// Races from A to B on the real map. A course is a start point and a finish point on the directed lane network,
// joined by the road route traffic drives (traffic.js routeTo). Courses are planned from the area's delivery stops
// with a seed from the region's own middle, so every player in the same streets gets the same three races without
// the server having to send anything: that is what makes them shareable in multiplayer.
//
// All pure (no DOM, no three.js, no network), so the Node tests cover the planning, timing and best times.
import { nearestOn } from './traffic.js';

export const HEAT_MS = 20000; // a race starts on every 20 s of the wall clock (Date.now), so nearby players start together
export const LEAD_MS = 5000; // joining this close to the next heat waits for the following one
export const START_RADIUS = 8; // m: the start line
export const FINISH_RADIUS = 9; // m: close enough to the finish to have finished
export const COURSE_MIN = 500, COURSE_MAX = 1600; // m by road, before the exact route is measured
const HOP = 30; // m between the delivery stops the courses are planned from

// A deterministic 32-bit seed for a region (its middle corner, area-tiles.js regionAround). The same streets get the
// same races in every browser, and the courses survive a reload.
export function seedOf(lat, lon) {
  let h = 2166136261;
  for (const n of [Math.round(lat * 1e4) | 0, Math.round(lon * 1e4) | 0]) {
    h = Math.imul(h ^ (n & 0xffff), 16777619) >>> 0;
    h = Math.imul(h ^ ((n >>> 16) & 0xffff), 16777619) >>> 0;
  }
  return h || 1;
}

// mulberry32: small, fast, deterministic (the courses, not security)
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A course's multiplayer id, 1–31, from its two ends on a 2 m grid. Course ends that are the same place on the map
// give the same id in every browser; the 5 bits fit in the flags byte the car server already relays.
export function courseId(a, b) {
  let h = 2166136261;
  for (const v of [a.x, a.z, b.x, b.z]) {
    const n = Math.round(v / 2) | 0;
    h = Math.imul(h ^ (n & 0xffff), 16777619) >>> 0;
    h = Math.imul(h ^ ((n >>> 16) & 0xffff), 16777619) >>> 0;
  }
  return (h % 31) + 1;
}

const dir = (a, b) => (a && b && (a[0] !== b[0] || a[1] !== b[1])) ? Math.atan2(-(b[1] - a[1]), b[0] - a[0]) : 0;

// Plan up to `count` sprints from the area's delivery stops. route(a, b, heading) → a traffic.js route ({ pts, cum,
// len }) from a to b, or null. The same stops, route and seed always give the same courses. Start points are spread
// out; a finish is chosen among the stops a few hops on, then measured by road and kept only if it lands in range.
export function planRaces(stops, route, { seed = 1, count = 3, min = COURSE_MIN, max = COURSE_MAX } = {}) {
  if (!stops?.length || typeof route !== 'function') return [];
  // The whole stop graph (stops plus the junction points between them), so a BFS can measure how far on a race could go.
  const all = [], at = new Map();
  const add = p => { let i = at.get(p); if (i === undefined) at.set(p, i = all.length), all.push(p); return i; };
  for (const s of stops) add(s);
  for (let i = 0; i < all.length; i++) for (const q of all[i].next || []) add(q);
  const next = all.map(p => (p.next || []).map(q => at.get(q))), stopIdx = stops.map(s => at.get(s));
  const random = rng(seed), order = stopIdx.slice();
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }

  const lowHop = Math.max(3, Math.floor(min / HOP)), highHop = Math.ceil(max / HOP), targetHop = Math.round((lowHop + highHop) / 2);
  const courses = [];
  let tries = 0;
  for (const start of order) {
    if (courses.length >= count || tries++ > 80) break;
    const s = all[start];
    if (!s.next?.length) continue;
    if (courses.some(c => Math.hypot(c.a.x - s.x, c.a.z - s.z) < 180)) continue; // (spread the starts round the area)
    const dist = new Int32Array(all.length).fill(-1), queue = [start];
    dist[start] = 0;
    for (let i = 0; i < queue.length; i++) for (const v of next[queue[i]]) if (dist[v] < 0) { dist[v] = dist[queue[i]] + 1; queue.push(v); }
    const choices = [];
    for (const j of stopIdx) {
      const hops = dist[j], p = all[j];
      if (hops < lowHop || hops > highHop || Math.hypot(p.x - s.x, p.z - s.z) < 220) continue;
      choices.push({ p, hops });
    }
    if (!choices.length) continue;
    choices.sort((a, b) => Math.abs(a.hops - targetHop) - Math.abs(b.hops - targetHop));
    const pool = choices.slice(0, Math.min(6, choices.length)), f = pool[Math.floor(random() * pool.length)].p;
    const ahead = (s.next || []).find(q => Number.isFinite(q.x) && Number.isFinite(q.z)); // (a next link may be a junction with no place)
    const way = route(s, f, ahead ? dir([s.x, s.z], [ahead.x, ahead.z]) : 0);
    if (!way || way.len < min || way.len > max * 1.25) continue;
    const id = courseId(s, f);
    if (courses.some(c => c.id === id || Math.hypot(c.b.x - f.x, c.b.z - f.z) < 120)) continue;
    const aH = dir(way.pts[0], way.pts[1]), bH = dir(way.pts.at(-2), way.pts.at(-1));
    courses.push({
      id, a: { x: s.x, z: s.z, h: aH, name: s.name || '' }, b: { x: f.x, z: f.z, h: bH, name: f.name || '' },
      route: way, metres: way.len, from: s.name || '', to: f.name || '',
      name: f.name ? 'To ' + f.name : s.name ? 'Along ' + s.name : 'Sprint'
    });
  }
  return courses;
}

// Where a car is on a course: distance along the route in metres, how far off it, and the share of the race done.
// A car behind the start clamps to 0; past the finish clamps to the end.
export function progressOn(course, x, z) {
  const p = nearestOn(course.route, x, z);
  return { along: p.along, off: p.d, share: course.metres ? Math.max(0, Math.min(1, p.along / course.metres)) : 0, u: p.u };
}

// The next heat on the wall clock, at least `wait` ms away: joining a few seconds before one waits for the next.
export function nextHeat(now, wait = LEAD_MS, heat = HEAT_MS) {
  const t = (Math.floor(now / heat) + 1) * heat;
  return t - now >= wait ? t : t + heat;
}

// A race joined now: phase 'ready' at the start line until the heat's startAt, then 'racing' until the car reaches
// the finish (within FINISH_RADIUS, or at the end of the route). update(t, x, z) is called every frame; time is
// wall-clock ms, so a late or early frame never changes the clock. → { course, phase, startAt, result, remainingAt,
// timeAt, update }.
export function createRace(course, { now = Date.now(), wait = LEAD_MS, heat = HEAT_MS } = {}) {
  let phase = 'ready', result = null, startAt = nextHeat(now, wait, heat);
  function update(t, x, z) {
    if (phase === 'ready' && t >= startAt) phase = 'racing';
    if (phase !== 'racing') return phase;
    const p = progressOn(course, x, z);
    if (p.along >= course.metres - FINISH_RADIUS || (p.along >= course.metres * 0.5 && Math.hypot(x - course.b.x, z - course.b.z) <= FINISH_RADIUS)) {
      phase = 'finished';
      result = { time: Math.max(0, (t - startAt) / 1000), at: t };
    }
    return phase;
  }
  return {
    course, update,
    get phase() { return phase; },
    get startAt() { return startAt; },
    get result() { return result; },
    remainingAt(t = Date.now()) { return Math.max(0, (startAt - t) / 1000); },
    timeAt(t = Date.now()) { return Math.max(0, (t - startAt) / 1000); }
  };
}

// m:ss.s, the way race times read: 0:07.4, 1:23.4
export function formatTime(seconds) {
  const s = Math.round(Math.max(0, seconds) * 10) / 10, m = Math.floor(s / 60), r = s - m * 60;
  return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1);
}
// A countdown, whole seconds: 0:07, 1:02
export function countdownText(seconds) {
  const s = Math.max(0, Math.ceil(seconds)), m = Math.floor(s / 60);
  return m + ':' + String(s % 60).padStart(2, '0');
}

// The racers in order: those who have finished first, by their time; then the rest by how far along the course they
// are. Each racer: { id, name, done, time, along, me }.
export function standings(racers) {
  return racers.slice().sort((a, b) => a.done !== b.done ? (a.done ? -1 : 1)
    : a.done ? (a.time ?? Infinity) - (b.time ?? Infinity)
    : (b.along ?? 0) - (a.along ?? 0));
}

// Best times, kept per area and per course: { [areaKey]: { [courseKey]: seconds } }. readBests makes stored data safe;
// bestOf reads one; withBest records a time and says whether it improved.
export const areaKey = (lat, lon) => lat.toFixed(3) + ',' + lon.toFixed(3);
export const courseKey = course => course.id + ':' + [course.a.x, course.a.z, course.b.x, course.b.z].map(v => Math.round(v)).join(':');
export function readBests(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [area, row] of Object.entries(raw)) {
    if (!row || typeof row !== 'object') continue;
    const clean = {};
    for (const [key, s] of Object.entries(row)) if (typeof s === 'number' && Number.isFinite(s) && s > 0) clean[key] = s;
    if (Object.keys(clean).length) out[area] = clean;
  }
  return out;
}
export function bestOf(bests, area, course) {
  const s = bests?.[area]?.[courseKey(course)];
  return typeof s === 'number' && Number.isFinite(s) ? s : null;
}
export function withBest(bests, area, course, seconds) {
  const key = courseKey(course), previous = bestOf(bests, area, course), improved = previous === null || seconds < previous, best = improved ? seconds : previous;
  return { bests: { ...bests, [area]: { ...(bests[area] || {}), [key]: best } }, best, improved, previous };
}
