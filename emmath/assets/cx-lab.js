/* =========================================================================
   Complex Lab (cx-lab.js) -- interactive companions for Section 8.2,
   "Complex Numbers and Fractals", of Explorations in Modern Mathematics
   (emmath.org). Three widgets live in this one file:

     kind "plane"   The complex plane: plot points, add/subtract and
                    multiply with arrows, distance from 0, powers of z.
     kind "julia"   Iterating z^2 + c: follow the orbit of any z0, and see
                    the Julia set J_c as the set of z0 whose orbits stay put.
     kind "mandel"  The Mandelbrot set beside the Julia set of the chosen c
                    (drag c around), with the orbit of 0 and a mosaic of
                    little Julia sets.

   For use with PreTeXt's <interactive platform="javascript"> pattern
   (same approach as cube-lab.js):

     <interactive platform="javascript" xml:id="cx-julia"
                  source="cx-lab.js" width="100%" aspect="4:5">
       <slate xml:id="cx-julia-slate" surface="div"/>
     </interactive>

   The script finds its own <slate>, picks its settings from the table
   BUILTIN_CONFIGS below by the interactive's xml:id (a "cx-" prefix is
   optional; anything after "_" is ignored, so cx-julia_2 reuses "julia"),
   and resizes its own iframe to fit. Settings can also come from a
   data-cx-lab-config JSON attribute, window.CX_LAB_QUEUE, window.CX_LAB_CONFIG,
   or the URL query string. Any element with data-cx-lab="<config>" is also
   mounted. See README.md.
   ========================================================================= */
"use strict";
(function(){

/* Capture now: document.currentScript is null inside any later callback. */
const HOST_SCRIPT = document.currentScript;
const ROOT = 'cx-lab';

/* ===================================================================
   1. Settings for each instance, keyed by xml:id
   =================================================================== */
function parseView(str, d){
  const a = String(str || '').split(',').map(parseFloat);
  return (a.length === 3 && a.every(isFinite) && a[2] > 0) ? { cx:a[0], cy:a[1], span:a[2] } : d;
}
const BUILTIN_CONFIGS = {
  'plane': { kind:'plane', title:'The Complex Plane',
    caption:'Each complex number a + bi sits at the point (a, b). Drag the points, or use the tabs to add, multiply, measure, and take powers.',
    modes:'plot,add,mul,size,powers', mode:'plot', points:'figure' },
  'plot': { kind:'plane', title:'Plotting Complex Numbers',
    caption:'The numbers from Figure 8.2.2. Drag a point and watch a and b change, type your own, or practice placing numbers.',
    modes:'plot', points:'figure' },
  'arith': { kind:'plane', title:'Adding, Subtracting, and Multiplying',
    caption:'Activity 8.2.1: work each problem by hand first, then pick it here to check. Drag z and w to see what each operation does to the arrows.',
    modes:'add,mul', mode:'add', problems:'activity' },
  'size': { kind:'plane', title:'How Far from 0?',
    caption:'Activity 8.2.2: drag z (or pick a point from Figure 8.2.2). Can you predict the measured distance from a and b?',
    modes:'size', zsize:'1+2i' },
  'powers': { kind:'plane', title:'Powers of a Complex Number',
    caption:'Activity 8.2.3: the first five powers z, z\u00b2, \u2026, z\u2075. Try the three numbers from the activity, then drag z yourself.',
    modes:'powers,mul', mode:'powers', zp:'2+3i' },
  'plane-exercises': { kind:'plane', title:'Exercises 1 and 2',
    caption:'Plot the points from Exercise 1, then check the sums and products from Exercise 2.',
    modes:'plot,add,mul', mode:'plot', points:'exercise', problems:'exercise' },
  'orbit': { kind:'julia', eyebrow:'Orbit Lab', title:'Iterating z\u00b2 + c',
    caption:'Activity 8.2.4: with c = \u22121, step through z\u2081 = z\u2080\u00b2 + c, z\u2082 = z\u2081\u00b2 + c, \u2026 for each starting number. Click anywhere to start an orbit there.',
    c:'-1', z0:'2+3i', z0list:'2+3i,0.5+0.8i,0.6+0.8i', set:'0', step:'1', presets:'orbit', view:'0,0.6,8' },
  'iterates': { kind:'julia', eyebrow:'Orbit Lab', title:'Iterating z\u00b2 + i',
    caption:'Exercise 3: the first three iterates of z\u00b2 + i for each starting number. Work them by hand, then check.',
    c:'i', z0:'0', z0list:'0,i,2+3i,1-i', set:'0', step:'1', presets:'orbit', view:'0,0.6,8' },
  'julia': { kind:'julia', title:'Julia Sets',
    caption:'Exploration 8.2.5: J_c is every starting number z\u2080 whose orbit under z\u00b2 + c never goes off to infinity. Pick a c, then click points to test them.',
    c:'-1', presets:'text', check:'1' },
  'mandelbrot': { kind:'mandel', title:'The Mandelbrot Set',
    caption:'Exploration 8.2.6: drag c around the Mandelbrot set and watch its Julia set J_c change. When is J_c one piece?',
    c:'0.355+0.355i' },
  'mosaic': { kind:'mandel', title:'Every Julia Set at Once',
    caption:'Each tile shows the Julia set J_c for the c at its center, drawn over a faint Mandelbrot set. Dark Julia sets are one piece; orange ones have broken into dust. Zoom in for a closer look.',
    c:'-1', mosaic:'1', wide:'1', view:'-0.6,0,2.7' }
};

const DEFAULTS = {
  kind:'julia', title:'', caption:'', eyebrow:'', theme:'',
  modes:'plot,add,mul,size,powers', mode:'', points:'figure', problems:'',
  z:'2+3i', w:'4+i', zsize:'1+2i', zp:'0.6+0.8i', n:'5',
  c:'-1', z0:'', z0list:'', set:'1', step:'0', presets:'text', check:'0',
  mosaic:'0', orbit0:'0', steps:'auto', axes:'1', grid:'0', view:'', wide:'0'
};

/* ===================================================================
   2. Complex numbers: arithmetic, parsing, formatting
   =================================================================== */
const cx = (re, im) => ({ re: re, im: im || 0 });
const cadd = (a, b) => cx(a.re + b.re, a.im + b.im);
const csub = (a, b) => cx(a.re - b.re, a.im - b.im);
const cmul = (a, b) => cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const cabs = a => Math.hypot(a.re, a.im);
const carg = a => Math.atan2(a.im, a.re);
const ceq = (a, b) => a && b && a.re === b.re && a.im === b.im;

const MINUS = '\u2212';
const SUP = { '0':'\u2070', '1':'\u00b9', '2':'\u00b2', '3':'\u00b3', '4':'\u2074', '5':'\u2075',
              '6':'\u2076', '7':'\u2077', '8':'\u2078', '9':'\u2079', '-':'\u207b' };
const sup = n => String(n).split('').map(ch => SUP[ch] || ch).join('');
const sub = n => String(n).split('').map(ch => /\d/.test(ch) ? String.fromCharCode(0x2080 + (+ch)) : ch).join('');

function roundTo(x, d){
  const f = Math.pow(10, d);
  const r = Math.round(x * f) / f;
  return (r === 0) ? 0 : r;          /* no "-0" */
}
function sci(x, sig){
  if (x === 0) return '0';
  let e = Math.floor(Math.log10(Math.abs(x)));
  let m = x / Math.pow(10, e);
  let ms = m.toFixed(sig - 1);
  if (Math.abs(parseFloat(ms)) >= 10){ e += 1; ms = (x / Math.pow(10, e)).toFixed(sig - 1); }
  return ms.replace('-', MINUS) + '\u00d710' + sup(e);
}
/* A real number, at most d decimals, trailing zeros dropped, true minus sign. */
function fmtNum(x, d){
  if (d == null) d = 3;
  if (!isFinite(x)) return (x < 0 ? MINUS : '') + '\u221e';
  if (Math.abs(x) >= 1e7) return sci(x, 4);
  let s = roundTo(x, d).toFixed(d);
  if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
  if (s === '-0') s = '0';
  return s.replace('-', MINUS);
}
/* a + bi in the book's style: "3 + 2i", "2 \u2212 3i", "\u2212i", "4". */
function fmtC(z, d){
  if (d == null) d = 3;
  const re = roundTo(z.re, d), im = roundTo(z.im, d);
  if (im === 0) return fmtNum(re, d);
  const aim = Math.abs(im);
  const imStr = (aim === 1 ? '' : fmtNum(aim, d)) + 'i';
  if (re === 0) return (im < 0 ? MINUS : '') + imStr;
  return fmtNum(re, d) + (im < 0 ? ' ' + MINUS + ' ' : ' + ') + imStr;
}
/* A number in parentheses when negative, for showing substitutions. */
const par = (x, d) => (roundTo(x, d == null ? 3 : d) < 0 ? '(' + fmtNum(x, d) + ')' : fmtNum(x, d));

/* Parse "3+2i", "2 - 3i", "-pi - i", "0.8i", "i", "-0.70176-0.3842i", "4 + i", "1/2 + i". */
function realTerm(t){
  let mult = 1;
  if (/pi$/.test(t)){
    mult = Math.PI; t = t.slice(0, -2);
    if (t.slice(-1) === '*') t = t.slice(0, -1);
    if (t === '') return mult;
  }
  const m = t.match(/^(\d+(?:\.\d*)?|\.\d+)(?:\/(\d+(?:\.\d*)?|\.\d+))?$/);
  if (!m) return NaN;
  let v = parseFloat(m[1]);
  if (m[2]){ const q = parseFloat(m[2]); if (!q) return NaN; v /= q; }
  return v * mult;
}
function parseC(str){
  if (str == null) return null;
  let s = String(str).toLowerCase()
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/\u03c0/g, 'pi')
    .replace(/[\u00b7\u22c5\u00d7]/g, '*')
    .replace(/[\s()]/g, '');
  if (!s) return null;
  const terms = s.match(/[+-]?[^+-]+|[+-]$/g);
  if (!terms || terms.join('') !== s) return null;
  let re = 0, im = 0;
  for (let t of terms){
    let sign = 1;
    if (t[0] === '+') t = t.slice(1); else if (t[0] === '-'){ sign = -1; t = t.slice(1); }
    let isIm = false;
    /* a trailing i marks an imaginary term, except the i of "pi" ("pii" is pi times i) */
    if (t.slice(-1) === 'i' && (t.slice(-2) !== 'pi' || t.slice(-3) === 'pii')){ isIm = true; t = t.slice(0, -1); if (t.slice(-1) === '*') t = t.slice(0, -1); }
    if (t === '' && !isIm) return null;
    const v = (t === '') ? 1 : realTerm(t);
    if (!isFinite(v)) return null;
    if (isIm) im += sign * v; else re += sign * v;
  }
  return cx(re, im);
}

/* Exact Gaussian-integer orbits (for checking hand computations like
   Activity 8.2.4). BigInt is used only if the browser has it. */
const HAS_BIG = (typeof BigInt === 'function');
const isIntC = z => Number.isInteger(z.re) && Number.isInteger(z.im) &&
                    Math.abs(z.re) < 1e12 && Math.abs(z.im) < 1e12;
function exactOrbit(z0, c, rows){
  if (!HAS_BIG || !isIntC(z0) || !isIntC(c)) return null;
  const two = BigInt(2), a = BigInt(c.re), b = BigInt(c.im);
  let x = BigInt(z0.re), y = BigInt(z0.im);
  const out = [[x, y]];
  for (let n = 1; n <= rows; n++){
    const nx = x * x - y * y + a, ny = two * x * y + b;
    x = nx; y = ny;
    out.push([x, y]);
    if (x.toString().length > 60 || y.toString().length > 60) break;
  }
  return out;
}
function fmtBig(v){
  const s = v.toString();
  const neg = s[0] === '-';
  const digits = neg ? s.slice(1) : s;
  if (digits.length <= 16) return (neg ? MINUS : '') + digits;
  /* too long to read: d.ddd x 10^k, exactly rounded from the digits */
  const e = digits.length - 1;
  const m = digits[0] + '.' + digits.slice(1, 4);
  return '\u2248 ' + (neg ? MINUS : '') + m + '\u00d710' + sup(e);
}
function fmtBigC(x, y){
  const zero = BigInt(0), one = BigInt(1);
  if (y === zero) return fmtBig(x);
  const ay = y < zero ? -y : y;
  const imStr = (ay === one ? '' : fmtBig(ay).replace('\u2248 ', '')) + 'i';
  if (x === zero) return (y < zero ? MINUS : '') + imStr;
  return fmtBig(x) + (y < zero ? ' ' + MINUS + ' ' : ' + ') + imStr;
}

/* The orbit z0, z1 = z0^2 + c, z2 = z1^2 + c, ... (floating point). */
function orbitOf(z0, c, N){
  const R = Math.max(2, cabs(c));
  const pts = [cx(z0.re, z0.im)];
  let x = z0.re, y = z0.im, esc = (Math.hypot(x, y) > R) ? 0 : -1;
  for (let n = 1; n <= N; n++){
    const nx = x * x - y * y + c.re, ny = 2 * x * y + c.im;
    x = nx; y = ny;
    pts.push(cx(x, y));
    const m = Math.hypot(x, y);
    if (esc < 0 && m > R) esc = n;
    if (!isFinite(m) || m > 1e150) break;
    if (esc >= 0 && n >= esc + 8) break;
  }
  return { pts: pts, esc: esc, R: R, N: N };
}
/* The step at which the orbit of 0 under z^2 + c gets past 2, or -1 if it
   stays within 2 for N steps. c is in the Mandelbrot set when this is -1. */
function escapeStep(c, N){
  let x = 0, y = 0;
  for (let n = 1; n <= N; n++){
    const nx = x * x - y * y + c.re, ny = 2 * x * y + c.im;
    x = nx; y = ny;
    if (x * x + y * y > 4) return n;
  }
  return -1;
}
const inMandel = (c, N) => escapeStep(c, N) < 0;

/* ===================================================================
   3. Escape-time iteration for the pictures
   Returns a smooth escape count (>= 0) or -1 for "stayed bounded".
   =================================================================== */
const LOG2 = Math.LN2;
function juliaIter(x, y, cr, ci, maxIter){
  let px = x, py = y, k = 0, check = 8;
  for (let n = 0; n < maxIter; n++){
    const x2 = x * x, y2 = y * y;
    if (x2 + y2 > 256){
      const nu = n + 1 - Math.log(0.5 * Math.log(x2 + y2)) / LOG2;
      return nu > 0 ? nu : 0;
    }
    y = 2 * x * y + ci;
    x = x2 - y2 + cr;
    if (Math.abs(x - px) < 1e-13 && Math.abs(y - py) < 1e-13) return -1;   /* caught in a cycle */
    if (++k === check){ k = 0; check *= 2; px = x; py = y; }
  }
  return -1;
}
function mandelIter(cr, ci, maxIter){
  /* main cardioid and period-2 bulb are inside: skip the work */
  const q = (cr - 0.25) * (cr - 0.25) + ci * ci;
  if (q * (q + (cr - 0.25)) <= 0.25 * ci * ci) return -1;
  if ((cr + 1) * (cr + 1) + ci * ci <= 0.0625) return -1;
  return juliaIter(0, 0, cr, ci, maxIter);
}
function autoIter(kind, span){
  const z = Math.max(0, Math.log2((kind === 'mandel' ? 3 : 3.6) / span));
  return Math.round(Math.min(3000, (kind === 'mandel' ? 120 : 150) + 70 * z));
}
function itersFor(setting, kind, span){
  const n = parseInt(setting, 10);
  return (n > 0) ? n : autoIter(kind, span);
}

/* ---- colors ---- */
function hexToRgb(hx){
  hx = String(hx).trim().replace('#', '');
  if (hx.length === 3) hx = hx.split('').map(ch => ch + ch).join('');
  const n = parseInt(hx, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const LUTN = 1024;
function buildLUT(stops){
  const lut = new Uint8Array(LUTN * 3);
  const rgb = stops.map(s => [s[0], hexToRgb(s[1])]);
  for (let i = 0; i < LUTN; i++){
    const t = i / LUTN;
    let k = 0;
    while (k < rgb.length - 2 && t >= rgb[k + 1][0]) k++;
    const a = rgb[k], b = rgb[k + 1];
    const u = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
    const s = u * u * (3 - 2 * u);
    for (let j = 0; j < 3; j++) lut[i * 3 + j] = Math.round(a[1][j] + (b[1][j] - a[1][j]) * s);
  }
  return lut;
}
const PALETTES = {
  light: { far:'#f7f9fc', inside:'#111827',
    lut: buildLUT([[0,'#f7f9fc'],[0.16,'#c8d6f3'],[0.4,'#4f6fd1'],[0.6,'#1c2a6b'],[0.78,'#f2a33a'],[0.9,'#fde8bd'],[1,'#f7f9fc']]) },
  dark: { far:'#121821', inside:'#000000',
    lut: buildLUT([[0,'#121821'],[0.3,'#1c2b50'],[0.5,'#3a63c6'],[0.65,'#a6c0fa'],[0.8,'#f2a33a'],[0.92,'#5c3612'],[1,'#121821']]) }
};
const SPACING = 0.23;   /* how quickly the color bands cycle */

/* ===================================================================
   4. Small DOM helpers
   =================================================================== */
function h(tag, attrs, kids){
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs){
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  if (kids != null) (Array.isArray(kids) ? kids : [kids]).forEach(k => { if (k != null) e.append(k); });
  return e;
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/* Escape, then typeset J_c as J with a subscript c. */
const rich = t => esc(t).replace(/J_c/g, 'J<sub>c</sub>');
const btn = (label, onclick, cls) => h('button', { type:'button', class:'btn' + (cls ? ' ' + cls : ''), onclick: onclick }, label);
function check(label, on, onchange){
  const input = h('input', { type:'checkbox' });
  input.checked = !!on;
  input.addEventListener('change', () => onchange(input.checked));
  const lab = h('label', { class:'chk' }, [input, (typeof label === 'string') ? h('span', { html: rich(label) }) : h('span', null, label)]);
  lab.input = input;
  return lab;
}
function cxInput(value, onset, placeholder){
  const inp = h('input', { type:'text', class:'cxin', inputmode:'text', autocomplete:'off',
                            spellcheck:'false', placeholder: placeholder || 'a + bi' });
  inp.value = value;
  const apply = () => {
    const z = parseC(inp.value);
    if (!z){ inp.classList.add('bad'); return; }
    inp.classList.remove('bad');
    onset(z);
  };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); apply(); } });
  inp.addEventListener('change', apply);
  inp.addEventListener('input', () => inp.classList.remove('bad'));
  inp.setValue = v => { if (document.activeElement !== inp){ inp.value = v; inp.classList.remove('bad'); } };
  return inp;
}
const bool = v => /^(1|on|yes|true)$/i.test(String(v));
const clampInt = (v, lo, hi, d) => { const n = parseInt(v, 10); return isNaN(n) ? d : Math.max(lo, Math.min(hi, n)); };

