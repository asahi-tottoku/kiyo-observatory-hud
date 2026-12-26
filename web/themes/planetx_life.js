/* PLANET X の飾りの生き物：空を飛ぶ未知の鳥の群れと、遠くの水面を何かが獲物を追って走る水しぶき
   （2026-12-15 作者「私が作ったラフ画のように、未知の生物、飛翔体を空を飛ばしてください。距離に応じてサイズを変えて。
   あまり大きくしないように。水面を走る何かしらの水柱、動画のように、スムーズに何かが獲物を追っているかのように、
   遠くの方で水しぶきが立つシーン。水しぶきも鳥もある程度のランダム要素を持たせて自由に」）。
   絵は tools/planetx_life_cut.py で design/planetx/life/ から web/themes/planetx/px_*.webp に切り出したもの。
   どちらもデータではない（凡例で「飾り」と書く）。

   鳥: 1〜7 羽の群れが、ときどき左右どちらかから現れて横切る。群れごとに奥行き z（0 遠い〜1 近い）を持ち、
     大きさ・速さ・高さはその遠近で決める（遠いほど小さく、遅く、地平線の近く。翼の幅は景色の px で 12〜38）。
     横切るあいだに z が少し変わり、近づく群れは大きく、遠ざかる群れは小さくなる。羽ばたきの速さ・滑空・上下の揺れは
     1 羽ずつ違う。遠い群れ（z < 0.45）は奥から 3 番目の浮島 d と 4 番目の e のあいだ、近い群れはいちばん手前の浮島 a より前に描き、
     近い群れは 1.5 倍に（12-18 作者）。群れは横切るあいだ遠い・近いを変えない。
   水しぶき: 遠くの水面（地平線のすぐ手前、景色の y 748〜758。浮島の根元と手前の岩より奥）を、ときどき何かがまっすぐ横へ走る。
     姿は描かない（見えない何かが走り、水しぶきだけが上がる）。走る先頭のあたりで、水柱の絵のしぶきが次々にパッと噴き上がり（下から伸びる）、崩れて沈み、水面に泡が少し残って消える。
     後ろには白い航跡が水面に平たく残り、左右へ開きながら消える（12-15 作者のボートの動画のコマ ref_boat.webp。ボートは描かない）。
     獲物に飛びかかるように速さとしぶきの立ち方が波打つ。しぶきの粒も飛ぶ。向き・速さ・長さ・奥行き・しぶきの大きさはそのつど選ぶ。
     奥にいるので浮島と岩より先に描き（浮島と岩が手前に重なる）、大きさは地平線からの近さに比例させる。
     （2026-12-15 作者「最初にくっついている固定された水しぶきの塊はいらない。パパパパーっと立つ表現だけで。
     奥の方で、ただのまっすぐな水しぶきでいい。無理に曲げると奥で走っているはずなのに手前の島の手前に出てしまう。
     手前と奥の距離を考えて」。前の版の、曲がった航跡の絵を帯ごとに現す作りと先頭の水柱はやめた） */
import { loadFor } from '../core/themeload.js';
import { off } from './kit.js';
import { stepSplash, setPlume, _debugSplash } from './planetx_splash.js';

const HY = 745; // 水の地平線（planetx.js と同じ景色の px）
const SW = 1254;

/* ---------- 絵 ---------- */
const IMG = {};
const NIGHT_BIRD = 'rgb(176,186,206)', // 月明かりの色を掛ける（ラフ画の昼の色を夜の色に）
  NIGHT_SPLASH = 'rgb(170,184,202)';
