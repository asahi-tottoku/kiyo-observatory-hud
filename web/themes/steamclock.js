/* テーマ「蒸気時計」（STEAM CLOCK）：07＝右へ回り込み、下から見上げた蒸気時計（design/steamclock/model/ のメモ.md と完成見本.png どおり）。
   歯車 3 つ＝CPU の多いプロセス上位 3（回る速さ＝その CPU）、蒸気＝PC 全体の CPU、埃・トゥールビヨンの籠・てんぷ＝処理の切り替えのふだんとの比、
   おもり＝空きメモリ（減ると下がる）、月＝今日の月齢（計算）、針と日付＝今の時刻（飾り）、歩く 2 人とランタンの明滅＝飾り。
   絵と描き方は web/themes/steamclock/（design/steamclock/model/ の写し）。トゥールビヨンは gyro.js が WebGL2 で描き、使えない・遅い環境では steam.js の線の絵に戻る。
   角度と雰囲気は絵と行列 STEAM.A・遠近 STEAM.vp・STEAM.f に入っているので、ここで傾けたり明るさを変えたりしない。10・11 は CLOCKWORK と同じ（index.js で入れる） */
import { loadFor } from '../core/themeload.js';
import { CFG } from '../core/config.js';
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import { C, rgba, off, sized, pal, glowDot, label, legend, named, kernelRate, fieldFooter, causeSpot, causeDraw } from './kit.js';
import { topPicker, pidSpots, startFits, sideLabels, extraNames, commLines, alarmTint } from './common5.js';
import { moonState } from './moon_astro.js';
import {
  STEAM,
  STEAM_IMAGES,
  WALK,
  drawSteam,
  drawBack,
  drawAir,
  newWorld,
  stepWorld,
  drawWorld,
  gearRing,
  loadGyro
} from './steamclock/steam.js';

const IVORY = '#f3ead2',
  CYAN = '#8ff0ea',
  GEARS = ['gear_r', 'gear_s', 'gear_b']; // CPU の 1 位・2 位・3 位（gear_b は奥でほとんど隠れている）
const NAMES = [...new Set(STEAM_IMAGES)], // sky は covers にもあり、STEAM_IMAGES に 2 回入っている
  I = {},
  BAD = new Set();
let got = 0;
if (typeof Image !== 'undefined')
  for (const n of NAMES) {
    const im = new Image();
    im.onload = () => {
      if (!I[n]) got++;
      I[n] = im;
    };
    im.onerror = () => BAD.add(n);
    loadFor('steamclock', im, new URL(`./steamclock/${n}.webp`, import.meta.url).href);
  }
const ready = () => got === NAMES.length;
/* 湯気の玉。steam.js の drawPuffs と同じ見た目を、作っておいた 1 枚の絵で描く
   （玉ごとにぼかしのグラデーションを作ると 1 コマに約 150 個になって重い。写し元の steam.js は変えない。2026-12-27） */
