/* 41 CLAUDE ACTIVITY（実測）。会話記録から拾った「道具の種類・時刻・失敗の印・子の係の種類」だけで描く。
   道具への入力（ファイル名・コマンド・アドレス）や結果の中身は、サーバー（claude_activity.py）の時点で拾っていない */
import { F } from '../core/config.js';
import { D } from '../core/data.js';
import { ctx, PAL, txt, fitText, glow, noglow } from '../core/draw.js';
import { clamp, mcol, rgba } from '../core/util.js';
import { t } from '../core/i18n.js';

// 道具の種類の色。注意（橙）・危険（赤）は使わない（赤は「失敗」の印だけ）
export const CAT_COL = {
  read: '#5ec8e5',
  write: '#7ddc8a',
  cmd: '#b49cff',
  web: '#6f8cff',
  browser: '#e58bd8',
  agent: '#e8ecf4',
  mcp: '#4fd1b5',
  other: '#8a96a3'
};
export const CAT_NAME = {
  read: t('読む'),
  write: t('書く'),
  cmd: t('コマンド'),
  web: 'Web',
  browser: t('ブラウザ'),
  agent: t('子に渡す'),
  mcp: 'MCP',
  other: t('そのほか')
};
const ORDER = Object.keys(CAT_COL);
const X = () => (D.S && D.S.x) || {};

function draw(w, h, now) {
  const A = X().claude_act;
  if (!A) return txt(fitText(D.S ? t('会話記録を読み込み中…') : 'OFFLINE', F(10), w - 4), 2, 2, F(10), PAL.mute);
  const tnow = Date.now() / 1000,
    win = A.win || 600,
    rw = w > 300 ? clamp(w * 0.26, 96, 170) : 0,
    lw = clamp(w * 0.2, 64, 130),
    x0 = lw,
    x1 = w - rw - (rw ? 12 : 4),
    bot = h - 13,
    TX = t => x0 + (x1 - x0) * (1 - (tnow - t) / win);
  // 時間の目盛り（2 分ごと）
  for (let m = 0; m <= win / 60; m += 2) {
    const x = Math.round(TX(tnow - m * 60)) + 0.5;
    ctx.strokeStyle = PAL.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, bot);
    ctx.stroke();
    txt(m ? t('-{m}分', { m }) : 'now', x, bot + 1, F(8), PAL.mute, m === 0 ? 'right' : 'center');
  }
  let y = 2;
  if (!A.sessions.length) txt(fitText(t('直近10分の道具の使用はありません'), F(10), x1 - x0), x0 + 4, 4, F(10), PAL.mute);
  for (const s of A.sessions) {
    if (y + 14 > bot) break;
    const mc = mcol(s.model);
    // 左：どのアプリの会話か（アプリ一覧に無いフォルダは「その他」。パスは出さない）とモデル
    if (s.live) {
      glow(mc, 6);
      ctx.fillStyle = rgba(mc, 0.6 + 0.4 * Math.sin(now * 3));
      ctx.beginPath();
      ctx.arc(5, y + 7, 3, 0, 7);
      ctx.fill();
      noglow();
    }
    txt(
      fitText(s.app === 'その他' ? t('その他') : s.app, F(9, true), lw - 16),
      12,
      y,
      F(9, true),
      s.live ? PAL.text : rgba(PAL.text, 0.55)
    );
    // 帯：会話が動いていた間（最後の書き込みまで）
    const bx1 = clamp(TX(s.live ? tnow : s.last), x0, x1);
    ctx.strokeStyle = rgba(mc, s.live ? 0.55 : 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0, y + 7.5);
    ctx.lineTo(bx1, y + 7.5);
    ctx.stroke();
    for (const [t, c, e] of s.marks) {
      const x = TX(t);
      if (x < x0 - 1) continue;
      if (e) glow(PAL.crit, 6);
      ctx.fillStyle = e ? PAL.crit : CAT_COL[c] || CAT_COL.other;
      ctx.fillRect(x - 1, y + (e ? 0 : 2), 2.5, e ? 15 : 11);
      if (e) noglow();
    }
    y += 17;
    // 子：親の帯の下に細い帯。係の種類だけを書く（指示の文章は持っていない）
    for (const k of s.kids) {
      if (y + 9 > bot) break;
      const kc = mcol(k.model),
        kx0 = clamp(TX(k.t0), x0, x1),
        kx1 = clamp(TX(k.run ? tnow : k.t1), x0, x1);
      txt(fitText((k.ok ? '└ ' : '└ ✗ ') + k.type, F(8), lw - 20), 14, y - 1, F(8), k.ok ? rgba(kc, 0.9) : PAL.crit);
      ctx.fillStyle = rgba(kc, k.run ? 0.22 : 0.12);
      ctx.fillRect(kx0, y + 1, Math.max(1, kx1 - kx0), 6);
      ctx.strokeStyle = rgba(k.ok ? kc : PAL.crit, k.run ? 0.9 : 0.5);
      ctx.strokeRect(kx0 + 0.5, y + 1.5, Math.max(1, kx1 - kx0 - 1), 5);
      for (const [t, c, e] of k.marks) {
        const x = TX(t);
        if (x < x0 - 1) continue;
        ctx.fillStyle = e ? PAL.crit : CAT_COL[c] || CAT_COL.other;
        ctx.fillRect(x - 0.75, y, 1.5, 8);
      }
      y += 10;
    }
    y += 4;
  }
  // 右：直近 10 分の、種類ごとの回数
  if (rw) {
    const rx = w - rw,
      cnt = A.counts || {},
      mx = Math.max(1, ...Object.values(cnt));
    txt(t('直近10分'), rx, 2, F(8), PAL.mute);
    let ry = 13;
    for (const c of ORDER) {
      if (ry + 11 > bot) break;
      const n = cnt[c] || 0,
        col = CAT_COL[c];
      txt(CAT_NAME[c], rx, ry, F(9), n ? col : rgba(PAL.text, 0.35));
      ctx.fillStyle = rgba(col, n ? 0.55 : 0.1);
      ctx.fillRect(rx + 52, ry + 3, Math.max(1, ((rw - 80) * n) / mx), 6);
      txt(String(n), w - 2, ry, F(9), n ? PAL.text : PAL.mute, 'right');
      ry += 13;
    }
  }
}

export default [
  {
    id: '41',
    title: 'CLAUDE ACTIVITY',
    sub: '実測 · 会話記録（道具の種類・時刻・失敗だけ）',
    kind: 'M',
    fps: 10,
    min: { w: 5, h: 3 },
    def: { w: 8, h: 9 },
    // ホイールで送るときの高さ（下の時間の目盛りまで。会話と子の行、右の種類の数のうち長いほう）
    scrollH(w) {
      const A = X().claude_act;
      if (!A) return 0;
      const left = A.sessions.reduce((y, s) => y + 21 + 10 * s.kids.length, 2),
        right = w > 300 ? 13 + 13 * ORDER.length : 0;
      return Math.max(left, right) + 14;
    },
    render: draw
  }
];
