/* PLANET X の手前の大しぶき（飾り）：手前右の深そうな水面から、ときどき何かが大きく水を跳ね上げる
   （2026-12-15 作者「画面のすごく手前右側の深そうなところでも立って大丈夫。その時は画面の 4 分の 1 ぐらい、
   水しぶきが外側から飛んでくるような表現でもいい。演算計算をして自然な風合いになるように」）。

   絵は使わず、すべて計算で描く。景色を「カメラ」から見た水面として扱う:
     焦点距離 F（景色の px）、カメラの高さ HC（m）、地平線 YH（景色の px）。水面の点（x, 奥行き D）は
     画面の y = YH + F·HC / D、高さ H（m）の点は y = YH + F·(HC − H) / D、横は x = VX + F·X / D。
     planetx.js の水の奥行き（zOf：y = HY − 6 + 100 / z）と同じ地平線にそろえてある。
   起きる場所は手前右の深い水（景色の y 900〜950、x は窓の右の端のあたり）。中心が窓の外に出ることもあり、
   そのときは外から飛んでくるように見える。

   流れ（時間は秒、長さは m、重力 9.8 m/s²）:
     0〜0.3 秒  水面が盛り上がり、白い泡が広がる（下から何かが来る）
     0.3 秒     王冠（水の膜）が斜め上へ一気に開く。膜のかけらは 0.1〜0.4 秒でちぎれて 2〜3 個の水の塊に分かれる
     0.4〜0.9 秒 真ん中から水柱が立ち上がり、上の端からちぎれる
     その後     塊は放物線（重力と空気の抵抗）で落ち、水面に当たった所に小さな波紋ができる。
               しぶきの霧はすぐ速さを失って風に流され、広がりながら消える。大きな波紋が 3 重に広がる
   塊の向きは、窓の内側（左）と手前に寄せる。手前（D が小さい）へ来た塊ほど大きく、ぼけて薄くなる。
   描く順: 浮島と手前の岩のあと。粒ごとに、自分より手前の岩に重なる所は描かない（岩の塊ごとの根元の奥行きと比べる）

   12-18 作者「パンと一度だけの水しぶきなので、もう少し水の量を増やす。また、画面外からこちらに向かって急ターンを
   していったのではないかというような水しぶきのパターンも入れる」:
     大しぶきの水の量を増やした（王冠の膜 130 → 210、水柱の粒 1 秒 80 → 130、塊の割合 3 割 → 4 割）。
     急ターン（spawnTurn・stepTurn）: 水の中の見えない何かが、窓の右の外から左手前へ速く（8〜11 m/s）泳いで来て、
     こちら側へ鋭く半回り（1 秒に 6〜8.5 rad）して、右奥の外へ戻っていく。見えるのは、まっすぐ泳ぐあいだの舳先の小さなしぶき、
     回るあいだ外側（こちら側）へ扇のように投げ出される水の幕、通った跡に残る泡の筋と、回った所の波紋だけ。
     大しぶきと急ターンは、だいたい半々で起きる。

   12-18 作者「水しぶきを上げる謎の生物も奥の方にもいるようだ」: 4 割ほどは奥の水（景色の y 762〜790、奥行き 42〜95 m、
     x は浮島 a と e のあいだ）で起きる（far）。同じ計算のまま遠いので小さく、
     もやで薄く（奥行き 15 m から薄れ、95 m で 6 割の濃さ。haze）。

   12-18 作者「画面右側手前の水しぶきは奥のような激しい水しぶきにしてほしい」: 手前（far でない）では、粒に加えて
     奥の走るしぶきと同じ水柱の絵（planetx_life.js が読み込んで setPlume で渡す）を大きく立てる（plumes）。
     大しぶきは王冠と同時に幅 3〜4 m の水柱 1 本と、まわりに小さめの 2〜3 本。急ターンは回るあいだ外側に次々と
     （0.05 秒ごと、幅 1.2〜2.2 m）、まっすぐ泳ぐあいだは小さく。絵は一度別の板に描き、手前の岩に隠れる所（4px ごと）を消してから重ねる。 */
import { off } from './kit.js';

const F = 1086, // 焦点距離（景色の px。横の見える角度 約 60°）
  HC = 2, // カメラの高さ（m）
  YH = 739, // 地平線（景色の px。planetx.js の HY − 6）
  VX = 627, // 消える点の x（景色の真ん中）
  G = 9.8;

