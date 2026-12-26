/* テーマ「SPECTRUM」：07＝1つの景色を、いろいろな波長で見た姿（2026-12-18 作者「紫外線から可視光、近赤外線、短波長赤外線、
   熱赤外線、マイクロ波 L バンド。各波長を少しずつゆっくりと色が変化していく。画像の下には各波長の長さの波がゆっくりと動いている」）。
     景色（飾り）：可視光の写真から、6 つの波長で見た姿を tools/spectrum_cut.py が計算でまねて作る（web/themes/spectrum/*.webp。
       本物の観測ではない）。2026-12-25 案A：その波長でだけ見える物を隠す。紫外線＝花の的の模様とチョウの羽、近赤外線＝迷彩のテント、
       短波長赤外線＝もやの向こうの小舟、熱赤外線＝親鹿・伏せた子鹿・フクロウ・リス、L バンド＝幹と枝の骨組みと地面の下の石組み。
       小舟・もや・歩く鹿（作者の Gemini の絵）・フクロウ・リス（FROST の絵）・チョウ（FLOWER の絵）は動くので、ここで波長ごとの姿を重ねる（LOOK）。
       1 つの波長を 16 秒見せ、14 秒かけて光る境目が画面を横切り、その後ろが次の波長に変わる（長い波長へは左から、短い波長へは右から）。
     下の帯：今の波長の波。波の長さは紫外線（短い）→ L バンド（長い）の順に、1 段ごとに同じ倍率で伸ばす
       （本物の波長は 100 万倍ちがうので、比はそのままでなく縮めてある。2026-12-18 本物の対数では光の 5 つが左に詰まって見分けられなかった）。波の高さ＝PC 全体の CPU（実測）、
       波の流れる速さ＝処理の切り替え/s のふだんとの比（実測）。下に 6 つの波長の目盛り（今の所が明るい）。
     光の点（実測）：1 つ 1 プロセス（大きさ＝メモリ、明るさ＝CPU）。CPU の多い上位8は名前の札。起動＝橙、終了＝赤。端の点＝通信先。
     10 は標準のまま、11＝淡い紫の帯。 */
import { loadFor } from '../core/themeload.js';
import { t as tr } from '../core/i18n.js';
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import { hex2 } from '../core/util.js';
import {
  C,
  rgba,
  pal,
  label,
  textBox,
  named,
  kernelRate,
  fieldFooter,
  centerReadout,
  legend,
  off,
  causeSpot,
  causeDraw,
  glowDot
} from './kit.js';
import { tokenBars } from './space.js';
import { topPicker, pidSpots, startFits, sideLabels, extraNames, commLines, alarmTint } from './common5.js';

const SW = 1672,
  SH = 941, // 景色の大きさ（px）
  HOLD = 16, // 1 つの波長を見せる秒数
  SWEEP = 14; // 境目が画面を横切る秒数
/* 波長（lam＝波の長さの代表の値 m）。tag＝札の色（見本の 6 枚組の印の色） */
export const BANDS = [
  { k: 'uv', name: '紫外線（UV）', range: '100–400 nm', note: '黄色い花に、虫を呼ぶ的の模様が出る', lam: 250e-9, tag: '#8f7bff' },
  {
    k: 'vis',
    name: '可視光（VIS）',
    range: '400–700 nm',
    note: 'ふだん目で見ている姿。隠れている物は見えない',
    lam: 550e-9,
    tag: '#3fd6a0'
  },
  {
    k: 'nir',
    name: '近赤外線（NIR）',
    range: '0.7–1.3 µm',
    note: '葉は近赤外線をよく返すので赤い。迷彩のテントが浮く',
    lam: 1e-6,
    tag: '#ff3d7f'
  },
  {
    k: 'swir',
    name: '短波長赤外線（SWIR）',
    range: '1.3–2.5 µm',
    note: '葉は緑、雪は水色、水は黒。もやの向こうに小舟',
    lam: 1.9e-6,
    tag: '#b9e07a'
  },
  {
    k: 'tir',
    name: '熱赤外線（TIR）',
    range: '8–14 µm',
    note: '体温のある物が明るい。草に伏せた子鹿と、歩く親鹿',
    lam: 11e-6,
    tag: '#e040e0'
  },
  {
    k: 'sar',
    name: 'マイクロ波（L バンド SAR）',
    range: '15–30 cm',
    note: '葉を抜けて枝だけに。草の下の石組みが出る',
    lam: 0.23,
    tag: '#c8c8c8'
  }
];
for (const b of BANDS) b.rgb = hex2(b.tag);

const IMG = {};
if (typeof Image !== 'undefined')
  for (const k of [...BANDS.map(b => b.k), 'deer', 'boat', 'mist', 'owl', 'owlfly', 'squirrel', 'white', 'swallow']) {
    const im = new Image();
    im.onload = () => (IMG[k] = im);
    loadFor('spectrum', im, new URL('./spectrum/' + k + '.webp', import.meta.url).href);
  }

/* 動く物の、波長ごとの姿。row＝動物の絵の段（tools/spectrum_cut.py の BANDS5 の順）、boat＝boat.webp の段、mist＝もやの濃さと色。
   row が無い（L バンド）と動物は見えない。チョウは体が小さく周りと同じ温度なので、熱赤外線では見えない */
const LOOK = {
  uv: { row: 0, boat: 0, mist: [1, '#e2deec'], fly: true },
  vis: { row: 1, boat: 1, mist: [1, '#fff3e2'], fly: true },
  nir: { row: 2, boat: 2, mist: [0.5, '#c9d4e2'], fly: true },
  swir: { row: 3, boat: 3, mist: null, fly: true },
  tir: { row: 4, boat: 4, mist: null, fly: false },
  sar: { row: -1, boat: -1, mist: null, fly: false }
};

