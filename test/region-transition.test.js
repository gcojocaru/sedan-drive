import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh, InstancedMesh, BoxGeometry, MeshBasicMaterial, Texture } from '../vendor/three-0.184.0/build/three.core.js';
import { replaceRegion } from '../region-transition.js';

test('a failed population restores the old scene, then a ready retry replaces it without disposing shared assets', async () => {
  const scene = new Group(), previous = new Group(), failed = new Group(), retry = new Group();
  const fleet = new BoxGeometry(), lampTexture = new Texture();
  const disposals = new Map();
  function track(resource) {
    resource.addEventListener('dispose', () => disposals.set(resource, 1 + (disposals.get(resource) ?? 0)));
    return resource;
  }
  function populate(group) {
    const material = track(new MeshBasicMaterial({ map: lampTexture }));
    const cars = track(new InstancedMesh(fleet, material, 3));
    const street = track(new BoxGeometry());
    group.add(cars, new Mesh(street, material), new Mesh(street, material));
    group.userData.regionTextures = [track(new Texture())];
    return [street, cars, material, ...group.userData.regionTextures];
  }
  track(fleet); track(lampTexture);
  // The player's headlights keep using the first region's glow after the crossing.
  scene.add(previous, new Mesh(new BoxGeometry(), new MeshBasicMaterial({ map: lampTexture })));
  const previousResources = populate(previous);
  let failedResources;
  await assert.rejects(replaceRegion(scene, previous, failed, async group => {
    failedResources = populate(group);
    await Promise.resolve();
    assert.equal(previous.parent, scene);
    assert.equal(previous.visible, false);
    assert.equal(group.parent, scene);
    assert.equal(disposals.size, 0);
    throw new Error('population failed');
  }), /population failed/);
  assert.equal(previous.visible, true);
  assert.equal(previous.parent, scene);
  assert.equal(failed.parent, null);
  assert.equal(disposals.size, failedResources.length);
  for (const resource of failedResources) assert.equal(disposals.get(resource), 1);

  const nextResources = await replaceRegion(scene, previous, retry, async group => {
    const built = populate(group);
    await Promise.resolve();
    for (const resource of previousResources) assert.equal(disposals.has(resource), false);
    return built;
  });
  assert.equal(previous.parent, null);
  assert.equal(retry.parent, scene);
  for (const resource of previousResources) assert.equal(disposals.get(resource), 1);
  for (const resource of [...nextResources, fleet, lampTexture]) assert.equal(disposals.has(resource), false);
});