/* 手前の岩の奥行きの表（景色の 4px ごと。岩でない所は 0）。岩の塊ごとに、その列の根元（いちばん下の端）の奥行きを入れる。
   粒・霧・波紋は浮島と岩のあとに描き、自分より手前の岩に重なる所だけ描かない（岩に隠れる） */
let RD = null;
export function setRocks(im, top) {
  if (RD || !im) return;
  const c = off(im.width, im.height),
    g = c.getContext('2d');
  g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, im.width, im.height).data,
    w = Math.ceil(im.width / 4),
    h = Math.ceil(im.height / 4),
    m = new Float32Array(w * h);
  for (let xx = 0; xx < w; xx++) {
    let root = -1;
    for (let yy = h - 1; yy >= 0; yy--) {
      const a = d[(Math.min(im.height - 1, yy * 4) * im.width + Math.min(im.width - 1, xx * 4)) * 4 + 3];
      if (a > 60) {
        if (root < 0) root = top + yy * 4 + 3; // 下から見て岩の始まり＝根元
        m[yy * w + xx] = (F * HC) / Math.max(1, root - YH);
      } else root = -1;
    }
  }
  RD = { m, w, h, top };
}
/* 景色の (x, y) に、奥行き D より手前の岩があるか */
function hidden(x, y, D) {
  if (!RD) return false;
  const xx = Math.floor(x / 4),
    yy = Math.floor((y - RD.top) / 4);
  if (xx < 0 || yy < 0 || xx >= RD.w || yy >= RD.h) return false;
  const r = RD.m[yy * RD.w + xx];
  return r > 0 && r < D;
}

const sx = (X, D) => VX + (F * X) / D,
  sy = (H, D) => YH + (F * (HC - H)) / D;

let seed = ((Date.now() * 7) % 2147483646) + 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  rr = (a, b) => a + (b - a) * rnd(),
  gauss = () => (rnd() + rnd() + rnd() - 1.5) * 0.8;

/* やわらかい丸（霧と大きな塊に使う。1 回だけ作る） */
let BLOB = null;
function blob() {
  if (BLOB || typeof document === 'undefined') return BLOB;
  const c = off(64, 64),
    g = c.getContext('2d'),
    gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return (BLOB = c);
}

let ev = null, // 今の大しぶき（kind 'turn' は急ターン）
  force = null, // 確かめ用：次に起こす種類
  forceFar = null, // 確かめ用：次を奥で起こすか
  patch = null, // 水面の泡（盛り上がりから広がって薄れる。3 秒）
  nextT = rr(25, 45); // 最初は少し待つ
const parts = [], // 水の塊 { X, H, D, vx, vh, vd, r, t, brk, sheet }
  mist = [], // 霧 { X, H, D, vx, vh, vd, R, t, T, a }
  rings = [], // 波紋 { X, D, R, v, t, T, a, w }
  foams = [], // 急ターンの跡の泡 { X, D, R, g, t, T, a }
  plumes = []; // 水柱の絵（手前だけ） { X, D, W, hk, up, life, foam, n, flip, t }

/* 水柱の絵（奥の走るしぶきと同じ。夜の色を掛けたもの） */
const PIM = {},
  PBASE = 0.88; // 絵の、水面に当たる高さ（絵の上から）
export const setPlume = (n, im) => (PIM[n] = im);
function addPlume(X, D, W, hk, up, life, delay = 0, foam = rr(1.2, 2)) {
  const ns = Object.keys(PIM);
  if (!ns.length || D < 2) return;
  plumes.push({ X, D, W, hk, up, life, foam, n: ns[Math.floor(rnd() * ns.length)], flip: rnd() < 0.5, t: -delay });
}

function addPart(X, H, D, vx, vh, vd, r, sheet) {
  parts.push({ X, H, D, vx, vh, vd, r, t: 0, sheet, brk: sheet ? rr(0.1, 0.4) : 0, b: rnd() });
}
/* 水の粒の大きさ（m）：7 割は細かいしぶき、3 割は塊 */
const dropR = () => (rnd() < 0.6 ? rr(0.005, 0.014) : rr(0.014, 0.034));

/* 奥の水のどこか（浮島 a と e のあいだの、開けた水の上） */
const farSpot = () => [rr(762, 790), rr(500, 880)];
/* もやで薄める（奥行き D m） */
const haze = D => (D <= 15 ? 1 : Math.max(0.6, 1 - (D - 15) / 200));

