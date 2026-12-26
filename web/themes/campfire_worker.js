/* 焚き火の炎の流体を、画面の描画とは別の糸で計算するワーカー（2026-11-30 夜）。
   受け取る: { sim: 進める炎の時間, src, pow, bufs: 書き込み先 4 つ（TT・S・u・v。使い回し） }
   返す:     { t: 炎の時刻, ms: 計算にかかった時間, bufs }（bufs は持ち主ごと返す＝写しを作らない） */
import { advance, FL0, N } from './campfire_fluid.js';
let t = 0;
self.onmessage = e => {
  const { sim, src, pow, bufs } = e.data,
    t0 = performance.now();
  t = advance(sim, t, src, pow);
  const out = (bufs && bufs.length === 4 ? bufs : [0, 0, 0, 0].map(() => new ArrayBuffer(N * 4))).map(b =>
    b.byteLength === N * 4 ? b : new ArrayBuffer(N * 4)
  );
  [FL0.TT, FL0.S, FL0.u, FL0.v].forEach((f, n) => new Float32Array(out[n]).set(f));
  self.postMessage({ t, ms: performance.now() - t0, bufs: out }, out);
};
