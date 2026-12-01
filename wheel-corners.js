// Which wheel-named part is the wheel of each corner of a car model. Some models name other parts a wheel too (the
// Skoda's steering wheel is `Cube.018_wheel.0_0`, after its `wheel.0` material, and its drive shaft shares the name),
// and a spare can sit near a corner, so a corner takes the hub nearest its outer corner, not every hub that lands in
// it. `centres` are the hubs' centres in the car's frame (m, +x forward): [{ x, z }]. Returns { front_R: i, … } (hub
// indices) or null unless all four corners are there.
export function cornerHubs(centres) {
  if (centres.length < 4) return null;
  const xs = centres.map(c => c.x), zs = centres.map(c => c.z);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const midX = (minX + maxX) / 2, midZ = (minZ + maxZ) / 2, pick = {};
  centres.forEach((c, i) => {
    const front = c.x > midX, right = c.z > midZ, k = (front ? 'front_' : 'rear_') + (right ? 'R' : 'L');
    const d = (c.x - (front ? maxX : minX)) ** 2 + (c.z - (right ? maxZ : minZ)) ** 2;
    if (!pick[k] || d < pick[k].d) pick[k] = { i, d };
  });
  if (Object.keys(pick).length !== 4) return null;
  return Object.fromEntries(Object.entries(pick).map(([k, p]) => [k, p.i]));
}