function tint(im, col) {
  const c = off(im.width, im.height),
    g = c.getContext('2d');
  g.drawImage(im, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = col;
  g.fillRect(0, 0, im.width, im.height);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(im, 0, 0);
  return c;
}
const PLUMES = [1, 3]; // しぶきの絵（水柱）
if (typeof Image !== 'undefined') {
  const load = (n, f) => {
    const im = new Image();
    im.onload = () => f(im);
    loadFor('planetx', im, new URL(`./planetx/${n}.webp`, import.meta.url).href);
  };
  load('px_birds', im => (IMG.birds = tint(im, NIGHT_BIRD)));
  for (const n of PLUMES) load('px_splash_' + n, im => setPlume(n, (IMG['s' + n] = tint(im, NIGHT_SPLASH)))); // 手前右の大しぶきにも渡す
}

/* ---------- 乱数（飾りなので種は固定しない。ただし Math.random だけに頼らず 1 か所にまとめる） ---------- */
let seed = (Date.now() % 2147483646) + 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const rr = (a, b) => a + (b - a) * rnd();

/* ---------- 鳥 ---------- */
const CELL_W = 230,
  CELL_H = 170,
  SPAN = 180; // 1 コマの中の鳥の翼の幅（px）
const CYCLE = [5, 0, 4, 2, 3, 2, 4, 1]; // 羽ばたきのコマの順（上→水平→下→水平→上）
const GLIDE = 4; // 滑空のコマ（翼を水平に広げる）
const flocks = [];
let nextFlock = 1.2; // 最初の群れは早めに

function spawnFlock(vx0, vx1, zf) {
  const n = [1, 2, 3, 3, 4, 5, 5, 6, 7][Math.floor(rnd() * 9)],
    z0 = zf !== undefined ? zf : Math.pow(rnd(), 1.15), // 遠い群れがやや多め（zf は確かめ用）
    near = z0 >= ZN, // 近い群れ（いちばん手前の浮島より手前）か、遠い群れ（浮島 d と e のあいだ）か。横切るあいだは変えない
    z1 = near ? Math.max(ZN, Math.min(1, z0 + rr(-0.25, 0.25))) : Math.max(0, Math.min(ZN - 0.01, z0 + rr(-0.25, 0.25))),
    dir = rnd() < 0.5 ? 1 : -1,
    alt = rr(5, 15), // 高さ（翼の幅の何倍か）。遠いほど地平線の近くに見える
    birds = [],
    loose = rnd() < 0.4; // V 字でなく、ばらばらに飛ぶ群れ
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1,
      rank = Math.ceil(i / 2);
    birds.push({
      bx: loose ? rr(0, n * 1.3) : rank * rr(0.9, 1.4), // 先頭からの後ろへのずれ（翼の幅の何倍か）
      by: loose ? rr(-1.2, 1.2) : side * rank * rr(0.3, 0.55),
      dz: rr(-0.05, 0.05),
      fr: rr(1.1, 1.8), // 羽ばたき（回/秒）
      ph: rnd() * 8,
      glide: 0, // 滑空の残り秒
      wob: rnd() * 7,
      wobF: rr(0.3, 0.7)
    });
  }
  // 先頭が窓の外から入り、最後尾が反対側の外へ出きるまで飛ぶ（後ろの鳥が画面の途中で消えないように）
  const margin = 80,
    tail = Math.max(...birds.map(b => b.bx)) * spanAt(Math.min(1, Math.max(z0, z1) + 0.05)),
    xs = dir > 0 ? vx0 - margin : vx1 + margin;
  flocks.push({
    birds,
    near,
    dir,
    z0,
    z1,
    alt,
    u: 0, // 0〜1 進み具合（出た所 xs からの距離 ÷ span。窓の大きさが変わってもずれない）
    xs,
    x: xs,
    span: vx1 - vx0 + margin * 2 + tail,
    climb: rr(-0.25, 0.25) // 進むあいだの高さの変化（翼の幅の何倍/画面の幅）
  });
}

/* 翼の幅（景色の px）。近い群れはいちばん手前の浮島より手前を飛ぶので 1.5 倍（12-18 作者「もう少し大きめに」） */
const ZN = 0.45,
  span0 = z => 12 + 26 * Math.pow(z, 1.3), // 大きくする前（飛ぶ高さはこちらで決める。大きくした分だけ高く上がらないように）
  spanAt = z => span0(z) * (z >= ZN ? 1.5 : 1);

function stepBirds(dt, vx0, vx1) {
  nextFlock -= dt;
  if (nextFlock <= 0 && flocks.length < 3) {
    spawnFlock(vx0, vx1);
    nextFlock = rr(7, 22);
  }
  for (const f of flocks) {
    const z = f.z0 + (f.z1 - f.z0) * f.u,
      S = spanAt(z),
      v = 6 + S * 1.7; // 景色の px/秒（遠いほど遅く見える）
    f.x += f.dir * v * dt;
    f.u = Math.min(1, Math.abs(f.x - f.xs) / f.span);
    for (const b of f.birds) {
      b.ph += dt * b.fr * (b.glide > 0 ? 0 : 1);
      if (b.glide > 0) b.glide -= dt;
      else if (rnd() < dt * 0.06) b.glide = rr(1, 3.5);
      b.wob += dt * b.wobF;
    }
  }
  for (let i = flocks.length - 1; i >= 0; i--) if (flocks[i].u >= 1) flocks.splice(i, 1);
}

