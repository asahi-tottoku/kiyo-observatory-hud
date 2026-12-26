/* テーマ「ボイジャー」（VOYAGER）：静かな深宇宙を、探査機がただひたすら奥へ進む（2026-11-30 作者の案）。
     07＝作者の見本の絵（2026-12-04 差し替え。design/voyager/src.png を tools/voyager_cut.py で星雲・探査機に分ける）。
       遠い星の空は天の川の絵（2026-12-07。design/voyager/milkyway.jpg を tools/voyager_sky_cut.py で。へびつかい座と、その南の天の川の中心部）。
       星雲（へびつかい座ρ星の雲）は星座の右下・天の川のすぐ上（本物の場所。12-08 に左上から移した）、探査機は小さく右下で見切れる。
       星雲・遠い星・探査機の絵は飾り（動かさない）。進む先はラス・アルハゲの約 5.5° 西（ボイジャー 1 号の本物の向かう先）。
       明るい星＝CPU の多いプロセス上位8（光芒の長さ・明るさ＝CPU、大きさ＝メモリ。遠いので動かない）、
       流れる星＝ほかのプロセス（大きさ＝メモリ）。線にせず点のまま、進む先の近くはゆっくり（止まっては見えない）、右下へ行くほど少し速い。
         右下に多く、真ん中は少なく小さく、左上には出さない（2026-12-04 作者。見本は design/voyager/mock2.py の G）。
       流れる速さ＝処理の切り替え/s のふだんとの比、観測の線＝いちばん CPU の多いプロセス、
       スラスターの噴射と姿勢の直し（約 2°）＝観測する星の乗り換え（15 秒に 1 回まで）、水色の細い線＝通信先、
       起動＝星の芯の橙の小さな印、終了＝静かに暗くなって消える。
   10＝中心の地上の大きなアンテナ＝司令役、まわりの小さな探査機＝サブエージェント（自己申告なので線・縁は破線）。
   11＝光の帯（青白）。
   橙は起動の印と注意、赤は危険だけに使う */
import { loadFor } from '../core/themeload.js';
import { t as tr } from '../core/i18n.js';
import { D, alarmMix } from '../core/data.js';
import { ctx } from '../core/draw.js';
import { mcol, hash, hex2 } from '../core/util.js';
import { orbitFrame, orbitAt } from '../core/orbitdrag.js';
import {
  C,
  rgba,
  rng,
  off,
  sized,
  pal,
  glowDot,
  label,
  textBox,
  legend,
  named,
  kernelRate,
  fieldFooter,
  agents,
  placer,
  centerReadout,
  SD,
  arcSpan,
  causeSpot,
  causeDraw
} from './kit.js';
import { tokenBars } from './space.js';
import { CFG } from '../core/config.js';
import { NEB, NEB_R } from './voyager/neb_list.js';
import { PL } from './voyager/planet_list.js';
import {
  topPicker,
  pidSpots,
  startFits,
  sideLabels,
  extraNames,
  commLines,
  alarmTint,
  orchName,
  subName,
  subAvoid,
  handoff,
  connectors,
  plate
} from './common5.js';

const PLATE = 'rgba(2,4,12,.74)';
const STAR = '#f2f6ff',
  CYAN = '#9fe8ff',
  TAU = Math.PI * 2;

/* 10 の下地：黒〜紺の深宇宙と薄い星。どれも飾り。大きさが変わったときだけ作る */
function deepSky(w, h, seed) {
  const c = off(w, h),
    g = c.getContext('2d'),
    r = rng(seed),
    m = Math.min(w, h);
  const bg = g.createLinearGradient(0, 0, w * 0.4, h);
  bg.addColorStop(0, '#010208');
  bg.addColorStop(0.55, '#030716');
  bg.addColorStop(1, '#060c22');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  // 淡い星雲（青・藤色）
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const x = r() * w,
      y = r() * h,
      rad = m * (0.25 + r() * 0.45),
      gr = g.createRadialGradient(x, y, 0, x, y, rad),
      vi = r() < 0.4;
    gr.addColorStop(0, vi ? 'rgba(140,115,215,.035)' : 'rgba(80,120,210,.04)');
    gr.addColorStop(1, 'rgba(60,90,180,0)');
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  g.globalCompositeOperation = 'source-over';
  // 薄い星（飾り。またたかず、流れない）
  for (let i = 0; i < (w * h) / 700; i++) {
    g.fillStyle = `rgba(215,228,255,${0.04 + r() * 0.15})`;
    g.fillRect(r() * w, r() * h, 1, 1);
  }
  return c;
}

function starSprite() {
  const c = off(48, 48),
    g = c.getContext('2d'),
    gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.08, 'rgba(250,252,255,.95)');
  gr.addColorStop(0.2, 'rgba(225,235,255,.45)');
  gr.addColorStop(0.5, 'rgba(190,210,255,.12)');
  gr.addColorStop(1, 'rgba(180,200,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 48, 48);
  return c;
}
/* 明るい星（光芒＝回折の十字と、斜めの細い2本） */
function brightStar(x, y, R, len, a, col, fresh) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const gr = ctx.createRadialGradient(x, y, 0, x, y, R * 3.2);
  gr.addColorStop(0, rgba(STAR, 0.75 * a));
  gr.addColorStop(0.25, rgba(col, 0.3 * a));
  gr.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = gr;
  ctx.fillRect(x - R * 3.2, y - R * 3.2, R * 6.4, R * 6.4);
  for (const [ang, k, lw] of [
    [0, 1, 1.1],
    [Math.PI / 2, 1, 1.1],
    [Math.PI / 6, 0.5, 0.7],
    [-Math.PI / 6, 0.5, 0.7]
  ]) {
    const l = len * k,
      cx = Math.cos(ang) * l,
      cy = Math.sin(ang) * l,
      g2 = ctx.createLinearGradient(x - cx, y - cy, x + cx, y + cy);
    g2.addColorStop(0, rgba(col, 0));
    g2.addColorStop(0.5, rgba(STAR, 0.85 * a * k));
    g2.addColorStop(1, rgba(col, 0));
    ctx.strokeStyle = g2;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x - cx, y - cy);
    ctx.lineTo(x + cx, y + cy);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = fresh ? rgba(C.warn, 0.95) : rgba('#ffffff', Math.min(1, 0.6 + a));
  ctx.beginPath();
  ctx.arc(x, y, Math.max(1.1, R * 0.45), 0, TAU);
  ctx.fill();
}

/* ---------- 07 の絵（作者の見本 design/voyager/src.png を tools/voyager_cut.py で切り分けたもの） ----------
   stars.webp＝遠い星と天の川の空（tools/voyager_sky_cut.py）、nebula.webp＝へびつかい座の星雲（黒の背景。足し算で重ねる）、craft.webp＝探査機（透明の背景）。
   配置は design/voyager/mock2.py の見本 G（800 四方のとき）と同じ：探査機は小さく右下で見切れる（星雲と進む先は 12-08 に本物の場所へ。HEAD・NEB_C） */
const IMG = {};
let imgFail = false; // 絵を読めなかった（画面に知らせる）
if (typeof Image !== 'undefined')
  for (const n of ['stars', 'nebula', 'craft', 'rear']) {
    const im = new Image();
    im.onload = () => (IMG[n] = im);
    im.onerror = () => (imgFail = true);
    loadFor('voyager', im, new URL(`./voyager/${n}.webp`, import.meta.url).href);
  }
const ready = () => IMG.stars && IMG.nebula && IMG.craft;
/* 後方の景色（07 の左下の「後方」ボタンで切り替える）：rear.webp＝本物の星の位置から計算した、太陽の方向の空
   （tools/voyager_rear_cut.py。ボイジャー 1 号の後ろ＝赤経 5h13m・赤緯 -12°、オリオン座のリゲルのすぐ南）。
   太陽はそこへ描く（約 170 天文単位先なので、とても明るい星に見える。地球は太陽から 0.3° ほどで見分けられない）。
   流れる星は太陽の方向へ吸い込まれるように遠ざかる。探査機は映らない（後ろ向きのカメラ）。姿勢の直しは視界の小さな傾きで見せる */
const SUN_AT = [627, 560], // rear.webp の太陽の場所（tools/voyager_rear_cut.py の SUN_AT と同じ）
  FLIP = 0.7, // 切り替えで暗くなって戻るまで（秒）
  TILT_K = 1.08; // 後方の空を傾けるときに広げる倍率（2° 傾けても角が欠けない）
const view = { rear: false, want: false, flip: false, flipT: -9, drawT: -9, was: false },
  AWAY = 2; // これだけ描かれなかったら（ほかのテーマへ移った・窓を閉じたなど）、次は前方から始める
