/* PLANET X の飾りの生き物（2）：浮島を跳ねて渡る虹色の小さな生き物の群れと、ずっと奥を歩く足の長い生き物
   （2026-12-18 作者「虹色の動物は小型の生き物。ウサギかちょっと大きなぐらい。移動手段は跳ねて島と島を渡ること。
   浮いている島を点々と飛び跳ねている。基本的に何頭かの群れで移動。足の長い何とも言えない生き物は川の奥の方、ずっと向こう側を
   ゆっくり歩いている。背は非常に高く、浮いている島の草を食べているようにも見える。たまに首を下げ、足元の水を飲む。
   ただその姿は川の奥、向こう側なのではっきりとはわからない」「足の長い生き物は奥の浮島、2 番目より手前には来ない」）。
   絵は tools/planetx_fauna_cut.py で design/planetx/fauna/ から切り出した px_hop.webp・px_strider.webp。どちらもデータではない（飾り）。

   跳ねる生き物: 3〜6 頭の群れが、窓の左（浮島 a の外）か右（浮島 e の外）から跳ねて入り、隣の浮島へ次々と跳び移り、
     いくつか渡ると反対側か来た側の外へ跳んで出ていく。島の上では歩く（跳ねない）。次の島へは、その側の端までのそのそ
     歩いてから跳ぶ。ひとつの島で長くゆっくりしていることもある（stepHoppers の前の説明）。
     島の上の地面（GROUND）は景色の px の折れ線。島は上下するので、そのつど島のずれ dy を足す。
     大きさは島の遠近で変える（近い a で背丈 21px、いちばん遠い c で 7px。実際のウサギの大きさより少し大きめにして、見えるように）。島から島へ跳ぶあいだは、近いほうの島の直後に描く。
   足の長い生き物: いちばん奥（どの浮島よりも後ろ。地平線の水に足が付く）を、浮島 a の後ろから e の後ろへ（または逆へ）
     ゆっくり歩く。浮島 c・b の下を通るとき、立ち止まって首を伸ばし、浮島の下の端を食べる（頭は浮島の後ろに隠れる。
     手前から見ると浮島の草を食べているように見える）。ときどき首を下げて水を飲む。
     もやの奥なので、ぼかして暗い青に沈め、薄く描く。水面にかすかに映る。 */
import { loadFor } from '../core/themeload.js';
import { off } from './kit.js';
import { HOP, STRIDER, ROCKBUG } from './planetx_fauna_meta.js';

const HY = 745; // 水の地平線（planetx.js と同じ景色の px）

/* ---------- 絵 ---------- */
const IMG = {};
if (typeof Image !== 'undefined') {
  const load = (n, f) => {
    const im = new Image();
    im.onload = () => f(im);
    loadFor('planetx', im, new URL(`./planetx/${n}.webp`, import.meta.url).href);
  };
  // 月明かりの色を掛ける（虹色は残す）
  load('px_hop', im => (IMG.hop = tint(im, 'rgb(196,204,228)', 0)));
  // 奥のもやに沈める：暗い青に寄せて、ぼかす
  load('px_strider', im => (IMG.str = tint(im, 'rgb(96,114,140)', 2.6)));
  // 石に化ける甲虫：景色の小石の色に合わせる。小石を消す当て布はそのまま
  load('px_rockbug', im => (IMG.rb = tint(im, `rgb(${ROCKBUG.tone.map(v => Math.round(v * 255)).join(',')})`, 0)));
  load('px_rockbug_hole', im => (IMG.hole = im));
}

/* コマを重みつきで混ぜる（足の運びをなめらかに移すため）。'lighter' で足すと、重みの和が 1 なら正しい混ぜ合わせになる。
   fr: [[コマ（番号か、描いておいた canvas）, 重み, 裏返すか], …] */
const MIX = {};
function mix(key, im, cw, ch, fr) {
  let c = MIX[key];
  if (!c) c = MIX[key] = off(cw, ch);
  const g = c.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.clearRect(0, 0, cw, ch);
  g.globalCompositeOperation = 'lighter';
  for (const [f, w, flip] of fr) {
    if (w <= 0.001) continue;
    g.globalAlpha = Math.min(1, w);
    g.save();
    if (flip) {
      g.translate(cw, 0);
      g.scale(-1, 1);
    }
    if (typeof f === 'number') g.drawImage(im, f * cw, 0, cw, ch, 0, 0, cw, ch);
    else g.drawImage(f, 0, 0, cw, ch); // 描いておいた 1 枚
    g.restore();
  }
  return c;
}
function tint(im, col, blur) {
  const c = off(im.width, im.height),
    g = c.getContext('2d');
  if (blur) g.filter = `blur(${blur}px)`;
  g.drawImage(im, 0, 0);
  g.filter = 'none';
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = col;
  g.fillRect(0, 0, im.width, im.height);
  g.globalCompositeOperation = 'destination-in';
  if (blur) g.filter = `blur(${blur}px)`;
  g.drawImage(im, 0, 0);
  return c;
}

let seed = ((Date.now() * 7) % 2147483646) + 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const rr = (a, b) => a + (b - a) * rnd();
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- 跳ねる生き物 ---------- */
/* 島の上の地面（景色の px の折れ線。島が上下する前の位置）と、その島での背丈（景色の px） */
const GROUND = {
  a: [
    [130, 552],
    [170, 535],
    [210, 515],
    [260, 508],
    [300, 522],
    [340, 540],
    [380, 552],
    [420, 566]
  ],
  b: [
    [452, 632],
    [475, 624],
    [505, 626],
    [530, 636],
    [556, 644]
  ],
  c: [
    [612, 671],
    [635, 668],
    [660, 670]
  ],
  d: [
    [705, 604],
    [740, 597],
    [790, 592],
    [830, 600],
    [852, 610]
  ],
  e: [
    [945, 610],
    [990, 603],
    [1040, 598],
    [1090, 590],
    [1150, 588],
    [1220, 590]
  ],
  L: [[-70, 560]], // 窓の左の外（ここから跳んで入り、ここへ跳んで出る）
  R: [[1330, 600]] // 窓の右の外
};
/* 背丈は遠近で決める（12-18 作者「少し小さく。手前から奥へ、計算してちょうどいい大きさで遠近感を」）。
   浮島の見かけの幅（ISL の幅）を浮島の遠さの物差しにし、いちばん手前の a で 15px（前は 21px）。
   ほんとうの遠近なら幅に比例だが、それだと奥の c が 2.5px で見えなくなるので、0.75 乗で少しだけ縮みをゆるめる。 */
const ISL_W = { a: 466, b: 148, c: 79, d: 198, e: 357 },
  NEAR_H = 15,
  SIZE = {};
for (const k in ISL_W) SIZE[k] = +(NEAR_H * (ISL_W[k] / ISL_W.a) ** 0.75).toFixed(1); // a 15・e 12.3・d 7.9・b 6.4・c 3.9
SIZE.L = SIZE.a;
SIZE.R = SIZE.e;
const CHAIN = ['a', 'b', 'c', 'd', 'e']; // 左から並ぶ島（隣どうしを跳び移る）
const NEAR = { c: 0, b: 1, d: 2, e: 3, a: 4, L: 4, R: 3 }; // 近さ（描く順。planetx.js の DRAW と同じ）
const nearer = (k0, k1) => (k0 === 'L' ? 'a' : k0 === 'R' ? 'e' : k1 === 'L' ? 'a' : k1 === 'R' ? 'e' : NEAR[k0] > NEAR[k1] ? k0 : k1);

