import './style.css';
import data from '../runs/page.json';
import type { Explained } from './weird.ts';

type Check = { id: string; what: string; ok: boolean; detail: string };
type Pow = { k: number; weird: number; oeis: number | null; abundant?: number };
type Pow10 = { k: number; weird: number; primitive: number; primOeis: number | null };
type Prim = { n: number; f: string; abundance: number; oeis: boolean | null };
const checks = data.checks as Check[];
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const fmt = (n: number) => n.toLocaleString('en-US');
const mark = (ok: boolean | null) => (ok === null ? '<span class="dim">—</span>' : ok ? '<span class="ok">✓</span>' : '<span class="ng">✗</span>');

// ---------------------------------------------------------------- lede + side tables
{
  const ok = checks.filter((c) => c.ok).length;
  const t = data.totals as Record<string, number>;
  $('lede').innerHTML =
    `Here every n below <b>2<sup>${data.K}</sup> = ${fmt(data.N)}</b> was classified: σ(n) from a segmented sieve, ` +
    `${data.chunks} chunks on ${data.workers} threads, ${Math.round(data.seconds / 60)} min. ` +
    `<b>${fmt(t.weird)}</b> weird numbers, <b>${fmt(t.primitive)}</b> of them primitive, and among ${fmt(t.oddAbundant)} odd abundant numbers not one weird. ` +
    `${ok} of ${checks.length} rechecks against OEIS and published claims match.`;
  let h = '<tr><th>k</th><th class="r">weird &lt; 2<sup>k</sup></th><th>A275487</th></tr>';
  for (const r of data.pow2 as Pow[]) if (r.k >= 7) h += `<tr><td>${r.k}</td><td class="num">${fmt(r.weird)}</td><td>${mark(r.oeis === null ? null : r.oeis === r.weird)}</td></tr>`;
  $('pow2').innerHTML = h;
  h = '<tr><th>k</th><th class="r">weird &lt; 10<sup>k</sup></th><th class="r">primitive</th><th>Wilson</th></tr>';
  for (const r of data.pow10 as Pow10[]) if (r.k >= 2) h += `<tr><td>${r.k}</td><td class="num">${fmt(r.weird)}</td><td class="num">${fmt(r.primitive)}</td><td>${mark(r.primOeis === null ? null : r.primOeis === r.primitive)}</td></tr>`;
  $('pow10').innerHTML = h;
  h = '<tr><th>n</th><th>factors</th><th class="r">a(n)</th><th>OEIS</th></tr>';
  for (const r of data.primitives as Prim[]) h += `<tr><td class="num"><a href="#" data-n="${r.n}">${fmt(r.n)}</a></td><td class="small">${r.f}</td><td class="num">${fmt(r.abundance)}</td><td>${mark(r.oeis)}</td></tr>`;
  $('prims').innerHTML = h;
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-n]'))
    a.onclick = (e) => { e.preventDefault(); test(Number(a.dataset.n)); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  $('checks').innerHTML = checks
    .map((c) => `<div class="claim">${c.ok ? '<span class="ok">✓</span>' : '<span class="ng">✗</span>'} <b>${c.id}</b> <span class="src">${c.what}</span><div class="res">${c.detail}</div></div>`)
    .join('');
}

// ---------------------------------------------------------------- worker
let worker: Worker | null = null;
const newWorker = () => {
  worker?.terminate();
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  return worker;
};

const chips: [number, string][] = [
  [70, 'first weird'], [12, 'pseudoperfect'], [836, ''], [10430, 'weird, not primitive'],
  [945, 'first odd abundant'], [1550860550, ''], [8128, 'perfect'],
];
for (const [n, label] of chips) {
  const b = document.createElement('button');
  b.textContent = label ? `${n} · ${label}` : String(n);
  b.onclick = () => test(n);
  $('chips').appendChild(b);
}

const LIMIT = 1e13;
function test(n?: number) {
  const inp = $<HTMLInputElement>('num');
  if (n !== undefined) inp.value = String(n);
  const v = Number(inp.value.replace(/[,_\s]/g, ''));
  if (!Number.isInteger(v) || v < 1 || v > LIMIT) { inp.classList.add('bad'); $('out').innerHTML = `<p class="dim">Enter an integer from 1 to 10<sup>13</sup>.</p>`; return; }
  inp.classList.remove('bad');
  $('out').innerHTML = '<p class="dim">working…</p>';
  const w = newWorker();
  w.onmessage = (e) => { if (e.data.type === 'explain') show(e.data.n, e.data.r, e.data.ms); };
  w.postMessage({ type: 'explain', n: v });
  history.replaceState(null, '', `#${v}`);
}

