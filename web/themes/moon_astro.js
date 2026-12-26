/* 月の位置と満ち欠け（suncalc と同じ簡略式。外へは何も送らない）。テーマ「MOON」が使う。
   date＝日時、lat・lng＝見る場所（度）。戻り値:
     inc＝位相角（0＝満月、π＝新月）、fraction＝輝いている割合、phase＝0 新月 → 0.5 満月 → 1、
     limb＝輝いている側の向き（天頂から東回り。画面では上から反時計回り）、north＝天の北の向き（天頂から）、alt＝高さ、az＝方位（南から西回り）、dist＝距離(km) */
const PI = Math.PI,
  rad = PI / 180,
  dayMs = 864e5,
  J1970 = 2440588,
  J2000 = 2451545,
  e = rad * 23.4397;
const toDays = d => d.valueOf() / dayMs - 0.5 + J1970 - J2000;
const ra = (l, b) => Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
const dec = (l, b) => Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
const sidereal = (d, lw) => rad * (280.16 + 360.9856235 * d) - lw;
function sunCoords(d) {
  const M = rad * (357.5291 + 0.98560028 * d),
    C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)),
    L = M + C + rad * 102.9372 + PI;
  return { dec: dec(L, 0), ra: ra(L, 0) };
}
function moonCoords(d) {
  const L = rad * (218.316 + 13.176396 * d),
    M = rad * (134.963 + 13.064993 * d),
    F = rad * (93.272 + 13.22935 * d),
    l = L + rad * 6.289 * Math.sin(M),
    b = rad * 5.128 * Math.sin(F);
  return { ra: ra(l, b), dec: dec(l, b), dist: 385001 - 20905 * Math.cos(M) };
}
export function moonState(date, lat, lng) {
  const d = toDays(date),
    s = sunCoords(d),
    m = moonCoords(d),
    sd = 149598000;
  const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra)),
    inc = Math.atan2(sd * Math.sin(phi), m.dist - sd * Math.cos(phi)),
    angle = Math.atan2(
      Math.cos(s.dec) * Math.sin(s.ra - m.ra),
      Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra)
    );
  const H = sidereal(d, rad * -lng) - m.ra,
    p = rad * lat,
    alt = Math.asin(Math.sin(p) * Math.sin(m.dec) + Math.cos(p) * Math.cos(m.dec) * Math.cos(H)),
    q = Math.atan2(Math.sin(H), Math.tan(p) * Math.cos(m.dec) - Math.sin(m.dec) * Math.cos(H));
  return {
    inc,
    fraction: (1 + Math.cos(inc)) / 2,
    phase: 0.5 + (0.5 * inc * Math.sign(angle)) / PI,
    limb: angle - q,
    north: -q,
    alt,
    az: Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(p) - Math.tan(m.dec) * Math.cos(p)), // 方位（南から西回り。JAPAN の畳の月光が使う）
    dist: m.dist
  };
}
/* 太陽の高さ（ラジアン）。date＝日時、lat・lng＝見る場所（度）。景色の時刻（daylight.js）が使う */
export function sunAlt(date, lat, lng) {
  const d = toDays(date),
    s = sunCoords(d),
    H = sidereal(d, rad * -lng) - s.ra,
    p = rad * lat;
  return Math.asin(Math.sin(p) * Math.sin(s.dec) + Math.cos(p) * Math.cos(s.dec) * Math.cos(H));
}
