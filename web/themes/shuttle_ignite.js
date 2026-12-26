/* SHUTTLE 07 の「主エンジン点火試験」（FRF＝飛行前の地上燃焼試験）の計算。DOM は使わない（描くのは shuttle.js、確かめは tests/shuttle_ignite.test.mjs）。
   2026-12-07 作者「メインエンジン点火試験。水素が噴き出す → エンジン両脇から点火用の細かい火花 → 着火。試験なので飛び立たない」。
   調べた段取り（NASA の秒読みの説明・STS-1 の FRF の記録・SLS の水素燃焼用点火器の記事）:
     T-10 秒   主エンジンの水素を燃やす装置（ROFI＝外へ放射状に火花を飛ばす点火器。3 基のエンジンに 6 個）が火花を出し始める。
               それまでエンジンの中を冷やすために流した水素が、冷たい白い霧になってノズルから垂れ落ちる（-9.5 秒で冷やし終わり）。
     T-6.6 秒  主エンジンの点火。3 番 → 2 番 → 1 番の順に 0.12 秒ずつずらす。燃料（水素）を先に流すので、最初は水素がはぜる橙の炎、
               数秒で全開（100%）。水素と酸素の炎はほとんど透明で、炎の橙は水素に混じるナトリウムの色。
     燃焼 20 秒  STS-1 の FRF（1981-02-20）は 20 秒で 3 基とも止めた。飛び立たない（固体ロケットに火を付けない）。
     蒸気      排気は水（水蒸気）で、音を抑える放水を沸かして、発射台の下の溝から白い蒸気の雲が湧き上がる。
   2026-12-07 作者「水素の噴射が横に飛びすぎ。火花はエンジンの真下あたり。点火したらエンジンの向きを少し動かして動作確認しているように」で調べ直した:
     水素:  水素そのものは無色。冷たいので空気中の水分が凝って白い霧になり、重いのでノズルから真下へ垂れ落ちる（横へは広がらない）。
     火花:  点火器は尾部の柱の中にあり、ノズルと排気の穴の入口の間（エンジンの真下）を、光る火の粉で満たす（KSC の説明・NASA/Aerospace の論文）。
     向き:  T-3 分 25 秒に首振りの点検をして、T-2 分 15 秒に「始動の位置」（3 基が互いに外向き）へ傾けて点火を待つ。
            点火して主段に入ったら、離昇の位置（真ん中）へ寄せる。そのあとの左右の首振りの点検は、試験らしく見せるための演出（作者の指示）。
   座標はすべて写真（1042×936）の px。写真の 1 m はおよそ 13 px（ノズルの出口の直径 2.4 m が約 32 px）。 */

/* ---------- 段取り（T＝秒読み。0 は打ち上げなら離昇の時刻） ---------- */
export const SEQ = {
  BEGIN: -14, // 見せ始め（水素の霧が垂れ始める）
  ROFI: -10, // 火花の点火器
  START: -6.6, // 主エンジン 3 番の点火
  STAGGER: 0.12, // 3 → 2 → 1 番のずれ
  BURN: 20, // 燃焼の長さ（STS-1 の FRF）
  TAIL: 0.9, // 止めてから炎が消えるまで
  LINGER: 40 // 止めてから蒸気が流れ去るのを待つ上限
};
/* 主エンジンの噴射口（写真を 8 倍にして拾った。r＝出口の半径、px・py＝首振りの軸（ノズルの付け根）、poly＝写真から切り抜くノズルの形）。
   1 番は上の真ん中で、2・3 番の陰になる（切り抜かず、動かさない） */
