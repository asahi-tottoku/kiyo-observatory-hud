/* テーマ「生命のネットワーク」（BIONET）：07＝作者の見本画像（2026-12-03）を切り抜いた、透明な神経細胞の網。
   細胞＝CPU の多い上位5のプロセスと、中央＝PC 全体の CPU。細胞はそれぞれゆっくり呼吸し、網を伝達物質の光が渡る（くわしくは d07 の上）。
   10＝司令役の細胞体と子の神経細胞（描いて作る。縁と突起は破線、作業中だけ光が走る）、11＝青紫の帯 */
import { loadFor } from '../core/themeload.js';
import { t as tr } from '../core/i18n.js';
import { CFG } from '../core/config.js';
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import { mcol, hash } from '../core/util.js';
import {
  C,
  rgba,
  rng,
  off,
  sized,
  pal,
  glowDot,
  label,
  legend,
  named,
  kernelRate,
  fieldFooter,
  agents,
  placer,
  centerReadout,
  causeSpot,
  causeDraw,
  SD
} from './kit.js';
import { tokenBars } from './space.js';
import { topPicker, startFits, extraNames, commLines, alarmTint, orchName, orchAvoid, subName, connectors, handoff } from './common5.js';

const SYN = '#e9a8ff',
  BLUE = '#8fb4ff',
  PALE = '#d8e4ff';

