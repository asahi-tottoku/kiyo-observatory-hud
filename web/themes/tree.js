/* テーマ「セフィロト」：07＝生命の樹（10 の球＝CPU の多いプロセス上位10、根の蓮＝PC 全体の CPU）、10＝樹の上の司令役と子の配置、11＝金の帯。
   参考は作者の見本画像（2026-11-29）。球の色は「位置の飾り」でデータではない（凡例に書く）。新しい起動は橙の輪、消えたものは赤の輪（意味は固定） */
import { t as tr } from '../core/i18n.js';
import { CFG, FS } from '../core/config.js';
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import { mcol, hash } from '../core/util.js';
import {
  C,
  pal,
  rgba,
  rng,
  off,
  makeNoise,
  sized,
  still,
  glowDot,
  spikes,
  label,
  legend,
  centerReadout,
  procs,
  named,
  endpoints,
  kernelRate,
  fieldFooter,
  agents,
  placer,
  textBox,
  joinBox,
  launchBox,
  SD,
  quadPts,
  bendCands,
  stickyPick,
  spotId,
  polyLen,
  causeSpot,
  causeDraw
} from './kit.js';
import { tokenBars } from './space.js';
import { subName, subAvoid, orchName, handoff } from './common5.js';

/* 樹の形（見本画像の並び）。[x の段, y の段]。x は ±1、y は 0〜4.85。11 番目（6.3）は根の蓮 */
export const POS = [
  [0, 0],
  [-1, 1.05],
  [1, 1.05],
  [0, 2],
  [-1, 2.65],
  [1, 2.65],
  [0, 3.5],
  [-1, 4.05],
  [1, 4.05],
  [0, 4.85]
];
const ROOT = [0, 6.3];
export const PATHS = [
  [0, 1],
  [0, 2],
  [1, 2],
  [1, 3],
  [2, 3],
  [1, 4],
  [2, 5],
  [3, 4],
  [3, 5],
  [4, 6],
  [5, 6],
  [4, 7],
  [5, 8],
  [6, 7],
  [6, 8],
  [7, 9],
  [8, 9],
  [0, 3],
  [3, 6],
  [6, 9],
  [9, 10]
];
// 球の色（飾り。橙・赤は注意・危険の意味なので使わない）
const ORB = ['#fff4dc', '#8fb6ff', '#ffb8ea', '#6ff0b8', '#fff09a', '#9ad7ff', '#fffbe8', '#c7a4ff', '#8ff3ff', '#8ea0ff'];
const GOLD = '#ffeec4';

