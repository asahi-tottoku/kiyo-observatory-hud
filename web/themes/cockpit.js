/* テーマ「コックピット」：07＝レーダー＋周りの丸いアナログ計器、10＝革張りの計器盤＋表示灯、11＝トークンの計器 3 つ（10・11 は見本の絵。下の「10 ORBIT・11 TOKENS」）
   2026-12-06 作者「テーマコックピットをこの画像と入れ替えて。今の動作を損なわず、この景色を切り抜いて忠実に再現して」で、
   07 を見本の計器盤の絵（design/cockpit/src.webp を tools/cockpit_cut.py が web/themes/cockpit/bg.webp に切り抜く）に替えた。
   絵に残したのは金属の枠・文字盤と目盛り・方位の数字・計器の名前・上の「中心に近いほどCPU使用率が高い」だけ（飾り）。
   針・値の弧・読みの数字・レーダーの輝点と札・掃引・真ん中の CPU・通信先の三角は、今までどおり実データで描く。
   絵がまだ読めていないとき（と、絵の無い所）は、前の描き方（d07plain）で描く */
import { loadFor } from '../core/themeload.js';
import { t as tr } from '../core/i18n.js';
import { CFG, FONT } from '../core/config.js';
import { D } from '../core/data.js';
import { ctx, metric } from '../core/draw.js';
import { WIDGETS, viewOf } from '../widgets/registry.js'; // 循環して読み込むが、使うのは描くときだけなので問題ない
import { mcol, clamp } from '../core/util.js';
import { tokens } from '../widgets/agent.js';
import { nameText, handoff } from './common5.js';
import OS from './cockpit/orbit_spots.js';
import {
  C,
  pal,
  rgba,
  glowDot,
  label,
  legend,
  centerReadout,
  procs,
  named,
  endpoints,
  kernelRate,
  fieldFooter,
  agents,
  agauge,
  niceMax,
  placer,
  textBox,
  joinBox,
  launchBox,
  progText,
  openSpan,
  liveElapsed,
  fnt,
  SD,
  causeSpot,
  causeDraw,
  off
} from './kit.js';

const hmax = (arr, min) => niceMax(arr.length ? Math.max(...arr.map(p => p.v)) : 0, min);
const st = { sweep: 0 };

/* ---------- 07 レーダー（絵の読み込み前に使う、前の描き方） ---------- */
/* 起動の知らせ（▲ LAUNCH の 2 行）の元の場所。計器の右に置くと窓の右からはみ出すときは、入る所まで左へ寄せる
   （狭い窓・大きな文字。2026-12-07 確かめ役の指摘。知らせは 3.5 秒だけなので、計器の絵に少しかかるほうを選ぶ） */
function launchMeasure() {
  const lb = D.bursts[D.bursts.length - 1];
  return joinBox(
    textBox(`▲ LAUNCH  ${lb ? lb.name : 'MsMpEng.exe'}`, 0, 0, 15, 'left', true),
    textBox(`+${lb ? lb.n : 0} new processes / 2s`, 0, 18, 11)
  );
}
function launchFit(at, w) {
  const b = launchMeasure();
  return [Math.max(10, Math.min(at[0], w - 4 - (b[2] - b[0]))), at[1]];
}
/* 絵の 07 の起動の知らせ：ふだんは MEM の計器の右・レーダーの左上（絵の x 440〜1100、y 約 300〜380 のすき間）。
   狭い窓で絵が小さくなり、知らせがそのすき間に入らないときは、計器盤の下の暗い帯（絵の外）の左へ移す。
   帯にも入らなければ元の場所（2026-12-12 作者「COCKPIT の狭い窓で LAUNCH が計器に重なる」） */
function launchSpot(F, w, h) {
  const b = launchMeasure(),
    home = launchFit(F.P(440, 322), w);
  if (F.s * 660 >= b[2] - b[0] && F.s * 80 >= b[3] - b[1]) return home;
  const y = F.oy + SH * F.s + 6 - b[1];
  return y + b[3] <= h - 24 ? [10, y] : home;
}
function d07plain(w, h, now, dt) {
  pal();
  const S = D.S,
    X = (S && S.x) || {}; // 注意・危険のときの揺れは、ウィンドウそのものを揺らす仕組み（web/core）に任せる。ここでは揺らさない
  const m = Math.min(w, h),
    gr = clamp(m * 0.1, 30, 82),
    side = w >= 520 && h >= 420; // 周りの計器を出すだけの広さがあるか
  const R0 = Math.max(50, m / 2 - 44 - (side ? gr * 0.9 : 0)),
    cx = w / 2,
    cy = h / 2 + 6;
  // 掃引の速さ＝処理の切り替え/s の「ふだんとの比」（19 の粒子と同じ実測）
  const kr = kernelRate();
  st.sweep = (st.sweep + dt * ((Math.PI * 2) / 2.6) * clamp(Math.sqrt(kr), 0.5, 2.2)) % (Math.PI * 2);
  const sweep = st.sweep;
  ctx.save();
  const bz = ctx.createRadialGradient(cx, cy, R0, cx, cy, R0 + 34);
  bz.addColorStop(0, '#2b3636');
  bz.addColorStop(0.5, '#141c1c');
  bz.addColorStop(1, '#0a0f0f');
  ctx.fillStyle = bz;
  ctx.beginPath();
  ctx.arc(cx, cy, R0 + 34, 0, 7);
  ctx.fill();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.283 + 0.39;
    ctx.fillStyle = '#5a6666';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * (R0 + 18), cy + Math.sin(a) * (R0 + 18), 4, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = '#041210';
  ctx.beginPath();
  ctx.arc(cx, cy, R0, 0, 7);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R0, 0, 7);
  ctx.clip();
  for (let q = 0; q < 40; q++) {
    ctx.fillStyle = rgba(C.base, 0.16 * (1 - q / 40));
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R0, sweep - (q + 1) * 0.02, sweep - q * 0.02);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = rgba(C.base, 0.9);
  ctx.lineWidth = 2;
  ctx.shadowColor = rgba(C.base, 1);
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(sweep) * R0, cy + Math.sin(sweep) * R0);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = rgba(C.base, 0.22);
  ctx.lineWidth = 1;
  [0.25, 0.5, 0.75].forEach(f => {
    ctx.beginPath();
    ctx.arc(cx, cy, R0 * f, 0, 7);
    ctx.stroke();
  });
  ctx.beginPath();
  ctx.moveTo(cx - R0, cy);
  ctx.lineTo(cx + R0, cy);
  ctx.moveTo(cx, cy - R0);
  ctx.lineTo(cx, cy + R0);
  ctx.stroke();
  // 輝点＝プロセス。方位＝決まった向き、中心ほど CPU を多く使う。掃引が通った直後ほど明るい
  const P = procs(now),
    pos = new Map();
  for (const p of P) {
    const o = p.o,
      a = o.a,
      rr = R0 * (0.2 + 0.74 * (1 - Math.min(1, o.cpu / 15)) * (0.55 + 0.45 * o.rn)),
      x = cx + Math.cos(a) * rr,
      y = cy + Math.sin(a) * rr;
    pos.set(o.pid, [x, y]);
    const since = (sweep - (((a % 6.283) + 6.283) % 6.283) + 6.283) % 6.283,
      fade = Math.max(0.18, 1 - since / 5) * p.fade;
    glowDot(
      x,
      y,
      Math.max(0.9, (1.3 + Math.sqrt(o.mem) / 13) * Math.max(0.6, R0 / 290)),
      p.dead ? C.crit : p.fresh ? C.warn : C.base,
      Math.min(1, fade + (p.fresh ? 0.4 : 0))
    );
  }
  ctx.restore();
  // 札の置き場所の帳面：方位の数字・真ん中の CPU の数字・凡例・通信先の三角・周りの計器の上には札を出さない。札は文字が実際に占める箱で重なりを調べる
  const fits = placer();
  ctx.save();
  ctx.strokeStyle = rgba(C.base, 0.6);
  for (let d = 0; d < 360; d += 5) {
    const a = (d / 180) * Math.PI - Math.PI / 2,
      l = d % 30 ? 6 : 12;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (R0 - l), cy + Math.sin(a) * (R0 - l));
    ctx.lineTo(cx + Math.cos(a) * R0, cy + Math.sin(a) * R0);
    ctx.stroke();
    if (d % 30 === 0 && R0 > 120) {
      const t = String(d).padStart(3, '0'),
        bx = cx + Math.cos(a) * (R0 - 24),
        by = cy + Math.sin(a) * (R0 - 24) + 4;
      label(t, bx, by, rgba(C.base, 0.7), 10, 'center');
      fits.blockBox(...textBox(t, bx, by, 10, 'center'));
    }
  }
  ctx.restore();
  const cr = Math.max(34, (56 * R0) / 290);
  ctx.fillStyle = 'rgba(2,10,9,.85)';
  ctx.beginPath();
  ctx.arc(cx, cy, cr, 0, 7);
  ctx.fill();
  ctx.strokeStyle = rgba(C.base, 0.7);
  ctx.lineWidth = 2;
  ctx.stroke();
  centerReadout(cx, cy, Math.max(0.55, cr / 64), cr + 4); // 原因の札・起動の知らせは計器の円（半径 cr）ごと避ける
  const legItems = ['◆ 輝点＝プロセス', '中心ほど CPU を使用', '▲ 通信先', '● 橙＝新しい起動・注意'];
  fits.blockBox(cx - cr, cy - cr, cx + cr, cy + cr);
  fits.blockBox(...legend(w, legItems, 16, false));
  fits.blockBox(0, h - 22, w, h); // 下の REMOTE と処理の切り替えの行（kit.js の fieldFooter）には札を置かない
  // 起動の知らせは MEM の計器の右へ（計器に重ねない）。原因の札がその場所を避けられるよう、先に決める
  const launch = side ? launchFit([gr * 1.25 + 4 + gr * 1.2 + 10, 44], w) : undefined;
  const cz = causeSpot(fits, P, pid => pos.get(pid) || null, w, now, { launch }); // 原因の札の場所を先に取る
  // 通信先＝ベゼルの外の三角（IP のまま。名前の逆引きはしない）。三角は計器より先に描き（計器を隠さない）、IP の札は計器の後で、計器に重ならない所にだけ出す
  const E = endpoints();
  E.list.forEach(e => {
    const a = e.h * 6.283,
      rr = R0 + 48;
    e.x = clamp(cx + Math.cos(a) * rr, 8, w - 8);
    e.y = clamp(cy + Math.sin(a) * rr, 30, h - 24);
    ctx.fillStyle = rgba(C.hi, 0.85);
    ctx.beginPath();
    ctx.moveTo(e.x, e.y - 5);
    ctx.lineTo(e.x + 5, e.y + 4);
    ctx.lineTo(e.x - 5, e.y + 4);
    ctx.fill();
    fits.blockBox(e.x - 7, e.y - 7, e.x + 7, e.y + 6);
  }); // 三角も帳面に入れる（ほかの三角の IP の札がくっつかないように）
  // 周りのアナログ計器（実測なので目盛りは実線。70〜90% 橙・90% 以上 赤の帯は意味が固定）。札より先に描いて場所を取る
  const gboxes = [],
    gauge = (x, y, r, ...rest) => {
      agauge(x, y, r, ...rest);
      const b = [x - r * 1.2, y - r * 1.2, x + r * 1.2, y + r * 1.2 + 19];
      gboxes.push(b);
      fits.blockBox(...b);
    };
  if (side) {
    const gx = gr * 1.25 + 4,
      gy = gr * 1.25 + 26,
      gpu = X.gpu;
    gauge(gx, gy, gr, 'MEM %', S ? S.mem_pct : 0, 100, S ? S.mem_pct.toFixed(0) + ' %' : '--', { zone: 1 });
    gauge(w - gx, gy, gr, 'GPU %', gpu ? gpu.pct : 0, 100, gpu ? gpu.pct.toFixed(0) + ' %' : tr('未取得'), { zone: 1 });
    const dm = hmax(D.hist.disk, 50),
      nm = hmax(D.hist.net, 1);
    gauge(gx, h - gr * 1.25 - 46, gr, 'DISK MB/s', D.disp.disk, dm, D.disp.disk.toFixed(D.disp.disk < 10 ? 1 : 0), { color: C.acc });
    gauge(w - gx, h - gr * 1.25 - 46, gr, 'NET MB/s', D.disp.net, nm, D.disp.net.toFixed(2), { color: C.acc });
    const rs = gr * 0.62,
      room = w / 2 - R0 - 34 - rs * 1.25; // 左右の真ん中の小さめの計器は、レーダーと重ならないときだけ
    if (room > 4 && h > gy * 2 + rs * 3) {
      const sx = rs * 1.25 + 4;
      gauge(sx, cy, rs, 'PAGEFILE', S && S.swap ? S.swap.pct : 0, 100, S && S.swap ? S.swap.pct.toFixed(0) + ' %' : '--', { zone: 1 });
      const kc = S && S.kernel ? S.kernel.ctx / 1000 : 0;
      gauge(w - sx, cy, rs, 'KERNEL k/s', kc, niceMax(((D.disp.ctxAvg || 1) * 2) / 1000, 1), kc.toFixed(0) + 'k');
    }
  }
  const lv = (CFG.opt['07'] || {}).names || 'mid',
    nL = { off: 0, few: 3, mid: 6, many: 12 }[lv] ?? 6;
  P.filter(p => !p.dead && named(p))
    .sort((a, b) => b.o.cpu - a.o.cpu)
    .slice(0, nL)
    .forEach(p => {
      const [x, y] = pos.get(p.o.pid),
        nm = p.o.name.slice(0, 16),
        sub = p.o.cpu.toFixed(1) + '%  ' + (p.o.mem / 1024).toFixed(2) + 'GB';
      const box = r => {
        const tx = x + (r ? 12 : -12),
          al = r ? 'left' : 'right';
        return joinBox(textBox(nm, tx, y - 5, 11, al), textBox(sub, tx, y + 9, 10, al), [x - 8, y - 8, x + 8, y + 8]);
      };
      const pref = x < cx + R0 * 0.5;
      let right = pref;
      if (!fits.box(...box(right))) {
        right = !pref;
        if (!fits.box(...box(right))) return;
      } // 重なるときは反対側を試す
      ctx.strokeStyle = rgba(C.hi, 0.6);
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 7, y - 7, 14, 14);
      label(nm, x + (right ? 12 : -12), y - 5, p.fresh ? C.warn : C.hi, 11, right ? 'left' : 'right');
      label(sub, x + (right ? 12 : -12), y + 9, rgba(C.hi, 0.55), 10, right ? 'left' : 'right');
    });
  // IP の札（計器の下に隠れた三角には付けない。起動の知らせが出ている間は、その上に出さない）
  const lbx = launchBox(now, launch);
  if (lbx) fits.blockBox(...lbx);
  E.list.forEach((e, i) => {
    const { x, y } = e;
    if (i >= E.ipN || gboxes.some(b => x > b[0] && x < b[2] && y > b[1] && y < b[3])) return;
    const al = x < 60 ? 'left' : x > w - 60 ? 'right' : 'center',
      tx = al === 'left' ? x - 6 : al === 'right' ? x + 6 : x;
    for (const up of [1, 0]) {
      let ty = up ? y - 10 : y + 18,
        tb = textBox(e.ip, tx, ty, 10, al);
      const d = up ? tb[3] - (y - 7.5) : y + 6.5 - tb[1]; // 三角の上 → 下の順に試す（文字の大きさを変えても自分の三角に掛からないようにずらす）
      if (d > 0) {
        ty += up ? -d : d;
        tb = textBox(e.ip, tx, ty, 10, al);
      }
      if (tb[1] >= 1 && tb[3] <= h - 1 && fits.box(...tb)) {
        label(e.ip, tx, ty, rgba(C.hi, 0.7), 10, al);
        break;
      }
    }
  });
  if (D.level > 0.3) {
    ctx.save();
    const v = ctx.createRadialGradient(cx, cy, R0, cx, cy, Math.max(w, h) * 0.75);
    v.addColorStop(0, rgba(C.base, 0));
    v.addColorStop(1, rgba(C.base, 0.14 * Math.min(1, D.level)));
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  causeDraw(cz);
  legend(w, legItems);
  fieldFooter(w, h, now, cx, cy, R0, E.list.length, '掃引', { launch });
}