export const ENG = [
  {
    id: 3,
    x: 749,
    y: 725,
    r: 16,
    order: 0,
    px: 746,
    py: 697,
    poly: [
      [737, 696],
      [753, 696],
      [765, 729],
      [732, 730]
    ]
  },
  {
    id: 2,
    x: 716,
    y: 726,
    r: 16,
    order: 1,
    px: 721,
    py: 693,
    poly: [
      [713, 691],
      [731, 691],
      [734, 729],
      [698, 731]
    ]
  },
  { id: 1, x: 741, y: 701, r: 8, order: 2, px: 741, py: 690, poly: null }
];
export const DECK = 738; // 移動式発射台の上面（エンジンの下の排気の穴の縁）
/* 火花の点火器（6 個。エンジンの真下に並ぶ）。[x, y, 明るさ]。奥の 2 つは暗め */
export const ROFI = [
  [706, 735, 1],
  [724, 735, 1],
  [741, 735, 1],
  [758, 735, 1],
  [732, 732, 0.6],
  [748, 732, 0.6]
];
/* ノズルの首振り（度。写真の向き＝始動の位置からのずれ。+ はノズルの出口が左へ） */
export const GIMBAL = { NULL: 3.5, CHECK: 6.5 }; // 首振りの範囲は ±10.5 度
export function gimbal(e, T) {
  if (!e.poly) return 0;
  const s = T - engStart(e),
    inward = e.id === 2 ? -1 : 1, // 2 番は出口が右へ、3 番は左へ寄ると真ん中
    c = s - 5 - e.order * 0.15, // 点検は 3 番から少しずつ遅れて
    check = c > 0 && c < 6.5 ? Math.sin((c / 3.2) * Math.PI * 2) * smooth(0, 0.8, c) * (1 - smooth(5.6, 6.5, c)) : 0,
    // 点火の前（水素を吹き出している間）の点検：2026-12-09 作者「水素を吹き出すときも、エンジンの排気口が点検のように動く」。
    // 3 番から少しずつ遅れて、出口が左右へ 2 往復ほど振れ、点火の 0.5 秒前までに写真の向きへ戻る
    p0 = SEQ.BEGIN + 1.2 + e.order * 0.35,
    pl = SEQ.START - 0.5 - p0,
    pc = T - p0,
    pre = pc > 0 && pc < pl ? Math.sin((pc / 2.3) * Math.PI * 2) * smooth(0, 0.7, pc) * (1 - smooth(pl - 1.1, pl, pc)) : 0;
  const a = inward * GIMBAL.NULL * smooth(2.0, 3.4, s) + GIMBAL.CHECK * (check + pre * inward);
  return a * (1 - smooth(DONE_T + 2, DONE_T + 5, T)) || 0; // 止めて蒸気が流れ去るころ、写真の向きへゆっくり戻す
}
/* 首振りした出口の位置（写真の px）と、炎の向き（ラジアン） */
export function exitAt(e, T) {
  const a = (gimbal(e, T) * Math.PI) / 180,
    dx = e.x - e.px,
    dy = e.y - e.py,
    c = Math.cos(a),
    sn = Math.sin(a);
  return [e.px + dx * c - dy * sn, e.py + dx * sn + dy * c, a];
}
export const engStart = e => SEQ.START + e.order * SEQ.STAGGER;
export const engStop = e => SEQ.START + SEQ.BURN + e.order * 0.04; // 止めるのはほぼ同時
export const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/* エンジン 1 基の推力（0〜1）。点火から約 1.2 秒で主段、3 秒ほどで全開。止めると 0.9 秒で落ちる */
export function thrust(e, T) {
  const s = T - engStart(e);
  if (s <= 0) return 0;
  let p = s < 0.25 ? 0.12 * (s / 0.25) : 1 - 0.88 * Math.exp(-(s - 0.25) / 0.75);
  const c = T - engStop(e);
  if (c > 0) p *= Math.exp(-c / 0.28);
  return c > SEQ.TAIL ? 0 : p;
}
/* 止めた瞬間の、水素がはぜる橙の炎（0〜1）。点火の瞬間の橙の炎は、作者「赤く爆発のように光るのはいらない」でなくした */
export function flare(e, T) {
  const c = T - engStop(e);
  return c > 0 && c < 2 ? 0.55 * Math.exp(-Math.pow((c - 0.35) / 0.3, 2)) : 0;
}
/* 点火のあとのまぶしさ（0〜1）。本物の録画（2026-12-07 作者の動画）では、点火して 1 秒前後は黄白の光で画面が白く飛ぶほどまぶしく、
   そのあと落ち着いてノズルの出口の白い円盤だけが光る。点火の瞬間の橙赤の火の玉は、作者「赤く爆発のように光るのはいらない」でなくした */
