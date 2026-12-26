/* FROST の 07 の夜のエゾモモンガ（2026-12-15）。日の高さ −3° より下（シマエナガがねぐらへ帰ったあと）だけ出る。動き方は飾り。
   作者の見本（design/frost/night_animals/momonga_*）を tools/frost_night_cut.py が切り抜いたコマ（night.webp・night.js）。
   フクロウは 2026-12-15 作者「フクロウは出さない」で外した。大きさは「シマエナガと同じぐらい」（SIZE）。
   動きは実物に合わせる（調べた結果。帯広の 31 例と北海道の 66 例の論文の要旨ほか）：
     ・滑空はかならず高い所から低い所へ（着く所は飛び出した所よりずっと低い。滑空比はおもに 1〜1.7、角度 30〜45°）。
       写真は林を真下から見上げているので、高い所＝消失点に近い所（遠いので小さく見える）。滑空は着く所が飛び出す所より低い所へだけ。
       写真の奥行き（kAt。幹の上は幹の見かけの太さから）から滑空の角度を見積もり、25〜50° の所を選ぶ（無いときだけ、下がる所のうち急なもの）。
       見上げた林を横切る滑空は消失点のそばを通るが、そのあいだも下りているので、大きさは飛び出す所から着く所へだんだん大きくする
     ・飛び出して飛膜を広げ、下から見ると腹を見せて滑り、着く直前に体を起こして（飛膜でブレーキ。頭がだんだん上を向く）、幹に着く
     ・着いたら幹を頭から登って高さを取り戻し、また滑空する。巣穴へは頭を下にして降りる
     ・空が曇り始める（重いとき・雪のボタン）と巣穴へ帰る（シマエナガと同じ）
   巣穴は右の太い幹の中ほど（横長の窓でも見える高さ）。起動の知らせ（▲ LAUNCH と同じ。実測）があると、巣穴にいるモモンガが顔を出す（ふだんは顔を出さずに出て行く） */
import { loadFor } from '../core/themeload.js';
import { ctx } from '../core/draw.js';
import { D } from '../core/data.js';
import ND from './frost/night.js';

let ATLAS = null;
if (typeof Image !== 'undefined') {
  const im = new Image();
  im.onload = () => (ATLAS = im);
  loadFor('frost', im, new URL('./frost/night.webp', import.meta.url).href);
}
export const SIZE = 15 / 26; // 実物（全長約 26cm）をシマエナガ（約 14cm）と同じくらいに縮める。tools/frost_night_cut.py の SIZE と同じ
const VP = [668, 452],
  RMAX = Math.max(...[0, 1351].flatMap(x => [0, 1164].map(y => Math.hypot(x - VP[0], y - VP[1])))),
  TAU = Math.PI * 2;
const rOf = (x, y) => Math.hypot(x - VP[0], y - VP[1]); // 消失点からの距離。大きいほど低い（手前）
const pcmAt = (x, y) => ND.kb / (0.9 + 2.4 * Math.pow(1 - Math.min(1, rOf(x, y) / RMAX), 1.4));

/* 折れ線の上の、長さの割合 u（0〜1）の点と向き */
function poly(pts) {
  const seg = [];
  let L = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    seg.push([L, l]);
    L += l;
  }
  const at = u => {
    const d = Math.max(0, Math.min(1, u)) * L;
    for (let i = 0; i < seg.length; i++)
      if (d <= seg[i][0] + seg[i][1] || i === seg.length - 1) {
        const k = seg[i][1] ? (d - seg[i][0]) / seg[i][1] : 0;
        return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
      }
    return pts[0];
  };
  return { at, L, dir: u => Math.atan2(...((a, b) => [b[1] - a[1], b[0] - a[0]])(at(u - 0.02), at(u + 0.02))) };
}
const PL = Object.fromEntries(Object.entries(ND.places).map(([k, v]) => [k, poly(v)]));

let sd = 20261215;
const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
const rr = (a, b) => a + (b - a) * rnd();