/* ---------- 07 操縦席の計器盤（切り分けた絵の上に実データを描く） ---------- */
/* 2026-12-07 作者「テーマコックピットをこの画像に変更。各部品を切り抜き丁寧に描写。金属の光沢感。外の景色はたまに緩やかに右旋回や左旋回等をする」。
   絵は tools/cockpit_cut.py が design/cockpit/src.webp から 3 枚に切り分ける：
   panel.webp（計器盤。窓は透明。針・読み・レーダーの点などデータで動く所は消してある）・sky.webp（窓の外の景色）・metal.webp（金属の光りやすさ）。
   場所はすべて見本の絵の座標（SW×SH）。tools/cockpit_cut.py の SIZE・RADAR・FACE・GAUGES・SKY_BOX・SKY_PAD と同じ値（tests/test_cut_consts.py で確かめる）。
   外の景色の旋回と金属・ガラスの光は飾り（データではない）。針・弧・読みの数字・レーダーの点・LAUNCH の名前と灯りは実測 */
const SW = 1536,
  SH = 1024,
  RADAR = [770, 593, 268], // 中心と、金属の輪の内側の半径
  FACE = 211, // 輝点を置く文字盤の半径（この外は方位の数字と目盛りの帯）
  GAUGES = {
    MEM: [315.5, 345.5, 84, [266, 395, 369, 430]], // 中心（針の軸）・目盛りの外側の半径・読みの箱（金属の縁を含む）
    GPU: [1219, 345, 84, [1168, 396, 1271, 430]],
    PAGE: [314, 587, 84, [265, 641, 368, 674]],
    KERN: [1220, 589, 86, [1168, 640, 1271, 675]],
    DISK: [315, 825, 87, [256, 880, 370, 914]],
    NET: [1216.5, 827.5, 86, [1159, 881, 1284, 915]]
  },
  FACER = 103, // 計器の文字盤（ガラス）の半径
  GA0 = (135 / 180) * Math.PI, // 計器の目盛りの始まり（左下）と終わり（右下）。270 度
  GA1 = (405 / 180) * Math.PI,
  SKY_BOX = [145, 0, 1400, 114], // 景色の絵の元の四角（絵の座標）
  SKY_PAD = [180, 210], // 景色の絵の上と下に足した高さ
  LAUNCH_NAME = [812, 255, 926, 288], // LAUNCH の札の名前の所
  LAMP = [621, 274, 17], // 起動の灯り（中心とガラスの半径）
  PLATE = [598, 250, 945, 296], // LAUNCH の灯りと札（通信先の三角を重ねない）
  PIVOT = [768, 470], // 景色を傾ける中心（目の高さ）
  SERIF = `Georgia, 'Times New Roman', 'Yu Mincho', serif`;
const IMG = {};
if (typeof Image !== 'undefined')
  for (const k of ['panel', 'sky', 'metal']) {
    const im = new Image();
    im.onload = () => (IMG[k] = im);
    loadFor('cockpit', im, new URL(`./cockpit/${k}.webp`, import.meta.url).href);
  }
/* 絵を窓に収める（切らずに全部見せる。余りは盤の外の暗い色） */
function fit(w, h) {
  const s = Math.min(w / SW, h / SH),
    ox = (w - SW * s) / 2,
    oy = (h - SH * s) / 2;
  return { s, ox, oy, P: (x, y) => [ox + x * s, oy + y * s] };
}
const rnd = (a, b) => a + Math.random() * (b - a);
/* 飛び方（飾り）：ふだんはまっすぐ飛び、ときどき緩やかに右か左へ旋回する（傾けて 3〜6 度、10〜25 秒）。
   傾き＝景色を回す角度、横へ流れる速さ＝傾きに比例。小さな揺れ（気流）を少しだけ足す */
const fl = { bank: 0, goal: 0, pan: 0, mode: 'cruise', t: 0, next: rnd(9, 16), dir: 1, amp: 0, hold: 0 };
function fly(dt) {
  dt = Math.min(dt, 0.1);
  fl.t += dt;
  if (fl.mode === 'cruise' && fl.t > fl.next) {
    fl.mode = 'turn';
    fl.t = 0;
    fl.dir = Math.random() < 0.5 ? -1 : 1;
    fl.amp = (rnd(3, 6) * Math.PI) / 180;
    fl.hold = rnd(10, 25);
  }
  if (fl.mode === 'turn') {
    fl.goal = fl.t < fl.hold ? fl.dir * fl.amp : 0;
    if (fl.t > fl.hold + 6) {
      fl.mode = 'cruise';
      fl.t = 0;
      fl.next = rnd(25, 70);
    }
  } else fl.goal = 0;
  fl.bank += (fl.goal - fl.bank) * (1 - Math.exp(-dt / 2.2)); // 緩やかに傾け、緩やかに戻す
  fl.pan += fl.bank * 260 * dt; // 右へ傾く＝右へ曲がる＝景色は左へ流れる（絵の座標で 1 秒あたり）
}
/* 光の向き（物から光のほうへの角度）。左上の太陽が、傾き・向きにつれて動く */
const light = now => -2.3 - fl.bank * 3 + 0.35 * Math.sin(fl.pan / 600) + 0.06 * Math.sin(now * 0.13);

