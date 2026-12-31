import test from 'node:test';
import assert from 'node:assert/strict';
import { create, draw, attach, strip, bind, weightOf, reached } from '../dist/index.mjs';

const P = create({
  salt: 'demo', pools: [
    { name: 'night market', mode: 'redraw', items: [
      { entry: 'Ama', base: 40, mods: [{ when: { stat: 'bond.Ama', gte: 50 }, add: 20 }] },
      { entry: 'Old Anchor', base: 25, mods: [{ when: { prog: { main: { act: 3 } } }, mul: 0 }] },
      { entry: null, base: 35 }] },
    { name: 'dungeon room', mode: 'once', items: [{ entry: 'chest', base: 20 }, { entry: 'monster', base: 50 }, { entry: null, base: 30 }] },
    { name: 'rainy bookshop', mode: 'lock', line: 'main', items: [{ entry: 'regular', base: 60 }, { entry: 'stranger', base: 30 }, { entry: null, base: 10 }] },
    { name: 'back alley', mode: 'redraw', pity: { after: 3, add: 100, to: ['rare guest'] }, items: [{ entry: 'rare guest', base: 5 }, { entry: null, base: 95 }] }]
});
const tally = (q, n) => { const c = {}; for (let i = 0; i < n; i++) { const r = draw(P, {}, { pool: 'night market', seed: 's' + i, ...q }); c[r.hit || 'none'] = (c[r.hit || 'none'] || 0) + 1; } return c; };
const near = (got, want, tol) => Math.abs(got - want) <= tol;

/* The same keyword-matching the platform uses: keywords hit, and when selective, secondary keywords too. */
const fired = (LB, msgs) => (LB.entries || []).filter(e => { if (e.constant || e.disabled) return false; const o = e.matchOptions || {}, t = msgs.slice(-(o.scanDepth || 2)).join('\n').toLowerCase(), on = k => (Array.isArray(k) ? k : []).some(x => x && t.includes(String(x).toLowerCase())); return on(e.keywords) && (!o.selective || !(e.secondaryKeywords || []).length || on(e.secondaryKeywords)); });

