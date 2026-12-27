/* KIYO // OBSERVATORY v4  ― 入口。ヘッダー、最前面の効果レイヤー、毎フレームの描画、キー操作 */
import { CFG, TH, F, THEMES, save, migratedFromV3, glowK, PREVIEW } from './core/config.js';
import { D, startData, tick, ac, live } from './core/data.js';
import { initWM, renderAll, rects } from './core/wm.js';
import { initSide, toggle as toggleSide, close as closeSide, setTheme } from './core/side.js';
import { MODEL, rgba } from './core/util.js';
import { t, lang } from './core/i18n.js';

const head = document.getElementById('head'),
  hctx = head.getContext('2d');
const fx = document.getElementById('fx'),
  fctx = fx.getContext('2d'),
  scanEl = document.getElementById('scan');
let scanKey = '';
let W = 0,
  H = 0,
  HW = 0,
  HH = 0;
function fit() {
  const dpr = window.devicePixelRatio || 1;
  W = innerWidth;
  H = innerHeight;
  HW = head.clientWidth;
  HH = head.clientHeight;
  fx.width = W * dpr;
  fx.height = H * dpr;
  fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  head.width = HW * dpr;
  head.height = HH * dpr;
  hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', fit);

const cssLast = new Map();
let cssAt = -1; // 最後に書き換えた時刻
/* 根の色を書き換えると、画面の部品すべて（約 700 個）の見た目の計算をし直すので、注意・危険で色が移っている間は 1 秒に 10 回までにする
   （1 回だけの変更はすぐ書く。2026-12-27） */
function setCssVars(now = 0) {
  if (now && now - cssAt < 0.1) return;
  const th = TH(),
    root = document.documentElement.style,
    st = { setProperty: (k, v) => cssLast.get(k) !== v && (cssLast.set(k, v), root.setProperty(k, v), (cssAt = now)) }; // 変わったものだけ書く（2026-12-02）
  st.setProperty('--accent', ac());
  st.setProperty('--accent-a', ac(0.35));
  st.setProperty('--panel', th.panel);
  st.setProperty('--line', th.line);
  st.setProperty('--text', th.text);
  st.setProperty('--mute', th.mute);
  st.setProperty('--bg', th.bg);
  st.setProperty('--grid', th.grid || 'transparent');
  st.setProperty('--opus', MODEL.Opus);
  st.setProperty('--crit', th.crit);
  st.setProperty('--warn', th.warn);
  st.setProperty('--font', `'${CFG.font}', Consolas, 'Yu Gothic UI', Meiryo, monospace`);
}

/* ---------- ヘッダー（題・凡例・警告・時計・LIVE） ---------- */
function T(s, x, y, font, color, align = 'left') {
  hctx.font = font;
  hctx.fillStyle = color;
  hctx.textAlign = align;
  hctx.textBaseline = 'top';
  hctx.fillText(s, x, y);
}
/* 光る文字（題字・警告）は、一度だけ別の絵に描いて、毎回それをはり付ける。
   光（shadowBlur）付きの文字を毎フレーム描くと、ヘッダーだけで描く時間の約 1〜2 割を使っていた（2026-12-01 に測定）。
   文字と光は同じ色なので、形（白）だけを覚えておき、色は塗り替えて使う（注意・危険で色がなめらかに移っても作り直さない）。
   画面の画素の位置の端数も同じにして描く。並べて見ても見分けはつかないが、1 画素ずつ比べると文字のふちがごくわずかに違う
   （文字のふちのなめらかさの計算が文字の色の明るさで少し変わるため。最大 36/255。2026-12-01 に確かめた）。濃さ（点滅）は globalAlpha で掛ける */
const glowCache = new Map();
function TG(s, x, y, font, color, blur, alpha = 1) {
  const dpr = window.devicePixelRatio || 1, // fit() と同じ倍率
    dx = x * dpr,
    dy = y * dpr,
    fx0 = dx - Math.floor(dx),
    fy0 = dy - Math.floor(dy),
    key = [s, font, blur, dpr, fx0.toFixed(2), fy0.toFixed(2)].join('|');
  let e = glowCache.get(key);
  if (e) {
    // 使ったものを後ろへ（警告の文がよく変わっても、題字の絵は捨てられない）
    glowCache.delete(key);
    glowCache.set(key, e);
  } else {
    if (glowCache.size >= 20) glowCache.delete(glowCache.keys().next().value); // いちばん長く使っていないものだけ捨てる
    hctx.font = font;
    const tw = hctx.measureText(s).width,
      P = Math.ceil((blur * 1.5 + 4) * dpr), // 光の余白（画面の画素で整数。はり付ける位置に端数を出さない）
      fs = parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] || 16),
      mk = () => {
        const c = document.createElement('canvas');
        c.width = Math.ceil(tw * dpr) + P * 2 + 2;
        c.height = Math.ceil(fs * 1.5 * dpr) + P * 2 + 2;
        return c;
      };
    const mask = mk(),
      m = mask.getContext('2d');
    m.setTransform(dpr, 0, 0, dpr, 0, 0);
    m.font = font;
    m.fillStyle = '#fff';
    m.textAlign = 'left';
    m.textBaseline = 'top';
    if (blur > 0) {
      m.shadowColor = '#fff';
      m.shadowBlur = blur;
    }
    m.fillText(s, (P + fx0) / dpr, (P + fy0) / dpr);
    e = { mask, tint: mk(), P, col: null };
    glowCache.set(key, e);
  }
  if (e.col !== color) {
    // 形に色を塗る（色が変わったときだけ）
    const t = e.tint.getContext('2d');
    t.globalCompositeOperation = 'copy';
    t.drawImage(e.mask, 0, 0);
    t.globalCompositeOperation = 'source-in';
    t.fillStyle = color;
    t.fillRect(0, 0, e.tint.width, e.tint.height);
    e.col = color;
  }
  hctx.save();
  hctx.setTransform(1, 0, 0, 1, 0, 0);
  hctx.globalAlpha = alpha;
  hctx.drawImage(e.tint, Math.floor(dx) - e.P, Math.floor(dy) - e.P);
  hctx.restore();
}
/* 10〜14・27 が今映しているもの。LIVE＝動いている会話、IDLE＝止まっている最後の会話、DEMO＝見本、LOG＝自己申告の記録 */
const agentState = () => (D.loading ? '…' : D.demo ? 'DEMO' : !D.real ? 'LOG' : D.idle ? 'IDLE' : 'LIVE');
let headAlarm = false; // body の alarm-on（変わったときだけ付け外す）
function drawHead(now) {
  const th = TH(),
    c = hctx,
    S = D.S,
    g = glowK();
  c.clearRect(0, 0, HW, HH);
  TG('KIYO // OBSERVATORY', 46, 10, F(22, true), ac(), g > 0 ? 10 * g : 0);
  T(`HOST: ${S && S.os ? S.os : 'WINDOWS'}   ·   AGENT: CLAUDE (${agentState()})   ·   THEME: ${th.name}   ·   v4`, 48, 38, F(10), th.mute);
  const lx = Math.max(440, HW / 2 - 230);
  // ヘッダーの凡例（実線・破線・飾り）。maxX＝使ってよい右の端（警告の箱の左）。英語は長いので、狭い画面では入らないことがある
  const legend = maxX => {
    if (HW <= 1100) return;
    // 言葉の幅を測って並べる（英語は日本語より長いので、決め打ちの位置だと重なる）
    const l1 = t('実線 = 実測'),
      l2 = t('破線 = 自己申告');
    c.font = F(12);
    const x2 = lx + 38 + Math.max(98, c.measureText(l1).width + 28),
      x3 = x2 + 38 + Math.max(126, c.measureText(l2).width + 26); // 日本語は前と同じ lx+300
    // 英語で警告の箱や時計にかかるなら、凡例は出さない（日本語は変更前のまま、いつも出す）
    if (lang() === 'en' && x3 + 28 + c.measureText(t('飾り')).width > maxX - 12) return;
    c.strokeStyle = ac();
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(lx, 22);
    c.lineTo(lx + 30, 22);
    c.stroke();
    T(l1, lx + 38, 14, F(12), th.text);
    c.strokeStyle = MODEL.Opus;
    c.setLineDash([5, 4]);
    c.beginPath();
    c.moveTo(x2, 22);
    c.lineTo(x2 + 30, 22);
    c.stroke();
    c.setLineDash([]);
    T(l2, x2 + 38, 14, F(12), th.text);
    c.strokeStyle = th.mute;
    c.lineWidth = 1;
    c.strokeRect(x3 + 0.5, 15.5, 20, 12);
    T('D', x3 + 11, 17, F(9, true), th.mute, 'center');
    T(t('飾り'), x3 + 28, 14, F(12), th.text);
  };
  let alarmL = HW - 120, // 警告が無いときの右の端＝時計の左
    alarmOn = false;
  if (D.level > 0.5) {
    // 警告（07 を閉じていても見えるようにヘッダーへ）
    const crit = D.level > 1.5,
      blink = crit ? (Math.sin(now * 8) > -0.3 ? 1 : 0.35) : 0.85 + 0.15 * Math.sin(now * 3);
    // 原因（いちばん重いもの）と、いちばん効いているプロセスを出す。ほかにも原因があれば数を添える
    const top = D.causes[0],
      msg = '⚠ ' + (top ? top.head : crit ? 'CRITICAL' : 'HIGH LOAD'),
      col = crit ? th.crit : th.warn;
    const why = top
      ? (top.who ? t('原因: {w}', { w: top.who }) : '') + (D.causes.length > 1 ? t('  ほか {n}', { n: D.causes.length - 1 }) : '')
      : '';
    c.font = F(14, true);
    const w1 = c.measureText(msg).width;
    c.font = F(10);
    const tw = Math.max(w1, c.measureText(why).width, 120) + 24,
      bx = HW - 200 - tw,
      by = 8;
    alarmL = bx;
    alarmOn = true;
    c.fillStyle = rgba(col, 0.12 * blink);
    c.fillRect(bx, by, tw, 40);
    c.strokeStyle = rgba(col, blink);
    c.lineWidth = 1.5;
    c.strokeRect(bx + 0.5, by + 0.5, tw, 40);
    TG(msg, bx + 12, by + 5, F(14, true), col, g > 0 ? 12 * g : 0, blink);
    T(why, bx + 12, by + 24, F(10), rgba(col, 0.9));
  }
  legend(alarmL);
  // 左端の案内（#edge-hint）は英語だと長く、警告の箱にかかるので、警告の間は隠す
  if (alarmOn !== headAlarm) document.body.classList.toggle('alarm-on', (headAlarm = alarmOn));
  T(new Date().toTimeString().slice(0, 8), HW - 16, 8, F(18, true), th.text, 'right');
  const on = live(),
    sc = on ? '#4dff9a' : th.crit;
  if (g > 0) {
    c.shadowColor = sc;
    c.shadowBlur = 8 * g;
  }
  c.fillStyle = sc;
  c.beginPath();
  c.arc(HW - 70, 44, 4 + (on ? 0.6 * Math.sin(now * 2.2) : 0), 0, 7);
  c.fill();
  c.shadowBlur = 0;
  T(on ? 'LIVE' : 'OFFLINE', HW - 16, 38, F(11, true), sc, 'right');
}