function groundAt(k, u, dy) {
  const P = GROUND[k];
  if (P.length === 1) return [P[0][0], P[0][1]];
  const f = Math.max(0, Math.min(0.999, u)) * (P.length - 1),
    i = Math.floor(f),
    t = f - i;
  return [lerp(P[i][0], P[i + 1][0], t), lerp(P[i][1], P[i + 1][1], t) + (dy[k] || 0)];
}

/* 島の地面の長さ（景色の px）。歩く速さを u の速さに直すのに使う */
const GLEN = {};
for (const k in GROUND) {
  const P = GROUND[k];
  let s = 0;
  for (let i = 1; i < P.length; i++) s += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  GLEN[k] = s || 1;
}
const clampU = u => Math.max(0.04, Math.min(0.96, u));

/* 島の上の動き（12-18 作者「島の上での移動は歩いている。次の島へ渡るときはそちらの方へのそのそと歩いていきながら飛び移る。
   割と一つの島の上でゆっくりしていることもある」）。
   島の上では跳ねずに歩く（背丈の 0.5〜0.8 倍/秒。のそのそ）。次の島へは、その島の側の端まで歩いて、端でかがんで跳ぶ。
   着いたら、着いた端から少し内へ歩く。島に留まる長さは 10〜25 秒、ときどき（3 回に 1 回）40〜90 秒ゆっくりする。 */
let flock = null,
  nextFlock = 4; // 最初の群れは早めに

function spawnFlock() {
  const fromL = rnd() < 0.5,
    n = Math.floor(rr(3, 7)),
    side = fromL ? 'L' : 'R',
    first = fromL ? 'a' : 'e';
  flock = {
    k: side,
    goal: Math.floor(rr(3, 8)), // 渡る島の数
    visits: 0,
    wait: 0,
    from: side,
    m: Array.from({ length: n }, () => ({
      k: side,
      u: 0.5,
      dir: fromL ? 1 : -1,
      hop: null,
      idle: rr(1, 4),
      gone: false,
      tu: null, // 歩いて向かう u
      v: 0, // 歩く速さ（景色の px/秒）
      next: null, // 端に着いたら跳ぶ先 { k, u }
      delay: 0, // 歩き出すまでの秒
      wd: 0 // 歩いた距離（足の運びの位相）
    }))
  };
  moveFlock(first);
}

/* 群れの全員を島 k へ。外からは跳んで入る。島からは、k の側の端まで歩いてから跳ぶ（先頭から少しずつ遅れて） */
function moveFlock(k) {
  const f = flock,
    out = k === 'L' || k === 'R',
    from = f.k,
    fromOut = from === 'L' || from === 'R',
    iF = CHAIN.indexOf(from),
    iT = CHAIN.indexOf(k),
    right = k === 'R' || from === 'L' || (iT > iF && iF >= 0);
  // 端へ着く順（端に近い者から）
  const order = f.m.slice().sort((p, q) => (right ? q.u - p.u : p.u - q.u));
  let d = fromOut ? 0.2 : rr(0, 1.2);
  for (const c of order) {
    // 着く所は、新しい島の手前の端寄り（着いてから内へ歩く）
    const land = out ? 0.5 : right ? rr(0.06, 0.32) : rr(0.68, 0.94);
    if (fromOut) {
      hop(c, k, land, d);
      d += rr(0.15, 0.65);
    } else {
      c.tu = right ? rr(0.9, 0.97) : rr(0.03, 0.1);
      c.next = { k, u: land };
      c.v = SIZE[c.k] * rr(0.45, 0.7); // のそのそ
      c.delay = d;
      d += rr(0.6, 2.2);
    }
  }
  f.prev = from;
  f.k = k;
  // 島に留まる長さ（全員が着いてから数える）
  f.wait = rnd() < 0.33 ? rr(40, 90) : rr(10, 25);
  if (!out) f.visits++;
}

function hop(c, k1, u1, delay) {
  c.hop = {
    k0: c.k,
    u0: c.u,
    k1,
    u1,
    t: -delay, // 0 未満のあいだは待つ
    prep: rr(0.3, 0.5), // かがんで、ためる
    T: 0, // 跳ぶ秒（跳ぶ瞬間に距離から決める）
    H: 0,
    land: 0.25
  };
}

function stepHoppers(dt, dy) {
  if (!flock) {
    nextFlock -= dt;
    if (nextFlock <= 0) spawnFlock();
    return;
  }
  const f = flock;
  for (const c of f.m) {
    const h = c.hop;
    if (h) {
      h.t += dt;
      if (h.t >= 0 && !h.T) {
        const [x0, y0] = groundAt(h.k0, h.u0, dy),
          [x1, y1] = groundAt(h.k1, h.u1, dy),
          dist = Math.hypot(x1 - x0, y1 - y0),
          S = (SIZE[h.k0] + SIZE[h.k1]) / 2;
        h.T = 0.55 + dist / 420;
        h.H = S * 1.5 + dist * 0.18 + Math.max(0, y0 - y1) * 0.6;
        if (Math.abs(x1 - x0) > 2) c.dir = x1 > x0 ? 1 : -1;
      }
      if (h.T && h.t >= h.prep + h.T + h.land) {
        c.k = h.k1;
        c.u = h.u1;
        c.hop = null;
        c.idle = rr(0.3, 1.5);
        if (c.k === 'L' || c.k === 'R') c.gone = true;
        else {
          // 着いた端から、少し内へ歩く
          const inward = c.u < 0.5 ? 1 : -1;
          c.tu = clampU(c.u + inward * rr(0.1, 0.35));
          c.v = SIZE[c.k] * rr(0.5, 0.8);
        }
      }
    } else if (!c.gone) {
      if (c.delay > 0) {
        c.delay -= dt;
        continue;
      }
      if (c.tu !== null) {
        // 歩く
        const du = c.tu - c.u,
          step = (c.v * dt) / GLEN[c.k];
        c.dir = du > 0 ? 1 : -1;
        if (Math.abs(du) <= step) {
          c.wd += Math.abs(du) * GLEN[c.k];
          c.u = c.tu;
          c.tu = null;
          if (c.next) {
            hop(c, c.next.k, c.next.u, rr(0.1, 0.6)); // 端で一息ついてから跳ぶ
            c.next = null;
          } else c.idle = rr(2, 7);
        } else {
          c.u += Math.sign(du) * step;
          c.wd += c.v * dt;
        }
      } else {
        // 島の上で：ときどき向きを変え、ときどき少し歩く。じっとしていることも多い
        c.idle -= dt;
        if (c.idle <= 0) {
          const r = rnd();
          if (r < 0.3) c.dir = -c.dir;
          else if (r < 0.75) {
            c.tu = clampU(c.u + (rnd() < 0.5 ? -1 : 1) * rr(0.08, 0.3));
            c.v = SIZE[c.k] * rr(0.4, 0.7);
          }
          c.idle = rr(2, 8);
        }
      }
    }
  }
  if (f.m.every(c => c.gone)) {
    flock = null;
    nextFlock = rr(15, 45);
    return;
  }
  if (f.k === 'L' || f.k === 'R') return;
  // 全員が着いてから数え、留まり終えたら次の島へ
  if (f.m.some(c => c.hop || c.next)) return;
  f.wait -= dt;
  if (f.wait > 0) return;
  const i = CHAIN.indexOf(f.k);
  if (f.visits >= f.goal && (i === 0 || i === CHAIN.length - 1)) {
    moveFlock(i === 0 ? 'L' : 'R');
    return;
  }
  // 隣の島へ。来た島へ戻るのは少なめ。端で渡りきったら外へ
  const opts = [CHAIN[i - 1], CHAIN[i + 1]].filter(Boolean),
    fresh = opts.filter(k => k !== f.prev),
    next = fresh.length && rnd() < 0.8 ? fresh[Math.floor(rnd() * fresh.length)] : opts[Math.floor(rnd() * opts.length)];
  moveFlock(next);
}

