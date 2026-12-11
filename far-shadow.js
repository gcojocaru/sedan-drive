// The far sun shadow (real-map page, Medium and High). The sun's own shadow map (sky.js) is sharp but covers only a box
// of about 180 m round the car, so further down a street the buildings cast nothing. A second, coarse shadow map from a
// light of no brightness of its own covers the whole view round the car (`r` m each way); the sun's shader takes its
// shadow from the near map wherever that reaches and fades over to the far one across the near map's last `BLEND` of
// width (the patched `lights_fragment_begin`, which changes nothing while a scene has only one directional shadow).
// The far map is drawn only when it is due (the box moved on `STEP` of its width, the sun moved, a region was built)
// and only from what stands still: meshes on `FAR_LAYER` (staticShadows, called on a region's world before traffic,
// people and the rest are added to it), so moving things never leave a stale shadow behind them.
// Exports: FAR_LAYER, BLEND, STEP, staticShadows(group), farShadow(renderer, scene, sun, { r, map }).
import * as THREE from 'three';

export const FAR_LAYER = 5, BLEND = 0.06, STEP = 0.12, UP = 140; // UP: the tallest things it fits the box to (m)

// The directional light loop: light 0 (the sun) blends its near map with the far map (directional shadow 1); light 1
// (the far light) has no brightness, so it adds nothing. With one directional shadow the original line stands.
const LINE = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
const SUN = `#if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS > 1
		if ( directLight.visible && receiveShadow ) {
			vec3 nearC = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;
			float nearW = smoothstep( 0.0, ${BLEND.toFixed(3)}, min( min( nearC.x, 1.0 - nearC.x ), min( nearC.y, 1.0 - nearC.y ) ) );
			float nearS = nearW > 0.0 ? getShadow( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] ) : 1.0;
			DirectionalLightShadow farLightShadow = directionalLightShadows[ 1 ];
			float farS = nearW < 1.0 ? getShadow( directionalShadowMap[ 1 ], farLightShadow.shadowMapSize, farLightShadow.shadowIntensity, farLightShadow.shadowBias, farLightShadow.shadowRadius, vDirectionalShadowCoord[ 1 ] ) : 1.0;
			directLight.color *= mix( farS, nearS, nearW );
		}
		#elif UNROLLED_LOOP_INDEX == 1 && NUM_DIR_LIGHT_SHADOWS > 1
		directLight.color = vec3( 0.0 ); // the far light: no light of its own
		#else
		${LINE}
		#endif`;
let patched = false;
function patchChunk() {
  if (patched) return; patched = true;
  const c = THREE.ShaderChunk.lights_fragment_begin;
  if (!c.includes(LINE)) { console.warn('far-shadow: three.js light chunk changed, far shadows off'); return; }
  THREE.ShaderChunk.lights_fragment_begin = c.replace(LINE, SUN);
}

// Put a region's still meshes that cast shadows on FAR_LAYER (they stay on layer 0 too; not those shown only near the
// camera, userData.nearOnly, as facade-mesh.js's are). Call it on the region's
// world before anything that moves is added to it.
export function staticShadows(group) {
  group.traverse(o => { if (o.isMesh && o.castShadow && !o.userData.nearOnly) o.layers.enable(FAR_LAYER); }); // (not what's shown only near the camera)
}

// sun: the sky's DirectionalLight (light 0: add the far light after it). → { light, fit(lightDir), place(x, y, z, lightDir), due(), update() }:
// fit sets the box for the sun's height, place centres it (snapped to texels; due once it has moved STEP of its width),
// due() marks it for drawing, update() draws it if due. null where shadows are off.
export function farShadow(renderer, scene, sun, { r = 450, map = 2048 } = {}) {
  if (!renderer.shadowMap.enabled) return null;
  patchChunk();
  const light = new THREE.DirectionalLight(0xffffff, 0); light.name = 'far_sun_shadow'; light.castShadow = true;
  const sh = light.shadow; sh.autoUpdate = false; sh.mapSize.set(map, map); sh.bias = -0.0006; sh.normalBias = 2.2 * r / map; sh.radius = 1.5;
  Object.assign(sh.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 2 * (r + 600) });
  scene.add(light, light.target);
  // the draw: a render of the scene from a camera that sees only FAR_LAYER and nothing of it (far below the ground,
  // into a 1 px target), so only the far light's shadow pass does any work; every light is on the layer, so the light
  // set (and with it every program) is the same as the main pass's
  const cam = new THREE.OrthographicCamera(-0.01, 0.01, 0.01, -0.01, 0.01, 0.02); cam.position.set(0, -1e5, 0); cam.lookAt(0, -2e5, 0); cam.layers.set(FAR_LAYER); cam.updateMatrixWorld();
  const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
  const lx = new THREE.Vector3(), ly = new THREE.Vector3(), c = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(Infinity, 0, 0);
  let dirty = true;
  function fit(dir) { // the box for the sun's height: the ground within r round its middle and things up to UP m tall
    const ls = Math.max(0.05, dir.y), sc = sh.camera; sc.top = Math.min(r, r * ls + UP * Math.sqrt(1 - ls * ls)); sc.bottom = -Math.min(r, r * ls + 4); sc.updateProjectionMatrix();
    light.shadow.intensity = sun.shadow.intensity; dirty = true;
  }
  function place(x, y, z, dir) {
    if (Math.hypot(x - at.x, z - at.z) < STEP * 2 * r && !dirty) return;
    at.set(x, y, z); c.set(x, y, z);
    lx.crossVectors(UPV, dir); if (lx.lengthSq() < 1e-6) lx.set(1, 0, 0); lx.normalize(); ly.crossVectors(dir, lx);
    const sc = sh.camera, tx = (sc.right - sc.left) / map, ty = (sc.top - sc.bottom) / map;
    const a = Math.round(c.dot(lx) / tx) * tx, b = Math.round(c.dot(ly) / ty) * ty, d = c.dot(dir);
    c.copy(lx).multiplyScalar(a).addScaledVector(ly, b).addScaledVector(dir, d);
    light.target.position.copy(c); light.position.copy(c).addScaledVector(dir, r + 600); dirty = true;
  }
  function update() {
    if (!dirty || !renderer.shadowMap.enabled) return; dirty = false;
    scene.traverse(o => { if (o.isLight) o.layers.enable(FAR_LAYER); });
    const near = sun.shadow.autoUpdate, was = renderer.getRenderTarget(); sun.shadow.autoUpdate = false; sh.needsUpdate = true;
    renderer.setRenderTarget(target); renderer.render(scene, cam); renderer.setRenderTarget(was);
    sun.shadow.autoUpdate = near;
  }
  return { light, fit, place, due: () => { dirty = true; }, update };
}
