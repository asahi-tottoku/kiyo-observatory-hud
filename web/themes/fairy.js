/* テーマ「妖精」（FAIRY。2026-12-02 に BLOOM を置き換え）：作者の絵（design/fairy/src/）を tools/fairy_cut.py で切り抜いた
   web/themes/fairy/*.webp を使う。見本は design/fairy.html（9 版で作者が決めた）。
   07＝作者の見本の絵（夜の池・光る蓮・眠る妖精・藤と灯籠。2026-12-05 に差し替え。tools/fairy_scene_cut.py で切り抜く）。
       光の粒＝プロセス（大きさ・近さ＝メモリ、明るさ＝CPU。奥ほど小さく暗くゆっくり）、蓮の根元から広がる波紋＝処理の切り替え/s のふだんとの比、
       藤色の点＝通信先。蓮・妖精・昇る紫の光は飾り。
   10＝司令役は蓮の上の妖精、子はモデルごとの妖精（Haiku・Sonnet・Fable・Opus S）。足もとの輪と進みの弧は、自己申告は破線・会話記録（実測）は実線。
       司令役より右の子は、中心を向くように左右を返す。
   11＝藤色の帯。
   異常のときは、光の粒と札の色が注意・危険の色へ移り、原因のプロセスの粒に輪を付ける。絵の色はデータのふりをさせない */
import { loadFor } from '../core/themeload.js';
import { t as tr } from '../core/i18n.js';
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import { mcol, hash } from '../core/util.js';
import { orbitFrame, orbitAt } from '../core/orbitdrag.js';
import {
  C,
  rgba,
  rng,
  off,
  sized,
  pal,
  glowDot,
  softDot,
  label,
  legend,
  named,
  kernelRate,
  fieldFooter,
  agents,
  placer,
  centerReadout,
  textBox,
  SD,
  causeSpot,
  causeDraw
} from './kit.js';
import { tokenBars } from './space.js';
import BED from './fairy/bed_spots.js';
import BEDM from './fairy/bed_magic_spots.js';
import PAD_SPOTS from './fairy/pads_spots.js';
import SLEEP from './fairy/sleepers_spots.js';
import KID from './fairy/kids_spots.js';
import SPIRIT from './fairy/spirits_spots.js';
// 寝返りの GIF（clips）のうしろに、目を覚まして魔法を使う GIF（magic）を並べる。コマの絵の番号 c はこの並びの番号
for (const v of Object.values(SLEEP)) v.all = v.magic ? [...v.clips, 'magic'] : v.clips;
// 赤の炎だけの光（sleep_red_flame。魔法の絵と同じ並び）と、緑の舞う花・花びら（sleep_green_petals）。tools/fairy_sleeper_cut.py が作る
const SLEEP_NAMES = [
  ...Object.entries(SLEEP).flatMap(([k, v]) => v.all.map(c => `sleep_${k}_${c}`)),
  ...(SLEEP.red?.flame ? ['sleep_red_flame'] : []),
  ...(SLEEP.green?.petals ? ['sleep_green_petals'] : [])
];
import {
  topPicker,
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

const LAV = '#c59cff',
  CY = '#96e6ff';

/* ---------- 絵の読み込みと色の直し（読み込み時に 1 回） ---------- */
const NAMES = [
    'opus',
    'sonnet',
    'opus_s',
    'haiku',
    'fable',
    'scene',
    'scene_calm',
    'refl',
    'scene_lotus',
    'bed',
    'bed_magic',
    'pads',
    'kids',
    'spirits',
    ...SLEEP_NAMES
  ],
  IMG = {};
// 色を変える場所の形（それぞれの webp の px）。肌と服は絵の色がほとんど同じなので、色では分けられず形で囲む
// Haiku（478×512）: 服（花びらのスカートと胸元）・羽（左右）、羽から外す頭と腕
const HAIKU_DRESS = [
  [236, 203],
  [262, 203],
  [268, 222],
  [298, 232],
  [322, 250],
  [334, 298],
  [302, 311],
  [252, 318],
  [200, 312],
  [152, 300],
  [166, 252],
  [202, 232],
  [231, 222]
];
const HAIKU_WINGS = [
  [
    [0, 60],
    [240, 60],
    [240, 330],
    [0, 330]
  ],
  [
    [258, 60],
    [478, 60],
    [478, 330],
    [258, 330]
  ]
];
const HAIKU_ARMS = [
  [
    [234, 200],
    [222, 214],
    [190, 226],
    [150, 230],
    [132, 236],
    [140, 244],
    [160, 240],
    [195, 236],
    [226, 226],
    [240, 214]
  ],
  [
    [264, 200],
    [276, 214],
    [306, 228],
    [336, 234],
    [352, 244],
    [342, 250],
    [322, 244],
    [300, 238],
    [272, 226],
    [258, 214]
  ]
];
const HAIKU_HEAD = [
  [165, 172],
  [178, 140],
  [205, 92],
  [250, 78],
  [286, 108],
  [292, 160],
  [276, 198],
  [226, 200]
];
// Opus S（640×584）: 顔・首・肩と胸元・両腕・脚。髪・服（花びら）・羽はそのまま
const OPUS_S_SKIN = [
  [
    [324, 94],
    [338, 88],
    [348, 99],
    [353, 114],
    [349, 128],
    [338, 135],
    [328, 128],
    [321, 110]
  ],
  [
    [328, 126],
    [346, 126],
    [348, 150],
    [327, 150]
  ],
  [
    [300, 148],
    [362, 148],
    [373, 162],
    [358, 173],
    [342, 166],
    [325, 173],
    [295, 166]
  ],
  [
    [305, 152],
    [292, 168],
    [270, 190],
    [245, 214],
    [220, 234],
    [206, 250],
    [218, 260],
    [236, 246],
    [259, 223],
    [283, 201],
    [307, 176]
  ],
  [
    [359, 156],
    [372, 171],
    [391, 197],
    [411, 221],
    [431, 244],
    [440, 259],
    [425, 260],
    [404, 236],
    [384, 211],
    [364, 186]
  ],
  [
    [304, 350],
    [346, 350],
    [341, 400],
    [331, 442],
    [324, 482],
    [309, 482],
    [306, 440],
    [301, 400]
  ]
];
/* 絵の色味を寄せる（明るさ・透け具合・形はそのまま、色だけ col に近づける）。
   o.add＝色を変える形の一覧（無ければ全体）、o.cut＝そこから外す形。点の色は読まない */
function tint(img, col, a, o = {}) {
  const W = img.width,
    H = img.height,
    path = (m, poly) => {
      m.beginPath();
      poly.forEach(([x, y], i) => (i ? m.lineTo(x, y) : m.moveTo(x, y)));
      m.fill();
    };
  const L = off(W, H),
    g = L.getContext('2d');
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'color';
  g.globalAlpha = a;
  g.fillStyle = col;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-in';
  g.globalAlpha = 1;
  g.drawImage(img, 0, 0);
  if (o.add) {
    const M = off(W, H),
      m = M.getContext('2d');
    m.filter = 'blur(2px)';
    m.fillStyle = '#fff';
    o.add.forEach(q => path(m, q));
    m.globalCompositeOperation = 'destination-out';
    (o.cut || []).forEach(q => path(m, q));
    g.drawImage(M, 0, 0);
  }
  const out = off(W, H),
    c = out.getContext('2d');
  c.drawImage(img, 0, 0);
  c.drawImage(L, 0, 0);
  return out;
}
/* Fable の絵は色が淡いので、ほかの妖精と同じくらいの濃さ（紫）にする */
function deepen(img) {
  const out = off(img.width, img.height),
    c = out.getContext('2d');
  c.filter = 'saturate(1.8) contrast(1.15)';
  c.drawImage(img, 0, 0);
  return out;
}
function prep(n, im) {
  if (n === 'haiku') {
    im = tint(im, 'rgb(40,220,110)', 0.75, { add: [HAIKU_DRESS] });
    im = tint(im, 'rgb(90,220,150)', 0.6, { add: HAIKU_WINGS, cut: [HAIKU_HEAD, HAIKU_DRESS, ...HAIKU_ARMS] });
  } else if (n === 'opus_s') im = tint(im, 'rgb(236,176,136)', 1, { add: OPUS_S_SKIN });
  else if (n === 'fable') im = deepen(im);
  return im;
}
const BAD = new Set();
// 真ん中の蓮は月光の白に塗り替えた絵を読む（2026-12-20 作者「中央の蓮を紫から月光の白へ」。tools/fairy_moon_lotus.py。
// 元の紫の絵 bed・bed_magic は塗り替えの元として残す）。名前（IMG.bed など）はそのまま
const FILE = { bed: 'bed_moon', bed_magic: 'bed_magic_moon' };
if (typeof Image !== 'undefined')
  for (const n of NAMES) {
    const im = new Image();
    im.onload = () => {
      try {
        IMG[n] = prep(n, im);
      } catch (_) {
        IMG[n] = im;
      }
    };
    im.onerror = () => BAD.add(n); // 古いサーバー（.webp を返せない）など。画面に「絵を読めません」を出す
    loadFor('fairy', im, new URL(`./fairy/${FILE[n] || n}.webp`, import.meta.url).href);
  }
// 絵を読めなかったことを窓の下に小さく出す（黙って妖精が消えないように）
function imgFail(w, y, ...n) {
  if (!n.some(k => BAD.has(k))) return;
  label('絵を読めません（observatory を起動し直してください）', w / 2, y, C.warn, 11, 'center', true);
}
// 子のモデル名 → 絵。1 語目で選ぶ（「Opus S」は Opus の子）。知らないモデルは Sonnet の絵
const kidImg = m => {
  const s = String(m);
  if (/^Opus\b/.test(s)) return 'opus_s';
  const k = s.split(' ')[0].toLowerCase();
  return { haiku: 'haiku', sonnet: 'sonnet', fable: 'fable' }[k] || 'sonnet';
};
// 子の大きさの倍率（頭から足までの高さを、ほかの子とそろえる）
const KSCALE = { fable: 1.33 };

/* ---------- 下地：夜空と水面（飾り。大きさが変わったときだけ作る） ---------- */
function backdrop(w, h, hz, seed) {
  const c = off(w, h),
    g = c.getContext('2d'),
    R = rng(seed);
  let gr = g.createLinearGradient(0, 0, 0, hz);
  gr.addColorStop(0, '#04101a');
  gr.addColorStop(1, '#0b2432');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, hz);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const x = R() * w,
      y = R() * hz * 0.8,
      r = (0.25 + R() * 0.35) * w,
      rg = g.createRadialGradient(x, y, 0, x, y, r); // 淡い星雲（青緑と藤色）
    rg.addColorStop(0, i % 3 ? 'rgba(40,110,130,0.10)' : 'rgba(110,80,170,0.09)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, w, hz);
  }
  const stars = [],
    nS = Math.round((w * hz) / 700);
  for (let i = 0; i < nS; i++) {
    const x = R() * w,
      y = Math.pow(R(), 1.3) * hz * 0.98,
      s = R();
    stars.push([x, y, s]);
    g.fillStyle = `rgba(${200 + 55 * s},${215 + 40 * s},255,${0.25 + 0.6 * s * s})`;
    const z = s > 0.93 ? 1.8 : 1.1;
    g.fillRect(x, y, z, z);
  }
  g.globalCompositeOperation = 'source-over';
  gr = g.createLinearGradient(0, hz, 0, h); // 水面：空より暗い青緑。遠くほど明るい
  gr.addColorStop(0, '#0d2a36');
  gr.addColorStop(0.25, '#082029');
  gr.addColorStop(1, '#03101a');
  g.fillStyle = gr;
  g.fillRect(0, hz, w, h - hz);
  g.globalCompositeOperation = 'lighter';
  for (const [x, y, s] of stars) {
    if (s < 0.55) continue;
    const ry = hz + (hz - y) * 0.9; // 星の映り込み
    if (ry > h) continue;
    g.fillStyle = `rgba(190,225,255,${0.1 * s})`;
    g.fillRect(x, ry, 1.2, 2 + 3 * s);
  }
  for (let i = 0; i < 90; i++) {
    const y = hz + Math.pow(R(), 1.6) * (h - hz),
      len = 20 + R() * 90 * (1 + (y - hz) / Math.max(1, h - hz)); // 遠くのさざ波
    g.strokeStyle = `rgba(120,200,220,${0.03 + 0.04 * R()})`;
    g.lineWidth = 1;
    g.beginPath();
    const x0 = R() * w;
    g.moveTo(x0, y);
    g.lineTo(x0 + len, y);
    g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
  gr = g.createLinearGradient(0, hz - 14, 0, hz + 18); // 水平線のうす明かり
  gr.addColorStop(0, 'rgba(90,170,190,0)');
  gr.addColorStop(0.5, 'rgba(90,170,190,0.10)');
  gr.addColorStop(1, 'rgba(90,170,190,0)');
  g.fillStyle = gr;
  g.fillRect(0, hz - 14, w, 32);
  return c;
}
/* 10 用の下地に、水面の睡蓮の葉の影（飾り）を足す */
function backdrop10(w, h, hz) {
  const c = backdrop(w, h, hz, 23),
    g = c.getContext('2d'),
    R = rng(5);
  for (let i = 0; i < 26; i++) {
    const y = hz + 20 + R() * (h - hz - 20),
      s = 0.5 + (y - hz) / Math.max(1, h - hz);
    g.fillStyle = 'rgba(60,120,130,0.16)';
    g.beginPath();
    g.ellipse(R() * w, y, (18 + R() * 30) * s, (5 + R() * 6) * s, 0, 0, 7);
    g.fill();
  }
  return c;
}
/* 絵を水面に映す：上下を返し、横の細い帯ごとに少しずらす（静かな揺れ）。下へ行くほど薄く。
   sy＝縦の縮み、fall＝薄れ方（小さいほど遠くまで映る）。窓の外（maxY より下）は描かない */
function reflect(img, x, baseY, dw, dh, t, alpha, sy = 1, fall = 1.6, maxY = 1e9, band = 2) {
  const rh = dh * sy,
    sh = img.height / rh;
  ctx.save();
  for (let y = 0; y < rh && baseY + y < maxY; y += band) {
    const k = y / rh,
      a = alpha * Math.pow(1 - k, fall);
    if (a <= 0.01) continue;
    const ofs = Math.sin(y * 0.18 + t * 1.3) * (0.6 + k * 3.2) + Math.sin(y * 0.05 - t * 0.7) * 1.2;
    ctx.globalAlpha = a;
    ctx.drawImage(img, 0, img.height - (y + band) * sh, img.width, band * sh, x + ofs, baseY + y, dw, band);
  }
  ctx.restore();
}
const glow = (x, y, r, col, a) => softDot(x, y, r, col, a);

/* ---------- 07 夜の池の蓮と眠る妖精（作者の見本の絵。2026-12-05） ---------- */
/* 景色は見本の絵（design/fairy/scene.webp）から tools/fairy_scene_cut.py が札・凡例・光の粒・昇る光を消して切り抜いたもの
   （web/themes/fairy/scene.webp、SW×SH）。前の眠る妖精は scene_fairy.webp（今は使わない）、蓮は scene_lotus.webp（LBW×LBH、元の場所 LBX・LBY）
   として切り出してあった。2026-12-19 から真ん中は「蓮で眠る妖精」の絵（bed.webp。下の BED）に替え、scene_lotus は池のほかの蓮にだけ使う。
   （FX〜FH は景色の絵を切り抜いた場所の記録として残す。tests/test_cut_consts.py が道具とそろっているかを見る）。
   蓮はふわふわ動かす。水面（SHORE より下）は横の細い帯ごとにずらして揺らす（映り込みが波で崩れる）。
   絵の中の場所（px）: 蓮の根元（LX・LY）、向こう岸の水際（SHORE）、手前の下端（NEAR）、昇る光の出どころ（蓮の芯 RISE）。
   2026-12-05 作者「水面の動きをもう少しリアルに。妖精はフワフワ、花もふわふわ水面に浮かぶ。紫の光は花から出て上り消える。高さは今程度」。
   光の粒（プロセス）は、メモリが多いほど手前（大きく・明るく・速く）、少ないほど奥（小さく・暗く・ゆっくり）。場所の高さ・横は PID で決まる飾り */
const SW = 776,
  SH = 558,
  LBX = 246,
  LBY = 266,
  LBW = 280,
  LBH = 142,
  LX = 387,
  LY = 393,
  // 真ん中の蓮の大きさの倍率（2026-12-20 作者「中央の蓮を約 25% 縮小。周囲の約 1.8 倍の適正比率に。主役の品格を保ちつつ圧迫感を解消」）。
  // 蓮・妖精・映り・昇る光の出どころ・まわりの葉の間合いは、どれもこの倍率に合わせて縮む
  BED_SCALE = 0.75,
  // 真ん中の蓮（蓮で眠る妖精の絵。BED_W・BED_Y）の左・上・右・下（奥の粒は、蓮の手前に見えないよう蓮より上に置く）。縮める前は [262, 240, 512, 400]
  LOTUS = [387 - 125 * BED_SCALE, 393 - 153 * BED_SCALE, 387 + 125 * BED_SCALE, 393 + 7 * BED_SCALE],
  SHORE = 318,
  NEAR = 558,
  RISE = [392, 318],
  RISE_TOP = 105; // 昇る光が消える高さ（絵の px。前の妖精の上の光と同じくらい）
/* 絵を窓いっぱいに（はみ出す所は切る）。横に足りないとき（幅が絵の 1.35 倍まで）は、左右に裏返した絵を足す */
function fit(w, h) {
  const s = Math.max(h / SH, w / (SW * 1.35)),
    dw = SW * s,
    dh = SH * s,
    ox = dw >= w ? Math.min(0, Math.max(w - dw, w / 2 - LX * s)) : (w - dw) / 2,
    oy = Math.min(0, Math.max(h - dh, h * 0.66 - LY * s));
  return { s, ox, oy, dw, dh, P: (x, y) => [ox + x * s, oy + y * s] };
}
/* 景色（裏返して足した分も）を窓の大きさの絵に描いておく（大きさ・画面の拡大率が変わったときだけ） */
function sceneCanvas(G, w, h, sc) {
  // 前の真ん中の蓮の映り込みを消した景色（scene_calm。tools/fairy_refl_cut.py）があれば、そちらを使う（映りは bedReflect が今の絵から描く）
  const key = `${Math.round(w)}x${Math.round(h)}x${sc}x${!!IMG.scene_calm}`;
  if (st.scnKey === key && st.scn) return st.scn;
  const B = IMG.scene_calm || IMG.scene,
    { ox, oy, dw, dh } = G,
    c = off(Math.ceil(w * sc), Math.ceil(h * sc)),
    g = c.getContext('2d');
  g.setTransform(sc, 0, 0, sc, 0, 0);
  g.fillStyle = '#04080c';
  g.fillRect(0, 0, w, h);
  g.drawImage(B, ox, oy, dw, dh);
  if (dw < w - 0.5) {
    g.save();
    g.translate(ox, 0); // 左：左の端で裏返す
    g.scale(-1, 1);
    g.drawImage(B, 0, oy, dw, dh);
    g.restore();
    g.save();
    g.translate(ox + 2 * dw, 0); // 右：右の端で裏返す
    g.scale(-1, 1);
    g.drawImage(B, 0, oy, dw, dh);
    g.restore();
  }
  st.scnKey = key;
  st.scn = c;
  return c;
}
/* 景色を描き、水面だけを揺らす。水面を 2px の横の帯に分け、帯ごとに横へずらし、写す元の高さも少し上下させる（映り込みが波で伸び縮みする）。
   波は遠近に合わせる：手前（下）ほど波長が長くずれが大きく、遠く（水際の近く）ほど細かく小さい。波の位相は「水面の上の距離」で決める */
function sceneWater(G, w, h, now, refl) {
  const sc = Math.max(1, Math.min(3, Math.abs(ctx.getTransform().a) || 1)),
    cw0 = sceneCanvas(G, w, h, sc);
  let c = cw0;
  if (refl) {
    // 真ん中の蓮の映り（毎フレーム変わる）は、揺らす前の景色に描き足してから揺らす（水面の波で、ほかの映り込みと同じように砕ける）
    if (!st.sr || st.sr.width !== cw0.width || st.sr.height !== cw0.height) st.sr = off(cw0.width, cw0.height);
    const rg = st.sr.getContext('2d');
    rg.setTransform(1, 0, 0, 1, 0, 0);
    rg.globalAlpha = 1;
    rg.globalCompositeOperation = 'source-over';
    rg.drawImage(cw0, 0, 0);
    rg.setTransform(sc, 0, 0, sc, 0, 0);
    refl(rg);
    c = st.sr;
  }
  const cw = c.width,
    wt = Math.max(0, G.oy + SHORE * G.s),
    band = 2;
  // 揺らした景色はいったん別の絵（st.wv）に描く（波紋がそこから少しずらして写すため）
  if (!st.wv || st.wv.width !== cw || st.wv.height !== c.height) st.wv = off(cw, c.height);
  const g = st.wv.getContext('2d');
  g.setTransform(sc, 0, 0, sc, 0, 0);
  g.drawImage(c, 0, 0, w, h);
  for (let y = wt; y < h; y += band) {
    const k = (y - wt) / Math.max(1, h - wt), // 0＝水際〜1＝手前
      z = 1 / (0.06 + k), // 水面の上の距離（遠いほど大きい）
      A = (0.35 + 3.2 * k) * G.s,
      ofs = A * (Math.sin(z * 5.3 + now * 1.05) + 0.55 * Math.sin(z * 12.1 - now * 1.6 + 1.3) + 0.3 * Math.sin(y * 0.021 + now * 0.37)),
      sy = Math.min(h - band, Math.max(wt, y + A * 0.7 * Math.sin(z * 7.7 + now * 1.3 + 0.6)));
    g.drawImage(c, 0, sy * sc, cw, band * sc, ofs, y, w, band);
  }
  ctx.drawImage(st.wv, 0, 0, w, h);
  // 水面のきらめき（飾り）：手前の水面に、横に細い淡い光がゆっくり現れては消える
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const per = 4 + hash('wg' + i) * 5,
      t = (now / per + hash('wh' + i)) % 1,
      cyc = Math.floor(now / per + hash('wh' + i)),
      k = 0.15 + 0.85 * hash('wk' + i + ':' + cyc),
      y = wt + k * (h - wt),
      x = hash('wx' + i + ':' + cyc) * w,
      len = (6 + 22 * k) * G.s,
      a = Math.pow(Math.sin(Math.PI * t), 2) * (0.05 + 0.08 * k);
    ctx.fillStyle = `rgba(200,215,255,${a})`;
    ctx.fillRect(x - len / 2 + Math.sin(now + i) * 2, y, len, Math.max(0.6, 0.8 * G.s * k));
  }
  ctx.restore();
}
/* 蓮の根元から広がる波紋（処理の切り替え/s のふだんとの比で広がる速さが変わる。st.rip）。線は引かず、水面の揺らぎとして描く：
   輪ごとに細い楕円の帯を 2 本（内側の谷・外側の山）とり、その帯の中だけ、揺らした景色を上下に少しずらして写す。
   映り込みや灯籠の光の筋が輪のところで曲がって見える。広がるほど弱く、帯も遠近に合わせて薄い。
   2026-12-05 作者「水面の白い模様はもっと繊細に水面の揺らぎとして。表現できればこの白い線はいらない」 */
