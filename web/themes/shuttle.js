/* SHUTTLE（shuttle2.js）の「主エンジン点火試験」を描く部品。段取り・炎・蒸気の流体の計算は shuttle_ignite.js。
   座標は NASA の写真（design/shuttle/src.webp、1042×936）の px で、shuttle2.js の IGMAP が今の絵の座標へ移す。
   もとは写真 1 枚のテーマ（旧 SHUTTLE）で、テーマは 2026-12-18 に、その 07・10・11 の描画は 2026-12-23 に消した（Git の記録に残っている） */
import { t as tr } from '../core/i18n.js';
import { CFG } from '../core/config.js';
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import { rgba, off } from './kit.js';
import {
  SEQ,
  ENG,
  DECK,
  ROFI,
  exitAt,
  thrust,
  flare,
  rofiRate,
  mistRate,
  power,
  DONE_T,
  fbm,
  FL,
  GX0,
  GY0,
  GC,
  NX,
  NY,
  advanceSteam,
  shadeSteam,
  upTable,
  upsample,
  toPixels,
  emberColor,
  newEmber,
  stepEmber,
  glare,
  H2JET,
  jetAt,
  jetRate,
  calm
} from './shuttle_ignite.js';
/* 2 つの色を t（0〜1）で混ぜる。tinted は色ごとに絵を覚えるので、t を 8 段に丸めて覚える数を増やしすぎない */
const mixQ = (a, b, t) => {
  const q = Math.round(Math.max(0, Math.min(1, t)) * 8) / 8;
  return a.map((v, i) => Math.round(v + (b[i] - v) * q));
};

const TAU = Math.PI * 2;
/* やわらかな光の点（1 回だけ作る）。灯のにじみと蒸気に使う */
let SPR = null;
export function softDot() {
  if (SPR || typeof document === 'undefined') return SPR;
  const n = 64,
    c = off(n, n),
    g = c.getContext('2d'),
    gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.2, 'rgba(255,255,255,.7)');
  gr.addColorStop(0.5, 'rgba(255,255,255,.2)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, n, n);
  return (SPR = c);
}
/* 色を付けたにじみ（色ごとに 1 回だけ作る） */
const TINT = new Map();
function tinted(col) {
  const key = Array.isArray(col) ? col.join(',') : col;
  let c = TINT.get(key);
  if (c || typeof document === 'undefined') return c || null;
  const spr = softDot(),
    n = 64;
  c = off(n, n);
  const g = c.getContext('2d');
  g.drawImage(spr, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = rgba(col, 1);
  g.fillRect(0, 0, n, n);
  if (TINT.size > 40) TINT.clear();
  TINT.set(key, c);
  return c;
}
/* 灯 1 つ（にじみ＋芯の点）。R＝にじみの半径 */
export function lamp(x, y, R, col, a) {
  if (a < 0.02) return;
  const t = tinted(col);
  ctx.globalAlpha = Math.min(1, a);
  if (t) ctx.drawImage(t, x - R, y - R, R * 2, R * 2);
  ctx.globalAlpha = Math.min(1, a * 1.1);
  ctx.fillStyle = '#fffaf0';
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.7, R * 0.12), 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
}
/* 終了した灯のちらつき（1.2 秒の消えていく間を 16 に分けた明るさ。切れかけの電球のように明滅し、間が長くなって消える） */
export const FLICK = [1, 1, 0.15, 1, 0.85, 0.08, 0.7, 0, 0.55, 0, 0, 0.35, 0, 0, 0.15, 0];
/* ---------- 危険＝主エンジンの点火試験（段取りと計算は shuttle_ignite.js） ----------
   危険（D.level が 1.7 以上）になったら 1 回、T-14 秒から始める。飛び立たない。終わったら、注意より下に戻って 3 分たつまで次は始めない。
   見本はボタンか I キー（shuttle2.js）。そのときは「見本」と書く。 */