/* ===================================================================
   5. Styles (scoped to .cx-lab so nothing leaks into the book page)
   =================================================================== */
const CSS = `
.cx-lab{
  --ink:#10151b; --ink-soft:#5c6874; --paper:#f2f4f7; --card:#ffffff;
  --line:#d6dce4; --line-soft:#e7ebf0; --accent:#4b3fbf; --accent-soft:#ece9fb;
  --good:#0f7a52; --warn:#b4530d; --bad:#b3261e;
  --cz:#1f63c6; --cw:#d9730d; --cr:#8a2bb5; --grid:#e6eaf0; --grid2:#cfd6df; --axis:#5c6874;
  --halo:#ffffff; --fv-mode:light;
  --p1:#2e9e44; --p2:#d9730d; --p3:#1f63c6; --p4:#8a2bb5; --p5:#d1342f; --p6:#0f8a8a; --p7:#a0522d; --p8:#c2185b;
  --mono:ui-monospace,"SF Mono",SFMono-Regular,"Cascadia Mono",Menlo,Consolas,monospace;
  --sans:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
}
@media (prefers-color-scheme: dark){
  .cx-lab:not([data-theme="light"]){
    --ink:#e9edf2; --ink-soft:#9aa6b4; --paper:#11151a; --card:#181d24;
    --line:#2d3641; --line-soft:#232a33; --accent:#a99bff; --accent-soft:#262038;
    --good:#4ec98f; --warn:#ffa25c; --bad:#ff7b72;
    --cz:#6aa6ff; --cw:#ffa04d; --cr:#d199ff; --grid:#222a34; --grid2:#323c48; --axis:#9aa6b4;
    --halo:#181d24; --fv-mode:dark;
    --p1:#5fd27a; --p2:#ffa04d; --p3:#6aa6ff; --p4:#d199ff; --p5:#ff7b72; --p6:#4fd1d1; --p7:#e0a070; --p8:#ff79b0;
  }
}
.cx-lab[data-theme="dark"]{
  color-scheme:dark;
  --ink:#e9edf2; --ink-soft:#9aa6b4; --paper:#11151a; --card:#181d24;
  --line:#2d3641; --line-soft:#232a33; --accent:#a99bff; --accent-soft:#262038;
  --good:#4ec98f; --warn:#ffa25c; --bad:#ff7b72;
  --cz:#6aa6ff; --cw:#ffa04d; --cr:#d199ff; --grid:#222a34; --grid2:#323c48; --axis:#9aa6b4;
  --halo:#181d24; --fv-mode:dark;
  --p1:#5fd27a; --p2:#ffa04d; --p3:#6aa6ff; --p4:#d199ff; --p5:#ff7b72; --p6:#4fd1d1; --p7:#e0a070; --p8:#ff79b0;
}
.cx-lab[data-theme="light"]{ color-scheme:light; }
.cx-lab{
  all:initial; box-sizing:border-box; display:block; container-type:inline-size;
  background:var(--paper); color:var(--ink); font-family:var(--sans);
  font-size:15px; line-height:1.5; padding:14px; border-radius:10px; max-width:980px;
}
.cx-lab *, .cx-lab *::before, .cx-lab *::after{ box-sizing:border-box; font-family:inherit; }
.cx-lab h1, .cx-lab h2, .cx-lab h3, .cx-lab p, .cx-lab ul, .cx-lab li, .cx-lab table, .cx-lab tr, .cx-lab th, .cx-lab td,
.cx-lab details, .cx-lab summary, .cx-lab label, .cx-lab header, .cx-lab b{
  color:inherit; background:transparent; border:0; margin:0; padding:0; font-size:inherit; line-height:inherit;
  letter-spacing:normal; text-transform:none; text-align:left; box-shadow:none; max-width:none; text-indent:0;
}
.cx-lab b{ font-weight:700; }
.cx-lab sub{ font-size:.72em; vertical-align:-.28em; line-height:0; }
.cx-lab .cl-head{ margin:0 0 12px; }
.cx-lab .eyebrow{ font-family:var(--mono); font-size:11px; letter-spacing:.14em; text-transform:uppercase; color:var(--ink-soft); margin:0 0 4px; }
.cx-lab .cl-head h1{ font-size:19px; margin:0; letter-spacing:-.01em; font-weight:650; line-height:1.3; color:var(--ink); }
.cx-lab .cl-head p.caption{ margin:5px 0 0; color:var(--ink-soft); font-size:14px; max-width:68ch; }
.cx-lab .card{ background:var(--card); border:1px solid var(--line); border-radius:10px; padding:10px 12px; min-width:0; }
.cx-lab .card h2{ color:var(--ink-soft); font-size:12px; font-family:var(--mono); letter-spacing:.1em; text-transform:uppercase; color:var(--ink-soft); margin:0 0 8px; font-weight:600; }
.cx-lab .two{ display:grid; grid-template-columns:minmax(0,1fr); gap:12px; align-items:start; }
@container (min-width:780px){ .cx-lab .two{ grid-template-columns:minmax(0,1fr) 320px; } }
.cx-lab .stack{ display:grid; gap:12px; }
.cx-lab .panels{ display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:12px; align-items:start; }
.cx-lab .duo{ display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:10px; }
.cx-lab .side{ display:grid; gap:10px; min-width:0; }
@container (max-width:540px){
  .cx-lab .panels{ grid-template-columns:minmax(0,1fr); }
}
@container (max-width:430px){
  .cx-lab .duo{ grid-template-columns:minmax(0,1fr); }
}
.cx-lab .btn{
  appearance:none; border:1px solid var(--line); background:var(--card); color:var(--ink);
  font-size:14px; line-height:1.2; padding:6px 10px; border-radius:7px; cursor:pointer; min-height:32px;
}
.cx-lab .btn:hover{ border-color:var(--accent); }
.cx-lab .btn:focus-visible, .cx-lab input:focus-visible, .cx-lab select:focus-visible, .cx-lab summary:focus-visible{ outline:2px solid var(--accent); outline-offset:1px; }
.cx-lab .btn.primary{ background:var(--accent); color:#fff; border-color:var(--accent); }
.cx-lab[data-theme="dark"] .btn.primary{ color:#11151a; }
@media (prefers-color-scheme: dark){ .cx-lab:not([data-theme="light"]) .btn.primary{ color:#11151a; } }
.cx-lab .btn.small{ font-size:13px; padding:4px 8px; min-height:28px; }
.cx-lab .btn[aria-pressed="true"]{ background:var(--accent-soft); border-color:var(--accent); color:var(--ink); font-weight:600; }
.cx-lab .btn:disabled{ opacity:.45; cursor:default; }
.cx-lab .row{ display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
.cx-lab .row + .row{ margin-top:8px; }
.cx-lab .seg{ display:flex; flex-wrap:wrap; gap:4px; }
.cx-lab .seg .btn{ flex:1 1 auto; }
.cx-lab .chk{ display:flex; gap:7px; align-items:center; font-size:14px; cursor:pointer; margin:4px 0; }
.cx-lab .chk input{ width:16px; height:16px; margin:0; accent-color:var(--accent); }
.cx-lab input.cxin, .cx-lab select{
  font-size:16px; padding:5px 8px; border:1px solid var(--line); border-radius:7px; background:var(--card);
  color:var(--ink); min-width:0; font-family:var(--mono);
}
.cx-lab select{ font-family:var(--sans); font-size:15px; max-width:100%; }
.cx-lab input.cxin{ width:auto; flex:1 1 9em; min-width:7.5em; max-width:15em; }
.cx-lab .orb table.tbl{ font-size:12.5px; }
.cx-lab .orb table.tbl td{ padding:3px 4px; }
.cx-lab input.cxin.bad{ border-color:var(--bad); background:color-mix(in srgb, var(--bad) 8%, var(--card)); }
.cx-lab .lbl{ font-size:14px; color:var(--ink-soft); }
.cx-lab .mono{ font-family:var(--mono); }
.cx-lab .muted{ color:var(--ink-soft); }
.cx-lab .small{ font-size:13px; }
.cx-lab p{ margin:0 0 8px; }
.cx-lab .calc{ font-family:var(--mono); font-size:14px; background:var(--accent-soft); border-radius:8px; padding:8px 10px; line-height:1.65; overflow-x:auto; white-space:nowrap; }
.cx-lab .calc .res{ font-weight:700; }
.cx-lab .verdict{ font-size:14px; border-left:3px solid var(--line); padding:4px 0 4px 9px; margin-top:8px; }
.cx-lab .verdict.good{ border-color:var(--good); }
.cx-lab .verdict.warn{ border-color:var(--warn); }
.cx-lab table.tbl{ border-collapse:collapse; width:100%; font-size:13.5px; }
.cx-lab table.tbl th{ text-align:left; font-weight:600; color:var(--ink-soft); font-size:12px; border-bottom:1px solid var(--line); padding:3px 6px; }
.cx-lab table.tbl td{ padding:3px 6px; border-bottom:1px solid var(--line-soft); font-family:var(--mono); white-space:nowrap; }
.cx-lab table.tbl tr.esc td{ color:var(--warn); }
.cx-lab .tblwrap{ max-height:270px; overflow:auto; border:1px solid var(--line-soft); border-radius:8px; margin-top:8px; }
.cx-lab details{ border-top:1px solid var(--line-soft); margin-top:10px; padding-top:6px; }
.cx-lab summary{ cursor:pointer; font-size:14px; font-weight:600; color:var(--ink); }
.cx-lab details > div{ font-size:14px; margin-top:6px; }
.cx-lab .chips{ display:flex; flex-wrap:wrap; gap:5px; }
.cx-lab .chip{ font-family:var(--mono); font-size:13px; }
.cx-lab .dot{ display:inline-block; width:11px; height:11px; border-radius:50%; flex:none; }
.cx-lab ul.pts{ list-style:none; margin:0; padding:0; display:grid; gap:3px; }
.cx-lab ul.pts li{ display:flex; align-items:center; gap:8px; font-size:14px; padding:2px 0; }
.cx-lab ul.pts li .mono{ flex:1 1 auto; }
.cx-lab ul.pts li button{ border:none; background:none; color:var(--ink-soft); cursor:pointer; font-size:16px; padding:0 4px; }
.cx-lab .hint{ font-size:12.5px; color:var(--ink-soft); margin-top:6px; }
.cx-lab .slider{ display:grid; grid-template-columns:auto minmax(0,1fr); gap:2px 8px; align-items:center; font-size:13.5px; }
.cx-lab .slider input[type=range]{ width:100%; accent-color:var(--accent); margin:6px 0; }
.cx-lab .feedback{ font-size:14px; margin-top:6px; }
.cx-lab .feedback.good{ color:var(--good); }
.cx-lab .feedback.warn{ color:var(--warn); }
.cx-lab .flabel{ font-size:13px; color:var(--ink-soft); margin:0 0 4px; display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; }
.cx-lab .flabel b{ color:var(--ink); font-weight:600; }

/* complex plane (SVG) */
.cx-lab .plane-card{ padding:6px; }
.cx-lab svg.plane{ display:block; width:100%; height:auto; user-select:none; -webkit-user-select:none; border-radius:6px; background:none; }
.cx-lab svg.plane .hit{ cursor:grab; touch-action:none; }
.cx-lab svg.plane .hit:active{ cursor:grabbing; }
.cx-lab svg.plane.practice{ cursor:crosshair; }
.cx-lab svg.plane text{ font-family:var(--sans); }
.cx-lab .tb{ display:flex; flex-wrap:wrap; gap:6px 8px; align-items:center; padding:6px 2px 2px; font-size:13px; }
.cx-lab .tb .chk{ margin:0 0 0 4px; }
.cx-lab .tb .sp{ flex:1 1 auto; }
.cx-lab .tabs{ display:flex; flex-wrap:wrap; gap:4px; }
.cx-lab .tabs .btn{ flex:1 1 auto; padding:6px 7px; }

/* fractal views (canvas) */
.cx-lab .fv{ position:relative; width:100%; border-radius:8px; overflow:hidden; border:1px solid var(--line); background:var(--card); }
.cx-lab .fv canvas{ position:absolute; inset:0; width:100%; height:100%; display:block; }
.cx-lab .fv canvas.ov{ touch-action:none; cursor:crosshair; }
.cx-lab .fv canvas.mos{ pointer-events:none; }
.cx-lab .fv .tools{ position:absolute; top:6px; right:6px; display:flex; gap:4px; }
.cx-lab .fv .tools .btn{ min-height:30px; min-width:30px; padding:2px 8px; font-size:16px; opacity:.92; background:color-mix(in srgb, var(--card) 88%, transparent); }
.cx-lab .fv .prog{ position:absolute; left:0; bottom:0; height:3px; background:var(--accent); opacity:.75; transition:width .1s linear; pointer-events:none; }
@media (pointer:coarse){
  .cx-lab .btn{ min-height:40px; }
  .cx-lab .btn.small{ min-height:36px; }
  .cx-lab .fv .tools .btn{ min-height:38px; min-width:38px; }
}
.cx-lab, .cx-lab *{ -webkit-tap-highlight-color:transparent; }
@media (prefers-reduced-motion: reduce){ .cx-lab *{ transition:none !important; } }
`;

