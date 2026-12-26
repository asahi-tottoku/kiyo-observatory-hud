/* 10〜12・14・27。会話記録から作った本当の会話（実測 M・実線）か、agent_logs の自己申告ログ（S・破線）を描く。
   どちらも時間軸は PC の 13 と別（因果を捏造しない） */
import { F, FS } from '../core/config.js';
import { D, orbitSubs } from '../core/data.js';
import { ctx, PAL, txt, txtH, fitText, glow, noglow, hexagon } from '../core/draw.js';
import { clamp, hash, hex2, mcol, mix, MODEL, rgba } from '../core/util.js';
import { placer, pickSpot, quadPts } from '../themes/kit.js';
import { t as tr } from '../core/i18n.js';

const OP = MODEL.Opus;
// 会話の名前の「その他」（アプリ一覧に無いフォルダ）だけ訳す。アプリの名前はそのまま
const sname = s => String(s || '').replace(/^その他(?= · |$)/, tr('その他'));
const NOLOG = tr('agent_logs/ に JSON を置くと再生されます');
// 線の種類は、データの出どころに合わせる（実測＝実線、自己申告＝破線）
const SD = a => (D.real ? [] : a);
const kindOf = () => (D.real ? 'M' : 'S');
// 見本のログのときは、サブタイトルで見本だと言う（DEMO の札はタイトルの右端。2026-12-05 /code-review）
const subOf = (real, log) => () => (D.real ? '実測 · ' + real : D.demo ? '見本のログ（実際の記録ではない）' : '自己申告 · ' + log);
const clock = (sess, t) => {
  const d = new Date((sess.t0 + t) * 1000);
  return d.toTimeString().slice(0, 8);
};