export function glare(T) {
  const s = T - SEQ.START;
  if (s <= 0.55 || s > 4.2) return 0;
  return smooth(0.55, 1.3, s) * (1 - smooth(1.8, 4.0, s));
}
/* 火花の出る量（0〜1）。点火のあとは炎の風に吹き散らされ、3 秒ほどで見えなくなる */
export function rofiRate(T) {
  if (T < SEQ.ROFI) return 0;
  const on = smooth(SEQ.ROFI, SEQ.ROFI + 0.25, T);
  return on * (1 - smooth(SEQ.START + 0.4, SEQ.START + 3, T));
}
/* 冷たい水素の霧の量（0〜1）。火花が始まると燃えて減り、点火でなくなる */
export function mistRate(T) {
  if (T < SEQ.BEGIN || T > SEQ.START + 0.3) return 0;
  return smooth(SEQ.BEGIN, SEQ.BEGIN + 1.5, T) * (T > SEQ.ROFI ? 0.45 + 0.55 * Math.exp(-(T - SEQ.ROFI) / 1.5) : 1);
}
/* 水素の吹き出し口（2026-12-09 作者「点火前の水素は、エンジンの排気口の横に取り付けられた部分から勢いよく噴射している」。
   同じ日の 2 回目に本物の写真で「吹き出す場所」：2 番・3 番のノズルの縁の下の端と、真ん中（1 番の下、2・3 番のあいだ）から、
   白い筋がほぼ真下へ勢いよく流れ落ち、下で広がる）。
   3 回目（同じ日）「発射台の下の方まで出ている。本当にわずか下に、台とエンジンの間にシューッと出るぐらいでいい」→ 台（DECK）で止まって横へ散り、すぐ消える。
   [x, y, 向き（-1＝少し左へ・1＝少し右へ・0＝真下）, 強さ, 付いているエンジンの番号（0＝動かない）]。ノズルが首を振ると、吹き出し口も一緒に動く */
export const H2JET = [
  [701, 728, -1, 1, 2],
  [764, 727, 1, 1, 3],
  [733, 729, 0, 0.75, 0]
];
/* 吹き出し口のいまの場所（写真の px）。付いているエンジンの首振りの軸のまわりに回す */
export function jetAt(j, T) {
  const e = j[4] ? ENG.find(q => q.id === j[4]) : null;
  if (!e) return [j[0], j[1]];
  const a = (gimbal(e, T) * Math.PI) / 180,
    dx = j[0] - e.px,
    dy = j[1] - e.py,
    c = Math.cos(a),
    sn = Math.sin(a);
  return [e.px + dx * c - dy * sn, e.py + dx * sn + dy * c];
}
/* 水素の噴射の勢い（0〜1）。見せ始めから強く噴き、火花が始まると燃えて弱まり、点火で止まる */
export function jetRate(T) {
  if (T < SEQ.BEGIN || T > SEQ.START + 0.2) return 0;
  return (
    smooth(SEQ.BEGIN, SEQ.BEGIN + 0.6, T) *
    (T > SEQ.ROFI ? 0.35 + 0.65 * Math.exp(-(T - SEQ.ROFI) / 1.2) : 1) *
    (1 - smooth(SEQ.START - 0.3, SEQ.START + 0.2, T))
  );
}
/* 炎が落ち着いた度合い（0〜1）。2026-12-09 作者「出力が落ち着いたら青白い炎になる」。
   水素と酸素の炎はほとんど透明で、全開で落ち着くと、橙（始動のときの水素の多い燃え方）が消えて、青白い芯と衝撃波のひし形（マッハダイヤモンド）だけが光る。
   点火から約 2.5 秒で移り始め、5 秒で青白くなる。止めるときは推力と一緒に消える */
export function calm(e, T) {
  const s = T - engStart(e);
  return s <= 0 ? 0 : smooth(2.5, 5, s);
}
/* 3 基の推力の平均（0〜1） */
export function power(T) {
  let p = 0;
  for (const e of ENG) p += thrust(e, T);
  return p / ENG.length;
}
export const DONE_T = SEQ.START + SEQ.BURN + SEQ.TAIL;