/* ===================================================================
   6. Mounting, settings, and iframe sizing (same approach as cube-lab.js)
   =================================================================== */
const claimed = el => el.classList.contains(ROOT) || el.hasAttribute('data-emm-claimed');
/* PreTeXt writes, inside the iframe page:
     <div style="aspect-ratio:..."><div id="SLATE-ID" style="width:600px;height:...">  </div></div>
     <script src="external/cx-lab.js"></script>
   The slate's id is whatever its xml:id is (it need not contain "slate"), so look
   at the nearest preceding <div>: a slate-like element in it, or else the empty
   <div> it wraps. Hidden elements (PreTeXt's latex-macros div) are skipped. */
function findSlate(){
  const script = HOST_SCRIPT;
  if (!script) return null;
  const looksLikeSlate = el => el.nodeType === 1 &&
    (/\bslate\b/i.test(el.className || '') || (el.id && /slate/i.test(el.id)));
  for (let node = script.previousElementSibling; node; node = node.previousElementSibling){
    if (/^(SCRIPT|STYLE|LINK|META|TEMPLATE)$/.test(node.tagName)) continue;
    if (node.id === 'latex-macros' || /\bhidden-content\b/.test(node.className || '')) continue;
    if (node.hasAttribute('data-cx-lab') || node.hasAttribute('data-life-lab')) continue;
    if (claimed(node) || (node.querySelector && node.querySelector('.' + ROOT + ', [data-emm-claimed]'))) continue;
    if (looksLikeSlate(node)) return node;
    const inner = node.querySelectorAll ? node.querySelectorAll('[id*="slate"], .slate') : [];
    for (let i = inner.length - 1; i >= 0; i--) if (!claimed(inner[i])) return inner[i];
    if (node.tagName === 'DIV'){
      const kids = node.children;
      if (kids.length === 1 && kids[0].tagName === 'DIV' && kids[0].children.length === 0) return kids[0];
      if (kids.length === 0) return node;
    }
    break;              /* something else is in the way: don't wander further back */
  }
  const p = script.parentElement;
  if (p && looksLikeSlate(p) && !claimed(p)) return p;
  return null;
}
function idCandidates(mount){
  const ids = [];
  if (mount && mount.getAttribute('data-cx-lab')) ids.push(mount.getAttribute('data-cx-lab'));
  if (mount && mount.id){ ids.push(mount.id.replace(/-slate$/, '')); ids.push(mount.id); }
  try { if (window.frameElement && window.frameElement.id) ids.push(window.frameElement.id); } catch (_) {}
  const q = new URLSearchParams(location.search);
  if (q.get('config')) ids.push(q.get('config'));
  return ids;
}
function lookupConfig(mount){
  const tables = [window.CX_LAB_CONFIGS || {}, BUILTIN_CONFIGS];
  for (const raw of idCandidates(mount)){
    const forms = [raw, raw.replace(/_.*$/, '')];
    forms.slice().forEach(f => forms.push(f.replace(/^(cx-lab-|cx-)/, '')));
    for (const f of forms) for (const t of tables) if (t[f]) return t[f];
  }
  return {};
}
function readConfig(mount){
  let fromData = {};
  const raw = mount && mount.getAttribute('data-cx-lab-config');
  if (raw){ try { fromData = JSON.parse(raw); } catch (_) {} }
  let fromQueue = {};
  if (Array.isArray(window.CX_LAB_QUEUE) && window.CX_LAB_QUEUE.length) fromQueue = window.CX_LAB_QUEUE.shift() || {};
  const q = new URLSearchParams(location.search);
  const fromQuery = {};
  q.forEach((v, k) => { if (k in DEFAULTS) fromQuery[k] = v; });
  const cfg = Object.assign({}, DEFAULTS, fromQuery, window.CX_LAB_CONFIG || {}, lookupConfig(mount), fromQueue, fromData);
  Object.keys(cfg).forEach(k => { cfg[k] = String(cfg[k]); });
  return cfg;
}
function injectStyleOnce(){
  if (document.head.querySelector('style[data-cx-lab-style]')) return;
  const st = document.createElement('style');
  st.setAttribute('data-cx-lab-style', '');
  st.textContent = CSS;
  document.head.appendChild(st);
}
function ensureViewportMeta(){
  if (document.querySelector('meta[name="viewport"]')) return;
  const m = document.createElement('meta');
  m.name = 'viewport'; m.content = 'width=device-width, initial-scale=1';
  document.head.insertBefore(m, document.head.firstChild);
}
/* PreTeXt reserves a fixed box for the slate and wraps it in an aspect-ratio div.
   We size to our content instead, so release both, and let the iframe shrink. */
function trimIframeChrome(mount){
  const release = el => {
    if (!el || el === document.body || el === document.documentElement) return;
    el.style.setProperty('aspect-ratio', 'auto');
    el.style.setProperty('height', 'auto');
    el.removeAttribute('height');
  };
  mount.style.setProperty('width', '100%');
  mount.removeAttribute('width');
  release(mount);
  release(mount.parentElement);
  let fe; try { fe = window.frameElement; } catch (_) { fe = null; }
  if (!fe) return;
  fe.style.setProperty('max-width', '100%');
  let top = mount;
  while (top.parentElement && top.parentElement !== document.body) top = top.parentElement;
  let visibleBefore = false;
  for (let n = top.previousElementSibling; n; n = n.previousElementSibling){
    if (/^(SCRIPT|STYLE|LINK|META)$/.test(n.tagName)) continue;
    let hidden = false;
    try { hidden = window.getComputedStyle(n).display === 'none'; } catch (_) {}
    if (!hidden){ visibleBefore = true; break; }
  }
  if (!visibleBefore){
    for (const el of [document.documentElement, document.body]){
      el.style.setProperty('margin', '0');
      el.style.setProperty('padding', '0');
    }
    document.body.style.setProperty('max-width', 'none');
  }
}
/* PreTeXt sizes the iframe once from @aspect; our real height depends on the
   panels showing and the width, so keep the (same-origin) iframe sized to fit. */
function keepFrameSized(lab){
  let fe; try { fe = window.frameElement; } catch (_) { fe = null; }
  if (!fe) return;
  const px = v => parseFloat(v) || 0;
  const contentHeight = () => {
    const sy = window.pageYOffset || 0;
    let bottom = 0;
    for (const el of document.body.children){
      if (/^(SCRIPT|STYLE|LINK|META)$/.test(el.tagName)) continue;
      const cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.position === 'fixed') continue;
      bottom = Math.max(bottom, el.getBoundingClientRect().bottom + sy + px(cs.marginBottom));
    }
    bottom = Math.max(bottom, lab.getBoundingClientRect().top + sy + lab.scrollHeight);
    const bs = window.getComputedStyle(document.body);
    bottom += px(bs.paddingBottom) + px(bs.marginBottom);
    return Math.ceil(bottom);
  };
  let last = 0;
  const apply = () => {
    const hgt = contentHeight() + 12;
    if (hgt > 12 && hgt !== last){
      last = hgt;
      fe.style.setProperty('height', hgt + 'px', 'important');
      fe.style.setProperty('aspect-ratio', 'auto', 'important');
      fe.removeAttribute('height');
    }
  };
  apply();
  requestAnimationFrame(apply);
  window.addEventListener('load', apply);
  window.addEventListener('resize', apply);
  document.addEventListener('toggle', apply, true);
  document.addEventListener('click', () => setTimeout(apply, 0), true);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(apply);
  [250, 1000, 2500].forEach(ms => setTimeout(apply, ms));
  if (window.ResizeObserver){
    const ro = new ResizeObserver(apply);
    ro.observe(lab); ro.observe(document.body);
  }
}

function header(lab, cfg, eyebrow){
  const eb = cfg.eyebrow || eyebrow;
  if (!cfg.title && !cfg.caption) return;
  const hd = h('header', { class:'cl-head' });
  if (eb) hd.append(h('p', { class:'eyebrow', text: eb }));
  if (cfg.title) hd.append(h('h1', { text: cfg.title }));
  if (cfg.caption) hd.append(h('p', { class:'caption', html: rich(cfg.caption) }));
  lab.append(hd);
}

/* ===================================================================
   7. FractalView: a pannable, zoomable canvas that draws a Julia or
      Mandelbrot picture progressively (coarse first, then sharper),
      with an overlay canvas for orbits, markers and axes.
   =================================================================== */
class FractalView {
  constructor(o){
    this.o = o;
    this.view = Object.assign({}, o.view);
    this.home = Object.assign({}, o.view);
    this.root = h('div', { class:'fv' });
    this.root.style.aspectRatio = o.aspect || '4 / 3';
    this.img = h('canvas', { class:'img', 'aria-hidden':'true' });
    this.mos = h('canvas', { class:'mos', 'aria-hidden':'true' });
    this.ov = h('canvas', { class:'ov', role:'img', 'aria-label': o.label || 'picture' });
    this.prog = h('div', { class:'prog' });
    this.tools = h('div', { class:'tools' }, [
      btn('+', () => this.zoomBy(0.5), 'small'),
      btn(MINUS, () => this.zoomBy(2), 'small'),
      btn('\u2302', () => this.resetView(), 'small')
    ]);
    this.tools.children[0].title = 'Zoom in';
    this.tools.children[1].title = 'Zoom out';
    this.tools.children[2].title = 'Reset the view';
    this.root.append(this.img, this.mos, this.ov, this.prog, this.tools);
    this.ictx = this.img.getContext('2d');
    this.mctx = this.mos.getContext('2d');
    this.octx = this.ov.getContext('2d');
    this.cw = 0; this.ch = 0; this.dpr = 1; this.job = 0; this.mjob = 0;
    this.attachPointer();
    if (window.ResizeObserver){
      new ResizeObserver(() => this.resize()).observe(this.root);
    } else {
      window.addEventListener('resize', () => this.resize());
    }
    requestAnimationFrame(() => this.resize());
  }
  resize(){
    const r = this.root.getBoundingClientRect();
    const w = Math.round(r.width), hh = Math.round(r.height);
    if (w < 4 || hh < 4) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (w === this.cw && hh === this.ch && dpr === this.dpr) return;
    this.cw = w; this.ch = hh; this.dpr = dpr;
    for (const c of [this.img, this.mos, this.ov]){ c.width = Math.round(w * dpr); c.height = Math.round(hh * dpr); }
    this.changed();
  }
  upp(){ return this.view.span / this.ch; }                       /* units per CSS pixel */
  toZ(px, py){ const u = this.upp(); return cx(this.view.cx + (px - this.cw / 2) * u, this.view.cy - (py - this.ch / 2) * u); }
  toPx(z){ const u = this.upp(); return [this.cw / 2 + (z.re - this.view.cx) / u, this.ch / 2 - (z.im - this.view.cy) / u]; }
  palette(){
    const mode = getComputedStyle(this.root).getPropertyValue('--fv-mode').trim();
    return PALETTES[mode === 'dark' ? 'dark' : 'light'];
  }
  maxIter(){ return this.o.maxIter ? this.o.maxIter(this) : autoIter(this.o.kind, this.view.span); }
  changed(){
    this.render();
    this.drawOverlay();
    if (this.o.mosaic && this.o.mosaic()) this.renderMosaic(); else if (this.mosDrawn){ this.mctx.clearRect(0, 0, this.mos.width, this.mos.height); this.mosDrawn = false; this.img.style.opacity = ''; }
    if (this.o.onView) this.o.onView(this);
  }
  zoomBy(f, at){
    const nspan = Math.min(20, Math.max(1e-11, this.view.span * f));
    f = nspan / this.view.span;
    if (at){
      this.view.cx = at.re + (this.view.cx - at.re) * f;
      this.view.cy = at.im + (this.view.cy - at.im) * f;
    }
    this.view.span = nspan;
    this.changed();
  }
  resetView(){ this.view = Object.assign({}, this.home); this.changed(); }

  /* ---- the picture, drawn in passes of 8x8, 4x4, 2x2, then 1x1 device pixels ---- */
  render(){
    if (!this.cw) return;
    const id = ++this.job;
    const W = this.img.width, H = this.img.height;
    if (!this.imgData || this.imgData.width !== W || this.imgData.height !== H){
      this.imgData = this.ictx.createImageData(W, H);
      this.vals = new Float32Array(W * H);
    }
    const data = this.imgData.data, vals = this.vals;
    const pal = this.palette(), lut = pal.lut;
    const far = hexToRgb(pal.far), ins = hexToRgb(pal.inside);
    if (this.o.hidden && this.o.hidden()){
      for (let i = 0; i < W * H; i++){ data[4*i] = far[0]; data[4*i+1] = far[1]; data[4*i+2] = far[2]; data[4*i+3] = 255; }
      this.ictx.putImageData(this.imgData, 0, 0);
      this.prog.style.width = '0';
      return;
    }
    const kind = this.o.kind;
    const p = this.o.param ? this.o.param() : null;
    const cr = p ? p.re : 0, ci = p ? p.im : 0;
    const maxIter = this.maxIter();
    const u = this.view.span / H;                              /* units per device pixel */
    const x0 = this.view.cx - (W / 2) * u, y0 = this.view.cy + (H / 2) * u;
    const blocks = [8, 4, 2, 1];
    let pass = 0, y = 0;
    const step = () => {
      if (id !== this.job) return;
      const t0 = performance.now();
      while (pass < blocks.length){
        const B = blocks[pass], B2 = 2 * B, reuse = pass > 0;
        const yStart = y;
        while (y < H){
          const zi = y0 - (y + 0.5) * u;
          for (let x = 0; x < W; x += B){
            const idx = y * W + x;
            let v;
            if (reuse && (x % B2 === 0) && (y % B2 === 0)) v = vals[idx];
            else {
              const zr = x0 + (x + 0.5) * u;
              v = (kind === 'mandel') ? mandelIter(zr, zi, maxIter) : juliaIter(zr, zi, cr, ci, maxIter);
              vals[idx] = v;
            }
            let r, g, b;
            if (v < 0){ r = ins[0]; g = ins[1]; b = ins[2]; }
            else {
              const t = Math.sqrt(v) * SPACING;
              const k = ((t - Math.floor(t)) * LUTN) | 0;
              r = lut[3 * k]; g = lut[3 * k + 1]; b = lut[3 * k + 2];
            }
            const bw = Math.min(B, W - x), bh = Math.min(B, H - y);
            for (let yy = 0; yy < bh; yy++){
              let o = ((y + yy) * W + x) * 4;
              for (let xx = 0; xx < bw; xx++){ data[o] = r; data[o+1] = g; data[o+2] = b; data[o+3] = 255; o += 4; }
            }
          }
          y += B;
          if (performance.now() - t0 > 14) break;
        }
        const yEnd = Math.min(H, y);
        if (yEnd > yStart) this.ictx.putImageData(this.imgData, 0, 0, 0, yStart, W, yEnd - yStart);
        if (y >= H){ pass++; y = 0; }
        this.prog.style.width = (pass >= blocks.length ? 0 : (100 * (pass + y / H) / blocks.length)) + '%';
        if (pass >= blocks.length){ if (this.o.onRendered) this.o.onRendered(this); return; }
        if (performance.now() - t0 > 14){ requestAnimationFrame(step); return; }
      }
    };
    step();
  }