const ig = {
  T: null,
  demo: false,
  clock: 0,
  lastEnd: -1e9,
  armed: true,
  embers: [],
  mist: [],
  jets: [],
  jetAcc: 0,
  emAcc: 0,
  mistAcc: 0,
  flick: 0
};
export const igState = ig; // 確かめ用（段取りの今の T を外から読む）。SHUTTLE 2 も同じ段取りを使う
export const igWanted = () => ig.T === null && ig.armed && (D.level || 0) >= 1.7 && ig.clock - ig.lastEnd > 180; // 危険で、始めてよいとき
export function startIgnite(demo) {
  Object.assign(ig, { T: SEQ.BEGIN, demo, embers: [], mist: [], jets: [], emAcc: 0, mistAcc: 0, jetAcc: 0 });
}
const bufs = (n, k) => Array.from({ length: k }, () => new Float32Array(n));
/* 炎の光を写真に当てる：光の強さの絵 × 写真（写真の明るい所ほど強く照り返す。夜空は黒いまま）。画面の半分の細かさ */
const LIT = { w: 0, h: 0, cv: null };
function litLayer(w, h, G, lights) {
  const lw = Math.max(8, Math.ceil(w / 2)),
    lh = Math.max(8, Math.ceil(h / 2));
  if (LIT.w !== lw || LIT.h !== lh) Object.assign(LIT, { w: lw, h: lh, cv: off(lw, lh) });
  if (!LIT.cv) return null;
  const g = LIT.cv.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#000';
  g.fillRect(0, 0, lw, lh);
  g.globalCompositeOperation = 'lighter';
  for (const L of lights) {
    if (L.I <= 0.002) continue;
    const [x, y] = G.P(L.x, L.y),
      R = (L.R * G.s) / 2,
      gr = g.createRadialGradient(x / 2, y / 2, 0, x / 2, y / 2, R * 4);
    for (let i = 0; i <= 8; i++) {
      const f = i / 8,
        q = Math.max(0, 1 / (1 + 16 * f * f) - 1 / 17) * (17 / 16) * Math.min(1, L.I); // 1/(1+d²) を端で 0 に落とす
      gr.addColorStop(f, `rgb(${Math.round(255 * L.c[0] * q)},${Math.round(255 * L.c[1] * q)},${Math.round(255 * L.c[2] * q)})`);
    }
    g.fillStyle = gr;
    g.fillRect(0, 0, lw, lh);
  }
  g.globalCompositeOperation = 'multiply';
  const S = G.src; // 今のコマ（絵か動画。場所は写真の px で）
  g.drawImage(S.img, (G.ox + S.x * G.s) / 2, (G.oy + S.y * G.s) / 2, (S.w * G.s) / 2, (S.h * G.s) / 2);
  g.globalCompositeOperation = 'source-over';
  /* G.clear＝窓の canvas が透明で、景色は後ろの動画（SHUTTLE 2 の開閉・キャップ）。黒い下地のままでは、足したときに
     後ろの動画を覆って画面が暗くなるので、光の無い所を透明にする（濃さ＝いちばん明るい色の値。12-13 作者「点火試験中に
     ビーニーキャップのボタンを押すと画面が暗くなる」） */
  if (G.clear) {
    const im = g.getImageData(0, 0, lw, lh),
      d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      const a = Math.max(d[i], d[i + 1], d[i + 2]);
      if (a) {
        const k = 255 / a;
        d[i] *= k;
        d[i + 1] *= k;
        d[i + 2] *= k;
      }
      d[i + 3] = a;
    }
    g.putImageData(im, 0, 0);
  }
  return LIT.cv;
}
/* 蒸気の層（流体の格子 → 陰影 → B スプラインで広げる → ディザ） */
const SM = { ow: 0, oh: 0, cv: null };
function steamLayer(rw, glows, now) {
  const ow = Math.max(16, Math.min(480, Math.round(rw / 2.2))),
    oh = Math.max(12, Math.round((ow * NY) / NX));
  if (SM.ow !== ow || SM.oh !== oh) {
    Object.assign(SM, { ow, oh, cv: off(ow, oh) });
    if (!SM.cv) return null;
    SM.img = SM.cv.getContext('2d').createImageData(ow, oh);
    SM.tx = upTable(NX, ow);
    SM.ty = upTable(NY, oh);
    SM.tmp = bufs(ow * NY, 4);
    SM.out = bufs(ow * oh, 4);
  }
  const sh = shadeSteam(glows);
  upsample([sh.r, sh.g, sh.b, sh.a], NX, NY, ow, oh, SM.tx, SM.ty, SM.tmp, SM.out);
  toPixels(SM.out[0], SM.out[1], SM.out[2], SM.out[3], SM.img.data, ow * oh, (now * 613) | 0);
  SM.cv.getContext('2d').putImageData(SM.img, 0, 0);
  return SM.cv;
}
/* エンジン 1 基の炎。ノズルの出口の白熱 → 発射台の排気の穴へ落ちる短い炎の柱（芯はわずかに青白く、縁は水素に混じるナトリウムの橙）→ 衝撃波の明るい円盤。
   出力が落ち着くと（calm）、橙が消えて青白い透きとおった炎になり、衝撃波のひし形（マッハダイヤモンド）が並ぶ（2026-12-09 作者） */