/* 窓の外の景色。傾きの分だけ回し、曲がった分だけ横へ流す（左右はつながっているので、流し続けても切れない） */
function drawSky(F, now) {
  const im = IMG.sky;
  if (!im) return;
  const P = im.width, // 鏡に写して 2 枚つないだ幅（＝一周）
    wob = 0.0025 * Math.sin(now * 0.7) + 0.0015 * Math.sin(now * 1.9), // 気流の小さな揺れ
    bob = 1.2 * Math.sin(now * 0.45) + Math.abs(fl.bank) * 10; // 旋回中は少し機首が下がって見える
  ctx.save();
  ctx.beginPath();
  ctx.rect(F.ox, 0, SW * F.s, F.oy + 240 * F.s); // 窓は上の方だけ（下は計器盤が隠す）。絵の上の余りも空にする
  ctx.clip();
  ctx.translate(F.ox, F.oy);
  ctx.scale(F.s, F.s);
  ctx.translate(PIVOT[0], PIVOT[1]);
  ctx.rotate(-fl.bank + wob);
  ctx.translate(-PIVOT[0], -PIVOT[1]);
  const x0 = SKY_BOX[0] - ((((fl.pan + SKY_BOX[0]) % P) + P) % P),
    y0 = SKY_BOX[1] - SKY_PAD[0] - bob;
  for (let x = x0 - P; x < SW + P; x += P) ctx.drawImage(im, x, y0, P + 2, im.height); // 2px 重ねる（回したときに継ぎ目の細い線が出ない）
  // 景色の絵より上の空（窓が絵より縦長のときの上の余り）：絵の上の端の色から、上ほど濃い青へ。景色と一緒に回る（飾り）
  const up = F.oy / F.s + 260; // 回しても隅が切れない高さ
  if (F.oy > 0.5) {
    const g = ctx.createLinearGradient(0, y0 + 1, 0, y0 - 520);
    g.addColorStop(0, 'rgb(158,187,223)');
    g.addColorStop(0.3, 'rgb(128,163,209)');
    g.addColorStop(0.65, 'rgb(92,132,188)');
    g.addColorStop(1, 'rgb(62,100,160)');
    ctx.fillStyle = g;
    ctx.fillRect(-SW, y0 - up, SW * 3, up + 1.5);
  }
  ctx.restore();
}

/* 計器盤の絵より上：窓枠の柱を、絵の上の端の形のまま上へ伸ばす（空の上で柱が途切れないように） */
function drawPillarsUp(F) {
  if (F.oy < 0.5) return;
  const rows = 2;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(IMG.panel, 0, 1, SW, rows, F.ox, 0, SW * F.s, F.oy + 0.5);
  ctx.restore();
}

/* 金属の光沢：光の帯を metal.webp（光りやすさ）で切り抜いて、明るく重ねる。帯は光の向きにつれて枠や鋲の上を移る */
let sheenC = null;
function drawSheen(F, now) {
  if (!IMG.metal) return;
  const W = Math.max(1, Math.round(SW * F.s)),
    H = Math.max(1, Math.round(SH * F.s));
  if (!sheenC || sheenC.width !== W || sheenC.height !== H) sheenC = off(W, H);
  const o = sheenC.getContext('2d'),
    a = light(now),
    dx = Math.cos(a),
    dy = Math.sin(a),
    L = (Math.abs(dx) * W + Math.abs(dy) * H) / 2,
    c = 0.5 + 0.38 * Math.sin((a + 2.3) * 1.6 + now * 0.05),
    g = o.createLinearGradient(W / 2 - dx * L, H / 2 - dy * L, W / 2 + dx * L, H / 2 + dy * L);
  g.addColorStop(0, 'rgba(255,248,232,0.10)');
  g.addColorStop(clamp(c - 0.16, 0.01, 0.97), 'rgba(255,248,232,0.06)');
  g.addColorStop(clamp(c, 0.02, 0.98), 'rgba(255,250,240,0.85)');
  g.addColorStop(clamp(c + 0.16, 0.03, 0.99), 'rgba(255,248,232,0.06)');
  g.addColorStop(1, 'rgba(255,248,232,0.04)');
  o.save();
  o.globalCompositeOperation = 'copy';
  o.fillStyle = g;
  o.fillRect(0, 0, W, H);
  o.globalCompositeOperation = 'destination-in';
  o.drawImage(IMG.metal, 0, 0, W, H);
  o.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.42;
  ctx.drawImage(sheenC, F.ox, F.oy, SW * F.s, SH * F.s);
  ctx.restore();
}

/* ガラスの照り返し（丸いガラス 1 枚）：光の側の縁に細い光、内側に薄い三日月 */
function glass(x, y, r, now, k = 1) {
  const a = light(now),
    hx = x + Math.cos(a) * r * 0.55,
    hy = y + Math.sin(a) * r * 0.55;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.clip();
  const g = ctx.createRadialGradient(hx, hy, r * 0.05, hx, hy, r * 0.95);
  g.addColorStop(0, `rgba(255,255,255,${0.1 * k})`);
  g.addColorStop(0.5, `rgba(255,255,255,${0.035 * k})`);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.strokeStyle = `rgba(255,252,240,${0.32 * k})`;
  ctx.lineWidth = Math.max(1, r * 0.018);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.97, a - 0.55, a + 0.55);
  ctx.stroke();
  ctx.restore();
}

/* 針の動き：ばねのように少し行き過ぎてから止まる（本物の計器の針の重さ） */
const needles = {};
function spring(key, goal, dt) {
  const n = needles[key] || (needles[key] = { x: goal, v: 0 });
  dt = Math.min(dt, 0.05);
  n.v += ((goal - n.x) * 38 - n.v * 9) * dt;
  n.x += n.v * dt;
  return clamp(n.x, -0.01, 1.01);
}
/* 数字の筒（読みの箱）：桁ごとの筒が回って数字が変わる。値はなめらかに追いかける */
const drums = {};
function drum(F, key, val, dec, unit, col) {
  const [, , , box] = GAUGES[key];
  drumBox(F.P(box[0] + 5, box[1] + 5), F.P(box[2] - 5, box[3] - 5), key, val, dec, unit, col);
}
/* 筒の色。DARK＝07 の黒い筒、CREAM＝11 のクリーム色の筒（見本の 11 の数字の筒） */
const DARK = { bg: '#0c0b0a', cyl: ['#050505', '#26231f', '#34302a'], unit: '#e9dfc4', shade: [0.55, 0.6] },
  CREAM = { bg: '#2a251c', cyl: ['#6b604b', '#d9ccaa', '#f4ead0'], unit: '#1b1711', shade: [0.32, 0.38], cell: true, bold: true }; // cell＝単位も筒 1 つ（見本の「15.1k」）
/* 筒 1 つの地（上下が暗い丸み） */
function cylFill(sty, x, y0, w, h) {
  const g = ctx.createLinearGradient(0, y0, 0, y0 + h);
  g.addColorStop(0, sty.cyl[0]);
  g.addColorStop(0.28, sty.cyl[1]);
  g.addColorStop(0.5, sty.cyl[2]);
  g.addColorStop(0.72, sty.cyl[1]);
  g.addColorStop(1, sty.cyl[0]);
  ctx.fillStyle = g;
  ctx.fillRect(x, y0, w, h);
}
/* 数字の筒を [x0,y0]〜[x1,y1] の箱に描く。val＝null なら数字を出さない（筒だけ）。
   CREAM（11）は見本の「15.1k」どおり、小数点に細い筒を 1 つ足し、その真ん中に点を打つ（明るい地の暗い点。数字に重ならない）。
   筒のすき間は小さい箱ほど細く（既定の窓では筒の高さが 11px ほどで、1.6px のすき間では点の筒が埋まる） */
