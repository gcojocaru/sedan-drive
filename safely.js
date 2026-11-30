// A part of the frame that must never stop the game (what other players send, the sounds made from it): run through
// here, an error in it is reported once and, after `limit` failures, the part is left off until the page reloads.
// safely(report, limit) → run(name, fn): calls fn() and returns its result, or undefined if it threw or is off.
// report(name, error) is told of each part's first failure.
export function safely(report = () => {}, limit = 3) {
  const fails = new Map();
  return function run(name, fn) {
    const n = fails.get(name) || 0; if (n >= limit) return undefined;
    try { return fn(); } catch (e) { fails.set(name, n + 1); if (!n) report(name, e); return undefined; }
  };
}