test('weights hold over 10000 seeded draws (±2%)', () => {
  const n = 10000, c = tally({}, n);
  assert.ok(near(c['Ama'] / n, .40, .02) && near(c['Old Anchor'] / n, .25, .02) && near(c['none'] / n, .35, .02), JSON.stringify(c));
});
test('stat mod shifts the odds: bond 50+ gives Ama +20', () => {
  const n = 10000, c = tally({ stat: { bond: { Ama: 60 } } }, n);
  assert.ok(near(c['Ama'] / n, .50, .02), JSON.stringify(c));
});
test('prog mod can zero someone out: act 3 removes Old Anchor', () => {
  const c = tally({ prog: { main: { act: 3 } } }, 1000);
  assert.equal(c['Old Anchor'], undefined);
});
test('same seed, same result; missing seed still draws', () => {
  assert.equal(draw(P, {}, { pool: 'night market', seed: 'x7' }).hit, draw(P, {}, { pool: 'night market', seed: 'x7' }).hit);
  assert.notEqual(draw(P, {}, { pool: 'night market' }).hit, undefined);
});
test('once: the room is settled on first draw, even an empty one', () => {
  const r1 = draw(P, {}, { pool: 'dungeon room', seed: 'room1' });
  const r2 = draw(P, r1.S, { pool: 'dungeon room', seed: 'a very different seed' });
  assert.equal(r2.hit, r1.hit); assert.equal(r2.held, true);
});
test('lock: the branch stays for the whole act, unlocks when the act changes', () => {
  const p1 = { main: { act: 1 } }, p2 = { main: { act: 2 } };
  const r = draw(P, {}, { pool: 'rainy bookshop', seed: 'night1', prog: p1 });
  for (let i = 0; i < 10; i++) { const x = draw(P, r.S, { pool: 'rainy bookshop', seed: 're' + i, prog: p1 }); assert.equal(x.hit, r.hit); assert.equal(x.held, true); }
  const seeds = [...Array(99)].map((_, i) => 'n' + i);
  assert.ok(seeds.some(s => { const x = draw(P, r.S, { pool: 'rainy bookshop', seed: s, prog: p2 }); return !x.held && x.hit !== r.hit; }));
});
test('attach: lock codes ride along within the act, vanish after it; strip removes them', () => {
  const p1 = { main: { act: 1 } }, seeds = [...Array(99)].map((_, i) => 'k' + i);
  const r = draw(P, {}, { pool: 'rainy bookshop', seed: seeds.find(s => draw(P, {}, { pool: 'rainy bookshop', seed: s, prog: p1 }).hit != null), prog: p1 });
  const t = attach(P, r.S, { said: 'I walk in', prog: p1 });
  assert.ok(t.includes('〔遇·'));
  assert.equal(attach(P, r.S, { said: 'I walk in', prog: { main: { act: 2 } } }), 'I walk in');
  assert.equal(strip(t), 'I walk in');
});
test('pity: weight math stacks per miss past the threshold', () => {
  assert.equal(weightOf({ entry: 'rare guest', base: 5 }, {}, (4 - 3 + 1) * 100), 205);
});
test('pity never revives an item whose weight reached zero', () => {
  const dead = { entry: 'the departed', base: 5, mods: [{ when: { prog: { main: { act: 3 } } }, mul: 0 }] };
  assert.equal(weightOf(dead, { prog: { main: { act: 3 } } }, 999), 0);
  const Q = create({ salt: 'demo', pools: [{ name: 'grave alley', mode: 'redraw', pity: { after: 3, add: 100, to: ['the departed'] }, items: [dead, { entry: null, base: 95 }] }] });
  let S = {};
  for (let i = 0; i < 200; i++) { const r = draw(Q, S, { pool: 'grave alley', seed: 'g' + i, prog: { main: { act: 3 } } }); S = r.S; assert.notEqual(r.hit, 'the departed'); }
});
test('pity keeps long dry streaks short (1000 rounds)', () => {
  const longest = (proj, pool) => { let S = {}, cur = 0, max = 0; for (let i = 0; i < 1000; i++) { const r = draw(proj, S, { pool, seed: 'p' + i }); S = r.S; cur = r.hit ? 0 : cur + 1; if (cur > max) max = cur; } return max; };
  const noPity = create({ salt: 'demo', pools: [{ name: 'plain alley', mode: 'redraw', items: [{ entry: 'rare guest', base: 5 }, { entry: null, base: 95 }] }] });
  const withP = longest(P, 'back alley'), without = longest(noPity, 'plain alley');
  assert.ok(withP < without && withP <= 8, withP + ' vs ' + without);
});
test('bind swaps pool keywords for per-card codes and turns semantic recall off', () => {
  const LB = { entries: [
    { name: 'Ama', keywords: ['Ama', 'noodle stand'], content: 'noodle seller, secretly a retired thief' },
    { name: 'Old Anchor', keywords: ['Old Anchor'], content: 'retired sailor' },
    { name: 'mayor', keywords: ['mayor'], content: 'not in any pool, untouched' },
    { name: 'chest', keywords: ['chest'], content: 'constant entries cannot hide', constant: true }] };
  const B = bind(LB, P);
  assert.equal(B.done.length, 2);
  assert.deepEqual(B.lorebook.entries[2].keywords, ['mayor']);
  assert.deepEqual(B.bad, [3]);
  assert.ok(B.missing.includes('monster'));
  assert.equal(B.lorebook.entries[0].semanticRecall, false);
  assert.equal(B.lorebook.entries[0].matchOptions.scanDepth, 1);
});
test('names no longer fish entries out; only the drawn code loads, and only its own entry', () => {
  const LB = { entries: [{ name: 'Ama', keywords: ['Ama'], content: 'x' }, { name: 'Old Anchor', keywords: ['Old Anchor'], content: 'y' }] };
  const B = bind(LB, P);
  assert.equal(fired(B.lorebook, ['Ama and Old Anchor, anyone here?']).length, 0);
  let r, i = 0; do { r = draw(P, {}, { pool: 'night market', seed: 'f' + i++ }); } while (!r.hit && i < 99);
  const hits = fired(B.lorebook, ['strolling the market\n' + r.code]);
  assert.equal(hits.length, 1); assert.equal(hits[0].name, r.hit);
});
test('codes are stable per salt and all change with it', () => {
  assert.equal(create({ salt: 'demo' }).codeOf('Ama'), P.codeOf('Ama'));
  assert.notEqual(create({ salt: 'other card' }).codeOf('Ama'), P.codeOf('Ama'));
});
test('bad input never throws: unknown pool, empty definition, empty lorebook', () => {
  assert.equal(draw(P, null, { pool: 'no such pool' }).hit, null);
  assert.equal(draw(create({}), {}, { pool: 'night market' }).hit, null);
  const b = bind(null, P); assert.equal(b.done.length, 0); assert.ok(b.missing.length >= 7);
  assert.equal(reached(null, { main: { act: 1 } }), false);
});
test('a pool whose weights all reach zero draws nothing and charges no pity', () => {
  const Z = create({ pools: [{ name: 'dead town', mode: 'redraw', items: [{ entry: 'a', base: 0 }] }] });
  const r = draw(Z, {}, { pool: 'dead town', seed: 1 });
  assert.equal(r.hit, null); assert.equal(r.S.miss['dead town'], undefined);
});
