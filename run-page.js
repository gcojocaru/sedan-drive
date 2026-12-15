import { showAppVersion } from './app-version.js';
import { stored, keep } from './storage.js';
import { runScene } from './run-scene.js';
import { coursePoint } from './run-course.js';
import { EFFORTS, newRun, toggleRun, advanceRun, pace, clock } from './run-session.js';

const $ = id => document.getElementById(id);
const metres = m => m >= 1000 ? (m/1000).toFixed(2)+' km' : Math.floor(m)+' m';

function courseMap(route) {
  const ctx = $('track').getContext('2d'), {pts,cum,length} = route;
  const xs = pts.map(p=>p[0]), zs = pts.map(p=>p[1]);
  const xmin = Math.min(...xs), xmax = Math.max(...xs), zmin = Math.min(...zs), zmax = Math.max(...zs);
  const scale = 250/Math.max(xmax-xmin,zmax-zmin);
  const x = v => 150+(v-(xmax+xmin)/2)*scale, z = v => 150+(v-(zmax+zmin)/2)*scale;
  ctx.lineCap = ctx.lineJoin = 'round';
  function line(to,colour,width) {
    ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.beginPath();
    for (let i=0; i<pts.length && cum[i]<to; i++) ctx.lineTo(x(pts[i][0]),z(pts[i][1]));
    const p = coursePoint(route,to);
    ctx.lineTo(x(p[0]),z(p[1])); ctx.stroke();
  }
  function dot(p,r,colour) {
    ctx.beginPath(); ctx.arc(x(p[0]),z(p[1]),r,0,2*Math.PI);
    ctx.fillStyle = colour; ctx.fill();
  }
  return run => {
    const d = run.distance%length, p = coursePoint(route,d);
    ctx.clearRect(0,0,300,300); ctx.fillStyle = '#ffffff0c';
    for (let i=0; i<300; i+=30) { ctx.fillRect(i,0,1,300); ctx.fillRect(0,i,300,1); }
    line(length,'#93a3ab',10); line(run.phase==='finished' && d<0.01 ? length : d,'#d1fb56',10);
    dot(pts[0],8,'white'); dot(p,19,'#111c20'); dot(p,14,'white'); dot(p,9,'#76a117');
    const lap = Math.max(1,Math.floor((run.distance-(run.phase==='finished'?0.01:0))/length)+1);
    $('lap').textContent = 'Lap '+lap+' · ↑ '+Math.round(run.ascent)+' m';
  };
}

function finishTime(seconds) {
  const hundredths = Math.round(seconds*100);
  return clock(Math.floor(hundredths/100))+'.'+String(hundredths%100).padStart(2,'0');
}

function results(run,key) {
  const saved = stored(key);
  const record = !(Number.isFinite(saved) && saved>0) || run.time<saved;
  if (record) keep(key,run.time);
  $('best').textContent = record ? 'New personal best' : 'Personal best '+finishTime(saved);
  $('result').textContent = metres(run.goal)+' in '+finishTime(run.time);
  $('splits').textContent = run.splits.length>1 ? 'Km splits   '+run.splits.map((t,i)=>clock(t-(run.splits[i-1]||0))).join('  ·  ') : '';
}