let puffC = null;
function drawPuffs(g, list) {
  if (!list.length) return;
  if (!puffC) {
    const c = new OffscreenCanvas(256, 256),
      q = c.getContext('2d'),
      r = q.createRadialGradient(128, 128, 0, 128, 128, 128);
    r.addColorStop(0, 'rgb(205,194,172)');
    r.addColorStop(1, 'rgba(205,194,172,0)');
    q.fillStyle = r;
    q.fillRect(0, 0, 256, 256);
    puffC = c.transferToImageBitmap();
  }
  const ga = g.globalAlpha;
  for (const p of list) {
    g.globalAlpha = ga * Math.max(0, Math.min(1, p.o * Math.min(1, p.a * 3) * (1 - p.a / p.life)));
    g.drawImage(puffC, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
  }
  g.globalAlpha = ga;
}
/* 歩く人はたまにだけ（12-24 作者）。休み 4〜10 分のあと、1 人（ときどき 2 人）が下の闇から梯子や昇降機で上がってきて、
   1.5〜3 分歩き回ったら、下の闇へ戻ったところで消える（闇の中なので、出入りは目に見えない） */
const rnd = (a, b) => a + Math.random() * (b - a);
let visit = { t: 0, until: rnd(60, 180), want: 0 }; // 開いてすぐは 1〜3 分待つ
function visitors(w, dt) {
  const v = visit;
  v.t += dt;
  if (v.t >= v.until) {
    v.t = 0;
    if (v.want) ((v.want = 0), (v.until = rnd(240, 600)));
    else ((v.want = Math.random() < 0.3 ? 2 : 1), (v.until = rnd(90, 180)));
  }
  const had = new Set(w.men.map(k => k.id));
  if (w.men.length < v.want) stepWorld(w, 0, { n: v.want, speed: 55 }); // 足すのは stepWorld に任せ、すぐ下の闇へ移す
  const F = WALK.floors.base;
  for (const k of w.men)
    if (!had.has(k.id)) Object.assign(k, { floor: 'base', x: rnd(F.x[0], F.x[1]), y: F.y, d: F.d, do: 'go', path: [], link: null, t: 0 });
  if (!v.want) w.men = w.men.filter(k => !(k.floor === 'base' && (k.do === 'go' || k.do === 'look'))); // 闇の中にいる人だけ消す
  stepWorld(w, dt, { n: w.men.length, speed: 55 });
}
let NOSCENE = null; // drawSteam は最初に scene を描く。scene は靄と一緒に作り置きするので、毎回は空の絵を渡す
const pick3 = topPicker(3),
  spot3 = pidSpots(),
  st = { gr: 0, gs: 0, gb: 0, cage: 0, bt: 0, drop: null, age: 0, ageAt: -1e9, puffs: [], world: null };

// 窓に全体が入る倍率。余りは drawBack の靄
function place(w, h) {
  const k = Math.min(w / STEAM.w, h / STEAM.h),
    ox = (w - STEAM.w * k) / 2,
    oy = (h - STEAM.h * k) / 2;
  return { k, ox, oy, X: x => ox + x * k, Y: y => oy + y * k };
}
// 靄と動かない所（scene）。窓の大きさが変わったときだけ作る（高精細の画面でもぼけないよう、画素の倍率で）
function back(w, h, L, r) {
  const c = off(w * r, h * r),
    g = c.getContext('2d');
  g.setTransform(r * L.k, 0, 0, r * L.k, L.ox * r, L.oy * r);
  drawBack(g, -L.ox / L.k, -L.oy / L.k, w / L.k, h / L.k);
  g.drawImage(I.scene, 0, 0, STEAM.w, STEAM.h);
  return c;
}
function freePct() {
  const S = D.S;
  if (S && S.mem_total > 0 && typeof S.mem_avail === 'number') return (100 * S.mem_avail) / S.mem_total;
  return 100 - (D.disp.mem || 0);
}

function d07(w, h, now, dt) {
  pal();
  loadGyro(); // トゥールビヨンの 3D は、このテーマを使うときだけ（絵の読み込みを待つ間に用意する）
  const L = place(w, h),
    r = Math.max(1, ctx.getTransform().a || 1),
    X0 = -L.ox / L.k,
    Y0 = -L.oy / L.k;
  if (!ready()) {
    ctx.save();
    ctx.scale(L.k, L.k);
    ctx.translate(L.ox / L.k, L.oy / L.k);
    drawBack(ctx, X0, Y0, w / L.k, h / L.k);
    ctx.restore();
    label(
      BAD.size ? '蒸気時計の絵を読めません（observatory を起動し直してください）' : '蒸気時計を読み込み中…',
      w / 2,
      h / 2,
      BAD.size ? C.warn : C.mute,
      12,
      'center',
      true
    );
    return;
  }
  const S = D.S,
    cpu = S ? D.disp.cpu : 0,
    kr = kernelRate(),
    on = !!CFG.particles,
    step = Math.min(0.1, Math.max(0, dt || 0));
  ctx.drawImage(
    sized(`sc-back@${r}`, w, h, () => back(w, h, L, r)),
    0,
    0,
    w,
    h
  );
  // ---- データ ----
  const { all, top, topSet } = pick3(now),
    spd = i => 4 + (top[i] ? Math.min(100, top[i].o.cpu) : 0) * 0.9; // 度/秒。止まっていても少しは回る
  st.gr += step * spd(0);
  st.gs -= step * spd(1);
  st.gb += step * spd(2) * 0.6;
  st.cage += step * 6 * kr;
  st.bt += step * kr;
  const [lo, hi] = STEAM.drop,
    want = hi - ((hi - lo) * Math.max(0, Math.min(100, freePct()))) / 100;
  st.drop = st.drop === null ? want : st.drop + (want - st.drop) * (1 - Math.exp(-step / 3)); // ならして、細かく震えないように
  const t = new Date();
  if (now - st.ageAt > 60) {
    st.age = moonState(t, 35.68, 139.77).phase * 29.530589;
    st.ageAt = now;
  }
  const sec = t.getHours() * 3600 + t.getMinutes() * 60 + t.getSeconds() + t.getMilliseconds() / 1000,
    s = {
      h: sec / 3600,
      m: (sec / 60) % 60,
      day: t.getDate(),
      age: st.age,
      gr: st.gr,
      gs: st.gs,
      gb: st.gb,
      cage: st.cage,
      bal: 103 * Math.sin((st.bt * Math.PI) / 2),
      drop: st.drop
    };
  // 蒸気（間隔と勢い＝PC 全体の CPU）と、歩く 2 人
  if (on)
    STEAM.vents.forEach(([x, y]) => {
      if (Math.random() < step * (1 + cpu * 0.12))
        st.puffs.push({
          x,
          y,
          a: 0,
          life: 4,
          o: 0.1 + cpu * 0.0008,
          r: 8 + Math.random() * 7,
          v: 22 + cpu * 0.45 + Math.random() * 16,
          d: (Math.random() - 0.3) * 14
        });
    });
  st.puffs = st.puffs.filter(p => (p.a += step) < p.life);
  for (const p of st.puffs) {
    p.y -= p.v * step;
    p.x += p.d * step;
    p.r += 13 * step;
  }
  st.world = st.world || newWorld(0);
  if (on) visitors(st.world, step);
  else stepWorld(st.world, step, { n: 0, speed: 55 });
  // ---- 時計（1600×1200 の座標で） ----
  if (!NOSCENE) NOSCENE = Object.assign(Object.create(I), { scene: off(1, 1) });
  ctx.save();
  ctx.translate(L.ox, L.oy);
  ctx.scale(L.k, L.k);
  drawSteam(ctx, NOSCENE, s, st.world); // 昇降機と奥の人は、おもりの後ろに（粒子を切ったときは人 0 で、昇降機だけ）
  if (on) drawWorld(ctx, I, st.world); // 手前の人
  drawPuffs(ctx, st.puffs);
  drawAir(ctx, X0, Y0, w / L.k, h / L.k, now, { dust: on ? kr : false });
  // 回る歯車に、どのプロセスかの細い輪（実測）
  top.forEach((p, i) => {
    if (!p) return;
    ctx.globalAlpha = p.fade * 0.7;
    ctx.strokeStyle = p.dead ? C.crit : p.fresh ? C.warn : rgba(C.base, 0.8);
    ctx.lineWidth = 1.2 / Math.max(0.5, L.k);
    gearRing(ctx, GEARS[i]); // 歯の外周に沿う、斜めの面の輪
    ctx.stroke();
  });
  ctx.restore();
  const gpos = GEARS.map(n => [L.X(STEAM.gears[n][0]), L.Y(STEAM.gears[n][1])]),
    [cx, cy] = [L.X(STEAM.c[0]), L.Y(STEAM.c[1])],
    R = 400 * L.k;
  // ほかのプロセス＝小さな鋲の光（PID から決まった場所）
  const key = `${Math.round(w)}x${Math.round(h)}`,
    ring = rr => [w * (0.04 + rr() * 0.92), h * (0.1 + rr() * 0.84)],
    idx = new Map(top.map((p, i) => [p ? p.o.pid : -1 - i, i])),
    where = pid => (idx.has(pid) ? gpos[idx.get(pid)] : spot3(pid, key, ring));
  for (const p of all)
    if (!topSet.has(p.o.pid)) {
      const [x, y] = spot3(p.o.pid, key, ring);
      glowDot(
        x,
        y,
        (0.8 + Math.sqrt(p.o.mem) / 24) * Math.max(0.6, L.k * 1.3),
        p.dead ? C.crit : p.fresh ? C.warn : IVORY,
        Math.min(1, 0.2 + p.heat * 1.5 + (p.fresh ? 0.5 : 0)) * p.fade
      );
    }
  // CPU の札（左下の闇）
  const z = Math.max(0.7, L.k * 1.4),
    pw = 130 * z,
    pht = 40 * z,
    px0 = 12,
    py0 = h - pht - 30;
  ctx.save();
  ctx.fillStyle = 'rgba(13,9,4,.8)';
  ctx.strokeStyle = rgba(C.base, 0.7);
  ctx.lineWidth = 0.8;
  ctx.fillRect(px0, py0, pw, pht);
  ctx.strokeRect(px0 + 0.5, py0 + 0.5, pw, pht);
  ctx.restore();
  label('CPU', px0 + 10, py0 + pht * 0.62, rgba(C.hi, 0.75), 12);
  label(S ? cpu.toFixed(0) + '%' : '--', px0 + pw - 10, py0 + pht * 0.72, '#ffffff', Math.round(pht * 0.55), 'right', true);
  const legItems = [
    '回る歯車＝CPU の多いプロセス上位3（速さ＝CPU）',
    '・ 鋲＝ほかのプロセス',
    '― 光の糸＝通信先',
    '蒸気＝CPU が高いほど多く吹く',
    '埃と籠の速さ＝処理の切り替え',
    'おもり＝空きメモリ（減ると下がる）',
    '月＝今日の月齢・針と日付＝今の時刻（飾り）',
    '● 橙＝新しい起動'
  ];
  const fits = startFits(w, now, legItems, [L.X(380), L.Y(235), L.X(1180), L.Y(1050)]);
  fits.blockBox(px0, py0, px0 + pw, py0 + pht);
  const cz = causeSpot(fits, all, where, w, now);
  // 左の昇降機・右の足場の上でも読めるよう、札の後ろを少し暗くする
  const lv = sideLabels(
    fits,
    top.map((p, i) => ({ p, at: gpos[i] })),
    w,
    h,
    cx,
    { plate: 'rgba(13,9,4,.6)', dot: true }
  );
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, h, where, fits, { col: CYAN, wav: 6 });
  alarmTint(w, h, cx, cy);
  causeDraw(cz, { plate: 'rgba(13,9,4,.78)' });
  legend(w, legItems);
  fieldFooter(w, h, now, cx, cy, R, E.list.length, '埃');
}

export default { '07': d07 };
