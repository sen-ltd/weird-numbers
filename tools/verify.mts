// Recheck the census against OEIS b-files, OEIS comments and published claims.
// node tools/verify.mts [K]   (reads runs/census-K.json, writes runs/verify.json + runs/page.json)
import { readFileSync, writeFileSync } from 'node:fs';
import { classify, factorize, type Factor } from '../src/weird.ts';

const K = Number(process.argv[2] ?? 36);
const c = JSON.parse(readFileSync(`runs/census-${K}.json`, 'utf8'));
const N: number = c.N;
const bfile = (a: string) =>
  readFileSync(`ref/b${a}.txt`, 'utf8').split('\n').filter((l) => l.trim() && l[0] !== '#').map((l) => l.trim().split(/\s+/).map(Number));
const terms = (a: string) => bfile(a).map((r) => r[1]);
const od = JSON.parse(readFileSync('ref/oeis-data.json', 'utf8'));
const fmt = (n: number) => n.toLocaleString('en-US');

type Check = { id: string; what: string; ok: boolean; detail: string };
const checks: Check[] = [];
const extensions: Record<string, number[]> = {};
const add = (id: string, what: string, ok: boolean, detail: string) => { checks.push({ id, what, ok, detail }); console.log(ok ? '✓' : '✗', id, '—', detail); };

const sameList = (a: number[], b: number[]) => {
  const A = new Set(a), B = new Set(b);
  const missing = b.filter((x) => !A.has(x)), extra = a.filter((x) => !B.has(x));
  return { ok: missing.length === 0 && extra.length === 0, missing, extra };
};