const RIP_N = 6;
function ripples(x, y, lw, s, w, h) {
  const src = st.wv;
  for (let i = 0; i < RIP_N; i++) {
    const ph = (st.rip + i / RIP_N) % 1,
      rx = lw * (0.4 + ph * 0.95),
      ry = rx * 0.11,
      fade = Math.min(1, ph * 6) * Math.pow(1 - ph, 1.4),
      d = lw * (0.022 + 0.03 * ph), // 帯の幅（横）
      dy = (1.2 + 1.6 * ph) * s, // 帯の幅（縦）
      A = (1.4 + 1.6 * (1 - ph)) * s; // ずらす量
    if (fade < 0.02) continue;
    for (const [r0x, r0y, r1x, r1y, sh] of [
      [rx - d, ry - dy, rx, ry, A],
      [rx, ry, rx + d, ry + dy, -A]
    ]) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(x, y, r1x, r1y, 0, 0, 7);
      ctx.ellipse(x, y, Math.max(1, r0x), Math.max(0.5, r0y), 0, 0, 7);
      ctx.clip('evenodd');
      ctx.globalAlpha = 0.85 * fade;
      ctx.drawImage(src, sh * 0.25, sh, w, h);
      ctx.restore();
    }
  }
}
/* 蓮の芯から昇る紫の光（飾り）。左右にゆらぎながらゆっくり昇り、妖精のあたりを過ぎて RISE_TOP あたりで薄れて消える。
   時刻だけで決める（状態を持たない）。lift＝蓮の浮き沈み（画面の px） */
const RISE_N = 24;
/* x0, y0＝光の出どころ（画面の px）、m＝大きさの倍率（真ん中の蓮で s。ほかの蓮は s×見かけの大きさ）、n＝粒の数、key＝粒の種の名前 */
/* o（省いてよい）: cols＝[外の光の色 2 つ, 芯の色]（省くと紫）、H＝昇る高さ（画面の px。省くと m から）、slow＝ゆっくりにする倍率 */
function rising(P, s, now, lift, x0 = null, y0 = null, m = s, n = RISE_N, key = 'r', alpha = 1, o = {}) {
  const cols = o.cols || null;
  if (x0 === null) {
    const [rx, ry] = P(RISE[0], RISE[1]);
    x0 = rx;
    y0 = ry + lift;
  }
  const H = o.H || (RISE[1] - RISE_TOP) * m;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const h1 = hash(key + 'i' + i),
      h2 = hash(key + 'j' + i),
      per = (9 + h1 * 7) * (o.slow || 1),
      t = (now / per + h2) % 1,
      cyc = Math.floor(now / per + h2), // 生まれ直すたびに出る場所を変える
      h3 = hash(key + 'k' + i + ':' + cyc),
      x = x0 + (h3 - 0.5) * 30 * m * (1 - 0.4 * t) + Math.sin(now * (0.45 + h1 * 0.4) + i) * 9 * m * t,
      y = y0 - t * H * (0.75 + h2 * 0.25),
      a = Math.min(1, t * 6) * Math.pow(1 - t, 1.3) * (0.5 + h1 * 0.45) * alpha,
      r = (0.9 + h2 * 1.1 + t * 0.6) * Math.max(m, s * 0.6); // 小さな花でも粒が見えなくならないように
    glow(x, y, r * 4, cols ? cols[h1 < 0.5 ? 0 : 1] : h1 < 0.5 ? '#a47cff' : '#c9a6ff', a * 0.3);
    glow(x, y, r, cols ? cols[2] : '#e6d2ff', a * 0.85);
  }
  ctx.restore();
}
/* 妖精の鼻の上から湧く紫の球（飾り）。細かい粒とふっくらした球が、ふわふわ揺れながら右上へ昇って薄れる。
   見本の絵にあった球（tools/fairy_scene_cut.py の ORBS で妖精の絵から消した）の代わり。座標は妖精の絵の中の px（ORB0＝鼻の上）。
   時刻だけで決める。2026-12-05 作者「この紫の球も動かす。鼻の上から細かいのとふっくらしたものがふわふわ湧く」 */
/* ---------- 池に浮かぶほかの蓮（飾り。2026-12-18 作者「花を増やして。位置と大きさは計算して自然に設置」） ---------- */
/* 真ん中の大きな蓮の絵（scene_lotus）を、水面の別の場所に浮かべる。水面は平らなので、見かけの大きさは
   「水面の上の高さ（根元の y）− 遠近の消える高さ HORIZ」に比べる（真ん中の蓮の根元 LY で 1）。r は花そのものの大きさ
   （真ん中の蓮を 1。ほかはふつうの蓮で 0.3 ほど）。横の場所は窓の幅の割合 u（窓の形が変わっても両端に来るように）。
   手前の花の根元は、窓の下の端より花の高さの sink 倍だけ下（窓の形が変わっても、花の上のほうが見えるように。根元の高さから大きさが決まる）。
   奥の花は真ん中の蓮と重なるなら外へずらし、手前の花は真ん中の数字（CPU）にかからないよう外へずらす。窓に入らなければ描かない */
const HORIZ = 300, // 遠近の消える高さ（絵の px。向こう岸の水際 SHORE より少し上）
  POND = [
    { u: 0.31, y: 346, r: 0.36, flip: 1, ph: 0.4 }, // 奥・左寄り（真ん中の蓮の左うしろ）
    { u: 0.05, y: 372, r: 0.33, flip: 0, ph: 1.7 }, // 左の端
    { u: 0.81, y: 365, r: 0.3, flip: 1, ph: 2.9 }, // 右
    { u: 0.12, sink: 0.12, r: 0.29, flip: 0, ph: 4.1, near: 1 }, // 手前・左下
    { u: 0.95, sink: 0.24, r: 0.28, flip: 1, ph: 5.3, near: 1 } // 手前・右下
  ];
const pondK = y => (y - HORIZ) / (LY - HORIZ);
// 手前の花の根元の高さ（絵の px）: 根元が窓の下の端 h より 花の高さ×sink だけ下になる所。花の高さも根元の高さで決まるので、式を解いて求める
const pondNearY = (G, h, f) => {
  const c = (f.sink * LBH * f.r) / (LY - HORIZ);
  return Math.max(LY + 20, ((h - G.oy) / G.s - c * HORIZ) / (1 - c));
};
function pondLotus(G, w, h, now, near) {
  const L = IMG.scene_lotus;
  if (!L) return;
  const { s, P } = G,
    [m0] = P(LOTUS[0], 0),
    [m1] = P(LOTUS[2], 0);
  for (const f of POND) {
    if (!!f.near !== near) continue;
    const y = near ? pondNearY(G, h, f) : f.y,
      k = f.r * pondK(y),
      dw = LBW * k * s,
      dh = LBH * k * s,
      ax = (LX - LBX) * k * s; // 絵の左はしから根元までの横の長さ
    let x = f.u * w;
    if (!near && x + dw * 0.45 > m0 && x - dw * 0.45 < m1) x = x < (m0 + m1) / 2 ? m0 - dw * 0.45 : m1 + dw * 0.45;
    if (near) {
      const gap = w / 2 - 90; // 真ん中の数字の左右の端
      x = x < w / 2 ? Math.min(x, gap - dw * 0.4) : Math.max(x, w - gap + dw * 0.4);
    }
    // 水面に浮かんで揺れる（浮き沈み・横へのゆっくりした漂い・傾き。周期を花ごとにずらす）
    const bob = (Math.sin(now * 0.55 + f.ph) * 1.6 + Math.sin(now * 0.23 + f.ph * 2) * 1) * k * s,
      drift = (Math.sin(now * 0.17 + f.ph * 1.3) * 2.6 + Math.sin(now * 0.41 + f.ph * 3) * 0.9) * k * s,
      tilt = Math.sin(now * 0.37 + f.ph) * 0.026 + Math.sin(now * 0.83 + f.ph * 2) * 0.009,
      [, by] = P(0, y),
      top = by - (LY - LBY) * k * s + bob;
    x += drift;
    if (x + dw / 2 < 0 || x - dw / 2 > w || top > h) continue;
    const dim = near ? 0.9 : 0.78, // 光る真ん中の蓮から離れた花は少し暗く
      bl = pondBlur(y, s);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(x, by - 30 * k * s + bob, dw * 0.55, '#be96ff', (0.04 + 0.02 * Math.sin(now * 0.5 + f.ph)) * dim);
    ctx.restore();
    reflect(L, x - ax, by + 2 * k * s, dw, dh, now + f.ph, 0.22 * dim, 0.55, 1.3, h); // 花はほぼ左右対称なので、映りは返さない
    const B = blurred(L, dw, dh, bl);
    lamp.spots.push({
      x,
      y: by + bob,
      r: dw * 0.42,
      fh: dh * 0.55,
      col: '#be96ff',
      ph: f.ph,
      a: near ? 0.45 : 0.8, // 手前の大きな花は目立ちすぎないよう弱く
      img: B.c,
      tx: x,
      ty: by + bob,
      rot: tilt,
      flip: f.flip,
      ix: -ax - B.pad,
      iy: top - by - bob - B.pad
    });
    ctx.save();
    ctx.globalAlpha = dim;
    ctx.translate(x, by + bob);
    ctx.rotate(tilt);
    if (f.flip) ctx.scale(-1, 1);
    ctx.drawImage(B.c, -ax - B.pad, top - by - bob - B.pad);
    ctx.restore();
    // 花の芯から昇る紫の光（真ん中の蓮と同じもの。粒の数・大きさ・昇る高さは花の見かけの大きさに比べる）
    const m = k * s,
      hx = (RISE[0] - LX) * m * (f.flip ? -1 : 1);
    rising(
      P,
      s,
      now,
      0,
      x + hx + Math.sin(tilt) * 75 * m,
      by + bob + (RISE[1] - LY) * m,
      m,
      Math.max(6, Math.round(RISE_N * k)),
      'p' + f.ph,
      dim
    );
  }
}
/* ---------- 池に浮かぶ小さな蓮で眠る妖精（飾り。2026-12-20 作者「メインの妖精よりも小さく、奥の蓮の花と同じぐらいのサイズで
   池に浮かび静かに眠る姿を挿入。淡い眠りに揺られている。メインの妖精と同じようにそれぞれの花から立ち上る淡い光」
   「各妖精の寝返りの GIF を生成してきたので、これに差し替えて。現在のサイズでいい。奥の妖精は光の立ち上る高さは花の 2 倍程度の高さ。
   もっと淡い光でゆっくりと。寝返りのタイミングはランダムで。四箇所に美しく配置して」） ---------- */
/* 絵は作者の GIF（色ごとに向こう向き away・こちら向き toward の寝返り。紫は toward だけ。design/fairy/sleepers/gif/）を
   tools/fairy_sleeper_cut.py が 1 コマずつ位置をそろえて切り抜き、30 コマを 1 枚に並べたもの（sleep_<色>_<向き>.webp。
   GIF の端で切れていた羽・花びらは道具が伸ばして丸く閉じてある）。0 コマ目が仰向け、最後のコマが寝返った姿。
   大きさ・置き方はほかの蓮（POND）と同じ考え: 見かけの大きさは根元の高さ y で遠近を掛け、r は蓮の幅（LBW×r）。u は窓の幅の割合、
   f は左右を返すか。真ん中の蓮と重なるなら外へずらす。揺れはほかの蓮よりゆっくり大きめ（眠りに揺られる）。
   寝返りは一人ずつ勝手な時に（SLEEP_T）。仰向け → どちらかの向きへ寝返り → しばらく眠る → 仰向けに戻る。
   向きを替えるときは、仰向けのコマを重ねて移してから寝返る（2 本の GIF で仰向けの姿が少し違うため） */
/* 置き場所は 10 の子の妖精の並び（2026-12-20 作者「このような配置にしよう」）に合わせる: 真ん中の蓮（司令役）を囲んで、
   緑（Haiku）＝左・真ん中の蓮と同じくらいの奥行き、青（Sonnet）＝右・少し奥、金（Opus S）＝手前・真ん中より左、紫（Fable）＝手前・右。
   手前ほど遠近で大きく見えるので、r を小さくして 4 人の見かけの大きさをそろえる。並びは奥から手前の順（重なったとき手前が上に）。
   focus はピントを合わせる（ぼかさない。2026-12-20 作者「青と紫の妖精のピントを合わせて、他の妖精と同じぐらいの解像度に」「金の妖精もピントを合わせて」） */
const SLEEPERS = [
  // 赤（2026-12-20 作者「奥の葉と真ん中の妖精の間ぐらい、奥の蓮の花よりに赤い妖精を配置する」）。奥の左の蓮（POND[0]）と真ん中の蓮の間なので、
  // 窓の幅の割合 u ではなく、真ん中の蓮の根元からの景色の px（dx）で置く（窓の形が変わっても 2 つの花の間に来るように）
  { n: 'red', dx: -150, y: 368, r: 0.38, f: 0, ph: 4.4, focus: 1 }, // 奥・真ん中の左うしろ
  { n: 'blue', dx: 195, y: 382, r: 0.31, f: 1, ph: 5.1, focus: 1, solid: 1 }, // 右・少し奥（2026-12-20 作者「青い妖精の頭が、水面に映るランタンの光の筋の線上ぐらいに」「もう少し右」「一回り小さく」。真ん中の蓮から押し出されないよう dx で置く）
  { n: 'green', u: 0.22, y: 408, r: 0.28, f: 0, ph: 0.9 }, // 左
  { n: 'purple', u: 0.77, y: 440, r: 0.22, f: 1, ph: 3.6, focus: 1 }, // 手前・右
  { n: 'gold', u: 0.39, y: 470, r: 0.18, f: 0, ph: 2.3, focus: 1 } // 手前・真ん中より左（真ん中の数字にかからない所まで）
];
const SLEEP_T = {
  sleep: [40, 160], // 仰向けで眠る秒（この間のどこか）
  rest: [30, 100], // 寝返った姿で眠る秒
  roll: 4.8, // 寝返り 1 回の秒（GIF は 3 秒。眠りの中なのでゆっくり）
  swap: 1.6 // 寝返る向きを替えるとき、仰向けの姿を重ねて移す秒
};
/* たまに目を覚まして魔法を使い、また眠る（2026-12-20 作者「たまに目を覚まし、魔法を発動する。そしてまた眠る。
   仰向けの時にたまに発動する。仰向けの時とスムーズに動画を繋げるようにする。緑の妖精の花びらや葉は水面に落ちて浮かび静かに消える」）。
   仰向けで眠り終えたとき、p の割合で寝返りの代わりに: 仰向けの姿を魔法の GIF の 0 コマ目（同じ仰向け）へ重ねて移す（swap）→
   ゆっくり起きて腕を上げる（wake。GIF を前へ）→ 魔法を放つ（cast。最後の数コマを行き来）→ 横になって眠る（doze。GIF を逆に）→
   寝返りの GIF の仰向けへ重ねて戻す（swap）。光の粒・緑の花びらと葉は、切り抜きで外れるので sleepFx が描く */
