// A loading frame can draw the candidate as it grows. The current drive still owns
// its world until every candidate builder (including the population and HUD) returns.
export async function replaceRegion(scene, previous, candidate, prepare) {
  scene.add(candidate);
  if (previous) previous.visible = false;
  try {
    const result = await prepare(candidate);
    if (previous) releaseRegion(scene, previous);
    return result;
  } catch (error) {
    if (previous) previous.visible = true;
    releaseRegion(scene, candidate);
    throw error;
  }
}

function resources(root) {
  const found = new Set();
  root.traverse(node => {
    if (node.geometry) found.add(node.geometry);
    if (node.isInstancedMesh) found.add(node);
    for (const material of [].concat(node.material || [])) {
      if (found.has(material)) continue;
      found.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) found.add(value);
    }
    for (const texture of node.userData.regionTextures ?? []) found.add(texture);
  });
  return found;
}

function releaseRegion(scene, group) {
  scene.remove(group);
  // Fleet geometry and textures can be shared across regions and with the player's car.
  const retained = resources(scene);
  for (const resource of resources(group)) if (!retained.has(resource)) resource.dispose();
}