// 1. A275487: weird numbers < 2^n
{
  const ref = bfile('275487');
  let n = 0, bad: string[] = [];
  for (const [k, v] of ref) { if (k > K) continue; n++; if (c.weirdBelowPow2[k] !== v) bad.push(`2^${k}: ${c.weirdBelowPow2[k]} vs ${v}`); }
  add('A275487', 'Number of weird numbers less than 2^n', bad.length === 0, bad.length ? bad.join('; ') : `all ${n} rows match, n = 0 … ${K}: ${fmt(c.weirdBelowPow2[K])} below 2^${K}`);
}
// 2. A306951: weird numbers < 10^n
const maxDec = Math.floor(Math.log10(N));
{
  const d = od.A306951.data as number[];
  const bad: string[] = []; let n = 0;
  for (let k = 1; k <= Math.min(maxDec, d.length); k++) { n++; if (c.weirdBelowPow10[k] !== d[k - 1]) bad.push(`10^${k}: ${c.weirdBelowPow10[k]} vs ${d[k - 1]}`); }
  add('A306951', 'Number of weird numbers below 10^n', bad.length === 0, bad.length ? bad.join('; ') : `all ${n} terms to 10^${maxDec} match (${fmt(c.weirdBelowPow10[maxDec])})`);
}
// 3. A006037 b-file
{
  const ref = terms('006037');
  const got = (c.kept as number[]).filter((x) => x <= ref[ref.length - 1]);
  const s = sameList(got, ref);
  add('A006037', 'Weird numbers, b-file (10,000 terms)', s.ok && got.length === ref.length, s.ok ? `all ${fmt(ref.length)} terms match, up to ${fmt(ref[ref.length - 1])}` : `missing ${s.missing.slice(0, 5)}, extra ${s.extra.slice(0, 5)}`);
}
// 4. A002975 b-file restricted to < N
const prims = c.primitives as { n: number; abundance: number; v2: number; omega: number }[];
const primN = prims.map((p) => p.n);
{
  const ref = terms('002975').filter((x) => x < N);
  const s = sameList(primN, ref);
  add('A002975', 'Primitive weird numbers, b-file terms below 2^' + K, s.ok, s.ok ? `all ${ref.length} terms below 2^${K} match (b-file has ${terms('002975').length} up to ${fmt(terms('002975').at(-1)!)})` : `missing ${s.missing.slice(0, 8)}, extra ${s.extra.slice(0, 8)}`);
}
// 5. Wilson's primitive counts < 10^n
{
  const d = od['A002975-comment'].data as number[];
  const bad: string[] = []; let n = 0;
  for (let k = 1; k <= Math.min(maxDec, d.length); k++) { n++; if (c.primitiveBelowPow10[k] !== d[k - 1]) bad.push(`10^${k}: ${c.primitiveBelowPow10[k]} vs ${d[k - 1]}`); }
  add('A002975 counts', od['A002975-comment'].what, bad.length === 0, bad.length ? bad.join('; ') : `all ${n} counts to 10^${maxDec} match (${c.primitiveBelowPow10[maxDec]})`);
}
// factor shapes of the primitive weird numbers
const shape = (n: number) => {
  const f = factorize(n);
  const odd = f.filter(([p]) => p !== 2);
  const k = f.find(([p]) => p === 2)?.[1] ?? 0;
  return { f, k, oddCount: odd.length, oddSquarefree: odd.every(([, e]) => e === 1) };
};
const shapes = new Map(primN.map((n) => [n, shape(n)]));
const formList = (oddCount: number) => primN.filter((n) => { const s = shapes.get(n)!; return s.k > 0 && s.oddSquarefree && s.oddCount === oddCount; });
for (const [a, oc, label] of [['258882', 2, 'p·q'], ['258883', 3, 'p·q·r'], ['258884', 4, 'p·q·r·s']] as const) {
  const all = terms(a);
  const lim = Math.min(N, all[all.length - 1] + 1);
  const ref = all.filter((x) => x < lim);
  const gotAll = formList(oc);
  const got = gotAll.filter((x) => x < lim);
  const s = sameList(got, ref);
  const beyond = gotAll.length - got.length;
  if (beyond) extensions[`A${a}`] = gotAll.filter((x) => x >= lim);
  add(`A${a}`, `Primitive weird numbers of the form 2^k·${label}, b-file (${all.length} terms${lim < N ? `, up to ${fmt(all[all.length - 1])}` : ''})`, s.ok,
    (s.ok ? `all ${ref.length} terms below ${lim < N ? fmt(lim) : `2^${K}`} match` : `missing ${s.missing.slice(0, 8)}, extra ${s.extra.slice(0, 8)}`) +
    (beyond ? `; the census adds ${beyond} more between the b-file's end and 2^${K} (${gotAll.filter((x) => x >= lim).slice(0, 3).map(fmt).join(', ')}, …)` : ''));
}
{
  const d = od['A258882-comment'].data as number[];
  const form = formList(2);
  const bad: string[] = []; let n = 0;
  for (let k = 1; k <= Math.min(maxDec, d.length); k++) { n++; const g = form.filter((x) => x < 10 ** k).length; if (g !== d[k - 1]) bad.push(`10^${k}: ${g} vs ${d[k - 1]}`); }
  const bf = terms('258882');
  const bfAt = (k: number) => bf.filter((x) => x < 10 ** k).length;
  const tail = d.slice(maxDec - 1).map((v, i) => `${fmt(v)} vs ${fmt(bfAt(maxDec + i))}`).join(', ');
  add('A258882 counts', od['A258882-comment'].what, bad.length === 0,
    bad.length
      ? `the census agrees up to 10^${maxDec - 1}, then gives ${bad.join('; ')} (comment). The b-file also has ${bfAt(maxDec)} terms below 10^${maxDec}, and the comment stays one ahead of it from there on (comment vs b-file at 10^${maxDec}…10^${d.length}: ${tail})`
      : `all ${n} counts to 10^${maxDec} match`);
}
{
  const ref = terms('258401').filter((x) => x < N);
  const form2 = new Set(formList(2));
  const got = primN.filter((n) => !form2.has(n));
  const s = sameList(got, ref);
  add('A258401', 'Primitive weird numbers not of the form 2^k·p·q, b-file terms below 2^' + K, s.ok, s.ok ? `all ${ref.length} match: A002975 = A258882 ∪ A258401 below 2^${K}` : `missing ${s.missing.slice(0, 8)}, extra ${s.extra.slice(0, 8)}`);
}
// A258250: abundance is a power of 2
const pow2 = (x: number) => x > 0 && 2 ** Math.round(Math.log2(x)) === x;
{
  const ref = terms('258250').filter((x) => x < N);
  const got = prims.filter((p) => pow2(p.abundance)).map((p) => p.n);
  const s = sameList(got, ref);
  add('A258250', 'Primitive weird numbers whose abundance is a power of 2, b-file terms below 2^' + K, s.ok, s.ok ? `all ${ref.length} match` : `missing ${s.missing.slice(0, 8)}, extra ${s.extra.slice(0, 8)}`);
  const d = od['A258250-comment'].data as number[];
  const bad: string[] = []; let n = 0;
  for (let k = 1; k <= Math.min(maxDec, d.length); k++) { n++; const g = got.filter((x) => x < 10 ** k).length; if (g !== d[k - 1]) bad.push(`10^${k}: ${g} vs ${d[k - 1]}`); }
  add('A258250 counts', od['A258250-comment'].what, bad.length === 0, bad.length ? bad.join('; ') : `all ${n} counts to 10^${maxDec} match`);
}
// ≡ 2 mod 4
{
  const ref = (od['A002975-mod4'].data as number[]).filter((x) => x < N);
  const got = primN.filter((n) => n % 4 === 2);
  const s = sameList(got, ref);
  add('A002975 mod 4', od['A002975-mod4'].what, s.ok, s.ok ? `exactly these ${got.length} below 2^${K}: ${got.map(fmt).join(', ')}` : `ours: ${got.map(fmt).join(', ')}`);
}
// misprint
{
  const a = classify(539744), b = classify(539774);
  const ok = a.weird && primN.includes(539744) && !b.weird;
  add('Benkoski–Erdős misprint', od['A002975-misprint'].what, ok, `539,744 is primitive weird; 539,774 is ${b.abundant ? (b.weird ? 'weird' : 'abundant and pseudoperfect') : 'deficient'} (σ = ${fmt(b.sigma)})`);
}
// A302992 abundant counts < 10^n
{
  const cuts: number[] = [];
  for (let k = 1; 2 ** k <= 2 ** 40; k++) cuts.push(2 ** k);
  for (let k = 1; 10 ** k <= 2 ** 40; k++) cuts.push(10 ** k);
  const CUTS = [...new Set(cuts)].sort((x, y) => x - y);
  const counts = c.abundantCuts as number[];
  const below = (x: number) => { let s = 0; for (let i = 0; i < CUTS.length && CUTS[i] <= x; i++) s += counts[i]; return s; };
  const d = od.A302992.data as number[];
  const bad: string[] = []; let n = 0;
  for (let k = 1; k <= Math.min(maxDec, d.length); k++) { n++; const g = below(10 ** k); if (g !== d[k - 1]) bad.push(`10^${k}: ${g} vs ${d[k - 1]}`); }
  add('A302992', od.A302992.what, bad.length === 0, bad.length ? bad.join('; ') : `all ${n} terms to 10^${maxDec} match (${fmt(below(10 ** maxDec))}); ${fmt(c.totals.abundant)} abundant below 2^${K}`);
  c.abundantBelowPow2 = Array.from({ length: K + 1 }, (_, k) => below(2 ** k));
}
// odd weird
add('no odd weird numbers', od['A006037-odd'].what, c.totals.oddWeird === 0, `none below 2^${K} either: all ${fmt(c.totals.oddAbundant)} odd abundant numbers there are pseudoperfect (a much weaker range; consistent)`);
// A006036 primitive pseudoperfect b-file (computed separately: sequential sieve)
{
  const ref = terms('006036');
  const B = ref[ref.length - 1];
  const isPP = new Uint8Array(B + 1), got: number[] = [];
  for (let n = 2; n <= B; n++) {
    if (isPP[n]) continue;
    if (classify(n).pseudoperfect) { got.push(n); for (let j = 2 * n; j <= B; j += n) isPP[j] = 1; }
  }
  const s = sameList(got, ref);
  add('A006036', 'Primitive pseudoperfect numbers, b-file (10,000 terms)', s.ok, s.ok ? `all ${fmt(ref.length)} match, up to ${fmt(B)}` : `missing ${s.missing.slice(0, 5)}, extra ${s.extra.slice(0, 5)}`);
}
// Hasler
{
  const h = c.hasler;
  const ok = h.primitiveButQuotientWeird === 0 && h.nonPrimitiveButQuotientNotWeird === 0;
  add('Hasler’s criterion', od['A002975-hasler'].what, ok,
    ok ? `holds for all ${fmt(c.totals.weird)} weird numbers below 2^${K}` : `fails: ${h.primitiveButQuotientWeird} primitive with weird n/P, ${h.nonPrimitiveButQuotientNotWeird} non-primitive with non-weird n/P; first: ${h.examples.slice(0, 8).map(fmt).join(', ')}`);
}

