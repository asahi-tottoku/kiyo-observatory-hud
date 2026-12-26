/* テーマ「丸窓」（JAPAN）：07＝暗い和室の丸窓から、秋の庭の紅葉を眺める（2026-12-02 作者の絵と依頼）。
     絵 design/japan/src.webp（2026-12-13 に作り直し。出どころは design/japan/REGEN_PROMPT.md）を tools/japan_cut.py で分けて、壁（ずっと暗く）と窓の景色だけを使う。
     畳は絵を使わず、目の高さ 0.68m・壁まで 3.8m のカメラから 1 画素ずつ遠近法で描く（2026-12-02 夜 作者「見本で入れて」。見本は design/japan/mock_floor.py）:
       丸窓の枠の外径 1.9m、畳は長い辺 1.9m を横・短い辺 0.95m を奥へ、真ん中で 2 列、4 枚の角が 1 点にそろう格子（作者の図）、
       畳縁は長い辺だけ（幅 2cm ずつ）、短い辺は縁なしの細い継ぎ目、い草の目は奥へ向かう筋。上下左右と手前は暗く。
     畳の木漏れ日 1 つ＝1 プロセス。大きさ＝メモリ、明るさ＝CPU、名前の札＝CPU の多い上位8、
     起動＝橙の光、終了＝赤くなって消え、窓の向こうで紅葉が 1 枚ひらりと落ちる（多いときは間引く）、端の点＝通信先（線は引かない）。
     風の強さ＝処理の切り替え/s のふだんとの比（実測）。風が吹くと窓の葉がわずかに揺れ、木漏れ日の光と影も揺れる。
     部屋・庭の景色は飾り。10 は標準のまま、11＝淡い光の色の帯（紅葉の赤・橙は注意・危険と紛れるので使わない） */
import { loadFor } from '../core/themeload.js';
import { CFG } from '../core/config.js';
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import {
  C,
  rgba,
  rng,
  off,
  sized,
  pal,
  label,
  named,
  kernelRate,
  fieldFooter,
  centerReadout,
  legend,
  causeSpot,
  causeDraw
} from './kit.js';
import { tokenBars } from './space.js';
import { daylight, grade, tintScene, calm, timeButtons, previewKey } from './daylight.js';
import { remoteBox } from './kit.js';
import { moonState } from './moon_astro.js';
import { drawShishi, leaf, dropLeaf, dropRing, pondSpot } from './japan_shishi.js';
import { topPicker, pidSpots, startFits, sideLabels, extraNames, commLines, alarmTint } from './common5.js';

/* 元の絵の座標（tools/japan_cut.py と同じ値）。壁の上では 375px が 1m（枠の外径 712px＝1.9m）。vs＝view.webp の半分の幅（元の絵の px） */
const SRC = { w: 1248, h: 831, cx: 650, cy: 379, r: 320, floor: 744, vs: 326, pm: 375 };
/* カメラと畳（m） */
const EYE = 0.68, // 目の高さ（座った目の高さより少し低め）
  DIST = 3.8, // 壁までの距離
  MW = 0.95, // 畳の短い辺（奥へ）
  ML = 1.9, // 畳の長い辺（横）
  HERI = 0.02; // 畳縁の幅（長い辺だけ）
const SUN = [255, 214, 150], // 木漏れ日の色（にじみ）
  LITC = [255, 188, 112], // 光の当たった畳の色
  BASE = [150, 122, 72], // 畳の地の色
  MAPLE = [
    [226, 48, 30],
    [244, 88, 32],
    [250, 132, 40],
    [210, 36, 44],
    [252, 176, 58]
  ];

/* 畳の上の光だまりの場所（横 X m・壁からの距離 d m）。飾りの配置で、どのプロセスがどこに集まるかは PID で決まる */
const POOL = [
  [-0.6, 0.6],
  [-0.2, 0.4],
  [0.25, 0.7],
  [0.65, 0.5],
  [-0.45, 1.4],
  [0.1, 1.2],
  [0.5, 1.6],
  [-0.1, 2.0]
];
/* 散る葉の色（季節ごと。春＝春もみじの赤と若葉、夏＝青もみじ、冬＝枯れ葉） */
const FALL = {
  spring: [
    [214, 70, 52],
    [232, 110, 64],
    [196, 150, 60],
    [150, 176, 70]
  ],
  summer: [
    [92, 160, 58],
    [120, 182, 64],
    [70, 138, 50],
    [150, 196, 82]
  ],
  autumn: MAPLE,
  winter: [
    [150, 112, 72],
    [128, 96, 64],
    [170, 136, 96]
  ]
};
/* 季節（2026-12-14 作者「春・夏・秋・冬も」）。日付で替える: 3〜5 月＝春（春もみじ）、6〜8 月＝夏（青もみじ）、
   9 月〜12 月 20 日＝秋（紅葉は東京では 12 月半ばまで）、12 月 21 日〜2 月＝冬（雪の庭）。夜の絵は秋だけ（ほかは昼の絵に月明かりの色）。
   07 の下の 春・夏・秋・冬 のボタンで 3 分の見本（もう一度押すと今の季節）。絵が無い季節は秋の絵 */
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
let SPV = null;
const seasonPv = () => (SPV && Date.now() < SPV.until ? SPV.key : null);
export function seasonOf(d) {
  const m = d.getMonth() + 1,
    day = d.getDate();
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m >= 9 && m <= 11) return 'autumn';
  if (m === 12) return day <= 20 ? 'autumn' : 'winter';
  return 'winter';
}
const season = () => seasonPv() || seasonOf(new Date());
const sfx = s => (s === 'autumn' ? '' : '_' + s);
const IMG = {};
let imgFail = false; // 絵を読めなかった（画面に知らせる）
if (typeof Image !== 'undefined')
  for (const n of [
    'room',
    'view',
    'leaves',
    'canopy',
    'view_night',
    'leaves_night',
    'canopy_night',
    ...['_spring', '_summer', '_winter'].flatMap(x => ['view' + x, 'leaves' + x, 'canopy' + x])
  ]) {
    const im = new Image();
    im.onload = () => (IMG[n] = im);
    im.onerror = () => ['room', 'view', 'leaves'].includes(n) && (imgFail = true); // 夜・季節の絵が無ければ秋の昼の絵で描く
    loadFor('japan', im, new URL(`./japan/${n}.webp`, import.meta.url).href);
  }
