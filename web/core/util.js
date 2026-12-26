/* 色・数値の小道具（描画にもデータにも依存しない） */
export const hex2 = h => {
  const n = parseInt(h.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const rgba = (c, a = 1) => {
  const r = typeof c === 'string' ? (c.startsWith('#') ? hex2(c) : null) : c;
  if (!r) return c;
  return `rgba(${r[0] | 0},${r[1] | 0},${r[2] | 0},${a})`;
};
export const MODEL = { Opus: '#ffd27a', Haiku: '#5ee6a8', Sonnet: '#6aa8ff', Fable: '#c58bff' };
export const mcol = m => MODEL[m] || MODEL[String(m).split(' ')[0]] || '#cccccc'; // 「Opus S」（親と同じモデルの子。S＝サブエージェント）は親のモデルの色
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const ease = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
/* 同じ文字の hash は覚えておく（テーマが毎フレーム何百回も呼ぶ。2026-12-02）。増えすぎたら捨てる */
const HASH = new Map();
export function hash(s) {
  const k = String(s),
    v = HASH.get(k);
  if (v !== undefined) return v;
  let h = 2166136261;
  for (const ch of k) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  if (HASH.size > 20000) HASH.clear();
  const r = (h >>> 0) / 4294967295;
  HASH.set(k, r);
  return r;
}
export const fmtN = n =>
  n >= 1e6
    ? (n / 1e6).toFixed(1) + 'M'
    : n >= 1e4
      ? (n / 1e3).toFixed(0) + 'k'
      : n >= 1e3
        ? (n / 1e3).toFixed(1) + 'k'
        : String(Math.round(n));
export const fmtMB = v => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));
const PORTS = {
  443: 'https',
  80: 'http',
  53: 'dns',
  22: 'ssh',
  3389: 'rdp',
  993: 'imaps',
  587: 'smtp',
  5228: 'gcm',
  3478: 'stun',
  8080: 'http-alt',
  445: 'smb'
};
export const svc = p => PORTS[p] || String(p);
export const clone = o => JSON.parse(JSON.stringify(o));
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const toHex = c => '#' + c.map(v => (v | 0).toString(16).padStart(2, '0')).join('');
