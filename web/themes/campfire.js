/* テーマ「焚き火」（CAMPFIRE）：07＝夜の河原の焚き火（2026-11-30 作者。2026-12-05 に見本の写真 design/campfire/src.webp から作り直し）。
     薪 1 本＝CPU 上位 6 のプロセス（太い薪ほどメモリが多い。赤い熾火の明るさと燃える強さ＝CPU）、炎の勢い＝PC 全体の CPU、
     火の粉＝処理の切り替え/s のふだんとの比、煙＝ディスクの読み書き、川面のきらめき＝ほかのプロセス（明るさ＝CPU）、
     起動＝橙のきらめき、終了＝赤、端の点＝通信先（線は引かない）。河原・石・川・森は飾り。
   景色・薪・熾火は見本の写真から tools/campfire_cut.py で切り抜いた絵（web/themes/campfire/）。炎は絵ではなく、2D の燃える流体
   （112×150 マス。計算は campfire_fluid.js、ふだんはワーカー campfire_worker.js で描画と別に進める）を見本の炎の色で塗る。
   10＝焚き火を囲む仲間（真ん中の火＝司令役、まわりの熾火＝サブエージェント。自己申告なので輪と札は破線）。11＝暖かい帯 */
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
  ellipseSkip,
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
  orchName,
  orchAvoid,
  subName,
  subAvoid,
  connectors,
  handoff
} from './common5.js';

/* ---- 小道具 ---- */
import { vn, NX, NY, N, Q, RB, TS, sample, FL0, advance } from './campfire_fluid.js';
import { RAMP } from './campfire/ramp.js';
import { drawGround } from './campfire_ground.js';
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/* ---- 熱 → 色（黒体の色に近い並び：暗い赤→橙→金→白っぽい黄） ---- */
const STOPS = [
  [0, [0, 0, 0], 0],
  [0.12, [90, 12, 2], 0],
  [0.22, [150, 32, 6], 0.25],
  [0.38, [220, 78, 12], 0.7],
  [0.58, [255, 140, 32], 1],
  [0.8, [255, 182, 72], 1],
  [1.05, [255, 206, 118], 1],
  [1.4, [255, 226, 165], 1]
];
const HEAT = []; // 0〜1.5 を 256 段に分けた色の表（毎フレームの計算を軽く）
for (let n = 0; n < 256; n++) {
  const T = (n / 255) * 1.5;
  let c = [255, 234, 185, 1];
  for (let s = 1; s < STOPS.length; s++)
    if (T <= STOPS[s][0]) {
      const [t0, c0, a0] = STOPS[s - 1],
        [t1, c1, a1] = STOPS[s],
        f = (T - t0) / (t1 - t0);
      c = [c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f, a0 + (a1 - a0) * f];
      break;
    }
  HEAT.push(c);
}
const heat = T => (T <= 0 ? HEAT[0] : HEAT[Math.min(255, Math.round((T / 1.5) * 255))]);
// 同じ表を 1 画素 4 バイトにまとめた形（毎コマの炎の絵を 1 回の書き込みで作る。並びは R,G,B,A＝リトルエンディアンで A<<24|B<<16|G<<8|R）
const px4 = (r, g, b, a) => {
  const q = v => Math.max(0, Math.min(255, Math.round(v)));
  return ((q(a) << 24) | (q(b) << 16) | (q(g) << 8) | q(r)) >>> 0;
};

/* 光の粒の絵（色ごとに 1 回だけ作って使い回す。毎回グラデーションを作るより軽い） */
const SPR = new Map();
function glow(r, g, b) {
  const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
  let c = SPR.get(key);
  if (!c) {
    c = off(32, 32);
    const x = c.getContext('2d'),
      gr = x.createRadialGradient(16, 16, 0, 16, 16, 16),
      q = [r & 0xf0, g & 0xf0, b & 0xf0];
    gr.addColorStop(0, rgba(q, 1));
    gr.addColorStop(0.45, rgba(q, 0.35));
    gr.addColorStop(1, rgba(q, 0));
    x.fillStyle = gr;
    x.fillRect(0, 0, 32, 32);
    SPR.set(key, c);
  }
  return c;
}
function dot(x, y, R, a, r, g, b) {
  ctx.globalAlpha = a > 1 ? 1 : a;
  ctx.drawImage(glow(r, g, b), x - R, y - R, R * 2, R * 2);
}

/* ---- 炎の計算係（ワーカー）。最初に 07 を描くときに作る。使えなければ null（その場で計算する） ---- */
let FL = FL0; // 描くときに読む炎（ワーカーがあれば、届いた最新の写し）
/* 炎の絵の間をつなぐ（2026-11-30 深夜 作者「つないで」）。ワーカーから炎が届くのは 1 秒に 20〜30 回で、画面（50〜60 回）より少ない。
   1 つ前に届いた炎（PV）を取っておき、次が届くまでの間は、届く間隔（ならした値の 1.2 倍。届くのが少し遅れても止まらないように）に合わせて前→今へ少しずつ移して描く。
   見えるのは 1 回ぶん（約 0.04 秒）遅れた炎になるが、動きは画面の回数どおりなめらかになる */
const PV = { TT: new Float32Array(N), S: new Float32Array(N), at: 0, gap: 0.04, ok: false };
let FW; // undefined＝まだ作っていない、null＝使えない
function fluidWorker() {
  if (FW !== undefined) return FW;
  FW = null;
  try {
    const w = new Worker(new URL('./campfire_worker.js', import.meta.url), { type: 'module' }),
      W = { w, busy: false, spare: [0, 1, 2, 3].map(() => new ArrayBuffer(N * 4)), ms: 0 };
    w.onmessage = e => {
      const b = e.data.bufs,
        old = FL === FL0 ? null : [FL.TT, FL.S, FL.u, FL.v].map(f => f.buffer),
        tn = performance.now() / 1000;
      // いま描いている途中の炎（前→今の間のどこか）を「前」として取っておく（跳ばないように）
      if (old) {
        const a = PV.ok ? Math.min(1, (tn - PV.at) / (PV.gap * 1.2)) : 1;
        for (let q = 0; q < N; q++) {
          PV.TT[q] += (FL.TT[q] - PV.TT[q]) * a;
          PV.S[q] += (FL.S[q] - PV.S[q]) * a;
        }
        PV.gap += (Math.min(0.2, Math.max(0.008, tn - PV.at)) - PV.gap) * 0.2;
        PV.ok = true;
      }
      PV.at = tn;
      FL = { TT: new Float32Array(b[0]), S: new Float32Array(b[1]), u: new Float32Array(b[2]), v: new Float32Array(b[3]) };
      W.spare = old || [0, 1, 2, 3].map(() => new ArrayBuffer(N * 4));
      st.t = e.data.t;
      W.ms = e.data.ms;
      W.busy = false;
    };
    w.onerror = () => {
      // 読み込めないなど：その場で計算する形に戻す
      w.terminate();
      FW = null;
      FL = FL0;
      PV.ok = false;
    };
    FW = W;
  } catch (e) {
    FW = null;
  }
  return FW;
}

