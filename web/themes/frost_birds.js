/* FROST の 07 のシマエナガ。2026-12-12 から、訪ねて来る 2 羽目は「起動の知らせ」（2 秒に 3 つ以上の起動。▲ LAUNCH と同じ）で来る（実測）。
   飛び立つとき、とまっていた枝から雪がぱらっと落ちる。いつもいる 1 羽目と、鳥の動き方そのものは飾り。2026-12-09 作者「雪が降る前の晴天のころは鳥がいるが、雪が降り始めるといなくなる」
   と、見本の動画・絵（design/frost/birds/）から：
     ・左上の木の太い枝には、いつも 1 羽いて、左右に跳ねて歩く（ときどき向きを変える・こちらを向いて休む）
     ・起動の知らせがあると（晴れていれば）もう 1 羽が飛んで来て、枝の上を歩いたり、枝の下に逆さにぶら下がったりする。
       そのあと右の幹へ飛んで行き、しがみついてもぞもぞ動いてから、飛び去るか枝に戻る
     ・空が曇り始める（重いとき・雪のボタン）と、みな写真の外へ飛び去る。晴れて少したつと、また来る
   絵は tools/frost_bird_cut.py が見本から切り出した 10 コマ（birds.webp）。大きさは実物（全長約 14cm）を写真の奥行きに合わせる：
   写真の 1cm＝kb÷Z px（Z は frost.js の tipZ と同じ、消失点に近いほど高く遠い）。とまる所は birds.js の perch（写真の px）。
   見上げているので、飛ぶ姿は腹を見せたコマ（fly_*）。枝の上にとまる鳥は、足のまわりだけ写真の枝を上に重ねて、枝の向こうにとまって見せる */
import { loadFor } from '../core/themeload.js';
import { ctx } from '../core/draw.js';
import { D } from '../core/data.js';
import BD from './frost/birds.js';

let ATLAS = null;
if (typeof Image !== 'undefined') {
  const im = new Image();
  im.onload = () => (ATLAS = im);
  loadFor('frost', im, new URL('./frost/birds.webp', import.meta.url).href);
}
const VP = [668, 452],
  RMAX = Math.max(...[0, 1351].flatMap(x => [0, 1164].map(y => Math.hypot(x - VP[0], y - VP[1])))),
  TAU = Math.PI * 2;
/* 写真の 1cm の px（frost.js の tipZ と同じ式） */
const rAt = (x, y) => Math.min(1, Math.hypot(x - VP[0], y - VP[1]) / RMAX),
  pcmAt = (x, y) => BD.kb / (0.9 + 2.4 * Math.pow(1 - rAt(x, y), 1.4));
/* 枝から飛び立った所（frost.js が雪を落とす。写真の px と、消失点からの割合 r） */
const takeoffs = [];
export const birdTakeoffs = () => takeoffs.splice(0);
let seenLaunch = null, // 最後に見た起動の知らせ（D.bursts の t）
  visitWant = -1; // 来てほしい（起動の知らせを見た時刻。-1 は無し）
/* 起動の知らせはこの PC で 10 秒に 1 回ほど出る（12-12 に 150 秒数えて 13 回。bash・msedge など）。
   毎回呼ぶと 2 羽目がずっといるので、飛び去ってから REST 秒は来ない。PC が静かな間は来ない */
const REST = 25;
/* 折れ線の上の、長さの割合 u（0〜1）の点 */
function poly(pts) {
  const seg = [];
  let L = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    seg.push([L, l]);
    L += l;
  }
  return {
    at(u) {
      const d = Math.max(0, Math.min(1, u)) * L;
      for (let i = 0; i < seg.length; i++)
        if (d <= seg[i][0] + seg[i][1] || i === seg.length - 1) {
          const k = seg[i][1] ? (d - seg[i][0]) / seg[i][1] : 0;
          return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
        }
      return pts[0];
    },
    u(x) {
      // x に近い所の u（枝の上で歩ける範囲を x で決めるため）
      let best = 0,
        bd = 1e9;
      for (let i = 0; i <= 100; i++) {
        const p = this.at(i / 100);
        if (Math.abs(p[0] - x) < bd) ((bd = Math.abs(p[0] - x)), (best = i / 100));
      }
      return best;
    }
  };
}
const TOP = poly(BD.perch.top),
  UNDER = poly(BD.perch.under),
  TRUNK = poly(BD.perch.trunk),
  EXIT = BD.perch.exit,
  U0 = TOP.u(282), // 枝の上で歩く範囲（根元の太い雪の中と、細い枝先は避ける）
  U1 = TOP.u(420);