function spawn(vx1, lite, far) {
  const [yf, xf] = far ? farSpot() : [0, 0],
    yb = far ? yf : rr(915, 975), // 手前右の深い水（右下の岩より奥）
    D = (F * HC) / (yb - YH),
    xs = far ? xf : Math.min(vx1, 1254) - rr(110, 260), // 窓の右の端の少し内側（12-18 水柱の絵が見えるように。前は外に出ることもあった）
    X = ((xs - VX) * D) / F;
  ev = { X, D, t: 0, pow: rr(0.85, 1.15), lite, far, jet: 0, crown: false };
  patch = { X, D, t: 0 };
}

/* 急ターン。回り始める所を窓の右の端の少し内側に決め、そこから逆にたどって入ってくる所（窓の右の外）を決める */
function spawnTurn(vx1, lite, far) {
  const [yf, xf] = far ? farSpot() : [0, 0],
    yb = far ? yf : rr(925, 965),
    D = (F * HC) / (yb - YH),
    xs = far ? xf : Math.min(vx1, 1254) - rr(60, 200),
    X = ((xs - VX) * D) / F,
    v = rr(8, 11),
    w = rr(6, 8.5),
    th = Math.PI * rr(1.1, 1.22), // 泳ぐ向き（X–奥行きの面で。cos < 0 左、sin < 0 手前）
    tin = 0.55; // 回り始めるまでの秒
  ev = {
    kind: 'turn',
    t: 0,
    X: X - Math.cos(th) * v * tin,
    D: D - Math.sin(th) * v * tin,
    th,
    v,
    w,
    tin,
    tturn: Math.PI / w,
    lite,
    far,
    emit: 0,
    pl: 0,
    trail: 0,
    pow: rr(0.85, 1.15),
    ring: false
  };
}
function stepTurn(e, dt) {
  e.t += dt;
  const turning = e.t >= e.tin && e.t < e.tin + e.tturn;
  if (turning) e.th += e.w * dt; // 手前へ回り込む（左 → 手前 → 右 → 右奥）
  const cx = Math.cos(e.th),
    cd = Math.sin(e.th);
  e.X += cx * e.v * dt;
  e.D += cd * e.v * dt;
  // 通った跡の泡
  e.trail -= dt;
  if (e.trail <= 0 && e.D > 2) {
    foams.push({ X: e.X, D: e.D, R: turning ? 0.35 : 0.22, g: rr(0.4, 0.7), t: 0, T: rr(2.5, 4), a: turning ? 0.42 : 0.26 });
    e.trail = 0.05;
  }
  // 外側（回る中心の反対）。th が増える向きに回るので、中心は th + π/2 の向き
  const ox = Math.cos(e.th - Math.PI / 2),
    od = Math.sin(e.th - Math.PI / 2),
    lite = e.lite ? 0.45 : 1;
  e.emit += (turning ? 950 : 110) * lite * e.pow * dt;
  for (; e.emit >= 1; e.emit--) {
    if (turning) {
      // 水の幕：外側と上へ投げ出す。泳ぐ勢いの一部も乗る
      const sp = rr(3, 8.5) * e.pow,
        up = rr(2.5, 7.5) * e.pow,
        tg = rr(0.2, 0.7) * e.v,
        o = rr(0, 0.4);
      addPart(
        e.X + ox * o,
        0.05,
        e.D + od * o,
        ox * sp + cx * tg + gauss() * 0.8,
        up,
        od * sp + cd * tg + gauss() * 0.8,
        rnd() < 0.3 ? rr(0.03, 0.06) : dropR(),
        rnd() < 0.25
      );
    } else {
      // まっすぐ泳ぐあいだ：前の両脇へ小さく跳ねる
      const sd = rnd() < 0.5 ? 1 : -1,
        sx2 = Math.cos(e.th + (sd * Math.PI) / 2),
        sd2 = Math.sin(e.th + (sd * Math.PI) / 2),
        sp = rr(1.5, 3.5);
      addPart(e.X, 0.05, e.D, sx2 * sp + cx * e.v * 0.5, rr(1, 3), sd2 * sp + cd * e.v * 0.5, dropR(), false);
    }
  }
  // 手前では水柱の絵も：回るあいだ外側に次々と大きく、まっすぐ泳ぐあいだは舳先に小さく
  if (!e.far && (e.pl -= dt) <= 0) {
    if (turning) {
      const o = rr(0.3, 0.9);
      addPlume(e.X + ox * o, e.D + od * o, rr(1.2, 2.2) * e.pow, rr(0.8, 1.25), rr(0.2, 0.3), rr(1.4, 2.2));
      e.pl = e.lite ? 0.1 : 0.05;
    } else {
      addPlume(e.X + cx * 0.3, e.D + cd * 0.3, rr(0.5, 0.9), rr(0.5, 0.8), 0.18, rr(0.5, 0.8));
      e.pl = 0.14;
    }
  }
  if (turning && rnd() < dt * 40 * lite)
    mist.push({
      X: e.X + ox * 0.5,
      H: rr(0.2, 1),
      D: e.D + od * 0.5,
      vx: ox * rr(1, 3),
      vh: rr(1, 3),
      vd: od * rr(1, 3),
      R: rr(0.4, 0.8),
      t: 0,
      T: rr(2.5, 4),
      a: rr(0.07, 0.13)
    });
  if (!e.ring && e.t > e.tin + e.tturn * 0.5) {
    e.ring = true;
    for (let i = 0; i < 2; i++) rings.push({ X: e.X, D: e.D, R: 0.6, v: [2.2, 1.5][i], t: -i * 0.3, T: 4, a: 0.25 - i * 0.07, w: 1.2 });
  }
  if (e.t > e.tin + e.tturn + 0.9) ev = null; // 右奥の外へ出た
}

