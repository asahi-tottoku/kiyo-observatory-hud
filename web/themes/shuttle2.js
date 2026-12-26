/* テーマ「SHUTTLE 2」。2026-12-11 作者「動画の 23 秒から 42 秒を切り抜いて使えば、精密な描写とアニメーションができるのでは。
   その際に点火試験も実装する。整備塔の開閉ボタンも実装する。シャトル2 という名前で。画面範囲は鉄塔が中心に来るように」。
   絵は NASA の写真 3 枚（201104290009HQ・201104280021HQ・KSC-08pd3668）を切り貼りして、整備塔が回る形を作者が ChatGPT に
   作ってもらったもの（2026-12-13 v11。作り方は design/shuttle2/gpt/）。tools/shuttle2_install.py が包みから web/themes/shuttle2/ に、
   閉じた形と開いた形の絵 2 枚と、その間を回る動画（open.mp4、close.mp4）を入れる。整備塔の開閉はこの動画をそのまま流す。
   ビーニーキャップ（GOX ベントアームのフード）の外し・付けは、tools/shuttle2_cap_anim.py が open.webp から NASA の資料の角度で
   コードだけで作った動画（cap_away.mp4・cap_back.mp4）と外れた形の絵（cap_off.webp）を流す（12-13 作者「ビーニーキャップというボタン」）。
   点火試験・整備塔・ビーニーキャップは別々のボタンで、1 つずつ動く。キャップが外れている間は整備塔を閉じない（閉じる動画はキャップが付いた形のため）。
   キャップは整備塔が開いているときだけ動かす（作った動画が開いた形の絵から始まるため）。
   搭乗用アーム（Orbiter Access Arm と先の白い部屋）の戻し・伸ばしも、tools/shuttle2_oaa_anim.py がコードだけで作った動画
   （oaa_away・oaa_back。NASA Facts の寸法と、70° を約 30 秒で回る動き）を流す（12-13 作者「個々の部分を展開できるように」）。
   キャップとアームは動く所が重ならないので、どちらの形からでも動かせるよう、もう片方の形ごとに動画を持つ
   （キャップ: アームが伸びた形 cap_*・戻った形 cap_*_o、アーム: キャップが付いた形 oaa_*・外れた形 oaa_*_c）。
   止まった絵は 4 つ（open・cap_off・oaa_in・ready）。整備塔を閉じるのは、キャップが付いてアームが伸びた形のときだけ。
     07＝固定塔と発射台の灯り 1 つ＝1 プロセス（3 分の 1 だけ。名前付きは全部）。灯の明るさとゆらぎ＝CPU、にじみの大きさ＝メモリ、
     名前付き＝CPU の多い上位8、外部タンクの先の白い蒸気＝処理の切り替え/s のふだんとの比、終了＝灯が赤くちらついて消える、起動＝橙の灯、
     端の水色の点＝通信先、危険＝主エンジンの点火試験（段取り・炎・火花・蒸気の流体は SHUTTLE と同じ shuttle.js・shuttle_ignite.js）。
     シャトル・整備塔・夜空は飾り（写真を加工した絵。データではない）。整備塔が閉じている間は、炎が塔の手前に出てしまうので、
     点火試験は塔を開いてから始める（危険のときも、ボタンのときも）。
   10＝開いた形の絵を暗く敷き、その上にふだんの 10。11＝トークンの帯。
   出どころ: NASA の写真（NASA/Bill Ingalls ほか）を加工・合成した非公式の絵。NASA の推奨や承認を示すものではない */
import { loadFor } from '../core/themeload.js';
import { CFG } from '../core/config.js';
import { D } from '../core/data.js';
import { ctx, UNDER } from '../core/draw.js';
import { hash, mix, hex2 } from '../core/util.js';
import { WIDGETS } from '../widgets/registry.js';
import {
  C,
  rgba,
  pal,
  label,
  textBox,
  legend,
  named,
  kernelRate,
  fieldFooter,
  centerReadout,
  causeSpot,
  causeDraw,
  remoteBox
} from './kit.js';
import { tokenBars } from './space.js';
import { topPicker, pidSpots, startFits, sideLabels, extraNames, commLines, alarmTint, plate } from './common5.js';
import { ignite, igState as ig, igWanted, startIgnite, lamp, softDot, FLICK } from './shuttle.js';
import SPOTS from './shuttle2/spots.js';