/* 今の波長：a＝今の波長の番号、b＝次、f＝境目の進み具合（0〜1。なめらか）。紫外線 → L バンド → 紫外線 と行き来する */
export function bandAt(now) {
  const n = BANDS.length,
    seq = [...Array(n).keys(), ...Array.from({ length: n - 2 }, (_, i) => n - 2 - i)], // 0..5, 4..1
    T = HOLD + SWEEP,
    q = ((now % (T * seq.length)) + T * seq.length) % (T * seq.length),
    i = Math.floor(q / T),
    f0 = Math.max(0, (q - i * T - HOLD) / SWEEP);
  return { a: seq[i], b: seq[(i + 1) % seq.length], f: f0 + (f0 * f0 * (3 - 2 * f0) - f0) * 0.6 };
}

/* 姿 A から B への入れ替えを重ねるときの濃さ [A, B]。先に B を出してから A を消し、途中で透けないようにする */
const swap = f => [Math.min(1, (1 - f) / 0.55), Math.min(1, f / 0.55)];

/* 親鹿の今：木の根元の草地を右へ歩く → 立ち止まる → 座る → 休む → 立ち上がる → 向きを変えて左へ、と繰り返す。
   コマ（tools/spectrum_animals_cut.py）は 歩き 16・歩き始め 8・止まる 8・立ち上がる 25・座る 25・
   頭を上げる 8（止まった姿 → 立ち姿。逆に流すと歩き出す前）。1 歩みで進む長さをコマの足の運びに
   合わせて、足が滑らないようにする。テント（x 374〜530）と根元のフクロウには重ならない所だけを歩く（2026-12-25 作者） */
export const DEER = { x0: 612, y: 704, k: 0.68, w: 200, h: 194, ax: 110, ay: 190, cols: 30, cyc: 1.5, n: 6, stride: 51.56 };
DEER.x1 = DEER.x0 + (DEER.n + 0.5) * DEER.stride * DEER.k;
const DEER_T = [
  ['lower', 0.6],
  ['start', DEER.cyc / 2],
  ['walk', DEER.cyc * DEER.n],
  ['stop', DEER.cyc / 2],
  ['lift', 0.6],
  ['stand', 3.5],
  ['sit', 2.7],
  ['lie', 13],
  ['rise', 2.5],
  ['stand', 2.5],
  ['turn', 0.7]
];
const DEER_HALF = DEER_T.reduce((a, q) => a + q[1], 0);
/* fr＝コマ（小数。となりのコマと混ぜる）、face＝横の縮み（1＝右向き、-1＝左向き） */
export function deerAt(now) {
  const q = mod(now, 2 * DEER_HALF),
    back = q >= DEER_HALF;
  let u = back ? q - DEER_HALF : q,
    i = 0;
  while (i < DEER_T.length - 1 && u >= DEER_T[i][1]) u -= DEER_T[i++][1];
  const [act, T] = DEER_T[i],
    v = Math.min(1, u / T),
    ramp = v * v * v - (v * v * v * v) / 2; // 歩きの強さ（なめらかな 0→1）を足し合わせた、進んだ割合（最後で 1/2）
  let go = DEER.n + 0.5, // 進んだ歩みの数
    fr = 56,
    face = 1;
  if (act === 'lower') [go, fr] = [0, 90 - v * 8];
  else if (act === 'lift') fr = 82 + v * 8;
  else if (act === 'start') [go, fr] = [ramp / 2, 16 + v * 8];
  else if (act === 'walk') [go, fr] = [0.25 + v * DEER.n, ((v * DEER.n + 0.5) % 1) * 16];
  else if (act === 'stop') [go, fr] = [0.25 + DEER.n + (v - (v * v * v - (v * v * v * v) / 2)) / 2, 24 + v * 8];
  else if (act === 'sit') fr = 57 + v * 24;
  else if (act === 'lie') fr = 81;
  else if (act === 'rise') fr = 32 + v * 24;
  else if (act === 'turn') face = Math.cos(Math.PI * ease(v));
  // 横から見た絵しか無いので、細くなりきる前に、反対向きの姿と重ねて入れ替える（紙のように見せない）
  const M = 0.5,
    flip = act === 'turn' ? Math.max(0, Math.min(1, (M - face) / (2 * M))) : 0;
  face = Math.max(M, Math.abs(face)); // 向きは flip で表す
  if (fr >= 90) fr = 56;
  const d = go * DEER.stride * DEER.k;
  return {
    x: back ? DEER.x1 - d : DEER.x0 + d,
    back,
    act,
    walking: act === 'start' || act === 'walk' || act === 'stop',
    fr,
    face: back ? -face : face,
    flip // 0＝face の向き、1＝反対向き。間は 2 つを重ねる
  };
}
function drawDeer(now, k, row) {
  if (!IMG.deer) return;
  const d = deerAt(now),
    { w, h, ax, ay, cols, k: k2 } = DEER,
    rows = 3;
  ctx.save();
  if (k === 'tir' && d.walking)
    // 踏んだ草に、少しだけ温もりが残る
    for (let i = 1; i <= 7; i++) {
      const fx = Math.round(d.x / 8) * 8 + (d.back ? 1 : -1) * (i * 8);
      if (fx < DEER.x0 - 10 || fx > DEER.x1 + 10) continue;
      ctx.fillStyle = `rgba(216,56,96,${0.5 * (1 - i / 8)})`;
      ctx.beginPath();
      ctx.ellipse(fx, DEER.y + (i % 2 ? 1.5 : -0.5), 4, 1.8, 0, 0, 7);
      ctx.fill();
    }
  ctx.translate(d.x, DEER.y);
  if (k !== 'tir') {
    // 草に落ちる影
    ctx.fillStyle = 'rgba(4,8,6,.2)';
    for (const r of [1, 0.75]) {
      ctx.beginPath();
      ctx.ellipse(-4 * d.face, -1, (18 + 32 * Math.abs(d.face)) * r, 5.5 * r, 0, 0, 7);
      ctx.fill();
    }
  }
  const f0 = Math.floor(d.fr),
    f = d.fr - f0,
    put = i => ctx.drawImage(IMG.deer, (i % cols) * w, (row * rows + Math.floor(i / cols)) * h, w, h, -ax, -ay, w, h),
    next = f0 === 15 ? 0 : f0 === 23 ? 8 : f0 === 31 ? 82 : f0 === 89 ? 56 : f0 + 1; // となりの組の同じ姿へつなぐ
  const al = ctx.globalAlpha,
    ky = k2 * (d.act === 'lie' ? 1 + 0.007 * Math.sin(now * 1.7) : 1); // 休む間は、息をする
  swap(d.flip).forEach((a, i) => {
    if (a <= 0) return;
    ctx.save();
    ctx.scale((i ? -1 : 1) * d.face * k2, ky);
    ctx.globalAlpha = al * a;
    put(f0);
    if (f > 0.02) {
      ctx.globalAlpha = al * a * f;
      put(next);
    }
    ctx.restore();
  });
  ctx.restore();
}

