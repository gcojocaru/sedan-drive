// Facade depth: what stands out from a wall's face, laid out on the window bays the atlas draws (building-fronts.js), so
// classic and Parisian blocks stop looking flat. Pure, so the Node tests can run it.
// facadeParts({ ring, k, party, U, style, region, y0, v0, top, floorH, rnd }) → { boxes, rails }:
//   ring: the footprint (x, z pairs, open), k = ±1 so that k·(dz, −dx) points out of the building; party: its party walls
//   (no windows, nothing on them); U: bayCoords(ring, bay, u), the window bays per edge; style: its FACADE index; region:
//   regionOf(country) (its name decides the local look); y0: the walls' foot (m above the ground); v0: the storey index
//   there (1 for a building on columns); top: the storey index of the eaves (v0 + floors); floorH: storey height (m).
//   boxes: { kind, x, z, y, w, d, h, ux, uz, nx, nz, tone } — kind 'sill', 'ledge', 'slab' (a balcony's floor),
//   'parapet' (a panel block's balcony front and sides) or 'shutter'; (x, z) the middle of its foot, y its bottom, w along
//   the wall (ux, uz), d out from it (nx, nz, outwards), h up; tone: which shutter colour (0–3) the building has.
//   rails: { x, z, y, w, h, ux, uz } — wrought-iron railings, flat panels (the middle of their foot, along ux, uz).
// The local looks: French classic blocks get the Haussmann pattern (a continuous balcony on the second storey and on the
// top one when there are five or more, a railing at each window between, stone sills), Mediterranean classic blocks a
// small balcony at each window and shutters, French and Mediterranean houses shutters, panel blocks concrete balconies in
// front of their loggias, every house, brick and classic window a sill.
import { FACADES, FACADE, WINDOW, LOGGIA } from './building-fronts.js';

export const SILL = { w: 0.16, d: 0.1, h: 0.06 }, SLAB = { d: 0.7, h: 0.15 }, RAIL = 0.95, PANEL = { d: 1, h: 1.05, t: 0.07 };

// What a building has, decided once from its random (the same for every wall), or null for a style without windows:
// { haussmann, balconettes, smallBalconies, shutters, tone, loggias, sills, long (the storeys with a balcony along the
// whole front), first (the lowest storey with any) }. facadeParts lays the parts out by it, and the facade shader weathers
// the walls by it (weathering), so the streaks fall from the parts.
export function facadePlan(style, region = {}, top, v0 = 0, rnd = Math.random) {
  if (!WINDOW[FACADES[style]?.[0]]) return null;
  const french = region.name === 'French', med = region.name === 'Mediterranean';
  const haussmann = french && style === FACADE.classic && top - Math.max(v0, 1) >= 3 && rnd() < 0.85;
  const balconettes = french && style === FACADE.classic, smallBalconies = med && style === FACADE.classic && rnd() < 0.7;
  const shutters = ((french || med) && style === FACADE.house || med && style === FACADE.classic) && rnd() < 0.7, tone = Math.floor(rnd() * 4);
  const loggias = style === FACADE.panel && rnd() < 0.6, sills = style !== FACADE.panel;
  const long = new Set(haussmann ? [2, top - 1 > 3 ? top - 1 : -1] : []);
  const first = style === FACADE.classic || style === FACADE.panel ? Math.max(v0, 1) : v0; // (a classic block's ground floor is shops; a house's has windows too)
  return { haussmann, balconettes, smallBalconies, shutters, tone, loggias, sills, long, first };
}