  /* ---- mosaic: a little Julia set for the c at the center of each tile ---- */
  renderMosaic(){
    if (!this.cw) return;
    const id = ++this.mjob;
    const ctx = this.mctx, dpr = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.mos.width, this.mos.height);
    this.mosDrawn = true;
    this.img.style.opacity = '0.35';
    const T = Math.max(30, Math.min(64, this.cw / (this.cw > 450 ? 10 : 7)));     /* tile size, CSS px */
    const u = this.upp(), tu = T * u;                             /* tile size in units */
    const i0 = Math.floor((this.view.cx - this.cw / 2 * u) / tu), i1 = Math.ceil((this.view.cx + this.cw / 2 * u) / tu);
    const j0 = Math.floor((this.view.cy - this.ch / 2 * u) / tu), j1 = Math.ceil((this.view.cy + this.ch / 2 * u) / tu);
    const tiles = [];
    for (let j = j1; j >= j0; j--) for (let i = i0; i <= i1; i++) tiles.push([i, j]);
    const css = getComputedStyle(this.root);
    const inkC = hexToRgb(this.palette() === PALETTES.dark ? '#e9edf2' : '#111827');
    const outC = hexToRgb((css.getPropertyValue('--cw') || '#d9730d').trim());
    const cardC = (css.getPropertyValue('--card') || '#ffffff').trim();
    const lineC = (css.getPropertyValue('--line') || '#d6dce4').trim();
    const px = Math.max(8, Math.round((T - 4) * dpr));             /* tile picture size, device px */
    const span = 3.4, step = span / px;
    let k = 0;
    const work = () => {
      if (id !== this.mjob) return;
      const t0 = performance.now();
      while (k < tiles.length && performance.now() - t0 < 12){
        const [i, j] = tiles[k++];
        const c = cx((i + 0.5) * tu, (j + 0.5) * tu);
        const inside = inMandel(c, 300);
        const [sx, sy] = this.toPx(cx(i * tu, (j + 1) * tu));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = cardC; ctx.globalAlpha = 0.6;
        ctx.fillRect(sx + 1, sy + 1, T - 2, T - 2);
        ctx.globalAlpha = 1; ctx.strokeStyle = lineC; ctx.lineWidth = 0.5;
        ctx.strokeRect(sx + 0.5, sy + 0.5, T - 1, T - 1);
        const im = ctx.createImageData(px, px), d = im.data;
        const col = inside ? inkC : outC;
        for (let yy = 0; yy < px; yy++){
          const zi = span / 2 - (yy + 0.5) * step;
          for (let xx = 0; xx < px; xx++){
            const zr = -span / 2 + (xx + 0.5) * step;
            let x = zr, y = zi, n = 0;
            for (; n < 48; n++){
              const x2 = x * x, y2 = y * y;
              if (x2 + y2 > 4) break;
              y = 2 * x * y + c.im; x = x2 - y2 + c.re;
            }
            /* stayed: solid. escaped late (near J_c): partly shaded, so dust still shows */
            const a = (n === 48) ? 255 : (n < 4 ? 0 : Math.round(230 * Math.pow(n / 48, 1.3)));
            if (a){ const o = (yy * px + xx) * 4; d[o] = col[0]; d[o+1] = col[1]; d[o+2] = col[2]; d[o+3] = a; }
          }
        }
        /* draw via a scratch canvas so transparent pixels don't erase the tile background */
        if (!this.scratch) this.scratch = document.createElement('canvas');
        this.scratch.width = px; this.scratch.height = px;
        this.scratch.getContext('2d').putImageData(im, 0, 0);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(this.scratch, Math.round((sx + 2) * dpr), Math.round((sy + 2) * dpr));
      }
      if (k < tiles.length) requestAnimationFrame(work);
      else if (this.o.onMosaic) this.o.onMosaic(this);
    };
    work();
  }

  /* ---- overlay: axes, then whatever the widget draws ---- */
  drawOverlay(){
    if (!this.cw) return;
    const ctx = this.octx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.ov.width, this.ov.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (!this.o.axes || this.o.axes()) this.drawAxes(ctx);
    if (this.o.overlay) this.o.overlay(ctx, this);
  }
  drawAxes(ctx){
    const css = getComputedStyle(this.root);
    const hidden = this.o.hidden && this.o.hidden();
    const ink = css.getPropertyValue('--axis').trim() || '#5c6874';
    const halo = css.getPropertyValue('--halo').trim() || '#fff';
    const u = this.upp();
    const step = niceStep(u * 60);
    const [ox, oy] = this.toPx(cx(0, 0));
    ctx.save();
    if (hidden){
      /* a light grid when there is no picture behind */
      ctx.strokeStyle = css.getPropertyValue('--grid').trim() || '#e6eaf0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const zA = this.toZ(0, this.ch), zB = this.toZ(this.cw, 0);
      for (let a = Math.ceil(zA.re / step) * step; a <= zB.re; a += step){ const x = Math.round(this.toPx(cx(a, 0))[0]) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, this.ch); }
      for (let b = Math.ceil(zA.im / step) * step; b <= zB.im; b += step){ const y = Math.round(this.toPx(cx(0, b))[1]) + 0.5; ctx.moveTo(0, y); ctx.lineTo(this.cw, y); }
      ctx.stroke();
    }
    ctx.globalAlpha = hidden ? 0.9 : 0.55;
    ctx.strokeStyle = ink; ctx.lineWidth = 1;
    ctx.beginPath();
    if (ox >= 0 && ox <= this.cw){ ctx.moveTo(Math.round(ox) + 0.5, 0); ctx.lineTo(Math.round(ox) + 0.5, this.ch); }
    if (oy >= 0 && oy <= this.ch){ ctx.moveTo(0, Math.round(oy) + 0.5); ctx.lineTo(this.cw, Math.round(oy) + 0.5); }
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.font = '11px ' + (css.getPropertyValue('--sans') || 'sans-serif');
    ctx.lineWidth = 3; ctx.strokeStyle = halo; ctx.fillStyle = ink;
    const zA = this.toZ(0, this.ch), zB = this.toZ(this.cw, 0);
    const lblStep = (step / u < 34) ? 2 * step : step;
    if (oy >= 0 && oy <= this.ch){
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (let a = Math.ceil(zA.re / lblStep) * lblStep; a <= zB.re; a += lblStep){
        if (Math.abs(a) < step / 2) continue;
        const x = this.toPx(cx(a, 0))[0];
        ctx.beginPath(); ctx.moveTo(x, oy - 3); ctx.lineTo(x, oy + 3); ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.stroke();
        tickText(ctx, fmtNum(a, 3), x, oy + 4, 'center', 'top', hidden, halo, ink);
      }
    }
    if (ox >= 0 && ox <= this.cw){
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      for (let b = Math.ceil(zA.im / lblStep) * lblStep; b <= zB.im; b += lblStep){
        if (Math.abs(b) < step / 2) continue;
        const y = this.toPx(cx(0, b))[1];
        ctx.beginPath(); ctx.moveTo(ox - 3, y); ctx.lineTo(ox + 3, y); ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.stroke();
        tickText(ctx, fmtC(cx(0, b), 3), ox + 5, y, 'left', 'middle', hidden, halo, ink);
      }
    }
    ctx.restore();
  }

  /* ---- pointer: drag to pan (or drag the marker), tap to pick, pinch / ctrl-wheel / double-click to zoom ---- */
  attachPointer(){
    const ov = this.ov, pts = new Map();
    let g = null;
    const pos = e => { const r = ov.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const nearMarker = p => {
      const mk = this.o.marker;
      if (!mk || !mk.draggable) return false;
      const m = mk.get();
      if (!m) return false;
      const q = this.toPx(m);
      return Math.hypot(p[0] - q[0], p[1] - q[1]) < 22;
    };
    ov.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { ov.setPointerCapture(e.pointerId); } catch (_) {}
      const p = pos(e);
      pts.set(e.pointerId, p);
      if (pts.size === 1){
        if (nearMarker(p)){ g = { type:'marker' }; this.o.marker.drag(this.toZ(p[0], p[1]), false); }
        else g = { type:'pan', last:p, moved:0 };
      } else if (pts.size === 2){
        const a = Array.from(pts.values());
        g = { type:'pinch', d: Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]),
              mid: [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2] };
      }
      e.preventDefault();
    });
    ov.addEventListener('pointermove', e => {
      const p = pos(e);
      if (!pts.has(e.pointerId)){
        ov.style.cursor = nearMarker(p) ? 'grab' : (this.o.onTap ? 'crosshair' : 'move');
        return;
      }
      pts.set(e.pointerId, p);
      if (!g) return;
      if (g.type === 'marker'){ this.o.marker.drag(this.toZ(p[0], p[1]), false); }
      else if (g.type === 'pan'){
        const dx = p[0] - g.last[0], dy = p[1] - g.last[1];
        g.moved += Math.abs(dx) + Math.abs(dy);
        g.last = p;
        if (g.moved > 5){
          const u = this.upp();
          this.view.cx -= dx * u; this.view.cy += dy * u;
          ov.style.cursor = 'move';
          this.changed();
        }
      } else if (g.type === 'pinch' && pts.size >= 2){
        const a = Array.from(pts.values());
        const d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]);
        const mid = [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2];
        const u = this.upp();
        this.view.cx -= (mid[0] - g.mid[0]) * u; this.view.cy += (mid[1] - g.mid[1]) * u;
        if (d > 10 && g.d > 10){
          const at = this.toZ(mid[0], mid[1]);
          const f = g.d / d;
          const nspan = Math.min(20, Math.max(1e-11, this.view.span * f));
          const ff = nspan / this.view.span;
          this.view.cx = at.re + (this.view.cx - at.re) * ff;
          this.view.cy = at.im + (this.view.cy - at.im) * ff;
          this.view.span = nspan;
        }
        g.d = d; g.mid = mid;
        this.changed();
      }
    });
    const end = e => {
      if (!pts.has(e.pointerId)) return;
      const p = pts.get(e.pointerId);
      pts.delete(e.pointerId);
      if (g && g.type === 'marker' && pts.size === 0) this.o.marker.drag(this.toZ(p[0], p[1]), true);
      if (g && g.type === 'pan' && g.moved <= 5 && pts.size === 0 && e.type === 'pointerup' && this.o.onTap) this.o.onTap(this.toZ(p[0], p[1]));
      if (pts.size === 0) g = null;
      else if (g && g.type === 'pinch'){ g = { type:'pan', last: Array.from(pts.values())[0], moved: 99 }; }
    };
    ov.addEventListener('pointerup', end);
    ov.addEventListener('pointercancel', end);
    ov.addEventListener('dblclick', e => { const p = pos(e); this.zoomBy(e.shiftKey ? 2 : 0.5, this.toZ(p[0], p[1])); });
    ov.addEventListener('wheel', e => {
      if (!(e.ctrlKey || e.metaKey)) return;              /* plain scrolling scrolls the page */
      e.preventDefault();
      const p = pos(e);
      this.zoomBy(Math.exp(Math.max(-1, Math.min(1, e.deltaY * 0.01))), this.toZ(p[0], p[1]));
    }, { passive:false });
  }
}
/* A tick label: plain on a blank plane, on a small translucent chip over a picture. */
function tickText(ctx, t, x, y, align, base, plain, halo, ink){
  ctx.save();
  ctx.textAlign = align; ctx.textBaseline = base;
  if (!plain){
    const w = ctx.measureText(t).width + 6, hh = 14;
    const lx = align === 'center' ? x - w / 2 : x - 3;
    const ly = base === 'top' ? y - 1 : y - hh / 2;
    ctx.globalAlpha = 0.72; ctx.fillStyle = halo;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(lx, ly, w, hh, 3); else ctx.rect(lx, ly, w, hh);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = ink;
  ctx.fillText(t, x, y);
  ctx.restore();
}
function niceStep(raw){
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

/* overlay drawing helpers */
function cssVar(el, name, d){ const v = getComputedStyle(el).getPropertyValue(name).trim(); return v || d; }
const clampPx = v => Math.max(-1e5, Math.min(1e5, v));
function drawLabel(ctx, el, text, x, y, color){
  ctx.save();
  ctx.font = '600 12px ' + (cssVar(el, '--sans', 'sans-serif'));
  ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
  ctx.strokeStyle = cssVar(el, '--halo', '#fff'); ctx.fillStyle = color;
  ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
  ctx.strokeText(text, x, y); ctx.fillText(text, x, y);
  ctx.restore();
}
function drawOrbit(ctx, fv, orb, shown, opts){
  opts = opts || {};
  const el = fv.root;
  const accent = opts.color || cssVar(el, '--cz', '#1f63c6');
  const warn = cssVar(el, '--warn', '#b4530d');
  const n = Math.min(orb.pts.length - 1, shown);
  const P = orb.pts.slice(0, n + 1).map(z => fv.toPx(z).map(clampPx));
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.5; ctx.strokeStyle = cssVar(el, '--halo', '#fff'); ctx.globalAlpha = 0.55;
  ctx.beginPath(); P.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke();
  ctx.globalAlpha = 0.9; ctx.lineWidth = 1.6; ctx.strokeStyle = accent;
  ctx.beginPath(); P.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke();
  ctx.globalAlpha = 1;
  P.forEach((q, i) => {
    const escaped = orb.esc >= 0 && i >= orb.esc;
    const r = i === 0 ? 0 : (i < 40 ? 3.6 : 2.4);
    if (!r) return;
    ctx.beginPath(); ctx.arc(q[0], q[1], r + 1.4, 0, 2 * Math.PI); ctx.fillStyle = cssVar(el, '--halo', '#fff'); ctx.fill();
    ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, 2 * Math.PI); ctx.fillStyle = escaped ? warn : accent; ctx.fill();
  });
  const nlab = opts.labels == null ? 7 : opts.labels;
  const name = opts.name || 'z';
  P.forEach((q, i) => {
    if ((i === 0 && opts.skipFirst) || i < (opts.labelFrom || 0)) return;
    if (i >= nlab || q[0] < -20 || q[1] < -20 || q[0] > fv.cw + 20 || q[1] > fv.ch + 20) return;
    const escaped = orb.esc >= 0 && i >= orb.esc;
    drawLabel(ctx, el, name + sub(i), q[0] + 6, q[1] - 4, escaped ? warn : accent);
  });
  ctx.restore();
}
function drawMarker(ctx, fv, z, label, color){
  const el = fv.root;
  const q = fv.toPx(z).map(clampPx);
  const col = color || cssVar(el, '--cz', '#1f63c6');
  ctx.save();
  ctx.beginPath(); ctx.arc(q[0], q[1], 8, 0, 2 * Math.PI);
  ctx.lineWidth = 5; ctx.strokeStyle = cssVar(el, '--halo', '#fff'); ctx.stroke();
  ctx.lineWidth = 2.5; ctx.strokeStyle = col; ctx.stroke();
  ctx.beginPath(); ctx.arc(q[0], q[1], 2.5, 0, 2 * Math.PI); ctx.fillStyle = col; ctx.fill();
  ctx.restore();
  if (label) drawLabel(ctx, el, label, q[0] + 10, q[1] - 7, col);
}

/* ===================================================================
   8. Widget: the complex plane
   =================================================================== */
const PRESET_POINTS = {
  figure: [['1+2i'], ['-3+i'], ['3'], ['2-2i'], ['-2-3i']],
  exercise: [['3+2i'], ['2-3i'], ['0.5+0.25i'], ['-pi-i', MINUS + '\u03c0 ' + MINUS + ' i']]
};
const FIG_COLORS = ['--p1', '--p2', '--p3', '--p4', '--p5', '--p6', '--p7', '--p8'];
const PROBLEMS = {
  activity: [['3+4i', '+', '1+2i'], ['5+7i', '-', '2+3i'], ['2+3i', '*', '2-3i'], ['-1+6i', '+', '3-2i'], ['2+3i', '*', '4+i']],
  exercise: [['2+3i', '+', '3-7i'], ['-2+5i', '+', '4+6i'], ['1-2i', '*', '2+3i'], ['-i', '*', '4-2i'], ['3-2i', '*', '3-2i']]
};
const MODE_LABEL = { plot:'Plot', add:'+ \u2212', mul:'\u00d7', size:'Size', powers:'Powers' };
const MODE_TITLE = { plot:'Plot points', add:'Add and subtract', mul:'Multiply', size:'Distance from 0', powers:'Powers' };

function buildPlane(lab, cfg){
  const all = ['plot', 'add', 'mul', 'size', 'powers'];
  const modes = cfg.modes.split(',').map(s => s.trim()).filter(m => all.indexOf(m) >= 0);
  if (!modes.length) modes.push('plot');
  const S = {
    mode: modes.indexOf(cfg.mode) >= 0 ? cfg.mode : modes[0],
    pts: [], sel: -1,
    z: parseC(cfg.z) || cx(2, 3), w: parseC(cfg.w) || cx(4, 1), op: '+',
    zs: parseC(cfg.zsize) || cx(1, 2),
    zp: parseC(cfg.zp) || cx(0.6, 0.8), n: clampInt(cfg.n, 1, 12, 5),
    angles: false, fit: true, circle: true, reveal: false,
    snap: { plot: 0.25, add: 1, mul: 1, size: 0.5, powers: 0.1 },
    practice: null,
    view: { cx: 0, cy: 0, upp: 0.025 }, W: 0, H: 0, dragging: null
  };
  let colorCount = 0;
  const nextColor = () => FIG_COLORS[(colorCount++) % FIG_COLORS.length];
  const loadPoints = key => {
    S.pts = []; colorCount = 0; S.sel = -1;
    (PRESET_POINTS[key] || []).forEach(p => { const z = parseC(p[0]); if (z) S.pts.push({ z: z, label: p[1] || null, color: nextColor() }); });
  };
  loadPoints(cfg.points);

  header(lab, cfg, 'Complex Plane Lab');
  const body = h('div', { class:'two' });
  lab.append(body);

  /* ---- stage ---- */
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'plane');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'The complex plane');
  const gGrid = document.createElementNS(NS, 'g');
  const gDraw = document.createElementNS(NS, 'g');
  const gHand = document.createElementNS(NS, 'g');
  svg.append(gGrid, gDraw, gHand);
  const snapSel = h('select', { 'aria-label':'Snap to' });
  [['1', 'whole numbers'], ['0.5', 'halves'], ['0.25', 'quarters'], ['0.1', 'tenths'], ['0.01', 'hundredths']].forEach(o => snapSel.append(h('option', { value:o[0] }, o[1])));
  snapSel.addEventListener('change', () => { S.snap[S.mode] = parseFloat(snapSel.value); });
  const fitChk = check('Keep all in view', S.fit, v => { S.fit = v; if (v) fitView(); render(); });
  const stage = h('div', { class:'card plane-card' }, [
    svg,
    h('div', { class:'tb' }, [
      btn('+', () => { S.view.upp *= 0.7; S.fit = false; fitChk.input.checked = false; render(); }, 'small'),
      btn(MINUS, () => { S.view.upp /= 0.7; S.fit = false; fitChk.input.checked = false; render(); }, 'small'),
      btn('Fit', () => { fitView(); render(); }, 'small'),
      fitChk,
      h('span', { class:'sp' }),
      h('label', { class:'lbl' }, 'Snap to'), snapSel
    ])
  ]);
  const side = h('div', { class:'side' });
  body.append(h('div', null, stage), side);

  /* ---- coordinates ---- */
  const toPx = z => [S.W / 2 + (z.re - S.view.cx) / S.view.upp, S.H / 2 - (z.im - S.view.cy) / S.view.upp];
  const toZ = (x, y) => cx(S.view.cx + (x - S.W / 2) * S.view.upp, S.view.cy - (y - S.H / 2) * S.view.upp);
  const snapV = (v, s) => roundTo(Math.round(v / s) * s, 6);

  function relevant(){
    const L = [cx(0, 0)];
    if (S.mode === 'plot') S.pts.forEach(p => L.push(p.z));
    if (S.mode === 'add'){ L.push(S.z, S.w, S.op === '+' ? cadd(S.z, S.w) : csub(S.z, S.w)); }
    if (S.mode === 'mul'){ L.push(S.z, S.w, cmul(S.z, S.w)); }
    if (S.mode === 'size'){ const r = cabs(S.zs); L.push(S.zs, cx(r, r), cx(-r, -r)); }
    if (S.mode === 'powers'){ let p = cx(1, 0); for (let k = 1; k <= S.n; k++){ p = cmul(p, S.zp); L.push(p); } L.push(cx(1, 1), cx(-1, -1)); }
    if (S.practice && S.practice.target) L.push(S.practice.target);
    return L.filter(z => isFinite(z.re) && isFinite(z.im));
  }
  function fitView(){
    if (!S.W) return;
    const L = relevant();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    L.forEach(z => { x0 = Math.min(x0, z.re); x1 = Math.max(x1, z.re); y0 = Math.min(y0, z.im); y1 = Math.max(y1, z.im); });
    const minHalf = S.mode === 'powers' ? 1.4 : 3.2;
    const cxm = (x0 + x1) / 2, cym = (y0 + y1) / 2;
    const hx = Math.max(minHalf, (x1 - x0) / 2 * 1.18 + 0.4), hy = Math.max(minHalf, (y1 - y0) / 2 * 1.18 + 0.4);
    S.view.cx = cxm; S.view.cy = cym;
    S.view.upp = Math.max(2 * hx / S.W, 2 * hy / S.H);
  }

  /* ---- drawing ---- */
  const T = (x, y, text, style, anchor) =>
    '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="' + (anchor || 'start') +
    '" paint-order="stroke" stroke="var(--halo)" stroke-width="4" stroke-linejoin="round" style="' + style + '">' + esc(text) + '</text>';
  function arrow(a, b, color, width, dash){
    const p = toPx(a).map(clampPx), q = toPx(b).map(clampPx);
    const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
    let s = '';
    if (L < 1) return s;
    const ux = dx / L, uy = dy / L, hl = Math.min(11, L * 0.45), hw = hl * 0.5;
    const ex = q[0] - ux * hl * 0.8, ey = q[1] - uy * hl * 0.8;
    s += '<line x1="' + p[0].toFixed(1) + '" y1="' + p[1].toFixed(1) + '" x2="' + ex.toFixed(1) + '" y2="' + ey.toFixed(1) +
         '" style="stroke:' + color + ';stroke-width:' + width + (dash ? ';stroke-dasharray:' + dash : '') + '" stroke-linecap="round"/>';
    if (!dash){
      const bx = q[0] - ux * hl, by = q[1] - uy * hl;
      s += '<polygon points="' + q[0].toFixed(1) + ',' + q[1].toFixed(1) + ' ' + (bx - uy * hw).toFixed(1) + ',' + (by + ux * hw).toFixed(1) + ' ' +
           (bx + uy * hw).toFixed(1) + ',' + (by - ux * hw).toFixed(1) + '" style="fill:' + color + '"/>';
    }
    return s;
  }
  const seg = (a, b, color, width, dash) => {
    const p = toPx(a).map(clampPx), q = toPx(b).map(clampPx);
    return '<line x1="' + p[0].toFixed(1) + '" y1="' + p[1].toFixed(1) + '" x2="' + q[0].toFixed(1) + '" y2="' + q[1].toFixed(1) +
           '" style="stroke:' + color + ';stroke-width:' + width + (dash ? ';stroke-dasharray:' + dash : '') + '"/>';
  };
  const dot = (z, color, r) => { const p = toPx(z).map(clampPx); return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (r || 5) + '" style="fill:' + color + ';stroke:var(--halo);stroke-width:1.5"/>'; };
  function label(z, text, color, dx, dy){
    const p = toPx(z);
    if (p[0] < -40 || p[0] > S.W + 40 || p[1] < -20 || p[1] > S.H + 20) return '';
    let x = p[0] + (dx == null ? 9 : dx), y = p[1] + (dy == null ? -8 : dy), anchor = 'start';
    if (x > S.W - 70){ x = p[0] - 9; anchor = 'end'; }
    if (y < 14) y = p[1] + 18;
    return T(x, y, text, 'fill:' + color + ';font-size:13px;font-weight:600', anchor);
  }

  function gridSVG(){
    const W = S.W, H = S.H, u = S.view.upp;
    const step = niceStep(u * 46);
    const zA = toZ(0, H), zB = toZ(W, 0);
    let s = '<rect x="0" y="0" width="' + W + '" height="' + H + '" style="fill:var(--card)"/>';
    let lines = '';
    for (let a = Math.ceil(zA.re / step) * step; a <= zB.re + 1e-9; a += step){ const x = toPx(cx(a, 0))[0]; lines += 'M' + x.toFixed(1) + ' 0V' + H; }
    for (let b = Math.ceil(zA.im / step) * step; b <= zB.im + 1e-9; b += step){ const y = toPx(cx(0, b))[1]; lines += 'M0 ' + y.toFixed(1) + 'H' + W; }
    s += '<path d="' + lines + '" style="stroke:var(--grid);stroke-width:1;fill:none"/>';
    const o = toPx(cx(0, 0));
    s += '<path d="M0 ' + o[1].toFixed(1) + 'H' + W + 'M' + o[0].toFixed(1) + ' 0V' + H + '" style="stroke:var(--axis);stroke-width:1.3;fill:none"/>';
    s += T(W - 6, Math.min(H - 6, Math.max(14, o[1] - 6)), 'Re', 'fill:var(--axis);font-size:12px;font-style:italic', 'end');
    s += T(Math.min(W - 22, Math.max(4, o[0] + 6)), 14, 'Im', 'fill:var(--axis);font-size:12px;font-style:italic', 'start');
    const ls = (step / u < 30) ? 2 * step : step;
    const lyRe = Math.min(H - 4, Math.max(12, o[1] + 14));
    for (let a = Math.ceil(zA.re / ls) * ls; a <= zB.re + 1e-9; a += ls){
      if (Math.abs(a) < step / 2) continue;
      const x = toPx(cx(a, 0))[0];
      if (x > W - 24) continue;
      s += T(x, lyRe, fmtNum(a, 2), 'fill:var(--ink-soft);font-size:11px', 'middle');
    }
    const lxIm = Math.min(W - 4, Math.max(4, o[0] - 5));
    for (let b = Math.ceil(zA.im / ls) * ls; b <= zB.im + 1e-9; b += ls){
      if (Math.abs(b) < step / 2) continue;
      const y = toPx(cx(0, b))[1];
      if (y < 20) continue;
      s += T(lxIm, y + 4, fmtC(cx(0, b), 2), 'fill:var(--ink-soft);font-size:11px', o[0] - 5 < 30 ? 'start' : 'end');
    }
    s += T(o[0] - 5, o[1] + 14, '0', 'fill:var(--ink-soft);font-size:11px', 'end');
    return s;
  }

  function angleArc(z, r, color){
    const a = carg(z);
    if (cabs(z) < 1e-9) return '';
    const o = toPx(cx(0, 0));
    const steps = 24;
    let d = 'M' + (o[0] + r).toFixed(1) + ' ' + o[1].toFixed(1);
    for (let i = 1; i <= steps; i++){ const t = a * i / steps; d += 'L' + (o[0] + r * Math.cos(t)).toFixed(1) + ' ' + (o[1] - r * Math.sin(t)).toFixed(1); }
    return '<path d="' + d + '" style="fill:none;stroke:' + color + ';stroke-width:2.2"/>';
  }

  function modeSVG(){
    let s = '';
    const O = cx(0, 0);
    if (S.mode === 'plot'){
      if (S.sel >= 0 && S.pts[S.sel]){
        const p = S.pts[S.sel], col = 'var(' + p.color + ')';
        s += seg(p.z, cx(p.z.re, 0), col, 1.3, '4 4') + seg(p.z, cx(0, p.z.im), col, 1.3, '4 4');
        const q = toPx(cx(p.z.re, 0)), r = toPx(cx(0, p.z.im));
        if (p.z.re !== 0) s += T(q[0], q[1] + (p.z.im > 0 ? 28 : -18), 'a = ' + fmtNum(p.z.re), 'fill:' + col + ';font-size:12px;font-weight:600', 'middle');
        if (p.z.im !== 0) s += T(r[0] + (p.z.re > 0 ? -8 : 8), r[1] + 4, 'b = ' + fmtNum(p.z.im), 'fill:' + col + ';font-size:12px;font-weight:600', p.z.re > 0 ? 'end' : 'start');
      }
      S.pts.forEach(p => { s += label(p.z, p.label || fmtC(p.z), 'var(' + p.color + ')'); });
      if (S.practice){
        const P = S.practice;
        if (P.guess){
          const g = toPx(P.guess);
          s += '<path d="M' + (g[0] - 6) + ' ' + (g[1] - 6) + 'l12 12M' + (g[0] + 6) + ' ' + (g[1] - 6) + 'l-12 12" style="stroke:var(--ink);stroke-width:2.2"/>';
          s += seg(P.guess, P.target, 'var(--ink-soft)', 1.2, '3 3');
          { const q = toPx(P.target);
            s += '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="8" style="fill:none;stroke:var(--accent);stroke-width:2.5"/>'; }
          s += label(P.target, P.label, 'var(--accent)', 11, -10);
        }
      }
    }
    if (S.mode === 'add'){
      const z = S.z, w = S.w;
      const r = S.op === '+' ? cadd(z, w) : csub(z, w);
      if (S.op === '+'){
        s += seg(z, r, 'var(--cw)', 1.5, '5 4') + seg(w, r, 'var(--cz)', 1.5, '5 4');
      } else {
        s += arrow(w, z, 'var(--cr)', 1.6, '5 4') + seg(r, z, 'var(--ink-soft)', 1, '2 4');
      }
      s += arrow(O, z, 'var(--cz)', 2.4) + arrow(O, w, 'var(--cw)', 2.4) + arrow(O, r, 'var(--cr)', 3);
      s += label(z, 'z = ' + fmtC(z), 'var(--cz)') + label(w, 'w = ' + fmtC(w), 'var(--cw)');
      s += label(r, (S.op === '+' ? 'z + w = ' : 'z ' + MINUS + ' w = ') + fmtC(r), 'var(--cr)');
    }
    if (S.mode === 'mul'){
      const z = S.z, w = S.w, r = cmul(z, w);
      if (S.angles){
        const rr = Math.min(S.W, S.H) * 0.07;
        s += angleArc(z, rr, 'var(--cz)') + angleArc(w, rr * 1.6, 'var(--cw)') + angleArc(r, rr * 2.3, 'var(--cr)');
      }
      s += arrow(O, z, 'var(--cz)', 2.4) + arrow(O, w, 'var(--cw)', 2.4) + arrow(O, r, 'var(--cr)', 3);
      s += label(z, 'z = ' + fmtC(z), 'var(--cz)') + label(w, 'w = ' + fmtC(w), 'var(--cw)') + label(r, 'zw = ' + fmtC(r), 'var(--cr)');
    }
    if (S.mode === 'size'){
      const z = S.zs, a = z.re, b = z.im, rad = cabs(z);
      if (S.circle && rad > 0){
        const o = toPx(O);
        s += '<circle cx="' + o[0].toFixed(1) + '" cy="' + o[1].toFixed(1) + '" r="' + (rad / S.view.upp).toFixed(1) + '" style="fill:none;stroke:var(--cr);stroke-width:1.3;stroke-dasharray:5 5;opacity:.7"/>';
      }
      if (a !== 0 && b !== 0){
        const c0 = toPx(cx(a, 0)), sg = 9;
        const sx = a > 0 ? -sg : sg, sy = b > 0 ? -sg : sg;
        s += '<path d="M' + (c0[0] + sx).toFixed(1) + ' ' + c0[1].toFixed(1) + 'v' + sy + 'h' + (-sx) + '" style="fill:none;stroke:var(--ink-soft);stroke-width:1.2"/>';
      }
      s += seg(O, cx(a, 0), 'var(--cw)', 3) + seg(cx(a, 0), z, 'var(--p1)', 3);
      const mA = toPx(cx(a / 2, 0)), mB = toPx(cx(a, b / 2));
      if (a !== 0) s += T(mA[0], mA[1] + (b > 0 ? 18 : -9), '|a| = ' + fmtNum(Math.abs(a)), 'fill:var(--cw);font-size:12.5px;font-weight:700', 'middle');
      if (b !== 0) s += T(mB[0] + (a >= 0 ? 7 : -7), mB[1] + 4, '|b| = ' + fmtNum(Math.abs(b)), 'fill:var(--p1);font-size:12.5px;font-weight:700', a >= 0 ? 'start' : 'end');
      s += arrow(O, z, 'var(--cr)', 2.6);
      const mH = toPx(cx(a / 2, b / 2));
      const ul = Math.hypot(a, b) || 1, ux = -a / ul, uy = b / ul;      /* away from the right angle at (a, 0) */
      s += T(mH[0] + 16 * ux, mH[1] - 16 * uy + 4, S.reveal ? fmtNum(rad) : '?', 'fill:var(--cr);font-size:13.5px;font-weight:700', 'middle');
      s += label(z, fmtC(z), 'var(--cr)');
    }
    if (S.mode === 'powers'){
      const o = toPx(O), r1 = 1 / S.view.upp;
      s += '<circle cx="' + o[0].toFixed(1) + '" cy="' + o[1].toFixed(1) + '" r="' + r1.toFixed(1) + '" style="fill:none;stroke:var(--ink-soft);stroke-width:1.2;stroke-dasharray:4 4;opacity:.8"/>';
      const P = [cx(1, 0)];
      for (let k = 1; k <= S.n; k++) P.push(cmul(P[k - 1], S.zp));
      let d = '';
      P.forEach((z, k) => { const q = toPx(z).map(clampPx); d += (k ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); });
      s += '<path d="' + d + '" style="fill:none;stroke:var(--cr);stroke-width:1.4;opacity:.55"/>';
      s += dot(P[0], 'var(--ink-soft)', 3.5);
      for (let k = 2; k <= S.n; k++) s += dot(P[k], 'var(--cr)', 4.5) + label(P[k], 'z' + sup(k), 'var(--cr)');
      s += label(P[1], 'z = ' + fmtC(S.zp), 'var(--cz)');
    }
    return s;
  }

  /* ---- draggable handles (kept as live elements so a drag survives re-rendering) ---- */
  const handles = new Map();
  function handleList(){
    if (S.mode === 'plot') return S.pts.map((p, i) => ({ key:'p' + i, z:p.z, color:'var(' + p.color + ')', name: p.label || fmtC(p.z) }));
    if (S.mode === 'add' || S.mode === 'mul') return [{ key:'z', z:S.z, color:'var(--cz)', name:'z' }, { key:'w', z:S.w, color:'var(--cw)', name:'w' }];
    if (S.mode === 'size') return [{ key:'zs', z:S.zs, color:'var(--cr)', name:'z' }];
    if (S.mode === 'powers') return [{ key:'zp', z:S.zp, color:'var(--cz)', name:'z' }];
    return [];
  }
  function setHandle(key, z){
    if (key[0] === 'p'){ const p = S.pts[+key.slice(1)]; if (p){ p.z = z; p.label = null; S.sel = +key.slice(1); } }
    else if (key === 'z') S.z = z; else if (key === 'w') S.w = z;
    else if (key === 'zs'){ S.zs = z; }
    else if (key === 'zp') S.zp = z;
  }
  function updateHandles(){
    const list = handleList(), keep = new Set();
    list.forEach(hd => {
      keep.add(hd.key);
      let g = handles.get(hd.key);
      if (!g){
        g = document.createElementNS(NS, 'g');
        const vis = document.createElementNS(NS, 'circle'); vis.setAttribute('r', '6.5');
        const hit = document.createElementNS(NS, 'circle'); hit.setAttribute('r', '18'); hit.setAttribute('class', 'hit'); hit.setAttribute('fill', 'transparent');
        hit.setAttribute('tabindex', '0');
        g.append(vis, hit);
        g.vis = vis; g.hit = hit;
        attachDrag(g, hd.key);
        gHand.append(g);
        handles.set(hd.key, g);
      }
      const p = toPx(hd.z).map(clampPx);
      g.setAttribute('transform', 'translate(' + p[0].toFixed(1) + ',' + p[1].toFixed(1) + ')');
      g.vis.setAttribute('style', 'fill:' + hd.color + ';stroke:var(--halo);stroke-width:2.5');
      g.hit.setAttribute('aria-label', 'Drag ' + hd.name + '. Arrow keys move it.');
    });
    handles.forEach((g, k) => { if (!keep.has(k)){ g.remove(); handles.delete(k); } });
  }
  function svgPoint(e){
    const r = svg.getBoundingClientRect();
    return [(e.clientX - r.left) * S.W / r.width, (e.clientY - r.top) * S.H / r.height];
  }
  function attachDrag(g, key){
    g.hit.addEventListener('pointerdown', e => {
      e.preventDefault();
      try { g.hit.setPointerCapture(e.pointerId); } catch (_) {}
      S.dragging = key;
      if (key[0] === 'p') S.sel = +key.slice(1);
      render();
    });
    g.hit.addEventListener('pointermove', e => {
      if (S.dragging !== key) return;
      const p = svgPoint(e), z = toZ(p[0], p[1]), s = S.snap[S.mode];
      setHandle(key, cx(snapV(z.re, s), snapV(z.im, s)));
      render();
    });
    const up = () => { if (S.dragging === key){ S.dragging = null; if (S.fit) fitView(); render(); } };
    g.hit.addEventListener('pointerup', up);
    g.hit.addEventListener('pointercancel', up);
    g.hit.addEventListener('keydown', e => {
      const s = S.snap[S.mode];
      const d = { ArrowLeft:[-s, 0], ArrowRight:[s, 0], ArrowUp:[0, s], ArrowDown:[0, -s] }[e.key];
      if (!d) return;
      e.preventDefault();
      const cur = handleList().filter(hd => hd.key === key)[0];
      if (!cur) return;
      setHandle(key, cx(snapV(cur.z.re + d[0], s), snapV(cur.z.im + d[1], s)));
      if (S.fit) fitView();
      render();
    });
  }

  /* practice: click where a number belongs. Clicks on (or drags of) a point are not guesses. */
  svg.addEventListener('click', e => {
    if (!S.practice || S.practice.guess || !S.practice.target) return;
    if (e.target && e.target.closest && e.target.closest('.hit')) return;
    const p = svgPoint(e);
    S.practice.guess = toZ(p[0], p[1]);
    S.practice.tries++;
    const d = cabs(csub(S.practice.guess, S.practice.target));
    if (d <= Math.max(0.3, S.view.upp * 12)) S.practice.right++;
    render();
  });

  /* ---- side panel ---- */
  const tabs = h('div', { class:'tabs', role:'tablist' });
  const panelBox = h('div', { class:'card' });
  if (modes.length > 1){
    modes.forEach(m => {
      const b = btn(MODE_LABEL[m], () => setMode(m));
      b.title = MODE_TITLE[m];
      b.setAttribute('data-mode', m);
      tabs.append(b);
    });
    side.append(tabs);
  }
  side.append(panelBox);
  let R = {};                                /* readout elements of the current panel */

  function setMode(m){
    S.mode = m; S.practice = null; S.sel = -1;
    Array.from(tabs.children).forEach(b => b.setAttribute('aria-pressed', b.getAttribute('data-mode') === m ? 'true' : 'false'));
    snapSel.value = String(S.snap[m]);
    buildPanel();
    fitView();
    render();
  }
  function loadProblem(pr){
    const z = parseC(pr[0]), w = parseC(pr[2]);
    S.z = z; S.w = w;
    if (pr[1] === '*'){ if (modes.indexOf('mul') >= 0 && S.mode !== 'mul'){ S.mode = 'mul'; setMode('mul'); } }
    else { S.op = pr[1]; if (modes.indexOf('add') >= 0 && S.mode !== 'add') setMode('add'); else buildPanel(); }
    fitView(); render();
  }
  function problemButtons(kind){
    const list = (PROBLEMS[cfg.problems] || []).filter(pr => kind === 'add' ? pr[1] !== '*' : pr[1] === '*');
    if (!list.length) return null;
    const wrap = h('div', { class:'chips' });
    list.forEach(pr => {
      const z = fmtC(parseC(pr[0])), w = fmtC(parseC(pr[2]));
      const txt = (pr[0] === pr[2] && pr[1] === '*') ? '(' + z + ')\u00b2' : '(' + z + ') ' + (pr[1] === '*' ? '\u00b7' : pr[1] === '-' ? MINUS : '+') + ' (' + w + ')';
      wrap.append(btn(txt, () => loadProblem(pr), 'small chip'));
    });
    return h('div', null, [h('p', { class:'lbl', style:'margin:10px 0 5px' }, cfg.problems === 'exercise' ? 'Problems from Exercise 2:' : 'Problems from Activity 8.2.1:'), wrap]);
  }
  function zwInputs(){
    R.zin = cxInput(fmtC(S.z), z => { S.z = z; fitView(); render(); });
    R.win = cxInput(fmtC(S.w), w => { S.w = w; fitView(); render(); });
    return h('div', { class:'row' }, [
      h('label', { class:'lbl', style:'color:var(--cz);font-weight:600' }, 'z ='), R.zin,
      h('label', { class:'lbl', style:'color:var(--cw);font-weight:600' }, 'w ='), R.win]);
  }

  function buildPanel(){
    panelBox.textContent = '';
    R = {};
    const m = S.mode;
    panelBox.append(h('h2', { text: MODE_TITLE[m] }));
    if (m === 'plot'){
      panelBox.append(h('p', { class:'small muted' }, 'The number a + bi is plotted at the point (a, b): a steps along the real axis, b steps up the imaginary axis.'));
      R.list = h('ul', { class:'pts' });
      panelBox.append(R.list);
      const inp = cxInput('', z => { S.pts.push({ z: z, label: null, color: nextColor() }); S.sel = S.pts.length - 1; inp.value = ''; fitView(); render(); }, 'e.g. 3 + 2i, ' + MINUS + 'pi ' + MINUS + ' i');
      panelBox.append(h('div', { class:'row' }, [inp, btn('Plot it', () => inp.dispatchEvent(new Event('change')), 'small primary')]));
      panelBox.append(h('div', { class:'row' }, [
        btn('Figure 8.2.2', () => { loadPoints('figure'); fitView(); render(); }, 'small'),
        btn('Exercise 1', () => { loadPoints('exercise'); fitView(); render(); }, 'small'),
        btn('Clear', () => { loadPoints('none'); render(); }, 'small')]));
      R.prac = h('div');
      panelBox.append(h('details', null, [h('summary', null, 'Practice: where does it go?'), R.prac]));
      const pracStart = () => {
        S.practice = S.practice || { right: 0, tries: 0, queue: [] };
        nextTarget();
      };
      R.prac.parentNode.addEventListener('toggle', ev => {
        if (ev.target.open) pracStart(); else { S.practice = null; render(); }
      });
    }
    if (m === 'add'){
      R.seg = h('div', { class:'seg' }, [
        btn('z + w', () => { S.op = '+'; render(); }, 'small'),
        btn('z ' + MINUS + ' w', () => { S.op = '-'; render(); }, 'small')]);
      panelBox.append(R.seg, h('div', { style:'height:8px' }), zwInputs());
      R.calc = h('div', { class:'calc', style:'margin-top:8px' });
      panelBox.append(R.calc);
      const pb = problemButtons('add'); if (pb) panelBox.append(pb);
      panelBox.append(h('p', { class:'hint' }, 'The dashed sides make a parallelogram. Drag z and w to see why.'));
    }
    if (m === 'mul'){
      panelBox.append(zwInputs());
      R.calc = h('div', { class:'calc', style:'margin-top:8px' });
      R.sizes = h('table', { class:'tbl', style:'margin-top:8px' });
      panelBox.append(R.calc, R.sizes);
      panelBox.append(check('Show angles from the positive real axis', S.angles, v => { S.angles = v; render(); }));
      const pb = problemButtons('mul'); if (pb) panelBox.append(pb);
    }
    if (m === 'size'){
      R.zin = cxInput(fmtC(S.zs), z => { S.zs = z; fitView(); render(); });
      panelBox.append(h('div', { class:'row' }, [h('label', { class:'lbl', style:'color:var(--cr);font-weight:600' }, 'z ='), R.zin]));
      R.parts = h('p', { class:'small', style:'margin-top:8px' });
      R.meas = h('p', { class:'small' });
      R.formula = h('div', { class:'calc', style:'display:none' });
      R.revealBtn = btn('Show a formula', () => { S.reveal = !S.reveal; render(); }, 'small');
      panelBox.append(R.parts, R.meas, R.revealBtn, R.formula);
      panelBox.append(check('Show every number this far from 0', S.circle, v => { S.circle = v; render(); }));
      const chips = h('div', { class:'chips' });
      PRESET_POINTS.figure.forEach(p => { const z = parseC(p[0]); chips.append(btn(fmtC(z), () => { S.zs = z; fitView(); render(); }, 'small chip')); });
      panelBox.append(h('p', { class:'lbl', style:'margin:10px 0 5px' }, 'Points from Figure 8.2.2:'), chips);
    }
    if (m === 'powers'){
      R.zin = cxInput(fmtC(S.zp), z => { S.zp = z; fitView(); render(); });
      panelBox.append(h('div', { class:'row' }, [h('label', { class:'lbl', style:'color:var(--cz);font-weight:600' }, 'z ='), R.zin]));
      const chips = h('div', { class:'chips', style:'margin-top:8px' });
      ['2+3i', '0.5+0.8i', '0.6+0.8i'].forEach(t => { const z = parseC(t); chips.append(btn(fmtC(z), () => { S.zp = z; fitView(); render(); }, 'small chip')); });
      panelBox.append(chips);
      const rng = h('input', { type:'range', min:'1', max:'12', step:'1', 'aria-label':'Highest power' });
      rng.value = S.n;
      R.nlab = h('span', { class:'mono' });
      rng.addEventListener('input', () => { S.n = +rng.value; if (S.fit) fitView(); render(); });
      panelBox.append(h('div', { class:'slider', style:'margin-top:8px' }, [h('span', null, ['Powers up to z', R.nlab]), rng]));
      R.tbl = h('table', { class:'tbl' });
      panelBox.append(h('div', { class:'tblwrap' }, R.tbl));
      panelBox.append(h('p', { class:'hint' }, 'The path starts at z\u2070 = 1 (the gray dot). The dashed circle holds the numbers at distance 1 from 0.'));
    }
  }

  function nextTarget(){
    const P = S.practice;
    if (!P) return;
    if (!P.queue.length){
      const L = [];
      PRESET_POINTS.exercise.forEach(p => L.push([parseC(p[0]), p[1] || null]));
      for (let i = 0; i < 6; i++){
        const a = Math.round((Math.random() * 8 - 4) * 2) / 2, b = Math.round((Math.random() * 8 - 4) * 2) / 2;
        L.push([cx(a, b), null]);
      }
      P.queue = L;
    }
    const plotted = z => S.pts.some(q => Math.abs(q.z.re - z.re) < 1e-9 && Math.abs(q.z.im - z.im) < 1e-9);
    const same = z => P.target && Math.abs(P.target.re - z.re) < 1e-9 && Math.abs(P.target.im - z.im) < 1e-9;
    let t = null;
    while (P.queue.length && !t){ const c = P.queue.shift(); if (!plotted(c[0]) && !same(c[0])) t = c; }
    for (let tries = 0; !t && tries < 200; tries++){
      const z = cx(Math.round((Math.random() * 8 - 4) * 2) / 2, Math.round((Math.random() * 8 - 4) * 2) / 2);
      if (!plotted(z) && !same(z)) t = [z, null];
    }
    if (!t) t = [cx(0.5, -3.5), null];
    P.target = t[0]; P.label = t[1] || fmtC(t[0]); P.guess = null;
    render();
  }

  function updatePanel(){
    const m = S.mode;
    if (m === 'plot'){
      R.list.textContent = '';
      S.pts.forEach((p, i) => {
        const li = h('li', null, [
          h('span', { class:'dot', style:'background:var(' + p.color + ')' }),
          h('span', { class:'mono' }, (p.label || fmtC(p.z)) + '  \u2192  (' + fmtNum(p.z.re) + ', ' + fmtNum(p.z.im) + ')'),
          h('button', { type:'button', title:'Remove', 'aria-label':'Remove ' + (p.label || fmtC(p.z)), onclick: () => { S.pts.splice(i, 1); S.sel = -1; render(); } }, '\u00d7')
        ]);
        li.addEventListener('click', ev => { if (ev.target.tagName !== 'BUTTON'){ S.sel = i; render(); } });
        R.list.append(li);
      });
      if (!S.pts.length) R.list.append(h('li', { class:'muted' }, 'No points yet.'));
      if (R.prac){
        R.prac.textContent = '';
        const P = S.practice;
        if (P && P.target){
          R.prac.append(h('p', { class:'small', style:'margin-top:6px' }, ['Click where ', h('b', { class:'mono' }, P.label), ' belongs.']));
          if (P.guess){
            const d = cabs(csub(P.guess, P.target));
            const good = d <= Math.max(0.3, S.view.upp * 12);
            R.prac.append(h('p', { class:'feedback ' + (good ? 'good' : 'warn') },
              good ? 'Right on.' : 'Not quite: you clicked near ' + fmtC(cx(roundTo(P.guess.re, 1), roundTo(P.guess.im, 1)), 1) +
                '. The number a + bi is a units across and b units up.'));
            R.prac.append(btn('Next number', nextTarget, 'small primary'));
          }
          R.prac.append(h('p', { class:'hint' }, 'Score: ' + P.right + ' of ' + P.tries + '. Your plotted points stay put; practice only asks about numbers that aren\u2019t plotted. Close Practice to stop.'));
        }
      }
    }
    if (m === 'add'){
      Array.from(R.seg.children).forEach((b, i) => b.setAttribute('aria-pressed', (i === 0) === (S.op === '+') ? 'true' : 'false'));
      R.zin.setValue(fmtC(S.z)); R.win.setValue(fmtC(S.w));
      const a = S.z.re, b = S.z.im, c = S.w.re, d = S.w.im, plus = S.op === '+';
      const r = plus ? cadd(S.z, S.w) : csub(S.z, S.w);
      const o = plus ? ' + ' : ' ' + MINUS + ' ';
      R.calc.innerHTML = esc('(' + fmtC(S.z) + ')' + o + '(' + fmtC(S.w) + ')') + '<br>' +
        esc('= (' + fmtNum(a) + o + par(c) + ') + (' + fmtNum(b) + o + par(d) + ')i') + '<br>' +
        '<span class="res">' + esc('= ' + fmtC(r)) + '</span>';
    }
    if (m === 'mul'){
      R.zin.setValue(fmtC(S.z)); R.win.setValue(fmtC(S.w));
      const a = S.z.re, b = S.z.im, c = S.w.re, d = S.w.im, r = cmul(S.z, S.w);
      const M = '\u00b7';
      R.calc.innerHTML = esc('(' + fmtC(S.z) + ')(' + fmtC(S.w) + ')') + '<br>' +
        esc('= (' + par(a) + M + par(c) + ' ' + MINUS + ' ' + par(b) + M + par(d) + ') + (' + par(a) + M + par(d) + ' + ' + par(b) + M + par(c) + ')i') + '<br>' +
        esc('= (' + fmtNum(a * c) + ' ' + MINUS + ' ' + par(b * d) + ') + (' + fmtNum(a * d) + ' + ' + par(b * c) + ')i') + '<br>' +
        '<span class="res">' + esc('= ' + fmtC(r)) + '</span>';
      let rows = '<tr><th></th><th style="color:var(--cz)">z</th><th style="color:var(--cw)">w</th><th style="color:var(--cr)">zw</th></tr>' +
        '<tr><td>distance from 0</td><td>' + fmtNum(cabs(S.z)) + '</td><td>' + fmtNum(cabs(S.w)) + '</td><td>' + fmtNum(cabs(r)) + '</td></tr>';
      if (S.angles){
        const deg = v => cabs(v) < 1e-12 ? '\u2014' : fmtNum(carg(v) * 180 / Math.PI, 1) + '\u00b0';
        rows += '<tr><td>angle</td><td>' + deg(S.z) + '</td><td>' + deg(S.w) + '</td><td>' + deg(r) + '</td></tr>';
      }
      R.sizes.innerHTML = rows;
    }
    if (m === 'size'){
      R.zin.setValue(fmtC(S.zs));
      const a = S.zs.re, b = S.zs.im;
      R.parts.innerHTML = 'Real part <b class="mono">a = ' + esc(fmtNum(a)) + '</b>, imaginary part <b class="mono">b = ' + esc(fmtNum(b)) + '</b>';
      R.meas.innerHTML = 'Measured distance from 0: <b class="mono">' + esc(fmtNum(cabs(S.zs))) + '</b>';
      R.revealBtn.textContent = S.reveal ? 'Hide the formula' : 'Show a formula';
      R.formula.style.display = S.reveal ? '' : 'none';
      if (S.reveal){
        const s2 = roundTo(a * a + b * b, 6);
        const rt = Math.sqrt(s2);
        const exact = Number.isInteger(rt) ? fmtNum(rt) : '\u221a' + fmtNum(s2) + ' \u2248 ' + fmtNum(rt);
        R.formula.innerHTML = esc('|a + bi| = \u221a(a\u00b2 + b\u00b2)') + '<br>' +
          esc('= \u221a(' + par(a) + '\u00b2 + ' + par(b) + '\u00b2)') + '<br>' +
          '<span class="res">' + esc('= ' + exact) + '</span>';
      }
    }
    if (m === 'powers'){
      R.zin.setValue(fmtC(S.zp));
      R.nlab.textContent = sup(S.n);
      let rows = '<tr><th>k</th><th>z\u1d4f</th><th>distance from 0</th></tr>';
      let p = cx(1, 0);
      for (let k = 1; k <= S.n; k++){
        p = cmul(p, S.zp);
        rows += '<tr><td>' + k + '</td><td>' + esc(fmtC(p, 4)) + '</td><td>' + esc(fmtNum(cabs(p), 4)) + '</td></tr>';
      }
      R.tbl.innerHTML = rows;
    }
  }

  function render(){
    const W = S.W, H = S.H;
    if (!W) return;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.classList.toggle('practice', !!S.practice);
    gGrid.innerHTML = gridSVG();
    gDraw.innerHTML = modeSVG();
    updateHandles();
    updatePanel();
  }
  function resize(){
    const w = Math.round(svg.parentNode.getBoundingClientRect().width - 12);
    if (w < 50) return;
    const hh = Math.min(Math.round(w * (w > 480 ? 0.7 : 0.92)), 480);
    if (w === S.W && hh === S.H) return;
    const first = !S.W;
    S.W = w; S.H = hh;
    if (first || S.fit) fitView();
    render();
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(stage); else window.addEventListener('resize', resize);
  setMode(S.mode);
  requestAnimationFrame(resize);
  lab.cxState = S; lab.cxSet = { mode: setMode, problem: loadProblem, render: render };
}

