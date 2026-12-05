// The races on the real-map page (F, the Race button): shared A→B courses, the start line, the drivers racing them
// and the solo ghost, wired to the page. Courses and personal bests are local. The relay owns shared heat membership
// and results. `g` is the page: values that change (the region, the link, the car's level…) are getters on it.
import { raceSession, sharedGate } from './race-session.js';
import { planRaces, createRace, raceNow, progressOn, seedOf, courseId, areaKey, bestOf, withBest, readBests, formatTime, inviteUrl, finishGate, gridSlot, routePose } from './race.js';
import { raceHud } from './race-hud.js';
import { ghostKey, ghostRecorder, ghostAt, loadGhost, saveGhost, soloSplits } from './race-ghost.js';
import { racePanel } from './race-panel.js';
import { deliveryNetwork } from './delivery.js';
import { routeTo } from './traffic.js';
import { toShared, lookOf } from './multiplayer.js';
import { toLatLon } from './area-tiles.js';
import { CARS } from './car-catalog.js';
import { stored, keep } from './storage.js';

const $ = id => document.getElementById(id);
const LS_RACE = 'sedan-race-best-v1'; // best A→B race times, per area and course (race.js)

export function raceControl(g) {
  const { st, ground, place, stuck, begin, flash, sound, clearKeys, copyText, paused, collectPayment, leaveParking, remote, carId, inviteHeat } = g;
  const el = $('race');
  let race = null, raceCourses = null, raceCourseMap = null, raceView = null, raceViewMap = null, raceRecorded = false, raceBests = readBests(stored(LS_RACE));
  let raceCustom = { a: null, b: null, course: null }, awaitingInvite = null;
  const session = raceSession(() => g.link, applyHeat, message => {
    flash(message, 'bad', 'race');
    if (el.open) drawRace();
    raceStatus(1);
  });
  let raceStatusClock = 0, soloGhost = null;
  const roadName = (x, z) => { const r = g.map.roadAt(x, z), seg = r.drv && r.de < 3 ? r.drv : r.any && r.ae < 1 ? r.any : null; return seg?.r.name || ''; };
  function coursesHere() { // the area's own three sprints: planned once per region, with the region's seed
    if (raceCourseMap === g.map && raceCourses) return raceCourses;
    raceCourseMap = g.map;
    try {
      const stops = deliveryNetwork(g.map.graph, g.map.furnitureHit);
      raceCourses = planRaces(stops, (a, b, h) => routeTo(g.map.graph, a.x, a.z, h, b.x, b.z), { seed: seedOf(g.region.lat, g.region.lon), count: 3 });
    } catch (e) { console.warn('Race planning failed', e); raceCourses = []; }
    return raceCourses;
  }
  function raceViewFor() { // the lines and arrows belong to the region's world
    if (!raceView || raceViewMap !== g.map) { raceView = raceHud(g.map.world, (x, z) => g.map.driveHeight(x, z)); raceViewMap = g.map; }
    return raceView;
  }
  function customCourse() {
    const { a, b } = raceCustom;
    if (!a || !b) return null;
    const way = routeTo(g.map.graph, a.x, a.z, a.h, b.x, b.z);
    if (!way || way.len < 50) return null;
    const hA = Math.atan2(-(way.pts[1][1] - way.pts[0][1]), way.pts[1][0] - way.pts[0][0]);
    const hB = Math.atan2(-(way.pts.at(-1)[1] - way.pts.at(-2)[1]), way.pts.at(-1)[0] - way.pts.at(-2)[0]);
    return {
      id: courseId(a, b), a: { ...a, h: hA }, b: { ...b, h: hB }, route: way, metres: way.len, custom: true,
      from: a.name || 'Start', to: b.name || 'Finish', name: b.name ? 'To ' + b.name : 'Your A to B'
    };
  }
  function raceStandings() {
    if (!race) return [];
    const heat = session.heat;
    if (!heat) return [{ name: 'You', me: true, along: progressOn(race.course, st.pos.x, st.pos.z).along, done: !!race.result, time: race.result?.time }];
    const rows = heat.racers.map(r => {
      const me = r.id === g.link.id;
      const car = me ? st.pos : g.drivers.find(d => d.networkId === r.id);
      return { ...r, me, name: me ? 'You' : r.name, done: r.finishMs !== null,
        time: r.finishMs === null ? null : r.finishMs / 1000,
        along: car ? progressOn(race.course, car.x, car.z).along : null };
    });
    return rows.sort((a,b) => Number(b.done) - Number(a.done) ||
      (a.done ? a.time - b.time : Number(a.left) - Number(b.left) || (b.along ?? -1) - (a.along ?? -1)) || a.id - b.id);
  }
  function placeOnGrid(course, slot) {
    let p = gridSlot(course, slot);
    // A tight bend or a parked car can block a slot. Try the same slot farther back.
    for (let row = 1; row <= 3 && stuck(p.x, p.z, p.h); row++) p = gridSlot(course, slot + 6 * row);
    g.map.traffic.clear(p.x, p.z, 14); g.map.people.clear(p.x, p.z, 10);
    place(p.x, p.z, p.h);
  }
  function resetOnRoute() { // R in a race: back on the course where the car left it, the clock running on (false: not in one)
    if (!race || race.phase === 'finished') return false;
    if (race.phase !== 'racing') return true; // (the start line holds the car)
    let p = routePose(race.course, st.pos.x, st.pos.z);
    for (let back = 5; back <= 30 && stuck(p.x, p.z, p.h); back += 5) p = routePose(race.course, st.pos.x, st.pos.z, back);
    g.map.traffic.clear(p.x + Math.cos(p.h) * 6, p.z - Math.sin(p.h) * 6, 16); g.map.people.clear(p.x, p.z, 6);
    place(p.x, p.z, p.h); flash('Back on the course', '', 'race');
    return true;
  }
  function applyHeat(heat, previous) {
    if (!race) { session.leave(); return; }
    const me = heat.racers.find(r => r.id === g.link.id);
    if (!me || me.left) { leaveRace(true); return; }
    if (!previous || previous.round !== heat.round) {
      race = createRace(race.course, { shared: true });
      raceRecorded = false;
      raceUi.hide();
      raceViewFor().show(race.course);
      placeOnGrid(race.course, me.slot);
    }
    if (heat.startAt !== null && race.schedule(g.link.localRaceTime(heat.startAt))) {
      clearKeys();
      flash('Race countdown started', 'gold', 'race');
    }
    if (me.finishMs !== null && race.finish(me.finishMs / 1000)) finishRace();
    raceStatus(1);
    if (el.open) drawRace();
  }
  function hostRace() {
    if (race?.phase !== 'ready' || awaitingInvite || !g.link?.raceCapable) return;
    const gate = sharedGate(finishGate(race.course), (x,z) => {
      const ll = toLatLon(g.region, x, z);
      return toShared(ll.lat, ll.lon);
    });
    if (!session.enter({ op: 'create', gate })) flash('Could not open a heat. Try again.', 'bad');
    drawRace();
  }
  function tryInvite() {
    if (!race || !awaitingInvite || g.linkState === 'connecting' || g.linkState === 'offline') return;
    const key = awaitingInvite;
    awaitingInvite = null;
    if (!g.link?.raceCapable || !session.enter({ op: 'join', heat: key })) {
      flash('Shared racing is unavailable. This course is ready to drive solo.', 'bad', 'race');
    }
    raceStatus(1);
    if (el.open) drawRace();
  }
  function finishRace() {
    raceRecorded = true;
    const area = areaKey(g.region.lat, g.region.lon), saved = withBest(raceBests, area, race.course, race.result.time);
    raceBests = saved.bests; keep(LS_RACE, raceBests);
    const board = raceStandings(), rank = board.findIndex(r => r.me) + 1;
    if (soloGhost && !race.shared) soloGhost.splits = soloSplits(race.result.time, soloGhost.recorder.split, soloGhost.best);
    raceUi.showResult({ splits: soloGhost?.splits, time: race.result.time, best: saved.best, improved: saved.improved, rank: board.every(r => r.done || r.left) ? rank : 0, total: board.length });
    sound.chime('level');
    raceViewFor().clear(); // the lines go, the car drives on (the race stays on the board until left)
    const ghostNote = soloGhost?.improved ? (soloGhost.best ? ' · ghost updated' : ' · ghost ready for rematch') : '';
    flash('Finished · ' + formatTime(race.result.time) + (saved.improved ? ' · best time!' : '') + ghostNote, 'gold', 'race');
    if (el.open) drawRace();
  }
  function startCountdown() {
    if (!race || race.phase !== 'ready') return;
    if (awaitingInvite || session.pending) return;
    if (session.heat) {
      if (session.heat.host === g.link.id && !session.action('start')) flash('Could not send the start. Try again.', 'bad');
      return;
    }
    if (el.open) el.close();
    clearKeys();
    if (race.start()) {
      const key = ghostKey(areaKey(g.region.lat, g.region.lon), race.course);
      soloGhost = { key, best: loadGhost(key), recorder: ghostRecorder(race.course) };
      soloGhost.recorder.sample(0, st.pos.x, st.pos.z, ground(st.pos.x, st.pos.z), st.h);
      raceStatus(1); flash(soloGhost.best ? 'Race starts in 3… · Solo best ghost' : 'Race starts in 3…', 'gold', 'race');
    }
  }
  function raceTick() {
    if (!race) return;
    const now = raceNow();
    const before = race.phase, phase = race.update(now, st.pos.x, st.pos.z);
    if (before === 'countdown' && phase === 'racing') { flash('GO!', 'gold', 'race'); sound.chime('coin'); }
    if (soloGhost && !race.shared && (phase === 'racing' || (phase === 'finished' && !raceRecorded))) {
      const { key, best, recorder } = soloGhost, time = race.timeAt(now);
      const beforeSplit = recorder.split;
      const y = Number.isFinite(g.carY) ? g.carY : ground(st.pos.x, st.pos.z);
      const run = recorder.sample(time, st.pos.x, st.pos.z, y, st.h, race.result?.time);
      if (beforeSplit === null && recorder.split !== null && best?.split != null) {
        const gap = recorder.split - best.split;
        const label = Math.abs(gap) < 0.05 ? 'Level with ghost' : Math.abs(gap).toFixed(1) + ' s ' + (gap < 0 ? 'ahead' : 'behind');
        flash('Halfway · ' + label, gap <= 0 ? 'good' : '', 'race-split');
      }
      if (run) soloGhost.improved = saveGhost(key, run);
    }
    if (phase === 'finished' && !raceRecorded) finishRace();
  }
  function raceStatus(dt) {
    $('actions').classList.toggle('in-race', !!race); // (the race's own button and card replace Start delivery)
    if (!race) { $('raceStatus').hidden = true; $('raceStartButton').hidden = true; return; }
    if ((raceStatusClock -= dt) > 0) return; raceStatusClock = 0.08;
    const board = raceStandings(), rank = board.findIndex(r => r.me) + 1, total = board.length, area = areaKey(g.region.lat, g.region.lon), waiting = awaitingInvite || session.pending || (session.heat && session.heat.host !== g.link?.id);
    let stage, detail;
    if (race.phase === 'ready') {
      stage = 'Ready';
      detail = (awaitingInvite || session.pending ? 'Joining the heat…' : waiting ? 'Waiting for the host' : 'Start when you are ready') + (total > 1 ? ' · ' + total + ' racers' : '');
    } else if (race.phase === 'countdown') { stage = 'Start in ' + Math.ceil(race.remainingAt()); detail = race.course.name; }
    else if (race.phase === 'racing') {
      const left = Math.max(0, Math.round(race.course.metres - progressOn(race.course, st.pos.x, st.pos.z).along));
      stage = formatTime(race.timeAt()); detail = (total > 1 && board.every(r => r.done || r.left || r.along !== null) ? 'P' + rank + ' of ' + total + ' · ' : '') + left + ' m to go';
    } else {
      stage = 'Finished · ' + formatTime(race.result.time); detail = (total > 1 ? 'P' + rank + ' of ' + total + ' · ' : '') + 'best ' + formatTime(bestOf(raceBests, area, race.course) ?? race.result.time);
    }
    $('raceStage').textContent = stage; $('raceDetail').textContent = detail; $('raceStatus').hidden = false;
    $('raceStartButton').hidden = race.phase !== 'ready' || !!waiting;
    $('raceStartLabel').textContent = 'Start race';
  }
  function clearInviteParams() {
    const url = new URL(location.href);
    if (!url.searchParams.has('race') && !url.searchParams.has('host')) return;
    url.searchParams.delete('race'); url.searchParams.delete('host'); url.searchParams.delete('heat');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  }
  function startRace(course, invited = false) {
    if (!course) return;
    if (g.taxiActive) { flash('Finish or cancel the taxi fare first'); return; }
    leaveParking();
    if (!invited) clearInviteParams(); // (a new race, not the one in an old link)
    if (g.delivery.target) { g.delivery.toggle(st.pos.x, st.pos.z, st.h); flash('Delivery cancelled for the race', ''); }
    clearKeys();
    raceUi.hide();
    soloGhost = null;
    race = createRace(course);
    raceRecorded = false;
    raceViewFor().show(course);
    placeOnGrid(course, 0);
    if (!g.started) begin(false);
    raceStatus(1);
    if (el.open) drawRace(); // (picking a course from the panel lands on its ready screen)
    if (invited && inviteHeat) {
      awaitingInvite = inviteHeat;
      raceStatus(1);
      tryInvite();
    } else flash(invited ? 'Course invite opened for a solo run' : 'Race ready', 'good', 'race');
  }
  function leaveRace(silent) {
    if (!race) return;
    awaitingInvite = null;
    session.leave();
    clearInviteParams();
    soloGhost = null; race = null; raceRecorded = false;
    raceView?.clear(); raceUi.hide();
    $('raceStatus').hidden = true; $('raceStartButton').hidden = true;
    if (!silent) flash('Race left');
    if (el.open) drawRace();
  }
  function copyRaceInvite() {
    if (!race || !session.heat) return;
    copyText(inviteUrl(location.href, race.course, g.username, session.heat.heat), 'Race invite copied', 'invite');
  }
  const raceUi = racePanel($('raceBody'), {
    start: i => { const c = coursesHere()[i]; if (c) startRace(c); },
    custom: () => { if (raceCustom.course) startRace(raceCustom.course); },
    setStart: () => {
      raceCustom.a = { x: st.pos.x, z: st.pos.z, h: st.h, name: roadName(st.pos.x, st.pos.z) };
      raceCustom.course = customCourse();
      flash(raceCustom.course ? 'Start set · now set the finish' : 'Start set · drive to a road and set the finish', 'good');
      drawRace();
    },
    setFinish: () => {
      raceCustom.b = { x: st.pos.x, z: st.pos.z, h: st.h, name: roadName(st.pos.x, st.pos.z) };
      raceCustom.course = customCourse();
      flash(raceCustom.course ? 'Finish set · ' + Math.round(raceCustom.course.metres) + ' m by road' : 'No road route between those two points', raceCustom.course ? 'good' : 'bad');
      drawRace();
    },
    leave: () => { leaveRace(); drawRace(); },
    again: () => {
      if (session.heat) {
        if (!session.action('rematch')) flash('Could not send your rematch vote', 'bad');
      } else if (race) startRace(race.course);
    },
    host: hostRace,
    solo: () => { awaitingInvite = null; session.leave(); clearInviteParams(); startCountdown(); },
    go: startCountdown,
    invite: copyRaceInvite
  });
  function drawRace() {
    const racers = raceStandings();
    if (race?.phase === 'ready') {
      racers.sort((a, b) => a.slot - b.slot);
      for (const racer of racers) {
        if (racer.me) {
          racer.carId = carId;
          racer.engineBonus = Math.round((g.tuning.power - 1) * 100);
        } else {
          const design = remote.designFor(racer.id);
          if (design !== undefined) racer.carId = CARS[lookOf(design).type]?.id;
        }
      }
    }
    raceUi.draw({
      courses: coursesHere(), bests: raceBests, area: areaKey(g.region.lat, g.region.lon), custom: raceCustom, racers,
      race: race && { course: race.course, phase: race.phase, remaining: race.remainingAt(), time: race.timeAt(), result: race.result, splits: soloGhost?.splits, shared: !!session.heat, canHost: !!g.link?.raceCapable,
        isHost: session.heat?.host === g.link?.id, pending: !!awaitingInvite || session.pending }
    });
  }
  function openRace() { if (paused()) return; if (g.pendingPayment) collectPayment(); clearKeys(); drawRace(); el.showModal(); }
  $('raceButton').onclick = () => { openRace(); $('raceButton').blur(); };
  $('raceStartButton').onclick = () => { startCountdown(); $('raceStartButton').blur(); };
  function follow(dt, dim) { // after the move: finish, then place the ghost and route arrows
    if (!race) return;
    raceTick();
    const replay = race.phase === 'racing' && soloGhost?.best ? ghostAt(soloGhost.best, race.timeAt()) : null;
    raceViewFor().update(st.pos.x, st.pos.z, dt, dim, race.phase, replay);
  }
  function newRegion() { // a race belongs to the area it was planned in: crossing ends it, and the next area gets its own courses
    leaveRace(true); raceCourses = null; raceCourseMap = null; raceView = null; raceViewMap = null;
    raceCustom = { a: null, b: null, course: null }; $('raceStatus').hidden = true; $('raceStartButton').hidden = true;
  }
  function openInvite(invite) { // a race link: join the host's course, on its start line, waiting (or ready to follow them)
    raceCustom = {
      a: { ...invite.a, name: roadName(invite.a.x, invite.a.z) },
      b: { ...invite.b, name: roadName(invite.b.x, invite.b.z) }, course: null
    };
    raceCustom.course = customCourse();
    if (raceCustom.course) { if (!g.started) begin(false); startRace(raceCustom.course, true); }
    else flash('That race invite does not fit the streets here', 'bad');
  }
  return { get race() { return race; }, get bests() { return raceBests; }, session, tick: raceTick, follow, status: raceStatus, view: raceViewFor, draw: drawRace, open: openRace, leave: leaveRace, tryInvite, newRegion, openInvite, reset: resetOnRoute };
}