/* 1 コマを描く。(x, y)＝写真の px の合わせる点、k＝写真の 1cm の px */
function frame(G, name, x, y, face, rot, k, a = 1) {
  const f = ND.frames[name];
  if (!f) return;
  const [sx, sy] = G.P(x, y),
    m = (k * SIZE * G.s) / ND.pcm.momonga;
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.translate(sx, sy);
  if (rot) ctx.rotate(rot);
  ctx.scale(face * m, m);
  ctx.drawImage(ATLAS, f[0], f[1], f[2], f[3], -f[4], -f[5], f[2], f[3]);
  ctx.restore();
}
/* 足のまわりだけ、写真の枝を上に重ねる。half＝左右の幅（実物の cm） */
function branchOver(G, key, x, y, k, half) {
  const b = ND.branch[key];
  if (!b) return;
  const [bx, by, bw, bh, px, py] = b,
    ks = k * SIZE;
  const x0 = Math.max(px, x - half * ks),
    y0 = Math.max(py, y - 0.8 * ks),
    x1 = Math.min(px + bw, x + half * ks),
    y1 = Math.min(py + bh, y + 4 * ks);
  if (x1 <= x0 || y1 <= y0) return;
  const [sx, sy] = G.P(x0, y0);
  ctx.drawImage(ATLAS, bx + x0 - px, by + y0 - py, x1 - x0, y1 - y0, sx, sy, (x1 - x0) * G.s, (y1 - y0) * G.s);
}

/* ---- 行き先 ---- */
const TRUNKS = ['trunkL', 'trunkC', 'trunkR'],
  BRANCHES = ['branchA', 'branchC'],
  DEN_TREE = 'trunkR';
// 巣穴は右の幹の途中（折れ線の点の 1 つ）。その下にも幹は続き、左の林から帰るときは下の方に着いて、頭を上にして巣穴まで登る
const DEN_U = (() => {
  const pts = ND.places[DEN_TREE],
    i = pts.findIndex(p => p[0] === ND.den[0] && p[1] === ND.den[1]);
  let a = 0;
  for (let j = 1; j <= i; j++) a += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]);
  return a / PL[DEN_TREE].L;
})();
const toDen = q => q.on === DEN_TREE && q.goal === DEN_U; // 巣穴へ向かって幹を上り下りしている
// 真ん中の幹の下はエゾリスの通り道（frost.js の drawSquirrel。巣穴 (773,1030)〜(711,885)）。モモンガはその上だけを使う
const LOW = { trunkC: 0.65, trunkR: 0.2 }; // 真ん中の幹は u 0.65 より上なら、リスが幹のいちばん上まで登っても尾の先まで重ならない。
// 右の幹のいちばん下は窓の外になりやすく、近すぎて大きく（巣穴の 2.7 倍）なるので着かない
/* 幹の上の大きさ。写真の幹の見かけの太さを測ると、上（遠く）へ行くほど細くなり、y が 1px 上がるごとに e^-K 倍だった
   （右・左の幹 K≈0.0042、真ん中の幹 0.0066。右の幹は y 700→400 で太さ約 1/3.5）。モモンガも幹を登って遠ざかるぶん同じ割合で小さくする。
   太さの縮みには幹そのものが上ほど細いぶんも入るので、0.85 乗してそのぶんを除く。基準の点（ref）では pcmAt と同じ大きさ */
const TW = { trunkR: { K: 0.0042, ref: [1196, 720] }, trunkL: { K: 0.0042, ref: [174, 962] }, trunkC: { K: 0.0066, ref: [714, 905] } },
  TAPER = 0.85;
for (const t of Object.values(TW)) t.k = pcmAt(...t.ref);
/* place の u の所の 1cm の px（大きいほど近い＝低い）。枝は pcmAt */
function kAt(place, u) {
  const [x, y] = PL[place].at(u),
    t = TW[place];
  return t ? t.k * Math.exp(t.K * TAPER * (y - t.ref[1])) : pcmAt(x, y);
}
// 飛び立つために登る高さの上限。右の幹は 0.85 より上だと、どこへ飛んでも 45° より急になる（試算）
const TOP = { trunkR: 0.85 },
  topOf = key => TOP[key] ?? 1;
// 着く所は体（半分の高さ≒1cm の px の 6 倍）ごと、今の窓で見える写真の上下の中だけ（drawNight が窓から決める）。
// 16:9 の窓（frost.js の fit）では y 110〜870。縦長の窓でもこれより広げず、横長の窓では狭める。
// 行ける所が無くなるときは 16:9 の範囲で選び直す（targets）
const VIS16 = [110, 870],
  VIS = VIS16.slice(),
  HALF = 6;