/* ガラスの球。col＝球の色、a＝明るさ、ring＝外側の輪の色（新しい起動・消えた・司令役など）。dash＝自己申告なら輪を破線 */
export function orb(x, y, r, col, a = 1, ring = null, dash = false) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.6);
  halo.addColorStop(0, rgba(col, 0.45 * a));
  halo.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.6, 0, 7);
  ctx.fill();
  ctx.restore();
  ctx.save();
  const body = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.05, x, y, r);
  body.addColorStop(0, rgba('#ffffff', 0.95 * a));
  body.addColorStop(0.35, rgba(col, 0.85 * a));
  body.addColorStop(1, rgba(col, 0.25 * a));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
  ctx.strokeStyle = rgba('#ffffff', 0.7 * a);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.strokeStyle = rgba('#ffffff', 0.25 * a);
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.78, r * 0.3, 0, 0, 7);
  ctx.stroke(); // 球の中の模様（飾り）
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.3, r * 0.78, 0, 0, 7);
  ctx.stroke();
  ctx.fillStyle = rgba('#ffffff', 0.55 * a);
  ctx.beginPath();
  ctx.ellipse(x - r * 0.35, y - r * 0.42, r * 0.28, r * 0.14, -0.5, 0, 7);
  ctx.fill();
  if (ring) {
    ctx.strokeStyle = rgba(ring, 0.9);
    ctx.lineWidth = 2;
    if (dash) ctx.setLineDash([4, 3]);
    ctx.shadowColor = rgba(ring, 1);
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(x, y, r + 5, 0, 7);
    ctx.stroke();
  }
  ctx.restore();
  spikes(x, y, r * 1.6, '#ffffff', 0.55 * a);
}
/* 夜空の下地（星雲と星）。重いので大きさが変わったときだけ作る */
function sky(w, h, seed) {
  const c = off(w, h),
    g = c.getContext('2d'),
    r = rng(seed),
    n = makeNoise(seed);
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#060a2a');
  bg.addColorStop(0.6, '#0a0c34');
  bg.addColorStop(1, '#120a3a');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  const q = 4,
    sw = Math.ceil(w / q),
    sh = Math.ceil(h / q),
    t = off(sw, sh),
    tg = t.getContext('2d'),
    id = tg.createImageData(sw, sh),
    d = id.data;
  for (let y = 0; y < sh; y++)
    for (let x = 0; x < sw; x++) {
      const v = n(x * 0.025, y * 0.025) * 0.7 + n(x * 0.07 + 5, y * 0.07) * 0.3,
        e = Math.max(0, v - 0.45) * 2.2,
        i = (y * sw + x) * 4,
        side = Math.abs(x / sw - 0.5) * 2;
      d[i] = 110 + 60 * v;
      d[i + 1] = 80 + 40 * v;
      d[i + 2] = 230;
      d[i + 3] = Math.min(255, e * 150 * (0.35 + side));
    }
  tg.putImageData(id, 0, 0);
  g.imageSmoothingEnabled = true;
  g.filter = 'blur(6px)';
  g.drawImage(t, 0, 0, w, h);
  g.filter = 'none';
  for (let i = 0; i < (w * h) / 1800; i++) {
    const x = r() * w,
      y = r() * h,
      b = r();
    g.fillStyle = `rgba(${b > 0.8 ? '255,240,215' : '200,215,255'},${0.2 + b * 0.6})`;
    g.fillRect(x, y, b > 0.93 ? 2 : 1, b > 0.93 ? 2 : 1);
  }
  return c;
}
/* 根の蓮（飾り）。花びらは半透明 */
function lotus(x, y, s, a = 1) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [n, len, wid, al] of [
    [7, 70, 22, 0.25],
    [5, 55, 18, 0.35]
  ])
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (i - (n - 1) / 2) * ((Math.PI * 0.8) / (n - 1)),
        L = len * s * (1 - Math.abs(i - (n - 1) / 2) * 0.06);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang + Math.PI / 2);
      const g = ctx.createLinearGradient(0, 0, 0, -L);
      g.addColorStop(0, rgba('#ffffff', al * a));
      g.addColorStop(1, rgba('#c9a8ff', al * 0.4 * a));
      ctx.fillStyle = g;
      ctx.strokeStyle = rgba('#f4e8ff', 0.55 * a);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(wid * s, -L * 0.35, wid * s * 0.6, -L * 0.8, 0, -L);
      ctx.bezierCurveTo(-wid * s * 0.6, -L * 0.8, -wid * s, -L * 0.35, 0, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  ctx.restore();
}
/* 床の光の輪（飾り。点線の輪だけ回る） */
function floor(x, y, R, t, w, h) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  still('tr-floor', w, h, `${x},${y},${R},${rgba(C.base, 1)},${rgba(GOLD, 1)}`, 1, () => floorStill(x, y, R));
  ctx.shadowColor = rgba(C.base, 1);
  ctx.shadowBlur = 10;
  ctx.lineWidth = 1.1;
  ctx.setLineDash([2, 7]);
  ctx.lineDashOffset = t * 20;
  ctx.strokeStyle = rgba(GOLD, 0.5);
  ctx.beginPath();
  ctx.ellipse(x, y, R * 0.45, R * 0.45 * 0.18, 0, 0, 7);
  ctx.stroke();
  ctx.restore();
}
// 床の光の、動かない分
function floorStill(x, y, R) {
  ctx.save();
  const fl = ctx.createRadialGradient(x, y, 0, x, y, R);
  fl.addColorStop(0, 'rgba(255,240,210,.5)');
  fl.addColorStop(0.3, 'rgba(150,120,255,.18)');
  fl.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.18);
  ctx.fillStyle = fl;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, 7);
  ctx.fill();
  ctx.restore();
  [0.2, 0.36, 0.55, 0.75, 0.95].forEach((f, i) => {
    ctx.strokeStyle = i % 2 ? `rgba(140,170,255,${0.45 - f * 0.25})` : rgba(C.base, 0.7 - f * 0.35);
    ctx.lineWidth = i === 0 ? 2 : 1.1;
    ctx.shadowColor = rgba(C.base, 1);
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.ellipse(x, y, R * f, R * f * 0.18, 0, 0, 7);
    ctx.stroke();
  });
  ctx.restore();
}