/* 07 の窓の左下に出すボタン（ボタンそのものは wm.js が作る。テーマは DOM にさわらない） */
export const act07 = {
  label: () => (view.want ? '前方' : '後方'),
  title: '後ろ（太陽の方向）の景色と、前（進む先）の景色を切り替える',
  cls: 'cool',
  busy: () => !view.want && !IMG.rear, // 後方の絵を読み込み終わるまでは押せない（真っ黒にしないため）
  run: () => {
    view.want = !view.want;
    view.flip = true;
  }
};
const CW = 620, // craft.webp の大きさ（tools/voyager_cut.py の CRAFT_BOX と同じ）
  CH = 729,
  /* 2026-12-08 作者「へびつかい座のこの角度は合ってるんだろうか」で本物に合わせた（stars.webp の 1254 四方の座標。tools/voyager_sky_cut.py）。
     進む先＝ボイジャー 1 号の向かう先（赤経 17h13m・赤緯 +12°、ラス・アルハゲの約 5.5° 西）。星雲＝へびつかい座ρ星の雲（赤経 16h26m・
     赤緯 -23°）で、星座の右下・天の川のすぐ上（前は左上に大きく置いていた。大きさは見せるため本物より大きい） */
  HEAD = [451, 426],
  NEB_C = [633, 970], // 星雲の真ん中
  NEB_W = 440, // 星雲の幅
  CRAFT_K = 0.53, // 探査機の倍率（800 四方のとき）
  CRAFT_R = 93, // 探査機の右端から窓の右端まで（800 四方のとき）
  CRAFT_B = 379, // 探査機の上端から窓の下端まで（800 四方のとき。下は少し見切れる）
  BUS = [450, 290], // 本体の真ん中（craft.webp の座標）。姿勢はここを中心に回す
  CAM = [505, 38], // 観測機器の台（craft.webp の座標）。観測の線はここから出る
  // 噴射のノズル（craft.webp の座標）と噴く向き。姿勢が + へ回るときは 0、- へ回るときは 1 を使う
  NOZ = [
    [
      [404, 272],
      [-0.95, -0.3]
    ],
    [
      [418, 352],
      [-0.5, 0.87]
    ]
  ],
  FLOW = [0.8, 0.6], // 景色が流れていく向き（進む先＝左上の反対）
  RATE = 0.075, // 流れる星の速さ：進む先からの距離に比例（1 秒あたりの割合。ふだんの速さのとき）
  DRIFT = 10, // 進む先の近くでも止まって見えないよう、これだけは流す（px/s、800 四方のとき）
  PUFF = 0.8, // 噴射が見えている長さ（秒）
  TURN = 1.4, // 噴射のあと、姿勢が直りきるまで（秒）
  GAP = 15; // 噴射のあいだを最低これだけあける（秒）

/* 噴射のガス：小さな白い玉を噴く向きに並べ、外ほど大きく薄く（足し算で重ねる） */
function puff(x, y, vx, vy, age, U) {
  const life = age / PUFF,
    fade = Math.pow(1 - life, 1.5),
    spr = sized('vy-spr', 48, 48, starSprite);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (age < 0.12) glowDot(x, y, 1.6 * U, '#ffffff', 1 - age / 0.12); // ノズルの小さな光
  for (let j = 0; j < 12; j++) {
    const u = (j / 11) * (8 + 70 * life) * U,
      r = (1.5 + (u * 0.4) / U) * U,
      a = fade * (1 - j / 12) * 0.5;
    ctx.globalAlpha = a;
    ctx.drawImage(spr, x + vx * u - r * 2, y + vy * u - r * 2, r * 4, r * 4);
  }
  ctx.restore();
}

/* ---------- 07 深宇宙を進む探査機 ---------- */
const pick = topPicker(8),
  spotTop = pidSpots(),
  st = { aim: null, tgt: null, tgtT: -9, pulse: 0, ang: 0, from: 0, to: 0, turnT: -99, noz: 0 };
let G = { w: 1, h: 1, cx: 0, cy: 0, pb: [0, 0, 0, 0] };
/* 明るい星の場所：左右の端の帯と、探査機の近くを避ける（PID から決まる。動かない） */
const topHome = rr => {
  const { w, h } = G,
    mx = w < 500 ? 16 : 150;
  let x = 0,
    y = 0;
  for (let i = 0; i < 14; i++) {
    x = mx + rr() * Math.max(10, w - 2 * mx);
    y = 70 + rr() * Math.max(10, h - 140);
    const [b0, b1, b2, b3] = G.pb,
      inProbe = x > b0 - 12 && x < b2 + 12 && y > b1 - 12 && y < b3 + 12,
      inCpu = Math.abs(x - G.cx) < 85 && y > G.cy - 75 && y < G.cy + 60; // 中央の CPU と、その上に出る「原因」の文字
    if (!inProbe && !inCpu) break;
  }
  return [x, y];
};
/* 流れる星の今の場所（PID ごとに覚える。見本 G と同じ流し方）。
   巡回の番号 n ごとに、PID と n から出発点を窓の中に一様に決め、進む先から外へ流す。窓を出たら n を 1 つ進めて出し直す。
   出発点が一様なので、「右下ほど濃く見せる」しきい値の傾きがそのまま見える（進む先から出発させると、進む先に寄ってしまう）。
   sp＝速さの個性、th2＝見える濃さのしきい値（どちらも PID から決まる。ちらつかない） */
const fly = new Map();
let flyW = 0,
  flyH = 0,
  flyTick = 0;
const flySeed = pid => Math.floor(hash('f' + pid) * 1e9);
const flyStart = (f, w, h) => {
  const rr = rng((f.seed + Math.imul(f.n, 0x9e3779b1)) | 0);
  f.x = rr() * w;
  f.y = rr() * h;
};
function flyOf(pid, w, h) {
  let f = fly.get(pid);
  if (!f) {
    const rr = rng(flySeed(pid));
    f = { seed: flySeed(pid), n: 0, x: 0, y: 0, age: flyTick <= 1 ? 99 : 0, sp: 0.75 + rr() * 0.5, th2: rr(), seen: 0 }; // 開いた最初の 1 コマの星だけ初めから見せ、あとから加わる星（上位8から外れたなど）はそっと現れる
    flyStart(f, w, h);
    fly.set(pid, f);
  }
  f.seen = flyTick;
  return f;
}
/* ---------- 星雲の吹き出し（2026-12-08 作者の案） ----------
   ρ星の雲のほかの星雲は、ふだんは描かない。新しい通信先ができたとき（実測。E.list に初めて出た相手）に、
   探査機のアンテナから光が伸び、星雲の本物の場所に小さな輪が付き、吹き出しが開いて拡大した絵と名前を数秒見せる。
   絵は NASA の写真（tools/voyager_neb_cut.py が design/voyager/nasa_src から切り出す。赤外線の写真は色が本物の見た目と違う）。カーソルを乗せても開く。1 つずつ、間は最低 POP_GAP 秒あける。N キーで見本。
   2026-12-08 作者: ふだんも本物の場所に小さな点線の輪と略した名前（M8 など）を淡く出す（ヒント）。後方の景色（オリオン座の方向）にも
   同じように星雲を置く（NEB_R。場所は tools/voyager_rear_cut.py と同じ計算）。 */
const NIMG = {};
if (typeof Image !== 'undefined')
  for (const n of [...NEB, ...NEB_R]) {
    const im = new Image();
    im.onload = () => (NIMG[n.id] = im);
    loadFor('voyager', im, new URL(`./voyager/neb/${n.id}.webp`, import.meta.url).href);
  }
/* 後方の太陽と惑星の吹き出し（2026-12-08 作者）：カーソルを乗せると、星雲と同じ吹き出しに NASA の写真を出す。
   PL_ON[0] が太陽、続きは PLANETS と同じ並び。xy は描いたときの今の場所（後方を描いていないときは null）。
   惑星の公転の絵は飾りなので、名札に「本物の位置ではない」と書く（設計原則 1） */
const PL_ON = PL.map(p => ({ ...p, kind: 'pl', xy: null }));
export const plState = PL_ON; // 確かめ用
if (typeof Image !== 'undefined')
  for (const n of PL) {
    const im = new Image();
    im.onload = () => (NIMG['pl_' + n.id] = im);
    loadFor('voyager', im, new URL(`./voyager/planet/${n.id}.webp`, import.meta.url).href);
  }
const POP_GAP = 40, // 吹き出しのあいだ（秒）
  POP = { beam: 0.9, ring: 0.5, open: 0.7, hold: 6, close: 0.6 }; // 段取り（秒）
const pop = {
  cur: null,
  t0: 0,
  lastEnd: -1e9,
  seen: null,
  w0: null,
  drawT: -9,
  idx: 0,
  idxR: 0,
  rv: false,
  demo: false,
  want: false,
  hover: false,
  from: null
};
export const popState = pop; // 確かめ用
/* カーソルを星雲の本物の場所に乗せても吹き出しを出す（2026-12-08 作者）。乗せている間は開いたまま、外すと閉じる。
   07 の canvas に最後に描いたときの変換を覚えて、マウスの位置をその座標へ戻す（orbitdrag.js と同じやり方） */
const ptr = { cv: null, inv: null, x: 0, y: 0, in: false, t: 0 };
export const ptrState = ptr; // 確かめ用
if (typeof document !== 'undefined')
  document.addEventListener(
    'pointermove',
    e => {
      const cv = ptr.cv;
      if (!cv || e.target !== cv || !ptr.inv) return void (ptr.in = false);
      const b = cv.getBoundingClientRect();
      if (b.width < 1 || b.height < 1) return void (ptr.in = false);
      const q = ptr.inv.transformPoint(
        new DOMPoint(((e.clientX - b.left) * cv.width) / b.width, ((e.clientY - b.top) * cv.height) / b.height)
      );
      Object.assign(ptr, { x: q.x, y: q.y, in: true, t: performance.now() });
    },
    true
  );
if (typeof document !== 'undefined')
  document.addEventListener('pointerout', e => {
    if (!e.relatedTarget) ptr.in = false; // ブラウザの窓の外へ出た
  });
if (typeof addEventListener !== 'undefined')
  addEventListener('keydown', e => {
    if (CFG.theme !== 'voyager' || (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName))) return;
    if ((e.key === 'n' || e.key === 'N') && !pop.cur) pop.want = true;
  });
