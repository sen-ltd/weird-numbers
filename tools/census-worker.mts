// Worker: runs whole chunks [lo, hi) as 2^20-sized segments and aggregates.
import { parentPort, workerData } from 'node:worker_threads';
import { censusSegment, smallPrimes, type WeirdRecord } from '../src/census.ts';
import { dfsStats } from '../src/weird.ts';

const { N, primitivePP, keepBelow } = workerData as { N: number; primitivePP: number[]; keepBelow: number };
const primes = smallPrimes(Math.ceil(Math.sqrt(N)) + 100);
const pp = Float64Array.from(primitivePP);
const SEG = 1 << 20;
const L = 40;
const cutSet = new Set<number>();
for (let k = 1; 2 ** k <= 2 ** 40; k++) cutSet.add(2 ** k);
for (let k = 1; 10 ** k <= 2 ** 40; k++) cutSet.add(10 ** k);
const CUTS = Float64Array.from([...cutSet].sort((a, b) => a - b)); // histogram slots: index = bit length of n / decimal digits of n

parentPort!.on('message', ({ lo, hi }: { lo: number; hi: number }) => {
  const t0 = performance.now();
  const h = {
    weirdBits: new Array(L).fill(0), weirdDigits: new Array(L).fill(0),
    primBits: new Array(L).fill(0), primDigits: new Array(L).fill(0),
  };
  const tot = { abundant: 0, crossed: 0, tested: 0, dfs: 0, split: 0, bitset: 0, weird: 0, primitive: 0, oddAbundant: 0, oddWeird: 0 };
  let maxNodes = 0, maxNodesN = 0, maxNodesWeird = 0, maxNodesWeirdN = 0;
  // Hasler: primitive ⇔ !weird(n/P). Count both kinds of failure.
  let haslerPrimButQW = 0, haslerNonPrimButNotQW = 0;
  const haslerExamples: number[] = [];
  const primitives: (WeirdRecord & { mod4: number })[] = [];
  const kept: number[] = [];
  let minAbund = Infinity, minAbundN = 0, weirdAbundPow2 = 0;
  const v2Hist: Record<number, number> = {};
  const omegaHist: Record<number, number> = {};
  // cuts: 2^k and 10^k merged; counts[k] = abundant n in [cuts[k-1], cuts[k])
  const ah = { cuts: CUTS, counts: new Float64Array(CUTS.length + 1) };
  for (let s = lo; s < hi; s += SEG) {
    const e = Math.min(hi, s + SEG);
    const st = censusSegment(s, e, primes, pp, (r) => {
      const bits = Math.floor(Math.log2(r.n)) + 1;
      const digs = String(r.n).length;
      h.weirdBits[bits]++; h.weirdDigits[digs]++;
      if (r.n < keepBelow) kept.push(r.n);
      v2Hist[r.v2] = (v2Hist[r.v2] ?? 0) + 1;
      omegaHist[r.omega] = (omegaHist[r.omega] ?? 0) + 1;
      if (r.abundance < minAbund) { minAbund = r.abundance; minAbundN = r.n; }
      if ((r.abundance & (r.abundance - 1)) === 0 && r.abundance < 2 ** 31) weirdAbundPow2++;
      if (r.primitive) {
        h.primBits[bits]++; h.primDigits[digs]++;
        primitives.push({ ...r, mod4: r.n % 4 });
        if (r.quotientWeird) { haslerPrimButQW++; if (haslerExamples.length < 20) haslerExamples.push(r.n); }
      } else if (!r.quotientWeird) {
        haslerNonPrimButNotQW++; if (haslerExamples.length < 20) haslerExamples.push(r.n);
      }
      if (dfsStats.nodes > maxNodesWeird) { maxNodesWeird = dfsStats.nodes; maxNodesWeirdN = r.n; }
    }, (n, nodes) => {
      if (nodes > maxNodes) { maxNodes = nodes; maxNodesN = n; }
    }, ah);
    for (const k of Object.keys(tot) as (keyof typeof tot)[]) tot[k] += st[k];
  }
  parentPort!.postMessage({
    lo, hi, ms: performance.now() - t0, tot, h, abundantCuts: Array.from(ah.counts), maxNodes, maxNodesN, maxNodesWeird, maxNodesWeirdN,
    haslerPrimButQW, haslerNonPrimButNotQW, haslerExamples, primitives, kept,
    minAbund, minAbundN, weirdAbundPow2, v2Hist, omegaHist,
  });
});
