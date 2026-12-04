// Paint a U-shaped bay and an arrow pointing from the aisle to the back bumper stop.
import * as THREE from 'three';
import { bayPoint, BAY_LENGTH, BAY_WIDTH } from './parking-challenge.js';

export function parkingMarker(scene,bay,height) {
  if (!bay) return null;
  const vertices = [];
  function vertex(a,w) {
    const {x,z} = bayPoint(bay,a,w);
    vertices.push(x,height(x,z)+0.1,z);
  }
  function stripe(a,w,b,v) {
    const length = Math.hypot(b-a,v-w), da = -(v-w)*0.075/length, dw = (b-a)*0.075/length;
    const pieces = Math.ceil(length/0.5);
    for (let i=0;i<pieces;i++) {
      const x=a+(b-a)*i/pieces, y=w+(v-w)*i/pieces, u=x+(b-a)/pieces, z=y+(v-w)/pieces;
      vertex(x+da,y+dw); vertex(x-da,y-dw); vertex(u+da,z+dw);
      vertex(u+da,z+dw); vertex(x-da,y-dw); vertex(u-da,z-dw);
    }
  }
  for (const side of [-BAY_WIDTH,BAY_WIDTH]) stripe(-BAY_LENGTH,side,BAY_LENGTH,side);
  stripe(-BAY_LENGTH,-BAY_WIDTH,-BAY_LENGTH,BAY_WIDTH);
  stripe(2,0,-0.8,0); stripe(-0.8,0,0,0.55); stripe(-0.8,0,0,-0.55);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  const marker = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:0x80f9df,side:THREE.DoubleSide}));
  marker.name='precision_parking_bay'; marker.visible=false; scene.add(marker);
  return marker;
}
