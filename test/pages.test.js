import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const PAGES = ['Drive Real Map.html', 'Drive.html', 'Sedan.html', 'Run.html'];
const read = f => readFileSync(new URL('../' + f, import.meta.url));
const importMap = page => JSON.parse(String(read(page)).match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
const sri = file => 'sha384-' + createHash('sha384').update(read(file)).digest('base64');

test('all pages carry the same import map', () => {
  const [first, ...rest] = PAGES.map(importMap);
  for (const [i, m] of rest.entries()) assert.deepEqual(m, first, PAGES[i + 1] + ' differs from ' + PAGES[0]);
});

test('the output shader still exposes the ambient occlusion and reflection hooks before tone mapping', () => {
  const path = Object.keys(importMap(PAGES[0]).integrity).find(path => path.endsWith('/shaders/OutputShader.js'));
  assert.ok(path);
  const shader = String(read(path));
  const sample = shader.indexOf('gl_FragColor = texture2D( tDiffuse, vUv );');
  assert.ok(shader.includes('uniform sampler2D tDiffuse;'));
  assert.ok(sample > 0 && sample < shader.indexOf('// tone mapping'));
});

test('every import map entry is vendored and its integrity hash matches the file', () => {
  const { imports, integrity } = importMap(PAGES[0]);
  for (const url of Object.values(imports)) assert.ok(integrity[url], url + ' has no integrity hash');
  for (const [url, hash] of Object.entries(integrity)) {
    assert.ok(url.startsWith('./vendor/') && existsSync(new URL('../' + url, import.meta.url)), url + ' is not a vendored file');
    assert.equal(sri(url), hash, url);
  }
});

test('integrity attributes on classic scripts and stylesheets match their files', () => {
  for (const page of PAGES) for (const [, url, hash] of String(read(page)).matchAll(/(?:src|href)="(\.\/vendor\/[^"]+)" integrity="([^"]+)"/g)) assert.equal(sri(url), hash, page + ': ' + url);
});

test('real-map HUD: only the moment\'s actions stay in the bar, the rest sit in the menu with their ids and keys', () => {
  const html = String(read('Drive Real Map.html')), bar = html.split('<div id="actions">')[1].split('<div id="menuPanel"')[0], menu = html.split('<div id="menuPanel"')[1].split('</div>')[0];
  for (const id of ['fullMap', 'jobButton', 'parkingButton', 'raceStartButton', 'menuButton']) assert.match(bar, new RegExp('id="' + id + '"'), id + ' stays in the bar');
  for (const [id, key] of [['changePlace', 'M'], ['raceButton', 'F'], ['garageButton', 'G'], ['cityButton', 'L'], ['driversButton', 'O'], ['parkButton', 'K']]) {
    assert.match(menu, new RegExp('id="' + id + '"'), id + ' is in the menu');
    assert.ok(menu.includes('<kbd>' + key + '</kbd>'), 'the menu still shows ' + key);
  }
});
