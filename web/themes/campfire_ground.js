/* 焚き火（CAMPFIRE）07 の河原の奥：見本の岸より奥の地面を、地面の平面として遠近法で描く（2026-12-05 夜 作者
   「地面がパターンになっているので自然に」「壁みたいに見えるから奥行き感のあるように」「焚き火の光の届く距離を計算」）。
   ・地面の模様：見本の写真の河原から小石の切れ端を何百枚も取り、ふちをぼかして重ね、継ぎ目の無いくり返しの絵（TEX）を作る。
     切れ端は場所・大きさ・左右の向きを毎回変えるので、同じ並びが目につかない。遠くの行は縮めた絵（MIP）から引いて、ざらつかせない。
   ・遠近法：消失点の行 yh を伸ばした地面の奥の端より少し上に置き、行ごとに「1 マスが何 px か」を (y − yh) に比例させる。
     縦の縮み（横に対する縦の割合）は (y − yh) / F。F は、見本の岸の所の縮み（約 0.32）と、つなぎ目でそろうように決める。
   ・焚き火の光：地面の点ごとに、炎の真ん中（高さ hL）からの距離 d で、照らす強さ E ＝ hL / (d² + hL²)^1.5（距離の 2 乗で弱まり、
     斜めに当たるほど弱い）。強さは炎の勢い（PC 全体の CPU で変わる）に比例する。見本の岸の、薪の左右の所の明るさを 1 とし、
     それより暗い所は夜の暗さを重ね、明るい所（焚き火の近く）は橙の光を足す。届く距離は炎が強いほど伸びる。 */
import { off } from './kit.js';

const T = 512, // 模様の絵の大きさ（くり返しの 1 枚）
  VANISH = 0.16, // 消失点の行を、地面の奥の端より窓の高さの何割上に置くか（小さいほど奥が詰まって遠く見える）
  BANKSQ = 0.32, // 見本の岸の所の縦の縮み（横に対する縦の割合。見本の写真から見積もった値）
  AMB = 0.28; // 焚き火の光が届かない所の明るさ（月明かり）
