// Weird numbers: abundant (σ(n) > 2n) but not pseudoperfect (no set of
// distinct proper divisors sums to n).
//
// The whole engine rests on one complement trick: a subset of the proper
// divisors sums to n exactly when the *other* proper divisors sum to
// s(n) − n = σ(n) − 2n, the abundance. The abundance is usually far smaller
// than n, so the subset-sum target shrinks from n to a(n), and only the
// divisors ≤ a(n) can take part.

export type Factor = [p: number, e: number];

/** Trial-division factorisation (fine for n < 2^53 with small factors; the
 * census passes the large cofactor in separately). */
export function factorize(n: number): Factor[] {
  const out: Factor[] = [];
  let m = n;
  for (const p of [2, 3]) {
    if (m % p === 0) {
      let e = 0;
      while (m % p === 0) { m /= p; e++; }
      out.push([p, e]);
    }
  }
  for (let p = 5, step = 2; p * p <= m; p += step, step = 6 - step) {
    if (m % p === 0) {
      let e = 0;
      while (m % p === 0) { m /= p; e++; }
      out.push([p, e]);
    }
  }
  if (m > 1) out.push([m, 1]);
  return out;
}

export function sigmaOf(f: Factor[]): number {
  let s = 1;
  for (const [p, e] of f) {
    let t = 1, pk = 1;
    for (let i = 0; i < e; i++) { pk *= p; t += pk; }
    s *= t;
  }
  return s;
}

