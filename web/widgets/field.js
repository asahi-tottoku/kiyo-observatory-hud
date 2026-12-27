/* 07 PROCESS FIELD（+18 親子 / 16 ディスクの輪 / 17 通信先 / 19 粒子 / 09 衝撃波）。重いので単独で毎フレーム描く */
import { CFG, F, PREVIEW } from '../core/config.js';
import { D, ac } from '../core/data.js';
import { ctx, PAL, txt, txtH, glow, noglow, dot, tag, fitText } from '../core/draw.js';
import { clamp, ease, hash, hex2, mix, rgba, svc, fmtN } from '../core/util.js';
import { causeText } from '../themes/kit.js';
import { t } from '../core/i18n.js';

const rot = { a: 0, b: 0, c: 0 };
const causeLast = new WeakMap(); // 窓（canvas）ごとに、前のフレームで「原因」の札を置いた向き（札が行ったり来たりしないように）
const particles = Array.from({ length: 280 }, () => ({
  a: Math.random() * 7,
  rn: Math.random(),
  v: 0.4 + Math.random() * 0.8,
  s: 1 + Math.random() * 1.2,
  ph: Math.random() * 7
}));

/* 通信先のひし形の影だけの絵（大きさは数種類しか無い）。1 つずつ shadowBlur を付けると、数だけぼかしの仕事になる（2026-12-27）。
   色が移っている間（0.25 秒より短く使われた色）は null を返し、前のとおりその場で影を付ける */
const EPS = { key: '', t0: 0, m: new Map() };
function epShadow(s, col, fill, blur) {
  const dpr = window.devicePixelRatio || 1,
    key = `${col}|${fill}|${blur}|${dpr}`,
    tm = performance.now();
  if (EPS.key !== key) {
    EPS.key = key;
    EPS.t0 = tm;
    EPS.m.clear();
  }
  if (tm - EPS.t0 < 250) return null;
  let im = EPS.m.get(s);
  if (!im) {
    const r = Math.ceil(s * dpr + blur * 1.5) + 2,
      n = r * 2,
      c = new OffscreenCanvas(n, n),
      g = c.getContext('2d');
    // 形は絵の外に置き、影だけを絵の真ん中に落とす
    g.shadowColor = col;
    g.shadowBlur = blur;
    g.shadowOffsetX = n * 2;
    g.fillStyle = fill;
    g.translate(r - n * 2, r);
    g.beginPath();
    diamond(g, 0, 0, s * dpr);
    g.fill();
    im = { c: c.transferToImageBitmap(), r: r / dpr };
    EPS.m.set(s, im);
  }
  return im;
}
function diamond(g, x, y, s) {
  g.moveTo(x, y - s);
  g.lineTo(x + s, y);
  g.lineTo(x, y + s);
  g.lineTo(x - s, y);
  g.closePath();
}