/* ---------- 最前面の効果レイヤー（pointer-events: none）：枠の角・枠を流れる光・縁の脈動・走査線 ---------- */
function drawFx(now) {
  const th = TH(),
    c = fctx;
  c.clearRect(0, 0, W, H);
  // 窓の角と光は、窓の見える所（ヘッダーより下）だけに描く。切らないと、送って隠れた窓の角が時計に重なる
  c.save();
  c.beginPath();
  c.rect(0, HH - 1, W, H - HH + 1); // -1＝一番上の窓の角の線の太さの分
  c.clip();
  for (const { r, kind, tc, bare, i } of rects()) {
    if (bare || r.bottom < 0 || r.top > H) continue;
    const col = kind === 'S' ? MODEL.Opus : kind === 'D' ? th.mute : tc || ac(),
      x0 = r.left,
      y0 = r.top,
      x1 = r.right,
      y1 = r.bottom;
    if (th.bracket) {
      c.strokeStyle = col;
      c.lineWidth = 2;
      const L = 10;
      for (const [x, y, dx, dy] of [
        [x0, y0, 1, 1],
        [x1, y0, -1, 1],
        [x0, y1, 1, -1],
        [x1, y1, -1, -1]
      ]) {
        c.beginPath();
        c.moveTo(x + dx * L, y);
        c.lineTo(x, y);
        c.lineTo(x, y + dy * L);
        c.stroke();
      }
    }
    const w = r.width,
      h = r.height,
      per = 2 * (w + h),
      p = ((now / 14 + hashStr(i)) % 1) * per,
      L = 46; // 枠を流れる薄い光（飾り）
    const pt = d => {
      d = ((d % per) + per) % per;
      if (d < w) return [x0 + d, y0];
      d -= w;
      if (d < h) return [x1, y0 + d];
      d -= h;
      if (d < w) return [x1 - d, y1];
      return [x0, y1 - (d - w)];
    };
    c.strokeStyle = rgba(col.startsWith('#') ? col : D.ACC, 0.35);
    c.lineWidth = 1;
    c.beginPath();
    for (let k = 0; k <= 8; k++) {
      const [x, y] = pt(p + (L * k) / 8);
      k ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.stroke();
  }
  c.restore();
  if (D.level >= 0.4) {
    // 異常時だけ、画面の縁が脈打つ
    const crit = D.level > 1.5,
      pulse = crit ? 0.5 + 0.5 * Math.sin(now * 6) : 0.5 + 0.5 * Math.sin(now * 2),
      a = (crit ? 0.22 : 0.1) * Math.min(1, D.level) * (0.5 + 0.5 * pulse),
      d = 70;
    const edge = (x0, y0, x1, y1, rx, ry, rw, rh) => {
      const g = c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, ac(a));
      g.addColorStop(1, ac(0));
      c.fillStyle = g;
      c.fillRect(rx, ry, rw, rh);
    };
    edge(0, 0, d, 0, 0, 0, d, H);
    edge(W, 0, W - d, 0, W - d, 0, d, H);
    edge(0, 0, 0, d, 0, 0, W, d);
    edge(0, H, 0, H - d, 0, H - d, W, d);
  }
  // 走査線（0 = 切。弱 → 強で、線の濃さと、上から下へ流れる明るい帯が少しずつ強くなる）。ホバー中は強めに見せる
  const lv = TH().noScan ? 0 : PREVIEW.k === 'scan' ? 0.9 : CFG.scanLv; // GROTTO（地底湖、中の名前は rain）・AURORA・FROST・FIREFLY・CAMPFIRE は走査線を出さない（2026-11-29・11-30 作者。設定の値はそのまま残す）
  // 止まった縞は毎コマ塗らず、濃さが変わったときだけ CSS の模様に書く（3px ごとに暗い線と明るい線。2026-12-02 軽量化）
  const sk = lv > 0 ? lv.toFixed(3) : '';
  if (sk !== scanKey) {
    scanKey = sk;
    scanEl.style.background = lv
      ? `repeating-linear-gradient(to bottom, rgba(0,0,0,${Math.min(1, 0.5 * lv)}) 0 1px, rgba(255,255,255,${0.11 * lv}) 1px 2px, transparent 2px 3px)`
      : 'none';
  }
  if (lv > 0) {
    const bh = 140 + 80 * lv,
      by = ((now / 7) % 1) * (H + bh) - bh,
      g = c.createLinearGradient(0, by, 0, by + bh);
    g.addColorStop(0, ac(0));
    g.addColorStop(0.75, ac(0.13 * lv));
    g.addColorStop(0.8, ac(0.22 * lv));
    g.addColorStop(1, ac(0));
    c.fillStyle = g;
    c.fillRect(0, by, W, bh);
  }
}
const hcache = new Map();
function hashStr(s) {
  if (!hcache.has(s)) {
    let h = 2166136261;
    for (const ch of String(s)) {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 16777619);
    }
    hcache.set(s, (h >>> 0) / 4294967295);
  }
  return hcache.get(s);
}

