// Static curbside signs. Repeated names share one atlas tile, including both sides of a plate.
import * as THREE from 'three';
import { makeTex } from './world-kit.js';
import { SIGN_H } from './road-signs.js';

const CELL_W = 384, CELL_H = 104, COLUMNS = 5, PAGE_SIZE = COLUMNS * 18;
const PX_PER_METRE = 100, CENTRE_Y = 2.62;
const signFont = px => `bold ${px}px Roboto, Arial, sans-serif`;

function splitLabel(ctx, label) {
  const words = label.split(/\s+/u);
  if (words.length > 1) {
    let best = Infinity, lines;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
      const width = Math.max(ctx.measureText(a).width, ctx.measureText(b).width);
      if (width < best) { best = width; lines = [a, b]; }
    }
    return lines;
  }
  // Keep emoji, combining marks and other grapheme clusters together on unspaced names.
  const chars = typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(label), s => s.segment)
    : Array.from(label);
  const mid = Math.ceil(chars.length / 2);
  return [chars.slice(0, mid).join(''), chars.slice(mid).join('')];
}

function paintTile(ctx, { kind, label }, left, top) {
  const street = kind === 'street', margin = 35, maxWidth = 360;
  ctx.font = signFont(street ? 43 : 46);
  ctx.direction = /[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(label.match(/\p{L}/u)?.[0] || '') ? 'rtl' : 'ltr';
  const full = ctx.measureText(label).width;
  const width = Math.round(THREE.MathUtils.clamp(full + margin, street ? 260 : 300, maxWidth));
  const lines = full > (width - margin) * 1.35 ? splitLabel(ctx, label) : [label];
  const two = lines.length > 1, height = street ? (two ? 70 : 62) : (two ? 90 : 77);
  const x = left + (CELL_W - width) / 2, y = top + (CELL_H - height) / 2;
  ctx.fillStyle = street ? '#145c58' : '#804627';
  ctx.fillRect(left, top, CELL_W, CELL_H); // Solid gutter for linear filtering and mipmaps.
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 4, width - 8, height - 8, 5);
  ctx.strokeStyle = street ? '#d8eee5' : '#f3dfb9'; ctx.lineWidth = 2;
  ctx.stroke();
  for (const bx of [x + 10, x + width - 10]) {
    ctx.beginPath(); ctx.arc(bx, y + height / 2, 1.7, 0, Math.PI * 2);
    ctx.fillStyle = '#bbc2ba'; ctx.fill();
  }
  const lineHeight = two ? (street ? 26 : 34) : 0;
  if (two) ctx.font = signFont(street ? 28 : 36);
  ctx.fillStyle = '#fffdf1'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((line, i) => ctx.fillText(line, x + width / 2, y + height / 2 + (i - (lines.length - 1) / 2) * lineHeight, width - margin));
  return {
    width: width / PX_PER_METRE, height: height / PX_PER_METRE,
    u0: x / ctx.canvas.width, u1: (x + width) / ctx.canvas.width,
    v0: 1 - (y + height) / ctx.canvas.height, v1: 1 - y / ctx.canvas.height,
  };
}