/* 線・印・名前の場所取り（themes/kit.js の placer。線も登録して、名前が線の上に乗らないようにする） */
const tbox = (s, x, y, font, align) => {
  ctx.font = font;
  ctx.textBaseline = 'top'; // txtH と同じ（文字の実際の上下の出っぱりで測る）
  const mt = ctx.measureText(s),
    tw = mt.width,
    x0 = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
  return [x0 - 2, y - Math.max(1, mt.actualBoundingBoxAscent) - 1, x0 + tw + 2, y + mt.actualBoundingBoxDescent + 1];
};
/* コネクタの名前をどこに出しているか（窓ごと。'home'＝ふつうの場所・六角形のそばの場所の名前・'hid'＝隠している） */
const CSPOT = new WeakMap();
const cspotOf = () => {
  let m = CSPOT.get(ctx.canvas);
  if (!m) CSPOT.set(ctx.canvas, (m = new Map()));
  return m;
};
function drawOrbit(w, h, now) {
  const { sess, rt } = D.sess;
  const orch = sess ? sess.orchestrator || 'Opus' : 'Opus',
    conns = sess && sess.connectors ? sess.connectors : [];
  /* 輪は楕円（横長の窓では横に広げる。丸のままだと低い窓で子の輪が中心に重なっていた）。
     子の輪の横の半径は、中心の輪（22）と子の輪（最大 約20）と少しの隙間より小さくしない */
  const outRx = clamp(w / 2 - 62 * FS.k, 30, 240),
    outRy = clamp(h / 2 - 38 * FS.k, 30, 160),
    subRx = conns.length ? Math.max(outRx * 0.6, Math.min(outRx - 16, 56)) : outRx,
    subRy = conns.length ? Math.max(outRy * 0.6, Math.min(outRy - 16, 56)) : outRy,
    subR = Math.min(subRx, subRy);
  const OX = w / 2,
    OY = h / 2 + 6;
  /* 場所取りの帳面。hard＝線・輪・六角形・会話の名前・置いた子の名前（子の名前は必ずこれを守る）。
     fits＝hard ＋ コネクタの名前のふつうの場所（子の名前はできればここも避けるが、どこも空いていなければコネクタの名前の方が譲る＝動くか隠れる）。
     others＝線を除いたもの（コネクタの名前を六角形のそばへ動かすとき用）、snames＝子の名前だけ */
  const fits = placer(),
    hard = placer(),
    others = placer(),
    snames = placer(),
    blk = (...b) => {
      fits.blockBox(...b);
      hard.blockBox(...b);
      others.blockBox(...b);
    },
    ln = (pts, lw) => {
      fits.line(pts, lw);
      hard.line(pts, lw);
    };
  const subs = sess ? orbitSubs(orch, [...new Set(sess.events.map(e => e.model).filter(m => m !== orch))]) : ['Haiku', 'Sonnet', 'Fable'];
  const pos = { [orch]: [OX, OY] };
  subs.forEach((m, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / subs.length + now * 0.25;
    pos[m] = [OX + subRx * Math.cos(a), OY + subRy * Math.sin(a)];
  });
  const cpos = {}; // 27 コネクタ: 外周をゆっくり逆回転。使われている間だけ点灯
  conns.forEach((c, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / conns.length - now * 0.03;
    cpos[c.id] = [OX + outRx * Math.cos(a), OY + outRy * Math.sin(a), a];
  });
  // 司令役の輪（作業中は外へ脈打つ。内側は 22 より小さくしない＝中の名前にかからない）
  const synth = !!(sess && sess.synth && rt >= sess.synth[0] && rt <= sess.synth[1]);
  let orchOn = synth;
  if (sess) for (const e of sess.events) if (e.model === orch && rt >= e.start && rt <= e.end) orchOn = true;
  const ro = 22 + (orchOn ? 6.6 * (0.5 + 0.5 * Math.sin(now * 8)) : 1.1 * (0.5 + 0.5 * Math.sin(now * 1.1))),
    roMax = 22 + (orchOn ? 6.6 : 1.1), // 脈のいちばん大きいとき（名前の場所取りはこの大きさで。脈に合わせて名前を揺らさない）
    KO = 22 + 6.6 + 5; // 子からコネクタへの線が中心のそばを通るときに避ける半径（脈打つ輪の外）
  // 中心の輪のふちの点（司令役から子への線・玉はここから出る。中の名前を貫かない）
  const rim = (sx, sy) => {
    const dl = Math.hypot(sx - OX, sy - OY) || 1;
    return [OX + ((sx - OX) / dl) * (ro + 1), OY + ((sy - OY) / dl) * (ro + 1)];
  };
  // 子からコネクタへの線：まっすぐだと中心のそばを通るときは、中心をよける2次曲線にする（中の名前と輪を横切らない）
  const route = (sx, sy, tx, ty) => {
    const dx = tx - sx,
      dy = ty - sy,
      L2 = dx * dx + dy * dy || 1,
      u = clamp(((OX - sx) * dx + (OY - sy) * dy) / L2, 0, 1),
      px = sx + dx * u,
      py = sy + dy * u,
      d = Math.hypot(px - OX, py - OY);
    if (d >= KO) return null;
    let nx = px - OX,
      ny = py - OY;
    if (d < 1) [nx, ny] = [-dy, dx]; // 中心をまっすぐ通るときは、線の左側へ
    const nl = Math.hypot(nx, ny) || 1,
      T = [OX + (nx / nl) * (KO + 4), OY + (ny / nl) * (KO + 4)];
    return [2 * T[0] - (sx + tx) / 2, 2 * T[1] - (sy + ty) / 2];
  };
  ctx.lineWidth = 1;
  ctx.setLineDash(SD([4, 6]));
  ctx.lineDashOffset = -now * 6;
  ctx.strokeStyle = rgba(OP, 0.25);
  ctx.beginPath();
  ctx.ellipse(OX, OY, subRx, subRy, 0, 0, 7);
  ctx.stroke(); // 飾り: 軌道の輪（子が回る楕円）
  if (conns.length) {
    ctx.strokeStyle = rgba(OP, 0.14);
    ctx.lineDashOffset = now * 4;
    ctx.beginPath();
    ctx.ellipse(OX, OY, outRx, outRy, 0, 0, 7);
    ctx.stroke(); // 飾り: 軌道の輪（コネクタが回る楕円）
  }
  ctx.setLineDash([]);
  const active = {},
    toolOn = {},
    toolUses = {},
    fails = [];
  const spoke = (sx, sy, al) => {
    // 司令役から子への線（輪のふちから）
    const [ex, ey] = rim(sx, sy);
    ctx.strokeStyle = al;
    ctx.lineWidth = 2;
    ctx.setLineDash(SD([7, 5]));
    ctx.lineDashOffset = -now * 40;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(sx, sy);
    ctx.stroke();
    ctx.setLineDash([]);
    ln(
      [
        [ex, ey],
        [sx, sy]
      ],
      2
    );
  };
  const ball = (q, sx, sy, fill) => {
    const [ex, ey] = rim(sx, sy);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(ex + (sx - ex) * q, ey + (sy - ey) * q, 5, 0, 7);
    ctx.fill();
  };
  if (sess)
    for (const e of sess.events) {
      for (const t of e.tools || []) if (rt >= e.start) toolUses[t] = (toolUses[t] || 0) + 1;
      const hs = e.hs ?? e.start,
        he = e.he ?? e.end; // 渡す・返すの見せ場の始まり（画面が気づいた時刻。data.js の markSeen）
      if (rt < e.start || rt > Math.max(e.end + 0.5, he + 0.7)) continue;
      const p = pos[e.model];
      if (!p) continue;
      const [sx, sy] = p;
      const failing = e.ok === false && rt > e.end - 0.6,
        col = failing ? (Math.floor(now * 10) % 2 ? PAL.crit : mcol(e.model)) : mcol(e.model);
      if (rt <= e.end) {
        active[e.model] = 1;
        if (e.model !== orch) {
          glow(col, 8);
          spoke(sx, sy, col);
          noglow();
        }
        for (const t of e.tools || []) {
          const cp = cpos[t];
          if (!cp) continue;
          toolOn[t] = col;
          const q = e.model === orch ? null : route(sx, sy, cp[0], cp[1]),
            [fx, fy] = e.model === orch ? rim(cp[0], cp[1]) : [sx, sy];
          glow(col, 8);
          ctx.strokeStyle = rgba(col, 0.8);
          ctx.lineWidth = 1.5;
          ctx.setLineDash(SD([3, 4]));
          ctx.lineDashOffset = now * 30;
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          if (q) ctx.quadraticCurveTo(q[0], q[1], cp[0], cp[1]);
          else ctx.lineTo(cp[0], cp[1]);
          ctx.stroke();
          ctx.setLineDash([]);
          noglow();
          ln(
            q
              ? quadPts([fx, fy], q, [cp[0], cp[1]])
              : [
                  [fx, fy],
                  [cp[0], cp[1]]
                ],
            1.5
          );
        }
      } else if (e.ok === false && rt <= Math.max(e.end, he) + 0.5) fails.push([sx, sy, rt - Math.max(e.end, he)]); // 遅れて気づいた失敗も出す
      if (e.model !== orch && rt >= hs && rt - hs < 0.7) {
        // 渡す：司令役から子へ（hs から 0.7 秒）。作業中かどうかに関係なく出す（画面が気づいたときにはもう終わっていた子にも）
        if (rt > e.end) {
          // 終わった子には上の線が無いので、渡すあいだだけ線を引く
          glow(col, 8);
          spoke(sx, sy, rgba(col, 0.6));
        }
        glow(col, 8);
        ball((rt - hs) / 0.7, sx, sy, OP);
        noglow();
      }
      if (e.model !== orch && e.ok !== false && rt >= he && rt - he < 0.7) {
        // 返す：子から司令役へ（終わったと画面が気づいた時刻から 0.7 秒）
        const q = 1 - (rt - he) / 0.7;
        glow(col, 8);
        if (rt > e.end) spoke(sx, sy, rgba(col, 0.5 * q)); // 消えていく線の上を走る（返すあいだも司令役とつながって見えるように）
        ball(q, sx, sy, col);
        noglow();
      }
    }
  // 左上の会話の名前（場所を先に取る）
  if (sess && sess.real) {
    const st = fitText(sname(sess.session) + (sess.live ? '  LIVE' : ''), F(9), w - 4);
    txt(st, 2, 0, F(9), PAL.mute);
    blk(...tbox(st, 2, 0, F(9), 'left'));
  }
  const clabs = []; // コネクタの名前（子の名前を置いてから描く。子の名前に譲る）
  for (const c of conns) {
    const [cx, cy, a] = cpos[c.id],
      on = toolOn[c.id],
      used = toolUses[c.id];
    const col = on || (used ? OP : PAL.mute),
      rr = on ? 7 + 1.5 * Math.sin(now * 9) : 5;
    if (on) glow(on, 14);
    hexagon(cx, cy, rr);
    ctx.setLineDash(SD([2, 2]));
    ctx.strokeStyle = rgba(col, on ? 1 : used ? 0.7 : 0.45);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.setLineDash([]);
    if (on) {
      ctx.fillStyle = rgba(on, 0.6);
      ctx.fill();
    }
    noglow();
    blk(cx - 9.5, cy - 9.5, cx + 9.5, cy + 9.5); // 六角形（脈のいちばん大きいとき 8.5 ＋ 線の太さ）
    // 名前は外周の外側へ。ウィンドウの端で切れないよう、入る幅に縮める（縁取りで線の上でも読める）
    const right = Math.cos(a) > 0.2,
      left = Math.cos(a) < -0.2,
      lx = OX + (outRx + 12) * Math.cos(a),
      ly = clamp(OY + (outRy + 12) * Math.sin(a) - 6, 2, h - 14);
    const room = right ? w - lx - 4 : left ? lx - 4 : 2 * Math.min(lx - 4, w - lx - 4),
      fnt = F(10, !!on),
      al = right ? 'left' : left ? 'right' : 'center',
      lt = fitText(c.label || c.id, fnt, Math.max(20, room)),
      th = 10 * FS.k;
    // 候補：ふつうの場所（外周の外）→ 六角形の右・左・上・下（子の名前がふつうの場所に来たときの逃げ場）
    clabs.push({
      id: c.id,
      lt,
      fnt,
      color: rgba(on ? hex2(on) : hex2(PAL.text), on ? 1 : used ? 0.9 : 0.62),
      cands: [
        [lx, ly, al, 'home'],
        [cx + 12, cy - th / 2, 'left', 'r'],
        [cx - 12, cy - th / 2, 'right', 'l'],
        [cx, cy - 11 - th - 1, 'center', 'u'],
        [cx, cy + 12, 'center', 'd']
      ]
    });
    fits.blockBox(...tbox(lt, lx, ly, fnt, al)); // ふつうの場所は fits にだけ（子の名前は、ほかが空いていなければここに来てよい）
  }
  const rmax = {};
  for (const m of subs) {
    const [sx, sy] = pos[m],
      a = active[m] ? 1 : 0,
      col = mcol(m),
      rr = 13 + 5 * a * (1 + 0.2 * Math.sin(now * 9)) + 1.2 * Math.sin(now * 1.1 + hash(m) * 6);
    rmax[m] = 13 + 6 * a + 1.2; // 名前の置き場所は、脈打つ輪のいちばん大きいときに合わせる（名前を輪の脈で揺らさない）
    glow(col, 6 + 10 * a);
    ctx.strokeStyle = rgba(col, 0.5 + 0.5 * a);
    ctx.lineWidth = 2;
    ctx.setLineDash(SD([4, 3]));
    ctx.beginPath();
    ctx.arc(sx, sy, rr, 0, 7);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = rgba(col, 0.5 + 0.5 * a);
    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, 7);
    ctx.fill();
    noglow();
    blk(sx - rmax[m] - 1, sy - rmax[m] - 1, sx + rmax[m] + 1, sy + rmax[m] + 1);
  }
  for (const [sx, sy, dt] of fails) txtH('FAIL', sx, sy + 22, F(12, true), rgba(PAL.crit, 1 - dt / 0.5), 'center');
  // 司令役：輪と、輪の中の名前（中は空けてあるので、線・子の輪・コネクタが名前にかからない）
  glow(OP, 16);
  ctx.strokeStyle = OP;
  ctx.lineWidth = 2;
  ctx.setLineDash(SD([5, 3]));
  ctx.beginPath();
  ctx.arc(OX, OY, ro, 0, 7);
  ctx.stroke();
  ctx.setLineDash([]);
  noglow();
  ctx.fillStyle = rgba(OP, orchOn ? 0.2 : 0.12);
  ctx.beginPath();
  ctx.arc(OX, OY, 21, 0, 7);
  ctx.fill();
  if (synth)
    for (let q0 = 0; q0 < 3; q0++) {
      const q = (now * 0.9 + q0 / 3) % 1;
      ctx.strokeStyle = rgba(OP, (1 - q) * 0.5);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(OX, OY, 29 + subR * 0.8 * q, 0, 7);
      ctx.stroke();
    }
  blk(OX - roMax - 2, OY - roMax - 2, OX + roMax + 2, OY + roMax + 2);
  if (sess) {
    // 名前は輪の内側（直径 約40）に入る大きさで（Opus なら 12px のまま。長い名前だけ小さくする）
    let sz = 12;
    ctx.font = F(sz, true);
    while (sz > 8 && ctx.measureText(orch).width > 36) ctx.font = F(--sz, true);
    ctx.save();
    ctx.font = F(sz, true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = rgba(PAL.bg, 0.85);
    ctx.lineWidth = 3;
    ctx.strokeText(orch, OX, OY + 0.5);
    glow(OP, 6);
    ctx.fillStyle = OP;
    ctx.fillText(orch, OX, OY + 0.5);
    noglow();
    ctx.restore();
  } else txtH('NO SESSION LOG', OX, OY - 7, F(12, true), PAL.mute, 'center');
  /* 子の名前：外側（中心から見て）→ 上 → 下 → 右 → 左 → 斜め → 少し離れた所 のうち、線・輪・六角形・ほかの名前にかからない所へ
     （前の所が空いているうちは動かさない）。コネクタの名前のふつうの場所もできれば避けるが、どこも空いていなければそこに置き、
     コネクタの名前の方を六角形のそばの空いている所へ動かす（そこも無ければ隠す。名前は 27 CONNECTORS にいつも出ている） */
  const inW = b => b[0] >= 1 && b[2] <= w - 1 && b[1] >= 1 && b[3] <= h - 1;
  for (const m of subs) {
    const [sx, sy] = pos[m],
      a = active[m] ? 1 : 0,
      col = mcol(m),
      fnt = F(11, true),
      dx = sx - OX,
      dy = sy - OY,
      dl = Math.hypot(dx, dy) || 1,
      ux = dx / dl,
      uy = dy / dl,
      gap = rmax[m] + 5,
      lh = 12 * FS.k,
      // 場所の名前は向きで決める（右・左など。子が回っても同じ名前の場所は同じ向き＝前の場所を覚えていられる）
      ring = (g, s) => {
        const d = g * 0.72;
        return [
          [sx, sy - g - lh, 'center', 'up' + s],
          [sx, sy + g, 'center', 'down' + s],
          [sx + g, sy - lh / 2, 'left', 'right' + s],
          [sx - g, sy - lh / 2, 'right', 'left' + s],
          [sx + d, sy - d - lh, 'left', 'ur' + s],
          [sx - d, sy - d - lh, 'right', 'ul' + s],
          [sx + d, sy + d, 'left', 'dr' + s],
          [sx - d, sy + d, 'right', 'dl' + s]
        ];
      },
      // すぐそば（上下左右 → 斜め）→ 少し離れた所 → もっと離れた所（小さい窓で、そばがどれもふさがっているとき）
      cands = [...ring(gap, ''), ...ring(gap + 10, '2'), ...ring(gap + 22, '3')],
      first = Math.abs(ux) > 0.55 ? (ux > 0 ? 2 : 3) : uy < 0 ? 0 : 1; // 中心から見て外側を先に
    cands.unshift(cands.splice(first, 1)[0]);
    const boxOf = c => tbox(m, c[0], c[1], fnt, c[2]),
      soft = cands.some(c => inW(boxOf(c)) && fits.free(...boxOf(c))), // コネクタの名前のふつうの場所も避けられる候補があるか
      view = {
        free: (x0, y0, x1, y1, pad) => hard.free(x0, y0, x1, y1, pad) && (!soft || fits.free(x0, y0, x1, y1, pad)),
        overlap: hard.overlap
      },
      i = pickSpot(
        'neon:' + m,
        cands,
        boxOf,
        view,
        w,
        h,
        cands.map(c => c[3])
      ),
      c = cands[i];
    txtH(m, c[0], c[1], fnt, rgba(mix(hex2(col), hex2(PAL.text), 0.25), 0.55 + 0.45 * a), c[2]);
    blk(...boxOf(c));
    snames.blockBox(...boxOf(c));
  }
  /* コネクタの名前：子の名前がかかっていなければ、ふつうの場所（今までどおり）。かかっていれば、六角形の右・左・上・下 のうち
     子の名前・輪・六角形・ほかのコネクタの名前にかからない所へ。どこもふさがっていれば隠す。
     いまの所が空いているうちは動かさず、ふつうの場所へ戻る・隠したのを出し直すのは、まわりに 3px 空いてから（行ったり来たりしない） */
  const mem = cspotOf();
  for (const L of clabs) {
    const boxOf = c => tbox(L.lt, c[0], c[1], L.fnt, c[2]),
      cur = mem.get(L.id) || 'home',
      homeOk = pad => snames.free(...boxOf(L.cands[0]), pad),
      altOk = (c, pad) => inW(boxOf(c)) && others.free(...boxOf(c), pad);
    let c = null;
    if (homeOk(cur === 'home' ? 0 : 3)) c = L.cands[0];
    else {
      const alts = L.cands.slice(1),
        keep = alts.find(q => q[3] === cur && altOk(q, 0));
      c = keep || alts.find(q => altOk(q, 3)) || null;
    }
    mem.set(L.id, c ? c[3] : 'hid');
    if (!c) continue;
    txtH(L.lt, c[0], c[1], L.fnt, L.color, c[2]);
    others.blockBox(...boxOf(c));
  }
}