/* テーマが替わったら（side.js の setTheme が出す）、指先を消す（描画が止まるので、カーソルを置いたままだと残る）。
   戻ってきたときは 2 秒以内でも通信先の基準を作り直す */
if (typeof document !== 'undefined')
  document.addEventListener('themechange', () => {
    pop.drawT = -9;
    ptr.in = false;
    const cv = ptr.cv;
    if (!cv) return;
    delete cv.dataset.hoverCursor;
    if (cv.style.cursor === 'pointer') cv.style.cursor = '';
  });
/* 長い 1 行を、幅 maxW に収まるよう「・」の所で折る。括弧（）の外の「・」で折り、それでも長い行だけ括弧の中でも折る */
function wrapDots(t, z, maxW) {
  const wide = s => {
      const b = textBox(s, 0, 0, z, 'left');
      return b[2] - b[0] > maxW;
    },
    pack = parts => {
      const out = [];
      let cur = '';
      for (const p of parts) {
        const nx = cur ? cur + '・' + p : p;
        if (cur && wide(nx)) {
          out.push(cur + '・');
          cur = p;
        } else cur = nx;
      }
      return [...out, cur];
    },
    top = [];
  let d = 0,
    seg = '';
  for (const ch of t) {
    if (ch === '（' || ch === '(') d++;
    else if (ch === '）' || ch === ')') d--;
    if (ch === '・' && d <= 0) {
      top.push(seg);
      seg = '';
    } else seg += ch;
  }
  top.push(seg);
  return pack(top).flatMap(l => (wide(l) ? pack(l.split('・')) : [l]));
}
/* ---------- 浮かぶ星雲（2026-12-11 作者「へびつかい座が常に出ていて見慣れてしまう」） ----------
   CFG.vyNeb.on のとき、星雲（前方＝へびつかい座ρ星の雲と NEB、後方＝NEB_R）はふだん隠し、間を置いてランダムな順で一つずつ、
   本物の場所にふわっと浮かべては消す（飾り）。順番は袋（シャッフル）から引き、一巡するまで同じものは出さない。
   前の「新しい通信先ができたら吹き出しを開く」（実測）はこの順番係に統合し、次の星雲を早めるだけにした（二重に動かさない）。
   カーソルを乗せたときの丸い吹き出し（nebulaPop）は今まで通りで、この順番とは別。オフなら前の形のまま */
const RHO = { id: 'rho', tag: 'ρ Oph', at: NEB_C, rho: true }, // へびつかい座ρ星の雲（遠景の絵 nebula.webp。吹き出しは無い）
  flo = { act: [], bag: [], last: null, next: 0, lastEnd: -1e9, view: null, drawT: -9, kick: false };
