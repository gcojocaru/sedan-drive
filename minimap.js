import { STOP_RADIUS } from './delivery.js';
import { minimapLabels } from './minimap-labels.js';

// The world is in metres, with east along +x and south along +z.
const SPAN = 240;
const WATER = '#35637a';
const LAND = { park: '#345747', forest: '#2b4e40', scrub: '#395547', pitch: '#40664f', parking: '#474e53' };

export function minimapView(x, z, heading, half) {
  return { left: half + x - SPAN / 2, top: half + z - SPAN / 2, span: SPAN, rotation: heading - Math.PI / 2 };
}

// Where world point (x, z) falls on a minimap `size` units across showing `view`.
export function minimapPoint(x, z, view, half, size) {
  const mid = size / 2, px = (half + x - view.left) * size / view.span - mid, py = (half + z - view.top) * size / view.span - mid;
  const c = Math.cos(view.rotation), s = Math.sin(view.rotation);
  return [mid + px * c - py * s, mid + px * s + py * c];
}

function trace(ctx, points) {
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
}

function fillArea(ctx, area, color) {
  ctx.beginPath();
  trace(ctx, area.outer);
  ctx.closePath();
  for (const ring of area.holes) {
    trace(ctx, ring);
    ctx.closePath();
  }
  ctx.fillStyle = color;
  ctx.fill('evenodd');
}

function strokeWay(ctx, way, color, minWidth) {
  ctx.beginPath();
  trace(ctx, way.g);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(minWidth, way.hw * 2);
  ctx.stroke();
}

function drawWorld(canvas, half, { polys, seas, rivers, buildings, paths, roads }) {
  // One pixel per metre. The canvas clips geometry that extends outside the playable area.
  canvas.width = canvas.height = 2 * half;
  const ctx = canvas.getContext('2d');
  ctx.translate(half, half);
  ctx.fillStyle = '#253237';
  ctx.fillRect(-half, -half, canvas.width, canvas.height);
  for (const p of polys) if (LAND[p.kind]) fillArea(ctx, p, LAND[p.kind]);
  for (const p of polys) if (p.kind === 'water') fillArea(ctx, p, WATER);
  for (const p of seas) fillArea(ctx, p, WATER);
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const r of rivers) strokeWay(ctx, r, WATER, 2);
  for (const b of buildings) fillArea(ctx, b, '#506067');
  for (const p of paths) strokeWay(ctx, p, '#75817c', 2);
  for (const r of roads) strokeWay(ctx, r, r.type === 'service' ? '#8d9b9b' : '#b9c6c3', 4);
  ctx.strokeStyle = '#a99b82';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 5]);
  ctx.strokeRect(-half + 1, -half + 1, canvas.width - 2, canvas.height - 2);
}

