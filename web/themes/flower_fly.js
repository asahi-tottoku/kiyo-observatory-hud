/* FLOWER 07：虫の飛び方（飾り。作者 2026-12-22「ランダムに飛び、近くの花にとまって蜜を吸う。奥へ行くときは大きさを計算して描く」）。
   虫は奥行きのある場所（横 X・高さ Y・奥行き Z）を飛び、画面の場所と大きさは同じ遠近の式で決める。
     大きさ s＝D/Z（左の大きなコスモスの所が 1）、画面の x＝CX＋X·s、y＝HOR＋Y·s（野原の座標）
   なので、奥へ行くほど小さく、同じ速さでもゆっくりに見え、地平線のほうへ寄っていく。
   動き：ふらふら（fly。行き先を次々に選ぶ）→ 近くの花へ下りる（land）→ 蜜を吸う（perch）→ また飛ぶ。クマバチは空中で止まる（hover）もする。
   ときどき窓の外へ出て（leave → away）、しばらくして別の所から入ってくる。野原にいる数は env.most まで。
   描く所は flower.js。ここは計算だけなので node で試せる（tests/flower_fly.test.mjs）。 */
export const CX = 386,
  HOR = 308, // 地平線の y（野原の座標）
  D = 220; // 奥行きの縮め具合（大きいほど、奥と手前の行き来に時間がかかる）

