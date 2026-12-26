/* テーマ「オーロラ」（AURORA）：07＝雪山の谷の夜空のオーロラ。2026-12-05 に作者の見本の写真に差し替え（design/aurora/src.webp を
     tools/aurora_cut.py で切り抜く）。写真のオーロラの形をもとに、カーテンのように揺らし、光の筋を流し、現れたり消えたり・強弱させ、
     緑に紫・桃色を混ぜて描く（くわしくは 07 の節の頭）。光のカーテンの区間＝CPU の多いプロセス上位6（明るさ・光の筋の高さ＝その CPU）、
     揺れの大きさ・速さ＝PC 全体の CPU（空の中央に値）、星＝ほかのプロセス（大きさ＝メモリ、明るさ＝CPU）、星のまたたきの速さ＝処理の切り替え/s のふだんとの比、
     起動したプロセス＝橙の星、終了＝赤、端の薄紫の点＝通信先（線は引かない）。オーロラの形・色・明滅・雪山は飾り。
   10＝北極の上から見た光の輪。中心＝司令役、輪の上＝サブエージェント（自己申告なので札と線は破線）。
   11＝モデル別の積算トークンを、横に伸びるオーロラの帯で（枠は破線＝自己申告）。
   異常のときは、オーロラの色が基本色（＝注意・危険の色）へ移る */
import { loadFor } from '../core/themeload.js';
import { t as tr } from '../core/i18n.js';
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import { mcol, hash } from '../core/util.js';
import { tokens } from '../widgets/agent.js';
import {
  C,
  rgba,
  rng,
  off,
  sized,
  pal,
  glowDot,
  label,
  named,
  kernelRate,
  fieldFooter,
  agents,
  centerReadout,
  legend,
  placer,
  SD,
  arcSpan,
  ellPts,
  causeSpot,
  causeDraw
} from './kit.js';
import {
  topPicker,
  pidSpots,
  startFits,
  sideLabels,
  extraNames,
  commLines,
  alarmTint,
  orchName,
  orchAvoid,
  subName,
  subAvoid,
  connectors,
  handoff
} from './common5.js';

const LILAC = '#c9bcff';
/* 色の輪：緑 → 水色 → 青紫 → 紫 → 桃紫 → 緑（橙・赤は使わない。注意・危険の色と紛れないように） */
const HUE = [
  [70, 255, 160],
  [60, 230, 220],
  [90, 150, 255],
  [150, 110, 255],
  [215, 120, 255],
  [70, 255, 160]
];
function hue(k, out) {
  k = (((k % 1) + 1) % 1) * (HUE.length - 1);
  const i = k | 0,
    f = k - i,
    a = HUE[i],
    b = HUE[i + 1];
  out[0] = a[0] + (b[0] - a[0]) * f;
  out[1] = a[1] + (b[1] - a[1]) * f;
  out[2] = a[2] + (b[2] - a[2]) * f;
  return out;
}
/* なめらかな1次元のノイズ（カーテンの細かい縦の筋。束に見えないよう不規則に） */
const NZ = (() => {
  const r = rng(4242),
    P = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) P[i] = r();
  return P;
})();
function nz(x) {
  const i = Math.floor(x),
    f = x - i,
    u = f * f * (3 - 2 * f);
  return NZ[i & 1023] * (1 - u) + NZ[(i + 1) & 1023] * u;
}
/* ---------- 07 雪山の谷の夜空のオーロラ（作者の見本の写真。2026-12-05） ---------- */
/* 景色は見本の写真（design/aurora/src.webp）から tools/aurora_cut.py が切り抜いた 3 枚（どれも SW×SH の中の px）:
   sky.webp＝オーロラを抜いた夜空と雪山、aurora.webp＝オーロラの光の明るさだけ（灰色。値は明るさの 2.2 倍）、fg.webp＝尾根より下の雪山（FGY から下）。
   オーロラは、写真の形をもとに毎回小さな画像（GW×GH）へ描き直し、夜空に足し算で重ねてから、手前に雪山を重ねる。本物のオーロラの見え方に合わせて:
   ・カーテンのように揺れる：ひだ（横のずれ）が弧に沿ってゆっくり流れ、下の縁ほど大きく波打つ。大きさ・速さ＝PC 全体の CPU
   ・光の筋（レイ）：縦の細い筋が弧に沿って流れ、ちらちら明滅する
   ・消えたり現れたり・強くなったり弱くなったり：弧の場所ごとの明るさが数十秒かけて移り変わり、全体の明るさもゆっくり強弱する
   ・色：下の縁が明るい緑、上へ行くほど青紫〜紫に薄れる。強い所は下の縁が桃色に。ところどころ紫・桃色が広がる所が現れては消える
     （design/aurora/colors.png。橙・赤は注意・危険の色なので使わない）
   データ：弧を左から 6 つの区間に分け、区間ごとに CPU の多いプロセス上位6 を 1 つずつ当てる（区間の明るさ・光の筋の高さ＝その CPU）。
   区間の場所・色・揺れ方は飾り */
