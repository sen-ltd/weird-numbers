// Census driver: node tools/census.mts <log2 N> [workers]
// Writes runs/census-<k>.json; partial chunk results stream to runs/census-<k>.parts.jsonl
// so an interrupted run resumes where it stopped.
import { Worker } from 'node:worker_threads';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { classify } from '../src/weird.ts';

const K = Number(process.argv[2] ?? 30);
const W = Number(process.argv[3] ?? 11);
const N = 2 ** K;
const CHUNK = 2 ** 26;
const B = 1e6; // primitive pseudoperfect numbers up to B are used as a cross-out sieve
const keepBelow = 1e7;
const partsFile = `runs/census-${K}.parts.jsonl`;

const t0 = performance.now();
const pp: number[] = [];
const isPP = new Uint8Array(B + 1);
for (let n = 2; n <= B; n++) {
  if (isPP[n]) continue;
  if (classify(n).pseudoperfect) { pp.push(n); for (let j = 2 * n; j <= B; j += n) isPP[j] = 1; }
}
console.log(`primitive pseudoperfect ≤ ${B}: ${pp.length}`);

const done = new Map<number, any>();
if (existsSync(partsFile)) {
  for (const line of readFileSync(partsFile, 'utf8').split('\n')) if (line) { const r = JSON.parse(line); done.set(r.lo, r); }
}
const jobs: { lo: number; hi: number }[] = [];
for (let lo = 0; lo < N; lo += CHUNK) {
  const l = Math.max(1, lo);
  if (!done.has(l)) jobs.push({ lo: l, hi: Math.min(N, lo + CHUNK) });
}
console.log(`N = 2^${K}, ${jobs.length} chunks to do (${done.size} cached), ${W} workers`);
let finished = 0;
const total = jobs.length;
await new Promise<void>((resolve) => {
  let active = 0;
  for (let w = 0; w < Math.min(W, jobs.length); w++) {
    const wk = new Worker(new URL('./census-worker.mts', import.meta.url), { workerData: { N, primitivePP: pp, keepBelow } });
    active++;
    const next = () => { const j = jobs.shift(); if (j) wk.postMessage(j); else { wk.terminate(); if (--active === 0) resolve(); } };
    wk.on('message', (r) => {
      appendFileSync(partsFile, JSON.stringify(r) + '\n');
      done.set(r.lo, r);
      finished++;
      if (finished % 16 === 0 || finished === total) {
        const el = (performance.now() - t0) / 1000;
        console.log(`${finished}/${total} chunks, ${el.toFixed(0)} s, eta ${((el / finished) * (total - finished)).toFixed(0)} s`);
      }
      next();
    });
    wk.on('error', (e) => { console.error('worker error', e); process.exit(1); });
    next();
  }
});

// ---- merge
const parts = [...done.values()].sort((a, b) => a.lo - b.lo);
const sumArr = (key: (r: any) => number[]) => {
  const out: number[] = [];
  for (const r of parts) key(r).forEach((v, i) => { out[i] = (out[i] ?? 0) + v; });
  return out.map((v) => v ?? 0);
};
const tot: Record<string, number> = {};
for (const r of parts) for (const [k, v] of Object.entries(r.tot)) tot[k] = (tot[k] ?? 0) + (v as number);
const merge = (key: string) => {
  const o: Record<string, number> = {};
  for (const r of parts) for (const [k, v] of Object.entries(r[key])) o[k] = (o[k] ?? 0) + (v as number);
  return o;
};
let best = { maxNodes: 0, maxNodesN: 0, maxNodesWeird: 0, maxNodesWeirdN: 0, minAbund: Infinity, minAbundN: 0 };
for (const r of parts) {
  if (r.maxNodes > best.maxNodes) { best.maxNodes = r.maxNodes; best.maxNodesN = r.maxNodesN; }
  if (r.maxNodesWeird > best.maxNodesWeird) { best.maxNodesWeird = r.maxNodesWeird; best.maxNodesWeirdN = r.maxNodesWeirdN; }
  if (r.minAbund < best.minAbund) { best.minAbund = r.minAbund; best.minAbundN = r.minAbundN; }
}
const cumul = (h: number[]) => { const c: number[] = []; let s = 0; for (let i = 0; i < 40; i++) { c[i] = s; s += h[i] ?? 0; } return c; };
// cumul[k] = count with bit length < k, i.e. n < 2^(k-1)... define below[k] = #n < 2^k = sum of bitlen <= k
const below = (h: number[]) => { const c: number[] = []; let s = 0; for (let i = 0; i < 40; i++) { s += h[i] ?? 0; c[i] = s; } return c; };
void cumul;
const out = {
  N, K, workers: W, chunks: parts.length, seconds: (performance.now() - t0) / 1000,
  primitivePPListed: pp.length, B,
  totals: tot,
  // weirdBelowPow2[k] = #weird n < 2^k ; weirdBelowPow10[k] = #weird n < 10^k
  weirdBelowPow2: below(sumArr((r) => r.h.weirdBits)),
  weirdBelowPow10: below(sumArr((r) => r.h.weirdDigits)),
  primitiveBelowPow2: below(sumArr((r) => r.h.primBits)),
  primitiveBelowPow10: below(sumArr((r) => r.h.primDigits)),
  abundantCuts: sumArr((r) => r.abundantCuts),
  hasler: {
    primitiveButQuotientWeird: parts.reduce((s, r) => s + r.haslerPrimButQW, 0),
    nonPrimitiveButQuotientNotWeird: parts.reduce((s, r) => s + r.haslerNonPrimButNotQW, 0),
    examples: parts.flatMap((r) => r.haslerExamples).sort((a, b) => a - b).slice(0, 40),
  },
  ...best,
  weirdAbundancePow2: parts.reduce((s, r) => s + r.weirdAbundPow2, 0),
  v2Hist: merge('v2Hist'), omegaHist: merge('omegaHist'),
  primitives: parts.flatMap((r) => r.primitives).sort((a, b) => a.n - b.n),
  kept: parts.flatMap((r) => r.kept).sort((a, b) => a - b),
};
writeFileSync(`runs/census-${K}.json`, JSON.stringify(out));
console.log('done', out.seconds.toFixed(0), 's', 'weird', tot.weird, 'primitive', tot.primitive, 'oddWeird', tot.oddWeird);