/* 2026-12-20 から、池の妖精は自分だけでは魔法を使わない（p: 0）。真ん中の妖精が魔法を放つと、順々に続く（CHAIN。sleepCall） */
const MAGIC = { p: 0, wake: 7, cast: 4.5, doze: 7.5, loop: 8 }; // loop＝cast で行き来する最後のコマの数
const lighten = (hex, t) => {
  const v = parseInt(hex.slice(1), 16),
    c = [v >> 16, (v >> 8) & 255, v & 255].map(x => Math.round(x + (255 - x) * t));
  return '#' + c.map(x => x.toString(16).padStart(2, '0')).join('');
};
const rnd = ([a, b]) => a + Math.random() * (b - a);
const easeIO = u => u * u * (3 - 2 * u);
/* 周りの妖精（池の大人と子ども）を、水面の暗さと夜霧になじませる（2026-12-20 作者「周りの妖精の輝度・コントラストを抑制。
   水面の暗さと夜霧に溶け込ませ、自然な奥行き」）。絵を作り直すときだけ掛ける（毎フレームは掛けない） */
const POND_TONE = 'brightness(0.86) contrast(0.85) saturate(0.9)';
function pondVeil(g, W, H) {
  g.globalCompositeOperation = 'source-atop'; // 夜霧の色を薄く重ねる
  g.fillStyle = 'rgba(14,24,36,0.14)';
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
}
/* 一人ずつの寝返りの様子: ph＝'sleep'|'swap'|'roll'|'rest'|'back'、t＝その段の経った秒、dur＝その段の長さ、c＝今の GIF の番号、nc＝次の GIF */
const sleepSt = new Map();
function sleepTick(n, S, dt) {
  let o = sleepSt.get(n);
  if (!o) {
    o = { ph: 'sleep', t: 0, dur: rnd([8, 120]), c: Math.floor(Math.random() * S.clips.length), nc: 0 }; // 始めはばらばらに
    sleepSt.set(n, o);
  }
  o.t += dt;
  if (o.t < o.dur) return o;
  o.t = 0;
  const M = S.clips.length; // 魔法の GIF の番号
  if (o.ph === 'sleep' && S.magic && (o.wantMagic || Math.random() < MAGIC.p)) {
    o.wantMagic = false;
    Object.assign(o, { ph: 'mswap', dur: SLEEP_T.swap, nc: M });
  } else if (o.ph === 'mswap') Object.assign(o, { ph: 'wake', dur: MAGIC.wake });
  else if (o.ph === 'wake') Object.assign(o, { ph: 'cast', dur: MAGIC.cast });
  else if (o.ph === 'cast') Object.assign(o, { ph: 'doze', dur: MAGIC.doze });
  else if (o.ph === 'doze') Object.assign(o, { ph: 'mback', dur: SLEEP_T.swap });
  else if (o.ph === 'mback') Object.assign(o, { ph: 'sleep', dur: rnd(SLEEP_T.sleep) });
  else if (o.ph === 'back' && o.wantMagic)
    Object.assign(o, { ph: 'sleep', dur: 0.8 }); // 呼ばれて仰向けに戻った → すぐ目を覚ます
  else if (o.ph === 'sleep') {
    o.nc = Math.floor(Math.random() * S.clips.length);
    if (o.nc !== o.c) Object.assign(o, { ph: 'swap', dur: SLEEP_T.swap });
    else Object.assign(o, { ph: 'roll', dur: SLEEP_T.roll });
  } else if (o.ph === 'swap') Object.assign(o, { ph: 'roll', dur: SLEEP_T.roll, c: o.nc });
  else if (o.ph === 'roll') Object.assign(o, { ph: 'rest', dur: o.wantMagic ? 1.5 : rnd(SLEEP_T.rest) });
  else if (o.ph === 'rest') Object.assign(o, { ph: 'back', dur: SLEEP_T.roll });
  else Object.assign(o, { ph: 'sleep', dur: rnd(SLEEP_T.sleep) });
  return o;
}
/* 真ん中の妖精に呼ばれて、魔法を使う（仰向けならすぐ。寝返った姿で眠っていれば仰向けに戻ってから。寝返りの途中は終わってから。
   もう魔法の最中なら何もしない） */
const MAGIC_PH = new Set(['mswap', 'wake', 'cast', 'doze', 'mback']);
function sleepCall(n) {
  const o = sleepSt.get(n);
  if (!o || !SLEEP[n] || !SLEEP[n].magic || MAGIC_PH.has(o.ph)) return;
  o.wantMagic = true;
  if (o.ph === 'sleep' || o.ph === 'rest') o.t = o.dur;
}
/* 今描くコマ: [[GIF の番号, コマの番号, 重ねる濃さ], …]（コマの間は前後の 2 コマを重ねてなめらかに） */
function sleepFrames(o, S) {
  const last = S.n - 1,
    at = (c, p) => {
      const i = Math.min(last - 1, Math.floor(p)),
        u = p - i;
      return u < 0.02
        ? [[c, i, 1]]
        : [
            [c, i, 1],
            [c, i + 1, u]
          ];
    };
  if (o.ph === 'sleep') return [[o.c, 0, 1]];
  if (o.ph === 'rest') return [[o.c, last, 1]];
  const M = S.clips.length,
    u = Math.min(1, o.t / o.dur);
  if (o.ph === 'mswap')
    return [
      [o.c, 0, 1],
      [M, 0, easeIO(u)]
    ];
  if (o.ph === 'mback')
    return [
      [M, 0, 1],
      [o.c, 0, easeIO(u)]
    ];
  if (o.ph === 'wake') return at(M, easeIO(u) * last);
  if (o.ph === 'doze') return at(M, (1 - easeIO(u)) * last);
  if (o.ph === 'cast') return at(M, last - (MAGIC.loop - 1) * 0.5 * (1 - Math.cos(o.t * 1.1))); // 最後の数コマをゆっくり行き来
  if (o.ph === 'swap')
    return [
      [o.c, 0, 1],
      [o.nc, 0, easeIO(o.t / o.dur)]
    ];
  const e = easeIO(Math.min(1, o.t / o.dur));
  return at(o.c, (o.ph === 'roll' ? e : 1 - e) * last);
}
/* 一人ぶんの今のコマの絵（1 コマの大きさ）と、ぼかして縮めた絵。コマや大きさが変わったときだけ作り直す */
const sleepCv = new Map();
function sleepImg(n, S, fr, dw, dh, b) {
  let e = sleepCv.get(n);
  if (!e) sleepCv.set(n, (e = { c: off(S.w, S.h), key: '', bkey: '', b: null, pad: 0 }));
  const key = fr.map(([c, i, a]) => c + ':' + i + ':' + Math.round(a * 32)).join('|');
  if (key !== e.key) {
    const g = e.c.getContext('2d');
    g.clearRect(0, 0, S.w, S.h);
    for (const [c, i, a] of fr) {
      const im = IMG[`sleep_${n}_${S.all[c]}`];
      if (!im) continue;
      g.globalAlpha = a;
      g.drawImage(im, (i % S.cols) * S.w, Math.floor(i / S.cols) * S.h, S.w, S.h, 0, 0, S.w, S.h);
    }
    g.globalAlpha = 1;
    e.key = key;
    e.bkey = '';
  }
  const W = Math.max(1, Math.round(dw)),
    H = Math.max(1, Math.round(dh)),
    bq = Math.round(b * 4) / 4,
    bkey = W + 'x' + H + ':' + bq;
  if (bkey !== e.bkey) {
    e.pad = Math.ceil(bq * 3) + 1;
    if (!e.b || e.b.width !== W + e.pad * 2 || e.b.height !== H + e.pad * 2) e.b = off(W + e.pad * 2, H + e.pad * 2);
    const g = e.b.getContext('2d');
    g.clearRect(0, 0, e.b.width, e.b.height);
    g.filter = (bq > 0 ? 'blur(' + bq + 'px) ' : '') + POND_TONE;
    g.imageSmoothingQuality = 'high'; // 大きく縮めるので、細かい所（顔・羽の筋）がつぶれないように
    g.drawImage(e.c, e.pad, e.pad, W, H);
    g.filter = 'none';
    pondVeil(g, e.b.width, e.b.height);
    e.bkey = bkey;
    e.ver = (e.ver || 0) + 1;
  }
  return e;
}
/* near＝真ん中の蓮より手前の分だけ描く（false なら奥の分）。dt＝前のコマからの秒（寝返りを進めるのは奥の分を描くときだけ） */
/* 絵と同じ形の黒い影（solid の妖精用）。E＝sleepImg の絵。絵が変わったとき（ver）だけ作り直す */
function solidShadow(E) {
  const img = E.b;
  let c = E.shadow;
  if (c && E.shadowVer === E.ver) return c;
  if (!c || c.width !== img.width || c.height !== img.height) c = E.shadow = off(img.width, img.height);
  E.shadowVer = E.ver;
  const g = c.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#04080c';
  g.fillRect(0, 0, c.width, c.height);
  return c;
}
function sleepers(G, w, h, now, near, dt) {
  const { s, P } = G,
    [m0] = P(LOTUS[0], 0),
    [m1] = P(LOTUS[2], 0);
  for (const f of SLEEPERS) {
    const S = SLEEP[f.n];
    if (!S) continue;
    if (!near) sleepFxTick(f.n, S, sleepTick(f.n, S, dt), dt);
    if (f.y > LY !== near || !IMG[`sleep_${f.n}_${S.clips[0]}`]) continue;
    const k = pondK(f.y),
      dw0 = LBW * f.r * k * s, // 蓮の幅（画面の px）
      q = dw0 / S.lw,
      dw = S.w * q,
      dh = S.h * q,
      ax = S.base[0] * q, // 絵の左はしから根元までの横の長さ
      ay = S.base[1] * q; // 絵の上はしから根元（水面）までの高さ
    let x = f.dx !== undefined ? P(LX + f.dx, f.y)[0] : f.u * w;
    // 真ん中の蓮と同じくらいの奥行きなら、蓮と重ならないよう外へ。ずっと手前なら、真ん中の数字（CPU）にかからないよう外へ
    if (f.dx !== undefined) {
      // 置く場所を決めてあるので、外へずらさない
    } else if (f.y < LY + 40) {
      if (x + dw0 * 0.55 > m0 && x - dw0 * 0.55 < m1) x = x < (m0 + m1) / 2 ? m0 - dw0 * 0.55 : m1 + dw0 * 0.55;
    } else {
      const gap = w / 2 - 90;
      x = x < w / 2 ? Math.min(x, gap - dw0 * 0.4) : Math.max(x, w - gap + dw0 * 0.4);
    }
    // 眠りに揺られる: ゆっくりした浮き沈みと傾き、横への漂い（ほかの蓮より周期を長く）
    const bob = (Math.sin(now * 0.42 + f.ph) * 1.8 + Math.sin(now * 0.19 + f.ph * 2) * 1.1) * k * s,
      drift = (Math.sin(now * 0.13 + f.ph * 1.3) * 3 + Math.sin(now * 0.33 + f.ph * 3) * 0.8) * k * s,
      tilt = Math.sin(now * 0.29 + f.ph) * 0.03 + Math.sin(now * 0.71 + f.ph * 2) * 0.008,
      [, by] = P(0, f.y);
    x += drift;
    if (x + dw < 0 || x - dw > w || by - dh > h) continue;
    const dim = 0.85,
      col = S.col,
      fh = dw0 * 0.42, // 花の高さ（蓮の幅の 0.42 くらい）
      [rx, ry] = [(S.rise[0] - S.base[0]) * q * (f.f ? -1 : 1), (S.rise[1] - S.base[1]) * q],
      E = sleepImg(f.n, S, sleepFrames(sleepSt.get(f.n), S), dw, dh, f.focus ? 0 : pondBlur(f.y, s) * 0.5); // 眠る顔が見えるよう、ぼかしはほかの蓮の半分（focus はぼかさない）
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const mg = magicAmt(sleepSt.get(f.n));
    lamp.spots.push({
      x: x + rx * 0.5,
      y: by + bob,
      r: dw0 * 0.55,
      fh,
      col,
      ph: f.ph,
      a: 1,
      img: E.b,
      tx: x,
      ty: by + bob,
      rot: tilt,
      flip: f.f,
      ix: -ax - E.pad,
      iy: -ay - E.pad
    });
    glow(x + rx * 0.5, by - fh * 0.45 + bob, dw0 * 0.6, col, (0.025 + 0.015 * Math.sin(now * 0.3 + f.ph)) * dim * (1 + 2.5 * mg));
    // 魔法の最中は、蓮の花の下（水面）の光が少し強くなる（2026-12-20 作者「魔法を使う時、蓮の花の下の光が少し強くなる。
    // 真ん中の妖精のように少し明るく照らされる」）。魔法の強さ mg（起きる途中から強まり、眠り始めると弱まる）に合わせる
    // 2026-12-20 作者「他の妖精が魔法を使うときも、花びらがもう少し発光して妖精が明るく照らされるように」: 下の光を強め、
    // 花びら全体を包む光（花の高さの真ん中あたり）を足す
    if (mg > 0.01) {
      glow(x + rx * 0.4, by + bob - fh * 0.08, dw0 * 0.85, lighten(col, 0.3), (0.17 + 0.03 * Math.sin(now * 1.3 + f.ph)) * mg);
      glow(x + rx * 0.4, by + bob, dw0 * 0.45, '#fff4e0', 0.12 * mg);
      glow(x + rx * 0.45, by + bob - fh * 0.4, dw0 * 0.7, lighten(col, 0.55), 0.09 * mg);
    }
    ctx.restore();
    // 水面の映り（左右を返す花は、映りも返す）
    ctx.save();
    if (f.f) {
      ctx.translate(2 * x, 0);
      ctx.scale(-1, 1);
    }
    reflect(E.c, x - ax, by + 2 * k * s, dw, dh, now + f.ph, 0.2 * dim, 0.5, 1.3, h);
    ctx.restore();
    // 花の芯から立ち上る淡い光: 水面から花の高さの 2 倍くらいまで、ゆっくり昇って薄れる（花に隠れて上に出てから見える）
    const cx0 = x + rx + Math.sin(tilt) * ry,
      cy0 = by + bob + ry;
    rising(P, s, now, 0, cx0, cy0, k * s * 1.2, 12, 's' + f.n, 0.75, {
      cols: [col, lighten(col, 0.35), lighten(col, 0.75)],
      H: fh * 2 + ry,
      slow: 1.8
    });
    ctx.save();
    ctx.globalAlpha = dim;
    ctx.translate(x, by + bob);
    ctx.rotate(tilt);
    if (f.f) ctx.scale(-1, 1);
    if (f.solid) {
      // 後ろ（灯籠の光の筋）が透けないよう、黒い影を敷いてから描く（2026-12-20 作者「ランタンが付いている時に青い妖精に光がかからないように」）
      const k2 = solidShadow(E);
      ctx.globalAlpha = 1;
      ctx.drawImage(k2, -ax - E.pad, -ay - E.pad);
      ctx.globalAlpha = dim;
    }
    ctx.drawImage(E.b, -ax - E.pad, -ay - E.pad);
    const mg2 = magicAmt(sleepSt.get(f.n));
    if (mg2 > 0.01) {
      // 下からの光に照らされて、妖精と花が少し明るくなる（同じ絵を光として薄く足す。水面になじませた暗さを魔法の間だけ戻す）
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = dim * 0.55 * mg2;
      ctx.drawImage(E.b, -ax - E.pad, -ay - E.pad);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = dim;
    }
    if (S.flame) sleepFlame(f.n, S, sleepSt.get(f.n), dw, dh, ax, ay, q, dim, now);
    ctx.restore();
    sleepFxDraw(f.n, x, by + bob, dw0, f.f ? -1 : 1, now);
  }
}
/* ---------- 奥の森を飛ぶ、ごく小さな精霊（飾り。2026-12-20 作者「極々小さい精霊。奥の森や岩場をゆっくりと飛んでいる。
   魔法を使う時は近くの岩場や茂みに留まり魔法を見ている。ゆっくり光の尾を引き、尾はゆっくり消えていく。飛び方はランダム。
   手前には来ず奥を飛んでいるが、木の陰・奥行きによる遠近感を計算して大きさを調整する。明るくなりすぎないようにする。
   画面に多くなりすぎないようにランダムで出現、ふわりと消えたり、ふわりと現れるようにする」） ---------- */
/* 絵は作者の 1 枚の絵（design/fairy/spirits/src.webp）の 8 体の頭だけを tools/fairy_spirit_cut.py が切り抜いたもの
   （spirits.webp・spirits_spots.js）。見本の尾は形が決まっているので使わず、飛んだ跡に光の点を残して尾にする（SP.trail 秒で消える）。
   場所は景色の px。飛ぶのは向こう岸の森と茂みの帯（SP.y）だけで、池の手前には来ない。奥行き z（0＝奥〜1＝やや手前）で
   大きさ・明るさ・速さを変え（遠いほど小さく暗くゆっくり）、低い所を飛ぶほど手前（向こう岸の水際に近い）とする。
   木の陰: 茂みの中を通るときは、ゆっくり変わる模様（時刻と場所で決まる）で薄くなって、葉の向こうに隠れたように見せる。
   同時に飛ぶのは SP.max 体まで。SP.gap 秒おきくらいにふわりと現れ、SP.life 秒ほど飛んで、ふわりと消える。
   魔法（真ん中の妖精か池の妖精）の最中は、近くの茂みや岩場（SP_PERCH）へゆっくり寄って留まり、小さく浮き沈みして見ている */
const SP = {
  max: 3,
  gap: [7, 22], // 次が現れるまでの秒
  life: [35, 80], // 飛ぶ秒
  fade: 3.5, // 現れる・消える秒
  trail: 5, // 尾が消えるまでの秒
  y: [175, 300], // 飛ぶ高さの帯（景色の px）。下の端（300）が向こう岸の水際の少し上
  size: 11, // 頭の大きさ（景色の px。奥行き z で 0.55〜1 倍）
  speed: 9 // 速さ（景色の px/秒。奥行きで 0.6〜1 倍）
};
// 魔法を見ている間に留まる、向こう岸の茂みと岩場（景色の px）
const SP_PERCH = [
  [62, 252],
  [112, 284],
  [196, 292],
  [236, 300],
  [258, 270],
  [536, 296],
  [566, 288],
  [604, 252],
  [652, 232],
  [690, 292],
  [740, 268]
];
const spirits = { list: [], wait: 4 + Math.random() * 6, seq: 0 },
  spGlow = new Map();
