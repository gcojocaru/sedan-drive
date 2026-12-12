// Everything built for one region of the real map (drive-map.js), in one group so the next region can replace it
// (crossTo): the world (world.js), the lane graph and its traffic lights, traffic, other players' stand-ins, the walk
// network and its pedestrians, the parking bay's marker, steaming manholes, trams, trains and buses, and cyclists.
import * as THREE from 'three';
import { buildWorld } from './world.js';
import { pointGrid } from './geom.js';
import { laneGraph, createTraffic } from './traffic.js';
import { trafficCars } from './traffic-cars.js';
import { trafficLights } from './traffic-lights.js';
import { walkGraph, createPedestrians } from './pedestrians.js';
import { pedestrianFigures } from './pedestrian-figures.js';
import { restSpots } from './street-furniture.js';
import { parkingMarker } from './parking-marker.js';
import { streetSteam } from './street-steam.js';
import { railLines } from './rail-traffic.js';
import { railCarsView } from './rail-cars.js';
import { busRoutes, busLines, createBuses, BUS } from './buses.js';
import { cycleNet, createCyclists } from './cyclists.js';
import { cyclistFigures } from './cyclist-figures.js';
import { bikeLanes } from './kerb-parking.js';
import { staticShadows } from './far-shadow.js';

export const DRIVERS = 24; // the most other players drawn
const probe = new THREE.Sphere(new THREE.Vector3(), 3);

// world: the region's group; data: loadArea()'s { elements }; region: area-tiles.js regionAround(); terrain: terrain.js's;
// Q: the quality tier (quality.js); say(text): the loading status; corner: russian-hill.js's, or nothing; frustum: the
// camera's, set each frame. → buildWorld()'s map plus the region's systems.
export async function buildRegion(world, data, region, terrain, { Q, say, corner, frustum }) {
  world.name = 'region';
  const map = await buildWorld(data.elements, region.lat, region.lon, world, say, terrain, { ...Q, half: region.half }, corner?.finishCorner);
  staticShadows(world); // what stands still casts the far shadow (far-shadow.js); nothing added after this does
  const { roads, paths, layout, signalPts, stopLines, posts, glowTex, driveHeight, roadAt, crossPts, curbBlock } = map;
  const seen = (x, z) => frustum.intersectsSphere((probe.center.set(x, driveHeight(x, z) + 1, z), probe)); // (on screen: nothing appears or vanishes there)
  const graph = laneGraph(roads, layout.junctions, region.half, signalPts, stopLines);
  const lightsView = trafficLights(world, graph.signals, glowTex, driveHeight);
  const props = pointGrid(posts.concat(graph.signals.map(s => [s.x, s.z, 0.25, 0, 3.6])));
  const traffic = createTraffic(graph, { max: Q.cars, seen });
  const trafficView = trafficCars(world, 100, glowTex, driveHeight), onlineView = trafficCars(world, DRIVERS, glowTex, driveHeight);
  const walks = walkGraph(roads, paths, layout.junctions, { armBack: graph.armBack, roadAt, crossings: crossPts, curbBlock });
  const people = createPedestrians(walks, { max: Q.people, half: region.half, seen, seats: restSpots(map.furniture) });
  const figures = pedestrianFigures(world, Q.people, driveHeight);
  const bayMarker = parkingMarker(world,map.parkingBay,driveHeight);
  const steam = streetSteam(world, map.manholes, driveHeight, Math.ceil(Q.particles / 3)); // manholes steaming in the cold
  const railNet = railLines(map.rails), railView = railCarsView(world, railNet, driveHeight); // trams and trains on the mapped rails
  const busNet = busLines(busRoutes(data.elements, region, region.half), graph), buses = createBuses(busNet, { seen }), busView = railCarsView(world, busNet, driveHeight, { bus: BUS }, 'buses'); // buses on the mapped bus lines
  const most = Math.ceil(Q.people / 8), riders = createCyclists(cycleNet(bikeLanes(roads), paths, roads.find(r => r.lanes)?.lanes.side === -1 ? 'left' : 'right'), { max: most, seen }), riderFigures = cyclistFigures(world, most, driveHeight); // cyclists in the bike lanes
  return { ...map, bayMarker, steam, railNet, railView, buses, busView, riders, riderFigures, world, graph, props, lightsView, traffic, trafficView, onlineView, people, figures };
}