function drumBox([x0, y0], [x1, y1], key, val, dec, unit, col, sty = DARK) {
  const h = y1 - y0,
    n = 3; // 筒の数（見本どおり 3 つ）
  if (h < 4) return;
  const blank = val == null;
  if (blank) val = 0;
  const d = drums[key] || (drums[key] = { v: val, dec });
  if (d.dec !== dec || !isFinite(d.v)) {
    d.v = val;
    d.dec = dec;
  }
  // 表示の桁で丸めた値を追いかけ、近づいたらぴたりと止める（筒が半端な所で止まって読みにくくならないように）
  const goal = Math.round(val * 10 ** dec);
  let iv = d.v * 10 ** dec;
  iv += (goal - iv) * 0.2;
  if (Math.abs(goal - iv) < 0.03) iv = goal;
  d.v = iv / 10 ** dec;
  iv = Math.max(0, Math.min(10 ** n - 1, iv));
  ctx.save();
  const ufs = h * 0.5;
  ctx.font = `${ufs.toFixed(1)}px ${SERIF}`;
  const dotted = !!(sty.cell && dec > 0 && dec < n), // 小数点の筒があるか（11 だけ）
    DW = 0.5, // 小数点の筒の幅（数字の筒に対して。見本は約半分）
    gap = sty.cell ? clamp(h * 0.05, 0.6, 1.6) : 1.6,
    cu = sty.cell ? (x1 - x0) / (n + (unit ? 1 : 0) + (dotted ? DW : 0)) : 0,
    uw = sty.cell ? (unit ? cu : 0) : unit ? ctx.measureText(unit).width + h * 0.5 : 0,
    cw = sty.cell ? cu : (x1 - x0 - uw) / n;
  ctx.fillStyle = sty.bg;
  ctx.fillRect(x0, y0, x1 - x0, h);
  const fs = h * 0.78;
  for (let i = 0; i < n; i++) {
    const k = n - 1 - i, // 下から何桁目か
      cx0 = x0 + i * cw + (dotted && k < dec ? cw * DW : 0) + gap / 2,
      q = iv / 10 ** k,
      dg = Math.floor(q) % 10;
    // 繰り上がりのときだけ上の桁が回る（下の桁が 9 から 0 へ回っている間）
    let fr = k === 0 ? q - Math.floor(q) : 0;
    if (k > 0) {
      const low = iv % 10 ** k,
        top = 10 ** k - 1;
      if (low > top) fr = low - top;
    }
    const lead = blank || (k > dec && Math.floor(q) === 0 && fr === 0); // 頭の 0 は出さない（小数点の前の 1 桁は出す）
    cylFill(sty, cx0, y0, cw - gap, h);
    if (!lead) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx0, y0, cw - gap, h);
      ctx.clip();
      ctx.font = `${sty.bold ? 'bold ' : ''}${fs.toFixed(1)}px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = col;
      const mx = cx0 + (cw - gap) / 2,
        my = (y0 + y1) / 2 + h * 0.04;
      ctx.fillText(String(dg), mx, my - fr * h);
      if (fr > 0) ctx.fillText(String((dg + 1) % 10), mx, my + (1 - fr) * h);
      ctx.restore();
    }
    if (dec && k === dec && !blank && !sty.cell) {
      // 小数点（この筒の右下）
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx0 + cw - 0.8, y0 + h * 0.8, Math.max(0.8, h * 0.06), 0, 7);
      ctx.fill();
    }
  }
  if (dotted) {
    // 小数点の筒（見本どおり細い筒の真ん中、字の下寄りに点。見本の点は筒の高さの 0.7 の所、半径は約 0.07）
    const px = x0 + (n - dec) * cw;
    cylFill(sty, px + gap / 2, y0, cw * DW - gap, h);
    if (!blank) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(px + (cw * DW) / 2, y0 + h * 0.7, Math.max(1.1, h * 0.075), 0, 7);
      ctx.fill();
    }
  }
  if (unit && sty.cell) {
    // 単位の筒（数字の筒と同じ色の筒に、単位の文字）
    const ux = x1 - uw + gap / 2;
    cylFill(sty, ux, y0, uw - gap, h);
    ctx.font = `${sty.bold ? 'bold ' : ''}${(h * 0.66).toFixed(1)}px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = col;
    // 筒の幅に収まらない字（M）は横だけ縮める（既定の窓では M が筒からはみ出して k と見分けにくかった）
    const tw = ctx.measureText(unit).width,
      sx = Math.min(1, ((uw - gap) * 0.9) / Math.max(1, tw));
    ctx.save();
    ctx.translate(ux + (uw - gap) / 2, (y0 + y1) / 2 + h * 0.04);
    ctx.scale(sx, 1);
    ctx.fillText(unit, 0, 0);
    if (h < 20) {
      // 小さい筒では細い字がかすれる（k と M の見分けは値の 1000 倍の違い）ので、同じ色で縁を足して太らせる
      ctx.strokeStyle = col;
      ctx.lineWidth = 0.5 / sx;
      ctx.strokeText(unit, 0, 0);
    }
    ctx.restore();
  }
  // 筒の丸みの影（上下を暗く）
  const sh = ctx.createLinearGradient(0, y0, 0, y1);
  sh.addColorStop(0, `rgba(0,0,0,${sty.shade[0]})`);
  sh.addColorStop(0.22, 'rgba(0,0,0,0)');
  sh.addColorStop(0.78, 'rgba(0,0,0,0)');
  sh.addColorStop(1, `rgba(0,0,0,${sty.shade[1]})`);
  ctx.fillStyle = sh;
  ctx.fillRect(x0, y0, sty.cell ? x1 - x0 : x1 - x0 - uw, h);
  if (unit && !sty.cell) {
    ctx.font = `${ufs.toFixed(1)}px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = sty.unit;
    ctx.fillText(unit, x1 - uw / 2, (y0 + y1) / 2 + h * 0.04);
  }
  ctx.restore();
}
/* 計器 1 つ：値の弧（目盛りの外の帯に塗った色）・注意と危険の帯・針（影つき）・軸・ガラス・数字の筒。目盛りと文字盤は絵。
   f＝0〜1 の振れ。mul＝目盛りの倍率（×10 など。目盛りの数字は絵のままなので、範囲が変わると倍率を出す） */
function pgauge(F, key, f, opt, now, dt) {
  const [gx, gy, gr] = GAUGES[key],
    [x, y] = F.P(gx, gy),
    s = F.s,
    r = gr * s,
    ff = clamp(f || 0, 0, 1),
    col = opt.zone && ff >= 0.9 ? C.crit : opt.zone && ff >= 0.7 ? C.warn : opt.color,
    ar = ((gr + FACER) / 2 + 1) * s, // 値の弧は目盛りの外の帯
    aw = 7 * s,
    at = t => GA0 + (GA1 - GA0) * t;
  ctx.save();
  ctx.lineCap = 'butt';
  if (opt.zone)
    [
      [0.7, 0.9, C.warn],
      [0.9, 1, C.crit]
    ].forEach(([a, b, c]) => {
      ctx.strokeStyle = rgba(c, 0.5); // 帯の意味は「ここから注意・危険」（値が届くと弧がその色になる）
      ctx.lineWidth = 2.2 * s;
      ctx.beginPath();
      ctx.arc(x, y, ar + aw * 0.5 + 1.5 * s, at(a), at(b));
      ctx.stroke();
    });
  if (ff > 0.002) {
    // 塗料の弧（少し透けた色に、内側へ向かう陰）
    ctx.strokeStyle = rgba(col, 0.78);
    ctx.lineWidth = aw;
    ctx.beginPath();
    ctx.arc(x, y, ar, GA0, at(ff));
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.28)';
    ctx.lineWidth = aw * 0.35;
    ctx.beginPath();
    ctx.arc(x, y, ar - aw * 0.32, GA0, at(ff));
    ctx.stroke();
  }
  if (opt.mul) {
    ctx.font = `italic ${(13 * s).toFixed(1)}px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e9dfc4';
    ctx.fillText(opt.mul, x, y + r * 0.2);
  }
  // 針：ばねで動かす。影は光と反対側へ落とす
  needleHub(x, y, r, at(spring(key, ff, dt)), 14.5 * s, opt.fail, now, s);
  ctx.restore();
  glass(x, y, FACER * s, now);
  drum(F, key, opt.val, opt.dec, opt.unit, opt.zone && ff >= 0.7 ? col : '#efe4c8');
  return [x - FACER * s * 1.2, y - FACER * s * 1.2, x + FACER * s * 1.2, y + FACER * s * 1.2 + 26 * s]; // 計器と、その下の名前の札
}
/* 針（影つき）と軸の金属の丸。r＝針の長さの元（先は r×0.97）、a＝角度、hr＝軸の半径 */
function needleHub(x, y, r, a, hr, fail, now, s) {
  const L = r * 0.97,
    bw = Math.max(1.4, r * 0.05),
    tail = r * 0.22,
    ca = Math.cos(a),
    sa = Math.sin(a),
    nx = -sa,
    ny = ca,
    la = light(now),
    sx = -Math.cos(la) * r * 0.05,
    sy = -Math.sin(la) * r * 0.05;
  const needle = (dx, dy, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x + ca * L + dx, y + sa * L + dy);
    ctx.lineTo(x + nx * bw * 0.35 + ca * L * 0.9 + dx, y + ny * bw * 0.35 + sa * L * 0.9 + dy);
    ctx.lineTo(x + nx * bw + dx, y + ny * bw + dy);
    ctx.lineTo(x + nx * bw * 1.5 - ca * tail + dx, y + ny * bw * 1.5 - sa * tail + dy);
    ctx.lineTo(x - nx * bw * 1.5 - ca * tail + dx, y - ny * bw * 1.5 - sa * tail + dy);
    ctx.lineTo(x - nx * bw + dx, y - ny * bw + dy);
    ctx.lineTo(x - nx * bw * 0.35 + ca * L * 0.9 + dx, y - ny * bw * 0.35 + sa * L * 0.9 + dy);
    ctx.closePath();
    ctx.fill();
  };
  ctx.save();
  ctx.filter = `blur(${Math.max(0.5, 1.6 * s).toFixed(1)}px)`;
  needle(sx, sy, 'rgba(0,0,0,.55)');
  ctx.restore();
  const ng = ctx.createLinearGradient(x + nx * bw, y + ny * bw, x - nx * bw, y - ny * bw);
  ng.addColorStop(0, fail ? C.crit : '#fffaf0');
  ng.addColorStop(1, fail ? C.crit : '#c9c1ad');
  needle(0, 0, ng);
  // 軸（金属の丸。光の側が明るい）
  const hx = x + Math.cos(la) * hr * 0.4,
    hy = y + Math.sin(la) * hr * 0.4;
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.beginPath();
  ctx.arc(x + sx * 1.2, y + sy * 1.2, hr * 1.05, 0, 7);
  ctx.fill();
  const hg = ctx.createRadialGradient(hx, hy, hr * 0.05, x, y, hr);
  hg.addColorStop(0, '#fbfbf7');
  hg.addColorStop(0.35, '#a9aaa5');
  hg.addColorStop(0.8, '#4a4c49');
  hg.addColorStop(1, '#2a2b29');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(x, y, hr, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#1a1a18';
  ctx.beginPath();
  ctx.arc(x, y, hr * 0.14, 0, 7);
  ctx.fill();
}
/* 目盛りの範囲（絵の数字は 0〜100 か 0〜0.20 のまま）。値の最大に合わせて 10 倍ずつ広げ、倍率を出す */
function range(base, hist, cur) {
  const mx = Math.max(cur || 0, ...(hist || []).map(p => p.v));
  let R = base,
    k = 1;
  while (mx > R * 0.98 && k < 1e6) {
    R *= 10;
    k *= 10;
  }
  return [R, k > 1 ? '×' + k : ''];
}
/* 読みの数字の小数の桁（3 つの筒に入るように） */
const decOf = (v, most) => {
  const ip = Math.max(1, Math.floor(Math.log10(Math.max(1, v))) + 1);
  return Math.max(0, Math.min(most, 3 - ip));
};

