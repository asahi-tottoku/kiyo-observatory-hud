/* テーマ「深海ラボ」（ABYSS）：07＝発光クラゲ（傘の拍動の速さ＝PC 全体の CPU、傘の中＝CPU の値、触手＝CPU の多いプロセス上位8（長さ＝CPU）、
   まわりの 4 匹（奥 2・手前 2、いつも同じ）＝メモリの多いプロセス（足のゆらぎ・拍動＝CPU）、漂うプランクトン＝ほかのプロセス（大きさ＝メモリ）、のぼる泡＝処理の切り替え/s のふだんとの比、紫の線＝通信先）、
   10＝司令役の大クラゲと子の小クラゲ（触手の長さ＝その作業の進み。自己申告なので傘の縁は破線）、11＝水色の帯。
   参考は作者の見本画像（2026-11-29）。サンゴの橙・赤は注意・危険の色と紛れるので使わない */
import { loadFor } from '../core/themeload.js';
import { t as tr } from '../core/i18n.js';
import { CFG, FS } from '../core/config.js';
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import { mcol, hash } from '../core/util.js';
import { orbitFrame, orbitAt } from '../core/orbitdrag.js';
import {
  C,
  rgba,
  rng,
  off,
  sized,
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
  textBox,
  drift,
  SD,
  causeSpot,
  causeDraw
} from './kit.js';
import { tokenBars } from './space.js';
import {
  topPicker,
  pidSpots,
  startFits,
  sideLabels,
  extraNames,
  commLines,
  alarmTint,
  agentTag,
  agentTagBox,
  connectors,
  handoff,
  ctrlAround,
  orchName
} from './common5.js';

const GLOW = '#9ffcf0',
  VIOLET = '#b8a6ff';

/* ---------- クラゲの絵（2026-12-02 作者の画像。黒地を切り抜いて web/themes/abyss/*.webp に。紫は黄色の絵の色を回して左右反転） ----------
   L＝絵の寸法と、傘のいちばん幅の広い行（rim）・傘の上の端（top）・傘の中心の横位置（cx）・傘の幅（bw）。どれも絵の高さ・幅に対する割合。
   abyss/layout.json と同じ値（切り抜きを作り直したら合わせる） */
const JL = {
  white: { w: 385, h: 640, rim: 0.1891, top: 0.0109, cx: 0.5714, bw: 0.7844 },
  blue: { w: 321, h: 640, rim: 0.1625, top: 0.0063, cx: 0.5514, bw: 0.81 },
  green: { w: 359, h: 640, rim: 0.1969, top: 0.0078, cx: 0.5237, bw: 0.8858 },
  yellow: { w: 339, h: 640, rim: 0.1781, top: 0.0094, cx: 0.5678, bw: 0.8053 },
  purple: { w: 339, h: 640, rim: 0.1781, top: 0.0094, cx: 0.4292, bw: 0.8053 }
};
const JIMG = {},
  JBAD = new Set();
if (typeof Image !== 'undefined')
  for (const n of Object.keys(JL)) {
    const im = new Image();
    im.onload = () => {
      JIMG[n] = im;
      // 07 の小クラゲ用に、色の絵から白っぽい版も作る（形を変えるため。色は 07 の白にそろえる）
      if (n !== 'white')
        try {
          const c = off(im.width, im.height),
            g = c.getContext('2d');
          g.filter = 'grayscale(1) brightness(1.7) contrast(1.05)';
          g.drawImage(im, 0, 0);
          JIMG['g:' + n] = c;
        } catch (_) {}
    };
    im.onerror = () => JBAD.add(n);
    loadFor('abyss', im, new URL(`./abyss/${n}.webp`, import.meta.url).href);
  }
// 子のモデル → 絵（司令役はいつも白。「Opus S」＝Opus の子は黄色。知らないモデルは青）
const kidJelly = m =>
  ({ opus: 'yellow', haiku: 'green', sonnet: 'blue', fable: 'purple' })[String(m).split(' ')[0].toLowerCase()] || 'blue';
// 傘の幅が bwPx になる絵の高さ
const base = n => n.replace(/^(t:)?(g:)?/, ''); // 白っぽい版（g:〜）・水の色の版（t:〜）は元の絵と同じ寸法
const lay = n => JL[base(n)];
const jellyH = (n, bwPx) => bwPx / (lay(n).bw * (lay(n).w / lay(n).h));
// 形の違い（PID や名前から決める）：使う絵の形・左右の向き・横幅・足の揺れ方
function variant(key, names) {
  const v = hash('jv' + key);
  return {
    n: names[Math.floor(v * names.length) % names.length],
    flip: hash('jf' + key) < 0.5,
    wide: 0.86 + hash('jw' + key) * 0.3,
    sway: 0.8 + hash('js' + key) * 0.6
  };
}
/* 絵のクラゲを1匹描く。(x, y)＝傘のいちばん幅の広い所の真ん中、hp＝絵の高さ（px）。
   体：ゆらゆら（わずかな傾きと上下）、sq（0〜1）で傘が少し縮む（拍動）。
   足：横の細い帯に切って、傘より下ほど大きく、上から下へ伝わる波と、ゆっくり向きの変わる海流で横へずらす（飾りの動き）。
   reach（0〜1）：足を明るく見せる長さ（10 の進み。1＝全部）。その先も足は切らずに薄く描く（2026-12-02 作者「足が切れてる」）。
   戻り値：傘の半幅・傘の上の端と下の端の y（札や枠の位置に使う）。絵がまだ無いときは null */