/* far: true で遠い群れ（浮島の後ろ）、false で近い群れ */
export function drawBirds(g, V, far) {
  const im = IMG.birds;
  if (!im) return;
  for (const f of flocks) {
    const zf = f.z0 + (f.z1 - f.z0) * f.u;
    if (f.near === far) continue;
    for (const b of f.birds) {
      const z = f.near ? Math.max(ZN, Math.min(1, zf + b.dz)) : Math.max(0, Math.min(ZN - 0.01, zf + b.dz)),
        S = spanAt(z),
        // 高さは、同じ高さの物ほど遠いと地平線に寄って見える（翼の幅に比例）
        alt = f.alt + f.climb * f.u * 4 + Math.sin(b.wob) * 0.35,
        x = f.x - f.dir * b.bx * S,
        y = HY - (alt + b.by) * span0(z) * 1.6,
        frame = b.glide > 0 ? GLIDE : CYCLE[Math.floor(b.ph * CYCLE.length) % CYCLE.length],
        dw = (S * CELL_W) / SPAN,
        dh = (dw * CELL_H) / CELL_W,
        px = V.X(x),
        py = V.Y(y),
        k = V.s;
      if (px < -dw * k * 2 || px > V.w + dw * k * 2 || py < -dh * k || py > V.h) continue;
      g.save();
      g.globalAlpha = 0.55 + 0.4 * z; // 遠いほどもやに溶ける
      g.translate(px, py);
      g.rotate(f.dir * Math.cos(b.wob) * 0.04);
      if (f.dir > 0) g.scale(-1, 1); // 絵は左向き。右へ飛ぶときは裏返す
      g.drawImage(im, frame * CELL_W, 0, CELL_W, CELL_H, (-dw * k) / 2, (-dh * k) / 2, dw * k, dh * k);
      g.restore();
    }
  }
}

/* ---------- 水しぶき ---------- */
/* 走り方は 3 つ（2026-12-15 作者「バンバンバンと立つ今のほかに、ババババババとか、パーとか、すごく遠くでも上がると躍動感が出る」）。
   run   バンバン: 今までの形。飛びかかる波に合わせて大きめのしぶきが次々に立つ。
   rapid ババババ: 速く走り、小さく低いしぶきが細かく続けざまに立って、すぐ崩れる。
   pop   パー    : ほとんど進まず、小さな波立ちのあと、一度に大きく噴き上がって粒が散る（何かが跳ね上がったように）。
   far: どの走り方でも、ときどき地平線のすぐそば（すごく遠く）で小さく起きる。近い走りと同時に起きることもある。 */
const chases = [];
let nextChase = 3.5; // 最初は早めに
const bursts = [], // 1 つずつのしぶき
  drops = [],
  wake = []; // 走った跡（水面に平たく残る白い航跡。先頭の後ろで左右に開いて消える）
const WAKE_T = 3.2; // 航跡が消えるまでの秒
const Y_FAR = 748,
  Y_NEAR = 758, // 走る水面の高さの範囲（景色の px）。手前の小岩の根元 758・浮島 a の根元 758 より奥
  Y_VFAR = [745.6, 747], // すごく遠くの水面
  K_VFAR = 0.65; // すごく遠くは、地平線からの近さよりさらに小さく（もやの奥）
const BASE = 0.88; // しぶきの絵の、水面に当たる高さ（絵の上から）
const kOf = y => y - HY + 6; // 地平線からの近さ（大きさはこれに比例）
const TYPES = ['run', 'run', 'rapid', 'rapid', 'pop', 'pop'];

