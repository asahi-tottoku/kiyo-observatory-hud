// SHUTTLE 07 の主エンジン点火試験の段取りと蒸気の計算（web/themes/shuttle_ignite.js）
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../web/themes/shuttle_ignite.js';

const byId = id => G.ENG.find(e => e.id === id);

test('点火は 3 → 2 → 1 番の順に 0.12 秒ずつ、T-6.6 秒から', () => {
  assert.equal(G.engStart(byId(3)), -6.6);
  assert.ok(Math.abs(G.engStart(byId(2)) - -6.48) < 1e-9);
  assert.ok(Math.abs(G.engStart(byId(1)) - -6.36) < 1e-9);
  assert.equal(G.thrust(byId(1), -6.4), 0);
  assert.ok(G.thrust(byId(3), -6.4) > 0);
});
test('水素の霧 → 火花（T-10）→ 点火の順。点火の前は推力 0', () => {
  assert.ok(G.mistRate(-12) > 0.9);
  assert.equal(G.rofiRate(-11), 0);
  assert.ok(G.rofiRate(-9) > 0.9);
  assert.equal(G.power(-6.7), 0);
  assert.equal(G.mistRate(-5), 0);
  assert.ok(G.rofiRate(-2) < 0.05, '点火のあとは火花が吹き散らされる');
});
test('燃焼は 20 秒で止まり、飛び立たない（推力は 1 を超えない）', () => {
  assert.ok(G.power(-3) > 0.9, '3 秒ほどで全開');
  let mx = 0;
  for (let T = -14; T < 40; T += 0.05) mx = Math.max(mx, G.power(T));
  assert.ok(mx <= 1);
  assert.ok(G.power(13) > 0.99);
  assert.equal(G.power(G.DONE_T + 0.1), 0);
});
test('蒸気の流体は値が壊れず、吹き出しが止まると消えていく', () => {
  G.resetSteam();
  for (let i = 0; i < 60; i++) G.advanceSteam(1 / 30, 1);
  assert.ok(G.FL.mass > 0 && Number.isFinite(G.FL.mass));
  const m = G.FL.mass;
  for (let i = 0; i < 1500; i++) G.advanceSteam(1 / 30, 0);
  assert.ok(G.FL.mass < m * 0.5);
  for (const v of G.FL.S) assert.ok(Number.isFinite(v));
  G.resetSteam();
});
test('止めたあとの蒸気は、薄い幕になって広がり続けず、待つ上限（LINGER 40 秒）までにほぼ消える', () => {
  G.resetSteam();
  for (let T = -7; T < G.DONE_T; T += 1 / 30) G.advanceSteam(1 / 30, G.power(T - 0.6));
  const area = () => G.FL.S.reduce((n, s) => n + (s > 0.02 ? 1 : 0), 0),
    a0 = area(),
    m0 = G.FL.mass;
  assert.ok(m0 > 100);
  for (let i = 0; i < 10 * 30; i++) G.advanceSteam(1 / 30, 0);
  assert.ok(area() < a0 * 1.25, '止めて 10 秒で、見える広さが大きく広がっていない');
  for (let i = 0; i < 25 * 30; i++) G.advanceSteam(1 / 30, 0);
  assert.ok(G.FL.mass < m0 * 0.15, '止めて 35 秒で、ほぼ消えている（初期の版の薄れ方）');
  G.resetSteam();
});
test('火の粉は重力で落ち、冷えるほど赤くなる', () => {
  const p = G.newEmber([706, 735, 1], () => 0.5);
  const y0 = p.y;
  for (let i = 0; i < 60; i++) G.stepEmber(p, 1 / 60, 0);
  assert.ok(p.vy > 0 || p.y >= y0);
  const hot = G.emberColor(1),
    cold = G.emberColor(0);
  assert.ok(hot[1] > cold[1] && hot[2] > cold[2]);
});
test('ノズルは点火まで写真の向き（始動の位置）、主段で真ん中へ寄せ、首振りの点検は ±10.5 度の中', () => {
  const e2 = byId(2),
    e3 = byId(3);
  assert.equal(G.gimbal(e2, -7), 0);
  assert.ok(G.gimbal(e2, -2.5) < -3, '2 番は出口が右（真ん中）へ');
  assert.ok(G.gimbal(e3, -2.5) > 3, '3 番は出口が左（真ん中）へ');
  let mx = 0;
  for (let T = -14; T < 40; T += 0.05) mx = Math.max(mx, Math.abs(G.gimbal(e2, T)), Math.abs(G.gimbal(e3, T)));
  assert.ok(mx <= 10.5);
  assert.equal(G.gimbal(e2, G.DONE_T + 6), 0, '終わったら写真の向きに戻る');
  assert.equal(G.gimbal(byId(1), 0), 0, '1 番は奥なので動かさない');
});
test('水素を吹き出している間もノズルが点検のように振れ、点火の前に写真の向きへ戻る（2026-12-09）', () => {
  const { SEQ } = G;
  for (const e of [byId(2), byId(3)]) {
    let mx = 0,
      sign = new Set();
    for (let T = SEQ.BEGIN; T < SEQ.START; T += 0.05) {
      const a = G.gimbal(e, T);
      mx = Math.max(mx, Math.abs(a));
      if (Math.abs(a) > 1) sign.add(Math.sign(a));
    }
    assert.ok(mx > 4 && mx <= 10.5, `振れ幅 ${mx}`);
    assert.equal(sign.size, 2, '左右の両方へ');
    assert.equal(G.gimbal(e, SEQ.START - 0.45), 0, '点火の直前は写真の向き');
  }
  // 吹き出し口はノズルと一緒に動く（真ん中は動かない）
  const T = -10.5,
    [x0] = G.jetAt(G.H2JET[0], SEQ.BEGIN - 1),
    [x1] = G.jetAt(G.H2JET[0], T);
  assert.ok(Math.abs(x1 - x0) > 1, `${x0} → ${x1}`);
  assert.deepEqual(G.jetAt(G.H2JET[2], T), [G.H2JET[2][0], G.H2JET[2][1]]);
});
test('火花はエンジンの真下にとどまる（ほとんどがノズルの幅の中）', () => {
  let r = 1;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  let inside = 0;
  for (let i = 0; i < 400; i++) {
    const p = G.newEmber(G.ROFI[i % G.ROFI.length], rnd);
    while (p.t < p.life) G.stepEmber(p, 1 / 60, 0);
    if (p.x > 690 && p.x < 775) inside++;
  }
  assert.ok(inside / 400 > 0.85, `${inside}/400`);
});
test('点火のまぶしさは点火のあと 1 秒前後が山で、燃焼中には消える。点火の瞬間の橙の炎は出さない', () => {
  const s0 = G.SEQ.START;
  assert.equal(G.glare(s0 + 0.4), 0, '最初は火の玉だけ');
  assert.ok(G.glare(s0 + 1.5) > 0.9);
  assert.equal(G.glare(s0 + 5), 0);
  for (const e of G.ENG) assert.equal(G.flare(e, G.engStart(e) + 0.3), 0, '点火の瞬間は赤く光らない');
  assert.ok(G.flare(G.ENG[0], G.engStop(G.ENG[0]) + 0.35) > 0.3, '止めた瞬間は残す');
});
test('描くときに、1 マス幅の細い筋はならされて隣へ広がる（計算の中の蒸気は変えない）', () => {
  G.resetSteam();
  const S = G.FL.S,
    i0 = 60;
  for (let j = 20; j < 80; j++) S[i0 + j * G.NX] = 1; // 縦 1 マス幅の筋
  const sh = G.shadeSteam([]);
  let peak = 0,
    side = 0;
  for (let j = 30; j < 70; j++) {
    peak = Math.max(peak, sh.a[i0 + j * G.NX]);
    side = Math.max(side, sh.a[i0 + 1 + j * G.NX]);
  }
  const raw = 1 - Math.exp(-3.2); // ならさないときの不透明度
  assert.ok(peak < raw * 0.86, `筋の芯が薄まる（濃さが半分ほどに） ${peak}`);
  assert.ok(side > 0.2, `隣へ広がる ${side}`);
  for (let j = 20; j < 80; j++) assert.equal(S[i0 + j * G.NX], 1, '計算の中の蒸気そのものは変えない');
  G.resetSteam();
});