function show(n: number, r: Explained, ms: number) {
  const v = r.verdict;
  const fstr = r.factors.map(([p, e]) => (e > 1 ? `${p}<sup>${e}</sup>` : `${p}`)).join(' · ');
  const a = v.abundance;
  let head: string, cls: string, expl: string;
  if (n === 1) { head = 'deficient'; cls = ''; expl = '1 has no proper divisors at all.'; }
  else if (a < 0) { head = 'deficient'; cls = ''; expl = `The proper divisors add up to ${fmt(v.sigma - n)}, less than ${fmt(n)}, so no subset can reach it.`; }
  else if (a === 0) { head = 'perfect'; cls = 'p'; expl = 'All proper divisors together add up to exactly n.'; }
  else if (v.weird) {
    head = 'weird'; cls = 'w';
    expl = `Abundant: the proper divisors add up to ${fmt(v.sigma - n)} = n + <b>${fmt(a)}</b>. To hit n you would have to leave out divisors summing to exactly ${fmt(a)}, ` +
      `and the divisors ≤ ${fmt(a)} (orange) cannot make ${fmt(a)}. So no subset reaches ${fmt(n)}.`;
  } else {
    head = 'pseudoperfect'; cls = 'p';
    expl = `Abundant by <b>${fmt(a)}</b>. Leave out ${r.toA!.map(fmt).join(' + ')} = ${fmt(a)} (orange) and the rest (blue) add up to exactly ${fmt(n)}.`;
  }
  const inN = new Set(r.toN ?? []), inA = new Set(r.toA ?? []);
  const MAX = 400;
  const ds = r.divisors.slice(0, MAX).map((d) => {
    const c = inA.has(d) ? 'ab' : inN.has(d) ? 'in' : v.weird && d <= a ? 'ab' : a > 0 && d > a && !v.pseudoperfect ? 'big' : '';
    return `<span class="${c}">${fmt(d)}</span>`;
  }).join('');
  const more = r.divisors.length > MAX ? `<span>… ${r.divisors.length - MAX} more</span>` : '';
  const method = v.method ? ` · decided by ${v.method === 'dfs' ? 'largest-first search' : v.method === 'split' ? 'the q-split bitset' : 'a subset-sum bitset'}` : '';
  $('out').innerHTML =
    `<div class="verdict ${cls}">${fmt(n)} is ${head}</div>` +
    `<div class="eq">${fstr || '1'} · σ(n) = ${fmt(v.sigma)} · σ(n) − 2n = ${fmt(a)} · ${r.divisors.length} proper divisors${method} · ${ms.toFixed(1)} ms</div>` +
    `<p class="small">${expl}</p><div class="divs">${ds}${more}</div>`;
}

$('go').onclick = () => test();
$<HTMLInputElement>('num').onkeydown = (e) => { if (e.key === 'Enter') test(); };