function setVis(G) {
  if (!G || !G.h) return;
  const top = -G.oy / G.s,
    bot = (G.h - G.oy) / G.s;
  VIS[0] = Math.max(VIS16[0], top);
  VIS[1] = Math.min(VIS16[1], bot);
}
const DROP = 1.08; // 滑空で下がる量の下限（着く所の大きさ÷飛び出す所の大きさ）。これより低い（近い）所へだけ飛ぶ
const MINFLY = 170; // 滑空の長さの下限（写真の px。すぐ隣へは飛ばない）
const ANG = [25, 50], // 選ぶ滑空の角度（度）。実物はおもに 30〜45°。写真の焦点距離は分からないので、写真の幅と同じと見なした見積もり
  ANG0 = 32; // この角度に近い所ほど選びやすくする（帯広の 31 例の平均の滑空比 1.70 ≒ 30°）
/* (x0, y0)（1cm が k0 px）から (x1, y1)（k1 px）へ下りる滑空の角度（度）。奥行き z＝kb/k、写真の幅を焦点距離とする */
function glideDeg(x0, y0, k0, x1, y1, k1) {
  const z0 = ND.kb / k0,
    z1 = ND.kb / k1,
    fall = (1351 * (z0 - z1)) / ND.kb,
    run = Math.hypot((x1 - VP[0]) * z1 - (x0 - VP[0]) * z0, (y1 - VP[1]) * z1 - (y0 - VP[1]) * z0) / ND.kb;
  return (Math.atan2(fall, run) * 180) / Math.PI;
}
/* 今いる所（from の u0）から滑空で行ける所 [place, u] の一覧。home なら巣穴の幹だけ。角度の合う所が無ければ、下がる所のうちいちばん急なものの近く。
   steep＝角度の合う所があった */
function targetsIn(from, u0, home, V, raw) {
  const [x, y] = PL[from].at(u0),
    k0 = kAt(from, u0),
    out = [],
    any = [];
  for (const key of home ? [DEN_TREE] : [...TRUNKS, ...BRANCHES]) {
    if (key === from || (!raw && V === VIS && deadBranches().has(key))) continue;
    const P = PL[key],
      lo = LOW[key] ?? 0,
      br = key.startsWith('branch');
    for (let u = br ? 0.15 : lo; u <= (br ? 0.85 : 0.75) + 1e-9; u += 0.05) {
      const [px, py] = P.at(u);
      const k1 = kAt(key, u);
      if (k1 < k0 * DROP || Math.hypot(px - x, py - y) < MINFLY || py + HALF * k1 > V[1] || py - HALF * k1 < V[0]) continue;
      const a = glideDeg(x, y, k0, px, py, k1);
      any.push([key, u, a]);
      if (a >= ANG[0] && a <= ANG[1]) out.push([key, u, a]);
    }
  }
  if (out.length || !any.length) return Object.assign(out, { steep: out.length > 0 });
  const top = Math.max(...any.map(t => t[2]));
  return Object.assign(
    any.filter(t => t[2] >= top - 6),
    { steep: false }
  );
}
/* 横長の窓で、窓に入る所へ滑空らしい角度（15° 以上）で飛べる所が、どこを歩いても無い枝（行き止まり）。
   着けば次は窓の外へ飛ぶしかなく、着いた直後に体が切れるので、今の窓の範囲で選ぶときは行き先から外す */
const narrow = () => VIS[0] > VIS16[0] || VIS[1] < VIS16[1];
const dead = { sig: '', set: new Set() };
function deadBranches() {
  const sig = VIS.join();
  if (dead.sig !== sig) {
    dead.sig = sig;
    const out = (key, u, home) => targetsIn(key, u, home, VIS, true).some(t => t[2] >= 15);
    dead.set = new Set(
      narrow()
        ? BRANCHES.filter(key => ![...Array(20)].some((_, i) => out(key, 0.12 + 0.04 * i, false) || out(key, 0.12 + 0.04 * i, true)))
        : []
    );
  }
  return dead.set;
}
/* 今の窓に体ごと入る所を選ぶ。横長の窓でそこに角度の合う所が無ければ、窓に入る所のうちいちばん急な所（少し浅い滑空）を選ぶ。
   窓に入る所がまったく無いときだけ、16:9 の窓の範囲で選ぶ（行き止まりにしない） */
