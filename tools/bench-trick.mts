// How much the complement trick buys: subset-sum to n (the definition) vs to a(n) = σ(n) − 2n.
import { classify, divisorsOf, factorize, subsetSumBitset, subsetSumDfs } from '../src/weird.ts';
const time = (f: () => unknown) => { const t = performance.now(); const r = f(); return [r, performance.now() - t] as const; };
const rows: unknown[] = [];
for (const n of [70, 836, 10430, 4199030, 9928792, 1550860550, 12, 945, 1000000, 999999000]) {
  const f = factorize(n);
  const v = classify(n, f);
  const proper = divisorsOf(f).filter((d) => d < n);
  const usable = proper.filter((d) => d <= v.abundance);
  const desc = [...usable].reverse();
  const [rn, tn] = n <= 2e9 ? time(() => subsetSumBitset(proper, n)) : [null, NaN];
  const [ra, ta] = time(() => subsetSumBitset(usable, v.abundance));
  const [rd, td] = time(() => subsetSumDfs(desc, v.abundance, 1e9));
  rows.push({ n, weird: v.weird, divisors: proper.length, a: v.abundance, usable: usable.length, toN_ms: +tn.toFixed(3), toA_ms: +ta.toFixed(3), dfs_ms: +td.toFixed(3), agree: rn === ra && ra === rd });
}
console.table(rows);
