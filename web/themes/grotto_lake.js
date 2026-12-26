/* GROTTO（中の名前は rain）の写真の洞窟と水面・透明なしずく（07 と 10 で使う）。
   2026-12-07 作者「この画像を採用する。落ちてくる水は画像に合わせ透明なしずく。線で描かない。落ちたらミルククラウンを描き、
   真ん中に水柱が立つ。詳細な計算が必要な部分はしっかりと演算処理して。天井のグローワームと水面の反射は CPU の使用率などに連動」。
   絵は design/grotto/src.webp を tools/grotto_cut.py で切り分けたもの（web/themes/grotto/）。
   - 洞窟（bg.webp）は水面より上だけ。水面は、見本の写真と同じ向きのカメラ（縦の画角 50°、水面から CAM_H の高さ）で、
     画素ごとに「波の傾き → 反射した向き → 写真のその場所の色」を計算して描く（写真の洞窟とグローワームが、波で揺れて映る）
   - 波は波の方程式（∂²h/∂t² = c²∇²h − 減衰）を CELL 四方のます目で 1/40 秒ずつ解く。しずくが着いた所をへこませると輪が広がり、
     輪どうしは干渉する。ふちは吸収層ではね返さない
   - しずく：鍾乳石の先でふくらみ、離れて重力で落ちる（自由落下）。水面に着くとミルククラウン（冠）が立ち、冠の先から小さな玉が
     放物線で飛び、真ん中から水柱（ワージントン・ジェット）が立って先の玉が落ち、もう一度小さな波紋になる。どれも線では描かず、
     透明な水として（ふちの屈折の暗さ・底に集まる光・上の照り返し）塗る */
import { loadFor } from '../core/themeload.js';
import { ctx } from '../core/draw.js';
import { C, rgba, off } from './kit.js';
import { SW, SH, HY, FORE, GLOW, TIPS, STAL } from './grotto/glow.js';
export { SW, SH, HY, GLOW, TIPS, STAL };

export const G = 9.8, // 重力
  CAM_H = 0.35, // カメラの高さ（m）。写真は水面すれすれから見上げている
  FPH = SH / 2 / Math.tan((25 * Math.PI) / 180), // 写真の焦点距離（写真の px。縦の画角 50°）
  EX = 1; // しずく・冠・柱の大きさの誇張（2026-12-07 夜作者「水滴をもっともっと小さく」で 2.6 → 1。本物の大きさ。手前でも画面で 1〜2px）

/* ---------- 絵 ---------- */
const IMG = {};
let imgFail = false;
if (typeof Image !== 'undefined')
  for (const n of ['bg', 'fore', 'stal']) {
    const im = new Image();
    im.onload = () => (IMG[n] = im);
    im.onerror = () => (imgFail = true);
    loadFor('rain', im, new URL(`./grotto/${n}.webp`, import.meta.url).href);
  }
export const ready = () => !!(IMG.bg && IMG.fore && IMG.stal);
export const failed = () => imgFail;
export const stalImg = () => IMG.stal;

/* 写真 → 画面。s＝倍率、ox・oy＝写真の左上の画面の場所 */
export function view(s, ox, oy) {
  return { s, ox, oy, X: x => ox + x * s, Y: y => oy + y * s };
}
/* 洞窟の上の方を暗く（2026-12-07 夜作者「上の鍾乳石は明るくて浮いて見える」）。写真の y での黒の重ね（sRGB の割合）。
   映り込みの元（baseLin）にも同じ暗さを掛ける */
const DIM_Y = 420,
  DIM_A = 0.55;
const dimAt = y => DIM_A * Math.pow(Math.max(0, 1 - y / DIM_Y), 1.4);
/* 手前の左の岸を沈める（2026-12-07 夜作者「手前も明るすぎる」）。左下ほど暗い（写真の座標で） */
function shoreShade(g) {
  const r = g.createRadialGradient(0, FORE[3], 0, 0, FORE[3], 560);
  r.addColorStop(0, 'rgba(0,2,5,.5)');
  r.addColorStop(0.55, 'rgba(0,2,5,.3)');
  r.addColorStop(1, 'rgba(0,2,5,0)');
  g.fillStyle = r;
  g.fillRect(0, 330, 560, FORE[3] - 330);
}
/* 暗さを写真の大きさで 1 度だけ焼き込んだ絵（描くたびに重ねると重い） */
let BAKED = null;
function baked() {
  if (BAKED) return BAKED;
  const bg = off(SW, HY),
    g = bg.getContext('2d');
  g.drawImage(IMG.bg, 0, 0);
  const t = g.createLinearGradient(0, 0, 0, DIM_Y);
  for (let k = 0; k <= 8; k++) t.addColorStop(k / 8, `rgba(0,2,5,${dimAt((k / 8) * DIM_Y).toFixed(3)})`);
  g.fillStyle = t;
  g.fillRect(0, 0, SW, DIM_Y);
  shoreShade(g);
  const fw = FORE[2] - FORE[0],
    fh = FORE[3] - FORE[1],
    fo = off(fw, fh),
    f = fo.getContext('2d');
  f.drawImage(IMG.fore, 0, 0, fw, fh);
  f.globalCompositeOperation = 'source-atop'; // 岩だけを暗く（透明な所＝水はそのまま）
  f.translate(-FORE[0], -FORE[1]);
  shoreShade(f);
  // 07 用：水の下の岸を、写真の左のふちと下へ向かって溶かしたもの（07 は写真のまわりに洞を描くので、岸の板の左と下の
  // まっすぐなふちが黒い四角に見えていた。2026-12-08）
  const fade = off(fw, fh),
    f2 = fade.getContext('2d');
  f2.drawImage(fo, 0, 0);
  f2.globalCompositeOperation = 'destination-in';
  const fx = f2.createLinearGradient(0, 0, 160, 0);
  fx.addColorStop(0, 'rgba(0,0,0,0)');
  fx.addColorStop(1, 'rgba(0,0,0,1)');
  f2.fillStyle = fx;
  f2.fillRect(0, 0, fw, fh);
  const fy = f2.createLinearGradient(0, 8, 0, fh);
  fy.addColorStop(0, 'rgba(0,0,0,1)');
  fy.addColorStop(0.35, 'rgba(0,0,0,0.55)');
  fy.addColorStop(1, 'rgba(0,0,0,0)');
  f2.fillStyle = fy;
  f2.fillRect(0, 0, fw, fh);
  return (BAKED = { bg, fo, fade });
}
/* ---------- まわりの高い洞 ----------
   2026-12-07 深夜作者「このぐらい目線を高くして洞窟の天井の高さを出す。左の岩はもっと小さくする。遠近感。高さを出す」。
   07 は写真を引いて（窓の幅より小さく）水平線を窓の半分ほどに下げ、写真のまわり（左右 EXM・上 EXT の写真の px）に、写真と同じ
   カメラで見た高い洞を描き足す。洞は水面から立ち上がる楕円の筒（左の壁まで SUR_L m、右へ SUR_R m、天井の高さ SUR_H m）で、
   岩肌は光線を筒に当てて画素ごとに描く（surroundRock）。天井と壁にはグローワームを置き、距離で
   大きさと明るさを決める（飾り。明るさは PC の CPU に合わせ、色は基本色の色相）。写真のふちには、ごつごつした線で岩がかぶさる */
/* 2026-12-08 作者「奥の岩から連続性がない。視点をもう少し上げて、天井を高くする。奥行き感をもっと出す」で、まわりを広げ
   （EXM 300 → 450・EXT 430 → 620。写真が小さく＝遠くに見える）、天井を 11 → 16 m に。岩のふちの近くは写真の岩を折り返して続ける */
/* 12-08 午後作者「中央の開口部をもう少し広く、手前から奥まで遠近感。奥の天井が低く見える。大きな洞窟の中にいるような壮大なスケールで」で、
   開口部を広く（EXM 450 → 380 で写真を大きく、右の壁の張り出しを浅く、上の角を丸くしてドームのアーチに）、水平線を下げて（0.6 → 0.66）
   アーチの上に高い天井を見せ、まわりの洞を広く高く（左右 8 m・天井 30 m。岩肌のきめが細かく＝大きく見える） */
export const EXM = 380,
  EXT = 900,
  FEA = 110; // 岩が写真のふちへかぶさる深さのいちばん深い所（写真の px）
/* 2026-12-08 昼作者「テーマをいじるたびに右側が薄くなり左がせりだしてくる。メモのように、ある程度奥まで続いているイメージを
   ちゃんと維持して」（メモ＝水面から立ち上がる左右そろったアーチの奥に、洞が続いている絵）。写真は左に壁があり右が暗い穴なので、
   右にも写真の左の壁を写した岩の壁を、下ほど張り出すように立てて（edgeR・ARCH_X）、窓の中で左右そろったアーチにする。
   右の壁を近くに（SUR_R 6.5 → 4。遠くて暗く薄かった）。
   ※ この形（左右の壁が水面まで下りてきて、真ん中の奥に洞が続くアーチ）は今後の手直しでも崩さないこと */
const SUR_L = 8,
  SUR_R = 8,
  SUR_H = 30;
const ARCH_X = 660; // アーチの真ん中（写真の px）。写真の左の壁（水面で x≈270）と右の壁（水面で x≈1050）の中ほど
/* 画面の点の向き → 筒に当たる所 [x, y, z, 距離]（当たらなければ null） */
function vaultHit(K, X, Y) {
  const [dx, dy, dz] = ray(K, X, Y),
    A = dx < 0 ? SUR_L : SUR_R,
    qa = (dx * dx) / (A * A) + (dy * dy) / (SUR_H * SUR_H),
    qb = (2 * CAM_H * dy) / (SUR_H * SUR_H),
    qc = (CAM_H * CAM_H) / (SUR_H * SUR_H) - 1,
    D = qb * qb - 4 * qa * qc;
  if (D < 0) return null;
  const t = (-qb + Math.sqrt(D)) / (2 * qa),
    y = CAM_H + dy * t;
  if (y < 0) return null;
  return [dx * t, y, dz * t, t * Math.sqrt(dx * dx + dy * dy + dz * dz)];
}
/* 岩のふち（写真の px）：左・右・上の岩が写真へかぶさる深さ。ごつごつ折れる線（尾根型のノイズを 2 段）にする
   （2026-12-08 作者「両サイドの岩のかたちをもう少し岩っぽくして、なんかぼやけてる」。前は写真のふちを FEA px で溶かしていた） */
const jag = (t, sd) => {
  const r = 1 - Math.abs(2 * wn(t, sd) - 1),
    r2 = 1 - Math.abs(2 * wn(t * 3.1 + 5, sd + 7) - 1);
  return 0.7 * r * r + 0.3 * r2;
};
// 左は写真のいちばん左の明るい岩の柱（幅 60px ほど）をかならず覆う（折り返すと柱が 2 倍の幅の縦の筋に見えるため）
const edgeL = y => 64 + FEA * 0.8 * jag(y / 95, 3),
  // 右は下ほど張り出す壁（水面で写真の右から約 200px、上ではふちだけ）。アーチの右の脚
  edgeR = y => 20 + 90 * Math.pow(Math.min(1, Math.max(0, y / HY)), 1.7) + FEA * 0.55 * jag(y / 80, 41),
  // 上は、ところどころ垂れた岩の先。左右の上の角は丸く下ろして、両側の壁へつなぐ（ドームのようなアーチの肩）
  edgeT = x =>
    FEA * (0.12 + 0.6 * jag(x / 70, 77) + 0.35 * Math.pow(jag(x / 23, 91), 6)) +
    190 * Math.pow(Math.max(0, (Math.abs(x - ARCH_X) - 230) / 430), 2);
