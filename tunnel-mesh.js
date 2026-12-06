// Road tunnels on screen (road-tunnels.js plans them; world.js lays their road and paint): the cutting's retaining walls
// with a coping over the edge of the cut-away ground, the tube's walls and ceiling with a line of lights along each side,
// a floor slab under it all, and a headwall over each mouth (group `road_tunnels`: meshes `tunnel_walls`, `tunnel_floor`, `tunnel_lights`).
// addTunnels(scene, tunnels, ground): ground(x, z) is the street's height (world.js surfaceHeight).
import * as THREE from 'three';
import { ROOF } from './road-tunnels.js';

const LIP = 0.9, COPE = 1.5; // (m) the parapet over the street, the coping's width (covers the ragged edge of the cut)
function face(B, a, b, c, d) { // a quad, corners [x, y, z] in order round it
  const n = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...d).sub(new THREE.Vector3(...a))).normalize();
  for (const p of [a, b, c, a, c, d]) B.p.push(...p), B.n.push(n.x, n.y, n.z);
}

export function addTunnels(scene, { segs, low }, ground) {
  const W = { p: [], n: [] }, L = { p: [], n: [] }, F = { p: [], n: [] }, at = (p, n, d, y) => [p[0] + n[0] * d, y, p[1] + n[1] * d];
  const depth = q => q.g - q.y;
  for (const s of segs) {
    const len = Math.sqrt(s.l2), n = [-s.dz / len, s.dx / len], A = s.a, Bn = s.b;
    if (s.open && Math.max(depth(A), depth(Bn)) < 0.25) continue; // (level with the street: nothing to hold back yet)
    const f = s.w + 0.4; face(F, at(A.p, n, f, A.y - 0.04), at(Bn.p, n, f, Bn.y - 0.04), at(Bn.p, n, -f, Bn.y - 0.04), at(A.p, n, -f, A.y - 0.04)); // (a floor slab under the road: no gap beside it, as between twin bores)
    for (const k of [f, -f]) face(F, at(A.p, n, k, A.y - 0.04), at(Bn.p, n, k, Bn.y - 0.04), at(Bn.p, n, k, Bn.y - 3), at(A.p, n, k, A.y - 3)); // (and its edges, where a twin bore runs higher)
    for (const k of [1, -1]) {
      if ([0, 0.5, 1].some(t => low(A.p[0] + s.dx * t + n[0] * k * (s.w + 0.05), A.p[1] + s.dz * t + n[1] * k * (s.w + 0.05)))) continue; // (another way's tube or cutting opens off here; a twin bore beside it keeps its wall)
      const kn = [n[0] * k, n[1] * k];
      if (s.open) { // retaining wall up to a parapet, its coping and its outer face down into the ground
        const top = q => ground(q.p[0] + kn[0] * s.w, q.p[1] + kn[1] * s.w) + LIP, ga = top(A), gb = top(Bn);
        face(W, at(A.p, kn, s.w, A.y - 0.1), at(Bn.p, kn, s.w, Bn.y - 0.1), at(Bn.p, kn, s.w, gb), at(A.p, kn, s.w, ga));
        face(W, at(A.p, kn, s.w, ga), at(Bn.p, kn, s.w, gb), at(Bn.p, kn, s.w + COPE, gb), at(A.p, kn, s.w + COPE, ga));
        face(W, at(A.p, kn, s.w + COPE, ga), at(Bn.p, kn, s.w + COPE, gb), at(Bn.p, kn, s.w + COPE, gb - LIP - 0.5), at(A.p, kn, s.w + COPE, ga - LIP - 0.5));
      } else { // the tube's wall, a strip light under the ceiling
        face(W, at(A.p, kn, s.w, A.y - 0.1), at(Bn.p, kn, s.w, Bn.y - 0.1), at(Bn.p, kn, s.w, Bn.y + ROOF), at(A.p, kn, s.w, A.y + ROOF));
        face(L, at(A.p, kn, s.w - 0.05, A.y + ROOF - 0.5), at(Bn.p, kn, s.w - 0.05, Bn.y + ROOF - 0.5), at(Bn.p, kn, s.w - 0.05, Bn.y + ROOF - 0.32), at(A.p, kn, s.w - 0.05, A.y + ROOF - 0.32));
      }
    }
    if (s.open) continue;
    const r = s.w + 0.5; // (the ceiling a little wider, so where two tubes join there's no gap)
    face(W, at(A.p, n, -r, A.y + ROOF), at(Bn.p, n, -r, Bn.y + ROOF), at(Bn.p, n, r, Bn.y + ROOF), at(A.p, n, r, A.y + ROOF));
    for (const q of [A, Bn]) if (q.dead) face(W, at(q.p, n, -s.w, q.y - 0.1), at(q.p, n, s.w, q.y - 0.1), at(q.p, n, s.w, q.y + ROOF), at(q.p, n, -s.w, q.y + ROOF)); // (a dead end's wall)
    for (const [q, out] of [[A, -1], [Bn, 1]]) { // a headwall where the tube opens into a cutting: from the ceiling up to the parapet
      if (!q.nb.some(([o]) => o.open && o !== (q === A ? Bn : A))) continue;
      const top = q.g + LIP, d = [s.dx / len * out, s.dz / len * out];
      face(W, at(q.p, n, -s.w - COPE, q.y + ROOF), at(q.p, n, s.w + COPE, q.y + ROOF), at(q.p, n, s.w + COPE, top), at(q.p, n, -s.w - COPE, top));
      face(W, at(q.p, n, -s.w - COPE, top), at(q.p, n, s.w + COPE, top), [q.p[0] + n[0] * (s.w + COPE) - d[0] * 1.2, top, q.p[1] + n[1] * (s.w + COPE) - d[1] * 1.2], [q.p[0] - n[0] * (s.w + COPE) - d[0] * 1.2, top, q.p[1] - n[1] * (s.w + COPE) - d[1] * 1.2]);
    }
  }
  if (!W.p.length) return null;
  const group = new THREE.Group(); group.name = 'road_tunnels'; scene.add(group);
  const mesh = (B, mat, name, shadow) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3));
    const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = shadow; m.receiveShadow = shadow; group.add(m); return m;
  };
  mesh(W, new THREE.MeshStandardMaterial({ color: '#8f8c85', roughness: 0.92, side: THREE.DoubleSide }), 'tunnel_walls', true);
  mesh(F, new THREE.MeshStandardMaterial({ color: '#3c3d3e', roughness: 0.95, side: THREE.DoubleSide }), 'tunnel_floor', true);
  if (L.p.length) mesh(L, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.55, 1.25), side: THREE.DoubleSide }), 'tunnel_lights', false); // (always lit; under the glow's threshold)
  return group;
}
