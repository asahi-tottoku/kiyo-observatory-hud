/* テーマ HUBBLE の空の計算（2026-12-14）。どれも事実の値から計算する（飾りではない）。
     赤道座標（赤経・赤緯。度）→ 銀河座標（l・b。度）は J2000 の北銀極（赤経 192.85948°、赤緯 27.12825°、l_NCP 122.93192°）で直す。
     太陽の位置は日付からの近似式（誤差 0.01° ほど。天文年鑑の低精度の式）。
     ハッブルは太陽から 50° 以内には望遠鏡を向けない（STScI の HST の決まり。SUN_AVOID）。 */
const D2R = Math.PI / 180;
export const SUN_AVOID = 50;

/* 赤経 ra・赤緯 de（度）→ [l, b]（度。l は 0〜360） */
export function eq2gal(ra, de) {
  const a = ra * D2R,
    d = de * D2R,
    aG = 192.85948 * D2R,
    dG = 27.12825 * D2R,
    sb = Math.sin(d) * Math.sin(dG) + Math.cos(d) * Math.cos(dG) * Math.cos(a - aG),
    l =
      122.93192 -
      Math.atan2(Math.cos(d) * Math.sin(a - aG), Math.sin(d) * Math.cos(dG) - Math.cos(d) * Math.sin(dG) * Math.cos(a - aG)) / D2R;
  return [((l % 360) + 360) % 360, Math.asin(Math.max(-1, Math.min(1, sb))) / D2R];
}

/* 日時（ミリ秒）→ 太陽の [赤経, 赤緯]（度） */
export function sunEq(ms) {
  const n = (ms - Date.UTC(2000, 0, 1, 12)) / 864e5,
    L = 280.46 + 0.9856474 * n,
    g = (357.528 + 0.9856003 * n) * D2R,
    lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D2R,
    e = (23.439 - 4e-7 * n) * D2R,
    ra = Math.atan2(Math.cos(e) * Math.sin(lam), Math.cos(lam)) / D2R;
  return [(ra + 360) % 360, Math.asin(Math.sin(e) * Math.sin(lam)) / D2R];
}

/* 2 つの方向（経度・緯度。度）の間の角度（度）。赤道座標でも銀河座標でも同じ */
export function sep(l1, b1, l2, b2) {
  const c = Math.sin(b1 * D2R) * Math.sin(b2 * D2R) + Math.cos(b1 * D2R) * Math.cos(b2 * D2R) * Math.cos((l1 - l2) * D2R);
  return Math.acos(Math.max(-1, Math.min(1, c))) / D2R;
}

/* 銀河経度の差 l - L を -180〜180 に */
export const dl = (l, L) => ((((l - L + 180) % 360) + 360) % 360) - 180;

/* その場所で、天の北が画面（銀河座標。上＝銀河の北、左へ l が増える）の上から左回りに何度かたむくか（度） */
export function northTilt(ra, de) {
  const e = 0.01,
    [l0, b0] = eq2gal(ra, de),
    [l1, b1] = eq2gal(ra, Math.min(89.99, de + e)),
    sx = -dl(l1, l0) * Math.cos(b0 * D2R), // 画面の右向き（l が減る向き）
    sy = b1 - b0; // 画面の上向き
  return Math.atan2(-sx, sy) / D2R;
}

/* 中心 (l0, b0)・半径 r 度の小円を、銀河座標の点の列（[l, b]）で返す（③ 全天の太陽の範囲を描くため） */
export function smallCircle(l0, b0, r, n = 96) {
  const p = [],
    ct = Math.cos(r * D2R),
    stt = Math.sin(r * D2R),
    la = l0 * D2R,
    ba = b0 * D2R;
  for (let i = 0; i <= n; i++) {
    const az = (i / n) * 2 * Math.PI,
      sb = Math.sin(ba) * ct + Math.cos(ba) * stt * Math.cos(az),
      b = Math.asin(sb),
      l = la + Math.atan2(Math.sin(az) * stt * Math.cos(ba), ct - Math.sin(ba) * sb);
    p.push([(((l / D2R) % 360) + 360) % 360, b / D2R]);
  }
  return p;
}