/* ---------- なめらかな乱数（値ノイズ） ---------- */
export function h2(i, j) {
  let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function vn(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    fx = x - i,
    fy = y - j,
    sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10),
    sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = h2(i, j),
    b = h2(i + 1, j),
    c = h2(i, j + 1),
    d = h2(i + 1, j + 1);
  return a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy;
}
export function fbm(x, y) {
  const x2 = x * 1.6 - y * 1.2,
    y2 = x * 1.2 + y * 1.6,
    x3 = x2 * 1.6 - y2 * 1.2,
    y3 = x2 * 1.2 + y2 * 1.6;
  return 0.57 * vn(x, y) + 0.29 * vn(x2 + 17.3, y2 + 5.1) + 0.14 * vn(x3 + 3.7, y3 + 41.9);
}

/* ---------- 蒸気の流体（格子の上で、浮力・渦・圧力で混ざる） ----------
   格子は写真の x −16〜1056（写真の幅いっぱい。左右の端で煙が切れて見えないように）、y 0〜888（下の端＝地面）。1 マス 8 px */
export const GX0 = -16,
  GY0 = 0,
  GC = 8,
  NX = 134,
  NY = 111,
  N = NX * NY;
const u = new Float32Array(N),
  v = new Float32Array(N),
  u2 = new Float32Array(N),
  v2 = new Float32Array(N),
  S = new Float32Array(N), // 蒸気の濃さ
  Hh = new Float32Array(N), // 熱（浮力になる）
  A = new Float32Array(N),
  B = new Float32Array(N),
  P = new Float32Array(N),
  DV = new Float32Array(N),
  W = new Float32Array(N),
  PSI = new Float32Array(N),
  SB = new Float32Array(N); // 描くときにならした蒸気の作業用
export const FL = { S, t: 0, n: 0, acc: 0, mass: 0, peak: 0, active: false };
export const STEP = 1 / 30;

