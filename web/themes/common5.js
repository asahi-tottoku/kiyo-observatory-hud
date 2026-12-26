/* 2026-11-29 追加の5テーマ（時の機構・深海ラボ・生命のネットワーク・枯山水・サイバーフラワー）で共通に使う部品。
   どれも実データ（D）と自己申告ログ（agents()）だけで描く。飾りはデータのふりをさせない */
import { CFG, FS } from '../core/config.js';
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import { hash } from '../core/util.js';
import {
  C,
  rgba,
  rng,
  glowDot,
  label,
  textBox,
  joinBox,
  legend,
  launchBox,
  placer,
  procs,
  endpoints,
  fnt,
  pickSpot,
  stickyPick,
  spotId,
  quadPts,
  bendCands,
  polyLen,
  clipLen
} from './kit.js';

/* CPU の多いプロセス上位 n を、2秒ごとに選び直す（札のちらつきを防ぐ）。並びは PID 順（入れ替わりで飛ばないように） */
export function topPicker(n) {
  const s = { rank: [], t: -9 };
  return now => {
    const all = procs(now).filter(p => p.fade > 0);
    if (now - s.t > 2) {
      s.t = now;
      s.rank = all
        .filter(p => !p.dead)
        .sort((a, b) => b.o.cpu - a.o.cpu)
        .slice(0, n)
        .map(p => p.o.pid)
        .sort((a, b) => a - b);
    }
    const by = new Map(all.map(p => [p.o.pid, p]));
    return { all, rank: s.rank, top: s.rank.map(pid => by.get(pid) || null), topSet: new Set(s.rank) };
  };
}
/* PID から決まる場所（ほかのプロセスを置く）。f(r) が [x, y] を返す。消えたプロセスの場所は捨てる */
export function pidSpots() {
  const m = new Map();
  let key = '';
  return (pid, k, f) => {
    if (key !== k) {
      key = k;
      m.clear();
    }
    if (m.size > 900) for (const p of m.keys()) if (!D.nodes.has(p)) m.delete(p);
    let v = m.get(pid);
    if (!v) {
      v = f(rng(Math.floor(hash('p' + pid) * 1e9)));
      m.set(pid, v);
    }
    return v;
  };
}
/* 凡例・起動の知らせ・中央の読み取りの場所を先に取った placer を返す */
export function startFits(w, now, legItems, center) {
  const fits = placer();
  fits.blockBox(...legend(w, legItems, 16, false));
  const lb = launchBox(now);
  if (lb) fits.blockBox(...lb);
  if (center) fits.blockBox(...center);
  return fits;
}
/* 上位のプロセスの名前を、左右の端へ引き出して書く。items＝[{ p, at:[x,y] }]（CPU の多い順に出す）。
   opt.plate＝札の色（暗い下敷きを敷いて、絵の線の上でも読めるようにする） */
