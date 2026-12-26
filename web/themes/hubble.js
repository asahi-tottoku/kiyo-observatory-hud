/* テーマ HUBBLE（旧 SPACE）の 07：地球を回るハッブルの窓から見る、本物の空（2026-12-14 作者の案）。
     1 つのカメラが 4 段に寄り引きする。① 星雲の中（ハッブルの写真）② 視野 70° ③ 全天 360° ④ 銀河の外（上から見た天の川）。
     空＝ESO の天の川パノラマ（写真。銀河座標の正距円筒図法）。星雲の写真は、星表の座標・写真の視野・向き（esahubble.org）のとおりに
       空の本当の場所・大きさ・向きに置く。① では写真がまっすぐになるようカメラを回す（ロール）。
     事実の値（実線）：星雲の方向と距離、今日の太陽の方向、ハッブルが向けない範囲（太陽から 50° 以内）、銀河の中の太陽の位置。
     ハッブルが今どこにいて何を撮っているかは使わない（外へ通信しないため）。巡り方は選び方（飾りの動き）。
     自動のときは ② 視野のまま、天の川に沿って右から左へ空を流す（1 周 約 30 分。次の星雲の高さへゆるく上下する）。
       星雲が真ん中に来ると照準が閉じて名前と距離を打ち出し、写真のある星雲だけ ① へ寄る（写真の無い星雲は寄らない）。
       今日の太陽から 50° 以内の星雲には反応せず、視野がその範囲にあるあいだは空を暗くして早送りする。
       流れの速さ・フェード（写真が拡大・縮小する時間）・表示・間隔はメニューの「HUBBLE の星雲」（CFG.hbNeb）。CPU につなぐと、CPU が高いほど星雲の中にとどまる時間が短い。③ 全天と ④ 銀河は帯（または 1〜4 キー）で選んだときだけ（12-14 作者の案）。
     操作は 07 の下の細い 2 段の帯だけ：上＝寄り引きの段（押すとその段へ。2 分さわらなければ自動に戻る）、
       下＝① ② では全天の中の向き（押した方向へ回る）、③ ④ では 1 年の日付（太陽と向けない範囲が動く。2 分で今日に戻る）。
     プロセスの星は MOON と同じ（starfield.js）。絵は tools/hubble_cut.py で web/themes/hubble/ に作る。 */
import { loadFor } from '../core/themeload.js';
import { t as tr, lang } from '../core/i18n.js';
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import { CFG } from '../core/config.js';
import { C, rgba, pal, label, textBox } from './kit.js';
import { starField } from './starfield.js';
import { eq2gal, sunEq, sep, dl, northTilt, smallCircle, SUN_AVOID } from './hubble_sky.js';
import { NEB, MARK, BODY, SKY_CREDIT, GALAXY_CREDIT, GALAXY, LY_PER_KPC } from './hubble_data.js';
import { planetEq, moonEq, arcsec } from './hubble_planets.js';

const D2R = Math.PI / 180,
  FOV2 = 70, // ② の視野（横。度）
  HOLD = 120, // 帯を押してから自動に戻るまで（秒）
  LOCK_MIN = 1.8, // 照準を合わせてから次へ進むまでの最短（秒）
  MARK_HOLD = 5, // 写真の無い星雲で止まる時間（秒）
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  ease = t => t * t * (3 - 2 * t),
  fmtLy = n => n.toLocaleString('en-US');

/* ---------- 絵 ---------- */
const IMG = {};
function load(key, file) {
  if (typeof Image === 'undefined') return;
  const im = new Image();
  im.onload = () => (IMG[key] = im);
  im.onerror = () => (IMG[key] = false);
  loadFor('space', im, new URL('./hubble/' + file, import.meta.url).href);
}
load('sky', 'sky.webp');
load('galaxy', 'galaxy.webp');
for (const n of [...NEB, ...BODY]) load(n.id, n.file);

/* 星雲の銀河座標と、写真の向き（画面の上から右回りに何ラジアン回して描くか） */
for (const n of [...NEB, ...MARK]) [n.l, n.b] = eq2gal(n.ra, n.de);
for (const n of NEB) n.spin = -(northTilt(n.ra, n.de) - n.rot) * D2R;
const hasPhoto = n => !!(n && n.file);

/* 惑星と月の今の位置（日時から計算。毎フレーム）。l・b＝照準を合わせる所、cl・cb＝円盤の真ん中、fov＝写真の視野（分角）、dist＝距離（km）。
   惑星の写真は、写真の中の円盤が今の見かけの大きさになるように視野を決める（向きは写真のまま。回さない）。
   月はアリスタルコス台地の写真なので、照準は月の円盤の上のその場所（月の自転軸の傾き 最大 25° ほどと、秤動は無視）。 */
function updateBodies(ms) {
  for (const n of BODY) {
    const [ra, de, dist] = n.id === 'moon' ? moonEq(ms) : planetEq(n.id, ms),
      [cl, cb] = eq2gal(ra, de);
    Object.assign(n, { ra, de, dist, cl, cb, l: cl, b: cb, spin: 0, diam: arcsec(n.km, dist) });
    if (n.id === 'moon') {
      const R = n.diam / 7200, // 半径（度）
        la = n.sel[0] * D2R,
        lo = n.sel[1] * D2R,
        xe = Math.cos(la) * Math.sin(-lo), // 空の東の向き（月の西経は、空では東側に見える）
        yn = Math.sin(la), // 空の北の向き
        t = northTilt(ra, de) * D2R,
        ox = R * (xe * -Math.cos(t) + yn * -Math.sin(t)), // 画面の右向き（度）
        oy = R * (xe * Math.sin(t) + yn * -Math.cos(t)); // 画面の下向き（度）
      n.l = (cl - ox / Math.max(0.05, Math.cos(cb * D2R)) + 360) % 360;
      n.b = cb - oy;
      n.fov = n.photoKm.map(k => (k / dist / D2R) * 60);
    } else {
      const s = n.diam / n.disc / 60; // 写真の 1 画素あたりの分角
      n.fov = [n.size[0] * s, n.size[1] * s];
    }
  }
}
updateBodies(Date.now());