export function drawField(w, h, now, dt) {
  // 異常時に揺らすのは原因のウィンドウだけ（core/alarm.js と wm.js）。07 は原因のプロセスに輪を付ける
  const S = D.S,
    nodes = D.nodes,
    load = (S ? D.disp.cpu : 0) / 100;
  const CX = w / 2,
    CY = h / 2;
  const RR = Math.max(30, Math.min(w, h) / 2 - 58),
    k = RR / 200,
    RREM = RR + 40;
  const speed = 0.05 + 2.35 * Math.pow(load, 1.4) + 0.8 * Math.max(0, D.level - 1);
  rot.a += speed * dt;
  rot.b -= speed * 0.6 * dt;
  rot.c += speed * 0.12 * dt;
  const breath = 0.5 + 0.5 * Math.sin(now * 2 * Math.PI * 0.17),
    ACC = D.ACC;

  // 19 粒子 = カーネル活動（実測）。「ふだん（約30秒の平均）と比べて何倍か」で動かす
  //   速さと数 = コンテキストスイッチ（処理の切り替え）/s、明るさ = 割り込み/s。増えると速く・多く・明るくなる
  const d = D.disp,
    r = d.ctxAvg > 0 ? clamp(d.ctx / d.ctxAvg, 0.2, 5) : 1,
    ri = d.intrAvg > 0 && S && S.kernel ? clamp(S.kernel.intr / d.intrAvg, 0.2, 5) : 1;
  const kf = clamp(Math.pow(r, 1.5), 0.25, 4),
    nAct = Math.round(clamp(110 * (0.5 + 0.55 * r), 50, particles.length));
  const pv = PREVIEW.k === 'particles' ? 1 : 0,
    hot = clamp((r - 1.3) / 1.2, 0, 1),
    pcol = mix(ACC, hex2(PAL.text), 0.6 * hot);
  if (CFG.particles)
    for (let j = 0; j < nAct; j++) {
      const p = particles[j];
      p.a += p.v * 0.02 * dt * kf * 3;
      p.rn -= 0.03 * dt * kf * p.v;
      if (p.rn < 0.06) {
        p.rn = 1;
        p.a = Math.random() * 7;
      }
      const al =
        Math.min(1, (0.16 + 0.22 * clamp(ri, 0.3, 2.5) * (0.6 + 0.4 * Math.sin(now * 0.7 + p.ph))) * (1 + 1.6 * pv)) *
        Math.min(1, (1 - p.rn) * 6);
      const sz = p.s * (1 + 0.3 * hot + 0.9 * pv);
      ctx.fillStyle = rgba(pcol, al);
      ctx.fillRect(CX + RR * 1.05 * p.rn * Math.cos(p.a) - sz / 2, CY + RR * 1.05 * p.rn * Math.sin(p.a) - sz / 2, sz, sz);
    }
  for (let i = 0; i < 72; i++) {
    // 外周の目盛り
    const a = (i * Math.PI * 2) / 72 + rot.c,
      r0 = RR + 14,
      r1 = RR + (i % 6 ? 19 : 26);
    ctx.strokeStyle = ac(i % 6 ? 0.2 : 0.38);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(CX + r0 * Math.cos(a), CY + r0 * Math.sin(a));
    ctx.lineTo(CX + r1 * Math.cos(a), CY + r1 * Math.sin(a));
    ctx.stroke();
  }
  for (const o of nodes.values()) {
    // 位置（新規は親の位置から生まれる）
    const age = now - o.born,
      fresh = age >= 0 && age < 4,
      p = fresh ? ease(age / 0.9) : 1,
      par = nodes.get(o.ppid);
    const tx = CX + RR * o.rn * Math.cos(o.a),
      ty = CY + RR * o.rn * Math.sin(o.a);
    const ox = fresh && par && par !== o ? par.x : CX,
      oy = fresh && par && par !== o ? par.y : CY;
    o.x = ox + (tx - ox) * p;
    o.y = oy + (ty - oy) * p;
  }
  ctx.lineWidth = 1; // 18 親子: 親と子を内側へたわむ弧で結ぶ
  for (const o of nodes.values()) {
    const par = nodes.get(o.ppid);
    if (!par || par === o) continue;
    const fresh = now - o.born < 4,
      mx = (o.x + par.x) / 2,
      my = (o.y + par.y) / 2;
    ctx.strokeStyle = fresh ? rgba(PAL.warn, 0.5) : ac(0.12);
    ctx.beginPath();
    ctx.moveTo(par.x, par.y);
    ctx.quadraticCurveTo(mx + (CX - mx) * 0.35, my + (CY - my) * 0.35, o.x, o.y);
    ctx.stroke();
  }
  const op = CFG.opt['07'] || {},
    nameLv = op.names || 'mid',
    ipN = op.ips === 'off' ? 0 : op.ips === 'many' ? 12 : 6;
  const eps = new Map(); // 17 通信先: 外側のリングに相手の IP を置き、プロセスと結ぶ
  if (S)
    for (const c of S.conns || []) {
      let e = eps.get(c.ip);
      if (!e) {
        e = { ip: c.ip, n: 0, a: hash(c.ip) * Math.PI * 2 - rot.c * 0.5, ports: new Set() };
        eps.set(c.ip, e);
      }
      e.n += c.n;
      c.ports.forEach(p => e.ports.add(p));
    }
  for (const e of eps.values()) {
    e.x = CX + RREM * Math.cos(e.a);
    e.y = CY + RREM * Math.sin(e.a);
  }
  if (S)
    for (const c of S.conns || []) {
      const o = nodes.get(c.pid),
        e = eps.get(c.ip);
      if (!o || !e) continue;
      const fresh = now - (D.connSeen.get(c.pid + '|' + c.ip) || -99) < 3;
      ctx.strokeStyle = fresh ? rgba(PAL.text, 0.8) : ac(0.18 + 0.05 * Math.min(4, c.n));
      ctx.lineWidth = fresh ? 1.5 : 1;
      const mx = (o.x + e.x) / 2,
        my = (o.y + e.y) / 2;
      ctx.beginPath();
      ctx.moveTo(o.x, o.y);
      ctx.quadraticCurveTo(mx + (mx - CX) * 0.15, my + (my - CY) * 0.15, e.x, e.y);
      ctx.stroke();
    }
  // 文字の札がぶつからないように、置いた札の箱を覚えておき、重なる札は出さない（小さな窓でも読めるように）
  const used = [],
    boxOf = (s, x, y, font, align = 'left') => {
      ctx.font = font;
      const m = ctx.measureText(s),
        tw = m.width,
        th = (m.fontBoundingBoxAscent || 10) + (m.fontBoundingBoxDescent || 3);
      const x0 = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
      return [x0 - 2, y - 1, x0 + tw + 2, y + th + 1];
    };
  const fits = (b, force) => {
    if (b[0] < 0 || b[2] > w || b[1] < 0 || b[3] > h) {
      if (!force) return false;
    }
    if (!force) for (const u of used) if (b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]) return false;
    used.push(b);
    return true;
  };
  const lbNow = D.bursts[D.bursts.length - 1],
    lbOn = lbNow && now - lbNow.t < 3.5;
  if (lbOn) {
    fits(boxOf(fitText(`▲ LAUNCH  ${lbNow.name}`, F(16, true), w - 44), 36, 6, F(16, true)), true);
    fits(boxOf(`+${lbNow.n} new processes / 2s`, 36, 28, F(11)), true);
    fits([4, 4, 34, 26], true);
  }
  fits([0, h - 22, w, h], true); // 下の REMOTE と粒子の説明の行
  {
    const c0b = RR * 0.14 * 1.3;
    fits(boxOf('CPU 100%', CX, CY + c0b * 2.2 + 6, F(12, true), 'center'), true);
  }
  // 原因のプロセス（同じ名前のうち、メモリのいちばん多い点）に輪と「原因」の札。札の場所は名前・IP の札より先に取る。
  // 窓からはみ出さず（長い名前は「…」で切る）、起動の知らせ・CPU の文字・中心の円・下の行に重ならない所を、
  // 輪のすぐ下・上・横から順に探す。どこにも置けなければ輪だけ（2026-12-07 確かめ役の指摘）
  let cause = null;
  const cz0 = D.causes[0];
  if (cz0 && cz0.proc) {
    let best = null;
    for (const o of nodes.values()) if (o.name === cz0.proc && !o.dead && (!best || o.mem > best.mem)) best = o;
    if (best) {
      const font = F(10, true),
        ring = clamp(Math.sqrt(best.mem) / 3.2, 1.4, 9) * Math.max(0.5, k) + 7, // 輪の半径（脈打つ幅 ±2 は下で足す）
        c0m = RR * 0.14 * 1.3 * 2.1 + 4, // 中心の円（目盛りの外まで）
        core = [CX - c0m, CY - c0m, CX + c0m, CY + c0m],
        R = ring + 3,
        hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
      // 文字の段：窓の幅で切ったもの → 短く切ったもの（causeText は 11px の太字で測る。10px で書くと約 1/1.1 の幅になる）
      const lev = [];
      for (const m of [w - 12, Math.min(w - 12, Math.max(90, w * 0.3)), 70]) {
        const s = causeText(best.name, m * 1.1);
        if (!lev.includes(s)) lev.push(s);
      }
      const at = (li, id, s) => {
          const tx = lev[li],
            b0 = boxOf(tx, 0, 0, font, 'center'),
            hw = (b0[2] - b0[0]) / 2,
            th = b0[3] - b0[1],
            x = id === 'r' ? best.x + R + 2 + hw : id === 'l' ? best.x - R - 2 - hw : best.x,
            y = id === 'b' ? best.y + R + 1 + s : id === 't' ? best.y - R - th - s : best.y - th / 2 - s,
            lx = Math.max(hw + 3, Math.min(w - hw - 3, x));
          return { id: `${li}${id}${s}`, tx, lx, y, b: boxOf(tx, lx, y, font, 'center') };
        },
        ok = c =>
          c.b[0] >= 0 &&
          c.b[2] <= w &&
          c.b[1] >= 0 &&
          c.b[3] <= h - 22 &&
          !used.some(u => hit(c.b, u)) &&
          !hit(c.b, core) &&
          Math.hypot(Math.max(c.b[0], Math.min(c.b[2], best.x)) - best.x, Math.max(c.b[1], Math.min(c.b[3], best.y)) - best.y) >= R; // 輪にかからない
      // 試す順：輪の近く（42px まで）で文字の段ごと → もっと遠く（上下に 140px まで）
      const order = [];
      for (const [far, li] of [
        [0, 0],
        [0, 1],
        [0, 2],
        [1, 0],
        [1, 1],
        [1, 2]
      ])
        if (li < lev.length)
          for (const s of far ? [56, 70, 84, 98, 112, 126, 140] : [0, 14, 28, 42])
            for (const id of far ? ['b', 't'] : ['b', 't', 'r', 'l']) order.push(`${li}${id}${s}`);
      const cand = key => at(+key[0], key[1], +key.slice(2)),
        bi = order.findIndex(key => ok(cand(key))),
        prev = causeLast.get(ctx.canvas),
        pi = prev && prev.name === best.name ? order.indexOf(prev.id) : -1;
      // 前のフレームの置き方がまだ使え、いちばん良い所とほぼ同じ順位なら、それを続ける（札が行ったり来たりしないように）
      const pick = bi < 0 ? null : pi >= 0 && pi <= bi + 4 && ok(cand(order[pi])) ? cand(order[pi]) : cand(order[bi]);
      if (pick) fits(pick.b, true);
      fits([best.x - R, best.y - R, best.x + R, best.y + R], true); // 輪の場所も取る（ほかの名前を重ねない）
      causeLast.set(ctx.canvas, pick ? { name: best.name, id: pick.id } : null);
      cause = {
        o: best,
        ring,
        col: cz0.lvl >= 2 ? PAL.crit : PAL.warn,
        tx: pick ? pick.tx : null,
        lx: pick && pick.lx,
        ly: pick && pick.y
      };
    }
  }
  [...eps.values()]
    .sort((a, b) => b.n - a.n)
    .forEach((e, i) => {
      const s = 2.5 + Math.min(3, Math.log2(1 + e.n));
      ctx.fillStyle = ac(0.85);
      glow(ac(), 6);
      const sh = ctx.shadowBlur > 0 ? epShadow(s, ac(), ac(0.85), ctx.shadowBlur) : null;
      if (sh) {
        noglow();
        ctx.drawImage(sh.c, e.x - sh.r, e.y - sh.r, sh.r * 2, sh.r * 2);
      }
      ctx.beginPath();
      diamond(ctx, e.x, e.y, s);
      ctx.fill();
      noglow();
      if (i < ipN) {
        const lab = `${e.ip}:${[...e.ports].map(svc).slice(0, 2).join(',')}`;
        ctx.font = F(9);
        const lw = ctx.measureText(lab).width;
        let right = Math.cos(e.a) >= 0;
        if (right && e.x + 7 + lw > w - 4) right = false;
        if (!right && e.x - 7 - lw < 4) right = true;
        const lx = e.x + (right ? 7 : -7),
          la = right ? 'left' : 'right';
        if (fits(boxOf(lab, lx, e.y - 5, F(9), la))) txtH(lab, lx, e.y - 5, F(9), rgba(PAL.text, 0.75), la);
      }
    });
  const crit = hex2(PAL.crit),
    warn = hex2(PAL.warn),
    mute = hex2(PAL.mute);
  for (const o of nodes.values()) {
    // プロセスの点
    const age = now - o.born,
      fresh = age >= 0 && age < 4,
      fade = o.dead ? Math.max(0, 1 - (now - o.dead) / 1.2) : 1,
      heat = Math.min(1, o.cpu / 25);
    const col = o.dead ? crit : fresh ? warn : heat > 0.05 ? ACC : mix(ACC, mute, 0.55);
    ctx.strokeStyle = rgba(col, (0.06 + 0.5 * Math.max(heat, fresh ? 1 - age / 4 : 0)) * fade);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(CX, CY);
    ctx.lineTo(o.x, o.y);
    ctx.stroke();
    if (o.flow < 0.25) {
      const q = (now / 8 + o.flow * 4) % 1;
      ctx.fillStyle = rgba(col, 0.25 * Math.sin(q * Math.PI) * fade);
      ctx.fillRect(o.x + (CX - o.x) * q - 1, o.y + (CY - o.y) * q - 1, 2, 2);
    }
    const sz = clamp(Math.sqrt(o.mem) / 3.2, 1.4, 9) * Math.max(0.5, k) * (1 + 0.5 * heat);
    const io = (o.rd || 0) + (o.wr || 0); // 16 ディスク I/O の輪（太さ ∝ log 流量）
    if (io > 0.02) {
      ctx.strokeStyle = rgba(PAL.text, 0.35 + 0.4 * Math.min(1, io / 20));
      ctx.lineWidth = 1 + Math.min(3, Math.log10(1 + io * 10));
      ctx.beginPath();
      ctx.arc(o.x, o.y, sz + 4, 0, 7);
      ctx.stroke();
    }
    if (heat > 0.1 || fresh) glow(rgba(col), 6 + 10 * heat);
    ctx.fillStyle = rgba(col, (0.45 + 0.55 * Math.max(heat, fresh ? 1 : 0)) * fade);
    dot(o.x, o.y, sz);
    noglow();
    const named =
      nameLv === 'off'
        ? false
        : nameLv === 'few'
          ? heat > 0.4 || o.mem > 1500
          : nameLv === 'many'
            ? o.mem > 150 || heat > 0.1 || io > 0.2
            : o.mem > 400 || heat > 0.4 || io > 1;
    if (named && fits(boxOf(o.name.slice(0, 16), o.x + sz + 3, o.y - 6, F(10))))
      txtH(o.name.slice(0, 16), o.x + sz + 3, o.y - 6, F(10), rgba(mix(col, hex2(PAL.text), 0.45), 0.95 * fade));
  }
  if (cause) {
    // 原因の輪と札（札の場所は上で先に取ってある）
    const cc = cause.col,
      rr = cause.ring + 2 * Math.sin(now * 4);
    glow(cc, 10);
    ctx.strokeStyle = rgba(cc, 0.95);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cause.o.x, cause.o.y, rr, 0, 7);
    ctx.stroke();
    noglow();
    if (cause.tx) txtH(cause.tx, cause.lx, cause.ly, F(10, true), cc, 'center');
  }
  for (const b of D.bursts) {
    const q = (now - b.t) / 1.4;
    if (q >= 0 && q < 1) {
      glow(PAL.warn, 12);
      ctx.strokeStyle = rgba(PAL.warn, (1 - q) * 0.9);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(CX, CY, 20 + RR * ease(q), 0, 7);
      ctx.stroke();
      noglow();
    }
  }
  // コア
  const c0 = RR * 0.14 * (1 + 0.04 * breath + 0.25 * load),
    g = 10 + 26 * load + 8 * breath;
  const grd = ctx.createRadialGradient(CX, CY, 0, CX, CY, c0 * 2.6);
  grd.addColorStop(0, ac(0.35 + 0.35 * load + 0.08 * breath));
  grd.addColorStop(1, ac(0));
  ctx.fillStyle = grd;
  ctx.beginPath();
  ctx.arc(CX, CY, c0 * 2.6, 0, 7);
  ctx.fill();
  glow(ac(), g);
  ctx.strokeStyle = ac(0.9);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(CX, CY, c0, 0, 7);
  ctx.stroke();
  // 弧 4 本と目盛り 36 本は、それぞれ 1 本の道筋にまとめて 1 回で引く（影つきの線は 1 本ごとにぼかしが要り、NEON の 07 の影の半分だった。2026-12-27）
  ctx.lineWidth = 3;
  ctx.strokeStyle = ac(0.85);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = rot.a + (i * Math.PI) / 2,
      r = c0 * 1.45;
    ctx.moveTo(CX + r * Math.cos(a), CY + r * Math.sin(a));
    ctx.arc(CX, CY, r, a, a + 0.9);
  }
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = ac(0.55);
  ctx.beginPath();
  for (let i = 0; i < 36; i++) {
    const a = rot.b + (i * Math.PI * 2) / 36,
      r0 = c0 * 1.85,
      r1 = c0 * (i % 3 ? 1.95 : 2.1);
    ctx.moveTo(CX + r0 * Math.cos(a), CY + r0 * Math.sin(a));
    ctx.lineTo(CX + r1 * Math.cos(a), CY + r1 * Math.sin(a));
  }
  ctx.stroke();
  ctx.fillStyle = rgba(PAL.text, 0.9);
  dot(CX, CY, 4 + 1.5 * load);
  noglow();
  txt(`CPU ${(S ? D.disp.cpu : 0).toFixed(0).padStart(3)}%`, CX, CY + c0 * 2.2 + 6, F(12, true), PAL.text, 'center');
  const lb = D.bursts[D.bursts.length - 1]; // 09 の見出し（07 の中にも出す）
  if (lb && now - lb.t < 3.5) {
    const al = Math.min(1, (now - lb.t) * 4) * Math.min(1, (lb.t + 3.5 - now) * 2);
    tag('09', 8, 8, 'M');
    glow(PAL.warn, 10);
    txt(fitText(`▲ LAUNCH  ${lb.name}`, F(16, true), w - 44), 36, 6, F(16, true), rgba(PAL.warn, al)); // 長い名前は窓の右で「…」に切る
    noglow();
    txt(`+${lb.n} new processes / 2s`, 36, 28, F(11), rgba(PAL.warn, al * 0.8));
  }
  txt(S ? `REMOTE ${eps.size}` : '', 8, h - 16, F(10), PAL.mute);
  if (S && S.kernel && CFG.particles && w > 300) {
    const lab =
      w > 520
        ? t('粒子 = 処理の切り替え {n}/s · ふだんの {r} 倍（実測）', { n: fmtN(S.kernel.ctx), r: r.toFixed(1) })
        : t('粒子 {n}/s · ×{r}', { n: fmtN(S.kernel.ctx), r: r.toFixed(1) });
    txt(lab, w - 8, h - 16, F(10), pv || hot > 0 ? rgba(pcol, 1) : PAL.mute, 'right');
  }
}

export default [
  {
    id: '07',
    title: 'PROCESS FIELD',
    sub: '実測 · 1点 = 1プロセス',
    kind: 'M',
    fps: 30,
    min: { w: 5, h: 10 },
    def: { w: 9, h: 25 },
    render: (w, h, now, dt) => drawField(w, h, now, dt),
    // 右クリックのメニューに出す、この項目だけの設定（CFG.opt['07']）
    opts: [
      {
        k: 'names',
        name: 'プロセス名',
        def: 'mid',
        choices: [
          ['off', '出さない'],
          ['few', '少なめ'],
          ['mid', 'ふつう'],
          ['many', '多め']
        ]
      },
      {
        k: 'ips',
        name: '通信先名',
        def: 'on',
        choices: [
          ['off', '出さない'],
          ['on', '6件'],
          ['many', '12件']
        ]
      }
    ]
  }
];