export function plate(b, color) {
  ctx.fillStyle = color;
  ctx.fillRect(b[0] - 3, b[1] - 2, b[2] - b[0] + 6, b[3] - b[1] + 4);
}
export function sideLabels(fits, items, w, h, cx, opt = {}) {
  const lv = (CFG.opt['07'] || {}).names || 'mid',
    nL = { off: 0, few: 3, mid: 10, many: 10 }[lv] ?? 10;
  items
    .filter(t => t.p && !t.p.dead)
    .sort((a, b) => b.p.o.cpu - a.p.o.cpu)
    .slice(0, w < 420 ? Math.min(nL, 3) : nL)
    .forEach(t => {
      const left = t.at[0] < cx,
        lx = left ? 14 : w - 14,
        al = left ? 'left' : 'right',
        nm = t.p.o.name.slice(0, 18),
        pc = (+t.p.o.cpu || 0).toFixed(1) + '%',
        col = t.p.fresh ? C.warn : C.hi;
      // 線の折れ目は札とプロセスの間に置く（狭い窓でプロセスが端から 110px より内にあるとき、線が窓の内側へ行き過ぎて
      // 月などの絵の上を通っていた。2026-12-06）。まず線がほかの札・取った場所（月の円盤など）を横切らない段を探し、無ければ前と同じく札が入る段
      // 折れ目は文字の端より外（線が自分の札の文字を通らないように。名前が 110px より長いときは、その端まで）
      const cand = [0, -34, 34, -68, 68].map(dy => {
          const ly = Math.max(70, Math.min(h - 60, t.at[1] + dy));
          return { ly, b: joinBox(textBox(nm, lx, ly - 4, 13, al), textBox(pc, lx, ly + 16, 11, al)) };
        }),
        te = left ? cand[0].b[2] + 4 : cand[0].b[0] - 4,
        ex = left ? Math.max(te, Math.min(lx + 110, t.at[0])) : Math.min(te, Math.max(lx - 110, t.at[0])),
        clear = c =>
          fits.free(...c.b) &&
          fits.crosses([t.at, [ex, c.ly + 3], [lx, c.ly + 3]]) === 0 &&
          clipLen(t.at[0], t.at[1], ex, c.ly + 3, c.b[0] + 1, c.b[1] + 1, c.b[2] - 1, c.b[3] - 1) === 0, // 自分の札の文字も通らない
        pick = cand.find(clear) || cand.find(c => fits.free(...c.b));
      if (!pick) return;
      const { ly, b } = pick;
      fits.box(...b, true);
      ctx.save();
      ctx.strokeStyle = rgba(C.hi, 0.35);
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(...t.at);
      ctx.lineTo(ex, ly + 3);
      ctx.lineTo(lx, ly + 3);
      ctx.stroke();
      // opt.dot＝線の先（プロセスの場所）に小さな点を打ち、どの薪を指しているか分かるようにする（CAMPFIRE）
      if (opt.dot) {
        ctx.fillStyle = rgba(C.hi, 0.8);
        ctx.beginPath();
        ctx.arc(t.at[0], t.at[1], 1.8, 0, 6.283);
        ctx.fill();
      }
      if (opt.plate) plate(b, opt.plate);
      ctx.restore();
      label(nm, lx, ly - 4, col, 13, al);
      label(pc, lx, ly + 16, rgba(C.hi, 0.75), 11, al);
    });
  return lv;
}
/* 右クリック「プロセス名：多い」のときは、ほかのプロセスにも小さく名前を出す */
export function extraNames(fits, all, topSet, where, named) {
  for (const p of all) {
    if (topSet.has(p.o.pid) || !named(p)) continue;
    const q = where(p.o.pid);
    if (!q) continue;
    const t = p.o.name.slice(0, 14);
    if (fits.box(...textBox(t, q[0] + 6, q[1] - 5, 9))) label(t, q[0] + 6, q[1] - 5, rgba(C.hi, 0.7), 9);
  }
}
/* 通信先（IP のまま。逆引きしない）を左右の端に置き、プロセスから線を引く。col＝線の色、wav＝線を波打たせる量。
   line＝[濃さ, 太さ]（ふだんの線。省くと細く薄い）、lines＝'only' なら線だけ引いて返す（札より先に引き、あとで E に渡して端の点と名前を描く。線が札の文字を横切らない）、under＝線の下に敷く暗い線の色（明るい絵の上でも線が途切れて見えないように） */