/* 距離の文（星雲＝光年、惑星と月＝km） */
const distTxt = n =>
  n.ly
    ? fmtLy(n.ly) + tr(' 光年')
    : n.dist < 1e6
      ? tr('{n} 万 km', { n: (n.dist / 1e4).toFixed(1), m: Math.round(n.dist).toLocaleString('en-US') })
      : tr('{n} 億 km', { n: (n.dist / 1e8).toFixed(2), m: Math.round(n.dist / 1e6).toLocaleString('en-US') }); // m は英語の表で使う

/* ---------- カメラと巡り方 ---------- */
// z：0＝① 星雲の中、1＝② 視野、2＝③ 全天、3＝④ 銀河の外（間は連続）。L・B＝向き（銀河座標。度）
const cam = { z: 1, L: 209, B: -19, tgt: NEB[0], roll: 0 },
  // ph：drift（流す）→ lock（照準）→ 写真あり：in → dwell → out ／ 写真なし：mark → resume → drift。pz＝写真の大きさと濃さ（0〜1）
  tour = { ph: 'drift', t0: 0, at: null, last: null, lockT0: -1, pz: 0, dz: 0, endT: -1e9, list: [], day: '' },
  man = { until: -1, lev: -1, dateOff: 0, dateUntil: -1, drag: false },
  field = starField();

/* 今日の太陽から 50° 以上離れた星雲・惑星・月（反応する相手。写真の有無を問わない）。星雲は 1 日に 1 回、惑星と月は毎回決める */
function tourList(ms) {
  const day = new Date(ms).toDateString(),
    [sr, sd] = sunEq(ms);
  if (tour.day !== day) {
    tour.day = day;
    tour.list = [...NEB, ...MARK].filter(n => sep(n.ra, n.de, sr, sd) >= SUN_AVOID);
  }
  return [...tour.list, ...BODY.filter(n => sep(n.ra, n.de, sr, sd) >= SUN_AVOID)];
}
/* 流れの先（L が減る向き）にある次の星雲と、そこまでの角度（度） */
const ahead = n => (((cam.L - n.l) % 360) + 360) % 360;
function nextOf(list) {
  let best = null,
    bd = 1e9;
  for (const n of list) {
    if (n === tour.last) continue;
    const d = ahead(n);
    if (d < bd) [best, bd] = [n, d];
  }
  return [best, bd];
}

/* 始まる場所は毎回ちがう（2026-12-14 作者「いつも同じ所から始まる。ランダムにして、いろんな星雲を見られるように」）。
   今日向けられる写真のある星雲・惑星・月から 1 つ選び、その少し手前（流れの上手。L が大きい側）から流し始める */
{
  const list = tourList(Date.now()).filter(hasPhoto);
  if (list.length) {
    const n = list[Math.floor(Math.random() * list.length)];
    cam.L = (n.l + 6 + Math.random() * 14) % 360;
    cam.B = n.b;
    cam.tgt = n;
  }
}

/* 写真がちょうど窓を覆う視野（横。度） */
function photoFov(n, w, h) {
  const fw = n.fov[0] / 60,
    fh = n.fov[1] / 60;
  return Math.min(fw, (fh * w) / h) * 0.96;
}
/* z（0〜2）→ 視野（横。度） */
function fovOf(z, w, h) {
  if (z <= 1) return Math.exp(Math.log(photoFov(cam.tgt, w, h)) + (Math.log(FOV2) - Math.log(photoFov(cam.tgt, w, h))) * z);
  return Math.exp(Math.log(FOV2) + (Math.log(360) - Math.log(FOV2)) * Math.min(1, z - 1));
}

/* 向かう先（goal）へ、速さの上限つきで近づける */
function approach(g, dt, w, h) {
  const k = 1 - Math.exp(-dt * 0.9),
    dz = g.z - cam.z;
  cam.z += clamp(dz * k, -0.16 * dt, 0.16 * dt);
  if (Math.abs(dz) < 1e-4) cam.z = g.z;
  const fov = fovOf(Math.min(2, cam.z), w, h),
    vmax = Math.max(0.002, fov * 0.12) * dt, // 動く速さは視野に比例（寄っているときはゆっくり）
    a = dl(g.L, cam.L),
    b = g.B - cam.B;
  cam.L = (cam.L + clamp(a * k * 1.6, -vmax, vmax) + 360) % 360;
  cam.B += clamp(b * k * 1.6, -vmax, vmax);
  return Math.abs(a) < fov * 0.002 + 1e-4 && Math.abs(b) < fov * 0.002 + 1e-4 && Math.abs(cam.z - g.z) < 0.004;
}

