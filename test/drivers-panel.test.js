import test from 'node:test';
import assert from 'node:assert/strict';
import { driverStatus, nearbyDrivers } from '../drivers-panel.js';

test('nearby drivers: nearest first, readable names, only what is where it should be', () => {
  const cars = [
    { id: 1, username: 'Alice', x: 30, z: 40 }, // 50 m
    { id: 2, username: '', x: 0, z: -10 }, // 10 m, unnamed
    { id: 3, username: 'Bob', x: 300, z: 400 }, // 500 m
    { id: 4, username: 'Nowhere' }, // no place: left out
    { id: 5, username: 'Off map', x: NaN, z: 5 }
  ];
  const near = nearbyDrivers(cars, 0, 0, 2);
  assert.deepEqual(near.map(d => [d.id, d.name, Math.round(d.metres)]), [[2, 'Driver', 10], [1, 'Alice', 50]]);
  assert.equal(nearbyDrivers(cars, 0, 0).length, 3);
  assert.deepEqual(nearbyDrivers(null, 0, 0), []);
});

test('the status words the connection, and knows when the game has not started yet', () => {
  assert.equal(driverStatus({ online: false }).tone, 'off');
  assert.equal(driverStatus({ online: true, started: false }).tone, 'ready');
  assert.equal(driverStatus({ online: true, status: 'connecting' }).tone, 'connecting');
  assert.equal(driverStatus({ online: true, status: 'offline' }).tone, 'offline');
  assert.match(driverStatus({ online: true, status: 'online' }).title, /no one nearby/);
  assert.match(driverStatus({ online: true, status: 'online', nearby: 2 }).title, /2 drivers nearby/);
  assert.match(driverStatus({ online: true, status: 'online', nearby: 1 }).title, /1 driver nearby/);
  assert.match(driverStatus({ online: true, status: 'online', nearby: 1 }).detail, /invite link/);
});
