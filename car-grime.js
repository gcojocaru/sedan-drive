// The weather on the driven car (real-map page): rain beading on the roof and bonnet and running down the sides in
// streaks, dirt caked up the sills and wheel arches (weather-fx.js dirtStep says how much), and the headlight beams
// showing as shafts in fog, rain and snow (beamHaze).
// carGrime(C) → { set(wet, dirt) }: patches the car's paint materials (C.paints / C.paint, in the car's own space, which
// car-merge.js bakes the body into: y up from the ground). beamCones(C) → { set(low, high, haze) }: one additive cone per beam.
import * as THREE from 'three';

const GRIME = /* glsl */`
varying vec3 vCarP; varying vec3 vCarN;
uniform float cgWet, cgDirt; uniform vec3 cgMud;
float cgH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cgV(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cgH(i), cgH(i + vec2(1, 0)), f.x), mix(cgH(i + vec2(0, 1)), cgH(i + 1.0), f.x), f.y); }
// three's bump-map tilt (bumpmap_pars_fragment), for a height given by its screen derivatives
vec3 cgTilt(vec3 p, vec3 n, vec2 dH, float face) { vec3 sx = normalize(dFdx(p)), sy = normalize(dFdy(p)), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * face; return normalize(abs(det) * n - sign(det) * (dH.x * r1 + dH.y * r2)); }
`;

export function carGrime(C) {
  const list = C.paints ?? (C.paint ? [C.paint] : []);
  const u = { cgWet: { value: 0 }, cgDirt: { value: 0 }, cgMud: { value: new THREE.Color(0.36, 0.31, 0.25) } };
  for (const m of list) {
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'varying vec3 vCarP; varying vec3 vCarN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarP = transformed; vCarN = objectNormal;');
      sh.fragmentShader = GRIME + sh.fragmentShader
        // dirt: a ragged line up the body from the ground, highest at the wheels' height, and a film of dust over the rest
        .replace('#include <color_fragment>', `#include <color_fragment>
          float cgN = cgV(vCarP.xz * 7.0 + vCarP.y * 3.0) * 0.6 + cgV(vCarP.xz * 23.0 - vCarP.y * 9.0) * 0.4;
          float cgM = cgDirt > 0.0 ? smoothstep(0.0, 0.18, cgDirt * 0.65 - vCarP.y * 0.9 + (cgN - 0.5) * 0.35) * min(1.0, cgDirt * 2.0) : 0.0;
          diffuseColor.rgb = mix(diffuseColor.rgb, cgMud, max(0.85 * cgM, 0.18 * cgDirt * cgN));
          // beads: a dome in each of a scatter of cells, round on top, drawn out into runs down the sides
          vec3 cgA = abs(vCarN); float cgSide = step(cgA.y, max(cgA.x, cgA.z));
          vec2 cgQ = (cgSide < 0.5 ? vCarP.xz : cgA.x > cgA.z ? vCarP.zy : vCarP.xy) * 34.0; cgQ.y *= mix(1.0, 0.28, cgSide);
          vec2 cgC = floor(cgQ), cgF = fract(cgQ) - 0.5; float r1 = cgH(cgC), r2 = cgH(cgC + 17.3);
          float cgR = 0.14 + 0.24 * r2, cgD = length(cgF - (vec2(r1, r2) - 0.5) * 0.4) / cgR;
          float cgDome = step(r1, 0.25 + 0.45 * cgWet) * sqrt(max(0.0, 1.0 - cgD * cgD)), cgB = cgDome * cgR / 34.0 * 0.8; // (m: a flattened dome)
          float cgK = cgWet * (1.0 - cgM) * (1.0 - smoothstep(0.25, 0.6, length(fwidth(cgQ))));
          diffuseColor.rgb *= 1.0 - 0.12 * cgWet * (1.0 - cgM) - 0.35 * cgK * cgDome; // (each bead a little darker through its middle)`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * (1.0 - 0.4 * cgWet), 0.95, cgM);')
        // the beads tilt the normal (and the clearcoat's) round their domes
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec2 cgG = vec2(dFdx(cgB), dFdy(cgB)) * cgK * 2.5; // (no branch round the derivatives: with none it leaves the normal as it is)
          normal = cgTilt(-vViewPosition, normal, cgG, faceDirection);`)
        .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\nclearcoatNormal = cgTilt(-vViewPosition, clearcoatNormal, cgG, faceDirection);\n#endif')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.0 - cgM;\n#endif');
    };
    m.customProgramCacheKey = () => 'car-grime';
    m.needsUpdate = true;
  }
  return { set(wet, dirt) { u.cgWet.value = wet; u.cgDirt.value = dirt; } };
}

const CONE = {
  vertexShader: `varying float vT; varying vec3 vN, vV;
    void main() { vT = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }`,
  fragmentShader: `uniform float k; varying float vT; varying vec3 vN, vV;
    void main() { float edge = abs(dot(normalize(vN), normalize(vV))); // the cone's middle seen through more air than its rim
      gl_FragColor = vec4(vec3(1.0, 0.96, 0.88) * k * pow(vT, 1.3) * edge * 0.2, 1.0); }`
};

export function beamCones(C) {
  const k = { value: 0 }, mat = new THREE.ShaderMaterial({ ...CONE, uniforms: { k }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const make = (l, len) => {
    const dir = l.target.position.clone().sub(l.position).normalize(), r = len * Math.tan(l.angle * 0.8);
    // apex at the lamp (uv.y 1 there, 0 at the far rim), opening along the beam
    const g = new THREE.ConeGeometry(r, len, 24, 1, true).translate(0, -len / 2, 0).rotateX(Math.PI);
    const cone = new THREE.Mesh(g, mat); cone.name = 'beam_cone'; cone.renderOrder = 4; cone.visible = false;
    cone.position.copy(l.position); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    l.parent.add(cone); return cone;
  };
  const low = C.lights.low.map(l => make(l, 14)), high = C.lights.high.map(l => make(l, 26));
  return {
    set(onLow, onHigh, haze) {
      k.value = haze;
      for (const c of low) c.visible = onLow && haze > 0.01;
      for (const c of high) c.visible = onHigh && haze > 0.01;
    }
  };
}