/* もや：湖の上だけに、2 枚の絵を違う速さで流す（左は岸の根元で消す） */
const MIST = { x: 900, y: 566, w: 772, h: 142 };
let mistC = null;
function drawMist(now, [al, col]) {
  const im = IMG.mist;
  if (!im) return;
  const { w, h } = MIST;
  mistC = mistC || off(w, h);
  const g = mistC.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, w, h);
  for (const [v, tw, a, dy] of [
    [5, 1024, 0.95, 0],
    [-3, 1500, 0.7, 10]
  ]) {
    g.globalAlpha = a;
    const o = (((now * v) % tw) + tw) % tw;
    for (let x = o - tw; x < w; x += tw) g.drawImage(im, x, dy, tw, h);
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = col;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-in';
  const gr = g.createLinearGradient(0, 0, 130, 0);
  gr.addColorStop(0, 'rgba(0,0,0,0)');
  gr.addColorStop(1, '#000');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  ctx.globalAlpha *= al;
  ctx.drawImage(mistC, MIST.x, MIST.y);
}

const ease = u => u * u * (3 - 2 * u),
  mod = (a, n) => ((a % n) + n) % n;
/* どの動物も「今の時刻」だけから場所と姿を決める（境目の両側で同じ動きを、別の波長の色で描くため） */

/* チョウ（FLOWER の絵）：花から花へひらひら飛び、とまって蜜を吸う。0・1＝モンシロチョウ（紫外線ではメスが明るく、オスが暗い）、2＝アゲハ */
const BLOOM = [
  [540, 832],
  [686, 846],
  [766, 865],
  [844, 832],
  [930, 815],
  [1008, 820],
  [1045, 873],
  [1110, 818],
  [1181, 873],
  [875, 880]
];
const FLYT = 11, // 1 つの花から次の花まで（秒）
  FLYS = 0.62; // そのうち飛んでいる割合
export function flyAt(now, i) {
  const t = now / FLYT + i * 0.37,
    n = Math.floor(t),
    v = (t - n) / FLYS,
    N = BLOOM.length,
    at = m => BLOOM[mod(m * 3 + [0, 4, 7][i], N)], // 3 つずつ進むので、同じときに同じ花には来ない
    [ax, ay] = at(n),
    [bx, by] = at(n + 1),
    dir = bx >= ax ? 1 : -1;
  if (v >= 1) {
    const u = (t - n - FLYS) * FLYT,
      left = (1 - FLYS) * FLYT - u,
      turn = at(n + 2)[0] >= bx === dir > 0 ? 0 : Math.max(0, 1 - left / 0.4), // 飛び立つ前に、次の花のほうへ向き直る
      d = dir * Math.cos(Math.PI * turn);
    return { x: bx, y: by, dir: Math.abs(d) < 0.3 ? (d < 0 ? -0.3 : 0.3) : d, sit: true, u, air: 0 };
  }
  const e = ease(v),
    up = Math.sin(Math.PI * v);
  return {
    x: ax + (bx - ax) * e + up * 26 * Math.sin(now * 1.7 + i * 2),
    y: ay + (by - ay) * e - up * (58 + 14 * Math.sin(now * 2.3 + i) + 5 * Math.sin(now * 7 + i)),
    dir,
    sit: false,
    u: v * FLYS * FLYT,
    air: ease(Math.min(1, (Math.min(v, 1 - v) * FLYS * FLYT) / 0.35)) // 0＝花にとまった姿、1＝飛ぶ姿
  };
}
/* モンシロチョウの写真の座標（flower.js の BF と同じ）と、アゲハのコマごとの胸の場所（flower.js の SW と同じ） */
const WH = { crop: [84, 14, 308], axis: [132, 214, 262, 286], foot: [128, 290], c: [197, 250], k: 0.125 };
const SW_C = [90, 90, 90, 82, 90, 76, 85, 67, 90, 63, 89, 70, 80, 57, 81, 56, 84, 61, 87, 67, 88, 76, 82, 82],
  SW_FLAP = [2, 5, 6, 4, 3, 7, 4, 8, 5];
