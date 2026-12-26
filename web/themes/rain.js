/* テーマ「地底湖」（画面の名前は GROTTO。2026-11-29 に RAIN から改名。設定の保存に使う中の名前は rain のまま）。
   2026-12-07 作者の見本の写真（グローワームの光る鍾乳洞と暗い水面。design/grotto/src.webp）で描き直した。
   写真は tools/grotto_cut.py で切り分け（手前の大きな鍾乳石は縮めて奥行きを残す）、水面と透明なしずくは grotto_lake.js が計算して描く。
   07＝写真の洞窟。
     天井のグローワーム＝プロセス（強い光の点 POOL 個にプロセスを割り当てる。大きさ＝メモリ、明るさ＝そのプロセスの CPU）。
     グローワーム全体の明るさと水面の映り込みの明るさ＝PC の CPU、水面のさざ波の強さ＝PC の CPU。
     鍾乳石の先と奥のグローワームの群れから落ちる透明なしずく＝CPU の多いプロセス上位 8（半分ずつ。落ちる間隔＝CPU：多いほど速く、しずくと冠の大きさ＝メモリ）。
     しずくは本物の大きさ（2026-12-07 夜作者「水滴をもっともっと小さく。冠も水柱も波紋も小さく」）。
     しずくは水面でミルククラウン（冠）と水柱を立て、波紋（波の方程式。ぶつかると干渉する）になる。
     水面のまたたき＝処理の切り替え/s のふだんとの比、起動＝橙のグローワームと底の光が橙のしずく、終了＝赤、端の薄紫の点と名前＝通信先（線は引かない）。
     写真の岩・鍾乳石・グローワームの糸と、奥の銀河のような細かい光、写真の奥の口の向こうの大きな洞（3D の天井に置いたグローワーム。
     距離で大きさと明るさが決まる。grotto_lake.js の farPts）、透き通った青い水の底の石と光の網は飾り。グローワームの色は基本色の色相の鮮やかな青（gwCol）なので、異常時は注意・危険の色へ移る
   10＝同じ写真の、水面に近い所。司令役＝縮めた大きな鍾乳石の先の光るしずく、サブエージェント＝奥へ遠ざかる水面に浮かぶ光。
   11＝水色の帯 */
import { t as tr } from '../core/i18n.js';
import { CFG } from '../core/config.js';
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import { mcol, hash } from '../core/util.js';
import {
  C,
  rgba,
  pal,
  glowDot,
  label,
  named,
  kernelRate,
  fieldFooter,
  agents,
  placer,
  centerReadout,
  legend,
  SD,
  arcSpan,
  textBox,
  fnt,
  ellipseSkip,
  causeSpot,
  causeDraw
} from './kit.js';
import { tokenBars } from './space.js';
import { topPicker, startFits, sideLabels, extraNames, commLines, alarmTint, orchName, connectors, nameText } from './common5.js';
import {
  SW,
  HY,
  GLOW,
  TIPS,
  STAL,
  G,
  EX,
  ORDER,
  POOL,
  gR,
  HALO,
  glowSprite,
  glowLayers,
  view,
  EXM,
  EXT,
  drawSurround,
  rockEdges,
  openAt,
  drawRibs,
  ready,
  failed,
  stalImg,
  drawCave,
  drawFore,
  makeLake,
  lake,
  poke,
  proj,
  lift,
  hit,
  waterDrop,
  hangingDrop,
  splash,
  JET_T1,
  gwCol
} from './grotto_lake.js';

const LILAC = '#c9bcff';

/* グローワームの層（飾りの分。写真の座標 ×k で作り、色か k が変わったときだけ作り直す。07・10 で k が違う）。
   色が移っている間（注意・危険へ）は、同じ k の層を 0.3 秒に 1 回だけ作り直す（奥の銀河の点が 1 万あり、1 回 30ms ほどかかる） */
const GL = new Map();
/* 岩のふちの内側（写真の側）で切り抜く。左・右・上の線ごとに切り抜きを重ねる */
function clipRock(V, w, h) {
  const { L, R, T } = rockEdges();
  for (const [pts, ex, ey] of [
    [L, w + 9, null],
    [R, -9, null],
    [T, null, h + 9]
  ]) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, V.X(x), V.Y(y)));
    if (ey === null) {
      ctx.lineTo(ex, V.Y(pts[pts.length - 1][1]));
      ctx.lineTo(ex, V.Y(pts[0][1]));
    } else {
      ctx.lineTo(V.X(pts[pts.length - 1][0]), ey);
      ctx.lineTo(V.X(pts[0][0]), ey);
    }
    ctx.closePath();
    ctx.clip();
  }
}
function decoLayers(k, col) {
  const kk = k.toFixed(4),
    key = `${kk}:${col.join()}`,
    t = performance.now();
  let L = GL.get(key);
  if (!L) {
    const prev = GL.get(kk);
    if (prev && t - prev.t < 300) return prev.L;
    if (GL.size > 8) GL.clear();
    L = glowLayers(k, col);
    GL.set(key, L);
    GL.set(kk, { L, t });
  }
  return L;
}
/* またたき：3 つの組ごとにゆっくり明るさが揺れる */
const twk = (j, now) => 0.78 + 0.22 * Math.sin(now * (0.37 + 0.11 * j) + j * 2.1);

/* プロセス → グローワームの番号（強い光 POOL 個の中で。PID から決め、ふさがっていれば次へ） */
const SLOT = new Map();
function slotOf(pid, used) {
  let s = SLOT.get(pid);
  if (s !== undefined && !used.has(s)) return s;
  s = Math.floor(hash('gw' + pid) * POOL);
  for (let n = 0; n < POOL && used.has(s); n++) s = (s + 1) % POOL;
  SLOT.set(pid, s);
  return s;
}