/* ---------- 毎フレーム ---------- */
// 描くのは1秒に30回まで（2026-11-29。60回だと 07・10・グラフ・画面の効果で Chrome とGPUが PC 全体の約15%を使っていた）。
// 動きは時刻から計算しているので、回数を減らしても速さは変わらない
const FPS_MAX = 30;
let lastT = performance.now() / 1000;
function frame() {
  const now = performance.now() / 1000;
  if (now - lastT < 1 / FPS_MAX - 0.004) {
    requestAnimationFrame(frame);
    return;
  }
  const raw = now - lastT,
    dt = Math.min(0.1, raw); // 描画の動きは 0.1 秒で頭打ち（窓が隠れて戻ったときに飛ばない）
  lastT = now;
  try {
    // 値のならしと警告の色は実際に過ぎた時間で進める（描く回数が減っても遅れない。2 秒で頭打ち。2026-12-04 レビュー役の指摘）
    tick(now, Math.min(2, raw));
    setCssVars(now);
    drawHead(now);
    renderAll(now, dt);
    drawFx(now);
  } catch (e) {
    console.error(e);
  }
  requestAnimationFrame(frame);
}

/* ---------- キー操作 ---------- */
addEventListener('keydown', e => {
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl+S などはブラウザに任せる
  if (e.key === 'm' || e.key === 'M' || e.key === 's' || e.key === 'S') toggleSide();
  if (e.key === 'Escape') closeSide();
  if (e.key === 't' || e.key === 'T') {
    const ks = Object.keys(THEMES);
    setTheme(ks[(ks.indexOf(CFG.theme) + 1) % ks.length]);
  }
});

setCssVars();
fit();
initWM();
initSide();
startData();
if (migratedFromV3) save(); // v3 の設定（テーマ・フォント・表示形式）を v4 へ引き継いだ
requestAnimationFrame(frame);