/* 尾の光の点の絵（色ごとに 1 枚。毎回グラデーションを作らない） */
function spDot(col) {
  let c = spGlow.get(col);
  if (!c) {
    c = off(32, 32);
    const g = c.getContext('2d'),
      gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, rgba(lighten(col, 0.5), 1));
    gr.addColorStop(0.25, rgba(col, 0.55));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    spGlow.set(col, c);
  }
  return c;
}
const spMagic = () => !!bed.mg || chain.i >= 0 || [...sleepSt.values()].some(o => MAGIC_PH.has(o.ph));
function spSpawn(x0, x1) {
  const names = Object.keys(SPIRIT).filter(n => !spirits.list.some(e => e.n === n)),
    z = Math.random();
  spirits.list.push({
    n: names[Math.floor(Math.random() * names.length)],
    id: spirits.seq++,
    z,
    x: x0 + Math.random() * (x1 - x0),
    y: SP.y[0] + (SP.y[1] - SP.y[0]) * (0.25 + 0.75 * Math.random()),
    a: Math.random() * 6.28, // 進む向き（ゆっくり曲がる）
    t: 0,
    life: rnd(SP.life),
    vx: 0,
    vy: 0,
    dir: 1,
    perch: null,
    trail: [],
    tt: 0
  });
}
/* 飛ばす（dt 秒）。x0〜x1 は今の窓に見えている景色の横の範囲 */
function spTick(dt, x0, x1, now) {
  const magic = spMagic();
  spirits.wait -= dt;
  if (spirits.wait <= 0) {
    spirits.wait = rnd(SP.gap);
    if (spirits.list.length < SP.max && !magic) spSpawn(x0 + 20, x1 - 20);
  }
  for (const e of spirits.list) {
    if (!magic || e.t < e.life) e.t += dt; // 魔法を見ている間は、飛ぶ時間を進めない（見ている途中で消えない）
    const k = 0.6 + 0.4 * e.z,
      sp = SP.speed * k;
    let ax, ay;
    if (magic) {
      // 近くの茂み・岩場へ寄って留まる（ほかの精霊と同じ所なら少しずらす）
      if (!e.perch) {
        const [px, py] = SP_PERCH.reduce((b, p) => (Math.hypot(p[0] - e.x, p[1] - e.y) < Math.hypot(b[0] - e.x, b[1] - e.y) ? p : b));
        e.perch = [px + (hash('pp' + e.id) - 0.5) * 16, py - 6 - hash('pq' + e.id) * 10];
      }
      const dx = e.perch[0] - e.x + Math.sin(now * 0.7 + e.id) * 2,
        dy = e.perch[1] - e.y + Math.sin(now * 1.1 + e.id * 2) * 1.5,
        d = Math.hypot(dx, dy);
      ax = (dx / Math.max(d, 1)) * Math.min(sp, d * 0.6);
      ay = (dy / Math.max(d, 1)) * Math.min(sp, d * 0.6);
    } else {
      e.perch = null;
      // 気ままに曲がる（ゆっくり変わる 2 つの波で向きを揺らす）。帯や窓の外へ出そうなら内へ向ける
      e.a += (Math.sin(now * 0.31 + e.id * 1.7) * 0.6 + Math.sin(now * 0.13 + e.id * 3.1) * 0.5) * dt;
      ax = Math.cos(e.a) * sp;
      ay = Math.sin(e.a) * sp * 0.55;
      if (e.y < SP.y[0]) ay += (SP.y[0] - e.y) * 0.15;
      if (e.y > SP.y[1]) ay -= (e.y - SP.y[1]) * 0.15;
      if (e.x < x0 + 20) ax += (x0 + 20 - e.x) * 0.1;
      if (e.x > x1 - 20) ax -= (e.x - x1 + 20) * 0.1;
    }
    // 速さはゆっくり追いつく（ふわりと曲がる）
    const kv = 1 - Math.exp(-dt * 0.8);
    e.vx += (ax - e.vx) * kv;
    e.vy += (ay - e.vy) * kv;
    e.x += e.vx * dt;
    e.y += e.vy * dt + Math.sin(now * 1.3 + e.id) * 0.6 * dt; // 小さく浮き沈み
    if (Math.abs(e.vx) > 0.8) e.dir = e.vx > 0 ? 1 : -1;
    // 尾の点を残す（約 0.07 秒ごと）。点は少しだけ散らす
    e.tt += dt;
    if (e.tt > 0.07) {
      e.tt = 0;
      e.trail.push([e.x + (Math.random() - 0.5) * 1.2, e.y + (Math.random() - 0.5) * 1.2, now, Math.random()]);
    }
    while (e.trail.length && now - e.trail[0][2] > SP.trail) e.trail.shift();
  }
  // 飛び終えて尾も消えたら外す
  spirits.list = spirits.list.filter(e => e.t < e.life + SP.fade || e.trail.length);
}
function spDraw(G, w, h, now) {
  if (!IMG.spirits) return;
  const { s, P } = G;
  ctx.save();
  for (const e of spirits.list) {
    const S = SPIRIT[e.n],
      k = 0.55 + 0.45 * e.z, // 遠いほど小さく
      far = 0.7 + 0.3 * e.z, // 遠いほど暗く
      gone = e.t > e.life + SP.fade,
      fin = Math.min(1, e.t / SP.fade) * (gone ? 0 : Math.min(1, (e.life + SP.fade - e.t) / SP.fade)),
      // 木の陰（茂みの中を通るときに葉の向こうへ隠れる）: 場所と時刻でゆっくり変わる模様で薄くする
      leaf =
        0.5 +
        0.5 *
          Math.min(
            1,
            Math.max(
              0,
              0.55 + 0.5 * Math.sin(e.x * 0.045 + now * 0.05) * Math.sin(e.y * 0.06 - e.x * 0.02 + e.id) + 0.25 * Math.sin(now * 0.2 + e.id)
            )
          ),
      ease = fin * fin * (3 - 2 * fin);
    // 尾: 古い点ほど小さく薄く（ゆっくり消える）
    ctx.globalCompositeOperation = 'lighter';
    const dot = spDot(S.col);
    for (const [tx, ty, t0, r] of e.trail) {
      const u = (now - t0) / SP.trail,
        al = Math.pow(1 - u, 1.6) * 0.4 * far * leaf * (gone ? 1 : 0.4 + 0.6 * ease),
        rr = (2 + 2 * (1 - u)) * k * s * (0.7 + 0.6 * r);
      if (al < 0.004) continue;
      const [qx, qy] = P(tx, ty + u * 3); // 尾はわずかに沈みながら消える
      if (qx < -10 || qx > w + 10 || qy < -10 || qy > h + 10) continue;
      ctx.globalAlpha = al;
      ctx.drawImage(dot, qx - rr, qy - rr, rr * 2, rr * 2);
    }
    if (ease <= 0.01) continue;
    // 頭: 芯のまわりの淡い光と、絵（ふわりと現れるときは小さく薄く）
    const [x, y] = P(e.x, e.y),
      sz = SP.size * k * s * (0.7 + 0.3 * ease),
      q = sz / S.box[3],
      W = S.box[2] * q,
      H = S.box[3] * q,
      flip = S.face && S.face !== e.dir ? -1 : 1;
    ctx.globalAlpha = 0.35 * far * leaf * ease;
    ctx.drawImage(dot, x - sz * 1.1, y - sz * 1.1, sz * 2.2, sz * 2.2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.92 * far * leaf * ease;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flip, 1);
    ctx.drawImage(IMG.spirits, S.box[0], S.box[1], S.box[2], S.box[3], -S.core[0] * q, -S.core[1] * q, W, H);
    ctx.restore();
  }
  ctx.restore();
}
/* 確かめ用：_debugSpirit.spawn() ですぐ 1 体出す。state() で今の様子 */
export const _debugSpirit = {
  spawn: () => (spirits.wait = 0),
  state: () => spirits.list.map(e => ({ n: e.n, x: Math.round(e.x), y: Math.round(e.y), z: e.z, t: e.t, perch: e.perch }))
};
/* ---------- 池に浮かぶ子どもの妖精（飾り。2026-12-20 作者「子どもを水面に浮かべる。赤緑黄紫青の大人たちの半分程度のサイズ。
   配置は良いように浮かべて」） ---------- */
/* 絵は作者の 1 枚の絵（design/fairy/kids/src.webp）を tools/fairy_kids_cut.py が 5 人に切り分けたもの（kids.webp・kids_spots.js）。
   緑と金は葉の上、紫・青・桃は小さな蓮の上で眠る。動かない絵なので、寝返りも魔法もせず、ゆっくり揺られて静かに眠るだけ。
   置き場所は赤（SLEEPERS）と同じく、真ん中の蓮の根元からの景色の px（dx）と根元の高さ y。大人や葉・蓮・真ん中の数字（CPU）と
   重ならない、水面の空いた所に散らす（奥 2 人・手前 3 人）。a は見かけの葉・蓮の幅（LBW×a。大人の蓮は約 0.32 なので、その半分くらい。
   遠くの子は少し小さく）。f は左右を返すか */
const CHILDREN = [
  { n: 'peach', dx: 420, y: 350, a: 0.15, f: 1, ph: 0.7 }, // 奥・右の端
  { n: 'purple', dx: -400, y: 364, a: 0.16, f: 0, ph: 2.1 }, // 奥・左（左の端の蓮と緑の間）
  { n: 'gold', dx: 350, y: 412, a: 0.19, f: 1, ph: 3.3 }, // 右
  { n: 'green', dx: -275, y: 470, a: 0.2, f: 0, ph: 4.6 }, // 手前・左
  { n: 'blue', dx: 150, y: 482, a: 0.18, f: 1, ph: 5.8 } // 手前・右（真ん中の数字の右）
];
const childCache = new Map();
/* n の子を幅 W・高さ H で描いた絵（大きさが変わったときだけ作り直す） */
function childImg(n, W, H) {
  const key = n + ':' + W + 'x' + H;
  let c = childCache.get(key);
  if (!c) {
    const [sx, sy, sw, sh] = KID[n].box;
    c = off(W, H);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.filter = POND_TONE;
    g.drawImage(IMG.kids, sx, sy, sw, sh, 0, 0, W, H);
    g.filter = 'none';
    pondVeil(g, W, H);
    if (childCache.size > 30) childCache.clear();
    childCache.set(key, c);
  }
  return c;
}
/* near＝真ん中の蓮より手前の分だけ描く（false なら奥の分） */
function children(G, w, h, now, near) {
  if (!IMG.kids) return;
  const { s, P } = G;
  for (const f of CHILDREN) {
    const K = KID[f.n];
    if (!K || f.y > LY !== near) continue;
    const q = (LBW * f.a * s) / K.lw, // 絵の px → 画面の px
      W = Math.max(2, Math.round(K.box[2] * q)),
      H = Math.max(2, Math.round(K.box[3] * q)),
      ax = K.base[0] * q,
      ay = K.base[1] * q,
      k = pondK(f.y),
      [x0, by] = P(LX + f.dx, f.y),
      // 大人よりも小さく速めに揺れる（小さな葉や蓮は波を受けやすい）
      bob = (Math.sin(now * 0.5 + f.ph) * 1.4 + Math.sin(now * 0.23 + f.ph * 2) * 0.8) * k * s,
      x = x0 + (Math.sin(now * 0.15 + f.ph * 1.3) * 2.4 + Math.sin(now * 0.37 + f.ph * 3) * 0.7) * k * s,
      tilt = Math.sin(now * 0.33 + f.ph) * 0.035 + Math.sin(now * 0.79 + f.ph * 2) * 0.01;
    if (x + W < 0 || x - W > w || by - H > h) continue;
    const c = childImg(f.n, W, H),
      dim = 0.82,
      breath = 1 + 0.008 * Math.sin(now * 1.1 + f.ph * 2); // 寝息（ごく小さくふくらむ）
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(x, by - H * 0.35 + bob, K.lw * q * 0.6, K.col, (0.03 + 0.015 * Math.sin(now * 0.35 + f.ph)) * dim);
    ctx.restore();
    ctx.save();
    if (f.f) {
      ctx.translate(2 * x, 0);
      ctx.scale(-1, 1);
    }
    reflect(c, x - ax, by + 1.5 * k * s, W, H, now + f.ph, 0.2 * dim, 0.5, 1.3, h);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = dim;
    ctx.translate(x, by + bob);
    ctx.rotate(tilt);
    ctx.scale(f.f ? -1 : 1, breath);
    ctx.drawImage(c, -ax, -ay);
    ctx.restore();
  }
}
/* 赤の手のひらの炎（2026-12-20 作者「赤い妖精の手のひらの炎は、少しだけ上に上がって消えてください」）。
   魔法の絵（sleep_red_magic）は炎を消して周りの色で埋めてあり、炎だけの絵（sleep_red_flame。同じ並び）を上に重ねる。
   起きて灯す間（wake）と放つ間（cast）は GIF のとおり手のひらで燃え、横になり始める（doze）と、炎だけが揺らめきながら
   少し（蓮の幅の 0.16 くらい）昇って、小さくなりながら消える（FLAME_UP 秒）。眠りに戻る間の絵には炎が無い。
   ctx は妖精の絵の置き方（根元が原点・傾き・左右の返し）のまま呼ぶ */
const FLAME_UP = 2.2;
function sleepFlame(n, S, o, dw, dh, ax, ay, q, dim, now) {
  const im = IMG[`sleep_${n}_flame`],
    M = S.clips.length;
  if (!im || !o) return;
  let fr,
    up = 0,
    a = 1;
  if (o.ph === 'wake' || o.ph === 'cast') fr = sleepFrames(o, S).filter(([c]) => c === M);
  else if (o.ph === 'doze' && o.t < FLAME_UP) {
    const u = o.t / FLAME_UP,
      last = S.n - 1;
    fr = [[M, Math.round(last - (MAGIC.loop - 1) * 0.5 * (1 - Math.cos(now * 1.7))), 1]]; // 昇る間も揺らめく
    up = 1 - Math.pow(1 - u, 2);
    a = Math.pow(1 - u, 1.6);
  } else return;
  const [fx, fy] = [(S.flame[0] - S.base[0]) * q, (S.flame[1] - S.base[1]) * q],
    sc = 1 - 0.45 * up;
  ctx.save();
  ctx.translate(fx, fy - up * S.lw * q * 0.16);
  ctx.scale(sc, sc);
  ctx.translate(-fx, -fy);
  for (const [, i, al] of fr) {
    ctx.globalAlpha = dim * a * al;
    ctx.drawImage(im, (i % S.cols) * S.w, Math.floor(i / S.cols) * S.h, S.w, S.h, -ax, -ay, dw, dh);
  }
  ctx.restore();
}
/* ---------- 目を覚ました妖精の魔法（飾り） ---------- */
/* 魔法の強さ 0〜1: 起き上がる途中から強まり、放つ間は 1、横になり始めると弱まる */
function magicAmt(o) {
  if (!o) return 0;
  const u = Math.min(1, o.t / o.dur),
    sm = v => easeIO(Math.max(0, Math.min(1, v)));
  if (o.ph === 'wake') return sm((u - 0.45) / 0.45);
  if (o.ph === 'cast') return 1;
  if (o.ph === 'doze') return 1 - sm(u / 0.45);
  return 0;
}
/* 魔法の GIF の今のコマの位置（小数。魔法の最中でなければ -1）。sleepFrames と同じ進み方 */
function magicPos(o, S) {
  if (!o) return -1;
  const last = S.n - 1,
    u = Math.min(1, o.t / o.dur);
  if (o.ph === 'wake') return easeIO(u) * last;
  if (o.ph === 'doze') return (1 - easeIO(u)) * last;
  if (o.ph === 'cast') return last - (MAGIC.loop - 1) * 0.5 * (1 - Math.cos(o.t * 1.1));
  return -1;
}
/* 粒は蓮の根元からの位置を、蓮の幅を 1 とした割合で持つ（dx は絵を返す前の向き。窓の大きさが変わってもついてくる）。
   光の粒（spark）: 手のあたりから湧いて、ふわりと広がりながら昇って瞬き、消える。
   緑の花びら（petal）と葉（leaf）: 手のあたりから舞い上がって、揺れながら落ち、蓮の手前の水面に着くと小さな波紋を立て、
   平たく浮かんでゆっくり漂い、静かに薄れて消える。
   2026-12-20 作者「緑の妖精の花びらは、元の画像をしっかりと描写し、ひらひらと舞い、ゆっくりと水面に落ち、広がり消えて」:
   GIF から切り出した花・花びら・葉の絵（sleep_green_petals。SLEEP.green.petals）を 1 枚ずつ、木の葉のように左右へ振れながら
   裏返り（横に縮む）、ゆっくり落とす。水面に着くと平たくなり、波紋とともに少し広がりながら薄れて消える。
   青（2026-12-20 作者「水面に手を入れたときに、青い光が波になり、少しだけ広がって消える」）: 魔法の GIF で手が水に入るコマ
   （SLEEP.blue.dip の 3 つ目）を通るたびに、指先の水面に青い光の輪（wave）を立て、少しだけ広げて消す */
const FX_MAX = 170,
  PETAL_COLS = ['#f9b8cc', '#fff3e2', '#ffe17a', '#dcbcff', '#ffd0dc'],
  LEAF_COLS = ['#8fd49a', '#74c286', '#a9e2a6'];
