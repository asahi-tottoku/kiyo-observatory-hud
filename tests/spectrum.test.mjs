/* SPECTRUM の動物の場所：動物どうしやテントに重なって「乗っている」ように見えないこと、動きが飛ばないこと */
import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { deerAt, owlAt, flyAt, squirrelAt, squirrelRoutes, BRANCH, DEER, OWL } from '../web/themes/spectrum.js';

const TENT = [374, 530]; // tools/spectrum_cut.py の TENT の左右の端
const deerBox = d => {
  const [l, r] = d.back ? [-88, 104] : [-104, 88]; // 絵の中の鹿（伏せた尻〜鼻先。200px のコマで、軸は 110）
  return [d.x + l * DEER.k, d.x + r * DEER.k];
};

test('歩く鹿は、テントに重ならない', () => {
  for (let t = 0; t < 400; t += 0.1) {
    const [l] = deerBox(deerAt(t));
    assert.ok(l > TENT[1], `テントに重なる t=${t} x=${l}`);
  }
});

test('フクロウ・チョウの動きは飛ばない', () => {
  const dt = 1 / 30;
  for (let t = 0; t < 400; t += dt) {
    const a = owlAt(t),
      b = owlAt(t + dt);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 24, `フクロウ t=${t}`);
    for (let i = 0; i < 3; i++) {
      const p = flyAt(t, i),
        q = flyAt(t + dt, i);
      assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 16, `チョウ ${i} t=${t}`);
      assert.ok(Math.abs(p.air - q.air) < 0.2, `チョウの姿 ${i} t=${t}`);
      if (p.dir * q.dir < 0) assert.ok(Math.abs(p.dir) < 0.6 && Math.abs(q.dir) < 0.6, `チョウの向き ${i} t=${t}`);
    }
  }
});

test('フクロウは地面に降りず、姿が変わるときは前の姿と重ねる', () => {
  const dt = 1 / 60,
    look = o => [o.fly, o.flap >= 0, o.flap >= 0 ? '' : o.fr, o.dir].join();
  let n = 0;
  for (let t = 0; t < 100; t += dt) {
    const a = owlAt(t),
      b = owlAt(t + dt);
    assert.ok(b.y < DEER.y - DEER.ay * DEER.k - 30, `低すぎる t=${t} y=${b.y}`);
    if (look(a) === look(b)) continue;
    n++;
    assert.ok(a.mix === 1 && b.mix < 0.25 && look(b.was) === look(a), `急に変わる t=${t}`);
  }
  assert.ok(n > 30);
  // 飛び立つ前と、とまったあとは、飛ぶほうを見ている（0＝左、2＝右）
  const T = OWL.sit + OWL.fly;
  assert.deepEqual(
    [OWL.sit - 0.1, T + 0.1, T + OWL.sit - 0.1, 0.1].map(t => owlAt(t).fr),
    [0, 0, 2, 2]
  );
});

test('鹿の向き替えは、紙のように細くならない', () => {
  for (let t = 0; t < 160; t += 1 / 60) {
    const a = deerAt(t),
      b = deerAt(t + 1 / 60);
    assert.ok(Math.abs(a.face) >= 0.5, `細い t=${t}`);
    if (a.act === 'turn' && b.act === 'turn') assert.ok(Math.abs(a.flip - b.flip) < 0.35, `急に裏返る t=${t}`);
    if (a.act === 'turn' && b.act !== 'turn') assert.ok(a.flip === 1 && a.face * b.face < 0, `向きが合わない t=${t}`);
  }
});

test('鹿は、歩く・止まる・座る・立つの間で、場所もコマも飛ばない', () => {
  const dt = 1 / 60;
  const acts = new Set();
  for (let t = 0; t < 160; t += dt) {
    const a = deerAt(t),
      b = deerAt(t + dt);
    acts.add(a.act);
    assert.ok(Math.abs(a.x - b.x) < 1, `場所 t=${t}`);
    assert.ok(a.fr >= 0 && a.fr < 90, `コマ t=${t}`);
    if (a.act === b.act && a.act !== 'walk' && !(a.act === 'lower' && a.fr === 56)) assert.ok(Math.abs(a.fr - b.fr) < 0.5, `コマ t=${t}`);
    // 組の変わり目では、同じ姿のコマ（tools/spectrum_animals_cut.py で同じ絵になる物）から始まる
    if (a.act !== b.act) {
      const pose = f =>
        ({ 16: 'still', 32: a.act === 'stop' ? 'still' : 'lie', 82: 'still', 90: 'stand', 56: 'stand', 57: 'stand', 81: 'lie' })[f];
      const mid = { 'start>walk': [24, 8], 'walk>stop': [8, 24] }[a.act + '>' + b.act];
      if (mid) assert.deepEqual([Math.round(a.fr), Math.round(b.fr)], mid);
      else assert.equal(pose(Math.round(a.fr)), pose(Math.round(b.fr)), `${a.act}>${b.act}`);
      assert.ok(pose(Math.round(b.fr)) || mid, `${a.act}>${b.act}`);
    }
  }
  assert.deepEqual([...acts].sort(), ['lie', 'lift', 'lower', 'rise', 'sit', 'stand', 'start', 'stop', 'turn', 'walk']);
});

test('歩く鹿の足は、地面で滑らない（1 歩みで進む長さがコマと合う）', () => {
  const T = 0.6 + 0.75 + 1; // 歩きの途中
  const a = deerAt(T),
    b = deerAt(T + DEER.cyc);
  assert.ok(Math.abs(b.x - a.x - DEER.stride * DEER.k) < 0.01);
  assert.ok(Math.abs(b.fr - a.fr) < 0.01);
});

test('フクロウは、飛ぶ間じゅう羽を上げ下げする', () => {
  const seen = new Set();
  for (let t = OWL.sit; t < OWL.sit + OWL.fly; t += 1 / 60) seen.add(owlAt(t).flap);
  for (let i = 0; i < 12; i++) assert.ok(seen.has(i), `コマ ${i}`);
});

test('リス 2 匹は、枝の上を飛ばずに歩き、あちこちへ行き、重ならない', () => {
  const seg = [];
  for (const [n, p] of Object.entries(BRANCH)) for (const m of p.to) if (n < m) seg.push([p, BRANCH[m]]);
  const off = q =>
    Math.min(
      ...seg.map(([a, b]) => {
        const dx = b.x - a.x,
          dy = b.y - a.y,
          u = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy)));
        return Math.hypot(a.x + dx * u - q.x, a.y + dy * u - q.y);
      })
    );
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    let s = seed * 7919;
    const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647,
      R = squirrelRoutes(rnd),
      been = [new Set(), new Set()];
    let near = 0,
      n = 0;
    for (let t = 0; t < 905; t += 1 / 20) {
      const q = [0, 1].map(i => squirrelAt(t, i, R));
      for (const i of [0, 1]) {
        const r = squirrelAt(t + 1 / 20, i, R);
        assert.ok(Math.hypot(r.x - q[i].x, r.y - q[i].y) < 6, `飛ぶ seed=${seed} t=${t} i=${i}`);
        assert.ok(off(q[i]) < 0.01, `枝から外れる seed=${seed} t=${t}`);
        been[i].add(Math.round(q[i].x / 60) + ',' + Math.round(q[i].y / 60));
      }
      n++;
      if (Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y) < 30) near++;
    }
    assert.ok(near / n < 0.02, `重なる seed=${seed} ${near}/${n}`);
    for (const i of [0, 1]) assert.ok(been[i].size > 12, `行き先が少ない seed=${seed} i=${i} ${been[i].size}`);
  }
});