function spawnChase(vx0, vx1, type, far) {
  type = type || TYPES[Math.floor(rnd() * TYPES.length)];
  const ks = far ? K_VFAR : 1,
    y0 = far ? rr(...Y_VFAR) : rr(Y_FAR, Y_NEAR),
    K = kOf(y0) * ks,
    lo = vx0 + 10,
    hi = vx1 - 10,
    len = type === 'pop' ? K * rr(0.5, 2) : Math.min(hi - lo, K * (type === 'rapid' ? rr(18, 34) : rr(14, 26))); // 走る長さ（景色の px）
  if (hi - lo < K * 6) return; // 見えている水面が狭すぎる
  // 見えている水面の中で始まって終わる（細い窓で len が幅いっぱいでも、はみ出さない）
  const xa = Math.max(lo, Math.min(hi - len, rr(lo + K * 2, hi - len - K * 2))),
    dir = rnd() < 0.5 ? 1 : -1;
  chases.push({
    type,
    far: !!far,
    ks,
    y0,
    K,
    x: dir > 0 ? xa : xa + len, // 先頭の位置
    end: dir > 0 ? xa + len : xa,
    dir,
    // ふだんの速さ（景色の px/秒）。ババババは速い。パーはほぼその場
    v: type === 'pop' ? len / rr(1.6, 2.4) : len / (type === 'rapid' ? rr(1.8, 3) : rr(3.5, 6)),
    t: 0,
    lunge: rr(0.8, 1.5), // 飛びかかる波（回/秒）
    lph: rnd() * 6,
    next: 0, // 次のしぶきまでの秒
    wt: 0,
    pre: rr(0.5, 1.2), // パー: 噴き上がるまでの波立ち（秒）
    popped: false,
    drift: rr(-0.4, 0.4) // 少しだけ奥・手前へずれていく（景色の px/秒）
  });
}

/* しぶきを 1 つ立てる。o は走り方ごとの大きさ・速さ */
function burst(c, x, y, o) {
  bursts.push({
    n: PLUMES[Math.floor(rnd() * PLUMES.length)],
    x,
    y,
    w: o.w, // 幅（景色の px）
    hk: o.hk, // 高さの伸び
    flip: rnd() < 0.5,
    t: 0,
    up: o.up, // 噴き上がる秒
    life: o.life, // 崩れて沈むまでの秒
    foam: o.foam // 泡が残る秒
  });
  if (!dropsOn) return;
  for (let j = 0; j < o.drops; j++)
    drops.push({
      x: x + rr(-0.5, 0.5) * c.K,
      y: c.y0 - rr(0, 1) * c.K * 0.3,
      vx: (rr(-0.8, 0.8) * o.spread - c.dir * rr(0.2, 0.9) * (c.type === 'pop' ? 0.2 : 1)) * c.K,
      vy: -rr(1.2, 3.2) * c.K * o.jump,
      k: c.K,
      t: 0,
      floor: c.y0 + rr(0, 0.3),
      r: rr(0.35, 0.9)
    });
}

