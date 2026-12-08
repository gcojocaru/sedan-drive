// Guided first delivery for new players (real-map page). Pure state machine: the page feeds it what happened and it
// returns the next prompt. It only teaches after the player is in the car; nothing shows until a step is active.
// steps teach: gas, brake, handbrake, following the route, stopping to unload, then opening the garage.
export const TUTORIAL = [
  { id: 'gas', text: 'Hold W or Up to drive. Follow the arrows on the road to the pickup.', touch: 'Hold Gas to drive. Follow the arrows on the road to the pickup.', done: s => s.moved >= 18 || s.speed > 3 },
  { id: 'brake', text: 'Ease off to coast. Press S or Down to brake.', touch: 'Ease off to coast. Press Brake to slow down.', done: s => s.braked },
  { id: 'handbrake', text: 'Press Space for a quick handbrake stop.', touch: 'Use Handbrake for a quick stop.', done: s => s.handbraked || s.phase === 'dropoff' || s.delivered },
  { id: 'route', text: 'Follow the arrows and the marker to the pickup. Stop inside the ring.', touch: 'Follow the arrows and the marker to the pickup. Stop inside the ring.', done: s => s.phase === 'dropoff' || s.delivered },
  { id: 'unload', text: 'Parcel aboard. Follow the route to the drop-off and stop in the ring to unload.', touch: 'Parcel aboard. Follow the route to the drop-off and stop in the ring to unload.', done: s => s.delivered },
  { id: 'garage', text: 'Delivery done. Press G to open the garage and see what you earned.', touch: 'Delivery done. Tap Garage to see what you earned.', done: s => s.garageOpened }
];

export function createTutorial() {
  let i = 0, shown = -1, t = 0, done = false;
  // obs: { dt, speed, moved, braked, handbraked, phase, delivered, garageOpened, touch }
  function step(obs) {
    if (done) return null;
    t += obs.dt || 0;
    const cur = TUTORIAL[i];
    if (!cur) { done = true; return { type: 'done' }; }
    // don't rush the first prompt; give each step a moment before advancing
    if (shown === i && t > 1.2 && cur.done(obs)) { i++; t = 0; if (i >= TUTORIAL.length) { done = true; return { type: 'done' }; } }
    const next = TUTORIAL[i];
    if (shown !== i) { shown = i; return { type: 'show', id: next.id, text: obs.touch ? next.touch : next.text }; }
    return null;
  }
  return { step, get id() { return TUTORIAL[Math.min(i, TUTORIAL.length - 1)]?.id || 'done'; }, get active() { return !done; }, skip() { done = true; } };
}

export function tutorialNeeded({ jobs, seen }) { return jobs === 0 && !seen; }