/* 自動の巡り方（と、帯で選んだ段）。今の goal を返す */
function goal(now, dt, sunAway) {
  const list = tourList(Date.now());
  if (now < man.until) {
    if (man.lev === 0) return { z: 0, L: cam.tgt.l, B: cam.tgt.b, inside: true };
    return { z: man.lev, L: man.L != null ? man.L : cam.L, B: man.lev >= 2 ? 0 : man.B != null ? man.B : cam.B };
  }
  if (man.until > 0) {
    // 帯の操作が終わった：視野へ戻ってから次の星雲へ
    man.until = -1;
    man.lev = -1;
    man.L = man.B = null;
    if (tour.at && ['lock', 'mark', 'in', 'dwell', 'out'].includes(tour.ph)) [tour.last, tour.endT] = [tour.at, now]; // 見ていた途中の星雲は見送る
    tour.ph = 'back';
    tour.pz = tour.dz = 0; // 写真の寄りも最初から
  }
  const tg = tour.at || cam.tgt,
    t = now - tour.t0,
    P = CFG.hbNeb,
    cpu = P.cpu ? clamp((D.cpuSlow || 0) / 100, 0, 1) : 0,
    dwell = Math.max(0, +P.hold || 0) * (1 - 0.6 * cpu); // CPU につなぐときは、CPU が高いほど星雲の中は短く
  switch (tour.ph) {
    case 'drift': {
      // 右から左へ空を流す（向きは右へ＝L が減る）。今日の太陽から 50° 以内は早送り
      const [n, d] = nextOf(list);
      cam.L = (cam.L - clamp(+P.drift || 0.2, 0.02, 3) * (sunAway < SUN_AVOID ? 3 : 1) * dt + 360) % 360;
      // 高さは、次の星雲の 60° 手前からその高さへ、ゆるく寄せる（遠いうちは天の川の上）
      const bg = n ? n.b * ease(clamp(1 - (d - 3) / 60, 0, 1)) : 0;
      cam.B += (bg - cam.B) * (1 - Math.exp(-dt * 0.12));
      if (n && d < 0.4 && now - tour.endT < (+P.gap || 0))
        tour.last = n; // 間隔がまだ：この星雲は見送る
      else if (n && d < 0.4) {
        tour.at = n;
        tour.lockT0 = now;
        tour.ph = 'lock';
        tour.t0 = now;
        if (hasPhoto(n)) cam.tgt = n;
      }
      return { z: 1, L: cam.L, B: cam.B };
    }
    case 'lock':
      // 照準：真ん中に合わせて止まる（ピピッ）
      return { z: 1, L: tg.l, B: tg.b, next: hasPhoto(tg) ? 'in' : 'mark', minT: LOCK_MIN };
    case 'mark':
      if (t > MARK_HOLD) tour.ph = 'resume';
      return { z: 1, L: tg.l, B: tg.b };
    case 'resume':
      tour.last = tg;
      tour.endT = now;
      tour.ph = 'drift';
      tour.lockT0 = -1;
      return { z: 1, L: cam.L, B: cam.B };
    // 空（視野）は動かさず、写真だけが空の向こうから大きくなって空と入れ替わる（拡大した空は粗くなるため。回さない）
    case 'in': {
      const fin = Math.max(0.1, +P.fin || 0.1);
      tour.pz = clamp(t / fin, 0, 1);
      if (t >= fin) [tour.ph, tour.t0] = ['dwell', now];
      return { z: 1, L: tg.l, B: tg.b };
    }
    case 'dwell':
      tour.pz = 1;
      tour.dz = dwell > 0 ? clamp(t / dwell, 0, 1) : 1; // 見せているあいだ、ほんの少しずつ寄る
      if (t >= dwell) [tour.ph, tour.t0] = ['out', now];
      return { z: 1, L: tg.l, B: tg.b };
    case 'out': {
      // 縮みながら薄くなり、空が濃くなっていく
      const fout = Math.max(0.1, +P.fout || 0.1);
      tour.pz = 1 - clamp(t / fout, 0, 1);
      if (t >= fout) [tour.ph, tour.t0, tour.pz, tour.dz] = ['resume', now, 0, 0];
      return { z: 1, L: tg.l, B: tg.b };
    }
    default:
      // back：帯の操作のあと、視野まで戻してから流れを続ける
      tour.lockT0 = -1;
      return { z: 1, L: cam.L, B: cam.B, next: 'drift' };
  }
}

const dateStr = ms => new Date(ms).toLocaleDateString(lang() === 'en' ? 'en-US' : 'ja-JP'); // 画面の言語に合わせる

/* ---------- 帯の操作（07 の canvas の上のマウス。描いたときの変換を覚えて戻す） ---------- */
const ptr = { cv: null, inv: null, x: -1, y: -1, in: false, down: false };
export const hubbleState = { cam, tour, man }; // 確かめ用
const strip = { x0: 0, x1: 0, r1: [0, 0], r2: [0, 0], zone: [0, 0], hv: 0, w: 0, h: 0 };
function toLocal(e) {
  const cv = ptr.cv;
  if (!cv || !ptr.inv) return null;
  const b = cv.getBoundingClientRect();
  if (b.width < 1 || b.height < 1) return null;
  return ptr.inv.transformPoint(new DOMPoint(((e.clientX - b.left) * cv.width) / b.width, ((e.clientY - b.top) * cv.height) / b.height));
}
function stripAct(q, first) {
  const { x0, x1, r1, r2 } = strip,
    u = clamp((q.x - x0) / (x1 - x0), 0, 1),
    now = performance.now() / 1000;
  if (q.y >= r1[0] - 3 && q.y <= r1[1] + 1 && first) {
    // 上の段：寄り引きの段
    man.lev = clamp(Math.floor(u * 4), 0, 3);
    man.until = now + HOLD;
    if (man.lev === 0) {
      let best = null,
        bd = 1e9;
      for (const n of [...NEB, ...BODY]) {
        const d = sep(n.l, n.b, cam.L, cam.B);
        if (d < bd) [best, bd] = [n, d];
      }
      cam.tgt = best;
    }
    return true;
  }
  if (q.y >= r2[0] - 1 && q.y <= r2[1] + 3) {
    if (cam.z < 1.5) {
      // 下の段（① ②）：押した方向へ回る
      if (!first) return true;
      man.lev = Math.max(1, Math.round(Math.min(cam.z, 1)));
      man.L = (180 - u * 360 + 360) % 360;
      man.B = 0;
      man.until = now + HOLD;
    } else {
      // 下の段（③ ④）：1 年の日付
      man.dateOff = Math.round(u * 364);
      man.dateUntil = now + HOLD;
      man.until = Math.max(man.until, now + HOLD);
      if (man.lev < 2) man.lev = Math.round(clamp(cam.z, 2, 3));
    }
    return true;
  }
  return false;
}
if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointermove',
    e => {
      if (!ptr.cv || e.target !== ptr.cv) return void (ptr.in = false);
      const q = toLocal(e);
      if (!q) return;
      Object.assign(ptr, { x: q.x, y: q.y, in: true });
      if (ptr.down && cam.z >= 1.5) stripAct(q, false);
    },
    true
  );
  document.addEventListener(
    'pointerdown',
    e => {
      if (CFG.theme !== 'space' || !ptr.cv || e.target !== ptr.cv || e.button !== 0) return;
      const q = toLocal(e);
      if (q && stripAct(q, true)) {
        ptr.down = true;
        e.stopPropagation();
      }
    },
    true
  );
  document.addEventListener('pointerup', () => (ptr.down = false), true);
  // 1〜4 のキーでも段を選べる（帯の上の段と同じ。2 分さわらなければ自動に戻る）
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return; // Ctrl+1 などはブラウザの操作
    if (CFG.theme !== 'space' || (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName))) return;
    const n = '1234'.indexOf(e.key);
    if (n < 0 || strip.x1 <= strip.x0) return; // 帯がまだ描かれていない（0 で割って NaN になる）
    const x = strip.x0 + ((n + 0.5) / 4) * (strip.x1 - strip.x0);
    stripAct({ x, y: (strip.r1[0] + strip.r1[1]) / 2 }, true);
  });
  document.addEventListener('themechange', () => {
    ptr.in = false;
    if (ptr.cv && ptr.cv.style.cursor === 'pointer') ptr.cv.style.cursor = '';
  });
}

