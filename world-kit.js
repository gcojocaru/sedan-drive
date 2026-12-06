// three.js and OSM-tag helpers shared by the world builders (world.js, buildings.js): triangulating polygons into flat
// buffers, canvas textures, numbers and colours read from tags, and wet and snowy surfaces (weatherLook).
import * as THREE from 'three';
import { rankFade, tri } from './geom.js';

export function eachTri(outer, holes, cb) {
  const o = outer.map(p => new THREE.Vector2(p[0], p[1])), hs = holes.map(h => h.map(p => new THREE.Vector2(p[0], p[1])));
  let f; try { f = THREE.ShapeUtils.triangulateShape(o, hs); } catch { return; }
  const all = o.concat(...hs);
  for (const [i, j, k] of f) cb([all[i].x, all[i].y], [all[j].x, all[j].y], [all[k].x, all[k].y]);
}
export function fillPoly(B, outer, holes, y) { eachTri(outer, holes, (a, b, c) => tri(B, a, b, c, y)); }
export function makeTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function speckle(x, w, h, n, amt, size = 2) {
  for (let i = 0; i < n; i++) { const v = (Math.random() - 0.5) * amt; x.fillStyle = v > 0 ? 'rgba(255,255,255,' + v + ')' : 'rgba(0,0,0,' + -v + ')'; x.fillRect(Math.random() * w, Math.random() * h, size, size); }
}
// a soft round contact shadow: black at opacity a out to `inner` of the radius, fading to nothing at the edge
export const blobTex = (inner, a) => makeTex(128, 128, x => { const g = x.createRadialGradient(64, 64, 64 * inner, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,' + a + ')'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
export const num = v => { const f = parseFloat(v); return f > 0 && f < 1000 ? f : 0; };
export const WALL_MAT = { brick: '#9c5a44', stone: '#b9ae9a', sandstone: '#c9a77e', concrete: '#bdbab2', glass: '#7f97a8', wood: '#9a7a55', timber_framing: '#e0d6c2', metal: '#a3a7aa', plaster: '#ddd5c6', limestone: '#d8d0bd' };
export const matColor = (tab, v) => v && tab[v.toLowerCase()] ? new THREE.Color(tab[v.toLowerCase()]) : null;
export function tagColor(s) {
  if (!s) return null; s = s.trim().toLowerCase();
  if (/^#?[0-9a-f]{6}$/.test(s) || /^#?[0-9a-f]{3}$/.test(s)) return new THREE.Color(s[0] === '#' ? s : '#' + s);
  if (s in THREE.Color.NAMES) return new THREE.Color(THREE.Color.NAMES[s]);
  return null;
}

// Rain and snow on the surfaces that face the sky. weatherLook() → { wear(material, kind), set(wet, snow, wind), tick(dt), lamps, lit, follow, moving, beams }:
// wear() patches a MeshStandardMaterial before its first render so that wet (0–1) darkens it and makes it glossy, with
// puddles on roads, and snow (0–1) whitens what faces up, in drifts from one world-space noise, so layers lying on top of
// each other agree. Every worn material shares the uniforms, so set() changes them all at once. kind: a row of WEAR.
// Street lamps aren't lights, so wet roads reflect them by hand: lamps(points) gives their heads (x, y, z, …), lit(on)
// switches them, and follow(x, z) hands the shader the eight nearest the camera. moving(on, pick) does the same each frame
// for up to eight lights that move or change colour (traffic.js roadLights: car lamps, signals): pick() is only called
// when the road is wet and on (dusk, night or murky weather). beams(k, pick) lights the road ahead of up to eight cars, wet
// or dry (traffic.js headPools): k is how dark it is (0 by day: pick() isn't called), the pool is lit like the surface under it.
const WEAR = { // [wet darkens to, wet gloss, snow (below 1: patchier), slush (0 white … 1 grey), facing up only, puddles,
  // light and dark patches tens of metres across (so a big square or park doesn't show one tile over and over),
  // canyon shade: how much the light from the sky dims where buildings hide it (shadeGrid, canyon-shade.js),
  // a used street: tar patches with their sealed seams, crack sealing and oil drips, worn paint: lines rubbed thin by tyres,
  // cut away over a tunnel's open cutting (cutMap, road-tunnels.js)]
  road: [0.5, 0.85, 0.36, 0.7, 0, 1, 0.22, 0.6, 1, 0, 1], mark: [0.85, 0.6, 0.36, 0.7, 0, 1, 0.08, 0.6, 0, 1, 1], pave: [0.62, 0.55, 0.85, 0.2, 0, 0, 0.16, 0.6, 0, 0, 1],
  ground: [0.78, 0.15, 1, 0, 0, 0, 0.32, 0.6, 0, 0, 1], roof: [0.7, 0.5, 1, 0, 1, 0, 0, 0, 0, 0, 0], tree: [0.85, 0.1, 0.7, 0, 1, 0, 0, 0, 0, 0, 0] };
// The canyon shade map: one value per metre or so over the area (shadeGrid), as a texture the ground and walls sample
// by world position. Until it's baked it is a single open cell.
export const SHADE_GLSL = 'uniform sampler2D shadeMap;\nuniform float shadeHalf;\nfloat canyonShade(vec2 xz) { return texture2D(shadeMap, xz / (2.0 * shadeHalf) + 0.5).r; }';
// Time and wind for what moves in the wind: the water's ripples (ripple) and the trees' sway (SWAY_GLSL, roadside-trees.js).
// weatherLook's set() takes the wind (weather.js windOf) and tick(dt) runs the clock (not while the game is held still).
const FLOW = { flowTime: { value: 0 }, flowWind: { value: 0.2 } };
export const flowUniforms = FLOW;
// in a vertex shader after begin_vertex, on an instanced tree whose object y is height above its foot: the crown leans
// downwind (one direction for every tree, so they move together) and flutters, more the higher up and the harder it blows
export const SWAY_GLSL = `
#ifdef USE_INSTANCING
{ float swH = max(transformed.y - 1.2, 0.0), swP = dot(instanceMatrix[3].xz, vec2(0.13, 0.17));
  vec2 swD = normalize((vec3(0.8, 0.0, 0.6) * mat3(instanceMatrix)).xz); // the wind's way, in the tree's own (turned) frame
  float swA = (0.004 + 0.022 * flowWind) * swH * (0.3 + flowWind);
  float swS = sin(flowTime * (0.7 + 0.9 * flowWind) + swP) * 0.7 + 0.3 * flowWind + 0.25 * sin(flowTime * (2.9 + 2.0 * flowWind) + swP * 3.0 + transformed.y);
  transformed.xz += swD * swA * swS; transformed.y -= abs(swA * swS) * 0.15; }
#endif`;
// Water that ripples: a few waves of different lengths and ways travel over it, bending the light it reflects
// (shorter and choppier in the wind); they fade out far off, where they'd only shimmer.
export function ripple(mat) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, FLOW);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRip;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRip = (modelMatrix * vec4(transformed, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float flowTime, flowWind;\nvarying vec2 vRip;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec2 g = vec2(0.0); float a = 0.012 + 0.03 * flowWind, px = length(fwidth(vRip)); // px: metres per pixel here
  vec4 W[6] = vec4[](vec4(0.8, 0.6, 3.1, 1.0), vec4(-0.42, 0.91, 1.7, 0.7), vec4(0.97, -0.24, 0.9, 0.45), vec4(0.2, 0.98, 5.3, 1.3),
    vec4(-0.85, -0.53, 2.3, 0.8), vec4(0.6, -0.8, 1.2, 0.55)); // way, length (m), height: odd angles and lengths, so no grid shows
  for (int i = 0; i < 6; i++) { vec2 k = W[i].xy * 6.2832 / W[i].z;
    g += a * W[i].w * k * cos(dot(k, vRip) - sqrt(9.8 * length(k)) * flowTime) * (1.0 - smoothstep(0.08, 0.3, px / W[i].z)); } // each wave fades before it's finer than the pixels (moiré)
  normal = normalize((viewMatrix * vec4(-g.x, 1.0, -g.y, 0.0)).xyz); }`);
  };
  return mat;
}

// grid: shadeGrid's answer (n × n over ±half); the ground and walls take it from their next frame
export function bakeShade(grid, n) {
  const t = new THREE.DataTexture(Uint8Array.from(grid, v => Math.round(Math.min(1, v) * 255)), n, n, THREE.RedFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
export function weatherLook(shadeUniforms) {
  const LAMP = new THREE.Vector3(1, 0.78, 0.5), U = { uWet: { value: 0 }, uSnow: { value: 0 }, wxGlint: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) },
    wxGlintC: { value: Array.from({ length: 16 }, (_, i) => i < 8 ? LAMP : new THREE.Vector3()) }, // slots 0-7 street lamps, 8-15 moving lights
    wxBeam: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, wxBeamW: { value: new Array(8).fill(0) }, wxBeamK: { value: 0 } }; // traffic's headlight pools
  const vert = s => s.replace('#include <common>', '#include <common>\nvarying vec3 vWx;\nvarying float vWxUp;').replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 wxP = vec4(transformed, 1.0); vec3 wxN = objectNormal;
#ifdef USE_INSTANCING
wxP = instanceMatrix * wxP; wxN = mat3(instanceMatrix) * wxN;
#endif
vWx = (modelMatrix * wxP).xyz; vWxUp = normalize(mat3(modelMatrix) * wxN).y;`);
  const frag = s => s.replace('#include <common>', `#include <common>
uniform float uWet, uSnow, wxK[11];
${SHADE_GLSL}
uniform sampler2D cutMap;
uniform vec4 wxGlint[16];
uniform vec3 wxGlintC[16];
uniform vec4 wxBeam[8];
uniform float wxBeamW[8], wxBeamK;
varying vec3 vWx;
varying float vWxUp;
float wxH(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float wxN(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(wxH(i), wxH(i + vec2(1, 0)), f.x), mix(wxH(i + vec2(0, 1)), wxH(i + vec2(1, 1)), f.x), f.y); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
if (wxK[10] > 0.0 && texture2D(cutMap, vWx.xz / (2.0 * shadeHalf) + 0.5).r > 0.5) discard; // (the ground over a tunnel's open cutting)
float wxUp = mix(1.0, smoothstep(0.35, 0.8, vWxUp), wxK[4]), wxWet = uWet * wxUp;
float wxF = 1.0 - smoothstep(0.15, 0.6, length(fwidth(vWx.xz))); // the fine detail fades out far away, so it doesn't shimmer
float wxD = wxN(vWx.xz * 0.2) * 0.62 + mix(0.5, wxN(vWx.xz * 0.9 + 7.3), wxF) * 0.38; // drifts
float wxPud = wxK[5] * wxWet * smoothstep(0.62, 0.68, wxN(vWx.xz * 0.33 + 21.7)); // puddles
float wxS = clamp((uSnow * wxK[2] * 1.5 - wxD) * 4.0, 0.0, 1.0) * wxUp;
diffuseColor.rgb *= 1.0 + wxK[6] * (wxN(vWx.xz * 0.013) - 0.5 + 0.5 * (wxN(vWx.xz * 0.055 + 3.1) - 0.5)); // patches 75 m and 18 m across
float wxPa = 0.0, wxOil = 0.0;
if (wxK[8] > 0.0) { // a used street: patches of newer, darker tar edged by a sealed seam, sealed cracks, oil dripped by parked cars
  float pn = wxN(vWx.xz * 0.11 + 41.0) * 0.75 + wxN(vWx.xz * 0.6 + 3.7) * 0.25, pw = fwidth(pn);
  wxPa = smoothstep(0.7 - pw, 0.7 + pw, pn);
  float seam = 1.0 - smoothstep(0.004, 0.004 + 1.5 * pw, abs(pn - 0.7));
  float cn = wxN(vWx.xz * 0.35 + 9.1), crack = (1.0 - smoothstep(0.008, 0.008 + 1.5 * fwidth(cn), abs(cn - 0.5))) * smoothstep(0.58, 0.72, wxN(vWx.xz * 0.04 + 17.0));
  wxOil = smoothstep(0.8, 0.92, wxN(vWx.xz * 0.9 + 77.0)) * smoothstep(0.45, 0.7, wxN(vWx.xz * 0.08 + 5.0));
  diffuseColor.rgb *= 1.0 - wxK[8] * (0.2 * wxPa + 0.32 * max(seam, crack) * wxF + 0.3 * wxOil);
}
if (wxK[9] > 0.0) { // paint worn thin in streaks, the asphalt showing through
  float pw = wxN(vWx.xz * vec2(2.3, 0.7) + 13.0) * 0.6 + wxN(vWx.xz * 0.25 + 2.0) * 0.4;
  float chip = mix(0.6, smoothstep(0.4, 0.6, wxN(vWx.xz * 11.0 + 4.0)), wxF); // chipped up close, a grey wash far off
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.2, 0.21), wxK[9] * smoothstep(0.42, 0.58, pw) * (0.35 + 0.6 * chip));
}
diffuseColor.rgb *= mix(1.0, wxK[0], wxWet) * (1.0 - 0.4 * wxPud);
diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.83, 0.86, 0.9), vec3(0.42, 0.43, 0.45), wxK[3]) * (0.93 + 0.1 * wxD), wxS);`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(mix(mix(roughnessFactor * (1.0 - 0.12 * wxPa - 0.25 * wxOil), 0.12, wxWet * wxK[1]), 0.03, wxPud), 0.75, wxS); // (new tar and oil a little glossier)`)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
float wxO = 1.0 - wxK[7] * canyonShade(vWx.xz); // only the light from the sky, so sunlit ground stays sunlit
reflectedLight.indirectDiffuse *= wxO; reflectedLight.indirectSpecular *= wxO;`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float wxG = wxWet * wxK[1] * wxK[5] * (1.0 - wxS); // lights glint in wet roads, stretched towards the eye like real reflections
if (wxG > 0.0) {
  vec3 wxV = normalize(cameraPosition - vWx);
  float wxR = (0.04 + 0.96 * pow(1.0 - wxV.y, 5.0)) * wxG * mix(1.0, 3.0, wxPud), wxE = mix(120.0, 1200.0, wxPud); // (never brighter than the lamp itself: a brighter pool bloomed into a white haze)
  for (int i = 0; i < 16; i++) if (wxGlint[i].w > 0.0) totalEmissiveRadiance += wxGlintC[i] * wxGlint[i].w * wxR * pow(max(normalize(normalize(wxGlint[i].xyz - vWx) + wxV).y, 0.0), wxE);
}
if (wxBeamK > 0.0) { // traffic's headlights on the road: a cone from the nose to about 30 m, widening, on the car's own level
  float wxP = 0.0;
  for (int i = 0; i < 8; i++) if (wxBeamW[i] > 0.0) {
    vec2 d = vWx.xz - wxBeam[i].xz, f = vec2(cos(wxBeam[i].w), -sin(wxBeam[i].w));
    float a = dot(d, f), s = abs(d.x * f.y - d.y * f.x) / (0.9 + 0.3 * max(a, 0.0)); // along (m); sideways, as a share of the beam's half width there
    wxP += wxBeamW[i] * smoothstep(2.0, 4.5, a) * (1.0 - smoothstep(16.0, 32.0, a)) * (1.0 - smoothstep(0.5, 1.0, s))
      * (1.0 - smoothstep(1.0 + 0.1 * a, 2.0 + 0.15 * a, abs(vWx.y - wxBeam[i].y))) / (1.0 + a * a / 150.0); // (not the street under a bridge it's on)
  }
  totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.92, 0.8) * wxBeamK * min(wxP, 1.5) * smoothstep(0.35, 0.8, vWxUp) * (1.0 - wxS * 0.5);
}`);
  function wear(mat, kind) {
    const k = WEAR[kind];
    mat.onBeforeCompile = s => { Object.assign(s.uniforms, U, { cutMap: { value: null } }, shadeUniforms, FLOW, { wxK: { value: k } }); s.vertexShader = vert(s.vertexShader); s.fragmentShader = frag(s.fragmentShader); };
    return mat;
  }
  let heads = [], on = false, fx = Infinity, fz = 0;
  function follow(x, z) {
    if (!on || !U.uWet.value || Math.hypot(x - fx, z - fz) < 1.5) return; fx = x; fz = z; // a new pick every 1.5 m
    const d = i => (heads[i * 3] - x) ** 2 + (heads[i * 3 + 2] - z) ** 2, near = [...Array(heads.length / 3).keys()].sort((a, b) => d(a) - d(b)).slice(0, 9);
    const w = rankFade(near.map(i => Math.sqrt(d(i))), 8); // (the 8th nearest fades out before it's swapped for the next: no glint pops on or off)
    U.wxGlint.value.slice(0, 8).forEach((v, i) => i < w.length ? v.set(heads[near[i] * 3], heads[near[i] * 3 + 1], heads[near[i] * 3 + 2], w[i]) : v.set(0, 0, 0, 0));
  }
  let moved = true;
  function moving(lit, pick) {
    const G = U.wxGlint.value, C = U.wxGlintC.value;
    if (!lit || !U.uWet.value) { if (moved) for (let i = 8; i < 16; i++) G[i].w = 0; moved = false; return; }
    const L = pick(); moved = true;
    for (let i = 0; i < 8; i++) { const l = L[i]; if (l) { G[i + 8].set(l[0], l[1], l[2], l[3]); C[i + 8].set(l[4], l[5], l[6]); } else G[i + 8].w = 0; }
  }
  let beamed = true;
  function beams(k, pick) {
    U.wxBeamK.value = k; if (!k) { if (beamed) U.wxBeamW.value.fill(0); beamed = false; return; }
    const L = pick(), B = U.wxBeam.value, Wt = U.wxBeamW.value; beamed = true;
    for (let i = 0; i < 8; i++) { const l = L[i]; if (l) { B[i].set(l[0], l[1], l[2], l[3]); Wt[i] = l[4]; } else Wt[i] = 0; }
  }
  return {
    wear, follow, moving, beams, lamps(points) { heads = points; },
    lit(v) { on = v; fx = Infinity; if (!v) for (const g of U.wxGlint.value.slice(0, 8)) g.w = 0; },
    set(wet, snow, wind = 0.2) { U.uWet.value = wet; U.uSnow.value = snow; FLOW.flowWind.value = wind; fx = Infinity; },
    tick(dt) { FLOW.flowTime.value = (FLOW.flowTime.value + dt) % 3600; }
  };
}

export function detectSoftwareGl() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch { return false; }
}

export function startRenderLoop(renderer, tick, isSoftwareGl) {
  if (!isSoftwareGl) { renderer.setAnimationLoop(tick); return () => renderer.setAnimationLoop(null); }
  let active = true, timer = 0;
  function afterDraw(cb) {
    const gl = renderer.getContext();
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush?.();
    if (!sync) { timer = setTimeout(cb, 80); return; }
    const poll = () => {
      if (!active) { gl.deleteSync(sync); return; }
      if (gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) timer = setTimeout(poll, 5);
      else { gl.deleteSync(sync); timer = setTimeout(cb, 80); }
    };
    timer = setTimeout(poll, 5);
  }
  const step = () => { if (!active) return; tick(performance.now()); if (active) afterDraw(step); };
  requestAnimationFrame(step);
  return () => { active = false; clearTimeout(timer); };
}