/* 王冠：水の膜のかけらを斜め上へ。向きは左（窓の内側）と手前に寄せる */
function crown(e) {
  const n = e.lite ? 90 : 210; // 12-16「飛沫を減らす」で 130 にしたが、12-18「もう少し水の量を増やす」で 210 に
  for (let i = 0; i < n; i++) {
    // 方位：0 = 右、π = 左。左と手前（sin < 0 → 手前）に多く
    let a = Math.PI + gauss() * 1.6;
    if (rnd() < 0.25) a = rnd() * Math.PI * 2;
    const el = rr(0.7, 1.3), // 仰角（rad。約 40〜75°。低いものほど横へ遠く飛ぶ）
      sp = rr(6, 11.5) * e.pow,
      hz = Math.cos(el) * sp,
      r0 = rr(0.25, 0.55);
    addPart(
      e.X + Math.cos(a) * r0,
      0.05,
      e.D + Math.sin(a) * r0 * 0.6,
      Math.cos(a) * hz * rr(0.8, 1.4),
      Math.sin(el) * sp,
      Math.sin(a) * hz * 1.1 - rr(0, 1.6), // 手前へ寄せる
      rr(0.03, 0.07),
      true
    );
  }
  for (let i = 0; i < (e.lite ? 20 : 42); i++)
    mist.push({
      X: e.X + gauss() * 0.6,
      H: rr(0.1, 0.8),
      D: e.D + gauss() * 0.4,
      vx: gauss() * 2 - 1,
      vh: rr(1, 4) * e.pow,
      vd: gauss() * 1.5 - 0.6,
      R: rr(0.4, 0.8),
      t: 0,
      T: rr(2.5, 4.5),
      a: rr(0.07, 0.14)
    });
  for (let i = 0; i < 3; i++)
    rings.push({ X: e.X, D: e.D, R: 0.4, v: [2.6, 1.9, 1.3][i], t: -i * 0.35, T: 4.5, a: 0.3 - i * 0.07, w: 1.2 });
  if (!e.far) {
    // 手前では水柱の絵：真ん中に大きく 1 本、まわりに小さめを少し遅れて
    addPlume(e.X, e.D, rr(3, 4) * e.pow, rr(1.1, 1.4), rr(0.35, 0.5), rr(2.4, 3.2), 0, rr(2.5, 3.5)); // 奥の大きなしぶきと同じくらい残す
    for (let i = 0, n = e.lite ? 1 : 2 + Math.floor(rnd() * 2); i < n; i++)
      addPlume(
        e.X + (rnd() < 0.5 ? -1 : 1) * rr(0.8, 2),
        e.D + rr(-0.6, 0.8),
        rr(1.4, 2.4) * e.pow,
        rr(0.8, 1.2),
        rr(0.3, 0.45),
        rr(1.6, 2.4),
        rr(0.05, 0.3)
      );
  }
}