function d07(w, h, now, dt) {
  if (!IMG.panel) return d07plain(w, h, now, dt);
  pal();
  fly(dt);
  const S = D.S,
    X = (S && S.x) || {},
    F = fit(w, h),
    s = F.s;
  ctx.save();
  ctx.fillStyle = '#060a09';
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  drawSky(F, now);
  drawPillarsUp(F);
  ctx.drawImage(IMG.panel, F.ox, F.oy, SW * s, SH * s);
  // 起動の灯り：新しいプロセスが起動してから 3.5 秒は灯る（橙＝新しい起動。凡例と同じ意味）。ふだんは消えている
  const lb = D.bursts[D.bursts.length - 1],
    lit = lb && now - lb.t >= 0 && now - lb.t < 3.5 ? Math.min(1, (now - lb.t) * 5) * Math.min(1, (lb.t + 3.5 - now) * 1.5) : 0,
    [lx, ly] = F.P(LAMP[0], LAMP[1]),
    lr = LAMP[2] * s;
  ctx.save();
  ctx.globalAlpha = 0.82 * (1 - lit);
  ctx.fillStyle = '#1c130c';
  ctx.globalCompositeOperation = 'multiply';
  ctx.beginPath();
  ctx.arc(lx, ly, lr, 0, 7);
  ctx.fill();
  ctx.restore();
  if (lit > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr * 3.2);
    lg.addColorStop(0, rgba(C.warn, 0.55 * lit));
    lg.addColorStop(0.35, rgba(C.warn, 0.16 * lit));
    lg.addColorStop(1, rgba(C.warn, 0));
    ctx.fillStyle = lg;
    ctx.fillRect(lx - lr * 3.2, ly - lr * 3.2, lr * 6.4, lr * 6.4);
    ctx.restore();
  }
  // LAUNCH の札の名前：最後に起動したプロセス（起動してから 3.5 秒は橙、そのあとは札の文字の色で残す）
  {
    const [nx0, ny0] = F.P(LAUNCH_NAME[0], LAUNCH_NAME[1]),
      [nx1, ny1] = F.P(LAUNCH_NAME[2], LAUNCH_NAME[3]);
    let nm = lb ? lb.name : '—',
      fs = (ny1 - ny0) * 0.62;
    ctx.save();
    ctx.font = `italic ${fs.toFixed(1)}px ${SERIF}`;
    while (nm.length > 4 && ctx.measureText(nm).width > nx1 - nx0 - 4 * s) nm = nm.slice(0, -2) + '…';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,.6)';
    ctx.fillText(nm, nx0 + 2 * s + 1, (ny0 + ny1) / 2 + 1);
    ctx.fillStyle = lit > 0 ? rgba(C.warn, 0.5 + 0.5 * lit) : '#e6dcc2';
    ctx.fillText(nm, nx0 + 2 * s, (ny0 + ny1) / 2);
    ctx.restore();
  }
  const [cx, cy] = F.P(RADAR[0], RADAR[1]),
    Rr = RADAR[2] * s, // 金属の輪の内側
    R0 = FACE * s; // 輝点の文字盤
  // 掃引の速さ＝処理の切り替え/s の「ふだんとの比」（19 の粒子と同じ実測）
  const kr = kernelRate();
  st.sweep = (st.sweep + dt * ((Math.PI * 2) / 2.6) * clamp(Math.sqrt(kr), 0.5, 2.2)) % (Math.PI * 2);
  const sweep = st.sweep;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, Rr - 1, 0, 7);
  ctx.clip();
  // 文字盤の細い輪と十字（見本の位置）
  ctx.strokeStyle = 'rgba(214,204,170,.2)';
  ctx.lineWidth = Math.max(0.6, 1.1 * s);
  [110, 165].forEach(q => {
    ctx.beginPath();
    ctx.arc(cx, cy, q * s, 0, 7);
    ctx.stroke();
  });
  ctx.beginPath();
  ctx.moveTo(cx - R0, cy);
  ctx.lineTo(cx + R0, cy);
  ctx.moveTo(cx, cy - R0);
  ctx.lineTo(cx, cy + R0);
  ctx.stroke();
  // 掃引（光の尾は、回ってきた向きの後ろ側に）
  for (let q = 0; q < 40; q++) {
    ctx.fillStyle = rgba(C.base, 0.11 * (1 - q / 40));
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R0, sweep - (q + 1) * 0.02, sweep - q * 0.02);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = rgba(C.base, 0.8);
  ctx.lineWidth = Math.max(1, 2 * s);
  ctx.shadowColor = rgba(C.base, 1);
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(sweep) * R0, cy + Math.sin(sweep) * R0);
  ctx.stroke();
  ctx.shadowBlur = 0;
  // 輝点＝プロセス。方位＝決まった向き、中心ほど CPU を多く使う。掃引が通った直後ほど明るい
  const P = procs(now),
    pos = new Map();
  for (const p of P) {
    const o = p.o,
      a = o.a,
      rr = R0 * (0.3 + 0.66 * (1 - Math.min(1, o.cpu / 15)) * (0.55 + 0.45 * o.rn)),
      x = cx + Math.cos(a) * rr,
      y = cy + Math.sin(a) * rr;
    pos.set(o.pid, [x, y]);
    const since = (sweep - (((a % 6.283) + 6.283) % 6.283) + 6.283) % 6.283,
      fade = Math.max(0.18, 1 - since / 5) * p.fade;
    glowDot(
      x,
      y,
      Math.max(0.9, (1.3 + Math.sqrt(o.mem) / 13) * Math.max(0.6, R0 / 290)),
      p.dead ? C.crit : p.fresh ? C.warn : '#f4ecd0',
      Math.min(1, fade + (p.fresh ? 0.4 : 0))
    );
  }
  ctx.restore();
  // 札の置き場所の帳面：方位の数字・真ん中の CPU・上の札・計器・下の行には札を出さない
  const fits = placer();
  for (let k = 0; k < 12; k++) {
    const a = (k * 30 - 90) * (Math.PI / 180),
      [nx, ny] = F.P(RADAR[0] + Math.cos(a) * 229, RADAR[1] + Math.sin(a) * 229);
    fits.blockBox(nx - 24 * s, ny - 13 * s, nx + 24 * s, ny + 13 * s);
  }
  const cr = 58 * s;
  ctx.save();
  ctx.fillStyle = 'rgba(10,16,12,.55)';
  ctx.beginPath();
  ctx.arc(cx, cy, cr, 0, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(236,226,196,.8)';
  ctx.lineWidth = Math.max(1, 1.8 * s);
  ctx.stroke();
  ctx.restore();
  centerReadout(cx, cy, Math.max(0.5, cr / 54), cr + 4, '全体CPU'); // 原因の札・起動の知らせは円ごと避ける
  fits.blockBox(cx - cr, cy - cr, cx + cr, cy + cr);
  glass(cx, cy, Rr, now, 0.8);
  fits.blockBox(F.ox, F.oy, F.ox + SW * s, F.P(0, 300)[1] > F.oy ? F.P(0, 240)[1] : F.oy); // 窓・革の縁
  fits.blockBox(...F.P(468, 190), ...F.P(1052, 296)); // 題の札と LAUNCH の札
  fits.blockBox(0, h - 22, w, h); // 下の REMOTE と処理の切り替えの行（kit.js の fieldFooter）には札を置かない
  // 周りの計器（実測。70〜90% 橙・90% 以上 赤の帯は意味が固定）。札より先に場所を取る
  const gboxes = [],
    gauge = (key, f, opt) => {
      const b = pgauge(F, key, f, opt, now, dt);
      gboxes.push(b);
      fits.blockBox(...b);
    },
    gpu = X.gpu,
    kc = S && S.kernel ? S.kernel.ctx / 1000 : 0,
    [kR, kM] = range(
      100,
      (D.hist.ctx || []).map(p => ({ v: p.v / 1000 })),
      kc
    ),
    [dR, dM] = range(100, D.hist.disk, D.disp.disk),
    [nR, nM] = range(0.2, D.hist.net, D.disp.net),
    paint = '#c8a35c', // 値の弧の塗料の色（見本の金色）
    blue = '#5d9fc0'; // DISK・NET（見本の青）
  gauge('MEM', S ? S.mem_pct / 100 : 0, { zone: 1, color: paint, val: S ? S.mem_pct : 0, dec: 0, unit: '%' });
  gauge('GPU', gpu ? gpu.pct / 100 : 0, { zone: 1, color: paint, val: gpu ? gpu.pct : 0, dec: 0, unit: gpu ? '%' : tr('未取得') });
  gauge('PAGE', S && S.swap ? S.swap.pct / 100 : 0, { zone: 1, color: paint, val: S && S.swap ? S.swap.pct : 0, dec: 0, unit: '%' });
  gauge('KERN', kc / kR, { color: paint, val: kc, dec: decOf(kc, 0), unit: 'k/s', mul: kM });
  gauge('DISK', D.disp.disk / dR, { color: blue, val: D.disp.disk, dec: decOf(D.disp.disk, 1), unit: 'MB/s', mul: dM });
  gauge('NET', D.disp.net / nR, { color: blue, val: D.disp.net, dec: decOf(D.disp.net, 2), unit: 'MB/s', mul: nM });
  drawSheen(F, now);
  const launch = launchSpot(F, w, h); // 起動の知らせは MEM の計器の右、レーダーの左上へ（狭い窓では盤の下。原因の札が避けられるよう先に決める）
  const cz = causeSpot(fits, P, pid => pos.get(pid) || null, w, now, { launch }); // 原因の札の場所を先に取る
  // 通信先＝輪の外の白い三角（IP のまま。名前の逆引きはしない）。計器と札の上には描かない
  const E = endpoints(),
    [px0, py0] = F.P(PLATE[0] - 10, PLATE[1] - 10),
    [px1, py1] = F.P(PLATE[2] + 10, PLATE[3] + 10),
    inG = (x, y) => gboxes.some(b => x > b[0] && x < b[2] && y > b[1] && y < b[3]) || (x > px0 && x < px1 && y > py0 && y < py1);
  ctx.save();
  ctx.strokeStyle = 'rgba(244,236,214,.9)';
  ctx.lineWidth = Math.max(1, 1.6 * s);
  E.list.forEach(e => {
    const a = e.h * 6.283,
      rr = 322 * s,
      t = Math.max(3.5, 8 * s);
    e.x = clamp(cx + Math.cos(a) * rr, 8, w - 8);
    e.y = clamp(cy + Math.sin(a) * rr, 30, h - 24);
    e.hid = inG(e.x, e.y);
    if (e.hid) return;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y - t);
    ctx.lineTo(e.x + t * 0.9, e.y + t * 0.65);
    ctx.lineTo(e.x - t * 0.9, e.y + t * 0.65);
    ctx.closePath();
    ctx.stroke();
    fits.blockBox(e.x - t - 2, e.y - t - 2, e.x + t + 2, e.y + t);
  });
  ctx.restore();
  // 名前の札（見本どおり、暗い板に細い縁）
  const lv = (CFG.opt['07'] || {}).names || 'mid',
    nL = { off: 0, few: 3, mid: 6, many: 12 }[lv] ?? 6;
  P.filter(p => !p.dead && named(p))
    .sort((a, b) => b.o.cpu - a.o.cpu)
    .slice(0, nL)
    .forEach(p => {
      const [x, y] = pos.get(p.o.pid),
        nm2 = p.o.name.slice(0, 16),
        sub = p.o.cpu.toFixed(1) + '%  ' + (p.o.mem / 1024).toFixed(2) + 'GB';
      const box = r => {
        const tx = x + (r ? 14 : -14),
          al = r ? 'left' : 'right';
        return joinBox(textBox(nm2, tx, y - 5, 11, al), textBox(sub, tx, y + 9, 10, al), [x - 8, y - 8, x + 8, y + 8]);
      };
      const pref = x < cx + R0 * 0.5;
      let right = pref;
      if (!fits.box(...box(right))) {
        right = !pref;
        if (!fits.box(...box(right))) return;
      } // 重なるときは反対側を試す
      const tx = x + (right ? 14 : -14),
        al = right ? 'left' : 'right',
        b = joinBox(textBox(nm2, tx, y - 5, 11, al), textBox(sub, tx, y + 9, 10, al));
      ctx.save();
      ctx.fillStyle = 'rgba(8,14,11,.85)';
      ctx.strokeStyle = 'rgba(236,226,196,.55)';
      ctx.lineWidth = 1;
      ctx.fillRect(b[0] - 5, b[1] - 3, b[2] - b[0] + 10, b[3] - b[1] + 6);
      ctx.strokeRect(b[0] - 4.5, b[1] - 2.5, b[2] - b[0] + 9, b[3] - b[1] + 5);
      ctx.strokeStyle = 'rgba(236,226,196,.7)';
      ctx.strokeRect(x - 4, y - 4, 8, 8);
      ctx.restore();
      label(nm2, tx, y - 5, p.fresh ? C.warn : '#f1e8cf', 11, al);
      label(sub, tx, y + 9, 'rgba(241,232,207,.65)', 10, al);
    });
  // IP の札（計器の場所の三角には付けない。起動の知らせが出ている間は、その上に出さない）
  const lbx = launchBox(now, launch);
  if (lbx) fits.blockBox(...lbx);
  E.list.forEach((e, i) => {
    const { x, y } = e;
    if (i >= E.ipN || e.hid) return;
    const al = x < 60 ? 'left' : x > w - 60 ? 'right' : 'center',
      tx = al === 'left' ? x - 6 : al === 'right' ? x + 6 : x;
    for (const up of [1, 0]) {
      let ty = up ? y - 10 : y + 18,
        tb = textBox(e.ip, tx, ty, 10, al);
      const d = up ? tb[3] - (y - 7.5) : y + 6.5 - tb[1];
      if (d > 0) {
        ty += up ? -d : d;
        tb = textBox(e.ip, tx, ty, 10, al);
      }
      if (tb[1] >= 1 && tb[3] <= h - 1 && fits.box(...tb)) {
        label(e.ip, tx, ty, 'rgba(244,236,214,.75)', 10, al);
        break;
      }
    }
  });
  // 凡例：レーダーの下の何も無い所に、盤に刻んだ文字のように（絵が小さくて文字が入らないときは出さない）
  if (s > 0.42) {
    const [gx0] = F.P(430, 0),
      [gx1, gy] = F.P(1106, 962),
      fs = clamp(12 * s, 8, 14),
      items = ['◆ 輝点＝プロセス（大きさ＝メモリ）', '△ 通信先', '● 橙＝新しい起動・注意', '計器盤と景色の絵は飾り（針・数字・点は実測）'];
    ctx.save();
    ctx.font = `${fs.toFixed(1)}px ${FONT()}`;
    ctx.textBaseline = 'middle';
    const shown = [];
    let tw = 0;
    for (const it of items) {
      const iw = ctx.measureText(tr(it)).width;
      if (tw + iw + (shown.length ? fs * 1.6 : 0) > gx1 - gx0) break;
      tw += iw + (shown.length ? fs * 1.6 : 0);
      shown.push([it, iw]);
    }
    let x = (gx0 + gx1) / 2 - tw / 2;
    for (const [it, iw] of shown) {
      ctx.fillStyle = 'rgba(0,0,0,.7)';
      ctx.fillText(tr(it), x + 1, gy + 1);
      ctx.fillStyle = it.includes('橙') ? C.warn : 'rgba(226,216,186,.82)';
      ctx.fillText(tr(it), x, gy);
      x += iw + fs * 1.6;
    }
    ctx.restore();
  }
  if (D.level > 0.3) {
    ctx.save();
    const v = ctx.createRadialGradient(cx, cy, Rr, cx, cy, Math.max(w, h) * 0.75);
    v.addColorStop(0, rgba(C.base, 0));
    v.addColorStop(1, rgba(C.base, 0.14 * Math.min(1, D.level)));
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  causeDraw(cz);
  fieldFooter(w, h, now, cx, cy, R0, E.list.length, '掃引', { launch });
}

