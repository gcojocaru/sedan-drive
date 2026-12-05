import './three-d-stage.js';
import * as THREE from 'three';
import { blobTex } from './world-kit.js';
import { lightCarStudio } from './car-studio.js';
import { loadCar, carOf } from './car-catalog.js';
import { repaint } from './drive-core.js';

// Each preview owns its model. Restore factory maps before releasing textures,
// including a body texture temporarily removed by a purchased paint.
function release(model) {
  repaint(model, null);
  const resources = new Set();
  model.car.traverse(part => {
    if (!part.isMesh) return;
    resources.add(part.geometry);
    for (const material of [].concat(part.material)) {
      resources.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
    }
  });
  for (const resource of resources) resource.dispose();
}

export function garageStudio(floor, status) {
  let stage, ready, current, shadow, plinth, generation = 0, paint = null;

  function clear() {
    if (current) {
      stage.setObject(null);
      shadow.visible = false;
      plinth.visible = false;
      release(current);
      current = null;
    }
  }

  return {
    async show(id, colour) {
      const request = ++generation;
      paint = colour;
      clear();
      status.textContent = 'Loading ' + carOf(id).name + '…';
      try {
        if (!stage) {
          stage = document.createElement('three-d-stage');
          stage.setAttribute('no-export', '');
          ready = stage.ready.then(() => {
            lightCarStudio(THREE, stage._renderer, stage._scene);
            shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
              map: blobTex(0.32, 0.76), transparent: true, depthWrite: false
            }));
            shadow.rotation.x = -Math.PI / 2;
            shadow.visible = false;
            // The bevel catches the studio lights along the rim of the display floor.
            const profile = [[0, -0.11], [0.988, -0.11], [1, -0.085], [1, -0.018], [0.993, 0], [0, 0]];
            plinth = new THREE.Mesh(
              new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 128),
              new THREE.MeshStandardMaterial({ color: 0x6b726e, roughness: 0.7, metalness: 0.2 })
            );
            plinth.visible = false;
            plinth.receiveShadow = true;
            plinth.castShadow = true;
            stage._scene.add(shadow, plinth);
            stage._controls.maxPolarAngle = Math.PI * 0.485;
            stage._renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
            stage._renderer.shadowMap.autoUpdate = false;
          });
        }
        if (!stage.isConnected) floor.prepend(stage);
        await ready;
        if (request !== generation) return;
        const model = await loadCar(id);
        if (request !== generation) { release(model); return; }
        current = model;
        repaint(model, paint);
        model.car.traverse(part => { if (part.isLight) part.visible = false; });
        stage.setObject(model.car, { direction: [0.85, 0.36, 1.5], width: 1.15, height: 2.3 });
        const bounds = new THREE.Box3().setFromObject(model.car);
        const size = bounds.getSize(new THREE.Vector3());
        // Aim at the body below the roof accessories, leaving room below for the floor.
        stage._controls.target.y -= size.y * 0.16;
        stage._camera.position.y -= size.y * 0.16;
        stage._controls.update();
        bounds.getCenter(shadow.position);
        shadow.position.y = bounds.min.y + 0.003;
        shadow.scale.set(size.x * 1.22, size.z * 1.45, 1);
        plinth.position.copy(shadow.position);
        plinth.position.y = bounds.min.y - 0.004;
        const radius = Math.hypot(size.x, size.z) * 0.54;
        plinth.scale.set(radius, 1, radius);
        stage._ground.position.y = plinth.position.y - 0.115;
        plinth.visible = true;
        shadow.visible = true;
        stage._renderer.shadowMap.needsUpdate = true;
        status.textContent = '';
      } catch (error) {
        if (request !== generation) return;
        console.warn('Garage preview', id, error);
        status.textContent = 'Preview unavailable for ' + carOf(id).name + '.';
      }
    },
    repaint(colour) {
      if (colour === paint) return;
      paint = colour;
      if (current) repaint(current, colour);
    },
    close() {
      generation++;
      clear();
      stage?.remove(); // Disconnecting suspends the stage's render loop until the next visit.
    }
  };
}
