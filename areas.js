// Owning squares of the map (area-tiles.js) with delivery money, on the real-map page. The squares round a place you
// pick are yours for free; driving on past them means buying the squares ahead at the edge. Ownership is worldwide:
// a square bought stays yours whichever place you start from. Pure: the page stores the state (sedan-map-squares-v1).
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
export function priceOf(state, n) {
  let total = 0; for (let i = 0; i < n; i++) total += Math.round(PRICE0 * RISE ** (state.bought + i));
  return total;
}
// squares that come free (the 2×2 round a place you pick)
export const grant = (state, tiles) => ({ squares: [...new Set([...state.squares, ...tiles.map(name)])], bought: state.bought });
// Buys the squares of `tiles` not owned yet → { state, wallet, cost }, or null when the cash doesn't reach
export function buySquares(state, wallet, tiles) {
  const need = missing(state, tiles), cost = priceOf(state, need.length);
  if (wallet.cash < cost) return null;
  return { state: { ...grant(state, need), bought: state.bought + need.length }, wallet: { ...wallet, cash: wallet.cash - cost }, cost };
}