function drawFly(now, i, row) {
  const p = flyAt(now, i),
    slow = 0.5 - 0.5 * Math.cos(p.u * 1.5); // とまっているときの、ゆっくりした開け閉め
  ctx.save();
  if (i === 2 && IMG.swallow) {
    const fr = p.sit ? [0, 11, 10, 1][Math.round(slow * 3)] : SW_FLAP[Math.floor(mod(now * 3.2, 1) * SW_FLAP.length)],
      k = 0.5;
    ctx.translate(p.x, p.y - 17 * k * (1 - p.air));
    ctx.scale(p.dir * k, k);
    ctx.drawImage(IMG.swallow, fr * 96, row * 96, 96, 96, -SW_C[fr * 2], -SW_C[fr * 2 + 1], 128, 128);
  } else if (i < 2 && IMG.white) {
    const [c0, c1, cw] = WH.crop,
      [ax, ay, bx, by] = WH.axis,
      an = Math.atan2(by - ay, bx - ax),
      wy = p.sit ? 1 - 0.5 * slow : 1 + p.air * (0.78 * Math.cos(now * 6.283 * 6.5 + i) - 0.78),
      [px, py] = WH.foot.map((q, j) => q + (WH.c[j] - q) * p.air); // とまる足もとと、飛ぶ体の真ん中の間をなめらかに
    ctx.translate(p.x, p.y);
    ctx.scale(-p.dir * WH.k, WH.k); // 写真のチョウは左向き
    ctx.translate(-px, -py);
    ctx.drawImage(IMG.white, 308, row * 154, 154, 154, c0, c1, cw, cw);
    // 羽は体の軸に向かって縮めて、羽ばたかせる
    ctx.translate(ax, ay);
    ctx.rotate(an);
    ctx.scale(1, Math.abs(wy) < 0.06 ? 0.06 : wy);
    ctx.rotate(-an);
    ctx.translate(-ax, -ay);
    ctx.drawImage(IMG.white, i * 154, row * 154, 154, 154, c0, c1, cw, cw);
  }
  ctx.restore();
}

/* フクロウ（FROST の絵）：右の大枝と左の枝の間を、幹の前をゆるく下がって横切り、行き来する。地面には降りない
   （2026-12-26 作者）。とまる間は首を回し、飛び立つ前には行く先を見る。飛ぶ間は、左右の羽を一緒に上げ下げして
   羽ばたく（owlfly.webp の 12 コマ。0＝上がりきり）。y は体の真ん中 */
export const OWL = { a: [1006, 316], b: [430, 312], sit: 17, fly: 4.4, dip: 150, beats: 10, k: 0.54, w: 232, h: 210, ax: 118, ay: 120 };
const OWLF = { w: 304, h: 226, ax: 148, ay: 122 },
  OWL_SIT = [2, 1, 0, 1, 2, 1, 0], // 右を見る → 正面 → 左を見る …（右の枝。左の枝では逆）
  OWL_UP = 0.09, // 飛ぶ間のうち、飛び立つ姿・足を出してとまる姿の割合
  OWL_MIX = [0.24, 0.09]; // 姿の入れ替えを重ねる秒数。飛ぶ姿どうしは、羽が二重に見えないよう短く
function owlPose(q) {
  const { a, b, sit, fly, dip, beats, k } = OWL,
    T = sit + fly,
    out = q < T, // 右の枝から左の枝へ
    u = out ? q : q - T,
    [p0, p1] = out ? [a, b] : [b, a];
  if (u < sit) {
    const i = Math.min(OWL_SIT.length - 1, Math.floor((u / sit) * OWL_SIT.length)),
      fr = OWL_SIT[i];
    return { x: p0[0], y: p0[1] - 30 * k, fr: out ? fr : 2 - fr, dir: 1, fly: false, flap: -1, since: u - (i * sit) / OWL_SIT.length };
  }
  const v = (u - sit) / fly,
    e = ease(v),
    c = (v - OWL_UP) / (1 - 2 * OWL_UP); // 羽ばたく間。前は飛び立つ姿、後ろは羽を立てて足を出す姿（どちらも羽は上）
  return {
    x: p0[0] + (p1[0] - p0[0]) * e,
    y: p0[1] - 30 * k + (p1[1] - p0[1]) * e + dip * Math.sin(Math.PI * e),
    fr: c < 0 ? 3 : 6,
    flap: c >= 0 && c < 1 ? Math.floor(c * beats * 12) % 12 : -1,
    dir: out ? -1 : 1, // 絵は右向き
    fly: true,
    since: (c < 0 ? v : c < 1 ? v - OWL_UP : v - 1 + OWL_UP) * fly
  };
}
/* 今の姿。姿が変わってすぐの間は、was＝前の姿、mix＝入れ替わりの進み（0〜1）も付く */
export function owlAt(now) {
  const q = mod(now, 2 * (OWL.sit + OWL.fly)),
    o = owlPose(q);
  o.mix = 1;
  if (o.since >= OWL_MIX[0]) return o;
  const was = owlPose(mod(q - o.since - 1e-4, 2 * (OWL.sit + OWL.fly)));
  o.mix = Math.min(1, o.since / OWL_MIX[was.fly && o.fly ? 1 : 0]);
  if (o.mix < 1) o.was = was;
  return o;
}
function drawOwl(now, row) {
  const o = owlAt(now),
    al = ctx.globalAlpha,
    put = (p, a) => {
      const im = p.flap >= 0 ? IMG.owlfly : IMG.owl,
        { w, h, ax, ay } = p.flap >= 0 ? OWLF : OWL;
      if (!im || a <= 0) return;
      ctx.save();
      ctx.globalAlpha = al * a;
      ctx.translate(o.x, o.y);
      ctx.scale(p.dir * OWL.k, OWL.k);
      ctx.drawImage(im, (p.flap >= 0 ? p.flap : p.fr) * w, row * h, w, h, -ax, -ay, w, h);
      ctx.restore();
    },
    [a0, a1] = swap(o.mix);
  if (o.was) put(o.was, a0);
  put(o, a1);
}