export function commLines(w, h, where, fits, opt = {}) {
  const E = opt.E || endpoints(),
    col = opt.col || C.acc,
    top = h > 360 ? 90 : 30;
  E.list.forEach(e => {
    const left = e.h < 0.5;
    e.x = left ? 8 : w - 8;
    e.y = top + ((e.h * 2) % 1) * Math.max(20, h - (h > 360 ? 220 : 70));
  });
  ctx.save();
  ctx.lineCap = 'round';
  // opt.lines＝false なら線は引かず、端の点と名前だけ（GROTTO）
  if (opt.lines !== false)
    for (const e of E.list)
      for (const pid of e.pids) {
        const q = where(pid);
        if (!q) continue;
        const fr = E.fresh(pid, e.ip);
        const [la, lw] = opt.line || [0.2, 0.45],
          a = fr ? Math.max(0.75, la) : la,
          wd = fr ? Math.max(0.9, lw * 1.4) : lw;
        ctx.beginPath();
        ctx.moveTo(q[0], q[1]);
        const mx = (q[0] + e.x) / 2 + (opt.wav ? Math.sin(performance.now() / 900 + e.h * 9) * opt.wav : 0);
        ctx.quadraticCurveTo(mx, e.y, e.x, e.y);
        if (opt.under) {
          ctx.strokeStyle = opt.under;
          ctx.lineWidth = wd + 1.6;
          ctx.stroke();
        }
        ctx.strokeStyle = rgba(col, a);
        ctx.lineWidth = wd;
        ctx.stroke();
      }
  ctx.restore();
  if (opt.lines === 'only') return E;
  E.list.forEach((e, i) => {
    glowDot(e.x, e.y, 1.8, col, 0.9);
    if (i >= E.ipN) return;
    const l = e.x < w / 2,
      tx = e.x + (l ? 6 : -6),
      al = l ? 'left' : 'right';
    const b = textBox(e.ip, tx, e.y - 6, 10, al);
    const g = opt.gap || 0; // 板どうしが触れないためのすき間
    if (!fits.box(b[0] - g, b[1] - g, b[2] + g, b[3] + g)) return;
    if (opt.plate) plate(b, opt.plate);
    label(e.ip, tx, e.y - 6, rgba(col, 0.85), 10, al);
  });
  return E;
}
/* 異常時に画面の縁へ基本色（＝注意・危険の色）をにじませる */
export function alarmTint(w, h, cx, cy) {
  if (D.level <= 0.3) return;
  ctx.save();
  const v = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.15, cx, cy, Math.max(w, h) * 0.75);
  v.addColorStop(0, rgba(C.base, 0));
  v.addColorStop(1, rgba(C.base, 0.16 * Math.min(1, D.level)));
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
/* 10 の子の名前（NEON の ORBIT と同じ書式：公式の書き方・太字・枠なし・状態の文字なし。2026-12-01 作者の指示）。
   待機中は薄く、終わった子は少し薄く、作業中は名前がモデルの色で光る。fail は危険色で点滅。場所取りの箱は今までどおり wTag×hTag を返す
   ax＝子の印の x。札が印の右にあれば名前を札の左端（印のすぐそば）に、左にあれば右端に、重なれば印の真ん中にそろえる */
export function agentTag(a, x, y, wTag, hTag, col, now, _bg, ax) {
  const [lx, al] = tagSpot(a, x, wTag, ax);
  nameText(a, lx, y + 4, al, col, now);
  return [x - wTag / 2, y - hTag / 2, x + wTag / 2, y + hTag / 2];
}
/* agentTag が名前を書く所 [x, 揃え]（引数は agentTag と同じ） */
function tagSpot(a, x, wTag, ax) {
  const l = x - wTag / 2 + 2,
    r = x + wTag / 2 - 2;
  if (ax === undefined || l >= ax - 2) return [l, 'left'];
  if (r <= ax + 2) return [r, 'right'];
  const nb = textBox(a.m, 0, 0, 11, 'left', true),
    tw = nb[2] - nb[0] - 4;
  return [Math.max(l + tw / 2, Math.min(r - tw / 2, ax)), 'center'];
}
/* agentTag が名前を書く箱（線の道を選ぶ前に fits.blockBox で押さえる。引数は agentTag と同じ）。
   各テーマで同じ式を書き写すと、札の置き方を変えたときに押さえる所と書く所がずれる */