function addPlate({ positions, uvs, indices }, { x, z, dx, dz }, tile, ground) {
  const w = tile.width / 2, h = tile.height / 2, cut = 0.045, depth = 0.026;
  const corners = [[-w + cut, -h], [w - cut, -h], [w, -h + cut], [w, h - cut],
    [w - cut, h], [-w + cut, h], [-w, h - cut], [-w, -h + cut]];
  function vertex([a, b], offset, u, v) {
    positions.push(x + a * dx - offset * dz, ground + CENTRE_Y + b, z + a * dz + offset * dx);
    uvs.push(u, v);
  }
  for (const side of [1, -1]) {
    const start = positions.length / 3;
    for (const p of corners) {
      const u = THREE.MathUtils.lerp(tile.u0, tile.u1, 0.5 + side * p[0] / tile.width);
      const v = THREE.MathUtils.lerp(tile.v0, tile.v1, 0.5 + p[1] / tile.height);
      vertex(p, side * depth, u, v);
    }
    for (let i = 1; i < corners.length - 1; i++) {
      if (side === 1) indices.push(start, start + i, start + i + 1);
      else indices.push(start, start + i + 1, start + i);
    }
  }
  // Close the thin enamelled edges. The corner texel holds the enamel colour.
  for (let i = 0; i < corners.length; i++) {
    const start = positions.length / 3, a = corners[i], b = corners[(i + 1) % corners.length];
    vertex(a, -depth, tile.u0, tile.v0); vertex(b, -depth, tile.u0, tile.v0);
    vertex(b, depth, tile.u0, tile.v0); vertex(a, depth, tile.u0, tile.v0);
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
}

export function addSignMeshes(scene, signs, height = () => 0) {
  if (!signs.length) return;
  const group = new THREE.Group(); group.name = 'map_signs';
  const metal = new THREE.MeshStandardMaterial({ color: 0x899997, roughness: 0.55, metalness: 0.55 });
  const pole = new THREE.CylinderGeometry(0.043, 0.052, 1, 8).translate(0, 0.5, 0);
  const posts = new THREE.InstancedMesh(pole, metal, signs.length);
  posts.name = 'map_sign_posts'; posts.castShadow = true; posts.receiveShadow = true;
  group.add(posts);

  const byLabel = new Map();
  for (const sign of signs) {
    const key = sign.kind + '/' + sign.label;
    if (!byLabel.has(key)) byLabel.set(key, []);
    byLabel.get(key).push(sign);
  }
  const entries = Array.from(byLabel.values()), matrix = new THREE.Matrix4();
  let postIndex = 0;
  for (let start = 0; start < entries.length; start += PAGE_SIZE) {
    const page = entries.slice(start, start + PAGE_SIZE), columns = Math.min(page.length, COLUMNS);
    const buffers = { positions: [], uvs: [], indices: [] };
    const atlas = makeTex(columns * CELL_W, Math.ceil(page.length / columns) * CELL_H, ctx => {
      page.forEach((copies, i) => {
        const tile = paintTile(ctx, copies[0], (i % columns) * CELL_W, Math.floor(i / columns) * CELL_H);
        for (const sign of copies) {
          const ground = height(sign.x, sign.z);
          addPlate(buffers, sign, tile, ground);
          matrix.makeScale(1, CENTRE_Y - tile.height / 2 + 0.012, 1).setPosition(sign.x, ground, sign.z);
          posts.setMatrixAt(postIndex++, matrix);
        }
      });
    });
    atlas.wrapS = atlas.wrapT = THREE.ClampToEdgeWrapping;
    const enamel = new THREE.MeshStandardMaterial({ map: atlas, emissiveMap: atlas, emissive: 0xffffff, emissiveIntensity: 0.32, roughness: 0.67, metalness: 0.04 });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(buffers.positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(buffers.uvs, 2));
    geo.setIndex(buffers.indices); geo.computeVertexNormals();
    const plates = new THREE.Mesh(geo, enamel);
    plates.name = 'map_sign_plates_' + (start / PAGE_SIZE + 1);
    plates.castShadow = true; plates.receiveShadow = true; group.add(plates);
  }
  scene.add(group);
}

// Traffic signs (road-signs.js placeSigns: { kind, value, x, z, dx, dz }, the face towards (dx, dz)) in the style of
// the region (signStyle: 'eu', 'gb', 'na'): faces drawn in one atlas of square cells, front and a grey back, cut out
// by their alpha; posts instanced. Group `road_signs`, meshes `road_sign_plates` and `road_sign_posts`.
const TC = 128, RED = '#c8102e', BLUE = '#1f5ea8', BACK = '#8f9898';
const PLATE = { stop: [0.75, 0.75], give_way: [0.9, 0.8], no_entry: [0.65, 0.65], one_way: [0.6, 0.6], speed: [0.65, 0.65] };
const NA = { no_entry: [0.75, 0.75], one_way: [0.45, 0.6], speed: [0.6, 0.75] };
const plateSize = (kind, style) => (style === 'na' && NA[kind]) || PLATE[kind];

function outline(ctx, kind, style, x0, y0) { // the plate's shape, in a TC cell at its true proportions
  const [w, h] = plateSize(kind, style), S = Math.max(w, h), pw = (TC - 8) * w / S, ph = (TC - 8) * h / S, cx = x0 + TC / 2, cy = y0 + TC / 2;
  ctx.beginPath();
  if (kind === 'stop') for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4, r = pw / 2 / Math.cos(Math.PI / 8); ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
  else if (kind === 'give_way') { ctx.moveTo(cx - pw / 2, cy - ph / 2); ctx.lineTo(cx + pw / 2, cy - ph / 2); ctx.lineTo(cx, cy + ph / 2); }
  else if ((kind === 'no_entry' || kind === 'speed') && style !== 'na') ctx.arc(cx, cy, pw / 2, 0, Math.PI * 2);
  else ctx.roundRect(cx - pw / 2, cy - ph / 2, pw, ph, 6);
  ctx.closePath();
  return { cx, cy, pw, ph };
}

function face(ctx, { kind, value }, style, x0, y0) {
  const { cx, cy, pw, ph } = outline(ctx, kind, style, x0, y0), text = (t, px, y, colour, max = pw * 0.8) => { ctx.font = `bold ${px}px Roboto, Arial, sans-serif`; ctx.fillStyle = colour; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, cx, y, max); };
  const inset = (fill, k) => { ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k); ctx.translate(-cx, -cy); outline(ctx, kind, style, x0, y0); ctx.fillStyle = fill; ctx.fill(); ctx.restore(); };
  const arrow = (colour, top, bottom, half) => { ctx.fillStyle = colour; ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx + half, top + half * 1.3); ctx.lineTo(cx + half * 0.38, top + half * 1.3); ctx.lineTo(cx + half * 0.38, bottom); ctx.lineTo(cx - half * 0.38, bottom); ctx.lineTo(cx - half * 0.38, top + half * 1.3); ctx.lineTo(cx - half, top + half * 1.3); ctx.closePath(); ctx.fill(); };
  ctx.fillStyle = '#ffffff'; ctx.fill();
  if (kind === 'stop') { inset(RED, 0.9); text('STOP', 34, cy + 1, '#ffffff'); }
  else if (kind === 'give_way') {
    inset(RED, 1); ctx.save(); ctx.translate(cx, cy - ph * 0.12); ctx.scale(0.66, 0.66); ctx.translate(-cx, -cy); outline(ctx, kind, style, x0, y0); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.restore();
    if (style === 'na') text('YIELD', 22, cy - ph * 0.21, RED, pw * 0.5);
    if (style === 'gb') { text('GIVE', 13, cy - ph * 0.27, '#111111', pw * 0.4); text('WAY', 13, cy - ph * 0.15, '#111111', pw * 0.3); }
  } else if (kind === 'no_entry') {
    if (style === 'na') { ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(cx, cy, pw * 0.44, 0, Math.PI * 2); ctx.fill(); text('DO NOT', 15, cy - pw * 0.22, '#ffffff', pw * 0.55); text('ENTER', 15, cy + pw * 0.22, '#ffffff', pw * 0.55); ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - pw * 0.34, cy - pw * 0.065, pw * 0.68, pw * 0.13); }
    else { inset(RED, 0.95); ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - pw * 0.31, cy - pw * 0.08, pw * 0.62, pw * 0.16); }
  } else if (kind === 'one_way') {
    if (style === 'na') { inset('#111111', 0.93); arrow('#ffffff', cy - ph * 0.4, cy + ph * 0.12, pw * 0.3); text('ONE', 15, cy + ph * 0.22, '#ffffff'); text('WAY', 15, cy + ph * 0.36, '#ffffff'); }
    else { inset(BLUE, 0.92); arrow('#ffffff', cy - ph * 0.36, cy + ph * 0.36, pw * 0.26); }
  } else if (kind === 'speed') {
    if (style === 'na') { inset('#111111', 1); inset('#ffffff', 0.92); text('SPEED', 15, cy - ph * 0.33, '#111111'); text('LIMIT', 15, cy - ph * 0.17, '#111111'); text(String(value), 46, cy + ph * 0.17, '#111111'); }
    else { inset(RED, 1); inset('#ffffff', 0.76); text(String(value), value >= 100 ? 36 : 44, cy + 2, '#111111', pw * 0.62); }
  }
}

