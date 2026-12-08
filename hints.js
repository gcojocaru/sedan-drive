// Just-in-time hints on the real-map page, only after something goes wrong: each one is shown once (the page keeps the
// ids shown, sedan-map-hints-v1), when the moment for it comes, at most one every `gap` seconds. Pure.
// state: { t: seconds driven, dark, headlights, stuck (seconds held on the gas without moving), offRoad (seconds off
// any road), job (a delivery running), jobs (deliveries made), idle (seconds with no job), cash, cheapest (the cheapest
// thing the garage sells next, or Infinity), garageSeen, touch }
export const HINTS = [
  { id: 'reset', when: s => s.stuck >= 4 || s.offRoad >= 8, key: 'Stuck? R puts you back on the road', touch: 'Stuck? ••• → Reset puts you back on the road' }
];
// The hint to show now, or null: the first whose moment has come that wasn't shown, if `since` (seconds since the
// last hint) is at least `gap`. → { id, text }
export function nextHint(state, shown, since, gap = 30) {
  if (since < gap) return null;
  const h = HINTS.find(h => !shown.includes(h.id) && h.when(state));
  return h ? { id: h.id, text: state.touch ? h.touch : h.key } : null;
}
// A stored list of shown ids made safe
export const readShown = v => Array.isArray(v) ? v.filter(id => HINTS.some(h => h.id === id)) : [];
