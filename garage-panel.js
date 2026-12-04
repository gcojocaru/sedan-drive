// The selected car supplies the stats and buy or drive action. Paint and upgrades belong to the player.
import { UPGRADES, PAINTS, price, carTuning } from './garage.js';
import { carOf, carProps, carSpec, carStats, carPrice } from './car-catalog.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const BADGE = { engine: 'EN', brakes: 'BR', tyres: 'TY', padding: 'CP' };

// The stat bars on the car's card: what it has now (the filled part), and beyond it, ghosted, what the next level of
// the upgrade that feeds it would buy. The white tick (`u`, titled with the stock figure) is where the car sits
// without any upgrades — buy and watch the fill grow away from it. `nx` (a tuning, or null when the part is fitted
// right out) is drawn first, so the solid fill paints over its own length and the ghost shows beyond it. Wet grip is the
// car's own grip (Cornering, dry) times what the tyres keep in the rain; Steering is how quick and tight it turns.
function statBars(car, garage) {
  const p = carProps(car), t = carTuning(garage), s = carTuning({ ...garage, levels: { engine: 0, brakes: 0, tyres: 0, padding: 0 } });
  const next = key => price(garage, key) === null ? null : carTuning({ ...garage, levels: { ...garage.levels, [key]: garage.levels[key] + 1 } });
  const pct = v => Math.round(Math.min(1, v) * 100);
  const bar = (label, cur, stock, stockText, nx, max, text) => '<span class="gstat" title="' + esc(label) + ' — stock ' + stockText + '"><em>' + label + '</em><i>'
    + (nx ? '<b class="nx" style="width:' + pct(nx / max) + '%"></b>' : '')
    + '<b style="width:' + pct(cur / max) + '%"></b><u style="left:' + pct(stock / max) + '%"></u></i><small>' + text + '</small></span>';
  return '<span class="garage-stats">'
    + bar('Power', p.power * t.power, p.power * s.power, '×' + (p.power * s.power).toFixed(2), next('engine') && p.power * next('engine').power, 2.1, '×' + (p.power * t.power).toFixed(2))
    + bar('Brakes', p.brake * t.brake, p.brake * s.brake, '×' + (p.brake * s.brake).toFixed(2), next('brakes') && p.brake * next('brakes').brake, 1.6, '×' + (p.brake * t.brake).toFixed(2))
    + bar('Top speed', p.top, p.top, Math.round(p.top * 3.6) + ' km/h', null, 55, Math.round(p.top * 3.6) + ' km/h')
    + bar('Wet grip', p.grip * t.grip(0.6), p.grip * s.grip(0.6), Math.round(p.grip * s.grip(0.6) * 100) + '%', next('tyres') && p.grip * next('tyres').grip(0.6), 1, Math.round(p.grip * t.grip(0.6) * 100) + '%')
    + bar('Cornering', p.grip, p.grip, '×' + p.grip.toFixed(2), null, 1.3, '×' + p.grip.toFixed(2)) // (the car's own tyres, dry: no upgrade feeds it)
    + bar('Steering', p.steer, p.steer, '×' + p.steer.toFixed(2), null, 1.3, '×' + p.steer.toFixed(2))
    + '</span>';
}

export function garagePanel(root, choose, car) {
  root.addEventListener('click', e => { const b = e.target.closest('button[data-item]'); if (b && !b.disabled) choose(b.dataset.item); });
  return {
    draw(garage, wallet, cars = [], selected = car) {
      const paint = PAINTS.find(p => p[0] === garage.paint);
      const head = selected ? '<p class="garage-car"><strong>' + esc(carOf(selected).name) + '</strong>'
        + [carSpec(selected), carStats(selected)].filter(Boolean).map(s => '<small>' + esc(s) + '</small>').join('')
        + statBars(selected, garage)
        + '<span class="garage-paint"><i style="background:' + (paint?.[2] || 'transparent') + '"></i>' + esc(paint?.[1] ?? 'Factory') + '</span></p>' : '';
      const rows = Object.entries(UPGRADES).map(([key, { label, levels }]) => {
        const have = garage.levels[key], cost = price(garage, key), next = levels[have]?.[1];
        const pips = levels.map((_, i) => '<i class="' + (i < have ? 'on' : '') + '"></i>').join('');
        const button = cost === null ? '<button type="button" disabled>Fitted</button>'
          : '<button type="button" class="price" data-item="' + key + '"' + (cost > wallet.cash ? ' disabled' : '') + ' aria-label="Buy ' + esc(label) + ' level ' + (have + 1) + ' for $' + cost + '">$' + cost + '</button>';
        return '<div class="garage-item"><span class="badge b-' + key + '" aria-hidden="true">' + BADGE[key] + '</span><div><strong>' + esc(label) + '</strong><span class="pips" aria-label="' + have + ' of ' + levels.length + '">' + pips + '</span>'
          + '<small>' + (next ? 'Next: ' + esc(next) : 'All levels fitted: ' + esc(levels.at(-1)[1])) + '</small></div>' + button + '</div>';
      }).join('');
      const swatches = PAINTS.map(([id, name, colour]) => {
        const cost = price(garage, id), on = garage.paint === id;
        const tip = name + (on ? ' (on the car)' : cost ? ' · $' + cost : ' (yours)');
        return '<button type="button" class="swatch' + (on ? ' on' : '') + (cost ? ' shop' : '') + '" data-item="' + id + '"' + (cost > wallet.cash ? ' disabled' : '') + ' title="' + esc(tip) + '" aria-label="' + esc(tip) + '" style="--c:' + (colour || 'transparent') + '">' + (colour ? '' : 'F') + (cost ? '<b>$' + cost + '</b>' : '') + '</button>';
      }).join('');
      let carAction = '';
      if (selected && cars.length) {
        const owned = cars.includes(selected), cost = carPrice(selected);
        const label = selected === car ? 'Driving' : owned ? 'Drive' : 'Buy · $' + cost;
        const disabled = selected === car || (!owned && cost > wallet.cash);
        carAction = '<div class="garage-item"><strong>' + (owned ? 'Owned car' : 'For sale') + '</strong>'
          + '<button type="button" class="' + (owned ? '' : 'price') + '" data-item="car:' + esc(selected) + '"'
          + (disabled ? ' disabled' : '') + '>' + label + '</button></div>';
      }
      root.innerHTML = head + '<p class="garage-cash"><strong>$' + wallet.cash + '</strong> to spend' + (wallet.jobs ? ' · $' + wallet.earned + ' earned in ' + wallet.jobs + (wallet.jobs === 1 ? ' delivery' : ' deliveries') : '') + '</p>'
        + (wallet.jobs ? '' : '<p class="garage-hint">Deliver parcels (J) to earn the money for all this.</p>')
        + carAction + '<h3>Upgrades</h3>' + rows + '<h3>Paint</h3><div class="swatches">' + swatches + '</div>';
    }
  };
}