/* 岩の中ほど 0 より大きい（ふちから写真の px で何 px 内側か）。写真の側は負 */
const rockIn = (x, y) => Math.max(edgeL(y) - x, x - (SW - edgeR(y)), edgeT(x) - y);
/* 岩のふちの線（写真の px の点の列。左・右・上。窓の中で写真の側だけに描く飾りの層を切り抜くのに使う） */
let EDGES = null;
export function rockEdges() {
  if (EDGES) return EDGES;
  const L = [],
    R = [],
    T = [];
  for (let y = -EXT; y <= HY + 4; y += 6) (L.push([edgeL(y), y]), R.push([SW - edgeR(y), y]));
  for (let x = -EXM; x <= SW + EXM; x += 6) T.push([x, edgeT(x)]);
  return (EDGES = { L, R, T });
}
/* セルのノイズ（いちばん近い点までの距離 f1 と 2 番目 f2） */
function worley(x, z) {
  const i0 = Math.floor(x),
    j0 = Math.floor(z);
  let f1 = 9,
    f2 = 9;
  for (let j = j0 - 1; j <= j0 + 1; j++)
    for (let i = i0 - 1; i <= i0 + 1; i++) {
      const dx = i + hn(i, j + 913) - x,
        dz = j + hn(i + 517, j) - z,
        r = Math.sqrt(dx * dx + dz * dz);
      if (r < f1) ((f2 = f1), (f1 = r));
      else if (r < f2) f2 = r;
    }
  return [f1, f2];
}
/* 写真（暗さを焼き込んだもの）の画素と、1/16 に縮めてぼかした色（tint。岩肌の色を近くの写真に寄せる） */
let PHX = null;
function photoPx() {
  if (PHX) return PHX;
  const bg = baked().bg,
    d = bg.getContext('2d').getImageData(0, 0, SW, HY).data,
    tw = Math.ceil(SW / 16),
    th = Math.ceil(HY / 16),
    t = new Float32Array(tw * th * 3),
    n = new Float32Array(tw * th);
  for (let y = 0; y < HY; y++)
    for (let x = 0; x < SW; x++) {
      const q = (y >> 4) * tw + (x >> 4),
        o = (y * SW + x) * 4;
      t[q * 3] += d[o];
      t[q * 3 + 1] += d[o + 1];
      t[q * 3 + 2] += d[o + 2];
      n[q]++;
    }
  for (let q = 0; q < tw * th; q++) for (let c = 0; c < 3; c++) t[q * 3 + c] /= n[q] || 1;
  // ぼかす（3 回、となりと平均）
  for (let r = 0; r < 3; r++) {
    const s = t.slice();
    for (let y = 0; y < th; y++)
      for (let x = 0; x < tw; x++)
        for (let c = 0; c < 3; c++) {
          let a = 0,
            k = 0;
          for (let j = -1; j <= 1; j++)
            for (let i = -1; i <= 1; i++) {
              const xx = x + i,
                yy = y + j;
              if (xx >= 0 && yy >= 0 && xx < tw && yy < th) ((a += s[(yy * tw + xx) * 3 + c]), k++);
            }
          t[(y * tw + x) * 3 + c] = a / k;
        }
  }
  return (PHX = { d, tint: { w: tw, d: t } });
}
/* 岩肌（写真の座標 ×k の絵。1 度だけ）。光線を筒に当てて、当たった所の凹凸の高さ（大きなこぶ・割れた地層の段・細かな肌）を
   画素ごとに出し、その傾きに斜めの光を当てて陰影を付ける。割れ目は黒い筋、濡れた所は青白く光る。岩のふちには写真の上へ落ちる影 */
/* 細かさの段（写真の 1px あたり何画素で作るか）。窓の倍率 k より細かい段のうち最小のもの。ドラッグ中に作り直さないよう段に分ける */
const TIERS = [0.12, 0.5, 0.75, 1];
const tierOf = k => TIERS.find(t => t >= k * 0.95) || TIERS[TIERS.length - 1];
/* 岩肌の絵を作る手順（写真の座標 ×t の絵）。1 行ごとに yield するので、少しずつ進められる */
function* rockJob(t) {
  const K = camPhoto(),
    w = Math.ceil((SW + 2 * EXM) * t),
    h = Math.ceil((HY + EXT) * t),
    u = 1 / t, // 1 画素 = 写真の u px
    lo = off(w, h),
    g = lo.getContext('2d'),
    im = g.createImageData(w, h),
    d = im.data,
    HT = new Float32Array(w * h).fill(NaN), // 凹凸の高さ（岩でない所は NaN）
    CR = new Float32Array(w * h), // 割れ目の濃さ
    FD = new Float32Array(w * h), // 遠さの暗さ
    PM = new Float32Array(w * h), // 1 画素が壁の上で何 m か
    IN = new Float32Array(w * h), // ふちから内側へ何 px
    MI = new Int32Array(w * h).fill(-1), // 折り返した写真の画素の番号
    MW = new Float32Array(w * h), // 折り返した写真の重み
    { d: PH, tint } = photoPx();
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = (i + 0.5) * u - EXM,
        y = (j + 0.5) * u - EXT,
        aL = edgeL(y) - x,
        aR = x - (SW - edgeR(y)),
        aT = edgeT(x) - y,
        ri = Math.max(aL, aR, aT),
        p = j * w + i;
      IN[p] = ri;
      if (ri < 0) continue;
      // 写真の岩を、ふちの線で折り返して続ける（ふちで色も肌も切れ目なくつながる）。少しゆがめて鏡のように見せない。
      // どこまで続けるかは場所ごとにむらを付け、上は鍾乳石が逆さに見えないよう浅く
      // 折り返しの軸は、ふちではごつごつした線、少し内側からはまっすぐな線（ごつごつした線のまま折り返すと、行ごとに横へずれて
      // 岩肌が横に引きずったように見える）。左右は外へ行くほど上の岩を写す（ふちを軸に左右対称の顔のような形に見えないように）
      const jit = Math.min(1, ri / 50),
        sm = sstep(0, 40, ri),
        ax = (e, s) => e + (s - e) * sm;
      let mx, my, reach;
      if (aT >= aL && aT >= aR) ((mx = x + 20 * jit * (wn(y / 45, 13) - 0.5)), (my = 2 * ax(edgeT(x), FEA * 0.4) - y), (reach = 0.45));
      else if (aL >= aR)
        ((mx = 2 * ax(edgeL(y), 64 + FEA * 0.4) - x), (my = y - 0.45 * ri * sm + 30 * jit * (wn(x / 50, 17) - 0.5)), (reach = 1));
      // 右の壁は、写真の左の壁を ARCH_X で左右に写す（明るい岩肌の向かいの壁に見える。少しゆがめ、高さをずらして鏡に見せない）
      else
        ((mx = Math.abs(2 * ARCH_X - x + 40 * (wn(y / 60, 19) - 0.5))),
          (my = y - 30 - 0.25 * ri * sm + 30 * jit * (wn(x / 50, 23) - 0.5)),
          (reach = 1.4));
      const th = reach * (110 + 220 * fbm(x / 110 + 3, y / 110 + 8)),
        wm = 1 - sstep(th - 25, th + 25, ri);
      const cx = Math.min(SW - 1, Math.max(0, mx | 0)),
        cy = Math.min(HY - 1, Math.max(0, my | 0));
      MI[p] = cy * SW + cx;
      MW[p] = wm;
      const P = vaultHit(K, x, y);
      if (!P) continue;
      const [X, Y, Z, T] = P,
        A = X < 0 ? SUR_L : SUR_R,
        s = Math.atan2(Y / SUR_H, X / A) * 7, // 筒の断面に沿った長さ（m ほど）
        det = Math.exp(-T / 9), // 遠い所は細かな肌を省く（ちらつかないように）
        big = 1 - Math.abs(2 * fbm(Z / 2.2 + 3, s / 1.7) - 1), // 大きなこぶ（尾根型）
        // 割れた岩の塊（セルの真ん中が盛り上がり、セルのさかいが割れ目）。横長のセルを大きくゆがめる
        wz = Z / 1.5 + 1.4 * fbm(s / 1.3, Z / 2.5),
        ws = s / 0.6 + 1.6 * fbm(Z / 1.8 + 5, s / 1.6),
        [f1, f2] = worley(wz, ws),
        blk = sstep(0, 0.3, f2 - f1) * (1.1 - 0.5 * f1),
        crag = 1 - Math.abs(2 * fbm(Z / 0.45 + 31, s / 0.35) - 1), // とがった細かな稜（尾根型）
        [g1, g2] = worley(wz * 3.3 + 9, ws * 3.3 + 4), // 小さな欠け
        chip = sstep(0, 0.2, g2 - g1) * (1 - 0.5 * g1),
        fine = (fbm(Z * 9 + 11, s * 9) - 0.5) * det,
        gate = sstep(0.42, 0.62, fbm(Z / 2.2 + 70, s / 1.6)); // 割れ目はところどころだけ
      HT[p] = 0.14 * blk + 0.42 * big + 0.28 * crag * crag * (0.4 + 0.6 * det) + 0.14 * chip * det + 0.1 * fine;
      CR[p] = (1 - sstep(0.01, 0.05, f2 - f1)) * gate * (0.3 + 0.2 * det) + (1 - sstep(0.015, 0.05, g2 - g1)) * 0.3 * det * (1 - gate);
      PM[p] = (T * u) / FPH;
      // 遠さ・天井の暗さと、大きなむら（明かりの届かない所）
      FD[p] = Math.exp(-T / 30) * (1 - 0.8 * sstep(SUR_H * 0.3, SUR_H, Y)) * (0.25 + 0.75 * sstep(0.25, 0.75, fbm(Z / 6 + 90, s / 3.5)));
    }
    yield;
  }
  const BA = 0.22; // 凹凸の高さ（m。HT の 1 が何 m か）
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const p = j * w + i,
        o = p * 4,
        ri = IN[p],
        hv = HT[p];
      if (ri < 0) continue;
      // 折り返した写真の色と、その場所の写真のおおよその色（岩肌の色をそれに寄せる）
      const mi = MI[p],
        wm = MW[p],
        mo = mi * 4,
        ti = ((((mi / SW) | 0) >> 4) * tint.w + ((mi % SW) >> 4)) * 3,
        far = 1 - 0.5 * sstep(0, 600, ri); // 写真から離れるほど暗く（高く遠い所）
      if (hv !== hv) {
        d[o] = PH[mo] * far;
        d[o + 1] = PH[mo + 1] * far;
        d[o + 2] = PH[mo + 2] * far;
        d[o + 3] = 255 * Math.min(1, ri / u + 0.5) * wm;
        continue;
      }
      const L = HT[i > 0 ? p - 1 : p],
        R = HT[i < w - 1 ? p + 1 : p],
        U = HT[j > 0 ? p - w : p],
        D2 = HT[j < h - 1 ? p + w : p],
        gain = BA / (2 * PM[p]), // 壁の上の m あたりの傾き
        gx = ((R === R ? R : hv) - (L === L ? L : hv)) * gain,
        gy = ((D2 === D2 ? D2 : hv) - (U === U ? U : hv)) * gain,
        // 光は左上の奥（写真の洞の明かり）から。面の向き (-gx, -gy, 1) との内積
        nl = 1 / Math.sqrt(gx * gx + gy * gy + 1),
        lam = Math.max(0, (gx * 0.55 + gy * 0.45 + 0.7) * nl),
        rim = sstep(0, 5, ri) * (1 - 0.6 * sstep(0, 3, ri) * (1 - sstep(3, 10, ri))), // ふちのすぐ内側は少し明るい縁
        ao = 0.35 + 0.65 * hv, // くぼみは暗く
        cr = Math.min(1, CR[p]),
        v = (0.03 + 0.97 * Math.pow(lam, 2.4) * ao) * FD[p] * (1 - 0.9 * cr) * (0.75 + 0.25 * rim),
        wet = Math.pow(lam, 16) * 0.35 * FD[p] * (1 - cr), // 濡れた照り（青白く）
        a = Math.min(1, v * 1.15),
        // 岩肌の色：近くの写真の岩の色（明るさをそろえて）
        tr = tint.d[ti],
        tg = tint.d[ti + 1],
        tb = tint.d[ti + 2],
        tl = Math.max(4, 0.3 * tr + 0.55 * tg + 0.15 * tb),
        kr = 0.55 + 0.45 * Math.min(1.6, tr / tl),
        kg = 0.55 + 0.45 * Math.min(1.6, tg / tl),
        kb = 0.55 + 0.45 * Math.min(1.6, tb / tl),
        pr = 50 * a * kr + 40 * wet + 2, // 写真の岩の暗さに合わせる（前は 76・70・56 で、写真より明るく浮いていた）
        pg = 46 * a * kg + 54 * wet + 3,
        pb = 37 * a * kb + 70 * wet + 5,
        // 折り返した写真にも岩肌の凹凸の陰を少し（奥へ続く面に見えるよう）
        sh = 1 + (far * (0.7 + 0.45 * Math.min(1, lam)) - 1) * sstep(0, 60, ri); // ふちでは写真と同じ明るさ
      d[o] = wm * Math.min(255, PH[mo] * sh) + (1 - wm) * pr;
      d[o + 1] = wm * Math.min(255, PH[mo + 1] * sh) + (1 - wm) * pg;
      d[o + 2] = wm * Math.min(255, PH[mo + 2] * sh) + (1 - wm) * pb;
      d[o + 3] = 255 * Math.min(1, ri / u + 0.5); // ふちは 1 画素でくっきり
    }
    if (j % 4 === 3) yield;
  }
  g.putImageData(im, 0, 0);
  return lo;
}
/* できた岩肌の絵（段ごと）と、作りかけの手順。粗い段（0.12）は最初に一気に作り（数十 ms）、細かい段は 1 フレームに
   BUDGET ms ずつ進める（いつもの窓で約 0.5 秒、2560×1440 の全画面だと数秒ぶんの計算になるため。前の段の絵を映しながら待つ） */