/* 下地：星の散る暗い紫の空と、遠くの細い神経の糸（飾り）。大きさが変わったときだけ作る */
function cosmos(w, h, seed) {
  const c = off(w, h),
    g = c.getContext('2d'),
    r = rng(seed);
  g.fillStyle = '#04030d';
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 14; i++) {
    const x = r() * w,
      y = r() * h,
      rad = (60 + r() * 160) * Math.max(0.5, Math.min(w, h) / 800),
      col = r() < 0.5 ? '110,80,220' : '60,90,200',
      gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(${col},${0.06 + r() * 0.06})`);
    gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, rad, 0, 7);
    g.fill();
  }
  g.lineCap = 'round';
  for (let i = 0; i < 110; i++) {
    let x = r() * w,
      y = r() * h,
      a = r() * 6.283;
    g.strokeStyle = `rgba(150,140,255,${0.04 + r() * 0.07})`;
    g.lineWidth = 0.25 + r() * 0.6;
    g.beginPath();
    g.moveTo(x, y);
    for (let j = 0; j < 30; j++) {
      a += (r() - 0.5) * 0.6;
      x += Math.cos(a) * 12;
      y += Math.sin(a) * 12;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  for (let i = 0; i < (w * h) / 1800; i++) {
    const b = r();
    g.fillStyle = `rgba(220,220,255,${0.1 + b * 0.5})`;
    g.fillRect(r() * w, r() * h, b > 0.95 ? 2 : 1, b > 0.95 ? 2 : 1);
  }
  return c;
}
/* 突起の道（2点を、PID から決まったゆがみで結ぶ）。返り値は t(0〜1)→点 */
function ctrl(a, b, seed) {
  const r = rng(seed),
    L = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.5;
  return [(a[0] + b[0]) / 2 + (r() - 0.5) * L, (a[1] + b[1]) / 2 + (r() - 0.5) * L];
}
function dendrite(a, b, seed) {
  const [mx, my] = ctrl(a, b, seed);
  return t => [
    (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * mx + t * t * b[0],
    (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * my + t * t * b[1]
  ];
}
function strokePath(f, col, a, wd, dash) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (dash) ctx.setLineDash(dash);
  ctx.strokeStyle = rgba(col, a);
  ctx.lineWidth = wd;
  ctx.shadowColor = rgba(col, 1);
  ctx.shadowBlur = wd < 0.5 ? 0 : 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 32; i++) {
    const [x, y] = f(i / 32);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
}
// 根元が太く先が細い曲線（10 の突起）
function bn07Taper(points, color, alpha, width, steps = 16) {
  const at = t => {
    const u = 1 - t;
    return [
      u * u * points[0][0] + 2 * u * t * points[1][0] + t * t * points[2][0],
      u * u * points[0][1] + 2 * u * t * points[1][1] + t * t * points[2][1]
    ];
  };
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(color, alpha);
  ctx.lineCap = 'round';
  ctx.shadowBlur = 0;
  for (let i = 0; i < steps; i++) {
    const a = at(i / steps),
      b = at((i + 1) / steps);
    ctx.lineWidth = Math.max(0.35, width * (1 - (0.86 * (i + 0.5)) / steps));
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
  }
  ctx.restore();
}
// 発光細胞体（10。dashed＝自己申告の縁）。内側の光斑と核の粒は主役細胞だけに追加
function bn07Soma(x, y, r, edge, alpha, seed, major = false, dashed = false) {
  const rand = rng(seed);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (major) {
    ctx.shadowColor = rgba(edge, 0.6 * alpha);
    ctx.shadowBlur = Math.min(12, r * 0.24);
  }
  const body = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.03, x, y, r);
  body.addColorStop(0, rgba('#ffffff', 0.3 * alpha));
  body.addColorStop(0.25, rgba(PALE, 0.22 * alpha));
  body.addColorStop(0.68, rgba(C.base, 0.18 * alpha));
  body.addColorStop(0.92, rgba(edge, 0.24 * alpha));
  body.addColorStop(1, rgba(edge, 0.02 * alpha));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 6.283);
  ctx.fill();
  ctx.shadowBlur = 0;
  if (dashed) ctx.setLineDash([4, 3]);
  ctx.strokeStyle = rgba(edge, 0.9 * alpha);
  ctx.lineWidth = Math.max(0.8, r * 0.035);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.94, 0, 6.283);
  ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < (major ? 7 : 3); i++) {
    const a = rand() * 6.283,
      d = r * (0.28 + rand() * 0.38);
    ctx.fillStyle = rgba(i % 2 ? PALE : C.base, (0.08 + rand() * 0.1) * alpha);
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.max(0.5, r * (0.035 + rand() * 0.02)), 0, 6.283);
    ctx.fill();
  }
  const nr = r * (major ? 0.25 : 0.28),
    ng = ctx.createRadialGradient(x - nr * 0.25, y - nr * 0.3, 0, x, y, nr);
  ng.addColorStop(0, rgba('#ffffff', 0.8 * alpha));
  ng.addColorStop(0.4, rgba('#d6bdff', 0.7 * alpha));
  ng.addColorStop(1, rgba('#7656c8', 0.16 * alpha));
  ctx.fillStyle = ng;
  ctx.beginPath();
  ctx.arc(x, y, nr, 0, 6.283);
  ctx.fill();
  if (major)
    for (let i = 0; i < 12; i++) {
      const a = rand() * 6.283,
        d = nr * (1.15 + rand() * 1.05);
      ctx.fillStyle = rgba(PALE, (0.26 + rand() * 0.25) * alpha);
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.max(0.45, r * 0.012), 0, 6.283);
      ctx.fill();
    }
  ctx.restore();
}

/* ---------- 07 神経細胞の網（作者の見本画像を切り抜いて使う。2026-12-03） ----------
   絵 design/bionet/src.webp を tools/bionet_cut.py で、網の全体（bg。六角の札の中身を消したもの）と細胞 6 つ（cell_*）に分けて使う。
   中央の細胞＝PC 全体の CPU。まわりの 5 つの細胞＝CPU の多い上位5のプロセス（空いた細胞から順に入る）。札に名前・CPU・CPU の棒。
   細胞はそれぞれの間合いでゆっくりふくらみ・しぼむ（呼吸。飾り）。光る強さ＝そのプロセスの CPU。
   網を渡る光（神経伝達物質）＝中央からその細胞へ。出る数＝その細胞のプロセスの CPU（実測）。着くと細胞がふわっと光る。
   網の上の小さな光の点＝ほかのプロセス（大きさ＝メモリ、明るさ＝CPU）。網の形と置き場所は飾り。起動＝橙、終了＝赤 */
const SW = 1012,
  SH = 737;
/* 細胞体 [中心 x, y, 半径] と六角の札 [中心 x, y, 横の半分, 縦の半分]（元の絵の座標。tools/bionet_cut.py の CELLS と同じ値） */
const CELLS = {
  sys: [520, 370, 130],
  ing: [137, 200, 90],
  ana: [790, 135, 82],
  gen: [930, 357, 80],
  con: [250, 566, 84],
  arc: [860, 600, 80]
};
const HEX = {
  sys: [525, 378, 94, 76],
  ing: [137, 204, 60, 42],
  ana: [790, 137, 57, 44],
  gen: [932, 358, 56, 44],
  con: [250, 568, 57, 43],
  arc: [860, 601, 54, 42]
};
const RING = ['ing', 'ana', 'gen', 'con', 'arc']; // プロセスが入る細胞（入る順）
const KEEP = [60, 80, 1000, 664]; // 窓が細長くても、ここ（札のある所）は必ず見せる
/* 網の線維（絵の上で、細胞と細胞をつなぐ太い線維をなぞった曲線）: [から, へ, 始点, 曲がりの点, 終点] */
const PATHS = [
  ['sys', 'ing', [425, 305], [310, 272], [212, 238]],
  ['sys', 'ana', [590, 262], [650, 185], [735, 158]],
  ['sys', 'gen', [645, 345], [760, 368], [868, 376]],
  ['sys', 'con', [440, 430], [330, 440], [290, 505]],
  ['sys', 'arc', [600, 465], [660, 545], [795, 590]],
  ['ana', 'gen', [845, 185], [905, 225], [925, 290]]
];
const NT = [255, 236, 190]; // 伝達物質の光の色（絵の金色の光に合わせた、白に近い淡い金。注意の橙とは分ける）

const IMG = {};
let imgFail = false;
if (typeof Image !== 'undefined')
  for (const n of ['bg', ...Object.keys(CELLS).map(k => 'cell_' + k)]) {
    const im = new Image();
    im.onload = () => (IMG[n] = im);
    im.onerror = () => (imgFail = true);
    loadFor('bionet', im, new URL(`./bionet/${n}.webp`, import.meta.url).href);
  }
const ready = () => IMG.bg && Object.keys(CELLS).every(k => IMG['cell_' + k]);
/* 絵の明るさを整える（2026-12-03 作者「もう少し暗く、明るいところの濃淡をつけて眩しくない程度に」）。
   明るさ（輝度）だけを曲線で動かし、色合いはそのまま：全体を沈め（γ 1.4・0.72 倍。2026-12-03「もう少し暗く」でもう一段）、明るい所は肩をつけて白く飛ばさない。読み込んだあと 1 回だけ作る */
const TONE = {};
const curve = v => {
  const f = 0.72 * Math.pow(v, 1.4);
  return f > 0.42 ? 0.42 + (f - 0.42) * 0.55 : f;
};
function toned(n) {
  if (TONE[n]) return TONE[n];
  const im = IMG[n],
    c = off(im.width, im.height),
    g = c.getContext('2d');
  g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height),
    p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const L = (p[i] * 0.3 + p[i + 1] * 0.55 + p[i + 2] * 0.15) / 255;
    if (L <= 0) continue;
    const k = curve(L) / L;
    p[i] = Math.min(255, p[i] * k);
    p[i + 1] = Math.min(255, p[i + 1] * k);
    p[i + 2] = Math.min(255, p[i + 2] * k);
  }
  g.putImageData(d, 0, 0);
  return (TONE[n] = c);
}

/* 網の線維の上の明るい画素（元の絵の座標）。ほかのプロセスの光の点をここに置く。細胞の中は除く */
let FIB = null;
function fiberPts() {
  if (FIB) return FIB;
  const im = IMG.bg,
    c = off(SW, SH),
    g = c.getContext('2d');
  g.drawImage(im, 0, 0, SW, SH);
  const d = g.getImageData(0, 0, SW, SH).data,
    out = [];
  for (let y = 70; y < SH - 8; y += 3)
    for (let x = 8; x < SW - 8; x += 3) {
      const i = (y * SW + x) * 4,
        L = d[i] * 0.3 + d[i + 1] * 0.55 + d[i + 2] * 0.15;
      if (L < 95 || L > 220) continue;
      if (Object.values(CELLS).some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r * 1.05)) continue;
      out.push([x, y]);
    }
  return (FIB = out.length ? out : [[SW / 2, SH / 2]]);
}
const bez = (p, t) => {
  const [, , a, c, b] = p,
    u = 1 - t;
  return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
};

const pick = topPicker(5),
  SLOT = new Map(), // pid → { k（細胞の名前）, e（0〜1 入り具合） }
  st = { nt: [], acc: {}, flash: {}, tw: 0, seed: 7, ph: { sys: 0.3, ing: 2.2, ana: 4.1, gen: 1.3, con: 5.0, arc: 3.4 } };
const rnd = () => {
  st.seed = (st.seed * 16807) % 2147483647;
  return st.seed / 2147483647;
};
const colOf = p => (p.dead ? C.crit : p.fresh ? C.warn : null);

function d07(w, h, now, dt) {
  pal();
  const dts = Math.min(0.1, dt);
  ctx.fillStyle = '#05040f';
  ctx.fillRect(0, 0, w, h);
  if (!ready()) {
    label(imgFail ? '絵（web/themes/bionet/）を読めません' : '…', w / 2, h / 2, rgba(imgFail ? C.warn : C.hi, 0.6), 12, 'center');
    return;
  }
  // 絵を窓いっぱいに。ただし札のある所（KEEP）がはみ出すなら縮める（余った所は暗い地。絵の端はぼかす）
  const kw = KEEP[2] - KEEP[0],
    kh = KEEP[3] - KEEP[1];
  const s = Math.min(Math.max(w / SW, h / SH), w / kw, h / kh),
    kcx = (KEEP[0] + KEEP[2]) / 2,
    kcy = (KEEP[1] + KEEP[3]) / 2;
  // 札のある所を真ん中に。ただし絵が窓より大きいときは、絵の端が窓の内に入らないように寄せる
  const fit = (win, img, c) => (img < win ? (win - img) / 2 : Math.min(0, Math.max(win - img, win / 2 - c * s)));
  const ox = fit(w, SW * s, kcx),
    oy = fit(h, SH * s, kcy);
  const X = x => ox + x * s,
    Y = y => oy + y * s;
  ctx.drawImage(toned('bg'), ox, oy, SW * s, SH * s);
  // 絵の端（窓のほうが大きいとき）を暗い地へなじませる
  ctx.save();
  const fe = 40 * s;
  const edge = (x0, y0, x1, y1) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(5,4,15,1)');
    g.addColorStop(1, 'rgba(5,4,15,0)');
    ctx.fillStyle = g;
  };
  if (ox > 0) {
    edge(ox, 0, ox + fe, 0);
    ctx.fillRect(ox, 0, fe, h);
    edge(ox + SW * s, 0, ox + SW * s - fe, 0);
    ctx.fillRect(ox + SW * s - fe, 0, fe, h);
  }
  if (oy > 0) {
    edge(0, oy, 0, oy + fe);
    ctx.fillRect(0, oy, w, fe);
    edge(0, oy + SH * s, 0, oy + SH * s - fe);
    ctx.fillRect(0, oy + SH * s - fe, w, fe);
  }
  ctx.restore();

  // ---- 上位5のプロセスを細胞に入れる（入っている細胞は変えない。外れたらゆっくり抜ける） ----
  const { all, top, topSet } = pick(now),
    byPid = new Map(all.map(p => [p.o.pid, p]));
  const used = new Set([...SLOT.values()].map(I => I.k));
  for (const p of top)
    if (p && !SLOT.has(p.o.pid)) {
      const k = RING.find(c => !used.has(c));
      if (!k) break;
      SLOT.set(p.o.pid, { k, e: 0 });
      used.add(k);
    }
  const inCell = {}; // 細胞の名前 → { p, I }
  for (const [pid, I] of SLOT) {
    const p = byPid.get(pid),
      up = topSet.has(pid) && p && !p.dead;
    I.e = Math.max(0, Math.min(1, I.e + (up ? dts / 1.2 : -dts / 1.2)));
    if (I.e <= 0 && !up) SLOT.delete(pid);
    else inCell[I.k] = { p, I };
  }
  const heatOf = k => (k === 'sys' ? (D.S ? D.disp.cpu / 100 : 0) : inCell[k] && inCell[k].p ? inCell[k].p.heat * inCell[k].I.e : 0);

  // ---- 網を渡る光（神経伝達物質）。中央から細胞へ。出る数＝その細胞のプロセスの CPU ----
  if (CFG.particles !== false) {
    for (const P of PATHS) {
      const to = P[1],
        q = inCell[to],
        cpu = q && q.p && !q.p.dead ? (+q.p.o.cpu || 0) * q.I.e : 0,
        key = P[0] + to;
      if (cpu < 0.05) continue;
      const rate = Math.min(2.2, 0.15 + cpu / 12); // 1 秒あたり
      st.acc[key] = (st.acc[key] ?? rnd()) + rate * dts;
      if (st.acc[key] >= 1 && st.nt.length < 40) {
        st.acc[key] -= 1;
        st.nt.push({ P, t: 0, T: 2.4 + rnd() * 0.8, z: 0.7 + rnd() * 0.6 });
      }
    }
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const n of st.nt) {
    n.t += dts;
    const u = Math.min(1, n.t / n.T),
      e = u * u * (3 - 2 * u), // ゆっくり出て、ゆっくり着く
      a = Math.min(1, u * 6, (1 - u) * 6) * 0.75;
    for (let j = 4; j >= 0; j--) {
      const [x, y] = bez(n.P, Math.max(0, e - j * 0.018));
      glowDot(X(x), Y(y), (j ? 1.3 : 2.4) * n.z * Math.max(0.7, s * 1.3), NT, j ? (a * 0.22) / j : a);
    }
    if (u >= 1) st.flash[n.P[1]] = Math.min(1, (st.flash[n.P[1]] || 0) + 0.45); // 着いた細胞がふわっと光る
  }
  st.nt = st.nt.filter(n => n.t < n.T);
  ctx.restore();

  // ---- 網の上の小さな光の点＝ほかのプロセス ----
  st.tw += dts * 0.9 * Math.min(4, Math.max(0.25, kernelRate()));
  const F = fiberPts(),
    at = new Map();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of all) {
    const I = SLOT.get(p.o.pid);
    if (I && I.e > 0.3) continue;
    const [fx, fy] = F[Math.floor(hash('bn' + p.o.pid) * F.length)],
      x = X(fx),
      y = Y(fy),
      col = colOf(p),
      rr = Math.max(0.8, (0.9 + Math.sqrt(Math.min(2500, Math.max(0, +p.o.mem || 0))) / 22) * Math.max(0.7, s)),
      tw = 0.75 + 0.25 * Math.sin(st.tw + hash('tw' + p.o.pid) * 6.283), // またたき（速さ＝処理の切り替え/s のふだんとの比）
      a = (col ? 1 : 0.28 + 0.72 * Math.min(1, p.heat * 2)) * p.fade * tw;
    if (x < -4 || x > w + 4 || y < -4 || y > h + 4) continue;
    at.set(p.o.pid, [x, y]);
    glowDot(x, y, rr, col || PALE, a);
  }
  ctx.restore();

  // ---- 細胞（呼吸）。それぞれの間合いでゆっくりふくらみ・しぼむ。CPU が多いほど明るく、少し速い ----
  for (const k of Object.keys(CELLS)) {
    const [cx, cy, r] = CELLS[k],
      ht = heatOf(k),
      fl = (st.flash[k] = Math.max(0, (st.flash[k] || 0) - dts * 0.8)),
      ph = st.ph[k],
      per = 7.5 - 2 * ht + (ph % 1.5), // 呼吸の長さ（秒）
      br = Math.sin((now / per) * 6.283 + ph), // -1〜1
      sc = 1 + (0.018 + 0.02 * ht) * br,
      dx = Math.sin(now * 0.31 + ph) * 1.6, // ゆらぎ（元の絵の px）
      dy = Math.cos(now * 0.27 + ph * 1.7) * 1.4,
      R = r * 1.25 * sc,
      im = toned('cell_' + k);
    const x0 = X(cx + dx - R),
      y0 = Y(cy + dy - R),
      sz = R * 2 * s;
    ctx.drawImage(im, x0, y0, sz, sz);
    const glow = 0.03 + 0.05 * (br + 1) * 0.5 + 0.2 * ht + 0.25 * fl; // 加算で重ねて光らせる（眩しくならない程度に）
    if (glow > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.45, glow);
      ctx.drawImage(im, x0, y0, sz, sz);
      ctx.restore();
    }
    const q = inCell[k];
    if (q && q.p) {
      const col = colOf(q.p);
      if (col) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(X(cx), Y(cy), r * 0.5 * s, X(cx), Y(cy), r * 1.2 * s);
        g.addColorStop(0, rgba(col, 0));
        g.addColorStop(1, rgba(col, 0.35 * q.I.e * q.p.fade));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(X(cx), Y(cy), r * 1.2 * s, 0, 7);
        ctx.fill();
        ctx.restore();
      }
      if (q.I.e > 0.3) at.set(q.p.o.pid, [X(cx), Y(cy), r * 0.7 * s]);
    }
  }

  // ---- 札（六角の中。見本と同じ並び：名前、数、棒） ----
  const fs = Math.max(0.6, Math.min(1.4, s * 1.25));
  for (const k of RING) {
    const [hx, hy, hw, hh] = HEX[k],
      q = inCell[k],
      x = X(hx),
      y = Y(hy);
    if (!q || !q.p) {
      label('—', x, y + 4 * fs, rgba(C.hi, 0.25), 12 * fs, 'center');
      continue;
    }
    const p = q.p,
      a = q.I.e * p.fade,
      col = colOf(p) || C.hi,
      cpu = +p.o.cpu || 0,
      nm = p.o.name.replace(/\.exe$/i, '').slice(0, hw * s > 70 ? 14 : 9);
    label(nm, x, y - hh * 0.34 * s, rgba(col, 0.95 * a), 11.5 * fs, 'center');
    label(cpu.toFixed(1) + '%', x, y + hh * 0.2 * s, rgba('#ffffff', 0.95 * a), 15 * fs, 'center', true);
    // 棒＝CPU（8 こま。25% で満ちる＝熱さと同じ目安）
    const n = 8,
      bw = hw * 1.0 * s,
      bh = Math.max(3, hh * 0.13 * s),
      gx = bw / n,
      by = y + hh * 0.42 * s,
      on = Math.round(p.heat * n);
    ctx.save();
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i < on ? rgba(col === C.hi ? '#7ff0ff' : col, 0.9 * a) : rgba('#9aa6ff', 0.22 * a);
      ctx.fillRect(x - bw / 2 + i * gx + 0.5, by, gx - 1.5, bh);
    }
    ctx.restore();
  }
  // 中央の細胞の六角＝PC 全体の CPU
  const [sx, sy, , shh] = HEX.sys;
  centerReadout(X(sx), Y(sy) + 2 * s, Math.max(0.55, Math.min(1.3, s * 1.2)));
  label('SYSTEM', X(sx), Y(sy - shh * 0.62), rgba(C.hi, 0.7), 10 * fs, 'center');

  // ---- 凡例・名前・通信先・原因 ----
  const legItems = [
    '細胞＝CPU の多い上位5（札に名前と CPU）',
    '中央の細胞＝PC 全体の CPU',
    '網を渡る光＝その細胞のプロセスの CPU',
    '網の光の点＝ほかのプロセス（大きさ＝メモリ）',
    'またたき＝処理の切り替え',
    '桃紫の線＝通信先',
    '起動＝橙、終了＝赤',
    '呼吸・網の形＝飾り'
  ];
  const [hx0, hy0, hhw, hhh] = HEX.sys;
  const fits = startFits(w, now, legItems, [X(hx0 - hhw), Y(hy0 - hhh), X(hx0 + hhw), Y(hy0 + hhh)]);
  for (const k of RING) {
    const [hx, hy, hw, hh] = HEX[k];
    fits.blockBox(X(hx - hw), Y(hy - hh), X(hx + hw), Y(hy + hh));
  }
  const cz = causeSpot(fits, all, pid => at.get(pid) || null, w, now);
  const where = pid => at.get(pid) || null;
  const lv = (CFG.opt['07'] || {}).names || 'mid';
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, h, where, fits, { col: SYN, wav: 0 });
  causeDraw(cz);
  alarmTint(w, h, X(CELLS.sys[0]), Y(CELLS.sys[1]));
  legend(w, legItems);
  fieldFooter(w, h, now, X(CELLS.sys[0]), Y(CELLS.sys[1]), Math.min(w, h) * 0.45, E.list.length, 'またたき');
}

/* ---------- 10 司令役の細胞体と子の神経細胞（自己申告） ---------- */
function d10(w, h, now) {
  pal();
  const A = agents(),
    k = Math.max(0.35, Math.min(w / 420, h / 480)),
    cx = w / 2,
    cy = h / 2;
  ctx.drawImage(
    sized('bn-10', w, h, () => cosmos(w, h, 21)),
    0,
    0,
    w,
    h
  );
  ctx.fillStyle = 'rgba(3,2,10,.56)';
  ctx.fillRect(0, 0, w, h); // 07 と同じく背景を暗く
  const fits = placer(),
    R0 = Math.max(16, 34 * k),
    oc = A.sess ? mcol(A.orch) : '#8a80a8',
    n = A.subs.length;
  const maxN = Math.max(1, Math.floor(Math.min(w, h) / 34)),
    shown = A.subs.slice(0, n > maxN ? maxN - 1 : maxN),
    more = n - shown.length;
  const rx = w * 0.34,
    ry = h * 0.32,
    pos = new Map([[A.orch, [cx, cy]]]);
  shown.forEach((a, i) => {
    const q = ((i + 0.5) / shown.length) * 6.283 - Math.PI / 2;
    pos.set(a.m, [cx + Math.cos(q) * rx, cy + Math.sin(q) * ry]);
  });
  // 細胞体と子の場所・司令役の名前のふつうの場所を先に押さえる（コネクタの線がそこを通らない道を選ぶ）
  const sr = Math.max(8, 13 * k),
    nameY = cy + R0 * 1.08 + 13;
  fits.blockBox(cx - R0, cy - R0, cx + R0, cy + R0);
  shown.forEach(a => {
    const [x, y] = pos.get(a.m);
    fits.blockBox(x - sr, y - sr, x + sr, y + sr);
  });
  orchAvoid(A, cx, nameY, fits);
  connectors(A, w, h, m => pos.get(m), fits, now, mcol);
  shown.forEach((a, i) => {
    const p = pos.get(a.m),
      f = dendrite([cx, cy], p, 31 + i),
      col = a.s === 'fail' ? C.crit : mcol(a.m);
    if (a.s !== 'run') {
      strokePath(f, col, a.s === 'idle' ? 0.15 : 0.3, 1, SD([4, 4]));
      fits.line(
        Array.from({ length: 25 }, (_, j) => f(j / 24)),
        1
      ); // 名前がこの線の上に乗らないように
    }
  });
  // 作業中の子へは、司令役から光る樹状突起（渡す・返すの玉が走る）
  handoff(A, [cx, cy], a => pos.get(a.m) || null, now, mcol, {
    list: shown,
    curve: (a, p) => dendrite([cx, cy], p, 31 + shown.indexOf(a)),
    fits
  });
  const oR = R0 * (A.orchBusy ? 1 + 0.06 * Math.sin(now * 6) : 1),
    oa = A.sess ? 1 : 0.45;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const hg = ctx.createRadialGradient(cx, cy, oR * 0.5, cx, cy, oR * 2.4); // 07 の細胞体と同じ光のにじみ
  hg.addColorStop(0, rgba(oc, (A.orchBusy ? 0.26 : 0.12) * oa));
  hg.addColorStop(1, rgba(oc, 0));
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(cx, cy, oR * 2.4, 0, 7);
  ctx.fill();
  ctx.restore();
  for (let b = 0; b < 6; b++) {
    const a0 = hash('oa' + b) * 6.283,
      len = oR * (0.8 + hash('ol' + b) * 0.9),
      p0 = [cx + Math.cos(a0) * oR * 0.9, cy + Math.sin(a0) * oR * 0.9],
      p1 = [cx + Math.cos(a0 + 0.4) * (oR + len), cy + Math.sin(a0 + 0.4) * (oR + len)];
    const path = dendrite(p0, p1, 900 + b);
    bn07Taper([p0, path(0.5), p1], BLUE, 0.22 * oa, Math.max(1.2, oR * 0.09), 12);
  } // 短い突起（飾り）
  bn07Soma(cx, cy, oR, oc, oa, 5, true, !D.real);
  // 名前は NEON の ORBIT と同じ書式（公式の書き方の太字だけ。細胞体の輪に重ねず、すぐ下に。2026-12-01 作者の指示）
  // 線が貫くときは、細胞体のまわりの空いている所へ（線は fits に登録してある）
  orchName(A, cx, nameY, oc, { fits, w, h, c: [cx, cy], dx: R0 * 1.08 + 4 });
  shown.forEach((a, i) => {
    const [x, y] = pos.get(a.m),
      col = a.s === 'fail' ? C.crit : mcol(a.m);
    bn07Soma(x, y, sr, col, a.s === 'idle' ? 0.4 : 1, 40 + i, false, !D.real);
  });
  shown.forEach(a => {
    const [x, y] = pos.get(a.m);
    subName(a, x, y, sr, cx, w, h, fits, mcol(a.m), now, [cx, cy]);
  });
  if (more > 0) label(tr('ほか {n}', { n: more }), w - 8, h - 8, rgba(C.hi, 0.6), 10, 'right');
}

const d11 = (w, h) => tokenBars(w, h, { spikes: true, col: BLUE });
export default { '07': d07, 10: d10, 11: d11 };