const ok = checks.filter((x) => x.ok).length;
console.log(`${ok}/${checks.length} checks pass`);

const fstr = (f: Factor[]) => f.map(([p, e]) => (e > 1 ? `${p}<sup>${e}</sup>` : `${p}`)).join('·');
const b2975 = new Set(terms('002975'));
let peak = 0, peakK = 0;
for (let k = 20; k <= K; k++) { const y = (c.weirdBelowPow2[k] / 2 ** k) * 100; if (y > peak) { peak = y; peakK = k; } }
const page = {
  N, K, seconds: c.seconds, chunks: c.chunks, workers: c.workers ?? 11,
  totals: c.totals,
  pow2: Array.from({ length: K + 1 }, (_, k) => ({ k, weird: c.weirdBelowPow2[k], oeis: bfile('275487').find((r) => r[0] === k)?.[1] ?? null, abundant: c.abundantBelowPow2[k] })),
  pow10: Array.from({ length: maxDec + 1 }, (_, k) => ({ k, weird: c.weirdBelowPow10[k], primitive: c.primitiveBelowPow10[k], primOeis: k >= 1 ? od['A002975-comment'].data[k - 1] ?? null : null })),
  primitives: prims.map((p) => ({ n: p.n, f: fstr(shapes.get(p.n)!.f), abundance: p.abundance, oeis: b2975.has(p.n) || null })),
  checks,
  chartNote: `Benkoski and Erdős (1974) proved that weird numbers have a positive density; the share below 2<sup>k</sup> peaks at ${peak.toFixed(4)}% (k = ${peakK}) and has settled near ${(c.weirdBelowPow2[K] / N * 100).toFixed(4)}% by k = ${K}. ` +
    `Abundant numbers are ${(c.totals.abundant / N * 100).toFixed(2)}% of all n; only ${(c.totals.tested / c.totals.abundant * 100).toFixed(2)}% of those survived the cross-out and needed a subset-sum test.`,
  maxNodes: c.maxNodes, maxNodesN: c.maxNodesN, maxNodesWeird: c.maxNodesWeird, maxNodesWeirdN: c.maxNodesWeirdN,
  hasler: c.hasler,
};
writeFileSync('runs/verify.json', JSON.stringify({ K, checks, extensions, ok, total: checks.length, totals: c.totals, hasler: c.hasler, maxNodes: c.maxNodes, maxNodesN: c.maxNodesN, maxNodesWeird: c.maxNodesWeird, maxNodesWeirdN: c.maxNodesWeirdN, minAbund: c.minAbund, minAbundN: c.minAbundN, v2Hist: c.v2Hist, omegaHist: c.omegaHist, weirdAbundancePow2: c.weirdAbundancePow2, seconds: c.seconds }, null, 1));
writeFileSync('runs/page.json', JSON.stringify(page));