/* リス（FROST の絵）の大小 2 匹：幹と枝を、行き先を気ままに選んで歩き回る。道は開くたびに変わる */
const WAYS = [
  // 幹（真ん中のまた C まで）と、左の大枝
  'A 741,536 B 745,455 C 745,405 D 693,345 E 668,282 F 636,214 G 586,170 H 518,150 I 468,114 J 427,84 K 368,75',
  // 左の下の枝とその分かれ、細い枝（下の枝の先は、フクロウがとまるので行かない）
  'E 668,282 L 591,266 M 545,266 N 495,284',
  'L 591,266 Q 559,236 R 514,214 S 455,211 T 414,227',
  'D 693,345 U 673,392 V 609,409 W 560,434',
  // 真ん中の幹と、右の大枝
  'C 745,405 X 768,336 Y 764,273 Z 768,205',
  'C 745,405 a 809,368 b 850,309 c 873,255 d 905,190 e 934,129 f 968,106 g 1030,100 h 1097,94 i 1142,94 j 1180,115 k 1230,119 l 1276,106 m 1309,62 n 1351,40 o 1405,35',
  'b 850,309 p 897,329 q 922,332',
  'f 968,106 r 997,67 s 1032,30'
];
export const BRANCH = {}; // 名前 → { x, y, to: [となりの名前] }
for (const w of WAYS) {
  const q = w.split(' ');
  for (let i = 0; i < q.length; i += 2) {
    const [x, y] = q[i + 1].split(',').map(Number),
      n = (BRANCH[q[i]] ||= { x, y, to: [] });
    if (i) {
      n.to.push(q[i - 2]);
      BRANCH[q[i - 2]].to.push(q[i]);
    }
  }
}
const SQ = [
    { home: 'g', H: 58, v: 62 }, // H＝鼻先から尾の先まで（景色の px）、v＝ふだんの速さ（px/秒）
    { home: 'H', H: 36, v: 50 }
  ],
  SQ_T = 900, // この秒数で道をひと回り（始めの所へ帰って、また同じ道）
  NEAR = 46; // 2 匹がこれより近づかない道を選ぶ
const angDiff = (a, b) => mod(b - a + Math.PI, 2 * Math.PI) - Math.PI;
function onRoute(R, now) {
  const t = mod(now, SQ_T);
  let a = 0,
    b = R.length - 1;
  while (a < b) {
    const m = (a + b + 1) >> 1;
    R[m].t <= t ? (a = m) : (b = m - 1);
  }
  const s = R[a],
    u = Math.min(1, (t - s.t) / s.T),
    r = Math.min(1, (t - s.t) / s.Tr);
  return { x: s.x0 + (s.x1 - s.x0) * u, y: s.y0 + (s.y1 - s.y0) * u, h: s.h0 + s.dh * ease(r), walk: s.walk, d: s.d + s.len * u };
}
/* 1 匹の道を決める。rnd＝0〜1 の乱数、other＝先に決めたもう 1 匹の道 */
export function squirrelRoute(rnd, me, other) {
  const R = [];
  let at = me.home,
    prev = '',
    t = 0,
    d = 0,
    h = 0;
  const add = (T, x1, y1, h1, walk, len = 0) => {
      const { x, y } = BRANCH[at],
        dh = angDiff(h, h1);
      R.push({ t, T, Tr: Math.min(T, 0.16 + 0.16 * Math.abs(dh)), x0: x, y0: y, x1, y1, h0: h, dh, walk, d, len });
      t += T;
      d += len;
      h += dh;
    },
    gap = (x0, y0, x1, y1, t0, T) => {
      let m = 1e9;
      for (let i = 0; i <= 10; i++) {
        const o = onRoute(other, Math.min(SQ_T - 0.01, t0 + (T * i) / 10));
        m = Math.min(m, Math.hypot(x0 + ((x1 - x0) * i) / 10 - o.x, y0 + ((y1 - y0) * i) / 10 - o.y));
      }
      return m;
    },
    // 帰り道：どの所からは次にどこへ行けば home に近いか
    homeward = {};
  for (const q = [me.home]; q.length;) {
    const n = q.shift();
    for (const m of BRANCH[n].to)
      if (m !== me.home && !homeward[m]) {
        homeward[m] = n;
        q.push(m);
      }
  }
  while (t < SQ_T) {
    const P = BRANCH[at],
      left = SQ_T - t,
      goHome = left < 75;
    if (goHome && at === me.home) {
      add(left, P.x, P.y, R[0] ? R[0].h0 : h, false);
      break;
    }
    // 行き先：来た道は、行き止まりか、たまにだけ戻る
    let opts = goHome ? [homeward[at]] : P.to.filter(n => n !== prev || P.to.length === 1 || rnd() < 0.12);
    if (!opts.length) opts = P.to;
    opts = opts.map(n => [rnd(), n]).sort((a, b) => a[0] - b[0]);
    const v = me.v * (0.7 + 0.8 * rnd()),
      cand = opts.map(([, n]) => {
        const N = BRANCH[n],
          len = Math.hypot(N.x - P.x, N.y - P.y);
        return { n, N, len, T: len / v, g: other ? gap(P.x, P.y, N.x, N.y, t, len / v + 0.6) : 1e9 };
      });
    const stay = other ? gap(P.x, P.y, P.x, P.y, t, 1) : 1e9;
    let pick = cand.find(c => c.g > NEAR);
    if (!pick && stay > NEAR && !(goHome && left < 30)) {
      add(0.8, P.x, P.y, h, false); // 相手が通り過ぎるのを待つ
      prev = '';
      continue;
    }
    pick ||= (goHome ? cand : P.to.map(n => ({ n, N: BRANCH[n] })).map(c => ({ ...c, len: Math.hypot(c.N.x - P.x, c.N.y - P.y) })))
      .map(c => ({
        ...c,
        T: c.len / v,
        g: other ? gap(P.x, P.y, c.N.x, c.N.y, t, c.len / v) : 1e9
      }))
      .sort((a, b) => b.g - a.g)[0];
    const h1 = Math.atan2(pick.N.x - P.x, P.y - pick.N.y), // 0＝頭が上
      turn = Math.abs(angDiff(h, h1));
    if (turn > 0.9) add(0.18 + 0.17 * turn, P.x, P.y, h1, true, 5 * turn); // その場で向きを変える
    add(pick.T, pick.N.x, pick.N.y, h1, true, pick.len);
    prev = at;
    at = pick.n;
    if (!goHome && rnd() < 0.4 && (!other || gap(pick.N.x, pick.N.y, pick.N.x, pick.N.y, t, 3) > NEAR))
      add(0.5 + 3.5 * rnd() ** 2, pick.N.x, pick.N.y, h, false); // ときどき止まる
  }
  return R;
}
export function squirrelRoutes(rnd = Math.random) {
  const a = squirrelRoute(rnd, SQ[0], null);
  return [a, squirrelRoute(rnd, SQ[1], a)];
}
let ROUTES = null;
export const squirrelAt = (now, i, routes = (ROUTES ||= squirrelRoutes())) => onRoute(routes[i], now);
function drawSquirrel(now, i, row) {
  if (!IMG.squirrel) return;
  const q = squirrelAt(now, i),
    { H } = SQ[i],
    // 歩く足は進んだ長さで、とまっている間の尾は時刻で動かす
    fr = q.walk ? mod(Math.floor((q.d / (H * 0.3)) * 8), 8) : 8 + mod(Math.floor(now * 4 + i * 3), 8);
  ctx.save();
  ctx.translate(q.x, q.y);
  ctx.rotate(q.h);
  ctx.drawImage(IMG.squirrel, fr * 112, row * 224, 112, 224, -H / 4, -H / 2, H / 2, H);
  ctx.restore();
}