const PLATE = 'rgba(4,6,14,.74)',
  LAMP = '#ffe9c7',
  SKY = '#8fc4ff',
  TAU = Math.PI * 2,
  LAMP_K = 0.75; // プロセスの灯の明るさの倍率
export const [VW, VH] = SPOTS.size; // 切り抜いた絵の大きさ（px）
const FOCUS = [606, 500], // 窓の形が違うとき、ここを真ん中に寄せる（固定塔のアンテナ x 536 が真ん中より塔の半分ほど左＝作者 12-11「全体的に少しだけ左に、塔半分ぐらい」）
  CPU_AT = [190, 200], // PC 全体の CPU を書く夜空（左上の暗い所）
  VENTS = [
    [780, 355, -1],
    [814, 355, 1]
  ], // 外部タンクの先の蒸気の出口 [x, y, 向き]（絵の px。SHUTTLE の spots.js の vents を IGMAP でずらした所）
  LAMPS = SPOTS.lamps;
/* 点火試験の炎・蒸気は SHUTTLE の写真の px で作ってあるので、写真の px → この絵の px に移す。
   この絵は同じ NASA の写真から同じ倍率で作られていて、2 つを重ねると (+34, +133) ずれているだけ（12-13 に合わせた）。
   エンジンの出口の真ん中（写真 732.5, 726 ↔ 絵 766.5, 859） */
/* 戻った搭乗用アームが塔の前に来て隠す範囲（絵の px。oaa_in.webp と open.webp の違う所。tools/shuttle2_oaa_anim.py が出す） */
const OAA_HIDE = [478, 515, 623, 589],
  inBox = (L, b) => L[0] >= b[0] && L[0] <= b[2] && L[1] >= b[1] && L[1] <= b[3];
export const IGMAP = { bx: 732.5, by: 726, vx: 766.5, vy: 859, k: 1 }; // k＝写真の px／絵の px

const url = f => new URL('./shuttle2/' + f, import.meta.url).href;
const IMG = { open: null, closed: null, cap_off: null, oaa_in: null, ready: null };
if (typeof Image !== 'undefined')
  for (const k of Object.keys(IMG)) {
    const im = new Image();
    im.onload = () => (IMG[k] = im);
    loadFor('shuttle2', im, url(k + '.webp'));
  }
/* ---------- 整備塔（RSS）の開閉とビーニーキャップの外し・付け＝動画を流す ----------
   整備塔 state: open（開いた形の絵）→ closing（close.mp4 を流す）→ closed（閉じた形の絵）→ opening（open.mp4）→ open。
   キャップ state: on（付いた形＝開いた形の絵）→ leaving（cap_away.mp4）→ off（cap_off.webp）→ returning（cap_back.mp4）→ on。
   動画は最初に使うときに読み込んで blob にする（サーバーが部分の取り出しに応えなくても、頭へ戻せるように） */