/* ---------- 10 計器盤（自己申告なので、目盛りと弧はすべて破線） ---------- */
function d10plain(w, h, now) {
  pal();
  const A = agents();
  // 司令役の色：モデル色の Opus（黄色寄りの橙）は注意色と見分けにくいので、このテーマの中だけ明るい文字色（白系）に差し替える（util.js の MODEL は変えない）
  const mc = m => (m === A.orch ? C.hi : mcol(m)),
    oc = mc(A.orch);
  ctx.save();
  ctx.strokeStyle = rgba(C.base, 0.07);
  ctx.lineWidth = 1;
  for (let y = 34; y < h; y += 6) {
    ctx.beginPath();
    ctx.moveTo(8, y + 0.5);
    ctx.lineTo(w - 8, y + 0.5);
    ctx.stroke();
  }
  ctx.restore();
  // コネクタ＝表示灯（使われている間だけ点く。使ったことがあれば薄く点る）
  // 多いときは段に分ける（1つの灯の幅は 44px 以上にして、名前が重ならないように）
  const nAll = A.conns.length,
    per = Math.max(1, Math.min(nAll, Math.floor((w - 16) / 44)));
  let rows = nAll ? Math.ceil(nAll / per) : 0;
  if (rows > 1 && h - (16 + rows * 32) < 190) rows = 1; // 狭いときは表示灯を1段だけにして、残りの数を出す
  const nC = Math.min(nAll, rows * per),
    lw = nC ? Math.min(52, (w - 16) / per) : 0;
  if (nAll > nC) label(`+${nAll - nC}`, w - 4, 12, rgba(C.hi, 0.6), 9, 'right');
  A.conns.slice(0, nC).forEach((c, i) => {
    const r = Math.floor(i / per),
      inRow = Math.min(per, nC - r * per),
      x = w / 2 - (lw * inRow) / 2 + lw * ((i % per) + 0.5),
      y = 16 + r * 32,
      bw = lw - 6;
    ctx.save();
    ctx.fillStyle = '#0a1010';
    ctx.fillRect(x - bw / 2, y - 9, bw, 26);
    ctx.strokeStyle = '#2c3838';
    ctx.strokeRect(x - bw / 2 + 0.5, y - 8.5, bw - 1, 25);
    const col = c.on ? mc(c.on) : C.acc,
      g = ctx.createLinearGradient(0, y - 6, 0, y + 6);
    g.addColorStop(0, c.on ? '#e8fbff' : c.used ? '#2c4444' : '#1d2a2a');
    g.addColorStop(1, c.on ? col : c.used ? rgba(col, 0.35) : '#121b1b');
    ctx.fillStyle = g;
    ctx.shadowColor = col;
    ctx.shadowBlur = c.on ? 12 : 0;
    ctx.fillRect(x - bw / 2 + 4, y - 6, bw - 8, 8);
    ctx.restore();
    label(c.label.toUpperCase().slice(0, 9), x, y + 13, c.on ? col : rgba(C.hi, c.used ? 0.6 : 0.35), 8, 'center');
  });
  const top = rows ? 16 + rows * 32 : 10,
    mid = (top + h) / 2,
    S = D.real ? 0 : 1, // 本当の会話（会話記録）は実線、自己申告ログは破線（設計原則1）
    // 計器の針：終わりの分かる作業は 0〜100%、終わりの分からない作業（動いている会話）は経過時間を分の目盛りで（実測。
    // 目盛りは 0〜10 分から始め、9 割を超えたら 20・50 分…と伸ばすので、針は振り切れない）。失敗した子は 0 に戻す（× と赤の点滅で分かる。100 に見せない）
    gv = a => (a.open && a.s === 'run' ? [a.el / 60, openSpan(a.el)] : [a.s === 'fail' ? 0 : a.p * 100, 100]),
    rd = a => progText(a), // 計器の読み（終わりの分からない作業は経過時間。状態の文字は出さない。失敗は赤い点滅で分かる）
    subOpt = a => ({ S, fail: a.s === 'fail', color: mcol(a.m), nameAt: (x, y) => nameText(a, x, y, 'center', mcol(a.m), now) }),
    orchOpt = {
      S,
      color: oc,
      nameAt: (x, y) => label(A.sess ? A.orch : 'NO SESSION LOG', x, y, A.sess ? oc : rgba(C.hi, 0.6), 12, 'center', true)
    },
    live = !!(A.sess && A.sess.live),
    // 司令役の針：動いている会話は終わりが分からないので、会話の経過時間（実測）を子と同じ分の目盛り（10→20→50 分…と伸ばす。振り切れない）で。
    // 見本・過去の会話は再生の進み（0〜100%）
    orchEl = live ? liveElapsed(A.sess, A.rt) : 0,
    orchV = !A.sess ? [0, 100] : live ? [orchEl / 60, openSpan(orchEl)] : [(A.dur > 0 ? Math.min(1, A.rt / A.dur) : 1) * 100, 100],
    orchRd = A.sess ? (live ? 'LIVE' : Math.round(orchV[0]) + '%') : '--'; // 動いている会話では REPLAY と出さない
  // 渡す：司令役の計器から作業中の子の計器へ、光る配線（垂れた電線。渡す・返すの玉が走る）。計器の下に描く
  const wires = (ox, oy, at) =>
    handoff(A, [ox, oy], at, now, mc, {
      w: 1.8,
      ctrl: (a, p) => [(ox + p[0]) / 2, Math.max(oy, p[1]) + Math.abs(p[0] - ox) * 0.18 + 14]
    });
  if (h - top < 190 || w < 300) {
    // 狭いとき：司令役とサブエージェントの計器を1列に並べる（重ならないように）
    const list = [{ m: A.orch, orch: 1 }, ...A.subs.slice(0, 5)],
      m = list.length,
      r = clamp(Math.min((w - 8) / m / 2.7, (h - top - 30) / 2.6), 9, 50),
      y = top + r * 1.25 + 4;
    wires(w / m / 2, y, a => {
      const i = list.indexOf(a);
      return i > 0 ? [(w / m) * (i + 0.5), y] : null;
    });
    list.forEach((a, i) => {
      const x = (w / m) * (i + 0.5);
      if (a.orch) agauge(x, y, r, A.orch, ...orchV, orchRd, orchOpt);
      else agauge(x, y, r, a.m, ...gv(a), rd(a), subOpt(a));
    });
    return;
  }
  // 真ん中：司令役（動いている会話は LIVE、見本・過去の会話は再生の進み）
  const R = clamp(Math.min(w, h - top) * 0.2, 30, 96);
  // 周り：サブエージェントの計器（その仕事の進み。失敗は赤く点滅）
  const n = A.subs.length,
    rr = clamp(Math.min(w, h - top) * 0.12, 22, 52);
  const lo = h - rr * 1.2 - 24,
    slots = [
      [rr * 1.4, top + rr * 1.3],
      [w - rr * 1.4, top + rr * 1.3],
      [rr * 1.4, lo],
      [w - rr * 1.4, lo],
      [w / 2, h - rr * 0.84 - 20],
      [w / 2, top + rr * 0.9]
    ];
  wires(w / 2, mid - 4, a => {
    const i = A.subs.indexOf(a);
    return i >= 0 && i < 6 ? slots[i] : null;
  });
  agauge(w / 2, mid - 4, R, A.orch, ...orchV, orchRd, orchOpt);
  if (A.orchBusy) {
    ctx.save();
    ctx.setLineDash(SD([3, 3]));
    ctx.strokeStyle = rgba(oc, 0.5 + 0.4 * Math.sin(now * 6));
    ctx.lineWidth = 1.5;
    // 下の名前の所は輪を切る（名前を線が貫かない）
    ctx.font = fnt(12, true); // orchOpt.nameAt と同じ大きさ
    const gap = Math.asin(Math.min(0.9, (ctx.measureText(A.sess ? A.orch : 'NO SESSION LOG').width / 2 + 8) / (R * 1.32)));
    ctx.beginPath();
    ctx.arc(w / 2, mid - 4, R * 1.32, Math.PI / 2 + gap, Math.PI / 2 - gap + Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  A.subs.slice(0, 6).forEach((a, i) => {
    const [x, y] = slots[i],
      r = i >= 4 ? rr * 0.7 : rr;
    agauge(x, y, r, a.m, ...gv(a), rd(a), subOpt(a));
    if (a.s === 'fail' && Math.sin(now * 7) > 0) {
      ctx.save();
      ctx.strokeStyle = C.crit;
      ctx.lineWidth = 2;
      ctx.shadowColor = C.crit;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.24, 0, 7); // 縁（1.2r）のすぐ外。下の名前にかからない大きさ
      ctx.stroke();
      ctx.restore();
    }
  });
  if (n > 6) label(tr('ほか {n}', { n: n - 6 }), w - 6, h - 6, rgba(C.hi, 0.6), 10, 'right');
}

/* ---------- 11 小さな計器（破線＝自己申告）。絵の読み込み前・狭い窓で使う ---------- */
function d11plain(w, h) {
  pal();
  const { who, tot } = tokens();
  if (!who.length) {
    label('ログなし', 4, 14, rgba(C.hi, 0.5), 10);
    return;
  }
  const n = who.length,
    r = clamp(Math.min((w - 8) / n / 2.6, (h - 26) / 2.7), 10, 40),
    mx = niceMax(Math.max(...Object.values(tot)) * 1.1, 5);
  if (4 + r * 2.45 + 14 <= h) {
    who.forEach((m, i) =>
      agauge((w / n) * (i + 0.5), 4 + r * 1.25, r, m, tot[m], mx, tot[m].toFixed(1) + 'k', { S: D.real ? 0 : 1, color: mcol(m) })
    );
    return;
  }
  // 低くて計器の下に名前が入らないとき：小さな計器を左に置き、名前と量をその右に2行で出す（文字は切らずに読める大きさで）
  const sw = w / n,
    rs = clamp(Math.min((h - 3) / 2.45, sw * 0.16), 5, 40),
    cy = h / 2;
  who.forEach((m, i) => {
    const x0 = sw * i,
      gx = x0 + 2 + rs * 1.2,
      tx = gx + rs * 1.2 + 4,
      room = x0 + sw - 3 - tx,
      v = tot[m].toFixed(1) + 'k';
    agauge(gx, cy, rs, '', tot[m], mx, '', { S: D.real ? 0 : 1, color: mcol(m) });
    let nm = m;
    while (nm.length > 1 && textBox(nm, tx, 0, 9)[2] - tx > room) nm = nm.slice(0, -1);
    label(nm, tx, cy - 1, mcol(m), 9);
    label(v, tx, cy + 9, C.hi, 9);
  });
}

/* ---------- 10 ORBIT・11 TOKENS：見本の革張りの計器盤（2026-12-07 作者「テーマこっくぴっと ORBIT」） ----------
   絵は tools/cockpit_orbit_cut.py が design/cockpit/orbit_src.webp から切り分ける：orbit.webp（10 の盤）・tokens.webp（11 の盤）・
   lamp.webp（点いた表示灯のガラス。白黒）。部品の場所は orbit_spots.js（台本が書き出す。盤の左上が 0）。
   絵に残したのは金属の枠・鋲・文字盤の目盛りと数字・表示灯と札の枠・配線の差し込み口・革だけ（飾り）。
   針・LIVE の札の文字・読みの筒・名前・表示灯の文字と灯り・光る配線は、実データで描く。
   盤は窓に収め（切らずに全部見せる）、窓が小さすぎるときと絵がまだ読めていないときは、前の描き方（d10plain・d11plain）で描く */
const OI = {};
if (typeof Image !== 'undefined')
  for (const k of ['orbit', 'tokens', 'lamp']) {
    const im = new Image();
    im.onload = () => (OI[k] = im);
    loadFor('cockpit', im, new URL(`./cockpit/${k}.webp`, import.meta.url).href);
  }
const INK = '#efe4c8', // 絵の文字のクリーム色
  OPUS_SUB = '#d9ec7a', // 10 の絵での Opus の子の色（注意の橙と見分けやすい黄緑）
  rad = d => (d * Math.PI) / 180;
function fitOf(w, h, size) {
  const s = Math.min(w / size[0], h / size[1]),
    ox = (w - size[0] * s) / 2,
    oy = (h - size[1] * s) / 2;
  return { s, ox, oy, P: (x, y) => [ox + x * s, oy + y * s] };
}
/* 絵の盤の文字（名前・札）。明朝寄りの太い字 */
function serif(t, x, y, px, col, al = 'center', glow = null) {
  ctx.save();
  ctx.font = `bold ${px.toFixed(1)}px ${SERIF}`;
  ctx.textAlign = al;
  ctx.textBaseline = 'middle';
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = px * 0.6;
  }
  ctx.fillStyle = col;
  ctx.fillText(tr(t), x, y);
  ctx.restore();
}
/* 点いた表示灯のガラス（白黒の絵にモデルの色を掛ける）。色ごとに作って取っておく */
const lampC = {};
function lampOf(col) {
  if (lampC[col]) return lampC[col];
  const im = OI.lamp,
    c = off(im.width, im.height),
    o = c.getContext('2d');
  o.drawImage(im, 0, 0);
  o.globalCompositeOperation = 'multiply';
  o.fillStyle = col;
  o.fillRect(0, 0, im.width, im.height);
  o.globalCompositeOperation = 'screen'; // 掛けると暗くなるので、同じ色を薄く重ねて明るさを戻す（見本の灯りの明るさ）
  o.fillStyle = rgba(col, 0.35);
  o.fillRect(0, 0, im.width, im.height);
  return (lampC[col] = c);
}
/* 表示灯 1 つ（使われている間だけ点く。使ったことがあれば文字が少し明るい） */
function lamp(F, b, c, col, now) {
  const [x0, y0] = F.P(b[0], b[1]),
    [x1, y1] = F.P(b[2], b[3]),
    w = x1 - x0,
    h = y1 - y0;
  ctx.save();
  if (c.on && OI.lamp) {
    ctx.shadowColor = rgba(col, 0.8);
    ctx.shadowBlur = 16 * F.s + 3;
    ctx.drawImage(lampOf(col), x0, y0, w, h);
    ctx.shadowBlur = 0;
    const g = ctx.createRadialGradient(x0 + w / 2, y0 + h / 2, 0, x0 + w / 2, y0 + h / 2, w * 0.6); // 灯りのちらつき（ごく弱く）
    g.addColorStop(0, `rgba(255,255,240,${0.08 + 0.04 * Math.sin(now * 9)})`);
    g.addColorStop(1, 'rgba(255,255,240,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, w, h);
  } else if (c.used) {
    ctx.fillStyle = 'rgba(239,228,200,0.05)';
    ctx.fillRect(x0, y0, w, h);
  }
  const t = c.label.toUpperCase().slice(0, 8);
  let px = h * 0.5;
  ctx.font = `bold ${px.toFixed(1)}px Consolas, 'DejaVu Sans Mono', monospace`;
  const tw = ctx.measureText(t).width;
  if (tw > w * 0.84) px *= (w * 0.84) / tw;
  ctx.font = `bold ${px.toFixed(1)}px Consolas, 'DejaVu Sans Mono', monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = c.on ? '#17140f' : c.used ? '#9a958a' : '#5f5c55';
  ctx.fillText(t, x0 + w / 2, y0 + h * 0.53);
  ctx.restore();
}
/* 子の計器の読みの筒（黒い筒に、経過時間や進みの文字。見本の「17:40」） */
function textDrum(F, b, txt, col) {
  const [x0, y0] = F.P(b[0], b[1]),
    [x1, y1] = F.P(b[2], b[3]),
    h = y1 - y0,
    w = x1 - x0;
  if (h < 4) return;
  ctx.save();
  ctx.fillStyle = '#0b0a09';
  ctx.strokeStyle = 'rgba(150,140,120,.45)';
  ctx.lineWidth = Math.max(0.6, 1.4 * F.s);
  ctx.beginPath();
  ctx.roundRect(x0, y0, w, h, h * 0.12);
  ctx.fill();
  ctx.stroke();
  const parts = txt.includes(':') ? txt.split(':') : [txt],
    gap = parts.length > 1 ? h * 0.38 : 0,
    pw = (w - h * 0.16 - gap) / parts.length;
  parts.forEach((p, i) => {
    const cx0 = x0 + h * 0.08 + i * (pw + gap),
      g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#050505');
    g.addColorStop(0.3, '#23201c');
    g.addColorStop(0.5, '#2f2b26');
    g.addColorStop(0.7, '#23201c');
    g.addColorStop(1, '#050505');
    ctx.fillStyle = g;
    ctx.fillRect(cx0, y0 + h * 0.1, pw, h * 0.8);
    ctx.font = `${(h * 0.72).toFixed(1)}px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = col;
    ctx.fillText(p, cx0 + pw / 2, y0 + h * 0.54);
  });
  if (gap) {
    ctx.fillStyle = col;
    for (const k of [0.36, 0.66]) {
      ctx.beginPath();
      ctx.arc(x0 + h * 0.08 + pw + gap / 2, y0 + h * k, Math.max(0.8, h * 0.06), 0, 7);
      ctx.fill();
    }
  }
  ctx.restore();
}
/* 待っている子の「--」（見本どおり、モデルの色の短い棒 2 本） */
function dashes(F, b, col) {
  const [x0, y0] = F.P(b[0], b[1]),
    [x1, y1] = F.P(b[2], b[3]),
    cx = (x0 + x1) / 2,
    cy = y0 + (y1 - y0) * 0.45,
    bw = (x1 - x0) * 0.2,
    bh = Math.max(1.2, (y1 - y0) * 0.11);
  ctx.save();
  ctx.fillStyle = rgba(col, 0.85);
  ctx.shadowColor = rgba(col, 0.6);
  ctx.shadowBlur = 4;
  ctx.fillRect(cx - bw * 1.15, cy - bh / 2, bw, bh);
  ctx.fillRect(cx + bw * 0.15, cy - bh / 2, bw, bh);
  ctx.restore();
}
/* 自己申告ログの計器は、文字盤の縁に破線の輪（設計原則1。本当の会話記録は絵のまま） */
function selfRing(F, f, k = 1) {
  if (D.real) return;
  const [x, y] = F.P(f[0], f[1]);
  ctx.save();
  ctx.setLineDash(SD([4, 4]));
  ctx.strokeStyle = rgba(INK, 0.75);
  ctx.lineWidth = Math.max(1.5, 3 * F.s);
  ctx.beginPath();
  ctx.arc(x, y, f[2] * F.s * k, 0, 7);
  ctx.stroke();
  ctx.restore();
}
/* 配線の差し込み口（絵に無い側＝左の計器へつなぐときに描く金属の丸） */
function plug(x, y, s, now) {
  const r = 8 * s,
    la = light(now),
    g = ctx.createRadialGradient(x + Math.cos(la) * r * 0.4, y + Math.sin(la) * r * 0.4, r * 0.05, x, y, r);
  g.addColorStop(0, '#f2f1ea');
  g.addColorStop(0.4, '#8f908a');
  g.addColorStop(1, '#2b2c2a');
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath();
  ctx.arc(x + r * 0.2, y + r * 0.3, r * 1.1, 0, 7);
  ctx.fill();
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
  ctx.restore();
}

