/* 13 の起動の名前が重ならず、流れている途中で段が変わらないこと */
import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { nameRows } from '../web/widgets/live.js';

const W = 600,
  at = (bursts, now) =>
    bursts
      .filter(b => b.t <= now && b.t > now - 60)
      .map(b => ({ key: b, x: Math.min(4 + (W - 8) * (1 - (now - b.t) / 60) + 3, W - 4 - b.w), w: b.w }));

for (const [every, all] of [
  [4, true], // ふつうの混み具合: 全部の名前が出る
  [2.5, false] // いちばん混むとき（知らせの間隔の下限）: 入らない名前は、空くまで出さない
])
  test(`13: ${every} 秒ごとに起動が続いても、名前は重ならず、出たあとは段が変わらない`, () => {
    const bursts = Array.from({ length: 40 }, (_, i) => ({ t: i * every, w: 45 + (i % 3) * 15 })),
      memo = new WeakMap(),
      first = new Map();
    for (let now = 0; now < 40 * every; now += 0.05) {
      const items = at(bursts, now),
        rows = nameRows(items, 5, memo);
      items.forEach((a, i) => {
        if (all) assert.ok(rows[i] >= 0, `出ていない ${now}`);
        if (rows[i] < 0) return assert.ok(!first.has(a.key), `出たあとに消えた ${now}`);
        if (!first.has(a.key)) first.set(a.key, rows[i]);
        assert.equal(rows[i], first.get(a.key));
        for (let j = 0; j < i; j++)
          if (rows[j] === rows[i]) assert.ok(items[j].x + items[j].w <= a.x || a.x + a.w <= items[j].x, `重なり ${now}`);
      });
    }
    assert.ok(first.size >= 38, `一度も出ない名前が多い ${first.size}`);
  });

test('13: 段が足りない名前は出さない。段が減っても重ねない', () => {
  const k = [{}, {}, {}],
    items = k.map((key, i) => ({ key, x: i * 5, w: 50 })),
    memo = new WeakMap();
  assert.deepEqual(nameRows(items, 3, memo), [0, 1, 2]);
  assert.deepEqual(nameRows(items, 1, memo), [0, -1, -1]);
});