const sleepFxSt = new Map();
function sleepFxTick(n, S, o, dt) {
  let F = sleepFxSt.get(n);
  if (!F) sleepFxSt.set(n, (F = { ps: [], acc: 0, accP: 0 }));
  const amt = magicAmt(o),
    hx = (S.rise[0] - S.base[0]) / S.lw, // 手のあたり（花の芯の少し上）
    hy = (S.rise[1] - S.base[1]) / S.lw - 0.2,
    green = n === 'green',
    PT = green && S.petals && IMG.sleep_green_petals ? S.petals : null;
  // 青: 手が水に入るコマを通ったら、水面に光の輪
  if (S.dip) {
    const pos = magicPos(o, S);
    if (F.pos >= 0 && pos >= 0 && (F.pos - S.dip[2]) * (pos - S.dip[2]) <= 0 && F.pos !== pos)
      F.ps.push({ k: 'w', x: (S.dip[0] - S.base[0]) / S.lw, y: (S.dip[1] - S.base[1]) / S.lw, age: 0, life: 2.8 });
    F.pos = pos;
    // 魔法の最中は、まわりの水面のあちこちに小さな青い光の波紋がぽつぽつ立って広がる（2026-12-20 作者
    // 「青い妖精の魔法を発動した時、周りに青い光の波紋がポツポツポツポツと広がるように」）。蓮の下は避ける
    const amtW = magicAmt(o);
    if (amtW > 0) {
      F.accW = (F.accW || 0) + dt * amtW * 4.5;
      for (; F.accW >= 1; F.accW--) {
        let x, y;
        for (let k = 0; k < 6; k++) {
          x = (Math.random() - 0.5) * 1.5;
          y = -0.03 + Math.random() * 0.2;
          if (Math.abs(x) > 0.42 || y > 0.06) break;
        }
        F.ps.push({ k: 'r', x, y, age: 0, life: 1.3 + Math.random() * 0.9, sz: 0.6 + Math.random() * 0.6 });
      }
    }
  }
  if (amt > 0 && F.ps.length < FX_MAX) {
    F.acc += dt * amt * (green ? 13 : 30);
    for (; F.acc >= 1; F.acc--) {
      const a = Math.random() * 6.283,
        r = Math.random() * 0.12;
      F.ps.push({
        k: 's',
        x: hx + Math.cos(a) * r,
        y: hy + Math.sin(a) * r * 0.6,
        vx: (Math.random() - 0.5) * 0.22,
        vy: -0.05 - Math.random() * 0.16,
        age: 0,
        life: 1.6 + Math.random() * 1.8,
        ph: Math.random() * 6.283
      });
    }
    if (PT) {
      F.accP += dt * amt * 3.2;
      for (; F.accP >= 1; F.accP--)
        F.ps.push({
          k: 'f',
          i: Math.floor(Math.random() * PT.r.length),
          x: hx + (Math.random() - 0.5) * 0.22,
          y: hy + (Math.random() - 0.5) * 0.1,
          vx: (Math.random() - 0.5) * 0.16,
          vy: -0.06 - Math.random() * 0.08,
          age: 0,
          land: 0.02 + Math.random() * 0.12, // 着水する高さ（根元より手前）
          fl: 0,
          life: 4.5 + Math.random() * 2.5, // 水面で広がって消えるまでの秒
          sw: 0.03 + Math.random() * 0.03, // 左右に振れる幅（蓮の幅に対して）
          om: 1.3 + Math.random() * 0.8, // 振れる速さ
          tw: 1.8 + Math.random() * 1.6, // 裏返る速さ
          rot: (Math.random() - 0.5) * 1.2,
          ph: Math.random() * 6.283
        });
    } else if (green) {
      F.accP += dt * amt * 9;
      for (; F.accP >= 1; F.accP--) {
        const leaf = Math.random() < 0.3,
          side = Math.random() < 0.5 ? -1 : 1;
        F.ps.push({
          k: leaf ? 'l' : 'p',
          x: hx + (Math.random() - 0.5) * 0.16,
          y: hy + (Math.random() - 0.5) * 0.08,
          vx: side * (0.12 + Math.random() * 0.32),
          vy: -0.18 - Math.random() * 0.22,
          age: 0,
          land: 0.02 + Math.random() * 0.13, // 着水する高さ（根元より手前）
          fl: 0, // 着水してからの秒（0＝まだ舞っている）
          life: 6 + Math.random() * 5, // 浮かんでいる秒
          rot: Math.random() * 6.283,
          vr: (Math.random() - 0.5) * 5,
          col: leaf ? LEAF_COLS[Math.floor(Math.random() * LEAF_COLS.length)] : PETAL_COLS[Math.floor(Math.random() * PETAL_COLS.length)],
          sz: (leaf ? 0.03 : 0.022) * (0.75 + Math.random() * 0.5),
          ph: Math.random() * 6.283
        });
      }
    }
  }
  for (const p of F.ps) {
    p.age += dt;
    if (p.k === 'w' || p.k === 'r') continue;
    if (p.k === 'f') {
      if (!p.fl) {
        // 木の葉のように: はじめに少し舞い上がり、あとはゆっくり一定の速さで落ちる（左右の振れは描くときに足す）
        p.vy += (0.055 - p.vy) * 0.9 * dt;
        p.vx *= 1 - 0.7 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.vy > 0 && p.y >= p.land) {
          p.y = p.land;
          p.x += Math.sin(p.age * p.om + p.ph) * p.sw; // 振れた所で着く
          p.fl = 1e-6;
        }
      } else {
        p.fl += dt;
        p.x += (p.vx * 0.1 + Math.sin(p.fl * 0.4 + p.ph) * 0.003) * dt;
      }
      continue;
    }
    if (p.k === 's') {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 0.6 * dt;
      continue;
    }
    if (!p.fl) {
      // 舞って落ちる: 重さと空気の抵抗、左右に揺れる
      p.vy += 0.42 * dt;
      p.vx *= 1 - 0.9 * dt;
      p.vy *= 1 - 0.8 * dt;
      p.x += (p.vx + Math.sin(p.age * 3 + p.ph) * 0.05) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.vy > 0 && p.y >= p.land) {
        p.y = p.land;
        p.fl = 1e-6;
      }
    } else {
      // 水に浮かんで、ゆっくり漂い、回る
      p.fl += dt;
      p.x += (p.vx * 0.12 + Math.sin(p.fl * 0.4 + p.ph) * 0.004) * dt;
      p.rot += p.vr * 0.04 * dt;
    }
  }
  F.ps = F.ps.filter(p => (p.k === 's' || p.k === 'w' || p.k === 'r' ? p.age < p.life : !p.fl || p.fl < p.life) && p.age < 40);
}
function sleepFxDraw(n, x0, y0, W, sx, now) {
  const F = sleepFxSt.get(n);
  if (!F || !F.ps.length) return;
  const S = SLEEP[n],
    col = S.col;
  for (const p of F.ps) {
    const x = x0 + p.x * W * sx,
      y = y0 + p.y * W;
    if (p.k === 'r') {
      // ぽつぽつ立つ小さな波紋: 光る点が灯って、輪が 2 つ広がりながら薄れる（遠近で横長）
      const t = p.age / p.life;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let j = 0; j < 2; j++) {
        const u = t - j * 0.22;
        if (u <= 0 || u >= 1) continue;
        const e = 1 - Math.pow(1 - u, 2),
          r = W * p.sz * (0.008 + 0.08 * e) * (1 - j * 0.3),
          a = Math.pow(1 - u, 1.4) * (0.95 - j * 0.3),
          lw = Math.max(0.8, W * 0.005 * (1 - 0.5 * u));
        ctx.strokeStyle = rgba('#6fb8ff', a * 0.6);
        ctx.lineWidth = lw * 3;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.28, 0, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.strokeStyle = rgba('#dff2ff', a);
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.28, 0, 0, 2 * Math.PI);
        ctx.stroke();
      }
      glow(x, y, W * 0.035 * p.sz, '#8fd0ff', 0.7 * Math.pow(Math.max(0, 1 - t * 3), 1.5)); // 落ちた所の光
      ctx.restore();
      continue;
    }
    if (p.k === 'w') {
      // 手を入れた所から、青い光の輪が 3 つ、少しだけ広がって消える（手前の半分を濃く、奥の半分は花の下なので薄く）
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let j = 0; j < 3; j++) {
        const t = (p.age - j * 0.32) / p.life;
        if (t <= 0 || t >= 1) continue;
        const e = 1 - Math.pow(1 - t, 2.2),
          r = W * (0.03 + 0.13 * e) * (1 - j * 0.18),
          a = Math.pow(1 - t, 1.5) * (0.75 - j * 0.18),
          lw = Math.max(0.8, W * 0.007 * (1 - 0.5 * t));
        for (const [a0, a1, k] of [
          [0, Math.PI, 1],
          [Math.PI, 2 * Math.PI, 0.35]
        ]) {
          ctx.strokeStyle = rgba('#7fc4ff', a * 0.45 * k);
          ctx.lineWidth = lw * 3;
          ctx.beginPath();
          ctx.ellipse(x, y, r, r * 0.26, 0, a0, a1);
          ctx.stroke();
          ctx.strokeStyle = rgba('#e2f4ff', a * k);
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.ellipse(x, y, r, r * 0.26, 0, a0, a1);
          ctx.stroke();
        }
      }
      const t0 = p.age / p.life;
      glow(x, y, W * 0.09, '#8fd0ff', 0.4 * Math.pow(Math.max(0, 1 - t0 * 2.2), 1.5)); // 手を入れた所の光
      ctx.restore();
      continue;
    }
    if (p.k === 'f') {
      // GIF の花・花びら・葉の絵。舞う間は左右に振れて傾き、裏返る。水面では平たくなり、少し広がって消える
      const PT = S.petals,
        im = IMG.sleep_green_petals,
        [rx, ry, rw, rh] = PT.r[p.i],
        k = (W / PT.lw) * 1.15, // 絵の px → 画面の px（GIF の見かけより少し大きく）
        swing = p.fl ? 0 : Math.sin(p.age * p.om + p.ph);
      let px = x + swing * p.sw * W * sx,
        a,
        sc,
        flat,
        rot;
      if (!p.fl) {
        a = Math.min(1, p.age * 3);
        sc = 1;
        flat = 1;
        rot = p.rot + swing * 0.55;
      } else {
        const u = p.fl / p.life;
        a = Math.pow(1 - u, 1.3);
        sc = 1 + 0.7 * (1 - Math.pow(1 - u, 2)); // 広がる
        flat = 0.5;
        rot = p.rot * 0.4;
        if (p.fl < 1.6) {
          const v = p.fl / 1.6; // 着いた所の波紋
          ctx.save();
          ctx.strokeStyle = rgba('#e4fff0', 0.4 * (1 - v));
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.ellipse(px, y, rw * k * (0.6 + 1.6 * v), rw * k * (0.6 + 1.6 * v) * 0.28, 0, 0, 6.283);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(px, y);
      ctx.rotate(rot * sx);
      const twirl = p.fl ? 1 : 0.3 + 0.7 * Math.abs(Math.cos(p.age * p.tw + p.ph)); // 裏返る（横に縮む）
      ctx.scale(sc * twirl * sx, sc * flat);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(im, rx, ry, rw, rh, (-rw * k) / 2, (-rh * k) / 2, rw * k, rh * k);
      ctx.restore();
      continue;
    }
    if (p.k === 's') {
      const t = p.age / p.life,
        a = Math.min(1, t * 5) * (1 - t) * (0.55 + 0.45 * Math.sin(now * 9 + p.ph * 3)),
        r = Math.max(0.8, W * 0.006);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(x, y, r * 6, col, Math.min(1, a * 0.55)); // 2026-12-20 作者「魔法ももう少し光を強く」
      glow(x, y, r * 1.2, lighten(col, 0.85), a);
      ctx.restore();
      continue;
    }
    const z = p.sz * W,
      fade = p.fl ? Math.pow(1 - p.fl / p.life, 1.4) : Math.min(1, p.age * 4),
      flat = p.fl ? 0.42 : 0.55 + 0.45 * Math.abs(Math.cos(p.age * 2.5 + p.ph)); // 舞う間はひらひら、浮かぶと平たく
    if (p.fl && p.fl < 1.4) {
      // 着いた所の小さな波紋
      const u = p.fl / 1.4;
      ctx.save();
      ctx.strokeStyle = rgba('#d8f0ff', 0.35 * (1 - u));
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(x, y, z * (1 + 3 * u), z * (1 + 3 * u) * 0.3, 0, 0, 6.283);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = fade * 0.9;
    ctx.translate(x, y);
    ctx.rotate(p.fl ? p.rot * 0.15 : p.rot);
    ctx.scale(1, flat);
    ctx.fillStyle = p.col;
    ctx.beginPath();
    if (p.k === 'l') ctx.ellipse(0, 0, z, z * 0.36, 0, 0, 6.283);
    else ctx.ellipse(0, 0, z * 0.6, z * 0.5, 0, 0, 6.283);
    ctx.fill();
    ctx.restore();
    if (p.k === 'p') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(x, y, z * 1.6, p.col, 0.12 * fade);
      ctx.restore();
    }
  }
}
/* 確かめ用：開発ツールで /themes/fairy.js を読み込んで _debugSleep.now('green')（省くと全員）で、すぐ寝返りを始める。state() で今の様子 */
export const _debugSleep = {
  now: n => {
    for (const [k, o] of sleepSt) if (!n || k === n) Object.assign(o, { ph: 'sleep', t: 0, dur: 0 });
  },
  // すぐ目を覚まして魔法を使う（仰向けの姿から始める）
  magic: n => {
    for (const [k, o] of sleepSt) if (!n || k === n) Object.assign(o, { ph: 'sleep', t: 0, dur: 0, wantMagic: true });
  },
  state: () => Object.fromEntries([...sleepSt].map(([k, o]) => [k, { ...o }]))
};
/* ほかの蓮のぼかし（画面の px）。ピントは真ん中の蓮（根元 LY）に合っていて、そこから奥・手前へ離れるほどぼける。
   奥は遠いので少し、手前はカメラに近いので大きく（見本の絵の、手前の水面のぼけに合わせる） */
const pondBlur = (y, s) => Math.min(6, Math.abs(1 - pondK(y)) * (y < LY ? 2.4 : 1.6) * s);
/* ぼかした蓮の絵（大きさとぼかしが変わったときだけ作り直す。毎フレーム filter で描くと重いため） */
const blurCache = new Map();
function blurred(L, dw, dh, b) {
  const W = Math.max(1, Math.round(dw)),
    H = Math.max(1, Math.round(dh)),
    bq = Math.round(b * 4) / 4,
    key = W + 'x' + H + ':' + bq;
  let e = blurCache.get(key);
  if (!e) {
    const pad = Math.ceil(bq * 3) + 1,
      c = off(W + pad * 2, H + pad * 2),
      g = c.getContext('2d');
    if (bq > 0) g.filter = 'blur(' + bq + 'px)';
    g.drawImage(L, pad, pad, W, H);
    e = { c, pad };
    if (blurCache.size > 40) blurCache.clear();
    blurCache.set(key, e);
  }
  return e;
}
const ORB_N = 18;
/* x, y＝球の湧く所（画面の px）、s＝大きさの倍率 */
function fairyOrbs(x0, y0, s, now) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < ORB_N; i++) {
    const h1 = hash('fo' + i),
      h2 = hash('fp' + i),
      big = i % 5 < 2, // 5 つに 2 つはふっくらした球
      per = (big ? 11 : 7) + h1 * 5,
      t = (now / per + h2) % 1,
      cyc = Math.floor(now / per + h2),
      h3 = hash('fq' + i + ':' + cyc),
      h4 = hash('fr' + i + ':' + cyc),
      e = 1 - Math.pow(1 - t, 1.6), // 出てすぐは速く、上のほうでゆっくり
      u = (h3 - 0.3) * 6 + e * (18 + h4 * 30) + Math.sin(now * (0.5 + h1 * 0.5) + i * 2.1) * (1.5 + 5 * t),
      v = -e * (big ? 62 + h4 * 30 : 45 + h4 * 45) + Math.sin(now * (0.8 + h2 * 0.6) + i) * 1.2,
      a = Math.min(1, t * 5) * Math.pow(1 - t, 1.2) * (0.55 + 0.45 * h1) * (0.85 + 0.15 * Math.sin(now * 1.7 + i * 3)),
      r = (big ? 2.6 + h3 * 1.8 + t * 1.2 : 0.6 + h3 * 0.8) * s,
      x = x0 + u * s,
      y = y0 + v * s;
    if (a < 0.02) continue;
    glow(x, y, r * (big ? 3.2 : 4), h1 < 0.5 ? '#9a6cff' : '#b48cff', a * (big ? 0.42 : 0.3));
    if (big) glow(x, y, r * 1.6, '#c8a8ff', a * 0.5);
    glow(x, y, r * (big ? 0.8 : 1), '#f4ecff', a * 0.95);
  }
  ctx.restore();
}
/* ---------- 蓮で眠る妖精（飾り。2026-12-19 作者「真ん中の蓮と妖精を消去し、こちらのアニメーションを入れ替えてみて。
   仰向けで寝ている。たまに寝返りを打つ」） ---------- */
/* コマは作者の見本 5 枚（design/fairy/bed/）を tools/fairy_bed_cut.py が切り抜いて 1 枚に並べたもの（bed.webp。並びは bed_spots.js）。
   0 番が仰向け（back2）。BED.seq[名前] は、0 番から相手の絵までのコマの番号の列（今は中間のコマなし。[0, 相手]）。
   - 寝息: ふだんは仰向けのまま、ときどき back1・back3（腕や頭の向きが少し違う）へゆっくり移って戻る
   - 寝返り: 50〜180 秒ごとに、向こう向き（away）かこちら向き（toward）へ。40〜120 秒そのまま眠って仰向けに戻る
   中間のコマは作らず、見本の絵どうしをそのまま重ねて移す（動きの流れで作った中間のコマは、妖精も花びらもグニャグニャ曲がって見えた。
   2026-12-19 作者「添付した GIF をあまりいじらず、足りないところだけ足して」）。光らせてはごまかさない。データとは関係ない */
const BED_W = 250 * BED_SCALE, // 蓮の幅（景色の px）。縮める前は前の真ん中の蓮の映り込みの幅くらい（250）
  BED_K = BED_W / (BED.lotus[1] - BED.lotus[0]), // コマの 1px → 景色の px
  BED_Y = LY + 4, // 蓮の根元の高さ（景色の px）。前の蓮の根元と映り込みに合わせる
  BED_RISE = [LX + 6 * BED_SCALE, LY - 70 * BED_SCALE], // 真ん中から昇る紫の光の出どころ（景色の px。花の奥。蓮に隠れ、上に出てから見える）
  BREATH_SEC = 3.2, // 寝息の、仰向けから相手の絵へ移る秒数
  ROLL_SEC = 3.6; // 寝返りの、仰向けから寝返った絵へ移る秒数
const isRoll = k => k === 'away' || k === 'toward';
const bed = {
  track: null,
  tau: 0,
  dir: 0,
  hold: 0,
  wait: 25 + Math.random() * 40,
  bwait: 4 + Math.random() * 4,
  last: null,
  pin: null,
  buf: null
};
const trackSec = k => (isRoll(k) ? ROLL_SEC : BREATH_SEC);
// 経った秒 → コマの列の中の位置（0〜列の長さ-1）。寝息はなめらかに加減速、寝返りは始めと終わりだけゆるやかに
function bedPos(k, tau) {
  const x = Math.max(0, Math.min(1, tau / trackSec(k))),
    sm = x * x * (3 - 2 * x),
    // 寝返りは見本の絵どうしを重ねて移すので、重なって見える時間を短く（真ん中で速く入れ替わる）
    e = isRoll(k) ? (sm <= 0 ? 0 : sm >= 1 ? 1 : 1 / (1 + Math.pow((1 - sm) / sm, 2.2))) : sm;
  return e * (BED.seq[k].length - 1);
}
function bedStart(k) {
  bed.track = k;
  bed.tau = 0;
  bed.dir = 1;
}
/* ---------- 真ん中の妖精の魔法と、池の妖精たちへの連鎖（飾り。2026-12-20 作者「仰向けからたまに起き上がり魔法を使う。
   この真ん中の妖精が魔法を使った後、他の妖精も魔法をつかっていく。Magic のボタンを設置。押すと真ん中の妖精が魔法を発動し、
   順々に他の妖精が魔法を使う」） ---------- */