const RKS = new Map(),
  BUDGET = 8;
let JOB = null;
function surroundRock(k) {
  const want = tierOf(k);
  if (!RKS.has(TIERS[0])) {
    const it = rockJob(TIERS[0]);
    let r;
    while (!(r = it.next()).done);
    RKS.set(TIERS[0], r.value);
  }
  if (!RKS.has(want)) {
    if (!JOB || JOB.t !== want) JOB = { t: want, it: rockJob(want) };
    const end = performance.now() + BUDGET;
    let r;
    while (!(r = JOB.it.next()).done && performance.now() < end);
    if (r.done) {
      RKS.set(want, r.value);
      JOB = null;
      for (const t of RKS.keys()) if (t !== want && t !== TIERS[0]) RKS.delete(t); // 古い段は捨てる
    }
  }
  // いま映せる中で、欲しい段にいちばん近い絵
  let best = TIERS[0];
  for (const t of RKS.keys()) if (Math.abs(t - want) < Math.abs(best - want)) best = t;
  return [RKS.get(best), best];
}
/* まわりの洞のグローワーム [x, y, 写真の px の半径, 明るさ]（写真の px。天井ほど多く、群れになる） */
let SURP = null;
function surroundPts() {
  if (SURP) return SURP;
  const K = camPhoto(),
    out = [];
  let s = 23;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 400000 && out.length < 7000; n++) {
    const z = 0.8 + 45 * rnd() * rnd(),
      th = Math.PI * (0.02 + 0.96 * rnd()), // 筒の断面の角度（0＝右の壁の下、π＝左の壁の下）
      x = Math.cos(th) * (th < Math.PI / 2 ? SUR_R : SUR_L),
      y = Math.sin(th) * SUR_H,
      cl = sstep(0.5, 0.78, fbm(z / 2 + th * 3, th * 5 + 11)),
      dn = (0.03 + 0.97 * cl * cl) * (0.2 + 0.8 * sstep(1.5, 7, y));
    if (rnd() > dn) continue;
    const yp = y - 0.03,
      [X, Y, cw] = proj(K, x, yp, z);
    if (cw < 0.3 || X < -EXM || X > SW + EXM || Y < -EXT || Y > HY - 3) continue;
    const o = sstep(0, 8, rockIn(X, Y)); // 岩の上だけ（写真の上には出さない）
    if (o <= 0.02 || rnd() > o) continue;
    const dist = Math.hypot(x, yp - CAM_H, z),
      b = rnd();
    out.push([X, Y, Math.max(0.45, (0.016 * FPH) / dist), Math.min(1, (0.35 + 0.8 * b * b) * Math.exp(-dist / 40)) * o]);
  }
  return (SURP = out);
}
/* グローワームの層（写真の座標 ×k、色ごと） */
const SURG = new Map();
function surroundGlow(k, col) {
  const key = `${k.toFixed(4)}:${col}`;
  let c = SURG.get(key);
  if (c) return c;
  // 色が移る間は 0.3 秒に 1 回だけ作り直す（点が 7000 あるので。ribLayers・decoLayers と同じ）
  const place = k.toFixed(4),
    prev = SURG.get(place),
    tm = performance.now();
  if (prev && tm - prev.t < 300) return prev.c;
  c = off(Math.ceil((SW + 2 * EXM) * k), Math.ceil((HY + EXT) * k));
  const g = c.getContext('2d'),
    sp = glowSprite(col),
    pin = pinSprite(col);
  for (const [x, y, r0, a] of surroundPts()) {
    const r = r0 * k,
      X = (x + EXM) * k,
      Y = (y + EXT) * k;
    if (r > 1.1) {
      g.globalAlpha = a;
      g.drawImage(sp, X - r * HALO, Y - r * HALO, 2 * r * HALO, 2 * r * HALO);
    } else {
      const rr = Math.max(0.9, r * 2.2);
      g.globalAlpha = Math.min(1, a * Math.sqrt((r * 2.2) / rr));
      g.drawImage(pin, X - rr, Y - rr, 2 * rr, 2 * rr);
    }
  }
  if (SURG.size > 8) SURG.clear();
  SURG.set(key, c);
  SURG.set(place, { c, t: tm });
  return c;
}
/* まわりの洞を描く（写真のあとに。岩が写真のふちにかぶさる）。gl＝グローワームの明るさ */
export function drawSurround(V, col, gl) {
  const x0 = V.X(-EXM),
    y0 = V.Y(-EXT);
  const [rk, t] = surroundRock(V.s);
  ctx.drawImage(rk, x0, y0, (rk.width / t) * V.s, (rk.height / t) * V.s);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, gl);
  ctx.drawImage(surroundGlow(V.s, col), x0, y0);
  ctx.restore();
}
/* ---------- 奥へ並ぶ岩の肋（あばら） ----------
   2026-12-08 夜作者「手前から奥まで遠近感」で、まわりの高い洞を横切る岩の張り出し（肋）を、手前から奥へ RIB_Z の奥行きに
   並べる。手前の肋は窓のふちに大きく、奥ほど小さく写真の開口部へ寄っていくので、トンネルのような奥行きになる。光は奥（写真の洞）
   から来るので、肋の手前の面は暗い影になり、奥側のふちだけグローワームの色でかすかに光る。飾り。
   写真の側（岩のふちの内側）には描かない（アーチの形を崩さない） */
const RIB_Z = [9, 13.5, 19, 26.5, 36],
  RIB_T = 0.55, // 壁から内側へ張り出す厚さ（m）
  RIB_D = 0.45; // 奥行き方向の厚さ（m）
const RIBC = new Map();
function ribPath(K, z, inset) {
  const pts = [];
  for (let n = 0; n <= 64; n++) {
    const th = (Math.PI * n) / 64,
      A = (th < Math.PI / 2 ? SUR_R : SUR_L) - inset,
      H = SUR_H - inset,
      x = Math.cos(th) * A,
      y = Math.sin(th) * H;
    const q = proj(K, x, y, z);
    if (q[2] < 0.3) continue;
    pts.push([q[0], q[1]]);
  }
  return pts;
}
/* 肋の内側のふち（ごつごつ。ところどころ鍾乳石が垂れる）の張り出しの厚さ（m） */
const ribT = (th, k) => RIB_T * (0.55 + 0.9 * wn(th * 6 + k * 3.1, k * 1.7 + 2)) + 1.2 * Math.pow(wn(th * 23 + k, k + 9), 8) * Math.sin(th);
function ribEdge(K, z, k) {
  const pts = [];
  for (let n = 0; n <= 480; n++) {
    const th = (Math.PI * n) / 480,
      t = ribT(th, k),
      A = (th < Math.PI / 2 ? SUR_R : SUR_L) - t,
      H = SUR_H - t,
      x = Math.cos(th) * A,
      y = Math.max(0, Math.sin(th) * H);
    const q = proj(K, x, y, z);
    if (q[2] < 0.3) continue;
    pts.push([q[0], q[1]]);
  }
  return pts;
}
function photoCut(g, V, w, h) {
  // 写真の側（3 つの線の内側の重なり）を消す
  const { L, R, T } = rockEdges();
  g.save();
  for (const [pts, ex, ey] of [
    [L, w + 9, null],
    [R, -9, null],
    [T, null, h + 9]
  ]) {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(V.X(x), V.Y(y)) : g.moveTo(V.X(x), V.Y(y))));
    if (ey === null) (g.lineTo(ex, V.Y(pts[pts.length - 1][1])), g.lineTo(ex, V.Y(pts[0][1])));
    else (g.lineTo(V.X(pts[pts.length - 1][0]), ey), g.lineTo(V.X(pts[0][0]), ey));
    g.closePath();
    g.clip();
  }
  g.globalCompositeOperation = 'destination-out';
  g.fillRect(0, 0, w, h);
  g.restore();
}
function ribLayers(V, w, h, col) {
  const key = `${w}:${h}:${V.s.toFixed(4)}:${V.ox.toFixed(1)}:${V.oy.toFixed(1)}:${col}`;
  let L = RIBC.get(key);
  if (L) return L;
  // 注意・危険へ色が移る間（約 0.8 秒）は色が毎フレーム変わる。重い絵なので 0.3 秒は前の絵を使う（rain.js の decoLayers と同じ）
  const place = key.slice(0, key.lastIndexOf(':')),
    prev = RIBC.get(place),
    tm = performance.now();
  if (prev && tm - prev.t < 300) return prev.L;
  const K = camera(V),
    yh = V.Y(HY),
    dark = off(w, h),
    rim = off(w, h),
    gd = dark.getContext('2d'),
    gr = rim.getContext('2d');
  const poly = (g, a, b) => {
    g.beginPath();
    a.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    for (let i = b.length - 1; i >= 0; i--) g.lineTo(b[i][0], b[i][1]);
    g.closePath();
  };
  // 奥から順に（手前の肋が奥の肋を隠す）
  for (let k = RIB_Z.length - 1; k >= 0; k--) {
    const z = RIB_Z[k],
      fog = Math.exp(-z / 30), // 遠いほど、影も光も薄く（空気の遠近）
      out = ribPath(K, z, -0.15),
      inn = ribEdge(K, z, k),
      innB = ribEdge(K, z + RIB_D, k);
    // 奥行きの面（内側のふちの、手前と奥のあいだ）と、手前の面
    gd.fillStyle = `rgba(2,4,7,${0.7 + 0.25 * fog})`;
    poly(gd, inn, innB);
    gd.fill();
    poly(gd, out, inn);
    gd.fill();
    // 肋のふちが、奥の明かりとグローワームでぼんやり照らされる（ぼかした帯。線に見せない）
    const cs = `rgb(${col.join(',')})`;
    gr.save();
    gr.filter = `blur(${Math.max(1.5, 5 * V.s * (14 / z))}px)`;
    gr.strokeStyle = cs;
    gr.lineWidth = Math.max(2, 9 * V.s * (14 / z));
    gr.globalAlpha = 0.05 + 0.13 * fog;
    gr.beginPath();
    innB.forEach(([x, y], i) => (i ? gr.lineTo(x, y) : gr.moveTo(x, y)));
    gr.stroke();
    gr.restore();
    // 奥側のふちに、グローワームが群れて光る（線では描かない）。手前ほど大きく、奥ほど小さく薄い
    const sp = glowSprite(col),
      n = Math.min(inn.length, innB.length);
    for (let i = 1; i < n - 1; i++) {
      const r = wn(i * 1.37 + k * 5.3, k + 0.5),
        c = sstep(0.35, 0.75, wn(i * 0.02 + k * 2.2, k * 3 + 1)); // 群れ（ところどころ濃い）
      if (r > 0.25 + 0.6 * c) continue;
      const t = wn(i * 2.3 + 3, k + 7),
        // ふちから肋の面（外側の壁のほう）へも散らす（並んだ点の列に見せない）
        sc = Math.pow(wn(i * 1.13 + 9, k + 11), 2) * 0.9,
        x = innB[i][0] + (inn[i][0] - innB[i][0]) * t + (out[Math.min(out.length - 1, ((i * out.length) / n) | 0)][0] - inn[i][0]) * sc,
        y = innB[i][1] + (inn[i][1] - innB[i][1]) * t + (out[Math.min(out.length - 1, ((i * out.length) / n) | 0)][1] - inn[i][1]) * sc,
        rr = Math.max(1, 4 * V.s * (14 / z)) * (0.6 + 0.8 * wn(i * 3.1, k + 3));
      gr.globalAlpha = Math.min(1, (0.35 + 0.65 * c) * (0.35 + 0.65 * fog));
      gr.drawImage(sp, x - rr * HALO, y - rr * HALO + rr, 2 * rr * HALO, 2 * rr * HALO);
    }
  }
  // 肋は水平線より上・写真の外だけ
  for (const g of [gd, gr]) {
    photoCut(g, V, w, h);
    g.save();
    g.globalCompositeOperation = 'destination-out';
    g.fillRect(0, yh, w, h - yh);
    g.restore();
  }
  L = { dark, rim };
  if (RIBC.size > 8) RIBC.clear();
  RIBC.set(key, L);
  RIBC.set(place, { L, t: tm });
  return L;
}
/* 肋を描く（まわりの洞のあと、水面の前）。gl＝グローワームの明るさ */
export function drawRibs(V, w, h, col, gl) {
  const L = ribLayers(V, w, h, col);
  ctx.drawImage(L.dark, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, 0.4 + 0.6 * gl);
  ctx.drawImage(L.rim, 0, 0);
  ctx.restore();
}
export function drawCave(V) {
  ctx.drawImage(baked().bg, V.ox, V.oy, SW * V.s, HY * V.s + 0.5);
}
/* 左の岸の、水面より下にはみ出す岩（水の上に重ねる） */
export function drawFore(V, fade = false) {
  ctx.drawImage(baked()[fade ? 'fade' : 'fo'], V.X(FORE[0]), V.Y(FORE[1]), (FORE[2] - FORE[0]) * V.s, (FORE[3] - FORE[1]) * V.s);
}