/* 1 つの波長の景色と、その波長で見た動く物。画面の x0〜x1 だけに描く */
function scene(k, G, now, x0, x1, h) {
  if (x1 - x0 < 0.5) return;
  const K = LOOK[k],
    { s } = G;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, 0, x1 - x0, h);
  ctx.clip();
  if (!IMG[k]) {
    ctx.restore();
    return;
  }
  ctx.translate(G.ox, G.oy);
  ctx.scale(s, s);
  ctx.drawImage(IMG[k], 0, 0, SW, SH);
  // 小舟（L バンドでは、金属の釣り具だけが強く返る 1 点の光）
  const bx = 1122 + 24 * Math.sin(now / 41),
    by = 651 + 1.2 * Math.sin(now * 0.9);
  if (K.boat >= 0 && IMG.boat) {
    ctx.save();
    ctx.globalAlpha *= K.mist ? 1 - 0.75 * K.mist[0] : 1; // もやの濃い波長では、ほとんど見えない
    ctx.translate(bx, by);
    ctx.rotate(0.016 * Math.sin(now * 0.7));
    ctx.scale(0.58, 0.58);
    ctx.drawImage(IMG.boat, 0, K.boat * 130, 200, 130, -100, -86, 200, 130);
    ctx.restore();
  } else if (K.boat < 0) {
    ctx.fillStyle = 'rgba(245,250,244,.85)';
    ctx.fillRect(bx - 11, by - 0.8, 22, 1.6);
    ctx.fillRect(bx - 0.8, by - 6, 1.6, 12);
  }
  if (K.mist) {
    ctx.save();
    drawMist(now, K.mist);
    ctx.restore();
  }
  if (K.row >= 0) {
    drawDeer(now, k, K.row);
    drawSquirrel(now, 0, K.row);
    drawSquirrel(now, 1, K.row);
    drawOwl(now, K.row);
  }
  if (K.fly) for (let i = 0; i < 3; i++) drawFly(now, i, K.row);
  ctx.restore();
}

/* 確かめ用：時計をずらして、見たい波長をすぐ出す（開発ツールで (await import('/themes/spectrum.js'))._debugSpectrum.band(4)。
   band(i, f)＝i 番目の波長から次へ f だけ移った所） */
let OFF = 0;
export const _debugSpectrum = {
  // 時計を now 秒に合わせる（動物の動きの確かめ用。波長も一緒に動く）
  at: sec => (OFF = sec - performance.now() / 1000),
  band: (i, f = 0) => {
    const T = HOLD + SWEEP;
    OFF = i * T + (f > 0 ? HOLD + f * SWEEP : 0) - ((performance.now() / 1000) % (T * (2 * BANDS.length - 2)));
  }
};
const pick = topPicker(8),
  spot = pidSpots(),
  st = { ph: 0 };

