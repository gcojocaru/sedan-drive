// The course and runner live in the same region, terrain, lighting and traffic simulation as a real-map drive.
import * as THREE from 'three';
import { loadArea } from './map-data.js';
import { regionAround, toLocal } from './area-tiles.js';
import { loadTerrain } from './terrain.js';
import { buildRegion, stepStreet } from './region-build.js';
import { detectSoftwareGl, startRenderLoop } from './world-kit.js';
import { createSky } from './sky.js';
import { cloudReady } from './cloud-layer.js';
import { postFx, reversedDepthOk } from './post-fx.js';
import { QUALITY, pickQuality, pixelRatio } from './quality.js';
import { stored } from './storage.js';
import { trainingPark } from './run-park.js';
import { runningCourse, coursePose, coursePoint } from './run-course.js';
import { runnerModel } from './runner-model.js';

async function locationData(hash, say) {
  if (!hash) return trainingPark();
  const match = /^#(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:\|(.*))?$/.exec(hash);
  if (!match || Math.abs(+match[1]) > 85 || Math.abs(+match[2]) > 180) throw Error('Choose a valid map point.');
  const lat = +match[1], lon = +match[2], region = regionAround(lat,lon);
  const name = decodeURIComponent(match[3] || '') || lat.toFixed(4)+', '+lon.toFixed(4);
  const [{data,fallback}, terrain] = await Promise.all([loadArea(region,say),
    loadTerrain(region.lat,region.lon,undefined,undefined,region.half+140)]);
  if (!data) throw Error('Map unavailable. Try a different spot or run in the training park.');
  return { name, region, data, terrain, fallback, pin:toLocal(region,lat,lon) };
}

// Small ground chevrons stay fixed to course distances as they advance through the visible pool.
function guides(scene,route,height) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.27,-0.05);
  for (const [x,y] of [[0,0.16],[0.27,-0.05],[0.27,-0.17],[0,0.04],[-0.27,-0.17]]) shape.lineTo(x,y);
  const marks = new THREE.InstancedMesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({color:0xceff42,side:THREE.DoubleSide}),12);
  marks.frustumCulled = false; scene.add(marks);
  const flag = new THREE.Group(); scene.add(flag);
  const tile = new THREE.BoxGeometry(0.2,0.01,0.2);
  const colours = [0x142227,0xf5f7ef].map(color=>new THREE.MeshBasicMaterial({color}));
  for (let i=0; i<10; i++) for (let j=0; j<2; j++) {
    const mesh = new THREE.Mesh(tile,colours[(i+j)%2]);
    mesh.position.set((i-4.5)*0.2,0,j*0.2-0.1); flag.add(mesh);
  }
  const arrow = new THREE.Object3D();
  function place(obj,d) {
    const p = coursePose(route,d,height);
    obj.position.set(p.x,p.y+0.081,p.z);
    obj.rotation.set(Math.atan(p.grade),Math.atan2(-p.dx,-p.dz),0,'YXZ');
    obj.updateMatrix();
  }
  return (distance,goal) => {
    const first = Math.ceil((distance+0.6)/5)*5;
    marks.count = 0;
    for (let i=first; i<goal-1 && i<first+Math.min(60,route.length); i+=5) {
      place(arrow,i); marks.setMatrixAt(marks.count++,arrow.matrix);
    }
    marks.instanceMatrix.needsUpdate = true;
    flag.visible = goal-distance < Math.min(route.length,65);
    if (flag.visible) place(flag,goal);
  };
}