// level（ラジアン）：絵の体の傾きを起こす角度（07 の大クラゲ。傘を水平にする）。起こすと足も回るので、
// 足の帯を横にずらして、足の真ん中の線（絵の中で下へ行くほど横へ lean だけずれる）が画面の真下を向くようにする
// 足の真ん中の線の傾き（下へ 1px 進むと横へ何 px か。白い絵の不透明度の重心で測った）。
// ほかの絵は、明るさで重みを付けた重心の傾きを白い絵と比べて割り出した（2026-12-02。紫は黄色の左右反転）
const LEAN = { white: -0.229, blue: -0.245, green: -0.071, yellow: -0.176, purple: 0.176 };
// 水の中の色の版（07 のまわりの 4 匹）：青く沈めて、白く光りすぎないように。形と透明なところは元のまま
function tinted(n) {
  const t = 't:' + n;
  if (!JIMG[t] && JIMG[n])
    try {
      const im = JIMG[n],
        c = off(im.width, im.height),
        g = c.getContext('2d');
      g.drawImage(im, 0, 0);
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = '#6fa6c6';
      g.fillRect(0, 0, im.width, im.height);
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(im, 0, 0);
      JIMG[t] = c;
    } catch (_) {
      return n;
    }
  return JIMG[t] ? t : n;
}
// bell（0〜1）：傘の明るさだけを下げる（絵は傘が足より明るいので、全体を同じトーンにそろえたいとき）
function jelly(n, x, y, hp, now, ph, { sq = 0, alpha = 1, reach = 1, sway = 1, flip = false, wide = 1, level = 0, bell = 1 } = {}) {
  const im = JIMG[n],
    L = lay(n),
    // 左右反転・横幅を変えたときも、回したあとで足の真ん中の線が真下を向くように
    straight = level ? ((flip ? -1 : 1) * Math.tan(level)) / wide - (LEAN[base(n)] || 0) : 0;
  if (!im || alpha <= 0) return im ? jellyBox(n, x, y, hp, wide, level) : null;
  const s = hp / L.h,
    dw = L.w * s,
    x0 = -L.cx * dw,
    y0 = -L.rim * hp,
    foot = L.rim + 0.07, // 傘の下の端（ここから下が足）
    cur = Math.sin(now * 0.07 + ph * 0.3) * 0.6 + Math.sin(now * 0.031 + 1.3) * 0.4, // ゆっくり巡る海流（-1〜1）
    amp = dw * 0.075 * sway,
    end = foot + (1 - foot) * Math.max(0, Math.min(1, reach)),
    N = Math.max(12, Math.min(48, Math.round(hp / 7)));
  ctx.save();
  ctx.translate(x, y + Math.sin(now * 0.37 + ph) * hp * 0.008);
  ctx.rotate(level + Math.sin(now * 0.23 + ph * 1.7) * 0.035 + cur * 0.02);
  ctx.scale((flip ? -1 : 1) * wide * (1 + 0.035 * sq), 1 - 0.05 * sq);
  for (let i = 0; i < N; i++) {
    const v0 = i / N,
      v1 = (i + 1) / N;
    const vm = (v0 + v1) / 2,
      f = Math.max(0, (vm - foot) / (1 - foot)),
      dx =
        amp *
          Math.pow(f, 1.5) *
          (Math.sin(now * 0.5 + ph - f * 3.6) * 0.55 + Math.sin(now * 0.29 + ph * 2.3 - f * 6.1) * 0.2 + cur * 0.55) +
        Math.max(0, vm - foot) * hp * straight,
      fadeK = reach < 1 ? 0.3 + 0.7 * Math.max(0, Math.min(1, (end - vm) / 0.08)) : 1,
      sy = v0 * L.h,
      sh = (v1 - v0) * L.h + (i < N - 1 ? 0.6 : 0); // 帯の継ぎ目が透けないよう、元の絵を少しだけ重ねる
    ctx.globalAlpha = alpha * fadeK * (bell < 1 ? bell + (1 - bell) * Math.max(0, Math.min(1, (vm - foot + 0.08) / 0.1)) : 1);
    ctx.drawImage(im, 0, sy, L.w, sh, x0 + dx, y0 + v0 * hp, dw, sh * s);
  }
  ctx.restore();
  return jellyBox(n, x, y, hp, wide, level);
}
// level で傾けたときは、傾いた傘が届く上下の端まで箱を広げる（名前の札が傘に重ならないように）
function jellyBox(n, x, y, hp, wide = 1, level = 0) {
  const L = lay(n),
    dw = (L.w * hp) / L.h,
    rx = (L.bw * dw * wide) / 2,
    tip = rx * Math.abs(Math.sin(level));
  return { rx, top: y - (L.rim - L.top) * hp * Math.cos(level) - tip, bot: y + 0.07 * hp + tip };
}
// 絵を読めなかったことを窓の下に小さく出す（黙ってクラゲが変わらないように）
function jellyFail(w, y) {
  if (JBAD.size) label('クラゲの絵を読めません（observatory を起動し直してください）', w / 2, y, C.warn, 11, 'center', true);
}
// 自己申告の印：傘の上に沿った破線（10。実測なら描かない）
function selfDash(x, b, col, al) {
  if (D.real) return;
  ctx.save();
  ctx.setLineDash(SD([5, 4]));
  ctx.strokeStyle = rgba(col, 0.75 * al);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(x, b.bot, b.rx * 1.12, (b.bot - b.top) * 1.08, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
// 傘の後ろの色の光（起動直後＝橙・失敗＝赤など。絵の色は変えずに、後ろから照らす）
function backGlow(x, y, r, col, a) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, 0.45 * a));
  g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