export const tower = { state: 'open', want: null, igAfter: false };
export const cap = { state: 'on', want: null, clip: null };
// 搭乗用アーム state: out（伸びた形）→ leaving（oaa_away）→ in（戻った形）→ returning（oaa_back）→ out
export const oaa = { state: 'out', want: null, clip: null };
// 動画の名前 → [動かすもの, 流している間の state, 流し終えた state]
const CLIPS = {
  open: [tower, 'opening', 'open'],
  close: [tower, 'closing', 'closed'],
  cap_away: [cap, 'leaving', 'off'],
  cap_back: [cap, 'returning', 'on'],
  cap_away_o: [cap, 'leaving', 'off'],
  cap_back_o: [cap, 'returning', 'on'],
  oaa_away: [oaa, 'leaving', 'in'],
  oaa_back: [oaa, 'returning', 'out'],
  oaa_away_c: [oaa, 'leaving', 'in'],
  oaa_back_c: [oaa, 'returning', 'out']
};
const VID = { loading: false, failAt: -1e9 };
function loadVideos() {
  if (VID.loading || typeof document === 'undefined') return;
  // 読めなかったら 30 秒は取り直さない（毎コマ取り直して問い合わせが続かないように。2026-12-12 /code-review）
  if (performance.now() - VID.failAt < 30000) return;
  VID.loading = true;
  for (const k of Object.keys(CLIPS).filter(k => !VID[k]))
    // 読めた方は取り直さない
    fetch(url(k + '.mp4'))
      .then(r => (r.ok ? r.blob() : Promise.reject(new Error(r.status))))
      .then(b => {
        const v = document.createElement('video');
        v.muted = true;
        v.playsInline = true;
        v.preload = 'auto';
        v.src = URL.createObjectURL(b);
        const [o, during, after] = CLIPS[k];
        v.addEventListener('ended', () => {
          if (o.state === during) o.state = after;
        });
        VID[k] = v;
        if (o.want === k) play(k); // 読み込む前に押されていたら
      })
      .catch(() => {
        VID.loading = false;
        VID.failAt = performance.now();
      });
}
function play(k) {
  const v = VID[k],
    [o, during, after] = CLIPS[k];
  o.want = k;
  if (!v) return loadVideos();
  o.want = null;
  o.state = during;
  o.clip = k;
  v.currentTime = 0;
  const p = v.play();
  if (p && p.catch) p.catch(() => (o.state = after)); // 流せないときは絵だけ替える
}
const towerGo = to => play(to);
export function towerToggle() {
  if (cap.state !== 'on' || oaa.state !== 'out' || capMoving() || oaaMoving()) return; // キャップが外れている間・アームが戻っている間は閉じない
  if (tower.state === 'open') towerGo('close');
  else if (tower.state === 'closed') towerGo('open');
}
export function capToggle() {
  if (tower.state !== 'open' || moving() || oaaMoving()) return; // 整備塔が開いているときだけ
  const o = oaa.state === 'in' ? '_o' : '';
  if (cap.state === 'on') play('cap_away' + o);
  else if (cap.state === 'off') play('cap_back' + o);
}
export function oaaToggle() {
  if (tower.state !== 'open' || moving() || capMoving()) return; // 整備塔が開いているときだけ
  const c = cap.state === 'off' ? '_c' : '';
  if (oaa.state === 'out') play('oaa_away' + c);
  else if (oaa.state === 'in') play('oaa_back' + c);
}
const moving = () => tower.state === 'opening' || tower.state === 'closing' || tower.want !== null;
const capMoving = () => cap.state === 'leaving' || cap.state === 'returning' || cap.want !== null;
const oaaMoving = () => oaa.state === 'leaving' || oaa.state === 'returning' || oaa.want !== null;
/* 点火試験を頼む。塔が開いていればすぐ、閉じていれば開いてから */
function askIgnite(demo) {
  if (ig.T !== null) return;
  if (tower.state === 'open' && !tower.want) return startIgnite(demo);
  tower.igAfter = demo ? 'demo' : 'auto';
  if (tower.state === 'closed') towerGo('open');
}
if (typeof addEventListener !== 'undefined')
  addEventListener('keydown', e => {
    if (CFG.theme !== 'shuttle2' || (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName))) return;
    if (e.key === 'i' || e.key === 'I') askIgnite(true);
    if ((e.key === 'r' || e.key === 'R') && !moving() && ig.T === null) towerToggle();
    if ((e.key === 'b' || e.key === 'B') && !capMoving()) capToggle();
    if ((e.key === 'a' || e.key === 'A') && !oaaMoving()) oaaToggle();
  });