export function agentTagBox(a, x, y, wTag, ax) {
  const [lx, al] = tagSpot(a, x, wTag, ax);
  return textBox(a.m, lx, y + 4, 11, al, true);
}
/* 子の名前を1つ描く（agentTag・subName の共通）。作業中・失敗はモデルの色（失敗は危険色）のにじむ光を後ろに */
export function nameText(a, lx, ly, al, col, now) {
  const fail = a.s === 'fail',
    run = a.s === 'run',
    c = fail ? C.crit : col,
    kk = fail ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now * 7)) : a.s === 'idle' ? 0.5 : a.s === 'done' ? 0.8 : 1;
  if (run || fail) {
    ctx.save();
    ctx.font = fnt(11, true);
    ctx.textAlign = al;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = rgba(c, 0.9 * kk);
    ctx.shadowColor = rgba(c, 1);
    ctx.shadowBlur = 12 + 4 * Math.sin(now * 3);
    ctx.fillText(a.m, lx, ly);
    ctx.restore();
  }
  label(a.m, lx, ly, run ? '#ffffff' : rgba(c, kk), 11, al, true);
}
/* 10 の「渡す」：作業中の子へ、司令役から流れる線を作業中ずっと引く（本当の会話＝実線の上を光の粒が流れる、自己申告＝流れる破線。設計原則1）。
   渡す玉（e.hs から 0.7 秒・司令役の色）・返す玉（e.he から 0.7 秒・子の色）はこの線の上を走る。時刻は data.js の印だけで決める（因果を捏造しない）。
   from＝[x,y]、pos(a)＝子の [x,y] か null。opt.ctrl(a, p) が [qx,qy] を返せば2次曲線、opt.curve(a, p) が t→[x,y] の関数を返せばその道、opt.w＝線の太さ、opt.a＝線の濃さ、opt.list＝描く子。
   opt.fits＝placer() を渡すと、描いた線を登録する（このあとに置く司令役・子の名前が線の上を避ける） */
