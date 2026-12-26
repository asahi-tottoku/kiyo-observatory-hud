/* テーマの共通部品（kit.js・common5.js）のテスト。全テーマが使うので、ここが壊れると全部の 07 が崩れる */
import { fakeCtx } from './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { begin } from '../web/core/draw.js';
import {
  placer,
  textBox,
  joinBox,
  niceMax,
  legend,
  launchAt,
  rng,
  clipLen,
  pickSpot,
  arcSpan,
  openSpan,
  liveElapsed,
  causeSpot,
  launchBox,
  centerReadout
} from '../web/themes/kit.js';
import { D } from '../web/core/data.js';
import { startFits } from '../web/themes/common5.js';

const overlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

test('placer: 重なる札は断り、離れた札と強制の札は通す', () => {
  const fits = placer();
  assert.equal(fits.box(0, 0, 50, 20), true);
  assert.equal(fits.box(10, 5, 60, 25), false);
  assert.equal(fits.box(100, 0, 150, 20), true);
  assert.equal(fits.blockBox(10, 5, 60, 25), true); // 強制
});

test('textBox / joinBox: 揃え方で箱の位置が変わる', () => {
  begin(fakeCtx(), {});
  const l = textBox('abcd', 100, 50, 10, 'left'),
    r = textBox('abcd', 100, 50, 10, 'right'),
    c = textBox('abcd', 100, 50, 10, 'center');
  assert.ok(l[0] < 100 && l[2] > 100);
  assert.ok(r[2] <= 102 && r[0] < 100);
  assert.ok(c[0] < 100 && c[2] > 100);
  assert.ok(Math.abs((c[0] + c[2]) / 2 - 100) < 1);
  assert.deepEqual(joinBox([0, 0, 1, 1], [5, -2, 6, 3]), [0, -2, 6, 3]);
});

test('niceMax: きりのよい数へ', () => {
  assert.equal(niceMax(37), 50);
  assert.equal(niceMax(288), 500);
  assert.equal(niceMax(0.3), 1);
  assert.equal(niceMax(100), 100);
});

test('rng: 同じ種なら同じ並び', () => {
  const a = rng(42),
    b = rng(42);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
});

const ITEMS = [
  '点 = プロセス（大きさ = メモリ）',
  '線 = 通信先',
  '橙 = 起動したばかり',
  '輪 = ディスクの読み書き',
  '粒子 = 処理の切り替え'
];

test('legend: 狭い窓では1行だけ、広い窓でも3行まで。箱は窓の中', () => {
  const c = fakeCtx(300, 300);
  begin(c, {});
  const box = legend(300, ITEMS, 16, false);
  assert.ok(box[0] >= 0 && box[2] <= 300, '横にはみ出さない');
  assert.ok(box[3] - box[1] < 13 + 12, '狭い窓では1行');
  const mid = legend(500, [...ITEMS, ...ITEMS], 16, false);
  assert.ok(mid[3] - mid[1] < 13 * 3 + 12, '3行まで');
  assert.ok(mid[3] - mid[1] > box[3] - box[1], 'ふつうの窓では行を分けて全部出す');
});

test('launchAt: 凡例が何行にもなる窓では、起動の知らせ（LAUNCH）を凡例の下へずらす', () => {
  const c = fakeCtx(500, 500);
  begin(c, {});
  const lg = legend(500, [...ITEMS, ...ITEMS], 16, false);
  const at = launchAt([10, 44]);
  assert.ok(at[1] > 44, '下へずれた');
  const lbox = joinBox(
    textBox('▲ LAUNCH  chrome.exe', at[0], at[1], 15, 'left', true),
    textBox('+5 new processes / 2s', at[0], at[1] + 18, 11)
  );
  assert.ok(!overlap(lg, lbox), `凡例 ${lg} と LAUNCH ${lbox} が重なった`);
});

test('launchAt: 広い窓（凡例が右だけ）では動かさない・ほかの窓の凡例は使わない', () => {
  const c = fakeCtx(1200, 800);
  begin(c, {});
  legend(1200, ['点 = プロセス'], 16, false);
  assert.deepEqual(launchAt([10, 44]), [10, 44]);
  begin(fakeCtx(300, 300), {}); // 凡例をまだ書いていない別の窓
  assert.deepEqual(launchAt([10, 44]), [10, 44]);
});

test('launchAt: 狭い窓（凡例は1行）でも LAUNCH と凡例は重ならない', () => {
  begin(fakeCtx(300, 300), {});
  const lg = legend(300, ITEMS, 16, false);
  const at = launchAt([10, 44]);
  assert.ok(!overlap(lg, textBox('▲ LAUNCH  chrome.exe', at[0], at[1], 15, 'left', true)));
});