// 手前の水（07 の大クラゲ・10 の司令役の手前）：奥にいるものを青く沈め、海面からの光が少しだけ差す（飾り。2026-12-02 作者）。
// これより後に描くもの（小クラゲ・子・粒・文字）は手前の水の中にいるので沈めない。a＝濃さ
// haze＝[x, y, r]：奥のクラゲのまわりだけ、さらに青い水のもやをかける（白い絵は全体の幕だけでは沈まないので）
function farWater(w, h, now, s, a = 1, haze = null) {
  ctx.save();
  if (haze) {
    const [hx, hy, hr] = haze,
      f = ctx.createRadialGradient(hx, hy, 0, hx, hy, hr);
    f.addColorStop(0, `rgba(10,44,72,${0.42 * a})`);
    f.addColorStop(0.6, `rgba(6,32,56,${0.3 * a})`);
    f.addColorStop(1, 'rgba(6,32,56,0)');
    ctx.fillStyle = f;
    ctx.fillRect(hx - hr, hy - hr, hr * 2, hr * 2);
  }
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, `rgba(4,26,46,${0.36 * a})`);
  g.addColorStop(0.5, `rgba(1,13,28,${0.42 * a})`);
  g.addColorStop(1, `rgba(0,5,14,${0.48 * a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.16); // 海面の明るみ
  sky.addColorStop(0, `rgba(150,225,255,${0.06 * a})`);
  sky.addColorStop(1, 'rgba(150,225,255,0)');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h * 0.16);
  for (let i = 0; i < 4; i++) {
    // 斜めに差す光の筋。ゆっくり揺れ、明るさもわずかに揺らぐ
    const x = w * (0.16 + i * 0.23) + Math.sin(now * 0.05 + i * 1.7) * w * 0.03,
      lean = w * (0.07 + 0.02 * Math.sin(now * 0.033 + i)),
      len = h * (0.5 + 0.12 * ((i * 7) % 3)),
      tw = w * (0.012 + 0.008 * (i % 2)),
      bw = w * (0.08 + 0.03 * ((i * 5) % 3)),
      al = (0.03 + 0.016 * Math.sin(now * 0.27 + i * 2.1)) * a,
      gr = ctx.createLinearGradient(0, 0, 0, len);
    gr.addColorStop(0, `rgba(170,235,255,${al})`);
    gr.addColorStop(1, 'rgba(170,235,255,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(x - tw, 0);
    ctx.lineTo(x + tw, 0);
    ctx.lineTo(x + lean + bw, len);
    ctx.lineTo(x + lean - bw, len);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
// 透明感のある傘（07 と 10 で共用）。dashed＝自己申告の縁
/* 名前（太字 sz）が、半径 r の傘（ab07Bell の形。いちばん縮んだとき）の中の高さ r×0.25 の所に、ふちの線にかからずに入るか */
function bellRoom(t, r, sz) {
  const b = textBox(t, 0, -r * 0.25, sz, 'center', true),
    half = (b[2] - b[0]) / 2 - 2, // 文字の幅の半分（textBox の左右の余白 2px を除く）
    top = -r * 0.25 - sz * FS.k * 0.76, // 大文字の上の端（textBox の上は余白を含むので、文字そのものの高さで）
    rx = r * (1 - 0.055),
    ry = r * 0.72,
    // 傘の左のふち（ab07Bell の最初の曲線）で、高さ y のところの x
    edgeX = y => {
      for (let i = 0; i <= 48; i++) {
        const u = i / 48,
          v = 1 - u,
          py = 3 * v * v * u * (-ry * 1.05) + 3 * v * u * u * (-ry * 1.28) + u * u * u * (-ry * 1.22);
        if (py <= y) return v * v * v * -rx + 3 * v * v * u * (-rx * 1.02) + 3 * v * u * u * (-rx * 0.55);
      }
      return 0;
    };
  return -edgeX(top - 1.5) >= half + 1.5 && b[3] < ry * 0.05;
}
function ab07Bell(x, y, r, pulse, edge, alpha = 1, dashed = false) {
  const rx = r * (1 - 0.055 * pulse),
    ry = r * (0.72 + 0.07 * pulse);
  if (alpha <= 0) return { rx, ry };
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x - r * 0.2, y - ry * 0.55, r * 0.03, x, y - ry * 0.05, rx * 1.25);
  g.addColorStop(0, rgba('#ffffff', 0.38 * alpha));
  g.addColorStop(0.2, rgba('#a9faff', 0.34 * alpha));
  g.addColorStop(0.52, rgba(C.base, 0.2 * alpha));
  g.addColorStop(0.82, rgba(VIOLET, 0.14 * alpha));
  g.addColorStop(1, rgba(C.base, 0.025 * alpha));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - rx, y);
  ctx.bezierCurveTo(x - rx * 1.02, y - ry * 1.05, x - rx * 0.55, y - ry * 1.28, x, y - ry * 1.22);
  ctx.bezierCurveTo(x + rx * 0.58, y - ry * 1.27, x + rx * 1.02, y - ry * 1.02, x + rx, y);
  ctx.quadraticCurveTo(x + rx * 0.82, y + ry * 0.13, x + rx * 0.61, y + ry * 0.04);
  ctx.quadraticCurveTo(x + rx * 0.45, y + ry * 0.2, x + rx * 0.27, y + ry * 0.06);
  ctx.quadraticCurveTo(x, y + ry * 0.22, x - rx * 0.27, y + ry * 0.06);
  ctx.quadraticCurveTo(x - rx * 0.48, y + ry * 0.2, x - rx * 0.62, y + ry * 0.04);
  ctx.closePath();
  ctx.fill();
  if (dashed) ctx.setLineDash([5, 4]);
  ctx.strokeStyle = rgba(edge, 0.82 * alpha);
  ctx.lineWidth = Math.max(0.9, r * 0.012);
  ctx.shadowColor = rgba(edge, 0.8 * alpha);
  ctx.shadowBlur = Math.min(10, r * 0.1);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  // 傘の放射状の筋
  ctx.strokeStyle = rgba('#c9faff', 0.14 * alpha);
  ctx.lineWidth = Math.max(0.45, r * 0.004);
  for (let i = 0; i < 13; i++) {
    const u = (i / 12) * 2 - 1;
    ctx.beginPath();
    ctx.moveTo(x + u * rx * 0.12, y - ry * 0.86);
    ctx.quadraticCurveTo(x + u * rx * 0.55, y - ry * 0.52, x + u * rx * 0.92, y - ry * 0.015);
    ctx.stroke(); // 飾り: くらげの傘の筋
  }
  // 口腕のひだ。装飾的な本体ディテール
  ctx.strokeStyle = rgba(VIOLET, 0.4 * alpha);
  ctx.lineWidth = Math.max(0.8, r * 0.012);
  for (let i = 0; i < 5; i++) {
    const ox = (i - 2) * rx * 0.16;
    ctx.beginPath();
    ctx.moveTo(x + ox * 0.55, y + ry * 0.04);
    ctx.bezierCurveTo(x + ox, y + ry * 0.3, x + ox * 0.7, y + ry * 0.48, x + ox + Math.sin(i * 2.1) * r * 0.05, y + ry * 0.68);
    ctx.stroke();
  }
  ctx.restore();
  return { rx, ry };
}
// 先細りでゆっくり波打つ触手（07 と 10 で共用）
function ab07Tentacle(x, y, len, phase, now, color, alpha, width) {
  const pts = [];
  for (let i = 0; i <= 28; i++) {
    const f = i / 28,
      sway = (Math.sin(now * 0.8 + phase + f * 3.2) * 0.055 + Math.sin(now * 0.43 + phase * 1.7 + f * 5) * 0.025) * len * f;
    pts.push([x + sway + Math.sin(phase) * f * f * len * 0.08, y + len * f]);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.shadowBlur = 0;
  if (width > 1) {
    ctx.strokeStyle = rgba(color, alpha * 0.16);
    ctx.lineWidth = width * 3.2;
    ctx.beginPath();
    pts.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
    ctx.stroke();
  } // にじみ（1本の線で軽く）
  ctx.strokeStyle = rgba(color, alpha);
  for (let i = 0; i < pts.length - 1; i += 4) {
    ctx.lineWidth = Math.max(0.35, width * (1 - (0.88 * (i + 2)) / (pts.length - 1)));
    ctx.beginPath();
    ctx.moveTo(...pts[i]);
    for (let j = i + 1; j <= Math.min(i + 4, pts.length - 1); j++) ctx.lineTo(...pts[j]);
    ctx.stroke();
  } // 4区切りずつ細くする（線の数を減らして軽く）
  ctx.restore();
  return pts[pts.length - 1];
}

/* 下地：深い水・上から差す光・左右の岩の洞窟・底の光るサンゴ（飾り）。大きさが変わったときだけ作る */
function deep(w, h, seed) {
  const c = off(w, h),
    g = c.getContext('2d'),
    r = rng(seed);
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#031522'); // 前より暗い海（2026-12-02 作者「今までよりも暗い海」）
  bg.addColorStop(0.45, '#010a12');
  bg.addColorStop(1, '#000306');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const x = w * (0.3 + r() * 0.4),
      sp = w * (0.05 + r() * 0.08),
      gr = g.createLinearGradient(0, 0, 0, h * 0.8); // 光の筋
    gr.addColorStop(0, `rgba(150,240,255,${0.02 + r() * 0.025})`);
    gr.addColorStop(1, 'rgba(150,240,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(x - sp * 0.2, 0);
    g.lineTo(x + sp * 0.2, 0);
    g.lineTo(x + sp * (1 + r()), h * 0.8);
    g.lineTo(x - sp * (1 + r()), h * 0.8);
    g.closePath();
    g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  for (const side of [0, 1])
    for (let i = 0; i < 18; i++) {
      // 岩
      const y = r() * h,
        x = side ? w - r() * w * 0.12 : r() * w * 0.12,
        rad = (30 + r() * 70) * Math.max(0.5, Math.min(w, h) / 800),
        gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(5,20,22,.9)');
      gr.addColorStop(1, 'rgba(2,8,12,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, rad, 0, 7);
      g.fill();
    }
  g.globalCompositeOperation = 'lighter';
  const cols = ['120,255,200', '90,200,255', '150,140,255', '60,240,220'];
  for (let i = 0; i < w / 6; i++) {
    const x = r() * w,
      y = h - r() * r() * h * 0.22,
      col = cols[Math.floor(r() * cols.length)],
      rad = 1 + r() * 4; // サンゴの光
    g.fillStyle = `rgba(${col},${0.05 + r() * 0.15})`;
    g.beginPath();
    g.arc(x, y, rad, 0, 7);
    g.fill();
  }
  return c; // 白い浮遊物（マリンスノー）は d07 で毎フレーム、ゆっくり沈ませて描く
}
/* ---------- マリンスノー（飾り）を海流で流す（2026-11-30 夜 作者の指示「実際を調べて演算して」） ----------
   実際：マリンスノー（プランクトンの死骸などの粒）が沈む速さは 1 日に約 17〜100m（1 秒に 0.2〜1.2mm）。
   海の水平の流れは鉛直の流れより桁ちがいに速く、粒は沈みながら横へ何十〜何百 km も運ばれる。
   深海の流れは 1 秒に数 cm で、潮の流れ（約 12.42 時間で向きが巡る）と小さな渦が重なる。
   → 画面では「上から下へゆっくり降る（主）＋潮で横へ少しゆれる＋渦でゆらぐ」（2026-11-30 作者の選択「上から下へ降る」。前は左→右へ流れていた）。
   降る速さは潮の時計（実時刻）でわずかに強まったり弱まったりし、横の成分は潮とともに左右へ巡る。
   渦：流れの関数 ψ から u＝∂ψ/∂y、v＝−∂ψ/∂x で求める（湧き出しも吸い込みもない流れなので、粒が一か所に集まったり消えたりしない）。
   奥行き z：奥の粒ほど小さく暗く遅い（遠近）。画面の外へ出た粒は反対側から戻す */
// 窓ごとに粒を持つ（07 と 10 の両方に降らせる。2026-12-02 作者「マリンスノーが降り注ぐ」で数を約2倍・手前の粒を大きく）
const SNOW = new Map();
const EDDY = [
  [1.3, 0.9, 0.031, 0.0],
  [2.1, 1.7, -0.047, 1.7],
  [3.4, 2.6, 0.063, 4.1]
];
// 粒を動かし、奥の粒（z＜0.75）を描く。手前の粒は snowNear でクラゲの上に描く
function snowStep(id, w, h, s, dt) {
  const key = Math.round(w) + 'x' + Math.round(h),
    n = Math.round((w * h) / 1500);
  let snow = SNOW.get(id);
  if (!snow || snow.k !== key) {
    const r = rng(9173);
    snow = { k: key, p: Array.from({ length: n }, () => ({ x: r() * w, y: r() * h, z: 0.35 + 0.65 * r(), a: r() })) };
    SNOW.set(id, snow);
  }
  dt = Math.min(0.1, dt);
  const sc = Math.max(0.6, s),
    tide = (Date.now() / 3.6e6 / 12.42) * Math.PI * 2, // 潮の時計（実時刻）
    t = performance.now() / 1000,
    U = 1.5 * Math.sin(tide) * sc, // 潮の横の成分（左右へ巡る、1 秒に最大 1.5px）
    Vt = 1 * Math.cos(tide) * sc, // 潮で降る速さがわずかに変わる
    SINK = 7 * sc, // 降る速さ（主。1 秒に約 4〜10px）
    E = 3 * sc, // 渦の強さ（降る向きが逆にならない程度）
    L = Math.max(w, h);
  for (const q of snow.p) {
    // 渦（ψ＝Σ A sin(kx·x＋ωt＋φ)·sin(ky·y＋φ) の偏微分）
    let u = 0,
      v = 0;
    const X = (q.x / L) * Math.PI * 2,
      Y = (q.y / L) * Math.PI * 2;
    for (const [kx, ky, om, ph] of EDDY) {
      const sx = Math.sin(kx * X + om * t * 6 + ph),
        cx = Math.cos(kx * X + om * t * 6 + ph),
        sy = Math.sin(ky * Y + ph),
        cy = Math.cos(ky * Y + ph);
      u += (ky / kx) * sx * cy;
      v -= cx * sy;
    }
    q.x += (U + E * u * 0.5) * q.z * dt;
    q.y += (SINK * (0.6 + 0.8 * q.a) + Vt + E * v * 0.5) * q.z * dt;
    if (q.x > w + 4) q.x -= w + 8;
    else if (q.x < -4) q.x += w + 8;
    if (q.y > h + 4) q.y -= h + 8;
    else if (q.y < -4) q.y += h + 8;
    if (q.z >= 0.75) continue;
    const sz = q.z > 0.6 ? 1.2 : 0.9;
    ctx.fillStyle = `rgba(200,240,250,${(0.07 + q.a * 0.25) * (0.4 + 0.6 * q.z)})`;
    ctx.fillRect(q.x, q.y, sz, sz);
  }
  return snow;
}
// 手前の粒：少し大きく、ふちのぼやけた白い粒（クラゲの上を降る）。
// skip＝描かない箱の一覧 [x0, y0, x1, y1]（10 の子の名前の札。粒が文字にかからないように）
function snowNear(snow, s, skip = []) {
  const k = Math.max(0.7, Math.min(1.4, s));
  ctx.save();
  for (const q of snow.p) {
    if (q.z < 0.75) continue;
    const r = (0.7 + (q.z - 0.75) * 4 + q.a * 0.6) * k,
      al = 0.12 + q.a * 0.38,
      e = r * 1.9;
    if (skip.some(b => q.x + e > b[0] && q.x - e < b[2] && q.y + e > b[1] && q.y - e < b[3])) continue;
    ctx.fillStyle = `rgba(225,245,255,${al * 0.35})`;
    ctx.beginPath();
    ctx.arc(q.x, q.y, r * 1.9, 0, 6.283);
    ctx.fill();
    ctx.fillStyle = `rgba(235,250,255,${al})`;
    ctx.beginPath();
    ctx.arc(q.x, q.y, r * 0.8, 0, 6.283);
    ctx.fill();
  }
  ctx.restore();
}
/* ---------- 07 発光クラゲ ---------- */
const pick = topPicker(8),
  spot = pidSpots(),
  st = { beat: 0, rise: 0, jt: -9, jelly: [], jb: new Map() };
/* 泳ぐ小クラゲ＝上位8のほかで、メモリの多いプロセス（3秒ごとに選び直し、ちらつかない） */
function jellyPick(now, all, topSet, n) {
  if (now - st.jt > 3 || st.jelly.some(pid => !D.nodes.has(pid))) {
    st.jt = now;
    st.jelly = all
      .filter(p => !topSet.has(p.o.pid) && !p.dead)
      .sort((a, b) => b.o.mem - a.o.mem)
      .slice(0, n)
      .map(p => p.o.pid);
  }
  const by = new Map(all.map(p => [p.o.pid, p]));
  return st.jelly.map(pid => by.get(pid)).filter(Boolean);
}
function d07(w, h, now, dt) {
  pal();
  const S = D.S,
    load = (S ? D.disp.cpu : 0) / 100,
    s = Math.max(0.3, Math.min(w / 900, h / 840)),
    cx = w / 2,
    cy = h * 0.31,
    R = Math.max(34, 124 * s),
    RB = R * 0.72; // 大クラゲは奥にいるので少し小さく（2026-12-02 作者）
  ctx.drawImage(
    sized('ab-07', w, h, () => deep(w, h, 3)),
    0,
    0,
    w,
    h
  );
  const sn = snowStep('07', w, h, s, dt);
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(0,4,12,.3)');
  shade.addColorStop(0.52, 'rgba(0,4,12,.5)');
  shade.addColorStop(1, 'rgba(0,2,8,.7)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
  const kr = kernelRate(),
    { all, top, topSet } = pick(now);
  st.beat += dt * (0.1 + 0.35 * load) * Math.PI * 2; // 拍動はゆっくり（2026-11-30 夜 作者「もっとゆっくり」。CPU 0%で約10秒、50%で約3.6秒に1回）
  st.rise += dt * Math.min(4, Math.max(0.25, kr));
  const sq = 0.5 + 0.5 * Math.sin(st.beat);
  // のぼる泡（粒子）：数と速さ＝処理の切り替えのふだんとの比（実測）
  if (CFG.particles) {
    const n = Math.round(Math.min(30, Math.max(4, 8 * kr)));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j < n; j++) {
      const hx = hash('ab' + j),
        q = (st.rise * 0.06 * (0.6 + hx * 0.8) + hx * 5.1) % 1,
        x = (hash('abx' + j) * w + Math.sin(q * 7 + j) * 12 * s) % w,
        y = h + 10 - q * (h + 20);
      const br = 0.7 + hx * 1.1 * Math.max(0.6, s),
        al = 0.24 * Math.sin(q * Math.PI);
      ctx.strokeStyle = rgba(kr > 1.3 ? '#ffffff' : GLOW, al);
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.arc(x, y, br, 0, 7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x - br * 0.28, y - br * 0.3, br * 0.22, 0, 7);
      ctx.stroke();
    }
    ctx.restore();
  }
  // まわりの 4 匹（2026-12-02 作者）：奥に 2 匹・手前に 2 匹、いつも同じ場所でゆらゆら（出たり消えたりしない）。
  // 足は垂直にたゆたう。プロセス＝メモリの多い 4 つ（上位8のほか）を、足のゆらぎの大きさと拍動（どちらも CPU）に映すだけ。
  // 手前の 2 匹に多い順の 1・2 番、奥の 2 匹に 3・4 番。大きさ・場所は飾り（メモリではない）
  const jl = jellyPick(now, all, topSet, 4),
    jpos = new Map(),
    jSet = new Set(jl.map(p => p.o.pid)),
    bigH = jellyH('white', RB * 2.25);
  const POD = [
    // n＝絵（足の形が 4 匹とも違うように）、tilt＝傘の傾き（ラジアン。足は真下のまま）
    { i: 0, fx: 0.19, fy: 0.43, k: 0.4, far: true, p: jl[2], n: 'g:green', tilt: 0.13 },
    { i: 1, fx: 0.81, fy: 0.37, k: 0.4, far: true, p: jl[3], n: 'white', flip: true, tilt: -0.1 },
    { i: 2, fx: 0.25, fy: 0.69, k: 0.6, far: false, p: jl[0], n: 'g:yellow', tilt: -0.15 },
    { i: 3, fx: 0.75, fy: 0.74, k: 0.6, far: false, p: jl[1], n: 'g:blue', tilt: 0.1 }
  ];
  const podDraw = q => {
    const p = q.p;
    if (!p) return; // 当てるプロセスが無いクラゲは描かない（飾りをデータに見せない）
    const ph = 1.3 + q.i * 2.3,
      hp = bigH * q.k,
      x = w * q.fx + Math.sin(now * 0.06 + ph) * w * 0.015,
      y = h * q.fy + Math.cos(now * 0.045 + ph) * h * 0.012;
    const b = (st.jb.get(q.i) || 0) + dt * (0.1 + Math.min(0.35, (p ? p.o.cpu : 0) / 30)) * 6.283;
    st.jb.set(q.i, b % 6283);
    const jq = 0.5 + 0.5 * Math.sin(b),
      heat = p ? Math.min(1, Math.sqrt(Math.max(0, p.heat))) : 0,
      al = q.far ? 0.62 : 0.72, // 奥＝大クラゲ（0.78＋手前の水）より少し暗く、手前＝ほんの少し明るく（青い水の色の版なので白く光らない）
      n = JIMG[q.n] ? q.n : 'white';
    if (p && p.fresh) backGlow(x, y - hp * 0.1, hp * 0.5, C.warn, q.far ? 0.6 : 1);
    if (JIMG.white) {
      // 傘を水平に起こす角度（絵ごとの体の傾き。白い絵は -0.27＝足の傾きの約 1.2 倍）に、4 匹それぞれの傾きを足す
      const lv0 = Math.atan(LEAN[base(n)]) * 1.2 * (q.flip ? -1 : 1),
        bx = jelly(tinted(n), x, y - 0.07 * hp, hp, now, ph, {
          sq: jq,
          alpha: al,
          bell: 0.6, // 傘だけ明るく見えないよう、足と同じトーンに
          level: lv0 + q.tilt + Math.sin(now * 0.05 + ph) * 0.04,
          flip: !!q.flip,
          sway: 1.6 + 1.0 * heat, // 足はいつも多少ゆれ（2026-12-02 作者）、ゆらぎの大きさが増える分＝そのプロセスの CPU
          wide: 0.92 + 0.08 * (q.i % 2)
        });
      if (p) jpos.set(p.o.pid, [x, y, bx.top]);
      return;
    }
    const jr = hp * 0.28,
      col = p && p.fresh ? C.warn : C.base,
      { rx: jrx } = ab07Bell(x, y, jr, jq, col, 0);
    for (let t = 0; t < 5; t++)
      ab07Tentacle(
        x + ((t / 4) * 2 - 1) * jrx * 0.6,
        y + jr * 0.03,
        jr * (2.4 + hash('jl' + t) * 1.4) * (0.4 + 0.6 * heat),
        t * 1.7 + ph,
        now,
        col,
        0.5 * al,
        Math.max(0.8, jr * 0.07)
      );
    ab07Bell(x, y, jr, jq, col, al);
    if (p) jpos.set(p.o.pid, [x, y, y - jr]);
  };
  POD.filter(q => q.far).forEach(podDraw); // 奥の 2 匹（大クラゲと同じく手前の水の奥）
  // 触手は上位8プロセスの実測 CPU。長さは熱量に連動し、輪郭と細い先端で描く
  const { rx } = ab07Bell(cx, cy, RB, sq, C.base, 0);
  const tent = (p, i) => {
    const fx = top.length > 1 ? (i / (top.length - 1)) * 2 - 1 : 0;
    const room = Math.max(RB * 1.4, h - cy - 46),
      length = room * (0.42 + 0.55 * Math.sqrt(Math.max(0, p.heat))); // 長さ＝CPU（下の余白まで伸びる）
    const col = p.dead ? C.crit : p.fresh ? C.warn : C.base;
    return ab07Tentacle(
      cx + fx * rx * 0.72,
      cy + RB * 0.04,
      length,
      i * 2.17,
      now,
      col,
      (0.62 + 0.38 * Math.sqrt(p.heat)) * p.fade,
      Math.max(1.1, 1.8 * s)
    );
  };
  const tips = top.map((p, i) => (p ? tent(p, i) : null));
  // 大クラゲ：絵（白）。傘の幅＝前の傘とほぼ同じ、拍動（sq）＝PC の CPU。絵がまだ無いときは前の描き方
  // 絵の体は右下へ約15°傾いているので起こして、傘を水平・足を真下に（2026-12-02 作者。足は海流でたゆたう）
  const bigHp = bigH,
    big = jelly('white', cx, cy - 0.07 * bigHp, bigHp, now, 0.7, { sq, alpha: 0.78, level: -0.27, sway: 1.3 });
  farWater(w, h, now, s, 1, [cx, cy + bigHp * 0.25, bigHp * 0.85]); // 手前の水：大クラゲは奥に浮かぶ（2026-12-02 作者）。小クラゲ・粒はこの手前に描く
  // 起動（橙）・終了（赤）の触手は、注意・危険の色が水で沈まないよう、手前の水の上にもう一度描く
  top.forEach((p, i) => p && (p.dead || p.fresh) && tent(p, i));
  if (big) {
    // CPU の数字の後ろを少し暗くして、白い傘の上でも読めるように
    const ty = cy - R * 0.3,
      g = ctx.createRadialGradient(cx, ty, 0, cx, ty, R * 0.62);
    g.addColorStop(0, 'rgba(0,10,24,.55)');
    g.addColorStop(1, 'rgba(0,10,24,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - R, ty - R, R * 2, R * 2);
  }
  if (!big) {
    // 絵が無いときの傘。CPU 量を表す傘の拍動。淡い内側の縁は生物発光の質感
    const { ry } = ab07Bell(cx, cy, RB, sq, C.base, 1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const inner = ctx.createRadialGradient(cx, cy - ry * 0.3, 0, cx, cy, RB * 0.95);
    inner.addColorStop(0, rgba('#ffffff', 0.17 + 0.12 * load));
    inner.addColorStop(0.5, rgba(C.base, 0.09 + 0.12 * load));
    inner.addColorStop(1, rgba(C.base, 0));
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.ellipse(cx, cy - ry * 0.28, rx * 0.74, ry * 0.72, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  centerReadout(cx, cy - R * 0.3, Math.max(0.6, Math.min(1.05, s * 1.05)));
  // ほかのプロセス＝漂うプランクトン（PID から決まった場所のまわりをゆっくり揺れる）
  const k = `${Math.round(w)}x${Math.round(h)}`,
    home = rr => [w * (0.12 + rr() * 0.76), h * (0.12 + rr() * 0.8)];
  const drift = pid => {
    const [x, y] = spot(pid, k, home),
      ph = hash('d' + pid) * 9;
    return [x + Math.sin(now * 0.22 + ph) * 7 * s, y + Math.cos(now * 0.17 + ph) * 5 * s];
  };
  POD.filter(q => !q.far).forEach(podDraw); // 手前の 2 匹（手前の水より前。ほんの少し明るい）
  for (const p of all)
    if (!topSet.has(p.o.pid) && !jSet.has(p.o.pid)) {
      const [x, y] = drift(p.o.pid),
        pr = Math.min(7, 1.1 + Math.sqrt(Math.max(0, p.o.mem)) * 0.07) * Math.max(0.65, s),
        col = p.dead ? C.crit : p.fresh ? C.warn : C.base;
      glowDot(x, y, pr, col, Math.min(0.82, 0.2 + p.heat * 0.85 + (p.fresh ? 0.3 : 0)) * p.fade);
      ctx.save();
      ctx.strokeStyle = rgba('#d8fbff', 0.24 * p.fade);
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.8, pr * 0.45), 0, 6.283);
      ctx.stroke();
      ctx.restore();
    }
  snowNear(sn, s); // 手前の粒（手前の水の中を降る）
  // 札・通信先
  const legItems = [
    '傘の拍動＝PC の CPU',
    '触手＝上位8（長さ＝CPU）',
    'まわりの4匹＝メモリの多いプロセス（足のゆらぎ・拍動＝CPU）',
    '粒＝ほかのプロセス（大きさ＝メモリ）',
    '紫の線＝通信先',
    '泡＝処理の切り替え',
    '起動＝橙、終了＝赤'
  ];
  const fits = startFits(w, now, legItems, [cx - R, cy - R * 1.1, cx + R, cy + R * 0.2]);
  const tipOf = new Map();
  top.forEach((p, i) => {
    if (p) tipOf.set(p.o.pid, tips[i]);
  });
  const where = pid => tipOf.get(pid) || jpos.get(pid) || (D.nodes.has(pid) ? drift(pid) : null);
  // 原因の札の場所を先に取る（名前の札と重ねない）。上位8（触手の先）の輪は大きく（R×0.18）。jpos の 3 つ目は傘の上端なので渡さない
  const cz = causeSpot(
    fits,
    all,
    pid => {
      const q = where(pid);
      return q && [q[0], q[1], topSet.has(pid) ? R * 0.18 - 5 : 0];
    },
    w,
    now
  );
  const lv = sideLabels(
    fits,
    top.map((p, i) => ({ p, at: tips[i] || [cx, cy] })),
    w,
    h,
    cx
  );
  for (const p of jl) {
    if (!named(p) || !jpos.has(p.o.pid)) continue;
    const [x, , tp] = jpos.get(p.o.pid),
      t = p.o.name,
      ty = tp - 6;
    if (fits.box(...textBox(t, x, ty, 10, 'center'))) label(t, x, ty, rgba(C.hi, 0.8), 10, 'center');
  }
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, h, where, fits, { col: VIOLET, wav: 10 });
  causeDraw(cz, { halo: true, plate: 'rgba(0,5,18,.82)' }); // 異常の原因のプロセスに輪と札（同じ名前が複数あればメモリの多いもの）
  alarmTint(w, h, cx, cy);
  jellyFail(w, h - 24);
  legend(w, legItems);
  fieldFooter(w, h, now, cx, cy, 400 * s, E.list.length, '泡');
}

/* ---------- 10 大クラゲと小クラゲ（自己申告） ---------- */
function d10(w, h, now, dt = 1 / 30) {
  pal();
  orbitFrame(w, h);
  const A = agents(),
    k = Math.max(0.35, Math.min(w / 420, h / 480)),
    cx = w / 2;
  ctx.drawImage(
    sized('ab-10', w, h, () => deep(w, h, 17)),
    0,
    0,
    w,
    h
  );
  const sn = snowStep('10', w, h, k * 0.8, dt);
  ctx.fillStyle = 'rgba(0,4,12,.5)';
  ctx.fillRect(0, 0, w, h); // 07 と同じく背景を沈める
  const mg = A.conns.length && w > 330 ? 76 : 10,
    fits = placer(),
    R0 = Math.max(18, 44 * k),
    oy = 26 + R0 * 1.1,
    oc = A.sess ? mcol(A.orch) : '#8a80a8';
  const cellW = Math.max(120, 150 * k),
    cols = Math.max(1, Math.floor((w - 2 * mg) / cellW)),
    r = Math.max(9, 13 * k),
    rowH = Math.max(40, 52 * k),
    y0 = oy + R0 * 1.6 + 20 * k;
  const rows = Math.max(1, Math.floor((h - y0 - 10) / rowH)),
    cap = rows * cols,
    shown = A.subs.slice(0, A.subs.length > cap ? cap - 1 : cap),
    more = A.subs.length - shown.length;
  // クラゲの群れ全体を、窓の上下の真ん中あたりへ下げる（上に寄りすぎて下が空かないように。窓からはみ出さない分だけ）
  const used = Math.max(1, Math.ceil(shown.length / cols)),
    top = oy - R0 * 0.8,
    bot = y0 + (used - 1) * rowH + r + rowH * 0.6,
    sh = Math.max(0, Math.min(h - 10 - bot, (h - (bot - top)) / 2 - top));
  // 海の中を漂うように、司令役も子もゆっくり流れる（飾りの動き。並び順と札の位置関係は変えない程度に小さく）
  const od = drift(A.orch, now, 1, 0.3),
    ox = cx + od[0] * Math.min(w * 0.06, R0 * 0.9),
    ooy = oy + sh + od[1] * R0 * 0.2;
  const pos = new Map([[A.orch, [ox, ooy]]]);
  shown.forEach((a, i) => {
    const c = i % cols,
      rI = Math.floor(i / cols),
      [dx, dy] = drift(a.m, now, 1, 0.35);
    // 左ボタンでつかんで動かした子は、覚えた位置を基準に漂う（つかんでいる間は漂わない。web/core/orbitdrag.js）
    pos.set(
      a.m,
      orbitAt(
        a.m,
        // 最後の段は真ん中に寄せ、段ごとに横へずらす（縦の線が重ならず、下の段の子が上の段の名前の少し下に来る）
        mg +
          ((c + (cols - Math.min(cols, shown.length - rI * cols)) / 2 + 0.5) * (w - 2 * mg)) / cols -
          cellW / 2 +
          r +
          6 +
          (rI * ((w - 2 * mg) / cols) * 0.5) / used,
        y0 + sh + rI * rowH + r,
        r,
        dx * r * 0.9,
        dy * Math.min(r * 0.6, rowH * 0.12)
      )
    );
  });
  // 子の名前の場所（下の agentTag と同じ）を先に押さえる。触手とコネクタの線は、ほかの子の名前を横切らない道を選ぶ
  const tagAt = new Map();
  shown.forEach(a => {
    const [x, y] = pos.get(a.m),
      tw = Math.max(50, Math.min(cellW - 2 * r - 20, w - 6 - (x + r + 6))), // ずらした分、右端からはみ出さない幅に
      lf = w - 6 - (x + r + 6) < 50 && x - r - 6 - tw > 4, // 右端まで動かした子は、名前をクラゲの左へ
      tx = lf ? x - r - 6 - tw / 2 : x + r + 6 + tw / 2;
    tagAt.set(a.m, [tx, tw]);
    fits.blockBox(x - r - 2, y - r - 2, x + r + 2, y + r + 2);
    fits.blockBox(...agentTagBox(a, tx, y, tw, x));
  });
  // 司令役のクラゲ（中に名前）の場所も先に押さえる
  fits.blockBox(ox - R0, ooy - R0, ox + R0, ooy + R0 * 0.3);
  const sq = A.orchBusy ? 0.5 + 0.5 * Math.sin(now * 0.9) : 0.2,
    oa = A.sess ? 1 : 0.45;
  // 絵のクラゲ（司令役はいつも白）。傘の幅＝前の傘と同じ。司令役は奥にいるので、触手・子・線より先に描く
  const art = !!(JIMG.white && kidsReady(shown));
  if (art) {
    // 奥にいるので、大きさは子（高さ rowH*1.6）の約1.15倍（前は1.5倍。2026-12-02 作者「奥の方に」）。07 の大クラゲと同じく体を起こして傘を水平・足を真下に（2026-12-02 作者）
    const hp = Math.min(jellyH('white', R0 * 1.7), rowH * 1.6 * 1.15),
      b = jelly('white', ox, ooy - 0.07 * hp, hp, now, 0.4, { sq, alpha: 0.8 * oa, level: -0.27, sway: 1.3, wide: 0.85 }); // 子は細身（0.78）なので、傘の幅も約1.5倍に見えるよう少し細く
    farWater(w, h, now, k, 0.8, [ox, ooy + hp * 0.25, hp * 0.85]); // 手前の水（触手・子・名前はこの手前）
    selfDash(ox, b, oc, oa); // 自己申告の破線の縁は水で薄めない
  }
  // 司令役が使っているコネクタの線は、クラゲの中の名前を貫かないよう、傘の下の縁へつなぐ
  connectors(A, w, h, m => (m === A.orch ? [ox, ooy + R0 * 0.38] : pos.get(m)), fits, now, mcol);
  // 司令役：触手は子へ伸びる（作業中の子だけ明るく）
  const from = [ox, ooy + 4],
    end = a => {
      const p = pos.get(a.m);
      return p ? [p[0], p[1] - r] : null;
    },
    ctl = ctrlAround(fits, from, 'ab', (a, p) => [(ox + p[0]) / 2 + Math.sin(now + shown.indexOf(a) * 1.3) * 10, (ooy + p[1]) / 2], [w, h]);
  shown.forEach(a => {
    if (a.s === 'run') return; // 作業中の子へは下の handoff()（光る触手。渡す・返すの玉が走る）
    const p = end(a),
      q = ctl(a, p);
    ctx.save();
    ctx.setLineDash(SD([3, 5]));
    ctx.strokeStyle = rgba(mcol(a.m), 0.15);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(...from);
    ctx.quadraticCurveTo(q[0], q[1], p[0], p[1]);
    ctx.stroke();
    ctx.restore();
  });
  handoff(A, from, end, now, mcol, { list: shown, ctrl: ctl });
  const { rx: orx } = ab07Bell(ox, ooy, R0, sq, oc, 0);
  if (!art) {
    for (let t = 0; t < 6; t++)
      ab07Tentacle(
        ox + ((t / 5) * 2 - 1) * orx * 0.62,
        ooy + R0 * 0.04,
        R0 * (1.1 + hash('ot' + t) * 0.6),
        t * 2.1,
        now,
        oc,
        0.35 * oa,
        Math.max(0.8, R0 * 0.05)
      ); // 司令役の触手（飾り）
    ab07Bell(ox, ooy, R0, sq, oc, oa, !D.real);
  }
  // 司令役の名前はクラゲの傘の中に（絵のときは、明るい傘の上では読めないので傘の外へ）。傘が小さくて入りきらない窓では、傘の上・左右の空いている所へ（傘のふちの線を文字に重ねない）
  const inSz = !art && [13, 11].find(sz => bellRoom(A.orch, R0, sz));
  let orchBox;
  if (inSz) {
    label(A.orch, ox, ooy - R0 * 0.25, '#ffffff', inSz, 'center', true);
    orchBox = textBox(A.orch, ox, ooy - R0 * 0.25, inSz, 'center', true);
  } else
    orchBox = orchName(A, ox, ooy - R0 - 6, oc, {
      fits,
      w,
      h,
      cands: [
        [ox, ooy - R0 - 6, 'center'],
        [ox + R0 + 6, ooy - R0 * 0.2, 'left'],
        [ox - R0 - 6, ooy - R0 * 0.2, 'right'],
        [ox + R0 * 0.8, ooy - R0 - 4, 'left'],
        [ox - R0 * 0.8, ooy - R0 - 4, 'right'],
        [ox, ooy - R0 - 20, 'center']
      ]
    });
  const noSnow = [orchBox]; // 手前の粒を描かない箱（名前と文字）
  if (!A.sess) {
    label('NO SESSION LOG', ox, ooy + R0 * 0.3 + 14, rgba(C.hi, 0.6), 12, 'center', true); // 状態の文字は出さない（2026-12-01）
    noSnow.push(textBox('NO SESSION LOG', ox, ooy + R0 * 0.3 + 14, 12, 'center', true));
  }
  shown.forEach((a, i) => {
    const [x, y] = pos.get(a.m),
      col = a.s === 'fail' ? C.crit : mcol(a.m),
      al = a.s === 'idle' ? 0.4 : 1;
    const sqk = a.s === 'run' ? 0.5 + 0.5 * Math.sin(now * 1.1 + i) : 0;
    if (art) {
      // 絵のクラゲ（モデルの色）。足の明るい部分の長さ＝作業の進み（その先は薄く。終わりの分からない作業は 7 割に固定）。
      // 左右の向き・横幅・揺れ方は子ごとに変える。失敗は後ろから赤く照らす
      const n = kidJelly(a.m),
        vr = variant(a.m + i, [n]),
        hp = rowH * 1.6,
        // 足はいつも全部描き、進んだ分だけ明るく（進み 0 でも足は薄く見える）
        reach = a.open && a.s === 'run' ? 0.7 : Math.max(0, Math.min(1, a.p));
      if (a.s === 'fail') backGlow(x, y - r * 0.3, r * 1.8, C.crit, 1);
      const b = jelly(n, x, y + 2 - 0.07 * hp, hp, now, i * 1.9, {
        sq: sqk,
        alpha: al,
        reach,
        flip: vr.flip,
        wide: vr.wide * 0.78, // 少し細身に（傘が横の名前にかからないよう）
        sway: vr.sway * 1.4 // 子の足も多少ゆらす（2026-12-02 作者）
      });
      selfDash(x, b, col, al);
      const [tx, tw] = tagAt.get(a.m);
      noSnow.push(agentTag(a, tx, y, tw, 20, mcol(a.m), now, 0, x));
      return;
    }
    const { rx: krx } = ab07Bell(x, y, r, sqk, col, 0),
      // 触手の長さ＝作業の進み（そのまま）。終わりの分からない作業（動いている会話の作業中の子）は進みが無いので、
      // 一定の長さ（7 割）に、鐘の脈（sqk）に合わせた小さな伸び縮みだけ（伸び縮みを進みに見せない）
      L = Math.max(4, rowH * 0.55 * (a.open && a.s === 'run' ? 0.7 + 0.06 * sqk : a.p));
    for (let t = 0; t < 7; t++) {
      const u = (t / 6) * 2 - 1,
        mid = 1 - Math.abs(u); // 真ん中ほど長く太い
      ab07Tentacle(
        x + u * krx * 0.7,
        y + 2,
        L * (0.6 + 0.4 * mid) * (0.85 + 0.3 * hash(a.m + t)),
        i * 1.9 + t * 1.3,
        now,
        col,
        (0.35 + 0.4 * mid) * al,
        0.8 + 0.8 * mid
      );
    }
    ab07Bell(x, y, r, sqk, col, al, !D.real);
    const [tx, tw] = tagAt.get(a.m);
    noSnow.push(agentTag(a, tx, y, tw, 20, mcol(a.m), now, 0, x));
  });
  // 名前の札と文字の上には手前の粒を降らせない
  snowNear(
    sn,
    k * 0.8,
    noSnow.map(b => [b[0] - 2, b[1] - 2, b[2] + 2, b[3] + 2])
  );
  jellyFail(w, h - 22);
  if (more > 0) label(tr('ほか {n}', { n: more }), w - 8, h - 8, rgba(C.hi, 0.6), 10, 'right');
}
// 表示する子の絵がそろっているか（そろうまでは前の描き方。途中で混ざらないように）
const kidsReady = list => list.every(a => JIMG[kidJelly(a.m)]);

const d11 = (w, h) => tokenBars(w, h, { spikes: true, col: GLOW });
export default { '07': d07, 10: d10, 11: d11 };