/* ---------- 07 生命の樹 ---------- */
const st = { key: '', pos: new Map(), rank: [], rankT: -9, tick: 0, beam: 0 };
function d07(w, h, now, dt) {
  pal();
  const S = D.S,
    load = (S ? D.disp.cpu : 0) / 100,
    s = Math.max(0.3, Math.min(w / 900, h / 840)),
    cx = w / 2;
  const U = 100 * s,
    X = 175 * s,
    y0 = h / 2 - 330 * s,
    P = ([a, b]) => [cx + a * X, y0 + b * U];
  const key = `${Math.round(w)}x${Math.round(h)}`;
  if (st.key !== key) {
    st.key = key;
    st.pos.clear();
  }
  ctx.drawImage(
    sized('tr-07', w, h, () => sky(w, h, 7)),
    0,
    0,
    w,
    h
  );
  const ringC = P([0, 2.45]),
    RR = 330 * s,
    rootP = P(ROOT);
  // 大きな輪と横に広がる軌道（飾り）。光の強さは CPU（実測）で少し変わる
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  still('tr-ring', w, h, rgba(C.base, 1), 0.7 + 0.3 * Math.min(1, load), k => {
    ctx.shadowColor = rgba(C.base, 1);
    ctx.shadowBlur = 12;
    [
      [1, 0.55, 2],
      [1.06, 0.3, 1],
      [0.93, 0.2, 1]
    ].forEach(([f, al, lw]) => {
      ctx.strokeStyle = rgba(C.base, al * k);
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.ellipse(ringC[0], ringC[1], RR * f * 0.9, RR * f, 0, 0, 7);
      ctx.stroke();
    });
    ctx.shadowBlur = 0;
  });
  [
    [1.45, 0.2],
    [1.75, 0.16],
    [2.1, 0.12]
  ].forEach(([f, al], i) => {
    ctx.strokeStyle = rgba(i % 2 ? '#a9b8ff' : GOLD, al);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(ringC[0], ringC[1] + 30 * s, RR * f, RR * f * 0.22, 0, 0, 7);
    ctx.stroke();
  });
  ctx.restore();
  [-1, 1].forEach(sd => {
    const x = ringC[0] + sd * RR * 0.9,
      y = ringC[1];
    spikes(x, y, 26 * s, GOLD, 0.8);
    ctx.save();
    ctx.strokeStyle = rgba(GOLD, 0.7);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y - 11 * s);
    ctx.lineTo(x + 7 * s, y);
    ctx.lineTo(x, y + 11 * s);
    ctx.lineTo(x - 7 * s, y);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  });
  floor(rootP[0], rootP[1] + 18 * s, 420 * s, now, w, h);
  // 上位10（CPU の多い順。2秒ごとに並べ直す。毎フレーム並べると札がちらつくため）
  const all = procs(now).filter(p => p.fade > 0);
  if (now - st.rankT > 2) {
    st.rankT = now;
    st.rank = all
      .filter(p => !p.dead)
      .sort((a, b) => b.o.cpu - a.o.cpu)
      .slice(0, 10)
      .map(p => p.o.pid);
  }
  const byPid = new Map(all.map(p => [p.o.pid, p])),
    top = st.rank.map(pid => byPid.get(pid)).filter(Boolean);
  // ほかのプロセス＝小さな星（PID から決まった場所。大きさ＝メモリ）
  for (const p of all)
    if (!st.pos.has(p.o.pid)) {
      const r = rng(Math.floor(hash('t' + p.o.pid) * 1e9)),
        a = r() * 6.283,
        d = Math.sqrt(r()) * 0.95;
      st.pos.set(p.o.pid, [ringC[0] + Math.cos(a) * d * RR * 0.95, ringC[1] + Math.sin(a) * d * RR * 1.05]);
    }
  for (const pid of st.pos.keys()) if (!D.nodes.has(pid)) st.pos.delete(pid);
  const topSet = new Set(st.rank);
  for (const p of all)
    if (!topSet.has(p.o.pid)) {
      const [x, y] = st.pos.get(p.o.pid);
      glowDot(
        x,
        y,
        (0.8 + Math.sqrt(p.o.mem) / 22) * Math.max(0.6, s),
        p.dead ? C.crit : p.fresh ? C.warn : '#cfd8ff',
        Math.min(1, 0.3 + p.heat * 1.5 + (p.fresh ? 0.5 : 0)) * p.fade
      );
    }
  // 道（22 の小径にあたる線）。光の粒の速さ＝CPU の使用率（実測）、中央の柱の明るさ＝処理の切り替え/s のふだんとの比（実測）
  const kr = kernelRate();
  st.tick += dt * (0.2 + 1.4 * load);
  st.beam += dt * Math.min(4, Math.max(0.3, kr));
  const node = i => (i === 10 ? rootP : P(POS[i]));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  // 中央の柱（明るさが変わる）と、ほかの道（変わらない）を別々の絵にする
  const midP = ([a, b]) => (a === 0 && b === 3) || (a === 3 && b === 6) || (a === 6 && b === 9) || b === 10,
    paths = (mid, al) => {
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(C.base, al);
      ctx.lineWidth = mid ? 3 * s + 1 : 2 * s + 0.6;
      ctx.shadowColor = rgba(C.base, 1);
      ctx.shadowBlur = 10;
      for (const q of PATHS) {
        if (midP(q) !== mid) continue;
        ctx.beginPath();
        ctx.moveTo(...node(q[0]));
        ctx.lineTo(...node(q[1]));
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
    };
  still('tr-side', w, h, rgba(C.base, 1), 1, k => paths(false, 0.5 * k));
  still('tr-mid', w, h, rgba(C.base, 1), (0.55 + 0.25 * Math.min(1, kr / 2)) / 0.8, k => paths(true, 0.8 * k));
  // 柱：根から天へ上る光（処理の切り替えの比に連動）
  const top0 = node(0);
  const bg = ctx.createLinearGradient(0, top0[1] - 80 * s, 0, rootP[1]);
  bg.addColorStop(0, rgba(GOLD, 0));
  bg.addColorStop(0.15, rgba(GOLD, 0.35));
  bg.addColorStop(1, rgba(GOLD, 0.5));
  ctx.fillStyle = bg;
  ctx.fillRect(cx - 1.5, top0[1] - 80 * s, 3, rootP[1] - top0[1] + 80 * s);
  if (CFG.particles) {
    const n = Math.round(Math.min(40, Math.max(6, 14 * kr)));
    for (let j = 0; j < n; j++) {
      const q = 1 - ((st.beam * 0.18 * (0.7 + (j % 4) * 0.1) + j * 0.173) % 1),
        y = top0[1] + (rootP[1] - top0[1]) * q;
      ctx.fillStyle = rgba(kr > 1.3 ? '#ffffff' : GOLD, 0.7 * Math.sin(q * Math.PI));
      ctx.fillRect(cx - 1.5 + (((j * 7) % 5) - 2), y - 1.5, 3, 3);
    }
  }
  PATHS.forEach(([a, b], i) => {
    if (b === 10) return;
    const A = node(a),
      B = node(b),
      ph = (st.tick * (0.6 + (i % 3) * 0.15) + i * 0.31) % 1;
    glowDot(A[0] + (B[0] - A[0]) * ph, A[1] + (B[1] - A[1]) * ph, 1.6 * Math.max(0.7, s), '#ffffff', 0.8);
  });
  ctx.restore();
  // 根の蓮と、PC 全体の CPU
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  still('tr-lotus', w, h, '', 1, () => lotus(rootP[0], rootP[1] + 30 * s, s * 1.15));
  ctx.restore();
  ctx.save();
  const R1 = 44 * Math.max(0.55, s),
    dg = ctx.createRadialGradient(...rootP, 0, ...rootP, R1);
  dg.addColorStop(0, 'rgba(20,14,60,.95)');
  dg.addColorStop(1, 'rgba(12,8,40,.88)'); // 文字が読めるよう暗い円の上に
  ctx.fillStyle = dg;
  ctx.beginPath();
  ctx.arc(...rootP, R1, 0, 7);
  ctx.fill();
  ctx.strokeStyle = rgba(C.base, 0.9);
  ctx.lineWidth = 1.6;
  ctx.shadowColor = rgba(C.base, 1);
  ctx.shadowBlur = 16;
  ctx.stroke();
  ctx.restore();
  centerReadout(rootP[0], rootP[1] - 2 * s, Math.max(0.5, Math.min(0.8, s * 0.85)), R1 + 2 * s + 4); // 根の円（R1）ごと避ける
  // 10 の球＝上位10のプロセス。大きさ＝メモリ、明るさ＝CPU（実測）
  const fits = placer(),
    legItems = ['● 球＝CPU の多いプロセス上位10', '球の色＝飾り', '・ 光の粒の速さ＝CPU', '― 水色の線＝通信先', '● 橙の輪＝新しい起動'];
  fits.blockBox(...legend(w, legItems, 16, false));
  const lbx = launchBox(now);
  if (lbx) fits.blockBox(...lbx);
  const lv = (CFG.opt['07'] || {}).names || 'mid',
    nL = { off: 0, few: 4, mid: 10, many: 10 }[lv] ?? 10;
  const orbs = POS.map((q, i) => {
    const [x, y] = P(q),
      p = top[i],
      r = (i === 0 ? 30 : i === 6 ? 18 : 24) * Math.max(0.5, s) * (p ? 0.75 + Math.min(0.45, Math.sqrt(p.o.mem) / 90) : 0.7);
    fits.blockBox(x - r, y - r, x + r, y + r);
    return { x, y, r, p, i };
  });
  orbs.forEach(({ x, y, r, p, i }) =>
    orb(
      x,
      y,
      r,
      ORB[i],
      p ? Math.min(1, 0.5 + p.heat * 1.2 + (p.fresh ? 0.3 : 0)) * p.fade : 0.25,
      p ? (p.dead ? C.crit : p.fresh ? C.warn : null) : null
    )
  );
  // 原因の札の場所を先に取る（球に付ける）
  const cz = causeSpot(
    fits,
    all,
    pid => {
      // 球は pid で引く（上位のプロセスが終わった直後は st.rank と orbs の番号がずれるため）
      const o = orbs.find(o => o.p && o.p.o.pid === pid);
      return o ? [o.x, o.y, o.r] : st.pos.get(pid) || null;
    },
    w,
    now
  );
  orbs.forEach(({ x, y, r, p, i }) => {
    if (!p || i >= nL) return;
    const nm = p.o.name.slice(0, 16),
      pc = p.o.cpu.toFixed(1) + '%',
      col = p.fresh ? C.warn : C.hi;
    const tries = POS[i][0] < 0 ? ['left', 'right'] : ['right', 'left'];
    for (const side of tries) {
      const tx = side === 'left' ? x - r - 10 : x + r + 10,
        al = side === 'left' ? 'right' : 'left';
      const b = joinBox(textBox(nm, tx, y - 2, 12, al), textBox(pc, tx, y + 14, 11, al));
      if (b[0] < 2 || b[2] > w - 2) continue;
      if (fits.box(...b)) {
        label(nm, tx, y - 2, col, 12, al);
        label(pc, tx, y + 14, rgba(C.hi, 0.7), 11, al);
        break;
      }
    }
  });
  if (lv === 'many')
    all
      .filter(p => !topSet.has(p.o.pid) && named(p))
      .forEach(p => {
        const [x, y] = st.pos.get(p.o.pid),
          t = p.o.name.slice(0, 14);
        if (fits.box(...textBox(t, x + 6, y - 5, 9))) label(t, x + 6, y - 5, rgba(C.hi, 0.7), 9);
      });
  // 通信先＝左右の軌道の端の星（IP のまま。名前の逆引きはしない）
  const E = endpoints();
  E.list.forEach(e => {
    const left = e.h < 0.5;
    e.x = left ? 8 : w - 8;
    e.y = (h > 360 ? 80 : 30) + ((e.h * 2) % 1) * Math.max(20, h - (h > 360 ? 200 : 70));
  });
  const where = pid => {
    const o = orbs.find(o => o.p && o.p.o.pid === pid); // pid で引く（番号のずれで隣の球に線が付かないように）
    return o ? [o.x, o.y] : st.pos.get(pid);
  };
  ctx.save();
  for (const e of E.list)
    for (const pid of e.pids) {
      const q = where(pid);
      if (!q) continue;
      const fr = E.fresh(pid, e.ip);
      ctx.strokeStyle = rgba(C.acc, fr ? 0.7 : 0.18);
      ctx.lineWidth = fr ? 1.3 : 0.7;
      ctx.beginPath();
      ctx.moveTo(q[0], q[1]);
      ctx.quadraticCurveTo((q[0] + e.x) / 2, e.y, e.x, e.y);
      ctx.stroke();
    }
  ctx.restore();
  E.list.forEach((e, i) => {
    glowDot(e.x, e.y, 1.8, C.acc, 0.9);
    if (i >= E.ipN) return;
    const l = e.x < w / 2,
      tx = e.x + (l ? 6 : -6),
      al = l ? 'left' : 'right';
    if (fits.box(...textBox(e.ip, tx, e.y - 6, 10, al))) label(e.ip, tx, e.y - 6, rgba(C.acc, 0.8), 10, al);
  });
  if (D.level > 0.3) {
    ctx.save();
    const v = ctx.createRadialGradient(ringC[0], ringC[1], 100 * s, ringC[0], ringC[1], Math.max(w, h) * 0.75);
    v.addColorStop(0, rgba(C.base, 0));
    v.addColorStop(1, rgba(C.base, 0.16 * Math.min(1, D.level)));
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  causeDraw(cz);
  legend(w, legItems);
  fieldFooter(w, h, now, rootP[0], rootP[1], 420 * s, E.list.length, '柱の光');
}

/* ---------- 10 樹の上の司令役と子（自己申告。道は破線） ---------- */
function d10(w, h, now) {
  pal();
  const A = agents(),
    k = Math.max(0.35, Math.min(w / 420, h / 480)),
    cx = w / 2,
    U = 64 * k,
    X = 96 * k,
    y0 = h / 2 - 2.6 * U,
    P = ([a, b]) => [cx + a * X, y0 + b * U];
  ctx.drawImage(
    sized('tr-10', w, h, () => sky(w, h, 10)),
    0,
    0,
    w,
    h
  );
  const fits = placer();
  // 樹の位置：0＝司令役、1〜9＝子（ログに出た順に、左右の端の位置から埋める。真ん中の列の位置は道が 6 本集まり、名前の置き場が無いので、
  // 子が 7 人以上のときだけ使う）。入りきらない子は数だけ出す。slot[i - 1]＝位置 i の子
  const ORDER = [1, 2, 4, 5, 7, 8, 3, 6, 9],
    slot = Array(9).fill(undefined);
  A.subs.slice(0, 9).forEach((a, j) => (slot[ORDER[j] - 1] = a));
  const more = A.subs.length - Math.min(9, A.subs.length);
  const busy = i => (i === 0 ? A.orchBusy : slot[i - 1] && slot[i - 1].s === 'run');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.setLineDash(SD([5, 4]));
  ctx.lineDashOffset = -now * 20;
  PATHS.forEach(([a, b]) => {
    if (b === 10) return;
    const on = (a === 0 || slot[a - 1]) && slot[b - 1],
      hot = on && ((busy(a) && busy(b)) || (a === 0 && busy(b)));
    ctx.strokeStyle = rgba(C.base, hot ? 0.85 : on ? 0.4 : 0.12);
    ctx.lineWidth = hot ? 2 : 1.2;
    ctx.shadowColor = rgba(C.base, 1);
    ctx.shadowBlur = hot ? 10 : 0;
    ctx.beginPath();
    ctx.moveTo(...P(POS[a]));
    ctx.lineTo(...P(POS[b]));
    ctx.stroke();
    fits.line([P(POS[a]), P(POS[b])], ctx.lineWidth); // 名前が道（空いた位置への薄い道も）の上に乗らないように
  });
  ctx.restore();
  // 球の場所取り（下で描く球と同じ大きさ）と、子・司令役の名前のいまの場所を先に押さえる（コネクタの線は、そこを通らない道を選ぶ）
  const rk = Math.min(1.2, k),
    [ox, oy] = P(POS[0]),
    oc = A.sess ? mcol(A.orch) : '#8a80a8',
    s12 = 12 * FS.k,
    od = Math.max(15 * rk * 1.15 + 7, 15 * rk * 1.15 * 1.6), // 脈打つ球（いちばん大きいとき 15×1.15）の光の輪（r＋5、太さ 2）と光の筋（r×1.6）まで
    nr = Math.max(11 * rk + 6, 18 * rk); // 子の名前を置く半径（球のまわりの光の輪と光の筋の外）
  fits.blockBox(ox - od, oy - od, ox + od, oy + od);
  slot.forEach((a, j) => {
    if (!a) return;
    const [x, y] = P(POS[j + 1]),
      d = Math.max((a.s === 'run' || a.s === 'fail' ? 11 : 9) * rk + 7, 18 * rk);
    fits.blockBox(x - d, y - d, x + d, y + d);
    subAvoid(a, x, y, nr, ox, fits, [ox, oy]);
  });
  // 司令役の名前の候補：球の上（光の輪の上に文字の下の出っぱりがかからない高さ）→ 右 → 左 → 右上 → 左上 → もう少し右・左
  // （小さい窓では上が窓の外になるので、横の空いている所へ。前の所が空いているうちは動かさない）
  const oCands = [
    [ox, oy - od + 1 - 3 - s12 * 0.3, 'center'],
    [ox + od + 4, oy + s12 * 0.35, 'left'],
    [ox - od - 4, oy + s12 * 0.35, 'right'],
    [ox + od * 0.8, oy - od * 0.8, 'left'],
    [ox - od * 0.8, oy - od * 0.8, 'right'],
    [ox + od + 18, oy + s12 * 0.35, 'left'],
    [ox - od - 18, oy + s12 * 0.35, 'right']
  ];
  if (A.sess) {
    const c = oCands[spotId('orch') ?? 0] || oCands[0];
    fits.avoid(...textBox(A.orch, c[0], c[1], 12, c[2], true));
  }
  // コネクタ＝左右から入る線（使われている間だけ光る。使っている子の球へつなぐ）。使われている線は、球・名前を横切らない曲げ方を
  // 候補から選ぶ（前の曲げ方が空いているうちは変えない）
  A.conns.forEach((c, i) => {
    const left = i % 2 === 0,
      n2 = Math.ceil(A.conns.length / 2),
      j = Math.floor(i / 2),
      y = 26 + ((j + 0.5) * (h - 52)) / Math.max(1, n2),
      x = left ? 6 : w - 6;
    const si = c.on ? slot.findIndex(a => a && a.m === c.on) : -1,
      to = c.on === A.orch ? [ox, oy] : si >= 0 ? P(POS[si + 1]) : null,
      [tx, ty] = to || [cx + (left ? -1.3 : 1.3) * X, y],
      qs = [[(x + tx) / 2, y], ...(to ? bendCands([x, y], to) : [])],
      paths = qs.map(q => quadPts([x, y], q, [tx, ty])),
      q =
        qs[
          to
            ? stickyPick(
                'tcn:' + c.id,
                qs.length,
                n => fits.cost(paths[n], [w, h]),
                n => (n ? polyLen(paths[n]) : 0)
              )
            : 0
        ];
    ctx.save();
    ctx.setLineDash(SD([3, 5]));
    ctx.lineDashOffset = -now * 16;
    ctx.strokeStyle = c.on ? rgba(mcol(c.on), 0.7) : rgba(C.acc, c.used ? 0.3 : 0.12);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(q[0], q[1], tx, ty);
    ctx.stroke();
    ctx.restore();
    fits.line(quadPts([x, y], q, [tx, ty]), 1.2); // 使っていない薄い線も、名前がその上に乗らないように
    label(c.label, x, y - 6, c.on ? rgba(mcol(c.on), 1) : rgba(C.hi, c.used ? 0.7 : 0.4), 10, left ? 'left' : 'right');
    fits.blockBox(...textBox(c.label, x, y - 6, 10, left ? 'left' : 'right'));
  });
  // 作業中の子へ、司令役の球から光の線（渡す・返すの玉が走る）
  handoff(
    A,
    [ox, oy],
    a => {
      const i = slot.indexOf(a);
      return i >= 0 ? P(POS[i + 1]) : null;
    },
    now,
    mcol,
    { fits }
  );
  // 空いた位置は薄い球、子のいる位置はモデルの色の球（輪は破線＝自己申告）
  const dots = [];
  POS.forEach((q, i) => {
    const [x, y] = P(q);
    if (i === 0) {
      const pulse = A.orchBusy ? 1 + 0.15 * Math.sin(now * 6) : 1;
      orb(x, y, 15 * rk * pulse, oc, A.sess ? 1 : 0.4, oc, !D.real);
      return;
    }
    const a = slot[i - 1];
    if (!a) {
      orb(x, y, 7 * rk, ORB[i], 0.15);
      return;
    }
    const fail = a.s === 'fail',
      col = fail ? C.crit : mcol(a.m),
      kk = fail ? 0.5 + 0.5 * Math.sin(now * 7) : a.s === 'idle' ? 0.35 : a.s === 'done' ? 0.65 : 1;
    orb(x, y, (a.s === 'run' ? 11 : 9) * rk, col, kk, a.s === 'run' || fail ? col : null, !D.real);
    dots.push({ a, x, y, col, kk });
  });
  // 名前は NEON の ORBIT と同じ書式（公式の書き方の太字だけ。黒い札・状態の文字は出さない。2026-12-01 作者の指示）
  if (A.sess) orchName(A, oCands[0][0], oCands[0][1], oc, { fits, w, h, cands: oCands });
  else {
    label('NO SESSION LOG', cx, h - 14, rgba(C.hi, 0.6), 12, 'center', true);
    fits.blockBox(...textBox('NO SESSION LOG', cx, h - 14, 12, 'center', true));
  }
  if (more > 0) label(tr('ほか {n}', { n: more }), w - 8, h - 8, rgba(C.hi, 0.6), 10, 'right');
  dots.forEach(t => subName(t.a, t.x, t.y, nr, ox, w, h, fits, mcol(t.a.m), now, [ox, oy])); // 光の輪と光の筋の外に
}

const d11 = (w, h) => tokenBars(w, h, { spikes: true, col: GOLD });
export default { '07': d07, 10: d10, 11: d11 };
