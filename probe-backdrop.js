// Cache the opaque city tiles beyond the moving sun-shadow footprint. Each entry
// contains the original HDR colour and window-space depth for one cube face.
import * as THREE from 'three';

export function probeBackdrop(renderer, scene, size) {
  const faces = Array(6), candidates = [], selected = [], lights = [];
  const shadowMatrix = new THREE.Matrix4(), fog = new THREE.Color(), eye = new THREE.Vector3(Infinity, 0, 0);
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), bounds = new THREE.Box3();
  const versions = new Map();
  let sun, generation = 0, stationaryFrames = 0;
  const material = new THREE.ShaderMaterial({
    uniforms: { image: { value: null }, depth: { value: null } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D image, depth;
      void main() {
        ivec2 p = ivec2(gl_FragCoord.xy);
        float z = texelFetch(depth, p, 0).r;
        if (z == 1.) discard;
        gl_FragDepth = z;
        gl_FragColor = texelFetch(image, p, 0);
      }`,
    blending: THREE.NoBlending, toneMapped: false
  });
  const triangle = new THREE.BufferGeometry().setAttribute('position',
    new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const replay = new THREE.Mesh(triangle, material);
  replay.frustumCulled = false;
  replay.renderOrder = -999999; // just after the cloud dome, before live geometry
  replay.visible = false;
  scene.add(replay);

  function invalidate() { generation++; stationaryFrames = 0; }
  function setWorld(region, light) {
    sun = light; candidates.length = 0; versions.clear();
    for (const entry of faces) if (entry) entry.meshes.length = 0;
    region.traverse(o => {
      if (!o.userData.probeBackdrop) return;
      o.geometry.computeBoundingBox();
      candidates.push(o);
      for (const t of [o.material.map, ...(o.material.userData.probeTextures || [])])
        if (t) versions.set(t, t.version);
    });
    invalidate();
  }

  function draw(camera, face, renderLive) {
    if (!sun?.shadow.map) return renderLive();
    const origin = camera.parent.position;
    if (!eye.equals(origin) || !shadowMatrix.equals(sun.shadow.matrix) || !fog.equals(scene.fog.color)) {
      eye.copy(origin); shadowMatrix.copy(sun.shadow.matrix); fog.copy(scene.fog.color); invalidate();
    }
    // While the probe is moving, a single ordinary capture is cheaper.
    if (stationaryFrames < 6) { stationaryFrames++; return renderLive(); }
    for (const [texture, version] of versions) if (texture.version !== version) {
      versions.set(texture, texture.version); generation++;
    }
    let entry = faces[face];
    if (!entry) faces[face] = entry = { generation: -1, meshes: [], target: null };
    if (entry.generation !== generation) {
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      entry.meshes.length = 0;
      for (const o of candidates) {
        bounds.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
        if (!frustum.intersectsBox(bounds)) continue;
        // xy in this space is the shadow-map footprint. Keep a generous guard
        // band for normal bias and filtering, independent of the caster depth.
        bounds.applyMatrix4(shadowMatrix);
        if (bounds.max.x < -0.02 || bounds.min.x > 1.02 || bounds.max.y < -0.02 || bounds.min.y > 1.02)
          entry.meshes.push(o);
      }
      if (entry.meshes.length > 1) {
        if (!entry.target) {
          entry.target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType });
          entry.target.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
        }
        const mask = camera.layers.mask, background = scene.background;
        const previous = renderer.getRenderTarget(), side = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
        // Only cacheable tiles and the lights that illuminate them participate.
        scene.traverseVisible(o => { if (o.isLight && o.layers.test(camera.layers)) lights.push(o); });
        selected.push(...entry.meshes, ...lights);
        try {
          for (const o of selected) o.layers.enable(30);
          camera.layers.set(30); scene.background = null;
          renderer.setRenderTarget(entry.target); renderer.render(scene, camera);
        } finally {
          scene.background = background; camera.layers.mask = mask;
          for (const o of selected) o.layers.disable(30);
          selected.length = lights.length = 0;
          renderer.setRenderTarget(previous, side, mip);
        }
      }
      entry.generation = generation;
    }
    if (entry.meshes.length < 2) return renderLive();
    material.uniforms.image.value = entry.target.texture;
    material.uniforms.depth.value = entry.target.depthTexture;
    try {
      for (const o of entry.meshes) o.visible = false;
      replay.visible = true;
      renderLive();
    } finally {
      replay.visible = false;
      for (const o of entry.meshes) o.visible = true;
    }
  }
  return { setWorld, invalidate, draw };
}