function stepOne(c, dt) {
  c.t += dt;
  const fade = Math.min(1, c.t / (c.type === 'rapid' ? 0.25 : 0.5)),
    K = kOf(c.y0) * c.ks;
  c.K = K;
  if (!c.far) c.y0 = Math.max(Y_FAR, Math.min(Y_NEAR, c.y0 + c.drift * dt));
  c.next -= dt;
  c.wt -= dt;
  if (c.type === 'pop') {
    // 波立ち（小さなしぶきが 2〜3 個）→ 一度に大きく噴き上がる
    c.x += c.dir * c.v * dt * (c.popped ? 0.2 : 1);
    if (!c.popped) {
      if (c.next <= 0) {
        const s = 0.4 + 0.6 * (c.t / c.pre);
        burst(c, c.x + rr(-0.6, 0.6) * K, c.y0, {
          w: K * rr(1.2, 2) * s,
          hk: rr(0.4, 0.7) * s,
          up: rr(0.12, 0.2),
          life: rr(0.5, 0.8),
          foam: rr(1, 1.6),
          drops: 0,
          spread: 1,
          jump: 0.5
        });
        c.next = rr(0.18, 0.35);
      }
      if (c.wt <= 0) {
        wake.push({ x: c.x, y: c.y0, K, t: 0, a: 0.5 });
        c.wt = 0.12;
      }
      if (c.t >= c.pre) {
        c.popped = true;
        // 真ん中に高い水柱、まわりに低めの柱を 3〜5 本、同時に
        burst(c, c.x, c.y0, {
          w: K * rr(6, 8),
          hk: rr(2.5, 3.1),
          up: rr(0.3, 0.42),
          life: rr(2.6, 3.4),
          foam: rr(3, 4.2),
          drops: Math.floor(rr(22, 32)),
          spread: 1.8,
          jump: 2
        });
        for (let j = 0, n = Math.floor(rr(3, 6)); j < n; j++)
          burst(c, c.x + rr(-2.2, 2.2) * K, c.y0 + rr(-0.3, 0.3), {
            w: K * rr(3, 4.5),
            hk: rr(1.2, 1.8),
            up: rr(0.22, 0.36),
            life: rr(1.6, 2.4),
            foam: rr(2.4, 3.6),
            drops: Math.floor(rr(1, 4)),
            spread: 1.4,
            jump: 1.1
          });
        // 噴き上がった所から泡が丸く広がる
        for (let j = -2; j <= 2; j++) wake.push({ x: c.x + j * 0.7 * K, y: c.y0, K: K * 1.3, t: 0, a: 1 - Math.abs(j) * 0.2 });
        c.endT = c.t + 0.6;
      }
    }
    return c.popped && c.t >= c.endT;
  }
  // run / rapid: 獲物に飛びかかるように、速さとしぶきの勢いが波打つ
  const rapid = c.type === 'rapid',
    p = rapid
      ? 0.5 + 0.5 * Math.max(0, Math.sin(c.t * c.lunge * 6.283 + c.lph))
      : Math.max(0, Math.sin(c.t * c.lunge * 6.283 + c.lph)) ** 2;
  c.x += c.dir * c.v * (0.55 + 0.9 * p) * dt;
  if (c.wt <= 0) {
    wake.push({ x: c.x - c.dir * 0.3 * K, y: c.y0, K, t: 0, a: fade * (0.6 + 0.4 * p) * (rapid ? 1.15 : 1) });
    c.wt = 0.04;
  }
  if (c.next <= 0) {
    if (rapid)
      // ババババ: 小さく低く、細かく続けざまに。すぐ崩れる
      burst(c, c.x - c.dir * rr(0, 0.4) * K, c.y0 + rr(-0.3, 0.3), {
        w: K * rr(1.4, 2.4) * (0.7 + 0.4 * p) * fade,
        hk: rr(0.6, 1.1),
        up: rr(0.08, 0.14),
        life: rr(0.55, 0.95),
        foam: rr(1.2, 2),
        drops: rnd() < 0.35 ? 1 : 0,
        spread: 0.7,
        jump: 0.7
      });
    else
      burst(c, c.x - c.dir * rr(0, 0.6) * K, c.y0 + rr(-0.4, 0.4), {
        w: K * rr(2.6, 4.6) * (0.6 + 0.6 * p) * fade,
        hk: rr(0.75, 1.35) * (0.7 + 0.6 * p),
        up: rr(0.18, 0.32),
        life: rr(1.4, 2.4),
        foam: rr(2, 3.5),
        drops: Math.floor(rr(1, 4 + 4 * p)),
        spread: 1,
        jump: 0.6 + 0.6 * p
      });
    c.next = rapid ? rr(0.025, 0.05) : rr(0.05, 0.14) * (1.3 - 0.6 * p); // 飛びかかるときほど続けざまに
  }
  return (c.dir > 0 && c.x >= c.end) || (c.dir < 0 && c.x <= c.end);
}

function stepChase(dt, vx0, vx1) {
  nextChase -= dt;
  if (nextChase <= 0) {
    // 近い走りは 1 つまで。すごく遠くの走りは、近い走りの最中にも重ねて起きる
    const near = chases.some(c => !c.far),
      far = near || rnd() < 0.3;
    if (!(far && chases.some(c => c.far))) spawnChase(vx0, vx1, null, far);
    nextChase = near ? rr(4, 9) : rr(7, 20);
  }
  for (let i = chases.length - 1; i >= 0; i--) if (stepOne(chases[i], dt)) chases.splice(i, 1);
  for (let i = wake.length - 1; i >= 0; i--) if ((wake[i].t += dt) > WAKE_T) wake.splice(i, 1);
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.t += dt;
    if (b.t > b.up + b.life + b.foam) bursts.splice(i, 1);
  }
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.t += dt;
    d.vy += 9 * d.k * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    if (d.y > d.floor || d.t > 2) drops.splice(i, 1);
  }
}
let dropsOn = true;

