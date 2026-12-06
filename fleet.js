// The street fleet's body styles (pure): their shapes for traffic-models.js and how common each is. Every style keeps the
// same footprint and axles, so traffic, parking and collisions don't care which one a car is.
// rear, backGlass, roofBack, roofFront, roof, belt: where the body and glasshouse end and how high (m, +x forward);
// windows: the side glass, from the rear (0) to the nose (1); top: the glasshouse's half-width at the roof;
// sign: a roof sign (taxi); share: the part of the traffic it makes up.
export const FLEET = [
  { name: 'saloon', share: 0.3, rear: -2.19, backGlass: -1.51, roofBack: -0.91, roofFront: 0.36, roof: 1.45, belt: 0.91, windows: [[0.084, 0.49], [0.527, 0.946]] },
  { name: 'hatchback', share: 0.3, rear: -1.97, backGlass: -1.88, roofBack: -1.56, roofFront: 0.32, roof: 1.49, belt: 0.88, windows: [[0.065, 0.219], [0.243, 0.52], [0.555, 0.946]] },
  { name: 'estate', share: 0.2, rear: -2.21, backGlass: -2.09, roofBack: -1.81, roofFront: 0.34, roof: 1.53, belt: 0.94, windows: [[0.065, 0.219], [0.243, 0.52], [0.555, 0.946]] },
  { name: 'van', share: 0.13, rear: -2.2, backGlass: -2.08, roofBack: -2.05, roofFront: 0.05, roof: 1.86, belt: 0.98, top: 0.74, windows: [[0.62, 0.946]] },
  { name: 'taxi', share: 0.07, rear: -2.19, backGlass: -1.51, roofBack: -0.91, roofFront: 0.36, roof: 1.45, belt: 0.91, sign: true, windows: [[0.084, 0.49], [0.527, 0.946]] },
];

// fleetType(n) → the FLEET index for a car's number (traffic car id, parked car paint): consecutive numbers spread
// evenly (golden-ratio steps), each style as often as its share.
export function fleetType(n) {
  let u = (((Number(n) || 0) * 0.6180339887498949) % 1 + 1) % 1;
  for (let i = 0; i < FLEET.length; i++) if ((u -= FLEET[i].share) < 0) return i;
  return 0;
}