/** All divisors, ascending. */
export function divisorsOf(f: Factor[]): number[] {
  let ds = [1];
  for (const [p, e] of f) {
    const next: number[] = [];
    for (const d of ds) {
      let x = d;
      for (let i = 0; i <= e; i++) { next.push(x); x *= p; }
    }
    ds = next;
  }
  return ds.sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------
// Subset sum over a divisor list.

/** Bitset subset-sum: can a subset of `items` (each used at most once) sum to
 * exactly `target`? Items larger than the target are ignored by the caller. */
export function subsetSumBitset(items: number[], target: number): boolean {
  if (target === 0) return true;
  const words = (target >>> 5) + 1;
  const bs = new Uint32Array(words);
  bs[0] = 1;
  const tw = target >>> 5, tb = 1 << (target & 31);
  let reach = 0; // highest sum reachable so far
  for (const v of items) {
    if (v > target) continue;
    // shift-or, high to low so each item is used once
    const ws = v >>> 5, bsh = v & 31;
    const hi = Math.min(target, reach + v) >>> 5;
    if (bsh === 0) {
      for (let i = hi; i >= ws; i--) bs[i] |= bs[i - ws];
    } else {
      const inv = 32 - bsh;
      for (let i = hi; i > ws; i--) {
        bs[i] |= (bs[i - ws] << bsh) | (bs[i - ws - 1] >>> inv);
      }
      bs[ws] |= bs[0] << bsh;
    }
    reach = Math.min(target, reach + v);
    if (bs[tw] & tb) return true;
  }
  return (bs[tw] & tb) !== 0;
}

/** Bitset of every subset sum of `items` (0..total). */
export function allSubsetSums(items: number[]): { bits: Uint32Array; total: number } {
  let total = 0;
  for (const v of items) total += v;
  const bs = new Uint32Array((total >>> 5) + 1);
  bs[0] = 1;
  let reach = 0;
  for (const v of items) {
    const ws = v >>> 5, bsh = v & 31;
    const hi = (reach + v) >>> 5;
    if (bsh === 0) {
      for (let i = hi; i >= ws; i--) bs[i] |= bs[i - ws];
    } else {
      const inv = 32 - bsh;
      for (let i = hi; i > ws; i--) {
        bs[i] |= (bs[i - ws] << bsh) | (bs[i - ws - 1] >>> inv);
      }
      bs[ws] |= bs[0] << bsh;
    }
    reach += v;
  }
  return { bits: bs, total };
}

const has = (bs: Uint32Array, x: number) => (bs[x >>> 5] & (1 << (x & 31))) !== 0;

/** Greedy largest-first DFS with a node budget. Returns true if it found a
 * subset, false if it proved there is none, null if the budget ran out. */
/** Nodes used by the most recent subsetSumDfs call (instrumentation). */
export const dfsStats = { nodes: 0 };

export function subsetSumDfs(desc: number[], target: number, budget: number): boolean | null {
  const n = desc.length;
  const suffix = new Float64Array(n + 1);
  for (let i = n - 1; i >= 0; i--) suffix[i] = suffix[i + 1] + desc[i];
  let nodes = 0;
  let out = false;
  const rec = (i: number, t: number): boolean => {
    if (t === 0) return true;
    if (++nodes > budget) throw 0;
    if (suffix[i] < t) return false;
    for (let j = i; j < n; j++) {
      if (suffix[j] < t) return false;
      const v = desc[j];
      if (v > t) continue;
      if (rec(j + 1, t - v)) return true;
    }
    return false;
  };
  try { out = rec(0, target); } catch { dfsStats.nodes = nodes; return null; }
  dfsStats.nodes = nodes;
  return out;
}

export type Method = 'dfs' | 'split' | 'bitset';

export interface Verdict {
  n: number;
  sigma: number;
  abundance: number; // σ(n) − 2n
  abundant: boolean;
  pseudoperfect: boolean;
  weird: boolean;
  method: Method | null;
}

/**
 * Exact pseudoperfect test for an abundant n with factorisation f.
 * target = abundance a = σ(n) − 2n (complement trick).
 *
 * Exact methods:
 *  - 'bitset': subset-sum bitset over divisors ≤ a, cost ~ d(n)·a/32.
 *  - 'split' : n = m·q with q the largest prime, exponent 1. Every divisor is
 *    d or d·q with d | m, so a subset sum is s1 + q·s2 with s1, s2 ∈ T, the
 *    subset sums of div(m). One bitset T of size σ(m) answers it:
 *    a is reachable ⇔ ∃ s2 ∈ T with a − q·s2 ∈ T. Cost ~ d(m)·σ(m)/32,
 *    tiny when q is large (σ(m) ≈ σ(n)/q).
 */
export function pseudoperfectAbundant(
  f: Factor[], n: number, sigma: number, budget = 4000,
): { pp: boolean; method: Method } {
  const a = sigma - 2 * n;
  const divs = divisorsOf(f);
  const usable: number[] = [];
  for (let i = divs.length - 1; i >= 0; i--) if (divs[i] <= a) usable.push(divs[i]);
  // a itself is a divisor -> trivially reachable
  dfsStats.nodes = 0;
  if (usable.length && usable[0] === a) return { pp: true, method: 'dfs' };
  const quick = subsetSumDfs(usable, a, budget);
  if (quick !== null) return { pp: quick, method: 'dfs' };

  let q = 0, qe = 0;
  for (const [p, e] of f) if (p > q) { q = p; qe = e; }
  const dCount = divs.length;
  const costBitset = usable.length * (a / 32);
  let costSplit = Infinity;
  let m = 0, sm = 0;
  if (qe === 1) {
    m = n / q;
    sm = sigma / (q + 1);
    costSplit = (dCount / 2) * (sm / 32) + sm;
  }
  if (costSplit < costBitset) {
    const mf = f.filter(([p]) => p !== q);
    const { bits } = allSubsetSums(divisorsOf(mf));
    // s2 ranges over T; s1 = a − q·s2 must lie in [0, σ(m)] and in T
    const lo = Math.max(0, Math.ceil((a - sm) / q));
    const hi = Math.floor(a / q);
    for (let s2 = lo; s2 <= hi; s2++) {
      if (has(bits, s2) && has(bits, a - q * s2)) return { pp: true, method: 'split' };
    }
    void m;
    return { pp: false, method: 'split' };
  }
  return { pp: subsetSumBitset(usable.slice().reverse(), a), method: 'bitset' };
}

export function classify(n: number, f: Factor[] = factorize(n)): Verdict {
  const sigma = sigmaOf(f);
  const abundance = sigma - 2 * n;
  if (abundance < 0) {
    return { n, sigma, abundance, abundant: false, pseudoperfect: false, weird: false, method: null };
  }
  if (abundance === 0) {
    // perfect numbers are pseudoperfect by definition (all proper divisors)
    return { n, sigma, abundance, abundant: false, pseudoperfect: true, weird: false, method: null };
  }
  const { pp, method } = pseudoperfectAbundant(f, n, sigma);
  return { n, sigma, abundance, abundant: true, pseudoperfect: pp, weird: !pp, method };
}

export const isWeird = (n: number) => classify(n).weird;

/** Largest-first DFS that returns the subset itself (or null if none;
 * undefined if the node budget ran out). */
export function subsetDfsPath(desc: number[], target: number, budget: number): number[] | null | undefined {
  const n = desc.length;
  const suffix = new Float64Array(n + 1);
  for (let i = n - 1; i >= 0; i--) suffix[i] = suffix[i + 1] + desc[i];
  const path: number[] = [];
  let nodes = 0;
  const rec = (i: number, t: number): boolean => {
    if (t === 0) return true;
    if (++nodes > budget) throw 0;
    for (let j = i; j < n; j++) {
      if (suffix[j] < t) return false;
      const v = desc[j];
      if (v > t) continue;
      path.push(v);
      if (rec(j + 1, t - v)) return true;
      path.pop();
    }
    return false;
  };
  try { return rec(0, target) ? path : null; } catch { return undefined; }
}

export interface Explained {
  verdict: Verdict;
  factors: Factor[];
  divisors: number[]; // proper divisors, ascending
  /** proper divisors summing to n (complement of the abundance subset), if pseudoperfect */
  toN: number[] | null;
  /** the subset summing to the abundance a, if any */
  toA: number[] | null;
}

/** Everything the demo shows for one n. */
export function explain(n: number, budget = 2_000_000): Explained {
  const factors = factorize(n);
  const verdict = classify(n, factors);
  const divisors = divisorsOf(factors).filter((d) => d < n);
  let toA: number[] | null = null, toN: number[] | null = null;
  if (verdict.pseudoperfect) {
    const a = verdict.abundance;
    const usable = divisors.filter((d) => d <= a).reverse();
    const p = a === 0 ? [] : subsetDfsPath(usable, a, budget) ?? (a <= 5e7 ? findSubset(usable, a) : null);
    if (p) {
      toA = p.slice().sort((x, y) => x - y);
      const drop = new Set(p);
      toN = divisors.filter((d) => !drop.has(d));
    }
  }
  return { verdict, factors, divisors, toN, toA };
}

/** One explicit subset of proper divisors summing to n, or null. */
export function witness(n: number): number[] | null {
  return explain(n).toN;
}

/** DP subset reconstruction (small targets only; used by the demo). */
export function findSubset(desc: number[], target: number): number[] | null {
  if (target === 0) return [];
  if (target > 5e7) return null;
  // parent[s] = index of item that first reached s
  const from = new Int32Array(target + 1).fill(-1);
  const reached = new Uint8Array(target + 1);
  reached[0] = 1;
  for (let i = 0; i < desc.length; i++) {
    const v = desc[i];
    for (let s = target; s >= v; s--) {
      if (!reached[s] && reached[s - v]) { reached[s] = 1; from[s] = i; }
    }
    if (reached[target]) break;
  }
  if (!reached[target]) return null;
  const out: number[] = [];
  let s = target;
  while (s > 0) { const i = from[s]; out.push(desc[i]); s -= desc[i]; }
  return out;
}
