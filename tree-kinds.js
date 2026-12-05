// Trees as the map describes them (natural=tree, tree_row, and the woods and parks they fill): which model draws one
// (broadleaf, conifer, or a bare broadleaf in winter), how tall (`height`, m), how wide its crown is for its kind
// (`genus`, `species`: a plane tree spreads, a fastigiate hornbeam or a cypress stands narrow, cherries and apples stay
// small) and whether it drops its leaves (`leaf_cycle`, or the genus, or the latitude: untagged broadleaves from 35° north and 40° south). Pure, tested.

export const TREE_H = 9.5; // m: the broadleaf and fir models' height at size 1 (roadside-trees.js)
const NARROW = /fastigiata|italica|pyramidal|columnar|stricta|sempervirens/i; // cultivars grown narrow, and the Italian cypress
const NARROW_GENUS = new Set(['Cupressus', 'Juniperus', 'Thuja', 'Chamaecyparis']);
const WIDE = { Platanus: 1.15, Quercus: 1.1, Fagus: 1.1, Aesculus: 1.05, Styphnolobium: 1.1, Sophora: 1.1, Paulownia: 1.1, Celtis: 1.05, Tilia: 0.9, Ginkgo: 0.75, Betula: 0.7, Populus: 0.8 };
const SMALL = new Set(['Prunus', 'Malus', 'Pyrus', 'Sorbus', 'Crataegus', 'Cercis', 'Lagerstroemia', 'Koelreuteria', 'Amelanchier']);
const EVERGREEN = new Set(['Olea', 'Laurus', 'Ilex', 'Citrus', 'Eucalyptus', 'Ceratonia', 'Arbutus', 'Ligustrum', 'Pittosporum', 'Nerium']);
const EVERGREEN_SPECIES = /^(Quercus (ilex|suber)|Magnolia grandiflora)/;
const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : NaN; };

// tags: the tree's (or the wood's) OSM tags; lat: where it grows. → { conifer, size (null: untagged, the caller picks),
// wide (crown width for its height), small (an ornamental's default size is less), deciduous }
export function treeShape(t = {}, lat = 45) {
  const genus = String(t.genus || t.species || '').split(/[ ;]/)[0], species = String(t.species || '');
  const conifer = t.leaf_type === 'needleleaved' || NARROW_GENUS.has(genus);
  const narrow = NARROW_GENUS.has(genus) || NARROW.test(species) || NARROW.test(t.taxon || '');
  const h = num(t.height), size = h > 1 && h < 60 ? Math.min(3, Math.max(0.3, h / TREE_H)) : null;
  const wide = narrow ? (conifer ? 0.4 : 0.45) : WIDE[genus] || 1;
  const deciduous = t.leaf_cycle === 'evergreen' ? false : /deciduous/.test(t.leaf_cycle || '') ? true
    : !conifer && !EVERGREEN.has(genus) && !EVERGREEN_SPECIES.test(species) && (lat >= 35 || lat <= -40); // (untagged: the warm south, LA, Sydney, stays green)
  return { conifer, size, wide, small: SMALL.has(genus), deciduous };
}

// What the deciduous trees look like on this date at this latitude: 'leaf', 'autumn' (turning) or 'bare'. Seasons flip
// south of the equator; the tropics stay in leaf, and winters south of 40° are shorter (no bare March).
export function leafSeason(lat, date = new Date()) {
  if (Math.abs(lat) < 23.5) return 'leaf';
  const m = (date.getMonth() + (lat < 0 ? 6 : 0)) % 12;
  return m === 9 || m === 10 ? 'autumn' : m === 11 || m <= 1 || (m === 2 && Math.abs(lat) >= 40) ? 'bare' : 'leaf';
}

// One planted tree for roadside-trees.js: [x, z, size, model (0 broadleaf, 1 fir, 2 bare broadleaf), crown width
// factor, tint (0 summer, 1 autumn)]. fallback: the size to use when the map gives no height.
export function treeAt(x, z, s, season, fallback) {
  const size = s.size ?? (s.small ? fallback * 0.65 : fallback);
  // tall trees' crowns are narrower than the model's own (about as wide as it is tall at size 1)
  const wide = s.wide * Math.min(1, 0.6 + 0.4 / size);
  const bare = !s.conifer && s.deciduous && season === 'bare';
  return [x, z, size, s.conifer ? 1 : bare ? 2 : 0, wide, !s.conifer && s.deciduous && season === 'autumn' ? 1 : 0];
}
