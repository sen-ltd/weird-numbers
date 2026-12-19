import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  allSubsetSums, classify, divisorsOf, factorize, findSubset, sigmaOf, subsetSumBitset, subsetSumDfs, witness,
  pseudoperfectAbundant,
} from '../src/weird.ts';
import { censusSegment, factorSmooth, smallPrimes } from '../src/census.ts';

const bfile = (name: string) =>
  readFileSync(new URL(`../ref/${name}`, import.meta.url), 'utf8')
    .split('\n').filter((l) => l && l[0] !== '#').map((l) => Number(l.trim().split(/\s+/)[1]));

/** Definition, no tricks: subset of proper divisors summing to n (plain DP over n). */
function ppBrute(n: number): boolean {
  const ds = divisorsOf(factorize(n)).filter((d) => d < n);
  const r = new Uint8Array(n + 1); r[0] = 1;
  for (const d of ds) for (let s = n; s >= d; s--) if (r[s - d]) r[s] = 1;
  return r[n] === 1;
}

describe('arithmetic', () => {
  it('factorize / sigma / divisors', () => {
    expect(factorize(70)).toEqual([[2, 1], [5, 1], [7, 1]]);
    expect(sigmaOf(factorize(70))).toBe(144);
    expect(divisorsOf(factorize(12))).toEqual([1, 2, 3, 4, 6, 12]);
    expect(sigmaOf(factorize(2 ** 35 * 3))).toBe((2 ** 36 - 1) * 4);
  });
  it('factorSmooth agrees with trial division', () => {
    const primes = smallPrimes(70000);
    for (const n of [70, 836, 2 ** 30 * 3, 4294967291 * 7, 6 * 65537 * 65521]) {
      const f = factorize(n);
      const big = f[f.length - 1][0] > 65536 ? f[f.length - 1][0] : 1;
      expect(factorSmooth(n, big, primes)).toEqual(f);
    }
  });
});

describe('subset sum engines', () => {
  it('bitset, dfs, all-sums and DP reconstruction agree on random instances', () => {
    let seed = 12345;
    const rnd = (m: number) => { seed = (seed * 1103515245 + 12345) % 2 ** 31; return seed % m; };
    for (let t = 0; t < 400; t++) {
      const items = Array.from({ length: 1 + rnd(12) }, () => 1 + rnd(90));
      const total = items.reduce((a, b) => a + b, 0);
      const { bits } = allSubsetSums(items);
      for (let target = 0; target <= total + 2; target++) {
        const want = target <= total && (bits[target >>> 5] & (1 << (target & 31))) !== 0;
        expect(subsetSumBitset(items, target)).toBe(want);
        const desc = [...items].sort((a, b) => b - a);
        expect(subsetSumDfs(desc, target, 1e9)).toBe(want);
        const sub = findSubset(desc, target);
        expect(sub !== null).toBe(want);
        if (sub) expect(sub.reduce((a, b) => a + b, 0)).toBe(target);
      }
    }
  });
  it('the exact fallbacks (split / bitset) agree with the DFS', () => {
    // force the exact paths with a zero DFS budget
    for (let n = 2; n <= 30000; n++) {
      const v = classify(n);
      if (!v.abundant) continue;
      const exact = pseudoperfectAbundant(factorize(n), n, v.sigma, 0);
      expect(exact.method === 'dfs' ? true : exact.pp).toBe(v.pseudoperfect);
      if (exact.method !== 'dfs') expect(exact.pp).toBe(v.pseudoperfect);
    }
  });
});

describe('weird numbers', () => {
  it('complement trick = definition for n ≤ 12000', () => {
    for (let n = 1; n <= 12000; n++) {
      const v = classify(n);
      const pp = v.abundance >= 0 && ppBrute(n);
      expect(v.pseudoperfect).toBe(pp);
      expect(v.weird).toBe(v.abundance > 0 && !pp);
    }
  });
  it('70 is the first; witness shows 836 is not but 12 is pseudoperfect', () => {
    const first: number[] = [];
    for (let n = 1; first.length < 6; n++) if (classify(n).weird) first.push(n);
    expect(first).toEqual([70, 836, 4030, 5830, 7192, 7912]);
    expect(witness(70)).toBeNull();
    const w = witness(12)!;
    expect(w.reduce((a, b) => a + b, 0)).toBe(12);
    expect(new Set(w).size).toBe(w.length);
  });
  it('census segments reproduce the A006037 b-file (10000 terms)', () => {
    const ref = bfile('b006037.txt');
    const top = ref[ref.length - 1] + 1;
    const primes = smallPrimes(Math.ceil(Math.sqrt(top)) + 10);
    const pp: number[] = [];
    const B = 50000, isPP = new Uint8Array(B + 1);
    for (let n = 2; n <= B; n++) {
      if (isPP[n]) continue;
      if (classify(n).pseudoperfect) { pp.push(n); for (let j = 2 * n; j <= B; j += n) isPP[j] = 1; }
    }
    const got: number[] = [];
    const prim: number[] = [];
    for (let lo = 1; lo < top; lo += 1 << 20) {
      censusSegment(lo, Math.min(top, lo + (1 << 20)), primes, Float64Array.from(pp), (r) => {
        got.push(r.n); if (r.primitive) prim.push(r.n);
      });
    }
    expect(got).toEqual(ref);
    expect(prim).toEqual(bfile('b002975.txt').filter((x) => x < top));
  });
});
