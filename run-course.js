// Pick a circuit near the chosen map pin from the same walkways used by pedestrians.
// If the network is open, return along a connected stretch instead of drawing a shortcut.
import { cumLen, pointAt, trimLine, densify } from './geom.js';
import { nearestOn } from './traffic.js';

function other(e,n) { return e.a === n ? e.b : e.a; }
function append(points, edge, from) {
  const path = from === edge.a ? edge.pts : edge.pts.slice().reverse();
  for (const p of path) {
    const last = points.at(-1);
    if (!last || Math.hypot(p[0]-last[0], p[1]-last[1]) > 0.001) points.push(p);
  }
}

// A bounded shortest path back to the start, omitting the first edge. Penalise road crossings.
function returnPath(first, allowed) {
  const queue = [{ node:first.b, cost:0 }], best = new Map([[first.b,0]]), via = new Map();
  while (queue.length) {
    let k = 0;
    for (let i=1; i<queue.length; i++) if (queue[i].cost < queue[k].cost) k = i;
    const { node, cost } = queue.splice(k,1)[0];
    if (cost !== best.get(node)) continue;
    if (node === first.a) {
      const path = [];
      for (let n = node; n !== first.b;) {
        const edge = via.get(n);
        path.push(edge); n = other(edge,n);
      }
      return path.reverse();
    }
    for (const edge of node.edges) {
      if (edge === first || !allowed.has(edge)) continue;
      const n = other(edge,node), d = cost + edge.len + (edge.cross ? 65 : 0);
      if (d > 1800 || best.get(n) <= d) continue;
      best.set(n,d); via.set(n,edge); queue.push({node:n,cost:d});
    }
  }
  return null;
}

function course(pts, loop) {
  const cum = cumLen(pts), length = cum.at(-1);
  // Include the shape, start and direction so a regenerated course gets its own record.
  let hash = 2166136261;
  for (const p of pts) for (const n of p) hash = Math.imul(hash ^ Math.round(n*10),16777619);
  return { pts,cum,length,loop,id:(hash>>>0).toString(36) };
}

export function runningCourse(walks, pin, half, clear = () => true) {
  const allowed = new Set(), starts = [];
  for (const e of walks.edges) {
    if (e.dead || e.len < 0.01 || e.pts.some(([x,z]) => Math.max(Math.abs(x),Math.abs(z)) > half-4)) continue;
    if (!densify(e.pts,2).every(([x,z]) => clear(x,z))) continue;
    allowed.add(e);
    if (!e.cross && e.len >= 8) starts.push({edge:e, ...nearestOn(e,pin.x,pin.z)});
  }
  starts.sort((a,b) => a.d-b.d);
  let choice, score = Infinity, backup, fallback = Infinity;
  for (const {edge,d,along} of starts.slice(0,48)) {
    const back = returnPath(edge,allowed);
    if (back) {
      const route = [edge,...back], length = route.reduce((s,e)=>s+e.len,0);
      const cost = d + 0.18*Math.abs(length-400) + 50*route.filter(e=>e.cross).length;
      if (length >= 120 && cost < score) {
        const pts = [];
        let n = edge.a;
        for (const e of route) { append(pts,e,n); n = other(e,n); }
        const start = Math.max(3, Math.min(edge.len-3,along));
        choice = course([...trimLine(pts,start,0),...trimLine(pts,0,length-start).slice(1)], true);
        score = cost;
      }
    }
    // Extend an open path in both directions, preferring the straightest continuation.
    const seen = new Set([edge.a,edge.b]);
    function extend(at,prev) {
      const points = [[at.x,at.z]];
      for (let distance=0; distance<400;) {
        const dx = at.x-prev.x, dz = at.z-prev.z;
        let pick, high = -Infinity;
        for (const e of at.edges) {
          const n = other(e,at);
          if (!allowed.has(e) || seen.has(n) || e.cross) continue;
          const rank = ((n.x-at.x)*dx+(n.z-at.z)*dz)/e.len;
          if (rank > high) { high = rank; pick = e; }
        }
        if (!pick) break;
        append(points,pick,at);
        distance += pick.len; prev = at; at = other(pick,at); seen.add(at);
      }
      return points;
    }
    const open = extend(edge.a,edge.b).reverse();
    append(open,edge,edge.a);
    open.push(...extend(edge.b,edge.a).slice(1));
    const span = cumLen(open).at(-1), rank = d - Math.min(250,span);
    if (span >= 35 && rank < fallback) {
      backup = course([...open,...open.slice(0,-1).reverse()],false); fallback = rank;
    }
  }
  return choice ?? backup ?? null;
}

export function coursePoint(route, distance) {
  const { pts, cum, length } = route;
  const s = ((distance % length) + length) % length;
  return pointAt(pts,cum,s);
}

export function coursePose(route, distance, height) {
  const [x,z,tx,tz] = coursePoint(route,distance);
  const [ax,az] = coursePoint(route,distance-1), [bx,bz] = coursePoint(route,distance+1);
  const len = Math.hypot(bx-ax,bz-az);
  const [px,pz] = coursePoint(route,distance-3), [qx,qz] = coursePoint(route,distance+3);
  return { x,z,y:height(x,z),dx:len<0.05?tx:(bx-ax)/len,dz:len<0.05?tz:(bz-az)/len,
    grade:Math.max(-0.25,Math.min(0.25,(height(qx,qz)-height(px,pz))/6)) };
}