/* ---------- グローワーム ---------- */
/* グローワームの色：基本色（注意・危険のときはその色）の色相のまま、見本の写真のように鮮やかな青へ（2026-12-07 夜作者
   「グローワームの色はサンプルのように青く」）。基本色を変えれば色相はそれに従う */
const GWC = new Map();
export function gwCol(col) {
  const key = String(col);
  let v = GWC.get(key);
  if (!v) {
    let [r, g, b] = Array.isArray(col) ? col : [1, 3, 5].map(i => parseInt(key.replace('#', '').slice(i - 1, i + 1), 16));
    ((r /= 255), (g /= 255), (b /= 255));
    const mx = Math.max(r, g, b),
      mn = Math.min(r, g, b),
      d = mx - mn;
    let hh = 0;
    if (d > 1e-6) hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hh = Math.round((hh * 60 + 360) % 360) / 360; // 1° 刻み（色が移る間に層を作り直しすぎないように）
    // HSL（彩度 0.95・明るさ 0.58）→ RGB
    const S = 0.95,
      Lq = 0.58,
      q = Lq + S - Lq * S,
      p = 2 * Lq - q,
      f = t => {
        t = (t + 1) % 1;
        return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
      };
    v = [f(hh + 1 / 3), f(hh), f(hh - 1 / 3)].map(x => Math.round(x * 255));
    if (GWC.size > 16) GWC.clear();
    GWC.set(key, v);
  }
  return v;
}
/* 光の点の絵（色ごとに 1 枚。芯は白に近く、まわりは色のにじみ） */
const SPR = new Map();
export function glowSprite(col) {
  const k = String(col);
  let c = SPR.get(k);
  if (!c) {
    c = off(32, 32);
    const g = c.getContext('2d'),
      gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(235,250,255,1)');
    gr.addColorStop(0.06, rgba(col, 1));
    gr.addColorStop(0.24, rgba(col, 0.38));
    gr.addColorStop(0.6, rgba(col, 0.08));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    if (SPR.size > 12) SPR.clear();
    SPR.set(k, c);
  }
  return c;
}
/* 銀河の小さな点の絵（にじみの無い、色の芯だけ） */
const PIN = new Map();
function pinSprite(col) {
  const k = String(col);
  let c = PIN.get(k);
  if (!c) {
    c = off(8, 8);
    const g = c.getContext('2d'),
      gr = g.createRadialGradient(4, 4, 0, 4, 4, 4);
    gr.addColorStop(0, 'rgba(225,248,255,1)');
    gr.addColorStop(0.3, rgba(col, 0.9));
    gr.addColorStop(0.65, rgba(col, 0.25));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 8, 8);
    if (PIN.size > 12) PIN.clear();
    PIN.set(k, c);
  }
  return c;
}
/* 強さの順（強い方から POOL 個はプロセスに使える。残りは飾りの層にまとめて描く） */
/* 写真の点が、まわりの岩（07 で写真にかぶさる所）から m px 以上外か。岩に隠れる鍾乳石の先・グローワームを使わないため */
export const openAt = (x, y, m = 6) => rockIn(x, y) < -m;
// プロセスを置くグローワームは、岩に隠れない所だけ（2026-12-08 昼、右の壁を立てたため）
export const ORDER = GLOW.map((g, i) => i)
  .filter(i => openAt(GLOW[i][0], GLOW[i][1]))
  .sort((a, b) => GLOW[b][2] - GLOW[a][2] || a - b);
export const POOL = 320;
export const glowR = d => 0.9 + Math.min(2.2, d / 85); // 写真の px の半径（にじみを入れた絵の半分の幅は ×HALO）
export const HALO = 2.4;
/* 写真のグローワームのうち奥の口の中のもの（水面に近いほど遠い）は、遠いぶん小さく */
function depthK(x, y) {
  return 1 - 0.55 * sstep(320, HY - 20, y) * sstep(260, 420, x);
}
let GRK = null;
export const gR = i => (GRK || (GRK = GLOW.map(([x, y, d]) => glowR(d) * depthK(x, y))))[i];
/* 飾りのグローワームを、写真の座標 ×k の層に描く（3 つの組に分け、組ごとにまたたかせる） */
export function glowLayers(k, col) {
  const w = Math.ceil(SW * k),
    h = Math.ceil(HY * k),
    sp = glowSprite(col),
    L = [0, 1, 2].map(() => off(w, h));
  const g = L.map(c => c.getContext('2d'));
  for (let j = POOL; j < ORDER.length; j++) {
    const i = ORDER[j],
      [x, y, d] = GLOW[i],
      r = gR(i) * HALO * k,
      gg = g[i % 3];
    gg.globalAlpha = Math.min(1, 0.2 + d / 110);
    gg.drawImage(sp, x * k - r, y * k - r, 2 * r, 2 * r);
  }
  // 奥の洞の天井の面（グローワームの明かりでかすかに。3 つの組に分けて描く）
  const tc = terrainCanvas(col);
  for (const gg of g) {
    gg.globalAlpha = 1 / 3;
    gg.imageSmoothingQuality = 'high';
    gg.drawImage(tc, 0, 0, w, h);
  }
  // 奥の銀河（針の先ほどの点。画面で半径 0.9px より小さくはしない。そのぶん淡く）
  const pin = pinSprite(col);
  galaxy().forEach(([x, y, r0, a], i) => {
    const r = r0 * 2.2 * k,
      rr = Math.max(0.9, r);
    g[i % 3].globalAlpha = Math.min(1, a * Math.sqrt(r / rr));
    g[i % 3].drawImage(pin, x * k - rr, y * k - rr, 2 * rr, 2 * rr);
  });
  return L;
}

/* 奥の銀河：写真の光の群れのまわりに細かい光をちらす（飾り。2026-12-07 夜作者「奥のほうまで美しい銀河のように」）と、
   その奥の大きな洞の天井のグローワーム（farPts()。距離で大きさと明るさが決まる）。[x, y, 写真の px の半径, 明るさ] */
let GAL = null;
export function galaxy() {
  if (GAL) return GAL;
  const out = [];
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
    gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.283 * rnd());
  for (const [x, y, d] of GLOW) {
    const m = 2 + Math.round(d / 35),
      k = depthK(x, y);
    for (let j = 0; j < m; j++) {
      const sx = x + gauss() * (6 + d / 10) * k,
        sy = y + gauss() * (3 + d / 25) * k;
      if (sy < 2 || sy > HY - 8 || rnd() > 0.3 + 0.7 * darkAt(sx, sy)) continue;
      out.push([sx, sy, (0.45 + rnd() * 0.5) * k, 0.3 + rnd() * 0.5]);
    }
  }
  return (GAL = out.concat(farPts()));
}

/* ---------- 奥の地形とグローワーム（3D） ----------
   2026-12-07 夜作者「奥のグローワームが平面的にしか見えない。地形をしっかりと作ってからグローワームを距離に応じてサイズを決めて
   遠近感を出す。もっと大きな洞窟の地底湖というイメージに」。
   写真の暗い奥の口の向こうに、幅 100m 以上・奥行き FZ1 m の大きな洞（口の向こうは天井 3.4m、奥で 12m の大広間、いちばん奥で水面へ
   下りる）を置く。天井には、うねりながら奥へ走る垂れ下がった岩のひだ（カーテン）と、ゆるいでこぼこ。グローワームは天井に（ひだの下の縁ほど密に）置き、写真と同じカメラで
   写し、大きさと明るさは距離で決める（遠いほど小さく暗く、もやで薄れる）。手前のひだに隠れる点は描かない（カメラから点まで光線を
   たどって天井より上を通れば隠れる）。天井そのものも、グローワームの明かりでかすかに照らされた面として描く（terrain()）。
   どれも写真の暗い所だけ（写真の岩の手前には出さない）。[x, y, 写真の px の半径, 明るさ] */
export const FZ0 = 7,
  FZ1 = 260;
const sstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/* 場所のノイズ（0〜1。格子の点ごとに決まった乱数をなめらかにつなぐ） */
function hn(i, j) {
  let h = (i * 374761393 + j * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function wn(x, z) {
  const i = Math.floor(x),
    j = Math.floor(z),
    fx = x - i,
    fz = z - j,
    sx = fx * fx * (3 - 2 * fx),
    sz = fz * fz * (3 - 2 * fz);
  return (1 - sz) * ((1 - sx) * hn(i, j) + sx * hn(i + 1, j)) + sz * ((1 - sx) * hn(i, j + 1) + sx * hn(i + 1, j + 1));
}
const fbm = (x, z) => 0.6 * wn(x, z) + 0.3 * wn(x * 2.1 + 17, z * 2.1 + 5) + 0.1 * wn(x * 4.3 + 3, z * 4.3 + 29);
/* 天井の高さ（m）。0 以下は壁か水面 */
function ceil(x, z) {
  const xc = 8 + 0.1 * z,
    wd = Math.min(75, 24 + 0.32 * z),
    u = (x - xc) / wd;
  if (u <= -1 || u >= 1) return 0;
  // 口の向こうは低く（3.4m）、奥で高い大広間（12m）になり、いちばん奥で水面へ下りる。ゆるいでこぼこ
  const H0 = (3.4 + 8.6 * sstep(4, 80, z)) * (1 - 0.85 * sstep(110, FZ1, z)),
    lump = 0.85 + 0.3 * fbm(x / 7, z / 7);
  return H0 * Math.pow(1 - u * u, 0.35) * lump * (1 - 0.45 * curtain(x, z));
}
/* 垂れ下がった岩のひだ（0〜1。1 がひだの一番下の縁）。うねりながら主に奥へ向かって走る（遠近で奥へ寄って見える） */
function curtain(x, z) {
  const r = 1 - Math.abs(2 * fbm(x / 5.5 + 0.35 * wn(z / 9, 3), z / 22) - 1),
    q = 1 - Math.abs(2 * wn(x / 14 + 40, z / 8) - 1);
  return Math.max(r ** 7, 0.7 * q ** 9);
}
/* グローワームの密さ（1 m² あたり）：ひだの下の縁と、ところどころの群れに多い */
function dens(x, z) {
  const cl = sstep(0.42, 0.78, fbm(x / 6 + 50, z / 6));
  return 0.05 + 2.4 * curtain(x, z) * (0.4 + 0.6 * cl) + 0.9 * cl;
}
/* 写真の px → 写真の暗さ（1＝真っ暗な奥の口。写真の岩・光る所は 0）と、奥の口の範囲（左の手前の岩棚の下は除く） */
function darkAt(x, y) {
  const B = baseLin(),
    yy = Math.min(B.h - 1, Math.max(0, (y * SK) | 0)),
    o = yy * B.w + Math.min(B.w - 1, Math.max(0, (x * SK) | 0)),
    l = (0.2 * B.r[o] + 0.7 * B.g[o] + 0.1 * B.b[o]) / B.f[yy];
  return l < 0.0015 ? 1 : l > 0.012 ? 0 : 1 - (l - 0.0015) / 0.0105;
}
const opening = (x, y) => sstep(240, 420, x) * sstep(150, 300, y) * (1 - sstep(HY - 6, HY, y));
let K0 = null;
const camPhoto = () => K0 || (K0 = camera(view(1, 0, 0)));
/* 点 (x, y, z) がカメラから見えるか（手前の天井・ひだに隠れないか） */
function seen(x, y, z) {
  const n = 26;
  for (let k = 1; k < n; k++) {
    const t = k / n,
      zz = z * t;
    if (zz < FZ0 - 1) continue;
    const yy = CAM_H + (y - CAM_H) * t;
    if (yy > ceil(x * t, zz) + 0.04) return false;
  }
  return true;
}
let FAR = null;
function farPts() {
  if (FAR) return FAR;
  const K = camPhoto(),
    out = [];
  let s = 11;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
    RW = 0.02; // 光のにじみの半径（m）
  for (let n = 0; n < 1500000 && out.length < 9000; n++) {
    const z = FZ0 + (FZ1 - FZ0) * Math.sqrt(rnd()), // 面積が奥ほど広いので √ で引く
      x = (-0.26 + 0.74 * rnd()) * z,
      y = ceil(x, z);
    if (y < 0.15 || rnd() * 3.4 > dens(x, z) * Math.min(1, (24 / z) ** 1.5)) continue; // 遠い所は画面で詰まるので間引く（近くの大きな光を主に）
    const yp = y - 0.03,
      [X, Y] = proj(K, x, yp, z);
    if (X < 0 || X >= SW || Y < 2 || Y > HY - 3) continue;
    const m = darkAt(X, Y) * opening(X, Y);
    if (m < 0.05 || rnd() > m || !seen(x, yp, z)) continue;
    const b = rnd();
    out.push([X, Y, (RW * FPH) / z, Math.min(1, (0.45 + 0.75 * b * b) * Math.exp(-z / 120)), 1]);
  }
  return (FAR = out);
}
/* 天井の面の明るさ（写真の 1/8 の格子。グローワームに照らされた岩がかすかに見える。色は描くときに掛ける） */
const TK = 0.125;
let TER = null;
export function terrain() {
  if (TER) return TER;
  const K = camPhoto(),
    w = Math.ceil(SW * TK),
    h = Math.ceil(HY * TK),
    I = new Float32Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const X = (i + 0.5) / TK,
        Y = (j + 0.5) / TK,
        m = darkAt(X, Y) * opening(X, Y);
      if (m < 0.02) continue;
      const [dx, dy, dz] = ray(K, X, Y);
      // 光線を奥へたどり、天井に当たる所を探す
      let z = FZ0,
        hitZ = 0;
      while (z < FZ1) {
        const t = z / dz,
          x = dx * t,
          y = CAM_H + dy * t;
        if (y >= ceil(x, z)) {
          hitZ = z;
          break;
        }
        z += 0.15 + z * 0.012;
      }
      if (!hitZ) continue;
      const t = hitZ / dz,
        x = dx * t,
        e = 0.6;
      // 面の向き（天井を下から見る角度）：傾いた面ほど明るい（ひだの側面が浮く）
      const gx = (ceil(x + e, hitZ) - ceil(x - e, hitZ)) / (2 * e),
        gz = (ceil(x, hitZ + e) - ceil(x, hitZ - e)) / (2 * e),
        tilt = Math.min(1, Math.hypot(gx, gz));
      I[j * w + i] = m * Math.min(1.5, dens(x, hitZ)) * (0.35 + 0.65 * tilt) * Math.exp(-hitZ / 110);
    }
  return (TER = { w, h, I });
}
const terCan = new Map();
function terrainCanvas(col) {
  const k = String(col);
  let c = terCan.get(k);
  if (!c) {
    const T = terrain();
    c = off(T.w, T.h);
    const g = c.getContext('2d'),
      im = g.createImageData(T.w, T.h);
    const [r, gg, b] = Array.isArray(col) ? col : [0, 0, 0];
    for (let i = 0; i < T.I.length; i++) {
      im.data[i * 4] = r;
      im.data[i * 4 + 1] = gg;
      im.data[i * 4 + 2] = b;
      im.data[i * 4 + 3] = Math.min(255, T.I[i] * TER_A * 255);
    }
    g.putImageData(im, 0, 0);
    if (terCan.size > 8) terCan.clear();
    terCan.set(k, c);
  }
  return c;
}
const TER_A = 0.1; // 天井の面の明るさ（画面）

/* ---------- 水面 ---------- */
const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) LIN[i] = Math.pow(i / 255, 2.2);
const OUTL = new Uint8ClampedArray(4096);
for (let i = 0; i < 4096; i++) OUTL[i] = Math.round(255 * Math.pow(i / 4095, 1 / 2.2));
const toS = v => OUTL[v >= 1 ? 4095 : v <= 0 ? 0 : (v * 4095) | 0];

export const WAVE_C = 0.26,
  CELL = 0.024, // 小さなしずくの細かい波紋が出るよう 0.03 → 0.024（2026-12-07 夜）
  SIM_DT = 1 / 40,
  Z0 = 0.75,
  Z1 = 7.5;

/* カメラ（画面の px）。V＝写真 → 画面。水平線は写真の HY。hc＝水面からの高さ（m）。07 は水面だけ高い目線で見る
   （2026-12-07 深夜作者「目線を高く」。写真と奥の洞・まわりの洞は CAM_H のまま。水面の波のます目・速さは hc/CAM_H 倍にして
   画面での波紋の大きさは変えず、湖底の石・光の網・細かいさざ波は本当の大きさのまま＝高い所から見下ろしたように小さく見える） */
function camera(V, hc = CAM_H) {
  const F = FPH * V.s,
    cxp = V.X(SW / 2),
    cyp = V.Y(SH / 2),
    yh = V.Y(HY),
    pitch = Math.atan((cyp - yh) / F);
  return { F, cxp, cyp, yh, sp: Math.sin(pitch), cp: Math.cos(pitch), h: hc, ws: hc / CAM_H };
}
/* 3D の点（水面が y＝0、カメラは x＝0・y＝CAM_H・z＝0、z が奥） → 画面 [x, y, 奥行き] */
export function proj(K, x, y, z) {
  const ry = y - K.h,
    cv = ry * K.cp + z * K.sp,
    cw = -ry * K.sp + z * K.cp;
  return [K.cxp + (K.F * x) / cw, K.cyp - (K.F * cv) / cw, cw];
}
/* 画面の点の向き（正規化していない。dz＝1 に近い） */
function ray(K, X, Y) {
  const u = (X - K.cxp) / K.F,
    v = (K.cyp - Y) / K.F;
  return [u, v * K.cp - K.sp, v * K.sp + K.cp];
}
/* 画面の点を通る向きで、奥行き z にある点の高さ（鍾乳石の先の高さを出す）と x */
export function lift(K, X, Y, z) {
  const [dx, dy, dz] = ray(K, X, Y),
    t = z / dz;
  return [dx * t, K.h + dy * t];
}
/* 画面の点 → 水面の点 [x, z]（水平線より上なら null） */
export function hit(K, X, Y) {
  const [dx, dy, dz] = ray(K, X, Y);
  if (dy >= -1e-4) return null;
  const t = K.h / -dy;
  return [dx * t, dz * t];
}

/* 水面の計算の入れ物。07 と 10 で 1 つずつ */
export function makeLake() {
  return { key: '', K: null, Q: null, W: null, src: null, srcK: 0, fr: 0, live: 0, flat: true, acc: 0 };
}

/* 画素の幾何（大きさか写真の置き方が変わったときだけ作る）。bw＝水面の画像の幅（画面より粗い。引き伸ばして使う） */
function geom(K, w, h, bw) {
  const yh = Math.max(0, K.yh),
    bh = Math.max(6, Math.round((bw * (h - yh)) / w)),
    N = bw * bh,
    WX = new Float32Array(N),
    WZ = new Float32Array(N),
    TT = new Float32Array(N),
    VX = new Float32Array(N),
    VY = new Float32Array(N),
    VZ = new Float32Array(N),
    // さざ波 3 つの、場所で決まる分（cos と sin）。時刻の分は shade で足す（加法定理。画素ごとの cos を毎回呼ばない）
    RP = [0, 1, 2, 3, 4, 5].map(() => new Float32Array(N)),
    BF = new Float32Array(N); // 湖底の光の、奥行きによる弱まり
  for (let j = 0; j < bh; j++)
    for (let i = 0; i < bw; i++) {
      const k = j * bw + i,
        X = ((i + 0.5) * w) / bw,
        Y = yh + ((j + 0.5) * (h - yh)) / bh;
      let [dx, dy, dz] = ray(K, X, Y);
      if (dy > -2e-3) dy = -2e-3;
      const l = Math.hypot(dx, dy, dz);
      dx /= l;
      dy /= l;
      dz /= l;
      VX[k] = dx;
      VY[k] = dy;
      VZ[k] = dz;
      const t = K.h / -dy;
      WX[k] = dx * t;
      WZ[k] = dz * t;
      TT[k] = t;
      [WX[k] * 13 + WZ[k] * 5, -WX[k] * 8 + WZ[k] * 17, WX[k] * 21 + WZ[k] * 25].forEach((p, n) => {
        RP[n * 2][k] = Math.cos(p);
        RP[n * 2 + 1][k] = Math.sin(p);
      });
      BF[k] = 0.15 + 0.85 * Math.exp(-WZ[k] / 3.2);
    }
  const c = off(bw, bh),
    g = c.getContext('2d');
  return { bw, bh, yh, N, WX, WZ, TT, VX, VY, VZ, RP, BF, c, g, img: g.createImageData(bw, bh) };
}
function makeSim(K, w) {
  const halfTan = Math.max(K.cxp, w - K.cxp) / K.F,
    ws = K.ws,
    cell = CELL * ws,
    z0 = Z0 * ws,
    XW = Math.min(4.5 * ws, halfTan * Z1 * ws * 0.8 + 0.4 * ws),
    nx = Math.ceil((2 * XW) / cell) + 1,
    nz = Math.ceil((Z1 - Z0) / CELL) + 1,
    n = nx * nz,
    dm = new Float32Array(n),
    EDGE = 14;
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const e = Math.min(i, j, nx - 1 - i, nz - 1 - j);
      dm[j * nx + i] = 0.011 + (e < EDGE ? 0.12 * Math.pow(1 - e / EDGE, 2) : 0); // 小さな波紋は早く消える
    }
  return {
    XW,
    nx,
    nz,
    ws,
    cell,
    z0,
    h: new Float32Array(n),
    hp: new Float32Array(n),
    gx: new Float32Array(n),
    gz: new Float32Array(n),
    dm
  };
}
function mapSim(Q, W) {
  const P = Q.N,
    pi = new Int32Array(P).fill(-1),
    pfx = new Float32Array(P),
    pfz = new Float32Array(P);
  for (let k = 0; k < P; k++) {
    const gx = (Q.WX[k] + W.XW) / W.cell,
      gz = (Q.WZ[k] - W.z0) / W.cell;
    if (gx < 1 || gz < 1 || gx >= W.nx - 2 || gz >= W.nz - 2) continue;
    const ix = gx | 0,
      iz = gz | 0;
    pi[k] = iz * W.nx + ix;
    pfx[k] = gx - ix;
    pfz[k] = gz - iz;
  }
  Object.assign(Q, { pi, pfx, pfz });
}
/* しずくが着いた所をへこませる（半径 約 R m。前の高さにも同じだけ入れて、速さ 0 から始める） */
export function poke(L, x, z, a, R = 0.022) {
  const W = L.W;
  if (!W) return;
  const cx = (x + W.XW) / W.cell,
    cz = (z - W.z0) / W.cell,
    sg = R / CELL,
    n = Math.ceil(sg * 2.5),
    dep = 0.03 * a * W.ws;
  for (let j = Math.max(1, (cz | 0) - n); j <= Math.min(W.nz - 2, (cz | 0) + n); j++)
    for (let i = Math.max(1, (cx | 0) - n); i <= Math.min(W.nx - 2, (cx | 0) + n); i++) {
      const dx = i - cx,
        dz = j - cz,
        v = dep * Math.exp(-(dx * dx + dz * dz) / (2 * sg * sg)),
        k = j * W.nx + i;
      W.h[k] -= v;
      W.hp[k] -= v;
    }
  L.live = L.now + 12; // 最後のしずくから 12 秒（波が 1% 未満に減る）までは計算する
}
/* TINY より小さい高さは 0 にする。波が消えていく所の値がごく小さい数（非正規化数）になると、足し算・掛け算が何十倍も遅くなる */
const TINY = 1e-10;
function step(W) {
  const { nx, nz, h, hp, dm } = W,
    C2 = ((WAVE_C * SIM_DT) / CELL) ** 2; // ます目も速さも ws 倍なので、ws によらない
  for (let j = 1; j < nz - 1; j++) {
    let k = j * nx + 1;
    for (let i = 1; i < nx - 1; i++, k++) {
      const v = (2 * h[k] - hp[k] + C2 * (h[k - 1] + h[k + 1] + h[k - nx] + h[k + nx] - 4 * h[k])) * (1 - dm[k]);
      hp[k] = v > TINY || v < -TINY ? v : 0;
    }
  }
  W.h = hp;
  W.hp = h;
}
function slopes(W) {
  const { nx, nz, h, gx, gz } = W,
    i2 = 1 / (2 * W.cell);
  for (let j = 1; j < nz - 1; j++) {
    let k = j * nx + 1;
    for (let i = 1; i < nx - 1; i++, k++) {
      gx[k] = (h[k + 1] - h[k - 1]) * i2;
      gz[k] = (h[k + nx] - h[k - nx]) * i2;
    }
  }
}

