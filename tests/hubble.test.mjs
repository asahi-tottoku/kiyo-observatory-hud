// テーマ HUBBLE の空の計算（web/themes/hubble_sky.js）を、知られた値で確かめる
import test from 'node:test';
import assert from 'node:assert/strict';
import { eq2gal, sunEq, sep, dl, northTilt, smallCircle, SUN_AVOID } from '../web/themes/hubble_sky.js';
import { NEB, MARK } from '../web/themes/hubble_data.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} と ${b}`);

test('銀河の中心と北銀極', () => {
  const [l, b] = eq2gal(266.405, -28.936); // いて座 A*
  near(Math.abs(dl(l, 0)), 0, 0.1, 'l');
  near(b, 0, 0.1, 'b');
  near(eq2gal(192.85948, 27.12825)[1], 90, 1e-6, '北銀極');
});

test('よく知られた星雲の銀河座標', () => {
  const [l, b] = eq2gal(83.82, -5.39); // オリオン大星雲 l≈209.0 b≈-19.4
  near(l, 209.0, 0.3, 'M42 l');
  near(b, -19.4, 0.3, 'M42 b');
  const [l2, b2] = eq2gal(350.85, 58.82); // カシオペヤ座A l≈111.7 b≈-2.1
  near(l2, 111.7, 0.3, 'Cas A l');
  near(b2, -2.1, 0.3, 'Cas A b');
});

test('太陽：春分と夏至', () => {
  const [ra, de] = sunEq(Date.UTC(2026, 2, 20, 14, 46)); // 2026 年の春分
  near(Math.abs(dl(ra, 0)), 0, 0.2, '春分の赤経');
  near(de, 0, 0.1, '春分の赤緯');
  near(sunEq(Date.UTC(2026, 5, 21, 8, 24))[1], 23.44, 0.05, '夏至の赤緯');
});

test('角度・差・小円', () => {
  near(sep(0, 0, 90, 0), 90, 1e-9, '赤道上 90°');
  near(sep(10, 89, 190, 89), 2, 1e-6, '極をまたぐ');
  assert.equal(dl(350, 10), -20);
  assert.equal(dl(10, 350), 20);
  for (const [l, b] of smallCircle(30, 40, SUN_AVOID, 24)) near(sep(l, b, 30, 40), SUN_AVOID, 1e-6, '小円の半径');
});

test('天の北のかたむき：東は北から左回りに 90°（空を内側から見た向き）', () => {
  for (const [ra, de] of [
    [266.4, -28.9],
    [83.8, -5.4],
    [311.4, 31.0],
    [350.2, 61.2]
  ]) {
    const [l0, b0] = eq2gal(ra, de),
      [l1, b1] = eq2gal(ra + 0.01 / Math.cos((de * Math.PI) / 180), de),
      east = (Math.atan2(dl(l1, l0) * Math.cos((b0 * Math.PI) / 180), b1 - b0) * 180) / Math.PI;
    near(Math.abs(dl(east, northTilt(ra, de) + 90)), 0, 0.5, `東の向き ${ra}`);
  }
});

test('星雲の表：値の範囲', () => {
  for (const n of [...NEB, ...MARK]) {
    assert.ok(n.ra >= 0 && n.ra < 360 && Math.abs(n.de) <= 90, n.id);
    assert.ok(n.ly > 100 && n.ly < 3e5, n.id);
  }
  for (const n of NEB) assert.ok(n.fov[0] > 0 && n.fov[1] > 0 && n.credit && n.file, n.id);
});

/* 惑星と月の位置（web/themes/hubble_planets.js）。知られた日の位置（衝のころの赤経・赤緯）と比べる */
test('惑星の位置：衝のころ', async () => {
  const { planetEq, arcsec } = await import('../web/themes/hubble_planets.js');
  const chk = (id, ms, h, de, tol) => {
    const [ra, d] = planetEq(id, ms);
    near(Math.abs(dl(ra, h * 15)), 0, tol, id + ' 赤経');
    near(d, de, tol, id + ' 赤緯');
  };
  chk('mars', Date.UTC(2018, 6, 27), 20.53, -25.5, 0.3); // 2018-07-27 の衝（20h32m・-25.5°）
  chk('jupiter', Date.UTC(2019, 5, 10), 17.23, -22.4, 0.3); // 2019-06-10 の衝（17h14m・-22.4°）
  chk('saturn', Date.UTC(2019, 6, 9), 19.23, -22.0, 0.3); // 2019-07-09 の衝（19h14m・-22.0°）
  near(arcsec(142984, planetEq('jupiter', Date.UTC(2019, 5, 10))[2]), 46, 0.5, '衝の木星の見かけの大きさ');
});

test('月の位置：皆既月食のときは太陽のちょうど反対', async () => {
  const { moonEq } = await import('../web/themes/hubble_planets.js');
  const ms = Date.UTC(2025, 8, 7, 18, 12), // 2025-09-07 の皆既月食の最大
    [ra, de, dist] = moonEq(ms),
    [sr, sd] = sunEq(ms);
  near(sep(ra, de, sr, sd), 180, 1, '太陽との角度');
  assert.ok(dist > 356000 && dist < 407000, '距離');
});

test('惑星と月の表', async () => {
  const { BODY } = await import('../web/themes/hubble_data.js');
  assert.deepEqual(
    BODY.map(n => n.id),
    ['moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']
  );
  for (const n of BODY) {
    assert.ok(n.file && n.credit && n.year > 1990 && n.km > 1000 && n.size[0] > 0, n.id);
    if (n.id !== 'moon') assert.ok(n.disc > 50 && n.disc <= Math.max(...n.size), n.id);
  }
  assert.ok(NEB.length >= 27);
  assert.equal(new Set([...NEB, ...BODY].map(n => n.id)).size, NEB.length + BODY.length, 'id が重ならない');
});