export function handoff(A, from, pos, now, mcol, opt = {}) {
  if (!A.sess) return;
  const rt = A.rt,
    oc = mcol(A.orch),
    real = !!D.real;
  ctx.save();
  ctx.lineCap = 'round';
  for (const a of opt.list || A.subs) {
    const e = a.ev,
      p = e && pos(a);
    if (!p) continue;
    const q = opt.ctrl ? opt.ctrl(a, p) : null,
      cv = opt.curve ? opt.curve(a, p) : null,
      at = t => {
        if (cv) return cv(t);
        if (!q) return [from[0] + (p[0] - from[0]) * t, from[1] + (p[1] - from[1]) * t];
        const u = 1 - t;
        return [u * u * from[0] + 2 * u * t * q[0] + t * t * p[0], u * u * from[1] + 2 * u * t * q[1] + t * t * p[1]];
      },
      path = () => {
        ctx.beginPath();
        ctx.moveTo(from[0], from[1]);
        if (cv) for (let i = 1; i <= 32; i++) ctx.lineTo(...cv(i / 32));
        else if (q) ctx.quadraticCurveTo(q[0], q[1], p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      },
      col = a.s === 'fail' ? C.crit : mcol(a.m),
      ball = (t, c, al) => {
        const [bx, by] = at(t);
        ctx.save();
        ctx.shadowColor = rgba(c, 1);
        ctx.shadowBlur = 12;
        ctx.fillStyle = rgba(c, al);
        ctx.beginPath();
        ctx.arc(bx, by, 4.5, 0, 7);
        ctx.fill();
        ctx.fillStyle = `rgba(255,255,255,${0.8 * al})`;
        ctx.beginPath();
        ctx.arc(bx, by, 1.8, 0, 7);
        ctx.fill();
        ctx.restore();
      };
    // 同じモデルの子が何人いても（親と同じモデルの子は全部「Opus S」1つにまとまる）、子ごと（出来事ごと）に渡す・返すを判定する。
    // a.ev はそのモデルの出来事の1つだけなので、ほかの子の見せ場を落とさないよう、そのモデルの出来事を全部見る
    const gives = [],
      rets = [];
    for (const x of A.sess.events) {
      if (x.model !== a.m) continue;
      const hs = x.hs ?? x.start,
        he = x.he ?? x.end;
      // 渡す：司令役から子へ（hs から 0.7 秒）。作業中かどうかに関係なく出す（画面が気づいたときにはもう終わっていた子にも）
      if (rt >= hs && rt - hs < 0.7) gives.push((rt - hs) / 0.7);
      // 返す：子から司令役へ（終わったと画面が気づいた時刻から 0.7 秒）。失敗した子は返さない
      if (x.ok !== false && rt >= he && rt - he < 0.7) rets.push(1 - (rt - he) / 0.7);
    }
    if (opt.fits && (a.s === 'run' || gives.length || rets.length))
      opt.fits.line(
        Array.from({ length: 17 }, (_, i) => at(i / 16)),
        opt.w ?? 1.4
      );
    if (a.s === 'run' || gives.length) {
      // 作業中か渡している間：流れる線
      ctx.save();
      ctx.strokeStyle = rgba(col, opt.a ?? 0.7);
      ctx.lineWidth = opt.w ?? 1.4;
      ctx.shadowColor = rgba(col, 0.9);
      ctx.shadowBlur = 6;
      if (!real) {
        ctx.setLineDash([6, 5]);
        ctx.lineDashOffset = -now * 30;
      }
      path();
      ctx.stroke();
      ctx.restore();
      if (real)
        for (let k = 0; k < 3; k++) {
          const t = (now * 0.55 + k / 3) % 1,
            [bx, by] = at(t);
          glowDot(bx, by, 1.6, col, 0.9 * Math.sin(Math.PI * t));
        }
    } else if (rets.length) {
      // 返しているだけの間：消えていく線
      ctx.save();
      ctx.strokeStyle = rgba(col, 0.5 * Math.max(...rets));
      ctx.lineWidth = opt.w ?? 1.4;
      if (!real) ctx.setLineDash([6, 5]);
      path();
      ctx.stroke();
      ctx.restore();
    }
    for (const t of gives) ball(t, oc, 1); // 渡す：司令役から子へ
    for (const f of rets) ball(f, mcol(a.m), 1); // 返す：子から司令役へ
  }
  ctx.restore();
}
/* 10 のコネクタ（使われている間だけ光る。左右の端に並べ、使っている子の位置へつなぐ）。pos(model) が [x,y] を返す。
   線の道は、すでに fits に置いた札・印（線の行き先の印は除く）を横切らないものを候補から選ぶ（前の道が空いているうちは変えない）。
   描いた線は fits に登録する（このあとに置く名前が線の上を避ける） */
export function connectors(A, w, h, pos, fits, now, mcol) {
  A.conns.forEach((c, i) => {
    const left = i % 2 === 0,
      n2 = Math.ceil(A.conns.length / 2),
      j = Math.floor(i / 2),
      y = 26 + ((j + 0.5) * (h - 52)) / Math.max(1, n2),
      x = left ? 6 : w - 6;
    const al = left ? 'left' : 'right',
      lb = textBox(c.label, x, y - 6, 10, al);
    const t = c.on ? pos(c.on) : null;
    if (t) {
      const mx = (x + t[0]) / 2,
        my = (y + t[1]) / 2,
        dy = Math.max(30, Math.abs(t[0] - x) * 0.3),
        qs = [
          [mx, y], // 横に出てから下りる（ふつう）
          [x + (t[0] - x) * 0.25, t[1]], // 先に縦へ寄せてから横へ
          [mx, my - dy], // 上へふくらませる
          [mx, my + dy], // 下へふくらませる
          [t[0], y], // 子の真上・真下まで横に行ってから縦へ
          [mx, t[1] - 24], // 行き先のすぐ上・すぐ下を通って入る（名前の行のあいだ）
          [mx, t[1] + 24],
          [x + (t[0] - x) * 0.8, t[1] - 18],
          ...bendCands([x, y], t) // それでも名前・印を横切るときの、ほかの曲げ方
        ],
        paths = qs.map(q => quadPts([x, y], q, t, 16)),
        k = stickyPick(
          'conn:' + c.id,
          qs.length,
          i2 => fits.cost(paths[i2], [w, h]),
          i2 => (i2 < 8 ? 0 : polyLen(paths[i2])) // 足した曲げ方は、短い道から
        );
      ctx.save();
      ctx.setLineDash(D.real ? [] : [3, 5]); // 本当の会話は実線（設計原則1）
      ctx.lineDashOffset = -now * 16;
      ctx.strokeStyle = rgba(mcol(c.on), 0.7);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(qs[k][0], qs[k][1], t[0], t[1]);
      ctx.stroke();
      ctx.restore();
      fits.line(paths[k], 1.2);
    }
    label(c.label, x, y - 6, c.on ? rgba(mcol(c.on), 1) : rgba(C.hi, c.used ? 0.7 : 0.4), 10, al);
    fits.blockBox(...lb);
  });
}
/* 10 の名前を NEON の ORBIT と同じ書式にする（Claude の公式の書き方 Opus・Sonnet など・太字・枠や背景なし。司令役の役目や状態の文字は出さない。2026-12-01 作者の指示）。
   司令役：中心の印のすぐ下（x, y）に、モデルの色で。セッションが無いときは NO SESSION LOG。占めた箱を返す。
   opt.fits を渡すと、すぐ下がふさがっているとき（線が貫く・子の名前や印と重なる）は、印のまわりの空いている所へ移す
   （opt.c＝印の中心、opt.dx＝左右に置くときの中心からの距離、opt.cands＝候補 [[x, y, 揃え], ...] を自分で渡すとき、opt.w・opt.h＝窓）。
   前の所が空いているうちは動かさない（ちらつかせない）。置いた箱は fits に登録する */
export function orchName(A, x, y, col, opt) {
  const t = A.sess ? A.orch : 'NO SESSION LOG';
  let at = [x, y, 'center'];
  if (opt && opt.fits) {
    const cands = orchCands(x, y, opt),
      i = pickSpot('orch', cands, c => textBox(t, c[0], c[1], 12, c[2] || 'center', true), opt.fits, opt.w ?? 1e5, opt.h ?? 1e5);
    at = [cands[i][0], cands[i][1], cands[i][2] || 'center'];
  }
  const b = textBox(t, at[0], at[1], 12, at[2], true);
  // opt.defer＝true なら、場所だけ決めて描かない（輪などを名前のまわりだけ抜いて描いてから、b.draw() で描く）
  b.draw = () => label(t, at[0], at[1], A.sess ? col : rgba(C.hi, 0.6), 12, at[2], true);
  if (!(opt && opt.defer)) b.draw();
  if (opt && opt.fits) opt.fits.blockBox(...b);
  return b;
}
/* 司令役の名前の候補（orchName・orchAvoid の共通。opt は orchName と同じ） */
function orchCands(x, y, opt) {
  if (opt.cands) return opt.cands;
  const s = 12 * FS.k,
    [cx, cy] = opt.c || [x, y - s],
    d = Math.max(4, y - s * 0.95 - cy),
    dx = opt.dx ?? d + 2,
    e = d * 0.72;
  return [
    [x, y, 'center'], // すぐ下
    [cx, cy - d - s * 0.3, 'center'], // すぐ上
    [cx + dx, cy + s * 0.35, 'left'], // 右
    [cx - dx, cy + s * 0.35, 'right'], // 左
    [cx + e, cy + e + s * 0.95, 'left'], // 右下
    [cx - e, cy + e + s * 0.95, 'right'], // 左下
    [cx + e, cy - e - s * 0.3, 'left'], // 右上
    [cx - e, cy - e - s * 0.3, 'right'], // 左上
    [x, y + s + 4, 'center'], // もう少し下
    [cx, cy - d - s * 1.3 - 4, 'center'], // もう少し上
    [cx + dx + 14, cy + s * 0.35, 'left'], // もう少し右
    [cx - dx - 14, cy + s * 0.35, 'right'], // もう少し左
    [cx + e + 12, cy + e + s * 0.95 + 10, 'left'], // もう少し右下
    [cx - e - 12, cy + e + s * 0.95 + 10, 'right'], // もう少し左下
    [cx + e + 12, cy - e - s * 0.3 - 10, 'left'], // もう少し右上
    [cx - e - 12, cy - e - s * 0.3 - 10, 'right'] // もう少し左上
  ];
}
/* 司令役 from から子 p への線の曲げ方（2次曲線の制御点）を、fits に置いた札・印を横切らないものから選ぶ（handoff の opt.ctrl に渡せる形）。
   pref(a, p)（テーマのふだんの曲げ方）→ まっすぐ → 横に出てから下りる → 下りてから横へ → 左右へふくらませる → kit.js の bendCands の順。
   名前・印から 3px 以上離れた道を先に選ぶ（fits.cost）。前の曲げ方が空いているうちは変えない（ちらつかせない）。win＝[幅, 高さ] */
export function ctrlAround(fits, from, key = '', pref = null, win = null) {
  return (a, p) => {
    const mx = (from[0] + p[0]) / 2,
      my = (from[1] + p[1]) / 2,
      bw = Math.max(30, Math.abs(p[1] - from[1]) * 0.4),
      qs = [pref ? pref(a, p) : [mx, my], [mx, my], [p[0], from[1]], [from[0], p[1]], [mx - bw, my], [mx + bw, my], ...bendCands(from, p)],
      pts = qs.map(q => quadPts(from, q, p, 16)),
      k = stickyPick(
        'ctl:' + key + a.m,
        qs.length,
        i => fits.cost(pts[i], win),
        i => (i < 6 ? 0 : polyLen(pts[i])) // 足した曲げ方は、短い道から
      );
    return qs[k];
  };
}
/* 司令役の名前のふつうの場所（orchName の x, y）を、線の道を選ぶときに避ける所として先に登録する（connectors() の前に呼ぶ。
   コネクタの線が名前のふつうの場所を通らない道を選ぶので、名前が下から動かずに済む） */
export function orchAvoid(A, x, y, fits, opt) {
  const t = A.sess ? A.orch : 'NO SESSION LOG';
  // opt（orchName と同じ）を渡すと、ふつうの場所ではなく、いま名前がある場所（前に選んだ候補）を避ける
  const c = opt ? orchCands(x, y, opt)[spotId('orch') ?? 0] || [x, y, 'center'] : [x, y, 'center'];
  fits.avoid(...textBox(t, c[0], c[1], 12, c[2] || 'center', true));
}
/* 子の名前の候補 [x, y, 揃え, 場所の名前]（subName・subAvoid の共通） */
function subCands(x, y, r, cx, outFrom) {
  const s = 11 * FS.k,
    g = 5,
    out = x >= cx - 1 ? 1 : -1;
  const cand = [
    [x, y - r - g, 'center', 'up'],
    [x, y + r + g + s * 0.9, 'center', 'down'],
    [x + out * (r + g), y + s * 0.35, out > 0 ? 'left' : 'right', 'out'],
    [x - out * (r + g), y + s * 0.35, out > 0 ? 'right' : 'left', 'in']
  ];
  // 斜め・少し離れた所（上下左右がどれもふさがっているとき。線が何本も集まる所など。離れるほど線と線のあいだが広い）
  const e = (r + g) * 0.75,
    f = r + g + 12;
  cand.push(
    [x + e, y - e, 'left', 'ur'],
    [x - e, y - e, 'right', 'ul'],
    [x + e, y + e + s * 0.9, 'left', 'dr'],
    [x - e, y + e + s * 0.9, 'right', 'dl'],
    [x, y - f, 'center', 'up2'],
    [x, y + f + s * 0.9, 'center', 'down2'],
    [x + out * f, y + s * 0.35, out > 0 ? 'left' : 'right', 'out2'],
    [x + f * 0.75, y - f * 0.75, 'left', 'ur2'],
    [x - f * 0.75, y - f * 0.75, 'right', 'ul2'],
    [x + f * 0.75, y + f * 0.75 + s * 0.9, 'left', 'dr2'],
    [x - f * 0.75, y + f * 0.75 + s * 0.9, 'right', 'dl2'],
    [x - out * f, y + s * 0.35, out > 0 ? 'right' : 'left', 'in2']
  );
  if (outFrom) {
    const dx = x - outFrom[0],
      dy = y - outFrom[1],
      first = Math.abs(dx) > Math.abs(dy) * 0.8 ? 2 : dy > 0 ? 1 : 0;
    cand.unshift(cand.splice(first, 1)[0]);
  }
  return cand;
}
/* 子の名前の、いまの場所（前に選んだ候補。初めてならいちばん目の候補）を、線の道を選ぶときに避ける所として先に登録する
   （connectors() など、道を選ぶ線より前に呼ぶ。引数は subName と同じ）。線が名前の場所を通らない道を選ぶので、名前が線に押されて動かずに済む */
export function subAvoid(a, x, y, r, cx, fits, outFrom) {
  const cand = subCands(x, y, r, cx, outFrom),
    id = spotId('sub:' + a.m),
    c = cand.find(q => q[3] === id) || cand[0];
  fits.avoid(...textBox(a.m, c[0], c[1], 11, c[2], true));
}
/* 子：印（半径 r）のすぐそば（上 → 下 → 外側 → 内側）の、窓に入って空いているところへ。作業中はモデルの色で光る。
   outFrom=[ox, oy] を渡すと、その点から見て外側を先に試す（AURORA の光の輪に文字を重ねないため）。
   置いた箱を返す。defer＝true なら場所だけ決めて描かない（輪などを名前のまわりだけ抜いて描いてから、b.draw() で描く） */
export function subName(a, x, y, r, cx, w, h, fits, col, now, outFrom, defer = false) {
  const t = a.m,
    s = 11 * FS.k,
    g = 5,
    cand = subCands(x, y, r, cx, outFrom);
  // 前の所が空いているうちは動かさない（ちらつかせない）。候補の並びが変わっても同じ場所を覚えておくよう、場所に名前（ids）を付ける
  const bx = c => textBox(t, c[0], c[1], 11, c[2], true),
    i = pickSpot(
      'sub:' + t,
      cand,
      bx,
      fits,
      w,
      h,
      cand.map(c => c[3])
    );
  let pick = cand[i],
    b = bx(pick);
  if (b[0] < 1 || b[2] > w - 1 || b[1] < 1 || b[3] > h - 1) {
    // どこにも入らなければ、印の上に（窓の中へ寄せる）
    const b0 = textBox(t, x, y - r - g, 11, 'center', true),
      lx = x + Math.max(0, 2 - b0[0]) - Math.max(0, b0[2] - (w - 2));
    pick = [lx, Math.max(s + 2, y - r - g), 'center'];
    b = bx(pick);
  }
  fits.blockBox(...b);
  const [lx, ly, al] = pick;
  b.draw = () => nameText(a, lx, ly, al, col, now);
  if (!defer) b.draw();
  return b;
}