/* 映り込みの元：写真の洞窟（水面より上）を 1/4 に縮めた明るさ（線形）に、グローワームを今の明るさで足したもの。
   キャンバスに描いて読み戻すと重い（1 回 10ms ほど）ので、写真は 1 度だけ読み、光の点は配列に直接ぼかして足す。
   飾りの点は組ごとの層を前もって作っておき、強さを掛けて足す */
const SK = 0.25,
  ROCK = 0.42; // 岩の映り込みの強さ（2026-12-07 夜作者「岩の反射も強すぎる」。グローワームの光はそのまま）
let BASE = null;
const RGB = new Map();
function rgbLin(col) {
  const k = String(col);
  let v = RGB.get(k);
  if (!v) {
    let r, g, b;
    if (Array.isArray(col)) [r, g, b] = col;
    else {
      const h = String(col).replace('#', '');
      r = parseInt(h.slice(0, 2), 16);
      g = parseInt(h.slice(2, 4), 16);
      b = parseInt(h.slice(4, 6), 16);
    }
    v = [LIN[r | 0] || 0, LIN[g | 0] || 0, LIN[b | 0] || 0];
    if (RGB.size > 32) RGB.clear();
    RGB.set(k, v);
  }
  return v;
}
function baseLin() {
  if (BASE) return BASE;
  const w = Math.ceil(SW * SK),
    h = Math.ceil(HY * SK),
    c = off(w, h),
    g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(IMG.bg, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data,
    n = w * h,
    r = new Float32Array(n),
    gg = new Float32Array(n),
    b = new Float32Array(n),
    f = new Float32Array(h);
  for (let y = 0; y < h; y++) f[y] = ROCK * Math.pow(1 - dimAt((y + 0.5) / SK), 2.2);
  for (let i = 0; i < n; i++) {
    const k = f[(i / w) | 0];
    r[i] = LIN[d[i * 4]] * k;
    gg[i] = LIN[d[i * 4 + 1]] * k;
    b[i] = LIN[d[i * 4 + 2]] * k;
  }
  return (BASE = { w, h, r, g: gg, b, f });
}
/* 飾りのグローワーム（強い順で POOL 番より後ろ）を 3 つの組ごとに、ぼかして足した明るさの層（色ごとに 1 度だけ作る） */
let DECO = null;
function decoLin(col) {
  const B = baseLin(),
    key = String(col),
    t = performance.now();
  if (DECO && (DECO.key === key || t - DECO.t < 300)) return DECO.L; // 色が移る間は 0.3 秒に 1 回だけ作り直す（点が 1 万あるので）
  const n = B.w * B.h,
    L = [0, 1, 2].map(() => [new Float32Array(n), new Float32Array(n), new Float32Array(n)]);
  for (let j = POOL; j < ORDER.length; j++) {
    const i = ORDER[j],
      [x, y, d] = GLOW[i],
      [R, Gc, Bc] = L[i % 3];
    splat(R, Gc, Bc, B.w, B.h, x, y, gR(i), col, Math.min(1, 0.2 + d / 110));
  }
  // 奥の洞の天井の面（格子 TK → 映り込みの元 SK）
  const T = terrain(),
    c = rgbLin(col),
    q = TK / SK;
  for (let yy = 0; yy < B.h; yy++)
    for (let xx = 0; xx < B.w; xx++) {
      const v = T.I[Math.min(T.h - 1, (yy * q) | 0) * T.w + Math.min(T.w - 1, (xx * q) | 0)] * TER_A * 0.05;
      if (v <= 0) continue;
      const o = yy * B.w + xx;
      for (const [R, Gc, Bc] of L) {
        R[o] += (v * c[0]) / 3;
        Gc[o] += (v * c[1]) / 3;
        Bc[o] += (v * c[2]) / 3;
      }
    }
  // 写真のまわりの細かい光は、映り込みでは淡いもやにならないよう弱く。奥の洞の光は、静かな湖面に星空のように映す
  galaxy().forEach(([x, y, r, a, far], i) => splat(...L[i % 3], B.w, B.h, x, y, r, col, a * (far ? 0.25 * Math.min(1, r * r) : 0.06))); // 奥の光は大きい（近い）ものだけ映す（遠くの細かい光はぼけて重なり、水平線のもやになる）
  DECO = { key, L, t };
  return L;
}
function splat(R, Gc, Bc, w, h, x, y, r, col, a) {
  if (a <= 0.003) return;
  const c = rgbLin(col),
    cx = x * SK - 0.5,
    cy = y * SK - 0.5,
    sg = Math.max(0.55, r * SK * 0.7),
    n = Math.ceil(sg * 2),
    i2 = 1 / (2 * sg * sg),
    pk = a * 0.25; // 写真の光の芯は 2〜3px。1/4 の 1 画素（写真の 16px）に広げるぶん弱める
  for (let yy = Math.max(0, Math.round(cy) - n); yy <= Math.min(h - 1, Math.round(cy) + n); yy++)
    for (let xx = Math.max(0, Math.round(cx) - n); xx <= Math.min(w - 1, Math.round(cx) + n); xx++) {
      const dx = xx - cx,
        dy = yy - cy,
        v = pk * Math.exp(-(dx * dx + dy * dy) * i2),
        o = yy * w + xx;
      R[o] += v * c[0];
      Gc[o] += v * c[1];
      Bc[o] += v * c[2];
    }
}
/* deco＝飾りの 3 つの組の強さ [a0, a1, a2] と色、glow(add)＝そのほかの光の点（プロセス）を足す */
function source(L, glow, deco) {
  const B = baseLin(),
    { w, h } = B;
  if (!L.sr) {
    L.sr = new Float32Array(w * h);
    L.sg = new Float32Array(w * h);
    L.sb = new Float32Array(w * h);
  }
  const R = L.sr,
    Gc = L.sg,
    Bc = L.sb;
  R.set(B.r);
  Gc.set(B.g);
  Bc.set(B.b);
  if (deco) {
    const DL = decoLin(deco.col),
      n = w * h;
    for (let j = 0; j < 3; j++) {
      const a = deco.a[j],
        [dr, dg, db] = DL[j];
      if (a > 0.003)
        for (let i = 0; i < n; i++) {
          R[i] += a * dr[i];
          Gc[i] += a * dg[i];
          Bc[i] += a * db[i];
        }
    }
  }
  if (glow) glow((x, y, r, col, a) => splat(R, Gc, Bc, w, h, x, y, r, col, a));
  L.sw = w;
  L.sh = h;
  L.sk = SK;
}

/* 水面を 1 コマ進めて描く。
   amb＝さざ波の強さ（PC の CPU）、refl＝映り込みの明るさ（CPU）、deco＝飾りのグローワームの強さ { a: [3 組], col }、
   glow(add)＝映り込みの元に足すほかの光の点、share＝映り込みの元を借りる別の水面、bwMax＝水面の画像の幅の上限、every＝何コマに 1 回描くか */
export function lake(L, V, w, h, now, dt, opt) {
  L.now = now;
  L.deep = opt.deep || 0;
  const K = camera(V, opt.hc),
    bw = Math.max(64, Math.min(opt.bwMax || 300, Math.round(w * (opt.res || 0.4)))),
    key = `${w | 0}x${h | 0}:${bw}:${V.s.toFixed(4)}:${V.ox | 0}:${V.oy | 0}:${K.h}`;
  L.K = K;
  if (L.key !== key) {
    L.Q = geom(K, w, h, bw);
    L.W = makeSim(K, w);
    mapSim(L.Q, L.W);
    L.key = key;
    L.fresh = false;
    L.live = now + 1;
  }
  const W = L.W,
    Q = L.Q;
  // 波の計算（静かな間は止めて平らに）
  let stepped = false;
  if (now > L.live) {
    if (!L.flat) {
      W.h.fill(0);
      W.hp.fill(0);
      L.flat = stepped = true;
    }
    L.acc = 0;
  } else {
    L.flat = false;
    L.acc = Math.min(L.acc + Math.min(dt, 0.25), SIM_DT * 4);
  }
  while (L.acc >= SIM_DT) {
    step(W);
    L.acc -= SIM_DT;
    stepped = true;
  }
  // 映り込みの元は 0.12 秒ごと（opt.share に別の水面があれば、その元を借りる）、水面の画像は every コマに 1 回描き直す
  const sh = opt.share;
  if (sh && sh.sr && now - sh.srcT < 0.4 && now >= sh.srcT) {
    if (L.srcT !== sh.srcT) {
      Object.assign(L, { sr: sh.sr, sg: sh.sg, sb: sh.sb, sw: sh.sw, sh: sh.sh, sk: sh.sk, srcT: sh.srcT, own: false });
      L.fresh = false;
    }
  } else if (!L.srcT || now - L.srcT > 0.12 || now < L.srcT) {
    if (!L.own) L.sr = null; // 借りていた配列には書かない
    L.own = true;
    source(L, opt.glow, opt.deco);
    L.srcT = now;
    L.fresh = false;
  }
  if ((L.fr = (L.fr + 1) % (opt.every || 2)) === 0 || !L.fresh) {
    if (stepped || !L.fresh) slopes(W);
    shade(L, K, V, now, opt.amb, opt.refl);
    L.fresh = true;
  }
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(Q.c, 0, Q.yh - 0.5, w, h - Q.yh + 0.5);
  ctx.restore();
}

/* 透き通った青い水（2026-12-07 夜作者「水は限りなく透明な青」）。水面を通った光（屈折）で湖底の石が見え、深いほど・遠いほど
   赤から吸われて青くなる。湖底は水面から BOT_D0 + BOT_DZ×奥行き（m）の深さの、石と砂利の模様（BOT。BT m 四方でくり返す）。
   湖底の明るさは水の中のかすかな青い光（飾り。グローワームの光を水が集めたつもり）と、波がつくるゆらめく光の網（コースティクス） */
const BT = 3.2,
  BN = 256,
  BOT_D0 = 0.1,
  BOT_DZ = 0.13,
  BOT_MAX = 9,
  SIG = [0.7, 0.09, 0.035], // 水の吸収（1/m。赤 → 緑 → 青の順に吸われる）
  E_BOT = [0.016, 0.16, 0.27], // 湖底を照らす光（線形）
  SCAT = [0, 0.0006, 0.0025], // 水の中で散る青（深い所の色）
  ETA = 1 / 1.33;
let BOT = null;
/* 湖底の模様（BN 四方、くり返してもつながる）：大きな丸い石・小石・その間の砂、広いむら（泥のたまり） */
function bottomTex() {
  if (BOT) return BOT;
  const T = new Float32Array(BN * BN);
  let s = 5;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // くり返してもつながる値のノイズ（格子 n）
  const vnoise = n => {
    const g = Float32Array.from({ length: n * n }, rnd);
    return (u, v) => {
      const x = u * n,
        y = v * n,
        i = Math.floor(x),
        j = Math.floor(y),
        fx = x - i,
        fy = y - j,
        sx = fx * fx * (3 - 2 * fx),
        sy = fy * fy * (3 - 2 * fy),
        at = (a, b) => g[((((j + b) % n) + n) % n) * n + ((((i + a) % n) + n) % n)];
      return (1 - sy) * ((1 - sx) * at(0, 0) + sx * at(1, 0)) + sy * ((1 - sx) * at(0, 1) + sx * at(1, 1));
    };
  };
  const n1 = vnoise(4),
    n2 = vnoise(11),
    n3 = vnoise(37);
  // 石：格子ごとに 1 つ、大きさと明るさはまちまち
  const stones = (G, rMin, rMax, keep) => {
    const P = [];
    for (let k = 0; k < G * G; k++)
      P.push([rnd(), rnd(), rMin + (rMax - rMin) * rnd() ** 1.5, 0.45 + 0.55 * rnd(), rnd() < keep, rnd() * 6.28, 0.7 + 0.3 * rnd()]);
    return (u, v) => {
      const x = u * G,
        y = v * G,
        cu = Math.floor(x),
        cv = Math.floor(y);
      let best = 0;
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) {
          const q = P[((cv + b + G) % G) * G + ((cu + a + G) % G)];
          if (!q[4]) continue;
          let dx = cu + a + q[0] - x,
            dy = cv + b + q[1] - y;
          const c = Math.cos(q[5]),
            sn = Math.sin(q[5]),
            ex = (dx * c + dy * sn) / q[2],
            ey = (-dx * sn + dy * c) / (q[2] * q[6]),
            d2 = ex * ex + ey * ey;
          if (d2 < 1) best = Math.max(best, q[3] * (0.2 + 0.8 * Math.sqrt(1 - d2)) * (0.8 + 0.4 * n3(u + ex * 0.01, v + ey * 0.01)) + 1e-3);
        }
      return best;
    };
  };
  const big = stones(5, 0.22, 0.5, 0.75),
    mid = stones(12, 0.2, 0.45, 0.7),
    small = stones(31, 0.18, 0.42, 0.8);
  for (let j = 0; j < BN; j++)
    for (let i = 0; i < BN; i++) {
      const u = i / BN,
        v = j / BN,
        silt = 0.55 + 0.45 * n1(u, v), // 広いむら
        sand = 0.1 + 0.09 * n2(u, v) + 0.07 * n3(u, v);
      let c = big(u, v);
      if (!c) c = mid(u, v) * 0.85;
      if (!c) c = small(u, v) * 0.7;
      T[j * BN + i] = Math.min(1, 1.5 * Math.pow(c || sand, 1.25) * silt);
    }
  return (BOT = T);
}
function botAt(x, z) {
  const u = (((x / BT) % 1) + 1) % 1,
    v = (((z / BT) % 1) + 1) % 1,
    fx = u * BN,
    fy = v * BN,
    i = fx | 0,
    j = fy | 0,
    ax = fx - i,
    ay = fy - j,
    i1 = (i + 1) % BN,
    j1 = (j + 1) % BN;
  return (1 - ay) * ((1 - ax) * BOT[j * BN + i] + ax * BOT[j * BN + i1]) + ay * ((1 - ax) * BOT[j1 * BN + i] + ax * BOT[j1 * BN + i1]);
}

