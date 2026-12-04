import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the driving game backlog has at least six distinct open tasks', () => {
  const backlog = readFileSync(new URL('../docs/solo-game-backlog.md', import.meta.url), 'utf8');
  const sections = backlog.split(/^## /m);
  const open = sections.find(section => section.startsWith('Open tasks in priority order\n'));
  assert.ok(open, 'Missing the open tasks section');
  const titles = Array.from(open.matchAll(/^- \[ \] \*\*([^*\n]+)\*\*/gm),
    match => match[1].trim().toLowerCase()).filter(Boolean);
  const distinct = new Set(titles);
  assert.equal(distinct.size, titles.length, 'Each open task needs a distinct title');
  assert.ok(distinct.size >= 6, 'Propose and rank replacement work to keep at least six open tasks');
});
