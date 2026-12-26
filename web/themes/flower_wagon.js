/* FLOWER 07：奥の道を行き来する幌馬車（飾り。作者 2026-12-20）。
   道と馬車の絵・道の通り道・遠近の値は tools/flower_wagon_cut.py が作る（wagon_path.js）。
   野原の y＝HZ＋A/Z、x＝CX＋B·X/Z（X＝横、Z＝奥行き m）。馬車の大きさも同じ式（B/Z px/m）で決める。
   ふだんは奥（左の地平線寄り）から斜めに手前へ歩いてきて、窓の右へ抜ける。ときどき（3 割）逆に、右から来て奥へ去る。
   行きは歩く 12 コマの絵（斜め前。道は見る角度がこの絵から ±12 度に収まるよう作ってある）。
   帰りは見本の GIF（後ろ姿 → 真横 → 斜め前に回る 30 コマ）から、「進む向き − 見る向き」に近いコマを選ぶ（左右反転）。
   右の轍を通る（行きは手前側、帰りは奥側）。奥ほどかすむ。
   速さはいつも同じ（SPEED）。歩くコマは前後のコマを混ぜてなめらかにつなぐ。奥の出入りは遠くのかすみに、窓の左右の端では少しずつ薄くなって消える・現れる（作者 2026-12-23）。 */
import { ctx } from '../core/draw.js';
import { off } from './kit.js';
import { HZ, CX, B, A, ROAD_BOX, CELL, PHASES, K, UNIT, PIVOT, FRAME_DEG, WALK, PATH } from './flower/wagon_path.js';

const STEP = 2, // PATH の間隔（m）
  SPEED = 1.8, // 歩く速さ（m/s）
  LANE = 2.1, // 道の真ん中から右の轍まで（m）
  FADE = 26, // 出入りで消える長さ（m）
  X_IN = 205; // 見え始める x（野原の座標。左上の穂の揺れる所より右）
const N = PATH.length;
const sx = p => CX + (B * p[0]) / p[1];
// 道の上の、見え始める所と窓の右の外
let iIn = PATH.findIndex(p => sx(p) >= X_IN),
  iOut = PATH.findIndex(p => sx(p) >= 772 + 70);
if (iIn < 0) iIn = 0;
if (iOut < 0) iOut = N - 1;
const S_IN = iIn * STEP,
  S_OUT = iOut * STEP;

const wg = { mode: 'wait', t: 0, wait: 4 + Math.random() * 6, dir: 1, s: S_IN };

function at(s) {
  const f = Math.max(0, Math.min(N - 1.001, s / STEP)),
    i = Math.floor(f),
    u = f - i,
    p = PATH[i],
    q = PATH[i + 1];
  return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u];
}
function frameOf(deg) {
  let best = 0;
  for (let i = 1; i < FRAME_DEG.length; i++) if (Math.abs(FRAME_DEG[i] - deg) < Math.abs(FRAME_DEG[best] - deg)) best = i;
  return best;
}