/* ---------- 07 地底湖 ---------- */
const pick = topPicker(8);
const st = { L: makeLake(), drops: [], next: new Map(), seen: new Set(), sparkAcc: 0, sparks: [], seed: 1, gl: 0.6 };
const rnd = () => {
  st.seed = (st.seed * 16807) % 2147483647;
  return st.seed / 2147483647;
};
const SWELL7 = 0.9, // 鍾乳石の先でしずくがふくらむ秒
  CAM_W = 1.5, // 07 の水面を見る目線の高さ（m。2026-12-07 深夜作者「目線を高く」で 0.35 → 1.05、12-08「視点をもう少し上げて」で 1.5）
  DEEP7 = 3.6; // 07 の湖底が見える浅瀬の奥行き（m）。この先で急に深くなり、底は見えない
/* 奥のグローワームの群れからも落ちる（2026-12-07 夜作者「奥のグローワームのほうからも落ちる」）。
   写真の強い光の点のうち、奥の暗がり（水面に近い所）にあるものから、互いに離して 12 か所。奥行きは水面に近いほど遠く */
let FAR = null;
function farTips() {
  if (FAR) return FAR;
  const c = GLOW.filter(g => g[1] > 330 && g[1] < HY - 60 && g[0] > 280 && openAt(g[0], g[1], 20)).sort(
      (a, b) => b[2] - a[2] || a[0] - b[0]
    ),
    out = [];
  for (const [x, y] of c) {
    if (out.length >= 12) break;
    if (out.some(t => Math.hypot(t[0] - x, t[1] - y) < 70)) continue;
    out.push([x, y + 2, 3.6 + 3 * Math.min(1, (y - 330) / (HY - 390)), 0.45]);
  }
  return (FAR = out);
}