const mk = off;
const sstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
let TEX = null;
/* 模様の絵と、縮めた絵（1/2・1/4・1/8）を作る。bg＝見本の写真（BOX の範囲）、land＝岸の手前の河原の帯 */
function buildTex(bg, land) {
  const c = mk(T, T),
    g = c.getContext('2d');
  // 下地：河原の帯をぼかして広げる（切れ端のすき間が黒く抜けないように）
  g.filter = 'blur(8px)';
  g.drawImage(land, 0, 0, land.width, land.height, -30, -30, T + 60, T + 60);
  g.filter = 'none';
  let seed = 11;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // 切れ端を取る所（見本の写真の中の座標から BOX の左上を引いた値）・岸の小石の大きさへそろえる倍率・選ばれやすさ・
  // その所の縦のつぶれ（写真は斜めから見ているので小石が縦につぶれて写る。模様は真上から見た形に戻して作り、遠近法でつぶし直す）
  const SRC = [
    [land, 0, 0, land.width, land.height, 1, 5, BANKSQ],
    [bg, 10, 703, 820, 803, 1 / 1.3, 4, 0.6], // 手前の河原（小石が大きく写っているので縮める）
    [bg, 0, 493, 150, 613, 0.85, 1, 0.36], // 岸の左
    [bg, 690, 493, 832, 613, 0.85, 1, 0.36] // 岸の右
  ];
  const wsum = SRC.reduce((a, s) => a + s[6], 0),
    tmp = mk(200, 200),
    tg = tmp.getContext('2d');
  for (let n = 0; n < 2200; n++) {
    let q = r() * wsum,
      k = 0;
    while (q > SRC[k][6]) q -= SRC[k++][6];
    const [img, x0, y0, x1, y1, sc, , sq] = SRC[k],
      pw = Math.round(36 + r() * 80),
      ph = Math.round(pw * (0.7 + r() * 0.5)),
      sw = pw / sc,
      sh = (ph * sq) / sc;
    if (sw > x1 - x0 || sh > y1 - y0) continue;
    const sx = x0 + r() * (x1 - x0 - sw),
      sy = y0 + r() * (y1 - y0 - sh);
    tg.setTransform(1, 0, 0, 1, 0, 0);
    tg.globalCompositeOperation = 'copy';
    tg.drawImage(img, sx, sy, sw, sh, 0, 0, pw, ph);
    tg.globalCompositeOperation = 'destination-in';
    tg.setTransform(1, 0, 0, ph / pw, 0, 0);
    const gr = tg.createRadialGradient(pw / 2, pw / 2, 0, pw / 2, pw / 2, pw / 2);
    gr.addColorStop(0, 'rgba(0,0,0,1)');
    gr.addColorStop(0.55, 'rgba(0,0,0,1)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    tg.fillStyle = gr;
    tg.fillRect(0, 0, pw, pw);
    const x = r() * T,
      y = r() * T,
      flip = r() < 0.5;
    for (const dx of [-T, 0, T])
      for (const dy of [-T, 0, T]) {
        const cx = x + dx,
          cy = y + dy;
        if (cx + pw / 2 < 0 || cx - pw / 2 > T || cy + ph / 2 < 0 || cy - ph / 2 > T) continue;
        g.save();
        g.translate(cx, cy);
        if (flip) g.scale(-1, 1);
        g.drawImage(tmp, 0, 0, pw, ph, -pw / 2, -ph / 2, pw, ph);
        g.restore();
      }
  }
  // 明るさを、見本の岸の薪の左右の所にそろえる
  const mean = (img, sx, sy, sw, sh) => {
    const m = mk(8, 8),
      mg = m.getContext('2d', { willReadFrequently: true });
    mg.drawImage(img, sx, sy, sw, sh, 0, 0, 8, 8);
    const d = mg.getImageData(0, 0, 8, 8).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += d[i] * 0.3 + d[i + 1] * 0.55 + d[i + 2] * 0.15;
    return s / 64;
  };
  const ref = (mean(bg, 98, 478, 100, 35) + mean(bg, 638, 478, 100, 35)) / 2,
    ratio = Math.min(2, Math.max(0.5, ref / Math.max(1, mean(c, 0, 0, T, T))));
  const out = mk(T, T),
    og = out.getContext('2d');
  og.filter = `brightness(${ratio.toFixed(3)})`;
  og.drawImage(c, 0, 0);
  const mips = [out];
  for (let L = 1; L < 4; L++) {
    const p = mips[L - 1],
      m = mk(p.width / 2, p.height / 2),
      mg = m.getContext('2d');
    mg.imageSmoothingQuality = 'high';
    mg.drawImage(p, 0, 0, m.width, m.height);
    mips.push(m);
  }
  return { mips, pats: null };
}

const cache = { key: '', c: null },
  lmD = mk(72, 36),
  lmW = mk(72, 36),
  dD = lmD.getContext('2d'),
  dW = lmW.getContext('2d'),
  iD = dD.createImageData(72, 36),
  iW = dW.createImageData(72, 36);

/* 伸ばした地面（窓の y GY〜YB）を描き、焚き火の光を重ねる。G＝fit の結果、CX・BASEY＝炎の根元の窓の座標、
   flameH＝炎の光の真ん中の高さ（px）、pow＝炎の勢い（ふだん 0.55〜1.4）。bg・land が読めていないときは何もしない */
export function drawGround(ctx, G, bg, land, CX, BASEY, flameH, pow) {
  if (!bg || !land || G.YB - G.GY < 2) return;
  if (!TEX) TEX = buildTex(bg, land);
  const feather = 22 * G.s,
    y1 = Math.min(G.h, G.YB + feather),
    H = y1 - G.GY,
    yh = G.GY - VANISH * G.h,
    F = (G.YB - yh) / BANKSQ,
    A = (1.35 * G.s) / (G.YB - yh), // 1 マス（模様の 1 px）が窓の何 px か ＝ A × (y − yh)。岸では見本と同じ縮尺
    dpr = Math.abs(ctx.getTransform().a) || 1;
  const key = [G.w, G.h, G.GY, G.YB, CX, dpr].map(v => Math.round(v * 10)).join(',');
  if (cache.key !== key) {
    cache.key = key;
    const W = Math.max(1, Math.ceil(G.w * dpr)),
      Hd = Math.max(1, Math.ceil(H * dpr)),
      c = cache.c && cache.c.width === W && cache.c.height === Hd ? cache.c : mk(W, Hd),
      g = c.getContext('2d');
    cache.c = c;
    if (!TEX.pats) TEX.pats = TEX.mips.map(m => g.createPattern(m, 'repeat'));
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, Hd);
    for (let j = 0; j < Hd; j++) {
      const y = G.GY + (j + 0.5) / dpr,
        dy = y - yh,
        md = A * dy * dpr; // 模様の 1 px が画面の何ドットか
      let L = 0;
      while (L < 3 && md * 2 ** L < 0.75) L++;
      const sc = md * 2 ** L,
        mv = (sc * dy) / F, // 縦は奥ほど詰まる
        v = F / (A * dy) / 2 ** L; // 奥へ進んだ距離（模様の行）
      const p = TEX.pats[L];
      p.setTransform(new DOMMatrix([sc, 0, 0, mv, CX * dpr, j + 0.5 - mv * v]));
      g.fillStyle = p;
      g.fillRect(0, j, W, 1);
    }
    // 奥の端は川の岸へ、手前の端は見本の河原へ、ぼかしてなじませる
    g.globalCompositeOperation = 'destination-in';
    const gr = g.createLinearGradient(0, 0, 0, Hd);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(Math.min(0.5, (3 * G.s * dpr) / Hd), 'rgba(0,0,0,1)');
    gr.addColorStop(Math.max(0, (G.YB - G.GY - feather * 0.3) / H), 'rgba(0,0,0,1)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, Hd);
  }
  ctx.drawImage(cache.c, 0, G.GY, G.w, H);

  // 焚き火の光（地面の平面の上での距離から計算する。単位は「目の高さ＝1」）
  const zf = F / Math.max(1, BASEY - yh), // 炎の根元までの奥行き
    hL = (flameH * zf) / F, // 炎の光の真ん中の高さ
    E = (x, y) => {
      const z = F / (y - yh),
        X = ((x - CX) * z) / F,
        dz = z - zf;
      return hL / Math.pow(X * X + dz * dz + hL * hL, 1.5);
    },
    Eref = (E(CX - 260 * G.s, G.YB) + E(CX + 260 * G.s, G.YB)) / 2, // 見本の岸の、薪の左右の所の明るさ（これを 1 とする）
    k = (Math.max(0.2, pow) / 0.85) * (1 - AMB);
  const dd = iD.data,
    dw = iW.data,
    LW = 72,
    LH = 36,
    gh = G.YB - G.GY;
  for (let j = 0, q = 0; j < LH; j++) {
    const y = G.GY + ((j + 0.5) / LH) * gh,
      fade = 1 - sstep(G.YB - feather, G.YB, y); // つなぎ目では見本の明るさのまま
    for (let i = 0; i < LW; i++, q += 4) {
      const L = AMB + (k * E(((i + 0.5) / LW) * G.w, y)) / Eref;
      dd[q] = 5;
      dd[q + 1] = 4;
      dd[q + 2] = 6;
      dd[q + 3] = Math.round(Math.min(1, Math.max(0, 1 - L)) * 0.93 * fade * 255);
      dw[q] = 255;
      dw[q + 1] = 138;
      dw[q + 2] = 52;
      dw[q + 3] = Math.round(Math.min(0.4, Math.max(0, (L - 1) * 0.35)) * fade * 255);
    }
  }
  dD.putImageData(iD, 0, 0);
  dW.putImageData(iW, 0, 0);
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(lmD, 0, G.GY, G.w, gh);
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(lmW, 0, G.GY, G.w, gh);
  ctx.restore();
}
