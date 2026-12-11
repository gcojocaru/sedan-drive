// Small-scale ambient occlusion (real-map page, Medium and High): from the reversed float depth buffer post-fx.js renders
// into, at half resolution, how much of the sky each point's nearest metre of geometry hides (under a car, a bench, a
// person's feet, in a window's reveal, at the foot of a kerb or a wall). It darkens only the light that doesn't come
// straight from the sun: where the sun's shadow map says a point is in sunlight, and it faces the sun, the sun's share
// of the light stays (`direct`, from sky.js), so no dark halo lies round a car on sunlit tarmac; in shade, in overcast
// light and at night it all counts. Two depth-aware blurs take out the noise, and the Output pass multiplies the scene
// by it before tone mapping, picking the half-resolution texels nearest in depth so edges stay sharp. Faded out by
// 120 m, where the canyon shade (canyon-shade.js) carries on.
// screenAo(renderer, camera, depth, { samples }) → { render(), setSize(w, h), output(pass), look(light, direct) }
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export const AO_R = 0.9, AO_FAR = 120; // the reach in metres; the distance it has faded out by

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const DEPTH = `uniform sampler2D tDepth; uniform float near, far; uniform vec2 proj;
  float viewZ(vec2 uv) { float d = texture2D(tDepth, uv).r; return d <= 0.0 ? -1e5 : near * far / ((near - far) * d - near); } // (reversed depth: 1 at the near plane, 0 for the sky)
  vec3 viewPos(vec2 uv) { float z = viewZ(uv); return vec3((uv * 2.0 - 1.0) / proj * -z, z); }`;

const occlusion = n => new THREE.ShaderMaterial({
  defines: { N: n },
  uniforms: { tDepth: { value: null }, near: { value: 0.1 }, far: { value: 1000 }, proj: { value: new THREE.Vector2(1, 1) }, texel: { value: new THREE.Vector2() },
    aspect: { value: 1 }, toWorld: { value: new THREE.Matrix4() }, shadowMap: { value: null }, shadowMatrix: { value: new THREE.Matrix4() },
    shadowOn: { value: 0 }, bias: { value: 0 }, shadowK: { value: 1 }, lightDir: { value: new THREE.Vector3(0, 1, 0) }, direct: { value: 0 } },
  vertexShader: VERT,
  fragmentShader: `${DEPTH} uniform vec2 texel; uniform float aspect, shadowOn, bias, shadowK, direct; uniform mat4 toWorld, shadowMatrix; uniform vec3 lightDir;
    uniform sampler2DShadow shadowMap; varying vec2 vUv;
    void main() {
      vec2 uv = vUv - 0.5 * texel; // (the middle of one full-size texel: a half-size pixel's middle is the corner of four, where nearest sampling flips)
      vec3 p = viewPos(uv); float dist = -p.z;
      if (dist > ${AO_FAR.toFixed(1)}) { gl_FragColor = vec4(1.0, min(dist, 6e4), 0.0, 1.0); return; }
      // the surface's normal from its neighbours, on each axis the side nearer in depth (so an edge doesn't bend it)
      vec3 r = viewPos(uv + vec2(texel.x, 0.0)) - p, l = p - viewPos(uv - vec2(texel.x, 0.0)), u = viewPos(uv + vec2(0.0, texel.y)) - p, d = p - viewPos(uv - vec2(0.0, texel.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
      float rad = min(${AO_R.toFixed(2)} * proj.y * 0.5 / dist, 0.1), occ = 0.0; // the reach on screen, in uv (at most a tenth of its height)
      float spin = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      for (int i = 0; i < N; i++) { // a spiral of taps round the point, turned per pixel; the blur evens it out
        float a = (float(i) + 0.5) / float(N), t = a * 7.0 * 3.1415927 + spin;
        vec3 v = viewPos(uv + vec2(cos(t) / aspect, sin(t)) * rad * a) - p; float vv = dot(v, v);
        occ += max(0.0, 1.0 - vv / ${(AO_R * AO_R).toFixed(3)}) * max(0.0, (dot(v, n) - 0.003 * dist) * inversesqrt(vv + 1e-4) - 0.08); // (less the further off: a slanting view of flat ground)
      }
      float ao = 1.0 - 0.8 * clamp(occ / float(N) * 6.0, 0.0, 1.0) * (1.0 - smoothstep(${(AO_FAR * 0.5).toFixed(1)}, ${AO_FAR.toFixed(1)}, dist));
      // how much of the light here comes straight from the sun: none in its shadow or facing away from it
      vec3 wn = normalize(mat3(toWorld) * n); float sunlit = smoothstep(0.0, 0.25, dot(wn, lightDir));
      if (shadowOn > 0.5 && sunlit > 0.0) {
        vec4 sc = shadowMatrix * (toWorld * vec4(p + n * 0.1, 1.0)); sc.xyz /= sc.w;
        if (sc.x >= 0.0 && sc.x <= 1.0 && sc.y >= 0.0 && sc.y <= 1.0 && sc.z <= 1.0) sunlit *= mix(1.0, texture(shadowMap, vec3(sc.xy, sc.z + bias)), shadowK);
      }
      float s = direct * sunlit; // the sun's share stays; the rest (sky, bounce, lamps) is occluded
      gl_FragColor = vec4((s + (1.0 - direct) * ao) / max(s + 1.0 - direct, 1e-3), dist, 0.0, 1.0);
    }`
});