// ---------------------------------------------------------------- chart: share weird below 2^k
const canvas = $<HTMLCanvasElement>('chart');
const pts = (data.pow2 as Pow[]).filter((r) => r.k >= 10).map((r) => ({ k: r.k, y: r.weird / 2 ** r.k, w: r.weird, oeis: r.oeis }));
const pad = { l: 112, r: 24, t: 22, b: 46 };
const yMax = Math.ceil(Math.max(...pts.map((p) => p.y)) * 1e4 * 1.1) / 1e4;
const X = (k: number) => pad.l + ((k - pts[0].k) / (pts[pts.length - 1].k - pts[0].k)) * (canvas.width - pad.l - pad.r);
const Y = (y: number) => canvas.height - pad.b - (y / yMax) * (canvas.height - pad.t - pad.b);
let hover = -1;
function draw() {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.font = '22px ui-sans-serif, system-ui, sans-serif';
  ctx.fillStyle = '#9c9fa6'; ctx.strokeStyle = '#34373e'; ctx.lineWidth = 1;
  const step = yMax > 0.002 ? 0.0005 : 0.00025;
  for (let y = 0; y <= yMax + 1e-12; y += step) {
    ctx.beginPath(); ctx.moveTo(pad.l, Y(y)); ctx.lineTo(W - pad.r, Y(y)); ctx.stroke();
    ctx.textAlign = 'right'; ctx.fillText(`${(y * 100).toFixed(y ? 3 : 0)}%`, pad.l - 10, Y(y) + 7);
  }
  ctx.textAlign = 'center';
  for (const p of pts) if (p.k % 2 === 0) ctx.fillText(`2^${p.k}`, X(p.k), H - 12);
  ctx.strokeStyle = '#e76624'; ctx.lineWidth = 2; ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(X(p.k), Y(p.y)) : ctx.moveTo(X(p.k), Y(p.y))));
  ctx.stroke();
  pts.forEach((p, i) => {
    ctx.beginPath(); ctx.arc(X(p.k), Y(p.y), i === hover ? 8 : 5, 0, 7);
    ctx.fillStyle = '#e76624'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#1d1f23'; ctx.stroke();
  });
  const last = pts[pts.length - 1];
  ctx.fillStyle = '#ecebe7'; ctx.textAlign = 'right';
  ctx.fillText(`${(last.y * 100).toFixed(4)}% below 2^${last.k}`, X(last.k) - 12, Y(last.y) - 16);
}
draw();
canvas.onmousemove = (e) => {
  const rc = canvas.getBoundingClientRect();
  const x = ((e.clientX - rc.left) / rc.width) * canvas.width;
  let best = -1, bd = 1e9;
  pts.forEach((p, i) => { const d = Math.abs(X(p.k) - x); if (d < bd) { bd = d; best = i; } });
  hover = bd < 40 ? best : -1;
  draw();
  const tip = $('tip');
  if (hover < 0) { tip.hidden = true; return; }
  const p = pts[hover];
  tip.hidden = false;
  tip.innerHTML = `n &lt; 2<sup>${p.k}</sup><br>${fmt(p.w)} weird<br>${(p.y * 100).toFixed(4)}%${p.oeis !== null ? `<br>A275487: ${p.oeis === p.w ? '✓' : fmt(p.oeis)}` : ''}`;
  const px = (X(p.k) / canvas.width) * rc.width, py = (Y(p.y) / canvas.height) * rc.height;
  tip.style.left = `${Math.min(px + 18, rc.width - 170)}px`;
  tip.style.top = `${py + 30}px`;
};
canvas.onmouseleave = () => { hover = -1; $('tip').hidden = true; draw(); };
$('chartNote').innerHTML = data.chartNote;

// ---------------------------------------------------------------- scan
for (const w of [1e5, 1e6, 1e7]) {
  const o = document.createElement('option');
  o.value = String(w); o.textContent = fmt(w); if (w === 1e6) o.selected = true;
  $('scanW').appendChild(o);
}
$('scan').onclick = () => {
  const lo = Math.max(1, Number($<HTMLInputElement>('scanLo').value.replace(/[,_\s]/g, '')));
  const width = Number($<HTMLSelectElement>('scanW').value);
  if (!Number.isInteger(lo) || lo + width > 2 ** 46) { $<HTMLInputElement>('scanLo').classList.add('bad'); return; }
  $<HTMLInputElement>('scanLo').classList.remove('bad');
  const prog = $<HTMLProgressElement>('prog');
  prog.hidden = false; prog.value = 0;
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (e) => {
    const m = e.data;
    if (m.type === 'progress') { prog.value = m.done / m.of; return; }
    prog.hidden = true;
    w.terminate();
    const prim = m.list.filter((x: { primitive: boolean }) => x.primitive).length;
    $('scanOut').innerHTML = `${fmt(m.lo)} … ${fmt(m.hi - 1)}: <b>${fmt(m.list.length)}</b> weird (${prim} primitive, in orange) among ${fmt(m.abundant)} abundant numbers; ` +
      `${fmt(m.tested)} needed the subset-sum test, the rest were crossed out as multiples of pseudoperfect numbers. ${(m.ms / 1000).toFixed(2)} s.`;
    $('scanList').innerHTML = m.list.slice(0, 5000).map((x: { n: number; primitive: boolean }) => `<a href="#" data-s="${x.n}" class="${x.primitive ? 'prim' : ''}">${x.n}</a>`).join('') +
      (m.list.length > 5000 ? `<span class="dim">… ${fmt(m.list.length - 5000)} more</span>` : '');
    for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-s]'))
      a.onclick = (ev) => { ev.preventDefault(); test(Number(a.dataset.s)); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  };
  w.postMessage({ type: 'scan', lo, hi: lo + width });
};

const fromHash = Number(location.hash.slice(1));
test(Number.isInteger(fromHash) && fromHash > 0 ? fromHash : 70);