/* 島 k を描いた直後に呼ぶ。その島の上にいる生き物と、その島が近いほうの島である跳躍中の生き物を描く */
export function drawHoppers(g, V, k, dy) {
  const im = IMG.hop;
  if (!im || !flock) return;
  for (const c of flock.m) {
    if (c.gone) continue;
    const h = c.hop,
      layer = h && h.t >= 0 ? nearer(h.k0, h.k1) : c.k;
    if (layer !== k) continue;
    let x,
      gy,
      S,
      lift = 0,
      fr = 7;
    if (!h || h.t < 0 || !h.T) {
      [x, gy] = groundAt(c.k, c.u, dy);
      S = SIZE[c.k];
      if (!h && c.tu !== null && c.delay <= 0) {
        // 歩く：一歩ごとに立つ姿と脚を曲げた姿を替え、体を小さく上下させる
        const ph = c.wd / (S * 0.5);
        fr = Math.floor(ph) % 2 ? 6 : 7;
        lift = S * 0.07 * Math.abs(Math.sin(ph * Math.PI));
      }
    } else {
      const [x0, y0] = groundAt(h.k0, h.u0, dy),
        [x1, y1] = groundAt(h.k1, h.u1, dy),
        t = h.t;
      if (t < h.prep) {
        [x, gy, S, fr] = [x0, y0, SIZE[h.k0], 0];
      } else if (t < h.prep + h.T) {
        const p = (t - h.prep) / h.T,
          e = p * p * (3 - 2 * p) * 0.35 + p * 0.65; // 少しだけ、出だしと着く前をゆっくり
        x = lerp(x0, x1, e);
        gy = lerp(y0, y1, e);
        S = lerp(SIZE[h.k0], SIZE[h.k1], e);
        lift = h.H * 4 * p * (1 - p);
        // 跳び立ち → 羽ばたき（長い跳躍ほど何度も）→ 着く前に脚を出す
        fr = p < 0.12 ? 1 : p > 0.88 ? 5 : [2, 3, 4, 5, 4, 3][Math.floor(((t - h.prep) * 9) % 6)];
      } else {
        [x, gy, S, fr] = [x1, y1, SIZE[h.k1], 6];
      }
    }
    const k2 = (S / HOP.h) * V.s, // コマの px → 画面の px
      px = V.X(x),
      py = V.Y(gy) - HOP.foot[fr] * k2 - lift * V.s,
      dw = HOP.cw * k2;
    if (px < -dw || px > V.w + dw || py < -dw || py > V.h + dw) continue;
    g.save();
    g.globalAlpha = 0.68 + 0.32 * Math.min(1, S / NEAR_H); // 遠い島ほど、もやで少し薄く
    g.translate(px, py);
    if (c.dir < 0) g.scale(-1, 1); // 絵は右向き
    g.drawImage(im, fr * HOP.cw, 0, HOP.cw, HOP.ch, -HOP.cx * k2, -HOP.cy * k2, dw, HOP.ch * k2);
    g.restore();
  }
}

/* ---------- 脚の計算（足の長い生き物と甲虫で使う） ----------
   2026-12-18 作者「歩く姿をしっかり計算して描写」「滑っているように見えるので、しっかり足を動かして歩いていることを表現」。
   絵のコマを混ぜて足を運ぶと、足がにじんで水の上を滑って見える。そこで体だけ絵を使い、脚は腰と足の先から関節の位置を計算して描く。
   着いている足は、体が進んだぶんだけ体に対して後ろへ下がる＝水の上では止まって見える（滑らない）。離れた足は持ち上げて前へ運ぶ。 */

/* 2 節の脚の膝（腰 h から足 f へ。L1 腿・L2 すね）。pick(候補 2 つ) で膝の曲がる向きを選ぶ */
function knee(hx, hy, fx, fy, L1, L2, pick) {
  const dx = fx - hx,
    dy = fy - hy,
    d = Math.hypot(dx, dy) || 1e-3,
    dd = Math.min(d, (L1 + L2) * 0.999),
    ux = dx / d,
    uy = dy / d,
    a = (L1 * L1 - L2 * L2 + dd * dd) / (2 * dd),
    h = Math.sqrt(Math.max(0, L1 * L1 - a * a)),
    bx = hx + ux * a,
    by = hy + uy * a;
  return pick([bx - uy * h, by + ux * h], [bx + uy * h, by - ux * h]);
}
/* 足の運び。dist 進んだ距離・cyc 1 周期で進む距離・off 位相・duty 足が着いている割合。
   返すのは [足の、立ったときの位置から進む向きへのずれ, 持ち上げ（0〜1）]。
   着いているあいだ、ずれは進んだ距離と同じだけ減る（足は地面に止まる）。 */
function gait(dist, cyc, off, duty) {
  const q = (((dist / cyc + off) % 1) + 1) % 1;
  if (q < duty) return [(0.5 - q / duty) * duty * cyc, 0];
  const p = (q - duty) / (1 - duty);
  return [(-0.5 + easeIO(p)) * duty * cyc, Math.sin(Math.PI * p)];
}
const easeIO = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const pickUp = (p, q) => (p[1] < q[1] ? p : q); // 膝を上へ
function limb(g, pts, ws, col, hi) {
  g.strokeStyle = col;
  for (let i = 0; i + 1 < pts.length; i++) {
    g.lineWidth = ws[i];
    g.beginPath();
    g.moveTo(pts[i][0], pts[i][1]);
    g.lineTo(pts[i + 1][0], pts[i + 1][1]);
    g.stroke();
  }
  if (!hi) return;
  // 上の縁にかすかな光（月明かり）
  g.strokeStyle = hi;
  g.lineWidth = Math.max(0.8, ws[ws.length - 1] * 0.35);
  g.beginPath();
  g.moveTo(pts[0][0] - 0.6, pts[0][1] - 0.8);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0] - 0.6, pts[i][1] - 0.8);
  g.stroke();
}

/* ---------- 足の長い生き物 ---------- */
const XL = 300,
  XR = 990, // 歩く範囲（浮島 a・e の後ろから出て、後ろへ消える）
  FEET = HY - 1, // 足の付く水面（景色の px）
  EAT_H = 80, // 首を伸ばしたときの背丈（景色の px）
  STR_K = EAT_H / STRIDER.h, // コマの px → 景色の px
  // 食べる所：浮島の下の端（景色の px）。頭がここに届くように立ち止まる
  FOOD = { c: [622, 666], bL: [458, 666], bR: [566, 666] };