/* 浮島と岩より先に呼ぶ（奥にあるので、浮島と岩が手前に重なる） */
export function drawChase(g, V, particles) {
  dropsOn = particles;
  if (!bursts.length && !drops.length && !wake.length) return;
  const k = V.s;
  g.save();
  // 航跡：跡の点ごとに、短い横の泡の筋を 2 本（時間とともに上下＝左右へ開く。遠くの水面なので縦は小さく）と真ん中の泡
  if (wake.length) {
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const q of wake) {
      const u = q.t / WAKE_T,
        a = q.a * (1 - u) * (1 - u),
        sp = q.K * (0.08 + 0.5 * u), // 開き（景色の px）
        len = q.K * (0.5 + 0.6 * u),
        x = V.X(q.x),
        lw = Math.max(0.5, q.K * 0.09 * k);
      if (a < 0.01) continue;
      g.lineWidth = lw;
      g.strokeStyle = `rgba(150,170,190,${0.24 * a})`;
      g.beginPath();
      for (const dy of [-sp * 0.35, sp * 0.35]) {
        const y = V.Y(q.y + dy);
        g.moveTo(x - (len * k) / 2, y);
        g.lineTo(x + (len * k) / 2, y);
      }
      g.stroke();
      g.strokeStyle = `rgba(170,188,206,${0.15 * a * (1 - u)})`;
      g.lineWidth = lw * 1.8;
      g.beginPath();
      g.moveTo(x - (len * k) / 2, V.Y(q.y));
      g.lineTo(x + (len * k) / 2, V.Y(q.y));
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  }
  for (const b of bursts) {
    const im = IMG['s' + b.n];
    if (!im) continue;
    // 噴き上がり（下から伸びる）→ 崩れて沈む → 水面の泡（平たく残って消える）
    const t = b.t,
      rise = Math.min(1, t / b.up),
      fall = Math.max(0, Math.min(1, (t - b.up) / b.life)),
      gone = Math.max(0, (t - b.up - b.life) / b.foam),
      h = t < b.up ? 1 - Math.pow(1 - rise, 3) : 1 - 0.88 * fall * fall, // 高さの割合
      a = (t < b.up ? rise : 1 - 0.55 * fall) * (1 - gone),
      w = b.w * (1 + 0.25 * fall), // 崩れながら少し広がる
      hh = ((w * im.height) / im.width) * b.hk * Math.max(0.1, h),
      x = V.X(b.x),
      y = V.Y(b.y);
    if (a <= 0.01) continue;
    g.save();
    g.translate(x, y);
    if (b.flip) g.scale(-1, 1);
    g.globalAlpha = a * 0.9;
    g.drawImage(im, (-w * k) / 2, -hh * BASE * k, w * k, hh * k);
    // 水面に映る影（逆さに、薄く、短く）
    g.globalAlpha = a * 0.1;
    g.scale(1, -0.3);
    g.drawImage(im, (-w * k) / 2, -hh * BASE * k, w * k, hh * k);
    g.restore();
  }
  if (drops.length) {
    g.globalCompositeOperation = 'lighter';
    for (const d of drops) {
      g.fillStyle = `rgba(176,194,212,${0.3 * (1 - d.t / 2)})`;
      g.beginPath();
      g.arc(V.X(d.x), V.Y(d.y), Math.max(0.4, d.r * k * Math.sqrt(d.k) * 0.25), 0, 7);
      g.fill();
    }
  }
  g.restore();
}

/* 毎フレーム 1 回。vx0〜vx1 は窓に見えている景色の x の範囲 */
export function stepLife(dt, vx0, vx1) {
  stepBirds(dt, vx0, vx1);
  stepChase(dt, vx0, vx1);
  stepSplash(dt, vx1, !dropsOn);
}

/* 確かめ用（ブラウザの開発ツールから。描画には使わない）: 次の群れと水しぶきをすぐ出す */
export const _debug = {
  state: () => ({
    flocks: flocks.length,
    birds: flocks.reduce((n, f) => n + f.birds.length, 0),
    chases: chases.map(c => ({ type: c.type, far: c.far, t: c.t, x: Math.round(c.x), end: Math.round(c.end), y0: c.y0 })),
    bursts: bursts.length
  }),
  now: () => ((nextFlock = 0), (nextChase = 0)),
  near: (kind, far) => _debugSplash.now(kind, far), // 手前右の大しぶき（planetx_splash.js。kind: 'burst' か 'turn'。省くとどちらか）
  nearState: () => _debugSplash.state(),
  nearPause: b => _debugSplash.pause(b),
  // 走り方を選んですぐ出す（type: 'run' | 'rapid' | 'pop'、far: すごく遠く）。vx0〜vx1 は景色の x の範囲
  chase: (type, far = false, vx0 = 0, vx1 = SW) => spawnChase(vx0, vx1, type, far),
  // 奥行き z（0 遠い〜1 近い）を決めて群れを出す（確かめ用）
  flock: z => spawnFlock(0, SW, z),
  // 群れを景色の x へ動かす（すぐ見るため）
  place: x => flocks.forEach((f, i) => (f.x = x + i * 160))
};