/* ---------- 空を描く ---------- */
/* 天の川パノラマの見えている所だけを描く（今の変換は、窓の真ん中＝向き (L, B)・回転済み。kx・k＝1 度あたりの画素） */
function drawSky(im, L, B, k, kx, R) {
  const W = im.width,
    H = im.height,
    lc = dl(L, 0),
    Rl = Math.min(180, R / Math.max(0.05, Math.cos(B * D2R))),
    xa = ((180 - (lc + Rl)) / 360) * W,
    xb = ((180 - (lc - Rl)) / 360) * W,
    va = clamp(((90 - (B + R)) / 180) * H, 0, H),
    vb = clamp(((90 - (B - R)) / 180) * H, 0, H);
  if (vb - va < 0.5) return;
  const Y = v => ((v / H) * 180 - 90 + B) * k;
  for (let n = -1; n <= 1; n++) {
    const u0 = Math.max(xa, n * W),
      u1 = Math.min(xb, (n + 1) * W);
    if (u1 - u0 < 0.5) continue;
    const X = u => ((u / W) * 360 - 180 + lc) * kx;
    ctx.drawImage(im, u0 - n * W, va, u1 - u0, vb - va, X(u0), Y(va), X(u1) - X(u0), Y(vb) - Y(va));
  }
}

/* 文を幅 maxW（画素）で折り返す。空白があれば語の切れ目で、無ければ（日本語）文字で、なるべく「、」「。」の後で切る */
function wrap(s, maxW, size) {
  const width = x => {
      const b = textBox(x, 0, 0, size);
      return b[2] - b[0] - 4;
    },
    words = /\s/.test(s) ? s.split(/(?<=\s)/) : [...s],
    out = [];
  let cur = '';
  for (const wd of words) {
    if (cur && width(cur + wd) > maxW) {
      const k = Math.max(cur.lastIndexOf('、'), cur.lastIndexOf('。'));
      if (!/\s/.test(s) && k > cur.length * 0.6) {
        out.push(cur.slice(0, k + 1));
        cur = cur.slice(k + 1) + wd;
      } else {
        out.push(cur.trimEnd());
        cur = wd.trimStart();
      }
    } else cur += wd;
  }
  if (cur) out.push(cur.trimEnd());
  return out;
}

/* 銀河座標 → 今のカメラの画面（回転前の、窓の真ん中からの画素） */
const proj = (l, b, L, B, k, kx) => [-dl(l, L) * kx, -(b - B) * k];

