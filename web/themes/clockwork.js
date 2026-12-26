/* テーマ「時の機構」（CLOCKWORK）：07＝時計塔と歯車（歯車＝CPU の多いプロセス上位8、回る速さ＝CPU、大きさ＝メモリ、
   時計の下の札＝PC 全体の CPU、振り子の速さ＝処理の切り替え/s のふだんとの比、光の糸＝通信先）、
   10＝司令役の大時計と子の小さな文字盤（針＝その作業の進み。自己申告なので縁は破線）、11＝真鍮の帯。
   参考は作者の見本画像（2026-11-29）。真鍮は淡い色にして、注意の橙と紛れないようにした。時計の針は今の時刻（飾り） */
import { loadFor } from '../core/themeload.js';
import { t as tr } from '../core/i18n.js';
import { CFG } from '../core/config.js';
import { PARTS } from './clockwork/parts.js';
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
  textBox,
  liveElapsed,
  SD,
  causeSpot,
  causeDraw
} from './kit.js';
import { tokenBars } from './space.js';
import {
  topPicker,
  pidSpots,
  startFits,
  sideLabels,
  extraNames,
  commLines,
  alarmTint,
  agentTag,
  agentTagBox,
  connectors,
  handoff,
  ctrlAround
} from './common5.js';

const BRASS = '#e9d9a6',
  DARK = '#2a2418',
  IVORY = '#f3ead2',
  CYAN = '#8ff0ea';