function targets(from, u0, home) {
  const r = targetsIn(from, u0, home, VIS);
  if (r.steep || r.length || (VIS[0] <= VIS16[0] && VIS[1] >= VIS16[1])) return r;
  const r2 = targetsIn(from, u0, home, VIS16);
  if (!r2.steep) return r;
  // そのときも、窓からはみ出す量のいちばん少ない所（とその 20px 以内）だけにする
  const over = ([key, u]) => {
      const [, py] = PL[key].at(u),
        k1 = kAt(key, u);
      return Math.max(0, py + HALF * k1 - VIS[1], VIS[0] - (py - HALF * k1));
    },
    m = Math.min(...r2.map(over));
  return Object.assign(
    r2.filter(t => over(t) <= m + 20),
    { steep: true }
  );
}

/* ---- エゾモモンガ ---- */
const mo = {
  st: 'den',
  wait: rr(3, 8),
  x: ND.den[0],
  y: ND.den[1],
  u: DEN_U,
  goal: DEN_U,
  on: DEN_TREE,
  face: 1,
  hops: 0,
  pose: 'm_sit',
  dist: 0
};
const UP = 42, // 幹を登る速さ（写真の px/s）
  DOWN = 55, // 頭を下にして降りる速さ
  WALK = 30; // 枝の上を歩く速さ