function sampleF(f, x, y) {
  x = x < 0 ? 0 : x > NX - 1.001 ? NX - 1.001 : x;
  y = y < 0 ? 0 : y > NY - 1.001 ? NY - 1.001 : y;
  const i = x | 0,
    j = y | 0,
    fx = x - i,
    fy = y - j,
    k = i + j * NX;
  return (f[k] * (1 - fx) + f[k + 1] * fx) * (1 - fy) + (f[k + NX] * (1 - fx) + f[k + NX + 1] * fx) * fy;
}
function advect(dst, src, h) {
  const s = h / GC;
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const k = i + j * NX;
      dst[k] = sampleF(src, i - u[k] * s, j - v[k] * s);
    }
}
/* MacCormack 法（行って戻って誤差を足し戻す）。蒸気の巻きがつぶれない。行き過ぎは周りの値で切る */
function advectMC(f, h) {
  advect(A, f, h);
  const s = h / GC;
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const k = i + j * NX;
      B[k] = sampleF(A, i + u[k] * s, j + v[k] * s);
    }
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const k = i + j * NX;
      let x = i - u[k] * s,
        y = j - v[k] * s;
      x = x < 0 ? 0 : x > NX - 1.001 ? NX - 1.001 : x;
      y = y < 0 ? 0 : y > NY - 1.001 ? NY - 1.001 : y;
      const q = (x | 0) + (y | 0) * NX,
        lo = Math.min(f[q], f[q + 1], f[q + NX], f[q + NX + 1]),
        hi = Math.max(f[q], f[q + 1], f[q + NX], f[q + NX + 1]);
      let r = A[k] + 0.5 * (f[k] - B[k]);
      if (r < lo) r = lo;
      else if (r > hi) r = hi;
      DV[k] = r;
    }
  f.set(DV);
}
/* 圧力で、流れが湧いたり消えたりしないようにする（地面＝下の端は通さない。ほかの端は外へ抜ける） */
function project() {
  const h = GC;
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const k = i + j * NX,
        ur = i < NX - 1 ? u[k + 1] : u[k],
        ul = i > 0 ? u[k - 1] : u[k],
        vd = j < NY - 1 ? v[k + NX] : -v[k],
        vu = j > 0 ? v[k - NX] : v[k];
      DV[k] = (ur - ul + vd - vu) / (2 * h);
      P[k] = 0;
    }
  for (let it = 0; it < 20; it++)
    for (let j = 0; j < NY; j++)
      for (let i = 0; i < NX; i++) {
        const k = i + j * NX,
          pl = i > 0 ? P[k - 1] : 0,
          pr = i < NX - 1 ? P[k + 1] : 0,
          pu = j > 0 ? P[k - NX] : 0,
          pd = j < NY - 1 ? P[k + NX] : P[k];
        P[k] = (pl + pr + pu + pd - h * h * DV[k]) * 0.25;
      }
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const k = i + j * NX,
        pl = i > 0 ? P[k - 1] : 0,
        pr = i < NX - 1 ? P[k + 1] : 0,
        pu = j > 0 ? P[k - NX] : 0,
        pd = j < NY - 1 ? P[k + NX] : P[k];
      u[k] -= (pr - pl) / (2 * h);
      v[k] -= (pd - pu) / (2 * h);
    }
  for (let i = 0; i < NX; i++) if (v[i + (NY - 1) * NX] > 0) v[i + (NY - 1) * NX] = 0;
}
/* 渦を保つ力（細かい巻きが数値のぼやけで消えないように） */
function vorticity(h, eps) {
  for (let j = 1; j < NY - 1; j++)
    for (let i = 1; i < NX - 1; i++) {
      const k = i + j * NX;
      W[k] = (v[k + 1] - v[k - 1] - (u[k + NX] - u[k - NX])) / (2 * GC);
    }
  for (let j = 2; j < NY - 2; j++)
    for (let i = 2; i < NX - 2; i++) {
      const k = i + j * NX,
        gx = (Math.abs(W[k + 1]) - Math.abs(W[k - 1])) * 0.5,
        gy = (Math.abs(W[k + NX]) - Math.abs(W[k - NX])) * 0.5,
        l = Math.hypot(gx, gy) + 1e-6,
        e = eps * GC * (S[k] > 0.02 ? 1 : S[k] * 50);
      u[k] += e * (gy / l) * W[k] * h;
      v[k] -= e * (gx / l) * W[k] * h;
    }
}
/* 隣の 4 マスへ a の割合でにじませる（総量は変えない。端は外へ逃がさない） */
function diffuse(f, a) {
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const k = i + j * NX,
        c = f[k],
        l = i > 0 ? f[k - 1] : c,
        r = i < NX - 1 ? f[k + 1] : c,
        t = j > 0 ? f[k - NX] : c,
        b = j < NY - 1 ? f[k + NX] : c;
      DV[k] = c + a * (l + r + t + b - 4 * c);
    }
  f.set(DV);
}
const cell = (x, y) => {
  const i = Math.round((x - GX0) / GC),
    j = Math.round((y - GY0) / GC);
  return i >= 0 && i < NX && j >= 0 && j < NY ? i + j * NX : -1;
};
/* 蒸気の吹き出し。q＝排気の強さ（0〜1。放水が沸くまで少し遅れる）。
   ・発射台の下の溝の出口から地面を這って横へ吹き出し、熱で湧き上がる（右の出口が主。左は弱い）
   ・エンジンの下の排気の穴の縁から、発射台の上へもまとわりつくように湧く
   場所ごと・時間ごとに強さが大きく揺れて、ひとかたまりずつ湧く（横一本の幕にしない） */