export const floState = flo; // 確かめ用
const smooth = q => (q <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q));
/* 次に浮かべるまでの間（秒）。CPU につなぐときは CPU 10% 以下で最短、80% 以上で最長（その間はなめらかに） */
function floGap(P) {
  const a = Math.min(P.gapMin, P.gapMax),
    b = Math.max(P.gapMin, P.gapMax);
  return a + (b - a) * (P.cpu ? smooth(((D.disp.cpuSlow || 0) - 10) / 70) : Math.random());
}
/* 袋から次の星雲を引く（空なら詰め直す。詰め直した最初が前回と同じなら入れ替える。今出ているものは飛ばす） */
function floPick(list) {
  for (let k = 0; k < list.length * 2 + 2; k++) {
    if (!flo.bag.length) {
      const g = list.slice();
      for (let i = g.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [g[i], g[j]] = [g[j], g[i]];
      }
      if (g.length > 1 && g[g.length - 1] === flo.last) [g[0], g[g.length - 1]] = [g[g.length - 1], g[0]]; // 袋の後ろから引く
      flo.bag = g;
    }
    const n = flo.bag.pop();
    if (!flo.act.some(f => f.n === n)) return n;
  }
  return null;
}
/* 丸くぼかした写真（写真ごとに 1 回だけ作る） */
const SOFT = new Map();
function softNeb(im) {
  if (SOFT.has(im)) return SOFT.get(im);
  const n = 192,
    c = off(n, n),
    g = c.getContext('2d');
  g.drawImage(im, 0, 0, n, n);
  g.globalCompositeOperation = 'destination-in';
  const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(0.45, 'rgba(0,0,0,.85)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, n, n);
  SOFT.set(im, c);
  return c;
}
function nebFloat(w, h, now, RV, toXY, bsc, bgOn) {
  const P = CFG.vyNeb,
    list = RV ? NEB_R : [RHO, ...NEB],
    life = P.fin + P.hold + P.fout;
  // 描かれていなかった（ほかのテーマ・窓を閉じた）あとや、前方と後方を替えたときは、何も出ていない所から始める
  // 袋は前方と後方を替えたときだけ空にする（描かれていなかっただけなら、一巡の途中から続けて同じものを続けない）
  const moved = flo.view !== RV;
  if (moved) Object.assign(flo, { bag: [], view: RV });
  if (moved || now - flo.drawT > AWAY) Object.assign(flo, { act: [], next: now + floGap(P), kick: false });
  flo.drawT = now;
  const max = Math.max(1, P.max | 0),
    n0 = flo.act.length;
  flo.act = flo.act.filter(f => now - f.t0 < life);
  if (flo.act.length < n0) {
    flo.lastEnd = now;
    if (flo.next === Infinity) flo.next = now + floGap(P); // 満ちていた所が空いたら、そこから間を置く
  }
  // 新しい通信先ができた（実測）：空きがあれば次を早める（消えてから少しは間を置く）
  if (flo.kick) {
    flo.kick = false;
    if (flo.act.length < max) flo.next = Math.min(flo.next, Math.max(now, flo.lastEnd + Math.min(3, P.gapMin)));
  }
  if (!bgOn) return;
  if (now >= flo.next && flo.act.length < max) {
    const n = floPick(list);
    if (n) {
      flo.act.push({ n, t0: now });
      flo.last = n;
    }
    flo.next = flo.act.length >= max ? Infinity : now + floGap(P);
  }
  if (!flo.act.length) return;
  const U0 = Math.min(w, h) / 800,
    RR = NEB_W * bsc * 0.46; // へびつかい座ρ星の雲の見える半径（絵の幅の 0.46 で雲の端まで入る。2026-12-13 作者「円からはみ出さないように」）
  ctx.save();
  for (const f of flo.act) {
    const t = now - f.t0,
      q = t < P.fin ? smooth(t / P.fin) : t < P.fin + P.hold ? 1 : 1 - smooth((t - P.fin - P.hold) / P.fout),
      a = q * P.alpha;
    if (a < 0.005) continue;
    const [x, y] = toXY(f.n.at);
    let r;
    if (f.n.rho) {
      if (!IMG.nebula) continue;
      const nw = NEB_W * bsc,
        nh = (IMG.nebula.height / IMG.nebula.width) * nw;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a;
      ctx.drawImage(IMG.nebula, x - nw / 2, y - nh / 2, nw, nh);
      r = RR;
    } else {
      const im = NIMG[f.n.id];
      if (!im) continue;
      // 大きさ: へびつかい座と同じ（2026-12-13 作者）か、本物の大きさの順（前の形）。丸くぼかした写真は半径 r の縁で消える
      r = P.big ? RR : (32 + 13 * Math.log10(1 + (f.n.real || 10))) * Math.max(0.6, U0);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = a;
      ctx.drawImage(softNeb(im), x - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (P.ring) {
      ctx.strokeStyle = rgba(C.base, 0.55 * q);
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU); // 雲が収まる円（前は半径の 0.8 で、へびつかい座がはみ出していた）
      ctx.stroke();
      ctx.setLineDash([]);
      label(f.n.tag, x + r * 0.74, y - r * 0.74, rgba(C.base, 0.75 * q), 9, 'left');
    }
  }
  ctx.restore();
}
const ease = q => (q <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q));
function nebulaPop(w, h, now, E, cam, RV, toXY, bgOn) {
  // 07 が描かれていなかった（ほかのテーマへ移った・窓を閉じて開き直した・画面が隠れたなど）あとは、描かれ始めた時点として
  // 通信先の基準を作り直す（描かれていなかった間に増えた相手を「新しい」としない）
  // N キーの見本も、描かれていなかった間に押したものは捨てる
  if (now - pop.drawT > AWAY || (ctx.canvas && ptr.cv !== ctx.canvas)) Object.assign(pop, { seen: null, w0: null, want: false });
  pop.drawT = now;
  // マウスの位置を読むため、この canvas と変換を覚える
  if (ctx.canvas && typeof ctx.getTransform === 'function') {
    if (ptr.cv !== ctx.canvas) ptr.in = false;
    ptr.cv = ctx.canvas;
    try {
      ptr.inv = ctx.getTransform().inverse();
    } catch (_) {
      ptr.inv = null;
    }
  }
  const list = !bgOn ? [] : RV ? NEB_R : NEB, // 遠景の絵が読めていないときは、黒い画面に星雲のヒントを出さない
    U0 = Math.min(w, h) / 800,
    inside = ptr.in && ptr.x >= 0 && ptr.y >= 0 && ptr.x <= w && ptr.y <= h,
    // 本物の場所が窓の外（または凡例・左下の文字の所）に出る星雲は、今の窓の形の枠の中へ寄せる（2026-12-09 作者。M57 が上の端で切れていた）。
    // 右は略した名前の幅、上は凡例（3 行まで）、下は REMOTE の文字のぶん空ける
    inFrame = at => {
      const [x, y] = toXY(at);
      return [Math.min(Math.max(x, 14), Math.max(14, w - 60)), Math.min(Math.max(y, 64), Math.max(64, h - 30))];
    };
  let over = null;
  // 星雲の場所のヒント：小さな点線の輪と略した名前を、ゆっくり明滅させて淡く出す。カーソルが窓の中にあるときは少し濃く。
  // いちばん近い星雲に乗っていれば、それを開く（開いている星雲は吹き出しの輪があるので描かない）
  let bd = Math.max(16, 22 * U0);
  const hr = 5 * Math.max(0.8, U0);
  ctx.save();
  ctx.lineWidth = 1;
  list.forEach((m, i) => {
    const [x, y] = inFrame(m.at);
    if (inside) {
      const d = Math.hypot(ptr.x - x, ptr.y - y);
      if (d < bd) {
        bd = d;
        over = m;
      }
    }
    if (m === pop.cur || (CFG.vyNeb.on && !inside)) return; // 浮かべる形のときは、カーソルが窓の中にあるときだけヒントを出す
    const a = inside ? 0.6 : 0.3 + 0.14 * (0.5 + 0.5 * Math.sin((now * TAU) / 7 + i * 1.9));
    ctx.setLineDash([1.5, 3]);
    ctx.strokeStyle = rgba(C.base, a);
    ctx.beginPath();
    ctx.arc(x, y, hr, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    glowDot(x, y, 0.9, C.base, a);
    label(m.tag, x + hr + 2, y - hr + 1, rgba(C.base, a * 0.9), 9, 'left');
  });
  ctx.restore();
  // 後方では太陽と惑星にも乗せられる（動くので当たりは少し広め。ヒントは描かない＝もう見えている）
  if (RV && inside)
    for (const m of PL_ON) {
      if (!m.xy) continue;
      const d = Math.hypot(ptr.x - m.xy[0], ptr.y - m.xy[1]) * 0.8;
      if (d < bd) {
        bd = d;
        over = m;
      }
    }
  if (ptr.cv) {
    ptr.cv.dataset.hoverCursor = over ? 'pointer' : ''; // orbitdrag.js がマウスの動きで戻すときに使う（ちらつかないように）
    ptr.cv.dataset.hoverTheme = 'voyager'; // ほかのテーマのときは orbitdrag.js が使わない
    ptr.cv.style.cursor = over ? 'pointer' : ptr.cv.style.cursor === 'pointer' ? '' : ptr.cv.style.cursor;
  }
  const Tb = POP.beam + POP.ring,
    To = Tb + POP.open,
    Th = To + POP.hold;
  if (over) {
    if (pop.cur !== over)
      Object.assign(pop, { cur: over, t0: now - POP.beam, demo: false, hover: true, from: null, rv: RV }); // 光は省いて輪から始める
    else {
      if (!pop.hover) pop.from = pop.t0; // 通信や N キーで開いていた吹き出し：外したら、もとの残りの時間まで見せる
      pop.hover = true;
      const t = now - pop.t0;
      if (t > To) pop.t0 = now - To; // 乗せている間は開いたまま
    }
  } else if (pop.hover) {
    pop.hover = false;
    pop.t0 = pop.from != null ? Math.max(now - Th, pop.from) : now - Th; // 外したら閉じはじめる（もとの残りがあればそれまで）
    pop.from = null;
  }
  const ips = E.list.map(e => e.ip);
  let fresh = false;
  // 開いたときにすでにある通信先は数えない。データが届く前（一覧が空）に基準を作ると、最初の相手が全部「新しい」になるので、
  // 一覧が空でなくなったとき（ずっと空なら 5 秒たったとき）に基準を作る
  if (!pop.seen) {
    if (pop.w0 == null) pop.w0 = now;
    if (ips.length || now - pop.w0 > 5) pop.seen = new Set(ips);
    else ips.length = 0;
  }
  // 新しい＝この一覧に初めて出た、かつサーバーが「前の回にどこにも無かった」（new）と言う相手。上位 80 件に入っただけの古い相手は数えない
  if (pop.seen) {
    const nw = new Set();
    for (const c of (D.S && D.S.conns) || []) if (c.new) nw.add(c.ip);
    for (const ip of ips) if (!pop.seen.has(ip) && nw.has(ip)) fresh = true;
    pop.seen = new Set(ips); // 今ある相手だけ覚える（増え続けないように）
  }
  if (fresh && CFG.vyNeb.on) flo.kick = true; // 浮かべる形のときは、吹き出しを開かず次の星雲を早める（nebFloat）
  if (!pop.cur && bgOn && (pop.want || (fresh && !CFG.vyNeb.on && now - pop.lastEnd > POP_GAP))) {
    pop.hover = false;
    const n = RV ? NEB_R[pop.idxR++ % NEB_R.length] : NEB[pop.idx++ % NEB.length];
    Object.assign(pop, { cur: n, t0: now, demo: pop.want, want: false, rv: RV });
  }
  const n = pop.cur;
  if (!n) return;
  const t = now - pop.t0,
    T1 = POP.beam,
    T2 = T1 + POP.ring,
    T3 = T2 + POP.open,
    T4 = T3 + POP.hold,
    T5 = T4 + POP.close;
  if (pop.rv !== RV || t > T5 || t < 0 || (n.kind === 'pl' && !n.xy)) {
    // 前方と後方を切り替えたら閉じる
    pop.cur = null;
    pop.lastEnd = now;
    return;
  }
  const [tx, ty] = n.xy || inFrame(n.at),
    U = Math.min(w, h) / 800,
    col = C.base,
    fade = t > T4 ? 1 - (t - T4) / POP.close : 1;
  ctx.save();
  // 1. アンテナから星雲の場所へ伸びる光
  const qb = ease(t / T1),
    bx = cam[0] + (tx - cam[0]) * qb,
    by = cam[1] + (ty - cam[1]) * qb;
  const gl = ctx.createLinearGradient(cam[0], cam[1], bx, by);
  gl.addColorStop(0, rgba(col, 0));
  gl.addColorStop(1, rgba(col, 0.7 * fade * (t < T2 ? 1 : 0.35)));
  ctx.strokeStyle = gl;
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 5]);
  ctx.beginPath();
  ctx.moveTo(cam[0], cam[1]);
  ctx.lineTo(bx, by);
  ctx.stroke();
  ctx.setLineDash([]);
  if (t < T1) glowDot(bx, by, 1.8, col, 0.9);
  // 2. 本物の場所の小さな輪
  const rr = 7 * Math.max(0.8, U);
  if (t >= T1) {
    const qr = ease((t - T1) / POP.ring);
    ctx.strokeStyle = rgba(col, 0.8 * fade);
    ctx.beginPath();
    ctx.arc(tx, ty, rr * (2.2 - 1.2 * qr), 0, TAU);
    ctx.stroke();
  }
  // 3. 吹き出し：窓の上の真ん中（名札・CPU の数字・探査機の無い、空いている所）に開く。本物の場所が近すぎるときは右へずらす
  if (t >= T2) {
    const R = Math.max(55, Math.min(130, Math.min(w, h) * 0.15));
    // 後方では真ん中に太陽があるので、星雲と反対の側の上に開く
    let bxc = RV ? (tx < w * 0.5 ? w * 0.75 : w * 0.25) : w * 0.5,
      byc = Math.max(R + 70, h * (RV ? 0.3 : 0.34));
    if (Math.hypot(bxc - tx, byc - ty) < R * 1.7) bxc = tx + R * 1.9;
    bxc = Math.max(R + 12, Math.min(w - R - 12, bxc));
    const qo = ease((t - T2) / POP.open) * fade,
      r = R * (0.15 + 0.85 * qo);
    // 引き出しの線（輪の縁から吹き出しの縁へ）
    const ang = Math.atan2(byc - ty, bxc - tx);
    ctx.strokeStyle = rgba(col, 0.55 * qo);
    ctx.beginPath();
    ctx.moveTo(tx + Math.cos(ang) * rr, ty + Math.sin(ang) * rr);
    ctx.lineTo(bxc - Math.cos(ang) * r, byc - Math.sin(ang) * r);
    ctx.stroke();
    // 中身
    ctx.save();
    ctx.beginPath();
    ctx.arc(bxc, byc, r, 0, TAU);
    ctx.fillStyle = `rgba(0,0,0,${(0.88 * qo).toFixed(3)})`;
    ctx.fill();
    ctx.clip();
    const im = NIMG[n.kind === 'pl' ? 'pl_' + n.id : n.id];
    if (im) {
      const z = r * 2.02 * (1 + 0.03 * Math.min(1, (t - T2) / (T4 - T2))); // 写真の幅を吹き出しの直径に合わせる（まわりの宇宙まで見せる）。ゆっくり寄る
      ctx.globalAlpha = qo; // 写真（星の背景ごと）をそのまま重ねる
      ctx.drawImage(im, bxc - z / 2, byc - z / 2, z, z);
    }
    ctx.restore();
    ctx.strokeStyle = rgba(col, 0.75 * qo);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(bxc, byc, r, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = rgba(col, 0.2 * qo);
    ctx.beginPath();
    ctx.arc(bxc, byc, r + 4, 0, TAU);
    ctx.stroke();
    // 名前（星雲は 3 行、太陽と惑星は 4 行。窓の幅に収まるよう、札ごと左右へ寄せる）
    if (qo > 0.6) {
      const a = (qo - 0.6) / 0.4,
        real = n.real >= 60 ? `${(n.real / 60).toFixed(1)}°` : `${n.real}′`,
        rows = [[tr(n.name), 13, rgba('#ffffff', 0.92 * a)]];
      if (n.kind !== 'pl')
        rows.push([
          tr('{con}・本物の大きさ {real}・{band}{demo}', { con: tr(n.con), real, band: tr(n.band), demo: pop.demo ? tr('・見本') : '' }),
          10,
          rgba(col, 0.8 * a)
        ]);
      else {
        rows.push([tr('写した: {by}', { by: tr(n.by) }), 10, rgba(col, 0.8 * a)]);
        rows.push([
          tr(n.id === 'sun' ? 'ここからはとても明るい星に見える' : '公転の絵は飾り（本物の位置ではない）'),
          10,
          rgba(col, 0.8 * a)
        ]);
      }
      rows.push([tr('写真: {c}', { c: n.credit }), 9, rgba('#ffffff', 0.5 * a)]);
      // 窓より長い行は「・」の所で折る（とても狭い 07 で両端が切れないように）。括弧の外の「・」を先に使う
      const fit = rows.flatMap(([t, z, c]) => wrapDots(t, z, w - 20).map(s => [s, z, c]));
      const gap = k => (k ? (fit[k][1] >= 13 ? 16 : fit[k - 1][1] >= 13 ? 16 : 14) : 0),
        ys0 = [];
      fit.forEach((_, k) => ys0.push(k ? ys0[k - 1] + gap(k) : 0));
      const H = ys0[ys0.length - 1] + 14,
        below = byc + R + H + 24 < h - 30,
        above = byc - R - H - 6 >= 16;
      // 上にも下にも入らない背の低い窓では、吹き出しの横（広い側）に縦の真ん中をそろえて置く
      let ly = below ? byc + R + 16 : byc - R - H - 6,
        lx = bxc;
      if (!below && !above) {
        const wd = Math.max(...fit.map(([t, z]) => textBox(t, 0, 0, z, 'left')).map(b => b[2] - b[0])) + 8;
        lx = bxc > w / 2 ? bxc - R - 10 - wd / 2 : bxc + R + 10 + wd / 2;
        ly = Math.max(16, Math.min(h - H - 4, byc - H / 2 + 8));
      }
      const ys = ys0.map(y => ly + y),
        bs = fit.map(([t, z], k) => textBox(t, lx, ys[k], z, 'center')),
        x0 = Math.min(...bs.map(b => b[0])) - 4,
        x1 = Math.max(...bs.map(b => b[2])) + 4,
        dx = x1 - x0 > w - 12 ? w / 2 - (x0 + x1) / 2 : Math.max(6 - x0, Math.min(0, w - 6 - x1));
      plate([x0 + dx, bs[0][1] - 2, x1 + dx, bs[bs.length - 1][3] + 2], PLATE);
      fit.forEach(([t, z, c], k) => label(t, lx + dx, ys[k], c, z, 'center'));
    }
  }
  ctx.restore();
}

function d07(w, h, now, dt) {
  pal();
  dt = Math.min(0.2, dt || 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  if (now - view.drawT > AWAY) Object.assign(view, { rear: false, want: false, flip: false, flipT: -9 });
  view.drawT = now;
  if (view.flip) {
    view.flip = false;
    view.flipT = now;
  }
  if (now - view.flipT >= FLIP / 2) view.rear = view.want; // 暗くなりきった所で入れ替える
  for (const m of PL_ON) m.xy = null; // 後方を描いたときだけ、下で今の場所を入れる
  const RV = view.rear,
    bsc = Math.max(w, h) / 1254, // 遠景の絵（1254 四方）を窓いっぱいに広げる倍率
    sx = (w - 1254 * bsc) / 2 + SUN_AT[0] * bsc, // 太陽（後方のとき）
    sy = (h - 1254 * bsc) / 2 + SUN_AT[1] * bsc;
  const U = Math.min(w, h) / 800,
    s = Math.max(0.35, Math.min(w / 900, h / 840)),
    vx = RV ? sx : (w - 1254 * bsc) / 2 + HEAD[0] * bsc, // 進む先（この近くはゆっくり流れる）。空の絵の本物の進む先。後方では太陽
    vy = RV ? sy : (h - 1254 * bsc) / 2 + HEAD[1] * bsc,
    cw = CW * CRAFT_K * U,
    ch = CH * CRAFT_K * U,
    qx = w - CRAFT_R * U - cw, // 探査機の左上
    qy = h - CRAFT_B * U,
    cx = w * 0.22,
    cy = h * 0.55,
    k = `${Math.round(w)}x${Math.round(h)}${RV ? 'r' : ''}`;
  G = { w, h, cx, cy, pb: RV ? [sx - 60 * U, sy - 60 * U, sx + 60 * U, sy + 60 * U] : [qx + cw * 0.55, qy, qx + cw, qy + ch] };
  // 星雲の本物の場所（空の絵の座標）→ 窓の座標。後方は空の絵を太陽のまわりに傾けて広げているので、同じように動かす
  const ox = (w - 1254 * bsc) / 2,
    oy = (h - 1254 * bsc) / 2,
    ta = (st.ang * Math.PI) / 180,
    toXY = RV
      ? ([u, v]) => {
          const dx = (ox + u * bsc - sx) * TILT_K,
            dy = (oy + v * bsc - sy) * TILT_K;
          return [sx + dx * Math.cos(ta) - dy * Math.sin(ta), sy + dx * Math.sin(ta) + dy * Math.cos(ta)];
        }
      : ([u, v]) => [ox + u * bsc, oy + v * bsc];
  // 遠景（飾り。動かない）：星の空を窓いっぱいに、星雲を足し算で。後方は計算した空と太陽（姿勢の直しの分だけ傾ける）
  if (RV && IMG.rear) {
    const bg = sized('vy-07r', w, h, () => {
      const c = off(w, h);
      c.getContext('2d').drawImage(IMG.rear, (w - 1254 * bsc) / 2, (h - 1254 * bsc) / 2, 1254 * bsc, 1254 * bsc);
      return c;
    });
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate((st.ang * Math.PI) / 180);
    ctx.scale(TILT_K, TILT_K); // 傾けても窓の角が欠けないよう、少し大きく描く（太陽の場所は変わらない）
    ctx.translate(-sx, -sy);
    ctx.drawImage(bg, 0, 0, w, h);
    ctx.restore();
    planets(sx, sy, Math.min(w, h), U, now, (st.ang * Math.PI) / 180);
    sun(sx, sy, U);
    PL_ON[0].xy = [sx, sy];
  } else if (RV) {
    if (imgFail) label('絵を読めませんでした（web/themes/voyager/）', w / 2, h / 2, C.warn, 12, 'center', true);
  } else if (ready()) {
    const rho = !CFG.vyNeb.on; // 浮かべる形のときは、ρ星の雲を遠景に焼き込まない（nebFloat が浮かべる）
    const bg = sized(rho ? 'vy-07' : 'vy-07s', w, h, () => {
      const c = off(w, h),
        g = c.getContext('2d'),
        sc = Math.max(w, h) / 1254;
      g.drawImage(IMG.stars, (w - 1254 * sc) / 2, (h - 1254 * sc) / 2, 1254 * sc, 1254 * sc);
      if (!rho) return c;
      g.globalCompositeOperation = 'lighter';
      const nk = (NEB_W / IMG.nebula.width) * sc,
        nw = IMG.nebula.width * nk,
        nh = IMG.nebula.height * nk;
      g.drawImage(IMG.nebula, (w - 1254 * sc) / 2 + NEB_C[0] * sc - nw / 2, (h - 1254 * sc) / 2 + NEB_C[1] * sc - nh / 2, nw, nh);
      return c;
    });
    ctx.drawImage(bg, 0, 0, w, h);
  } else if (imgFail) label('絵を読めませんでした（web/themes/voyager/）', w / 2, h / 2, C.warn, 12, 'center', true);
  if (CFG.vyNeb.on) nebFloat(w, h, now, RV, toXY, bsc, RV ? !!IMG.rear : ready()); // 浮かぶ星雲（星やプロセスより奥）
  const kr = kernelRate(),
    { all, top, topSet } = pick(now);
  // 流れる速さ＝処理の切り替え/s のふだんとの比（実測）。見本 G と同じく「進む先から外へ広がる（a×距離）」に
  // 「右下へ b だけ流す」を足す。これは、進む先から左上へ b/a だけずらした点 (xs, ys) から a×距離で広がるのと同じ。
  // 広がり方がどこでも同じなので、一様に出した星は一様のまま（右下ほど多いのは th2 のしきい値だけで決まる）
  const a = RATE * kr,
    b = DRIFT * U * kr,
    off0 = b / Math.max(1e-6, a), // xs, ys までの距離（左上の、星を出さない所にある）
    xs = vx - FLOW[0] * off0,
    ys = vy - FLOW[1] * off0;
  // 窓の大きさが変わったら、覚えている場所を同じ割合で動かす（跳ばないように）
  if (flyW && (flyW !== w || flyH !== h))
    for (const f of fly.values()) {
      f.x *= w / flyW;
      f.y *= h / flyH;
    }
  flyW = w;
  flyH = h;
  flyTick++;
  // 前方と後方を入れ替えたら、流れる星を窓の中に出し直す（前の景色の集まり方を持ち越さない）
  if (view.was !== RV) {
    view.was = RV;
    for (const f of fly.values()) {
      f.n++;
      flyStart(f, w, h);
      f.age = 0;
    }
  }
  const pos = new Map();
  // 流れる星＝ほかのプロセス（大きさ＝メモリ、明るさ＝CPU）。進む先の近くはゆっくり、右下へ行くほど少し速く。
  // 右下に多く、真ん中は少なく小さく、左上には出さない（2026-12-04 作者）
  const Sm = Math.min(w, h),
    causeName = D.causes && D.causes[0] && D.causes[0].proc,
    commP = new Set();
  for (const c of (D.S && D.S.conns) || []) commP.add(c.pid);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of all) {
    if (topSet.has(p.o.pid)) continue;
    const f = flyOf(p.o.pid, w, h);
    // (xs, ys) からの距離が指数で増えるとおりに dt だけ進める（進む先の近くでは右下へ b ほど、右下の隅ほど速い）
    // 後方では太陽の方向へ縮む（遠ざかる）。太陽のすぐそばまで来たら出し直す
    const e = Math.exp((RV ? -1.3 : 1) * a * f.sp * dt),
      ox = RV ? vx : xs,
      oy = RV ? vy : ys;
    f.x = ox + (f.x - ox) * e;
    f.y = oy + (f.y - oy) * e;
    f.age += dt; // そっと現れる時間は、忙しさにかかわらず一定
    if (f.x < -4 || f.y < -4 || f.x > w + 4 || f.y > h + 4 || (RV && Math.hypot(f.x - vx, f.y - vy) < 14 * U)) {
      f.n++; // 窓を出たら、次の巡回の出発点へ（そっと現れる）
      flyStart(f, w, h);
      f.age = 0;
    }
    if (p.dead && p.fade <= 0) continue;
    const x = f.x,
      y = f.y,
      // 前方＝右下へどれだけ寄っているか。後方＝太陽からどれだけ離れているか（太陽の近くは少なく小さく、縁ほど大きく多く）
      ahead = RV ? Math.hypot(x - vx, y - vy) / Sm - 0.05 : ((x - vx) * FLOW[0] + (y - vy) * FLOW[1]) / Sm;
    // 通信しているプロセスと異常の原因のプロセスは、場所にかかわらず必ず見せる（水色の線・原因の輪が付く先が消えないように）
    const must = commP.has(p.o.pid) || (causeName && p.o.name === causeName);
    if (ahead < -0.12 && !must) continue;
    const near = Math.min(1, Math.max(0, ahead / 0.55)), // 0＝真ん中 1＝右下
      dens = 0.14 * Math.min(1, Math.max(0, (ahead + 0.12) / 0.12)) + 0.86 * Math.pow(near, 1.6);
    if (f.th2 > dens && !must) continue;
    if (p.fresh) {
      pos.set(p.o.pid, [x, y]);
      ctx.fillStyle = rgba(C.warn, 0.95); // 起動の印（芯だけ橙）
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, TAU);
      ctx.fill();
      continue;
    }
    const memK = 0.8 + Math.min(0.6, Math.sqrt(p.o.mem) / 25),
      r = (0.32 + near * 0.55) * memK * Math.max(0.8, U),
      al =
        Math.min(1, 0.55 + p.heat * 1.5) *
        p.fade *
        Math.min(1, f.age / 1.2) * // 出し直した直後はそっと
        (0.5 + near * 0.5) *
        (must ? 1 : Math.min(1, (dens - f.th2) / 0.12)); // しきい値をまたぐときはそっと
    if (al <= 0.02) continue;
    pos.set(p.o.pid, [x, y]); // 見えている星だけ（見えない所へ通信の線や輪を引かない）
    ctx.fillStyle = rgba(STAR, Math.min(1, al));
    if (r < 0.6) ctx.fillRect(x - 0.5, y - 0.5, 1, 1);
    else {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
  }
  for (const [pid, f] of fly) if (f.seen !== flyTick) fly.delete(pid); // 消えたプロセス・明るい星になったプロセスの分を片づける
  ctx.restore();
  // 明るい星＝CPU の多いプロセス上位8（光芒の長さ・明るさ＝CPU、大きさ＝メモリ）。遠いので動かない
  const memMax = Math.max(1, ...top.filter(Boolean).map(p => p.o.mem));
  for (const p of top) {
    if (!p) continue;
    const at = spotTop(p.o.pid, k, topHome);
    pos.set(p.o.pid, at);
    const heat = Math.sqrt(Math.min(1, p.o.cpu / 25)),
      Rs = (1.6 + 3.2 * Math.sqrt(p.o.mem / memMax)) * Math.max(0.75, s),
      len = (8 + 46 * heat) * Math.max(0.7, s),
      al = (0.35 + 0.65 * heat) * p.fade;
    if (al > 0.02) brightStar(at[0], at[1], Rs, len, al, C.base, p.fresh);
  }
  // 観測する星＝いちばん CPU の多いプロセス（2割以上上回ったときだけ乗り換える。ふらつかないように）
  const live = top.filter(p => p && !p.dead);
  const cur = live.find(p => p.o.pid === st.tgt);
  const best = live.reduce((bb, p) => (!bb || p.o.cpu > bb.o.cpu ? p : bb), null);
  if (best && (!cur || (best.o.cpu > cur.o.cpu * 1.2 + 0.5 && now - st.tgtT > 3))) {
    // 乗り換えるたびに、スラスターを小さく噴いて姿勢を直す（最初の 1 回は噴かない。せわしなくならないよう GAP 秒に 1 回まで）
    if (st.tgt !== null && now - st.turnT > GAP) {
      st.noz = st.to > 0 ? 1 : 0;
      st.from = st.ang;
      st.to = st.noz ? -1 : 2; // 度
      st.turnT = now;
    }
    st.tgt = best.o.pid;
    st.tgtT = now;
  }
  const tq = Math.min(1, Math.max(0, (now - st.turnT) / TURN)),
    te = tq * tq * (3 - 2 * tq);
  st.ang = st.from + (st.to - st.from) * te;
  const tgtP = live.find(p => p.o.pid === st.tgt) || null,
    tgtAt = tgtP ? pos.get(tgtP.o.pid) : null;
  // 探査機（飾り）：本体の真ん中を中心に、姿勢の角度だけ回して描く
  const kc = CRAFT_K * U,
    bx = qx + BUS[0] * kc,
    by = qy + BUS[1] * kc,
    rot = (st.ang * Math.PI) / 180,
    at2 = ([u, v]) => {
      const ox = (u - BUS[0]) * kc,
        oy = (v - BUS[1]) * kc;
      return [bx + ox * Math.cos(rot) - oy * Math.sin(rot), by + ox * Math.sin(rot) + oy * Math.cos(rot)];
    };
  if (IMG.craft && !RV) {
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(rot);
    ctx.drawImage(IMG.craft, -BUS[0] * kc, -BUS[1] * kc, CW * kc, CH * kc);
    ctx.restore();
  }
  // 噴射（実測：観測する星を乗り換えたとき）
  const age = now - st.turnT;
  if (age >= 0 && age < PUFF && !RV) {
    const [nz, [dx, dy]] = NOZ[st.noz],
      [x0, y0] = at2(nz),
      c = Math.cos(rot),
      sn = Math.sin(rot);
    puff(x0, y0, dx * c - dy * sn, dx * sn + dy * c, age, Math.max(0.6, U));
  }
  // カメラの向き：的の星へゆっくり向く（開いた直後は向いた姿から）
  const cam = RV ? [w * 0.5, h + 4] : at2(CAM), // 後方では窓の下の真ん中（カメラの後ろにいる探査機）から
    want = tgtAt || cam;
  if (!st.aim) st.aim = [...want];
  const ka = 1 - Math.exp(-dt / 2.2);
  st.aim[0] += (want[0] - st.aim[0]) * ka;
  st.aim[1] += (want[1] - st.aim[1]) * ka;
  const align = tgtAt ? Math.max(0, 1 - Math.hypot(want[0] - st.aim[0], want[1] - st.aim[1]) / 60) : 0;
  // 観測の線（実測）：観測機器の台から的の星へ。向ききったら光の粒が星から戻ってくる
  if (tgtAt && align > 0.02) {
    const [ex, ey] = cam,
      [tx, ty] = tgtAt,
      gl = ctx.createLinearGradient(ex, ey, tx, ty);
    gl.addColorStop(0, rgba(C.base, 0.7 * align));
    gl.addColorStop(1, rgba(C.base, 0.25 * align));
    ctx.save();
    ctx.strokeStyle = gl;
    ctx.lineWidth = 1;
    ctx.shadowColor = rgba(C.base, 0.9);
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.shadowBlur = 0;
    // 的の照準（細い輪と4つの刻み）
    const rr = 9 * Math.max(0.8, s);
    ctx.strokeStyle = rgba(C.base, 0.6 * align);
    ctx.beginPath();
    ctx.arc(tx, ty, rr, 0, TAU);
    for (const q of [0, 1, 2, 3]) {
      const c = Math.cos((q * Math.PI) / 2),
        sn = Math.sin((q * Math.PI) / 2);
      ctx.moveTo(tx + c * rr, ty + sn * rr);
      ctx.lineTo(tx + c * (rr + 4), ty + sn * (rr + 4));
    }
    ctx.stroke();
    ctx.restore();
    st.pulse = (st.pulse + dt * 0.45) % 1;
    const q = 1 - st.pulse;
    glowDot(ex + (tx - ex) * q, ey + (ty - ey) * q, 1.4, C.base, 0.8 * align);
  }
  // 中央の CPU・凡例・札・通信先
  const legItems = RV
    ? [
        '後方（太陽の方向）',
        '明るい星＝CPU の多いプロセス上位8（光芒・明るさ＝CPU、大きさ＝メモリ）',
        '遠ざかる星＝ほかのプロセス（大きさ＝メモリ。太陽の近くは少なく小さい。通信中・原因は必ず見せる）',
        '遠ざかる速さ＝処理の切り替え',
        '観測の線＝いちばん CPU の多いプロセス',
        '視界の小さな傾き＝観測する星の乗り換え（15 秒に 1 回まで）',
        '― 水色の線＝通信先',
        '● 橙＝新しい起動',
        '暗くなって消える＝終了',
        '太陽・遠い星は本物の星の位置から描いた絵（飾り）',
        '惑星と公転の尾は飾り（本物の暦・距離ではない）'
      ]
    : [
        '明るい星＝CPU の多いプロセス上位8（光芒・明るさ＝CPU、大きさ＝メモリ）',
        '流れる星＝ほかのプロセス（大きさ＝メモリ。差は小さく、右下ほど大きく多く見せる。通信中・原因は必ず見せる）',
        '流れる速さ＝処理の切り替え',
        '観測の線＝いちばん CPU の多いプロセス',
        '噴射と姿勢の直し＝観測する星の乗り換え（15 秒に 1 回まで）',
        '― 水色の線＝通信先',
        '● 橙＝新しい起動',
        '暗くなって消える＝終了',
        CFG.vyNeb.on
          ? '浮かぶ星雲＝ランダムな順に一つずつ（新しい通信先で早まる）・吹き出し＝カーソルを乗せたとき（写真は NASA。飾り）'
          : '吹き出しの星雲＝新しい通信先ができたとき・カーソルを乗せたとき（写真は NASA。飾り）',
        '探査機・星雲・遠い星は見本の絵（飾り）'
      ];
  const cs = Math.max(0.6, Math.min(1.05, s * 1.1));
  centerReadout(cx, cy, cs);
  const fits = startFits(w, now, legItems, [cx - 50 * cs, cy - 40 * cs, cx + 50 * cs, cy + 30 * cs]);
  fits.blockBox(...textBox('REMOTE 00', 10, h - 10, 10));
  fits.blockBox(w - 380, h - 22, w, h);
  fits.blockBox(...G.pb); // 探査機に札を重ねない
  for (const p of top)
    if (p && pos.has(p.o.pid))
      fits.blockBox(pos.get(p.o.pid)[0] - 6, pos.get(p.o.pid)[1] - 6, pos.get(p.o.pid)[0] + 6, pos.get(p.o.pid)[1] + 6);
  const where = pid => pos.get(pid) || null;
  const cz = causeSpot(fits, all, where, w, now); // 原因の札の場所を先に取る（名前の札と重ねない）
  const lv = sideLabels(
    fits,
    top.filter(p => p && pos.has(p.o.pid)).map(p => ({ p, at: pos.get(p.o.pid) })),
    w,
    h,
    w / 2,
    { plate: PLATE }
  );
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, h, where, fits, { col: CYAN, plate: PLATE });
  nebulaPop(w, h, now, E, cam, RV, toXY, RV ? !!IMG.rear : ready());
  causeDraw(cz, { halo: true }); // 異常の原因のプロセスに輪と札（同じ名前が複数あればメモリの多いもの）
  alarmTint(w, h, vx, vy);
  plate(legend(w, legItems, 16, false), PLATE);
  legend(w, legItems);
  fieldFooter(w, h, now, cx, cy, 400 * s, E.list.length, '星の流れ');
  // 前方と後方の切り替え：いったん暗くして入れ替える
  const fq = (now - view.flipT) / FLIP;
  if (fq >= 0 && fq < 1) {
    ctx.fillStyle = `rgba(0,0,0,${(1 - Math.abs(fq * 2 - 1)).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }
}
/* 太陽（後方の景色。飾り）：約 170 天文単位先なので円盤には見えず、とても明るい星。白いにじみと細い光の筋 */
function sun(x, y, U) {
  const R = 70 * U,
    g = ctx.createRadialGradient(x, y, 0, x, y, R);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.05, 'rgba(255,252,240,.9)');
  g.addColorStop(0.2, 'rgba(255,246,225,.22)');
  g.addColorStop(0.55, 'rgba(240,236,230,.06)');
  g.addColorStop(1, 'rgba(240,236,230,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, R, 0, TAU);
  ctx.fill();
  ctx.lineCap = 'round';
  for (const [dx, dy, L] of [
    [1, 0, 150],
    [0, 1, 34], // 縦は短く（約 4° 北のリゲルを光の筋で隠さない）
    [0.7071, 0.7071, 50],
    [0.7071, -0.7071, 50]
  ]) {
    const l = L * U,
      gl = ctx.createLinearGradient(x - dx * l, y - dy * l, x + dx * l, y + dy * l);
    gl.addColorStop(0, 'rgba(255,255,255,0)');
    gl.addColorStop(0.5, 'rgba(255,255,255,.55)');
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = gl;
    ctx.lineWidth = 1.2 * Math.max(0.7, U);
    ctx.beginPath();
    ctx.moveTo(x - dx * l, y - dy * l);
    ctx.lineTo(x + dx * l, y + dy * l);
    ctx.stroke();
  }
  ctx.restore();
  label('太陽', x + 12 * U, y + 16 * U, 'rgba(235,240,250,.75)', 10, 'left');
}
/* 惑星と公転の尾（後方の景色。飾り。2026-12-08 作者の見本）：太陽のまわりを斜めから見た楕円の上を進み、
   通った後ろに線を伸ばして、後ろほど薄く消していく（閉じた楕円にはしない）。距離は見やすく縮め、本物の暦でもない。
   速さだけはケプラーの法則らしく、外ほどゆっくり（周期∝半径^1.5。地球が ORB_T 秒で 1 周）。
   色は注意・危険のときほかの層と同じく注意色・危険色へ移る。名前は見本と同じく 4 つだけ */
const PLANETS = [
  // [名前, 半径（窓の短い辺に対して）, 色, 点の大きさ, 出だしの角度]
  ['', 0.075, '#c9b9a6', 1.1, 0.6],
  ['', 0.105, '#f3d27a', 1.4, 2.4],
  ['EARTH', 0.14, '#7fc8ff', 1.5, 4.1],
  ['', 0.18, '#ff7a5c', 1.2, 1.3],
  ['JUPITER', 0.265, '#ffb36b', 2.3, 5.2],
  ['SATURN', 0.345, '#f5e08a', 2.0, 3.0],
  ['', 0.425, '#8fe3e8', 1.6, 0.2],
  ['NEPTUNE', 0.5, '#8c8cff', 1.6, 2.0]
];
const ORB_T = 80, // 地球の 1 周（秒）
  ORB_FLAT = 0.34, // 楕円のつぶれ方（斜めから見る）
  ORB_TILT = -0.2, // 楕円の傾き（ラジアン）
  TAIL = 1.9, // 尾の長さ（ラジアン。約 110°）
  TAIL_N = 40; // 尾を描く区切りの数
function planets(x, y, S, U, now, tilt) {
  const ca = Math.cos(ORB_TILT + tilt),
    sa = Math.sin(ORB_TILT + tilt),
    at = (a, b, th) => {
      const u = a * Math.cos(th),
        v = b * Math.sin(th);
      return [x + u * ca - v * sa, y + u * sa + v * ca];
    };
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  PLANETS.forEach(([name, k, hex, pr, th0], i) => {
    const a = k * S,
      b = a * ORB_FLAT,
      th = th0 + ((TAU / ORB_T) * now) / Math.pow(k / 0.14, 1.5),
      col = alarmMix(hex2(hex)),
      lw = Math.max(1, 1.4 * U);
    // 尾：今の場所から後ろへ。区切りごとに薄くしていく（先頭ほど濃い）
    let p0 = at(a, b, th);
    for (let i = 1; i <= TAIL_N; i++) {
      const p1 = at(a, b, th - (TAIL * i) / TAIL_N),
        q = 1 - (i - 0.5) / TAIL_N;
      ctx.strokeStyle = rgba(col, 0.9 * Math.pow(q, 1.4));
      ctx.lineWidth = lw * (0.5 + 0.5 * q);
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.stroke();
      p0 = p1;
    }
    // 惑星：小さな点と細い輪、名前（2026-12-09 作者: 写真の円盤はやめて点に戻す。写真は吹き出しだけ）
    const [px, py] = at(a, b, th),
      m = Math.max(0.8, U);
    glowDot(px, py, pr * m, col, 0.9);
    ctx.strokeStyle = rgba(col, 0.55);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(px, py, (pr + 3.5) * m, 0, TAU);
    ctx.stroke();
    if (name) label(name, px + (pr + 6) * m, py - 5 * m, rgba(col, 0.8), 9, 'left');
    if (PL_ON[i + 1]) PL_ON[i + 1].xy = [px, py];
  });
  ctx.restore();
}

/* ---------- 10 地上のアンテナと探査機たち（自己申告） ---------- */
/* 地上の大きなアンテナ（司令役）。縁は破線（自己申告） */
function station(x, y, R, col, a) {
  ctx.save();
  ctx.translate(x, y);
  ctx.setLineDash(SD([Math.max(2, R * 0.08), Math.max(2, R * 0.06)])); // 本当の会話は実線（設計原則1）
  ctx.lineJoin = 'round';
  // 台座と脚
  ctx.strokeStyle = rgba(col, 0.75 * a);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-R * 0.5, R * 0.95);
  ctx.lineTo(0, R * 0.2);
  ctx.lineTo(R * 0.5, R * 0.95);
  ctx.moveTo(-R * 0.7, R * 0.95);
  ctx.lineTo(R * 0.7, R * 0.95);
  ctx.stroke();
  // 皿（右上を向く）
  ctx.save();
  ctx.rotate(-0.6);
  ctx.fillStyle = rgba(col, 0.1 * a);
  ctx.beginPath();
  ctx.ellipse(0, -R * 0.1, R * 0.8, R * 0.3, 0, 0, Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rgba(col, 0.9 * a);
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, -R * 0.1, R * 0.8, R * 0.12, 0, 0, TAU);
  ctx.stroke();
  // 給電の支柱
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-R * 0.6, -R * 0.1);
  ctx.lineTo(0, -R * 0.72);
  ctx.lineTo(R * 0.6, -R * 0.1);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}
/* 小さな探査機（サブエージェント）。皿と本体と細いブーム。縁は破線（自己申告） */
function miniProbe(x, y, r, col, a, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.setLineDash(SD([Math.max(2, r * 0.18), Math.max(1.5, r * 0.12)])); // 本当の会話は実線
  ctx.lineCap = 'round';
  ctx.strokeStyle = rgba(col, 0.6 * a);
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(r * 0.3, -r * 0.2);
  ctx.lineTo(r * 0.45, -r * 1.3);
  ctx.moveTo(r * 0.4, r * 0.2);
  ctx.lineTo(r * 1.5, r * 0.9);
  ctx.stroke();
  ctx.fillStyle = 'rgba(8,12,26,.9)';
  ctx.fillRect(r * 0.15, -r * 0.25, r * 0.5, r * 0.5);
  ctx.strokeStyle = rgba(col, 0.8 * a);
  ctx.strokeRect(r * 0.15, -r * 0.25, r * 0.5, r * 0.5);
  ctx.fillStyle = rgba(col, 0.14 * a);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.42, r, -0.1, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = rgba(col, 0.95 * a);
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();
}
function d10(w, h, now) {
  pal();
  orbitFrame(w, h);
  const A = agents(),
    cx = w / 2,
    cy = h / 2 + 4;
  ctx.drawImage(
    sized('vy-10', w, h, () => deepSky(w, h, 47)),
    0,
    0,
    w,
    h
  );
  const mg = A.conns.length && w > 330 ? 76 : 10,
    fits = placer(),
    cap = 12,
    shown = A.subs.slice(0, A.subs.length > cap ? cap - 1 : cap),
    more = A.subs.length - shown.length,
    tagW = Math.max(84, Math.min(140, w * 0.22)),
    room = Math.min(w / 2 - mg - 22, h / 2 - 40),
    Ra = Math.max(30, w < 480 ? room : Math.min(room, Math.max(w / 2 - mg - tagW - 30, room * 0.7))),
    Ry = Math.max(Ra, Math.min(h / 2 - 34, Ra * 1.35)), // 縦は窓の高さまで広げる（下の余白が空きすぎないように）
    R0 = Ra * 0.42,
    r = Math.max(8, Math.min(16, Ra * 0.13)),
    oc = A.sess ? mcol(A.orch) : '#8a90b8',
    n = Math.max(6, shown.length);
  const pos = new Map([[A.orch, [cx, cy]]]);
  shown.forEach((a, i) => {
    const b = n === 6 ? (Math.round((i * 6) / Math.max(1, shown.length)) * TAU) / 6 - Math.PI / 2 : (i * TAU) / n - Math.PI / 2;
    pos.set(a.m, orbitAt(a.m, cx + Math.cos(b) * Ra, cy + Math.sin(b) * Ry, r)); // つかんで動かした子は覚えた位置へ（web/core/orbitdrag.js）
  });
  // 印の場所を先に取る（コネクタの線がアンテナ・探査機を横切らない道を選び、名前が印に重ならないように）
  // アンテナが実際に描かれる範囲（station() の皿・支柱・脚。皿は右上を向くので上は浅く、脚の下端は 0.95R）
  const sb = [cx - R0 * 0.78, cy - R0 * 0.65, cx + R0 * 0.78, cy + R0 * 0.97];
  fits.blockBox(...sb);
  shown.forEach(a => {
    const [x, y] = pos.get(a.m),
      rot = Math.atan2(cy - y, cx - x) + Math.PI;
    fits.blockBox(x - r - 6, y - r - 6, x + r + 6, y + r + 6);
    // 探査機の柱と腕（miniProbe の 2 本の線。輪の外まで伸びるので、名前が触れないよう線として登録する）
    const R = (px, py) => [x + px * Math.cos(rot) - py * Math.sin(rot), y + px * Math.sin(rot) + py * Math.cos(rot)];
    fits.line([R(r * 0.3, -r * 0.2), R(r * 0.45, -r * 1.3)], 2);
    fits.line([R(r * 0.4, r * 0.2), R(r * 1.5, r * 0.9)], 2);
  });
  // 子の名前のいまの場所も先に押さえる（コネクタの線は、そこを通らない道を選ぶ）
  shown.forEach(a => subAvoid(a, ...pos.get(a.m), r + 8, cx, fits));
  connectors(A, w, h, mm => pos.get(mm), fits, now, mcol);
  // 地上から探査機への通信（破線）。作業中は信号の粒が行き来する
  ctx.save();
  ctx.setLineDash(SD([3, 5]));
  shown.forEach(a => {
    if (a.s === 'run') return; // 作業中の子へは下の handoff()（信号の粒と、渡す・返すの玉が走る）
    const [x, y] = pos.get(a.m);
    ctx.strokeStyle = rgba(C.base, 0.28);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.stroke();
    fits.line(
      [
        [cx, cy],
        [x, y]
      ],
      0.8
    ); // 名前がこの線の上に乗らないように
  });
  ctx.restore();
  handoff(A, [cx, cy], a => pos.get(a.m) || null, now, mcol, { list: shown, w: 1.2, fits });
  // 司令役＝地上の大きなアンテナ
  station(cx, cy, R0, oc, A.sess ? (A.orchBusy ? 0.8 + 0.2 * Math.sin(now * 2) : 0.7) : 0.45);
  glowDot(cx, cy - R0 * 0.1, 2.5 + (A.orchBusy ? 1.2 * Math.sin(now * 3) : 0), oc, A.sess ? 0.9 : 0.4);
  // 子＝小さな探査機（皿を地上へ向ける）。作業中は外に進みの弧（破線）
  shown.forEach(a => {
    const [x, y] = pos.get(a.m),
      col = a.s === 'fail' ? C.crit : mcol(a.m),
      rot = Math.atan2(cy - y, cx - x) + Math.PI;
    miniProbe(x, y, r, col, a.s === 'idle' ? 0.45 : 1, rot);
    if (a.s === 'run') {
      ctx.save();
      ctx.setLineDash(SD([2, 3]));
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, r + 6, ...arcSpan(a, -Math.PI / 2, 0.02));
      ctx.stroke();
      ctx.restore();
    }
  });
  // 司令役の名前（NEON と同じ書式）：アンテナのすぐ近くだけを候補にする（子の輪の外までは離さない。作者の依頼は「名前が離れすぎ」）。
  // すぐ下 → すぐ上 → 左 → 右 → 少し下（16px・32px）→ 下の左右 → もう少し上・下の順に、窓に入って空いている所へ。
  // どこも空いていなければ（子をアンテナのまわりへドラッグしたときなど）、重なりのいちばん少ない候補にする
  const nm = A.sess ? A.orch : 'NO SESSION LOG',
    nb0 = textBox(nm, cx, 0, 12, 'center', true),
    hw = (nb0[2] - nb0[0]) / 2,
    below = sb[3] + 14,
    side = cy + R0 * 0.35, // 左右の候補の高さ（脚の中ほど）
    cands = [
      [cx, below],
      [cx, sb[1] - 6],
      [sb[0] - 4 - hw, side],
      [sb[2] + 4 + hw, side],
      [cx, below + 16],
      [cx, below + 32],
      [sb[0] - 4 - hw, below],
      [sb[2] + 4 + hw, below],
      [cx, sb[1] - 22],
      [cx, sb[1] - 38],
      [cx, below + 48],
      [cx, below + 64]
    ];
  // 線（作業中の線・待機や終わった子への細い線・コネクタの線）は fits に登録してあるので、名前を貫く候補は選ばれない。
  // 前の所が空いているうちは動かさない（kit.js の pickSpot。ちらつかせない）
  orchName(A, cx, below, oc, { fits, w, h, cands: cands.map(([x, y]) => [x, y, 'center']) });
  // 子の名前：印のすぐそばに、文字だけ
  shown.forEach(a => {
    const [x, y] = pos.get(a.m);
    subName(a, x, y, r + 8, cx, w, h, fits, mcol(a.m), now); // 進みの弧（r＋6）と印の場所取り（r＋6）の外に
  });
  if (more > 0) label(tr('ほか {n}', { n: more }), w - 8, h - 8, rgba(C.hi, 0.6), 10, 'right');
}

const d11 = (w, h) => tokenBars(w, h, { spikes: true, col: '#cfe0ff' });
export default { '07': d07, 10: d10, 11: d11 };