/* 景色を窓に敷く（はみ出す側を切る。木の幹が真ん中より少し左に来るよう、横は 46% の所を中心に） */
function fit(w, h) {
  const s = Math.max(w / SW, h / SH),
    ox = Math.min(0, Math.max(w - SW * s, w * 0.5 - SW * 0.46 * s)),
    oy = Math.min(0, Math.max(h - SH * s, h * 0.5 - SH * 0.62 * s)); // 横長の窓では、隠し物の多い草地の側を残す
  return { s, ox, oy, P: (x, y) => [ox + x * s, oy + y * s] };
}

/* 下の帯：今の波長の波と、6 つの波長の目盛り */
function waveStrip(w, y0, y1, dts, bd, cut) {
  const A = BANDS[bd.a],
    B = BANDS[bd.b],
    f = bd.f,
    H = y1 - y0,
    pMin = 12,
    pMax = Math.max(pMin * 2, w * 0.9),
    period = i => pMin * Math.pow(pMax / pMin, i / (BANDS.length - 1)), // 波の長さ（px）。1 段ごとに同じ倍率で伸びる
    cpu = D.S ? Math.min(100, D.disp.cpu) / 100 : 0,
    amp = (H * 0.5 - 18) * (0.12 + 0.88 * Math.sqrt(cpu)), // 波の高さ＝PC 全体の CPU
    mid = y0 + 10 + (H - 30) / 2;
  st.ph += dts * (0.25 + 0.25 * kernelRate()); // 波の流れ＝処理の切り替え（ふだんとの比）。1 秒にこの割合の波長ぶん流れる
  ctx.save();
  const bg = ctx.createLinearGradient(0, y0, 0, y1);
  bg.addColorStop(0, 'rgba(4,5,12,0)');
  bg.addColorStop(0.25, 'rgba(4,5,12,.78)');
  bg.addColorStop(1, 'rgba(4,5,12,.92)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, y0 - 14, w, y1 - y0 + 14);
  // 中心の線
  ctx.strokeStyle = rgba(C.hi, 0.12);
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(0, mid);
  ctx.lineTo(w, mid);
  ctx.stroke();
  // 波（にじみ → 芯）。景色と同じ所を境に、片側は今の波長、もう片側は次の波長
  ctx.globalCompositeOperation = 'lighter';
  for (const [i, xa, xb] of [
    [bd.a, ...cut.a],
    [bd.b, ...cut.b]
  ]) {
    if (xb - xa < 1) continue;
    const p = period(i),
      step = Math.max(0.5, Math.min(3, p / 10));
    for (const [lw, a] of [
      [5, 0.12],
      [2.4, 0.3],
      [1.1, 0.95]
    ]) {
      ctx.strokeStyle = rgba(BANDS[i].rgb, a);
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let x = xa; x <= xb; x += step) {
        const y = mid + amp * Math.sin((x / p - st.ph) * 2 * Math.PI);
        x > xa ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  // 6 つの波長の目盛り（今の所が明るい。等しい間隔）
  const ty = y1 - 6,
    x0 = 14,
    x1 = w - 14;
  ctx.strokeStyle = rgba(C.hi, 0.25);
  ctx.beginPath();
  ctx.moveTo(x0, ty - 9);
  ctx.lineTo(x1, ty - 9);
  ctx.stroke();
  const short = w < 640;
  BANDS.forEach((b, i) => {
    const x = x0 + ((x1 - x0) * i) / (BANDS.length - 1),
      on = i === bd.a ? 1 - f : i === bd.b ? f : 0,
      al = i === 0 ? 'left' : i === BANDS.length - 1 ? 'right' : 'center';
    ctx.fillStyle = rgba(b.tag, 0.35 + 0.65 * on);
    ctx.fillRect(x - 1.5, ty - 13, 3, 8);
    if (!short || on > 0.5 || i === 0 || i === BANDS.length - 1)
      label(tr(b.name).replace(/（.*/, '').replace(/ \(.*/, ''), x, ty + 4, rgba(C.hi, 0.35 + 0.6 * on), 9, al);
  });
  // 今の波長の名前（帯の左上）
  {
    // 名前は、移り具合の半分で前の名前から次の名前へ替える（重ねると読めないので、薄れてから替わる）
    const bb = f < 0.5 ? A : B,
      a = Math.abs(1 - 2 * f);
    const name = `${tr(bb.name)}  ${bb.range}`,
      [nx0, ny0, nx1, ny1] = textBox(name, 18, y0 + 8, 12, 'left');
    ctx.fillStyle = `rgba(0,0,0,${0.5 * a})`;
    ctx.fillRect(nx0 - 4, ny0 - 2, nx1 - nx0 + 8, ny1 - ny0 + 4);
    ctx.fillStyle = rgba(bb.tag, Math.max(0.15, a));
    ctx.fillRect(10, y0 - 4, 3, 15);
    label(name, 18, y0 + 8, rgba(C.hi, a), 12, 'left', true);
    if (w > 520) {
      // 説明は景色の下の端に重なるので、薄い暗い下敷きを敷く（熱赤外線の明るい絵の上で読めなかった）
      const [bx0, by0, bx1, by1] = textBox(tr(bb.note), w - 10, y0 + 8, 10, 'right');
      ctx.fillStyle = `rgba(0,0,0,${0.55 * a})`;
      ctx.fillRect(bx0 - 4, by0 - 2, bx1 - bx0 + 8, by1 - by0 + 4);
      label(tr(bb.note), w - 10, y0 + 8, rgba(C.hi, a * 0.85), 10, 'right');
    }
  }
  ctx.restore();
}

/* 波長の境目：次の波長の色で光る細い線と、通ったあとに残る淡い光 */
const GLOW = 70;
function edge(x, y1, col, long) {
  const d = long ? -GLOW : GLOW,
    g = ctx.createLinearGradient(x, 0, x + d, 0);
  g.addColorStop(0, rgba(col, 0.22));
  g.addColorStop(1, rgba(col, 0));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(Math.min(x, x + d), 0, GLOW, y1);
  ctx.fillStyle = rgba(col, 0.5);
  ctx.fillRect(x - 2, 0, 4, y1);
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.fillRect(x - 0.6, 0, 1.2, y1);
  ctx.restore();
}

function d07(w, h, now, dt) {
  pal();
  const dts = Math.min(0.1, dt || 0),
    stripH = Math.round(Math.max(56, Math.min(110, h * 0.15))),
    y1 = h - 22, // 下の文字（fieldFooter）の上まで
    y0 = y1 - stripH,
    G = fit(w, y0 + 10),
    { s, P } = G,
    bd = bandAt(now + OFF),
    A = BANDS[bd.a],
    B = BANDS[bd.b];
  ctx.fillStyle = '#04050c';
  ctx.fillRect(0, 0, w, h);
  // 景色：境目の後ろは次の波長、前は今の波長
  const long = bd.b > bd.a, // 長い波長へは左から、短い波長へは右から
    trip = bd.f * (w + GLOW + 6) - 3, // 光の尾が画面の外へ出きるまで進める（端で急に消えないように）
    bx = long ? trip : w - trip,
    cx0 = Math.max(0, Math.min(w, bx)),
    cut = long ? { x: bx, a: [cx0, w], b: [0, cx0] } : { x: bx, a: [0, cx0], b: [cx0, w] };
  if (!IMG[A.k]) label(tr('景色を読み込んでいます'), w / 2, h / 2, rgba(C.hi, 0.55), 10, 'center');
  scene(A.k, G, now + OFF, ...cut.a, y0 + 10);
  scene(IMG[B.k] ? B.k : A.k, G, now + OFF, ...cut.b, y0 + 10); // 次の絵がまだ読めていなければ、今の波長のまま
  // 少し暗くして、光の点と文字を読みやすく
  ctx.fillStyle = 'rgba(2,3,10,.18)';
  ctx.fillRect(0, 0, w, y0);

  // 光の点＝プロセス（景色の中の場所は PID で決まる）
  const { all, top, topSet } = pick(now),
    at = new Map(),
    topMark = new Set(top.filter(Boolean).map(p => p.o.pid));
  for (const p of all) {
    if (p.fade <= 0) continue;
    const [u, v] = spot(p.o.pid, 'sp', r => [0.03 + r() * 0.94, 0.12 + r() * 0.8]),
      [x, y] = P(u * SW, v * SH);
    if (x < 4 || x > w - 4 || y < 4 || y > y0 - 6) continue;
    const cpu = p.o.cpu || 0,
      r = 1 + 3.2 * Math.min(1, Math.sqrt(Math.max(0, p.o.mem) / 900)),
      col = p.dead ? C.crit : p.fresh ? C.warn : C.hi,
      a = (0.3 + 0.7 * Math.min(1, cpu / 8)) * p.fade;
    glowDot(x, y, r * (topMark.has(p.o.pid) ? 1.3 : 1), col, Math.min(1, a));
    at.set(p.o.pid, [x, y]);
  }

  waveStrip(w, y0, y1, dts, bd, cut);
  if (bd.f > 0) edge(cut.x, y1 - 24, BANDS[bd.b].rgb, bd.b > bd.a);

  const legItems = [
    '景色＝1つの景色を6つの波長で見た姿（観測例の色に合わせて計算でまねた飾り。可視光のほかは擬似色）',
    '光の点＝1つ 1プロセス（大きさ＝メモリ、明るさ＝CPU）',
    '名前付き＝CPU の多い上位8',
    '下の波＝今の波長（長さの比は縮めてある）。高さ＝PC 全体の CPU',
    '波の流れ＝処理の切り替え',
    '端の点＝通信先',
    '起動＝橙、終了＝赤'
  ];
  const cs = Math.max(0.55, Math.min(1, Math.min(w / 900, h / 840) * 1.1)),
    cx = w / 2,
    cy = Math.max(h * 0.14, legend(w, legItems, 16, false)[3] + 32 * cs);
  centerReadout(cx, cy, cs);
  const fits = startFits(w, now, legItems, [cx - 50 * cs, cy - 40 * cs, cx + 50 * cs, cy + 30 * cs]);
  fits.blockBox(0, y0 - 14, w, h); // 下の帯には札を置かない
  const cz = causeSpot(fits, all, pid => at.get(pid), w, now);
  const lv = sideLabels(
    fits,
    top.filter(p => p && at.has(p.o.pid)).map(p => ({ p, at: at.get(p.o.pid) })),
    w,
    y0 - 10,
    cx,
    { plate: 'rgba(4,5,12,.6)', dot: true }
  );
  const where = pid => at.get(pid) || null;
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, y0 - 10, where, fits, { col: '#c9c2ff', lines: false });
  causeDraw(cz);
  alarmTint(w, h, cx, h * 0.5);
  legend(w, legItems);
  fieldFooter(w, h, now, cx, y0 * 0.6, 300 * s, E.list.length, '波の流れ');
}

const d11 = (w, h) => tokenBars(w, h, { spikes: true, col: '#b9a8ff' });
export default { '07': d07, 11: d11 };