const ready = () => IMG.room && IMG.view && IMG.leaves; // leaves＝下のもみじ（view.webp のその所は抜いてある）
/* 景色の時刻（2026-12-14 作者「昼の明るさ・鮮やかさは今まで通り。夕暮れは黄金色の光、夜は満月の月明かりが照らす」）。
   昼は昼の絵のまま、日が傾くと金色の光、日の高さ −3°〜−8° で夜の絵（view_night.webp。Gemini の夜の庭）へ移り、夜は月明かりの色を掛ける。
   mul＝掛ける色、tint＝柔らかく重ねる色と濃さ、gl＝右上から差す光の強さ（1＝昼） */
const JW = [255, 255, 255],
  MOONLIT = { mul: [182, 196, 238], tint: [175, 195, 255, 0.24], gl: 0 }, // 満月の明かり（12-14 作者「もう少し明るめ」）
  JP_PM = [
    [-8, MOONLIT],
    [-3, { mul: [240, 190, 135], tint: [255, 160, 50, 0.45], gl: 1.2 }],
    [2, { mul: [255, 228, 165], tint: [255, 185, 60, 0.5], gl: 2.4 }],
    [8, { mul: [255, 240, 195], tint: [255, 200, 90, 0.35], gl: 1.8 }],
    [18, { mul: JW, tint: [255, 210, 140, 0], gl: 1 }]
  ],
  JP_AM = [
    [-8, MOONLIT],
    [-3, { mul: [215, 185, 175], tint: [255, 170, 150, 0.3], gl: 0.5 }],
    [2, { mul: [255, 222, 180], tint: [255, 190, 120, 0.4], gl: 1.3 }],
    [8, { mul: [255, 240, 215], tint: [255, 210, 150, 0.25], gl: 1.2 }],
    [18, { mul: JW, tint: [255, 220, 170, 0], gl: 1 }]
  ];
const LEAF_Y0 = 400; // leaves.webp は view.webp の y 400 から下（tools/japan_cut.py と同じ）

function noise1(seed) {
  const r = rng(seed),
    P = new Float32Array(512);
  for (let i = 0; i < 512; i++) P[i] = r();
  return x => {
    const i = Math.floor(x),
      f = x - i,
      u = f * f * (3 - 2 * f);
    return P[i & 511] * (1 - u) + P[(i + 1) & 511] * u;
  };
}
const nW = noise1(811),
  nV = noise1(812);

/* 窓の中での置き方とカメラ。丸窓（外径）の半径を窓の高さの WIN_R 倍にして（横が狭いときは幅の 0.42 倍まで）、
   丸窓の中心を窓の真ん中に置く（12-12 作者「もっと寄る。丸窓の中心を画面の中央に」）。畳は丸窓の下に見える分だけ。
   画面の y ＝ 地平線 ＋ F·EYE/z、x ＝ 真ん中 ＋ F·X/z（z＝目からの奥行き、F＝壁の上の px/m × 壁までの距離） */
const WIN_R = 0.4; // 12-12 2 回目「窓はもっと大きく」で 0.36 → 0.4
function geom(w, h) {
  const ks = Math.min(WIN_R * h, 0.42 * w) / SRC.r, // 元の絵 → 画面
    k = (ks * SRC.pm) / 295,
    P = 295 * k, // 壁の上の px/m
    YB = h / 2 + (SRC.floor - SRC.cy) * ks, // 壁と畳の境（丸窓の中心が h/2 に来る）
    cx = w / 2;
  const G = { w, h, k, P, YB, ks, cx, YH: YB - P * EYE, F: P * DIST, wy: YB - (SRC.floor - SRC.cy) * ks, wr: SRC.r * ks, rf: 0.95 * P };
  G.proj = (X, d) => {
    const z = DIST - d;
    return [cx + (G.F * X) / z, G.YH + (G.F * EYE) / z, z];
  };
  return G;
}