function d07(w, h, now, dt) {
  pal();
  const GW = gwCol(C.base);
  if (!ready()) {
    ctx.fillStyle = '#04080e';
    ctx.fillRect(0, 0, w, h);
    label(failed() ? '絵（web/themes/grotto/）を読めません' : '…', w / 2, h / 2, rgba(C.hi, 0.6), 12, 'center');
    return;
  }
  const S = D.S,
    load = (S ? D.disp.cpu : 0) / 100,
    s = Math.max(0.3, Math.min(w / 900, h / 840));
  // 写真を引いて、まわりの高い洞（drawSurround）ごと窓に収める。水平線は窓の HR の高さ（2026-12-07 深夜作者「目線を高くして
  // 洞窟の天井の高さを出す」。前は写真を窓いっぱいにして、水平線が下から 1/3 だった）。窓が縦長なら左右を切る
  const HR = 0.66, // 12-08「天井を高く」で 0.55 → 0.6、午後「壮大なスケールで」で 0.66（アーチの上に高い天井）
    vs = Math.max(w / (SW + 2 * EXM), (h * HR) / (HY + EXT)),
    V = view(vs, (w - SW * vs) / 2, h * HR - HY * vs);
  // グローワーム全体の明るさ＝PC の CPU（ゆっくり寄せる）
  st.gl += (0.45 + 0.85 * Math.min(1, load) - st.gl) * (1 - Math.exp(-Math.min(0.1, dt) / 1.5));
  const gl = st.gl;
  const { all, top, topSet } = pick(now),
    kr = kernelRate();
  // プロセス → グローワーム（上位 8 はしずくなので除く）
  const used = new Set(),
    gw = [];
  for (const p of all) {
    if (topSet.has(p.o.pid) || p.fade <= 0) continue;
    const sl = slotOf(p.o.pid, used);
    used.add(sl);
    gw.push([p, ORDER[sl]]);
  }
  if (SLOT.size > 900) for (const pid of SLOT.keys()) if (!D.nodes.has(pid)) SLOT.delete(pid);
  const gwAt = new Map(gw.map(([p, i]) => [p.o.pid, [V.X(GLOW[i][0]), V.Y(GLOW[i][1])]]));
  const procGlow = (p, i, k, X, Y, g) => {
    const [, , d] = GLOW[i],
      col = p.dead ? C.crit : p.fresh ? C.warn : GW,
      r = gR(i) * HALO * k * Math.min(2, 0.75 + Math.sqrt(Math.max(0, p.o.mem)) * 0.03),
      al = Math.min(1, (0.3 + d / 160) * gl * (0.75 + 0.9 * p.heat) + (p.fresh ? 0.4 : 0)) * p.fade;
    g.globalAlpha = al * (0.85 + 0.15 * Math.sin(now * 0.45 + hash('gt' + p.o.pid) * 6.283));
    g.drawImage(glowSprite(col), X - r, Y - r, 2 * r, 2 * r);
  };
  // 水面に映るグローワーム（映り込みの元に、今の明るさで足す）
  const glowTo = add => {
    for (let j = 0; j < POOL; j++)
      if (!used.has(j)) {
        const i = ORDER[j],
          [x, y, d] = GLOW[i];
        add(x, y, gR(i), GW, Math.min(1, (0.2 + d / 140) * gl * twk(i % 3, now)));
      }
    for (const [p, i] of gw) {
      const [x, y, d] = GLOW[i];
      add(
        x,
        y,
        gR(i) * 1.3,
        p.dead ? C.crit : p.fresh ? C.warn : GW,
        Math.min(1, (0.3 + d / 160) * gl * (0.75 + 0.9 * p.heat) + (p.fresh ? 0.4 : 0)) * p.fade
      );
    }
  };
  const deco = { col: GW, a: [0, 1, 2].map(j => Math.min(1, gl * twk(j, now))) };

  // ---- 洞窟の写真 → 水面（映り込みを波で揺らす）→ 左の岸 ----
  ctx.fillStyle = '#020408';
  ctx.fillRect(0, 0, w, h);
  drawCave(V);
  drawSurround(V, GW, gl);
  drawRibs(V, w, h, GW, gl);
  lake(st.L, V, w, h, now, dt, {
    amb: 0.15 + 1.1 * Math.min(1, load),
    refl: 0.75 + 0.5 * Math.min(1, load),
    glow: glowTo,
    deco,
    hc: CAM_W,
    deep: DEEP7,
    bwMax: 360,
    res: 0.45 // 湖底の石と光の網が見えるよう 0.36 → 0.45（2026-12-07 夜）
  });
  const K = st.L.K,
    yh = K.yh,
    P = (x, y, z) => proj(K, x, y, z),
    ps = (m, z) => (K.F * m * K.ws) / Math.max(0.05, z); // 目線を上げて遠くなったぶん（ws 倍）、しずく・冠は画面で前と同じ大きさ
  drawFore(V, true);
  // ---- 天井のグローワーム（飾りの層は画面の大きさで作る） ----
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  ctx.rect(0, 0, w, yh);
  ctx.clip();
  // 写真の上の飾りの層（奥の天井の面・銀河）は、まわりの岩にかぶらないよう、岩のふちの内側だけ（プロセスの光は切らない）
  ctx.save();
  clipRock(V, w, h);
  decoLayers(V.s, GW).forEach((c, j) => {
    ctx.globalAlpha = Math.min(1, gl * twk(j, now));
    ctx.drawImage(c, V.ox, V.oy);
  });
  for (let j = 0; j < POOL; j++)
    if (!used.has(j)) {
      const i = ORDER[j],
        [x, y, d] = GLOW[i],
        r = gR(i) * HALO * V.s;
      ctx.globalAlpha = Math.min(1, (0.2 + d / 140) * gl * twk(i % 3, now));
      ctx.drawImage(glowSprite(GW), V.X(x) - r, V.Y(y) - r, 2 * r, 2 * r);
    }
  ctx.restore();
  for (const [p, i] of gw) procGlow(p, i, V.s * 1.15, V.X(GLOW[i][0]), V.Y(GLOW[i][1]), ctx);
  ctx.restore();

  // ---- しずくの落ちる鍾乳石の先（窓に見えていて、真下が水面の計算の中に入るもの） ----
  const tipsOf = list => {
    const out = [];
    for (const [tx, ty, z1, kz] of list) {
      const z = z1 * K.ws;
      const X = V.X(tx),
        Y = V.Y(ty);
      if (X < 12 || X > w - 12 || Y < 2 || Y > yh - 6) continue;
      const [x, y] = lift(K, X, Y, z),
        q = P(x, 0, z);
      if (q[1] > h - 6 || y < 0.05) continue;
      out.push({ X, Y, x, y, z, kz, T: Math.sqrt((2 * y) / G) });
    }
    return out;
  };
  const near = tipsOf(TIPS.filter(t => openAt(t[0], t[1]))),
    far = tipsOf(farTips()),
    tips = near.concat(far);
  // 上位 8 は、手前の鍾乳石と奥のグローワームの群れに半分ずつ
  const tipOf = new Map();
  top.forEach((p, i) => {
    const L = (i % 2 && far.length) || !near.length ? far : near;
    if (p && L.length) tipOf.set(p.o.pid, L[(i >> 1) % L.length]);
  });
  // しずくを予約する：上位8は CPU に応じた間隔で（ふくらみ始め → 離れる → 落ちる）、起動したプロセスは 1 回（底の光が橙）
  const addDrop = (tp, t0, a, tint) => {
    st.drops.push({ tp, t0, a, tint, hit: t0 + SWELL7 + tp.T, poked: 0 });
    if (st.drops.length > 40) st.drops.splice(0, st.drops.length - 40);
  };
  for (const p of top) {
    if (!p || p.dead) continue;
    const pid = p.o.pid,
      tp = tipOf.get(pid),
      iv = Math.max(1.6, Math.min(10, 2.8 / (0.25 + p.o.cpu / 6)));
    if (!tp) continue;
    let nx = st.next.get(pid);
    if (nx === undefined) st.next.set(pid, (nx = now + rnd() * iv));
    if (now >= nx) {
      addDrop(tp, nx, 0.7 + Math.min(0.6, Math.sqrt(Math.max(1, p.o.mem)) / 50), null);
      st.next.set(pid, nx + Math.max(iv, SWELL7 + 0.2) * (0.85 + rnd() * 0.3));
    }
  }
  if (st.next.size > 40) for (const pid of st.next.keys()) if (!topSet.has(pid)) st.next.delete(pid);
  for (const p of all)
    if (p.fresh && !st.seen.has(p.o.pid)) {
      st.seen.add(p.o.pid);
      if (tips.length) addDrop(tips[Math.floor(hash('f' + p.o.pid) * tips.length)], now, 0.8, C.warn);
    }
  if (st.seen.size > 600) st.seen.clear();
  // 水面のまたたき＝処理の切り替え（ふだんとの比で数）
  if (CFG.particles) {
    st.sparkAcc += dt * Math.min(14, 3 * kr);
    while (st.sparkAcc >= 1) {
      st.sparkAcc -= 1;
      const z = (1.2 + rnd() * 6) * K.ws,
        hx = (Math.max(K.cxp, w - K.cxp) / K.F) * z;
      st.sparks.push({ x: (rnd() * 2 - 1) * hx, z, t: now, life: 1.4 + rnd(), k: 0.5 + rnd() * 0.5 });
    }
  }
  st.sparks = st.sparks.filter(q => now - q.t < q.life);
  if (st.sparks.length > 80) st.sparks.splice(0, st.sparks.length - 80);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const q of st.sparks) {
    const a = (now - q.t) / q.life,
      P0 = P(q.x, 0, q.z);
    glowDot(P0[0], P0[1], Math.max(0.6, Math.min(1.6, 2.4 / P0[2]) * Math.max(0.6, s)), GW, 0.4 * q.k * Math.sin(Math.PI * a));
  }
  ctx.restore();

  // ---- しずく：先でふくらむ → 離れて落ちる → 水面で冠と水柱 → 波紋（波の計算にへこみを入れる） ----
  for (const d of st.drops) {
    const { tp } = d,
      b = now - d.hit,
      r0 = ps(0.0022 * EX * d.a * (0.7 + 0.5 * tp.kz), tp.z); // 半径 2mm ほど
    if (now < d.t0 + SWELL7) {
      hangingDrop(tp.X, tp.Y, r0, (now - d.t0) / SWELL7, d.tint);
      continue;
    }
    if (b < 0) {
      const tf = now - d.t0 - SWELL7,
        y = tp.y - 0.5 * G * tf * tf,
        v = G * tf,
        B = P(tp.x, Math.max(0, y), tp.z);
      waterDrop(B[0], B[1], r0, 1 + Math.min(0.22, v * 0.04), d.tint); // 落ちるほど少し縦に伸びる（空気の抵抗で底が平たくなる手前）
      continue;
    }
    if (!d.poked) {
      poke(st.L, tp.x, tp.z, d.a * (0.7 + 0.5 * tp.kz));
      d.poked = 1;
    }
    if (d.poked === 1 && b > JET_T1 + 0.2) {
      poke(st.L, tp.x, tp.z, 0.3 * d.a, 0.012); // 水柱の先の玉が落ちて、もう一度小さな波紋
      d.poked = 2;
    }
    splash(P, ps, tp.x, tp.z, b, d.a * (0.7 + 0.5 * tp.kz), d.tint);
  }
  st.drops = st.drops.filter(d => now - d.hit < 3);

  // ---- 中央の CPU・凡例・札・通信先 ----
  const legItems = [
    'グローワーム＝プロセス（大きさ＝メモリ、明るさ＝CPU）',
    '全体の明るさ・水面の映り込みとさざ波＝PC の CPU',
    'しずく＝上位8（鍾乳石と奥から。間隔＝CPU、大きさ＝メモリ）',
    '水面のまたたき＝処理の切り替え',
    '端の薄紫の点＝通信先',
    '起動＝橙、終了＝赤',
    '岩・鍾乳石・光る糸・奥の洞の光・湖底は飾り'
  ];
  const cs = Math.max(0.55, Math.min(1, s * 1.1)),
    cx = w / 2,
    cy = Math.max(yh * 0.55, legend(w, legItems, 16, false)[3] + 32 * cs);
  centerReadout(cx, cy, cs);
  const fits = startFits(w, now, legItems, [cx - 50 * cs, cy - 40 * cs, cx + 50 * cs, cy + 30 * cs]);
  const tipScr = pid => {
    const tp = tipOf.get(pid);
    return tp ? [tp.X, tp.Y] : null;
  };
  const where = pid => tipScr(pid) || gwAt.get(pid) || null;
  const cz = causeSpot(fits, all, where, w, now);
  const lv = sideLabels(
    fits,
    top.map(p => ({ p, at: (p && tipScr(p.o.pid)) || [cx, h / 2] })),
    w,
    h,
    cx
  );
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, h, where, fits, { col: LILAC, lines: false });
  causeDraw(cz, { halo: true });
  alarmTint(w, h, cx, h * 0.6);
  legend(w, legItems);
  fieldFooter(w, h, now, cx, h * 0.62, 400 * s, E.list.length, 'またたき');
}

