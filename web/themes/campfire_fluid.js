/* 焚き火（CAMPFIRE）の炎の流体。描く側（campfire.js）とは別に、ワーカー（campfire_worker.js）の中で計算する
   （2026-11-30 夜 作者「炎の動きをもう少し早く、しっかりと演算処理して」。画面の描画を止めずに、細かい歩幅でたくさん進めるため）。
   ワーカーが使えないときは campfire.js が同じ関数をそのまま呼ぶ。DOM は使わない。 */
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
    sx = fx * fx * (3 - 2 * fx),
    sy = fy * fy * (3 - 2 * fy);
  const a = h2(i, j),
    b = h2(i + 1, j),
    c = h2(i, j + 1),
    d = h2(i + 1, j + 1);
  return a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy;
}

/* ===================== 炎：2D の燃える流体（窓の大きさによらず同じマス。1 マス＝4·k px＝約 1.1cm） =====================
   2026-11-30 夕「炎の挙動をもう少しリアルに」で作り直した：
   ・燃料（薪から出る可燃ガス Y）を根元から出し、熱い所（着火温度を超えた所）でだけ燃えて熱 T とすす S になる。
     燃え尽きた所で炎が切れるので、舌がちぎれて上へ消える本物の炎らしい形になる。
   ・浮力で上がる熱い気体に、上へ流れる細かい渦（カールノイズ）を足す（炎のちらつき・巻き込み）。
   ・熱は MacCormack 法で運ぶ（ふつうの運び方よりぼやけず、炎のふちがくっきりする）。 */
export const NX = 112,
  NY = 150,
  N = NX * NY,
  Q = 0.75, // 見本（1 マス 3px）とのマスの大きさの比
  CS0 = 4, // F=1000 のときの 1 マスの px
  RB = NY - 8; // 根元の行（地面）
const IX = (i, j) => i + j * NX;
export const TS = 2.47; // 炎の時間の速さ（2026-11-30 夕「挙動をもう少し早く」で 1.45、夜「もう少し早く」で 1.9、2026-12-12 作者「速さ1.3」で 1.3 倍の 2.47。1 コマ 60 回/秒なら 1 コマ 2 歩のままで重さは同じ）
export const H = 0.03; // 1 歩で進める炎の時間の上限（細かい歩幅で進めるほど、渦がつぶれず正確）
const u = new Float32Array(N),
  v = new Float32Array(N),
  u0 = new Float32Array(N),
  v0 = new Float32Array(N),
  TT = new Float32Array(N),
  T0 = new Float32Array(N),
  Y = new Float32Array(N),
  Y0 = new Float32Array(N),
  S = new Float32Array(N),
  S0 = new Float32Array(N),
  A1 = new Float32Array(N),
  A2 = new Float32Array(N),
  BX = new Float32Array(N),
  BY = new Float32Array(N),
  pr = new Float32Array(N),
  dv = new Float32Array(N),
  cu = new Float32Array(N),
  QI = new Int32Array(N);
const CW = (NX >> 1) + 2,
  CH = (NY >> 1) + 2,
  PSI = new Float32Array(CW * CH); // 渦の元（半分の細かさで計算）
/* 渦の元の模様 vn(x·kx + ox, y) を 1 行ぶん out に入れる。x は列で決まるので、格子の番号となめらかさの重みは 1 度だけ計算しておき、
   格子の乱数は行が変わったときだけ作り直す（答えは vn と同じ。1 マスごとに vn を呼ぶと乱数を 8 回ずつ作り直していた。2026-12-27） */
function rowNoise(kx, ox) {
  const I = new Int32Array(CW),
    SX = new Float64Array(CW);
  for (let c = 0; c < CW; c++) {
    const x = c * 2 * kx + ox,
      i = Math.floor(x),
      fx = x - i;
    I[c] = i;
    SX[c] = fx * fx * (3 - 2 * fx);
  }
  const i0 = I[0],
    n = I[CW - 1] - i0 + 2,
    r0 = new Float64Array(n),
    r1 = new Float64Array(n);
  let at = NaN;
  return (y, out) => {
    const j = Math.floor(y),
      fy = y - j,
      sy = fy * fy * (3 - 2 * fy);
    if (j !== at) {
      for (let q = 0; q < n; q++) {
        r0[q] = h2(i0 + q, j);
        r1[q] = h2(i0 + q, j + 1);
      }
      at = j;
    }
    for (let c = 0; c < CW; c++) {
      const q = I[c] - i0,
        sx = SX[c],
        a = r0[q],
        b = r0[q + 1],
        g = r1[q],
        d = r1[q + 1];
      out[c] = a + (b - a) * sx + (g - a + (a - b - g + d) * sx) * sy;
    }
  };
}
const big = rowNoise(0.06, 0),
  fine = rowNoise(0.15, 9),
  RB1 = new Float64Array(CW),
  RF1 = new Float64Array(CW);
