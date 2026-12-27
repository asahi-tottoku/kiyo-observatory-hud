/* テーマ「脳」：07＝横顔の脳（結節＝プロセス、脳幹の束、台座の輪）、10＝上から見た脳の地図、11＝神経の帯。
   07・10 の脳の絵は、作者の見本画像（2026-12-03）を切り抜いたもの（下の IMG） */
import { loadFor } from '../core/themeload.js';
import { CFG } from '../core/config.js';
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import { mcol, hash } from '../core/util.js';
import {
  C,
  pal,
  rgba,
  rng,
  glowDot,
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
  fnt,
  quadPts,
  SD,
  causeSpot,
  causeDraw
} from './kit.js';
import { tokenBars } from './space.js';
import { orchName, subName, handoff } from './common5.js';
import { GRID, ROWS } from './brain/shape.js';

/* 絵（作者の見本 design/brain/src.webp を tools/brain_cut.py で切り抜いたもの。2026-12-03）。
   地は黒（0）なので、加算（lighter）で重ねる。side＝07 の横顔の脳（脳幹と台座まで）、top＝10 の上から見た脳。
   脳の模様・脳幹の繊維・台座の輪の絵は飾り（データのふりはさせない）。結節・光の粒・線はコードで描く */
const SIDE_W = 980,
  SIDE_H = 790,
  TOP_W = 252,
  TOP_H = 256;
const SIDE_CPU = [413, 305, 80]; // 07 の CPU の輪の中心と半径（side の座標。見本の輪のあった所）
const STEM = { x: 490, top: 525, mid: 630, foot: 712 }; // 07 の脳幹（side の座標）
const TOP_C = [125, 126]; // 10 の脳の真ん中（top の座標）
const TOP_PLAT = [125, 238, 118]; // 10 の台座の輪（中心 x, y, 横の半径）
const BG = '#0e071f'; // 窓の地（ふだんの窓の地の色とそろえる）
const IMG = {};
let imgFail = false;
if (typeof Image !== 'undefined')
  for (const n of ['side', 'top']) {
    const im = new Image();
    im.onload = () => (IMG[n] = im);
    im.onerror = () => (imgFail = true);
    loadFor('brain', im, new URL(`./brain/${n}.webp`, import.meta.url).href);
  }
/* 横顔の脳の中（結節を置ける升目。shape.js）の、置ける升の一覧 */
const INNER = [];
ROWS.forEach((r, y) => {
  for (let x = 0; x < r.length; x++) if (r[x] === '1') INNER.push([x, y]);
});
function notReady(w, h, n) {
  if (IMG[n]) return false;
  label(imgFail ? '絵（web/themes/brain/）を読めません' : '…', w / 2, h / 2, rgba(imgFail ? C.warn : C.hi, 0.6), 12, 'center');
  return true;
}