function d07(w, h, now, dt) {
  pal();
  ctx.fillStyle = '#010205';
  ctx.fillRect(0, 0, w, h);
  ptr.cv = ctx.canvas;
  try {
    ptr.inv = ctx.getTransform().inverse();
  } catch (_) {
    ptr.inv = null;
  }
  dt = Math.min(0.1, dt || 0);

  // 今日の太陽（③ ④ は帯で選んだ日）
  const nowS = performance.now() / 1000;
  if (man.dateUntil > 0 && nowS > man.dateUntil) [man.dateOff, man.dateUntil] = [0, -1];
  const ms = Date.now() + (cam.z >= 1.5 ? man.dateOff * 864e5 : 0);
  updateBodies(ms); // 惑星と月（③ ④ は帯で選んだ日）
  const [sr, sd] = sunEq(ms),
    [sl, sb] = eq2gal(sr, sd),
    sunAway = sep(cam.L, cam.B, sl, sb); // 見ている真ん中と太陽の角度

  // 向かう先へ動かす
  const g = goal(now, dt, sunAway);
  if (approach(g, dt, w, h) && g.next && now - tour.t0 >= (g.minT || 0)) [tour.ph, tour.t0] = [g.next, now];
  // 自動のときの、写真の濃さ（pA）。空とプロセスの印は 1 - pA
  const auto = now >= man.until, // 自動で流している（帯を押していない）
    pin = auto && ['in', 'dwell', 'out'].includes(tour.ph) && hasPhoto(tour.at),
    pA = pin ? ease(tour.pz) : 0;
  const z = cam.z,
    zs = Math.min(2, z),
    fov = fovOf(zs, w, h) * (g.inside && g.zoom != null ? 1 - 0.22 * g.zoom : 1),
    k = w / fov,
    kx = k * Math.cos(cam.B * D2R),
    cx = w / 2,
    cy = h / 2,
    R = Math.hypot(w, h) / 2 / k + 1,
    roll = (z < 1 ? ease(1 - z) : 0) * -cam.tgt.spin, // 帯で ① を選んだときだけ、写真がまっすぐになるようカメラを回す（自動では回さない）
    gA = clamp(z - 2, 0, 1); // ④ 銀河の外の濃さ

  // ---- 空と写真（回転したカメラの中） ----
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(roll);
  if (gA < 1 && IMG.sky && fov > 3) {
    ctx.globalAlpha = (1 - gA) * (1 - pA) * clamp((Math.log(fov) - Math.log(3)) / (Math.log(20) - Math.log(3)), 0, 1); // 寄ると写真の粒が粗くなるので、視野 20° から 3° の間で消す
    ctx.imageSmoothingQuality = 'high';
    drawSky(IMG.sky, cam.L, cam.B, k, kx, R);
    ctx.globalAlpha = 1;
  }
  if (gA < 1)
    for (const n of NEB) {
      const im = IMG[n.id];
      if (!im) continue;
      const pw = (n.fov[0] / 60) * kx,
        ph = (n.fov[1] / 60) * k,
        [x, y] = proj(n.l, n.b, cam.L, cam.B, k, kx);
      if (pw < 2 || Math.abs(x) > R * kx + pw || Math.abs(y) > R * k + ph) continue;
      if (pin && n === tour.at) continue; // 自動で寄っている星雲は下で描く（save の前に飛ばす。後ろで飛ばすと restore がずれ、寄る写真が窓の半分ずれた）
      ctx.save();
      ctx.globalAlpha = (1 - gA) * clamp((pw - 2) / 30, 0, 1);
      ctx.translate(x, y);
      ctx.rotate(n.spin);
      ctx.drawImage(im, -pw / 2, -ph / 2, pw, ph);
      ctx.restore();
    }
  ctx.restore();

  // ---- 自動で寄る写真：本当の場所・大きさから、窓を覆う大きさまで拡大しながら濃くなる（回さない） ----
  if (pin && IMG[tour.at.id]) {
    const n = tour.at,
      e = ease(tour.pz),
      pw0 = Math.max(0.5, (n.fov[0] / 60) * kx),
      ph0 = Math.max(0.5, (n.fov[1] / 60) * k),
      cover = n.disc ? Math.min(w / pw0, (h - 70) / ph0) * 0.92 : Math.max(w / pw0, h / ph0) * 1.02, // 惑星は円盤が切れないよう窓に収める（星雲と月は窓を覆う）
      sc = Math.exp(Math.log(cover) * e) * (1 + 0.08 * ease(tour.dz || 0)),
      [x0, y0] = proj(n.l, n.b, cam.L, cam.B, k, kx);
    ctx.save();
    ctx.globalAlpha = pA;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(IMG[n.id], cx + x0 * (1 - e) - (pw0 * sc) / 2, cy + y0 * (1 - e) - (ph0 * sc) / 2, pw0 * sc, ph0 * sc);
    ctx.restore();
  }

  // ---- ④ 銀河の外 ----
  const noGo = [],
    block = [],
    credits = [];
  if (gA > 0 && IMG.galaxy) {
    const S = Math.min(w, h - 60) * (0.92 + 0.08 * gA),
      gx = cx - S / 2,
      gy = (h - 50) / 2 - S / 2 + 6,
      sx = gx + GALAXY.sunX * S,
      sy = gy + GALAXY.sunY * S,
      pk = (GALAXY.kpc * S) / LY_PER_KPC; // 1 光年あたりの画素
    ctx.globalAlpha = gA;
    ctx.drawImage(IMG.galaxy, gx, gy, S, S);
    // 見ている方向の扇（② の視野。上＝銀河の中心、左＝l 90°）
    const a0 = -Math.PI / 2 - cam.L * D2R;
    ctx.fillStyle = rgba(C.base, 0.16);
    ctx.strokeStyle = rgba(C.base, 0.6);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.arc(sx, sy, S * 0.3, a0 - (FOV2 / 2) * D2R, a0 + (FOV2 / 2) * D2R);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 太陽から 50° 以内（向けない）の向き
    const as = -Math.PI / 2 - sl * D2R;
    ctx.strokeStyle = 'rgba(255,240,190,.5)';
    ctx.beginPath();
    ctx.arc(sx, sy, S * 0.12, as - SUN_AVOID * D2R, as + SUN_AVOID * D2R);
    ctx.stroke();
    // 星雲（本当の方向と距離）
    for (const n of [...NEB, ...MARK]) {
      const x = sx - Math.sin(n.l * D2R) * n.ly * pk,
        y = sy - Math.cos(n.l * D2R) * n.ly * pk;
      ctx.fillStyle = 'rgba(255,170,210,.95)';
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = '#fff2b0';
    ctx.beginPath();
    ctx.arc(sx, sy, 3.5, 0, 7);
    ctx.fill();
    label(tr('太陽（地球・ハッブル）'), sx + 8, sy + 16, rgba([255, 242, 176], 0.9 * gA), 11);
    label(tr('銀河の中心まで 約 26,000 光年'), gx + GALAXY.cx * S + 10, gy + GALAXY.cy * S, rgba(C.hi, 0.7 * gA), 10);
    ctx.globalAlpha = 1;
    credits.push(GALAXY_CREDIT);
  }

  // ---- 事実の印（② ③：星雲の場所と名前・太陽と向けない範囲） ----
  const mA = clamp((z - 0.55) / 0.4, 0, 1) * (1 - gA) * (1 - pA);
  if (mA > 0) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(roll);
    // 太陽から 50° の小円（ハッブルが向けない範囲）
    ctx.strokeStyle = `rgba(255,240,190,${(0.55 * mA).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    let px = null;
    for (const [l, b] of smallCircle(sl, sb, SUN_AVOID, 120)) {
      const [x, y] = proj(l, b, cam.L, cam.B, k, kx);
      if (px != null && Math.abs(x - px) < w * 0.5) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      px = x;
    }
    ctx.stroke();
    const [ux, uy] = proj(sl, sb, cam.L, cam.B, k, kx);
    ctx.fillStyle = `rgba(255,242,176,${mA.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(ux, uy, 5, 0, 7);
    ctx.fill();
    ctx.restore();
    const at = (l, b) => {
      const [x, y] = proj(l, b, cam.L, cam.B, k, kx),
        c = Math.cos(roll),
        s = Math.sin(roll);
      return [cx + x * c - y * s, cy + x * s + y * c];
    };
    const [usx, usy] = at(sl, sb);
    if (usx > 0 && usx < w && usy > 0 && usy < h) {
      const tx = z >= 1.5 && man.dateOff ? tr('太陽（{d}）', { d: dateStr(ms) }) : tr('太陽');
      label(tx, usx + 9, usy + 4, rgba([255, 242, 176], 0.9 * mA), 10);
      label(tr('ここから 50° 以内は向けない'), usx + 9, usy + 17, rgba([255, 242, 176], 0.6 * mA), 9);
    }
    // 月（今の満ち欠け。大きさは本当の見かけの大きさ、小さすぎるときは 2.5 画素）
    const mo = BODY[0],
      [mx, my] = at(mo.cl, mo.cb);
    if (mx > -20 && mx < w + 20 && my > -20 && my < h + 20) {
      const [px, py] = at(...towardSun(mo, sr, sd));
      moonDisc(mx, my, Math.max(2.5, (mo.diam / 7200) * k), Math.atan2(py - my, px - mx), sep(mo.ra, mo.de, sr, sd), mA);
    }
    for (const n of [...NEB, ...MARK, ...BODY]) {
      const [x, y] = at(n.cl != null ? n.cl : n.l, n.cl != null ? n.cb : n.b);
      if (x < 8 || x > w - 8 || y < 8 || y > h - 70) continue;
      const bad = sep(n.ra, n.de, sr, sd) < SUN_AVOID,
        photo = hasPhoto(n),
        body = n.cl != null,
        al = mA * (bad ? 0.45 : 0.95);
      ctx.strokeStyle = body ? rgba([255, 236, 190], al) : rgba([255, 190, 220], al);
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (body) {
        // 惑星：小さな点と輪（月は円盤を上で描いたので輪だけ）
        ctx.arc(x, y, n.id === 'moon' ? Math.max(6, (n.diam / 7200) * k + 4) : 5, 0, 7);
        if (n.id !== 'moon') {
          ctx.stroke();
          ctx.fillStyle = rgba([255, 236, 190], al);
          ctx.beginPath();
          ctx.arc(x, y, 1.6, 0, 7);
          ctx.fill();
          ctx.beginPath();
        }
      } else if (photo) ctx.rect(x - 5, y - 5, 10, 10);
      else ctx.arc(x, y, 4, 0, 7);
      ctx.stroke();
      if (auto) continue; // 自動で流しているときは、名前は照準を合わせた星雲だけ（重ならないように）
      const t1 = tr(n.name),
        t2 = distTxt(n) + (bad ? tr('・今は向けない') : '');
      label(t1, x + 9, y - 3, rgba([232, 240, 255], al), 10);
      label(t2, x + 9, y + 9, rgba([190, 205, 230], al * 0.8), 9);
      noGo.push(textBox(t1, x + 9, y - 3, 10), textBox(t2, x + 9, y + 9, 9));
    }
    // 照準（ピピッ）：角が閉じて 2 回またたき、名前と距離を 1 文字ずつ打ち出す
    const n = tour.at;
    if (auto && n && tour.lockT0 >= 0) {
      const [x, y] = at(n.l, n.b),
        t = now - tour.lockT0,
        r = 16 + 34 * (1 - ease(clamp(t / 0.35, 0, 1))),
        blink = (t > 0.38 && t < 0.48) || (t > 0.58 && t < 0.68),
        a = mA * (blink ? 0.15 : 1) * clamp(t / 0.1, 0, 1),
        c = 7;
      ctx.strokeStyle = rgba(C.hi, a);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ]) {
        ctx.moveTo(x + sx * r, y + sy * (r - c));
        ctx.lineTo(x + sx * r, y + sy * r);
        ctx.lineTo(x + sx * (r - c), y + sy * r);
      }
      ctx.stroke();
      const bad = sep(n.ra, n.de, sr, sd) < SUN_AVOID,
        s1 = tr(n.name),
        s2 = distTxt(n) + (hasPhoto(n) ? ' · ' + tr('ハッブルの写真あり') : '') + (bad ? tr('・今は向けない') : ''),
        k1 = Math.max(0, Math.floor((t - 0.5) * 16)),
        k2 = Math.max(0, Math.floor((t - 0.5) * 16 - [...s1].length - 3)),
        tx = x + 26,
        al = mA;
      if (k1 > 0) label([...s1].slice(0, k1).join(''), tx, y - 3, rgba([232, 240, 255], al), 12);
      if (k2 > 0) label([...s2].slice(0, k2).join(''), tx, y + 12, rgba([190, 205, 230], al * 0.85), 10);
      noGo.push(textBox(s1, tx, y - 3, 12), textBox(s2, tx, y + 12, 10));
    }
  }
  // 視野がハッブルの向けない範囲（今日の太陽から 50° 以内）にあるあいだは空を暗くする（早送り中）
  const zoneA = clamp((SUN_AVOID + 4 - sunAway) / 8, 0, 1) * clamp(1.6 - z, 0, 1) * (1 - gA);
  if (zoneA > 0) {
    ctx.fillStyle = `rgba(0,0,0,${(0.4 * zoneA).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
    const s = tr('ハッブルが向けない範囲（今日の太陽から 50° 以内）· 早送り');
    label(s, w / 2, 44, rgba([255, 242, 176], 0.75 * zoneA), 11, 'center');
    noGo.push(textBox(s, w / 2, 44, 11, 'center'));
  }

  // ---- ① 写真の名札 ----
  const iA = Math.max(clamp((0.5 - z) / 0.3, 0, 1), pin ? clamp((tour.pz - 0.5) / 0.4, 0, 1) : 0);
  if (iA > 0) {
    // 左下に、名前・距離と視野・豆知識（12-14 作者の案。右端はプロセスの名札とクレジットがあるので左下）。豆知識は窓の幅の半分で折り返す
    const n = pin ? tour.at : cam.tgt,
      t1 = n.cat ? `${tr(n.name)}  ${n.cat}` : tr(n.name),
      t2 = n.ly
        ? tr('{ly} 光年 · 視野 {a}′×{b}′ · ハッブルの写真', { ly: fmtLy(n.ly), a: n.fov[0], b: n.fov[1] })
        : n.id === 'moon'
          ? tr('地球から {d} · 写真の幅 約 {k} km · ハッブルの写真（{y} 年）', { d: distTxt(n), k: n.photoKm[0], y: n.year })
          : tr('地球から {d} · 見かけの大きさ {s}″ · ハッブルの写真（{y} 年）', { d: distTxt(n), s: n.diam.toFixed(1), y: n.year }),
      fl = n.fact ? wrap(tr(n.fact), Math.min(w * 0.5, 440), 11) : [],
      xr = 14,
      yb = h - 60,
      y0 = yb - fl.length * 15 - 17,
      bx = [textBox(t1, xr, y0, 13, 'left', true), textBox(t2, xr, y0 + 17, 10)];
    // 明るい写真（月など）の上でも読めるよう、文字の後ろに薄い影を敷く
    {
      const all = [...bx, ...fl.map((x, i) => textBox(x, xr, yb - (fl.length - 1 - i) * 15, 11))],
        x1 = Math.max(...all.map(b => b[2])) + 10,
        y1 = Math.min(...all.map(b => b[1])) - 8;
      const gr = ctx.createLinearGradient(0, 0, x1, 0);
      gr.addColorStop(0, `rgba(0,0,0,${(0.55 * iA).toFixed(3)})`);
      gr.addColorStop(0.75, `rgba(0,0,0,${(0.4 * iA).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, y1, x1, yb + 8 - y1);
    }
    label(t1, xr, y0, rgba(C.hi, 0.95 * iA), 13, 'left', true);
    label(t2, xr, y0 + 17, rgba(C.hi, 0.7 * iA), 10);
    fl.forEach((s, i) => {
      label(s, xr, yb - (fl.length - 1 - i) * 15, rgba([232, 240, 255], 0.85 * iA), 11);
      bx.push(textBox(s, xr, yb - (fl.length - 1 - i) * 15, 11));
    });
    noGo.push(...bx);
    block.push(...bx);
  }
  if (gA < 1) {
    if (iA > 0.2) credits.unshift((pin ? tour.at : cam.tgt).credit);
    credits.push(SKY_CREDIT);
  }

  // ---- 下の 2 段の帯 ----
  drawStrip(w, h, now, dt, fov, sl, ms);
  const cr = 'Credit: ' + credits.join(' · '),
    cy0 = strip.r1[0] - 8;
  label(cr, w - 12, cy0, rgba(C.hi, 0.45), 9, 'right');
  noGo.push(textBox(cr, w - 12, cy0, 9, 'right'), [0, strip.zone[0] - 4, w, h]);
  block.push(textBox(cr, w - 12, cy0, 9, 'right'), [0, strip.zone[0], w, strip.zone[1]]);

  // ---- プロセスの星（MOON と同じ） ----
  const legItems = [
    '空＝ESO の天の川の写真（銀河座標）',
    '星雲の位置・距離・写真の向き＝星表とハッブルの記録',
    '太陽と 50° の輪＝日付から計算（ハッブルは向けない）',
    '惑星と月＝日付から計算した位置（地球の中心から見た位置）・写真はハッブル',
    '明るい星＝CPU の多い上位6',
    '小さな星＝ほかのプロセス（大きさ＝メモリ、明るさ＝CPU）',
    'またたき＝処理の切り替え',
    '端の点＝通信先',
    '起動＝橙の輪、終了＝赤の輪'
  ];
  field(w, h, now, dt, { S: Math.min(w, h), R: 0, cx, cy, legItems, noGo, block });
}