/* 07 の窓の左下に並べるボタン（ボタンは wm.js が作る） */
export const act07 = {
  label: () => (ig.T !== null ? '点火試験中' : tower.igAfter ? '整備塔を開いてから点火' : '▶ 点火試験'),
  title: '主エンジンの点火試験を見本として始める（整備塔が閉じていれば、開いてから。I キーでも同じ）',
  busy: () => ig.T !== null || !!tower.igAfter,
  at: remoteBox,
  run: () => askIgnite(true)
};
const RSS_LABEL = {
  open: '◀ 整備塔を閉じる',
  closing: '整備塔が閉まっています',
  closed: '▶ 整備塔を開く',
  opening: '整備塔が開いています'
};
export const actRSS = {
  label: () => RSS_LABEL[tower.want ? (tower.want === 'open' ? 'opening' : 'closing') : tower.state],
  title: '回転式整備塔（RSS）を閉じる・開く（飾り。NASA の写真から作った動画をそのまま流す。R キーでも同じ）',
  cls: 'cool',
  busy: () => moving() || ig.T !== null || cap.state !== 'on' || capMoving() || oaa.state !== 'out' || oaaMoving(), // 点火試験の間は閉じない（炎が塔の手前に出てしまう）。キャップが外れている間・アームが戻っている間も
  at: remoteBox,
  run: () => towerToggle()
};
const CAP_LABEL = {
  on: '◀ ビーニーキャップを外す',
  leaving: 'ビーニーキャップが外れています',
  off: '▶ ビーニーキャップを付ける',
  returning: 'ビーニーキャップを付けています'
};
export const actCap = {
  label: () => CAP_LABEL[cap.want ? (cap.want.startsWith('cap_away') ? 'leaving' : 'returning') : cap.state],
  title: 'GOX ベントアームの先のフード（ビーニーキャップ）を外して塔へ戻す・付ける（飾り。整備塔が開いているときだけ。B キーでも同じ）',
  cls: 'cool',
  busy: () => capMoving() || tower.state !== 'open' || moving() || oaaMoving(),
  at: remoteBox,
  run: () => capToggle()
};
const OAA_LABEL = {
  out: '◀ 搭乗用アームを戻す',
  leaving: '搭乗用アームが戻っています',
  in: '▶ 搭乗用アームを伸ばす',
  returning: '搭乗用アームが伸びています'
};
export const actOAA = {
  label: () => OAA_LABEL[oaa.want ? (oaa.want.startsWith('oaa_away') ? 'leaving' : 'returning') : oaa.state],
  title:
    '搭乗用アーム（Orbiter Access Arm）と白い部屋を、固定塔の蝶番のまわりに回して戻す・伸ばす（飾り。整備塔が開いているときだけ。A キーでも同じ）',
  cls: 'cool',
  busy: () => oaaMoving() || tower.state !== 'open' || moving() || capMoving(),
  at: remoteBox,
  run: () => oaaToggle()
};

/* 絵を窓いっぱいに（はみ出す所は切る） */
export function fit(w, h) {
  const s = Math.max(w / VW, h / VH),
    ox = Math.min(0, Math.max(w - VW * s, w / 2 - FOCUS[0] * s)),
    oy = Math.min(0, Math.max(h - VH * s, h * 0.5 - FOCUS[1] * s));
  return { s, ox, oy, P: (x, y) => [ox + x * s, oy + y * s] };
}
/* 点火試験に渡す G（写真の px → 画面）。絵の px → 画面の G から作る。src＝炎の光を当てる絵（今のコマ）を写真の px で置いた場所 */
export function igGeom(G, img) {
  const { bx, by, vx, vy, k } = IGMAP,
    s = G.s / k,
    ox = G.ox + G.s * (vx - bx / k),
    oy = G.oy + G.s * (vy - by / k);
  return { s, ox, oy, P: (x, y) => [ox + x * s, oy + y * s], src: img && { img, x: bx - vx * k, y: by - vy * k, w: VW * k, h: VH * k } };
}
/* 今のコマ（動画が流れていれば動画、止まっていれば絵） */
function frame() {
  if (tower.state === 'opening' || tower.state === 'closing') {
    const v = VID[tower.state === 'opening' ? 'open' : 'close'];
    if (v && v.readyState >= 2) return v;
    return IMG[tower.state === 'opening' ? 'closed' : 'open'];
  }
  if (tower.state === 'closed') return IMG.closed;
  for (const o of [cap, oaa])
    if (o.state === 'leaving' || o.state === 'returning') {
      const v = VID[o.clip];
      if (v && v.readyState >= 2) return v;
      break; // 読めるまでは動き出す前の絵
    }
  return still(cap.state === 'on' || cap.state === 'leaving', oaa.state === 'out' || oaa.state === 'leaving');
}
/* 止まった絵（キャップが付いているか・アームが伸びているか）。まだ読めていない絵は開いた形で代える */
function still(capOn, armOut) {
  const im = capOn ? (armOut ? IMG.open : IMG.oaa_in) : armOut ? IMG.cap_off : IMG.ready;
  return im || IMG.open;
}