/* ===================================================================
   9. Widget: Julia sets and orbits
   =================================================================== */
const C_PRESETS = {
  text: [
    ['From the text', [['-1', 'Figure 8.2.3'], ['-0.4+0.6i', 'Exploration 8.2.5'], ['-0.70176-0.3842i', 'Exploration 8.2.5'],
                       ['-0.835-0.2321i', 'Exploration 8.2.5'], ['0.8i', 'Exploration 8.2.5'], ['0.4+0.4i', 'Exploration 8.2.5'],
                       ['i', 'Exercise 3'], ['0.355+0.355i', 'Figure 8.2.4']]],
    ['More to try', [['0', ''], ['-0.123+0.745i', ''], ['-0.8+0.156i', ''], ['0.285+0.01i', ''], ['-2', ''], ['0.25', ''], ['0.26', ''], ['-0.75+0.11i', ''], ['-1.755', '']]]
  ],
  orbit: [
    ['Values of c', [['-1', 'Activity 8.2.4'], ['i', 'Exercise 3'], ['0', ''], ['-0.4+0.6i', ''], ['0.4+0.4i', '']]]
  ]
};
function cSelect(kind, onpick){
  const groups = C_PRESETS[kind] || C_PRESETS.text;
  const sel = h('select', { 'aria-label':'Choose c' });
  sel.append(h('option', { value:'' }, 'Choose c\u2026'));
  groups.forEach(g => {
    const og = h('optgroup', { label: g[0] });
    g[1].forEach(p => og.append(h('option', { value: p[0] }, 'c = ' + fmtC(parseC(p[0]), 5) + (p[1] ? '  (' + p[1] + ')' : ''))));
    sel.append(og);
  });
  sel.addEventListener('change', () => { const z = parseC(sel.value); if (z) onpick(z); sel.value = ''; });
  return sel;
}
function stepsSelect(value, onchange){
  const sel = h('select', { 'aria-label':'Steps before deciding' });
  [['auto', 'Automatic'], ['5', '5'], ['10', '10'], ['20', '20'], ['50', '50'], ['100', '100'], ['250', '250'], ['1000', '1000']].forEach(o => sel.append(h('option', { value:o[0] }, o[1])));
  sel.value = value;
  if (sel.value !== value) sel.value = 'auto';
  sel.addEventListener('change', () => onchange(sel.value));
  return sel;
}
function cControls(S, onC){
  const wrap = h('div');
  const inp = cxInput(fmtC(S.c, 5), z => onC(z));
  const mk = (lbl, part) => {
    const r = h('input', { type:'range', min:'-2', max:'2', step:'0.005', 'aria-label': lbl });
    r.addEventListener('input', () => {
      const v = parseFloat(r.value);
      onC(part === 're' ? cx(v, S.c.im) : cx(S.c.re, v), true);
    });
    return r;
  };
  const ra = mk('Real part of c', 're'), rb = mk('Imaginary part of c', 'im');
  wrap.append(h('div', { class:'row' }, [h('label', { class:'lbl' }, h('b', { style:'color:var(--ink)' }, 'c =')), inp]));
  const va = h('span', { class:'mono small' }), vb = h('span', { class:'mono small' });
  wrap.append(h('div', { class:'slider', style:'margin-top:4px' }, [h('span', null, ['a ', va]), ra, h('span', null, ['b ', vb]), rb]));
  wrap.sync = () => {
    inp.setValue(fmtC(S.c, 5));
    if (document.activeElement !== ra) ra.value = S.c.re;
    if (document.activeElement !== rb) rb.value = S.c.im;
    va.textContent = '= ' + fmtNum(S.c.re, 3); vb.textContent = '= ' + fmtNum(S.c.im, 3);
  };
  return wrap;
}