/* sin の表（あいだは直線でつなぐ。誤差は 1000 万分の 3 ほど）。湖底の光の網に画素ごとに 4 回使う */
const SN = 4096,
  SINT = Float32Array.from({ length: SN + 1 }, (_, i) => Math.sin((i / SN) * 2 * Math.PI)),
  SNK = SN / (2 * Math.PI);
function sinT(a) {
  const p = a * SNK,
    f = Math.floor(p),
    i = f & (SN - 1);
  return SINT[i] + (SINT[i + 1] - SINT[i]) * (p - f);
}

/* 画素ごとに：波の傾き → 法線 → 反射した向き → 写真のその場所の色（双線形で拾う）× フレネルの反射率
   ＋ 屈折した向き → 湖底の石の色を水の吸収で青く ×（1 − 反射率） */
function shade(L, K, V, t, amb, refl) {
  const Q = L.Q,
    W = L.W,
    { N, WX, WZ, TT, VX, VY, VZ, BF } = Q,
    [P1, Q1, P2, Q2, P3, Q3] = Q.RP,
    ct1 = Math.cos(t * 1.1),
    st1 = Math.sin(t * 1.1),
    ct2 = Math.cos(t * 1.6),
    st2 = Math.sin(t * 1.6),
    ct3 = Math.cos(t * 1.9),
    st3 = Math.sin(t * 1.9),
    px = Q.img.data,
    { pi, pfx, pfz } = Q,
    SX = W.gx,
    SZ = W.gz,
    wn = W.nx,
    { sr, sg, sb, sw, sh, sk } = L,
    kk = sk / V.s,
    base = gwCol(C.base);
  bottomTex();
  const tr = base[0] / 255,
    tg = base[1] / 255,
    tb = base[2] / 255;
  for (let i = 0; i < N; i++) {
    const x = WX[i],
      z = WZ[i],
      dist = TT[i];
    // さざ波（PC の CPU）：細かい 3 つの波の重なり。遠いほど弱く（ちらつかないように）
    const c1 = P1[i] * ct1 - Q1[i] * st1,
      c2 = P2[i] * ct2 - Q2[i] * st2,
      c3 = P3[i] * ct3 + Q3[i] * st3,
      fa = amb / (1 + dist * 0.25);
    let gx = fa * (0.0015 * c1 + 0.001 * c2 + 0.0008 * c3),
      gz = fa * (0.0012 * c1 + 0.0055 * c2 + 0.003 * c3);
    const k = pi[i];
    if (k >= 0) {
      const fx = pfx[i],
        fz = pfz[i],
        a = (1 - fx) * (1 - fz),
        b = fx * (1 - fz),
        c = (1 - fx) * fz,
        d = fx * fz,
        att = 1 / (1 + (dist / (5 * K.ws)) * (dist / (5 * K.ws)));
      gx += (a * SX[k] + b * SX[k + 1] + c * SX[k + wn] + d * SX[k + wn + 1]) * att;
      gz += (a * SZ[k] + b * SZ[k + 1] + c * SZ[k + wn] + d * SZ[k + wn + 1]) * att;
    }
    let nx = -gx,
      nz = -gz;
    const nl = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
    nx *= nl;
    nz *= nl;
    const ny = nl,
      vx = VX[i],
      vy = VY[i],
      vz = VZ[i],
      vn = vx * nx + vy * ny + vz * nz,
      Rx = vx - 2 * vn * nx;
    let Ry = vy - 2 * vn * ny;
    const Rz = vz - 2 * vn * nz;
    if (Ry < 0.002) Ry = 0.002; // 水面の下へ向く反射は、すぐ上の岩壁の色で
    // 反射した向き → 画面 → 写真 → 映り込みの元の画素
    const cw = -Ry * K.sp + Rz * K.cp,
      cv = Ry * K.cp + Rz * K.sp;
    let R = 0,
      Gc = 0,
      B = 0;
    if (cw > 1e-3) {
      let sx = (K.cxp + (K.F * Rx) / cw - V.ox) * kk - 0.5,
        sy = (K.cyp - (K.F * cv) / cw - V.oy) * kk - 0.5;
      // 写真の外（まわりの洞）の映り込みは、まわりの岩と同じく写真を左右のふちで折り返した色を、外へ行くほど暗く
      // （2026-12-08。前はふちの色を引き延ばしてすぐ暗くしていたので、左の水に暗い四角と横一直線のさかいが出ていた）
      const ox = sx < 0 ? -sx : sx > sw - 1.001 ? sx - sw + 1.001 : 0,
        oy = sy < 0 ? -sy : 0,
        fo = ox + oy > 0 ? 1 / (1 + ox * 0.012 + oy * 0.05) : 1;
      if (sx < 0) sx = -sx;
      else if (sx > sw - 1.001) sx = 2 * (sw - 1.001) - sx;
      sx = sx < 0 ? 0 : sx > sw - 1.001 ? sw - 1.001 : sx;
      sy = sy < 0 ? 0 : sy > sh - 1.001 ? sh - 1.001 : sy;
      const ix = sx | 0,
        iy = sy | 0,
        fx = sx - ix,
        fy = sy - iy,
        o = iy * sw + ix,
        a = (1 - fx) * (1 - fy),
        b = fx * (1 - fy),
        c = (1 - fx) * fy,
        d = fx * fy;
      R = (a * sr[o] + b * sr[o + 1] + c * sr[o + sw] + d * sr[o + sw + 1]) * fo;
      Gc = (a * sg[o] + b * sg[o + 1] + c * sg[o + sw] + d * sg[o + sw + 1]) * fo;
      B = (a * sb[o] + b * sb[o + 1] + c * sb[o + sw] + d * sb[o + sw + 1]) * fo;
    }
    // フレネル（シュリック）。水面すれすれほどよく映る。写真に合わせて底上げ
    const cs = -vn,
      f1 = 1 - (cs > 0 ? cs : 0),
      f5 = f1 * f1 * f1 * f1 * f1,
      Fr = 0.02 + 0.98 * f5,
      fr = refl * (0.1 + 0.9 * Fr); // 底上げ 0.3 → 0.1（2026-12-07 夜作者「手前も明るすぎる」）
    // 屈折して水に入る向き（スネル） → 湖底に当たる所 → 石の色を、水の中を通った長さ（行き＋帰り）で吸わせる
    const kk2 = 1 - ETA * ETA * (1 - cs * cs),
      tk = ETA * cs - Math.sqrt(kk2 > 0 ? kk2 : 0),
      Tx = ETA * vx + tk * nx,
      Ty = ETA * vy + tk * ny,
      Tz = ETA * vz + tk * nz,
      // 07 は手前の浅い所だけ湖底が見え、L.deep m の先で急に深く落ちて底が見えなくなる（2026-12-07 深夜作者
      // 「手前は見えるがすぐ深くなり、底が見えない様にすることで大きさをあらわす」）
      drop = L.deep ? sstep(L.deep * 0.7, L.deep * 1.5, z) : 0,
      dep = Math.min(BOT_MAX, BOT_D0 + BOT_DZ * z) + 30 * drop,
      tb2 = dep / Math.max(0.05, -Ty),
      Lp = tb2 + dep,
      sl = Math.sqrt(gx * gx + gz * gz),
      tw = 1 - Fr,
      a1 = Math.exp(-SIG[1] * Lp),
      a2 = Math.exp(-SIG[2] * Lp);
    let TR = 0, // SCAT[0] は 0
      TG = SCAT[1] * (1 - a1),
      TB = SCAT[2] * (1 - a2);
    // 湖底の光。底の見えない深い所（drop＝1）では 0 なので計算しない
    if (drop < 1) {
      const bx = x + Tx * tb2,
        bz = z + Tz * tb2,
        // 波がつくる光の網（湖底の上でゆらめく細い光の筋。波の傾きが強い所ほど、光が寄せ集まる）
        cu1 = 1 - Math.abs(sinT(bx * 12 + sinT(bz * 9 + t * 0.7) * 1.1 + t * 0.35)),
        cu2 = 1 - Math.abs(sinT(bz * 11.5 + sinT(bx * 10 - t * 0.6) * 1.1 - t * 0.3)),
        q1 = cu1 * cu1 * cu1 * cu1,
        q2 = cu2 * cu2 * cu2 * cu2,
        // 湖底の光は手前ほど強い（BF。遠くは暗い湖の深み）
        lit = (0.6 + 0.7 * (q1 * q1 + q2 * q2) + 30 * sl) * botAt(bx, bz) * BF[i] * (1 - drop);
      TR = E_BOT[0] * lit * Math.exp(-SIG[0] * Lp);
      TG += E_BOT[1] * lit * a1;
      TB += E_BOT[2] * lit * a2;
    }
    // 波の斜面がグローワームの光を拾って、ほんのり光る（波紋が暗い所でも見えるように）
    const hl = Math.min(0.012, 0.05 * sl) * refl;
    const o4 = i * 4;
    px[o4] = toS(R * fr + tw * TR + hl * tr);
    px[o4 + 1] = toS(Gc * fr + tw * TG + hl * tg);
    px[o4 + 2] = toS(B * fr + tw * TB + hl * tb);
    px[o4 + 3] = 255;
  }
  Q.g.putImageData(Q.img, 0, 0);
}

