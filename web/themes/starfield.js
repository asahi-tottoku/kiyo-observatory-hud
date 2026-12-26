/* プロセスの星の場（MOON から切り出した。2026-12-14）。背景（月・空の写真など）はテーマが描き、そのあとでこの場を描く。
     明るい星＝CPU の多い上位6（十字の光と札）。ほかのプロセス＝小さな星（大きさ＝メモリ、明るさ＝CPU）。
     またたきの速さ＝処理の切り替え/s のふだんとの比。起動＝橙の輪、終了＝赤の輪、端の点＝通信先（線は引かない）。
   starField() で 1 つ作り、毎フレーム field(w, h, now, dt, sc) を呼ぶ。sc:
     S（窓の短い辺）, R・cx・cy（星を置かない円。月の円盤。R=0 なら無し）, legItems（凡例）,
     noGo（星を置かない箱の一覧）, block（札を置かない箱の一覧）, footer（fieldFooter の opt） */
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import {
  C,
  rgba,
  off,
  named,
  kernelRate,
  fieldFooter,
  centerReadout,
  legend,
  causeSpot,
  causeText,
  causeDraw,
  textBox,
  joinBox,
  launchAt
} from './kit.js';
import { topPicker, pidSpots, startFits, sideLabels, extraNames, commLines, alarmTint } from './common5.js';

const LREF = 'SearchProtocolHost.exe'.padEnd(32, 'o'), // 起動の知らせの場所を空ける名前の長さ（32 文字ぶん）
  MEMX = Math.sqrt(2500 / 1500), // 星の大きさの上限（メモリ 2500MB 以上は同じ大きさ）
  TXT = 1000; // 原因の輪・札が文字か窓の外にかかるときの重さ（月の円盤にかかるときの 1 よりずっと重い）