const blur = () => new THREE.ShaderMaterial({
  uniforms: { tAo: { value: null }, step: { value: new THREE.Vector2() } },
  vertexShader: VERT,
  fragmentShader: `uniform sampler2D tAo; uniform vec2 step; varying vec2 vUv;
    void main() { // seven taps along one axis, each weighed down the further it lies from this pixel in depth
      vec4 c = texture2D(tAo, vUv); float z = c.g, sum = c.r, w = 1.0;
      for (int i = -3; i <= 3; i++) { if (i == 0) continue;
        vec2 t = texture2D(tAo, vUv + step * float(i)).rg; float k = (1.0 - abs(float(i)) / 4.5) / (1.0 + abs(t.y - z) / (0.04 * z + 0.05));
        sum += t.x * k; w += k; }
      gl_FragColor = vec4(sum / w, z, 0.0, 1.0);
    }`
});

// the lines put into OutputPass's shader (GLSL ES 1.00): before tone mapping, the occlusion of the half-resolution
// texels round this pixel, each weighed by how near its depth is to this pixel's
const OUT_PARS = `uniform sampler2D tAo, tAoDepth; uniform float aoOn, aoNear, aoFar; uniform vec2 aoTexel;`;
const OUT_MAIN = `gl_FragColor = texture2D( tDiffuse, vUv );
  if (aoOn > 0.5) { float d = texture2D(tAoDepth, vUv).r, z = d <= 0.0 ? 1e5 : -aoNear * aoFar / ((aoNear - aoFar) * d - aoNear), s = 0.0, w = 0.0;
    for (int i = 0; i < 4; i++) { vec2 t = texture2D(tAo, vUv + aoTexel * (vec2(mod(float(i), 2.0), floor(float(i) / 2.0)) - 0.5)).rg; float k = 1.0 / (1e-3 + abs(t.y - min(z, 6e4)) / (0.02 * z + 0.02)); s += t.x * k; w += k; }
    gl_FragColor.rgb *= s / w; }`;

export function screenAo(renderer, camera, depth, { samples = 10 } = {}) {
  const opt = { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
  const a = new THREE.WebGLRenderTarget(1, 1, opt), b = new THREE.WebGLRenderTarget(1, 1, opt);
  const occ = new ShaderPass(occlusion(samples)), blurs = [new ShaderPass(blur(), 'tAo'), new ShaderPass(blur(), 'tAo')];
  let light = null, direct = 0, out = null;
  const setSize = (w, h) => {
    const hw = Math.max(1, Math.round(w / 2)), hh = Math.max(1, Math.round(h / 2)); a.setSize(hw, hh); b.setSize(hw, hh);
    occ.uniforms.texel.value.set(1 / w, 1 / h); blurs[0].uniforms.step.value.set(1 / hw, 0); blurs[1].uniforms.step.value.set(0, 1 / hh);
    if (out) out.uniforms.aoTexel.value.set(1 / hw, 1 / hh);
  };
  return {
    setSize,
    // pass: the page's OutputPass, whose shader multiplies the scene by the occlusion
    output(pass) {
      out = pass; Object.assign(pass.uniforms, { tAo: { value: a.texture }, tAoDepth: { value: depth }, aoOn: { value: 1 }, aoNear: { value: 0.1 }, aoFar: { value: 1000 }, aoTexel: { value: new THREE.Vector2() } });
      const m = pass.material; m.fragmentShader = m.fragmentShader.replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse; ' + OUT_PARS).replace('gl_FragColor = texture2D( tDiffuse, vUv );', OUT_MAIN);
      if (!m.fragmentShader.includes('aoOn > 0.5')) { console.warn('screen-ao: three.js OutputShader changed, no ambient occlusion'); pass.uniforms.aoOn.value = 0; out = null; }
      m.needsUpdate = true; setSize(a.width * 2, a.height * 2);
    },
    // light: the sun (or moon), a DirectionalLight with a shadow map; direct: the share of the light it gives (0–1)
    look(l, d) { light = l; direct = Math.min(1, Math.max(0, d || 0)); },
    // after the scene is drawn into the target whose depth this reads
    render() {
      if (!out) return;
      const u = occ.uniforms, sh = light?.shadow;
      u.tDepth.value = depth; u.near.value = out.uniforms.aoNear.value = camera.near; u.far.value = out.uniforms.aoFar.value = camera.far;
      u.proj.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]); u.aspect.value = camera.aspect; u.toWorld.value.copy(camera.matrixWorld);
      u.direct.value = light ? direct : 0; u.shadowOn.value = 0;
      if (light) u.lightDir.value.copy(light.position).sub(light.target.position).normalize();
      if (light?.castShadow && sh?.map?.depthTexture && renderer.shadowMap.enabled) {
        u.shadowOn.value = 1; u.shadowMap.value = sh.map.depthTexture; u.shadowMatrix.value.copy(sh.matrix); u.bias.value = sh.bias; u.shadowK.value = sh.intensity;
      }
      occ.render(renderer, a, null); blurs[0].render(renderer, b, a); blurs[1].render(renderer, a, b); // (a: what the Output pass reads)
    }
  };
}