/* ほかにとまれる枝（写真の px。雪の上の面。2026-12-14 作者「シマエナガが飛んで、ほかの枝にも止まれるように」）。
   左上の太い枝・右の木から左へ伸びる細い枝・右の幹から右へ出る枝。足に写真の枝は重ねない */
const OTHER = [
  [
    [290, 293],
    [320, 284],
    [350, 272],
    [385, 265],
    [420, 259]
  ],
  [
    [800, 377],
    [850, 383],
    [900, 391],
    [945, 399]
  ],
  [
    [1180, 512],
    [1210, 520],
    [1240, 532]
  ]
].map(poly);
const ON_BRANCH = 0.86; // 枝の上・下では気持ち小さく（12-09 作者。幹は実寸のまま）
const SIT_K = 0.86; // こちらを向いて休むコマ（sit）は、さらにこの倍率（12-09 作者「こちらを見てる時が少し大きい」）
const FLAP = ['fly_up', 'fly_mid', 'fly_spread', 'fly_down', 'fly_spread', 'fly_mid'];

let sd = 20261209;
const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
const rr = (a, b) => a + (b - a) * rnd();

/* 鳥の様子。st: away（いない）・fly（飛ぶ）・top（枝の上）・under（枝の下に逆さ）・trunk（幹）・perch（ほかの枝。pi＝OTHER の番号） */
const birds = [
  { id: 'res', st: 'away', away: 0, x: 0, y: 0, u: 0.5, face: 1, t: 0, until: 0, pose: 'sit' },
  { id: 'vis', st: 'away', away: -1e9, x: 0, y: 0, u: 0.5, face: -1, t: 0, until: 0, pose: 'hop' }
];
let first = true,
  calm = 0;

/* 写真の外の所（飛び去る先・来る元）。決まった数か所から選び、そこから縁に沿って少しずらす。
   近い所を選びやすいが、遠い所へも飛ぶ（2026-12-14 作者「飛ぶ方向はある程度ランダムに」） */