/* 月の円盤から太陽の方へ 1° 進んだ所（銀河座標）。画面での明るい側の向きを決めるため */
function towardSun(mo, sr, sd) {
  const v = (ra, de) => [Math.cos(de * D2R) * Math.cos(ra * D2R), Math.cos(de * D2R) * Math.sin(ra * D2R), Math.sin(de * D2R)],
    m = v(mo.ra, mo.de),
    s = v(sr, sd),
    c = m[0] * s[0] + m[1] * s[1] + m[2] * s[2],
    d = s.map((x, i) => x - c * m[i]),
    dn = Math.hypot(...d) || 1,
    p = m.map((x, i) => x * Math.cos(D2R) + (d[i] / dn) * Math.sin(D2R));
  return eq2gal((Math.atan2(p[1], p[0]) / D2R + 360) % 360, Math.asin(Math.max(-1, Math.min(1, p[2]))) / D2R);
}

/* 月の円盤。ang＝明るい側の向き（画面。ラジアン）、elong＝太陽との角度（度。180° で満月） */
function moonDisc(x, y, r, ang, elong, a) {
  const ci = -Math.cos(elong * D2R); // 位相角の cos（地球の中心から見た近似）。1＝満月、-1＝新月
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = rgba([40, 44, 56], 0.9 * a);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, 7);
  ctx.fill();
  ctx.fillStyle = rgba([236, 232, 218], a);
  ctx.beginPath();
  ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
  if (ci > 0)
    ctx.ellipse(0, 0, ci * r, r, 0, Math.PI / 2, (3 * Math.PI) / 2, false); // 半分より明るい（影の境が暗い側へふくらむ）
  else ctx.ellipse(0, 0, Math.max(0.01, -ci * r), r, 0, Math.PI / 2, -Math.PI / 2, true); // 三日月
  ctx.fill();
  ctx.restore();
}