export function createMinimap(canvas, base, half, geometry) {
  drawWorld(base, half, geometry);
  const labels = minimapLabels(geometry, half);
  const ctx = canvas.getContext('2d');
  const size = 180; // drawing units, independent of the display's CSS size
  ctx.setTransform(canvas.width / size, 0, 0, canvas.height / size, 0, 0); // (set, not scale: a new region makes a new minimap on the same canvas, and scales would pile up)
  let lastX, lastZ, lastHeading, lastTarget, lastRoute;
  // target: the delivery stop ({ x, z }) or null; others: other cars ({ x, z, human? }), drawn as dots (amber for other players); route: the way to the
  // stop ([[x, z], …], delivery-hud.js), drawn as a line
  return (x, z, heading, target = null, others = [], route = null) => {
    if (x === lastX && z === lastZ && heading === lastHeading && target === lastTarget && route === lastRoute && !others.length) return;
    lastX = x; lastZ = z; lastHeading = heading; lastTarget = target; lastRoute = route;
    const { left, top, span, rotation } = minimapView(x, z, heading, half);
    ctx.fillStyle = '#151d21';
    ctx.fillRect(0, 0, size, size);
    const cover = span * Math.SQRT2, coverSize = size * Math.SQRT2;
    ctx.save(); ctx.translate(size / 2, size / 2); ctx.rotate(rotation);
    ctx.drawImage(base, half + x - cover / 2, half + z - cover / 2, cover, cover, -coverSize / 2, -coverSize / 2, coverSize, coverSize);
    ctx.restore();
    if (route?.length > 1) { // the way to the stop: a teal line on a dark edge
      ctx.beginPath(); trace(ctx, route.map(([px, pz]) => minimapPoint(px, pz, { left, top, span, rotation }, half, size)));
      ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = '#102d2c'; ctx.lineWidth = 6; ctx.stroke(); ctx.strokeStyle = '#68e6d3'; ctx.lineWidth = 3.5; ctx.stroke();
    }
    ctx.fillStyle = '#dfe7e4';
    ctx.strokeStyle = '#172026';
    ctx.lineWidth = 1;
    for (const c of others) {
      const [px, py] = minimapPoint(c.x, c.z, { left, top, span, rotation }, half, size);
      if (px < -3 || py < -3 || px > size + 3 || py > size + 3) continue;
      ctx.fillStyle = c.human ? '#ffc857' : '#dfe7e4'; // (another player: amber)
      ctx.beginPath(); ctx.arc(px, py, c.human ? 3.2 : 2.4, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    }

    let goal;
    if (target) {
      const [tx,ty]=minimapPoint(target.x,target.z,{left,top,span,rotation},half,size), dx=tx-size/2, dz=ty-size/2;
      const scale=Math.min(1,(size/2-13)/(Math.max(Math.abs(dx),Math.abs(dz)) || 1));
      const metres=Math.hypot(target.x-x,target.z-z), angle=Math.atan2(dz,dx);
      // Keep the direction arrow clear of the car as the driver pulls up. At the stop, circle the car.
      const radius=metres*size/span, nearby=metres<=STOP_RADIUS;
      const distance=nearby ? 0 : Math.max(20,radius*scale);
      goal={x:size/2+Math.cos(angle)*distance,y:size/2+Math.sin(angle)*distance,angle,outside:scale<1,nearby};
    }
    labels(ctx,x,z,size,span,goal,rotation);

    const bar = 50 * size / span;
    ctx.fillStyle = '#172126';
    ctx.fillRect(6, size - 19, bar + 36, 15);
    ctx.fillStyle = '#e6edeb';
    ctx.fillRect(10, size - 10, bar, 2);
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('50 m', 15 + bar, size - 8);

    const compass = size / 2 - 11, nx = size / 2 + Math.sin(rotation) * compass, ny = size / 2 - Math.cos(rotation) * compass;
    ctx.beginPath(); ctx.arc(nx, ny, 9, 0, 2 * Math.PI); ctx.fillStyle = '#172126'; ctx.fill();
    ctx.fillStyle = '#f2f5f3'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('N', nx, ny + 0.5);

    if (goal) {
      ctx.save();
      ctx.translate(goal.x,goal.y);
      ctx.rotate(goal.angle);
      ctx.beginPath();
      if (goal.outside) {
        ctx.moveTo(8,0); ctx.lineTo(-5,-6); ctx.lineTo(-5,6); ctx.closePath();
      } else ctx.arc(0,0,goal.nearby?15:7,0,Math.PI*2);
      ctx.fillStyle = '#68e6d3';
      if (!goal.nearby) ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = goal.nearby ? '#68e6d3' : '#102d2c'; ctx.stroke();
      if (!goal.outside && !goal.nearby) {
        ctx.beginPath(); ctx.moveTo(-2,-3); ctx.lineTo(2,0); ctx.lineTo(-2,3); ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 5); ctx.lineTo(-7, 8); ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#172026';
    ctx.stroke();
    ctx.fillStyle = '#ffbd66';
    ctx.fill();
    ctx.restore();
  };
}