export function tokens() {
  const { sess, rt } = D.sess,
    orch = sess ? sess.orchestrator || 'Opus' : 'Opus';
  const subs = sess ? [...new Set(sess.events.map(e => e.model).filter(m => m !== orch))] : [];
  const who = [...(sess && sess.events.some(e => e.model === orch) ? [orch] : []), ...subs],
    tot = {};
  who.forEach(m => (tot[m] = 0));
  if (sess)
    for (const e of sess.events)
      if (rt > e.start && tot[e.model] !== undefined)
        tot[e.model] += (e.tokens_k || 0) * Math.min(1, (rt - e.start) / Math.max(0.1, e.end - e.start));
  return { who, tot };
}

export default [
  {
    id: '10',
    title: 'ORBIT',
    get sub() {
      return subOf('会話記録 · 親と子', '再生')();
    },
    get kind() {
      return kindOf();
    },
    fps: 30,
    min: { w: 4, h: 6 },
    def: { w: 5, h: 10 },
    render: drawOrbit
  },
  {
    id: '11',
    title: 'TOKENS (k)',
    get sub() {
      return subOf('会話記録 · モデル別の出力', 'モデル別の積算')();
    },
    get kind() {
      return kindOf();
    },
    min: { w: 3, h: 2 },
    def: { w: 5, h: 4 },
    fps: 15,
    render(w, h) {
      const { who, tot } = tokens();
      if (!who.length) return txt(tr('ログなし'), 2, 2, F(10), PAL.mute);
      const tmax = Math.max(5, ...Object.values(tot)) * 1.2,
        bw = Math.max(10, w - 56 - 44);
      let y = 2;
      for (const m of who) {
        if (y + 14 * FS.k > h) break;
        const col = mcol(m);
        txt(m, 2, y, F(10), col);
        ctx.strokeStyle = rgba(col, 0.5);
        ctx.lineWidth = 1;
        ctx.setLineDash(SD([5, 3]));
        ctx.strokeRect(56.5, y + 3.5, bw, 7);
        ctx.setLineDash([]);
        ctx.fillStyle = rgba(col, 0.5);
        ctx.fillRect(57, y + 4, (bw * tot[m]) / tmax, 6);
        txt(tot[m].toFixed(1), w - 2, y, F(10), PAL.text, 'right');
        y += 16 * FS.k;
      }
    }
  },
  {
    id: '12',
    title: 'DISPATCH LOG',
    get sub() {
      return subOf('会話記録 · 子の開始・終了・失敗', '指令・完了・失敗')();
    },
    get kind() {
      return kindOf();
    },
    min: { w: 3, h: 3 },
    def: { w: 5, h: 10 },
    fps: 15,
    render(w, h) {
      const { sess, rt } = D.sess;
      if (!sess) return txt(fitText(NOLOG, F(10), w - 4), 2, 2, F(10), PAL.mute);
      const conns = sess.connectors || [],
        cname = id => {
          const c = conns.find(c => c.id === id);
          return c ? c.label || id : id;
        },
        lines = [];
      for (const e of sess.events) {
        if (rt >= e.start)
          lines.push([
            e.start,
            e.model,
            '→ ' + tr(e.task) + ((e.tools || []).length ? ' [' + e.tools.map(cname).join(',') + ']' : ''),
            mcol(e.model)
          ]);
        if (rt >= e.end && !(e.run && sess.live))
          lines.push([
            e.end,
            e.model,
            (e.ok === false ? '✗ error ' : '✓ done ') + (e.tokens_k || 0).toFixed(1) + 'k',
            e.ok === false ? PAL.crit : mcol(e.model)
          ]);
      }
      const rows = Math.max(0, Math.floor((h - 2) / 15));
      lines
        .sort((a, b) => a[0] - b[0])
        .slice(-rows)
        .forEach(([ts, m, s, col], i) => {
          const tx = sess.real ? clock(sess, ts).slice(0, 5) : ts.toFixed(1).padStart(5);
          txt(tx, 2, 2 + i * 15, F(9), PAL.mute);
          txt(fitText(m.padEnd(7) + s, F(9), w - 42), 38, 2 + i * 15, F(9), col);
        });
    }
  },
  {
    id: '14',
    title: 'REPLAY',
    get sub() {
      return subOf('会話記録 · 独自の時間軸（13とは別）', '独自の時間軸（13とは別）')();
    },
    get kind() {
      return kindOf();
    },
    fps: 20,
    min: { w: 4, h: 3 },
    def: { w: 6, h: 7 },
    render(w, h) {
      const { sess, rt, dur } = D.replay;
      if (!sess) return txt(fitText(NOLOG, F(10), w - 4), 2, 2, F(10), PAL.mute);
      const orch = sess.orchestrator || 'Opus',
        lanes = [orch, ...new Set(sess.events.map(e => e.model).filter(m => m !== orch))];
      txt(fitText(`${D.pinned ? tr('固定') + ' · ' : ''}${sname(sess.session || sess._file)}`, F(9), w - 90), 2, 0, F(9), PAL.mute);
      txt(
        sess.real
          ? `${sess.live ? 'LIVE ' : ''}${clock(sess, Math.min(rt, dur))} / ${tr('{n}分', { n: (dur / 60).toFixed(1) })}`
          : `${Math.min(rt, dur).toFixed(1)} / ${dur.toFixed(1)}s`,
        w - 2,
        0,
        F(9),
        PAL.mute,
        'right'
      );
      const top = 16,
        laneH = clamp((h - top - 4) / lanes.length, 10, 22),
        x0 = 58,
        x1 = w - 4,
        RX = t => x0 + ((x1 - x0) * t) / dur,
        ly = i => top + i * laneH;
      lanes.forEach((m, i) => txt(m, 2, ly(i), F(10), mcol(m)));
      const box = (m, s0, s1, col) => {
        const i = lanes.indexOf(m);
        if (i < 0 || s1 <= s0) return;
        const y = ly(i) + 1,
          bh = Math.max(6, laneH - 8);
        ctx.fillStyle = rgba(col, 0.12);
        ctx.fillRect(RX(s0), y, RX(s1) - RX(s0), bh);
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        ctx.setLineDash(SD([5, 3]));
        ctx.strokeRect(RX(s0), y, RX(s1) - RX(s0), bh);
        ctx.setLineDash([]);
      };
      for (const e of sess.events)
        if (rt >= e.start) box(e.model, e.start, Math.min(rt, e.end), e.ok === false && rt > e.end - 0.6 ? PAL.crit : mcol(e.model));
      if (sess.synth && rt >= sess.synth[0] && !sess.events.some(e => e.model === orch))
        box(orch, sess.synth[0], Math.min(rt, sess.synth[1]), OP);
      const px = RX(Math.min(rt, dur));
      ctx.strokeStyle = rgba(PAL.text, 0.85);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + 0.5, top - 2);
      ctx.lineTo(px + 0.5, h - 2);
      ctx.stroke();
    }
  },
  {
    id: '27',
    title: 'CONNECTORS',
    get sub() {
      return subOf('会話記録 · 使った道具の種類', '使われた連携（コネクタ）')();
    },
    get kind() {
      return kindOf();
    },
    min: { w: 3, h: 2 },
    def: { w: 5, h: 4 },
    fps: 15,
    render(w, h, now) {
      const { sess, rt } = D.sess,
        conns = sess && sess.connectors ? sess.connectors : [];
      if (!conns.length)
        return txt(fitText(sess ? tr('このログにコネクタの記録はありません') : NOLOG, F(10), w - 4), 2, 2, F(10), PAL.mute);
      let y = 2;
      for (const c of conns) {
        if (y + 14 * FS.k > h) break;
        const evs = sess.events.filter(e => (e.tools || []).includes(c.id)),
          on = evs.find(e => rt >= e.start && rt <= e.end),
          used = c.n !== undefined ? c.n : evs.filter(e => rt >= e.start).length;
        const col = on ? mcol(on.model) : used ? OP : PAL.mute;
        if (on) glow(col, 8);
        hexagon(8, y + 6, on ? 5 + Math.sin(now * 9) : 4);
        ctx.setLineDash(SD([2, 2]));
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.setLineDash([]);
        noglow();
        txt(
          fitText(`${c.label || c.id}  ${tr(c.name || '')}`, F(10), w - 60),
          20,
          y,
          F(10),
          on ? PAL.text : rgba(PAL.text, used ? 0.75 : 0.4)
        );
        txt(on ? `◀ ${on.model}` : used ? tr('{n}回', { n: used }) : tr('未使用'), w - 2, y, F(9), col, 'right');
        y += 16 * FS.k;
      }
    }
  }
];