/* 下地：夜の塔の街（尖ったアーチの影・遠くの窓の光・ステンドグラスの床）。大きさが変わったときだけ作る */
function hall(w, h, seed) {
  const c = off(w, h),
    g = c.getContext('2d'),
    r = rng(seed);
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0b1424');
  bg.addColorStop(0.55, '#0a0f1a');
  bg.addColorStop(1, '#07090f');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    const x = r() * w,
      y = r() * h * 0.6;
    g.fillStyle = `rgba(143,240,234,${0.03 + r() * 0.08})`;
    g.fillRect(x, y, 1 + r() * 2, 4 + r() * 14);
  } // 遠くの塔の窓
  g.strokeStyle = 'rgba(120,104,70,.3)';
  g.lineWidth = 0.8;
  for (let i = 0; i < 5; i++) {
    const x = ((i + 0.5) / 5) * w,
      aw = (w / 5) * 0.42,
      top = h * (0.08 + r() * 0.08),
      base = h * 0.78; // 尖ったアーチ
    g.beginPath();
    g.moveTo(x - aw, base);
    g.lineTo(x - aw, top + aw * 1.2);
    g.quadraticCurveTo(x - aw, top, x, top - aw * 0.3);
    g.quadraticCurveTo(x + aw, top, x + aw, top + aw * 1.2);
    g.lineTo(x + aw, base);
    g.stroke();
  }
  g.fillStyle = 'rgba(255,241,200,.5)';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI,
      x = w / 2 + Math.cos(a) * w * 0.48,
      y = h * 0.22 - Math.sin(a) * h * 0.14;
    g.globalAlpha = 0.25 + r() * 0.4;
    g.fillRect(x, y, 2, 2);
  } // 弧に並ぶ灯り
  g.globalAlpha = 1;
  const fy = h * 0.8;
  g.save();
  g.beginPath();
  g.rect(0, fy, w, h - fy);
  g.clip(); // ステンドグラスの床（飾り）
  const tones = ['56,110,120', '40,70,110', '120,110,80', '80,60,110', '30,90,90'];
  for (let y = fy; y < h; y += 14)
    for (let x = -20; x < w + 20; x += 26) {
      g.fillStyle = `rgba(${tones[Math.floor(r() * tones.length)]},${0.08 + r() * 0.14})`;
      g.fillRect(x + ((y / 14) % 2) * 13, y, 24, 12);
    }
  g.restore();
  return c;
}
/* 歯車の形 */
function gearPath(r, teeth, c = ctx) {
  const n = Math.max(8, teeth),
    d = r * 0.1;
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2,
      a1 = a0 + (Math.PI / n) * 0.45,
      a2 = a0 + Math.PI / n,
      a3 = a2 + (Math.PI / n) * 0.45;
    c.lineTo(Math.cos(a0) * r, Math.sin(a0) * r);
    c.lineTo(Math.cos(a1) * (r + d), Math.sin(a1) * (r + d));
    c.lineTo(Math.cos(a2) * (r + d), Math.sin(a2) * (r + d));
    c.lineTo(Math.cos(a3) * r, Math.sin(a3) * r);
  }
  c.closePath();
}
function gear(x, y, r, ang, edge, a) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const g = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.15);
  g.addColorStop(0, rgba('#4a3f28', 0.95));
  g.addColorStop(1, rgba(DARK, 0.95));
  gearPath(r, Math.round(r / 2.1) + 8);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = rgba(edge, 0.5 + 0.45 * a);
  ctx.lineWidth = 0.8;
  ctx.shadowColor = rgba(edge, 1);
  ctx.shadowBlur = 4 * a;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = rgba(BRASS, 0.32);
  ctx.lineWidth = Math.max(0.5, r * 0.03); // 輪とスポーク（飾り。細い線を重ねる）
  [0.86, 0.72, 0.42].forEach(f => {
    ctx.beginPath();
    ctx.arc(0, 0, r * f, 0, 7);
    ctx.stroke();
  });
  ctx.setLineDash([1, 2]);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.79, 0, 7);
  ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < 8; i++) {
    const q = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(q) * r * 0.2, Math.sin(q) * r * 0.2);
    ctx.lineTo(Math.cos(q) * r * 0.72, Math.sin(q) * r * 0.72);
    ctx.stroke();
  }
  ctx.fillStyle = rgba(BRASS, 0.7);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.12, 0, 7);
  ctx.fill();
  ctx.strokeStyle = rgba(BRASS, 0.5);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.2, 0, 7);
  ctx.stroke();
  ctx.restore();
}
/* 文字盤。hands＝[[角度, 長さ比, 太さ]]、dashed＝自己申告の縁 */
function dial(x, y, r, hands, rim, dashed, a = 1) {
  ctx.save();
  const f = ctx.createRadialGradient(x, y - r * 0.2, 0, x, y, r);
  f.addColorStop(0, rgba(IVORY, 0.92 * a));
  f.addColorStop(1, rgba('#b9ad8e', 0.85 * a));
  ctx.fillStyle = f;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
  if (dashed) ctx.setLineDash([4, 3]);
  ctx.strokeStyle = rgba(rim, 0.95);
  ctx.lineWidth = Math.max(1, r * 0.03);
  ctx.shadowColor = rgba(rim, 1);
  ctx.shadowBlur = 6;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(60,48,30,.45)';
  ctx.lineWidth = 0.5;
  [0.95, 0.62, 0.3].forEach(f => {
    if (r > 30) {
      ctx.beginPath();
      ctx.arc(x, y, r * f, 0, 7);
      ctx.stroke();
    }
  }); // 文字盤の細い輪（飾り）
  ctx.strokeStyle = 'rgba(30,24,14,.85)';
  for (let i = 0; i < 60; i++) {
    if (r < 30 && i % 5) continue;
    const q = (i / 60) * Math.PI * 2,
      l = i % 5 ? r * 0.05 : r * 0.12;
    ctx.lineWidth = i % 5 ? 0.45 : Math.max(0.8, r * 0.014);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(q) * r * 0.9, y + Math.sin(q) * r * 0.9);
    ctx.lineTo(x + Math.cos(q) * (r * 0.9 - l), y + Math.sin(q) * (r * 0.9 - l));
    ctx.stroke();
  }
  if (r > 60) {
    ctx.fillStyle = 'rgba(30,24,14,.85)';
    ctx.font = `${Math.round(r * 0.13)}px 'Times New Roman', serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, i) => {
      const q = (i / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.fillText(t, x + Math.cos(q) * r * 0.7, y + Math.sin(q) * r * 0.7);
    });
  }
  for (const [ang, l, wd, col] of hands) {
    ctx.strokeStyle = col || 'rgba(20,16,10,.95)';
    ctx.lineWidth = wd;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(ang) * r * l, y - Math.cos(ang) * r * l);
    ctx.stroke();
  }
  ctx.fillStyle = '#1a140c';
  ctx.beginPath();
  ctx.arc(x, y, Math.max(2, r * 0.05), 0, 7);
  ctx.fill();
  ctx.restore();
}

/* ---------- 07 時計塔と歯車 ---------- */
const pick = topPicker(8),
  spot = pidSpots(),
  st = { rot: new Map(), sw: 0 };
function d07old(w, h, now, dt) {
  pal();
  const S = D.S,
    s = Math.max(0.3, Math.min(w / 900, h / 840)),
    cx = w / 2,
    cy = h * 0.36,
    R = 120 * s;
  ctx.drawImage(
    sized('cw-07', w, h, () => hall(w, h, 7)),
    0,
    0,
    w,
    h
  );
  const kr = kernelRate(),
    { all, top, topSet } = pick(now);
  // 振り子（粒子の代わり）：揺れの速さ＝処理の切り替えのふだんとの比（実測）
  const floorY = h * 0.8,
    pl = Math.max(40, floorY - (cy + R) - 70 * s);
  if (CFG.particles) {
    st.sw += dt * (1.2 + 1.6 * Math.min(4, kr));
    const pa = Math.sin(st.sw) * 0.32,
      px = cx + Math.sin(pa) * pl,
      py = cy + R + Math.cos(pa) * pl;
    ctx.save();
    ctx.strokeStyle = rgba(BRASS, 0.55);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(cx, cy + R);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.restore();
    glowDot(px, py, 6 * Math.max(0.6, s), kr > 1.3 ? '#ffffff' : BRASS, 0.9);
  }
  // ほかのプロセス＝小さな歯車の鋲（PID から決まった場所）
  const ring = rr => {
    const a = rr() * Math.PI * 2,
      d = 1.5 + rr() * 1.6;
    return [cx + Math.cos(a) * R * d * (w / h > 1 ? 1.25 : 0.9), cy + Math.sin(a) * R * d * 0.75 + R * 0.4];
  };
  const k = `${Math.round(w)}x${Math.round(h)}`,
    where = pid => {
      const i = st.idx.get(pid);
      return i !== undefined ? st.pos[i] : spot(pid, k, ring);
    };
  // 歯車＝上位8（時計のまわりに輪で並べる）
  st.idx = new Map();
  st.pos = [];
  top.forEach((p, i) => {
    const a = Math.PI * 0.82 + (top.length > 1 ? i / (top.length - 1) : 0.5) * Math.PI * 1.36,
      rx = R * (w / h > 1.1 ? 2.25 : 1.75),
      x = cx + Math.cos(a) * rx,
      y = cy + Math.sin(a) * R * 1.55;
    st.idx.set(p ? p.o.pid : -i, i);
    st.pos.push([x, y]);
  });
  for (const p of all)
    if (!topSet.has(p.o.pid)) {
      const [x, y] = spot(p.o.pid, k, ring);
      glowDot(
        x,
        y,
        (0.8 + Math.sqrt(p.o.mem) / 24) * Math.max(0.6, s),
        p.dead ? C.crit : p.fresh ? C.warn : IVORY,
        Math.min(1, 0.25 + p.heat * 1.5 + (p.fresh ? 0.5 : 0)) * p.fade
      );
    }
  // 歯車どうしをつなぐ軸（飾り）
  ctx.save();
  ctx.strokeStyle = rgba(BRASS, 0.14);
  ctx.lineWidth = 0.6;
  st.pos.forEach(([x, y]) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.stroke();
  });
  ctx.restore();
  top.forEach((p, i) => {
    if (!p) return;
    const [x, y] = st.pos[i],
      r = Math.max(12, (22 + Math.sqrt(p.o.mem) * 1.1) * s),
      spd = 0.05 + p.o.cpu / 12;
    const a = (st.rot.get(p.o.pid) || 0) + dt * spd * (i % 2 ? -1 : 1);
    st.rot.set(p.o.pid, a);
    ctx.globalAlpha = p.fade;
    gear(x, y, Math.min(r, 70 * s + 10), a, p.dead ? C.crit : p.fresh ? C.warn : C.base, Math.sqrt(p.heat));
    ctx.globalAlpha = 1;
  });
  if (st.rot.size > 200) for (const pid of st.rot.keys()) if (!topSet.has(pid)) st.rot.delete(pid);
  // 塔の枠と大時計（針は今の時刻。飾り）
  ctx.save();
  ctx.strokeStyle = rgba(C.base, 0.45);
  ctx.lineWidth = 0.8;
  ctx.shadowColor = rgba(C.base, 1);
  ctx.shadowBlur = 5;
  ctx.beginPath();
  ctx.moveTo(cx - R * 1.3, floorY);
  ctx.lineTo(cx - R * 1.3, cy - R * 0.6);
  ctx.lineTo(cx, cy - R * 2);
  ctx.lineTo(cx + R * 1.3, cy - R * 0.6);
  ctx.lineTo(cx + R * 1.3, floorY);
  ctx.stroke();
  ctx.restore();
  const t = new Date(),
    sec = t.getSeconds() + t.getMilliseconds() / 1000,
    mn = t.getMinutes() + sec / 60,
    hr = (t.getHours() % 12) + mn / 60;
  dial(
    cx,
    cy,
    R,
    [
      [(hr / 12) * Math.PI * 2, 0.5, Math.max(1.5, R * 0.028)],
      [(mn / 60) * Math.PI * 2, 0.8, Math.max(1, R * 0.016)],
      [(sec / 60) * Math.PI * 2, 0.88, 0.6, rgba(C.base, 1)]
    ],
    C.base,
    false
  );
  // CPU の札（時計の下）
  const pw = 150 * Math.max(0.6, s),
    ph = 46 * Math.max(0.6, s),
    py0 = cy + R + 12 * s;
  ctx.save();
  ctx.fillStyle = 'rgba(10,9,6,.85)';
  ctx.strokeStyle = rgba(C.base, 0.85);
  ctx.lineWidth = 0.8;
  ctx.fillRect(cx - pw / 2, py0, pw, ph);
  ctx.strokeRect(cx - pw / 2 + 0.5, py0 + 0.5, pw, ph);
  ctx.restore();
  label('CPU', cx - pw / 2 + 10, py0 + ph * 0.62, rgba(C.hi, 0.75), 12);
  label(
    S ? D.disp.cpu.toFixed(0) + '%' : '--',
    cx + pw / 2 - 10,
    py0 + ph * 0.72,
    '#ffffff',
    Math.round(26 * Math.max(0.6, s)),
    'right',
    true
  );
  // 札・通信の糸
  const legItems = [
    '歯車＝CPU の多いプロセス上位8（回る速さ＝CPU）',
    '・ 鋲＝ほかのプロセス',
    '― 光の糸＝通信先',
    '振り子＝処理の切り替え',
    '針＝今の時刻（飾り）',
    '● 橙＝新しい起動'
  ];
  const fits = startFits(w, now, legItems, [cx - R * 1.05, cy - R * 1.05, cx + R * 1.05, py0 + ph]);
  const cz = causeSpot(fits, all, where, w, now); // 原因の札の場所を先に取る
  const lv = sideLabels(
    fits,
    top.map((p, i) => ({ p, at: st.pos[i] })),
    w,
    h,
    cx
  );
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, h, where, fits, { col: CYAN, wav: 6 });
  alarmTint(w, h, cx, cy);
  causeDraw(cz);
  legend(w, legItems);
  fieldFooter(w, h, now, cx, cy, 400 * s, E.list.length, '振り子');
}

/* ---------- 07 時計塔の絵（2026-12-02 作者の画像。tools/clock_cut.py で部品に分けて web/themes/clockwork/*.webp に） ----------
   秘密の暗い部屋に置かれた時計塔。天窓からやわらかい光が差し、埃が舞う。
   針＝今の時刻（飾り）、振り子・おもり＝単純な往復（飾り）、回る歯車 3 つ＝CPU の多いプロセス上位3（回る速さ＝その CPU。実測）、
   蒸気＝PC 全体の CPU が高いほど多く吹く（実測）、埃の舞う速さ＝処理の切り替えのふだんとの比（実測）。
   CT＝元の絵（1536×1024）での場所。部品の場所は tools/clock_cut.py が書き出す clockwork/parts.js から読む（ここで手でそろえない） */
const CT = {
  ...PARTS, // 部品の場所（w・h・hub・minTip・hrTip・lidY・rim・edge・box）は clock_cut.py が書き出した parts.js が正
  face: 360, // 文字盤の外枠のおおよその半径（札をよける箱・警告の輪に使う）
  lamps: [
    [413, 290, 70],
    [1262, 770, 90],
    [118, 990, 34]
  ],
  vents: [
    [617, 118], // 左上：時計の左上の丸い煙突の口
    [1268, 16], // 右上：2 本並んだ煙突の右の口
    [1392, 914] // 右下：太い配管から出た曲がり管のつなぎ目（窓の右端で切れない所）
  ],
  rise: 190, // おもりが上がる高さ（元の絵の px）
  // 左下（文字盤の 40 分あたり）：ベゼルの裏の奥から左下へ、プシュン！と短く噴き出す蒸気（2026-12-04 作者）。
  // at＝噴き出し口（ベゼルの帯の裏の奥。外の縁から 60px ほど内側に隠れた所）、dir＝噴く向き、out＝ベゼルの外の縁（文字盤の内側の縁 rim を軸から何倍に広げた形か。これより内側には描かない）
  jet: { at: [425, 780], dir: [-0.78, 0.63], out: 1.35 }
};
const DIM = 'brightness(0.55) saturate(0.85)'; // 暗い部屋に置く（絵そのものは明るいので沈める）
const CIMG = {},
  CBAD = new Set();
if (typeof Image !== 'undefined')
  for (const n of ['base', ...Object.keys(CT.box)]) {
    const im = new Image();
    im.onload = () => {
      // 部品も下地と同じ明るさに沈めておく（毎回 filter をかけない）
      try {
        const c = off(im.width, im.height),
          g = c.getContext('2d');
        g.filter = DIM;
        g.drawImage(im, 0, 0);
        CIMG[n] = c;
      } catch (_) {
        CIMG[n] = im;
      }
    };
    im.onerror = () => CBAD.add(n);
    loadFor('clockwork', im, new URL(`./clockwork/${n}.webp`, import.meta.url).href);
  }
const ready = () => Object.keys(CT.box).every(n => CIMG[n]) && CIMG.base;
// 窓の中での絵の置き方：まわりに暗い部屋が見えるよう、縦（横に狭い窓では横）の 8 割ほど。文字盤の軸を窓の真ん中より少し左・少し上に（右上・右下の配管の蒸気が窓に入るように）
function place(w, h) {
  const sc = Math.min(h / CT.h, w / 1150) * 0.8,
    ox = w * 0.47 - CT.hub[0] * sc,
    oy = h * 0.45 - CT.hub[1] * sc;
  return { sc, ox, oy, X: x => ox + x * sc, Y: y => oy + y * sc };
}
/* 下地：暗い部屋（暗闇・床の影）＋時計塔の絵＋ランプのにじみ。大きさが変わったときだけ作る */
function room(w, h) {
  const c = off(w, h),
    g = c.getContext('2d'),
    L = place(w, h);
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0d0b09');
  bg.addColorStop(0.6, '#0a0807');
  bg.addColorStop(1, '#050404');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  // 壁は描かない（暗闇。光は d07 の上からの光だけ）
  // 時計塔の足もとの影
  const fl = g.createRadialGradient(L.X(CT.hub[0]), h, 0, L.X(CT.hub[0]), h, w * 0.6);
  fl.addColorStop(0, 'rgba(0,0,0,.6)');
  fl.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fl;
  g.fillRect(0, h * 0.6, w, h * 0.4);
  // 時計塔（部品を抜いた絵）。絵の上・右・下の切れ目は暗がりへぼかす
  const tw = Math.ceil(CT.w * L.sc),
    th = Math.ceil(CT.h * L.sc),
    tc = off(tw, th),
    tg = tc.getContext('2d');
  tg.drawImage(CIMG.base, 0, 0, tw, th);
  tg.globalCompositeOperation = 'destination-in';
  const fv = tg.createLinearGradient(0, 0, 0, th);
  fv.addColorStop(0, 'rgba(0,0,0,0)');
  fv.addColorStop(0.04, 'rgba(0,0,0,1)'); // 上はほとんどぼかさない（右上の煙突の口が見えるように）
  fv.addColorStop(0.9, 'rgba(0,0,0,1)');
  fv.addColorStop(1, 'rgba(0,0,0,0)');
  tg.fillStyle = fv;
  tg.fillRect(0, 0, tw, th);
  const fh = tg.createLinearGradient(0, 0, tw, 0);
  fh.addColorStop(0, 'rgba(0,0,0,1)');
  fh.addColorStop(0.88, 'rgba(0,0,0,1)');
  fh.addColorStop(1, 'rgba(0,0,0,0)');
  tg.fillStyle = fh;
  tg.fillRect(0, 0, tw, th);
  g.drawImage(tc, L.ox, L.oy);
  // ランプのにじみ
  g.globalCompositeOperation = 'lighter';
  for (const [x, y, rr] of CT.lamps) {
    const R = rr * L.sc * 2.2,
      gl = g.createRadialGradient(L.X(x), L.Y(y), 0, L.X(x), L.Y(y), R);
    gl.addColorStop(0, 'rgba(255,190,90,.16)');
    gl.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = gl;
    g.fillRect(L.X(x) - R, L.Y(y) - R, R * 2, R * 2);
  }
  return c;
}
// やわらかい白い玉（蒸気のひとかたまり）
let PUFF = null;
function puffImg() {
  if (PUFF) return PUFF;
  const c = off(64, 64),
    g = c.getContext('2d'),
    gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(235,235,230,1)');
  gr.addColorStop(0.5, 'rgba(225,225,220,.45)');
  gr.addColorStop(1, 'rgba(220,220,215,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return (PUFF = c);
}
const ct = { puffs: [], next: [], dust: [], rot: [0, 0, 0], jet: [], jetNext: undefined },
  pick3 = topPicker(3),
  spot3 = pidSpots();
// 左下の噴き出す蒸気を描く。噴いた勢いはすぐ落ち（速さ v0·e^(−4a)）、そのあとは上の蒸気のようにふくらみながら昇って消える。
// ベゼルの外の縁より内側は描かない（ベゼルの裏から出てくるように見せる。縁は少しぼかす）
let JC = null; // 左下の蒸気を描く板
function jetSteam(L, now, pi) {
  if (!ct.jet.length) return;
  const J = CT.jet,
    [dx, dy] = J.dir,
    [ax, ay] = CT.axle;
  // 別の板に描いてから、ベゼルの外の縁（文字盤の内側の縁 CT.rim を軸から J.out 倍に広げた形）より内側を、ぼかした縁で消す
  // （くっきり切ると、暗がりの中で縁の線だけが見えてしまう）
  const cw = ctx.canvas.width,
    ch = ctx.canvas.height;
  if (!JC || JC.width !== cw || JC.height !== ch) JC = off(cw, ch);
  const g = JC.getContext('2d'),
    tf = ctx.getTransform();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cw, ch);
  g.setTransform(tf);
  for (const p of ct.jet) {
    const a = now - p.t0;
    if (a < 0) continue;
    const q = a / p.life,
      d = (p.v0 * (1 - Math.exp(-4 * a))) / 4, // 噴いた距離（すぐ止まる）
      ca = Math.cos(p.sp),
      sa = Math.sin(p.sp),
      ux = dx * ca - dy * sa,
      uy = dx * sa + dy * ca,
      x = L.X(J.at[0] + ux * d + Math.sin(a * 1.3 + p.sp * 9) * 8 * q),
      y = L.Y(J.at[1] + uy * d - p.up * a * a * 0.9),
      r0 = (4 + Math.min(1, a * 1.5) * 22 + q * 56) * p.sz * L.sc * 1.6, // 噴き口では細く、だんだんふくらむ
      fade = (1 - q) * (1 - q);
    g.globalAlpha = 0.13 * Math.min(1, a * 10) * fade;
    g.drawImage(pi, x - r0, y - r0, r0 * 2, r0 * 2);
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'destination-out';
  g.filter = `blur(${Math.max(2, 14 * L.sc * tf.a).toFixed(1)}px)`;
  g.beginPath();
  CT.rim.forEach(([x, y], i) => {
    const X = L.X(ax + (x - ax) * J.out),
      Y = L.Y(ay + (y - ay) * J.out);
    i ? g.lineTo(X, Y) : g.moveTo(X, Y);
  });
  g.closePath();
  g.fill();
  g.filter = 'none';
  g.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(JC, 0, 0);
  ctx.restore();
}
// 時刻の角度 φ（12 時が 0、時計回り）→ 絵の文字盤の上での向き。絵の文字盤は斜めから見た形なので、
// 12・3・6・9 の星の飾りへの向き（針の回る中心 axle から）を混ぜて、針が飾りをちょうど指すようにする。
// MARK は星の飾りの場所（元の絵の px）。前は軸の飾りの先 hub からの向きだったが、針を axle で回すようにしたので axle から測る（2026-12-03 /code-review）
const MARK = { 12: [777, 87], 3: [1264, 331], 6: [724, 953], 9: [360, 583] };
function faceAng(phi) {
  const s = Math.sin(phi),
    c = Math.cos(phi),
    [ox, oy] = CT.axle,
    a = s >= 0 ? MARK[3] : MARK[9],
    b = c >= 0 ? MARK[12] : MARK[6],
    x = Math.abs(s) * (a[0] - ox) + Math.abs(c) * (b[0] - ox),
    y = Math.abs(s) * (a[1] - oy) + Math.abs(c) * (b[1] - oy);
  return Math.atan2(y, x);
}
// 軸から ang の向きに進んで、文字盤の内側の縁に当たるまでの長さ（元の絵の px）
function rimDist(ang, [hx, hy] = CT.hub) {
  const dx = Math.cos(ang),
    dy = Math.sin(ang),
    P = CT.rim;
  let best = Infinity;
  for (let i = 0; i < P.length; i++) {
    const [ax, ay] = P[i],
      [bx, by] = P[(i + 1) % P.length],
      ex = bx - ax,
      ey = by - ay,
      den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((ax - hx) * ey - (ay - hy) * ex) / den,
      u = ((ax - hx) * dy - (ay - hy) * dx) / den;
    if (t > 0 && u >= 0 && u <= 1) best = Math.min(best, t);
  }
  return best;
}
// 部品を1つ描く（元の絵の座標で、回す中心 (px,py) のまわりに ang だけ回し、dy だけ下げる）。
// len を 1 より小さくするときは、tip（元の絵での部品の先）の向きに沿って縮める（wid＝それと直角の向きの太さの倍率）。
// piv を渡すと、部品の piv の点を (px,py) に置いて、そこを中心に回す（針：絵の中心線が軸を少し外れて通るので）
function part(n, L, px, py, ang = 0, dy = 0, len = 1, tip = null, wid = 1, piv = null) {
  const [x0, y0, x1, y1] = CT.box[n],
    [qx, qy] = piv || [px, py];
  ctx.save();
  ctx.translate(L.X(px), L.Y(py + dy));
  if (ang) ctx.rotate(ang);
  if ((len !== 1 || wid !== 1) && tip) {
    // 部品の向き（元の向き＋ang）に沿って長さを、直角の向きに太さを変える
    const a0 = Math.atan2(tip[1] - qy, tip[0] - qx);
    ctx.rotate(a0);
    ctx.scale(len, wid);
    ctx.rotate(-a0);
  }
  ctx.drawImage(CIMG[n], (x0 - qx) * L.sc, (y0 - qy) * L.sc, (x1 - x0) * L.sc, (y1 - y0) * L.sc);
  ctx.restore();
}
// 天窓の光：上の真ん中より少し右の外から、だんだん広がる（はっきりした帯にはしない）。下の角はほとんど届かない。
// 埃がどれだけ光の中にあるか（0〜1）も同じ式で決める
function skylight(w, h) {
  const ax = w * 0.58,
    ay = -h * 0.16;
  return { ax, ay, r: Math.hypot(Math.max(ax, w - ax) + w * 0.02, h * 1.02 - ay) }; // r＝下の遠い角あたりまで
}
const lightAt = (S, x, y) => {
  const q = Math.min(1, Math.hypot(x - S.ax, y - S.ay) / S.r);
  return (1 - q) ** 2.2;
};
function d07(w, h, now, dt) {
  if (!ready()) {
    d07old(w, h, now, dt);
    if (CBAD.size) label('時計塔の絵を読めません（observatory を起動し直してください）', w / 2, h - 28, C.warn, 11, 'center', true);
    return;
  }
  pal();
  const S = D.S,
    L = place(w, h),
    cx = L.X(CT.hub[0]),
    cy = L.Y(CT.hub[1]),
    R = CT.face * L.sc,
    cpu = S ? D.disp.cpu : 0,
    kr = kernelRate(),
    wall = Date.now() / 1000;
  ctx.drawImage(
    sized('cw-tower', w, h, () => room(w, h)),
    0,
    0,
    w,
    h
  );
  const { all, top, topSet } = pick3(now);
  // 回る歯車＝CPU の多いプロセス上位3（回る速さ＝その CPU。ゆっくり。止まっていても少しは回る）
  const gpos = [];
  // 歯車はベゼルの帯の内側（CT.edge）だけに描く（ベゼルの後ろにかかる歯車も、ベゼルを回さないように）
  ctx.save();
  ctx.beginPath();
  CT.edge.forEach(([x, y], i) => (i ? ctx.lineTo(L.X(x), L.Y(y)) : ctx.moveTo(L.X(x), L.Y(y))));
  ctx.closePath();
  ctx.clip();
  ['gear0', 'gear1', 'gear2'].forEach((n, i) => {
    const [x0, y0, x1, y1] = CT.box[n],
      gx = (x0 + x1) / 2,
      gy = (y0 + y1) / 2,
      p = top[i];
    ct.rot[i] += dt * (0.025 + (p ? Math.min(100, p.o.cpu) / 100 : 0) * 0.9) * (i % 2 ? -1 : 1);
    part(n, L, gx, gy, ct.rot[i]);
    part('knob' + i, L, 0, 0); // 手前に出た軸の飾りは回さない（斜めから見た絵なので、輪の中心から少しずれている）
    gpos.push([L.X(gx), L.Y(gy)]);
  });
  ctx.restore();
  // おもり（左）：ゆっくり上がり、上まで行ったら下がる（往復 20 分。飾り）。鎖はおもりのふたの真ん中で切る（ふたに隠れる）
  const ph = (wall / 1200) % 1,
    lift = (ph < 0.5 ? ph * 2 : 2 - ph * 2) * CT.rise,
    lidY = CT.lidY - lift;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, L.Y(lidY));
  ctx.clip();
  part('chain', L, 0, 0);
  ctx.restore();
  part('weight', L, 0, 0, 0, -lift);
  // 振り子：軸から吊って、単純に往復（2.4 秒で 1 往復。飾り）
  part('pend', L, CT.hub[0], CT.hub[1], Math.sin((wall * Math.PI * 2) / 2.4) * 0.055);
  part('bobfront', L, 0, 0); // 玉の下の端の手前にあるベゼルの帯と 6 時の星の先（揺らさない）
  // 針＝今の時刻（絵の針を、元の向きから今の時刻の向きへ回す）
  const t = new Date(),
    mn = t.getMinutes() + t.getSeconds() / 60 + t.getMilliseconds() / 60000,
    hr = (t.getHours() % 12) + mn / 60,
    at = (p, [x, y]) => Math.atan2(y - p[1], x - p[0]);
  // 長針：先が外側の輪（ベゼル）の内側の縁のすぐ手前（0.98 倍。内側ぎりぎり・外へは出さない）。短針：中心と縁の真ん中より少し先（0.56 倍）まで（作者 2026-12-02）
  const ha = faceAng((hr / 12) * Math.PI * 2),
    hLen = Math.hypot(CT.hrAx[0] - CT.hrPiv[0], CT.hrAx[1] - CT.hrPiv[1]),
    hk = Math.min(1, (rimDist(ha, CT.axle) * 0.56) / hLen),
    ma = faceAng((mn / 60) * Math.PI * 2),
    mLen = Math.hypot(CT.minAx[0] - CT.minPiv[0], CT.minAx[1] - CT.minPiv[1]),
    mk = Math.min(1, (rimDist(ma, CT.axle) * 0.98) / mLen);
  // 太さは短針・長針とも同じ（元の絵の針はどちらも太さがほぼ同じなので、同じ倍率 0.82）
  // 針の絵の中心線（piv→ax）が回る中心（axle＝軸の飾りの下の段の中心）を通るように、piv を axle に置いて回す（どの向きでも根元が軸の真ん中から外れない。2026-12-03 作者）
  part('hour', L, CT.axle[0], CT.axle[1], ha - at(CT.hrPiv, CT.hrAx), 0, hk, CT.hrAx, 0.82, CT.hrPiv);
  part('minute', L, CT.axle[0], CT.axle[1], ma - at(CT.minPiv, CT.minAx), 0, mk, CT.minAx, 0.82, CT.minPiv);
  part('cap', L, 0, 0);
  // 蒸気：ときどき白く吹き上がる（間隔＝PC 全体の CPU が高いほど短い。実測）
  const pi = puffImg();
  CT.vents.forEach(([x, y], i) => {
    if (ct.next[i] === undefined) ct.next[i] = now + 2 + i * 3 + hash('cv' + i) * 6;
    if (now >= ct.next[i]) {
      const n = 7 + Math.floor(hash('cn' + now) * 6);
      for (let k = 0; k < n; k++)
        ct.puffs.push({
          x,
          y,
          t0: now + k * 0.12,
          life: 2.6 + hash('cl' + k + now) * 1.6,
          vx: (hash('cx' + k + now) - 0.5) * 26,
          vy: -(40 + hash('cy' + k + now) * 34)
        });
      ct.next[i] = now + (9 + hash('cw' + now + i) * 14) / (0.6 + Math.min(100, cpu) / 60);
    }
  });
  // 左下の噴き出し：プシュン！（0.25 秒ほどで一気に出て止まる）。間隔は上の蒸気と同じく CPU が高いほど短い
  if (ct.jetNext === undefined) ct.jetNext = now + 4 + hash('cj0') * 4;
  if (now >= ct.jetNext) {
    for (let k = 0; k < 30; k++) {
      const tk = (k / 30) ** 1.4 * 0.25, // 始めに詰めて出す
        f = 1 - tk / 0.25; // 勢い（あとほど弱い）
      ct.jet.push({
        t0: now + tk,
        life: 2.4 + hash('jl' + k + now) * 1.6,
        v0: (480 + hash('jv' + k + now) * 220) * (0.5 + 0.5 * f),
        sp: (hash('js' + k + now) - 0.5) * 0.32, // 向きのぶれ（噴き口から扇に広がる）
        up: 14 + hash('ju' + k + now) * 18, // 噴いたあとに昇る速さ
        sz: 0.7 + hash('jz' + k + now) * 0.6
      });
    }
    ct.jetNext = now + (14 + hash('jw' + now) * 16) / (0.6 + Math.min(100, cpu) / 60);
  }
  ct.jet = ct.jet.filter(p => now - p.t0 < p.life);
  ct.puffs = ct.puffs.filter(p => now - p.t0 < p.life);
  ctx.save();
  for (const p of ct.puffs) {
    const a = now - p.t0;
    if (a < 0) continue;
    const q = a / p.life,
      r0 = (10 + q * 46) * L.sc * 1.6,
      x = L.X(p.x + p.vx * a + Math.sin(a * 1.7 + p.vx) * 6),
      y = L.Y(p.y + p.vy * a * (1 - q * 0.35));
    ctx.globalAlpha = 0.45 * Math.min(1, a * 4) * (1 - q) * (1 - q);
    ctx.drawImage(pi, x - r0, y - r0, r0 * 2, r0 * 2);
  }
  ctx.restore();
  // 部屋の暗さ：文字盤の 9 時と 20 分（4 時）を結ぶ線（元の絵ではどちらも y≈585）より上は暗くせず、そこから下へだんだん暗く
  // （下はほとんど闇。作者 2026-12-02「9：20分ぐらいの場所まで少し明るく」）。縁も少し暗く
  const f94 = Math.min(0.9, Math.max(0.3, L.Y(585) / h)),
    dk = ctx.createLinearGradient(0, 0, 0, h);
  dk.addColorStop(0, 'rgba(0,0,0,.12)');
  dk.addColorStop(f94, 'rgba(0,0,0,.22)');
  dk.addColorStop(f94 + (1 - f94) * 0.45, 'rgba(0,0,0,.72)');
  dk.addColorStop(1, 'rgba(0,0,0,.93)');
  ctx.fillStyle = dk;
  ctx.fillRect(0, 0, w, h);
  const vg = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.3, cx, cy, Math.max(w, h) * 0.8);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,.45)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
  // 左下の噴き出す蒸気は、部屋の暗さの上に描く（暗がりの中でも白く見えるように。少し薄め）
  jetSteam(L, now, pi);
  // 天窓の光（上の真ん中あたりから、だんだん広がる。ゆっくり息をするように少しだけ明るさが変わる）
  const SL = skylight(w, h),
    br = 0.85 + 0.15 * Math.sin(now * 0.11);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const sg = ctx.createRadialGradient(SL.ax, SL.ay, 0, SL.ax, SL.ay, SL.r);
  [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].forEach(t =>
    sg.addColorStop(t, `rgba(255,234,196,${(0.26 * br * (1 - t) ** 1.7).toFixed(4)})`)
  );
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  // ランプ：暗闇の中で、まわりを薄ぼんやり照らす（ゆらぐ）。灯りの芯は小さく明るめ
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  CT.lamps.forEach(([x, y, rr], i) => {
    const f = 1 + 0.18 * (Math.sin(now * 7.1 + i * 2) * 0.5 + Math.sin(now * 2.3 + i) * 0.5),
      X = L.X(x),
      Y = L.Y(y),
      big = rr * L.sc * 3.4,
      core = rr * L.sc * 0.9,
      g1 = ctx.createRadialGradient(X, Y, 0, X, Y, big),
      g2 = ctx.createRadialGradient(X, Y, 0, X, Y, core);
    g1.addColorStop(0, `rgba(255,190,100,${0.1 * f})`);
    g1.addColorStop(0.4, `rgba(255,180,90,${0.04 * f})`);
    g1.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(X - big, Y - big, big * 2, big * 2);
    g2.addColorStop(0, `rgba(255,210,130,${0.22 * f})`);
    g2.addColorStop(1, 'rgba(255,210,130,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(X - core, Y - core, core * 2, core * 2);
  });
  ctx.restore();
  // 埃：ゆっくり舞う（速さ＝処理の切り替えのふだんとの比。実測）。光の届く上ほど明るく見える
  if (CFG.particles) {
    if (!ct.dust.length)
      for (let i = 0; i < 90; i++)
        ct.dust.push({ x: hash('dx' + i), y: hash('dy' + i), s: 0.5 + hash('ds' + i) * 1.3, ph: hash('dp' + i) * 9 });
    const sp = dt * 0.006 * (0.6 + Math.min(4, kr) * 0.6);
    ctx.save();
    for (const d of ct.dust) {
      d.x += sp * (0.6 + Math.sin(now * 0.3 + d.ph) * 0.8);
      d.y += sp * (0.25 + Math.cos(now * 0.23 + d.ph * 1.3) * 0.6);
      d.x = ((d.x % 1) + 1) % 1;
      d.y = ((d.y % 1) + 1) % 1;
      const x = d.x * w,
        y = d.y * h,
        lv = lightAt(SL, x, y);
      ctx.globalAlpha = 0.08 + lv * 0.55;
      ctx.fillStyle = '#fff2d6';
      ctx.fillRect(x, y, d.s * (1 + lv * 0.6), d.s * (1 + lv * 0.6));
    }
    ctx.restore();
  }
  // ほかのプロセス＝小さな鋲の光（PID から決まった場所）
  const k = `${Math.round(w)}x${Math.round(h)}`,
    ring = rr => [w * (0.04 + rr() * 0.92), h * (0.1 + rr() * 0.84)],
    idx = new Map(top.map((p, i) => [p ? p.o.pid : -1 - i, i])),
    where = pid => (idx.has(pid) ? gpos[idx.get(pid)] : spot3(pid, k, ring));
  for (const p of all)
    if (!topSet.has(p.o.pid)) {
      const [x, y] = spot3(p.o.pid, k, ring);
      glowDot(
        x,
        y,
        (0.8 + Math.sqrt(p.o.mem) / 24) * Math.max(0.6, L.sc * 1.3),
        p.dead ? C.crit : p.fresh ? C.warn : IVORY,
        Math.min(1, 0.2 + p.heat * 1.5 + (p.fresh ? 0.5 : 0)) * p.fade
      );
    }
  // 回る歯車に、どのプロセスかの細い輪（実測。札は下の sideLabels）
  top.forEach((p, i) => {
    if (!p) return;
    const [x0, , x1] = CT.box['gear' + i];
    ctx.save();
    ctx.globalAlpha = p.fade * 0.7;
    ctx.strokeStyle = p.dead ? C.crit : p.fresh ? C.warn : rgba(C.base, 0.8);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(gpos[i][0], gpos[i][1], ((x1 - x0) / 2) * L.sc + 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });
  // CPU の札（左下の暗がり）
  const pw = 130 * Math.max(0.7, L.sc * 1.4),
    pht = 40 * Math.max(0.7, L.sc * 1.4),
    px0 = 12,
    py0 = h - pht - 30;
  ctx.save();
  ctx.fillStyle = 'rgba(10,9,6,.8)';
  ctx.strokeStyle = rgba(C.base, 0.7);
  ctx.lineWidth = 0.8;
  ctx.fillRect(px0, py0, pw, pht);
  ctx.strokeRect(px0 + 0.5, py0 + 0.5, pw, pht);
  ctx.restore();
  label('CPU', px0 + 10, py0 + pht * 0.62, rgba(C.hi, 0.75), 12);
  label(S ? cpu.toFixed(0) + '%' : '--', px0 + pw - 10, py0 + pht * 0.72, '#ffffff', Math.round(pht * 0.55), 'right', true);
  const legItems = [
    '回る歯車＝CPU の多いプロセス上位3（速さ＝CPU）',
    '・ 鋲＝ほかのプロセス',
    '― 光の糸＝通信先',
    '蒸気＝CPU が高いほど多く吹く',
    '埃の速さ＝処理の切り替え',
    '針＝今の時刻・振り子とおもり＝飾り',
    '● 橙＝新しい起動'
  ];
  const fits = startFits(w, now, legItems, [cx - R * 0.95, cy - R * 0.95, cx + R * 0.95, cy + R * 0.95]);
  fits.blockBox(px0, py0, px0 + pw, py0 + pht);
  const cz = causeSpot(fits, all, where, w, now);
  const lv = sideLabels(
    fits,
    top.map((p, i) => ({ p, at: gpos[i] })),
    w,
    h,
    cx
  );
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, h, where, fits, { col: CYAN, wav: 6 });
  alarmTint(w, h, cx, cy);
  causeDraw(cz);
  legend(w, legItems);
  fieldFooter(w, h, now, cx, cy, R, E.list.length, '埃');
}

/* ---------- 10 大時計と小さな文字盤（自己申告） ---------- */
function d10(w, h, now) {
  pal();
  const A = agents(),
    k = Math.max(0.35, Math.min(w / 420, h / 480)),
    cx = w / 2;
  ctx.drawImage(
    sized('cw-10', w, h, () => hall(w, h, 13)),
    0,
    0,
    w,
    h
  );
  const mg = A.conns.length && w > 330 ? 76 : 10,
    fits = placer(),
    R0 = Math.max(18, 46 * k),
    oy = 30 + R0 + 10 * k,
    oc = A.sess ? mcol(A.orch) : '#8a80a8';
  // 子の文字盤を下に並べる（列は窓の幅で決める）
  const cellW = Math.max(120, 150 * k),
    cols = Math.max(1, Math.floor((w - 2 * mg) / cellW)),
    r = Math.max(10, 15 * k),
    rowH = Math.max(34, 44 * k),
    y0 = oy + R0 + 34 * k;
  const rows = Math.max(1, Math.floor((h - y0 - 10) / rowH)),
    cap = rows * cols,
    shown = A.subs.slice(0, A.subs.length > cap ? cap - 1 : cap),
    more = A.subs.length - shown.length;
  const pos = new Map([[A.orch, [cx, oy]]]),
    tagW = cellW - 2 * r - 20,
    tagX = x => x + r + 6 + (cellW - 2 * r - 16) / 2,
    oName = A.sess ? A.orch : 'NO SESSION LOG';
  shown.forEach((a, i) => {
    const c = i % cols,
      rI = Math.floor(i / cols);
    pos.set(a.m, [mg + ((c + 0.5) * (w - 2 * mg)) / cols - cellW / 2 + r + 6, y0 + rI * rowH + r]);
  });
  // 文字盤・子の名前・司令役の名前の場所を先に押さえる（線がそこを横切らない道を選ぶ）
  fits.blockBox(cx - R0 - 2, oy - R0 - 2, cx + R0 + 2, oy + R0 + 2);
  fits.blockBox(...textBox(oName, cx - (R0 + 10), oy + 4, 12, 'right', true));
  shown.forEach(a => {
    const [x, y] = pos.get(a.m);
    fits.blockBox(x - r - 2, y - r - 2, x + r + 2, y + r + 2);
    fits.blockBox(...agentTagBox(a, tagX(x), y, tagW, x));
  });
  const from = [cx, oy + R0],
    ctl = ctrlAround(fits, from, 'cw', null, [w, h]),
    end = a => {
      const p = pos.get(a.m);
      return p ? [p[0], p[1] - r] : null;
    };
  shown.forEach(a => {
    if (a.s === 'run') return; // 作業中の子へは下の handoff()（渡す・返すの玉が走る）
    const p = end(a),
      q = ctl(a, p);
    ctx.save();
    ctx.setLineDash(SD([2, 4]));
    ctx.strokeStyle = rgba(BRASS, 0.25);
    ctx.beginPath();
    ctx.moveTo(...from);
    ctx.quadraticCurveTo(q[0], q[1], p[0], p[1]);
    ctx.stroke();
    ctx.restore();
  });
  connectors(A, w, h, m => pos.get(m), fits, now, mcol);
  // 作業中の子へ、大時計から光る伝動の線（渡す・返すの玉が走る）
  handoff(A, from, end, now, mcol, { list: shown, ctrl: ctl });
  // 司令役の大時計（自己申告なので縁は破線）。針＝見本・過去の会話は再生の位置（1 周＝全体）。
  // 動いている会話は終わりが分からないので、進みの割合（いつも 1 周）の代わりに会話の経過時間（実測）をストップウォッチのように示す
  // （短い針＝分・1 時間で 1 周、長い細い針＝秒・1 分で 1 周）
  const pulse = A.orchBusy ? 1 + 0.05 * Math.sin(now * 6) : 1,
    T = Math.PI * 2,
    el = A.sess && A.sess.live ? liveElapsed(A.sess, A.rt) : null,
    hands =
      el === null
        ? [[(A.dur ? A.rt / A.dur : 0) * T, 0.8, Math.max(1.5, R0 * 0.05)]]
        : [
            [((el / 3600) % 1) * T, 0.55, Math.max(1.5, R0 * 0.05)],
            [((el / 60) % 1) * T, 0.85, Math.max(1, R0 * 0.022)]
          ];
  dial(cx, oy, R0 * pulse, hands, oc, !D.real, A.sess ? 1 : 0.5);
  // 名前は NEON の ORBIT と同じ書式（公式の書き方の太字だけ。状態の文字は出さない。2026-12-01 作者の指示）
  label(oName, cx - (R0 + 10), oy + 4, A.sess ? oc : rgba(C.hi, 0.6), 12, 'right', true);
  shown.forEach(a => {
    const [x, y] = pos.get(a.m),
      col = a.s === 'fail' ? C.crit : mcol(a.m);
    dial(x, y, r, [[a.p * Math.PI * 2, 0.8, 1.5, rgba(col, 1)]], col, !D.real, a.s === 'idle' ? 0.45 : 1);
    agentTag(a, tagX(x), y, tagW, 20, mcol(a.m), now, 0, x);
  });
  if (more > 0) label(tr('ほか {n}', { n: more }), w - 8, h - 8, rgba(C.hi, 0.6), 10, 'right');
}

const d11 = (w, h) => tokenBars(w, h, { spikes: false, col: BRASS });
export default { '07': d07, 10: d10, 11: d11 };
