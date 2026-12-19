# weird-numbers

**Weird numbers** are abundant (their proper divisors add up to more than the number) but not pseudoperfect (no selection of distinct proper divisors adds up to the number itself). The first is 70: 1 + 2 + 5 + 7 + 10 + 14 + 35 = 74 > 70, and no subset makes exactly 70. Nobody knows whether an odd weird number exists.

This repository classifies **every n below 2^36 = 68,719,476,736** with plain TypeScript and rechecks the OEIS tables of weird numbers.

Demo: https://sen.ltd/portfolio/weird-numbers/

![screenshot](assets/screenshot.png)

## Results

- **118,528,637 weird numbers below 2^36**, 483 of them primitive (no weird proper divisor). 17,016,301,975 numbers below 2^36 are abundant; 140,865,826 of them are odd, and every one of those is pseudoperfect.
- The run took 64 min: 1,024 chunks of 2^26 on 11 worker threads of a shared Mac.
- **17 of 18 checks against OEIS and published claims match** (`runs/verify.json`):

| | check | result |
|---|---|---|
| ✓ | **A275487**: Number of weird numbers less than 2^n | all 37 rows match, n = 0 … 36: 118,528,637 below 2^36 |
| ✓ | **A306951**: Number of weird numbers below 10^n | all 10 terms to 10^10 match (17,270,452) |
| ✓ | **A006037**: Weird numbers, b-file (10,000 terms) | all 10,000 terms match, up to 6,527,570 |
| ✓ | **A002975**: Primitive weird numbers, b-file terms below 2^36 | all 483 terms below 2^36 match (b-file has 1161 up to 1,590,817,681,408) |
| ✓ | **A002975 counts**: Primitive weird numbers < 10^n (comment, R. G. Wilson v, 2017) | all 10 counts to 10^10 match (276) |
| ✓ | **A258882**: Primitive weird numbers of the form 2^k·p·q, b-file (15384 terms) | all 366 terms below 2^36 match |
| ✓ | **A258883**: Primitive weird numbers of the form 2^k·p·q·r, b-file (121 terms) | all 61 terms below 2^36 match |
| ✓ | **A258884**: Primitive weird numbers of the form 2^k·p·q·r·s, b-file (24 terms, up to 9,843,119,884) | all 24 terms below 9,843,119,885 match; the census adds 28 more between the b-file's end and 2^36 (11,097,907,192, 12,985,220,152, 23,941,578,736, …) |
| ✗ | **A258882 counts**: Primitive weird numbers 2^k*p*q < 10^n (comment) | the census agrees up to 10^9, then gives 10^10: 203 vs 204 (comment). The b-file also has 203 terms below 10^10, and the comment stays one ahead of it from there on (comment vs b-file at 10^10…10^16: 204 vs 203, 380 vs 379, 696 vs 695, 1,703 vs 1,702, 3,548 vs 3,547, 6,726 vs 6,725, 13,137 vs 13,136) |
| ✓ | **A258401**: Primitive weird numbers not of the form 2^k·p·q, b-file terms below 2^36 | all 117 match: A002975 = A258882 ∪ A258401 below 2^36 |
| ✓ | **A258250**: Primitive weird numbers whose abundance is a power of 2, b-file terms below 2^36 | all 61 match |
| ✓ | **A258250 counts**: Primitive weird numbers with abundance a power of 2, < 10^n (comment) | all 10 counts to 10^10 match |
| ✓ | **A002975 mod 4**: Primitive weird numbers == 2 (mod 4) (comment, R. G. Wilson v, 2015) | exactly these 6 below 2^36: 70, 4,030, 5,830, 4,199,030, 1,550,860,550, 66,072,609,790 |
| ✓ | **Benkoski–Erdős misprint**: a(21) = 539744, misprinted as 539774 in Benkoski & Erdos (comment, C. R. Greathouse IV) | 539,744 is primitive weird; 539,774 is deficient (σ = 809,664) |
| ✓ | **A302992**: Number of abundant numbers < 10^n (n >= 1) | all 10 terms to 10^10 match (2,476,238,920); 17,016,301,975 abundant below 2^36 |
| ✓ | **no odd weird numbers**: No odd weird numbers < 10^17 (Hearn 2005) / < 1.8*10^19 (Fang 2013) | none below 2^36 either: all 140,865,826 odd abundant numbers there are pseudoperfect (a much weaker range; consistent) |
| ✓ | **A006036**: Primitive pseudoperfect numbers, b-file (10,000 terms) | all 10,000 match, up to 8,375,325 |
| ✓ | **Hasler’s criterion**: It appears that a weird number is primitive iff, divided by its largest prime factor, it is not weird (M. F. Hasler, 2014) | holds for all 118,528,637 weird numbers below 2^36 |

