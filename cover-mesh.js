// Manhole covers and drain grates (street-covers.js) on screen: flat cast-iron decals just above the road and its
// markings, one instanced mesh each (group `street_covers`), sharing one atlas: the cover on the left, the grate on the right.
import * as THREE from 'three';
import { makeTex } from './world-kit.js';

function ironAtlas() {
  return makeTex(256, 128, (x) => {
    // a round cover: rim, a ring of studs, a raised cross-hatched face
    x.fillStyle = '#4a4743'; x.beginPath(); x.arc(64, 64, 62, 0, 2 * Math.PI); x.fill();
    x.fillStyle = '#77736b'; x.beginPath(); x.arc(64, 64, 55, 0, 2 * Math.PI); x.fill();
    x.save(); x.beginPath(); x.arc(64, 64, 46, 0, 2 * Math.PI); x.clip();
    x.strokeStyle = '#55514b'; x.lineWidth = 3;
    for (let k = -64; k <= 64; k += 9) for (const s of [1, -1]) { x.beginPath(); x.moveTo(64 + k - 60, 64 - s * 60); x.lineTo(64 + k + 60, 64 + s * 60); x.stroke(); }
    x.restore();
    x.strokeStyle = '#5a5650'; x.lineWidth = 4; x.beginPath(); x.arc(64, 64, 49, 0, 2 * Math.PI); x.stroke();
    x.fillStyle = '#8d8880'; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; x.beginPath(); x.arc(64 + 51 * Math.cos(a), 64 + 51 * Math.sin(a), 1.8, 0, 2 * Math.PI); x.fill(); }
    // a drain grate: frame and dark slots
    x.fillStyle = '#6e6a63'; x.fillRect(130, 34, 124, 60);
    x.fillStyle = '#1a1918'; for (let i = 0; i < 9; i++) x.fillRect(138 + i * 13, 41, 7, 46);
    x.strokeStyle = '#4a4741'; x.lineWidth = 3; x.strokeRect(131.5, 35.5, 121, 57);
  });
}

// covers: planCovers' answer; height(x, z): the road surface; y: how far above it (over the markings)
export function addCovers(scene, { manholes, drains }, height, wear, y) {
  const group = new THREE.Group(); group.name = 'street_covers'; scene.add(group);
  if (!manholes.length && !drains.length) return group;
  const mat = wear(new THREE.MeshStandardMaterial({ map: ironAtlas(), alphaTest: 0.5, roughness: 0.6, metalness: 0.15 }), 'road'); // (wet and snowed on like the road, without the paint's wear)
  const quad = (w, d, u0, v0, u1, v1) => { // w along the street, d across, lying flat; uv: its cell of the atlas
    const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    return g;
  };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  for (const [list, geo, name] of [[manholes, quad(0.66, 0.66, 0, 0, 0.5, 1), 'manhole_covers'], [drains, quad(0.9, 0.44, 0.5, 0.25, 1, 0.75), 'drain_grates']]) {
    if (!list.length) continue;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([x, z, a], i) => mesh.setMatrixAt(i, M.compose(P.set(x, height(x, z) + y, z), Q.setFromAxisAngle(up, a), one)));
    mesh.name = name; mesh.receiveShadow = true; mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}
