import test from 'node:test';
import assert from 'node:assert/strict';
import { bayPoint, parkingAttempt, parkingGuide, guideText, readParkBests, withParkBest, resultText, parkKey } from '../parking-challenge.js';
import { planFurniture } from '../street-furniture.js';

const bay = {x:12,z:-4,h:0.8};
bay.start = bayPoint(bay,8);
function drive({side=0, angle=0, bump=false, body}={}) {
  const job = parkingAttempt(bay,body);
  function tick(a,v,dt,hit=false) {
    const p = bayPoint(bay,a,side);
    return job.update(p.x,p.z,bay.h+angle,v,dt,hit);
  }
  tick(4,-1,0.1,bump); tick(2,-1,0.1); tick(0,-1,0.1);
  assert.equal(tick(0,0,0.5),null);
  return tick(0,0,0.3);
}

test('reverse parking awards independent stars for alignment and clean driving', () => {
  assert.equal(drive().stars,3);
  assert.equal(drive({bump:true}).stars,2);
  assert.equal(drive({side:0.45, bump:true}).stars,1);
  assert.equal(drive({angle:0.12}).aligned,false);
  assert.equal(drive({body:[[3.2,0],[-2,0]]}),null,'the actual car outline must fit');
  assert.equal(drive().clean,true,'retry starts clean');
});

test('entering nose-first, sideways or from the closed end cannot earn a parking result', () => {
  for (const [points,h,v] of [[[4,2,0],bay.h+Math.PI,1], [[-6,-3,0],bay.h,1]]) {
    const job = parkingAttempt(bay);
    for (const a of points) {
      const p=bayPoint(bay,a);
      job.update(p.x,p.z,h,v,0.1,false);
    }
    assert.equal(job.update(bay.x,bay.z,h,0,2,false),null);
  }
  const job = parkingAttempt(bay);
  const side=bayPoint(bay,0,4);
  job.update(side.x,side.z,bay.h,-1,0.1,false);
  assert.equal(job.update(bay.x,bay.z,bay.h,0,2,false),null);
});

const lot = {kind:'parking',t:{amenity:'parking'},outer:[[0,0],[50,0],[50,30],[0,30],[0,0]],holes:[]};
const road = (x,z) => ({drv:{r:{type:'service',t:{}}},de:Math.abs(z-15)-2.5});
const clear = (x,z) => road(x,z).de>0.3;
test('the bay and reverse approach are reserved before parking the rest of the fleet', () => {
  const {bay,hit,objects}=planFurniture([], [lot],road,clear,100,()=>true);
  assert.ok(bay && objects.length);
  for (let d=0;d<=Math.hypot(bay.x-bay.start.x,bay.z-bay.start.z);d+=0.5) {
    const p=bayPoint(bay,d);
    assert.equal(hit(p.x,p.z,bay.h),null);
  }
  assert.deepEqual(planFurniture([], [lot],road,clear,100,()=>true).bay,bay);
  const single = planFurniture([], [{...lot,t:{...lot.t,capacity:'1'}}],road,clear,100,()=>true);
  assert.ok(single.bay); assert.equal(single.objects.length,0);
  assert.equal(planFurniture([], [lot],road,clear,100,()=>false).bay,null);
  assert.equal(planFurniture([], [lot],()=>({de:Infinity,drv:null}),clear).bay,null);
});

test('the attempt clocks itself and reports exactly how it was parked', () => {
  const r = drive({side:0.2, angle:0.05});
  assert.ok(Math.abs(r.time - 1.1) < 1e-9, 'every update counts, up to the result');
  assert.ok(Math.abs(r.across - 0.2) < 1e-9 && Math.abs(r.angle - 0.05*180/Math.PI) < 1e-9);
});

test('the guide measures the car against the bay, side, angle and back line', () => {
  const p = bayPoint(bay,1,-0.5), g = parkingGuide(bay,p.x,p.z,bay.h-0.1,[[2,0],[-2,0]]);
  assert.ok(Math.abs(g.along-1)<1e-9 && Math.abs(g.across+0.5)<1e-9 && Math.abs(g.back-2)<1e-9 && g.angle < 0);
  assert.equal(guideText(g), '50 cm left · 6° nose right · Back 2.0 m');
  assert.equal(guideText({across:0, angle:0, back:-0.1}), '✓ Centred · ✓ Straight · Over the line');
});

test('bests keep more stars first, then the quicker time, and pay only for new stars', () => {
  const k = parkKey('48.857,2.352', {x:12.4, z:-3.6});
  assert.equal(k, '48.857,2.352:12:-4');
  let rec = withParkBest({}, k, {stars:2, time:30});
  assert.deepEqual([rec.improved, rec.pay], [true, 10]);
  rec = withParkBest(rec.bests, k, {stars:2, time:20});
  assert.deepEqual([rec.improved, rec.pay, rec.best.time], [true, 0, 20], 'quicker pays nothing');
  rec = withParkBest(rec.bests, k, {stars:1, time:5});
  assert.deepEqual([rec.improved, rec.pay, rec.best.stars], [false, 0, 2], 'fewer stars never beats');
  rec = withParkBest(rec.bests, k, {stars:3, time:40});
  assert.deepEqual([rec.improved, rec.pay], [true, 5]);
  assert.deepEqual(readParkBests({a:{stars:3,time:9}, b:{stars:4,time:1}, c:{stars:2,time:-1}, d:null}), {a:{stars:3,time:9}});
  assert.deepEqual(readParkBests('junk'), {});
});

test('the result names the numbers and what cost each star', () => {
  const r = {stars:1, aligned:false, clean:false, time:12.34, across:-0.42, angle:6.2};
  const t = resultText(r, withParkBest({}, 'k', r));
  assert.equal(t.title, 'Parked ★☆☆ · 12.3 s · +$5');
  assert.equal(t.detail, '42 cm off centre · 6.2° off straight (−★ alignment) · Contact (−★)');
  const best = withParkBest({k:{stars:3,time:9}}, 'k', r);
  assert.match(resultText(r, best).detail, /Best ★★★ 9\.0 s$/);
  assert.match(resultText({...r, stars:3, time:8}, withParkBest({k:{stars:3,time:9}}, 'k', {...r, stars:3, time:8})).title, /New best!$/);
});