export function facadeParts({ ring, k, party = [], U, style, region = {}, y0 = 0, v0 = 0, top, floorH, rnd = Math.random }) {
  const boxes = [], rails = [], win = WINDOW[FACADES[style]?.[0]];
  if (!win || !U || !(floorH > 0) || !(top > v0)) return { boxes, rails };
  const [bay, cellH] = [FACADES[style][2], FACADES[style][1]], [wx, wy, ww, wh] = win;
  const { balconettes, smallBalconies, shutters, tone, loggias, sills, long, first } = facadePlan(style, region, top, v0, rnd);
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    if (party[i] || !U[i]) continue;
    const a = ring[i], b = ring[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), [ua, ub] = U[i];
    if (L < 1 || ub - ua < 0.5) continue;
    const ux = dx / L, uz = dz / L, nx = k * uz, nz = -k * ux, m = L / (ub - ua); // m: metres per bay along this edge
    const at = (u, out) => [a[0] + ux * (u - ua) * m + nx * out, a[1] + uz * (u - ua) * m + nz * out]; // u: in bays
    const W = ww / bay * m, cells = [];
    for (let c = Math.ceil(ua - wx / bay - 1e-6); c + (wx + ww) / bay <= ub + 1e-6; c++) if (c + wx / bay >= ua - 1e-6) cells.push(c + (wx + ww / 2) / bay); // windows whole on this edge
    if (!cells.length) continue;
    const box = (kind, u, out, y, w, d, h) => { const [x, z] = at(u, out + d / 2); boxes.push({ kind, x, z, y, w, d, h, ux, uz, nx, nz, tone }); };
    const rail = (x, z, y, w, h, rx, rz) => rails.push({ x, z, y, w, h, ux: rx, uz: rz });
    for (let s = first; s < top; s++) {
      const base = y0 + (s - v0) * floorH, sy = floorH / cellH, wb = base + floorH - (wy + wh) * sy, H = wh * sy; // wb: the window's bottom
      if (long.has(s)) { // a balcony along the whole front: its floor slab and a railing round it
        const lo = Math.max(0.15, (cells[0] - ua) * m - W / 2 - 0.35), hi = Math.min(L - 0.15, (cells.at(-1) - ua) * m + W / 2 + 0.35), w = hi - lo, mid = ua + (lo + hi) / 2 / m;
        if (w > 0.8) {
          box('slab', mid, 0, base - SLAB.h, w, SLAB.d, SLAB.h);
          const [fx, fz] = at(mid, SLAB.d - 0.05); rail(fx, fz, base, w, RAIL, ux, uz);
          for (const e of [lo, hi]) { const [x, z] = at(ua + e / m, (SLAB.d - 0.05) / 2); rail(x, z, base, SLAB.d - 0.05, RAIL, nx, nz); }
        }
        continue;
      }
      for (const u of cells) {
        if (loggias) { // a concrete balcony in front of the loggia: a floor slab and a solid front with its sides
          const lu = Math.floor(u) + (LOGGIA[0] + LOGGIA[1] / 2) / bay, lw = LOGGIA[1] / bay * m;
          if (lu - LOGGIA[1] / 2 / bay < ua || lu + LOGGIA[1] / 2 / bay > ub) continue;
          box('slab', lu, 0, base - 0.14, lw, PANEL.d, 0.14); box('parapet', lu, PANEL.d - PANEL.t, base, lw, PANEL.t, PANEL.h);
          for (const e of [-1, 1]) box('parapet', lu + e * (LOGGIA[1] / 2 / bay - PANEL.t / 2 / m), 0, base, PANEL.t, PANEL.d - PANEL.t, PANEL.h);
          continue;
        }
        if (smallBalconies && s >= 1) { // a small balcony at the window: a slab and a railing round it
          const w = W + 0.5, d = 0.55; box('slab', u, 0, base - 0.12, w, d, 0.12);
          const [fx, fz] = at(u, d - 0.04); rail(fx, fz, base, w, RAIL, ux, uz);
          for (const e of [-1, 1]) { const [x, z] = at(u + e * w / 2 / m, (d - 0.04) / 2); rail(x, z, base, d - 0.04, RAIL, nx, nz); }
        } else if (balconettes && s >= 2) { // a railing across the lower part of a tall window, on a stone ledge
          box('ledge', u, 0, wb - 0.1, W + 0.2, 0.2, 0.1); const [x, z] = at(u, 0.16); rail(x, z, wb, W + 0.1, 0.55, ux, uz);
        } else if (sills) box('sill', u, 0, wb - SILL.h, W + SILL.w, SILL.d, SILL.h);
        if (shutters && m > 2 * W + 0.25) for (const e of [-1, 1]) box('shutter', u + e * (W * 0.75 + 0.04) / m, 0.03, wb, W / 2, 0.04, H); // open, folded back beside the window
      }
    }
  }
  return { boxes, rails };
}

// How a building's walls weather, as one number for the facade shader (the facade attribute's fourth value): the
// pattern its parts drip from (WEATHER_PATTERN: sills, the Haussmann balconies, a small balcony at each window, loggia
// balconies) + 4 × what tops its walls (WEATHER_CAP: a parapet's coping, a cornice, or eaves that shelter them) + its
// age (0–1, the fraction). plan: facadePlan (null: no windows); t: its tags; age from start_date (a year, a century
// such as C19, or the first four-digit number), a building 120 years old or more fully weathered, else from rnd.
export const WEATHER_PATTERN = { sills: 0, haussmann: 1, balconies: 2, loggias: 3 }, WEATHER_CAP = { coping: 0, cornice: 1, eaves: 2 };
export function buildingAge(t = {}, rnd = Math.random, now = 2026) {
  const d = String(t.start_date || t['building:start_date'] || ''), c = /\bC(\d{2})\b/i.exec(d), y = /(\d{4})/.exec(d);
  const year = y ? +y[1] : c ? (+c[1] - 1) * 100 + 50 : NaN;
  return Number.isFinite(year) && year > 1000 && year <= now ? Math.min(1, Math.max(0.1, (now - year) / 120)) : 0.35 + 0.65 * rnd();
}
export function weathering(plan, cap, age) {
  const pattern = !plan ? 0 : plan.haussmann ? WEATHER_PATTERN.haussmann : plan.smallBalconies ? WEATHER_PATTERN.balconies : plan.loggias ? WEATHER_PATTERN.loggias : WEATHER_PATTERN.sills;
  return pattern + 4 * cap + Math.min(0.98, Math.max(0, age));
}