// 星の光のにじみ（青白い玉）。一度だけ作って使い回す（星ごとにグラデーションを作らない）
let GLOW = null;
function glowImg() {
  if (GLOW) return GLOW;
  const c = off(64, 64),
    g = c.getContext('2d'),
    gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(220,232,255,1)');
  gr.addColorStop(1, 'rgba(220,232,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return (GLOW = c);
}

export function starField() {
  const pick = topPicker(6),
    spot = pidSpots(),
    // lay＝置き方の元（窓の大きさ・文字の大きさ・置かない所）ごとに覚えたもの。cap＝「原因: 名前」の札の文字と幅（名前ごと）、
    // pos＝星の場所（pid ごと）、grid＝狭い窓で細かく調べた当たり（星の種類・札の幅ごと）。新しい 4 つまで持つ
    st = { tw: 0, lay: new Map() };
  return function field(w, h, now, dt, sc) {
    const { S, R, cx, cy } = sc;
    // ---- 中央の CPU の場所（星を置く前に決めて、星をその上に置かない） ----
    const legItems = sc.legItems;
    const cs = Math.max(0.55, Math.min(1, Math.min(w / 900, h / 840) * 1.1)),
      lgB = legend(w, legItems, 16, false),
      rx = Math.max(56 * cs, w * 0.17), // HANABI と同じ（左上の起動の知らせ ▲ LAUNCH と重ねない）
      ry = Math.max(100 * cs, lgB[3] + 40 * cs),
      cpuBox = [rx - 50 * cs, ry - 40 * cs, rx + 50 * cs, ry + 30 * cs];

    // ---- 星＝プロセス ----
    const { all, top, topSet } = pick(now),
      at = new Map(),
      kW = Math.round(w) + 'x' + Math.round(h),
      dts = Math.min(0.1, dt);
    st.tw += dts * (1 + 2 * Math.min(2.5, kernelRate() || 1)); // またたきの速さ＝処理の切り替え/s のふだんとの比

    // ---- 星の置き場所 ----
    // どの星も「原因」になりうる。原因になると kit.js の causeSpot が、星のまわりに輪（半径 max(11, r0+5)+3）を描き、
    // 星の上（上に余地が無ければ下）に「原因: 名前」の札を出す。そこで、どの星も「輪と札が 07 の文字にかからず、
    // 窓の外へはみ出さない所」に置く。置かない所は、この一覧 noGo 1 つにまとめる（07 に文字を足したら、ここへ箱を足す）
    const la0 = launchAt(),
      lb0 = D.bursts[D.bursts.length - 1],
      lbOn = lb0 && now >= lb0.t && now - lb0.t < 3.5,
      noGo = [
        cpuBox, // 中央の CPU の数値
        lgB, // 右上の凡例
        // 左上の起動の知らせ（▲ LAUNCH・+N new processes。凡例と重なる窓では凡例の下へずれる）。出る間だけ空けると星が飛ぶので、
        // 名前 32 文字ぶんでいつも空ける。それより長い名前が出ている間だけ、その幅で空ける
        joinBox(
          textBox(`▲ LAUNCH  ${LREF}`, la0[0], la0[1], 15, 'left', true),
          textBox(`▲ LAUNCH  ${lbOn ? lb0.name || '' : ''}`, la0[0], la0[1], 15, 'left', true),
          textBox('+999 new processes / 2s', la0[0], la0[1] + 18, 11)
        ),
        [0, textBox('REMOTE', 0, h - 10, 10)[1] - 2, w, h], // 下の文字（REMOTE・またたき）の帯。文字の大きさに合わせて伸びる
        // 窓の外（輪と札が窓の端で切れないように）
        [-1e4, -1e4, 0, 1e4],
        [w, -1e4, 1e4, 1e4],
        [-1e4, -1e4, 1e4, 0],
        [-1e4, h, 1e4, 1e4]
      ];
    for (const b of sc.noGo || []) noGo.push(b); // 背景に描いた文字など（テーマが渡す）
    if (!D.S) noGo.push(textBox('NO DATA', w / 2, h / 2, 14, 'center'));
    const tb = textBox('原因', 0, 0, 11, 'left', true),
      lbUp = -tb[1] + 2,
      lbDn = tb[3] + 2,
      // 置き方の元（窓の大きさ・文字の大きさ・置かない所）。変わらない間は、星ごとに覚えた場所をそのまま使う
      lk = [w, h, R].map(Math.round).join() + '|' + lbUp.toFixed(2) + '|' + noGo.map(b => b.map(Math.round).join()).join('|');
    let L = st.lay.get(lk);
    if (!L) {
      if (st.lay.size >= 4) st.lay.delete(st.lay.keys().next().value); // 古いものから捨てる（07 を別の大きさでも描くときに、毎回選び直さない）
      st.lay.set(lk, (L = { cap: new Map(), pos: new Map(), grid: new Map() }));
    }
    if (L.pos.size > 1500) for (const q of L.pos.keys()) if (!D.nodes.has(q)) L.pos.delete(q);
    // 「原因: 名前」の札の文字と幅（名前ごとに覚えておく）。窓より長い名前は、causeSpot と同じ kit.js の causeText で「…」で切る。
    // hw＝場所選びで見る札の幅の半分（causeSpot の幅より左右 2px 広く取り、4px 単位に切り上げる。窓の幅の半分まで）
    const capOf = nm => {
      let v = L.cap.get(nm);
      if (!v) {
        const tx = causeText(nm, w - 16),
          q = textBox(tx, 0, 0, 11, 'left', true),
          tw = q[2] - q[0] - 4;
        L.cap.set(nm, (v = { tx, tw, hw: Math.min(Math.floor(w / 2), Math.ceil((tw / 2 + 8) / 4) * 4) }));
      }
      return v;
    };
    const kS = Math.max(0.8, S / 800),
      rrOf = (big, mem) => (big ? 1.6 + 1.6 * mem : 0.5 + 1.2 * mem) * kS,
      // 輪と札の大きさは、メモリが一番多いときの星の大きさで取る（メモリが動いても星の場所・輪の大きさが変わらない）
      r0B = rrOf(true, MEMX) + 2,
      r0S = rrOf(false, MEMX) + 2,
      // 原因になったときの輪の半径（太さ・光のぶんの余白を足す）と「原因:」の札の箱（causeSpot と同じ置き方）。
      // 何度も呼ぶので、毎回同じ入れ物 G に入れて返す（[半径, 札の x0, y0, x1, y1]）
      G = [0, 0, 0, 0, 0],
      geo = (x, y, r0, hw) => {
        const base = Math.max(11, r0 + 5),
          oy = base + 3,
          ly = y - oy - 11 < 55 ? y + oy + 16 : y - oy - 8,
          lx = Math.max(hw, Math.min(w - hw, x));
        G[0] = base + 6;
        G[1] = lx - hw;
        G[2] = ly - lbUp;
        G[3] = lx + hw;
        G[4] = ly + lbDn;
        return G;
      },
      // 原因の輪が月の円盤の絵にかかるか（できれば避ける。狭い窓では許す）。
      // 「原因:」の札まで円盤から離すと、狭い窓では星が端へ寄って左右の札が出なくなるので、札は見ない（文字は円盤の上でも読める）
      onDisk = (x, y, r0) => Math.hypot(x - cx, y - cy) < R + Math.max(11, r0 + 5) + 6,
      // 上位の星から左右の札へ引く線（common5.js の sideLabels：星→(札の端±110, 札の高さ)→札）が月の円盤を通るか
      segIn = (x0, y0, x1, y1, r) => {
        const vx = x1 - x0,
          vy = y1 - y0,
          t = Math.max(0, Math.min(1, ((cx - x0) * vx + (cy - y0) * vy) / (vx * vx + vy * vy || 1)));
        return Math.hypot(x0 + t * vx - cx, y0 + t * vy - cy) < r;
      },
      lineHits = (x, y) => {
        const lx = x < cx ? 14 : w - 14,
          ex = lx + (x < cx ? 110 : -110),
          ly = Math.max(70, Math.min(h - 60, y)) + 3;
        return segIn(x, y, ex, ly, R + 3) || segIn(ex, ly, lx, ly, R + 3);
      },
      cw = R * 1.2, // 上位の星は月の真上・真下の列に置かない（左右の札へ引く線が月を横切らないように）
      ov = (b, x0, y0, x1, y1) =>
        Math.max(0, Math.min(b[2], x1) - Math.max(b[0], x0)) * Math.max(0, Math.min(b[3], y1) - Math.max(b[1], y0)),
      // 星を (x, y) に置いて原因になったときの「当たり」。文字・窓の外にかかると TXT ×（重なる面積＋4）、
      // 月の円盤にかかる・上位の星の札の線が月を通る・上位の星が月の列に入ると 1 ずつ（文字をずっと重く見る）
      cost = (x, y, r0, hw, big) => {
        const g = geo(x, y, r0, hw),
          ring = g[0],
          a0 = g[1],
          a1 = g[2],
          a2 = g[3],
          a3 = g[4];
        let c = 0;
        for (let i = 0; i < noGo.length; i++) {
          const b = noGo[i],
            nx = Math.max(b[0], Math.min(b[2], x)) - x,
            ny = Math.max(b[1], Math.min(b[3], y)) - y;
          if (nx * nx + ny * ny < ring * ring) c += TXT * (4 + ov(b, x - ring, y - ring, x + ring, y + ring));
          if (b[0] < a2 && b[2] > a0 && b[1] < a3 && b[3] > a1) c += TXT * (4 + ov(b, a0, a1, a2, a3));
        }
        return c + (onDisk(x, y, r0) ? 1 : 0) + (big && lineHits(x, y) ? 1 : 0) + (big && Math.abs(x - cx) < cw ? 1 : 0);
      };
    const place = (pid, big, nm) => {
      // 上位の星と小さな星の場所を pid ごとに両方覚える（上位6 に出入りしても、それぞれ前と同じ場所に戻る）
      let old = L.pos.get(pid);
      if (!old || old.nm !== nm) L.pos.set(pid, (old = { nm })); // 同じ pid が別の名前で使い回されたら選び直す（札の幅が変わる）
      const kb = big ? 'B' : 's';
      if (old[kb]) return old[kb];
      // 窓全体に散らす（プロセスごとの乱数。同じ pid はいつも同じ順で同じ場所を試す）。月の円盤の上には置かない。
      // 上位の星は左右の札の欄（およそ 130px）と月の列（月の真上・真下）に置かない。
      // 試した場所のうち当たり 0 の最初の所を使う（＝まず輪が月の円盤にかからない所を探す）。無ければ当たりの一番少ない所。
      const uv = spot(pid, kW, r => Array.from({ length: 64 }, r)),
        r0 = big ? r0B : r0S,
        hw = capOf(nm).hw,
        rg = geo(0, 0, r0, hw)[0] + 1, // 原因の輪が窓の端で切れないよう、端から輪の半径ぶんは空ける
        xm = Math.max(big && w > 420 ? 130 : w * 0.04, rg),
        min = R * 1.25,
        la = cx - cw - xm,
        lb = w - xm - (cx + cw),
        side = big && la > 10 && lb > 10, // 上位の星：月の列をはさんだ左右の帯に置く
        xyOf = (u, v, y0, y1, sd) => {
          const t = u * (sd ? la + lb : w - 2 * xm);
          let x = sd ? (t < la ? xm + t : cx + cw + t - la) : xm + t,
            y = y0 + v * (y1 - y0);
          const dx = x - cx,
            dy = y - cy,
            d = Math.hypot(dx, dy);
          if (d < min) [x, y] = d > 1 ? [cx + (dx * min) / d, cy + (dy * min) / d] : [cx + min, cy]; // 月の円盤から外へ出す
          return [x, y];
        },
        y0 = Math.max(h * 0.12, rg),
        y1 = Math.max(y0 + 10, h - 34);
      let best = null,
        bc = Infinity;
      for (let i = 0; i < uv.length && bc > 0; i += 2) {
        const p = xyOf(uv[i], uv[i + 1], y0, y1, side),
          c = cost(p[0], p[1], r0, hw, big);
        if (c < bc) [best, bc] = [p, c];
      }
      if (bc >= TXT) {
        // 散らした場所がどれも文字か窓の外にかかる（狭い窓・大きな文字）：窓全体を細かく調べ、当たりの一番少ない所へ置く
        // （同じなら、この星の最初の場所に近い所。星が 1 か所に固まらないように）。上位の星も月の列まで広げて調べる（当たり 1）
        const gk = (big ? 'B' : 's') + hw,
          nx = Math.min(64, Math.max(12, Math.ceil((w - 2 * xm) / 6))),
          ny = Math.min(48, Math.max(8, Math.ceil((h - 2 * rg) / 5))),
          sx = (w - 2 * xm) / nx,
          sy = (h - 2 * rg) / (ny - 1);
        let g = L.grid.get(gk);
        if (!g) {
          g = new Float32Array(nx * ny * 3); // [x, y, 当たり] を並べる
          let n = 0;
          for (let j = 0; j < ny; j++)
            for (let i = 0; i < nx; i++) {
              const x = xm + ((i + 0.5) / nx) * (w - 2 * xm),
                y = rg + (j / (ny - 1)) * (h - 2 * rg);
              if (Math.hypot(x - cx, y - cy) < min) continue; // 月の円盤の上には置かない
              g[n++] = x;
              g[n++] = y;
              g[n++] = cost(x, y, r0, hw, big);
            }
          L.grid.set(gk, (g = g.subarray(0, n)));
        }
        const [ax, ay] = xyOf(uv[0], uv[1], y0, y1, side);
        let bd = Infinity;
        for (let j = 0; j < g.length; j += 3) {
          const c = g[j + 2];
          if (c > bc) continue;
          const d = (g[j] - ax) ** 2 + (g[j + 1] - ay) ** 2;
          if (c < bc || d < bd) [best, bc, bd] = [[g[j], g[j + 1]], c, d];
        }
        // 調べた点の間で少しずらす（同じ点に星が重ならないように）。当たりが増えるずらし方は使わない
        for (let k = 2; k < 18; k += 2) {
          const x = best[0] + (uv[k] - 0.5) * sx,
            y = best[1] + (uv[k + 1] - 0.5) * sy;
          if (Math.hypot(x - cx, y - cy) >= min && cost(x, y, r0, hw, big) <= bc) {
            best = [x, y];
            break;
          }
        }
      }
      old[kb] = best;
      return best;
    };
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gi = glowImg();
    for (const p of all) {
      const big = topSet.has(p.o.pid),
        c = Math.min(1, (+p.o.cpu || 0) / (big ? 25 : 10)),
        col = p.dead ? C.crit : p.fresh ? C.warn : null,
        mem = Math.sqrt(Math.min(2500, Math.max(0, +p.o.mem || 0)) / 1500),
        rr = rrOf(big, mem),
        [x, y] = place(p.o.pid, big, p.o.name),
        ph = (p.o.pid % 97) * 0.37,
        tw = 0.75 + 0.25 * Math.sin(st.tw * (1.3 + (p.o.pid % 7) * 0.15) + ph),
        a = (col ? 0.95 : big ? 0.55 + 0.45 * c : 0.15 + 0.6 * c) * p.fade * tw;
      at.set(p.o.pid, [x, y, big ? r0B : r0S]); // 3 つ目＝原因の輪の大きさの元（場所選びと同じ大きさで描く）
      ctx.globalAlpha = 0.8 * a;
      ctx.drawImage(gi, x - rr * 4, y - rr * 4, rr * 8, rr * 8);
      ctx.globalAlpha = 1;
      ctx.fillStyle = rgba(col || [238, 243, 255], a);
      ctx.beginPath();
      ctx.arc(x, y, rr * 0.55, 0, 7);
      ctx.fill();
      if (big) {
        // 十字の光（明るい星）
        const L = rr * (3 + 3 * c) * tw;
        ctx.strokeStyle = rgba([220, 232, 255], 0.5 * a);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x - L, y);
        ctx.lineTo(x + L, y);
        ctx.moveTo(x, y - L);
        ctx.lineTo(x, y + L);
        ctx.stroke();
      }
      if (col) {
        ctx.strokeStyle = rgba(col, a);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(x, y, rr * 3 + 3, 0, 7);
        ctx.stroke();
      }
    }
    ctx.restore();

    // ---- 中央の CPU・凡例・札・通信先 ----
    centerReadout(rx, ry, cs);
    const fits = startFits(w, now, legItems, cpuBox);
    if (R > 0) fits.blockBox(cx - R, cy - R, cx + R, cy + R);
    for (const b of sc.block || []) fits.blockBox(...b);
    for (const pid of topSet) {
      const q = at.get(pid);
      if (q) fits.blockBox(q[0] - 6, q[1] - 6, q[0] + 6, q[1] + 6); // 上位の星の上に札や原因の文字を置かない
    }
    const cz = causeSpot(fits, all, pid => at.get(pid), w, now);
    if (cz) {
      // 札の文字（「…」での切り方）と場所は causeSpot が決める（capOf も同じ causeText で切るので、ここで置き直さない）
      fits.blockBox(cz.x - 20, cz.y - 20, cz.x + 20, cz.y + 20); // 原因の輪（半径 最大 17 ほど）の上に札や通信先の名前を置かない（大きさが脈打っても札が動かないよう決まった大きさで取る）
    }
    const lv = sideLabels(
      fits,
      top.filter(p => p && at.has(p.o.pid)).map(p => ({ p, at: at.get(p.o.pid) })),
      w,
      h,
      cx,
      { plate: 'rgba(2,5,12,.6)' }
    );
    const where = pid => at.get(pid) || null;
    if (lv === 'many') extraNames(fits, all, topSet, where, named);
    const E = commLines(w, h, where, fits, { col: '#cfdcff', lines: false });
    causeDraw(cz);

    alarmTint(w, h, cx, cy);
    legend(w, legItems);
    fieldFooter(w, h, now, cx, cy, R, E.list.length, 'またたき', sc.footer || {});
  };
}