/* ---------- 07 河原の焚き火（2026-12-05 作り直し） ----------
   景色・薪・熾火は、作者の見本 design/campfire/src.webp から tools/campfire_cut.py で切り抜いた絵（web/themes/campfire/）。
   炎は絵ではなく、燃える流体（campfire_fluid.js）を 2 倍の細かさに広げ、見本の炎から取った色（ramp.js）で塗る。
   木肌の後ろの炎は隠し（occ）、熾火のすき間からは炎が手前に立つ。熾火の光は薪ごとに CPU で明るさが変わり、ゆっくり明滅する。 */
// 見本 836×836 の中の範囲（左・上・右・下）。tools/campfire_cut.py の BOX・PB と同じ値（tests/test_cut_consts.py で確かめる）
const BOX = { photo: [2, 27, 836, 836], logs: [166, 462, 658, 698] };
// 薪ごとの札の線を結ぶ点（見本の座標）。太い順。tools/campfire_cut.py の LOGS と同じ順・同じ値
const LOGAT = { right: [556, 566], left: [300, 592], under: [540, 640], back: [252, 582], chunkL: [340, 660], chunkR: [470, 664] };
const SRCX = [535, 325, 480, 255, 395, 440], // 薪ごとの燃える所（見本の x。LOGAT と同じ順）
  FIRE = { cx: 425, root: 612, cs: 4.2 }, // 炎の流体の真ん中の列・根元の行・1 マスの大きさ（見本の px）
  RIVER = [250, 445], // 見本の川の上下（川面のきらめきを置く所）
  TXT = '#f5ead8',
  GLINT = [205, 218, 245];
const SW = BOX.photo[2] - BOX.photo[0],
  SH = BOX.photo[3] - BOX.photo[1],
  LW = BOX.logs[2] - BOX.logs[0],
  LH = BOX.logs[3] - BOX.logs[1];
const PIC = {};
if (typeof Image !== 'undefined')
  for (const n of ['bg', 'logs', 'ember', 'occ', 'land']) {
    const im = new Image();
    im.onload = () => (PIC[n] = im);
    loadFor('campfire', im, new URL(`./campfire/${n}.webp`, import.meta.url).href);
  }
/* 見本の絵を窓いっぱいに置く。焚き火（薪・熾火・炎）と手前の河原は、見本をそのままの縮尺で置く（焚き火を真ん中より少し下へ）。
   2026-12-05 夜 作者「地面の高さを下から 3 分の 2 ぐらいまで」「焚き火はアップでなく前と同じぐらいの大きさで、陸地だけ奥に伸ばす」:
   見本の岸（y BANK）から上の川と森は、窓の上 3 分の 1 に縦に詰め、岸と焚き火の間のあいた所には、岸の手前の小石の河原の帯（land.webp＝見本の y BANK から STRIP 行。tools/campfire_cut.py の LAND_Y・STRIP）を
   裏返しながら奥へ小さくして積む（継ぎ目は同じ行どうしでつながる）。窓が横に長く、もともと岸が上 3 分の 1 より上にあるときは足さない
   2026-12-05 夜 作者「もう少し焚き火から引いて、もう少し上から眺める感じで」: 全体を ZOOM 倍に小さくし（左右は見本を裏返して足し、写真の下の端は窓の下にそろえる）、
   川の手前の岸を窓の上 4 分の 1 まで上げ、奥へ積む河原の縮み方をゆるめる（上から見ると奥の地面があまり縮まない） */
const BANK = 500,
  ZOOM = 0.7, // 2026-12-05 夜「もっとちょっと上から、少しひいて」で 0.8→0.7。窓いっぱいに置いたときの何倍で描くか（小さいほど引いて見る）
  HORIZON = 0.36; // 川の手前の岸の高さ（窓の上からの割合）。1/5→0.36（2026-12-05 夜「地面の高さはもっと下げて」）
function fit(w, h) {
  const y0 = BOX.photo[1],
    s = Math.max(w / SW, h / SH) * ZOOM,
    ox = w / 2 - (420 - BOX.photo[0]) * s,
    oy = Math.max(h - SH * s, Math.min(0, h * 0.6 - (470 - y0) * s)), // 写真の下の端は窓の下にそろえる（引いた分、焚き火は窓の下寄りになり、上から見下ろす形になる）
    YB = oy + (BANK - y0) * s, // 見本どおりの岸の高さ
    GY = Math.max(0, Math.min(h * HORIZON, YB)), // 伸ばした陸地の奥の端（＝川の手前の岸）
    q = Math.min(1, GY / ((BANK - y0) * s)), // 川と森を詰める割合
    top = BANK - GY / (q * s);
  const Y = y => (y >= BANK ? oy + (y - y0) * s : GY - (BANK - y) * q * s);
  // P は景色の場所（岸より上は詰めた場所）、T は焚き火そのもの（詰めずに見本どおりの縮尺。薪の絵は岸より少し上まである）
  return {
    w,
    h,
    s,
    ox,
    oy,
    top,
    q,
    GY,
    YB,
    P: (x, y) => [ox + (x - BOX.photo[0]) * s, Y(y)],
    T: (x, y) => [ox + (x - BOX.photo[0]) * s, oy + (y - y0) * s]
  };
}
/* 景色を描く。見本の幅の外（引いて見たときの左右）は、見本を左右に裏返して足す（継ぎ目は同じ列どうしでつながる） */
function drawBg(G, CX, BASEY, pow) {
  const W = SW * G.s;
  for (const k of [0, -1, 1]) {
    if (k < 0 ? G.ox <= 0 : k > 0 ? G.ox + W >= G.w : false) continue;
    ctx.save();
    if (k) {
      const ax = k < 0 ? G.ox : G.ox + W;
      ctx.translate(ax, 0);
      ctx.scale(-1, 1);
      ctx.translate(-ax, 0);
    }
    ctx.beginPath();
    ctx.rect(G.ox, 0, W, G.h);
    ctx.clip();
    bgParts(G, W);
    ctx.restore();
  }
  drawGround(ctx, G, PIC.bg, PIC.land, CX, BASEY, 130 * G.s, pow);
  stoneFlicker(G);
}
/* 焚き火の手前の河原（写真の大中小の石と地面）だけ、炎の揺らぎで少し明るく・暗くする（2026-12-05 夜 作者
   「石と地面が少し変化するぐらいに」）。炎の明るさ（Lf）が、約 2.5 秒ならした値（Ls）からどれだけ外れたかを fl とし、
   fl＞0 は写真の同じ所を「足す」で重ね（明るい石ほど明るくなる）、fl＜0 は黒を重ねる。焚き火から離れるほど弱く。
   重ねる絵は大きさが変わったときだけ作る（毎フレームは drawImage を 1 回するだけ） */