function anyExit(x, y) {
  const w = EXIT.map(e => (x == null ? 1 : 1 / (0.35 + Math.hypot(e[0] - x, e[1] - y) / 900)));
  let r = rnd() * w.reduce((a, b) => a + b, 0),
    i = 0;
  while (i < w.length - 1 && (r -= w[i]) > 0) i++;
  const [ex, ey] = EXIT[i],
    side = ex < 0 || ex > 1351; // 左右の外なら縦に、上の外なら横にずらす
  return side ? [ex, ey + rr(-160, 160)] : [ex + rr(-220, 220), ey];
}
/* 飛ぶ：(x, y) から (x1, y1) へ。land＝着いたらどうするか（null は飛び去る） */
function flyTo(b, x1, y1, land, u) {
  if (b.st === 'top' || b.st === 'under' || b.st === 'perch') takeoffs.push({ x: b.x, y: b.y, r: rAt(b.x, b.y) }); // 枝を蹴って飛ぶ：雪がこぼれる
  const d = Math.hypot(x1 - b.x, y1 - b.y),
    sp = 240 + rnd() * 80; // 写真の px/s（シマエナガは短い距離を速く、波打つように飛ぶ）
  b.fl = {
    x0: b.x,
    y0: b.y,
    x1,
    y1,
    cx: (b.x + x1) / 2 + (y1 - b.y) * rr(-0.18, 0.18),
    cy: (b.y + y1) / 2 - d * rr(-0.05, 0.25), // たいてい少し上へふくらむ
    T: Math.max(0.6, d / sp),
    t: 0,
    land,
    u,
    ph: rnd() * TAU
  };
  b.st = 'fly';
  b.face = x1 >= b.x ? 1 : -1;
}
function leave(b) {
  const [ex, ey] = anyExit(b.x, b.y);
  flyTo(b, ex, ey, null);
}
function arriveTop(b, from) {
  const [ex, ey] = from || anyExit();
  b.x = ex;
  b.y = ey;
  if (rnd() < 0.3) return toOther(b); // ほかの枝に来ることも
  const u = rr(U0, U1),
    [x, y] = TOP.at(u);
  flyTo(b, x, y, 'top', u);
}
/* ほかの枝へ飛ぶ（今いる枝とは別の枝） */
function toOther(b) {
  let i = Math.floor(rnd() * OTHER.length);
  if (b.st === 'perch' && i === b.pi) i = (i + 1) % OTHER.length;
  const u = rr(0.1, 0.9),
    [x, y] = OTHER[i].at(u);
  b.pi = i;
  b.acts = 2 + Math.floor(rnd() * 5);
  flyTo(b, x, y, 'perch', u);
}
/* ほかの枝の上：跳ねて歩く・向きを変える・休む。終わったら、元の枝・別の枝・（訪ねて来た鳥は）飛び去る */
function onPerch(b, now) {
  if (b.hop || now < b.until) return;
  if (b.acts <= 0) {
    const r = rnd();
    if (r < 0.4) {
      b.acts = b.id === 'res' ? 1e9 : 2 + Math.floor(rnd() * 3);
      const u = rr(U0, U1),
        [x, y] = TOP.at(u);
      flyTo(b, x, y, 'top', u);
    } else if (r < 0.75 || b.id === 'res') toOther(b);
    else leave(b);
    return;
  }
  const r = rnd(),
    P = OTHER[b.pi];
  if (r < 0.55) {
    let du = rr(0.12, 0.25) * (rnd() < 0.5 ? -1 : 1);
    if (b.u + du < 0.05 || b.u + du > 0.95) du = -du;
    const u = Math.max(0.05, Math.min(0.95, b.u + du)),
      [x1, y1] = P.at(u);
    b.face = x1 >= b.x ? 1 : -1;
    b.hop = { x0: b.x, y0: b.y, x1, y1, t: 0, T: 0.2 + rnd() * 0.08, h: 1, to: 'perch' };
    b.u = u;
    b.pose = 'hop';
  } else if (r < 0.75) {
    b.face = -b.face;
    b.until = now + rr(0.5, 1.4);
  } else {
    b.pose = 'sit';
    b.until = now + rr(1.8, 4.5);
  }
  b.acts--;
}
/* 枝の上：跳ねて歩く・向きを変える・休む */
function onTop(b, now) {
  if (b.hop) return;
  if (now < b.until) return;
  const r = rnd();
  if (b.id === 'vis' && b.acts <= 0) {
    // 訪ねて来た鳥：枝の下にぶら下がるか、幹へ飛ぶ
    if (!b.hung && rnd() < 0.6) {
      b.hung = true;
      const [x0, y0] = [b.x, b.y],
        u = UNDER.u(Math.max(BD.perch.under[0][0], Math.min(BD.perch.under.at(-1)[0], b.x))),
        [x1, y1] = UNDER.at(u);
      b.hop = { x0, y0, x1, y1, t: 0, T: 0.28, h: 0, to: 'under' };
      b.u = u;
      return;
    }
    if (rnd() < 0.45) return toOther(b);
    const v = rr(0.15, 0.85),
      [x1, y1] = TRUNK.at(v);
    flyTo(b, x1, y1, 'trunk', v);
    return;
  }
  if (b.id === 'res' && r < 0.04) return toOther(b); // いつもいる鳥も、ときどきほかの枝へ
  if (r < 0.62) {
    // 跳ねる（1〜3 回続けて）
    let du = rr(0.05, 0.13) * (rnd() < 0.5 ? -1 : 1);
    if (b.u + du < U0 || b.u + du > U1) du = -du;
    const u = Math.max(U0, Math.min(U1, b.u + du)),
      [x1, y1] = TOP.at(u);
    b.face = x1 >= b.x ? 1 : -1;
    b.hop = { x0: b.x, y0: b.y, x1, y1, t: 0, T: 0.2 + rnd() * 0.08, h: 1, to: 'top', more: rnd() < 0.55 ? 1 + Math.floor(rnd() * 2) : 0 };
    b.u = u;
    b.pose = 'hop';
    b.acts--;
  } else if (r < 0.8) {
    b.face = -b.face; // 向きを変える
    b.until = now + rr(0.5, 1.4);
    b.acts--;
  } else {
    b.pose = 'sit'; // こちらを向いて休む
    b.until = now + rr(1.8, 4.5);
    b.acts--;
  }
}
function step(b, now, dts, storm) {
  b.t += dts;
  if (storm && b.st !== 'away' && !(b.st === 'fly' && !b.fl.land)) {
    // 空が曇り始めた：驚いて、少しずつずれて飛び去る
    if (b.scare == null) b.scare = now + (b.st === 'under' ? 0 : rr(0.05, 0.8));
    if (now >= b.scare && !b.hop) {
      b.scare = null;
      leave(b);
    }
  }
  if (b.st === 'away') {
    if (storm) return;
    if (b.id === 'res' ? calm > 3 : visitWant >= 0 && calm > 3) {
      if (b.id === 'vis') visitWant = -1;
      b.acts = b.id === 'res' ? 1e9 : 3 + Math.floor(rnd() * 5);
      b.hung = false;
      arriveTop(b);
    }
    return;
  }
  if (b.st === 'fly') {
    const f = b.fl;
    f.t += dts;
    const p = Math.min(1, f.t / f.T),
      q = p * p * (3 - 2 * p) * 0.5 + p * 0.5, // 少しだけ出だしと着く前をゆっくり
      a = 1 - q;
    b.x = a * a * f.x0 + 2 * a * q * f.cx + q * q * f.x1;
    b.y = a * a * f.y0 + 2 * a * q * f.cy + q * q * f.y1;
    if (p >= 1) {
      b.fl = null;
      b.hop = null;
      if (!f.land) {
        b.st = 'away';
        b.away = now; // 飛び去った時刻（2 羽目は、このあと REST 秒は来ない）
        return;
      }
      b.st = f.land;
      b.u = f.u;
      b.t = 0;
      if (f.land === 'top' || f.land === 'perch') {
        b.pose = 'hop';
        b.until = now + rr(0.6, 1.5);
      } else if (f.land === 'trunk') {
        b.until = now + rr(4, 8); // しがみついている長さ
        b.fid = now + rr(0.3, 0.9);
      }
    }
    return;
  }
  if (b.hop) {
    const h = b.hop;
    h.t += dts;
    const p = Math.min(1, h.t / h.T);
    b.x = h.x0 + (h.x1 - h.x0) * p;
    b.y = h.y0 + (h.y1 - h.y0) * p;
    b.lift = Math.sin(p * Math.PI) * h.h; // 跳ねる高さ（cm）
    if (p >= 1) {
      b.hop = null;
      b.lift = 0;
      if (h.to === 'under') {
        b.st = 'under';
        b.until = now + rr(2.5, 6);
      } else if (h.to === 'top' && b.st === 'under') {
        b.st = 'top';
        b.pose = 'hop';
        b.until = now + rr(0.5, 1.2);
      } else if (h.to === 'perch') {
        b.until = now + rr(0.35, 1.6);
      } else if (h.to === 'trunk') {
        b.fid = now + rr(0.25, 0.9);
      } else if (h.more) {
        // 続けて跳ねる
        const u = Math.max(U0, Math.min(U1, b.u + 0.06 * b.face * rr(0.7, 1.4)));
        const [x1, y1] = TOP.at(u);
        b.hop = { x0: b.x, y0: b.y, x1, y1, t: 0, T: 0.2 + rnd() * 0.06, h: 1, to: 'top', more: h.more - 1 };
        b.u = u;
      } else b.until = now + rr(0.35, 1.6);
    }
    return;
  }
  if (b.st === 'top') onTop(b, now);
  else if (b.st === 'perch') onPerch(b, now);
  else if (b.st === 'under') {
    if (now >= b.until) {
      // 枝の上へ戻る
      const u = TOP.u(b.x),
        [x1, y1] = TOP.at(Math.max(U0, Math.min(U1, u)));
      b.hop = { x0: b.x, y0: b.y, x1, y1, t: 0, T: 0.3, h: 0, to: 'top' };
      b.u = Math.max(U0, Math.min(U1, u));
      b.acts = 0;
    }
  } else if (b.st === 'trunk') {
    if (now >= b.until) {
      if (rnd() < 0.5) leave(b);
      else {
        b.acts = 2 + Math.floor(rnd() * 3);
        b.hung = true;
        const u = rr(U0, U1),
          [x, y] = TOP.at(u);
        flyTo(b, x, y, 'top', u);
      }
    } else if (now >= b.fid) {
      // もぞもぞ：幹の縁を少し上下に動く・体をひねる
      const v = Math.max(0.05, Math.min(0.95, b.u + rr(-0.08, 0.08))),
        [x1, y1] = TRUNK.at(v);
      b.hop = { x0: b.x, y0: b.y, x1, y1, t: 0, T: 0.14, h: 0, to: 'trunk' };
      b.u = v;
      b.tw = rr(-0.18, 0.12);
      b.fid = now + rr(0.35, 1.1);
    }
  }
}
/* 1 コマを描く。(x, y)＝写真の px の足の位置、k＝写真の 1cm の px */
function frame(G, name, x, y, face, rot, k, a = 1) {
  const f = BD.frames[name];
  if (!f) return;
  const [sx, sy] = G.P(x, y),
    m = (k * G.s) / BD.pcm;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(sx, sy);
  if (rot) ctx.rotate(rot);
  ctx.scale(face * m, m);
  ctx.drawImage(ATLAS, f[0], f[1], f[2], f[3], -f[4], -f[5], f[2], f[3]);
  ctx.restore();
}
/* 写真の枝を、(x0, y0)〜(x1, y1)（写真の px）の所だけ上に重ねる（足を枝の向こうに隠す） */
function branchOver(G, x0, y0, x1, y1) {
  const [bx, by, bw, bh, px, py] = BD.branch;
  x0 = Math.max(px, x0);
  y0 = Math.max(py, y0);
  x1 = Math.min(px + bw, x1);
  y1 = Math.min(py + bh, y1);
  if (x1 <= x0 || y1 <= y0) return;
  const [sx, sy] = G.P(x0, y0);
  ctx.drawImage(ATLAS, bx + x0 - px, by + y0 - py, x1 - x0, y1 - y0, sx, sy, (x1 - x0) * G.s, (y1 - y0) * G.s);
}

