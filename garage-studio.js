import './three-d-stage.js';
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
  let stage, ready, current, generation = 0, paint = null;

  function clear() {
    if (current) {
      stage.setObject(null);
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
          ready = stage.ready.then(({ THREE }) => {
            lightCarStudio(THREE, stage._renderer, stage._scene);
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
        stage.setObject(model.car);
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