function sources(h, q, t) {
  if (q <= 0.001) return;
  for (const [x0, x1, side, k0] of [
    [905, 975, 1, 1],
    [470, 530, -1, 0.45]
  ])
    for (let x = x0; x <= x1; x += GC)
      for (let y = 856; y <= 880; y += GC) {
        const k = cell(x, y);
        if (k < 0) continue;
        const puff = Math.max(0, vn(x * 0.05 + y * 0.03, t * 1.3) * 1.9 - 0.55) * (0.6 + 0.8 * vn(x * 0.2 + 5, t * 3.1)),
          a = q * k0 * puff;
        S[k] += a * 7 * h;
        Hh[k] += a * 4 * h;
        u[k] += side * 900 * a * h;
        v[k] -= 120 * a * h;
      }
  for (let x = 690; x <= 800; x += GC) {
    const k = cell(x, 744 + ((vn(x * 0.3, t * 3) * 2) | 0) * GC);
    if (k < 0) continue;
    const a = q * 0.7 * Math.max(0, vn(x * 0.06, t * 1.7) * 2.2 - 0.8);
    S[k] += a * 4 * h;
    Hh[k] += a * 4 * h;
    v[k] -= 140 * a * h;
    u[k] += (x - 745) * 0.8 * a * h;
  }
}
function step(h, q) {
  const t = (FL.t += h);
  sources(h, q, t);
  if (FL.n++ % 4 === 0)
    for (let j = 0; j < NY; j++)
      for (let i = 0; i < NX; i++) PSI[i + j * NX] = fbm((GX0 + i * GC) * 0.009 - t * 0.05, (GY0 + j * GC) * 0.009 + t * 0.1);
  // 浮力（熱いほど上へ、濃いほど少し重い）、上へ行くほど強い右への風、湧き出しのない乱れ
  for (let j = 1; j < NY - 1; j++)
    for (let i = 1; i < NX - 1; i++) {
      const k = i + j * NX;
      v[k] -= (60 * Hh[k] - 5 * S[k]) * h;
      u[k] += 5 * (1 - j / NY) * h;
      if (S[k] > 0.004) {
        const a = (Math.min(1, S[k] * 3) * 2400 * h) / (2 * GC);
        u[k] += (PSI[k + NX] - PSI[k - NX]) * a;
        v[k] -= (PSI[k + 1] - PSI[k - 1]) * a;
      }
    }
  vorticity(h, 8); // 渦を保つ力は初期の版（10）より少しだけ弱く（強いと濃さが細い縄のように巻く）
  advect(u2, u, h);
  advect(v2, v, h);
  u.set(u2);
  v.set(v2);
  project();
  advectMC(S, h);
  advect(A, Hh, h);
  Hh.set(A);
  /* 筋を出さない（2026-12-07 作者「筋っぽいのがいや」）。8 px の格子では、細い縄のような濃さの筋が数値の上で生まれ、
     広げて描くと「へび花火」のような筋に見えた。蒸気と熱をごくわずかに隣へにじませる（熱も少しだけ）。
     強くにじませると平らな幕（帯）になったので弱く、残りの細い筋は描くときに 1 マス分ならして消す（shadeSteam）。
     濃さの総量は変えない。広がり方・濃さは初期の版のまま */
  diffuse(S, 0.01);
  diffuse(Hh, 0.02);
  const dS = Math.exp(-h / 14), // 蒸気は乾いた空気に混ざって 9 秒ほどで薄れる
    dT = Math.exp(-h / 2.2),
    dU = Math.exp(-h / 7);
  let m = 0,
    pk = 0;
  for (let k = 0; k < N; k++) {
    S[k] *= dS;
    if (S[k] < 1e-5) S[k] = 0;
    Hh[k] *= dT;
    u[k] *= dU;
    v[k] *= dU;
    m += S[k];
    if (S[k] > pk) pk = S[k];
  }
  FL.mass = m;
  FL.peak = pk;
}
/* 経った時間 dt だけ進める。蒸気が無く、吹き出しも無いときは何もしない（軽い）。進めた歩数を返す */
export function advanceSteam(dt, q) {
  if (q <= 0.001 && FL.peak < 0.004) {
    if (FL.active) resetSteam();
    return 0;
  }
  FL.active = true;
  FL.acc = Math.min(FL.acc + Math.min(0.1, dt), STEP * 3);
  let n = 0;
  while (FL.acc >= STEP) {
    FL.acc -= STEP;
    step(STEP, q);
    n++;
  }
  return n;
}
export function resetSteam() {
  for (const f of [u, v, S, Hh]) f.fill(0);
  Object.assign(FL, { t: 0, n: 0, acc: 0, mass: 0, peak: 0, active: false });
}

/* ---------- 蒸気の陰影：マスごとの色（前掛けの RGB と不透明度） ----------
   上からは発射台の照明（白っぽい）、下からは炎の光。どちらも光の通り道に積もった蒸気で弱まる（自分の影）。
   glow＝{x, y, R, I, c:[r,g,b]} */