const SF = { c: null, d: null };
function stoneFlicker(G) {
  const fl = clamp((st.Lf / Math.max(0.05, st.Ls) - 1) * 3, -0.35, 0.35); // 2026-12-05 夜「もう少し明暗の強弱を」で 2 倍・±0.25 → 3 倍・±0.35
  if (Math.abs(fl) < 0.004) return;
  const Y1 = BOX.photo[3],
    HF = Y1 - BANK;
  if (!SF.c) {
    // 手前の河原（見本の y BANK〜Y1）に、焚き火の根元を中心にした丸いぼかしを掛けたもの（明るくする用）と、ぼかしだけ（暗くする用）
    const fx = FIRE.cx - BOX.photo[0],
      fy = FIRE.root - BANK - 30,
      mask = g => {
        const r = g.createRadialGradient(fx, fy, 0, fx, fy, 430);
        r.addColorStop(0, 'rgba(0,0,0,1)');
        r.addColorStop(0.45, 'rgba(0,0,0,0.6)');
        r.addColorStop(1, 'rgba(0,0,0,0)');
        return r;
      };
    SF.c = off(SW, HF);
    const a = SF.c.getContext('2d');
    a.drawImage(PIC.bg, 0, BANK - BOX.photo[1], SW, HF, 0, 0, SW, HF);
    a.globalCompositeOperation = 'destination-in';
    a.fillStyle = mask(a);
    a.fillRect(0, 0, SW, HF);
    SF.d = off(SW, HF);
    const b = SF.d.getContext('2d');
    b.fillStyle = mask(b);
    b.fillRect(0, 0, SW, HF);
    // 上の端（岸＝遠近法の地面とのつなぎ目）は 40 行かけて消す（揺れたときに横の線が出ないように）
    for (const g of [a, b]) {
      const t = g.createLinearGradient(0, 0, 0, 40);
      t.addColorStop(0, 'rgba(0,0,0,0)');
      t.addColorStop(1, 'rgba(0,0,0,1)');
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = t;
      g.fillRect(0, 0, SW, HF);
    }
  }
  ctx.save();
  if (fl > 0) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fl * 1.0;
    ctx.drawImage(SF.c, G.ox, G.YB, SW * G.s, HF * G.s);
  } else {
    ctx.globalAlpha = -fl * 0.8;
    ctx.drawImage(SF.d, G.ox, G.YB, SW * G.s, HF * G.s);
  }
  ctx.restore();
}
/* 見本の幅 1 枚ぶん（川と森・見本どおりの河原）。岸と焚き火の間の伸ばした地面は campfire_ground.js が窓の幅いっぱいに描く */
function bgParts(G, W) {
  const y0 = BOX.photo[1],
    Y1 = BOX.photo[3];
  ctx.drawImage(PIC.bg, 0, G.top - y0, SW, BANK - G.top, G.ox, 0, W, G.GY + 0.6); // 川と森
  ctx.drawImage(PIC.bg, 0, BANK - y0, SW, Y1 - BANK, G.ox, G.YB, W, (Y1 - BANK) * G.s); // 見本どおりの河原
}
/* 炎の色の表（温度 0〜1.3 を 256 段）。見本の炎の暗い所→明るい所の 32 段の色を、温度に合わせて引く */
const FLUT = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  const T = (n / 255) * 1.3,
    v = Math.pow(sstep(0.15, 0.95, T), 0.65) * 31,
    i = Math.min(30, Math.floor(v)),
    f = v - i,
    c = RAMP[i].map((x, q) => x + (RAMP[i + 1][q] - x) * f);
  FLUT[n] = px4(c[0], c[1], c[2], 255);
}
// 炎の無い温度（表の始めの、色が同じ所）の上限。まわりのマスがどれもこれより低い所は、色を 1 つずつ引かずに地の色のままにする（2026-12-27）
let cold = 1;
while (cold < 256 && FLUT[cold] === FLUT[0]) cold++;
const TCOLD = (cold / 196) * 0.999;
// 炎の細かいゆらぎ（流体のマスより細かい模様。64×64 のくり返しを上へ流す）
const NZ = new Float32Array(64 * 64 * 2);
for (let y = 0; y < 64; y++)
  for (let x = 0; x < 64; x++) {
    const q = (y * 64 + x) * 2,
      a = (x / 64) * 6.283,
      b = (y / 64) * 6.283; // くり返しの継ぎ目が出ないよう、円の上の値から作る
    NZ[q] = vn(4 + 2.2 * Math.cos(a), 4 + 2.2 * Math.sin(a) + 3 * Math.cos(b)) * 2 - 1;
    NZ[q + 1] = vn(17 + 2.2 * Math.cos(a) + 3 * Math.sin(b), 9 + 2.2 * Math.sin(a)) * 2 - 1;
  }
const UP = 2,
  FX = NX * UP,
  FY = NY * UP;