/* 絵は作者の GIF（design/fairy/bed/magic.gif）を tools/fairy_bed_magic_cut.py が寝返りの絵と同じ置き方で切り抜いたもの
   （bed_magic.webp。並びは bed_magic_spots.js）。0 コマ目が仰向け、最後のコマが起き上がって両手の上に光を浮かべた姿。
   仰向けの絵（bed の 0 番）→ 魔法の 0 コマ目へ重ねて移す（in）→ ゆっくり起き上がる（wake）→ 手の上に光を浮かべる（cast。最後の数コマを行き来）→
   横になって眠る（doze。逆に再生）→ 仰向けの絵へ重ねて戻す（out）。
   放ち始めた（cast に入った）ら、池の妖精が CHAIN.order の順に CHAIN.gap 秒ずつおいて目を覚まし、魔法を使う。
   ふだんは CHAIN.every 秒（の間のどこか）ごとに自然に起きる。寝息・寝返りの途中なら、仰向けに戻ってから */
const BMAGIC = { in: 2.2, wake: 7, cast: 6, doze: 7.5, out: 2.2, loop: 8 },
  CHAIN = { every: [300, 720], gap: 3.2, order: ['red', 'green', 'blue', 'gold', 'purple'] }, // 奥の左 → 左 → 右の奥 → 手前の左 → 手前の右
  BM_HEAD = [283, 118], // 起き上がったときの頭（鼻の上。コマの px。紫の球の湧く所）
  BM_COLS = ['#ff9ad5', '#f3e6ff', '#ffe878', '#8dffa6', '#7de0ff', '#7c9bff', '#d69cff', '#ffffff']; // 手の上の光の色（GIF の色とりどりの粒。赤・橙は注意・危険と紛れるので桃色に替える）
bed.mg = null; // 魔法の最中なら { ph, t, dur }
bed.mwant = false; // 次に仰向けになったら魔法を使う
bed.mwait = 120 + Math.random() * 240; // 次に自然に起きるまで（最初は少し早め）
const chain = { i: -1, t: 0 }; // 池の妖精の何人目まで呼んだか（-1＝呼んでいない）
const bmFx = { ps: [], acc: 0 };
function bedMagicTick(dt) {
  const g = bed.mg;
  g.t += dt;
  if (g.t < g.dur) return;
  g.t = 0;
  if (g.ph === 'in') Object.assign(g, { ph: 'wake', dur: BMAGIC.wake });
  else if (g.ph === 'wake') {
    Object.assign(g, { ph: 'cast', dur: BMAGIC.cast });
    Object.assign(chain, { i: 0, t: 0 }); // 放ち始めたら、池の妖精を順々に起こす
  } else if (g.ph === 'cast') Object.assign(g, { ph: 'doze', dur: BMAGIC.doze });
  else if (g.ph === 'doze') Object.assign(g, { ph: 'out', dur: BMAGIC.out });
  else {
    bed.mg = null;
    bed.mwait = CHAIN.every[0] + Math.random() * (CHAIN.every[1] - CHAIN.every[0]);
    bed.wait = Math.max(bed.wait, 30); // 起きた後しばらくは寝返らない
    bed.bwait = 3 + Math.random() * 4;
  }
}
function chainTick(dt) {
  if (chain.i < 0) return;
  chain.t -= dt;
  if (chain.t > 0) return;
  sleepCall(CHAIN.order[chain.i]);
  chain.i++;
  chain.t = CHAIN.gap;
  if (chain.i >= CHAIN.order.length) chain.i = -1;
}
/* 魔法の強さ 0〜1（起き上がる後半から強まり、放つ間は 1、横になり始めると弱まる） */
function bedMagicAmt() {
  const g = bed.mg;
  if (!g) return 0;
  const u = Math.min(1, g.t / g.dur),
    sm = v => easeIO(Math.max(0, Math.min(1, v)));
  if (g.ph === 'wake') return sm((u - 0.55) / 0.4);
  if (g.ph === 'cast') return 1;
  if (g.ph === 'doze') return 1 - sm(u / 0.35);
  return 0;
}
/* 魔法の GIF の今の位置（0〜最後のコマ）。in・out は 0 */
function bedMagicPos() {
  const g = bed.mg,
    last = BEDM.n - 1,
    u = Math.min(1, g.t / g.dur);
  if (g.ph === 'wake') return easeIO(u) * last;
  if (g.ph === 'cast') return last - (BMAGIC.loop - 1) * 0.5 * (1 - Math.cos(g.t * 0.9));
  if (g.ph === 'doze') return (1 - easeIO(u)) * last;
  return 0;
}
/* 手の上の光の粒（コマの px で、蓮の根元が原点）。手の上に湧いて、ふわりと右上へ昇りながら瞬いて消える */
function bedFxTick(dt) {
  const amt = bedMagicAmt(),
    [bx, by] = BED.base,
    hx = BEDM.hand[0] - bx,
    hy = BEDM.hand[1] - by;
  if (amt > 0 && bmFx.ps.length < 220) {
    bmFx.acc += dt * amt * 50;
    for (; bmFx.acc >= 1; bmFx.acc--) {
      const a = Math.random() * 6.283,
        r = Math.random() * 16;
      bmFx.ps.push({
        x: hx + Math.cos(a) * r,
        y: hy - 6 + Math.sin(a) * r * 0.5,
        vx: (Math.random() - 0.3) * 30,
        vy: -26 - Math.random() * 60, // GIF の光の柱くらいの高さ（手の上から頭の高さの倍ほど）まで昇る
        age: 0,
        life: 1.6 + Math.random() * 2.2,
        ph: Math.random() * 6.283,
        col: BM_COLS[Math.floor(Math.random() * BM_COLS.length)],
        big: Math.random() < 0.3
      });
    }
  }
  for (const p of bmFx.ps) {
    p.age += dt;
    p.x += (p.vx + Math.sin(p.age * 2.2 + p.ph) * 8) * dt;
    p.y += p.vy * dt;
    p.vy *= 1 - 0.35 * dt;
  }
  bmFx.ps = bmFx.ps.filter(p => p.age < p.life);
}
function bedFxDraw(m, now) {
  const amt = bedMagicAmt();
  if (!bmFx.ps.length && amt <= 0) return;
  const [bx, by] = BED.base;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (amt > 0) {
    glow((BEDM.hand[0] - bx) * m, (BEDM.hand[1] - by - 8) * m, 52 * m, '#e8d8ff', 0.26 * amt); // 手の上の淡い光
    glow((BEDM.hand[0] - bx) * m, (BEDM.hand[1] - by - 6) * m, 16 * m, '#fff8ec', 0.35 * amt); // 手の上の芯
  }
  for (const p of bmFx.ps) {
    const t = p.age / p.life,
      a = Math.min(1, t * 6) * (1 - t) * (0.55 + 0.45 * Math.sin(now * 8 + p.ph * 3)),
      r = (p.big ? 2.8 : 1.6) * m,
      x = p.x * m,
      y = p.y * m;
    glow(x, y, r * 6, p.col, a * 0.5);
    glow(x, y, r * 1.15, lighten(p.col, 0.8), a);
  }
  ctx.restore();
}
function bedTick(dt) {
  chainTick(dt);
  bedFxTick(dt);
  if (bed.pin !== null) return;
  if (bed.mg) return bedMagicTick(dt);
  if (IMG.bed_magic) {
    bed.mwait -= dt;
    if (bed.mwait <= 0) bed.mwant = true;
  }
  if (bed.mwant && IMG.bed_magic) {
    if (!bed.track) {
      bed.mwant = false;
      bed.mg = { ph: 'in', t: 0, dur: BMAGIC.in };
      return;
    }
    // 寝息・寝返りの途中なら、仰向けへ戻ってから
    if (isRoll(bed.track)) {
      if (bed.dir === 0) bed.hold = 0;
    } else if (bed.dir >= 0) bed.dir = -1;
  }
  bed.wait -= dt;
  if (!bed.track) {
    if (bed.wait <= 0) {
      const k = bed.last === 'away' ? (Math.random() < 0.7 ? 'toward' : 'away') : Math.random() < 0.7 ? 'away' : 'toward'; // 同じ向きが続きにくく
      return bedStart(k);
    }
    bed.bwait -= dt;
    if (bed.bwait <= 0) bedStart(Math.random() < 0.5 ? 'back1' : 'back3');
    return;
  }
  // 寝息の途中で寝返りの時が来たら、仰向けへ戻ってから寝返る
  if (!isRoll(bed.track) && bed.wait <= 0 && bed.dir >= 0) bed.dir = -1;
  if (bed.dir === 0) {
    bed.hold -= dt;
    if (bed.hold <= 0) bed.dir = -1;
    return;
  }
  bed.tau += bed.dir * dt;
  const T = trackSec(bed.track);
  if (bed.dir > 0 && bed.tau >= T) {
    bed.tau = T;
    bed.dir = 0;
    bed.hold = isRoll(bed.track) ? 40 + Math.random() * 80 : 1.5 + Math.random() * 3;
  } else if (bed.dir < 0 && bed.tau <= 0) {
    if (isRoll(bed.track)) {
      bed.last = bed.track;
      bed.wait = 50 + Math.random() * 130; // 次の寝返りまで
    }
    bed.track = null;
    bed.tau = 0;
    bed.bwait = 3 + Math.random() * 6; // 次の寝息まで
  }
}
// 今のコマの列の中の位置と、寝返りの進み（0〜1。寝息のときは 0）
function bedNow() {
  const k = bed.track;
  if (!k) return { k, q: 0, r: 0 };
  const q = bed.pin !== null ? bed.pin : bedPos(k, bed.tau);
  return { k, q, r: isRoll(k) ? q / (BED.seq[k].length - 1) : 0 };
}
function bedFrame(c, im, i, a) {
  if (a <= 0.002 || !im) return;
  c.globalAlpha = a;
  c.drawImage(im, (i % BED.cols) * BED.w, Math.floor(i / BED.cols) * BED.h, BED.w, BED.h, 0, 0, BED.w, BED.h);
}
/* 今重ねて描くコマ: [[絵, コマの番号, 濃さ], …]（濃さを足すと 1。寝返りの絵 bed と魔法の絵 bed_magic は同じ大きさ・並べ方） */
function bedLayers() {
  const g = bed.mg,
    B = IMG.bed,
    M = IMG.bed_magic;
  if (g && M) {
    // 仰向けの絵と魔法の 0 コマ目は妖精の大きさと頭の場所が少し違う（寝返りの絵は妖精だけ 0.86 倍にしてある）ので、
    // 寝返りと同じく、重なって二重に見える時間を短く（真ん中で速く入れ替わる）
    const sm = easeIO(Math.min(1, g.t / g.dur)),
      u = sm <= 0 ? 0 : sm >= 1 ? 1 : 1 / (1 + Math.pow((1 - sm) / sm, 2.6));
    if (g.ph === 'in')
      return [
        [B, 0, 1 - u],
        [M, 0, u]
      ];
    if (g.ph === 'out')
      return [
        [M, 0, 1 - u],
        [B, 0, u]
      ];
    const p = bedMagicPos(),
      i = Math.min(BEDM.n - 2, Math.floor(p)),
      f = p - i;
    return [
      [M, i, 1 - f],
      [M, i + 1, f]
    ];
  }
  const { k, q } = bedNow(),
    seq = k ? BED.seq[k] : [0],
    i = Math.min(seq.length - 1, Math.floor(q)),
    f = i + 1 < seq.length ? q - i : 0;
  return [
    [B, seq[i], 1 - f],
    [B, seq[Math.min(seq.length - 1, i + 1)], f]
  ];
}
/* 今の蓮と妖精の絵（2 コマを重ねたもの）を c（コマの px）に描く。となりの 2 コマを足し合わせて（不透明度も足して 1 になるように）重ねる */
function bedCompose(c) {
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1;
  c.clearRect(0, 0, BED.w, BED.h);
  c.globalCompositeOperation = 'lighter';
  for (const [im, i, a] of bedLayers()) bedFrame(c, im, i, a);
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1;
}
/* 蓮と妖精を描く（蓮の根元が原点、m＝コマの 1px の画面の大きさ）。紫の球の湧く所（画面の px）を返す */
function drawBed(m, now) {
  const L = bedLayers().filter(([im, , a]) => im && a > 0.002),
    [bx, by] = BED.base;
  if (L.length === 1) {
    // 1 コマだけ（ふだんの仰向け）: 並べた絵から直接描く
    const [im, j] = L[0];
    ctx.drawImage(im, (j % BED.cols) * BED.w, Math.floor(j / BED.cols) * BED.h, BED.w, BED.h, -bx * m, -by * m, BED.w * m, BED.h * m);
  } else if (L.length) {
    const b = bed.buf || (bed.buf = off(BED.w, BED.h));
    bedCompose(b.getContext('2d'));
    ctx.drawImage(b, -bx * m, -by * m, BED.w * m, BED.h * m);
  }
  bedFxDraw(m, now);
  // 紫の球の湧く所（コマの px → 画面の px）。寝返りの進みに合わせて頭の所へ、起き上がれば起きた頭の所へ移す
  const { k, r } = bedNow(),
    H0 = BED.head.back;
  let H1 = k && isRoll(k) ? BED.head[k] : H0,
    v = r;
  if (bed.mg) {
    H1 = BM_HEAD;
    v = bed.mg.ph === 'in' || bed.mg.ph === 'out' ? 0 : bedMagicPos() / (BEDM.n - 1);
  }
  return [(H0[0] + (H1[0] - H0[0]) * v - bx) * m, (H0[1] + (H1[1] - H0[1]) * v - by) * m];
}
/* 真ん中の蓮と妖精の水面の映り（飾り。2026-12-19 作者「水面に映る影を現在の花にあわせる。描写は今のリアルさを維持したまま、
   水面に映る花だけ変える」）。景色の絵に焼き込まれていた前の蓮の映りは tools/fairy_refl_cut.py が消し（scene_calm）、
   そのとき前の映りから取り出した「波で映りが途切れる横の筋」の模様（refl。景色の px）を、上下を返した今の絵の不透明度に掛ける。
   水面に近いほど濃く、離れるほど薄い。映りは水の色に少し沈める。g は揺らす前の景色（画面の px）。蓮が浮き沈みすると映りも同じ向きに動く（根元に付いたまま） */
const REFL_SY = 0.86, // 映りの縦の縮み（低い所から見る水面）
  REFL_A = 0.9, // 映りの濃さ
  REFL_GLINT = 0.4, // 重ねて足す明るさ（きらめき）
  REFL_SOLID = 18, // 映りの上の端から、筋の模様へなじませる長さ（コマの px）
  REFL_TUCK = 14; // 映りの上の端を蓮の根元の裏へもぐらせる長さ（コマの px）