function play(scene) {
  const { route } = scene, map = courseMap(route);
  const key = 'sedan-run-best-v1:'+location.hash.split('|')[0]+':'+route.id+':'+(scene.terrain?'hills':'flat')+':';
  $('city').textContent = scene.name;
  $('kind').textContent = Math.round(route.length)+(route.loop?' m loop':' m out & back')+(scene.terrain?'':' · Flat terrain');
  $('source').textContent = location.hash ? '© OpenStreetMap contributors'+(scene.fallback?' · OpenFreeMap · OpenMapTiles':'') : 'Training park · Simulated terrain';
  let run, overhead = false, boost = false, dirty = true, last = performance.now();
  function effort(index) {
    run.effort = Math.max(0,Math.min(EFFORTS.length-1,index));
    highlight();
  }
  EFFORTS.forEach(({name},i)=>{
    const button = document.createElement('button');
    button.textContent = name; button.onclick = ()=>effort(i);
    $('efforts').append(button);
  });
  function highlight() {
    const level = run.tired ? 0 : boost ? 3 : run.effort;
    Array.from($('efforts').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===level)));
  }
  function controls() {
    const ready = run.phase==='ready', paused = run.phase==='paused', done = run.phase==='finished';
    $('toggle').textContent = ready?'Start run':paused?'Resume':done?'New run':'Pause';
    $('goals').hidden = !ready; $('review').hidden = !done;
    $('efforts').hidden = $('energyRow').hidden = ready || done;
    $('reset').hidden = !paused;
    $('remaining').hidden = ready;
    $('hint').textContent = ready?'Choose a distance. Your runner follows the marked course.':
      done?'Choose New run to try another distance.':paused?'Paused · Your time and stamina are frozen.':
      matchMedia('(pointer:coarse)').matches?'Tap a pace. Recover stamina with Easy.':'1–4 effort · Hold Shift to sprint · Space pause · C camera';
    for (const b of $('goals').children) b.setAttribute('aria-pressed',String(+b.dataset.goal===run.goal));
    highlight(); dirty = true;
  }
  function stats() {
    const done = run.phase==='finished';
    $('distance').textContent = metres(run.distance);
    $('time').textContent = done ? finishTime(run.time) : clock(Math.floor(run.time));
    $('pace').textContent = pace(done ? run.distance/run.time : run.speed);
    $('progress').style.width = 100*run.distance/run.goal+'%';
    $('reserve').style.width = run.energy+'%';
    $('reserve').style.background = run.energy<24?'#ff9b50':'';
    $('status').textContent = (run.tired?'Recovering · ':'')+Math.round(run.energy)+'%';
    const grade = Math.round(100*scene.grade(run.distance));
    $('remaining').textContent = done?'Average '+$('pace').textContent+' / km':metres(Math.ceil(run.goal-run.distance))+' left · '+(grade>0?'+':'')+grade+'% grade';
    map(run);
  }
  function reset(goal) {
    run = newRun(goal); boost = false; controls(); stats();
  }
  for (const b of $('goals').children) b.onclick = ()=>reset(+b.dataset.goal);
  $('reset').onclick = ()=>reset(run.goal);
  function toggle() {
    if (run.phase==='finished') { reset(run.goal); return; }
    boost = false; last = performance.now(); toggleRun(run); controls();
  }
  $('toggle').onclick = toggle;
  $('camera').onclick = ()=>{
    overhead = !overhead; dirty = true;
    $('camera').textContent = overhead?'Chase view':'Top view';
  };
  addEventListener('keydown', e=>{
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.matches('a')) return;
    if (e.repeat) { if (e.code==='Space') e.preventDefault(); return; }
    if (e.code==='Space') toggle();
    else if (e.code==='KeyC') $('camera').click();
    else if (e.code==='Escape' && run.phase==='running') toggle();
    else if (run.phase==='running' || run.phase==='paused') {
      if (/^Digit[1-4]$/.test(e.code)) effort(Number(e.code.at(-1))-1);
      else if (['ArrowUp','KeyW'].includes(e.code)) effort(run.effort+1);
      else if (['ArrowDown','KeyS'].includes(e.code)) effort(run.effort-1);
      else if (e.key==='Shift') { boost = true; highlight(); }
      else return;
    } else return;
    e.preventDefault();
  });
  addEventListener('keyup',e=>{ if (e.key==='Shift') { boost = false; highlight(); } });
  const pause = ()=>{ if (run.phase==='running') toggle(); };
  addEventListener('blur',pause);
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) pause(); });
  addEventListener('resize',()=>{ dirty = true; });
  reset(400);
  scene.draw(run,0.01,overhead);
  $('loading').hidden = true; $('hud').hidden = false;
  scene.loop(now=>{
    const dt = Math.min(5,Math.max(0,(now-last)/1000)); last = now;
    const active = run.phase==='running';
    if (active) {
      const tired = run.tired;
      advanceRun(run,dt,scene.grade,boost);
      if (tired!==run.tired) highlight();
      if (run.phase==='finished') { results(run,key+run.goal); controls(); }
      stats();
    }
    if (dirty || active) scene.draw(run,active?dt:0,overhead);
    dirty = false;
  });
}

showAppVersion();
$('park').hidden = !location.hash;
async function say(message) {
  $('message').textContent = message;
  await new Promise(resolve=>requestAnimationFrame(resolve));
}
runScene(location.hash,say).then(play).catch(error=>{
  console.error(error);
  say(error.message || 'Could not prepare this route.');
});