export function sample(f, x, y) {
  x = Math.max(0.5, Math.min(NX - 1.5, x));
  y = Math.max(0.5, Math.min(NY - 1.5, y));
  const i = x | 0,
    j = y | 0,
    a = x - i,
    b = y - j,
    k = IX(i, j);
  return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + NX] * (1 - a) + f[k + NX + 1] * a) * b;
}
function bnd() {
  for (let j = 0; j < NY; j++) {
    u[IX(0, j)] = u[IX(NX - 1, j)] = 0;
    v[IX(0, j)] = v[IX(1, j)];
    v[IX(NX - 1, j)] = v[IX(NX - 2, j)];
  }
  for (let i = 0; i < NX; i++) {
    u[IX(i, NY - 1)] = v[IX(i, NY - 1)] = 0;
    u[IX(i, 0)] = u[IX(i, 1)];
    v[IX(i, 0)] = v[IX(i, 1)];
  }
}
/* 圧力を解く回数（2026-12-11 作者「焚き火を軽く」で 18→10。この解き方は 10 回あたりでほぼ収まっていて、
   試算（1200 コマの平均）で炎の熱の量 +2%・高さ +4% と見た目はほぼ同じ、計算は約 3 割減る。前の答えから解き始める形は炎が 16% 減るのでやめた） */
const PIT = 10;
function project() {
  for (let j = 1; j < NY - 1; j++)
    for (let i = 1; i < NX - 1; i++) {
      const k = j * NX + i;
      dv[k] = -0.5 * (u[k + 1] - u[k - 1] + v[k + NX] - v[k - NX]);
      pr[k] = 0;
    }
  // 圧力：赤黒の順に解き、少し行き過ぎさせて早く収める（SOR。前の 14 回のふつうの解き方より、ずっと正確に収まる）
  // （同じ色のマスは互いに読まないので、右どなりの値は次のマスの左どなりとして使い回せる。答えは 1 つずつ読むのと同じ。2026-12-27）
  for (let it = 0; it < PIT; it++) {
    for (let c = 0; c < 2; c++)
      for (let j = 1; j < NY - 1; j++) {
        const e = j * NX + NX - 1;
        let k = j * NX + 1 + ((j + c) & 1),
          l = pr[k - 1];
        for (; k < e; k += 2) {
          const p = pr[k],
            r = pr[k + 1];
          pr[k] = p + 1.7 * ((dv[k] + l + r + pr[k - NX] + pr[k + NX]) * 0.25 - p);
          l = r;
        }
      }
    for (let j = 0; j < NY; j++) {
      pr[IX(0, j)] = pr[IX(1, j)];
      pr[IX(NX - 1, j)] = pr[IX(NX - 2, j)];
    }
    for (let i = 0; i < NX; i++) {
      pr[IX(i, 0)] = 0; // 上は開いている
      pr[IX(i, NY - 1)] = pr[IX(i, NY - 2)];
    }
  }
  for (let j = 1; j < NY - 1; j++)
    for (let i = 1; i < NX - 1; i++) {
      const k = j * NX + i;
      u[k] -= 0.5 * (pr[k + 1] - pr[k - 1]);
      v[k] -= 0.5 * (pr[k + NX] - pr[k - NX]);
    }
  bnd();
}
/* MacCormack 法で src を運んで dst へ（BX・BY は流れをさかのぼった場所、QI はその左上のマス。A1・A2 は作業用）。
   1) は流れを運ぶときに一緒に済ませてある（A1。step の「さかのぼった場所から運ぶ」の所。2026-12-27）
   1) ふつうに運ぶ 2) 逆向きに運び直して誤差を見積もる 3) 誤差の半分を足し、元の 4 隅の範囲に収める */
function bil(f, x, y) {
  x = x < 0.5 ? 0.5 : x > NX - 1.5 ? NX - 1.5 : x;
  y = y < 0.5 ? 0.5 : y > NY - 1.5 ? NY - 1.5 : y;
  const i = x | 0,
    j = y | 0,
    a = x - i,
    b = y - j,
    k = j * NX + i;
  return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + NX] * (1 - a) + f[k + NX + 1] * a) * b;
}
function advMC(dst, src) {
  for (let j = 1; j < NY - 1; j++)
    for (let i = 1; i < NX - 1; i++) {
      const k = j * NX + i;
      A2[k] = bil(A1, 2 * i - BX[k], 2 * j - BY[k]);
    }
  for (let j = 1; j < NY - 1; j++)
    for (let i = 1; i < NX - 1; i++) {
      const k = j * NX + i,
        q = QI[k],
        f00 = src[q],
        f10 = src[q + 1],
        f01 = src[q + NX],
        f11 = src[q + NX + 1];
      let lo = f00 < f10 ? f00 : f10,
        hi = f00 < f10 ? f10 : f00;
      if (f01 < lo) lo = f01;
      else if (f01 > hi) hi = f01;
      if (f11 < lo) lo = f11;
      else if (f11 > hi) hi = f11;
      const val = A1[k] + 0.5 * (src[k] - A2[k]);
      dst[k] = val < lo ? lo : val > hi ? hi : val;
    }
}
/* 1 歩進める。src＝燃える所（列 i と強さ s）、pow＝炎の勢い（PC 全体の CPU） */
const colF = new Float32Array(NX),
  colB = new Float32Array(NX);