/* 歩く姿（コマの px。絵は左向き＝前は −x）。体は歩きの 0 コマ目の、腹より上（cut）だけを使い、脚は計算で描く。
   4 本の脚は「後ろ足 → 同じ側の前足 → 反対の後ろ足 → 反対の前足」の順に 1/4 周期ずつずらして運ぶ（4 本足の動物のふつうの歩き）。
   1 周期で 100（景色で 53px）進み、各足は周期の 7 割は水に着いている。
   脚: [腰 x, 腰 y, 立ったときの足 x, 足 y, 位相, 前足か, 奥の足か] */
const SL = {
  cut: 104,
  cyc: 100,
  duty: 0.7,
  lift: 16,
  L1: 44,
  L2: 56,
  legs: [
    [132, 96, 138, 187, 0.5, false, true],
    [97, 96, 90, 187, 0.75, true, true],
    [118, 99, 124, 191, 0, false, false],
    [82, 99, 74, 191, 0.25, true, false]
  ]
};
const WALK = 0,
  EAT = 1,
  DRINK = 2; // 姿
/* もっと奥の霞の中を歩く、もう 1 頭（12-18 作者「一番奥の島の方も足の長い奇妙な動物がたまに歩いている。
   遠近感を計算し、遠くの霞の中をゆっくりと歩く姿を描写する」）。
   浮島 c のあたりの、水の地平線より向こう（足は地平線の 4px 上の霞の中）。手前の 1 頭の 0.4 倍の遠さの見かけ
   （ほんとうの遠近では、足が地平線に近いほど遠い。手前の 1 頭は地平線から 0 px、この 1 頭は霞の上なので、大きさで遠さを決めた）。
   食べず、ときどき立ち止まって首を下げる。霞の色に寄せ、薄く、ぼかして描く。どの浮島よりも奥（浮島の前に描く）。 */
const FAR = { xl: 470, xr: 820, feet: HY - 4, s: 0.4, alpha: 0.6, haze: 'rgb(70,82,100)', hazeA: 0.35 };
let strider = null,
  nextStrider = 10,
  farStr = null,
  nextFar = rr(40, 120);

function spawnStrider(far) {
  const dir = rnd() < 0.5 ? 1 : -1, // 1 右へ
    stops = [],
    xl = far ? FAR.xl : XL,
    xr = far ? FAR.xr : XR;
  // 通り道の食べる所を、行く向きの順に。食べるかどうか・水を飲むかはそのつど（奥の 1 頭は食べない）
  const foods = far ? [] : Object.values(FOOD).sort((p, q) => (p[0] - q[0]) * dir);
  for (const fd of foods) if (rnd() < 0.6) stops.push({ kind: 'eat', fd });
  if (rnd() < 0.7) stops.splice(Math.floor(rnd() * (stops.length + 1)), 0, { kind: 'drink' });
  const s = {
    far: !!far,
    xl,
    xr,
    k: far ? STR_K * FAR.s : STR_K, // コマの px → 景色の px
    dir,
    x: dir > 0 ? xl : xr,
    // 景色の px/秒。手前は 1 周期 11〜15 秒、浮島 a の後ろから e の後ろまで 2.5〜3.5 分。
    // 奥は見かけの大きさに合わせて遅く、さらにゆっくり（足の運びは手前より 2〜3 割ゆっくり）
    v: far ? rr(3.5, 5) * FAR.s * rr(0.7, 0.8) : rr(3.5, 5),
    gd: rnd() * SL.cyc, // 歩いた距離（コマの px）。足の運びはこれだけで決まる
    eph: 0, // 食べる・飲むときの、噛む・なめる動きの時刻
    stops,
    act: null, // { kind, t, T } 立ち止まっているとき
    fade: 0, // 歩き ↔ 食べる・飲むの移り（0〜1）
    from: WALK
  };
  // 水を飲む所は、通り道のどこか
  for (const st of stops) if (st.kind === 'drink') st.x = rr(xl + (xr - xl) * 0.15, xr - (xr - xl) * 0.15);
  stops.sort((p, q) => (stopX(p, dir) - stopX(q, dir)) * dir); // 通る順に
  if (far) farStr = s;
  else strider = s;
}

function stopX(s, dir) {
  if (s.kind === 'drink') return s.x;
  // 頭が食べる所に届く足の位置。食べる姿の頭は絵の真ん中から head[0]（左向きの絵で）ずれる。右向きは裏返すので逆へずれる
  return s.fd[0] + dir * STRIDER.head[0] * STR_K;
}

function stepStriders(dt) {
  if (!strider) {
    nextStrider -= dt;
    if (nextStrider <= 0) spawnStrider(false);
  } else stepStrider(strider, dt);
  if (!farStr) {
    nextFar -= dt;
    if (nextFar <= 0) spawnStrider(true);
  } else stepStrider(farStr, dt);
}
function stepStrider(s, dt) {
  if (s.act) {
    s.act.t += dt;
    s.fade = Math.min(1, s.fade + dt / 0.8);
    s.eph += dt; // 噛む・なめる（脚はそのまま止める）
    if (s.act.t >= s.act.T) {
      s.act = null;
      s.fade = 1;
    }
    return;
  }
  if (s.fade > 0 && s.from !== WALK) {
    s.fade = Math.max(0, s.fade - dt / 0.8); // 首を戻してから歩き出す
    if (s.fade > 0) return;
  }
  s.from = WALK;
  // 止まる所の手前では足をゆるめ、歩き出しは少しずつ速める
  const nx0 = s.stops.length ? stopX(s.stops[0], s.dir) : null,
    near = nx0 === null ? 1 : Math.min(1, Math.max(0.35, ((nx0 - s.x) * s.dir) / 12)),
    v = s.v * near;
  s.x += s.dir * v * dt;
  s.gd += (v * dt) / s.k;
  while (s.stops.length && (s.x - stopX(s.stops[0], s.dir)) * s.dir > 20) s.stops.shift(); // 通り過ぎた所（確かめ用に途中へ置いたとき）
  const nx = s.stops.length ? stopX(s.stops[0], s.dir) : null;
  if (nx !== null && (s.x - nx) * s.dir >= 0) {
    const st = s.stops.shift();
    s.act = { kind: st.kind, t: 0, T: st.kind === 'eat' ? rr(6, 12) : s.far ? rr(6, 12) : rr(4, 8) };
    s.from = st.kind === 'eat' ? EAT : DRINK;
    s.fade = 0;
    s.eph = 0;
  }
  if ((s.dir > 0 && s.x > s.xr + 40) || (s.dir < 0 && s.x < s.xl - 40)) {
    if (s.far) {
      farStr = null;
      nextFar = rr(90, 240); // たまに
    } else {
      strider = null;
      nextStrider = rr(30, 80);
    }
  }
}

/* 姿を 1 枚に描く（コマの大きさ。奥の脚 → 胴 → 首 → 頭 → 手前の脚）。
   食べる・飲む姿も絵のコマは使わず、同じ胴と頭の絵から計算で作る（12-18 作者「浮島にかかるとき、体が消えたり、ぼやけたり、
   動きが飛んだりする」。絵のコマへ移すと、形も濃さも違うのでにじんで飛んで見えた）。
   首は胴の肩から頭まで計算で描く（歩くときは短く隠れ、食べるときは浮島の下の端へ伸ばし、飲むときは前を低くして水面まで下げる）。
   頭は歩きの 0 コマ目の頭を切り出して、首の先で向きを変える。 */
