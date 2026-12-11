// How much of the sky the ground can't see, for the shade in street canyons and at the foot of walls (baked ambient
// occlusion at the scale of a street; screen-ao.js adds the small-scale occlusion near the camera on Medium and High). Pure,
// so the Node tests can run it.
// shadeGrid(blds, half, n) → Float32Array of n × n cells over the square ±half m, row 0 at z = −half, x along a row:
// 0 under open sky, about ½ at the foot of a tall wall, more between two of them, about 1 inside a building.
// blds: buildings.js records { outer, holes, h, g, minH } (h the top and g the ground, in metres; raised ones, with
// minH, stand on columns and are left out). A building counts by its height, in full from 15 m.
export function shadeGrid(blds, half, n = 1024) {
  const cs = 2 * half / n, solid = new Float32Array(n * n);
  for (const b of blds) {
    if (Number.isFinite(b.minH)) continue;
    const w = Math.min(1, Math.max(0, (b.h - (b.g ?? 0)) / 15)), rings = [b.outer, ...(b.holes || [])];
    if (!w) continue;
    let z0 = Infinity, z1 = -Infinity; for (const [, z] of b.outer) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let j = Math.max(0, Math.ceil((z0 + half) / cs - 0.5)), jn = Math.min(n - 1, Math.floor((z1 + half) / cs - 0.5)); j <= jn; j++) {
      const zc = -half + (j + 0.5) * cs, xs = [];
      for (const r of rings) for (let k = 0; k < r.length; k++) { // where the row crosses each edge (even-odd: holes stay open)
        const [ax, az] = r[k], [bx, bz] = r[(k + 1) % r.length];
        if ((az <= zc) !== (bz <= zc)) xs.push(ax + (zc - az) / (bz - az) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let i = Math.max(0, Math.ceil((xs[k] + half) / cs - 0.5)), m = Math.min(n - 1, Math.floor((xs[k + 1] + half) / cs - 0.5)); i <= m; i++)
          solid[j * n + i] = Math.max(solid[j * n + i], w);
    }
  }
  // two widths: the dark line where wall meets ground (about 1.5 m) and how deep the street is (about a building's
  // height across, so the middle of a street as wide as its buildings are tall sees about half the sky)
  const fine = blur(solid, n, Math.max(1, Math.round(1 / cs))), wide = blur(solid, n, Math.max(1, Math.round(10 / cs)));
  for (let i = 0; i < n * n; i++) fine[i] = Math.max(fine[i], wide[i]);
  return fine;
}

// three passes of a box blur r cells wide each way, along the rows and then the columns (about a Gaussian, σ ≈ r)
function blur(src, n, r) {
  let a = Float32Array.from(src), b = new Float32Array(n * n);
  for (let pass = 0; pass < 6; pass++) {
    const along = pass % 2 === 0, step = along ? 1 : n, line = along ? n : 1;
    for (let l = 0; l < n; l++) {
      const o = l * line; let sum = 0;
      for (let k = -r; k <= r; k++) sum += a[o + Math.min(n - 1, Math.max(0, k)) * step]; // (past the edge: the edge cell)
      for (let k = 0; k < n; k++) {
        b[o + k * step] = sum / (2 * r + 1);
        sum += a[o + Math.min(n - 1, k + r + 1) * step] - a[o + Math.max(0, k - r) * step];
      }
    }
    [a, b] = [b, a];
  }
  return a;
}

// How built-up the square ±half m is, 0 (open country) to 1 (a city centre): the share of the ground under buildings,
// each counted by its height (in full from 12 m), against the 30% of a dense city. The night sky's city glow (sky.js).
export function builtUp(blds, half) {
  let a = 0;
  for (const b of blds) {
    if (Number.isFinite(b.minH)) continue;
    let s = 0; const r = b.outer; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
    a += Math.abs(s / 2) * Math.min(1, Math.max(0, (b.h - (b.g ?? 0)) / 12));
  }
  return Math.min(1, a / (4 * half * half) / 0.3);
}

// The share of the light on open ground that comes straight from the sun (or moon), from the lights' intensities in
// sky.js: the sun, the hemisphere (sky) light and the environment. Small-scale ambient occlusion (screen-ao.js) spares it.
export function directShare(sun, hemi, env) {
  const s = Math.max(0, sun || 0), all = s + Math.max(0, hemi || 0) + Math.max(0, env || 0);
  return all > 0 ? s / all : 0;
}

// What share of a point's light screen-space occlusion leaves (the same sum as screen-ao.js's shader): direct is the
// sun's share, sunlit how far the point sees the sun (0 in its shadow or facing away), ao how much sky its surroundings
// leave it (1 open, 0 enclosed). Only the light that isn't straight sunlight is occluded.
export function aoKeep(direct, sunlit, ao) {
  const s = direct * sunlit, rest = 1 - direct;
  return s + rest > 1e-3 ? (s + rest * ao) / (s + rest) : 1;
}
