// The far skyline on screen: the buildings planSkyline (skyline.js) picked, as plain blocks on the ground the base plane
// lies on, one mesh per 600 m square so the ones out of view are skipped. They take the scene's fog only up to 0.72
// within its range and fade out over eight times it, so a clear day shows the city beyond the fog, softened, and haze
// or rain hides it. Lit by the sky: the fog colour's brightness sets theirs (one program, whatever lights are on). At
// night a random share of the windows glow; by day they are darker than the wall. Where a window is smaller than a
// pixel it is evened out to the average.
import * as THREE from 'three';
import { quad3, tri3, signedArea, splitByTile } from './geom.js';
import { eachTri } from './world-kit.js';

const WALLS = ['#ddd6c8', '#d2cbbe', '#c6c1b8', '#bab4a9', '#d8ccb4', '#aca79f', '#cbb59a'].map(c => new THREE.Color(c)), GLASS = new THREE.Color('#9aa8b2');
const LIGHT = [0.35, 0, 0.94]; // faces are shaded by how far they turn towards this, so the blocks have form in any light

// plan: planSkyline(…); height(x, z): the ground. Returns { group, far, night(k) }: far, the furthest point drawn (m from
// the middle); night(k): how bright the windows are (0 by day, the facade's emissiveIntensity at dusk and night).
export function farSkyline(scene, plan, height) {
  const B = { p: [], n: [], c: [], uv: [] }, col = new THREE.Color();
  let far = 0;
  for (const b of plan) {
    const r = b.ring, k = signedArea(r) > 0 ? 1 : -1, base = Math.min(...r.map(([x, z]) => height(x, z)));
    const y0 = b.min ? base + b.min : base - 2, y1 = base + b.h, own = b.h > 60 ? GLASS : WALLS[Math.abs(Math.round(r[0][0] * 7 + r[0][1] * 13)) % WALLS.length]; // (by place: tiles arrive in any order)
    let u = 0;
    for (let j = 0; j < r.length; j++) {
      const a = r[j], c = r[(j + 1) % r.length], dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz); if (L < 0.1) continue;
      const n = [k * dz / L, 0, -k * dx / L]; col.copy(own).multiplyScalar(0.5 + 0.5 * Math.max(0, n[0] * LIGHT[0] + n[2] * LIGHT[2]));
      quad3(B, [a[0], y0, a[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [a[0], y1, a[1]], n, col, false, [[u, y0 - base], [u + L, y0 - base], [u + L, y1 - base], [u, y1 - base]]);
      u += L; far = Math.max(far, Math.hypot(a[0], a[1]));
    }
    col.copy(own).multiplyScalar(0.7); const none = [[0, -1], [0, -1], [0, -1]]; // (v < 0: no windows)
    eachTri(r, [], (A, C, D) => tri3(B, [A[0], y1, A[1]], [C[0], y1, C[1]], [D[0], y1, D[1]], [0, 1, 0], col, false, none));
    if (b.min) eachTri(r, [], (A, C, D) => tri3(B, [A[0], y0, A[1]], [C[0], y0, C[1]], [D[0], y0, D[1]], [0, -1, 0], col, false, none)); // a floating part's underside
  }
  const glow = { value: 0 }, mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  mat.onBeforeCompile = s => {
    s.uniforms.skyNight = glow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vMet;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMet = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vMet;\nuniform float skyNight;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n#ifdef USE_FOG\ndiffuseColor.rgb *= clamp(dot(fogColor, vec3(0.3, 0.59, 0.11)) * 0.8, 0.06, 0.62); // daylight, from the sky (and darker than it, as a far city is)\n#endif')
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
float skyHaze = min(smoothstep(fogNear, fogFar, vFogDepth), 0.72) + 0.28 * smoothstep(fogFar, fogFar * 8.0, vFogDepth);
vec2 cell = vMet / vec2(3.4, 3.2), cf = fract(cell); // window bays (m) along the wall and storeys up it
float win = step(0.25, cf.x) * step(cf.x, 0.7) * step(0.3, cf.y) * step(cf.y, 0.78) * step(fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453), 0.3); // a lit window
float small = smoothstep(0.35, 1.0, max(fwidth(cell.x), fwidth(cell.y))), wall = step(1.0, vMet.y); // (the average once a window is under a pixel)
float glass = mix(step(0.25, cf.x) * step(cf.x, 0.7) * step(0.3, cf.y) * step(cf.y, 0.78), 0.45 * 0.48, small) * wall;
win = mix(win, 0.45 * 0.48 * 0.3, small) * wall;
gl_FragColor.rgb *= 1.0 - 0.45 * glass; // the windows by day, darker than the wall
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, skyHaze) + skyNight * win * vec3(1.0, 0.72, 0.42) * (1.0 - 0.65 * skyHaze);
#endif`);
  };
  const group = new THREE.Group(); group.name = 'far_skyline';
  for (const T of splitByTile(B, 600, { p: 3, c: 3, uv: 2 }).values()) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(T.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T.uv, 2));
    group.add(new THREE.Mesh(g, mat));
  }
  scene.add(group);
  return { group, far, night: k => { glow.value = k; } };
}
