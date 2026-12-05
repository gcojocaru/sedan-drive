import test from 'node:test';
import assert from 'node:assert/strict';
import { treeShape, leafSeason, treeAt, TREE_H } from '../tree-kinds.js';

test('a mapped height sets the size, kept within sense', () => {
  assert.equal(treeShape({ height: '19' }).size, 19 / TREE_H);
  assert.equal(treeShape({ height: '2' }).size, 0.3);
  assert.equal(treeShape({ height: '45' }).size, 3);
  assert.equal(treeShape({ height: 'tall' }).size, null);
  assert.equal(treeShape({ height: '200' }).size, null);
  assert.equal(treeAt(0, 0, treeShape({}), 'leaf', 1.1)[2], 1.1); // untagged: the caller's size
});

test('the genus and cultivar set the crown', () => {
  assert.ok(treeShape({ genus: 'Platanus' }).wide > 1);
  assert.ok(treeShape({ species: 'Carpinus betulus Fastigiata' }).wide < 0.5);
  const cypress = treeShape({ genus: 'Cupressus', species: 'Cupressus sempervirens' });
  assert.ok(cypress.conifer && cypress.wide < 0.5);
  assert.equal(treeShape({ species: 'Platanus × hispanica' }).wide, treeShape({ genus: 'Platanus' }).wide); // genus read from the species
  const cherry = treeAt(0, 0, treeShape({ genus: 'Prunus' }), 'leaf', 1);
  assert.ok(cherry[2] < 0.7);
  const tall = treeAt(0, 0, treeShape({ height: '28' }), 'leaf', 1), short = treeAt(0, 0, treeShape({ height: '9.5' }), 'leaf', 1);
  assert.ok(tall[4] < short[4]); // a tall tree's crown isn't as wide as it is tall
});

test('which trees drop their leaves', () => {
  assert.equal(treeShape({ leaf_type: 'broadleaved' }, 48.9).deciduous, true);
  assert.equal(treeShape({ leaf_type: 'broadleaved' }, 10).deciduous, false); // the tropics
  assert.equal(treeShape({ leaf_type: 'broadleaved' }, 34).deciduous, false); // Los Angeles
  assert.equal(treeShape({ leaf_type: 'broadleaved' }, 35.7).deciduous, true); // Tokyo
  assert.equal(treeShape({ leaf_type: 'broadleaved' }, -33.9).deciduous, false); // Sydney
  assert.equal(treeShape({ leaf_type: 'needleleaved' }, 48.9).deciduous, false);
  assert.equal(treeShape({ leaf_cycle: 'evergreen', leaf_type: 'broadleaved' }, 48.9).deciduous, false);
  assert.equal(treeShape({ leaf_cycle: 'deciduous' }, 10).deciduous, true);
  assert.equal(treeShape({ genus: 'Olea' }, 41.9).deciduous, false);
  assert.equal(treeShape({ species: 'Quercus ilex' }, 41.9).deciduous, false);
  assert.equal(treeShape({ species: 'Quercus robur' }, 41.9).deciduous, true);
});

test('the season by date and hemisphere', () => {
  const d = m => new Date(2026, m, 15);
  assert.equal(leafSeason(48.9, d(11)), 'bare');
  assert.equal(leafSeason(48.9, d(2)), 'bare');
  assert.equal(leafSeason(36, d(2)), 'leaf'); // shorter winters further south
  assert.equal(leafSeason(48.9, d(9)), 'autumn');
  assert.equal(leafSeason(48.9, d(6)), 'leaf');
  assert.equal(leafSeason(-33.9, d(6)), 'bare'); // July is winter in the south
  assert.equal(leafSeason(-33.9, d(3)), 'autumn');
  assert.equal(leafSeason(1.3, d(0)), 'leaf');
});

test('the model and tint each tree is drawn with', () => {
  const plane = treeShape({ genus: 'Platanus', leaf_type: 'broadleaved' }, 48.9), pine = treeShape({ leaf_type: 'needleleaved' }, 48.9);
  assert.equal(treeAt(0, 0, plane, 'leaf', 1)[3], 0);
  assert.equal(treeAt(0, 0, plane, 'bare', 1)[3], 2);
  assert.equal(treeAt(0, 0, pine, 'bare', 1)[3], 1);
  assert.equal(treeAt(0, 0, plane, 'autumn', 1)[5], 1);
  assert.equal(treeAt(0, 0, pine, 'autumn', 1)[5], 0);
  assert.equal(treeAt(0, 0, treeShape({ genus: 'Olea' }, 41.9), 'bare', 1)[3], 0); // an evergreen keeps its leaves
});
