// MOON の月の計算（web/themes/moon_astro.js）が、わかっている満月・新月・半月と合うか（node --test tests/moon.test.mjs）
import test from 'node:test';
import assert from 'node:assert/strict';
import { moonState } from '../web/themes/moon_astro.js';

const TOKYO = [35.68, 139.77];

test('満月（2024-01-25 17:54 UTC）は、ほぼ全部が輝く', () => {
  const m = moonState(new Date('2024-01-25T17:54:00Z'), ...TOKYO);
  assert.ok(m.fraction > 0.99, String(m.fraction));
  assert.ok(Math.abs(m.phase - 0.5) < 0.02, String(m.phase));
});

test('新月（2024-01-11 11:57 UTC）は、ほぼ輝かない', () => {
  const m = moonState(new Date('2024-01-11T11:57:00Z'), ...TOKYO);
  assert.ok(m.fraction < 0.01, String(m.fraction));
});

test('上弦（2024-01-18 03:53 UTC）は半分で満ちていく、下弦（2024-02-02 23:18 UTC）は半分で欠けていく', () => {
  const a = moonState(new Date('2024-01-18T03:53:00Z'), ...TOKYO),
    b = moonState(new Date('2024-02-02T23:18:00Z'), ...TOKYO);
  assert.ok(Math.abs(a.fraction - 0.5) < 0.04 && a.phase < 0.5, JSON.stringify(a));
  assert.ok(Math.abs(b.fraction - 0.5) < 0.04 && b.phase > 0.5, JSON.stringify(b));
});

test('夕方の上弦の月（東京 2024-01-18 18:00）は、輝く側が西（画面の右）を向く', () => {
  const m = moonState(new Date('2024-01-18T09:00:00Z'), ...TOKYO);
  // 画面での輝く側の向き（x）は -sin(limb)。右が正
  assert.ok(-Math.sin(m.limb) > 0.5, String(m.limb));
  assert.ok(m.alt > 0, '空の上にある');
});
