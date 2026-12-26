// 景色の時刻（web/themes/daylight.js）が、東京の日の出・日の入り・南中と合うか（node --test tests/daylight.test.mjs）
import test from 'node:test';
import assert from 'node:assert/strict';
import './setup.mjs';
import { daylight, grade, DAY_PM } from '../web/themes/daylight.js';

test('東京の冬至近く（2026-12-14）: 南中 11:39 ごろは約 31°、日の入り 16:29 ごろは地平線、午前と午後を見分ける', () => {
  const noon = daylight(new Date('2026-12-14T02:39:00Z')),
    set = daylight(new Date('2026-12-14T07:29:00Z')),
    rise = daylight(new Date('2026-12-13T21:43:00Z'));
  assert.ok(Math.abs(noon.alt - 31.3) < 1, String(noon.alt));
  assert.ok(Math.abs(set.alt + 0.8) < 1, String(set.alt));
  assert.ok(Math.abs(rise.alt + 0.8) < 1, String(rise.alt));
  assert.equal(set.am, false);
  assert.equal(rise.am, true);
});

test('表の引き方: 端の外は端の行、あいだは直線でつなぐ', () => {
  assert.deepEqual(grade(DAY_PM, 40).mul, [255, 255, 255]);
  assert.deepEqual(grade(DAY_PM, -40).mul, DAY_PM[0][1].mul);
  const k = grade(
    [
      [0, { a: 0, b: [0, 10] }],
      [10, { a: 1, b: [10, 30] }]
    ],
    5
  );
  assert.equal(k.a, 0.5);
  assert.deepEqual(k.b, [5, 20]);
});