## How it works

### 1. The complement trick

A set of proper divisors sums to n exactly when the other proper divisors sum to s(n) − n = σ(n) − 2n, the **abundance** a(n). So the subset-sum target is a(n), not n, and only the divisors ≤ a(n) can take part. For 70, a = 4 and the usable divisors are {1, 2}: done. For the primitive weird number 1,550,860,550, a = 20 and the usable divisors are {1, 2, 5, 10}. A bitset subset-sum to n itself takes 2 s there; to a(n), 0.2 ms (`runs/bench-trick.txt`).

### 2. A segmented sieve instead of factoring

σ(n) for a whole 2^20-segment comes from a multiplicative sieve: for every prime p ≤ √N walk the multiples of p, p², …, and replace the p-part of σ each time (`σ ← σ / (1+…+p^(e−1)) · (1+…+p^e)`, exact in doubles below 2^53). What is left of n afterwards is 1 or a single large prime.

### 3. Crossing out multiples of pseudoperfect numbers

If m is pseudoperfect, so is every multiple (6 = 1 + 2 + 3 gives 6k = k + 2k + 3k). The 1,966 primitive pseudoperfect numbers up to 10^6 are sieved over each segment, and **99.09% of the abundant numbers are crossed out without a look**. Only the other 155,466,379 are factored and tested.

### 4. Largest-first search, with exact fallbacks

The survivors go to a depth-first search over the usable divisors, largest first, cut whenever the remaining divisors cannot reach the target. It has a node budget of 4,000 and two exact fallbacks:

- a subset-sum bitset over the divisors ≤ a(n), and
- a split on the largest prime q: every divisor is d or d·q with d | m = n/q, so the reachable sums are s₁ + q·s₂ with s₁, s₂ subset sums of the divisors of m. One bitset of size σ(m) answers it.

Below 2^36 the search never ran out of budget: 1,834 nodes at most (n = 66,743,386,496). A weird verdict means the search proved no subset exists; the most work any weird number needed was 251 nodes (n = 31,574,500,724). The tests force both fallbacks on every abundant n ≤ 30,000 and compare.

## Run it

```sh
npm install
npm test                     # 7 tests
npm run dev                  # the demo
node tools/census.mts 30     # every n < 2^30 (about a minute); 36 = the full run
node tools/verify.mts 36     # recheck against ref/ (OEIS b-files and comments)
```

`tools/census.mts` resumes from `runs/census-K.parts.jsonl` if it is interrupted.

## Files

- `src/weird.ts`: σ, divisors, the complement-trick test and the three subset-sum engines
- `src/census.ts`: the segmented sieve and the per-segment classification
- `tools/census.mts`, `tools/census-worker.mts`: the worker-thread census
- `tools/verify.mts`: the OEIS rechecks, writes `runs/verify.json` and `runs/page.json`
- `ref/`: OEIS b-files (A275487, A006037, A002975, A258882, A258883, A258884, A258401, A258250, A006036) and the data/comment values used (`oeis-data.json`)

## License

MIT © 2026 SEN LLC

<!-- sen-publish:links -->
## Links

- 🌐 Demo: https://sen.ltd/portfolio/weird-numbers/
- 📝 記事: https://qiita.com/sen-ltd/items/76f2e74658d2f47d4e8a
<!-- /sen-publish:links -->
