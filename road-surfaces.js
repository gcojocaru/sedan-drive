// A mapped carriageway uses the same profile for its mesh, tyre grip and rolling sound.
export const ASPHALT = { layer: 'road', grip: 1, drag: 0.002, rumble: 0, cutoff: 220, squeal: 1, pulse: 0 };
const GRAVEL = { layer: 'gravel', grip: 0.68, drag: 0.018, rumble: 0.72, cutoff: 1450, squeal: 0.12, pulse: 0 };
const COBBLES = { layer: 'cobbles', grip: 0.85, drag: 0.008, rumble: 0.95, cutoff: 440, squeal: 1, pulse: 0.85 };

export function mappedSurface(tag) {
  switch (tag) {
    case 'fine_gravel':
    case 'pebblestone':
    case 'gravel': return GRAVEL;
    case 'sett':
    case 'unhewn_cobblestone':
    case 'cobblestone:flattened':
    case 'cobblestone': return COBBLES;
    default: return ASPHALT;
  }
}
