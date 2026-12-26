/* core の小道具（util・alarm・grid）のテスト。py tools\check_themes.py の描画の点検では見つからない、計算の壊れを見つける */
import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { hex2, rgba, clamp, hash, fmtN, esc, toHex } from '../web/core/util.js';
import { causes, causeLevelOf } from '../web/core/alarm.js';
import { compact, findSpot, collides, bottom, COLS } from '../web/core/grid.js';

test('util: 色と数値', () => {
  assert.deepEqual(hex2('#ffb347'), [255, 179, 71]);
  assert.equal(toHex([255, 179, 71]), '#ffb347');
  assert.equal(rgba('#000000', 0.5), 'rgba(0,0,0,0.5)');
  assert.equal(rgba('red'), 'red'); // 名前の色はそのまま
  assert.equal(clamp(5, 0, 1), 1);
  assert.equal(clamp(-1, 0, 1), 0);
  assert.equal(hash('a'), hash('a'));
  assert.ok(hash('a') >= 0 && hash('a') < 1);
  assert.equal(fmtN(1500), '1.5k');
  assert.equal(fmtN(2.5e6), '2.5M');
  assert.equal(esc('<a href="x">'), '&lt;a href=&quot;x&quot;&gt;');
});

test('alarm: しきい値の手前は何も出さない', () => {
  assert.deepEqual(causes(null, 0), []);
  assert.deepEqual(causes({ top: [], mem_avail: 8 }, 50), []);
});

test('alarm: CPU の注意と危険、原因のプロセスとウィンドウ', () => {
  const S = { top: [{ name: 'py.exe', cpu: 88 }], mem_avail: 8 };
  const w = causes(S, 75);
  assert.equal(w.length, 1);
  assert.equal(w[0].lvl, 1);
  assert.deepEqual(w[0].ids, ['01']);
  assert.equal(w[0].proc, 'py.exe');
  assert.equal(causes(S, 95)[0].lvl, 2);
});

test('alarm: thresholds.json の値（S.th）で判定が変わる', () => {
  const S = { top: [], mem_avail: 8, th: { cpu_pct: { warn: 40, crit: 60 } } };
  assert.equal(causes(S, 50)[0].lvl, 1);
});

test('alarm: 空きメモリと COMMIT、危険が先に並ぶ', () => {
  const S = {
    top: [],
    mem_avail: 0.5,
    nodes: [
      { name: 'a', mem: 3000 },
      { name: 'b', mem: 100 },
      { name: 'a', mem: 1000 }
    ],
    x: { commit: { used: 85, limit: 100, top: [{ name: 'c', gb: 3 }] } }
  };
  const out = causes(S, 0);
  assert.deepEqual(
    out.map(c => c.k),
    ['free', 'commit']
  );
  assert.equal(out[0].proc, 'a'); // 同じ名前のメモリを足した多い方
  assert.equal(causeLevelOf(out, ['34']), 1);
  assert.equal(causeLevelOf(out, ['03']), 2);
  assert.equal(causeLevelOf(out, ['07']), 0);
});

test('grid: 詰めたあとに重なりが無く、すき間は上へ詰まる', () => {
  const items = [
    { i: 'a', x: 0, y: 5, w: 6, h: 3 },
    { i: 'b', x: 2, y: 6, w: 6, h: 3 },
    { i: 'c', x: 30, y: 0, w: 40, h: 2 }
  ];
  compact(items);
  for (const a of items) for (const b of items) assert.ok(!collides(a, b), `${a.i} と ${b.i} が重なった`);
  assert.equal(items[2].y, 0);
  assert.equal(items[0].y, 2, 'a は c のすぐ下へ詰まる');
  assert.equal(items[1].y, 5, 'b は a の下へ押し出される');
  const c = items[2];
  assert.ok(c.w <= COLS && c.x + c.w <= COLS, 'はみ出しを直す');
});

test('grid: 動かした項目がぶつかった相手より先に来る（押し出し）', () => {
  const items = [
    { i: 'a', x: 0, y: 0, w: 6, h: 4 },
    { i: 'b', x: 0, y: 1, w: 6, h: 2 }
  ];
  compact(items, 'b');
  assert.equal(items.find(t => t.i === 'b').y, 0);
  assert.equal(items.find(t => t.i === 'a').y, 2);
});

test('grid: 空いている場所を探す・無ければ null', () => {
  const items = [{ i: 'a', x: 0, y: 0, w: 24, h: 2 }];
  assert.deepEqual(findSpot(items, 4, 2, 36), { x: 0, y: 2 });
  assert.equal(findSpot(items, 4, 2, 3), null);
  assert.equal(bottom(items), 2);
});

import { scrollable, virtH, maxOff, thumb, wheelPx, SCROLL_IDS, PROBE } from '../web/core/scroll.js';
test('scroll: 窓の中をホイールで送る計算', () => {
  const list = { metric: null },
    gauge = { metric: () => ({}) };
  assert.ok(scrollable('30', list, undefined, false));
  assert.ok(!scrollable('01', list, undefined, false)); // グラフの窓は送らない
  assert.ok(!scrollable('34', gauge, 'graph', false)); // グラフ表示のときは送らない
  assert.ok(scrollable('34', gauge, 'list', false));
  assert.ok(!scrollable('30', list, undefined, true)); // テーマが描き替えているとき
  assert.ok(!SCROLL_IDS.has('25')); // 1 行に詰める描き方なので外した
  assert.equal(virtH(100, 0, 0), PROBE); // 初めは窓の高さ＋α で描いてみる
  assert.equal(virtH(100, 300, 0), 300 + PROBE);
  assert.equal(virtH(100, 0, 250), 250);
  assert.equal(virtH(300, 0, 250), 300);
  assert.equal(maxOff(80, 100), 0);
  assert.equal(maxOff(250, 100), 150);
  assert.equal(thumb(0, 100, 100), null); // 収まっていればつまみは出さない
  assert.equal(maxOff(104, 100), 0); // 数 px のはみ出しは送らない
  assert.equal(thumb(0, 104, 100), null);
  const t0 = thumb(0, 400, 100),
    t1 = thumb(300, 400, 100);
  assert.equal(t0.y, 0);
  assert.equal(t0.h, 25);
  assert.equal(t1.y + t1.h, 100); // 一番下まで送ると、つまみも一番下
  assert.ok(thumb(0, 10000, 100).h >= 16); // とても長くても、つまみは小さくなりすぎない
  assert.equal(wheelPx({ deltaMode: 0, deltaY: 100 }), 100);
  assert.equal(wheelPx({ deltaMode: 1, deltaY: 3 }), 45);
});
