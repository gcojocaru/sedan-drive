import test from 'node:test';
import assert from 'node:assert/strict';
import { walkGraph } from '../pedestrians.js';
import { toLocal } from '../area-tiles.js';
import { trainingPark } from '../run-park.js';
import { runningCourse, coursePoint, coursePose } from '../run-course.js';
import { newRun, toggleRun, advanceRun, pace, clock } from '../run-session.js';

const paths = (...lines) => walkGraph([],lines.map(g=>({type:'footway',g,t:{}})),[]);
const flat = ()=>0;
const near = (actual,expected,epsilon=1e-6)=>assert.ok(Math.abs(actual-expected)<epsilon,actual+' ≠ '+expected);

test('training park uses the shared pedestrian network for a repeatable 400 m circuit',()=>{
  const {region,pin,data,terrain} = trainingPark();
  const path = data.elements.find(e=>e.tags.highway==='footway');
  const walks = paths(path.geometry.map(({lat,lon})=>{
    const {x,z} = toLocal(region,lat,lon); return [x,z];
  }));
  const route = runningCourse(walks,pin,region.half);
  assert.equal(route.loop,true);
  near(route.length,400,0.01);
  assert.deepEqual(route,runningCourse(walks,pin,region.half));
  const heights = [0,100,200,300].map(d=>coursePose(route,d,terrain.height).y);
  assert.ok(Math.max(...heights)-Math.min(...heights)>4);
  near(coursePoint(route,-10)[0],coursePoint(route,390)[0],0.01);
});

test('a loop joins paths in either direction, starts by the pin and repeats without jumping',()=>{
  const a=[0,0], b=[100,0], c=[100,100], d=[0,100];
  const graph = paths([a,b],[c,b],[c,d],[a,d]);
  const route = runningCourse(graph,{x:42,z:1},200);
  assert.ok(route.loop);
  near(route.length,400);
  near(coursePoint(route,0)[0],42);
  near(coursePoint(route,0)[1],0);
  near(coursePoint(route,399)[0],41);
  near(coursePoint(route,801)[0],43);
  assert.ok(!runningCourse(graph,{x:42,z:1},200,(x,z)=>z!==100 || x<40 || x>60).loop);
});

test('an open stretch doubles back, with reversed grade, and short or blocked paths are skipped',()=>{
  const graph = paths([[0,0],[80,0]]), pin = {x:2,z:0};
  const route = runningCourse(graph,pin,110);
  assert.equal(route.loop,false);
  near(route.length,160);
  const up = coursePose(route,20,x=>x*0.1), down = coursePose(route,140,x=>x*0.1);
  near(up.y,2); near(up.grade,0.1); near(down.grade,-0.1); near(up.dx,-down.dx);
  assert.equal(runningCourse(graph,pin,70),null);
  assert.equal(runningCourse(graph,pin,110,x=>Math.abs(x-35)>2),null);
  assert.equal(runningCourse(paths([[0,0],[4,0]]),pin,110),null);
  assert.equal(runningCourse(paths(),pin,110),null);
});

function started(goal=1000) {
  const run = newRun(goal); toggleRun(run); return run;
}

test('starting, pausing and finishing bound the clock and distance',()=>{
  const run = newRun(100);
  advanceRun(run,9,flat);
  assert.equal(run.distance,0);
  toggleRun(run); advanceRun(run,7,flat); toggleRun(run);
  const paused = structuredClone(run);
  advanceRun(run,15,flat,true);
  assert.deepEqual(run,paused);
  toggleRun(run); advanceRun(run,80,flat);
  assert.equal(run.phase,'finished'); near(run.distance,100);
  assert.equal(run.splits.length,1); near(run.splits[0],run.time);
  assert.equal(run.speed,0);
  toggleRun(run); assert.equal(run.phase,'finished');
  assert.equal(clock(59.9),'1:00'); assert.equal(pace(4),'4:10');
});

test('sprinting depletes reserves, recovery restores them and hills affect pace and ascent',()=>{
  const level = started(), uphill = started(), boost = started();
  advanceRun(level,10,flat); advanceRun(uphill,10,()=>0.08); advanceRun(boost,10,flat,true);
  assert.ok(boost.distance>level.distance && level.distance>uphill.distance);
  near(uphill.ascent,uphill.distance*0.08);
  advanceRun(boost,12,flat,true);
  assert.ok(boost.tired);
  boost.effort = 0;
  advanceRun(boost,10,flat);
  assert.ok(!boost.tired && boost.energy>=24);
});

test('a 5 km run captures each split and stops on the same frame-independent finish time',()=>{
  const a = started(5000), b = started(5000);
  advanceRun(a,1800,flat);
  for (let i=0;i<1800*30 && b.phase==='running';i++) advanceRun(b,1/30,flat);
  assert.equal(a.splits.length,5);
  a.splits.forEach((t,i)=>near(t,b.splits[i]));
  near(a.time,a.splits[4]); near(a.time,b.time); near(a.distance,5000);
});