function step(dt, vx1, lite) {
  if (!ev) {
    nextT -= dt;
    if (nextT <= 0) {
      const far = forceFar !== null ? forceFar : rnd() < 0.4;
      if ((force || (rnd() < 0.5 ? 'burst' : 'turn')) === 'turn') spawnTurn(vx1, lite, far);
      else spawn(vx1, lite, far);
      force = null;
      forceFar = null;
      nextT = rr(45, 110);
    }
  }
  if (ev && ev.kind === 'turn') stepTurn(ev, dt);
  else if (ev) {
    const e = ev;
    e.t += dt;
    if (e.t >= 0.3 && !e.crown) {
      e.crown = true;
      crown(e);
    }
    // 水柱：0.4〜0.9 秒、真ん中から上へ（上の端からちぎれていく）
    if (e.t >= 0.4 && e.t < 0.9) {
      e.jet += dt * (e.lite ? 55 : 130);
      for (; e.jet >= 1; e.jet--) {
        const k = 1 - (e.t - 0.4) / 0.5; // 早いほど速い
        addPart(
          e.X + gauss() * 0.15,
          0.1,
          e.D + gauss() * 0.1,
          gauss() * 0.6 - 0.4,
          rr(8, 12) * e.pow * (0.6 + 0.4 * k),
          gauss() * 0.5 - 0.3,
          dropR(),
          false
        );
      }
    }
    if (e.t > 0.9) ev = null;
  }

  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.t += dt;
    // 空気の抵抗（速さの 2 乗。小さい塊ほど効く）と重力
    const v = Math.hypot(p.vx, p.vh, p.vd),
      c = (0.0015 / p.r) * v; // 細かい粒ほどすぐ遅くなる
    p.vx -= p.vx * c * dt + 0.25 * dt; // 風（左へ少し）
    p.vh -= (G + p.vh * c) * dt;
    p.vd -= p.vd * c * dt;
    p.X += p.vx * dt;
    p.H += p.vh * dt;
    p.D += p.vd * dt;
    // 膜のかけらは、しばらくするとちぎれて塊に分かれる
    if (p.sheet && p.t >= p.brk) {
      p.sheet = false;
      const n = 1 + Math.floor(rnd() * 2);
      for (let j = 0; j < n; j++)
        addPart(
          p.X,
          p.H,
          p.D,
          p.vx + gauss() * 0.9,
          p.vh + gauss() * 0.9,
          p.vd + gauss() * 0.9,
          rnd() < 0.6 ? rr(0.006, 0.018) : p.r * rr(0.4, 0.7),
          false
        );
      p.r *= 0.7;
      if (rnd() < 0.3)
        mist.push({
          X: p.X,
          H: p.H,
          D: p.D,
          vx: p.vx * 0.5,
          vh: p.vh * 0.5,
          vd: p.vd * 0.5,
          R: rr(0.15, 0.35),
          t: 0,
          T: rr(1.5, 3),
          a: rr(0.05, 0.1)
        });
    }
    if (p.H <= 0) {
      // 水面に落ちた：大きめの塊は小さな波紋を残す
      if (p.r > 0.02 && rings.length < 90 && p.D > 2)
        rings.push({ X: p.X, D: p.D, R: 0.05, v: rr(0.5, 0.9), t: 0, T: rr(0.8, 1.4), a: 0.35, w: 0.8 });
      parts.splice(i, 1);
    } else if (p.D < 1.2 || p.t > 6) parts.splice(i, 1);
  }
  for (let i = mist.length - 1; i >= 0; i--) {
    const m = mist[i];
    m.t += dt;
    const k = Math.exp(-dt * 1.6); // 霧はすぐ速さを失う
    m.vx = m.vx * k + (1 - k) * -0.7; // 風に流される
    m.vh = m.vh * k - 0.3 * dt;
    m.vd *= k;
    m.X += m.vx * dt;
    m.H = Math.max(0.05, m.H + m.vh * dt);
    m.D = Math.max(1.5, m.D + m.vd * dt);
    m.R += dt * 0.45; // 広がる
    if (m.t > m.T) mist.splice(i, 1);
  }
  if (patch && (patch.t += dt) > 3) patch = null;
  for (let i = foams.length - 1; i >= 0; i--) {
    const f = foams[i];
    f.t += dt;
    f.R += f.g * dt; // 広がりながら薄れる
    if (f.t > f.T) foams.splice(i, 1);
  }
  for (let i = plumes.length - 1; i >= 0; i--) {
    const p = plumes[i];
    if ((p.t += dt) > p.up + p.life + p.foam) plumes.splice(i, 1);
  }
  for (let i = rings.length - 1; i >= 0; i--) {
    const q = rings[i];
    q.t += dt;
    if (q.t > 0) q.R += q.v * dt;
    if (q.t > q.T) rings.splice(i, 1);
  }
}

