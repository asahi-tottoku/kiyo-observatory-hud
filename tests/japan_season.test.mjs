// JAPAN の季節の境目（web/themes/japan.js の seasonOf。node --test tests/japan_season.test.mjs）
import test from 'node:test';
import assert from 'node:assert/strict';
import './setup.mjs';
import { seasonOf } from '../web/themes/japan.js';

test('季節の境目: 3〜5 月春・6〜8 月夏・9 月〜12/20 秋・12/21〜2 月冬', () => {
  const at = (m, d, h = 0, mi = 0) => seasonOf(new Date(2026, m - 1, d, h, mi));
  assert.equal(at(2, 28, 23, 59), 'winter');
  assert.equal(at(3, 1), 'spring');
  assert.equal(at(5, 31, 23, 59), 'spring');
  assert.equal(at(6, 1), 'summer');
  assert.equal(at(8, 31, 23, 59), 'summer');
  assert.equal(at(9, 1), 'autumn');
  assert.equal(at(12, 20, 23, 59), 'autumn');
  assert.equal(at(12, 21), 'winter');
  assert.equal(at(1, 1), 'winter');
});