function bedReflect(g, G, lift, lsway) {
  const [bx, by] = BED.base,
    RH = Math.round(by * REFL_SY), // 映りの高さ（コマの px）
    fb = bed.fbuf || (bed.fbuf = off(BED.w, BED.h)),
    r = bed.rbuf || (bed.rbuf = off(BED.w, RH)),
    // 映りの絵は、重ねるコマと濃さが前と同じなら作り直さない（ふだんの仰向けの間はずっと同じ。2026-12-27）
    L = bedLayers(),
    same = bed.rlay && !L.some(([im, i, a], n) => im !== bed.rlay[n][0] || i !== bed.rlay[n][1] || a !== bed.rlay[n][2]);
  if (!same) {
    bedReflectImg(fb, r, RH);
    bed.rlay = L;
  }
  // 2026-12-20 作者「（蓮と映りの間の）隙間が気になる」: 前は浮き沈みで映りを逆へ動かしていたため、蓮が上がると間が開いた。
  // 浮いている花の映りは根元に付いたまま動くので、蓮と同じ向きに動かし、上の端を蓮の根元の裏へ REFL_TUCK（コマの px）もぐらせる
  const m = BED_K * G.s,
    [px, py] = G.P(LX, BED_Y),
    ry = py + lift - REFL_TUCK * m;
  g.save();
  g.globalAlpha = REFL_A;
  g.drawImage(r, px + lsway - bx * m, ry, BED.w * m, RH * m);
  g.globalCompositeOperation = 'lighter'; // 波の山（筋の明るい所）ほどきらめく
  g.globalAlpha = REFL_GLINT;
  g.drawImage(r, px + lsway - bx * m, ry, BED.w * m, RH * m);
  g.restore();
}
/* 映りの絵（揺らす前）を r に作る。fb は今の蓮と妖精を重ねる下書き */
function bedReflectImg(fb, r, RH) {
  const [bx, by] = BED.base,
    rc = r.getContext('2d');
  bedCompose(fb.getContext('2d'));
  rc.setTransform(1, 0, 0, 1, 0, 0);
  rc.globalAlpha = 1;
  rc.globalCompositeOperation = 'source-over';
  rc.clearRect(0, 0, BED.w, RH);
  // コマの y → 水面から下へ (by − y)×REFL_SY。さざ波の水面の映りは縦ににじむので、上下に少しずらして重ねる
  for (const [dy, a] of [
    [0, 1],
    [-3, 0.45],
    [3, 0.45],
    [7, 0.25]
  ]) {
    rc.globalAlpha = a;
    rc.setTransform(1, 0, 0, -REFL_SY, 0, by * REFL_SY + dy);
    rc.drawImage(fb, 0, 0);
  }
  rc.globalAlpha = 1;
  rc.setTransform(1, 0, 0, 1, 0, 0);
  rc.globalCompositeOperation = 'source-atop'; // 水の色に少し沈める
  rc.fillStyle = 'rgba(8,16,26,0.22)';
  rc.fillRect(0, 0, BED.w, RH);
  rc.globalCompositeOperation = 'destination-in'; // 水面から離れるほど薄く
  const gr = rc.createLinearGradient(0, 0, 0, RH);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(0.35, 'rgba(0,0,0,0.75)');
  gr.addColorStop(0.7, 'rgba(0,0,0,0.32)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  rc.fillStyle = gr;
  rc.fillRect(0, 0, BED.w, RH);
  // 波で途切れる横の筋（景色の px の模様を、この映りの場所から切り出して掛ける）
  // 映りの上の端（根元の真下）は筋で途切れさせない: 模様の上の端を不透明で埋め、REFL_SOLID（コマの px）かけて模様へなじませる
  // （2026-12-20 作者「最頂点付近でまだ隙間」。筋の暗い所が根元の真下に来ると、蓮と映りの間の隙間に見えた）
  const mk = bed.mbuf || (bed.mbuf = off(BED.w, RH)),
    mc = mk.getContext('2d');
  mc.globalCompositeOperation = 'source-over';
  mc.clearRect(0, 0, BED.w, RH);
  mc.drawImage(IMG.refl, LX - bx * BED_K, BED_Y, BED.w * BED_K, RH * BED_K, 0, 0, BED.w, RH);
  const sg = mc.createLinearGradient(0, 0, 0, REFL_TUCK + REFL_SOLID);
  sg.addColorStop(0, 'rgba(0,0,0,1)');
  sg.addColorStop(REFL_TUCK / (REFL_TUCK + REFL_SOLID), 'rgba(0,0,0,1)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  mc.fillStyle = sg;
  mc.fillRect(0, 0, BED.w, REFL_TUCK + REFL_SOLID);
  rc.drawImage(mk, 0, 0);
  rc.globalCompositeOperation = 'source-over';
}
/* ---------- 真ん中の蓮のまわりに浮かぶ睡蓮の葉（飾り。2026-12-19 作者「蓮の葉を周りに少し増やして」） ---------- */
/* 葉は FIREFLY の池の写真の睡蓮の葉 4 枚（tools/fairy_pad_cut.py が pads.webp に切り抜く。枠は pads_spots.js）。
   2026-12-19 作者「（形で描いた葉を）ほかで使っているリアルな葉に入れ替えて」「手前で浮かんでいる蓮の葉をよく観察して
   水面に違和感が出ないように」。景色の手前（左下、根元の高さ 505）に写っている本物の葉に合わせる:
   - 水面にぴったり浮かぶ（影は落とさない）。低い所から見るので薄くつぶれ、その厚み（高さ÷幅）は手前で約 0.18。
     水面は平らなので、厚みも「根元の高さ − HORIZ」に比べる（PAD_FLAT）
   - 大きさは本物の葉（505 で幅約 104）を遠近で縮めた大きさ（真ん中の蓮の根元で幅約 47）より少し大きいくらい
   - ピントは真ん中の蓮に合っていて、離れるほどぼける（ほかの蓮と同じ pondBlur）
   場所は真ん中の蓮の根元（LX・BED_Y）からの景色の px（dx, dy）、w は葉の幅（景色の px。遠近の大きさ pondK は根元の高さで掛ける）、
   i は使う葉、f は左右を返すか。蓮に近い葉ほど紫の光を受ける（紫に染めた葉の絵を重ねる） */
const PADS = [
  { dx: -170, dy: 22, w: 64, i: 0, f: 0 },
  { dx: -100, dy: 48, w: 50, i: 3, f: 1 },
  { dx: -226, dy: 4, w: 46, i: 1, f: 0 },
  { dx: 160, dy: 30, w: 60, i: 0, f: 1 },
  { dx: 222, dy: 8, w: 44, i: 2, f: 0 },
  { dx: 88, dy: 58, w: 48, i: 1, f: 1 },
  { dx: -150, dy: -6, w: 40, i: 2, f: 1 },
  { dx: 140, dy: -8, w: 38, i: 3, f: 0 }
];
// 葉の厚み（高さ÷幅）÷（根元の高さ − HORIZ）。本物の葉（505 で 0.18）のままだと蓮の近くでは線のように薄く見えないので、
// 少し厚く（PAD_THICK 倍。下限 PAD_MIN）
const PAD_FLAT = 0.18 / (505 - HORIZ),
  PAD_THICK = 1.6,
  PAD_MIN = 0.12;
const padCache = new Map();
/* i 番の葉を、幅 W・高さ H・ぼかし b で描いた絵（と紫に染めた絵）。大きさとぼかしが変わったときだけ作り直す */
function padImg(i, W, H, b) {
  const bq = Math.round(b * 4) / 4,
    key = i + ':' + W + 'x' + H + ':' + bq;
  let e = padCache.get(key);
  if (!e) {
    const [sx, sy, sw, sh] = PAD_SPOTS[i],
      pad = Math.ceil(bq * 3) + 1,
      c = off(W + pad * 2, H + pad * 2),
      t = off(W + pad * 2, H + pad * 2),
      g = c.getContext('2d'),
      gt = t.getContext('2d');
    if (bq > 0) g.filter = 'blur(' + bq + 'px)';
    g.drawImage(IMG.pads, sx, sy, sw, sh, pad, pad, W, H);
    gt.drawImage(c, 0, 0);
    gt.globalCompositeOperation = 'source-atop';
    gt.fillStyle = '#c9a6ff';
    gt.fillRect(0, 0, t.width, t.height);
    e = { c, t, pad };
    if (padCache.size > 60) padCache.clear();
    padCache.set(key, e);
  }
  return e;
}
function lilyPads(G, now, front) {
  if (!IMG.pads) return;
  const { s, P } = G,
    [cx, cy] = P(LX, BED_Y - 20);
  for (let n = 0; n < PADS.length; n++) {
    const p = PADS[n];
    if (front !== p.dy > 0) continue;
    const y0 = BED_Y + p.dy,
      k = pondK(y0),
      [x, y] = P(LX + p.dx * BED_SCALE * k, y0), // 蓮を縮めた分、葉も蓮に寄せる
      bob = Math.sin(now * 0.5 + n * 1.7) * 0.5 * s,
      W = Math.max(2, Math.round(p.w * k * s)),
      H = Math.max(1, Math.round(W * Math.max(PAD_MIN, PAD_FLAT * PAD_THICK * (y0 - HORIZ)))),
      rot = Math.sin(now * 0.07 + n) * 0.01,
      lit = Math.max(0, 1 - Math.hypot(x - cx, y - cy) / (240 * s)), // 蓮に近いほど光を受ける
      e = padImg(p.i, W, H, pondBlur(y0, s));
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.rotate(rot);
    if (p.f) ctx.scale(-1, 1);
    ctx.globalAlpha = 0.85 + 0.15 * lit; // 光から遠い葉は夜の水に沈む
    ctx.drawImage(e.c, -W / 2 - e.pad, -H / 2 - e.pad);
    ctx.globalAlpha = 0.05 + 0.2 * lit;
    ctx.drawImage(e.t, -W / 2 - e.pad, -H / 2 - e.pad);
    ctx.restore();
  }
}
/* ---------- ランタンの灯り（飾り。2026-12-20 作者「ランタンボタン設置。ランタンのオンオフ。光が消えると辺りはかなり暗くなり、
   真ん中の妖精だけ光って見えており、他の景色はだいぶ暗くなって見えにくくなる。白い囲いの辺りは輝度をキープ。周りは徐々に暗くなり
   端は完全に見えない。Magic を押すとランタンは一時的に点く」） ----------
   消すと、真ん中の蓮の上に立つ台形（LAMP_TRAP。上へ細く、窓の上の端まで）の外に暗がりを重ねる。台形から離れるほど暗く、
   窓の左右と下の端で真っ暗になる。魔法の最中（真ん中か池の妖精）は灯る。灯り・消えるはゆっくり（LAMP_FADE 秒）。
   光の粒（プロセス）・名前の札・数字は暗がりの上に描くので見える。
   2026-12-20 作者「他の妖精の花びらが光って周りが薄ぼんやりと光る」: 暗がりの上に、池の花（眠る妖精の花・ほかの蓮）の
   花びらを淡く光らせ、まわりと水面をぼんやり照らす（lampGlows）。真ん中は台形の照らし方のまま */
const LAMP_TRAP = { yb: LY + 30, hb: 104, ht: 14, span: 430 }, // 2026-12-20 作者「もう少し円錐形に。幅は狭く、真ん中の花の両端まで照らし、その周りから暗く」 // 台形の下の端（景色の px）、下と上（span だけ上）の半分の幅
  LAMP_FADE = 2.2,
  LAMP_GAMMA = 0.4, // 台形のふちから暗くなる速さ（小さいほどすぐ暗い）
  LAMP_REACH = 0.42; // 台形のふちから窓の端までのこの割合の所で真っ暗になる
const lamp = { on: true, v: 1, buf: null, key: '', spots: [] }; // v＝今の灯り（0〜1）、spots＝このフレームの池の花（lampGlows で光らせる）
function lampTick(dt) {
  const want = lamp.on || spMagic() || !!bed.mwant ? 1 : 0;
  lamp.v += Math.sign(want - lamp.v) * Math.min(Math.abs(want - lamp.v), dt / LAMP_FADE);
}
const lampDark = () => {
  const u = 1 - lamp.v;
  return u * u * (3 - 2 * u);
};
/* 暗がりの形（窓の 1/4 の大きさで作って広げる。窓の大きさ・絵の置き方が変わったときだけ作り直す） */
function lampMask(G, w, h) {
  const key = [w, h, G.s, G.ox, G.oy].map(v => Math.round(v * 10)).join(',');
  if (lamp.key === key) return lamp.buf;
  const q = 4,
    mw = Math.max(2, Math.ceil(w / q)),
    mh = Math.max(2, Math.ceil(h / q)),
    c = off(mw, mh),
    g = c.getContext('2d'),
    im = g.createImageData(mw, mh),
    [cx, yb] = G.P(LX, LAMP_TRAP.yb),
    sm = v => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));
  for (let j = 0; j < mh; j++) {
    const y = (j + 0.5) * q,
      up = (yb - y) / (LAMP_TRAP.span * G.s), // 下の端から上へ（span で 1）
      hw = Math.max(4, (LAMP_TRAP.hb + (LAMP_TRAP.ht - LAMP_TRAP.hb) * up) * G.s),
      side = Math.max(1, Math.max(cx - hw, w - (cx + hw))), // 台形のふちから窓の左右の端まで
      below = Math.max(0, y - yb) / Math.max(1, (h - yb) * LAMP_REACH);
    for (let i = 0; i < mw; i++) {
      const x = (i + 0.5) * q,
        dx = Math.max(0, Math.abs(x - cx) - hw) / (side * LAMP_REACH),
        t = Math.max(sm(Math.min(1, dx)), sm(Math.min(1, below))),
        a = Math.pow(t, LAMP_GAMMA);
      im.data[(j * mw + i) * 4 + 3] = Math.round(255 * a);
    }
  }
  g.putImageData(im, 0, 0);
  lamp.buf = c;
  lamp.key = key;
  return c;
}
/* 暗がりの中の池の花: 花びらを淡く光らせ（同じ絵を光として足す）、まわりをぼんやり照らし、水面に映る
   （花ごとに sleepers・pondLotus が lamp.spots に場所と絵を入れる） */
function lampGlows(dark, now) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of lamp.spots) {
    const br = (0.85 + 0.15 * Math.sin(now * 0.45 + p.ph)) * dark,
      c1 = lighten(p.col, 0.35),
      c2 = lighten(p.col, 0.7);
    // まわりを薄ぼんやりと照らす光
    glow(p.x, p.y - p.fh * 0.35, p.r * 1.7, c1, 0.07 * br * p.a);
    glow(p.x, p.y - p.fh * 0.3, p.r * 0.8, c2, 0.06 * br * p.a);
    // 花びらが光る
    if (p.img) {
      ctx.save();
      ctx.globalAlpha = 0.34 * br * p.a;
      ctx.translate(p.tx, p.ty);
      ctx.rotate(p.rot);
      if (p.flip) ctx.scale(-1, 1);
      ctx.drawImage(p.img, p.ix, p.iy);
      ctx.restore();
    }
    // 水面の映り: 縦に伸ばした光と、波に揺れる横の細い光の筋
    ctx.save();
    ctx.translate(p.x, p.y + p.fh * 0.5);
    ctx.scale(0.5, 1.5);
    glow(0, 0, p.r * 0.75, c1, 0.08 * br * p.a);
    ctx.restore();
    for (let i = 0; i < 5; i++) {
      const yy = p.y + p.fh * (0.12 + i * 0.2),
        ww = p.r * (0.75 - i * 0.11) * (0.8 + 0.2 * Math.sin(now * 1.1 + i * 1.7 + p.ph)),
        ox = Math.sin(now * 0.7 + i * 2.3 + p.ph) * p.r * 0.06,
        hh = Math.max(1, p.fh * 0.035),
        gr = ctx.createLinearGradient(p.x + ox - ww, 0, p.x + ox + ww, 0);
      gr.addColorStop(0, rgba(c2, 0));
      gr.addColorStop(0.5, rgba(c2, (0.12 - i * 0.02) * br * p.a));
      gr.addColorStop(1, rgba(c2, 0));
      ctx.fillStyle = gr;
      ctx.fillRect(p.x + ox - ww, yy, ww * 2, hh);
    }
  }
  ctx.restore();
}
/* 景色の灯籠（絵の中の小さなランタン）とその水面の光の筋（景色の px。x＝中心、y0〜y1＝灯籠の上から筋の下の端、hw＝筋の半分の幅）。
   2026-12-20 作者「明かりを消しても右のランタンの水面の光が消えない」: 灯りを消したら、灯籠と筋の上に暗がりを足して消す
   （左右に裏返して足した景色の灯籠も） */