const pick = topPicker(6),
  spot = pidSpots(),
  fc = off(FX, FY),
  fgc = fc.getContext('2d', { willReadFrequently: true }), // 小さな絵を毎コマ書き換えるので、GPU でなくメモリに置く
  fimg = fgc.createImageData(FX, FY),
  f32 = new Uint32Array(fimg.data.buffer),
  GD = 4, // 光のにじみを作る絵の縮め方
  GP = 6, // そのまわりの余白（ぼかしが広がる分。縮めた px）
  gc = off(FX / GD + GP * 2, FY / GD + GP * 2), // 光のにじみ（小さくぼかしてから広げる）
  gg = gc.getContext('2d'),
  fo = off(1, 1), // 木肌の後ろを消した炎（窓の大きさに合わせて広げる）
  ec = off(LW, LH), // 熾火の光（薪ごとの明るさを足し合わせた絵）
  ec2 = off(LW, LH), // 同じ光に明滅のむらを掛けたもの
  nzc = off(32, 16), // 熾火の明滅のむら（小さく作って引き伸ばす）
  nzg = nzc.getContext('2d'),
  nzi = nzg.createImageData(32, 16),
  smc = off(NX, NY),
  sgc = smc.getContext('2d', { willReadFrequently: true }),
  simg = sgc.createImageData(NX, NY),
  s32 = new Uint32Array(simg.data.buffer),
  SMROW = [...Array(NY)].map((_, j) => {
    const lit = clamp((j - RB + 140) / 140);
    return px4(40 + 60 * lit, 38 + 34 * lit, 42 + 18 * lit, 0);
  }),
  TM = new Float32Array(N),
  HOT0 = new Int16Array(NY),
  HOT1 = new Int16Array(NY),
  st = { t: 0, acc: 0, Lf: 0.85, Ls: 0.85, sp: [], seed: 7, smoke: 0.4, asg: '', asgAt: -99 };
