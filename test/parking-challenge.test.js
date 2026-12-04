import test from 'node:test';
import assert from 'node:assert/strict';
import { bayPoint, parkingAttempt } from '../parking-challenge.js';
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
