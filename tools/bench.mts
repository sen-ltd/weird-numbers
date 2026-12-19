// Throughput probe: one segment at a given offset.
import { censusSegment, smallPrimes } from '../src/census.ts';
import { classify } from '../src/weird.ts';
const lo = Number(process.argv[2] ?? 2 ** 32 - 2 ** 22);
const S = Number(process.argv[3] ?? 2 ** 20);
const B = Number(process.argv[4] ?? 1e6);
let t = performance.now();
const pp: number[] = [];
const isPP = new Uint8Array(B + 1);
for (let n = 2; n <= B; n++) {
  if (isPP[n]) continue;
  const v = classify(n);
  if (v.pseudoperfect) { pp.push(n); for (let j = 2 * n; j <= B; j += n) isPP[j] = 1; }
}
console.log('primitive PP ≤', B, pp.length, ((performance.now() - t) / 1000).toFixed(1) + 's');
const primes = smallPrimes(Math.ceil(Math.sqrt(lo + S)) + 10);
t = performance.now();
let w = 0;
const st = censusSegment(lo, lo + S, primes, Float64Array.from(pp), () => { w++; });
console.log(st, ((performance.now() - t) / 1000).toFixed(2) + 's');