/* ---------- 透明なしずく ----------
   ふちは屈折で暗く、底には上からの光が集まって明るく（コースティクス）、上の左に照り返し。tint＝底の光の色（起動は橙） */
export function waterDrop(x, y, r, sy = 1, tint = null, a = 1) {
  if (a <= 0.01 || r <= 0.15) return;
  const lc = tint || '#fff4e0';
  if (r < 1.1) {
    // 小さすぎる玉は、光る芯と淡い体だけ
    ctx.fillStyle = `rgba(200,225,240,${0.22 * a})`;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.6, r), 0, 7);
    ctx.fill();
    ctx.fillStyle = rgba(lc, 0.8 * a);
    ctx.beginPath();
    ctx.arc(x - r * 0.2, y - r * 0.2, Math.max(0.45, r * 0.55), 0, 7);
    ctx.fill();
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, sy);
  const body = ctx.createRadialGradient(-r * 0.12, -r * 0.18, 0, 0, 0, r);
  body.addColorStop(0, `rgba(185,215,230,${0.05 * a})`);
  body.addColorStop(0.62, `rgba(150,185,200,${0.1 * a})`);
  body.addColorStop(0.84, `rgba(2,6,10,${0.5 * a})`);
  body.addColorStop(0.95, `rgba(170,205,225,${0.42 * a})`);
  body.addColorStop(1, 'rgba(170,205,225,0)');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, 7);
  ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  const cy = r * 0.5,
    cg = ctx.createRadialGradient(0, cy, 0, 0, cy, r * 0.5);
  cg.addColorStop(0, rgba(lc, 0.55 * a));
  cg.addColorStop(1, rgba(lc, 0));
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.ellipse(0, cy, r * 0.55, r * 0.35, 0, 0, 7);
  ctx.fill();
  const hx = -r * 0.36,
    hy = -r * 0.42,
    hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, r * 0.32);
  hg.addColorStop(0, `rgba(255,255,255,${0.95 * a})`);
  hg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(hx, hy, r * 0.32, 0, 7);
  ctx.fill();
  ctx.restore();
}
/* 鍾乳石の先でふくらむしずく（q＝0〜1）。先から首でつながり、ふくらむほど下へ伸びる */
export function hangingDrop(x, y, r, q, tint, a = 1) {
  const rr = r * (0.35 + 0.65 * q),
    cy = y + rr * (0.7 + 0.5 * q);
  ctx.fillStyle = `rgba(170,200,215,${0.22 * a})`;
  ctx.beginPath();
  ctx.moveTo(x - rr * 0.35, y);
  ctx.quadraticCurveTo(x - rr * 0.2, cy - rr * 0.6, x - rr * 0.8, cy - rr * 0.3);
  ctx.lineTo(x + rr * 0.8, cy - rr * 0.3);
  ctx.quadraticCurveTo(x + rr * 0.2, cy - rr * 0.6, x + rr * 0.35, y);
  ctx.closePath();
  ctx.fill();
  waterDrop(x, cy, rr, 1 + 0.18 * q, tint, a);
}

/* ---------- 冠と水柱 ----------
   b＝着いてからの秒、A＝しずくの大きさ（1 が標準）、P(x, y, z)＝3D → 画面、ps(m, z)＝奥行き z で m メートルの画面の px */
export const CROWN_T = 0.34,
  JET_T0 = 0.2,
  JET_T1 = 0.62;
export function splash(P, ps, x, z, b, A, tint, a = 1) {
  if (b < 0 || b > JET_T1 + 0.5) return;
  const S = EX * A * 0.55; // 冠・水柱はしずく（半径 2mm）に見合う大きさに
  // 着いた瞬間の淡い光（しずくが水に吸い込まれる）
  if (b < 0.1) {
    const q = P(x, 0, z),
      r = ps(0.012 * S, z);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], r * 2);
    g.addColorStop(0, rgba(tint || '#fff4e0', 0.35 * (1 - b / 0.1) * a));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(q[0] - r * 2, q[1] - r * 2, r * 4, r * 4);
    ctx.restore();
  }
  if (b < CROWN_T) crown(P, ps, x, z, b, S, tint, a);
  if (b > JET_T0 && b < JET_T1 + 0.5) jet(P, ps, x, z, b, S, tint, a);
}
/* 冠：水面がふちを立てて薄い膜の輪になり（半径は √t で広がり、高さは上がって崩れる）、ふちの尖り（12 本）から玉が離れて
   放物線で飛ぶ。膜は後ろ半分→前半分の順に、ふちの帯と膜を塗る（線は引かない） */
function crown(P, ps, x, z, b, S, tint, a) {
  const q = b / CROWN_T,
    rc = S * 0.011 * (0.5 + 1.6 * Math.sqrt(b / CROWN_T)),
    hc = S * 0.018 * Math.sin(Math.PI * Math.min(1, q * 1.15)) * (1 - 0.25 * q),
    M = 36,
    rim = [],
    lip = [],
    base = [];
  for (let k = 0; k <= M; k++) {
    const an = (k / M) * 6.283,
      cu = Math.pow(Math.abs(Math.cos(an * 6)), 8),
      ca = Math.cos(an),
      sa = Math.sin(an),
      rr = rc * (1 + 0.06 * q);
    rim.push(P(x + rr * ca, hc * (1 + 0.22 * cu), z + rr * sa));
    lip.push(P(x + rr * 1.02 * ca, hc * (0.78 + 0.2 * cu), z + rr * 1.02 * sa));
    base.push(P(x + rc * 0.7 * ca, 0, z + rc * 0.7 * sa));
  }
  ctx.save();
  for (const front of [false, true]) {
    ctx.beginPath();
    for (let k = 0; k < M; k++) {
      const an = ((k + 0.5) / M) * 6.283;
      if (Math.sin(an) < 0 !== front) continue;
      ctx.moveTo(base[k][0], base[k][1]);
      ctx.lineTo(base[k + 1][0], base[k + 1][1]);
      ctx.lineTo(rim[k + 1][0], rim[k + 1][1]);
      ctx.lineTo(rim[k][0], rim[k][1]);
      ctx.closePath();
    }
    const y0 = Math.min(...rim.map(p => p[1])),
      y1 = Math.max(...base.map(p => p[1])),
      gr = ctx.createLinearGradient(0, y0, 0, y1 + 0.01);
    gr.addColorStop(0, `rgba(215,235,245,${(front ? 0.16 : 0.07) * (1 - 0.5 * q) * a})`);
    gr.addColorStop(1, `rgba(150,185,205,${(front ? 0.08 : 0.04) * a})`);
    ctx.fillStyle = gr;
    ctx.fill();
    // ふちの帯（膜が厚く丸まった所が光を受ける）
    ctx.beginPath();
    for (let k = 0; k < M; k++) {
      const an = ((k + 0.5) / M) * 6.283;
      if (Math.sin(an) < 0 !== front) continue;
      ctx.moveTo(lip[k][0], lip[k][1]);
      ctx.lineTo(lip[k + 1][0], lip[k + 1][1]);
      ctx.lineTo(rim[k + 1][0], rim[k + 1][1]);
      ctx.lineTo(rim[k][0], rim[k][1]);
      ctx.closePath();
    }
    ctx.fillStyle = rgba(tint || '#eef8ff', (front ? 0.34 : 0.16) * (1 - 0.45 * q) * a);
    ctx.fill();
  }
  ctx.restore();
  // 尖りの先の玉：q＝0.42 で離れ、外へ・上へ飛んで落ちる
  const tq = 0.42 * CROWN_T,
    hd = S * 0.018 * Math.sin(Math.PI * 0.42 * 1.15) * 0.9 * 1.45;
  for (let j = 0; j < 12; j++) {
    const an = (j * Math.PI) / 6 + 0.13,
      ca = Math.cos(an),
      sa = Math.sin(an);
    let X, Y, Z;
    if (b < tq) {
      X = x + rc * ca;
      Y = hc * 1.45;
      Z = z + rc * sa;
    } else {
      const tb = b - tq,
        rr = rc + 0.25 * S * 0.11 * tb;
      X = x + rr * ca;
      Y = hd + 0.32 * S * 0.11 * tb - 0.5 * G * tb * tb * 0.35;
      Z = z + rr * sa;
      if (Y < 0) continue;
    }
    const B = P(X, Y, Z);
    waterDrop(B[0], B[1], ps(0.0016 * S, Z), 1, tint, 0.9 * a);
  }
}
/* 水柱（ワージントン・ジェット）：くぼみが戻るときに真ん中から細い柱が立ち、先がふくらんで玉になって落ちる */
function jet(P, ps, x, z, b, S, tint, a) {
  const u = (b - JET_T0) / (JET_T1 - JET_T0);
  if (u < 1) {
    const hj = S * 0.022 * Math.sin(Math.PI * u),
      A0 = P(x, 0, z),
      A1 = P(x, hj, z),
      wb = ps(S * 0.0065 * (1 - 0.35 * u), z),
      wt = ps(S * 0.0028, z);
    if (A0[1] - A1[1] > 0.8) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(A0[0] - wb, A0[1]);
      ctx.quadraticCurveTo(A0[0] - wt, (A0[1] + A1[1]) / 2, A1[0] - wt, A1[1]);
      ctx.lineTo(A1[0] + wt, A1[1]);
      ctx.quadraticCurveTo(A0[0] + wt, (A0[1] + A1[1]) / 2, A0[0] + wb, A0[1]);
      ctx.closePath();
      const g = ctx.createLinearGradient(A0[0] - wb, 0, A0[0] + wb, 0);
      g.addColorStop(0, `rgba(180,210,225,${0.3 * a})`);
      g.addColorStop(0.25, `rgba(255,252,242,${0.32 * a})`);
      g.addColorStop(0.42, `rgba(150,185,200,${0.05 * a})`);
      g.addColorStop(0.8, `rgba(150,185,200,${0.08 * a})`);
      g.addColorStop(1, `rgba(180,210,225,${0.26 * a})`);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }
    waterDrop(A1[0], A1[1] - wt * 0.6, ps(S * 0.0026 * (0.6 + 0.4 * Math.min(1, u * 2)), z), 1.08, tint, a);
  } else {
    // 先の玉が離れて落ちる（JET_T1 で頂上 0 から自由落下）
    const tb = b - JET_T1,
      y = Math.max(0, S * 0.006 - 0.5 * G * tb * tb * 0.3);
    if (y > 0) {
      const B = P(x, y, z);
      waterDrop(B[0], B[1], ps(S * 0.0024, z), 1.05, tint, a);
    }
  }
}