function engineFlame(e, T, P, s, fl) {
  const p = thrust(e, T),
    f = flare(e, T),
    cm = calm(e, T);
  if (p < 0.004 && f < 0.01) return;
  const [ex, ey, ang] = exitAt(e, T),
    [sx, sy] = P(ex, ey),
    x = 0,
    y = 0, // ここから下は、首振りしたノズルの向きにそろえた座標（出口が原点）
    r = e.r * s,
    L = Math.max(4 * s, P(0, DECK + 7)[1] - sy),
    a = Math.min(1, p * fl);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ang);
  // 点火と停止の瞬間の、水素がはぜる橙の炎（にじみ）
  if (f > 0.01) {
    const t = tinted([255, 128, 48]),
      R = (12 + 16 * Math.min(1.4, f)) * s;
    ctx.globalAlpha = Math.min(1, 0.55 * f);
    if (t) ctx.drawImage(t, x - R, y + r * 0.6 - R * 0.8, R * 2, R * 1.7);
  }
  if (a < 0.01) return ctx.restore();
  if (e.id === 1) {
    // 1 番は 2・3 番の奥。炎の柱は隠れて、出口の光だけがにじむ
    const t = tinted(mixQ([255, 214, 170], [205, 222, 255], cm)),
      R = r * 1.6;
    ctx.globalAlpha = 0.6 * a;
    if (t) ctx.drawImage(t, x - R, y - R * 0.5, R * 2, R);
    ctx.restore();
    return;
  }
  // 炎の柱：縁の橙
  const gO = ctx.createLinearGradient(0, y, 0, y + L);
  const o0 = mixQ([255, 180, 110], [150, 180, 255], cm),
    o1 = mixQ([255, 120, 50], [110, 140, 255], cm);
  gO.addColorStop(0, `rgba(${o0},${0.45 * a * (1 - 0.35 * cm)})`); // 落ち着くと縁は薄く透きとおる
  gO.addColorStop(1, `rgba(${o1},0)`);
  ctx.globalAlpha = 1;
  ctx.fillStyle = gO;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.95, y);
  ctx.lineTo(x + r * 0.95, y);
  ctx.lineTo(x + r * 0.8, y + L);
  ctx.lineTo(x - r * 0.8, y + L);
  ctx.closePath();
  ctx.fill();
  // 芯：青白く細い
  const gC = ctx.createLinearGradient(0, y, 0, y + L);
  gC.addColorStop(0, `rgba(225,235,255,${(0.7 + 0.2 * cm) * a})`);
  gC.addColorStop(1, `rgba(185,205,255,0)`);
  ctx.fillStyle = gC;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.5, y);
  ctx.lineTo(x + r * 0.5, y);
  ctx.lineTo(x + r * 0.28, y + L);
  ctx.lineTo(x - r * 0.28, y + L);
  ctx.closePath();
  ctx.fill();
  // ノズルの出口：出口いっぱいの白い円盤（本物の録画では、燃焼中は出口が白く光る円盤に見える）と、そのにじみ
  const tw = tinted(mixQ([255, 238, 210], [210, 225, 255], cm));
  ctx.globalAlpha = 0.55 * a;
  if (tw) ctx.drawImage(tw, x - r * 1.9, y - r * 0.9, r * 3.8, r * 1.8);
  ctx.globalAlpha = 1;
  ctx.fillStyle = `rgba(${mixQ([255, 248, 236], [235, 242, 255], cm)},${a})`;
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.08, r * 1.0, Math.max(0.9, r * 0.34), 0, 0, TAU);
  ctx.fill();
  // 衝撃波の円盤（マッハディスク）。出口の少し下に白く
  const md = y + Math.min(L * 0.75, r * 1.1);
  ctx.fillStyle = `rgba(255,252,245,${0.85 * a})`;
  ctx.beginPath();
  ctx.ellipse(x, md, r * 0.42, Math.max(0.7, r * 0.14), 0, 0, TAU);
  ctx.fill();
  // 落ち着いたら：円盤の前後に青白いひし形（衝撃波の縞）。柱が短い（すぐ排気の穴に入る）ので、見えるのは 1〜2 個
  if (cm > 0.02) {
    const td = tinted([170, 200, 255]);
    for (let k = 0; k < 2; k++) {
      const dy = md + k * r * 1.15,
        hw = r * (0.36 - k * 0.08),
        hh = r * 0.5;
      if (dy + hh * 0.5 > y + L) break;
      ctx.globalAlpha = cm * a * (0.55 - k * 0.2);
      ctx.fillStyle = 'rgba(200,220,255,1)';
      ctx.beginPath();
      ctx.moveTo(x, dy - hh * 0.5);
      ctx.lineTo(x + hw, dy);
      ctx.lineTo(x, dy + hh * 0.5);
      ctx.lineTo(x - hw, dy);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = cm * a * 0.35;
      if (td) ctx.drawImage(td, x - hw * 2.2, dy - hh, hw * 4.4, hh * 2);
    }
  }
  ctx.restore();
}
/* 水素の霧が移動式発射台の上面（DECK）に当たったら：そこで止まり、横へ少し散って 0.25 秒ほどで消える。
   2026-12-09 作者「本当にわずか下に、台とエンジンの間にシューッと出るぐらいでいい」 */
