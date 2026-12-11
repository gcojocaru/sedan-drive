// Post-processing for both drive pages: the scene is drawn into a linear HDR target, everything brighter than white
// glows (lamps, headlights, brake lights, lit windows, the stop's beam), then it is tone-mapped (the renderer's own
// toneMapping and exposure, through OutputPass) and colour-graded: saturation, warm highlights and cool shadows, a soft
// vignette, and at speed a blur that streaks the edges of the picture away from the middle; light shafts from a low sun
// through gaps between buildings and trees, and raindrops on the lens in the rain; then FXAA. q: the quality tier (quality.js); q.post turns it on.
// With a reversed float depth buffer and the tier's q.ao, small-scale ambient occlusion (screen-ao.js) darkens the scene's indirect light before tone mapping.
// postFx(renderer, scene, camera, q) → { render(), setSize(), look({ night, low, cover, sun, rain, light, direct }), speed(v), target }, or null when the tier has no
// post-processing or the GPU can't render to half-float targets (the page then renders directly, as before).
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { screenAo } from './screen-ao.js';

const GRADE = {
  uniforms: { tDiffuse: { value: null }, sat: { value: 1.05 }, warm: { value: new THREE.Vector3(1, 1, 1) }, cool: { value: new THREE.Vector3(1, 1, 1) }, vig: { value: 0.22 }, blur: { value: 0 },
    sunUv: { value: new THREE.Vector2() }, rays: { value: 0 }, rayCol: { value: new THREE.Color(1, 0.8, 0.55) }, rain: { value: 0 }, time: { value: 0 }, aspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float sat, vig, blur, rays, rain, time, aspect; uniform vec3 warm, cool, rayCol; uniform vec2 sunUv; varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      if (rain > 0.0) for (int k = 0; k < 2; k++) { // drops on the lens, two sizes: each sits a while, then dries away; the heavier the rain the more
        float n = k == 0 ? 7.0 : 15.0; vec2 g = vUv * vec2(aspect, 1.0) * n, cell = floor(g), f = fract(g) - 0.5;
        float h = hash(cell + float(k) * 17.0), life = fract(time * (0.04 + 0.08 * h) + h * 7.0);
        vec2 at = (vec2(hash(cell + 3.1), hash(cell + 5.7)) - 0.5) * 0.5; float r = 0.12 + 0.18 * hash(cell + 9.3), dd = length(f - at) / r;
        if (h < rain * 0.55 && dd < 1.0 && life < 0.8) uv -= (f - at) / vec2(aspect, 1.0) / n * 1.6 * (1.0 - dd * dd); // the view behind, turned over and magnified
      }
      vec4 c = texture2D(tDiffuse, uv);
      if (blur > 0.0) { // speed: taps back towards the middle, none near it, the most at the corners
        vec2 r = (vUv - 0.5) * blur * smoothstep(0.12, 0.5, length(vUv - 0.5)) * 0.01;
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); // per-pixel shift: a smear, not five ghost copies
        for (int i = 1; i < 6; i++) c.rgb += texture2D(tDiffuse, vUv - r * (float(i) - j)).rgb;
        c.rgb /= 6.0;
      }
      if (rays > 0.0) { // light shafts: bright sky near the sun, seen along the way to it; what stands in the way blocks it
        vec2 d = (sunUv - vUv) / 20.0, p = vUv + d * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float acc = 0.0, w = 1.0;
        for (int i = 0; i < 20; i++) { p += d; vec3 s = texture2D(tDiffuse, p).rgb;
          acc += w * smoothstep(0.68, 0.95, dot(s, vec3(0.2126, 0.7152, 0.0722))) * (1.0 - smoothstep(0.0, 0.3, length((p - sunUv) * vec2(aspect, 1.0)))); w *= 0.96; }
        c.rgb += rayCol * rays * acc / 20.0;
      }
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, sat) * mix(cool, warm, smoothstep(0.15, 0.85, l)); // split toning
      vec2 d = vUv - 0.5; c.rgb *= 1.0 - vig * dot(d, d) * 2.0;
      gl_FragColor = c;
    }`
};

// Whether the real-map page can draw with a reversed float depth buffer instead of a logarithmic one: the scene then
// renders into this module's half-float target with a 32-bit float depth texture. A logarithmic depth buffer writes
// gl_FragDepth, which switches off the GPU's hidden-surface removal: on an M4 the same city view took 18 ms of GPU with
// it and 8 ms reversed. Needs EXT_clip_control and a float colour target; asked of a throwaway context, since the
// renderer's depth mode is fixed when it is made.
export function reversedDepthOk(q) {
  if (!q.post) return false;
  const gl = document.createElement('canvas').getContext('webgl2'), ok = !!gl?.getExtension('EXT_clip_control') && !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return ok;
}

export function postFx(renderer, scene, camera, q) {
  if (!q.post || !(renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'))) return null;
  const size = renderer.getDrawingBufferSize(new THREE.Vector2()), w = size.x, h = size.y;
  const hdr = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }); // (no MSAA: 4× on a half-float target cost ~5 ms of GPU on an M4; FXAA instead)
  if (renderer.capabilities.reversedDepthBuffer) hdr.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType); // (reversed depth is only precise in float)
  const ldr = [new THREE.WebGLRenderTarget(w, h), new THREE.WebGLRenderTarget(w, h)];
  const bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.3, 0.5, 1.1), output = new OutputPass(), grade = new ShaderPass(GRADE), fxaa = new FXAAPass();
  fxaa.renderToScreen = true;
  const ao = hdr.depthTexture && q.ao ? screenAo(renderer, camera, hdr.depthTexture, q.ao) : null; if (ao) { ao.output(output); ao.setSize(w, h); }
  const sun = new THREE.Vector3(), at = new THREE.Vector3(), ahead = new THREE.Vector3(); let shafts = 0;
  return {
    target: hdr, // (shader warm-up compiles against it: off-screen targets need programs without tone mapping)
    render() {
      const u = grade.uniforms; u.time.value = performance.now() / 1000; u.aspect.value = camera.aspect;
      u.rays.value = 0;
      if (shafts && camera.getWorldDirection(ahead).dot(sun) > 0) { // where the sun is on the screen; the shafts fade as it leaves it
        at.copy(sun).multiplyScalar(100).add(camera.position).project(camera);
        u.sunUv.value.set(at.x * 0.5 + 0.5, at.y * 0.5 + 0.5);
        u.rays.value = shafts * (1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(at.x), Math.abs(at.y)), 0.9, 1.5));
      }
      renderer.setRenderTarget(hdr); renderer.render(scene, camera); // (render targets stay linear: no tone mapping yet)
      ao?.render(); // ambient occlusion from its depth, multiplied in by the Output pass
      bloom.render(renderer, null, hdr); // glows added onto hdr
      output.render(renderer, ldr[0], hdr); // tone mapping, exposure, sRGB
      grade.render(renderer, ldr[1], ldr[0]);
      fxaa.render(renderer, null, ldr[1]); // antialiasing
      renderer.setRenderTarget(null);
    },
    setSize() {
      const s = renderer.getDrawingBufferSize(new THREE.Vector2());
      for (const t of [hdr, ...ldr]) t.setSize(s.x, s.y);
      bloom.setSize(s.x / 2, s.y / 2); fxaa.setSize(s.x, s.y); ao?.setSize(s.x, s.y);
    },
    // v: the car's speed in m/s (0 when not in the chase view): no blur up to 50 km/h, the most from about 160 km/h
    speed(v) { const t = Math.min(1, Math.max(0, (Math.abs(v) - 14) / 30)); grade.uniforms.blur.value = 0.8 * t * t * (3 - 2 * t); },
    // the light: night (lamps glow wide), low sun (golden: warmer, a little richer), cover (overcast: flatter, cooler);
    // sun: the way to the sun while it's up (light shafts, strongest low and in clear air); rain: how hard it rains (drops on the lens);
    // light: the sun or moon (its shadow map) and direct: the share of the light it gives (the ambient occlusion spares that)
    look({ night = false, low = 0, cover = 0, sun: dir = null, rain = 0, light = null, direct = 0 } = {}) {
      ao?.look(light, direct);
      shafts = dir && !night ? (0.25 + 0.6 * low) * (1 - 0.85 * cover) : 0; if (dir) sun.copy(dir);
      grade.uniforms.rain.value = rain;
      // only lights glow: sunlit white walls, road lines and headlit markings stay below the threshold (lamps are 3.5+)
      bloom.threshold = night ? 3.0 : 2.6; // (at night only lights pass, not a white car in the headlights or a lamp-lit wall) bloom.strength = night ? 0.35 : 0.12 + 0.08 * low; bloom.radius = night ? 0.5 : 0.4;
      const u = grade.uniforms;
      u.sat.value = night ? 1.0 : 1.06 + 0.06 * low - 0.06 * cover;
      u.warm.value.set(1 + 0.04 * low, 1 + 0.01 * low, 1 - 0.05 * low);
      u.cool.value.set(night ? 0.92 : 0.98 - 0.02 * low, night ? 0.97 : 1, night ? 1.08 : 1.03 + 0.03 * low);
    }
  };
}