/* ---------- 07 横顔の脳 ---------- */
const st = { key: '', pos: new Map(), links: [], linkT: 0, tick: 0, fib: 0 };
function d07(w, h, now, dt) {
  pal();
  // 窓の地を塗っておく（黒地の絵を加算で重ねるので、塗らないと絵の範囲だけが暗い四角に見える）
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, w, h);
  if (notReady(w, h, 'side')) return;
  const S = D.S,
    load = (S ? D.disp.cpu : 0) / 100; // 注意・危険のときの揺れは、ウィンドウそのものを揺らす仕組み（web/core）に任せる。ここでは揺らさない
  // 絵を窓に収める（脳がまるごと見えるように。余った所は暗い地のまま）
  const s = Math.max(0.2, Math.min((w - 16) / SIDE_W, (h - 20) / SIDE_H)),
    ox = (w - SIDE_W * s) / 2,
    oy = (h - SIDE_H * s) / 2 + 4,
    X = x => ox + x * s,
    Y = y => oy + y * s,
    cx = X(SIDE_CPU[0]),
    cy = Y(SIDE_CPU[1]);
  const key = `${Math.round(w)}x${Math.round(h)}`;
  if (st.key !== key) {
    st.key = key;
    st.pos.clear();
    st.linkT = 0;
  }
  const bg = ctx.createRadialGradient(cx, cy, 50 * s, cx, cy, 560 * s);
  bg.addColorStop(0, 'rgba(120,60,230,.22)');
  bg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(IMG.side, ox, oy, SIDE_W * s, SIDE_H * s);
  ctx.restore();
  // 脳幹を流れる光（絵の繊維に沿って下りる）。速さと数は、処理の切り替え/s の「ふだんとの比」に連動（19 の粒子と同じ実測）
  const kr = kernelRate(),
    kf = Math.min(4, Math.max(0.25, Math.pow(kr, 1.5)));
  st.fib += dt * kf;
  const fiber = (i, q) => {
    const kk = (i - 45) / 45,
      x0 = X(STEM.x + kk * 70),
      y0 = Y(STEM.top),
      c1x = X(STEM.x + kk * 30),
      c1y = Y(STEM.mid - 30),
      c2x = X(STEM.x + kk * 26),
      c2y = Y(STEM.mid + 30),
      x3 = X(STEM.x + kk * 160),
      y3 = Y(STEM.foot),
      u = 1 - q;
    return [
      u * u * u * x0 + 3 * u * u * q * c1x + 3 * u * q * q * c2x + q * q * q * x3,
      u * u * u * y0 + 3 * u * u * q * c1y + 3 * u * q * q * c2y + q * q * q * y3
    ];
  };
  if (CFG.particles) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const n = Math.round(Math.min(70, Math.max(10, 26 * kr)));
    for (let j = 0; j < n; j++) {
      const i = (j * 37) % 90,
        q = (st.fib * 0.25 * (0.6 + (j % 5) * 0.12) + j * 0.137) % 1,
        [x, y] = fiber(i, q),
        r = Math.max(1, 1.4 * s);
      ctx.fillStyle = rgba(kr > 1.3 ? C.hi : '#cfe6ff', 0.6 * Math.sin(q * Math.PI));
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();
  }
  // 結節＝プロセス。位置は PID から決まった場所（脳の中の升目。shape.js）に固定
  const P = procs(now).filter(p => p.fade > 0);
  for (const p of P)
    if (!st.pos.has(p.o.pid)) {
      const r = rng(Math.floor(hash('b' + p.o.pid) * 1e9)),
        [gx, gy] = INNER[Math.floor(r() * INNER.length)] || [SIDE_CPU[0] / GRID, SIDE_CPU[1] / GRID];
      st.pos.set(p.o.pid, [X((gx + r()) * GRID), Y((gy + r()) * GRID)]);
    }
  for (const pid of st.pos.keys()) if (!D.nodes.has(pid)) st.pos.delete(pid);
  const nodes = P.map(p => [...st.pos.get(p.o.pid), p]);
  if (now - st.linkT > 1) {
    st.linkT = now; // 近い結節どうしの細い線（1秒に1回だけ計算し直す）
    st.links = [];
    nodes.forEach(a => {
      const near = nodes
        .map((b, j) => [Math.hypot(a[0] - b[0], a[1] - b[1]), j])
        .sort((x, y) => x[0] - y[0])
        .slice(1, 3);
      near.forEach(([, j]) => st.links.push([a[2].o.pid, nodes[j][2].o.pid]));
    });
  }
  const hubs = nodes
    .filter(n => !n[2].dead)
    .sort((a, b) => b[2].o.cpu - a[2].o.cpu)
    .slice(0, 6);
  // 結節どうしの線は飾り。紫・白で描き、通信先の水色（C.acc）とは色で分ける
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(215,200,255,.24)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (const [a, b] of st.links) {
    const A = st.pos.get(a),
      B = st.pos.get(b);
    if (A && B) {
      ctx.moveTo(A[0], A[1]);
      ctx.lineTo(B[0], B[1]);
    }
  }
  ctx.stroke();
  // よく CPU を使う結節どうしを太い線で。線の上を流れる光の粒の速さ＝CPU の使用率（実測）
  st.tick += dt * (0.25 + 1.6 * load);
  const pairs = [
    [0, 3],
    [0, 2],
    [1, 2],
    [1, 4],
    [3, 5],
    [2, 4],
    [0, 5],
    [2, 3]
  ];
  pairs.forEach(([a, b], i) => {
    const A = hubs[a],
      B = hubs[b];
    if (!A || !B) return;
    ctx.strokeStyle = rgba(C.base, 0.7);
    ctx.lineWidth = 1.6;
    ctx.shadowColor = rgba(C.base, 1);
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(A[0], A[1]);
    ctx.lineTo(B[0], B[1]);
    ctx.stroke();
    ctx.shadowBlur = 0;
    const ph = (st.tick + i * 0.29) % 1;
    glowDot(A[0] + (B[0] - A[0]) * ph, A[1] + (B[1] - A[1]) * ph, 2, '#ffffff', 0.9);
  });
  ctx.lineWidth = 1;
  hubs.forEach(([x, y]) => {
    ctx.strokeStyle = 'rgba(220,130,255,.3)';
    ctx.beginPath();
    for (const n of nodes)
      if (Math.hypot(n[0] - x, n[1] - y) < 150 * s) {
        ctx.moveTo(x, y);
        ctx.lineTo(n[0], n[1]);
      }
    ctx.stroke();
  });
  ctx.restore();
  for (const [x, y, p] of nodes) {
    const col = p.dead ? C.crit : p.fresh ? C.warn : p.o.flow < 0.5 ? '#7fc4ff' : '#d79bff';
    glowDot(x, y, (1.3 + Math.sqrt(p.o.mem) / 13) * Math.max(0.6, s), col, Math.min(1, 0.45 + p.heat * 1.4 + (p.fresh ? 0.5 : 0)) * p.fade);
  }
  hubs.forEach(([x, y, p]) => {
    const col = p.fresh ? C.warn : '#ff7af5';
    glowDot(x, y, (4 + Math.sqrt(p.o.mem) / 22) * Math.max(0.6, s), col);
    ctx.strokeStyle = rgba(col, 0.7);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, (10 + Math.min(20, p.o.cpu)) * Math.max(0.6, s), 0, 7);
    ctx.stroke();
  });
  // 中央の CPU
  ctx.save();
  const R1 = SIDE_CPU[2] * s,
    dg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R1);
  dg.addColorStop(0, 'rgba(40,16,90,.95)');
  dg.addColorStop(1, 'rgba(20,8,50,.85)');
  ctx.fillStyle = dg;
  ctx.beginPath();
  ctx.arc(cx, cy, R1, 0, 7);
  ctx.fill();
  ctx.strokeStyle = rgba(C.base, 0.95);
  ctx.lineWidth = 2;
  ctx.shadowColor = rgba(C.base, 1);
  ctx.shadowBlur = 22;
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, R1 * 1.19, 0, 7);
  ctx.stroke();
  // 目盛り 72 本は 1 本の道筋にまとめて引く（影つきの線は 1 本ごとにぼかしが要る。2026-12-27）
  ctx.beginPath();
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * 6.283 + st.tick * 0.4,
      l = (i % 6 ? 4 : 9) * s,
      r0 = R1 * 1.25;
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * (r0 + l), cy + Math.sin(a) * (r0 + l));
  }
  ctx.stroke();
  ctx.restore();
  centerReadout(cx, cy, Math.max(0.5, Math.min(1.4, s * 1.25)), R1 * 1.25 + 9 * s + 2); // 数値を囲む円と、その外の目盛りの輪（R1×1.25＋9s まで）ごと避ける
  // 引き出し線（CPU の多い順。右クリック →「プロセス名」で数を変えられる）
  const lv = (CFG.opt['07'] || {}).names || 'mid',
    nL = { off: 0, few: 3, mid: 6, many: 6 }[lv] ?? 6;
  const out = [
    [16, 70],
    [w - 16, 66],
    [w - 16, h * 0.42],
    [16, h * 0.5],
    [w - 16, h - 190],
    [16, h - 200]
  ];
  const legItems = ['● 結節＝プロセス', '― 紫・白の線＝飾り', '― 水色の線＝通信先', '・ 光の粒の速さ＝CPU', '● 橙＝新しい起動'];
  // 名前と IP の札は、文字が実際に占める箱どうしで重なりを調べ、重なるときはあとのほうを出さない（凡例の上にも出さない）
  const fits = placer();
  fits.blockBox(...legend(w, legItems, 16, false));
  const cz = causeSpot(fits, P, pid => st.pos.get(pid) || null, w, now); // 原因の札の場所を先に取る
  hubs.slice(0, w < 420 ? Math.min(nL, 2) : nL).forEach(([x, y, p], i) => {
    const [lx, ly] = out[i],
      left = lx < w / 2,
      col = p.fresh ? C.warn : C.hi,
      al = left ? 'left' : 'right',
      tx = lx + (left ? 6 : -6),
      ex = lx + (left ? 90 : -90);
    const nm = p.o.name.slice(0, 18),
      pc = p.o.cpu.toFixed(1) + '%';
    if (
      !fits.box(
        ...joinBox(textBox(nm, tx, ly + 4, 12, al), textBox(pc, tx, ly + 28, 11, al), [
          Math.min(lx, ex) - 3,
          ly + 9,
          Math.max(lx, ex) + 3,
          ly + 15
        ])
      )
    )
      return;
    ctx.strokeStyle = rgba(C.hi, 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(ex, ly + 12);
    ctx.lineTo(lx, ly + 12);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(lx, ly + 12, 2.5, 0, 7);
    ctx.fillStyle = col;
    ctx.fill();
    label(nm, tx, ly + 4, col, 12, al);
    label(pc, tx, ly + 28, rgba(C.hi, 0.7), 11, al);
  });
  if (lv === 'many')
    nodes
      .filter(n => !hubs.includes(n) && named(n[2]))
      .forEach(([x, y, p]) => {
        const t = p.o.name.slice(0, 14);
        if (fits.box(...textBox(t, x + 6, y - 5, 9))) label(t, x + 6, y - 5, rgba(C.hi, 0.7), 9);
      });
  // 通信先＝外への神経（水色の線。IP のまま。名前の逆引きはしない）
  const E = endpoints();
  E.list.forEach(e => {
    const left = e.h < 0.5,
      y = (h > 360 ? 90 : 30) + ((e.h * 2) % 1) * Math.max(20, h - (h > 360 ? 220 : 70)),
      x = left ? 6 : w - 6;
    e.x = x;
    e.y = y;
  });
  ctx.save();
  ctx.lineWidth = 0.8;
  for (const e of E.list)
    for (const pid of e.pids) {
      const q = st.pos.get(pid);
      if (!q) continue;
      const fr = E.fresh(pid, e.ip);
      ctx.strokeStyle = rgba(C.acc, fr ? 0.7 : 0.22);
      ctx.lineWidth = fr ? 1.4 : 0.8;
      ctx.beginPath();
      ctx.moveTo(q[0], q[1]);
      ctx.quadraticCurveTo((q[0] + e.x) / 2, e.y, e.x, e.y);
      ctx.stroke();
    }
  ctx.restore();
  const lbx = launchBox(now);
  if (lbx) fits.blockBox(...lbx); // 起動の知らせが出ている間は、その上に IP を出さない
  E.list.forEach((e, i) => {
    glowDot(e.x, e.y, 1.8, C.acc, 0.9);
    if (i >= E.ipN) return;
    const l = e.x < w / 2,
      tx = e.x + (l ? 6 : -6),
      al = l ? 'left' : 'right';
    if (fits.box(...textBox(e.ip, tx, e.y - 6, 10, al))) label(e.ip, tx, e.y - 6, rgba(C.acc, 0.75), 10, al);
  });
  if (D.level > 0.3) {
    ctx.save();
    const v = ctx.createRadialGradient(cx, cy, 100 * s, cx, cy, Math.max(w, h) * 0.75);
    v.addColorStop(0, rgba(C.base, 0));
    v.addColorStop(1, rgba(C.base, 0.16 * Math.min(1, D.level)));
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  causeDraw(cz);
  legend(w, legItems);
  fieldFooter(w, h, now, cx, cy, 420 * s, E.list.length, '脳幹の光');
}

/* ---------- 10 上から見た脳の地図（自己申告。線は破線） ---------- */
function d10(w, h, now) {
  pal();
  // 窓の地を塗っておく（黒地の絵を加算で重ねるので、塗らないと絵の範囲だけが暗い四角に見える）
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, w, h);
  if (notReady(w, h, 'top')) return;
  const A = agents(),
    si = Math.max(0.2, Math.min((w * 0.74) / TOP_W, (h * 0.88) / TOP_H)), // 絵の大きさ（左右にコネクタの名前の場所を空ける）
    k = si * 0.72, // 置き場所・札の間合い（以前の描いた脳と同じ目安）
    ix = w / 2 - TOP_C[0] * si,
    iy = (h - TOP_H * si) / 2,
    cx = w / 2,
    cy = iy + TOP_C[1] * si;
  const bg = ctx.createRadialGradient(cx, cy, 30 * k, cx, cy, 300 * k);
  bg.addColorStop(0, 'rgba(120,60,230,.2)');
  bg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(IMG.top, ix, iy, TOP_W * si, TOP_H * si);
  // 台座の回る輪：本当の会話（会話記録＝実測）なら実線、自己申告ログなら破線（設計原則1）
  const [px, py, pr] = TOP_PLAT;
  ctx.setLineDash(D.real ? [] : [2, 6]);
  ctx.lineDashOffset = now * 25;
  ctx.strokeStyle = 'rgba(160,200,255,.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(ix + px * si, iy + py * si, pr * 0.62 * si, pr * 0.62 * 0.14 * si, 0, 0, 7);
  ctx.stroke();
  ctx.restore();
  const base = [
    [-62, -120],
    [62, -110],
    [-80, 10],
    [80, 20],
    [-40, 130],
    [40, 130],
    [0, -40],
    [0, 70]
  ]; // 置き場所だけ（脳の部位の名前は、データと関係が無いので出さない）
  const spot = i => {
    const b = base[i % base.length];
    return [b[0] * k, b[1] * k];
  };
  // 札の置き場所：コネクタの名前・司令役の札・点の上には重ねない。窓からはみ出すとき・重なるときは、点の横などほかの場所を試す
  const fits = placer();
  // コネクタ＝外への神経（使われている間だけ光る）
  A.conns.forEach((c, i) => {
    const left = i % 2 === 0,
      n2 = Math.ceil(A.conns.length / 2),
      j = Math.floor(i / 2),
      y = 26 + ((j + 0.5) * (h - 52)) / Math.max(1, n2),
      x = left ? 6 : w - 6,
      tx = cx + (left ? -95 : 95) * k,
      ty = cy + (-120 + j * 70) * k;
    ctx.save();
    ctx.setLineDash(SD([3, 5]));
    ctx.lineDashOffset = -now * 16;
    ctx.strokeStyle = c.on ? rgba(mcol(c.on), 0.7) : rgba(C.acc, c.used ? 0.3 : 0.12);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo((x + tx) / 2, y, tx, ty);
    ctx.stroke();
    ctx.restore();
    if (c.on) fits.line(quadPts([x, y], [(x + tx) / 2, y], [tx, ty]), 1.2);
    label(c.label, x, y - 6, c.on ? rgba(mcol(c.on), 1) : rgba(C.hi, c.used ? 0.7 : 0.4), 10, left ? 'left' : 'right');
    fits.blockBox(...textBox(c.label, x, y - 6, 10, left ? 'left' : 'right'));
  });
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.setLineDash(SD([5, 4]));
  ctx.lineDashOffset = -now * 22;
  A.subs.forEach((a, i) => {
    if (a.s === 'run') return; // 作業中の子への線は下の handoff()（渡す・返すの玉が走る）
    const [dx, dy] = spot(i),
      col = a.s === 'fail' ? C.crit : mcol(a.m);
    ctx.strokeStyle = rgba(col, a.s === 'idle' ? 0.12 : 0.3);
    ctx.lineWidth = 1.2;
    ctx.shadowColor = rgba(col, 1);
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(cx + dx * 0.15, cy + dy * 0.7, cx + dx, cy + dy);
    ctx.stroke();
    fits.line(quadPts([cx, cy], [cx + dx * 0.15, cy + dy * 0.7], [cx + dx, cy + dy]), 1.2); // 子の名前がこの線の上に乗らないように
  });
  ctx.restore();
  // 作業中の子へ、司令役から神経の線（渡す・返すの玉が走る）
  const sp = a => spot(A.subs.indexOf(a));
  handoff(A, [cx, cy], a => [cx + sp(a)[0], cy + sp(a)[1]], now, mcol, {
    w: 2,
    ctrl: a => [cx + sp(a)[0] * 0.15, cy + sp(a)[1] * 0.7],
    fits
  });
  const oc = A.sess ? mcol(A.orch) : '#8a80a8',
    pulse = A.orchBusy ? 1 + 0.25 * Math.sin(now * 6) : 1;
  glowDot(cx, cy, 7 * k * pulse, oc);
  ctx.save();
  ctx.setLineDash(SD([4, 3]));
  ctx.strokeStyle = rgba(oc, 0.8);
  ctx.beginPath();
  ctx.arc(cx, cy, 16 * k * pulse, 0, 7);
  ctx.stroke();
  ctx.restore();
  const rk = Math.min(1.2, k),
    dots = A.subs.map((a, i) => {
      const [dx, dy] = spot(i),
        fail = a.s === 'fail',
        col = fail ? C.crit : mcol(a.m),
        kk = fail ? 0.5 + 0.5 * Math.sin(now * 7) : a.s === 'idle' ? 0.4 : 1;
      glowDot(cx + dx, cy + dy, (a.s === 'run' ? 5 : 3.5) * rk, col, kk);
      ctx.save();
      ctx.setLineDash(SD([3, 2]));
      ctx.strokeStyle = rgba(col, 0.6 * kk);
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, 11 * rk, 0, 7);
      ctx.stroke();
      ctx.restore();
      const d = 5 * rk + 1;
      fits.blockBox(cx + dx - d, cy + dy - d, cx + dx + d, cy + dy + d);
      return { a, x: cx + dx, y: cy + dy, col, kk };
    });
  // 名前は NEON の ORBIT と同じ書式（公式の書き方の太字だけ。黒い札・状態の文字は出さない。2026-12-01 作者の指示）
  // 名前は左右の脳の境目（白い輪郭線が縦に通る）に乗るので、文字の形に沿って脳の中の色で縁取り、白い線を文字の下でだけ沈める
  // （draw.js の txtH の縁取りと同じ考え方。楕円や札に見えるものは置かない。2026-12-01 作者の指示）
  const oy = A.sess ? cy + 20 * k + 13 : cy - 30 * k;
  ctx.save();
  ctx.font = fnt(12, true);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(14,7,34,0.95)';
  ctx.lineWidth = 4.5; // 文字の形に沿う細さ（太くすると縁取りどうしがつながって札に見える）
  ctx.strokeText(A.sess ? A.orch : 'NO SESSION LOG', cx, oy);
  ctx.restore();
  fits.blockBox(...orchName(A, cx, oy, oc));
  dots.forEach(t => subName(t.a, t.x, t.y, 11 * rk, cx, w, h, fits, mcol(t.a.m), now, [cx, cy]));
}

const d11 = (w, h) => tokenBars(w, h, { col: '#d79bff' });
export default { '07': d07, 10: d10, 11: d11 };