/* ---------- 10 地底湖のエージェント（2026-12-01 作者「PROCESS FIELD の水滴のように奥行きを持って配置。曲線の指令ではなく、天井から雫が落ちて波紋が広がるように」） ----------
   07 と同じ写真の洞窟の、水面に近い所（2026-12-07 作者「それに合わせて ORBIT もテーマに合わせる」）。水面は 07 と同じ計算（写真の映り込みを波で揺らす）。
   グローワーム（飾り）の明るさ＝PC の CPU。
   司令役＝写真の大きな鍾乳石（縮めたもの）の先にたまった大きな光るしずく。サブエージェント＝湖面に浮かぶ光（奥ほど上・小さく・暗く）。湖面の輪＝その子の場所、外の弧＝作業の進み。
   渡す（data.js の e.hs から）：子の真上の小さな鍾乳石の先に、底が司令役の色に光る透明なしずくがふくらんで落ち、水面に冠と水柱が立って波紋が広がる（波の計算）。
   返す（e.he から。失敗した子は返さない）：波紋が子へ縮み、小さな光が天井へ昇る（着くと司令役のしずくがかすかに明るむ）。
   作業中は、その子の所にときどき小さな透明な雫が落ちて静かな波紋（作業中を写すだけで、値ではない）。失敗は危険色の点滅、待機中は薄く。
   本当の会話は輪・弧が実線、自己申告ログは破線（設計原則1） */