const LANTERNS = [
  { x: 582, y0: 232, y1: 540, hw: 12, veil: [316, 366] }, // veil＝灯りが点いていても消す区間（青い妖精の頭のすぐ上。光が妖精にかかって見えないように）
  { x: 752, y0: 282, y1: 478, hw: 11 }
];
/* 水面の光の筋を、すぐ左の水面（いま描いた画面。波も一緒）を写して隠す。縁はぼかす */
const patchBuf = { c: null };
function waterPatch(x, y0, y1, hw) {
  const T = ctx.getTransform(),
    a = T.a,
    W = Math.ceil(hw * 2 * a),
    H = Math.ceil((y1 - y0) * a);
  if (W < 2 || H < 2) return;
  let c = patchBuf.c;
  if (!c || c.width < W || c.height < H) c = patchBuf.c = off(Math.max(W, c ? c.width : 0), Math.max(H, c ? c.height : 0));
  const g = c.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, c.width, c.height);
  // 写す元は描いている途中の画面。揺らした景色の絵（st.wv）から写すと軽いが、奥の桃色の蓮が写らず絵が変わる（2026-12-27）
  g.drawImage(ctx.canvas, (x - hw - hw * 2.4) * a + T.e, y0 * a + T.f, W, H, 0, 0, W, H);
  g.globalCompositeOperation = 'destination-in';
  const gx = g.createLinearGradient(0, 0, W, 0);
  gx.addColorStop(0, 'rgba(0,0,0,0)');
  gx.addColorStop(0.3, 'rgba(0,0,0,1)');
  gx.addColorStop(0.7, 'rgba(0,0,0,1)');
  gx.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gx;
  g.fillRect(0, 0, W, H);
  const gy = g.createLinearGradient(0, 0, 0, H);
  gy.addColorStop(0, 'rgba(0,0,0,0)');
  gy.addColorStop(0.25, 'rgba(0,0,0,1)');
  gy.addColorStop(0.75, 'rgba(0,0,0,1)');
  gy.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gy;
  g.fillRect(0, 0, W, H);
  ctx.drawImage(c, 0, 0, W, H, x - hw, y0, hw * 2, y1 - y0);
}
function lampLanterns(G, w, h, dark, veil = false) {
  const { s, P } = G;
  ctx.save();
  for (const L of LANTERNS)
    for (const sx of [L.x, -L.x, 2 * SW - L.x]) {
      if (veil && !L.veil) continue;
      const [x, y0] = P(sx, veil ? L.veil[0] : L.y0),
        [, y1] = P(sx, veil ? L.veil[1] : L.y1),
        hw = L.hw * s;
      if (x + hw < 0 || x - hw > w) continue;
      if (veil) {
        waterPatch(x, y0, y1, hw * 1.8);
        continue;
      }
      const gr = ctx.createLinearGradient(x - hw * 1.6, 0, x + hw * 1.6, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(0.3, `rgba(0,0,0,${0.97 * dark})`);
      gr.addColorStop(0.7, `rgba(0,0,0,${0.97 * dark})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(x - hw * 1.6, y0, hw * 3.2, y1 - y0);
      // 灯籠のまわりのにじんだ光
      const rg = ctx.createRadialGradient(x, y0 + 14 * s, 0, x, y0 + 14 * s, 26 * s);
      rg.addColorStop(0, `rgba(0,0,0,${0.95 * dark})`);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x - 26 * s, y0 + 14 * s - 26 * s, 52 * s, 52 * s);
    }
  ctx.restore();
}
function lampShade(G, w, h, dark) {
  const m = lampMask(G, w, h);
  ctx.save();
  ctx.globalAlpha = dark;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(m, 0, 0, w, h); // 黒（色は 0）の暗がり
  ctx.restore();
}
/* 07 のボタン「ランタン」：灯りを消す・点ける */
export const actLamp = {
  label: () => (lamp.on ? '🏮 灯りを消す' : '🏮 灯りを点ける'),
  title: 'ランタンの灯りを消すと、真ん中の妖精のまわりだけが明るく、ほかは暗くなる（魔法の間は灯る）',
  cls: 'cool',
  busy: () => false,
  run: () => {
    lamp.on = !lamp.on;
  }
};
/* 07 のボタン：仰向けなら寝返りを打たせる（向きは自然に打つときと同じ選び方。寝息の途中なら仰向けへ戻ってから）。
   寝返った向きで眠っていれば、仰向けに戻す。動いている間は押せない */
export const act07 = {
  label: () =>
    isRoll(bed.track) && bed.dir === 0 && bed.pin === null ? '◑ 仰向けに' : isRoll(bed.track) || bed.wait <= 0 ? '寝返り中' : '◐ 寝返り',
  title: '眠る妖精に寝返りを打たせる（寝返ったあとに押すと仰向けに戻る）',
  cls: 'cool',
  busy: () => !!bed.mg || bed.mwant || (isRoll(bed.track) && (bed.dir !== 0 || bed.pin !== null)) || (!isRoll(bed.track) && bed.wait <= 0),
  run: () => {
    if (isRoll(bed.track)) {
      bed.hold = 0; // 寝返った向きのまま眠っているところ → 次のコマから戻り始める
      return;
    }
    bed.wait = 0; // 次のコマで寝返りを始める（寝息の途中なら仰向けへ戻ってから）
  }
};
/* 07 のボタン「Magic」：真ん中の妖精が目を覚まして魔法を使い、池の妖精たちが順々に続く（寝返った姿なら仰向けに戻ってから）。
   魔法の最中と、池の妖精を呼んでいる間は押せない */
export const actMagic = {
  label: () => (bed.mg || bed.mwant || chain.i >= 0 ? '魔法の最中' : '✦ Magic'),
  title: '真ん中の妖精が目を覚まして魔法を使い、池の妖精たちが順々に続く',
  cls: 'cool',
  busy: () => !IMG.bed_magic || !!bed.mg || bed.mwant || chain.i >= 0,
  run: () => {
    bed.pin = null;
    bed.mwant = true;
  }
};
/* 確かめ用：開発ツールで、このファイル（/themes/fairy.js）を読み込んで _debugRoll.now('away')（'toward'・'back1'・'back3'。省くと寝返りのどちらか）で、すぐ動かす。
   hold('toward', 0.5) でその所に止める（0＝仰向け〜1＝寝返った）。hold() で止めを外す。state() で今の様子 */
export const _debugRoll = {
  now: k => {
    bed.pin = null;
    bedStart(k && BED.seq[k] ? k : Math.random() < 0.5 ? 'away' : 'toward');
  },
  hold: (k, u) => {
    if (k === undefined) {
      if (bed.track && bed.pin !== null) {
        bed.tau = (bed.pin / (BED.seq[bed.track].length - 1)) * trackSec(bed.track); // おおよその続きから
        bed.dir = 0;
        bed.hold = 3;
      }
      bed.pin = null;
      return;
    }
    bed.track = k;
    bed.pin = Math.max(0, Math.min(1, u)) * (BED.seq[k].length - 1);
    bed.dir = 0;
  },
  // magic() ですぐ魔法（池の妖精も続く）。magic('cast') でその段から（'wake'・'doze' も）
  magic: ph => {
    bed.pin = null;
    if (ph) {
      bed.track = null;
      bed.mg = { ph, t: 0, dur: BMAGIC[ph] };
      if (ph === 'cast') Object.assign(chain, { i: 0, t: 0 });
    } else bed.mwant = true;
  },
  state: () => ({
    track: bed.track,
    tau: bed.tau,
    dir: bed.dir,
    wait: bed.wait,
    bwait: bed.bwait,
    hold: bed.hold,
    pin: bed.pin,
    mg: bed.mg && { ...bed.mg },
    mwant: bed.mwant,
    mwait: bed.mwait,
    chain: { ...chain }
  })
};
const pick = topPicker(10),
  st = { rip: 0, near: new Map(), scn: null, scnKey: '', wv: null };
function d07(w, h, now, dt) {
  pal();
  const G = fit(w, h),
    { s, P } = G,
    sc = Math.max(0.6, Math.min(1.6, s)), // 光の粒・札の大きさの倍率（窓の大きさに合わせるが、極端にはしない）
    [cx, base] = P(LX, LY);
  ctx.fillStyle = '#04080c';
  ctx.fillRect(0, 0, w, h);
  lamp.spots.length = 0;
  // 蓮は水面にふわふわ浮かぶ（ゆっくり浮き沈みし、わずかに傾く）
  const lift = (Math.sin(now * 0.62) * 2.2 + Math.sin(now * 0.27 + 2) * 1.3) * s,
    lsway = Math.sin(now * 0.19 + 1) * 1.6 * s,
    ltilt = Math.sin(now * 0.43) * 0.014 + Math.sin(now * 0.17 + 3) * 0.008;
  if (IMG.scene) sceneWater(G, w, h, now, IMG.scene_calm && IMG.refl && IMG.bed ? g => bedReflect(g, G, lift, lsway) : null);
  else if (!BAD.has('scene')) label('景色を読み込んでいます', w / 2, h / 2, rgba(C.hi, 0.55), 10, 'center');
  const kr = kernelRate();
  st.rip += Math.min(0.1, dt) * 0.18 * Math.min(4, Math.max(0.25, kr));
  // 蓮の根元から広がる波紋＝処理の切り替え/s のふだんとの比（速さ）と、蓮の淡い息づき（飾り）
  const lw = (LOTUS[2] - LOTUS[0]) * s;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(
    cx,
    base - 45 * BED_SCALE * s + lift,
    lw * 0.62,
    '#d4d4f2', // 月光の白い蓮のまわりの淡い光（白銀に藤色を少し）
    0.05 + 0.03 * Math.sin(now * 0.5)
  );
  ctx.restore();
  {
    // 奥の森を飛ぶ精霊（窓に見えている景色の横の範囲の中だけ）
    const x0 = -G.ox / s,
      x1 = (w - G.ox) / s;
    spTick(Math.min(0.1, dt), x0, x1, now);
    spDraw(G, w, h, now);
  }
  pondLotus(G, w, h, now, false); // 奥のほかの蓮（真ん中の蓮より奥）
  lampLanterns(G, w, h, 1, true); // 青い妖精の頭の上の灯籠の光の筋（妖精より奥で消す）
  sleepers(G, w, h, now, false, Math.min(0.1, dt)); // 奥の蓮で眠る小さな妖精たち
  children(G, w, h, now, false); // 奥に浮かぶ子どもの妖精
  lilyPads(G, now, false); // 真ん中の蓮の奥の葉
  if (IMG.scene && st.wv) ripples(cx + lsway, base + 3 * s, lw, s, w, h);
  // 光の粒＝プロセス。近さ（0＝奥〜1＝手前）はメモリ（20MB〜2GB を対数で。約 8 秒でならす）
  const { all, top: tops, topSet } = pick(now),
    at = new Map(),
    seen = new Set(),
    kN = 1 - Math.exp(-Math.min(0.1, dt) / 8);
  const balls = [];
  // 窓に見えている絵の範囲（絵の px）。横長で低い窓では絵の上下が大きく切れるので、粒の高さをこの中に縮めて収める
  const visT = (24 - G.oy) / s,
    visB = (h - 8 - G.oy) / s;
  for (const p of all) {
    const pid = p.o.pid,
      goal = Math.max(0, Math.min(1, (Math.log10(Math.max(1, p.o.mem)) - 1.3) / 2));
    seen.add(pid);
    let n = st.near.get(pid);
    n = n === undefined ? goal : n + (goal - n) * kN;
    st.near.set(pid, n);
    const k = 0.45 + 0.75 * n, // 遠近の倍率（奥 0.45〜手前 1.2）
      d = 1 - n,
      hx = hash('fx' + pid),
      hy = hash('fy' + pid),
      hz = hash('fz' + pid),
      yW = Math.min(visB, SHORE + (NEAR - SHORE) * Math.pow(1 - d, 1.6)), // その奥行きの水面の高さ（絵の px。窓の下の端まで）
      room = Math.max(0, Math.min(1, (yW - visT) / (260 * k))), // 水面から窓の上の端までに、浮く高さが収まる割合
      sp = 0.6 + 0.6 * k; // 手前ほど速く見える
    let bx =
        w * (0.03 + 0.94 * hx) +
        (Math.sin(now * (0.03 + hz * 0.04) * sp + hx * 9) * 16 + Math.sin(now * (0.11 + hy * 0.08) * sp + hy * 7) * 6) * k * s,
      by =
        yW -
        (30 + hy * 230) * k * room +
        (Math.sin(now * (0.05 + hx * 0.04) * sp + hz * 5) * 7 + Math.sin(now * (0.9 + hy * 0.6) + hx * 4) * 1.2) * k;
    by = Math.max(visT, by);
    const [qx, qyRaw] = [bx, G.oy + by * s];
    let qy = qyRaw;
    if (d > 0.5) {
      // 奥の粒が蓮の上に重なるときは、蓮より上へ（蓮の手前に見えないように）
      const [l0, t0] = P(LOTUS[0], LOTUS[1]),
        [l1] = P(LOTUS[2], 0);
      if (qx > l0 && qx < l1) qy = Math.min(qy, t0 - 4 * s);
    }
    at.set(pid, [qx, qy]);
    const isTop = topSet.has(pid),
      col = p.dead ? C.crit : p.fresh ? C.warn : D.level > 0.3 ? C.base : hash('c' + pid) < 0.33 ? CY : LAV,
      r = (1.3 + Math.sqrt(p.o.mem) / 10) * k * sc * (isTop ? 1.2 : 1),
      tw = 0.82 + 0.18 * Math.sin(now * 0.7 + hash('t' + pid) * 9),
      a = Math.min(1, 0.22 + p.heat * 1.5 + (p.fresh ? 0.5 : 0)) * (0.5 + 0.5 * n) * p.fade * tw,
      ry = G.oy + (2 * yW - by) * s; // 水面の映り
    balls.push({ d, x: qx, y: qy, r, col, a, ry });
  }
  for (const pid of st.near.keys()) if (!seen.has(pid)) st.near.delete(pid);
  balls.sort((A, B) => B.d - A.d); // 奥から描く
  const drawBalls = far => {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of balls) {
      if (far !== b.d > 0.55) continue;
      if (b.d < 0.75 && b.ry < h && b.ry > b.y) glowDot(b.x, b.ry, b.r * 0.85, b.col, b.a * 0.16);
      glowDot(b.x, b.y, b.r, b.col, b.a);
    }
    ctx.restore();
  };
  const dark = lampDark(); // ランタンを消した暗さ（0＝灯っている〜1＝消えている）
  if (dark < 0.01) drawBalls(true); // 奥の粒は妖精より奥（暗い間は、暗がりを重ねたあとに描く。光の粒＝データは暗くしない）
  {
    // 昇る紫の光は花の奥から（蓮に隠れ、上に出てから見える）
    const [rx, ry] = P(BED_RISE[0], BED_RISE[1]);
    rising(P, s, now, lift, rx + lsway, ry + lift);
  }
  bedTick(Math.min(0.1, dt));
  lilyPads(G, now, true); // 真ん中の蓮の手前の葉（蓮の下の端にかかるので、蓮より先に描く）
  if (IMG.bed) {
    // 蓮と妖精はいっしょに水面にふわふわ浮かぶ（ゆっくり浮き沈みし、根元を軸にわずかに傾く）
    const [bx, by] = P(LX, BED_Y);
    ctx.save();
    ctx.translate(bx + lsway, by + lift);
    ctx.rotate(ltilt);
    const [hx, hy] = drawBed(BED_K * s, now);
    fairyOrbs(hx, hy, s * BED_K * 2, now); // 鼻の上から湧く紫の球（寝返ったら頭の所から）
    ctx.restore();
  }
  sleepers(G, w, h, now, true, 0); // 手前の蓮で眠る小さな妖精
  children(G, w, h, now, true); // 手前に浮かぶ子どもの妖精
  pondLotus(G, w, h, now, true); // 手前の蓮（光の粒＝データは隠さないよう、手前の粒より先に描く）
  lampTick(Math.min(0.1, dt));
  if (dark >= 0.01) {
    lampShade(G, w, h, dark);
    lampLanterns(G, w, h, dark);
    lampGlows(dark, now);
    drawBalls(true);
  }
  drawBalls(false); // 手前の粒は妖精より手前
  centerReadout(w / 2, h - 26 * Math.max(0.7, sc), Math.max(0.6, Math.min(1.05, sc)));
  const legItems = [
    '光の粒＝プロセス（大きさ・近さ＝メモリ、明るさ＝CPU）',
    '名前の札＝CPU の多い上位10',
    '波紋＝処理の切り替え',
    '・ 藤色の点＝通信先',
    '● 橙＝新しい起動',
    '蓮・葉・眠る妖精・精霊・昇る光＝飾り'
  ];
  const fits = startFits(w, now, legItems, [w / 2 - 70, h - 60 * Math.max(0.7, sc), w / 2 + 70, h - 4]);
  const cz = causeSpot(fits, all, pid => at.get(pid), w, now); // 原因の札の場所を先に取る（名前の札と重ねない）
  const lv = sideLabels(
    fits,
    tops.map(p => ({ p, at: p ? at.get(p.o.pid) || [cx, base] : [cx, base] })),
    w,
    h,
    cx,
    { plate: 'rgba(2,8,14,.55)', dot: true }
  );
  const where = pid => at.get(pid) || null;
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, h, where, fits, { col: LAV, lines: false });
  causeDraw(cz);

  imgFail(w, h * 0.5, 'scene', 'bed', 'scene_lotus', ...SLEEP_NAMES);
  alarmTint(w, h, cx, h * 0.5);
  legend(w, legItems);
  fieldFooter(w, h, now, cx, base, 400 * s, E.list.length, '波紋');
}

/* ---------- 10 妖精たち（自己申告） ---------- */
function d10(w, h, now) {
  pal();
  orbitFrame(w, h);
  const A = agents(),
    cx = w / 2,
    hz = h * 0.13;
  ctx.drawImage(
    sized('fa-10', w, h, () => backdrop10(w, h, hz)),
    0,
    0,
    w,
    h
  );
  const mg = A.conns.length && w > 330 ? 76 : 10,
    fits = placer(),
    oc = A.sess ? mcol(A.orch) : '#8a80a8',
    oName = A.sess ? A.orch : 'NO SESSION LOG';
  // 司令役（蓮の上の妖精）の大きさと場所。絵の上の端が題の行より下に来るように
  const ow = Math.max(70, Math.min(300, w * 0.34, h * 0.5)),
    oh = IMG.opus ? (ow * IMG.opus.height) / IMG.opus.width : ow * 0.79,
    oy = Math.max(oh * 0.62 + 34, h * 0.4),
    fwB = Math.max(34, Math.min(110, Math.min(w - 2 * mg, h) * 0.2)); // 子の妖精の絵の幅
  // 子は見本（design/fairy.html）と同じく、司令役のまわりの決まった場所に置く（左・右上・右下・下・左下・右寄りの下）。
  // x は端の名前（コネクタ）の内側の幅、y は窓の高さに対する割合。入りきらない子は「ほか n」
  const SLOTS = [
      [0.12, 0.6],
      [0.88, 0.48],
      [0.84, 0.8],
      [0.45, 0.88],
      [0.1, 0.9],
      [0.64, 0.66]
    ],
    shown = A.subs.slice(0, A.subs.length > SLOTS.length ? SLOTS.length - 1 : SLOTS.length),
    more = A.subs.length - shown.length,
    pos = new Map([[A.orch, [cx, oy]]]);
  shown.forEach((a, i) => {
    const [fx, fy] = SLOTS[i],
      fw = fwB * (KSCALE[kidImg(a.m)] || 1),
      x = mg + fw * 0.5 + fx * Math.max(1, w - 2 * mg - fw),
      y = Math.max(30 + fw * 0.55, Math.min(h - fw * 0.36 - 6, h * fy));
    pos.set(a.m, orbitAt(a.m, x, y, fw * 0.4, 0, Math.sin(now * 0.8 + i * 1.7) * 3));
  });
  // 妖精・子の名前・司令役の名前の場所を先に押さえる。光の筋とコネクタの線は、そこを横切らない道を選ぶ
  const tagAt = new Map();
  fits.blockBox(...textBox(oName, cx - ow * 0.38, oy - oh * 0.18, 12, 'right', true));
  fits.blockBox(cx - ow * 0.3, oy - oh * 0.5, cx + ow * 0.3, oy + oh * 0.3);
  const fwOf = a => fwB * (KSCALE[kidImg(a.m)] || 1);
  shown.forEach(a => {
    const [x, y] = pos.get(a.m),
      fw = fwOf(a);
    fits.blockBox(x - fw * 0.4, y - fw * 0.5, x + fw * 0.4, y + fw * 0.35);
  });
  // 名前は妖精の右（右の端にいる子は左）。ほかの名前や妖精とぶつかるときは反対側へ
  shown.forEach(a => {
    const [x, y] = pos.get(a.m),
      fw = fwOf(a),
      roomR = w - 6 - (x + fw * 0.45),
      tw = Math.max(50, Math.min(110, Math.max(roomR, x - fw * 0.45 - 6))),
      boxAt = lf => {
        const tx = lf ? x - fw * 0.45 - tw / 2 : x + fw * 0.45 + tw / 2;
        return [tx, agentTagBox(a, tx, y, tw, x)];
      },
      first = roomR < 60 && x - fw * 0.45 - tw > 4;
    let [tx, bx] = boxAt(first);
    if (!fits.box(...bx)) {
      const [tx2, bx2] = boxAt(!first);
      if (bx2[0] > 2 && bx2[2] < w - 2 && fits.box(...bx2)) tx = tx2;
      else fits.blockBox(...bx);
    }
    tagAt.set(a.m, [tx, tw]);
  });
  connectors(A, w, h, m => pos.get(m), fits, now, mcol);
  // 作業中の子へ、司令役から渡す・返すの光の筋（破線は common5 の handoff）
  handoff(A, [cx, oy + oh * 0.1], a => pos.get(a.m) || null, now, mcol, {
    list: shown,
    ctrl: ctrlAround(fits, [cx, oy], 'fa', (a, p) => [(cx + p[0]) / 2, (oy + p[1]) / 2 + oh * 0.25], [w, h])
  });
  // 司令役：蓮の上の妖精。足もとの水面に、上下を返して薄く映す
  if (IMG.opus) {
    const O = IMG.opus,
      oTop = oy - oh * 0.62 + Math.sin(now * 0.5) * 2,
      busy = A.orchBusy ? 1 + 0.03 * Math.sin(now * 5) : 1;
    reflect(O, cx - ow / 2, oTop + oh - 2, ow, oh, now, 0.38 * (A.sess ? 1 : 0.5), 0.6, 1.2, h);
    ctx.save();
    ctx.globalAlpha = A.sess ? 1 : 0.45;
    ctx.drawImage(O, cx - (ow * busy) / 2, oTop - oh * (busy - 1), ow * busy, oh * busy);
    ctx.restore();
  }
  label(oName, cx - ow * 0.38, oy - oh * 0.18, A.sess ? oc : rgba(C.hi, 0.6), 12, 'right', true);
  // 子：モデルごとの妖精。足もとの輪と外の弧＝作業の進み（自己申告は破線、会話記録〔実測〕は実線）
  shown.forEach((a, i) => {
    const [x, y] = pos.get(a.m),
      key = kidImg(a.m),
      I = IMG[key],
      col = a.s === 'fail' ? C.crit : mcol(a.m),
      fw = fwB * (KSCALE[key] || 1),
      fh = I ? (fw * I.height) / I.width : fw,
      dim = a.s === 'idle' ? 0.5 : 1;
    if (I) {
      ctx.save();
      if (x > cx) {
        ctx.translate(x, 0);
        ctx.scale(-1, 1);
        ctx.translate(-x, 0);
      } // 司令役より右の子は、中心を向くように左右を返す（絵と映りの両方）
      reflect(I, x - fw / 2, y + fh * 0.38 - 1, fw, fh, now + i, 0.35 * dim, 0.6, 1.2, h);
      ctx.globalAlpha = dim;
      ctx.drawImage(I, x - fw / 2, y - fh * 0.62, fw, fh);
      ctx.restore();
    }
    ctx.save();
    ctx.setLineDash(SD([3, 4])); // 自己申告は破線、会話記録（実測）は実線
    ctx.strokeStyle = rgba(col, 0.9 * dim);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(x, y + fh * 0.3, fw * 0.42, fw * 0.1, 0, 0, 7);
    ctx.stroke();
    // 弧の長さ＝作業の進み。終わりの分からない作業（a.open）は一定の長さ（7 割）に小さな脈だけ（伸び縮みを進みに見せない）
    if (a.s === 'run') {
      const p = a.open ? 0.7 + 0.03 * Math.sin(now * 4) : Math.max(0.03, a.p);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y - fh * 0.08, fw * 0.58, -Math.PI / 2, -Math.PI / 2 + 6.283 * p);
      ctx.stroke();
    }
    ctx.restore();
    const [tx, tw] = tagAt.get(a.m);
    agentTag(a, tx, y, tw, 20, mcol(a.m), now, 0, x);
  });
  if (more > 0) label(tr('ほか {n}', { n: more }), w - 8, h - 8, rgba(C.hi, 0.6), 10, 'right');
  imgFail(w, 44, 'opus', ...shown.map(a => kidImg(a.m))); // 子の札と重ならない上の端に
}

const d11 = (w, h) => tokenBars(w, h, { spikes: true, col: LAV });
export default { '07': d07, 10: d10, 11: d11 };
