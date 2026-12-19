// Web Worker: explain one n, or scan a window for weird numbers with the same
// segmented engine the census used.
import { explain } from './weird.ts';
import { censusSegment, smallPrimes } from './census.ts';
import { classify } from './weird.ts';

let pp: Float64Array | null = null;
function primitivePP(): Float64Array {
  if (pp) return pp;
  const B = 200_000, out: number[] = [], isPP = new Uint8Array(B + 1);
  for (let n = 2; n <= B; n++) {
    if (isPP[n]) continue;
    if (classify(n).pseudoperfect) { out.push(n); for (let j = 2 * n; j <= B; j += n) isPP[j] = 1; }
  }
  return (pp = Float64Array.from(out));
}

self.onmessage = (e: MessageEvent) => {
  const m = e.data;
  if (m.type === 'explain') {
    const t = performance.now();
    const r = explain(m.n);
    self.postMessage({ type: 'explain', n: m.n, r, ms: performance.now() - t });
  } else if (m.type === 'scan') {
    const { lo, hi } = m as { lo: number; hi: number };
    const primes = smallPrimes(Math.ceil(Math.sqrt(hi)) + 10);
    const list: { n: number; primitive: boolean }[] = [];
    const SEG = 1 << 18;
    let abundant = 0, tested = 0;
    const t = performance.now();
    for (let s = lo; s < hi; s += SEG) {
      const st = censusSegment(s, Math.min(hi, s + SEG), primes, primitivePP(), (r) => list.push({ n: r.n, primitive: r.primitive }));
      abundant += st.abundant; tested += st.tested;
      self.postMessage({ type: 'progress', done: Math.min(hi, s + SEG) - lo, of: hi - lo });
    }
    self.postMessage({ type: 'scan', lo, hi, list, abundant, tested, ms: performance.now() - t });
  }
};