test('startFits: 凡例の場所には札を置けない', () => {
  begin(fakeCtx(300, 300), {});
  const fits = startFits(300, 0, ITEMS, null),
    lg = legend(300, ITEMS, 16, false);
  assert.equal(fits.box(lg[0] + 2, lg[1] + 2, lg[0] + 40, lg[1] + 10), false);
});

test('placer: 登録した線の上には札を置かない・線の道が札を横切るかを数える', () => {
  const fits = placer();
  fits.line([
    [0, 50],
    [200, 50]
  ]);
  assert.equal(fits.free(10, 40, 60, 60), false, '線が横切る箱はふさがっている');
  assert.equal(fits.free(10, 0, 60, 30), true);
  assert.ok(fits.overlap(10, 40, 60, 60) > 0);
  fits.blockBox(90, 90, 110, 110);
  assert.ok(
    fits.crosses([
      [0, 100],
      [200, 100]
    ]) > 0,
    '箱を横切る道'
  );
  assert.equal(
    fits.crosses([
      [0, 150],
      [200, 150]
    ]),
    0
  );
  assert.equal(
    fits.crosses([
      [100, 100],
      [200, 150]
    ]),
    0,
    '行き先の印（端を含む箱）は数えない'
  );
  assert.equal(Math.round(clipLen(0, 5, 100, 5, 10, 0, 30, 10)), 20);
});

test('pickSpot: 空いているうちは前の場所を動かさない（ちらつかせない）', () => {
  begin(fakeCtx(300, 300), {});
  const cands = [
      [50, 50],
      [150, 50]
    ],
    bx = c => [c[0] - 10, c[1] - 5, c[0] + 10, c[1] + 5];
  let fits = placer();
  fits.blockBox(40, 40, 60, 60); // 1 番目をふさぐ
  assert.equal(pickSpot('t', cands, bx, fits, 300, 300), 1);
  fits = placer(); // 1 番目が空いても、すぐには戻らない
  assert.equal(pickSpot('t', cands, bx, fits, 300, 300), 1);
});

test('arcSpan / openSpan: 終わりの分からない作業はいっぱいの輪にしない・目盛りは振り切れない', () => {
  const [a0, a1] = arcSpan({ s: 'run', open: true, p: 0.99 });
  assert.ok(a1 - a0 < Math.PI, '短い尾');
  const [b0, b1] = arcSpan({ s: 'done', p: 1 });
  assert.ok(Math.abs(b1 - b0 - Math.PI * 2) < 1e-9);
  assert.equal(openSpan(150), 10);
  assert.ok(660 / 60 / openSpan(660) < 0.9, '10 分を超えても目盛りの 9 割まで');
});

test('liveElapsed: 動いている会話の経過は最初の記録から数える（30 分の窓で頭打ちにしない）', () => {
  assert.equal(liveElapsed({ t0: 0 }, 42), 42, '最初の記録の時刻が無ければ窓の始まりから');
  const el = liveElapsed({ began: Date.now() / 1000 - 3600 }, 1800);
  assert.ok(el > 3590 && el < 3610, '1 時間前に始まった会話は 1 時間');
});

/* causeSpot を試す窓：にせの canvas に getTransform を足す（札の置き場所の計算で窓の高さを読むため） */
function causeWin(w, h) {
  const c = fakeCtx(w, h);
  c.getTransform = () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
  begin(c, {});
  return c;
}
test('causeSpot: 起動の知らせ（▲ LAUNCH の 2 行）が出ている間は、原因の札をその上に置かない', () => {
  const now = 100,
    p = { o: { pid: 7, name: 'heavy.exe', mem: 500 }, dead: false };
  D.causes = [{ lvl: 2, proc: 'heavy.exe' }];
  D.bursts = [{ t: now - 1, name: 'MsMpEng.exe', n: 7 }];
  try {
    for (const [w, h, x, y] of [
      [480, 380, 60, 75],
      [300, 300, 40, 90],
      [600, 260, 120, 70]
    ]) {
      causeWin(w, h);
      centerReadout(w / 2, h / 2, 0.8);
      const lb = launchBox(now),
        cz = causeSpot(placer(), [p], () => [x, y], w, now);
      assert.ok(lb && cz && cz.b, `${w}x${h}: 札が置けた`);
      assert.ok(!overlap(cz.b, lb), `${w}x${h}: 原因の札 ${cz.b} と LAUNCH ${lb} が重なった`);
      assert.ok(cz.b[0] >= 0 && cz.b[2] <= w && cz.b[1] >= 0 && cz.b[3] <= h, `${w}x${h}: 札が窓の中`);
    }
  } finally {
    D.causes = [];
    D.bursts = [];
  }
});
