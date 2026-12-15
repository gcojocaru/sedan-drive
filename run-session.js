// Arcade effort model. Speeds in m/s, energy in percentage points, grade as rise/run.
export const EFFORTS = [
  { name:'Easy', speed:2.3, drain:-3.2 },
  { name:'Steady', speed:3.35, drain:-0.45 },
  { name:'Push', speed:4.35, drain:0.95 },
  { name:'Sprint', speed:6.4, drain:4.7 }
];

export function newRun(goal) {
  return { phase:'ready', goal, effort:1, energy:100, tired:false, distance:0, time:0, speed:0, stride:0, ascent:0, splits:[] };
}

export function toggleRun(run) {
  if (run.phase !== 'finished') run.phase = run.phase === 'running' ? 'paused' : 'running';
}

// Substeps keep stamina and the finish time consistent across refresh rates and slow map frames.
export function advanceRun(run, dt, slope, boost = false) {
  while (dt > 1e-9 && run.phase === 'running') {
    let t = Math.min(dt,1/60);
    const grade = slope(run.distance), level = run.tired ? 0 : boost ? 3 : run.effort;
    const { speed,drain } = EFFORTS[level];
    const target = speed * Math.exp(-Math.max(-0.06,grade)*2.7);
    const v = run.speed + Math.max(-4*t,Math.min(2.8*t,target-run.speed));
    const delta = Math.min(run.goal-run.distance,(run.speed+v)*0.5*t);
    if (delta + run.distance >= run.goal) t = 2*delta/(run.speed+v);
    const split = Math.min(run.goal, (run.splits.length+1)*1000);
    if (run.distance + delta >= split) run.splits.push(run.time+t*(split-run.distance)/delta);
    run.energy = Math.max(0,Math.min(100,run.energy - (drain+Math.max(0,grade)*7)*t));
    if (!run.energy) run.tired = true;
    else if (run.energy >= 24) run.tired = false;
    run.speed = v; run.time += t; run.distance += delta;
    run.ascent += Math.max(0,grade)*delta;
    run.stride += t * Math.min(1,v/1.6) * (1.09+0.097*v);
    if (run.distance >= run.goal) { run.phase = 'finished'; run.speed = 0; }
    dt -= t;
  }
}

export function clock(seconds) {
  const s = Math.round(seconds);
  return Math.floor(s/60) + ':' + String(s%60).padStart(2,'0');
}
export const pace = speed => speed > 0.3 ? clock(1000/speed) : '–:––';