/* 毎フレーム 1 回（planetx_life の stepLife から呼ぶ）。lite: 粒を減らす（設定で粒を少なくしているとき） */
let paused = false; // 確かめ用（撮るあいだ止める）
export function stepSplash(dt, vx1, lite) {
  if (!paused) step(dt, vx1, lite);
}

export const splashActive = () => !!(ev || patch || parts.length || mist.length || rings.length || foams.length || plumes.length);

/* 浮島と手前の岩のあとに 1 回呼ぶ（しぶきは浮島より手前。岩とは粒ごとに前後を比べる） */
export function drawSplash(g, V) {
  if (!splashActive()) return;
  const k = V.s,
    X = (x, d) => V.X(sx(x, d)),
    Y = (h, d) => V.Y(sy(h, d)),
    hid = (x, h, d) => hidden(sx(x, d), sy(h, d), d);
  g.save();
  {
    // 盛り上がりと泡（0.3 秒で白く盛り上がり、そのあと広がりながら薄れる）
    if (patch) {
      const t = patch.t;
      foam(
        g,
        V,
        patch.X,
        patch.D,
        0.3 + 1.1 * Math.sqrt(t),
        (t < 0.3 ? (t / 0.3) * 0.5 : 0.5 * Math.pow(1 - (t - 0.3) / 2.7, 1.5)) * haze(patch.D)
      );
    }
    // 急ターンの跡の泡（岩に隠れる所は描かない）
    for (const f of foams) {
      if (hid(f.X, 0, f.D)) continue;
      const u = f.t / f.T;
      foam(g, V, f.X, f.D, f.R, f.a * Math.min(1, f.t * 8) * Math.pow(1 - u, 1.5) * haze(f.D));
    }
    // 波紋：水面の円を景色に写す（奥行きで潰れた楕円になる）
    g.globalCompositeOperation = 'lighter';
    for (const q of rings) {
      if (q.t <= 0) continue;
      const u = q.t / q.T,
        a = q.a * (1 - u) * (1 - u) * Math.min(1, q.t * 6) * haze(q.D);
      if (a < 0.01) continue;
      g.strokeStyle = `rgba(178,196,214,${a})`;
      g.lineWidth = Math.max(0.5, (q.w * F * 0.02 * k) / q.D);
      g.beginPath();
      let pen = false;
      for (let j = 0; j <= 28; j++) {
        const t = (j / 28) * Math.PI * 2,
          d = Math.max(1.3, q.D + Math.sin(t) * q.R),
          x = X(q.X + Math.cos(t) * q.R, d),
          y = Y(0, d);
        // 岩に隠れる所は線を切る
        if (hid(q.X + Math.cos(t) * q.R, 0, d)) pen = false;
        else {
          if (pen) g.lineTo(x, y);
          else g.moveTo(x, y);
          pen = true;
        }
      }
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  }
  if (plumes.length) drawPlumes(g, V);
  // 霧（やわらかい丸。広がりながら薄れる）
  const B = blob();
  if (B)
    for (const m of mist) {
      if (hid(m.X, m.H, m.D) || hid(m.X, Math.max(0, m.H - m.R * 0.6), m.D)) continue; // 真ん中と下のふち
      const u = m.t / m.T,
        a = m.a * Math.sin(Math.PI * Math.min(1, u * 1.2 + 0.05)) * (1 - u) * haze(m.D),
        R = (F * m.R * k) / m.D;
      if (a < 0.005) continue;
      g.globalAlpha = a;
      g.drawImage(B, X(m.X, m.D) - R, Y(m.H, m.D) - R, R * 2, R * 2);
    }
  g.globalAlpha = 1;
  // 水の粒：動いた向きに短く伸ばして描く（0.012〜0.015 秒ぶんの流れ。こま数によらない）。高い所ほど月の光を受けて明るい。
  //   粒は数百〜千ほどになるので、太さ・濃さ・明るさを数段にまとめ、同じ段の線を 1 本の道でまとめて描く（速さのため）
  const bins = new Map(),
    seg = (comp, lw, c, a, x0, y0, x1, y1) => {
      const qa = Math.round(a * 20) / 20;
      if (qa <= 0) return;
      const qw = Math.round(lw * 2) / 2 || 0.5,
        key = comp + qw + '|' + c + '|' + qa;
      let o = bins.get(key);
      if (!o) bins.set(key, (o = { comp, lw: qw, col: `rgba(${c - 10},${c + 4},${c + 18},${qa})`, s: [] }));
      o.s.push(x0, y0, x1, y1);
    };
  const glints = [];
  for (const p of parts) {
    if (hid(p.X, p.H, p.D)) continue;
    const x1 = X(p.X, p.D),
      y1 = Y(p.H, p.D);
    if (x1 < -40 || x1 > V.w + 40 || y1 < -40 || y1 > V.h + 40) continue;
    if (p.sheet && B) {
      // ちぎれる前の水の膜：薄く透けた、やわらかい広がり
      const R = (F * p.r * 3.2 * k) / p.D;
      g.globalAlpha = 0.22 * Math.min(1, p.t * 12) * haze(p.D);
      g.drawImage(B, x1 - R, y1 - R, R * 2, R * 2);
      continue;
    }
    const fine = p.r < 0.02,
      bt = fine ? 0.015 : 0.012, // 短めに（長いと雨の筋に見える）
      d0 = p.D - p.vd * bt,
      x0 = X(p.X - p.vx * bt, d0),
      y0 = Y(p.H - p.vh * bt, d0),
      w = Math.max(0.6, (F * p.r * 2 * k) / p.D),
      tailHid = hid(p.X - p.vx * bt, p.H - p.vh * bt, d0), // 筋の後ろの端も岩に隠れるか
      near = Math.max(0, Math.min(1, (6 - p.D) / 4)), // 手前に来るほどぼけて薄い
      fade = Math.min(1, p.t * 12) * Math.min(1, (6 - p.t) / 1.5),
      lit = Math.min(1, p.H / 3),
      a = (fine ? 0.3 + 0.4 * p.b : 0.35 + 0.25 * p.b) * fade * (1 - 0.55 * near) * haze(p.D),
      c = 168 + 25 * Math.round(lit * 2);
    if (tailHid) continue;
    if (near > 0.25 && B) {
      // カメラのすぐ前まで来た粒は、ピントが合わずに丸くぼける
      const R = w * (1.2 + near * 2.5);
      g.globalAlpha = a * 0.55;
      g.drawImage(B, (x0 + x1) / 2 - R, (y0 + y1) / 2 - R, R * 2, R * 2);
      continue;
    }
    const comp = fine ? 'lighter' : 'source-over'; // 細かい粒は月の光できらめく
    // 芯（細く明るい）と、まわりの淡いにじみ（輪郭を硬くしない）
    if (w > 1.4) seg(comp, w * 1.8, c, a * 0.2, x0, y0, x1, y1);
    seg(comp, Math.max(0.6, w * 0.6), c, a, x0, y0, x1, y1);
    if (w > 2.2 && near < 0.6) glints.push(x1 - w * 0.15, y1 - w * 0.15, w * 0.22, a * 0.5);
  }
  g.globalAlpha = 1;
  g.lineCap = 'round';
  for (const o of bins.values()) {
    g.globalCompositeOperation = o.comp;
    g.strokeStyle = o.col;
    g.lineWidth = o.lw;
    g.beginPath();
    const S = o.s;
    for (let i = 0; i < S.length; i += 4) {
      g.moveTo(S[i], S[i + 1]);
      g.lineTo(S[i + 2], S[i + 3]);
    }
    g.stroke();
  }
  // 大きな塊のふち：月の光の小さな照り
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < glints.length; i += 4) {
    g.fillStyle = `rgba(235,244,252,${glints[i + 3]})`;
    g.beginPath();
    g.arc(glints[i], glints[i + 1], glints[i + 2], 0, 7);
    g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  g.restore();
}

/* 水柱の絵（奥の走るしぶきと同じ動き：下から噴き上がる → 崩れて沈む → 泡が平たく残って消える）。
   一度別の板に描き、自分より手前の岩に重なる所（岩の奥行きの表の 4px ごと）を消してから重ねる */
let PB = null;
function drawPlumes(g, V) {
  const cw = g.canvas.width,
    ch = g.canvas.height;
  if (!PB) PB = off(cw, ch);
  if (PB.width !== cw || PB.height !== ch) ((PB.width = cw), (PB.height = ch));
  const pg = PB.getContext('2d'),
    k = V.s;
  pg.setTransform(1, 0, 0, 1, 0, 0);
  pg.clearRect(0, 0, cw, ch);
  pg.setTransform(g.getTransform());
  let any = false;
  for (const p of plumes) {
    const im = PIM[p.n],
      t = p.t;
    if (!im || t <= 0) continue;
    const rise = Math.min(1, t / p.up),
      fall = Math.max(0, Math.min(1, (t - p.up) / p.life)),
      gone = Math.max(0, (t - p.up - p.life) / p.foam),
      h = t < p.up ? 1 - Math.pow(1 - rise, 3) : 1 - 0.88 * fall * fall,
      a = (t < p.up ? rise : 1 - 0.55 * fall) * (1 - gone),
      ws = (F * p.W * (1 + 0.25 * fall)) / p.D, // 幅（景色の px）
      hs = ((ws * im.height) / im.width) * p.hk * Math.max(0.1, h),
      bx = sx(p.X, p.D),
      by = sy(0, p.D);
    if (a <= 0.01) continue;
    any = true;
    pg.save();
    pg.translate(V.X(bx), V.Y(by));
    if (p.flip) pg.scale(-1, 1);
    pg.globalAlpha = a * 0.92;
    pg.drawImage(im, (-ws * k) / 2, -hs * PBASE * k, ws * k, hs * k);
    pg.globalAlpha = a * 0.1; // 水面に映る影（逆さに、薄く、短く）
    pg.scale(1, -0.3);
    pg.drawImage(im, (-ws * k) / 2, -hs * PBASE * k, ws * k, hs * k);
    pg.restore();
    // 手前の岩に隠れる所を消す（行ごとに続いたマスをまとめて 1 つの四角に）
    if (!RD) continue;
    const x0 = Math.max(0, Math.floor((bx - ws * 0.65) / 4)),
      x1 = Math.min(RD.w - 1, Math.ceil((bx + ws * 0.65) / 4)),
      y0 = Math.max(0, Math.floor((by - hs * PBASE - RD.top) / 4)),
      y1 = Math.min(RD.h - 1, Math.ceil((by + hs * 0.35 - RD.top) / 4));
    pg.globalCompositeOperation = 'destination-out';
    pg.beginPath();
    for (let yy = y0; yy <= y1; yy++) {
      let run = -1;
      for (let xx = x0; xx <= x1 + 1; xx++) {
        const r = xx <= x1 ? RD.m[yy * RD.w + xx] : 0,
          hid = r > 0 && r < p.D;
        if (hid && run < 0) run = xx;
        else if (!hid && run >= 0) {
          pg.rect(V.X(run * 4), V.Y(RD.top + yy * 4), (xx - run) * 4 * k, 4 * k + 0.5);
          run = -1;
        }
      }
    }
    pg.fill();
    pg.globalCompositeOperation = 'source-over';
  }
  if (!any) return;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.drawImage(PB, 0, 0);
  g.restore();
}

function foam(g, V, X0, D0, R, a) {
  const x = V.X(sx(X0, D0)),
    y = V.Y(sy(0, D0)),
    rx = (F * R * V.s) / D0,
    ry = rx * ((F * HC) / D0 / F) * 0.9; // 水面を斜めに見た潰れ
  const gr = g.createRadialGradient(x, y, 0, x, y, rx);
  gr.addColorStop(0, `rgba(210,224,236,${a})`);
  gr.addColorStop(1, 'rgba(210,224,236,0)');
  g.fillStyle = gr;
  g.save();
  g.translate(x, y);
  g.scale(1, Math.max(0.12, ry / rx));
  g.translate(-x, -y);
  g.fillRect(x - rx, y - rx, rx * 2, rx * 2);
  g.restore();
}

/* 確かめ用 */
export const _debugSplash = {
  now: (kind, far) => ((nextT = 0), (force = kind || null), (forceFar = far === undefined ? null : !!far)), // kind: 'burst' | 'turn'、far: 奥で
  pause: b => (paused = !!b),
  state: () => ({
    age: patch ? patch.t : -1,
    ev: ev && { t: ev.t, X: ev.X, D: ev.D },
    parts: parts.length,
    mist: mist.length,
    rings: rings.length,
    plumes: plumes.map(p => ({ t: +p.t.toFixed(2), X: +p.X.toFixed(1), D: +p.D.toFixed(1), W: +p.W.toFixed(1) })),
    pim: Object.keys(PIM),
    next: nextT
  })
};