function moGlide(to, u) {
  const [x1, y1] = PL[to].at(u),
    d = Math.hypot(x1 - mo.x, y1 - mo.y);
  mo.fl = {
    x0: mo.x,
    y0: mo.y,
    x1,
    y1,
    k0: kAt(mo.on, mo.u),
    k1: kAt(to, u),
    e: 0,
    bend: rr(-0.05, 0.05),
    T: Math.max(1.2, d / rr(230, 290)),
    t: 0,
    to,
    u
  };
  mo.st = 'glide';
  mo.face = x1 >= mo.x ? 1 : -1;
}
/* 帰るとき、ほかの幹で巣穴の幹へ角度の合う滑空ができるいちばん低い所（多くはその場）。無ければ登れるところまで */
function homeU(on, u0) {
  // 先に、今の窓に体ごと入る所へ飛べる高さを探す（横長の窓）。無ければ 16:9 の範囲で
  for (let u = u0; u <= topOf(on) + 1e-9; u += 0.05) if (targetsIn(on, u, true, VIS).steep) return Math.min(u, topOf(on));
  // 角度の合う所が無い横長の窓では、窓に入る所へ（少し浅く）飛べる高さ
  if (narrow()) for (let u = u0; u <= topOf(on) + 1e-9; u += 0.05) if (targetsIn(on, u, true, VIS).length) return Math.min(u, topOf(on));
  for (let u = u0; u <= topOf(on) + 1e-9; u += 0.05) if (targets(on, u, true).steep) return Math.min(u, topOf(on));
  return Math.max(u0, topOf(on));
}
/* 高い所から次へ。行ける所が無ければ、巣穴の幹なら降りて帰り、ほかは幹の上へ登り直す */
function moNext() {
  const q = mo,
    home = q.home || q.hops <= 0;
  if (home && q.on === DEN_TREE) return Object.assign(q, { st: 'climb', goal: DEN_U });
  // 横長の窓で、巣穴の幹から窓に入る所へ飛べなければ、出かけるのをやめて巣穴へ帰る（窓の外へ飛ばない）
  if (!home && q.on === DEN_TREE && narrow() && !targetsIn(q.on, q.u, false, VIS).length)
    return Object.assign(q, { st: 'climb', goal: DEN_U, home: true });
  let ts = targets(q.on, q.u, home);
  if (!ts.length && home) ts = targets(q.on, q.u, false); // 巣穴へ下りて行けない（巣穴より低い）所からは、ほかの木を経由する
  if (!ts.steep && q.on.startsWith('branch') && !q.walked) {
    // 枝のここから角度の合う所が無ければ、合う所のある近くまで枝を歩いてから飛ぶ（1 回だけ）
    // 合う所が無い枝（横長の窓）では、窓の中に行ける所のある近くまで歩く
    let best = null,
      near = null;
    for (let u = 0.12; u <= 0.88 + 1e-9; u += 0.04) {
      const a = targets(q.on, u, home),
        b = targets(q.on, u, false);
      if ((a.steep || b.steep) && (best === null || Math.abs(u - q.u) < Math.abs(best - q.u))) best = u;
      if ((a.length || b.length) && Math.abs(u - q.u) > 0.02 && (near === null || Math.abs(u - q.u) < Math.abs(near - q.u))) near = u;
    }
    if (best === null && !ts.length) best = near;
    if (best !== null)
      return Object.assign(q, { st: 'walk', goal: best, face: PL[q.on].at(best)[0] >= q.x ? 1 : -1, walked: true, acts: 0 });
  }
  q.walked = false;
  if (!ts.length) {
    if (q.on.startsWith('trunk') && q.u < 0.95) return Object.assign(q, { st: 'climb', goal: 1 });
    if (q.on.startsWith('branch')) return Object.assign(q, { st: 'sit', wait: rr(2, 4), acts: 0 }); // 枝の上で待つ（起こらない形。念のため）
    return Object.assign(q, { st: 'climb', goal: q.on === DEN_TREE ? DEN_U : 0 });
  }
  if (!home && --q.hops <= 0) {
    // 次が帰る前の最後の滑空なら、そこから巣穴へ急な角度で下りられる所を選ぶ（左の林から巣穴へ、ほぼ水平に飛ばないよう）
    const ok = ts.filter(([key, u]) => {
      if (key === DEN_TREE) return true; // 巣穴の幹に着けば、そのまま巣穴まで上り下りして帰る
      return targets(key, key.startsWith('trunk') ? 1 : u, true).steep; // 幹なら登りきってから飛ぶ
    });
    if (ok.length) ts = Object.assign(ok, { steep: ts.steep });
  } else {
    // 枝は登れないので、そこから角度の合う所へ飛べない（行き止まりの）枝には着かない
    const ok = ts.filter(([key, u]) => !key.startsWith('branch') || targets(key, u, false).steep || targets(key, u, true).steep);
    if (ok.length) ts = Object.assign(ok, { steep: ts.steep });
  }
  // 行ける所を、角度が ANG0 に近いほど選びやすいくじで選ぶ（角度の合う所が無いときは同じ重み）
  const w = ts.map(t => (ts.steep ? Math.exp(-(((t[2] - ANG0) / 6) ** 2)) + 0.02 : 1)),
    sum = w.reduce((a, b) => a + b, 0);
  let r = rnd() * sum,
    i = 0;
  while (i < ts.length - 1 && (r -= w[i]) > 0) i++;
  moGlide(ts[i][0], ts[i][1]);
}
function moStep(dts, ok, launch) {
  const q = mo;
  if (!ok && q.st !== 'den' && q.st !== 'peek' && !q.home) {
    q.home = true;
    if (q.st === 'climb' && q.on === DEN_TREE)
      q.goal = DEN_U; // 巣穴の幹にいれば、すぐ巣穴へ（上にいれば頭を下にして降りる）
    else if (q.st === 'climb' && q.goal > q.u) q.goal = homeU(q.on, q.u); // ほかの幹は巣穴へ飛べる所まで登って飛ぶ
    if (q.st === 'sit' || q.st === 'walk' || q.st === 'cling')
      ((q.wait = Math.min(q.wait, rr(0.2, 0.8))), (q.walked = q.st === 'walk' ? false : q.walked), (q.st = q.st === 'walk' ? 'sit' : q.st));
  }
  q.wait -= dts;
  switch (q.st) {
    case 'den':
      if (launch && ok) return Object.assign(q, { st: 'peek', back: Math.max(q.wait, 3), wait: rr(4, 7) }); // 起動の知らせ：巣穴から顔を出す
      if (ok && q.wait <= 0)
        Object.assign(q, {
          st: 'climb',
          on: DEN_TREE,
          u: DEN_U,
          goal: rr(0.65, topOf(DEN_TREE)),
          leaving: true,
          hops: 2 + Math.floor(rnd() * 3),
          home: false
        });
      return;
    case 'peek':
      if (launch) q.wait = Math.max(q.wait, rr(3, 5)); // 続けて知らせが来れば、もう少し顔を出している
      if (!ok || q.wait <= 0) Object.assign(q, { st: 'den', wait: q.back }); // 顔を引っ込めて、出かける時刻はそのまま（3 秒は出ない）
      return;
    case 'climb': {
      const P = PL[q.on],
        prev = q.u,
        sp = (q.goal < q.u ? DOWN : UP) / P.L;
      q.u += Math.sign(q.goal - q.u) * Math.min(Math.abs(q.goal - q.u), dts * sp * (q.home ? 1.6 : 1));
      q.dist += Math.abs(q.u - prev) * P.L;
      q.down = q.goal < prev;
      if (q.leaving && Math.abs(q.u - DEN_U) >= 0.04) q.leaving = false;
      [q.x, q.y] = P.at(q.u);
      if (q.u === q.goal) {
        if (toDen(q)) return ((q.st = 'den'), (q.wait = rr(40, 90)), (q.home = false));
        q.st = 'cling';
        q.wait = q.home ? 0.3 : rr(1.5, 4);
      }
      return;
    }
    case 'cling':
      if (q.wait > 0) return;
      return moNext();
    case 'glide': {
      const f = q.fl;
      f.t += dts;
      const p = Math.min(1, f.t / f.T),
        e = p * (1.25 - 0.25 * p), // 着く手前で少し遅くなる（体を起こしてブレーキ）
        n = Math.sin(p * Math.PI) * f.bend;
      q.x = f.x0 + (f.x1 - f.x0) * e - (f.y1 - f.y0) * n;
      q.y = f.y0 + (f.y1 - f.y0) * e + (f.x1 - f.x0) * n;
      f.e = e;
      if (p >= 1) {
        q.on = f.to;
        q.u = f.u;
        q.fl = null;
        [q.x, q.y] = PL[q.on].at(q.u);
        if (q.on.startsWith('trunk')) {
          q.st = 'climb';
          q.goal =
            q.home && q.on === DEN_TREE
              ? DEN_U
              : q.home || q.hops <= 0
                ? homeU(q.on, q.u)
                : Math.max(q.u, Math.min(topOf(q.on), q.u + rr(0.35, 0.8))); // 登って高さを取り戻す（帰るときは巣穴へ）
        } else {
          q.st = 'sit';
          q.pose = rnd() < 0.5 ? 'm_sit' : 'm_front';
          q.wait = q.home ? 0.3 : rr(2, 5);
          q.acts = 1 + Math.floor(rnd() * 3);
        }
      }
      return;
    }
    case 'sit':
      if (q.wait > 0) return;
      if (q.acts-- > 0 && !q.home) {
        const P = PL[q.on];
        q.goal = Math.max(0.12, Math.min(0.88, q.u + rr(0.15, 0.35) * (rnd() < 0.5 ? -1 : 1)));
        q.face = P.at(q.goal)[0] >= q.x ? 1 : -1;
        q.st = 'walk';
        return;
      }
      return moNext();
    case 'walk': {
      const P = PL[q.on],
        prev = q.u;
      q.u += Math.sign(q.goal - q.u) * Math.min(Math.abs(q.goal - q.u), (dts * WALK * (q.home ? 1.6 : 1)) / P.L);
      q.dist += Math.abs(q.u - prev) * P.L;
      [q.x, q.y] = P.at(q.u);
      if (q.u === q.goal) {
        q.st = 'sit';
        q.pose = rnd() < 0.6 ? 'm_sit' : 'm_front';
        q.wait = q.home ? 0.3 : rr(3, 9);
      }
      return;
    }
  }
}
/* 巣穴（右の太い幹の中ほど。いつも見える。キツツキの古い穴のような、縦長の暗い穴） */
function denHole(G) {
  const [hx, hy] = G.P(ND.den[0], ND.den[1]),
    k = pcmAt(ND.den[0], ND.den[1]) * SIZE * G.s,
    rx = 2.6 * k,
    ry = 3.2 * k;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(-0.28);
  const g = ctx.createRadialGradient(0, ry * 0.15, 0, 0, 0, ry);
  g.addColorStop(0, 'rgba(14,12,12,.88)');
  g.addColorStop(0.7, 'rgba(34,28,26,.78)');
  g.addColorStop(1, 'rgba(70,62,58,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 1.15, ry * 1.12, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(235,240,248,.55)'; // 縁の上に積もった雪
  ctx.lineWidth = Math.max(1, 0.7 * k);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
  ctx.restore();
}
const cyc = (names, dist, step) => names[Math.floor(dist / step) % names.length];
function moDraw(G, now) {
  const q = mo;
  denHole(G);
  if (q.st === 'den') return;
  const k = q.st === 'glide' ? q.fl.k0 + (q.fl.k1 - q.fl.k0) * q.fl.e : kAt(q.on, q.u); // 滑空中は下りるにつれて大きく。幹では登るほど小さく
  if (q.st === 'peek') {
    // 巣穴から顔だけ（巣穴の形で切る）
    const [hx, hy] = G.P(ND.den[0], ND.den[1]),
      r = 2.7 * k * SIZE * G.s;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(hx, hy, r, r * 1.2, -0.28, 0, TAU);
    ctx.clip();
    const f = ND.frames.m_front,
      drop = (f[5] / ND.pcm.momonga - 4.5) * k * 0.85; // 目が穴の真ん中に来るよう、足の点を下げる
    frame(G, 'm_front', ND.den[0], ND.den[1] + drop * SIZE + Math.sin(now * 0.9) * 0.4 * k * SIZE, 1, 0, k * 0.85);
    ctx.restore();
    return;
  }
  if (q.st === 'climb' || q.st === 'cling') {
    // 幹にとりつく。登るときは頭が上、降りるときは頭が下（コマの上を幹の上へ向ける）
    const rot = PL[q.on].dir(q.u) + Math.PI / 2,
      names = q.down ? ['m_down1', 'm_down2', 'm_down3'] : ['m_up1', 'm_up2', 'm_up3'],
      name = q.st === 'climb' ? cyc(names, q.dist, 7) : names[0],
      dd = Math.abs(q.u - DEN_U) / 0.04,
      fade = (toDen(q) || q.leaving) && dd < 1 ? dd : 1; // 巣穴から出る・入る（そばを通り過ぎるだけなら消えない）
    frame(G, name, q.x, q.y, 1, rot, k, fade);
    return;
  }
  if (q.st === 'glide') {
    // 飛び出す（横）→ 下から見上げると腹を見せて滑る（進む向きへ頭）→ 着く直前に体を起こす（横）
    const f = q.fl,
      dir = Math.atan2(f.y1 - f.y0, f.x1 - f.x0);
    if (f.t < 0.28)
      frame(
        G,
        'm_leap',
        q.x,
        q.y,
        q.face,
        Math.max(-0.3, Math.min(0.3, Math.atan2(f.y1 - f.y0, Math.abs(f.x1 - f.x0) + 1) * 0.4)) * q.face,
        k
      );
    else if (f.T - f.t < 0.5) {
      // 体を起こす：頭がだんだん上を向く（幹へは頭を上に、枝へは少し起こすだけ）
      const up = 1 - (f.T - f.t) / 0.5,
        tilt = f.to.startsWith('trunk') ? 0.45 + 0.75 * up : 0.35 + 0.25 * up;
      frame(G, 'm_land', q.x, q.y, q.face, -tilt * q.face, k);
    } else {
      const sway = Math.sin(f.t * 2.1) * 0.06; // 尾と飛膜で舵をとる
      frame(G, f.t < 0.5 ? 'm_spread' : 'm_glide_f', q.x, q.y, f.t < 0.5 ? q.face : 1, f.t < 0.5 ? 0 : dir + Math.PI / 2 + sway, k);
    }
    return;
  }
  const walking = q.st === 'walk',
    name = walking ? cyc(['m_walk1', 'm_walk2', 'm_walk3', 'm_walk4', 'm_walk5', 'm_walk6'], q.dist, 4) : q.pose;
  frame(G, name, q.x, q.y + 1, name === 'm_front' ? 1 : q.face, 0, k * (walking ? 1 : 1 + 0.01 * Math.sin(now * 2.4)));
  branchOver(G, q.on, q.x, q.y, k, 6);
}

/* 毎フレーム。night＝日の高さ −3° より下、sv・stormT は frost_birds.js と同じ（空の曇り・曇らせたい度合い） */
let seenLaunch; // 最後に見た起動の知らせの時刻（undefined＝まだ見ていない。開いたときに残っていた知らせには反応しない）
export function drawNight(G, now, dts, sv, stormT, night) {
  const ok = night && stormT <= 0.25 && sv <= 0.06;
  const lb = D.bursts && D.bursts[D.bursts.length - 1];
  let launch = false;
  if (seenLaunch === undefined) seenLaunch = lb ? lb.t : null;
  else if (lb && lb.t !== seenLaunch) ((launch = true), (seenLaunch = lb.t));
  setVis(G);
  moStep(dts, ok, launch);
  if (!ATLAS) return;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  moDraw(G, now);
  ctx.restore();
}