/* 毎フレーム。G＝frost.js の fit()、sv＝空の曇り（0 晴れ〜1 雪）、stormT＝曇らせたい度合い（重さ・ボタン） */
export function drawBirds(G, now, dts, sv, stormT, night = false) {
  // 夜はねぐらへ帰る（2026-12-14 作者「夜はシマエナガを出さない」）。日が沈むと飛び去り、朝まで来ない
  const storm = stormT > 0.25 || sv > 0.06 || night;
  calm = sv < 0.02 && stormT < 0.1 && !night ? calm + dts : 0;
  // 起動の知らせ：2 羽目がいなくて、飛び去ってから REST 秒たっていれば呼ぶ（曇っている間に来た知らせは 20 秒で忘れる）
  const lb = D.bursts[D.bursts.length - 1];
  if (lb && lb.t !== seenLaunch) {
    if (seenLaunch !== null || now - lb.t < 3) {
      const v = birds[1];
      if (v.st === 'away' && now - v.away > REST) visitWant = now;
    }
    seenLaunch = lb.t;
  }
  if (visitWant >= 0 && now - visitWant > 20) visitWant = -1;
  if (first) {
    first = false;
    if (!storm) {
      // 開いたときにもう晴れていれば、1 羽は初めから枝にいる
      const b = birds[0];
      b.st = 'top';
      b.u = rr(U0, U1);
      [b.x, b.y] = TOP.at(b.u);
      b.acts = 1e9;
      b.until = now + 1;
    }
  }
  for (const b of birds) {
    step(b, now, dts, storm);
    // 枝にいる・枝へ向かう間は小さく、幹や外へ向かう間は実寸へ、なめらかに移す
    const to =
      b.st === 'top' || b.st === 'under' || b.st === 'perch' || (b.st === 'fly' && b.fl && ['top', 'under', 'perch'].includes(b.fl.land))
        ? ON_BRANCH
        : 1;
    b.sz = b.sz == null ? to : b.sz + (to - b.sz) * Math.min(1, dts * 4);
  }
  if (!ATLAS) return;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // 枝・幹にとまっている鳥を先に、飛んでいる鳥を後に（飛ぶ鳥は手前）
  for (const b of birds) {
    if (b.st === 'away' || b.st === 'fly') continue;
    const k = pcmAt(b.x, b.y) * b.sz;
    if (b.st === 'top' && !(b.hop && b.hop.to === 'under')) {
      const lift = (b.lift || 0) * k,
        pose = b.hop ? 'hop' : b.pose,
        breathe = 1 + 0.012 * Math.sin(now * 2.2 + (b.id === 'res' ? 0 : 2)), // 息で羽毛がふくらむ（ごく小さく）
        front = pose === 'sit' ? SIT_K : 1; // こちらを向くと丸い体が大きく見えるので、そのコマだけ少し小さく
      frame(G, pose, b.x, b.y + 1 - lift, b.face, 0, k * breathe * front);
      if (!lift) branchOver(G, b.x - 1.8 * k, b.y - 0.4 * k, b.x + 1.8 * k, b.y + 3 * k);
    } else if (b.st === 'perch') {
      const lift = (b.lift || 0) * k,
        pose = b.hop ? 'hop' : b.pose,
        breathe = 1 + 0.012 * Math.sin(now * 2.2 + (b.id === 'res' ? 0 : 2));
      frame(G, pose, b.x, b.y + 1 - lift, b.face, 0, k * breathe * (pose === 'sit' ? SIT_K : 1));
    } else if (b.st === 'under' || (b.hop && b.hop.to === 'under')) {
      const sw = b.st === 'under' && !b.hop ? Math.sin(now * 2.6 + b.t) * 0.07 : 0; // ぶら下がって少し揺れる
      frame(G, 'hang', b.x, b.y - 1, b.face, sw, k);
      branchOver(G, b.x - 1.2 * k, b.y - 2.5 * k, b.x + 1.2 * k, b.y + 0.2 * k);
    } else if (b.st === 'trunk') {
      frame(G, 'cling', b.x + 0.3 * k, b.y, 1, b.hop ? b.tw || 0 : (b.tw || 0) * 0.4, k);
    }
  }
  for (const b of birds) {
    if (b.st !== 'fly') continue;
    const f = b.fl,
      p = Math.min(1, f.t / f.T),
      k = (f.land ? pcmAt(b.x, b.y) : pcmAt(f.x0, f.y0) * (1 + 0.5 * p)) * b.sz, // 飛び去る鳥は外へ向かって少し近づく（大きくなる）
      glide = Math.sin(f.t * 7 + f.ph) > 0.55, // 波打つ飛び方：羽ばたいては、羽をたたんで少し滑る
      name = f.t < 0.12 ? 'take_up' : f.land && f.T - f.t < 0.16 ? 'take_spread' : glide ? 'hop' : FLAP[Math.floor(f.t * 18) % FLAP.length],
      bob = Math.sin(f.t * 7 + f.ph) * 0.6 * k,
      vx = f.x1 - f.x0,
      vy = f.y1 - f.y0,
      rot = Math.max(-0.35, Math.min(0.35, Math.atan2(vy, Math.abs(vx) + 1) * 0.35)) * b.face;
    frame(G, name, b.x, b.y + bob, b.face, rot, k, Math.min(1, f.t / 0.08));
  }
  ctx.restore();
}
