// Owning squares of the map (area-tiles.js) with delivery money, on the real-map page. The squares round a place you
// pick are yours for free; driving on past them means buying the squares ahead at the edge. Ownership is worldwide:
// a square bought stays yours whichever place you start from. player-progress.js saves the resulting state with the wallet.
// state: { squares: ['x/y', …], bought } (bought: how many were paid for; free ones don't raise prices);
// wallet: garage.js readWallet ({ cash, earned, jobs })
export const PRICE0 = 60, RISE = 1.15; // the first square bought, and how much dearer each one bought makes the next

const name = t => t.x + '/' + t.y;
// stored data → a safe state: well-formed squares, each once
export function readSquares(stored) {
  const list = [...new Set(Array.isArray(stored?.squares) ? stored.squares.filter(s => typeof s === 'string' && /^\d{1,5}\/\d{1,5}$/.test(s)) : [])];
  const n = stored?.bought;
  return { squares: list, bought: Number.isInteger(n) && n > 0 ? Math.min(n, list.length) : 0 };
}
// which of these squares aren't owned yet
export const missing = (state, tiles) => tiles.filter(t => !state.squares.includes(name(t)));
// what the next n squares cost, each 15% dearer than the one before (by how many were bought by then)
export const pricesOf = (state, n) => Array.from({ length: n }, (_, i) => Math.round(PRICE0 * RISE ** (state.bought + i))); // each, in turn
export const priceOf = (state, n) => pricesOf(state, n).reduce((a, b) => a + b, 0);
// squares that come free (the 2×2 round a place you pick)
export const grant = (state, tiles) => ({ squares: [...new Set([...state.squares, ...tiles.map(name)])], bought: state.bought });
// Buys the squares of `tiles` not owned yet → { state, wallet, cost }, or null when the cash doesn't reach
export function buySquares(state, wallet, tiles) {
  const need = missing(state, tiles), cost = priceOf(state, need.length);
  if (wallet.cash < cost) return null;
  return { state: { ...grant(state, need), bought: state.bought + need.length }, wallet: { ...wallet, cash: wallet.cash - cost }, cost };
}

const parse = s => { const [x, y] = s.split('/').map(Number); return { x, y }; };
// The squares for sale: those touching an owned square along a side, not owned themselves (west, east, north, south)
export function forSale(state) {
  const owned = new Set(state.squares), out = new Map();
  for (const s of state.squares) { const { x, y } = parse(s);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const k = (x + dx) + '/' + (y + dy); if (!owned.has(k) && x + dx >= 0 && y + dy >= 0) out.set(k, { x: x + dx, y: y + dy }); } }
  return [...out.values()];
}
// A 2×2 block you own whole that holds `tile`, as its middle corner { X, Y } (area-tiles.js regionAround's corner: the
// squares X−1…X, Y−1…Y), or null: where you can drive to (fast travel lands in a region, which is 2×2 squares)
export function ownedBlock(state, tile) {
  const owned = new Set(state.squares);
  for (const [X, Y] of [[tile.x, tile.y], [tile.x + 1, tile.y], [tile.x, tile.y + 1], [tile.x + 1, tile.y + 1]])
    if ([[X - 1, Y - 1], [X, Y - 1], [X - 1, Y], [X, Y]].every(([x, y]) => owned.has(x + '/' + y))) return { X, Y };
  return null;
}
