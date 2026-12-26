// FLOWER 07 の虫の飛び方（web/themes/flower_fly.js）
import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeFlier, stepFlier, sendTo, leave, toWorld, toScreen, pickSpot, HOR } from '../web/themes/flower_fly.js';
import { gust } from '../web/themes/flower_sway.js';
import { ITEMS } from '../web/themes/flower/sway_spots.js';

const src = readFileSync(new URL('../web/themes/flower.js', import.meta.url), 'utf8');
const SPEC = new Function('return ' + src.match(/const FLIER = (\{[\s\S]*?\n\});/)[1])();
const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const view = [0, 0, 772, 675],
  spots = ITEMS.filter(o => o.land).map(o => ({ n: o.n, x: o.land[0], y: o.land[1], s: o.s })),
  env = { view, spots, busy: () => false };

test('画面の場所と奥行きは、行って戻すと同じ。奥ほど小さく、地平線に寄る', () => {
  const p = toScreen(toWorld(200, 450, 0.8));
  [200, 450, 0.8].forEach((v, i) => assert.ok(Math.abs(p[i] - v) < 1e-9));
  const [X, Y, Z] = toWorld(200, 500, 1),
    far = toScreen([X, Y, Z * 3]);
  assert.ok(far[2] < 0.34 && far[1] < 500 && far[1] > HOR);
});

for (const [name, spec] of Object.entries(SPEC))
  test(name + '：30 分飛ばすと、手前も奥も左右も飛び、違う花にとまって長く吸い、窓の外へも出入りする', () => {
    const R = rnd(11),
      f = makeFlier(name, spec, R),
      seen = new Set();
    let near = 0,
      far = 0,
      left = 0,
      right = 0,
      sit = 0,
      jump = 0,
      away = 0;
    for (let i = 0; i < 54000; i++) {
      const [x, y, s] = [f.x, f.y, f.s];
      const was = f.mode;
      stepFlier(f, 1 / 30, env, R);
      if (was === 'away' || f.mode === 'away') {
        away++;
        continue;
      }
      assert.ok(Number.isFinite(f.x + f.y + f.s));
      if (f.mode !== 'leave' && f.t > 3) assert.ok(f.x > -20 && f.x < 792 && f.y > 220 && f.y < 700, `${f.x},${f.y}`);
      assert.ok(f.s >= spec.s[0] * 0.9 && f.s <= spec.s[1] * 1.1);
      jump = Math.max(jump, Math.hypot(f.x - x, f.y - y) / Math.max(s, f.s));
      if (f.s > 0.75) near++;
      if (f.s < 0.45) far++;
      if (f.x < 300) left++;
      if (f.x > 470) right++;
      if (f.mode === 'perch') {
        sit++;
        seen.add(f.spot);
      }
    }
    for (const [k, v] of Object.entries({ near, far, left, right })) assert.ok(v > 2000, `${k} ${v}`);
    assert.ok(seen.size >= 10, `とまった花 ${seen.size}`);
    assert.ok(sit / (54000 - away) > 0.35, `とまっていた割合 ${sit / (54000 - away)}`);
    assert.ok(away > 1500 && away < 30000, `窓の外 ${away}`);
    assert.ok(jump < 16, `1 コマで飛んだ距離 ${jump}`);
  });

test('花は近いほうから選び、ほかの虫がいる花・さっきの花は選ばない', () => {
  const f = makeFlier('bee', SPEC.bee, rnd(3)),
    cos0 = spots.find(q => q.n === 'cos0');
  Object.assign(f, { p: toWorld(cos0.x, cos0.y, cos0.s), last: 'cos0' });
  const R = rnd(5),
    got = new Set();
  for (let i = 0; i < 300; i++) got.add(pickSpot(f, spots, n => n === 'cos1', R).n);
  assert.ok(!got.has('cos0') && !got.has('cos1'));
  assert.ok(got.size <= 4 && got.size >= 3);
  assert.equal(
    pickSpot(f, spots, () => true, R),
    null
  );
});

test('とまっている間は、揺れる花について動く。花が見えなくなったら飛び立つ', () => {
  const R = rnd(9),
    f = makeFlier('bee', SPEC.bee, R),
    q = { n: 'cos0', x: 185, y: 450, s: 1 };
  sendTo(f, q);
  for (let i = 0; i < 900 && f.mode !== 'perch'; i++) stepFlier(f, 1 / 30, { ...env, spots: [q] }, R);
  assert.equal(f.mode, 'perch');
  for (let i = 0; i < 60; i++) stepFlier(f, 1 / 30, { ...env, spots: [{ ...q, x: 185 + Math.sin(i / 9) * 5 }] }, R);
  assert.ok(Math.abs(f.x - (185 + Math.sin(59 / 9) * 5)) < 0.1);
  stepFlier(f, 1 / 30, { ...env, spots: [] }, R);
  assert.equal(f.mode, 'fly');
});

test('野原にいる虫は、決めた数まで。こみ合っているあいだは、窓の外で待つ', () => {
  const R = rnd(21),
    all = ['bee', 'white', 'white', 'swallow', 'carpenter', 'dragon', 'copper', 'moth', 'damsel'].map((n, i) =>
      makeFlier(n + i, SPEC[n], R, i > 2 ? 5 : 0)
    );
  const seen = new Set();
  let quiet = 0;
  for (let i = 0; i < 36000; i++) {
    for (const f of all) {
      const crowd = all.filter(q => q.mode !== 'away').length;
      stepFlier(f, 1 / 30, { ...env, crowd, most: 3, busy: (n, me) => all.some(q => q !== me && q.spot === n) }, R);
    }
    const on = all.filter(q => q.mode !== 'away');
    assert.ok(on.length <= 3);
    if (!on.length) quiet++;
    on.forEach(q => seen.add(q.name));
    const sit = on.filter(q => q.spot).map(q => q.spot);
    assert.equal(new Set(sit).size, sit.length); // 1 輪に 1 匹
  }
  assert.equal(seen.size, 9);
  assert.ok(quiet < 3600, `1 匹もいないコマ ${quiet}`);
});

test('窓の外へ向かった虫は、やがて見えなくなる', () => {
  const R = rnd(2),
    f = makeFlier('white', SPEC.white, R);
  leave(f, view, R);
  for (let i = 0; i < 1000 && f.mode !== 'away'; i++) stepFlier(f, 1 / 30, env, R);
  assert.equal(f.mode, 'away');
  assert.ok(f.x < 0 || f.x > 772);
});

test('風は、止む時と吹く時の両方がある', () => {
  const v = Array.from({ length: 6000 }, (_, i) => gust(i / 10)),
    calm = v.filter(x => x < 0.05).length / v.length,
    blow = v.filter(x => x > 0.6).length / v.length;
  assert.ok(calm > 0.2 && calm < 0.6, `止む ${calm}`);
  assert.ok(blow > 0.2 && blow < 0.6, `吹く ${blow}`);
});
