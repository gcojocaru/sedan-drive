// A synthetic park in the same elements format as downloaded places. No tile or terrain requests.
import { toLatLon } from './area-tiles.js';
import { seeded, cumLen } from './geom.js';
import { terrainGrid } from './terrain.js';

export function trainingPark() {
  const region = {lat:47,lon:0,half:220}, random = seeded(8477);
  const elements = [{ type:'area',id:1,tags:{'ISO3166-1':'MD',admin_level:'2'} }];
  const point = ([x,z]) => toLatLon(region,x,z);
  const way = (tags,pts) => elements.push({ type:'way',id:elements.length+1,tags,geometry:pts.map(point) });
  const node = (tags,p) => elements.push({ type:'node',id:elements.length+1,tags,...point(p) });
  const rectangle = (x,z,w,h) => [[x,z],[x+w,z],[x+w,z+h],[x,z+h],[x,z]];
  const oval = (rx,rz) => {
    const pts = Array.from({length:96},(_,i)=>[rx*Math.sin(i*Math.PI/48),rz*Math.cos(i*Math.PI/48)]);
    return [...pts,pts[0]];
  };
  const ring = oval(78,46), k = 400/cumLen(ring).at(-1);
  way({leisure:'park'},rectangle(-108,-79,216,158));
  way({natural:'water'},oval(58,30));
  way({highway:'footway',width:'5',surface:'paving_stones'},ring.map(([x,z])=>[x*k,z*k]));
  for (let i=0; i<64; i++) {
    const t = i*Math.PI/32, a = Math.sin(t), b = Math.cos(t);
    node({natural:'tree',leaf_cycle:'evergreen',leaf_type:i%4===0?'needleleaved':'broadleaved'},[(78*k+6+random()*4)*a,(46*k+6+random()*4)*b]);
    if (i%3 === 2) node({natural:'tree',genus:i%2?'Thuja':'Ilex'},[(78*k-10)*a,(46*k-9)*b]);
    if (i%4 === 1) node({amenity:'bench'},[(78*k-4.5)*a,(46*k-4.5)*b]);
  }
  for (const side of [-1,1]) {
    way({highway:'secondary',name:'Park Avenue',lanes:'2'},[[-200,side*90],[200,side*90]]);
    for (let i=-3; i<=3; i++) {
      way({building:'apartments','building:levels':String(4+Math.floor(random()*6))},rectangle(i*49-21,side*118-8,42,16));
      way({building:'residential','building:levels':'4'},rectangle(side*142-8,i*34-14,16,28));
    }
  }
  const terrain = terrainGrid(Array.from({length:17*17},(_,i) => {
    const x = (i%17-8)*32, z = (Math.floor(i/17)-8)*32;
    return 0.022*x + 0.017*z + 2*Math.sin(x/48);
  }),256);
  return { region, data:{ elements }, terrain, pin:{x:0,z:46*k}, name:'Lakeside Park' };
}