const SW = 1330,
  SH = 982,
  FGY = 616,
  FGH = 366,
  GW = 332,
  GH = 245, // オーロラを描く小さな画像（写真の 1/4）
  RIDGE = [
    [-22, 722],
    [18, 716],
    [48, 728],
    [78, 736],
    [128, 745],
    [178, 758],
    [228, 764],
    [278, 770],
    [328, 777],
    [378, 783],
    [428, 786],
    [478, 783],
    [528, 778],
    [578, 770],
    [628, 762],
    [678, 762],
    [718, 762],
    [753, 756],
    [778, 720],
    [803, 712],
    [828, 722],
    [853, 690],
    [878, 670],
    [908, 658],
    [953, 646],
    [963, 642],
    [978, 644],
    [988, 653],
    [998, 663],
    [1013, 662],
    [1028, 662],
    [1038, 661],
    [1058, 648],
    [1093, 634],
    [1133, 626],
    [1163, 642],
    [1203, 658],
    [1253, 674],
    [1303, 688],
    [1353, 695]
  ]; // 尾根（tools/aurora_cut.py の RIDGE を SW×SH の px にしたもの）
const AU = {};
if (typeof Image !== 'undefined')
  for (const n of ['sky', 'aurora', 'fg']) {
    const im = new Image();
    im.onload = () => {
      AU[n] = im;
      if (n === 'aurora') prepAurora(im);
      if (n === 'fg') prepFg(im);
    };
    loadFor('aurora', im, new URL(`./aurora/${n}.webp`, import.meta.url).href);
  }
function ridgeY(x) {
  for (let i = 1; i < RIDGE.length; i++) {
    const [x0, y0] = RIDGE[i - 1],
      [x1, y1] = RIDGE[i];
    if (x <= x1) return y0 + ((y1 - y0) * Math.max(0, x - x0)) / (x1 - x0);
  }
  return RIDGE[RIDGE.length - 1][1];
}
/* オーロラの形を小さな画像の数の並びにする（読み込んだとき 1 回）。
   A＝明るさ、HG＝その画素が、すぐ下の「明るい下の縁」からどれだけ上か（小さな画像の画素。色と光の筋の高さに使う）、
   COLMAX＝列ごとのいちばん明るい値、EDGE＝列ごとのいちばん下の縁の高さ */
const A = new Float32Array(GW * GH),
  HG = new Float32Array(GW * GH),
  COLMAX = new Float32Array(GW),
  EDGE = new Float32Array(GW);
let AX0 = 0,
  AX1 = GW - 1; // オーロラのある列の範囲