function buildJulia(lab, cfg){
  const S = {
    c: parseC(cfg.c) || cx(-1, 0),
    z0: cfg.z0 ? parseC(cfg.z0) : null,
    showSet: bool(cfg.set), stepMode: bool(cfg.step), shown: 0,
    steps: cfg.steps, axes: bool(cfg.axes), grid: bool(cfg.grid),
    orb: null, gridPts: null, gridShown: 0, checkOpen: false
  };
  header(lab, cfg, 'Julia Set Lab');
  const fv = new FractalView({
    kind:'julia', aspect:'4 / 3', view: parseView(cfg.view, { cx:0, cy:0, span:3.4 }), label:'Picture of the complex plane for z\u00b2 + c',
    param: () => S.c,
    hidden: () => !S.showSet,
    axes: () => S.axes,
    maxIter: v => itersFor(S.steps, 'julia', v.view.span),
    overlay: (ctx, v) => {
      if (S.grid) drawTestGrid(ctx, v);
      if (S.orb) drawOrbit(ctx, v, S.orb, S.stepMode ? S.shown : Infinity, { skipFirst: true });
      if (S.z0) drawMarker(ctx, v, S.z0, 'z\u2080');
    },
    onTap: z => setZ0(roundForView(z, fv)),
    marker: { draggable:true, get: () => S.z0, drag: z => setZ0(roundForView(z, fv), true) },
    onView: () => { if (S.grid) computeGrid(false); }
  });
  const stageWrap = h('div', null, [fv.root,
    h('p', { class:'hint' }, 'Click a point to follow its orbit (or drag z\u2080). Drag to move; double-click, pinch, or Ctrl+scroll to zoom.')]);

  /* ---- c ---- */
  const cBox = cControls(S, (z, live) => setC(z, live));
  const cCard = h('div', { class:'card' }, [h('h2', null, 'The number c'), cBox,
    cfg.presets !== 'none' ? h('div', { class:'row' }, cSelect(cfg.presets, z => setC(z))) : null]);

  /* ---- picture options ---- */
  const setChk = check('Show the Julia set J_c', S.showSet, v => { S.showSet = v; fv.changed(); updateText(); });
  const gridChk = check('Test a grid of starting points', S.grid, v => { S.grid = v; if (v) computeGrid(true); else fv.drawOverlay(); });
  const axesChk = check('Axes', S.axes, v => { S.axes = v; fv.drawOverlay(); });
  const stepsSel = stepsSelect(S.steps, v => { S.steps = v; fv.changed(); recomputeOrbit(); });
  const picCard = h('div', { class:'card' }, [h('h2', null, 'Picture'), setChk, gridChk, axesChk,
    h('div', { class:'row', style:'margin-top:4px' }, [h('label', { class:'lbl' }, 'Steps before deciding:'), stepsSel]),
    h('p', { class:'hint' }, 'In the picture, dark points stayed within distance 2 of 0 for every step the computer tried; colored points escaped (the color shows how fast).')]);

  /* ---- orbit ---- */
  const z0in = cxInput(S.z0 ? fmtC(S.z0, 4) : '', z => setZ0(z), 'click the picture');
  const z0chips = h('div', { class:'chips', style:'margin-top:6px' });
  (cfg.z0list ? cfg.z0list.split(',') : []).forEach(t => { const z = parseC(t); if (z) z0chips.append(btn('z\u2080 = ' + fmtC(z), () => setZ0(z), 'small chip')); });
  const bNext = btn('Next step', () => { S.shown++; afterStep(); }, 'small primary');
  const bAll = btn('All steps', () => { S.shown = Infinity; afterStep(); }, 'small');
  const bRestart = btn('Start over', () => { S.shown = 0; afterStep(); }, 'small');
  const stepRow = h('div', { class:'row', style:'margin-top:8px' }, [bNext, bAll, bRestart]);
  const tbl = h('table', { class:'tbl' });
  const tblWrap = h('div', { class:'tblwrap' }, tbl);
  const verdict = h('div', { class:'verdict' });
  const why = h('details', null, [h('summary', null, 'Why distance 2?'), h('div', null,
    'If |z| > 2 and |z| \u2265 |c|, then |z\u00b2 + c| \u2265 |z|\u00b2 \u2212 |c| \u2265 |z|\u00b2 \u2212 |z| = |z|(|z| \u2212 1) > |z|. ' +
    'So the next number is even farther out, the one after that farther still, and the distances grow without bound. ' +
    'Once an orbit gets more than 2 away from 0 (and more than |c|), it is gone for good.')]);
  const orbCard = h('div', { class:'card orb' }, [h('h2', null, 'Orbit: z\u2099\u208a\u2081 = z\u2099\u00b2 + c'),
    h('div', { class:'row' }, [h('label', { class:'lbl' }, h('b', { style:'color:var(--ink)' }, 'z\u2080 =')), z0in]),
    z0chips, stepRow, tblWrap, verdict, why]);

  /* ---- one piece or many? ---- */
  let conn = null, connOut = null;
  if (bool(cfg.check)){
    connOut = h('div');
    conn = h('details', null, [h('summary', null, 'One piece or many?'), h('div', null, [
      h('p', { class:'small' }, 'Decide by looking first. Is J_c a single connected piece, or does it fall apart into pieces? Then check:'),
      connOut])]);
    conn.addEventListener('toggle', () => { S.checkOpen = conn.open; updateText(); });
    picCard.append(conn);
  }

  const panels = h('div', { class:'panels' }, [h('div', { class:'side' }, [cCard, picCard]), orbCard]);
  lab.append(h('div', { class:'stack' }, [stageWrap, panels]));

  /* ---- behavior ---- */
  function roundForView(z, v){
    const d = Math.max(2, Math.min(8, Math.ceil(-Math.log10(v.upp())) + 1));
    return cx(roundTo(z.re, d), roundTo(z.im, d));
  }
  function setC(z, live){
    S.c = z;
    cBox.sync();
    fv.changed();
    recomputeOrbit();
    if (S.grid) computeGrid(!live);
  }
  function setZ0(z, dragging){
    S.z0 = z;
    z0in.setValue(fmtC(z, 4));
    if (!dragging || S.shown === 0) S.shown = S.stepMode ? 0 : Infinity;
    recomputeOrbit();
  }
  function orbitN(){ return Math.min(1000, itersFor(S.steps, 'julia', 3.4)); }
  function recomputeOrbit(){
    S.orb = S.z0 ? orbitOf(S.z0, S.c, orbitN()) : null;
    fv.drawOverlay();
    updateText();
  }
  function afterStep(){ fv.drawOverlay(); updateText(); }

  function computeGrid(animate){
    const gap = 16;
    const cols = Math.floor(fv.cw / gap), rows = Math.floor(fv.ch / gap);
    const ox = (fv.cw - (cols - 1) * gap) / 2, oy = (fv.ch - (rows - 1) * gap) / 2;
    const N = Math.min(400, itersFor(S.steps, 'julia', fv.view.span));
    const pts = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++){
      const x = ox + i * gap, y = oy + j * gap, z = fv.toZ(x, y);
      pts.push([x, y, juliaIter(z.re, z.im, S.c.re, S.c.im, N) < 0]);
    }
    S.gridPts = pts;
    if (!animate){ S.gridShown = pts.length; fv.drawOverlay(); return; }
    S.gridShown = 0;
    const t0 = performance.now(), dur = 1400;
    const tick = () => {
      if (S.gridPts !== pts) return;
      S.gridShown = Math.min(pts.length, Math.ceil(pts.length * (performance.now() - t0) / dur));
      fv.drawOverlay();
      if (S.gridShown < pts.length) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  function drawTestGrid(ctx, v){
    if (!S.gridPts) return;
    const inC = cssVar(v.root, '--ink', '#10151b'), outC = cssVar(v.root, '--warn', '#b4530d');
    const halo = cssVar(v.root, '--halo', '#fff');
    ctx.save();
    for (let k = 0; k < S.gridShown; k++){
      const p = S.gridPts[k];
      ctx.beginPath(); ctx.arc(p[0], p[1], p[2] ? 3 : 2.4, 0, 2 * Math.PI);
      if (p[2]){ ctx.fillStyle = inC; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = halo; ctx.stroke(); }
      else { ctx.lineWidth = 1.3; ctx.strokeStyle = outC; ctx.stroke(); }
    }
    ctx.restore();
  }

  function updateText(){
    /* step controls */
    const O = S.orb;
    stepRow.style.display = (S.stepMode && O) ? '' : 'none';
    tblWrap.style.display = O ? '' : 'none';
    verdict.style.display = O ? '' : 'none';
    if (!O){ tbl.innerHTML = ''; }
    else {
      const last = O.pts.length - 1;
      const shown = S.stepMode ? Math.min(S.shown, last) : last;
      bNext.disabled = shown >= last; bAll.disabled = shown >= last;
      const rowsMax = Math.min(shown, 60);
      const ex = exactOrbit(S.z0, S.c, rowsMax);
      let html = '<tr><th>n</th><th>z\u2099</th><th>|z\u2099|</th></tr>';
      for (let n = 0; n <= rowsMax; n++){
        const z = O.pts[n];
        const escd = O.esc >= 0 && n >= O.esc;
        let zs = (ex && ex[n]) ? fmtBigC(ex[n][0], ex[n][1]) : fmtC(z, 4);
        html += '<tr' + (escd ? ' class="esc"' : '') + '><td>' + n + '</td><td>' + esc(zs) + '</td><td>' + esc(fmtNum(cabs(z), 4)) + '</td></tr>';
      }
      if (shown > rowsMax) html += '<tr><td colspan="3" class="muted">\u2026 ' + (shown - rowsMax) + ' more steps (see the picture)</td></tr>';
      tbl.innerHTML = html;
      if (S.stepMode) tblWrap.scrollTop = tblWrap.scrollHeight;
      const zName = 'z\u2080 = ' + fmtC(S.z0, 4);
      verdict.className = 'verdict';
      if (O.esc >= 0 && shown >= O.esc){
        verdict.classList.add('warn');
        verdict.innerHTML = rich('|z' + sub(O.esc) + '| = ' + fmtNum(cabs(O.pts[O.esc]), 4) + ' is more than 2' +
          (O.R > 2 ? ' (and more than |c|)' : '') + ', so from here on the numbers only get bigger: the orbit goes off to infinity. ' +
          zName + ' is not in J_c.');
      } else if (O.esc < 0 && shown >= last){
        verdict.classList.add('good');
        verdict.innerHTML = rich('All ' + last + ' steps stayed within distance 2 of 0. The orbit stays bounded, so ' + zName + ' appears to be in J_c.');
      } else {
        verdict.textContent = shown === 0 ? 'Press Next step to compute z\u2081 = z\u2080\u00b2 + c.' :
          'So far every z\u2099 is within distance ' + (O.R > 2 ? fmtNum(O.R, 3) : '2') + ' of 0. Keep going\u2026';
      }
    }
    if (connOut){
      connOut.textContent = '';
      if (S.checkOpen){
        const e0 = escapeStep(S.c, 2000), inM = e0 < 0;
        connOut.append(h('div', { class:'verdict ' + (inM ? 'good' : 'warn'), html: rich(
          inM ? 'For c = ' + fmtC(S.c, 5) + ', J_c is one connected piece (c is in the Mandelbrot set).' :
                'For c = ' + fmtC(S.c, 5) + ', J_c falls apart into infinitely many pieces, like dust (c is not in the Mandelbrot set).' +
                (e0 >= 12 ? ' The pieces sit very close together, so the picture can look connected: zoom in on the thin parts to see the gaps.' : '')) }));
        connOut.append(h('p', { class:'hint' }, 'How can the computer tell? It follows the orbit of 0; see the Mandelbrot widget for the shortcut.'));
      }
    }
  }

  cBox.sync();
  if (S.z0) setZ0(S.z0); else updateText();
  lab.cxState = S; lab.cxViews = [fv]; lab.cxSet = { c: setC, z0: setZ0 };
}

/* ===================================================================
   10. Widget: Mandelbrot set beside the Julia set of c
   =================================================================== */
function buildMandel(lab, cfg){
  const S = {
    c: parseC(cfg.c) || cx(0.355, 0.355),
    orbit0: bool(cfg.orbit0), mosaic: bool(cfg.mosaic), steps: cfg.steps, axes: bool(cfg.axes)
  };
  header(lab, cfg, 'Mandelbrot Lab');
  const wide = bool(cfg.wide);
  let fvJ = null;
  const fvM = new FractalView({
    kind:'mandel', aspect: wide ? '4 / 3' : '1 / 1', view: parseView(cfg.view, { cx:-0.6, cy:0, span:2.9 }), label:'The Mandelbrot set',
    axes: () => S.axes,
    maxIter: v => itersFor(S.steps, 'mandel', v.view.span),
    mosaic: () => S.mosaic,
    overlay: (ctx, v) => {
      if (S.orbit0){
        const o = orbitOf(cx(0, 0), S.c, 200);
        drawOrbit(ctx, v, o, Infinity, { color: cssVar(v.root, '--cw', '#d9730d'), labels: 6, labelFrom: 2 });
      }
      drawMarker(ctx, v, S.c, 'c');
    },
    onTap: z => setC(round4(z)),
    marker: { draggable:true, get: () => S.c, drag: (z, done) => setC(round4(z), !done) }
  });
  if (!wide) fvJ = new FractalView({
    kind:'julia', aspect:'1 / 1', view:{ cx:0, cy:0, span:3.6 }, label:'The Julia set of c',
    param: () => S.c,
    axes: () => S.axes,
    maxIter: v => itersFor(S.steps, 'julia', v.view.span)
  });
  const round4 = z => cx(roundTo(z.re, 4), roundTo(z.im, 4));
  const labM = h('p', { class:'flabel' }, [h('b', null, 'Mandelbrot set'), h('span', null, 'choose c here')]);
  const labJ = wide ? null : h('p', { class:'flabel' });
  const duo = wide ? h('div', null, [labM, fvM.root]) :
    h('div', { class:'duo' }, [h('div', null, [labM, fvM.root]), h('div', null, [labJ, fvJ.root])]);
  const status = h('div', { class:'verdict' });

  const cBox = cControls(S, (z, live) => setC(z, live));
  const cCard = h('div', { class:'card' }, [h('h2', null, 'The number c'), cBox,
    h('div', { class:'row' }, cSelect('text', z => setC(z))), status]);

  const shortcut = h('details', null, [h('summary', null, 'A shortcut: the orbit of 0'), h('div', null, [
    h('p', null, 'Turn on "Show the orbit of 0" and compare: when does the orbit 0, c, c\u00b2 + c, \u2026 stay close to 0, and when does it run away?'),
    h('p', { class:'muted' }, 'A theorem of Pierre Fatou and Gaston Julia (1919) says J_c is one piece exactly when the orbit of 0 stays bounded. That is how this widget (and most computer pictures) decide which c are in the Mandelbrot set.')])]);
  const optCard = h('div', { class:'card' }, [h('h2', null, 'Options'),
    check('Show the orbit of 0 (for this c)', S.orbit0, v => { S.orbit0 = v; fvM.drawOverlay(); }),
    check('Julia mosaic (a small J_c in each tile)', S.mosaic, v => { S.mosaic = v; fvM.changed(); }),
    check('Axes', S.axes, v => { S.axes = v; fvM.drawOverlay(); if (fvJ) fvJ.drawOverlay(); }),
    h('div', { class:'row', style:'margin-top:4px' }, [h('label', { class:'lbl' }, 'Steps before deciding:'),
      stepsSelect(S.steps, v => { S.steps = v; fvM.changed(); if (fvJ) fvJ.changed(); update(); })]),
    shortcut,
    h('p', { class:'hint' }, 'Drag c (or click anywhere in the Mandelbrot picture). Drag to move; double-click, pinch, or Ctrl+scroll to zoom.')]);
  lab.append(h('div', { class:'stack' }, [duo, h('div', { class:'panels' }, [cCard, optCard])]));

  function setC(z, live){
    S.c = z;
    cBox.sync();
    fvM.drawOverlay();
    if (fvJ) fvJ.changed();
    update();
  }
  function update(){
    if (labJ) labJ.textContent = '';
    if (labJ) labJ.append(h('b', { html: rich('Julia set J_c') }), h('span', { class:'mono' }, 'c = ' + fmtC(S.c, 4)));
    const N = Math.max(500, itersFor(S.steps, 'mandel', fvM.view.span));
    const e0 = escapeStep(S.c, N), inM = e0 < 0;
    status.className = 'verdict ' + (inM ? 'good' : 'warn');
    status.innerHTML = rich(inM ?
      'c appears to be in the Mandelbrot set: J_c is one connected piece.' :
      'c is not in the Mandelbrot set: J_c has broken apart into infinitely many pieces.' +
      (e0 >= 12 ? ' (c is close to the edge, so the pieces are close together. Zoom in on the Julia set to see the gaps.)' : ''));
  }
  cBox.sync();
  update();
  lab.cxState = S; lab.cxViews = fvJ ? [fvM, fvJ] : [fvM]; lab.cxSet = { c: setC };
}

/* ===================================================================
   11. Build and mount
   =================================================================== */
function build(mount, inIframeSlate){
  injectStyleOnce();
  ensureViewportMeta();
  if (inIframeSlate) trimIframeChrome(mount);
  mount.classList.add(ROOT);
  mount.setAttribute('data-emm-claimed', ROOT);
  mount.textContent = '';
  const cfg = readConfig(mount);
  if (cfg.theme) mount.setAttribute('data-theme', cfg.theme);
  try {
    if (cfg.kind === 'plane') buildPlane(mount, cfg);
    else if (cfg.kind === 'mandel') buildMandel(mount, cfg);
    else buildJulia(mount, cfg);
  } catch (err){
    mount.append(h('p', { style:'color:#b3261e' }, 'Complex Lab could not start: ' + (err && err.message)));
    if (window.console) console.error(err);
  }
  mount.cxLab = { cfg: cfg, parseC: parseC, fmtC: fmtC, fmtNum: fmtNum, orbitOf: orbitOf, exactOrbit: exactOrbit,
                  fmtBigC: fmtBigC, inMandel: inMandel, escapeStep: escapeStep, juliaIter: juliaIter, mandelIter: mandelIter };
  if (inIframeSlate) keepFrameSized(mount);
}
function boot(){
  const own = findSlate();
  if (own) build(own, true);
  const tagged = Array.from(document.querySelectorAll('[data-cx-lab]')).filter(el => el.tagName !== 'STYLE' && el.tagName !== 'SCRIPT' && !claimed(el));
  tagged.forEach(el => build(el, false));
  if (!own && !tagged.length && HOST_SCRIPT && !document.querySelector('.' + ROOT)){
    const host = document.createElement('div');
    HOST_SCRIPT.parentNode.insertBefore(host, HOST_SCRIPT);
    build(host, false);
  }
}
if (findSlate() || document.readyState !== 'loading') boot();
else document.addEventListener('DOMContentLoaded', boot);

})();