export async function runScene(hash, say) {
  const [{ region, data, terrain, pin, name, fallback }] = await Promise.all([locationData(hash,say),cloudReady]);
  const software = detectSoftwareGl(), pref = stored('sedan-quality-v1');
  const Q = QUALITY[software ? 0 : pickQuality(pref,{coarse:matchMedia('(pointer:coarse)').matches,
    cores:navigator.hardwareConcurrency,memory:navigator.deviceMemory})];
  const reversed = !software && reversedDepthOk(Q);
  const renderer = new THREE.WebGLRenderer({antialias:!software && !Q.post && Q.msaa,
    reversedDepthBuffer:reversed,logarithmicDepthBuffer:!reversed});
  renderer.shadowMap.enabled = !software;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(52,1,0.06,4000);
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), look = new THREE.Vector3();
  let fx;
  function fit() {
    renderer.setPixelRatio(pixelRatio(Q,devicePixelRatio,innerWidth,innerHeight));
    renderer.setSize(innerWidth,innerHeight); fx?.setSize();
    // Frame the whole stride in the space between the top stats and the effort controls.
    const offset = innerHeight < 500 ? 0.095 : innerHeight < 710 ? 0.09 : 0.06;
    camera.setViewOffset(innerWidth,innerHeight,0,innerHeight*offset,innerWidth,innerHeight);
  }
  fit(); addEventListener('resize',fit);
  fx = postFx(renderer,scene,camera,Q);
  const summer = new Date(2026,region.lat < 0 ? 0 : 5,15);
  const sky = createSky(renderer,scene,region.lat,{...Q,post:!!fx},summer,terrain.height);
  const light = sky.set(15.5,false,{kind:'clear'},0);
  fx?.look(light.post);
  const world = new THREE.Group(); scene.add(world);
  const map = await buildRegion(world,data,region,terrain,{Q,say,frustum});
  map.setGround(0,0,0.5); map.setLamps(false);
  const route = runningCourse(map.walks,pin,region.half,(x,z) =>
    !map.inBuilding(x,z,1) && !map.areaAt(x,z,['water']));
  if (!route) throw Error('No connected running paths here. Choose a park or a busier street.');
  const height = map.driveHeight, runner = runnerModel(), arrows = guides(scene,route,height);
  scene.add(runner.root);
  const start = coursePose(route,0,height);
  for (const system of [map.people,map.riders,map.traffic]) system.setLevel(1,start.x,start.z);
  let yaw, elapsed = 0, trains = [];
  function draw(run,dt,overhead) {
    const p = coursePose(route,run.distance,height);
    const heading = Math.atan2(-p.dx,-p.dz);
    const me = {x:p.x,z:p.z,h:Math.atan2(-p.dz,p.dx),v:run.speed};
    if (dt > 0) {
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      trains = stepStreet(map,Math.min(0.1,dt),elapsed+=Math.min(0.1,dt),me,map.traffic.cars);
    }
    runner.root.position.set(p.x,p.y+0.065,p.z);
    runner.root.rotation.y = heading;
    runner.pose(run.stride,run.speed);
    arrows(run.distance,run.goal);
    if (overhead) {
      camera.position.set(p.x,p.y+13,p.z+0.01); camera.lookAt(p.x,p.y,p.z);
    } else {
      const [x,z] = coursePoint(route,run.distance+3);
      const desired = Math.atan2(p.x-x,p.z-z);
      if (!run.distance || yaw === undefined) yaw = heading;
      const delta = desired-yaw;
      yaw += Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-5*dt));
      const dx = Math.sin(yaw), dz = Math.cos(yaw);
      let back = innerHeight<500 ? 6.6 : innerHeight<710 ? 5.25 : 4.75;
      for (let d=0.9; d<=back; d+=0.2) {
        const a = p.x+dx*d, b = p.z+dz*d;
        if (map.inBuilding(a,b,1.8) || map.props.near(a,b,1.6,0.2)) { back = d-0.25; break; }
      }
      camera.position.set(p.x+dx*back,p.y+2.06-p.grade*back,p.z+dz*back);
      camera.lookAt(p.x-dx*1.1,p.y+0.75+p.grade,p.z-dz*1.1);
    }
    map.updateTrees(p.x,p.z); map.flow(dt);
    map.trafficView.sync(map.traffic.cars,false,camera.position); map.lightsView.sync(false);
    map.railView(trains,false); map.busView(map.buses.buses,false);
    map.figures.sync(map.people.people); map.riderFigures(map.riders.riders);
    sky.placeShadow(p.x,p.z);
    sky.update(dt,camera.position,camera.getWorldDirection(look));
    if (fx) fx.render(); else renderer.render(scene,camera);
  }
  return { route, name, draw, terrain:terrain.active, fallback,
    grade:d=>coursePose(route,d,height).grade,
    loop:tick=>startRenderLoop(renderer,tick,software) };
}