function prepAurora(im) {
  const c = off(GW, GH),
    g = c.getContext('2d');
  g.drawImage(im, 0, 0, GW, GH);
  const d = g.getImageData(0, 0, GW, GH).data;
  for (let i = 0; i < GW * GH; i++) A[i] = d[i * 4] / 255 / 2.2;
  for (let x = 0; x < GW; x++) {
    let mx = 0;
    for (let y = 0; y < GH; y++) mx = Math.max(mx, A[y * GW + x]);
    COLMAX[x] = mx;
  }
  // 下の縁を決めるしきい値は、となりの列とそろえる（列ごとに決めると高さが飛び、縦の段差に見える）
  const SM = new Float32Array(GW);
  for (let x = 0; x < GW; x++) {
    let t = 0,
      n = 0;
    for (let k = -10; k <= 10; k++) if (x + k >= 0 && x + k < GW) ((t += COLMAX[x + k]), n++);
    SM[x] = t / n;
  }
  const H0 = new Float32Array(GW * GH);
  for (let x = 0; x < GW; x++) {
    const thr = Math.max(0.02, SM[x] * 0.25);
    let edge = -1,
      gap = 99;
    EDGE[x] = -1;
    for (let y = GH - 1; y >= 0; y--) {
      const v = A[y * GW + x];
      if (v >= thr) {
        if (gap > 5) edge = y; // 暗い所を抜けて明るくなった所が、その帯の下の縁
        gap = 0;
        if (EDGE[x] < 0) EDGE[x] = y;
      } else gap++;
      H0[y * GW + x] = edge < 0 ? 0 : edge - y;
    }
  }
  // 横にならす（左右 6 列の平均を 2 回）
  for (let pass = 0; pass < 2; pass++) {
    const src = pass ? HG.slice() : H0,
      dst = HG;
    for (let y = 0; y < GH; y++)
      for (let x = 0; x < GW; x++) {
        let t = 0,
          n = 0;
        for (let k = -6; k <= 6; k++) if (x + k >= 0 && x + k < GW) ((t += src[y * GW + x + k]), n++);
        dst[y * GW + x] = t / n;
      }
  }
  let a = 0,
    b = GW - 1;
  while (a < GW - 1 && COLMAX[a] < 0.05) a++;
  while (b > a && COLMAX[b] < 0.05) b--;
  AX0 = a;
  AX1 = b;
}
/* 雪山をオーロラの光で照らすための、緑がかった雪山の絵（読み込んだとき 1 回） */
let FGT = null;
function prepFg(im) {
  const c = off(im.width, im.height),
    g = c.getContext('2d');
  g.drawImage(im, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = 'rgb(120,255,185)';
  g.fillRect(0, 0, im.width, im.height);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(im, 0, 0);
  FGT = c;
}
/* 写真を窓いっぱいに（はみ出す所は切る。尾根を窓の下寄りに）。横に足りないとき（幅が写真の 1.35 倍まで）は、左右に裏返した写真を足す */
function fit(w, h) {
  const s = Math.max(h / SH, w / (SW * 1.35)),
    dw = SW * s,
    dh = SH * s,
    ox = dw >= w ? Math.min(0, Math.max(w - dw, (w - dw) / 2)) : (w - dw) / 2,
    oy = Math.min(0, Math.max(h - dh, h * 0.78 - 760 * s));
  return { s, ox, oy, dw, dh };
}
/* 絵を写真の場所に描く（左右に足りないときは、左右の端で裏返して足す）。y0・hh＝写真の中の上の端と高さ（px） */
function blit(img, G, w, y0 = 0, hh = SH) {
  const { s, ox, oy, dw } = G,
    y = oy + y0 * s,
    dh = hh * s;
  ctx.drawImage(img, ox, y, dw, dh);
  if (dw >= w - 0.5) return;
  ctx.save();
  ctx.translate(ox, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(img, 0, y, dw, dh);
  ctx.restore();
  ctx.save();
  ctx.translate(ox + 2 * dw, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(img, 0, y, dw, dh);
  ctx.restore();
}
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const pick = topPicker(6),
  spot = pidSpots();
const st = {
  c: null,
  g: null,
  img: null,
  blur: null,
  bg: null,
  ph: 0,
  load: 0,
  skyDt: 1,
  slots: [0, 1, 2, 3, 4, 5].map(() => ({ pid: null, on: false, w: 0 })),
  cpu: new Map(),
  segB: new Float32Array(6), // 区間ごとの明るさの倍率
  segH: new Float32Array(6), // 区間ごとの光の筋の高さ（小さな画像の画素）
  lowAt: new Map(),
  mean: 0,
  tw: 0 // 星のまたたきの位相（処理の切り替えのふだんとの比で進む）
};
// 列ごと・行ごとの計算の置き場（毎回作らない）
const CE = new Float32Array(GW),
  CP = new Float32Array(GW),
  CB = new Float32Array(GW),
  CH = new Float32Array(GW),
  S1 = new Float32Array(GW),
  C1 = new Float32Array(GW),
  S2 = new Float32Array(GW),
  C2 = new Float32Array(GW),
  RS1 = new Float32Array(GH),
  RC1 = new Float32Array(GH),
  RS2 = new Float32Array(GH),
  RC2 = new Float32Array(GH);
const GREEN = [0.4, 1, 0.42],
  TOPV = [0.5, 0.36, 1], // 上の青紫
  PINK = [1, 0.36, 0.86], // 下の縁の桃色
  VIOL = [0.7, 0.3, 1]; // 紫の広がり
/* オーロラを小さな画像に描く。t＝揺れの位相（PC 全体の CPU で進む）、T＝時刻（明るさ・色の移り変わり） */
function auroraFrame(t, T, amp, mixK, base) {
  const px = st.img.data;
  // 全体の強弱（ゆっくり。ときどき強く光る）
  const surge = Math.pow(Math.max(0, Math.sin(T * 0.031 + 1) * Math.sin(T * 0.0137 + 2.2)), 3) * 0.9,
    G = 0.85 + 0.35 * Math.sin(T * 0.047) * Math.sin(T * 0.019 + 0.8) + surge;
  const span = Math.max(1, AX1 - AX0);
  for (let x = 0; x < GW; x++) {
    // 弧の場所ごとの明るさ（現れたり消えたり。数十秒かけて移る）
    const e1 = 0.5 + 0.5 * Math.sin(x * 0.032 + T * 0.06 + 1.3 * Math.sin(T * 0.023)),
      e2 = 0.5 + 0.5 * Math.sin(x * 0.013 - T * 0.037 + 2.1),
      e3 = 0.5 + 0.5 * Math.sin(x * 0.07 + T * 0.09 + 0.5);
    CE[x] = 0.3 + 1.1 * e1 * (0.5 + 0.5 * e2) * (0.85 + 0.15 * e3);
    // 紫・桃色の広がる所（ゆっくり現れて消える）
    const p1 = 0.5 + 0.5 * Math.sin(x * 0.026 + T * 0.017 + 0.7) * Math.sin(x * 0.011 - T * 0.009 + 2);
    CP[x] = smooth(0.5, 0.86, p1);
    // 区間（上位6）の明るさと光の筋の高さを、区間の真ん中どうしでなめらかにつなぐ
    const u = Math.max(0, Math.min(5, ((x - AX0) / span) * 6 - 0.5)),
      i = Math.min(4, Math.floor(u)),
      f = u - i;
    CB[x] = st.segB[i] * (1 - f) + st.segB[i + 1] * f;
    CH[x] = st.segH[i] * (1 - f) + st.segH[i + 1] * f;
    const a1 = x * 0.06 + t * 0.9,
      a2 = x * 0.17 - t * 1.6;
    S1[x] = Math.sin(a1);
    C1[x] = Math.cos(a1);
    S2[x] = Math.sin(a2);
    C2[x] = Math.cos(a2);
  }
  for (let y = 0; y < GH; y++) {
    RS1[y] = Math.sin(y * 0.03);
    RC1[y] = Math.cos(y * 0.03);
    RS2[y] = Math.sin(y * 0.07);
    RC2[y] = Math.cos(y * 0.07);
  }
  let sum = 0;
  const A1 = 1.1 * amp,
    A2 = 0.4 * amp,
    rayT = t * 5,
    flT = T * 11;
  for (let y = 0; y < GH; y++) {
    const yo = y * GW;
    for (let x = 0; x < GW; x++) {
      const q = (yo + x) * 4,
        hg0 = HG[yo + x],
        fold = 1 + 0.7 * Math.exp(-hg0 / 6), // 下の縁ほど大きく波打つ
        dx = (A1 * (S1[x] * RC1[y] + C1[x] * RS1[y]) + A2 * (S2[x] * RC2[y] + C2[x] * RS2[y])) * fold,
        dy = 0.4 * amp * S2[x] * Math.exp(-hg0 / 8),
        sx0 = x + dx,
        sx = sx0 < 0 ? -sx0 : sx0 > GW - 1.001 ? 2 * (GW - 1.001) - sx0 : sx0, // 端では折り返す（左右に裏返して足した写真とつながる）
        sy = Math.max(0, Math.min(GH - 1, Math.round(y + dy))),
        x0 = Math.max(0, Math.min(GW - 2, Math.floor(sx))),
        fx = Math.max(0, Math.min(1, sx - x0));
      const o = sy * GW + x0,
        v = A[o] * (1 - fx) + A[o + 1] * fx;
      if (v < 0.004) {
        px[q] = px[q + 1] = px[q + 2] = 0;
        continue;
      }
      const hg = HG[o],
        // 光の筋：弧に沿って流れる縦の筋（上ほど少し斜め）と、すばやいちらつき
        ray = 0.8 + 0.28 * nz(sx * 0.9 + hg * 0.05 + rayT) + 0.1 * (nz(sx * 2.3 - flT) - 0.5),
        Hs = CH[x],
        att = 1 - 0.85 * smooth(Hs * 0.55, Hs, hg),
        k = v * CE[x] * CB[x] * ray * att * G * 1.5;
      if (k < 0.002) {
        px[q] = px[q + 1] = px[q + 2] = 0;
        continue;
      }
      // 色：下の縁の緑 → 上の青紫。強い所の下の縁は桃色、ところどころ紫・桃色の広がり
      const vv = Math.min(1, hg / 60),
        tv = smooth(0.3, 1, vv),
        fr = (1 - smooth(0, 3, hg)) * smooth(0.25, 0.7, k) * 0.7,
        pk = CP[x] * 0.7;
      let r = GREEN[0] + (TOPV[0] - GREEN[0]) * tv,
        g = GREEN[1] + (TOPV[1] - GREEN[1]) * tv,
        b = GREEN[2] + (TOPV[2] - GREEN[2]) * tv;
      const pr = PINK[0] + (VIOL[0] - PINK[0]) * vv,
        pg = PINK[1] + (VIOL[1] - PINK[1]) * vv,
        pb = PINK[2] + (VIOL[2] - PINK[2]) * vv;
      r += (pr - r) * pk;
      g += (pg - g) * pk;
      b += (pb - b) * pk;
      r += (PINK[0] - r) * fr;
      g += (PINK[1] - g) * fr;
      b += (PINK[2] - b) * fr;
      // 明るい下の縁は、黄みがかった白い緑（写真のいちばん明るい渦のように）
      const hot = smooth(0.25, 0.85, k) * (1 - pk) * (1 - tv);
      r += 0.5 * hot;
      b += 0.12 * hot;
      if (mixK > 0) {
        r += (base[0] / 255 - r) * mixK;
        g += (base[1] / 255 - g) * mixK;
        b += (base[2] / 255 - b) * mixK;
      }
      // 写真の明るさのまま（暗い所を持ち上げると、渦の形がぼやける）。いちばん明るい所だけ、やわらかく頭打ちに
      const kk = k * 1.05,
        rr = kk * r,
        gg = kk * g,
        bb = kk * b;
      px[q] = 255 * (rr < 0.8 ? rr : 0.8 + 0.2 * (1 - Math.exp(-(rr - 0.8) * 5)));
      px[q + 1] = 255 * (gg < 0.8 ? gg : 0.8 + 0.2 * (1 - Math.exp(-(gg - 0.8) * 5)));
      px[q + 2] = 255 * (bb < 0.8 ? bb : 0.8 + 0.2 * (1 - Math.exp(-(bb - 0.8) * 5)));
      sum += k;
    }
  }
  st.mean = sum / (GW * GH);
}
function d07(w, h, now, dt) {
  pal();
  const S = D.S;
  st.load += ((S ? D.disp.cpu : 0) / 100 - st.load) * (1 - Math.exp(-Math.min(0.1, dt) / 3)); // CPU は約3秒でならす
  const load = st.load,
    G = fit(w, h),
    s = Math.max(0.3, Math.min(w / 900, h / 840)),
    P = (x, y) => [G.ox + x * G.s, G.oy + y * G.s],
    ridgeAt = sxp => {
      // その x の尾根の高さ（画面）。左右に裏返して足した写真の所は、写真の中の x に折り返して読む
      let u = (sxp - G.ox) / G.s;
      if (u < 0) u = -u;
      else if (u > SW) u = 2 * SW - u;
      return G.oy + ridgeY(u) * G.s;
    };
  if (!st.c) {
    st.c = off(GW, GH);
    st.g = st.c.getContext('2d');
    st.img = st.g.createImageData(GW, GH);
    for (let i = 3; i < st.img.data.length; i += 4) st.img.data[i] = 255;
    st.blur = off(GW, GH);
    st.bg = st.blur.getContext('2d');
  }
  const { all, top, topSet } = pick(now),
    kr = kernelRate();
  st.ph += Math.min(0.1, dt) * (0.12 + 0.35 * load); // 揺れの速さ＝PC 全体の CPU
  const amp = 0.6 + 1.4 * load, // 揺れの大きさ＝PC 全体の CPU
    aq = Math.max(0, Math.min(1, (D.level - 0.3) / 0.5)),
    mixK = aq * aq * (3 - 2 * aq); // 異常時は注意・危険の色へ
  // オーロラは 1 秒に約 20 回描き直す（間は前の絵を写す）
  st.skyDt += dt;
  if (st.skyDt >= 1 / 20 && AU.aurora) {
    const dts = Math.min(0.2, st.skyDt);
    st.skyDt = 0;
    // 区間＝上位6。上位に入ったら約3秒かけて現れ、外れたら約3秒かけて消える（残る区間の場所は変えない）
    const byPid = new Map(all.map(p => [p.o.pid, p]));
    for (const sl of st.slots) if (sl.pid != null && !topSet.has(sl.pid)) sl.on = false;
    for (const p of top) {
      if (!p) continue;
      const have = st.slots.find(sl => sl.pid === p.o.pid);
      if (have) {
        have.on = true;
        continue;
      }
      const free = st.slots.find(sl => sl.pid == null);
      if (free) {
        free.pid = p.o.pid;
        free.on = true;
        free.w = 0;
      }
    }
    st.slots.forEach((sl, i) => {
      let f = 0,
        ew = 0;
      if (sl.pid != null) {
        sl.w = Math.max(0, Math.min(1, sl.w + ((sl.on ? 1 : -1) * dts) / 3));
        const p = byPid.get(sl.pid),
          now0 = p && !p.dead ? p.o.cpu : 0,
          prev = st.cpu.get(sl.pid) ?? now0,
          cpu = prev + (now0 - prev) * (1 - Math.exp(-dts / 1.5));
        st.cpu.set(sl.pid, cpu);
        f = Math.min(1, cpu / 30);
        ew = sl.w * sl.w * (3 - 2 * sl.w);
        if (!sl.on && sl.w <= 0) {
          st.cpu.delete(sl.pid);
          sl.pid = null;
        }
      }
      // プロセスの無い区間もかすかに光る（空っぽの空にしない）。明るさ・筋の高さ＝CPU
      st.segB[i] = 0.3 + ew * (0.45 + 0.75 * Math.sqrt(f));
      st.segH[i] = 34 + ew * (20 + 50 * Math.sqrt(f));
    });
    auroraFrame(st.ph, now, amp, mixK, C.base);
    st.g.putImageData(st.img, 0, 0);
    st.bg.clearRect(0, 0, GW, GH);
    st.bg.filter = 'blur(2.5px)';
    st.bg.drawImage(st.c, 0, 0);
    st.bg.filter = 'none';
    // 名前の札の場所：区間ごとに、いちばん明るい列の下の縁
    const span = Math.max(1, AX1 - AX0),
      lowAt = (st.lowAt = new Map());
    st.slots.forEach((sl, i) => {
      if (sl.pid == null || sl.w < 0.3 || !byPid.has(sl.pid)) return;
      const a = Math.floor(AX0 + (span * i) / 6),
        b = Math.floor(AX0 + (span * (i + 1)) / 6);
      let bx = a,
        bv = -1;
      for (let x = a; x <= b; x++) if (COLMAX[x] * CE[x] > bv && EDGE[x] >= 0) ((bv = COLMAX[x] * CE[x]), (bx = x));
      if (bv < 0) return;
      const ix = (bx + 0.5) * (SW / GW),
        iy = Math.min((EDGE[bx] + 0.5) * (SH / GH), ridgeY(ix) - 10);
      lowAt.set(sl.pid, P(ix, iy));
    });
  }
  // 夜空と雪山 → オーロラ（足し算。にじみも重ねる）
  ctx.fillStyle = '#05080e';
  ctx.fillRect(0, 0, w, h);
  if (AU.sky) blit(AU.sky, G, w);
  else label('景色を読み込んでいます', w / 2, h / 2, rgba(C.hi, 0.55), 10, 'center');
  if (AU.aurora) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    blit(st.c, G, w);
    ctx.globalAlpha = 0.32;
    blit(st.blur, G, w);
    ctx.restore();
  }
  // 星のまたたきの速さ＝処理の切り替え（ふだんとの比）。前は降る細い光で見せていたが、白い線が空を降りるのは消した
  // （2026-12-05 作者「空の描写で白い線が降りてくるのは消す」）
  st.tw += Math.min(0.1, dt) * 0.9 * Math.min(4, Math.max(0.25, kr));
  // 星＝ほかのプロセス（大きさ＝メモリ、明るさ＝CPU）。起動したては橙（縦に伸びる跡は引かない。2026-12-05 作者「星から垂直に伸びる金色の線を消す」）
  const kW = `${Math.round(w)}x${Math.round(h)}`,
    homeS = rr => [0.03 + rr() * 0.94, 0.05 + Math.pow(rr(), 1.15) * 0.9],
    starAt = pid => {
      const [u, v] = spot(pid, kW, homeS),
        x = u * w;
      return [x, v * (ridgeAt(x) - 10)]; // 星は山の上の空だけ
    };
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of all) {
    if (topSet.has(p.o.pid) || p.fade <= 0) continue;
    const [x, y] = starAt(p.o.pid),
      pr = Math.min(4.5, 0.7 + Math.sqrt(Math.max(0, p.o.mem)) * 0.05) * Math.max(0.7, s);
    const col = p.dead ? C.crit : p.fresh ? C.warn : [225, 238, 255],
      hp = hash('tw' + p.o.pid),
      twk = 0.72 + 0.28 * Math.sin(st.tw * (0.6 + hp) + hp * 40),
      al = Math.min(0.95, 0.3 + p.heat * 0.8 + (p.fresh ? 0.3 : 0)) * p.fade * twk;
    glowDot(x, y, pr, col, al);
  }
  ctx.restore();
  // 雪山（飾り）を手前に重ね、オーロラの明るさに合わせてうっすら照らす（異常の色のときは照らさない）
  if (AU.fg) {
    blit(AU.fg, G, w, FGY, FGH);
    if (FGT) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.35, st.mean * 6) * (1 - mixK);
      blit(FGT, G, w, FGY, FGH);
      ctx.restore();
    }
  }
  // 中央の CPU・凡例・札・通信先
  const legItems = [
    'カーテン＝CPU の多いプロセス上位6（区間の明るさ・光の筋の高さ＝CPU）',
    '揺れ＝PC 全体の CPU',
    '星＝ほかのプロセス（大きさ＝メモリ）',
    '星のまたたき＝処理の切り替え',
    '端の薄紫の点＝通信先',
    '起動＝橙、終了＝赤',
    'オーロラの形・色・明滅・雪山は飾り'
  ];
  const cs = Math.max(0.55, Math.min(1, s * 1.1)),
    cx = w / 2,
    cy = Math.max(h * 0.16, legend(w, legItems, 16, false)[3] + 32 * cs);
  centerReadout(cx, cy, cs);
  const lowAt = st.lowAt,
    fits = startFits(w, now, legItems, [cx - 50 * cs, cy - 40 * cs, cx + 50 * cs, cy + 30 * cs]);
  const where = pid => lowAt.get(pid) || (D.nodes.has(pid) ? starAt(pid) : null);
  const cz = causeSpot(fits, all, where, w, now); // 原因の札の場所を先に取る（名前の札と重ねない）
  const lv = sideLabels(
    fits,
    top.filter(p => p && lowAt.has(p.o.pid)).map(p => ({ p, at: lowAt.get(p.o.pid) })),
    w,
    h,
    cx
  ); // 札は、ある程度見えている区間にだけ
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, h, where, fits, { col: LILAC, lines: false });
  causeDraw(cz, { halo: true }); // 異常の原因のプロセスに輪と札（同じ名前が複数あればメモリの多いもの）
  alarmTint(w, h, cx, h * 0.5);
  legend(w, legItems);
  fieldFooter(w, h, now, cx, h * 0.6, 400 * s, E.list.length, '星のまたたき');
}