const NECK = {
    S: [80, 82], // 肩（首の付け根）
    A: [69, 80], // 頭の絵の、首に付く所
    head: [50, 66, 23, 40], // 頭の絵の範囲 [x, y, 幅, 高さ]
    torso: 70, // 胴の絵はこれより右
    pivot: [120, 99], // 飲むとき、ここを中心に前を低くする（後ろ足の付け根）
    eat: { E: [71, 49], rot: 1.0, tilt: 0 }, // 首の先と頭の向き（rad。＋で鼻先が上）
    drink: { E: [46, 167], rot: -1.3, tilt: -0.25 }
  },
  rot = (p, c, a) => {
    const dx = p[0] - c[0],
      dy = p[1] - c[1],
      cs = Math.cos(a),
      sn = Math.sin(a);
    return [c[0] + dx * cs - dy * sn, c[1] + dx * sn + dy * cs];
  };
/* 胴の絵（頭より後ろ）。首を伸ばすあいだは、前の切り口をやわらかく消す（歩くときは頭の絵が重なるので消さない） */
let TOR = null;
function torso(pe) {
  const cw = STRIDER.cw,
    x0 = NECK.torso;
  if (!TOR) TOR = off(cw, SL.cut);
  const g = TOR.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, cw, SL.cut);
  g.drawImage(IMG.str, x0, 0, cw - x0, SL.cut, x0, 0, cw - x0, SL.cut);
  if (pe > 0.01) {
    const gr = g.createLinearGradient(x0, 0, x0 + 16, 0);
    gr.addColorStop(0, `rgba(0,0,0,${pe})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = gr;
    g.fillRect(x0, 0, 16, SL.cut);
  }
  return TOR;
}
let SWC = null;
function striderPose(s) {
  const cw = STRIDER.cw,
    ch = STRIDER.ch;
  if (!SWC) SWC = off(cw, ch);
  const g = SWC.getContext('2d'),
    pe = easeIO(s.fade), // 食べる・飲む姿へどれだけ移ったか
    P = s.from === DRINK ? NECK.drink : NECK.eat,
    walk = 1 - pe,
    ph = s.gd / SL.cyc,
    bob = 1.3 * Math.cos(ph * Math.PI * 4) * walk, // 1 周期に 2 回、体がかすかに上下する（足を踏み替えるたび）
    sway = 1.2 * Math.sin(ph * Math.PI * 2) * walk, // 前後にもわずかに揺れる
    tilt = P.tilt * pe,
    T = p => {
      const q = rot(p, NECK.pivot, tilt);
      return [q[0] + sway, q[1] + bob];
    };
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cw, ch);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const blur = 'blur(1.6px)'; // 体の絵と同じく、もやの奥でぼける
  const leg = L => {
    const [hx0, hy0, fx0, fy0, o, front, far] = L,
      [hx, hy] = T([hx0, hy0]),
      [d, lift] = gait(s.gd, SL.cyc, o, SL.duty), // 立ち止まっているあいだ gd は進まない＝足はそのまま
      fx = fx0 - d, // 前は −x
      fy = fy0 - lift * SL.lift,
      // 前足の膝は前へ、後ろ足のかかとは後ろへ曲がる
      kn = knee(hx, hy, fx, fy, SL.L1, SL.L2, (p, q) => ((front ? p[0] < q[0] : p[0] > q[0]) ? p : q));
    limb(g, [[hx, hy], kn, [fx, fy]], [9, 5], far ? 'rgb(24,21,19)' : 'rgb(40,33,28)', far ? null : 'rgba(92,92,100,0.5)');
  };
  g.filter = blur;
  for (const L of SL.legs) if (L[6]) leg(L);
  // 胴（前を低くするときは後ろ足の付け根を中心に傾ける）
  g.filter = 'none';
  g.save();
  g.translate(sway, bob);
  g.translate(NECK.pivot[0], NECK.pivot[1]);
  g.rotate(tilt);
  g.translate(-NECK.pivot[0], -NECK.pivot[1]);
  g.drawImage(torso(pe), 0, 0);
  g.restore();
  // 首：肩から頭まで、上へ少し反った太い線
  const S = T(NECK.S),
    A0 = T(NECK.A),
    t = s.eph,
    chew = s.from === DRINK ? [0, 1.5 * Math.sin(t * 2.2)] : [1.2 * Math.sin(t * 2), 1.2 * Math.cos(t * 2.6)], // 噛む・水をなめる
    E = [lerp(A0[0], P.E[0] + chew[0] * pe, pe), lerp(A0[1], P.E[1] + chew[1] * pe, pe)],
    len = Math.hypot(E[0] - S[0], E[1] - S[1]);
  if (len > 2) {
    const mx = (S[0] + E[0]) / 2,
      my = (S[1] + E[1]) / 2,
      nx = (E[1] - S[1]) / len,
      ny = -(E[0] - S[0]) / len,
      bend = Math.min(8, len * 0.12) * (ny < 0 ? 1 : -1), // 首の背が上へ反る
      cx = mx + nx * bend,
      cy = my + ny * bend;
    g.filter = blur;
    g.strokeStyle = 'rgb(38,29,24)';
    for (const [w, a] of [
      [13, 0],
      [9, 0.5],
      [7, 1]
    ]) {
      // 付け根は太く、先は細く（3 本の重ね）
      const sx = lerp(S[0], E[0], a * 0.5),
        sy = lerp(S[1], E[1], a * 0.5);
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(sx, sy);
      g.quadraticCurveTo(cx, cy, E[0], E[1]);
      g.stroke();
    }
    g.filter = 'none';
  }
  // 頭：首の先で向きを変える
  const [hx, hy, hw, hh] = NECK.head;
  g.save();
  g.translate(E[0], E[1]);
  g.rotate(tilt * walk + (P.rot + (s.from === EAT ? 0.08 * Math.sin(t * 3) : 0)) * pe);
  g.drawImage(IMG.str, hx, hy, hw, hh, hx - NECK.A[0], hy - NECK.A[1], hw, hh);
  g.restore();
  g.filter = blur;
  for (const L of SL.legs) if (!L[6]) leg(L);
  g.filter = 'none';
  return SWC;
}

/* 浮島 c（いちばん奥）のあと、b の前に呼ぶ（12-18。c の下を通るとき体が c に隠れて消えて見えたので、c より手前に。
   b より奥なので、b の下の端には隠れる）。返すのは描いた横の範囲（景色の px）。足元の手前の岩を描き直すのに使う */
export function drawStrider(g, V, far) {
  const im = IMG.str,
    s = far ? farStr : strider;
  if (!im || !s) return null;
  const k = s.k * V.s,
    px = V.X(s.x),
    py = V.Y(far ? FAR.feet : FEET),
    dw = STRIDER.cw * k,
    dh = STRIDER.ch * k;
  if (px < -dw || px > V.w + dw) return null;
  let c = striderPose(s);
  if (far) c = hazed(c);
  g.save();
  g.translate(px, py);
  if (s.dir > 0) g.scale(-1, 1); // 絵は左向き
  g.globalAlpha = far ? FAR.alpha : 0.5;
  g.drawImage(c, -dw / 2, -STRIDER.foot * k, dw, dh);
  // 水面にかすかに映る（逆さに、薄く、短く）。奥の 1 頭は霞の上なので映さない
  if (!far) {
    g.globalAlpha = 0.1;
    g.scale(1, -0.45);
    g.drawImage(c, -dw / 2, -STRIDER.foot * k, dw, dh);
  }
  g.restore();
  const hw = (STRIDER.cw * s.k) / 2;
  return [s.x - hw, s.x + hw];
}
/* 霞に沈める：さらにぼかし、霞の色に寄せる（形はうっすら残す） */
let HZC = null;
function hazed(c) {
  if (!HZC) HZC = off(c.width, c.height);
  const g = HZC.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.clearRect(0, 0, c.width, c.height);
  g.filter = 'blur(2px)';
  g.drawImage(c, 0, 0);
  g.filter = 'none';
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = FAR.hazeA;
  g.fillStyle = FAR.haze;
  g.fillRect(0, 0, c.width, c.height);
  return HZC;
}

/* ---------- 石に化ける甲虫（2 匹） ----------
   ふだんは左下の小石（1 匹目は景色の小石を当て布で消してその場所に、2 匹目はその右の水の上に。甲羅だけ水から出して沈んでいる）。
   たまに起き上がり、近くの浅い水を歩いて、立ち止まっては正面を向いて爪で水底を探る。何度か探すと元の所へ戻り、また沈んで石になる。
   大きさは水面の奥行きで変える（地平線 HY からの距離に比例。小石の所で甲羅の幅 78px）。歩く所は RB_AREA の中
   （2026-12-18 作者が絵に塗った範囲。左の岩の下から、右の大きな岩の手前のすき間まで）。範囲の中ならどこへでも行く。
   1 匹目は景色の小石を当て布で消しているので、最後は元の所へ戻って沈む。2 匹目はそのとき居る所で沈む。
   2 匹はぶつからないよう、相手の近くへは行かない。
   体は絵の甲羅だけ（正面 0 コマ目・横 6 コマ目を楕円で切る）を使い、8 本の脚は計算で描く。
   横へ歩くときは 4 本ずつ交互に（手前の 1・3 本目と奥の 2・4 本目が同時）、正面のときは左右で交互に運ぶ。 */
const RB = ROCKBUG,
  HOME1 = [RB.home[0], RB.home[1] + 9], // 水面の線（小石の下の端）
  HOME2 = [205, 902], // 2 匹目（2026-12-18 作者「このあたりにもう一匹」。1 匹目の右の、岩の無い浅い水）
  RB_K0 = 78 / RB.sw, // コマの px → 景色の px（1 匹目の小石の所で）
  rbK = y => (RB_K0 * (y - HY)) / (HOME1[1] - HY),
  SINK_REST = 53, // 沈んでいるとき：足の先が水面の下この深さ（コマの px。甲羅の上半分だけ水から出る）
  SINK_WADE = 6, // 歩いているとき（足の先だけ浅い水に）
  Q = 2, // 甲虫を描く下書きの細かさ（コマの px の何倍か）
  FRONT = 'front',
  SIDE = 'side';
/* 脚（コマの px。横の姿は右向き）: [腰 x, 腰 y, 立ったときの足 x, 足 y, 位相, 奥か, はさみか]。奥の脚から描く */
const BL = {
  cyc: 22, // 1 周期で進む距離（コマの px）。小股で、足を細かく運ぶ
  duty: 0.55,
  lift: 7,
  L1: 19,
  L2: 24,
  side: [
    [100, 52, 122, 85, 0.5, 1],
    [84, 53, 98, 85, 0, 1],
    [62, 53, 60, 85, 0.5, 1],
    [44, 52, 30, 85, 0, 1],
    [100, 57, 118, 89, 0, 0],
    [84, 58, 92, 89, 0.5, 0],
    [62, 58, 56, 89, 0, 0],
    [44, 57, 26, 89, 0.5, 0]
  ],
  front: []
};
{
  // 正面の姿：左右に 4 本ずつ。外側（後ろの脚）から描き、いちばん内側がはさみ。左右で位相を半分ずらす
  const hips = [
      [38, 55],
      [44, 56],
      [50, 57],
      [57, 58]
    ],
    feet = [
      [16, 86],
      [24, 87],
      [34, 88],
      [46, 89]
    ],
    ph = [0.5, 0, 0.5, 0];
  for (let i = 0; i < 4; i++)
    for (const sd of [-1, 1]) {
      const m = x => (sd < 0 ? x : RB.cw - x);
      BL.front.push([
        m(hips[i][0]),
        hips[i][1],
        m(feet[i][0]),
        feet[i][1],
        (ph[i] + (sd > 0 ? 0.5 : 0)) % 1,
        i < 2 ? 1 : 0,
        i === 3 ? sd : 0
      ]);
    }
}

function makeBug(home, T) {
  return {
    home,
    st: 'rest',
    t: 0,
    T,
    x: home[0],
    y: home[1],
    sink: 1,
    dir: 1,
    view: SIDE,
    gd: 0, // 歩いた距離（コマの px）
    mv: [1, 0], // 歩く向き（下書きの向きで）
    ph: 0, // 探るときの爪の動き
    prev: null, // 見え方を移すとき、前の見え方 [view, dir]
    pf: 1,
    n: 0,
    rip: [],
    ripT: 0,
    settle: 0 // 歩きの足の運びをどれだけ残すか（歩いているとき 1）
  };
}
const bugs = [makeBug(HOME1, rr(25, 70)), makeBug(HOME2, rr(40, 120))];

/* 甲虫が歩ける範囲（足の先の場所。景色の px）。2026-12-18 作者が 07 の絵に塗った範囲を景色の px に直したもの */
const RB_AREA = [
  [14, 881],
  [84, 871],
  [180, 873],
  [293, 874],
  [332, 886],
  [349, 908],
  [369, 918],
  [358, 923],
  [323, 929],
  [314, 942],
  [314, 1025],
  [267, 1016],
  [214, 986],
  [136, 955],
  [58, 934],
  [14, 916]
];
function rbFree(b, x, y) {
  let inside = false;
  for (let i = 0, j = RB_AREA.length - 1; i < RB_AREA.length; j = i++) {
    const [xi, yi] = RB_AREA[i],
      [xj, yj] = RB_AREA[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/* 相手の甲虫（今いる所と行く先）から離れているか */
function apart(b, x, y) {
  for (const o of bugs) {
    if (o === b) continue;
    for (const [ox, oy] of [[o.x, o.y], o.to || [o.x, o.y], o.home]) if (Math.hypot(x - ox, (y - oy) * 2) < 70) return false;
  }
  return true;
}
/* 通り道の 1 点が、相手の今いる所と行く先から離れているか（相手の小石の所は通ってよい） */
function clearOf(b, x, y) {
  for (const o of bugs) {
    if (o === b) continue;
    for (const [ox, oy] of [[o.x, o.y], o.to || [o.x, o.y]]) if (Math.hypot(x - ox, (y - oy) * 2) < 70) return false;
  }
  return true;
}

function bugGo(b, st, T) {
  b.st = st;
  b.t = 0;
  b.T = T;
}
/* 次に歩いて行く所：今の所から 25〜160px（範囲の中ならどこへでも）、途中も歩ける所 */
function bugTarget(b) {
  for (let i = 0; i < 60; i++) {
    const a = rnd() * 7,
      d = rr(25, 160),
      x = b.x + Math.cos(a) * d,
      y = b.y + Math.sin(a) * d * 0.35; // 奥行きの向きは見かけが縮む
    let ok = rbFree(b, x, y) && apart(b, x, y);
    // 途中も歩ける所で、相手（今いる所と行く先）のそばを通らない（行く先だけ見ていると、すれ違うときに重なった）
    for (let j = 1; ok && j < 16; j++) {
      const px = lerp(b.x, x, j / 16),
        py = lerp(b.y, y, j / 16);
      ok = rbFree(b, px, py) && clearOf(b, px, py);
    }
    if (ok) return [x, y];
  }
  return b === bugs[0] ? b.home : [b.x, b.y];
}
/* 見え方（正面／横・向き）を変えるときは、前の見え方から 0.5 秒かけて移す */
function bugView(b, view, dir) {
  if (view === b.view && dir === b.dir) return;
  b.prev = [b.view, b.dir];
  b.pf = 0;
  b.view = view;
  b.dir = dir;
}
function ripple(b, x, y, r0) {
  if (b.rip.length < 14) b.rip.push({ x, y, r: r0, t: 0, T: rr(1.6, 2.6) });
}

function stepBug(b, dt) {
  b.t += dt;
  b.pf = Math.min(1, b.pf + dt / 0.5);
  for (const r of b.rip) r.t += dt;
  b.rip = b.rip.filter(r => r.t < r.T);
  b.settle = b.st === 'walk' ? 1 : Math.max(0, b.settle - dt / 0.4);
  const k = rbK(b.y);
  const wave = (n, rr0) => {
    b.ripT -= dt;
    if (b.ripT <= 0) {
      ripple(b, b.x + rr(-0.3, 0.3) * RB.sw * k, b.y, rr0);
      b.ripT = n;
    }
  };
  switch (b.st) {
    case 'rest': // 石のふり。何もしない
      if (b.t >= b.T) {
        bugGo(b, 'rise', rr(2.5, 3.5));
        b.n = Math.floor(rr(3, 9)); // 何か所歩いて探るか
      }
      break;
    case 'rise': // 水から起き上がる
      b.sink = 1 - easeIO(b.t / b.T);
      wave(0.35, 4);
      if (b.t >= b.T) bugGo(b, 'look', rr(1, 2.5));
      break;
    case 'look': // 起きて、少し様子を見る
      if (b.t >= b.T) {
        if (b.n > 0) bugWalkTo(b, bugTarget(b));
        else if (b === bugs[0])
          bugWalkTo(b, b.home); // 1 匹目は小石の所へ戻る
        else {
          b.home = [b.x, b.y]; // 2 匹目はその場で沈む
          bugView(b, SIDE, b.dir);
          bugGo(b, 'sink', rr(3, 4.5));
        }
      }
      break;
    case 'walk': {
      const [tx, ty] = b.to,
        dx = tx - b.x,
        dy = ty - b.y,
        d = Math.hypot(dx, dy),
        // 歩き出しと着く前はゆっくり
        v = b.v * Math.min(1, 0.3 + b.t / 0.8, 0.3 + d / (12 * k)),
        step = Math.min(d, v * k * dt);
      if (d > 0.5) {
        b.x += (dx / d) * step;
        b.y += (dy / d) * step;
        b.gd += step / k; // 足の運び：進んだ距離（コマの px）だけで決まる。着いた足は水の上で止まる
        b.mv = [(dx / d) * b.dir, dy / d];
      }
      wave(0.45, 2);
      if (d <= 0.5) {
        b.to = null;
        if (b.n > 0) {
          b.n--;
          bugView(b, FRONT, b.dir);
          bugGo(b, 'search', rr(3, 7));
        } else {
          bugView(b, SIDE, 1); // 小石と同じ姿・向きに（沈んだ姿がいつも同じ小石になるように）
          bugGo(b, 'sink', rr(3, 4.5));
        }
      }
      break;
    }
    case 'search': // 正面を向いて、はさみで水底を探る（ときどき体を沈める）
      b.ph += dt * 1.3;
      b.sink = 0.12 * Math.max(0, Math.sin(b.t * 1.7)) ** 2;
      wave(0.6, 2);
      if (b.t >= b.T) {
        b.sink = 0;
        bugGo(b, 'look', rr(0.6, 1.8));
      }
      break;
    case 'sink': // また沈んで石になる
      b.sink = easeIO(Math.min(1, b.t / b.T));
      if (b.t < b.T * 0.8) wave(0.4, 4);
      if (b.t >= b.T) {
        b.sink = 1;
        bugGo(b, 'rest', rr(40, 120));
      }
      break;
  }
}
function bugWalkTo(b, to) {
  const dx = to[0] - b.x,
    dy = to[1] - b.y;
  b.to = to;
  b.v = rr(7, 11); // 景色の px/秒（小石の所の大きさで。遠いほど遅く見える）
  // 横へ動くときは横の姿、奥・手前へ動くときは正面の姿
  bugView(b, Math.abs(dx) > Math.abs(dy) * 1.5 ? SIDE : FRONT, Math.abs(dx) > 1 ? (dx > 0 ? 1 : -1) : b.dir);
  bugGo(b, 'walk', 0);
}

/* 甲羅だけの絵（正面・横）。色を合わせた絵から、脚を楕円で切り落とす */
const SHELL = {};
function shell(view) {
  if (SHELL[view]) return SHELL[view];
  const c = off(RB.cw * Q, RB.ch * Q),
    g = c.getContext('2d'),
    [f, ex, ey, rx, ry] = view === FRONT ? [0, 71.5, 36, 50, 26] : [6, 71, 35, 53, 27];
  g.scale(Q, Q);
  g.beginPath();
  g.ellipse(ex, ey, rx, ry, 0, 0, 7);
  g.clip();
  g.drawImage(IMG.rb, f * RB.cw, 0, RB.cw, RB.ch, 0, 0, RB.cw, RB.ch);
  return (SHELL[view] = c);
}
/* 甲虫を 1 枚に描く（下書きの大きさ。奥の脚 → 甲羅 → 手前の脚）。still なら立った姿のまま */
function bugPose(key, b, view, dir, still) {
  let c = MIX[key];
  if (!c) c = MIX[key] = off(RB.cw * Q, RB.ch * Q);
  const g = c.getContext('2d'),
    legs = BL[view],
    walking = !still && b.st === 'walk',
    gw = still ? 0 : b.settle,
    digging = !still && b.st === 'search',
    ph = b.gd / BL.cyc,
    bob = walking ? 0.8 * Math.cos(ph * Math.PI * 4) : 0;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, c.width, c.height);
  if (dir < 0) {
    g.translate(c.width, 0);
    g.scale(-1, 1);
  }
  g.scale(Q, Q);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const leg = L => {
    const [hx, hy0, fx0, fy0, o, far, claw] = L,
      hy = hy0 + bob;
    let fx = fx0,
      fy = fy0;
    if (gw > 0) {
      // 止まったあとは 0.4 秒で立った姿へ足をそろえる（足が急に飛ばない）
      const [d, lift] = gait(b.gd, BL.cyc, o, BL.duty);
      fx += b.mv[0] * d * gw;
      fy += (b.mv[1] * d - lift * BL.lift) * gw;
    }
    if (digging && claw) {
      // はさみで水底を掻く：左右で交互に、水の中へ差し入れて手前へ引く
      const s = Math.sin(b.ph * Math.PI * 2 + (claw > 0 ? Math.PI : 0));
      fy += 6 * Math.max(0, s) - 4 * Math.max(0, -s);
      fx -= claw * 3 * s;
    }
    const kn = knee(hx, hy, fx, fy, BL.L1, BL.L2, pickUp),
      // 足の先は少し内へ曲がる爪
      tip = [fx + (fx < hx ? 2 : -2), fy + 3];
    // 石の脚：太く、甲羅より暗い（絵の脚の色に合わせる）
    const ws = claw ? [10, 8.5, 4.5] : [8, 6.5, 3.5];
    limb(
      g,
      [[hx, hy], kn, [fx, fy], tip],
      ws,
      far ? 'rgb(22,23,24)' : 'rgb(36,38,39)',
      far ? 'rgba(70,75,80,0.35)' : 'rgba(128,136,144,0.6)'
    );
    if (!far) {
      g.fillStyle = 'rgb(62,66,69)'; // 関節のこぶ
      g.beginPath();
      g.arc(kn[0], kn[1], ws[0] * 0.42, 0, 7);
      g.fill();
    }
  };
  for (const L of legs) if (L[5]) leg(L);
  g.drawImage(shell(view), 0, bob, RB.cw, RB.ch);
  for (const L of legs) if (!L[5]) leg(L);
  return c;
}

function drawBug(g, V, b, i) {
  const k = rbK(b.y) * V.s,
    wy = V.Y(b.y), // 水面の線（画面）
    px = V.X(b.x);
  // 今の見え方。見え方を変えているあいだは、前の見え方（立った姿）と混ぜる
  let c = bugPose('rbA' + i, b, b.view, b.dir, false);
  if (b.prev && b.pf < 1) {
    const p = bugPose('rbB' + i, b, b.prev[0], b.prev[1], true);
    c = mix('rbM' + i, null, RB.cw * Q, RB.ch * Q, [
      [c, b.pf],
      [p, 1 - b.pf]
    ]);
  }
  const feet = wy + lerp(SINK_WADE, SINK_REST, b.sink) * k,
    dw = RB.cw * k,
    dh = RB.ch * k,
    x0 = px - dw / 2,
    y0 = feet - RB.foot * k;
  if (x0 > V.w || x0 + dw < 0 || y0 > V.h) return;
  // 水の上は見たまま、水の下は暗く薄く（揺らぎで水面の線を少し波打たせる）
  const sw = wy + Math.sin(performance.now() / 700 + i * 2.1) * 0.6 * V.s;
  g.save();
  g.beginPath();
  g.rect(x0 - 2, y0 - 2, dw + 4, sw - y0 + 2);
  g.clip();
  g.drawImage(c, x0, y0, dw, dh);
  g.restore();
  g.save();
  g.beginPath();
  g.rect(x0 - 2, sw, dw + 4, dh);
  g.clip();
  g.globalAlpha = 0.1;
  g.drawImage(c, x0, y0 + 1.5 * V.s, dw, dh);
  g.restore();
  // 水面の線で体に当たる、かすかな明るい縁（沈んで石のふりをしているあいだは出さない）
  const ring = 1 - b.sink;
  g.save();
  g.lineWidth = Math.max(0.6, 0.8 * V.s);
  if (ring > 0.05) {
    g.strokeStyle = `rgba(200,212,232,${0.13 * ring})`;
    g.beginPath();
    g.ellipse(px, sw, RB.sw * 0.5 * k, RB.sw * 0.08 * k, 0, 0, 7);
    g.stroke();
  }
  // 波紋（足を運ぶたびに出る）
  for (const r of b.rip) {
    const p = r.t / r.T,
      rk = rbK(r.y) * V.s,
      rad = (r.r + p * 30) * rk;
    g.strokeStyle = `rgba(200,212,232,${0.12 * (1 - p) * (1 - p)})`;
    g.beginPath();
    g.ellipse(V.X(r.x), V.Y(r.y), rad, rad * 0.22, 0, 0, 7);
    g.stroke();
  }
  g.restore();
}

/* 手前の岩のあと（浮島より前）に呼ぶ */
export function drawRockbug(g, V) {
  if (!IMG.rb || !IMG.hole) return;
  const [hx0, hy0, hx1, hy1] = RB.hole;
  g.drawImage(IMG.hole, V.X(hx0), V.Y(hy0), (hx1 - hx0) * V.s, (hy1 - hy0) * V.s); // 景色の小石を消す
  // 奥の甲虫から描く
  const order = bugs.map((b, i) => i).sort((p, q) => bugs[p].y - bugs[q].y);
  for (const i of order) drawBug(g, V, bugs[i], i);
}

/* 毎フレーム 1 回。dy は島ごとの上下のずれ（景色の px） */
export function stepFauna(dt, dy) {
  stepHoppers(dt, dy);
  stepStriders(dt);
  for (const b of bugs) stepBug(b, dt);
}

/* 確かめ用（ブラウザの開発ツールから。描画には使わない） */
export const _debugFauna = {
  state: () => ({
    flock: flock && {
      k: flock.k,
      visits: flock.visits,
      goal: flock.goal,
      n: flock.m.length,
      gone: flock.m.filter(c => c.gone).length,
      walk: flock.m.filter(c => c.tu !== null).length,
      wait: +flock.wait.toFixed(1)
    },
    strider: strider && { x: Math.round(strider.x), dir: strider.dir, act: strider.act && strider.act.kind, stops: strider.stops.length },
    far: farStr && { x: Math.round(farStr.x), dir: farStr.dir, act: farStr.act && farStr.act.kind, stops: farStr.stops.length },
    bugs: bugs.map(b => ({ st: b.st, x: Math.round(b.x), y: Math.round(b.y), n: b.n, sink: +b.sink.toFixed(2) }))
  }),
  now: () => ((nextFlock = 0), (nextStrider = 0), (nextFar = 0), bugs.forEach(b => b.st === 'rest' && (b.T = 0))),
  // 群れをすぐ次の島へ向かわせる（留まる時間を飛ばす）
  go: () => flock && (flock.wait = 0),
  // 甲虫をすぐ起こす（i: 0 か 1。省くと両方）。x, y を渡すとそこへ置いて歩かせる（確かめ用）
  bug: (x, y, i) => {
    for (const [j, b] of bugs.entries()) {
      if (i !== undefined && i !== j) continue;
      if (x !== undefined) Object.assign(b, { x, y, sink: 0, n: 2 }) && bugGo(b, 'look', 0.1);
      else if (b.st === 'rest') b.T = 0;
    }
  },
  // 足の長い生き物をすぐ出し、x へ置く
  // stop: 'c' | 'bL' | 'bR' でその浮島の下だけで食べる、'drink' で x の少し先で水を飲む
  // 奥の霞の 1 頭をすぐ出し、x へ置く
  far: (x, dir) => {
    spawnStrider(true);
    if (dir) farStr.dir = dir;
    if (x !== undefined) farStr.x = x;
  },
  strider: (x, dir, stop) => {
    spawnStrider(false);
    if (dir) strider.dir = dir;
    if (x !== undefined) strider.x = x;
    if (stop) strider.stops = [stop === 'drink' ? { kind: 'drink', x: strider.x + strider.dir * 15 } : { kind: 'eat', fd: FOOD[stop] }];
  }
};