export function step(dt, t, src, pow) {
  // 燃料の出方：薪ごとの山（燃える強さ＝そのプロセスの CPU）に、時間で変わるむら（ノイズ）を掛ける
  for (let i = 1; i < NX - 1; i++) {
    let q = 0;
    for (let n = 0; n < src.length; n++) {
      const dx = (i - src[n].i) / 7; // 燃える所ごとの山（2026-11-30 夜「低めの小さな炎をいくつも」で 7.5→4.2、2026-12-05 夜「炎が痩せている。高さはそのままで大きく」で 7、強さは 0.65 倍）
      q += 0.65 * src[n].s * Math.exp(-dx * dx) * (0.55 + 0.9 * vn(i * 0.11 + n * 7.3, t * (1.6 + n * 0.17)));
    }
    const dc = (i - NX / 2) / 34; // 熾火の床の幅（2026-12-05 夜 26→34）
    q += 0.1 * Math.exp(-dc * dc) * (0.6 + 0.8 * vn(i * 0.2 + 40, t * 2.4)); // 真ん中の熾火の床（少なめにして、炎の間にすき間を残す。2026-12-05 0.12→0.06 で炎が真ん中の 1 本にまとまらないように、夜に炎を太くするため 0.1。試算で根元の幅 1.3 倍・高さ 1.02 倍）
    colF[i] = Math.max(0, q * (0.2 + 1.6 * vn(i * 0.45, t * 3.4)) - 0.28); // 細かいむらとすき間（炎がいくつもの舌に分かれる）
    colB[i] = 0.34 * Math.exp(-dc * dc * 0.5) * (0.35 + 0.65 * vn(i * 0.3 + 70, t * 0.9)); // 熾火の熱（着火を保つ。場所と時間でむら）
  }
  const vin = 20 * pow; // 燃料が出る速さ（マス/秒）
  for (let j = RB - 4; j <= RB; j++)
    for (let i = 1; i < NX - 1; i++) {
      const k = j * NX + i,
        f = colF[i];
      if (f > 0) {
        Y[k] = Math.min(2, Y[k] + dt * f * pow * 20);
        v[k] = Math.min(v[k], -vin * Math.min(1, f));
      }
      if (j >= RB - 1) TT[k] = Math.max(TT[k], colB[i]); // 熾火は着火温度より熱い（むらあり）
    }
  // 燃える：着火温度（0.2）を超えた所で燃料が熱とすすになる
  const full = 1 - Math.exp(-dt); // 燃え切る割合（ig が 1 のとき）
  for (let k = NX; k < N - NX; k++) {
    const y = Y[k];
    if (y < 1e-4) continue;
    const T = TT[k],
      ig = T < 0.14 ? 0 : T > 0.28 ? 1 : (T - 0.14) / 0.14;
    if (!ig) continue;
    const r = y * (ig === 1 ? full : 1 - Math.exp(-dt * 1.0 * ig)); // 燃え方をゆっくりに（2026-12-05 2.8→1.0。燃料が高くまで運ばれ、舌が長く伸びる）
    Y[k] = y - r;
    TT[k] = Math.min(1.08, T + r * 1.8);
    S[k] += r * 0.12;
  }
  // 上へ流れる細かい渦（カールノイズ。2 つの大きさを重ねる）
  for (let cj = 0; cj < CH; cj++) {
    const y = cj * 2 + t * 38; // 模様が上へ流れる（炎といっしょに昇る）
    big(y * 0.06 + t * 0.4, RB1);
    fine(y * 0.15 - t * 0.9, RF1);
    for (let ci = 0; ci < CW; ci++) PSI[cj * CW + ci] = 0.55 * RB1[ci] + 0.6 * RF1[ci]; // 大きなうねりは弱く（横へ大きくしならない）、細かいゆらぎを主に
  }
  const bq = dt * 95, // 浮力
    tq = dt * 380, // 渦の強さ（前は 520。せわしなさを抑える）
    dmp = Math.exp(-dt * 0.25); // 空気の抵抗（歩幅によらず同じ弱まり方）
  for (let j = 1; j < NY - 1; j++) {
    const cj = j >> 1;
    for (let i = 1; i < NX - 1; i++) {
      const k = j * NX + i,
        T = TT[k],
        ci = i >> 1,
        c = cj * CW + ci,
        hot = T > 0.6 ? 1 : T / 0.6;
      v[k] = (v[k] - bq * (T - 0.08 * S[k])) * dmp;
      u[k] *= dmp;
      if (hot > 0.02) {
        u[k] += tq * hot * (PSI[c + CW] - PSI[c]) * 0.5;
        v[k] -= tq * hot * (PSI[c + 1] - PSI[c]) * 0.5;
      }
    }
  }
  // 渦を強める（炎の舌がくるりと巻く）
  for (let j = 1; j < NY - 1; j++)
    for (let i = 1; i < NX - 1; i++) {
      const k = j * NX + i;
      cu[k] = 0.5 * (v[k + 1] - v[k - 1] - (u[k + NX] - u[k - NX]));
    }
  const e = 2.6 * dt;
  for (let j = 2; j < NY - 2; j++)
    for (let i = 2; i < NX - 2; i++) {
      const k = j * NX + i,
        gx = 0.5 * (Math.abs(cu[k + 1]) - Math.abs(cu[k - 1])),
        gy = 0.5 * (Math.abs(cu[k + NX]) - Math.abs(cu[k - NX])),
        l = Math.sqrt(gx * gx + gy * gy) + 1e-5,
        w = (e * cu[k]) / l;
      u[k] += gy * w;
      v[k] -= gx * w;
    }
  bnd();
  // 流れをさかのぼった場所から運ぶ
  for (let j = 1; j < NY - 1; j++)
    for (let i = 1; i < NX - 1; i++) {
      const k = j * NX + i;
      BX[k] = i - dt * u[k];
      BY[k] = j - dt * v[k];
    }
  u0.set(u);
  v0.set(v);
  T0.set(TT);
  Y0.set(Y);
  S0.set(S);
  for (let j = 1; j < NY - 1; j++)
    for (let i = 1; i < NX - 1; i++) {
      const k = j * NX + i;
      let x = BX[k],
        y = BY[k];
      x = x < 0.5 ? 0.5 : x > NX - 1.5 ? NX - 1.5 : x;
      y = y < 0.5 ? 0.5 : y > NY - 1.5 ? NY - 1.5 : y;
      const i0 = x | 0,
        j0 = y | 0,
        a = x - i0,
        b = y - j0,
        q = j0 * NX + i0,
        w00 = (1 - a) * (1 - b),
        w10 = a * (1 - b),
        w01 = (1 - a) * b,
        w11 = a * b,
        t0 = T0[q],
        t2 = T0[q + NX];
      QI[k] = q;
      A1[k] = (t0 * (1 - a) + T0[q + 1] * a) * (1 - b) + (t2 * (1 - a) + T0[q + NX + 1] * a) * b; // 熱を運ぶ 1)（advMC）
      u[k] = u0[q] * w00 + u0[q + 1] * w10 + u0[q + NX] * w01 + u0[q + NX + 1] * w11;
      v[k] = v0[q] * w00 + v0[q + 1] * w10 + v0[q + NX] * w01 + v0[q + NX + 1] * w11;
      S[k] = S0[q] * w00 + S0[q + 1] * w10 + S0[q + NX] * w01 + S0[q + NX + 1] * w11;
      Y[k] = Y0[q] * w00 + Y0[q + 1] * w10 + Y0[q + NX] * w01 + Y0[q + NX + 1] * w11;
    }
  advMC(TT, T0); // 熱だけくっきり運ぶ（燃料はふつうに）
  bnd();
  project();
  // 冷える（熱いほど速く＝放射）。すすはゆっくり薄まる。燃料は燃えないまま冷めると消える
  for (let k = 0; k < N; k++) {
    const T = TT[k];
    TT[k] = Math.max(0, T - dt * (2.2 * T + 1.0 * T * T * T)); // 冷え方（2026-12-05 見本の写真の背の高い炎に合わせて 4.6→2.2。前は 3.4→4.6 で低く）
    S[k] = S[k] * (1 - dt * 0.22) + dt * 0.25 * T * T;
    Y[k] *= 1 - dt * 0.5;
  }
}
/* 描く側が読むもの（ワーカーを使うときは、ワーカーから届いた写しに差し替える） */
export const FL0 = { TT, S, u, v };
/* 炎の時間 sim だけ進める（H 以下の歩幅に分ける。歩数が max を超える分は捨てる＝重いときは炎がゆっくりになるだけで遅れはためない）。進めた後の時刻を返す */
export function advance(sim, t, src, pow, max = 4) {
  const n = Math.min(max, Math.max(1, Math.ceil(sim / H - 1e-6))),
    d = Math.min(H, sim / n);
  for (let q = 0; q < n; q++) {
    step(d, t, src, pow);
    t += d;
  }
  return t;
}