function deckHit(m) {
  if (m.y < DECK - 1) return;
  m.y = DECK - 1;
  if (!m.hit) {
    m.hit = 1;
    m.vx = m.vx * 0.5 + (m.vx >= 0 ? 1 : -1) * (20 + Math.random() * 30);
    m.life = Math.min(m.life, m.t + 0.18 + Math.random() * 0.12);
  }
  m.vy = 0;
}
/* 1 フレームぶん：段取りを進め、蒸気を計算し、写真への光・炎・霧・火の粉を描く。左上に重ねる文字の情報を返す */
/* noAuto＝危険でも自分からは始めない（SHUTTLE 2 は整備塔が閉じている間、炎が塔の手前に出てしまうので、塔を開いてから始める） */
export function ignite(w, h, G, now, dts, noAuto) {
  const { s, P } = G;
  ig.clock += dts;
  const lv = D.level || 0;
  if (lv < 1.2) ig.armed = true;
  if (!noAuto && igWanted()) startIgnite(false);
  const T = ig.T;
  if (T !== null) ig.T += dts;
  const run = T !== null,
    pw = run ? power(T) : 0,
    steamQ = run ? power(T - 0.6) : 0; // 放水が沸いて蒸気になるまで少し遅れる
  advanceSteam(dts, steamQ);
  if (!run && !FL.active && !ig.embers.length && !ig.jets.length) return null;
  ig.flick += dts * 9;
  const fl = 0.86 + 0.28 * (fbm(ig.flick, 3.7) - 0.4), // 炎のゆらぎ（ノイズ。くり返しが見えない）
    fr = run ? ENG.reduce((a, e) => a + flare(e, T), 0) : 0,
    rr = run ? rofiRate(T) : 0,
    gl = run ? glare(T) * (0.9 + 0.2 * fbm(ig.flick * 1.7, 5.3)) : 0,
    flameI = Math.min(1.2, pw * fl + fr * 0.45),
    rofiI = rr * (0.55 + 0.25 * fbm(ig.flick * 2.3, 9.1));
  // 写真に当たる光（炎と火花）
  if (G.src && (flameI > 0.01 || rofiI > 0.01 || gl > 0.01)) {
    const lit = litLayer(w, h, G, [
      {
        x: 736,
        y: 742,
        R: 95,
        I: flameI * 0.4,
        c: run ? mixQ([100, 66, 36], [60, 72, 100], calm(ENG[0], T)).map(v => v / 100) : [1, 0.66, 0.36]
      },
      { x: 736, y: 736, R: 30, I: rofiI * 0.6, c: [1, 0.8, 0.5] },
      { x: 736, y: 740, R: 110, I: gl * 0.9, c: [1, 0.68, 0.36] }
    ]);
    if (lit) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(lit, 0, 0, w, h);
      ctx.restore();
    }
  }
  // 炎の芯（1 番は奥なので先に）
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (run) for (const e of [ENG[2], ENG[1], ENG[0]]) engineFlame(e, T, P, s, fl);
  ctx.restore();
  // 冷たい水素の霧：無色の水素が空気の水分を凝らせて白くなり、重いのでノズルの出口から真下へ垂れ落ちる（横へは広がらない）
  const mr = run ? mistRate(T) : 0;
  ig.mistAcc += dts * 70 * mr * (CFG.particles ? 1 : 0.4);
  while (ig.mistAcc > 1) {
    ig.mistAcc -= 1;
    const e = ENG[Math.random() < 0.15 ? 2 : Math.random() < 0.5 ? 0 : 1],
      [ex, ey] = exitAt(e, T);
    ig.mist.push({
      x: ex + (Math.random() - 0.5) * e.r * 1.5,
      y: ey + 1,
      vx: (Math.random() - 0.5) * 2,
      vy: 8 + Math.random() * 8,
      t: 0,
      life: 1.6 + Math.random() * 1.2,
      r0: 2.5 + Math.random() * 2,
      ph: Math.random() * TAU
    });
  }
  if (ig.mist.length > 300) ig.mist.splice(0, ig.mist.length - 300);
  const spr = softDot();
  if (spr && ig.mist.length) {
    ctx.save();
    const tw = tinted([232, 240, 255]);
    for (const m of ig.mist) {
      m.t += dts;
      m.vy = Math.min(40, m.vy + 14 * dts); // 冷たく重いので、落ちるにつれて少し速くなる
      m.vx *= 1 - 1.5 * dts;
      m.x += (m.vx + Math.sin(now * 1.3 + m.ph) * 1.2) * dts; // 横はかすかに揺れるだけ
      m.y += m.vy * dts;
      deckHit(m);
      const q = m.t / m.life;
      if (q >= 1) continue;
      const [x, y] = P(m.x, m.y),
        R = (m.r0 + 6 * Math.sqrt(q)) * s;
      ctx.globalAlpha = 0.4 * Math.min(1, q * 5) * (1 - q * q);
      if (tw) ctx.drawImage(tw, x - R, y - R, R * 2, R * 2);
    }
    ctx.restore();
    ig.mist = ig.mist.filter(m => m.t < m.life);
  }
  // 水素の噴射：エンジンの排気口の横の吹き出し口から、白い霧が斜め下へ勢いよく。広がりながら空気に止められ、最後は垂れる
  const jr = run ? jetRate(T) : 0;
  ig.jetAcc += dts * 320 * jr * (CFG.particles ? 1 : 0.4);
  while (ig.jetAcc > 1) {
    ig.jetAcc -= 1;
    const j = H2JET[Math.floor(Math.random() * H2JET.length)];
    if (Math.random() > j[3]) continue;
    const [jx, jy] = jetAt(j, T), // ノズルの首振りと一緒に動く
      el = Math.PI / 2 - (0.08 + Math.random() * 0.22) * (j[2] ? 1 : 0.4), // ほぼ真下（外へ 5〜17 度。真ん中は真下）
      side = j[2] || (Math.random() < 0.5 ? -1 : 1),
      sp = (70 + Math.random() * 50) * (0.6 + 0.4 * jr);
    ig.jets.push({
      x: jx + (Math.random() - 0.5) * 1.5,
      y: jy,
      vx: side * Math.cos(el) * sp,
      vy: Math.sin(el) * sp,
      t: 0,
      life: 0.3 + Math.random() * 0.25,
      r0: 1.3 + Math.random() * 1.1,
      k: j[3]
    });
  }
  if (ig.jets.length > 500) ig.jets.splice(0, ig.jets.length - 500);
  if (spr && ig.jets.length) {
    ctx.save();
    const tw = tinted([236, 242, 255]);
    for (const m of ig.jets) {
      m.t += dts;
      const k = Math.exp(-2.2 * dts); // 空気に止められる
      m.vx *= k;
      m.vy = m.vy * k + 30 * dts;
      m.x += m.vx * dts;
      m.y += m.vy * dts;
      deckHit(m); // 台の上面に当たると横へ散って、すぐ消える（台より下へは出ない）
      const q = m.t / m.life;
      if (q >= 1) continue;
      const [x, y] = P(m.x, m.y),
        R = (m.r0 + 4 * Math.sqrt(q) + (m.hit ? 3 : 0)) * s;
      ctx.globalAlpha = (0.85 - 0.4 * q) * m.k * Math.min(1, q * 8) * (1 - q * q);
      if (tw) ctx.drawImage(tw, x - R, y - R, R * 2, R * 2);
    }
    ctx.restore();
    ig.jets = ig.jets.filter(m => m.t < m.life);
  }
  // 蒸気（炎の光で下から橙に照らされる）
  if (FL.active) {
    const cw = (run ? mixQ([100, 62, 32], [50, 68, 100], calm(ENG[0], T)) : [100, 62, 32]).map(v => v / 100), // 落ち着くと青白い光で照らす
      glows = [
        { x: 736, y: 770, R: 240, I: flameI * 1.1 * (run ? 1 - 0.35 * calm(ENG[0], T) : 1), c: cw },
        { x: 935, y: 870, R: 110, I: pw * 0.7 * fl, c: cw },
        { x: 500, y: 870, R: 90, I: pw * 0.35 * fl, c: cw }
      ],
      cv = steamLayer(NX * GC * s, glows, now);
    if (cv) {
      const [x0, y0] = P(GX0, GY0);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(cv, x0, y0, NX * GC * s, NY * GC * s);
      ctx.restore();
    }
  }
  // 炎のまぶしさ（蒸気の中で散る光）
  if (flameI > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const cmA = run ? calm(ENG[0], T) : 0,
      [x, y] = P(736, 738),
      tw = tinted(mixQ([255, 188, 120], [150, 180, 255], cmA)),
      th = tinted(mixQ([255, 240, 220], [196, 216, 255], cmA)),
      R1 = (34 + 40 * Math.min(1, flameI)) * s,
      R2 = 12 * s;
    ctx.globalAlpha = Math.min(1, flameI * 0.3 * (1 - 0.55 * cmA)); // 落ち着くと白いまぶしさは引き、透きとおる
    if (tw) ctx.drawImage(tw, x - R1, y - R1 * 0.8, R1 * 2, R1 * 1.6);
    ctx.globalAlpha = Math.min(1, flameI * 0.7 * (1 - 0.5 * cmA));
    if (th) ctx.drawImage(th, x - R2 * 1.6, y - R2, R2 * 3.2, R2 * 2);
    // 落ち着いた炎：蒸気の上からも透けて見える、青白い炎の柱と衝撃波の明るい節（2・3 番）
    if (cmA > 0.02) {
      const tb = tinted([110, 160, 255]),
        tn = tinted([215, 232, 255]);
      for (const e of [ENG[0], ENG[1]]) {
        const [ex, ey] = exitAt(e, T),
          [cx, cy] = P(ex, ey),
          r = e.r * s,
          L = Math.max(4 * s, P(0, DECK + 7)[1] - cy),
          a = cmA * Math.min(1, thrust(e, T) * fl);
        ctx.globalAlpha = 0.42 * a; // 薄い青で、奥の発射台が透けて見える
        if (tb) ctx.drawImage(tb, cx - r * 1.1, cy - r * 0.2, r * 2.2, L + r * 0.6);
        for (let k = 0; k < 2; k++) {
          const dy = cy + r * (0.9 + k * 1.15);
          if (dy > cy + L) break;
          ctx.globalAlpha = (0.8 - k * 0.3) * a;
          if (tn) ctx.drawImage(tn, cx - r * 0.7, dy - r * 0.35, r * 1.4, r * 0.7);
        }
      }
    }
    ctx.restore();
  }
  // 点火の瞬間のまぶしさ：黄白の光が発射台の下を白く飛ばし、外へ橙ににじむ
  if (gl > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const [x, y] = P(736, 742),
      to = tinted([255, 135, 55]),
      ty = tinted([255, 212, 130]),
      tw = tinted([255, 236, 190]),
      R1 = 130 * s,
      R2 = 58 * s,
      R3 = 30 * s;
    ctx.globalAlpha = Math.min(1, gl * 0.45);
    if (to) ctx.drawImage(to, x - R1, y - R1 * 0.7, R1 * 2, R1 * 1.4);
    ctx.globalAlpha = Math.min(1, gl * 0.55);
    if (ty) ctx.drawImage(ty, x - R2, y - R2 * 0.6, R2 * 2, R2 * 1.2);
    ctx.globalAlpha = Math.min(1, gl);
    if (tw) ctx.drawImage(tw, x - R3, y - R3 * 0.55, R3 * 2, R3 * 1.1);
    ctx.restore();
  }
  // 火の粉：6 個の点火器から放射状に。点火のあとは炎の風に外へ吹き飛ばされる
  ig.emAcc += dts * rr * (CFG.particles ? 900 : 300);
  while (ig.emAcc > 1 && ig.embers.length < 2400) {
    ig.emAcc -= 1;
    ig.embers.push(newEmber(ROFI[Math.floor(Math.random() * ROFI.length)], Math.random));
  }
  if (ig.emAcc > 1) ig.emAcc = 0;
  const wind = 250 * pw;
  for (const p of ig.embers) stepEmber(p, dts, wind);
  ig.embers = ig.embers.filter(p => p.t < p.life);
  if (ig.embers.length) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(0.8, 1.1 * s);
    for (let b = 5; b >= 0; b--) {
      // 温度で 6 段に分けて、段ごとに 1 回で描く（筋は 1/45 秒の露光ぶんだけ）
      const tq = (b + 0.5) / 6,
        c = emberColor(tq);
      ctx.strokeStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
      ctx.globalAlpha = Math.min(1, 0.35 + tq * 0.75);
      ctx.beginPath();
      for (const p of ig.embers) {
        const q = Math.pow(1 - p.t / p.life, 0.5) * p.k;
        if (Math.min(5, Math.floor(q * 6)) !== b) continue;
        const [x, y] = P(p.x, p.y),
          [x0, y0] = P(p.x - p.vx / 30, p.y - p.vy / 30); // 筋は 1/30 秒の露光ぶん
        ctx.moveTo(x0, y0);
        ctx.lineTo(x, y);
      }
      ctx.lineWidth = Math.max(0.7, 0.9 * s);
      ctx.stroke();
      if (b >= 3) {
        // 熱い火の粉は光ってにじむ（同じ筋を太く薄く重ねる）
        ctx.globalAlpha = 0.14 + 0.05 * (b - 3);
        ctx.lineWidth = Math.max(2, 3.2 * s);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  if (!run) return null;
  if (T > DONE_T + 3 && ((FL.peak < 0.004 && !ig.embers.length) || T > DONE_T + SEQ.LINGER)) {
    ig.T = null;
    ig.lastEnd = ig.clock;
    ig.armed = false;
    return null;
  }
  const phase =
      T < SEQ.ROFI
        ? '水素の放出'
        : T < SEQ.START
          ? '点火器の火花'
          : T < SEQ.START + 3
            ? '主エンジン点火'
            : T < DONE_T - SEQ.TAIL
              ? '燃焼試験'
              : T < DONE_T + 1
                ? '停止'
                : '蒸気が流れ去る',
    tt = Math.abs(T).toFixed(1).padStart(4, '0');
  return {
    txt: tr('点火試験 T{s}{tt}  {phase}{demo}', { s: T < 0 ? '−' : '+', tt, phase: tr(phase), demo: ig.demo ? tr('（見本）') : '' })
  };
}