// 薪 6 本（太い順）。プロセスはメモリの多い順に太い薪へ当てる（入れ替えは 8 秒に 1 回まで。顔ぶれが変わったときはすぐ）
const SL = Object.keys(LOGAT).map((key, n) => ({ key, at: LOGAT[key], fx: SRCX[n], p: null, pid: 0, cpu: 0, ph: n * 1.7 }));
const rnd = () => {
  st.seed = (st.seed * 16807) % 2147483647;
  return st.seed / 2147483647;
};
function d07(w, h, now, dt) {
  pal();
  const dts = Math.min(0.05, Math.max(0, dt || 0.016)),
    G = fit(w, h),
    { s, P } = G,
    k = s * 1.15, // 粒や線の太さのものさし（前の作りの k に近い大きさ）
    [CX, BASEY] = P(FIRE.cx, FIRE.root);
  const kr = kernelRate(),
    { all, top, topSet } = pick(now),
    cpu = D.S ? D.disp.cpu : 0,
    disk = D.S ? D.disp.disk : 0;
  // 薪へプロセスを当てる
  const live = top.filter(p => p && !p.dead),
    ids = live
      .map(p => p.o.pid)
      .sort((a, b) => a - b)
      .join(',');
  if (ids !== st.asg || now - st.asgAt > 8) {
    const byMem = [...live].sort((a, b) => b.o.mem - a.o.mem);
    SL.forEach((L, n) => (L.pid = byMem[n] ? byMem[n].o.pid : 0));
    st.asg = ids;
    st.asgAt = now;
  }
  const ka = 1 - Math.exp(-dts / 2);
  SL.forEach(L => {
    L.p = L.pid ? top.find(p => p && p.o.pid === L.pid) || null : null;
    if (L.p && L.p.dead) L.p = null;
    L.cpu += ((L.p ? L.p.o.cpu : 0) - L.cpu) * ka;
  });
  // 炎を進める（勢い＝PC 全体の CPU。燃える所の強さ＝その薪のプロセスの CPU）
  const pow = 0.55 + Math.min(100, cpu) / 120, // 火の量を少し増やす（2026-12-05 0.45→0.55、薪の強さの下限 0.8→1.0）
    src = SL.map(L => ({ i: NX / 2 + (L.fx - FIRE.cx) / FIRE.cs, s: 1.0 + Math.min(25, L.cpu) / 11 }));
  st.acc += dts;
  const W = fluidWorker();
  if (W) {
    if (!W.busy && st.acc >= 1 / 90) {
      W.busy = true;
      W.w.postMessage({ sim: Math.min(0.1, st.acc) * TS, src, pow, bufs: W.spare }, W.spare);
      W.spare = [];
      st.acc = 0;
    }
  } else if (st.acc >= 1 / 46) {
    st.t = advance(Math.min(0.05, st.acc) * TS, st.t, src, pow, 2); // ワーカーが使えないときは、ここで計算する（軽めに）
    st.acc = 0;
  }
  // 煙＝ディスク（MB/s。対数で 0.4〜1.75 倍）
  st.smoke += (0.4 + 1.35 * Math.min(1, Math.log10(1 + Math.max(0, disk)) / 2) - st.smoke) * ka;

  // 景色（飾り）。炎が弱いと焚き火のまわりが暗くなる
  ctx.fillStyle = '#050405';
  ctx.fillRect(0, 0, w, h);
  if (PIC.bg) drawBg(G, CX, BASEY, pow);
  {
    const dim = clamp(1 - st.Lf / 1.05) * 0.45,
      [gx, gy] = P(FIRE.cx, 560),
      g = ctx.createRadialGradient(gx, gy, 20 * s, gx, gy, 420 * s);
    g.addColorStop(0, `rgba(4,3,3,${dim})`);
    g.addColorStop(1, 'rgba(4,3,3,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  // 川面のきらめき＝ほかのプロセス（場所は PID で決まる。明るさとまたたきの速さ＝CPU）
  const at = new Map(),
    kW = Math.round(w) + 'x' + Math.round(h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of all) {
    if (topSet.has(p.o.pid) && !p.dead) continue;
    const [uu, vv, ph] = spot(p.o.pid, kW, r => [r(), r(), r() * 6.283]),
      sy = RIVER[0] + vv * (RIVER[1] - RIVER[0]),
      sc = 0.55 + vv * 0.9, // 手前（下）ほど大きい
      [x, y] = [6 + uu * (w - 12), P(0, sy)[1]];
    if (y < 2 || y > h - 2) continue;
    const c = p.o.cpu,
      tw = 0.55 + 0.45 * Math.sin(now * (0.5 + Math.min(4, c * 0.4)) + ph),
      a = (0.1 + 0.75 * Math.min(1, c / 10)) * tw * p.fade * (p.fresh ? 1.6 : 1),
      len = (1.6 + 6 * Math.min(1, c / 10)) * s * sc * (p.fresh ? 1.6 : 1),
      col = p.dead ? C.crit : p.fresh ? C.warn : GLINT;
    ctx.fillStyle = rgba(col, Math.min(1, a));
    ctx.fillRect(x - len, y, len * 2, Math.max(0.8, 1.2 * s * sc));
    if (a > 0.35) {
      ctx.fillStyle = rgba(col, (a - 0.35) * 0.35);
      ctx.fillRect(x - len * 2.2, y - 0.5, len * 4.4, Math.max(1.2, 2.2 * s * sc));
    }
    at.set(p.o.pid, [x, y]);
  }
  ctx.restore();

  // 炎と煙の絵を作る（ワーカーから届いた前と今の間をつなぐ）
  const CSp = FIRE.cs * s,
    DX = CX - (NX * CSp) / 2,
    DY = BASEY - RB * CSp,
    GW = NX * CSp,
    GH = NY * CSp;
  {
    const sm = st.smoke * 80,
      TT = FL.TT,
      SS = FL.S,
      ia = PV.ok && FL !== FL0 ? Math.min(1, (performance.now() / 1000 - PV.at) / (PV.gap * 1.2)) : 1,
      ib = 1 - ia,
      PT = PV.TT,
      PS = PV.S;
    let sum = 0;
    for (let j = 0, q = 0; j < NY; j++) {
      const row = SMROW[j];
      let h0 = NX,
        h1 = -1; // この行で熱いマスの左と右の端
      for (let i = 0; i < NX; i++, q++) {
        const T = ia < 1 ? PT[q] * ib + TT[q] * ia : TT[q],
          S2 = ia < 1 ? PS[q] * ib + SS[q] * ia : SS[q];
        TM[q] = T;
        sum += T;
        if (T >= TCOLD) {
          if (i < h0) h0 = i;
          h1 = i;
        }
        const a = Math.round(Math.min(1, S2 * 0.35) * sm * (1 - Math.min(1, T * 1.6)));
        s32[q] = (row | ((a > 255 ? 255 : a < 0 ? 0 : a) << 24)) >>> 0;
      }
      HOT0[j] = h0;
      HOT1[j] = h1;
    }
    // 2 倍の細かさに広げてから色を引く（広げてから色にするので、炎のふちがぼやけない）。
    // 細かいゆらぎで引く場所を少しずらす（上ほど大きく＝舌の先がちらつく）
    const scr = Math.floor(st.t * 60) & 63;
    f32.fill(FLUT[0]);
    for (let y = 0; y < FY; y++) {
      const gy0 = (y + 0.5) / UP - 0.5,
        amp = 0.25 + 1.1 * clamp(1 - y / (RB * UP)),
        nr = ((y + scr) & 63) * 64;
      // この行が引きうるマスの行（ゆらぎのずれの分まで）で、熱いマスのある横の範囲だけを塗る
      let h0 = NX,
        h1 = -1;
      for (let j = Math.max(0, Math.floor(gy0 - amp * 0.6)), je = Math.min(NY - 1, Math.floor(gy0 + amp * 0.6) + 1); j <= je; j++) {
        if (HOT0[j] < h0) h0 = HOT0[j];
        if (HOT1[j] > h1) h1 = HOT1[j];
      }
      if (h1 < 0) continue;
      const x0 = Math.max(0, Math.floor((h0 - amp - 1) * UP)),
        x1 = Math.min(FX, Math.ceil((h1 + amp + 1) * UP) + 1);
      for (let x = x0, q = y * FX + x0; x < x1; x++, q++) {
        const z = (nr + (x & 63)) * 2;
        let gx = (x + 0.5) / UP - 0.5 + NZ[z] * amp,
          gy = gy0 + NZ[z + 1] * amp * 0.6;
        gx = gx < 0 ? 0 : gx > NX - 1.001 ? NX - 1.001 : gx;
        gy = gy < 0 ? 0 : gy > NY - 1.001 ? NY - 1.001 : gy;
        const i0 = gx | 0,
          j0 = gy | 0,
          fa = gx - i0,
          fb = gy - j0,
          kk = j0 * NX + i0,
          T = (TM[kk] * (1 - fa) + TM[kk + 1] * fa) * (1 - fb) + (TM[kk + NX] * (1 - fa) + TM[kk + NX + 1] * fa) * fb;
        f32[q] = FLUT[T <= 0 ? 0 : T >= 1.3 ? 255 : (T * 196) | 0];
      }
    }
    fgc.putImageData(fimg, 0, 0);
    sgc.putImageData(simg, 0, 0);
    st.Lf += (Math.min(1.3, sum / 1050) - st.Lf) * 0.3;
    st.Ls += (st.Lf - st.Ls) * (1 - Math.exp(-dts / 2.5)); // 炎の明るさを約 2.5 秒でならした値（手前の石の明暗の揺らぎの基準）
  }
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(smc, DX, DY, GW, GH); // 煙（炎の後ろ）
  // 炎の光のにじみ（後ろの景色と薪をほんのり照らす。木肌に隠されない）
  // 2026-12-11「焚き火を軽く」: 窓の大きさの絵にぼかしを掛けるのをやめ、4 分の 1 の小さな絵でぼかしてから広げる（同じ半径。にじみなので細部は要らない）
  {
    const sp = CSp / UP, // 炎の絵の 1px が画面の何 px か
      rs = Math.max(4, 20 * s) / sp / GD;
    gg.clearRect(0, 0, gc.width, gc.height);
    gg.filter = `blur(${rs.toFixed(2)}px)`;
    gg.imageSmoothingQuality = 'high';
    gg.drawImage(fc, GP, GP, FX / GD, FY / GD);
    gg.filter = 'none';
    const m = GD * sp;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.3;
    ctx.drawImage(gc, DX - GP * m, DY - GP * m, gc.width * m, gc.height * m);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // 薪と熾火（冷めた薪の上に、薪ごとの熾火の光を足す。光＝その薪のプロセスの CPU、ゆっくり明滅）
  const [lx, ly] = G.T(BOX.logs[0], BOX.logs[1]),
    lw = LW * s,
    lh = LH * s;
  if (PIC.logs) ctx.drawImage(PIC.logs, lx, ly, lw, lh);
  if (PIC.ember) {
    const eg = ec.getContext('2d');
    eg.globalCompositeOperation = 'copy';
    eg.globalAlpha = 1;
    eg.fillStyle = '#000';
    eg.fillRect(0, 0, LW, LH);
    eg.globalCompositeOperation = 'lighter';
    SL.forEach((L, n) => {
      let a = (L.p ? 0.4 + 0.85 * Math.min(1, L.cpu / 12) : 0.22) * (0.8 + 0.2 * Math.sin(now * 0.6 + L.ph)) * (0.8 + 0.2 * clamp(st.Lf));
      while (a > 0.01) {
        eg.globalAlpha = Math.min(1, a);
        eg.drawImage(PIC.ember, 0, n * LH, LW, LH, 0, 0, LW, LH);
        a -= 1;
      }
    });
    // 明滅のむら（ゆっくり動く模様。熾火の場所ごとに息をするように明るさが変わる）
    const d = nzi.data;
    for (let y = 0, q = 0; y < 16; y++)
      for (let x = 0; x < 32; x++, q += 4) {
        const v = vn(x * 0.55 + now * 0.35, y * 0.55 - now * 0.5) * 0.7 + vn(x * 1.3 - now * 1.1, y * 1.3 + 9) * 0.3;
        d[q] = d[q + 1] = d[q + 2] = 255;
        d[q + 3] = Math.round(clamp((v - 0.25) * 1.6) * 255);
      }
    nzg.putImageData(nzi, 0, 0);
    const e2 = ec2.getContext('2d');
    e2.globalCompositeOperation = 'copy';
    e2.drawImage(ec, 0, 0);
    e2.globalCompositeOperation = 'destination-in';
    e2.imageSmoothingQuality = 'high';
    e2.drawImage(nzc, 0, 0, LW, LH);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.72;
    ctx.drawImage(ec, lx, ly, lw, lh);
    ctx.globalAlpha = 0.65;
    ctx.drawImage(ec2, lx, ly, lw, lh);
    ctx.restore();
  }
  // 炎（木肌の後ろは隠す。熾火のすき間からは手前に立つ）
  {
    const gw = Math.max(1, Math.ceil(GW)),
      gh = Math.max(1, Math.ceil(GH));
    if (fo.width !== gw || fo.height !== gh) {
      fo.width = gw;
      fo.height = gh;
    }
    const g = fo.getContext('2d');
    g.globalCompositeOperation = 'copy';
    g.imageSmoothingQuality = 'high';
    g.drawImage(fc, 0, 0, gw, gh);
    if (PIC.occ) {
      g.globalCompositeOperation = 'destination-out';
      g.drawImage(PIC.occ, lx - DX, ly - DY, lw, lh);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(fo, DX, DY);
    ctx.restore();
  }
  // 火の粉＝処理の切り替え（ふだんとの比で数が増える。冷えて 白→黄→橙→暗い赤）。多くは低く跳ねてすぐ消え、たまに舞い上がる
  if (CFG.particles) {
    const rate = 5 * Math.min(3, kr),
      emit = (gi, gj, hi) =>
        st.sp.push({
          x: DX + gi * CSp,
          y: DY + gj * CSp,
          vx: (rnd() - 0.5) * (hi ? 80 : 110) * k,
          vy: -(hi ? 80 + rnd() * 120 : 50 + rnd() * 70) * k,
          h: 1,
          hi,
          life: hi ? 2 + rnd() * 2.2 : 0.5 + rnd() * 0.7,
          sz: 0.9 + rnd() * 1.2,
          ph: rnd() * 7
        });
    if (st.sp.length < 80 && rnd() < rate * dts) {
      const q = src[(rnd() * src.length) | 0];
      emit(q.i + (rnd() - 0.5) * 14 * Q, RB - 10 * Q - rnd() * 18 * Q, rnd() < 0.2);
    }
    // ごくたまに薪がはぜて、2〜4 粒が跳ねる（高く上がるのは 1 粒だけ）
    if (st.sp.length < 70 && rnd() < 0.08 * Math.min(2, kr) * dts) {
      const q = src[(rnd() * src.length) | 0],
        gi = q.i + (rnd() - 0.5) * 10 * Q,
        gj = RB - 10 * Q - rnd() * 12 * Q,
        m = 2 + ((rnd() * 3) | 0);
      for (let n = 0; n < m; n++) emit(gi + (rnd() - 0.5) * 3 * Q, gj, n === 0);
    }
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const p of st.sp) {
    const gi = (p.x - DX) / CSp,
      gj = (p.y - DY) / CSp,
      inside = gi > 1 && gi < NX - 2 && gj > 1 && gj < NY - 2,
      fu = inside ? sample(FL.u, gi, gj) * CSp : 0,
      fv = inside ? sample(FL.v, gi, gj) * CSp : -40 * k,
      kk = p.hi ? (inside ? 2.4 : 0.6) : 0.35; // 低い火の粉は炎の流れにあまり乗らない
    p.vx += (fu - p.vx) * kk * dts + Math.sin(st.t * 3 + p.ph) * 30 * k * dts;
    p.vy += (fv - p.vy) * kk * dts + (p.hi ? -28 * p.h : 90) * k * dts;
    p.x += p.vx * dts;
    p.y += p.vy * dts;
    p.h -= dts / p.life;
    if (p.h <= 0) continue;
    const c = heat(0.25 + p.h * 1.05),
      a = Math.min(1, p.h * 2.2),
      lw2 = p.sz * Math.max(0.6, Math.sqrt(k) * 1.1);
    ctx.strokeStyle = rgba(c, a);
    ctx.lineWidth = lw2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
    ctx.stroke();
    if (a > 0.3) {
      dot(p.x, p.y, lw2 * 4, a * 0.3, c[0], c[1], c[2]);
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
  st.sp = st.sp.filter(p => p.h > 0 && p.y > -10 && p.x > -20 && p.x < w + 20);
  // 炎のまわりの空気がほんのり照らされる（炎の勢いでゆらぐ）・窓の縁は暗く
  {
    const gy = BASEY - 110 * s,
      fl = st.Lf * (0.9 + 0.1 * vn(now * 3.1, 5)),
      gl = ctx.createRadialGradient(CX, gy, 10 * s, CX, gy, 380 * s);
    gl.addColorStop(0, `rgba(255,150,70,${0.08 * fl})`);
    gl.addColorStop(0.5, `rgba(255,110,40,${0.025 * fl})`);
    gl.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = gl;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    const vg = ctx.createRadialGradient(CX, BASEY - 60 * s, 300 * s, CX, BASEY - 60 * s, Math.max(760 * s, Math.hypot(w, h) * 0.6));
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.45)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }
  if (!PIC.bg) label('景色を読み込んでいます', w / 2, h / 2, rgba(C.hi, 0.55), 10, 'center');
  // 札・凡例・通信先
  for (const L of SL) if (L.p) at.set(L.pid, P(...L.at));
  const legItems = [
    '薪 1本＝CPU 上位のプロセス（太い薪ほどメモリが多い、赤い熾火＝CPU）',
    '炎の勢い＝PC 全体の CPU',
    '火の粉＝処理の切り替え',
    '煙＝ディスクの読み書き',
    '川面のきらめき＝ほかのプロセス（明るさ＝CPU）',
    '端の点＝通信先',
    '起動＝橙、終了＝赤',
    '河原・石・川・森は飾り'
  ];
  if (w < 720)
    legItems.splice(
      0,
      legItems.length,
      '景色は飾り',
      '薪＝CPU 上位（太いほどメモリ）',
      '炎＝CPU',
      '火の粉＝処理の切り替え',
      '煙＝ディスク',
      '川のきらめき＝ほかのプロセス',
      '起動＝橙、終了＝赤'
    );
  const cs = Math.max(0.55, Math.min(1, Math.min(w / 900, h / 840) * 1.1)),
    rx = w - 70 * cs,
    ry = Math.max(h * 0.12, legend(w, legItems, 16, false)[3] + 32 * cs);
  centerReadout(rx, ry, cs);
  const fits = startFits(w, now, legItems, [rx - 50 * cs, ry - 40 * cs, rx + 50 * cs, ry + 30 * cs]);
  const where = pid => at.get(pid) || null;
  const cz = causeSpot(fits, all, where, w, now); // 原因の札の場所を先に取る（名前の札と重ねない）
  const lv = sideLabels(
    fits,
    SL.filter(L => L.p).map(L => ({ p: L.p, at: at.get(L.pid) })),
    w,
    h,
    CX,
    { plate: 'rgba(6,4,4,.6)', dot: true }
  );
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, h, where, fits, { col: TXT, lines: false });
  // 異常の原因のプロセスに輪と札（薪か、川面のきらめき。同じ名前が複数あればメモリの多いもの）
  if (cz) {
    // 炎の橙と紛れないよう、輪の外と内に白い縁を付けて二重にする（注意・危険の色そのものは変えない）
    ctx.save();
    ctx.strokeStyle = 'rgba(255,250,240,.92)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cz.x, cz.y, cz.rr + 2.6, 0, 6.283);
    ctx.arc(cz.x, cz.y, Math.max(2, cz.rr - 2.6), 0, 6.283, true);
    ctx.stroke();
    ctx.restore();
  }
  causeDraw(cz, { plate: 'rgba(6,4,4,.78)', edge: 'rgba(255,250,240,.7)' });
  alarmTint(w, h, CX, h * 0.5);
  legend(w, legItems);
  fieldFooter(w, h, now, CX, BASEY - 80 * s, 330 * s, E.list.length, '火の粉');
}

/* ---------- 10 焚き火を囲む仲間（自己申告） ---------- */
function bg10(w, h) {
  const c = off(w, h),
    g = c.getContext('2d'),
    r = rng(23),
    hz = h * 0.42;
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#04060d');
  gr.addColorStop(0.42, '#0e1220');
  gr.addColorStop(0.46, '#0a0d14');
  gr.addColorStop(1, '#070504');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * hz) / 2600; i++) {
    g.fillStyle = `rgba(220,228,255,${0.08 + r() * 0.3})`;
    g.fillRect(r() * w, r() * hz * 0.9, 1, 1);
  }
  g.fillStyle = '#06080d'; // 向こう岸の森（飾り）
  g.beginPath();
  g.moveTo(0, hz);
  for (let x = 0; x <= w; x += 5) g.lineTo(x, hz - (0.03 + 0.06 * r()) * h);
  g.lineTo(w, hz);
  g.fill();
  g.fillStyle = 'rgba(120,140,190,.06)'; // 川
  g.fillRect(0, hz, w, h * 0.05);
  return c;
}
function ember(x, y, R, a, col) {
  if (a < 0.01) return;
  const gr = ctx.createRadialGradient(x, y, 0, x, y, R);
  gr.addColorStop(0, rgba([255, 240, 200], a));
  gr.addColorStop(0.2, rgba(col, a * 0.7));
  gr.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = gr;
  ctx.beginPath();
  ctx.arc(x, y, R, 0, 7);
  ctx.fill();
}
/* 司令役の火から、作業中の子へ火の粉が弧を描いて飛ぶ（指示を渡す見立て）。受け取った子はやさしく光る。
   時刻だけで決まる計算なので状態を持たない。P＝火の粉の間隔、T＝飛ぶ時間。光る強さ（0〜1）を返す */
const SPK = { P: 0.55, T: 1.25 };
function sparksTo(m, x0, y0, x1, y1, now, R) {
  const off = hash(m) * SPK.P,
    lift = R * 0.32 + Math.abs(x1 - x0) * 0.1;
  for (let k = 0; k < Math.ceil(SPK.T / SPK.P) + 1; k++) {
    const t0 = Math.floor((now - off) / SPK.P - k) * SPK.P + off,
      q = (now - t0) / SPK.T;
    if (q < 0 || q > 1) continue;
    const j = hash(m + Math.round(t0 * 100)) - 0.5,
      e = q * q * (3 - 2 * q),
      x = x0 + (x1 - x0) * e + j * R * 0.12 * Math.sin(q * Math.PI),
      y = y0 + (y1 - y0) * e - Math.sin(q * Math.PI) * lift * (0.8 + 0.4 * j);
    const a = Math.min(1, q * 6) * (1 - 0.35 * q);
    ember(x, y, 7, 0.55 * a, [255, 150, 60]);
    ember(x, y, 2.6, a, [255, 220, 160]);
  }
  // いちばん最近に届いた火の粉からの経過で、受け取った子の光を決める（届いた瞬間に明るく、ゆっくり消える）
  const lastArr = Math.floor((now - SPK.T - off) / SPK.P) * SPK.P + off + SPK.T;
  return Math.exp(-(now - lastArr) * 2.2);
}
/* 火の粉の飛ぶ道（sparksTo と同じ式で、揺れの両端・真ん中など 5 本）を fits に線として登録する（このあとに置く名前がその上を避ける）。
   火の粉のにじみ（半径 7）の分だけ太く */
function sparkLanes(fits, m, x0, y0, x1, y1, R) {
  const lift = R * 0.32 + Math.abs(x1 - x0) * 0.1;
  for (const j of [-0.5, -0.25, 0, 0.25, 0.5])
    fits.line(
      Array.from({ length: 17 }, (_, i) => {
        const q = i / 16,
          e = q * q * (3 - 2 * q);
        return [
          x0 + (x1 - x0) * e + j * R * 0.12 * Math.sin(q * Math.PI),
          y0 + (y1 - y0) * e - Math.sin(q * Math.PI) * lift * (0.8 + 0.4 * j)
        ];
      }),
      12
    );
}
function d10(w, h, now) {
  pal();
  const A = agents(),
    cx = w / 2,
    cy = h * 0.52,
    R = Math.min(w * 0.36, h * 0.6),
    RY = Math.min(R * 0.62, h * 0.27), // 輪の縦の半径。上下の余白が偏らないよう、窓の高さに合わせて縦にも広げる
    oa = A.sess ? 1 : 0.45;
  ctx.drawImage(
    sized('cf-10', w, h, () => bg10(w, h)),
    0,
    0,
    w,
    h
  );
  const fits = placer(),
    pos = new Map([[A.orch, [cx, cy]]]);
  const cap = Math.max(1, Math.min(12, Math.floor((R * 5) / 70))),
    shown = A.subs.slice(0, A.subs.length > cap ? cap - 1 : cap),
    more = A.subs.length - shown.length;
  shown.forEach((a, i) => {
    const an = -Math.PI / 2 + (i / Math.max(1, shown.length)) * 6.283;
    pos.set(a.m, [cx + Math.cos(an) * R, cy + Math.sin(an) * RY, an]);
  });
  // 子と司令役の名前のいまの場所は、コネクタの線が避ける
  shown.forEach(a => subAvoid(a, pos.get(a.m)[0], pos.get(a.m)[1], 12, cx, fits, [cx, cy]));
  orchAvoid(A, cx, cy + Math.max(18, R * 0.12) + 6, fits, { c: [cx, cy] });
  connectors(A, w, h, m => pos.get(m), fits, now, mcol);
  // 作業中の子へ、火から弧を描いて届く火の筋（渡す・返すの玉が走る）
  handoff(A, [cx, cy - Math.max(6, R * 0.08)], a => pos.get(a.m) || null, now, mcol, {
    list: shown,
    a: 0.45,
    w: 1.1,
    ctrl: (a, p) => [(cx + p[0]) / 2, Math.min(cy, p[1]) - R * 0.3],
    fits
  });
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const fl = A.orchBusy ? 0.8 + 0.2 * Math.sin(now * 7) * Math.sin(now * 3.1) : 0.55;
  ember(cx, cy, Math.max(10, R * 0.22) * (0.9 + 0.1 * fl), fl * oa, [255, 150, 60]); // 真ん中の火＝司令役
  shown.forEach(a => {
    const [x, y] = pos.get(a.m),
      col = a.s === 'fail' ? C.crit : [255, 200, 130],
      on = a.s === 'run' ? 0.55 + 0.35 * Math.sin(now * 2.2 + hash(a.m) * 9) : a.s === 'idle' ? 0.22 : 0.5;
    if (a.s === 'run') {
      sparkLanes(fits, a.m, cx, cy - Math.max(6, R * 0.08), x, y, R); // 名前が火の粉の飛ぶ道の上に乗らないように
      const g = sparksTo(a.m, cx, cy - Math.max(6, R * 0.08), x, y, now, R);
      ember(x, y, 26, 0.12 + 0.28 * g, [255, 185, 110]); // 受け取った子のやさしい光
    }
    ember(x, y, 9, on, col);
  });
  ctx.restore();
  shown.forEach(a => {
    const [x, y] = pos.get(a.m),
      col = a.s === 'fail' ? C.crit : mcol(a.m),
      al = a.s === 'idle' ? 0.45 : 1;
    ctx.save();
    ctx.setLineDash(SD([3, 3]));
    ctx.strokeStyle = rgba(col, 0.8 * al);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, 6.283);
    ctx.stroke(); // 点線の輪＝自己申告
    ctx.setLineDash(SD([2, 3])); // 進みも出どころで実線／破線
    ctx.strokeStyle = rgba(col, 0.9 * al);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 11, ...arcSpan(a));
    ctx.stroke();
    ctx.restore(); // 外の弧＝作業の進み
  });
  // 名前は NEON の ORBIT と同じ書式（公式の書き方の太字だけ。状態の文字・札は出さない。2026-12-01 作者の指示）
  // 線（火の筋・コネクタの線）が貫くときは、火のまわりの空いている所へ（線は fits に登録してある）
  shown.forEach(a => {
    const [x, y] = pos.get(a.m);
    fits.blockBox(x - 12, y - 12, x + 12, y + 12);
  });
  const ob = orchName(A, cx, cy + Math.max(18, R * 0.12) + 6, A.sess ? mcol(A.orch) : '#8a80a8', { fits, w, h, c: [cx, cy], defer: true });
  fits.blockBox(ob[0] - 4, ob[1] - 2, ob[2] + 4, ob[3] + 2);
  const nbs = shown.map(a => {
    const [x, y] = pos.get(a.m);
    return subName(a, x, y, 12, cx, w, h, fits, mcol(a.m), now, [cx, cy], true); // 名前は火の粉の輪のすぐ外側に、文字だけ
  });
  // 囲む輪（自己申告なので破線）。名前の場所を決めてから、名前と子の印のまわりだけ抜いて描く（輪の線を文字にかけない。印の上にも重ねない）
  ctx.save();
  ctx.setLineDash(SD([6, 5]));
  ctx.strokeStyle = rgba(C.base, 0.35 * oa);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ellipseSkip(
    cx,
    cy,
    R,
    RY,
    [ob, ...nbs, ...shown.map(a => [pos.get(a.m)[0] - 11, pos.get(a.m)[1] - 11, pos.get(a.m)[0] + 11, pos.get(a.m)[1] + 11])],
    3
  );
  ctx.stroke();
  ctx.restore();
  ob.draw();
  nbs.forEach(b => b.draw());
  if (more > 0) label(tr('ほか {n}', { n: more }), w - 8, h - 8, rgba(C.hi, 0.6), 10, 'right');
}
const d11 = (w, h) => tokenBars(w, h, { spikes: true, col: '#f3e2c0' });
export default { '07': d07, 10: d10, 11: d11 };
