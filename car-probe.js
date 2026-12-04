// Live reflections for the driven car: a small cube camera at the car renders the street around it, at most one face a frame,
// and the car's shiny materials reflect that instead of only the
// sky. The car itself, and anything in `hide` (rain, snow), are left out of the cube. size: cube face size (quality.js
// probe; 0: no probe). Faces render into a half-float target without the shadow map being redrawn.
// update(false) drains outstanding face updates then sleeps. setWorld opts a city into static tile caching.
import * as THREE from 'three';
import { probeBackdrop } from './probe-backdrop.js';

export function carProbe(renderer, scene, car, size, hide = []) {
  const noop = () => {};
  if (!size) return Object.assign(noop, { setWorld: noop, invalidate: noop });
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
  const cube = new THREE.CubeCamera(0.3, 400, rt); scene.add(cube);
  cube.coordinateSystem = renderer.coordinateSystem; cube.updateCoordinateSystem(); // (CubeCamera.update would do this; we render a face at a time)
  // the materials that reflect: metal, clearcoat or smooth surfaces (the paint, chrome, glass, alloys)
  const mats = new Set(); car.traverse(o => { if (o.isMesh && o.material?.isMeshStandardMaterial && (o.material.metalness > 0.3 || o.material.clearcoat > 0 || o.material.roughness < 0.25)) mats.add(o.material); });
  for (const m of mats) { m.envMap = rt.texture; m.needsUpdate = true; }
  const cams = cube.children; let face = 0, wait = 2;
  let backdrop = null, dirty = 6;
  function invalidate() { dirty = 6; backdrop?.invalidate(); }
  renderer.domElement.addEventListener('webglcontextrestored', invalidate);
  function update(sceneChanged = true) {
    if (wait > 0) { wait--; return; } // (first let the page draw a normal frame or two: the sun's shadow map must exist before a face renders without it)
    if (sceneChanged) dirty = 6;
    if (!dirty) return;
    cube.position.set(car.position.x, car.position.y + 1.1, car.position.z); cube.updateMatrixWorld(true);
    const auto = renderer.shadowMap.autoUpdate, pending = renderer.shadowMap.needsUpdate;
    const was = renderer.getRenderTarget(), side = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
    const hidden = [car, ...hide], shown = hidden.map(o => o.visible);
    try {
      renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
      for (const o of hidden) o.visible = false;
      renderer.setRenderTarget(rt, face);
      const renderLive = () => renderer.render(scene, cams[face]);
      if (backdrop) backdrop.draw(cams[face], face, renderLive); else renderLive();
    } finally {
      renderer.setRenderTarget(was, side, mip);
      renderer.shadowMap.autoUpdate = auto; renderer.shadowMap.needsUpdate = pending;
      hidden.forEach((o, i) => { o.visible = shown[i]; });
    }
    dirty--;
    face = (face + 1) % 6;
    if (face === 0 || dirty === 0) rt.texture.needsPMREMUpdate = true;
  }
  update.invalidate = invalidate;
  update.setWorld = (world, sun) => {
    backdrop ??= probeBackdrop(renderer, scene, size);
    backdrop.setWorld(world, sun);
    dirty = 6;
  };
  return update;
}