/* ---------- 10 北極の上から見た光の輪（自己申告） ---------- */
function oval10(w, h) {
  const c = off(w, h),
    g = c.getContext('2d'),
    r = rng(31),
    cx = w / 2,
    cy = h / 2;
  const bg = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.7);
  bg.addColorStop(0, '#071a2c');
  bg.addColorStop(0.5, '#040c18');
  bg.addColorStop(1, '#01030a');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 900; i++) {
    g.fillStyle = `rgba(220,235,255,${r() * r() * 0.4})`;
    g.fillRect(r() * w, r() * h, 0.8, 0.8);
  }
  return c;
}
function ring10(w, h) {
  // 光の輪（色の輪をたどる淡い光のかたまり）。回して使う
  const S = Math.ceil(Math.min(w, h) * 0.9),
    c = off(S, S),
    g = c.getContext('2d'),
    r = rng(57),
    R = S * 0.37,
    col = [0, 0, 0];
  g.translate(S / 2, S / 2);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 1600; i++) {
    const a = r() * 6.283,
      rad = R * (1 + ((r() + r() + r() - 1.5) / 1.5) * 0.06 + Math.sin(a * 3) * 0.025),
      x = Math.cos(a) * rad,
      y = Math.sin(a) * rad,
      sz = ((2 + r() * 5) * S) / 400;
    hue((a / 6.283) * 0.8 + r() * 0.1, col);
    const gr = g.createRadialGradient(x, y, 0, x, y, sz);
    gr.addColorStop(0, rgba(col, 0.07 + r() * 0.09));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr;
    g.fillRect(x - sz, y - sz, sz * 2, sz * 2);
  }
  return c;
}
/* Opus を囲む輪に、オーロラのカーテンの揺らめきを足す。輪の上から上へ立つ光の筋で、長さと明るさが波のように輪を回る。
   下は緑、上は赤紫（本物のオーロラの高さによる色）。飾りの動き（データではない）。作業中は少し明るく速く */