export const SH = { r: new Float32Array(N), g: new Float32Array(N), b: new Float32Array(N), a: new Float32Array(N) };
export function shadeSteam(glow) {
  const { r, g, b, a } = SH,
    down = A,
    up = B,
    S0 = FL.S;
  // 1 マス分ならす（1-2-1 の重み。1〜2 マスの細い筋だけが消え、もっと大きなもくもくはそのまま）
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const k = i + j * NX;
      SB[k] = (2 * S0[k] + (i > 0 ? S0[k - 1] : S0[k]) + (i < NX - 1 ? S0[k + 1] : S0[k])) * 0.25;
    }
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const k = i + j * NX;
      W[k] = (2 * SB[k] + (j > 0 ? SB[k - NX] : SB[k]) + (j < NY - 1 ? SB[k + NX] : SB[k])) * 0.25;
    }
  const S = W;
  for (let i = 0; i < NX; i++) {
    let acc = 0;
    for (let j = 0; j < NY; j++) {
      const k = i + j * NX;
      down[k] = acc;
      acc += S[k];
    }
    acc = 0;
    for (let j = NY - 1; j >= 0; j--) {
      const k = i + j * NX;
      up[k] = acc;
      acc += S[k];
    }
  }
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const k = i + j * NX,
        s = S[k];
      if (s < 1e-4) {
        r[k] = g[k] = b[k] = a[k] = 0;
        continue;
      }
      const x = GX0 + (i + 0.5) * GC,
        y = GY0 + (j + 0.5) * GC,
        edge = smooth(0, 14, i) * smooth(0, 14, NX - 1 - i) * smooth(0, 6, j), // 格子の端は写真の外。そこへ向けてゆっくり薄くする
        al = (1 - Math.exp(-s * 3.2)) * edge,
        top = Math.exp(-down[k] * 0.22);
      let R = 0.36 + 0.36 * top, // 上が明るく、下にいくほど自分の影で少し暗い（夜。発射台の照明の白に少し青み）
        G = 0.37 + 0.37 * top,
        Bc = 0.41 + 0.4 * top;
      for (const gl of glow) {
        if (gl.I <= 0.001) continue;
        const dx = (x - gl.x) / gl.R,
          dy = (y - gl.y) / gl.R,
          sh = Math.exp(-(y < gl.y ? up[k] * 0.3 : down[k] * 0.15)),
          L = (gl.I * 1.6 * sh) / (1 + (dx * dx + dy * dy) * 2.4);
        R += gl.c[0] * L;
        G += gl.c[1] * L;
        Bc += gl.c[2] * L;
      }
      r[k] = Math.min(1.5, R) * al;
      g[k] = Math.min(1.5, G) * al;
      b[k] = Math.min(1.5, Bc) * al;
      a[k] = al;
    }
  return SH;
}