function d10(w, h, now, dt) {
  const O = OS.orbit;
  if (!OI.orbit) return d10plain(w, h, now);
  const F = fitOf(w, h, O.size);
  if (F.s < 0.2) return d10plain(w, h, now);
  pal();
  dt = Math.min(dt || 0.016, 0.1);
  const A = agents(),
    s = F.s,
    // 司令役はクリーム色（見本どおり）。Opus の子のいつもの黄色は注意の橙と紛れるので、この絵では黄緑寄りの色にする
    mc = m => (m === A.orch ? INK : String(m).startsWith('Opus') ? OPUS_SUB : mcol(m)),
    px = (k, min) => Math.max(min, k * s); // 小さな窓でも読める大きさの下限
  ctx.drawImage(OI.orbit, F.ox, F.oy, O.size[0] * s, O.size[1] * s);
  // 表示灯（多いときは 7 つまで。残りの数を右に）
  A.conns.slice(0, O.lamps.length).forEach((c, i) => lamp(F, O.lamps[i], c, c.on ? mc(c.on) : INK, now));
  if (A.conns.length > O.lamps.length) {
    const b = O.lamps[O.lamps.length - 1],
      [x, y] = F.P(b[2] + 12, (b[1] + b[3]) / 2);
    serif(`+${A.conns.length - O.lamps.length}`, x, y, px(22, 10), rgba(INK, 0.7), 'left');
  }
  // 司令役の計器（動いている会話は経過時間を分の目盛りで。見本・過去の会話は再生の進み）
  const B = O.big,
    live = !!(A.sess && A.sess.live),
    el = live ? liveElapsed(A.sess, A.rt) : 0,
    span = live ? openSpan(el) : 100,
    f = !A.sess ? 0 : live ? el / 60 / span : A.dur > 0 ? Math.min(1, A.rt / A.dur) : 1, // 長さ 0 の記録は終わったものとして（NaN% にしない）
    [bx, by] = F.P(B.hub[0], B.hub[1]),
    angOf = (g, v) => rad(g[0] + (g[1] - g[0]) * clamp(v, 0, 1));
  // 配線：司令役から作業中の子へ（右の子は絵の差し込み口から、左の子は鏡の位置に口を描いて）。計器の下に描く
  const ends = i => {
    const S = O.small[i],
      bp = B.plugs[i < 2 ? 0 : 1],
      from = i % 2 ? bp : [2 * B.hub[0] - bp[0], bp[1]], // 左の子へは、大きな計器の左（右の口の鏡の位置）から
      to = S.plug || [S.face[0] + 93, S.face[1] + 46]; // 左の子の口は、右の子の口（文字盤の中心から左に 93・下に 46）の鏡の位置
    return [F.P(...from), F.P(...to)];
  };
  // 配線を引く子：作業中か、渡す玉・返す玉の 0.7 秒の間（handoff() と同じ判定。終わった子へ返す玉も落とさない）
  const wired = a =>
    a.s === 'run' ||
    (A.sess &&
      A.sess.events.some(x => {
        if (x.model !== a.m) return false;
        const g = A.rt - (x.hs ?? x.start),
          r = A.rt - (x.he ?? x.end);
        return (g >= 0 && g < 0.7) || (x.ok !== false && r >= 0 && r < 0.7);
      }));
  A.subs.slice(0, 4).forEach((a, i) => {
    if (!wired(a)) return;
    const [p0, p1] = ends(i),
      sag = 40 * s,
      dx = p1[0] - p0[0],
      c1 = [p0[0] + dx * 0.35, p0[1] + sag],
      c2 = [p1[0] - dx * 0.35, p1[1] + sag],
      cv = t => {
        const u = 1 - t;
        return [
          u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p1[0],
          u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p1[1]
        ];
      };
    handoff(A, p0, x => (x === a ? p1 : null), now, mc, { list: [a], w: Math.max(1.6, 3.2 * s), a: 0.9, curve: () => cv });
    if (i % 2 === 0) plug(p1[0], p1[1], s, now); // 左の子の口と、大きな計器の左の口は絵に無いので描く
    if (i % 2 === 0) plug(p0[0], p0[1], s, now);
  });
  // 大きな計器の針・札
  needleHub(bx, by, 119 * s, angOf(B.a, spring('o:big', f, dt)), B.hubr * s, false, now, s);
  const lv = B.live,
    [lx0, ly0] = F.P(lv[0], lv[1]),
    [lx1, ly1] = F.P(lv[2], lv[3]),
    rd = A.sess ? (live ? 'LIVE' : Math.round(f * 100) + '%') : '--';
  serif(rd, (lx0 + lx1) / 2, (ly0 + ly1) / 2 + 1 * s, (ly1 - ly0) * 0.78, INK);
  if (live && span !== 100) serif(`×${+(span / 100).toFixed(2)} min`, bx, ly0 - 16 * s, px(15, 8), rgba(INK, 0.75));
  else if (live) serif('min', bx, ly0 - 16 * s, px(15, 8), rgba(INK, 0.75));
  if (A.orchBusy) {
    // 司令役が忙しい間：大きな計器の外に細い輪が脈打つ（破線）
    ctx.save();
    ctx.setLineDash(SD([3, 4]));
    ctx.strokeStyle = rgba(INK, 0.3 + 0.25 * Math.sin(now * 5));
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath();
    ctx.arc(bx, by, 196 * s, rad(110), rad(70) + Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  selfRing(F, B.face);
  serif(
    A.sess ? A.orch : 'NO SESSION LOG',
    bx,
    F.P(0, B.nameY)[1],
    px(32, 10),
    A.sess ? INK : rgba(INK, 0.5),
    'center',
    A.orchBusy ? rgba(INK, 0.5) : null
  );
  // 子の計器 4 つ（左上・右上・左下・右下）
  O.small.forEach((S, i) => {
    const a = A.subs[i],
      [hx, hy] = F.P(S.hub[0], S.hub[1]),
      [, ny] = F.P(0, S.nameY),
      nx = F.P(S.face[0], 0)[0];
    if (!a) {
      needleHub(hx, hy, 66 * s, angOf(O.smallA, spring('o:s' + i, 0, dt)), 9 * s, false, now, s);
      return;
    }
    const [v, mx] = a.open && a.s === 'run' ? [a.el / 60, openSpan(a.el)] : [a.s === 'fail' ? 0 : a.p * 100, 100],
      col = mc(a.m),
      fail = a.s === 'fail';
    if (a.s === 'idle') dashes(F, S.drum, col);
    else textDrum(F, S.drum, progText(a), fail ? C.crit : INK);
    needleHub(hx, hy, 66 * s, angOf(O.smallA, spring('o:s' + i, v / mx, dt)), 9 * s, fail, now, s);
    selfRing(F, S.face);
    if (fail && Math.sin(now * 7) > 0) {
      const [fx, fy] = F.P(S.face[0], S.face[1]);
      ctx.save();
      ctx.strokeStyle = C.crit;
      ctx.lineWidth = 2;
      ctx.shadowColor = C.crit;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(fx, fy, (S.face[2] + 15) * s, 0, 7); // 金属の縁の上（下の名前に掛からない）
      ctx.stroke();
      ctx.restore();
    }
    const run = a.s === 'run',
      ncol = fail ? rgba(C.crit, 0.5 + 0.5 * Math.sin(now * 7)) : run ? INK : rgba(col, a.s === 'done' ? 0.9 : 0.7);
    serif(a.m, nx, ny, px(30, 9), ncol, 'center', run ? rgba(col, 0.9) : null);
  });
  if (A.subs.length > 4) {
    const [x, y] = F.P(O.size[0] - 60, 40); // 右上（右下は子の名前と重なる）
    serif(tr('ほか {n}', { n: A.subs.length - 4 }), x, y, px(20, 10), rgba(INK, 0.6), 'right');
  }
}

function d11(w, h, now, dt) {
  const O = OS.tokens;
  if (!OI.tokens) return d11plain(w, h);
  const F = fitOf(w, h, O.size);
  if (F.s < 0.18) return d11plain(w, h);
  pal();
  dt = Math.min(dt || 0.016, 0.1);
  const { who, tot } = tokens(),
    s = F.s,
    px = (k, min) => Math.max(min, k * s), // 小さな窓でも読める大きさの下限
    mx = niceMax(Math.max(0, ...Object.values(tot)) * 1.1, 5);
  ctx.drawImage(OI.tokens, F.ox, F.oy, O.size[0] * s, O.size[1] * s);
  O.g.forEach((G, i) => {
    const m = who[i],
      v = m ? tot[m] : 0,
      [hx, hy] = F.P(G.hub[0], G.hub[1]),
      d = G.drum,
      key = m || '-' + i; // 筒と針はモデルごとに覚える（並びが入れ替わっても、前のモデルの数字から回り出さない）
    const big = v >= 999.5, // 1000k 以上は M で（筒は 3 つ）
      dv = big ? v / 1000 : v;
    let dec = decOf(dv, 1);
    if (dec && Math.round(dv * 10 ** dec) >= 1000) dec--; // 99.95〜99.99 は丸めると 4 桁になる → 「100k」（筒 3 つの 999 に張り付かせない）
    drumBox(F.P(d[0], d[1]), F.P(d[2], d[3]), 'tok:' + key + (big ? 'M' : ''), m ? dv : null, dec, big ? 'M' : 'k', '#17130d', CREAM);
    needleHub(hx, hy, 89 * s, rad(O.a[0] + (O.a[1] - O.a[0]) * spring('t:' + key, m ? v / mx : 0, dt)), 9 * s, false, now, s);
    if (m) {
      selfRing(F, G.face);
      serif(m, F.P(G.face[0], 0)[0], F.P(0, G.nameY)[1], px(32, 10), INK);
    }
  });
  if (!who.length) serif('ログなし', F.P(O.size[0] / 2, 0)[0], F.P(0, 30)[1], px(20, 10), rgba(INK, 0.5));
  if (who.length > O.g.length) {
    const [x, y] = F.P(O.size[0] - 70, O.size[1] - 24);
    serif(tr('ほか {n}', { n: who.length - O.g.length }), x, y, px(20, 11), rgba(INK, 0.6), 'right');
  }
}

/* ---------- 左の列（01 CPU・03 MEM・04 DISK・05 NET）：グラフの左に小さな丸い計器を足す ----------
   実測なので目盛りは実線。メーター表示を選んでいるとき・狭いときは、ふだんの描き方のまま */
const side = id => (w, h, now) => {
  const wd = WIDGETS[id],
    v = viewOf(id);
  if (!v || v === 'list') return wd.render && wd.render(w, h, now);
  const o = wd.metric();
  if (v === 'meter' || w < 220 || h < 46) return metric(o, v, w, h, now);
  pal();
  const r = clamp(h * 0.34, 13, 30),
    gw = r * 2.5 + 8,
    lo = o.min || 0;
  agauge(r * 1.25 + 4, h / 2 + 2, r, '', o.val - lo, o.max - lo, '', { zone: !!o.zones, color: o.zones ? C.base : C.acc });
  ctx.save();
  ctx.translate(gw, 0);
  metric(o, v, w - gw, h, now);
  ctx.restore();
};

export default { '07': d07, 10: d10, 11: d11, '01': side('01'), '03': side('03'), '04': side('04'), '05': side('05') };