test('水素の噴射：見せ始めから強く、火花で弱まり、点火で止まる（2026-12-09）', () => {
  const { SEQ } = G;
  assert.equal(G.jetRate(SEQ.BEGIN - 1), 0);
  assert.ok(G.jetRate(SEQ.BEGIN + 1) > 0.9, '見せ始めは勢いよく');
  assert.ok(G.jetRate(SEQ.ROFI + 3) < G.jetRate(SEQ.ROFI - 0.5), '火花が始まると弱まる');
  assert.ok(G.jetRate(SEQ.START - 0.5) > 0, '点火の直前まで噴く');
  assert.equal(G.jetRate(SEQ.START + 0.3), 0, '点火で止まる');
  for (const j of G.H2JET) assert.ok(Math.abs(j[0] - 733) < 40 && Math.abs(j[1] - 728) < 4, 'ノズルの縁の下の端と真ん中');
});

test('炎の青白さ：点火直後は 0、落ち着くと 1（2026-12-09）', () => {
  const e = G.ENG[0],
    s = G.engStart(e);
  assert.equal(G.calm(e, s - 1), 0);
  assert.equal(G.calm(e, s + 1), 0, '始動のときは橙');
  assert.ok(G.calm(e, s + 3.8) > 0.3 && G.calm(e, s + 3.8) < 0.8, 'ゆっくり移る');
  assert.equal(G.calm(e, s + 6), 1, '落ち着くと青白い');
});