function curtain10(cx, cy, R, ry, now, busy, oa) {
  const N = 110,
    sp = busy ? 1 : 0.6,
    lw = Math.max(1.5, ((R * 6.283) / N) * 1.1);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineWidth = lw;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 6.283,
      wob = 1 + 0.025 * Math.sin(a * 3 + now * 0.5 * sp) + 0.015 * Math.sin(a * 7 - now * 0.9 * sp),
      x = cx + Math.cos(a) * R * wob,
      y = cy + Math.sin(a) * ry * wob;
    // 揺らめき: 輪をめぐる大きな波＋細かいちらつき（0〜1）
    const f1 = 0.5 + 0.5 * Math.sin(a * 4 - now * 0.7 * sp + 1.7 * Math.sin(a * 2 + now * 0.31)),
      f2 = 0.5 + 0.5 * Math.sin(a * 13 + now * 2.3 * sp + 3 * Math.sin(a * 5 - now * 0.5)),
      f = f1 * (0.65 + 0.35 * f2);
    if (f < 0.08) continue;
    const L = R * (0.06 + 0.22 * f),
      al = (0.1 + 0.32 * f) * (busy ? 1 : 0.75) * oa,
      g = ctx.createLinearGradient(x, y + L * 0.12, x, y - L);
    g.addColorStop(0, 'rgba(120,255,170,0)');
    g.addColorStop(0.12, `rgba(110,255,170,${al})`);
    g.addColorStop(0.55, `rgba(80,230,190,${al * 0.55})`);
    g.addColorStop(0.85, `rgba(200,110,255,${al * 0.35})`);
    g.addColorStop(1, 'rgba(200,110,255,0)');
    ctx.strokeStyle = g;
    ctx.beginPath();
    ctx.moveTo(x, y + L * 0.12);
    ctx.lineTo(x + Math.sin(now * 0.8 + a * 5) * L * 0.08, y - L);
    ctx.stroke(); // 飾り: オーロラの筋
  }
  ctx.restore();
}
function d10(w, h, now) {
  pal();
  const A = agents(),
    cx = w / 2,
    cy = h / 2 + 6,
    R = Math.min(w, h) * 0.33,
    oc = A.sess ? mcol(A.orch) : '#8094a8',
    oa = A.sess ? 1 : 0.45;
  ctx.drawImage(
    sized('au-10', w, h, () => oval10(w, h)),
    0,
    0,
    w,
    h
  );
  const ring = sized('au-ring', w, h, () => ring10(w, h)),
    S = Math.min(w, h) * 0.9;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = (0.55 + 0.35 * (A.orchBusy ? 1 : 0.3)) * oa;
  ctx.translate(cx, cy);
  ctx.rotate(now * (A.orchBusy ? 0.012 : 0.004));
  ctx.scale(1, 0.92);
  ctx.drawImage(ring, -S / 2, -S / 2, S, S);
  ctx.restore();
  curtain10(cx, cy, R, R * 0.92, now, A.orchBusy, oa);
  ctx.save();
  ctx.setLineDash(SD([6, 5]));
  ctx.strokeStyle = rgba(C.base, 0.45 * oa);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(cx, cy, R, R * 0.92, 0, 0, 7);
  ctx.stroke();
  ctx.restore(); // 輪の芯（自己申告なので破線）
  const fits = placer(),
    pos = new Map([[A.orch, [cx, cy]]]);
  // サブエージェント＝輪の上。上から時計回りに等しく並べる。入りきらない分は「ほか n」
  const cap = Math.max(1, Math.min(12, Math.floor((R * 6.283) / 70))),
    shown = A.subs.slice(0, A.subs.length > cap ? cap - 1 : cap),
    more = A.subs.length - shown.length;
  shown.forEach((a, i) => {
    const an = -Math.PI / 2 + (i / Math.max(1, shown.length)) * 6.283;
    pos.set(a.m, [cx + Math.cos(an) * R, cy + Math.sin(an) * R * 0.92, an]);
  });
  // 輪の芯（上で描いた楕円）も線として登録する（名前がこの上に乗らないように）。子の名前のいまの場所は、コネクタの線が避ける
  fits.line(ellPts(cx, cy, R, R * 0.92), 1);
  shown.forEach(a => subAvoid(a, pos.get(a.m)[0], pos.get(a.m)[1], 11, cx, fits, [cx, cy]));
  orchAvoid(A, cx, cy + Math.max(4, R * 0.08) + 16, fits, { c: [cx, cy] });
  connectors(A, w, h, m => pos.get(m), fits, now, mcol);
  shown.forEach(a => {
    if (a.s === 'run') return; // 作業中の子へは下の handoff()（渡す・返すの玉が走る）
    const [x, y] = pos.get(a.m),
      col = a.s === 'fail' ? C.crit : mcol(a.m);
    ctx.save();
    ctx.setLineDash(SD([4, 5]));
    ctx.strokeStyle = rgba(col, 0.14);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.restore();
    fits.line(
      [
        [cx, cy],
        [x, y]
      ],
      1
    ); // 名前がこの線の上に乗らないように
  });
  handoff(A, [cx, cy], a => pos.get(a.m) || null, now, mcol, { list: shown, w: 1.1, fits }); // 作業中は中心から光が流れる
  glowDot(cx, cy, Math.max(4, R * 0.08), oc, oa);
  const od = Math.max(4, R * 0.08);
  fits.blockBox(cx - od, cy - od, cx + od, cy + od);
  shown.forEach(a => {
    const [x, y] = pos.get(a.m);
    fits.blockBox(x - 11, y - 11, x + 11, y + 11);
  });
  // 名前は印のすぐ下（NEON と同じ書式）。線が貫くときは印のまわりの空いている所へ
  orchName(A, cx, cy + od + 16, oc, { fits, w, h, c: [cx, cy] });
  shown.forEach(a => {
    const [x, y] = pos.get(a.m),
      col = a.s === 'fail' ? C.crit : mcol(a.m),
      al = a.s === 'idle' ? 0.45 : 1,
      run = a.s === 'run';
    if (run) glowDot(x, y, 6, '#eafff4', 0.9);
    glowDot(x, y, 2.5, col, al);
    ctx.save();
    ctx.setLineDash(SD([3, 3]));
    ctx.strokeStyle = rgba(col, 0.8 * al);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, 6.283);
    ctx.stroke(); // 点線の輪＝自己申告
    ctx.setLineDash(SD([2, 3])); // 進みも出どころで実線／破線
    ctx.strokeStyle = rgba(col, 0.9 * al);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 10, ...arcSpan(a));
    ctx.stroke();
    ctx.restore(); // 外の弧＝作業の進み
    subName(a, x, y, 11, cx, w, h, fits, mcol(a.m), now, [cx, cy]); // 名前は印のすぐ外側に、文字だけ（光の輪に重ねない）
  });
  if (more > 0) label(tr('ほか {n}', { n: more }), w - 8, h - 8, rgba(C.hi, 0.6), 10, 'right');
}