export const toWorld = (x, y, s) => [(x - CX) / s, (y - HOR) / s, D / s];
export const toScreen = ([X, Y, Z]) => {
  const s = D / Z;
  return [CX + X * s, HOR + Y * s, s];
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** spec: speed（s＝1 での px/秒）・tau（向きの変えにくさ 秒）・jit（ふらつき 0〜1）・fly/perch（秒の幅）・hover（止まる秒の幅。無ければ止まらない）・pause（降りる直前に花の上で止まる秒の幅）・s（大きさの幅）。away＞0 なら、その秒だけ窓の外で待つ */
export function makeFlier(name, spec, R = Math.random, away = 0) {
  const s = spec.s[0] + (spec.s[1] - spec.s[0]) * R(),
    f = {
      name,
      spec,
      p: toWorld(150 + R() * 470, HOR + s * (40 + R() * 160), s),
      v: [0, 0, 0],
      mode: 'fly',
      t: 0,
      last: null,
      spot: null,
      goal: null
    };
  f.ph = [R() * 6.28, R() * 6.28, R() * 6.28];
  f.dur = span(spec.fly, R);
  f.face = R() < 0.5 ? -1 : 1;
  f.clock = 0;
  f.near = 999; // 降りる花までの距離
  if (away) Object.assign(f, { mode: 'away', dur: away });
  settle(f, 0, 0);
  return f;
}
const span = ([a, b], R) => a + (b - a) * R();

function settle(f, x0, y0, dt = 0) {
  [f.x, f.y, f.s] = toScreen(f.p);
  if (dt > 0) {
    f.vx = (f.x - x0) / dt; // 画面での速さ（野原の px/秒）
    f.vy = (f.y - y0) / dt;
  } else if (f.vx === undefined) f.vx = f.vy = 0;
}

/** 次の行き先。3 割は手前〜奥の全部から、残りは今の奥行きの近くから */
export function wander(f, view, R) {
  const [s0, s1] = f.spec.s,
    s = R() < 0.3 ? s0 * Math.pow(s1 / s0, R()) : clamp(f.s * Math.exp((R() - 0.5) * 1.3), s0, s1),
    x = R() < 0.4 ? view[0] + R() * (view[2] - view[0]) : f.x + (R() - 0.5) * 420 * s,
    y = HOR + s * (5 + R() * 240),
    m = 24 * s;
  return toWorld(clamp(x, view[0] + m, view[2] - m), clamp(y, Math.max(view[1], HOR - 25) + m, view[3] - m), s);
}

/** とまる花を選ぶ。奥行きも入れた近い順の 4 つから、近いほど選びやすく */
export function pickSpot(f, spots, busy, R) {
  const near = spots
    .filter(q => q.n !== f.last && !busy(q.n, f) && q.s >= f.spec.s[0] * 0.98 && q.s <= f.spec.s[1])
    .map(q => ({ q, d: dist3(f.p, toWorld(q.x, q.y, q.s)) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 4);
  if (!near.length) return null;
  let r = R() * near.reduce((n, _, i) => n + 4 - i, 0);
  for (let i = 0; i < near.length; i++) if ((r -= 4 - i) <= 0) return near[i].q;
  return near[near.length - 1].q;
}

export function sendTo(f, spot) {
  Object.assign(f, { mode: 'land', t: 0, spot: spot.n, last: spot.n, held: 0, near: 999 });
}

const OUT = 34; // 窓の端からこれだけ（×s）外へ出たら、もう見えない
/** 窓の外へ。近いほうの横の端を目指す */
export function leave(f, view, R) {
  const s = clamp(f.s * Math.exp((R() - 0.5) * 0.8), f.spec.s[0], f.spec.s[1]),
    right = R() < clamp((f.x - view[0]) / (view[2] - view[0]), 0.15, 0.85);
  Object.assign(f, {
    mode: 'leave',
    t: 0,
    spot: null,
    goal: toWorld(right ? view[2] + 90 * s : view[0] - 90 * s, HOR + s * (R() * 170 - 20), s)
  });
}
/** 窓の外から入る */
export function enter(f, view, R) {
  const [s0, s1] = f.spec.s,
    s = s0 * Math.pow(s1 / s0, R()),
    right = R() < 0.5;
  f.p = toWorld(right ? view[2] + (OUT - 4) * s : view[0] - (OUT - 4) * s, HOR + s * (20 + R() * 150), s);
  Object.assign(f, {
    mode: 'fly',
    t: 0,
    dur: span(f.spec.fly, R),
    spot: null,
    goal: wander(f, view, R),
    gt: 0,
    v: [(right ? -1 : 1) * f.spec.speed, 0, 0]
  });
  f.face = right ? -1 : 1;
}

/** 1 コマ進める。env＝{ view:[x0,y0,x1,y1]（見えている野原）, spots:[{n,x,y,s}]（とまれる花の今の場所）, busy(n, f)（ほかの虫がいるか） } */
export function stepFlier(f, dt, env, R = Math.random) {
  const sp = f.spec,
    x0 = f.x,
    y0 = f.y;
  f.t += dt;
  f.clock += dt;
  let spot = f.spot && env.spots.find(q => q.n === f.spot);
  if (f.spot && !spot) takeoff(f, R); // 窓の大きさが変わって、花が見えなくなった
  if (f.mode === 'away') {
    if (f.t < f.dur) return f;
    if (env.crowd >= (env.most ?? 9))
      f.t = f.dur - 4 - R() * 6; // いっぱいなら、もう少し待つ
    else {
      enter(f, env.view, R);
      settle(f, 0, 0);
    }
    return f;
  }
  if (f.mode === 'perch') {
    const g = toWorld(spot.x, spot.y, spot.s),
      e = Math.exp(-f.t / 0.12);
    f.p = g.map((c, i) => c + f.off[i] * e); // 花と一緒に揺れる
    f.v = [0, 0, 0];
    if (f.t >= f.dur) takeoff(f, R);
    settle(f, x0, y0, dt);
    return f;
  }
  let want, tau;
  if (f.mode === 'land') {
    const g = toWorld(spot.x, spot.y, spot.s),
      d = dist3(f.p, g);
    if (d < 2.5 || f.t > 25) {
      Object.assign(f, { mode: 'perch', t: 0, dur: span(sp.perch, R), off: f.p.map((c, i) => c - g[i]) });
      if (d >= 2.5) f.off = [0, 0, 0];
      settle(f, x0, y0, dt);
      return f;
    }
    f.near = d;
    if (sp.pause && f.held >= 0) {
      // 花のすぐ上（体長の 1.3 倍ほど）で、いったん空中に止まってから降りる
      g[1] -= 30;
      const e = dist3(f.p, g);
      if (e < 7 && !f.held) f.held = span(sp.pause, R);
      if (f.held > 0 && (f.held -= dt) <= 0) f.held = -1;
      want = toward(f, g, Math.min(sp.speed, e * 1.9), e > 40 ? sp.jit * 0.7 : 0);
    } else {
      g[1] -= Math.min(22, d * 0.22); // 花の少し上から下りる
      want = toward(f, g, Math.min(sp.speed, 7 + d * 1.8), d > 40 ? sp.jit * 0.7 : 0);
    }
    tau = Math.min(sp.tau, 0.16);
  } else if (f.mode === 'hover') {
    want = [0, 1, 2].map(i => Math.sin(f.clock * [7.1, 9.3, 3.1][i] + f.ph[i]) * [5, 4, 4][i]);
    tau = 0.15;
    if (f.t >= f.dur) {
      f.goal = null;
      f.mode = 'fly';
      f.dur = f.left;
      f.t = 0;
    }
  } else if (f.mode === 'leave') {
    want = toward(f, f.goal, sp.speed, sp.jit * 0.7);
    tau = sp.tau;
    const m = OUT * f.s;
    if (f.x < env.view[0] - m || f.x > env.view[2] + m || f.t > 30) {
      Object.assign(f, { mode: 'away', t: 0, dur: 18 + R() * 40 });
      return f;
    }
  } else {
    const d = f.goal ? dist3(f.p, f.goal) : 0;
    f.gt = (f.gt || 0) + dt;
    if (!f.goal || d < 14 || f.gt > 7) {
      const got = f.goal && d < 14;
      if (f.t >= f.dur) spot = pickSpot(f, env.spots, env.busy, R);
      // 飛び飽きたら花へ。こみ合っているときほど、窓の外へ出ていく
      if (f.t >= f.dur && f.name !== 'bug' && R() < (env.crowd >= (env.most ?? 9) ? 0.35 : 0.12)) leave(f, env.view, R);
      else if (f.t >= f.dur && spot) sendTo(f, spot);
      else if (got && sp.hover) Object.assign(f, { mode: 'hover', left: Math.max(0, f.dur - f.t), dur: span(sp.hover, R), t: 0 });
      if (f.mode !== 'leave') f.goal = wander(f, env.view, R);
      f.gt = 0;
    }
    want = toward(f, f.goal, sp.hover ? Math.min(sp.speed, 12 + d * 2.5) : sp.speed, sp.jit);
    tau = sp.tau;
  }
  // 窓の端へ流れたら、内へ押し戻す
  const m = 14 * f.s,
    push = sp.speed * 1.2;
  if (f.mode !== 'leave') {
    if (f.x < env.view[0] + m) want[0] = push;
    else if (f.x > env.view[2] - m) want[0] = -push;
  }
  if (f.y > env.view[3] - m) want[1] = -push;
  const k = 1 - Math.exp(-dt / tau);
  for (let i = 0; i < 3; i++) {
    f.v[i] += (want[i] - f.v[i]) * k;
    f.p[i] += f.v[i] * dt;
  }
  f.p[2] = clamp(f.p[2], D / (sp.s[1] * 1.05), D / (sp.s[0] * 0.95));
  settle(f, x0, y0, dt);
  if (f.mode !== 'hover' && Math.abs(f.vx) > 0.25 * sp.speed * f.s) f.face = f.vx > 0 ? 1 : -1;
  return f;
}
function toward(f, g, v, jit) {
  const d = dist3(f.p, g) || 1,
    c = f.clock,
    j = v * jit;
  return [
    ((g[0] - f.p[0]) / d) * v + j * (Math.sin(c * 2.9 + f.ph[0]) + 0.6 * Math.sin(c * 5.3 + f.ph[1])),
    ((g[1] - f.p[1]) / d) * v + j * 0.8 * (Math.sin(c * 3.7 + f.ph[1]) + 0.6 * Math.sin(c * 6.1 + f.ph[2])),
    ((g[2] - f.p[2]) / d) * v + j * Math.sin(c * 1.9 + f.ph[2])
  ];
}
export function takeoff(f, R = Math.random) {
  const a = R() * 6.283,
    v = f.spec.speed * 0.5;
  Object.assign(f, { mode: 'fly', t: 0, dur: span(f.spec.fly, R), spot: null, goal: null, v: [Math.cos(a) * v, -v, Math.sin(a) * v] });
}