/* 畳を 1 画素ずつ描く（日の当たらない暗い畳と、光の当たった畳の 2 枚）。縦は 1 画素を 2 つに分けて平均する */
function tatami(G) {
  const w = Math.max(1, Math.round(G.w)),
    y0 = Math.round(G.YB),
    fh = Math.max(1, Math.round(G.h) - y0),
    dk = off(w, fh),
    lt = off(w, fh),
    gd = dk.getContext('2d'),
    gl = lt.getContext('2d'),
    D1 = gd.createImageData(w, fh),
    D2 = gl.createImageData(w, fh),
    A = D1.data,
    B = D2.data,
    SS = 2,
    r = rng(5);
  const tone = (i, j) => {
    const v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
    return 0.9 + 0.18 * (v - Math.floor(v));
  };
  for (let y = 0; y < fh; y++)
    for (let x = 0; x < w; x++) {
      let cr = 0,
        cg = 0,
        cb = 0;
      for (let s = 0; s < SS; s++) {
        const yy = y0 + y + (s + 0.5) / SS,
          z = (G.F * EYE) / Math.max(0.01, yy - G.YH),
          X = ((x + 0.5 - G.cx) * z) / G.F,
          d = DIST - z;
        let c0, c1, c2;
        if (d < 0.03) {
          c0 = 40; // 畳寄せ（壁際の木）
          c1 = 30;
          c2 = 20;
        } else {
          const col = Math.floor(X / ML),
            u = X - col * ML,
            row = Math.floor(d / MW),
            vv = d - row * MW,
            pxh = G.F / z,
            jw = Math.max(0.005, 1.3 / pxh);
          if (vv < HERI || vv > MW - HERI) {
            c0 = 34; // 畳縁（長い辺）
            c1 = 26;
            c2 = 20;
          } else if (u < jw / 2 || u > ML - jw / 2) {
            c0 = 52; // 短い辺の継ぎ目（縁なし）
            c1 = 40;
            c2 = 24;
          } else {
            const stripe = 0.012, // い草の目（奥へ向かう筋、1.2cm ごと）。細かすぎる所は消す
              amp = Math.max(0, Math.min(1, (pxh * stripe - 1.2) / 3)),
              t = tone(col, row) * (1 + 0.28 * amp * Math.cos((2 * Math.PI * u) / stripe)) * (0.94 + 0.12 * r());
            c0 = BASE[0] * t;
            c1 = BASE[1] * t;
            c2 = BASE[2] * t;
          }
        }
        cr += c0 / SS;
        cg += c1 / SS;
        cb += c2 / SS;
      }
      const i = (y * w + x) * 4;
      A[i] = cr * 0.36;
      A[i + 1] = cg * 0.36;
      A[i + 2] = cb * 0.36;
      A[i + 3] = 255;
      B[i] = Math.min(255, ((cr * LITC[0]) / 255) * 1.9);
      B[i + 1] = Math.min(255, ((cg * LITC[1]) / 255) * 1.9);
      B[i + 2] = Math.min(255, ((cb * LITC[2]) / 255) * 1.9);
      B[i + 3] = 255;
    }
  gd.putImageData(D1, 0, 0);
  gl.putImageData(D2, 0, 0);
  return { dk, lt, y0 };
}

/* 下地（壁・窓枠・暗い畳）と、上下左右と手前を暗くする覆い。大きさが変わったときだけ作る */
function scene(w, h) {
  const G = geom(w, h),
    c = off(w, h),
    g = c.getContext('2d'),
    R = IMG.room,
    ks = G.ks,
    ox = G.cx - SRC.cx * ks,
    oy = G.YB - SRC.floor * ks,
    ww = R.width * ks,
    wh = SRC.floor * ks;
  g.fillStyle = '#060504';
  g.fillRect(0, 0, w, h);
  // 壁：元の絵の壁を置き、左右と上は端の色を伸ばす
  if (ox > 0) g.drawImage(R, 0, 0, 3, SRC.floor, 0, oy, ox + 1, wh);
  if (ox + ww < w) g.drawImage(R, R.width - 3, 0, 3, SRC.floor, ox + ww - 1, oy, w - ox - ww + 1, wh);
  if (oy > 0) g.drawImage(R, 0, 0, R.width, 2, 0, 0, w, oy + 1);
  g.drawImage(R, 0, 0, R.width, SRC.floor, ox, oy, ww, wh);
  const T = tatami(G);
  g.drawImage(T.dk, 0, T.y0);
  // 覆い：丸窓のまわりだけ明るく、上下左右と手前は暗く（見本と同じ式。4 分の 1 の大きさで作って引き伸ばす）
  const q = 4,
    vw = Math.ceil(w / q),
    vh = Math.ceil(h / q),
    V = off(vw, vh),
    vg = V.getContext('2d'),
    VD = vg.createImageData(vw, vh),
    wc = G.YB - 0.95 * G.P,
    ax = SRC.w * (400 / SRC.pm) * G.k * 0.46, // 前の絵（1534×1025・400px/m）と同じ広さ
    ay = SRC.h * (400 / SRC.pm) * G.k * 0.62;
  for (let y = 0; y < vh; y++)
    for (let x = 0; x < vw; x++) {
      const dd = Math.hypot((x * q - G.cx) / ax, (y * q - wc) / ay),
        f = Math.pow(Math.max(0, Math.min(1, 1.25 - dd * 0.95)), 1.3),
        i = (y * vw + x) * 4;
      VD.data[i + 3] = 255 * (1 - f);
    }
  vg.putImageData(VD, 0, 0);
  return { G, bg: c, lit: T.lt, y0: T.y0, vig: V };
}

/* ---------- 07 丸窓の紅葉と畳の木漏れ日 ---------- */
const pick = topPicker(8),
  spot = pidSpots(),
  st = { fell: new Set(), leaves: [], lastLeaf: -9, seed: 7, gust: 0, gT: 0, gNext: 12, gDur: 0, gEnv: 0 };
const rnd = () => {
  st.seed = (st.seed * 16807) % 2147483647;
  return st.seed / 2147483647;
};
let MASK = null,
  LIT = null;