/* ---------- 11 モデル別の積算トークン：横に伸びるオーロラの帯（自己申告） ---------- */
function d11(w, h, now) {
  pal();
  const { who, tot } = tokens();
  if (!who.length) {
    label('ログなし', 4, 14, rgba(C.hi, 0.5), 10);
    return;
  }
  const gap = Math.max(15, Math.min(36, (h - 4) / who.length)),
    rows = Math.max(1, Math.floor((h - 8) / gap)),
    nShow = who.length > rows ? Math.max(1, rows - 1) : who.length,
    more = who.length - nShow;
  const tmax = Math.max(5, ...Object.values(tot)) * 1.2,
    x0 = 64,
    bw = Math.max(10, w - x0 - 52),
    col = [0, 0, 0];
  if (more) label(tr('ほか {n}', { n: more }), 4, 4 + nShow * gap + 9, rgba(C.hi, 0.6), 10);
  who.slice(0, nShow).forEach((m, i) => {
    const yb = 4 + i * gap + gap * 0.62,
      f = tot[m] / tmax,
      len = bw * f,
      mc = mcol(m),
      hh = Math.max(6, gap * 0.55);
    label(m, 4, yb, mc, 11);
    ctx.save();
    ctx.setLineDash(SD([2, 3]));
    ctx.strokeStyle = rgba(C.base, 0.35);
    ctx.beginPath();
    ctx.moveTo(x0, yb + 1.5);
    ctx.lineTo(x0 + bw, yb + 1.5);
    ctx.stroke();
    ctx.restore(); // 目盛り: 会話記録は実線、自己申告は破線
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let x = 0; x < len; x += 2) {
      const u = x / Math.max(1, len),
        v = 0.6 + 0.4 * nz(x * 0.08 + now * 0.25 + i * 30),
        hgt = hh * v * (0.6 + 0.4 * Math.min(1, u * 4));
      hue(0.05 + i * 0.2 + u * 0.25 + now * 0.004, col);
      const gr = ctx.createLinearGradient(0, yb, 0, yb - hgt);
      gr.addColorStop(0, rgba([235, 255, 245], 0.55 * v));
      gr.addColorStop(0.25, rgba(col, 0.35 * v));
      gr.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = gr;
      ctx.fillRect(x0 + x, yb - hgt, 2, hgt + 1);
    }
    ctx.restore();
    if (f > 0) glowDot(x0 + len, yb, 2.2, '#ffffff', 0.9);
    label(tot[m].toFixed(1) + 'k', w - 4, yb, C.hi, 11, 'right');
  });
}

export default { '07': d07, 10: d10, 11: d11 };
