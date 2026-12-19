// Segmented census of weird numbers in [lo, hi).
//
// 1. Multiplicative sieve gives σ(n) for the whole segment (no per-n
//    factoring): for every prime p ≤ √hi walk the multiples of p, p², …,
//    replacing the p-part of σ each time. What is left of n afterwards is
//    1 or one prime > √hi.
// 2. Pseudoperfect numbers are closed under multiples (6 = 1+2+3 ⇒
//    6k = k+2k+3k), so any multiple of a known primitive pseudoperfect number
//    is crossed out without looking at it.
// 3. Only abundant survivors are factored (by the small primes, the big
//    cofactor is known from step 1) and get the exact subset-sum test.

import { type Factor, classify, dfsStats, pseudoperfectAbundant, sigmaOf } from './weird.ts';

export interface SegmentStats {
  lo: number;
  hi: number;
  abundant: number;
  crossed: number; // abundant, multiple of a listed primitive pseudoperfect
  tested: number; // abundant survivors given the subset-sum test
  dfs: number;
  split: number;
  bitset: number;
  weird: number;
  primitive: number;
  oddAbundant: number;
  oddWeird: number;
  hardest: number; // tested n whose verdict needed the most work (exact path)
}

export interface WeirdRecord {
  n: number;
  abundance: number;
  primitive: boolean;
  /** largest prime factor */
  P: number;
  /** omega: number of distinct primes */
  omega: number;
  /** 2-adic valuation */
  v2: number;
  /** weird(n / P(n)) — for Hasler's conjecture */
  quotientWeird: boolean;
  method: 'dfs' | 'split' | 'bitset';
}

export function smallPrimes(limit: number): Int32Array {
  const sieve = new Uint8Array(limit + 1);
  const out: number[] = [];
  for (let i = 2; i <= limit; i++) {
    if (!sieve[i]) {
      out.push(i);
      for (let j = i * i; j <= limit; j += i) sieve[j] = 1;
    }
  }
  return Int32Array.from(out);
}

export function censusSegment(
  lo: number,
  hi: number,
  primes: Int32Array, // all primes ≤ √hi (at least)
  primitivePP: Float64Array, // ascending primitive pseudoperfect numbers
  onWeird: (r: WeirdRecord) => void,
  onTested?: (n: number, dfsNodes: number) => void,
  /** optional: counts[k] += #abundant n with cuts[k-1] <= n < cuts[k] (cuts ascending, cuts[-1] = 0) */
  abundantHist?: { cuts: Float64Array; counts: Float64Array },
): SegmentStats {
  const S = hi - lo;
  const sig = new Float64Array(S).fill(1);
  const rem = new Float64Array(S);
  for (let i = 0; i < S; i++) rem[i] = lo + i;
  const root = Math.floor(Math.sqrt(hi - 1));
  // small-prime part of each n: we record the smallest/next primes lazily by
  // re-dividing; to keep it cheap we only store σ and the cofactor here.
  for (let k = 0; k < primes.length; k++) {
    const p = primes[k];
    if (p > root) break;
    let pk = p; // p^e
    let prevTerm = 1; // 1 + p + … + p^(e-1)
    let term = 1 + p; // 1 + p + … + p^e
    while (pk < hi) {
      let start = Math.ceil(lo / pk) * pk;
      for (let j = start - lo; j < S; j += pk) {
        sig[j] = (sig[j] / prevTerm) * term;
        rem[j] /= p;
      }
      if (pk > hi / p) break;
      pk *= p;
      prevTerm = term;
      term = term * p + 1;
    }
  }
  const cross = new Uint8Array(S);
  for (let k = 0; k < primitivePP.length; k++) {
    const q = primitivePP[k];
    if (q >= hi) break;
    let j = Math.ceil(lo / q) * q;
    if (j === q) j += q; // q itself is not "a multiple"; it is pseudoperfect anyway
    for (j -= lo; j < S; j += q) cross[j] = 1;
  }

  const st: SegmentStats = {
    lo, hi, abundant: 0, crossed: 0, tested: 0, dfs: 0, split: 0, bitset: 0,
    weird: 0, primitive: 0, oddAbundant: 0, oddWeird: 0, hardest: 0,
  };
  let ci = 0;
  let nextCut = Infinity;
  if (abundantHist) {
    while (ci < abundantHist.cuts.length && abundantHist.cuts[ci] <= lo) ci++;
    nextCut = ci < abundantHist.cuts.length ? abundantHist.cuts[ci] : Infinity;
  }
  for (let i = 0; i < S; i++) {
    let s = sig[i];
    const n = lo + i;
    const r = rem[i];
    if (r > 1) s *= r + 1;
    if (s <= 2 * n) continue; // deficient or perfect
    st.abundant++;
    if (abundantHist) {
      while (n >= nextCut) { ci++; nextCut = ci < abundantHist.cuts.length ? abundantHist.cuts[ci] : Infinity; }
      abundantHist.counts[ci]++;
    }
    const odd = n % 2 === 1;
    if (odd) st.oddAbundant++;
    if (cross[i]) { st.crossed++; continue; }
    // primitivePP contains n itself if n is a listed primitive PP
    st.tested++;
    const f = factorSmooth(n, r, primes);
    const { pp, method } = pseudoperfectAbundant(f, n, s);
    st[method]++;
    onTested?.(n, dfsStats.nodes);
    if (method !== 'dfs') st.hardest = n;
    if (pp) continue;
    st.weird++;
    if (odd) st.oddWeird++;
    // primitive ⇔ every n/p is deficient (an abundant proper divisor of a
    // weird number is weird or pseudoperfect; the latter is impossible)
    let primitive = true;
    for (const [p, e] of f) {
      const g: Factor[] = f.map(([q, k]) => (q === p ? [q, k - 1] : [q, k]));
      if (e === 1) g.splice(g.findIndex(([q]) => q === p), 1);
      if (sigmaOf(g) > 2 * (n / p)) { primitive = false; break; }
    }
    if (primitive) st.primitive++;
    let P = 0, v2 = 0, Pe = 0;
    for (const [p, e] of f) { if (p > P) { P = p; Pe = e; } if (p === 2) v2 = e; }
    const qf: Factor[] = f.map(([q, k]) => (q === P ? [q, k - 1] : [q, k]));
    if (Pe === 1) qf.splice(qf.findIndex(([q]) => q === P), 1);
    onWeird({
      n, abundance: s - 2 * n, primitive, P, omega: f.length, v2,
      quotientWeird: classify(n / P, qf).weird, method: method as WeirdRecord['method'],
    });
  }
  return st;
}

/** Factor n given that n / bigCofactor is √hi-smooth. */
export function factorSmooth(n: number, big: number, primes: Int32Array): Factor[] {
  const out: Factor[] = [];
  let m = big > 1 ? n / big : n;
  for (let k = 0; m > 1; k++) {
    const p = primes[k];
    if (p * p > m) { out.push([m, 1]); m = 1; break; }
    if (m % p === 0) {
      let e = 0;
      while (m % p === 0) { m /= p; e++; }
      out.push([p, e]);
    }
  }
  if (big > 1) {
    // big may equal the last small factor pushed? no: big > √hi ≥ any sieved p
    const last = out[out.length - 1];
    if (last && last[0] === big) last[1]++;
    else out.push([big, 1]);
  }
  return out;
}