function d07(w, h, now, dt) {
  pal();
  const dts = Math.min(0.1, dt);
  if (!ready()) {
    ctx.fillStyle = '#060504';
    ctx.fillRect(0, 0, w, h);
    label(imgFail ? '絵（web/themes/japan/）を読めません' : '…', w / 2, h / 2, rgba(imgFail ? C.warn : C.hi, 0.6), 12, 'center');
    return;
  }
  const SC = sized('jp-07', w, h, () => scene(w, h)),
    G = SC.G,
    kx = w / G.w,
    ky = h / G.h, // 大きさを変えている途中は、前の絵を伸び縮みさせて使う
    wx = G.cx * kx,
    wy = G.wy * ky,
    wr = G.wr * Math.min(kx, ky);
  ctx.drawImage(SC.bg, 0, 0, w, h);

  // 風＝処理の切り替え/s のふだんとの比。ゆっくり寄せ、時々ふっと強まる
  const kr = kernelRate(),
    want = Math.min(2.4, 0.35 + 0.55 * kr);
  st.gust += (want - st.gust) * (1 - Math.exp(-dts / 3));
  // 時折の突風（飾り）：15〜40 秒ごとに 1 回、1.5 秒かけて強まり、2〜4 秒吹いて 3 秒で収まる。そのあいだ枝が大きく揺れる
  st.gT += dts;
  if (st.gT > st.gNext) {
    st.gT = 0;
    st.gNext = 15 + 25 * rnd();
    st.gDur = 2 + 2 * rnd();
  }
  {
    const t = st.gT,
      e = st.gDur ? Math.min(1, t / 1.5, Math.max(0, (st.gDur + 1.5 + 3 - t) / 3)) : 0;
    st.gEnv = e * e * (3 - 2 * e);
  }

  // ---- 窓の向こう（上の葉ほど、風で横に揺れる。帯に分けて少しずつずらす） ----
  const vs = SRC.vs * G.ks * Math.min(kx, ky),
    vx = wx - vs,
    vy = wy - vs,
    L0 = daylight(),
    SE = season(),
    sx = IMG['view' + sfx(SE)] && IMG['leaves' + sfx(SE)] ? sfx(SE) : '', // この季節の絵（無ければ秋）
    nightW = Math.max(0, Math.min(1, (-3 - L0.alt) / 5)), // 夜の濃さ（月明かり・畳の月光）
    nightImg = !sx && IMG.view_night && IMG.leaves_night, // 夜の絵は秋だけ
    vimg = nightImg && nightW > 0.5 ? IMG.view_night : IMG['view' + sx], // 池の映り込み・鹿威しが拾う絵
    vS = (2 * vs) / vimg.width,
    N = 64, // 突風で帯の境がずれて見えないよう細かく
    bandH = (2 * vs) / N;
  // 横のずれ（画面の px）。yv＝view.webp の y。突風のときは風下へしなり、枝ごとに少し遅れて揺り返す
  // 春の若い葉は柔らかいので、大きく、ゆっくり、枝先ほど遅れてしなる（2026-12-14 作者「しんなりと」）
  const soft = season() === 'spring',
    sway = yv =>
      (soft ? wind(now * 0.75 + (yv / 700) * 3.2) * 1.7 : wind(now + (yv / 700) * 1.8) * 1.2) * Math.max(0.5, G.k) +
      st.gEnv * (2 + 1.8 * Math.sin(now * 3.3 - yv * 0.012) + 0.7 * Math.sin(now * 5.1 + yv * 0.02)) * vS;
  // 景色は丸窓の形で切り取る。view.webp は丸く切り抜いてあり、その縁が窓枠の内側にぴったり重なるので、
  // 帯をずらすと丸い縁まで動いて窓ごと揺れて見えた（2026-12-14 作者「風が吹くと丸い窓ごと揺れる」）。
  // 下に動かない景色を 1 枚敷き、揺れる帯がずれた縁のすき間をそれで埋める
  ctx.save();
  ctx.beginPath();
  ctx.arc(wx, wy, wr - 1, 0, 7);
  ctx.clip();
  // 昼の絵と夜の絵（移るあいだだけ両方を重ねる）
  // 景色（幹・奥の木・空）は動かさず、上の葉（canopy）だけを揺らす（2026-12-14 作者「風が吹くと丸窓ごと揺れる」）。
  // canopy が無い古い絵では、景色ごと帯で揺らす
  const DAY = [IMG['view' + sx], IMG['leaves' + sx], IMG['canopy' + sx]],
    NIGHT = [IMG.view_night, IMG.leaves_night, IMG.canopy_night],
    layers = !nightImg
      ? [[...DAY, 1]]
      : nightW >= 1
        ? [[...NIGHT, 1]]
        : nightW > 0
          ? [
              [...DAY, 1],
              [...NIGHT, nightW]
            ]
          : [[...DAY, 1]];
  for (const [V0, , C0, a] of layers) {
    ctx.globalAlpha = a;
    ctx.drawImage(V0, vx, vy, 2 * vs, 2 * vs);
    const V = C0 || V0;
    for (let i = 0; i < N; i++) {
      const t = i / N,
        top = Math.max(0, 1 - t / 0.7), // 上 7 割（枝と葉）だけ揺れる
        dx = sway(t * 700) * top,
        sy = (i * V.height) / N;
      ctx.drawImage(V, 0, sy, V.width, V.height / N + 0.6, vx + dx, vy + i * bandH, 2 * vs, bandH + 0.6);
    }
  }
  ctx.globalAlpha = 1;
  // ---- 庭の鹿威し＝ディスクの読み書き（japan_shishi.js） ----
  drawShishi(vx, vy, vS, now, dts, CFG.particles, vimg);
  // 下のもみじ（leaves.webp）を池の上に重ねる。風で揺れ、葉のすき間から池がちらつく。
  // 半透明の葉を帯で描くので、帯の境は画面の px にそろえて重ねない（重ねると横の筋が出る）
  for (const [, L, , a] of layers) {
    const M = 30,
      hv = L.height / M; // 帯の高さ（view.webp の px。leaves.webp は view.webp と同じ大きさの px）
    ctx.globalAlpha = a;
    for (let i = 0; i < M; i++) {
      const y0 = Math.round(vy + (LEAF_Y0 + i * hv) * vS),
        y1 = Math.round(vy + (LEAF_Y0 + (i + 1) * hv) * vS);
      if (y1 <= y0) continue;
      const dx = sway(LEAF_Y0 + (i + 0.5) * hv) * 0.75;
      ctx.drawImage(L, 0, i * hv, L.width, hv, vx + dx, y0, 2 * vs, y1 - y0);
    }
  }
  ctx.globalAlpha = 1;
  // 景色の時刻（朝・昼・夕方・夜。今の東京の日の高さ。飾り）。窓の向こうだけに掛け、畳の木漏れ日（データ）には掛けない
  const DG = grade(L0.am ? JP_AM : JP_PM, L0.alt);
  tintScene(ctx, wx - wr, wy - wr, 2 * wr, 2 * wr, DG);
  // 夕方は池と絵の真ん中だけ明るく残す（もみじの色はそのまま。12-14 作者、12-15 さらに明るく。飾り）
  {
    const dk = Math.max(0, Math.min(1, (DG.gl - 1) / 1.4)) * calm();
    if (dk > 0.01) {
      const cx = vx + 450 * vS,
        cy = vy + 505 * vS,
        R = 330 * vS,
        g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1),
        a = 0.38 * dk;
      g.addColorStop(0, `rgba(255,236,200,${a.toFixed(3)})`);
      g.addColorStop(0.55, `rgba(255,228,185,${(a * 0.5).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255,220,170,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.translate(cx, cy);
      ctx.scale(R, R * 0.62); // 横長（池の形に合わせる）
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
  }
  // 右上から差す淡い光（飾り）。光と葉の透けは view.webp に描いてある（tools/japan_rocks.py）。ここでは霧のような明るみが、風に合わせてゆっくり息づく
  {
    const lx = vx + 690 * (vs / 350),
      ly = vy - 20 * (vs / 350),
      br = 0.5 + 0.5 * Math.sin(now * 0.21) * Math.sin(now * 0.13 + 1),
      gl = ctx.createRadialGradient(lx, ly, 0, lx, ly, 560 * (vs / 350)),
      al = (0.05 + 0.05 * br + 0.04 * Math.min(1, Math.abs(wind(now)))) * DG.gl * (0.5 + 0.5 * calm()), // 夕方は強く金色に、夜は消える
      gold = Math.max(0, Math.min(1, DG.gl - 1)) * 1.6, // 夕方ほど金色
      c0 = [255, Math.round(232 - 50 * gold), Math.round(190 - 120 * gold)].join(',');
    gl.addColorStop(0, `rgba(${c0},${al.toFixed(3)})`);
    gl.addColorStop(0.5, `rgba(${c0},${(al * 0.4).toFixed(3)})`);
    gl.addColorStop(1, `rgba(${c0},0)`);
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = gl;
    ctx.fillRect(wx - wr, wy - wr, 2 * wr, 2 * wr);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();

  // ---- 終わったプロセス（窓の向こう。間引く）: 秋＝落ちる紅葉、冬＝枝から落ちる雪（たまに）、春・夏＝葉から池に落ちるしずく
  // （春・夏・冬はもみじの葉が落ちない。2026-12-14 作者） ----
  const { all, top, topSet } = pick(now);
  for (const p of all)
    if (p.dead && !st.fell.has(p.o.pid)) {
      st.fell.add(p.o.pid);
      if (!CFG.particles || st.leaves.length >= 5) continue;
      if (SE === 'winter') {
        if (now - st.lastLeaf < 3) continue; // 雪はたまに
        st.lastLeaf = now;
        st.leaves.push({
          kind: 'snow',
          x: (rnd() - 0.5) * 1.4,
          y: -0.75 + rnd() * 0.5,
          t: 0,
          T: 2.6 + rnd(),
          s: 0.02 + rnd() * 0.015,
          ph: rnd() * 6.283
        });
        continue;
      }
      if (SE !== 'autumn') {
        if (now - st.lastLeaf < 1.4) continue;
        const pd = pondSpot(rnd);
        if (!pd) continue;
        st.lastLeaf = now;
        const vS = (2 * vs) / vimg.width;
        st.leaves.push({ kind: 'drop', pond: pd, x: (vx + pd[0] * vS - wx) / wr, y: -0.2 + rnd() * 0.25, t: 0, T: 9 });
        continue;
      }
      if (now - st.lastLeaf > 1.4) {
        st.lastLeaf = now;
        // 半分ほどは庭の水場に落ちて浮かぶ（japan_shishi.js）。落ちる先の真上から落とす
        const pd = rnd() < 0.5 ? pondSpot(rnd) : null, // 見つからなければ null（ふつうに窓の下へ落ちる）
          vS = (2 * vs) / vimg.width;
        st.leaves.push({
          pond: pd,
          aim: !!pd,
          x: pd ? (vx + pd[0] * vS - wx) / wr : (rnd() - 0.5) * 1.3,
          y: -0.55 + rnd() * 0.35,
          t: 0,
          T: 7 + rnd() * 4,
          ph: rnd() * 6.283,
          sp: 0.8 + rnd() * 0.6,
          col: FALL[SE][Math.floor(rnd() * FALL[SE].length)],
          fl: rnd() < 0.5 ? -1 : 1,
          // 絵の中の葉と同じ大きさ（view.webp で測ると幅 15〜25px。この形の幅は約 1.25s なので s＝窓の半径 wr の 0.036〜0.058。2026-12-03 作者）
          s: 0.036 + rnd() * 0.022
        });
      }
    }
  if (st.fell.size > 2000) for (const pid of st.fell) if (!D.nodes.has(pid)) st.fell.delete(pid);
  if (st.leaves.length) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(wx, wy, wr - 1, 0, 7);
    ctx.clip();
    for (const f of st.leaves) {
      f.t += dts;
      if (f.kind) {
        fallOther(f, wx, wy, wr, vx, vy, vs, vimg, now);
        continue;
      }
      const q = f.t / f.T,
        sway = Math.sin(f.t * 1.6 * f.sp + f.ph),
        sk = f.aim ? 0.3 : 1, // 池をねらう葉は揺れを小さく（ねらった水面からそれないように）
        x = wx + (f.x + (sway * 0.07 + wind(now) * 0.03 * q * 4) * sk) * wr,
        y = wy + (f.y + q * 1.75) * wr,
        rot = sway * 0.9 + f.t * 0.4 * f.fl,
        a = Math.min(1, f.t / 0.6) * Math.min(1, (1 - q) * 4) * 0.95;
      // 葉。裏返るように横幅が変わる（影は描かない。2026-12-13 作者）
      const fx = f.fl * (0.35 + 0.65 * Math.abs(Math.cos(f.t * 1.2 * f.sp + f.ph)));
      leaf(x, y, f.s * wr, rot, fx, f.col, a);
      if (f.pond) {
        const vS = (2 * vs) / vimg.width;
        if (y >= vy + f.pond[1] * vS) {
          if (dropLeaf((x - vx) / vS, f.pond[1], f.col, (f.s * wr) / vS, f.fl)) f.t = f.T; // 水面に移す
          f.pond = null;
        }
      }
    }
    ctx.restore();
    st.leaves = st.leaves.filter(f => f.t < f.T);
  }

  // ---- 畳の木漏れ日＝プロセス（床の上の円を、カメラで画面に写す） ----
  const goldK = Math.max(0, Math.min(1, (DG.gl - 1) * 0.8)) * (1 - nightW),
    TONE = {
      c: nightW > goldK ? [150, 180, 255] : [255, 165, 70],
      a: Math.max(nightW * 0.55, goldK * 0.4),
      glow: mixRGB(mixRGB(SUN, [255, 175, 80], goldK), [185, 205, 255], nightW).map(Math.round)
    };
  const fy0 = SC.y0 * ky,
    fH = h - fy0;
  const at = new Map();
  if (fH > 8) {
    const q = 0.4, // 木漏れ日の形は小さく描いてから引き伸ばす（にじみが柔らかくなる・軽い）
      mw = Math.max(8, Math.ceil(SC.lit.width * q)),
      mh = Math.max(4, Math.ceil(SC.lit.height * q)),
      sx0 = SC.lit.width / w, // 画面 → 畳の絵（大きさを変えている途中だけ 1 でない）
      sy0 = SC.lit.height / fH;
    if (!MASK || MASK.width !== mw || MASK.height !== mh) MASK = off(mw, mh);
    if (!LIT || LIT.width !== SC.lit.width || LIT.height !== SC.lit.height) LIT = off(SC.lit.width, SC.lit.height);
    const m = MASK.getContext('2d');
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'source-over';
    m.clearRect(0, 0, mw, mh);
    m.globalCompositeOperation = 'lighter';
    const kW = Math.round(w) + 'x' + Math.round(h),
      home = r => {
        // 葉のすき間から差す光だまり（POOL）のどれかのまわりに集まる（木漏れ日らしいまだらに）
        const P = POOL[Math.floor(r() * POOL.length)],
          gs = () => (r() + r() - 1) * 0.5;
        // 奥行きは画面に見えている畳の中だけ（丸窓が大きいと畳は下の細い帯になるので、手前の点が画面の外へ出ないように）
        const dVis = DIST - (G.F * EYE) / Math.max(4, G.h * 0.97 - G.YH),
          dMax = Math.max(0.05, Math.min(DIST - 1.35, dVis)),
          d = P[1] + gs() * 0.5;
        return [P[0] + gs() * 0.56, Math.max(0.05, Math.min(dMax, d > dMax ? dMax - (r() * dMax) / 3 : d)), r() * 6.283, 0.7 + r() * 0.6];
      };
    const spots = [],
      gLit = m.createRadialGradient(0, 0, 0, 0, 0, 1), // 木漏れ日の形（濃さは globalAlpha で）
      gShade = m.createRadialGradient(0, 0, 0, 0, 0, 1); // 葉の影
    gLit.addColorStop(0, 'rgba(255,255,255,1)');
    gLit.addColorStop(0.45, 'rgba(255,255,255,.7)');
    gLit.addColorStop(1, 'rgba(255,255,255,0)');
    gShade.addColorStop(0, 'rgba(0,0,0,.55)');
    gShade.addColorStop(1, 'rgba(0,0,0,0)');
    for (const p of all) {
      const [X0, d, ph, sp] = spot(p.o.pid, kW, home),
        g = wind(now * sp + ph * 3),
        rad = 0.025 + 0.085 * Math.sqrt(Math.min(2500, Math.max(0, p.o.mem)) / 1500), // 床の上の半径（m）＝メモリ
        X = X0 + g * rad * 0.25,
        [px, py, z] = G.proj(X, d),
        x = px * kx,
        y = py * ky,
        rx = ((G.F * rad) / z) * kx,
        ry = ((G.F * EYE * rad) / (z * z)) * ky, // 床に寝た円は画面でつぶれる
        cpu = p.o.cpu,
        flick = 0.85 + 0.3 * (nV(now * 0.9 * sp + ph * 5) - 0.5) * Math.min(1.5, st.gust),
        a = (0.3 + 0.6 * Math.min(1, cpu / 10)) * flick * p.fade * (p.fresh ? 1.3 : 1);
      spots.push({ p, x, y, rx, ry, a, g, ph });
      if (x > -rx && x < w + rx && y < h) at.set(p.o.pid, [x, y]);
      m.globalAlpha = Math.max(0, Math.min(1, a));
      m.setTransform(rx * q * sx0, 0, 0, ry * q * sy0, x * q * sx0, (y - fy0) * q * sy0);
      m.fillStyle = gLit;
      m.beginPath();
      m.arc(0, 0, 1, 0, 7);
      m.fill();
    }
    // 葉の影：大きな木漏れ日の中を、風で揺れる小さな影がよぎる
    m.globalCompositeOperation = 'destination-out';
    m.globalAlpha = 1;
    for (const s of spots) {
      if (s.rx < 12) continue;
      for (let j = 0; j < 2; j++) {
        const o = s.ph * 7 + j * 2.1,
          sx = s.x + (Math.sin(o) * 0.45 + s.g * 0.35) * s.rx,
          sy = s.y + Math.cos(o * 1.3) * 0.4 * s.ry,
          r = s.rx * (0.22 + 0.12 * j);
        m.setTransform(r * q * sx0, 0, 0, r * (s.ry / s.rx) * q * sy0, sx * q * sx0, (sy - fy0) * q * sy0);
        m.fillStyle = gShade;
        m.beginPath();
        m.arc(0, 0, 1, 0, 7);
        m.fill();
      }
    }
    m.setTransform(1, 0, 0, 1, 0, 0);
    // 光の当たった畳を、木漏れ日の形で抜いて重ねる（薄く柔らかく）
    const lg = LIT.getContext('2d');
    lg.globalCompositeOperation = 'source-over';
    lg.clearRect(0, 0, LIT.width, LIT.height);
    lg.drawImage(SC.lit, 0, 0);
    lg.globalCompositeOperation = 'destination-in';
    lg.drawImage(MASK, 0, 0, mw, mh, 0, 0, mw / q, mh / q);
    // 光の色＝時刻（昼は日の光のまま、夕方は金色、夜は月の光。飾り。木漏れ日の形と濃さ＝プロセスは変えない）
    if (TONE.a > 0.01) {
      lg.globalCompositeOperation = 'source-atop';
      lg.fillStyle = rgba(TONE.c, TONE.a);
      lg.fillRect(0, 0, LIT.width, LIT.height);
    }
    ctx.save();
    ctx.drawImage(LIT, 0, fy0, w, fH);
    moonPool(ctx, G, kx, ky, fy0, w, h, nightW, previewKey() === 'night');
    // 光のにじみ（ほんのり）。起動＝橙・終了＝赤は、色のにじみで見分ける
    ctx.globalCompositeOperation = 'lighter';
    const glows = new Map(); // 色ごとに 1 つ（濃さは globalAlpha で）
    const glowOf = c => {
      if (!glows.has(c)) {
        const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        gr.addColorStop(0, rgba(c, 1));
        gr.addColorStop(1, rgba(c, 0));
        glows.set(c, gr);
      }
      return glows.get(c);
    };
    for (const s of spots) {
      const col = s.p.dead ? C.crit : s.p.fresh ? C.warn : null;
      if (!col && s.a < 0.3) continue;
      const aa = col ? 0.35 * s.p.fade : (s.a - 0.3) * 0.14,
        gr = glowOf(col || TONE.glow);
      ctx.globalAlpha = Math.max(0, Math.min(1, aa));
      ctx.save();
      ctx.translate(s.x, s.y); // setTransform だと、高解像度の画面の倍率まで消えて場所がずれる
      ctx.scale(s.rx * 1.3, s.ry * 1.3);
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, 7);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  // 上下左右と手前を暗く（丸窓の景色だけが浮かぶ）
  ctx.drawImage(SC.vig, 0, 0, w, h);

  // ---- 中央の CPU・凡例・札・通信先 ----
  const legItems = [
    '畳の木漏れ日＝1つ 1プロセス（大きさ＝メモリ）',
    '明るさ＝CPU',
    '名前付き＝CPU の多い上位8',
    '風（葉と光の揺れ）＝処理の切り替え',
    {
      spring: '池に落ちるしずく＝終わったプロセス（間引く）',
      summer: '池に落ちるしずく＝終わったプロセス（間引く）',
      autumn: '落ちる紅葉＝終わったプロセス（間引く）',
      winter: '枝から落ちる雪＝終わったプロセス（たまに）'
    }[season()],
    '鹿威し＝ディスクの読み書き（32MB で倒れる）', // 32＝japan_shishi.js の CAP
    '端の点＝通信先',
    '起動＝橙、終了＝赤',
    '部屋と庭の景色は飾り',
    '庭の明るさと色＝今の時刻（東京の日の高さ。飾り）'
  ];
  const cs = Math.max(0.55, Math.min(1, Math.min(w / 900, h / 840) * 1.1)),
    leftWall = (G.cx - G.rf) * kx,
    useWall = leftWall > 150 * cs,
    legB = legend(w, legItems, 16, false)[3],
    overWin = !useWall && legB + 70 * cs > wy - wr, // 真ん中の上に置くと丸窓に重なる（丸窓が大きいとき）→ 左上の隅へ
    cx = useWall ? leftWall / 2 : overWin ? 64 * cs : w / 2,
    cy = useWall ? wy : overWin ? legB + 40 * cs : Math.max(h * 0.14, legB + 32 * cs);
  centerReadout(cx, cy, cs);
  const fits = startFits(w, now, legItems, [cx - 50 * cs, cy - 40 * cs, cx + 50 * cs, cy + 30 * cs]);
  const cz = causeSpot(fits, all, pid => at.get(pid), w, now);
  const lv = sideLabels(
    fits,
    top.filter(p => p && at.has(p.o.pid)).map(p => ({ p, at: at.get(p.o.pid) })),
    w,
    h,
    w / 2,
    { plate: 'rgba(8,6,4,.6)' }
  );
  const where = pid => at.get(pid) || null;
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, h, where, fits, { col: '#f3e2c0', lines: false });
  causeDraw(cz);

  alarmTint(w, h, wx, wy);
  legend(w, legItems);
  fieldFooter(w, h, now, wx, wy, wr, E.list.length, '風');
}

const d11 = (w, h) => tokenBars(w, h, { spikes: true, col: '#f0d6a8' });
/* 丸窓から差す月の光が畳に落ちる所（2026-12-14 作者「畳まで月光が照らすように計算して描写」）。
   月の高さと方位（moon_astro.js、東京。窓は南向きとみなす）から、丸窓の縁の 48 点を光の向きに床まで延ばして形を求め、カメラで画面に写す。
   月が沈んでいる・窓の後ろ側のときは差さない。濃さは月の満ち具合と夜の深さ。形は 10 秒ごとに作り直して、ぼかした絵を使う */
const mixRGB = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const HC = (SRC.floor - SRC.cy) / SRC.pm, // 丸窓の真ん中の床からの高さ（m）
  WRM = SRC.r / SRC.pm; // 丸窓の半径（m）
let MP = { key: '', c: null, ms: null, t: -1e9 };
/* 風（葉・光・落ちる雪の揺れ）。強さ st.gust は d07 が処理の切り替えから決める */
const wind = t => ((nW(t * 0.23) - 0.5) * 1.4 + (nW(t * 0.61 + 40) - 0.5) * 0.6) * st.gust;
/* 冬の雪の塊と、春・夏のしずく（終わったプロセス。落ちる紅葉の代わり） */
function fallOther(f, wx, wy, wr, vx, vy, vs, vimg, now) {
  if (f.kind === 'snow') {
    // 枝から雪の塊が落ち、途中でほどけて粉になる
    const q = f.t / f.T,
      x = wx + (f.x + wind(now) * 0.02 * q) * wr,
      y = wy + (f.y + q * q * 1.6) * wr,
      a = Math.min(1, f.t / 0.2) * Math.min(1, (1 - q) * 3),
      r = f.s * wr * (1 - 0.5 * q);
    ctx.fillStyle = `rgba(250,252,255,${(0.85 * a * (1 - q)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.6, r), 0, 7);
    ctx.fill();
    for (let i = 0; i < 7; i++) {
      // 雪煙
      const k = (i + 1) / 7,
        px = x + Math.sin(f.ph + i * 2.1) * r * (1 + 3 * q) * k,
        py = y - k * r * (2 + 5 * q);
      ctx.fillStyle = `rgba(245,248,255,${(0.45 * a * (1 - k) * Math.min(1, q * 4)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(0.5, r * 0.35), 0, 7);
      ctx.fill();
    }
    if (q >= 1) f.t = f.T;
    return;
  }
  // しずく: 葉の先から、まっすぐ池へ落ちて輪を作る
  const vS = (2 * vs) / vimg.width,
    ty = vy + f.pond[1] * vS,
    y0 = wy + f.y * wr,
    tt = Math.max(0, f.t - 0.6), // はじめは葉の先にたまる
    y = Math.min(ty, y0 + 0.5 * 2.2 * wr * tt * tt),
    x = wx + f.x * wr,
    r = Math.max(1, 0.009 * wr);
  ctx.fillStyle = `rgba(230,245,255,${(0.75 * Math.min(1, f.t / 0.6)).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * (tt > 0 ? 1.8 : 1), 0, 0, 7);
  ctx.fill();
  if (y >= ty) {
    dropRing(f.pond[0], f.pond[1]);
    f.t = f.T;
  }
}

function moonPool(g, G, kx, ky, fy0, w, h, nightW, demo) {
  if (nightW <= 0.01) return;
  const t = Date.now();
  if (t - MP.t > 10000 || !MP.ms) MP = { ...MP, t, ms: moonState(new Date(), 35.68, 139.69) };
  const ms = demo ? { alt: (35 * Math.PI) / 180, az: 0.25, fraction: 1 } : MP.ms; // 夜のボタンでは、南の空 35° の満月
  if (ms.alt < 0.05 || Math.cos(ms.az) < 0.15) return;
  const ta = Math.tan(ms.alt),
    key = [Math.round(w), Math.round(h), Math.round(ms.alt * 200), Math.round(ms.az * 200)].join();
  if (key !== MP.key) {
    MP.key = key;
    const c = MP.c && MP.c.width === Math.round(w) && MP.c.height === Math.round(h) ? MP.c : off(w, h),
      q = c.getContext('2d');
    q.clearRect(0, 0, c.width, c.height);
    q.filter = `blur(${Math.max(2, G.k * 10).toFixed(1)}px)`;
    q.fillStyle = 'rgb(185,205,255)'; // 月の光の色
    q.beginPath();
    for (let i = 0; i <= 48; i++) {
      const th = (i / 48) * Math.PI * 2,
        yw = HC + WRM * Math.sin(th), // 縁の点の高さ
        run = yw / ta, // 床までの水平の長さ
        d = run * Math.cos(ms.az), // 壁から部屋の奥へ
        X = WRM * Math.cos(th) - run * Math.sin(ms.az), // 横（月が西なら光は東＝左へ）
        [px, py] = G.proj(X, Math.min(DIST - 0.3, d));
      i ? q.lineTo(px * kx, py * ky) : q.moveTo(px * kx, py * ky);
    }
    q.closePath();
    q.fill();
    q.filter = 'none';
    q.globalCompositeOperation = 'destination-in'; // 畳の上だけ
    q.fillRect(0, fy0, w, h - fy0);
    q.globalCompositeOperation = 'source-over';
    MP.c = c;
  }
  g.save();
  g.globalCompositeOperation = 'screen';
  g.globalAlpha = Math.min(1, nightW * (0.25 + 0.3 * (ms.fraction ?? 1)));
  g.filter = 'none';
  g.drawImage(MP.c, 0, 0, w, h);
  g.restore();
}

/* 07 の下のボタン: 昼・夕方・夜を見本で見る（daylight.js） */
export const [actDay, actDusk, actNight] = timeButtons(remoteBox, 'japan');
/* 文は書き下す（i18n の試験が英語の表を引けるように） */
const SNAME = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' },
  SPVL = { spring: '● 春（見本）', summer: '● 夏（見本）', autumn: '● 秋（見本）', winter: '● 冬（見本）' },
  STITLE = {
    spring: '春もみじの庭を見本で見る（もう一度押すと今の季節に戻る。3 分で自動で戻る）',
    summer: '青もみじの庭を見本で見る（もう一度押すと今の季節に戻る。3 分で自動で戻る）',
    autumn: '紅葉の庭を見本で見る（もう一度押すと今の季節に戻る。3 分で自動で戻る）',
    winter: '雪の庭を見本で見る（もう一度押すと今の季節に戻る。3 分で自動で戻る）'
  };
export const [actSpring, actSummer, actAutumn, actWinter] = SEASONS.map((key, i) => ({
  label: () => (seasonPv() === key ? SPVL[key] : SNAME[key]),
  title: STITLE[key],
  cls: 'cool',
  busy: () => false,
  at: remoteBox,
  gap: i === 0, // 昼・夕方・夜 と少し離す
  run: () => {
    SPV = seasonPv() === key ? null : { key, until: Date.now() + 180000 };
  }
}));

export default { '07': d07, 11: d11 };