export function addRoadSigns(scene, signs, height = () => 0, style = 'eu') {
  if (!signs.length) return null;
  const group = new THREE.Group(); group.name = 'road_signs';
  const keys = [...new Set(signs.map(s => s.kind + ':' + (s.value ?? '')))], cols = 8, rows = Math.ceil(keys.length * 2 / cols);
  const cell = new Map(keys.map((k, i) => [k, [i * 2, i * 2 + 1]]));
  const atlas = makeTex(cols * TC, rows * TC, ctx => keys.forEach((k, i) => {
    const [kind, value] = k.split(':'), at = n => [(n % cols) * TC, Math.floor(n / cols) * TC];
    face(ctx, { kind, value: +value }, style, ...at(i * 2));
    outline(ctx, kind, style, ...at(i * 2 + 1)); ctx.fillStyle = BACK; ctx.fill(); ctx.strokeStyle = '#6f7777'; ctx.lineWidth = 3; ctx.stroke();
  }));
  atlas.wrapS = atlas.wrapT = THREE.ClampToEdgeWrapping;
  const P = [], N = [], UV = [], I = [], uvOf = (n, u, v) => [((n % cols) + u) / cols, 1 - (Math.floor(n / cols) + 1 - v) / rows];
  const pole = new THREE.CylinderGeometry(0.035, 0.04, 1, 8).translate(0, 0.5, 0);
  const posts = new THREE.InstancedMesh(pole, new THREE.MeshStandardMaterial({ color: 0x8c9594, roughness: 0.5, metalness: 0.6 }), signs.length);
  posts.name = 'road_sign_posts'; posts.castShadow = true; posts.receiveShadow = true;
  const m = new THREE.Matrix4();
  signs.forEach((s, i) => {
    const [w, h] = plateSize(s.kind, style), S = Math.max(w, h), y = height(s.x, s.z), [front, back] = cell.get(s.kind + ':' + (s.value ?? ''));
    m.makeScale(1, SIGN_H + h / 2 - 0.06, 1).setPosition(s.x, y, s.z); posts.setMatrixAt(i, m);
    for (const [n, k, off] of [[front, 1, 0.055], [back, -1, 0.045]]) { // (the face's right: (dz, -dx) seen from the front)
      const rx = s.dz * k, rz = -s.dx * k, cx = s.x + s.dx * off, cz = s.z + s.dz * off, b = P.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        P.push(cx + rx * (u - 0.5) * S, y + SIGN_H + (v - 0.5) * S, cz + rz * (u - 0.5) * S); N.push(s.dx * k, 0, s.dz * k); UV.push(...uvOf(n, u, v));
      }
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); geo.setIndex(I);
  const plates = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: atlas, emissiveMap: atlas, emissive: 0xffffff, emissiveIntensity: 0.22, alphaTest: 0.5, roughness: 0.5, metalness: 0.05 }));
  plates.name = 'road_sign_plates'; plates.castShadow = true; plates.receiveShadow = true;
  group.add(posts, plates); scene.add(group);
  return group;
}