/* ---------- 3 次の B スプラインで格子を細かい絵へ広げる（格子の跡を出さない） ---------- */
export function upTable(n, m) {
  const idx = new Int32Array(m * 4),
    wt = new Float32Array(m * 4);
  for (let o = 0; o < m; o++) {
    const g = ((o + 0.5) / m) * n - 0.5,
      i = Math.floor(g),
      f = g - i,
      f2 = f * f,
      f3 = f2 * f,
      q = 1 - f,
      w = [(q * q * q) / 6, (3 * f3 - 6 * f2 + 4) / 6, (-3 * f3 + 3 * f2 + 3 * f + 1) / 6, f3 / 6];
    for (let k = 0; k < 4; k++) {
      idx[o * 4 + k] = Math.max(0, Math.min(n - 1, i - 1 + k));
      wt[o * 4 + k] = w[k];
    }
  }
  return { idx, wt };
}
export function upsample(src, n, m, OW, OH, tx, ty, tmp, out) {
  for (let c = 0; c < src.length; c++) {
    const s = src[c],
      t = tmp[c],
      o = out[c],
      I = tx.idx,
      Wt = tx.wt;
    for (let j = 0; j < m; j++) {
      const row = j * n,
        orow = j * OW;
      for (let x = 0; x < OW; x++) {
        const q = x * 4;
        t[orow + x] = s[row + I[q]] * Wt[q] + s[row + I[q + 1]] * Wt[q + 1] + s[row + I[q + 2]] * Wt[q + 2] + s[row + I[q + 3]] * Wt[q + 3];
      }
    }
    for (let y = 0; y < OH; y++) {
      const q = y * 4,
        r0 = ty.idx[q] * OW,
        r1 = ty.idx[q + 1] * OW,
        r2 = ty.idx[q + 2] * OW,
        r3 = ty.idx[q + 3] * OW,
        w0 = ty.wt[q],
        w1 = ty.wt[q + 1],
        w2 = ty.wt[q + 2],
        w3 = ty.wt[q + 3],
        orow = y * OW;
      for (let x = 0; x < OW; x++) o[orow + x] = t[r0 + x] * w0 + t[r1 + x] * w1 + t[r2 + x] * w2 + t[r3 + x] * w3;
    }
  }
}
/* ディザ（色の段差＝等高線の筋を出さない） */
export const DITHER = (() => {
  const a = new Float32Array(8192);
  for (let i = 0; i < a.length; i++) a[i] = h2(i * 7 + 3, i * 13 + 11);
  return a;
})();
/* 前掛けの RGB と不透明度を、ディザを入れて ImageData（0〜255）へ */
export function toPixels(r, g, b, a, data, len, seed) {
  let d = seed & 8191;
  for (let p = 0, o = 0; p < len; p++, o += 4) {
    const al = a[p];
    if (al <= 0.0005) {
      data[o + 3] = 0;
      d = (d + 1) & 8191;
      continue;
    }
    const inv = 255 / Math.max(al, 1e-4);
    data[o + 3] = Math.min(255, Math.floor(Math.min(1, al) * 255 + DITHER[d]));
    d = (d + 1) & 8191;
    data[o] = Math.min(255, Math.floor(r[p] * inv + DITHER[d]));
    data[o + 1] = Math.min(255, Math.floor(g[p] * inv + DITHER[(d + 2741) & 8191]));
    data[o + 2] = Math.min(255, Math.floor(b[p] * inv + DITHER[(d + 5483) & 8191]));
  }
}

/* ---------- 火花（点火器の火の粉）。黒体の色：温度 1＝ほとんど白、0＝暗い赤 ---------- */
export function emberColor(q) {
  q = Math.max(0, Math.min(1, q));
  return [255, Math.round(70 + 185 * Math.pow(q, 0.6)), Math.round(25 + 215 * Math.pow(q, 1.6))];
}
/* 火の粉を 1 つ作る。点火器から放射状に、ノズルの下の空間へ（左右と上向きに開く。上へ飛んだものはノズルの縁に当たって落ちる）。
   速さ 2〜6 m/s ほどで、ほとんどはエンジンの真下（ノズルの幅の中）にとどまり、排気の穴へ落ちていく。
   2026-12-07 作者「火花はエンジンの真下ぐらいでいい」（本物の録画のように横へ大きく広げたのは戻した） */
export function newEmber(em, rnd) {
  const side = rnd() < 0.5 ? -1 : 1,
    el = (rnd() - 0.7) * 1.3, // 上下の角度（上向きが多い）
    sp = 25 + rnd() * 60;
  return {
    x: em[0] + (rnd() - 0.5) * 3,
    y: em[1] + (rnd() - 0.5) * 2,
    vx: side * Math.cos(el) * sp,
    vy: Math.sin(el) * sp,
    t: 0,
    life: 0.35 + rnd() * 0.75,
    k: em[2] * (0.6 + rnd() * 0.4)
  };
}
/* 火の粉の 1 歩。重力 9.8 m/s²（約 90 px/s²）、小さい粒なので空気の抵抗が強い。炎の風 wind で外へ吹き飛ばされる。発射台の上面で跳ねる */
export function stepEmber(p, h, wind) {
  const k = Math.exp(-3.2 * h);
  p.vx = p.vx * k + (wind ? Math.sign(p.x - 736 || 1) * wind * h : 0);
  if (p.y < 729 && p.vy < 0 && p.x > 698 && p.x < 766) p.vy *= -0.3; // ノズルの縁より上へは行かない
  p.vy = p.vy * k + 90 * h - (wind ? wind * 0.25 * h : 0);
  p.x += p.vx * h;
  p.y += p.vy * h;
  p.t += h;
  if (p.y > DECK + 4 && p.vy > 0 && p.x > 680 && p.x < 800) {
    p.y = DECK + 4;
    p.vy *= -0.3;
    p.vx *= 0.6;
  }
}