let tmp = null;
/** 1 コマ進めて描く（背景の道の上、虫や花より先に）。grassImg＝道の手前のふちの草（車輪の下にかぶせる） */
export function wagon(img, walkImg, grassImg, w, h, s, dt, X, Y) {
  if (!img) return;
  if (wg.mode === 'wait') {
    wg.wait -= dt;
    if (wg.wait <= 0) {
      wg.dir = Math.random() < 0.3 ? -1 : 1; // たまに右から奥へ
      Object.assign(wg, { mode: 'go', t: 0, hold: false, s: wg.dir > 0 ? S_IN : S_OUT });
    }
    return;
  }
  wg.t += dt;
  if (!wg.hold) wg.s += wg.dir * SPEED * dt;
  if ((wg.dir > 0 && wg.s >= S_OUT) || (wg.dir < 0 && wg.s <= S_IN)) {
    Object.assign(wg, { mode: 'wait', wait: 8 + Math.random() * 12 });
    return;
  }
  const [Xc, Zc, ph] = at(wg.s),
    head = wg.dir > 0 ? ph : ph + 180,
    r = (ph * Math.PI) / 180,
    // 進む向きの右手の轍へ
    Xw = Xc + Math.cos(r) * LANE * wg.dir,
    Zw = Zc - Math.sin(r) * LANE * wg.dir,
    bear = (Math.atan2(Xw, Zw) * 180) / Math.PI;
  const rel = ((((head - bear) % 360) + 540) % 360) - 180; // -180〜180（負＝左向き）
  // 行き（右手前へ向かう）は、歩く 12 コマの絵（見る角度 WALK.deg。道はこの角度から ±12 度に収まるよう作ってある）。
  // 帰り（左奥へ去る）は、見本の GIF から向きの近いコマ（左右反転）で、馬だけ前後のコマの脚に切り替えて歩かせる
  const useWalk = walkImg && wg.dir > 0 && Math.abs(rel - WALK.deg) < 30,
    mir = !useWalk && rel < 0,
    step = wg.t * (useWalk ? 12 : 10), // 歩みのコマ（端数は次のコマとの混ぜ具合）
    fr = useWalk ? Math.floor(step) % 12 : frameOf(Math.abs(rel)), // 12 コマで 1 歩（約 1.8m）＝速さに合わせて 12 コマ/秒
    ppm = (B / Zw) * s, // 画面の px / m
    gx = X(CX + (B * Xw) / Zw),
    gy = Y(HZ + A / Zw);
  const S = useWalk
    ? {
        img: walkImg,
        at: n => [(n % 4) * WALK.cell, Math.floor((n % 12) / 4) * WALK.cell],
        sw: WALK.cell,
        sh: WALK.cell,
        pv: WALK.pivot,
        k: ppm / (WALK.unit * WALK.k),
        filter: 'brightness(1.24) contrast(0.74) saturate(0.68) blur(0.35px)', // 昼の光で描かれた絵。野原の明るさに合わせ、遠さの分だけ淡く
        bob: 0
      }
    : {
        img,
        at: (n, f = fr) => [(n % PHASES) * CELL[0], f * CELL[1]], // 歩みの段（GIF と同じ 10 コマ/秒）
        sw: CELL[0],
        sh: CELL[1],
        pv: PIVOT,
        k: ppm / (UNIT * K),
        filter: 'brightness(1.55) contrast(0.72) saturate(0.68) blur(0.35px)', // 見本の GIF は暗い所の明るさなので、野原の日差しに合わせて明るく・淡く
        bob: Math.abs(Math.sin((wg.t * Math.PI * 10) / (PHASES / 2))) * 0.06 * ppm // 1 歩ごとに少し上下
      };
  const k = S.k;
  // 出入りは遠くの草とかすみに溶ける。窓の左右の端でも、体の半分が出るころまでに薄く消える
  const half = Math.max(S.pv[0], S.sw - S.pv[0]) * k || 1,
    soft = v => {
      const u = Math.max(0, Math.min(1, v));
      return u * u * (3 - 2 * u);
    },
    side = soft((w + half * 0.5 - gx) / (half * 1.6)) * soft((gx + half * 0.5) / (half * 1.6)),
    alpha = soft((wg.s - S_IN) / FADE) * side * 0.94;
  wg.at = [gx, gy, ppm, fr, mir, useWalk]; // 確かめ用
  if (alpha <= 0.01) return;
  const cw = Math.ceil(S.sw * k) + 2,
    ch = Math.ceil(S.sh * k) + 2,
    x0 = gx - Math.max(S.pv[0], S.sw - S.pv[0]) * k,
    y0 = gy - S.pv[1] * k - S.bob;
  if (x0 > w || x0 + cw * 2 < 0 || y0 > h || y0 + ch < 0) return;

  // 足もとの影（地面に押しつぶした楕円）
  ctx.save();
  const shw = 3.6 * ppm,
    shh = Math.max(0.8, (A / (Zw * Zw)) * 3.2 * s);
  const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, shw);
  g.addColorStop(0, 'rgba(60,58,44,0.24)');
  g.addColorStop(1, 'rgba(60,58,44,0)');
  ctx.translate(gx, gy);
  ctx.scale(1, shh / shw);
  ctx.translate(-gx, -gy);
  ctx.fillStyle = g;
  ctx.fillRect(gx - shw, gy - shw, shw * 2, shw * 2);
  ctx.restore();

  // 馬車：小さな下書きにコマを描き、遠いほど野原のかすみの色を重ねる（まわりの絵と同じ淡さに）
  if (!tmp || tmp.width < cw || tmp.height < ch) tmp = off(Math.max(cw, tmp?.width || 0), Math.max(ch, tmp?.height || 0));
  const t = tmp.getContext('2d');
  t.clearRect(0, 0, tmp.width, tmp.height);
  t.save();
  t.filter = S.filter;
  if (mir) {
    t.translate(S.sw * k, 0);
    t.scale(-1, 1);
  }
  t.imageSmoothingQuality = 'high';
  t.globalCompositeOperation = 'lighter'; // 割合どうしを足して 1 にする混ぜ方（重ね塗りだと、前のコマが残って最後に急に消える）
  // 帰りの馬車の向きの絵は約 5 度きざみ。替わるときは 0.8 秒かけて混ぜる
  if (wg.view !== fr || wg.walk !== useWalk) {
    wg.old = wg.walk === useWalk ? wg.view : fr;
    Object.assign(wg, { view: fr, walk: useWalk, mix: 0 });
  }
  wg.mix = Math.min(1, wg.mix + dt / 0.8);
  const n0 = Math.floor(step),
    f = step % 1;
  for (const [dirF, m] of useWalk || wg.old === fr || wg.mix >= 1
    ? [[fr, 1]]
    : [
        [wg.old, 1 - wg.mix],
        [fr, wg.mix]
      ])
    for (const [n, a] of [
      [n0, 1 - f],
      [n0 + 1, f]
    ]) {
      if (a * m < 0.004) continue;
      const [cx0, cy0] = S.at(n, dirF);
      t.globalAlpha = a * m;
      t.drawImage(S.img, cx0, cy0, S.sw, S.sh, 0, 0, S.sw * k, S.sh * k);
    }
  t.restore();
  t.globalCompositeOperation = 'source-atop';
  t.fillStyle = `rgba(222,214,198,${0.26 + (0.34 * Zw) / (Zw + 400)})`;
  t.fillRect(0, 0, cw, ch);
  t.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(tmp, 0, 0, cw, ch, gx - (mir ? S.sw - S.pv[0] : S.pv[0]) * k, y0, cw, ch);
  ctx.restore();

  // 道の手前のふちの草を、車輪の下にもう一度かぶせる
  if (grassImg) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(gx - cw, gy - ch, cw * 2, ch * 1.5);
    ctx.clip();
    ctx.drawImage(grassImg, X(ROAD_BOX[0]), Y(ROAD_BOX[1]), grassImg.width * s, grassImg.height * s);
    ctx.restore();
  }
}

if (typeof window !== 'undefined')
  window._debugWagon = {
    go: (dir = 1, u = 0.5, hold = false) => Object.assign(wg, { mode: 'go', t: 0, dir, hold, s: S_IN + (S_OUT - S_IN) * u }), // hold＝その場で止める（確かめ用）
    state: () => ({ ...wg, S_IN, S_OUT })
  };