/* 架線（飾り）。写真（01）の左上に一部（x 84〜191）だけ写っている線を、まっすぐ右へ延ばして描く。
   延ばすと、真ん中の固定塔の上の避雷マストの途中（x 535・y 42）にちょうど当たる（写真の線を直線で当てはめた: y = −0.4345x + 274.3）。
   前はマストのてっぺん（絵の外）へ垂れる放物線にしていたが、作者 12-14「避雷針の上でもない。真ん中の塔の途中から出ていませんか」で直した。
   整備塔はこの高さまで来ないので、開閉の動画の上に描いても重ならない */
const WIRE = { a: 0, b: -0.4345, c: 274.3, x1: 535 };
function wire(P, s) {
  const { a, b, c, x1 } = WIRE,
    y = x => a * x * x + b * x + c,
    [sx0, sy0] = P(0, y(0)),
    [sx1, sy1] = P(x1, y(x1)),
    g = ctx.createLinearGradient(sx0, sy0, sx1, sy1);
  // 塔の照明に近いほど少し明るい
  g.addColorStop(0, 'rgba(160,176,205,.10)');
  g.addColorStop(0.55, 'rgba(178,192,218,.22)');
  g.addColorStop(1, 'rgba(178,192,218,.18)'); // マストに付くところまで見せる
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = g;
  ctx.lineWidth = Math.max(0.7, 1.1 * s);
  ctx.beginPath();
  for (let x = 0; x <= x1; x += 8) {
    const [px, py] = P(x, y(x));
    if (x) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.lineTo(sx1, sy1); // マストの縁まで
  ctx.stroke();
  ctx.restore();
}

const pick = topPicker(8),
  spot = pidSpots(),
  st = { steam: [], steamT: 0, seed: 11 };
const rnd = () => {
  st.seed = (st.seed * 16807) % 2147483647;
  return st.seed / 2147483647;
};
function d07(w, h, now, dt) {
  pal();
  const dts = Math.min(0.1, dt || 0),
    G = fit(w, h),
    { s, P } = G;
  if (!VID.loading) loadVideos();
  const kr = kernelRate(),
    { all, top, topSet } = pick(now),
    aq = Math.max(0, Math.min(1, (D.level - 0.3) / 0.5)),
    base = mix(hex2(LAMP), typeof C.base === 'string' ? hex2(C.base) : C.base, 0.25 + aq * aq * (3 - 2 * aq) * 0.6);
  const img = frame();
  /* 開閉の動画は canvas に描かず、窓の絵の後ろでブラウザーに流させる（draw.js の UNDER。描く回数に関係なく滑らか）。
     後ろに置かれて少し流れてから、canvas のその所を透明にする（置かれる前に透明にすると、一瞬だけ景色が消える） */
  const vid = typeof HTMLVideoElement !== 'undefined' && img instanceof HTMLVideoElement ? img : null;
  if (vid) {
    if (vid.paused && !vid.ended) vid.play().catch(() => {}); // 窓から外されると止まるので、戻ったら続きを流す
    UNDER['07'] = { el: vid, x: G.ox, y: G.oy, w: VW * s, h: VH * s, at: now };
  } else delete UNDER['07'];
  const behind = !!(vid && vid.isConnected && vid.currentTime > 0.05); // 景色は canvas の後ろの動画（canvas は透明）
  if (behind) ctx.clearRect(0, 0, w, h);
  else {
    ctx.fillStyle = '#03040a';
    ctx.fillRect(0, 0, w, h);
    if (img) ctx.drawImage(img, G.ox, G.oy, VW * s, VH * s);
    else label('景色を読み込んでいます', w / 2, h / 2, rgba(C.hi, 0.7), 10, 'center');
  }
  if (img) wire(P, s);
  // 塔が開き切ったら、待っていた点火試験を始める。危険のときは、閉じていれば塔を開く
  if (tower.state === 'open' && !tower.want && tower.igAfter) {
    startIgnite(tower.igAfter === 'demo');
    tower.igAfter = false;
  }
  if (igWanted() && tower.state !== 'open') askIgnite(false);
  if (tower.igAfter && tower.state === 'closed' && !tower.want) towerGo('open'); // 閉じる途中で頼まれていたら、閉じ切ってから開く
  // 危険＝主エンジンの点火試験（塔が開いているときだけ自分から始める）
  const IG = { ...igGeom(G, img), clear: behind }, // 透明な canvas の上では、炎の光の黒い下地を透明にする（shuttle.js の litLayer）
    fire = ignite(w, h, IG, now, dts, tower.state !== 'open');
  // 灯 1 つ＝1 プロセス（固定塔と発射台の、どちらの形でも光っている点だけ。3 分の 1 だけ。名前付き・起動・終了・原因は必ず）
  const at = new Map(),
    nl = LAMPS.length,
    list = [],
    causeName = D.causes && D.causes[0] && D.causes[0].proc,
    k1 = Math.max(0.8, Math.sqrt(s * 1.4));
  if (nl)
    for (const p of all) {
      if (hash('sh2' + p.o.pid) < 0.67 && !topSet.has(p.o.pid) && p.o.name !== causeName && !p.fresh && !p.dead) continue;
      const [j, ph] = spot(p.o.pid, 'sh2' + nl, r => [r(), r() * TAU]);
      const L = LAMPS[Math.floor(j * nl) % nl];
      if (oaa.state !== 'out' && inBox(L, OAA_HIDE)) continue; // 戻った搭乗用アームの後ろになる灯は出さない
      list.push({ p, L, ph });
    }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const f of list) {
    const { p, L } = f;
    if (p.fade <= 0) continue;
    const [sx, sy] = P(L[0], L[1]);
    if (sx < -10 || sx > w + 10 || sy < -10 || sy > h + 10) continue;
    const cpu = p.o.cpu,
      hz = 0.15 + 0.9 * Math.min(1, cpu / 20),
      fl = 0.75 + 0.25 * Math.sin(now * hz * TAU + f.ph) * Math.sin(now * hz * 3.7 + f.ph * 2),
      R = (5 + 9 * Math.min(1, Math.sqrt(Math.max(0, p.o.mem) / 900))) * k1 * (topSet.has(p.o.pid) ? 1.3 : 1),
      col = p.dead ? C.crit : p.fresh ? C.warn : base,
      a = p.dead
        ? (0.55 + 0.45 * Math.min(1, cpu / 8)) * 1.5 * FLICK[Math.min(FLICK.length - 1, Math.floor((1 - p.fade) * FLICK.length))]
        : fl * (0.3 + 0.7 * Math.min(1, cpu / 8)) * p.fade * (p.fresh ? 1.5 : 1);
    lamp(sx, sy, R, col, a * LAMP_K);
    at.set(p.o.pid, [sx, sy]);
  }
  ctx.restore();
  // 外部タンクの先の白い蒸気＝処理の切り替え/s のふだんとの比。出口はキャップの左右なので、キャップが付いているときだけ出す
  // （外し始めたら新しく出さず、出ていた分は流れて消える。2026-12-14 作者「キャップを外したら蒸気も止まるように」）
  if (CFG.particles && cap.state === 'on' && !cap.want) {
    st.steamT += dts * 5 * Math.min(4, kr);
    while (st.steamT > 1) {
      st.steamT -= 1;
      const [vx, vy, dir] = VENTS[Math.floor(rnd() * VENTS.length)];
      st.steam.push({
        x: vx,
        y: vy,
        vx: dir * (11 + rnd() * 15),
        vy: 2 + rnd() * 6,
        t: 0,
        life: 2.5 + rnd() * 2.5,
        r0: 2 + rnd() * 2,
        ph: rnd() * TAU
      });
    }
  }
  if (st.steam.length > 240) st.steam.splice(0, st.steam.length - 240);
  const spr = softDot();
  if (spr) {
    ctx.save();
    for (const m of st.steam) {
      m.t += dts;
      m.vx *= 1 - 0.35 * dts;
      m.vy += 4 * dts;
      m.x += (m.vx + Math.sin(now * 0.8 + m.ph) * 2 + 3) * dts;
      m.y += m.vy * dts;
      const q = m.t / m.life;
      if (q >= 1) continue;
      const [x, y] = P(m.x, m.y),
        R = (m.r0 + 28 * Math.sqrt(q)) * s * 1.15;
      ctx.globalAlpha = 0.32 * Math.min(1, q * 5) * (1 - q);
      ctx.drawImage(spr, x - R, y - R, R * 2, R * 2);
    }
    ctx.restore();
  }
  st.steam = st.steam.filter(m => m.t < m.life);
  // 夜空の CPU・凡例・札・通信先
  const legItems = [
    '灯り＝1つ 1プロセス（3分の1だけ。名前付きは全部）',
    '灯の明るさとゆらぎ＝CPU',
    'にじみの大きさ＝メモリ',
    '名前付き＝CPU の多い上位8',
    'タンクの先の白い蒸気＝処理の切り替え',
    '終了＝灯が赤くちらついて消える',
    '起動＝橙の灯',
    '端の水色の点＝通信先',
    '危険＝主エンジンの点火試験（20秒。飛ばない。Iキーで見本）',
    'シャトル・整備塔・ビーニーキャップ・搭乗用アーム・夜空は飾り（NASA の写真を加工）'
  ];
  const cs = Math.max(0.6, Math.min(1.05, Math.min(w / 900, h / 840) * 1.1)),
    [vx, vy] = P(CPU_AT[0], CPU_AT[1]),
    cx = Math.max(60, Math.min(w - 60, vx)),
    cy = Math.max(legend(w, legItems, 16, false)[3] + 40 * cs, Math.min(h - 60, vy));
  centerReadout(cx, cy, cs);
  const fits = startFits(w, now, legItems, [cx - 50 * cs, cy - 40 * cs, cx + 50 * cs, cy + 30 * cs]);
  const rb = textBox('REMOTE 00', 10, h - 10, 10);
  fits.blockBox(rb[0], rb[1] - 4, rb[2] + 580, rb[3] + 4); // 右隣の「点火試験」「整備塔」「ビーニーキャップ」「搭乗用アーム」のボタンの場所も
  fits.blockBox(w - 380, h - 22, w, h);
  const note = fire ? fire.txt : null; // 開閉の間は文字を出さない（作者 12-11「動画という文字はいらない」）
  if (note) {
    const [fx0, fy0] = P(1010, 640),
      tx = Math.min(w - 12, fx0),
      ty = Math.max(40, Math.min(h - 40, fy0)),
      bx = textBox(note, tx, ty, 10, 'right');
    plate(bx, PLATE);
    label(note, tx, ty, rgba(C.hi, 0.92), 10, 'right');
    fits.blockBox(...bx);
  }
  const cz = causeSpot(fits, all, pid => at.get(pid), w, now);
  const lv = sideLabels(
    fits,
    top.filter(p => p && at.has(p.o.pid)).map(p => ({ p, at: at.get(p.o.pid) })),
    w,
    h,
    cx,
    { plate: PLATE }
  );
  const where = pid => at.get(pid) || null;
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, h, where, fits, { col: SKY, lines: false, plate: PLATE });
  causeDraw(cz);
  alarmTint(w, h, cx, cy);
  plate(legend(w, legItems, 16, false), PLATE);
  legend(w, legItems);
  fieldFooter(w, h, now, cx, cy, 400 * s, E.list.length, '蒸気');
}

/* 10 開いた形の絵を暗く敷き、その上にふだんのオービット */
function d10(w, h, now, dt) {
  pal();
  if (IMG.open) {
    const G = fit(w, h);
    ctx.drawImage(IMG.open, G.ox, G.oy, VW * G.s, VH * G.s);
    ctx.fillStyle = 'rgba(3,4,12,.72)';
    ctx.fillRect(0, 0, w, h);
  }
  const wd = WIDGETS['10'];
  if (wd && wd.render) wd.render(w, h, now, dt);
}
const d11 = (w, h) => tokenBars(w, h, { spikes: true, col: SKY });
export default { '07': d07, 10: d10, 11: d11 };