/* 下の 2 段の帯。ふだんは 3px の線 2 本、マウスを寄せると太くなって名前が出る */
function drawStrip(w, h, now, dt, fov, sl, ms) {
  const x0 = 12,
    x1 = w - 12,
    zone = [h - 64, h - 20],
    over = ptr.in && ptr.cv === ctx.canvas && ptr.y >= zone[0] && ptr.y <= zone[1] && ptr.x >= x0 - 6 && ptr.x <= x1 + 6;
  strip.hv += ((over || ptr.down ? 1 : 0) - strip.hv) * (1 - Math.exp(-(dt || 0.016) * 10));
  const e = strip.hv,
    th = 3 + 11 * e,
    y2 = h - 25 - th,
    y1 = y2 - 3 - th - 1 * e;
  Object.assign(strip, { x0, x1, r1: [y1, y1 + th], r2: [y2, y2 + th], zone });
  if (ptr.cv) ptr.cv.style.cursor = over ? 'pointer' : ptr.cv.style.cursor === 'pointer' ? '' : ptr.cv.style.cursor;
  const W = x1 - x0;
  // 上の段：寄り引き（4 つの段）
  ctx.fillStyle = 'rgba(14,26,42,.75)';
  ctx.fillRect(x0, y1, W, th);
  const pos = x0 + ((cam.z + 0.5) / 4) * W;
  ctx.fillStyle = rgba(C.base, 0.85);
  ctx.fillRect(pos - W / 8, y1, W / 4, th);
  if (e > 0.3)
    ['星雲', '視野', '全天', '銀河'].forEach((s, i) =>
      label(tr(s), x0 + ((i + 0.5) / 4) * W, y1 + th / 2 + 4, rgba(i === Math.round(cam.z) ? [6, 12, 20] : C.base, e), 10, 'center')
    );
  // 下の段：① ② は全天の中の向き、③ ④ は 1 年の日付
  const dA = clamp((cam.z - 1.3) / 0.4, 0, 1);
  if (dA < 1) {
    ctx.globalAlpha = 1 - dA;
    ctx.fillStyle = '#05070d';
    ctx.fillRect(x0, y2, W, th);
    if (IMG.sky) ctx.drawImage(IMG.sky, 0, 1200, IMG.sky.width, 600, x0, y2, W, th);
    const xl = l => x0 + ((180 - dl(l, 0)) / 360) * W,
      vw = Math.max(3, (fov / 360) * W),
      vx = xl(cam.L);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.strokeRect(vx - vw / 2, y2 - 0.5, vw, th + 1);
    if (vx - vw / 2 < x0) ctx.strokeRect(vx - vw / 2 + W, y2 - 0.5, vw, th + 1);
    if (vx + vw / 2 > x1) ctx.strokeRect(vx - vw / 2 - W, y2 - 0.5, vw, th + 1);
    ctx.fillStyle = '#fff2b0';
    ctx.beginPath();
    ctx.arc(xl(sl), y2 + th / 2, 1.5 + e, 0, 7);
    ctx.fill();
    if (e > 0.3)
      [
        [7, 'いて'],
        [80, 'はくちょう'],
        [118, 'カシオペヤ'],
        [205, 'オリオン'],
        [287, 'りゅうこつ']
      ].forEach(([l, s]) => label(tr(s), xl(l), y2 + th + 11, rgba(C.hi, 0.6 * e), 9, 'center'));
    ctx.globalAlpha = 1;
  }
  if (dA > 0) {
    ctx.globalAlpha = dA;
    ctx.fillStyle = 'rgba(14,26,42,.75)';
    ctx.fillRect(x0, y2, W, th);
    const t0 = new Date();
    for (let m = 1; m <= 12; m++) {
      const d = new Date(t0.getFullYear(), t0.getMonth() + m, 1),
        u = (d - t0) / 864e5 / 365;
      if (u > 1) break;
      ctx.fillStyle = rgba(C.base, 0.35);
      ctx.fillRect(x0 + u * W, y2, 1, th);
      if (e > 0.3) label(tr('{m}月', { m: d.getMonth() + 1 }), x0 + u * W + 3, y2 + th + 11, rgba(C.hi, 0.55 * e), 9);
    }
    const ux = x0 + (man.dateOff / 365) * W;
    ctx.fillStyle = '#fff2b0';
    ctx.fillRect(ux - 1.5, y2 - 1, 3, th + 2);
    if (e > 0.3) label(dateStr(ms), ux + 5, y2 + th / 2 + 4, rgba([255, 242, 176], e), 10);
    ctx.globalAlpha = 1;
  }
}

export default { '07': d07 };