const st10 = { L: makeLake(), poked: new Set() };
const SWELL = 0.35, // 天井でしずくがふくらむ秒
  FALL = 0.6, // 落ちる秒（天井の高さはどの子も同じなので、奥でも手前でも同じ）
  RIP10 = 2.4; // 波紋が消えるまでの秒
/* 広がる輪。busy なら外へ広がり続け、そうでなければ静かな輪。dashed＝自己申告 */
/* skip＝輪を切って抜く箱の並び（10 の名前。広がる波紋の線を文字にかけない） */
function rings(x, y, r, col, now, busy, alpha, dashed, n = 3, skip = []) {
  ctx.save();
  if (dashed) ctx.setLineDash([4, 3]);
  for (let j = 0; j < n; j++) {
    const q = busy ? (now * 0.35 + j / n) % 1 : (j / n) * 0.6 + 0.2,
      rr = r * (0.4 + 1.6 * q),
      al = alpha * (busy ? 1 - q : 0.5 * (1 - q));
    ctx.strokeStyle = rgba(col, al);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ellipseSkip(x, y, rr, rr * 0.92, skip, 3);
    ctx.stroke();
  }
  ctx.restore();
}
/* 写真の大きな鍾乳石（縮めたもの。stal.webp）を、先が (x, y) に来るよう高さ L で描く。返すのは描いた箱 */
function stal(x, y, L, a) {
  const k = L / STAL[3],
    x0 = x - STAL[2] * k,
    y0 = y - STAL[3] * k;
  ctx.globalAlpha = a;
  ctx.drawImage(stalImg(), x0, y0, STAL[0] * k, STAL[1] * k);
  ctx.globalAlpha = 1;
  return [x0, y0, x0 + STAL[0] * k, y0 + STAL[1] * k];
}
/* 平たい光のにじみ（湖面の上の楕円） */
function glowEll(x, y, rx, ry, col, a) {
  if (a <= 0.003 || rx < 0.5) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, Math.max(0.05, ry / rx));
  const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, rgba(col, a));
  gr.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = gr;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, 7);
  ctx.fill();
  ctx.restore();
}
function d10(w, h, now) {
  pal();
  const A = agents(),
    k = Math.max(0.35, Math.min(w / 420, h / 480)),
    cx = w / 2,
    hy = Math.round(h * 0.4); // 奥の水際
  if (!ready()) {
    ctx.fillStyle = '#04080e';
    ctx.fillRect(0, 0, w, h);
    return;
  }
  // 写真：水面（HY）を窓の hy に合わせ、横は窓いっぱい。グローワームの明るさ＝PC の CPU
  const vs = Math.max(w / SW, hy / HY),
    V = view(vs, (w - SW * vs) / 2, hy - HY * vs),
    load = D.S ? Math.min(1, D.disp.cpu / 100) : 0,
    gl = 0.45 + 0.85 * load,
    GW = gwCol(C.base);
  const deco = { col: GW, a: [0, 1, 2].map(j => Math.min(1, gl * twk(j, now))) };
  drawCave(V);
  const dt10 = Math.min(0.1, Math.max(0, now - (st10.t ?? now)));
  st10.t = now;
  lake(st10.L, V, w, h, now, dt10, { amb: 0.12 + 0.9 * load, refl: 0.75 + 0.5 * load, deco, share: st.L, bwMax: 220, res: 0.5, every: 3 });
  drawFore(V);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  ctx.rect(0, 0, w, hy);
  ctx.clip();
  decoLayers(V.s, GW).forEach((c, j) => {
    ctx.globalAlpha = Math.min(1, gl * twk(j, now));
    ctx.drawImage(c, V.ox, V.oy);
  });
  ctx.restore();
  const K10 = st10.L.K,
    P10 = (x, y, z) => proj(K10, x, y, z),
    ps10 = (m, z) => (K10.F * m) / Math.max(0.05, z);
  const mg = A.conns.length && w > 330 ? 76 : 10,
    fits = placer(),
    R0 = Math.max(16, 34 * k),
    oy = 24 + R0 * 1.2,
    oc = A.sess ? mcol(A.orch) : '#8094a8';
  /* 奥行き：子は湖面の上の段（奥＝上・小さく・暗く、手前＝下・大きく）に並ぶ。画面の高さは 1/奥行き に比例するので、
     段の縮み s＝（段の高さ − 水際）÷（手前の段 − 水際）。天井の高さはどの子も同じなので、子の真上の天井も奥ほど水際へ寄る */
  const rB = Math.max(9, 14 * k), // 手前の子の輪の半径
    gap = Math.max(24, 34 * k), // 段の間の最小の高さ（名前が重ならない）
    yN = h - Math.max(16, h * 0.07),
    yF = hy + Math.max(16, (h - hy) * 0.16),
    maxRows = Math.max(1, Math.floor((yN - yF) / gap) + 1),
    Kc = (hy - 4) / (yN - hy); // 手前の段の真上の天井が窓の上の端に来る
  const nameW = m => {
    const b = textBox(m, 0, 0, 11, 'left', true);
    return b[2] - b[0] - 4;
  };
  const nmax = Math.max(30, ...A.subs.map(a => nameW(a.m))),
    sc = y => Math.max(0.3, (y - hy) / (yN - hy)),
    rxOf = s => rB * (0.45 + 0.55 * s),
    cell = s => rxOf(s) * 2.8 + 6 + nmax + 16, // 輪（進みの弧まで）＋名前＋すき間
    usable = w - 2 * mg,
    rowW = s => Math.max(cell(s), usable * (0.62 + 0.38 * s)), // 奥の段ほど狭い（遠近）
    rowsAt = n => Array.from({ length: n }, (_, j) => (n === 1 ? yF + (yN - yF) * 0.6 : yF + ((yN - yF) * j) / (n - 1))),
    capsOf = ys => ys.map(y => Math.max(1, Math.floor(Math.min(usable, rowW(sc(y))) / cell(sc(y)))));
  // 人数ぶんの段（入るだけ）。1 人ずつ違う奥行きに置き、段に入りきらなければ手前の段から横に並べる
  let nR = Math.max(1, Math.min(A.subs.length, maxRows)),
    ys = rowsAt(nR),
    caps = capsOf(ys);
  const cap = caps.reduce((a, b) => a + b, 0),
    shown = A.subs.slice(0, A.subs.length > cap ? cap - 1 : cap),
    more = A.subs.length - shown.length;
  if (shown.length && shown.length < nR) {
    nR = shown.length;
    ys = rowsAt(nR);
    caps = capsOf(ys);
  }
  const cnt = ys.map(() => (shown.length ? 1 : 0));
  for (let left = shown.length - nR, j = nR - 1; left > 0; j = j > 0 ? j - 1 : nR - 1)
    if (cnt[j] < caps[j]) {
      cnt[j]++;
      left--;
    }
  const pos = new Map([[A.orch, [cx, oy]]]),
    geo = [];
  let i0 = 0;
  ys.forEach((y, j) => {
    const s = sc(y),
      n = cnt[j],
      c = cell(s),
      rw = Math.min(usable, Math.max(rowW(s), n * c)),
      x0 = cx - rw / 2 + Math.max(0, rw - n * c) * ((j * 0.618 + 0.31) % 1); // 段ごとに横へずらす（雫がどの子のものか分かるように）
    for (let q = 0; q < n; q++) {
      const a = shown[i0++],
        rx = rxOf(s),
        x = x0 + q * c + rx * 1.4 + 4;
      pos.set(a.m, [x, y]);
      const fail = a.s === 'fail',
        kk = fail ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now * 7)) : a.s === 'idle' ? 0.4 : a.s === 'done' ? 0.8 : 1;
      geo.push({
        a,
        x,
        y,
        s,
        rx,
        ry: rx * (0.14 + 0.3 * s), // 手前ほど丸く、奥ほど平たい
        yc: hy - (y - hy) * Kc, // 真上の天井
        hb: rx * (0.2 + 0.25 * s), // 光が水面から浮いている高さ
        col: fail ? C.crit : mcol(a.m),
        al: kk * (0.5 + 0.5 * s), // 奥ほど暗い
        nb: textBox(a.m, x + rx * 1.4 + 6, y + 4, 11, 'left', true)
      });
    }
  });
  // 渡す・返すの時刻（data.js の印だけで決める。同じモデルの子が何人いても、出来事ごとに見る）
  const rt = A.rt;
  geo.forEach(g => {
    g.gives = [];
    g.rets = [];
    if (A.sess)
      for (const x of A.sess.events) {
        if (x.model !== g.a.m) continue;
        const hs = x.hs ?? x.start,
          he = x.he ?? x.end;
        if (rt >= hs && rt - hs < SWELL + FALL + RIP10) g.gives.push(rt - hs);
        if (x.ok !== false && rt >= he && rt - he < 2) g.rets.push(rt - he);
      }
  });
  const dash = SD([4, 3]);
  // 湖面：司令役と子の映り込み、子の場所の輪、波紋
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const oa = A.sess ? 1 : 0.45,
    bump = geo.reduce((b, g) => Math.max(b, ...g.rets.map(t => (t > 1.5 && t < 2 ? Math.sin((Math.PI * (t - 1.5)) / 0.5) : 0))), 0),
    beat = (A.orchBusy ? 0.75 + 0.25 * Math.sin(now * 2.2) : 0.8) + 0.3 * bump; // 返すが天井に着くと、司令役のしずくがかすかに明るむ
  glowEll(cx, hy + (hy - oy) * 0.6, R0 * 1.6, R0 * 0.35, oc, 0.1 * oa * beat);
  // 子の輪と波紋。広がった波紋が子の名前にかかる所は抜く（名前の文字に線をかけない）
  const nbs = geo.map(g => g.nb),
    ring = (g, rr, al, lw) => {
      ctx.strokeStyle = rgba(g.col, al);
      ctx.lineWidth = lw;
      ctx.beginPath();
      ellipseSkip(g.x, g.y, rr, rr * (g.ry / g.rx), nbs, 3);
      ctx.stroke();
    };
  ctx.setLineDash(dash);
  for (const g of geo) {
    const wob = Math.sin(now * 0.8 + hash('m' + g.a.m) * 6.283) * 0.8 * g.s,
      L = g.rx * 1.8,
      gr = ctx.createLinearGradient(0, g.y, 0, g.y + L);
    gr.addColorStop(0, rgba(g.col, 0.3 * g.al));
    gr.addColorStop(1, rgba(g.col, 0));
    ctx.fillStyle = gr;
    ctx.fillRect(g.x - Math.max(0.8, g.rx * 0.12) + wob, g.y, Math.max(1.6, g.rx * 0.24), L); // 浮かぶ光の映り込み
    glowEll(g.x, g.y, g.rx * 2.2, g.ry * 2.2, g.col, 0.22 * g.al);
    ring(g, g.rx, 0.65 * g.al, 1); // 子の場所の輪
    const lw = 0.6 + 0.6 * g.s;
    // 渡したしずくが水面に着いたら、波の計算にへこみを入れる（波紋は水面の映り込みの揺れとして見える。線は引かない）
    g.wp = hit(K10, g.x, g.y);
    for (const t of g.gives) {
      const ti = t - SWELL - FALL,
        key = g.a.m + ':' + (A.rt - t).toFixed(2);
      if (ti >= 0 && g.wp && !st10.poked.has(key)) {
        st10.poked.add(key);
        poke(st10.L, g.wp[0], g.wp[1], 0.9 + 0.5 * g.s, 0.025);
      }
    }
    for (const t of g.rets)
      if (t < 0.6)
        for (let j = 0; j < 2; j++) {
          const q = t / 0.6; // 波紋が子へ縮んでいく
          ring(g, g.rx * (1.1 + (2.6 - j * 0.9) * (1 - q)), 0.55 * Math.sin(Math.PI * q) * (0.5 + 0.5 * g.s), lw);
        }
    g.busyT = -1;
    if (g.a.s === 'run' && !g.gives.length) {
      // 作業中：ときどき小さな雫が落ちて、静かな波紋
      const P = 2.6 + 1.4 * hash('bp' + g.a.m),
        tb = (now + hash('bq' + g.a.m) * P) % P;
      g.busyT = tb;
      const key = g.a.m + ':b' + Math.floor((now + hash('bq' + g.a.m) * P) / P);
      if (tb >= FALL && g.wp && !st10.poked.has(key)) {
        st10.poked.add(key);
        poke(st10.L, g.wp[0], g.wp[1], 0.4 * g.al, 0.018);
      }
    }
  }
  ctx.restore();
  if (st10.poked.size > 200) st10.poked.clear();
  // 子の真上の天井の先（写真の鍾乳石を小さく）
  for (const g of geo) {
    const L = (12 + 20 * g.s) * Math.max(0.7, k);
    if (g.yc < 1) continue;
    const b = stal(g.x, g.yc, L, 0.85);
    fits.blockBox(b[0], Math.max(0, b[1]), b[2], g.yc + 3);
  }
  // 子の名前と輪の場所を先に取っておく（コネクタの線・司令役の名前がその上を通らない）
  for (const g of geo) {
    fits.blockBox(...g.nb);
    fits.blockBox(g.x - g.rx * 1.45, g.y - g.ry * 1.45 - g.hb - 3, g.x + g.rx * 1.45, g.y + g.ry * 1.45);
  }
  connectors(A, w, h, m => pos.get(m), fits, now, mcol);
  // 司令役：真ん中の鍾乳石の先にたまった大きな光るしずく
  const tipY = oy - R0 * 0.55,
    sw2 = R0 * 0.45;
  stal(cx, tipY + 1, Math.max(tipY + 2, sw2 * 5), 1); // 写真の大きな鍾乳石（縮めたもの）の先に下がる
  // 名前は NEON の ORBIT と同じ書式で、しずくのすぐ下に（状態の文字は出さない）。コネクタの線や子の天井の先がすぐ下にあるときは、しずくの左右へ。
  // 場所は先に決め、波紋の輪を名前のまわりだけ抜いてから、しずくの上に描く
  const dr = R0 * 0.42,
    ob = [cx - dr - 1, tipY, cx + dr + 1, oy + dr * 1.15];
  fits.blockBox(...ob);
  const ny = oy + R0 * 0.55 + 12,
    sy = oy + dr * 0.15 + 4;
  const onb = orchName(A, cx, ny, oc, {
    fits,
    w,
    h,
    defer: true,
    cands: [
      [cx, ny, 'center'], // すぐ下
      [cx + dr + 6, sy, 'left'], // 右
      [cx - dr - 6, sy, 'right'], // 左
      [cx + dr * 0.7, ny, 'left'], // 右下
      [cx - dr * 0.7, ny, 'right'], // 左下
      [cx, ny + 16, 'center'], // もう少し下
      [cx + dr + 22, sy, 'left'],
      [cx - dr - 22, sy, 'right']
    ]
  });
  rings(cx, oy, R0, oc, now, A.orchBusy, 0.45 * oa, !D.real, 3, [onb, ...nbs]);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const dg = ctx.createRadialGradient(cx, oy, 0, cx, oy, R0 * 1.3);
  dg.addColorStop(0, rgba(oc, 0.35 * oa * beat));
  dg.addColorStop(0.4, rgba(oc, 0.1 * oa * beat));
  dg.addColorStop(1, rgba(oc, 0));
  ctx.fillStyle = dg;
  ctx.beginPath();
  ctx.arc(cx, oy, R0 * 1.3, 0, 7);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, tipY - 1);
  ctx.bezierCurveTo(cx + dr * 0.25, oy - dr * 0.9, cx + dr, oy - dr * 0.2, cx + dr, oy + dr * 0.15);
  ctx.arc(cx, oy + dr * 0.15, dr, 0, Math.PI);
  ctx.bezierCurveTo(cx - dr, oy - dr * 0.2, cx - dr * 0.25, oy - dr * 0.9, cx, tipY - 1);
  const fg = ctx.createRadialGradient(cx - dr * 0.3, oy - dr * 0.1, 0, cx, oy + dr * 0.1, dr * 1.2);
  fg.addColorStop(0, rgba('#ffffff', 0.55 * oa * beat));
  fg.addColorStop(0.35, rgba(oc, 0.45 * oa * beat));
  fg.addColorStop(1, rgba(oc, 0.08 * oa));
  ctx.fillStyle = fg;
  ctx.fill();
  ctx.setLineDash(SD([4, 3]));
  ctx.strokeStyle = rgba(oc, 0.85 * oa);
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();
  onb.draw();
  // 落ちる雫・昇る光。名前と司令役のしずくの所は通らない（後ろを通るように切る）
  const occ = [ob, onb, ...geo.map(g => g.nb)],
    hid = (x, y) => occ.some(b => x > b[0] - 2 && x < b[2] + 2 && y > b[1] - 2 && y < b[3] + 2);
  const dot = (x, y, r, col, al) => {
    if (!hid(x, y)) glowDot(x, y, r, col, al);
  };
  // 天井から湖面へ落ちる雫（f＝0〜1。重力なので 2 乗で速くなる）。col＝色、sz＝大きさ
  const fallDrop = (g, f, col, al, sz) => {
    const y1 = g.y - g.hb * 0.3,
      yy = g.yc + (y1 - g.yc) * f * f;
    if (!hid(g.x, yy)) waterDrop(g.x, yy, sz * 0.8, 1 + 0.15 * f, col, Math.min(1, al + 0.2)); // 透明なしずく（底の光＝渡した側の色）
  };
  ctx.save();
  ctx.lineCap = 'round';
  for (const g of geo) {
    const sz = 1 + 1.2 * g.s;
    for (const t of g.gives) {
      if (t < SWELL) {
        // 子の真上の天井に、司令役の色のしずくがふくらむ
        const q = t / SWELL;
        if (!hid(g.x, g.yc + 2)) hangingDrop(g.x, g.yc, sz * 1.1, q, oc);
      } else if (t < SWELL + FALL) fallDrop(g, (t - SWELL) / FALL, oc, 1, sz * 1.35);
      else if (g.wp) splash(P10, ps10, g.wp[0], g.wp[1], t - SWELL - FALL, 1.1 + 0.6 * g.s, oc); // 冠と水柱
    }
    for (const t of g.rets)
      if (t >= 0.45 && t < 1.5) {
        // 返す：子の色の小さな光が天井へ昇る
        const f = (t - 0.45) / 1.05,
          e = 1 - (1 - f) * (1 - f),
          y0 = g.y - g.hb,
          yy = y0 + (g.yc - y0) * e;
        dot(g.x, yy, sz * 0.9, g.col, 0.95 * (1 - f * 0.4));
      } else if (t >= 1.5 && t < 2) dot(g.x, g.yc + 1, sz * 1.2, g.col, 0.8 * Math.sin((Math.PI * (t - 1.5)) / 0.5));
    if (g.busyT >= 0 && g.busyT < FALL) fallDrop(g, g.busyT / FALL, g.col, 0.55 * g.al, sz * 0.75);
    else if (g.busyT >= FALL && g.wp) splash(P10, ps10, g.wp[0], g.wp[1], g.busyT - FALL, 0.6 + 0.4 * g.s, g.col, 0.8 * g.al);
  }
  ctx.restore();
  // 子：湖面に浮かぶ光と、外の弧＝作業の進み（湖面の上の楕円）
  for (const g of geo) {
    const run = g.a.s === 'run',
      pk = run ? 0.7 + 0.3 * Math.sin(now * 2.4 + hash('p' + g.a.m) * 6.283) : 0.7,
      by = g.y - g.hb,
      R = g.rx * 1.4,
      Ry = g.ry * 1.4,
      lw = 1.2 + 0.8 * g.s;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const hg = ctx.createRadialGradient(g.x, by, 0, g.x, by, g.rx * 1.8);
    hg.addColorStop(0, rgba(g.col, 0.4 * g.al * pk));
    hg.addColorStop(1, rgba(g.col, 0));
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(g.x, by, g.rx * 1.8, 0, 7);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.setLineDash(SD([3, 3]));
    ctx.strokeStyle = rgba(g.col, 0.2 * g.al);
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, R, Ry, 0, 0, 6.283);
    ctx.stroke(); // 進みの下地
    ctx.strokeStyle = rgba(g.col, 0.85 * g.al);
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, R, Ry, 0, ...arcSpan(g.a));
    ctx.stroke();
    ctx.restore();
    glowDot(g.x, by, 1.4 + 1.4 * g.s, g.col, g.al * pk);
  }
  // 子の名前（公式の書き方の太字だけ。いちばん上に描いて、波紋や雫に消されないように）
  // 子が多くて線がどうしても名前の所を通るときも読めるよう、文字の形に沿って湖の色で縁取る（線が名前の後ろを通って見える）
  ctx.save();
  ctx.font = fnt(11, true);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(2,5,9,.9)';
  for (const g of geo) ctx.strokeText(g.a.m, g.nb[0] + 2, g.y + 4);
  ctx.restore();
  for (const g of geo) nameText(g.a, g.nb[0] + 2, g.y + 4, 'left', mcol(g.a.m), now);
  if (more > 0) {
    const t = tr('ほか {n}', { n: more }),
      cs = [
        [w - 8, h - 5, 'right'],
        [8, h - 5, 'left'],
        [w - 8, hy + 10, 'right']
      ],
      ok = c => {
        const b = textBox(t, c[0], c[1], 10, c[2]);
        return !geo.some(g => b[0] < g.nb[2] && b[2] > g.nb[0] && b[1] < g.nb[3] && b[3] > g.nb[1]);
      },
      c = cs.find(ok) || cs[0];
    label(t, c[0], c[1], rgba(C.hi, 0.6), 10, c[2]);
  }
}

const d11 = (w, h) => tokenBars(w, h, { spikes: false, col: '#bfe6ff' });
export default { '07': d07, 10: d10, 11: d11 };
