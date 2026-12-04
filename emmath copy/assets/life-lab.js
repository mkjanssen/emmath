/* =========================================================================
   Life Lab (life-lab.js) -- Conway's Game of Life, an interactive companion
   for Section 8.3 of Explorations in Modern Mathematics (emmath.org).

   An unbounded grid (only live cells are stored, so patterns can travel
   forever), the starting patterns from the section's videos, a "predict the
   next generation" mode, neighbor counts, a preview of births and deaths,
   automatic detection of dying out / still lifes / oscillators / spaceships,
   a population graph, and challenge panels for Exercises 2 and 3.

   For use with PreTeXt's <interactive platform="javascript"> pattern
   (same approach as cube-lab.js):

     <interactive platform="javascript" xml:id="life-glider"
                  source="life-lab.js" width="100%" aspect="4:5">
       <slate xml:id="life-glider-slate" surface="div"/>
     </interactive>

   Settings come from BUILTIN_CONFIGS below, looked up by the interactive's
   xml:id (a "life-" prefix is optional; anything after "_" is ignored, so
   life-glider_2 reuses "glider"), or from a data-life-lab-config JSON
   attribute, window.LIFE_LAB_QUEUE, window.LIFE_LAB_CONFIG, or the URL query
   string. Any element with data-life-lab="<config>" is also mounted.
   ========================================================================= */
"use strict";
(function(){

const HOST_SCRIPT = document.currentScript;
const ROOT = 'life-lab';

/* ===================================================================
   1. Patterns. Rows of "O" (alive) and "." (dead). The first eight are
      read cell by cell from the opening frames of the section's videos.
   =================================================================== */
const PATTERNS = {
  'blinkers4': { name:'Four blinkers (Activity 8.3.1)', book:true, rows:[
    '.O.........', '.O......OOO', '.O.........', '...........', '...........', '...........',
    '...........', '...........', '.........O.', 'OOO......O.', '.........O.'] },
  'beacon': { name:'Beacon (Activity 8.3.2)', book:true, rows:['..OO', '..OO', 'OO..', 'OO..'] },
  'glider': { name:'Glider (Activity 8.3.3)', book:true, rows:['.O.', '..O', 'OOO'] },
  'bracket': { name:'Figure 8.3.1 (bracket pulsar)', book:true, rows:[
    '.....O...O.....', '.....O...O.....', '.....O...O.....', '....OO...OO....', '...O.O...O.O...',
    'OOOOO.....OOOOO', '...............', '...............', '...............', 'OOOOO.....OOOOO',
    '...O.O...O.O...', '....OO...OO....', '.....O...O.....', '.....O...O.....', '.....O...O.....'] },
  'diehard-video': { name:'Figure 8.3.2 (the video\u2019s 10-cell pattern)', book:true, rows:[
    '.....O..', 'OO...OO.', 'OO...O.O', '......O.'] },
  'lwss': { name:'Lightweight spaceship (Figure 8.3.3)', book:true, rows:['.OOOO', 'O...O', '....O', 'O..O.'] },
  'rpent': { name:'R-pentomino (Exercise 1)', book:true, rows:['.OO', 'OO.', '.O.'] },
  'diehard': { name:'Diehard (Conway\u2019s 7 cells)', rows:['......O.', 'OO......', '.O...OOO'] },
  'block': { name:'Block (still life)', rows:['OO', 'OO'] },
  'beehive': { name:'Beehive (still life)', rows:['.OO.', 'O..O', '.OO.'] },
  'loaf': { name:'Loaf (still life)', rows:['.OO.', 'O..O', '.O.O', '..O.'] },
  'boat': { name:'Boat (still life)', rows:['OO.', 'O.O', '.O.'] },
  'blinker': { name:'Blinker (period 2)', rows:['OOO'] },
  'toad': { name:'Toad (period 2)', rows:['.OOO', 'OOO.'] },
  'pulsar': { name:'Pulsar (period 3)', rows:[
    '..OOO...OOO..', '.............', 'O....O.O....O', 'O....O.O....O', 'O....O.O....O', '..OOO...OOO..', '.............',
    '..OOO...OOO..', 'O....O.O....O', 'O....O.O....O', 'O....O.O....O', '.............', '..OOO...OOO..'] },
  'pentadecathlon': { name:'Pentadecathlon (period 15)', rows:['..O....O..', 'OO.OOOO.OO', '..O....O..'] },
  'gun': { name:'Gosper glider gun (36 cells)', rows:[
    '........................O...........', '......................O.O...........', '............OO......OO............OO',
    '...........O...O....OO............OO', 'OO........O.....O...OO..............', 'OO........O...O.OO....O.O...........',
    '..........O.....O.......O...........', '...........O...O....................', '............OO......................'] },
  'random': { name:'Random soup (16 \u00d7 16)', random:true }
};
const PRESET_ORDER = ['blinkers4', 'beacon', 'glider', 'bracket', 'diehard-video', 'lwss', 'rpent',
  'diehard', 'block', 'beehive', 'loaf', 'boat', 'blinker', 'toad', 'pulsar', 'pentadecathlon', 'gun', 'random'];

/* ===================================================================
   2. Settings for each instance, keyed by xml:id
   =================================================================== */
const BUILTIN_CONFIGS = {
  'blinker': { title:'Predict the Next Generation: Blinkers',
    caption:'Activity 8.3.1: turn on Predict, mark the cells you think will be alive in the next generation, then check. Keep stepping: what happens after that?',
    pattern:'blinkers4', presets:'blinkers4,blinker,toad,block,beehive', predict:'1' },
  'beacon': { title:'Predict the Next Generation: Beacon',
    caption:'Activity 8.3.2: predict the next generation, check, and keep going. Neighbor counts can help you explain what you see.',
    pattern:'beacon', presets:'beacon,block,toad,blinker', predict:'1' },
  'glider': { title:'Predict the Next Generation: Glider',
    caption:'Activity 8.3.3: predict the next generation, check, and keep going. Where does the glider go?',
    pattern:'glider', presets:'glider,lwss', predict:'1' },
  'complex': { title:'Bigger Patterns',
    caption:'Activity 8.3.4: the patterns from Figures 8.3.1\u20138.3.3, and a few more. Do populations always persist? Do they reach a steady state?',
    pattern:'bracket', presets:'bracket,diehard-video,diehard,lwss,pulsar,pentadecathlon,random', speed:'6' },
  'rpentomino': { title:'The R-pentomino',
    caption:'Exercise 1: five cells that keep changing for over a thousand generations. Use +100 to skip ahead, and watch the population graph.',
    pattern:'rpent', presets:'rpent', cell:'5', follow:'0', speed:'20' },
  'dies': { title:'Gone After the Third Generation',
    caption:'Exercise 2: draw a starting pattern with at least four live cells that dies after the third generation. Click cells to turn them on or off.',
    pattern:'', presets:'none', challenge:'dies', cell:'26', follow:'0' },
  'explosion': { title:'A Population Explosion',
    caption:'Exercise 3: draw a starting pattern with no more than 10 live cells that produces a population explosion.',
    pattern:'', presets:'none', challenge:'explosion', cell:'12', follow:'0', speed:'15' },
  'sandbox': { title:'Conway\u2019s Game of Life',
    caption:'Click cells to bring them to life, load a pattern, and press Play.',
    pattern:'glider', presets:'all' }
};
const DEFAULTS = {
  title:'', caption:'', eyebrow:'', theme:'', pattern:'glider', presets:'all', predict:'0',
  counts:'0', next:'0', cell:'auto', speed:'4', challenge:'', grid:'1', follow:'1'
};

/* ===================================================================
   3. The game. Cells are stored as numbers: key(x, y) = (x + OFF)*SPAN + (y + OFF),
      so the eight neighbors of key k are k + NB[i] and the grid is unbounded.
   =================================================================== */
const OFF = 1 << 20, SPAN = 1 << 21;
const key = (x, y) => (x + OFF) * SPAN + (y + OFF);
const kx = k => Math.floor(k / SPAN) - OFF;
const ky = k => (k % SPAN) - OFF;
const NB = [-SPAN - 1, -SPAN, -SPAN + 1, -1, 1, SPAN - 1, SPAN, SPAN + 1];

function neighborCounts(live){
  const m = new Map();
  live.forEach(k => { for (let i = 0; i < 8; i++){ const n = k + NB[i]; m.set(n, (m.get(n) || 0) + 1); } });
  return m;
}
function nextGen(live){
  const m = neighborCounts(live), nx = new Set();
  m.forEach((c, k) => { if (c === 3 || (c === 2 && live.has(k))) nx.add(k); });
  return nx;
}
/* A fingerprint of the pattern's shape that ignores where it is, plus where it is. */
function signature(live){
  if (!live.size) return { id:'empty', x:0, y:0 };
  let mx = Infinity, my = Infinity;
  const xs = [], ys = [];
  live.forEach(k => { const x = kx(k), y = ky(k); xs.push(x); ys.push(y); if (x < mx) mx = x; if (y < my) my = y; });
  const idx = xs.map((_, i) => i).sort((a, b) => (xs[a] - xs[b]) || (ys[a] - ys[b]));
  let h1 = 0x811c9dc5 | 0, h2 = 0x2545f491 | 0;
  for (const i of idx){
    const dx = xs[i] - mx, dy = ys[i] - my;
    h1 = Math.imul(h1 ^ dx, 16777619); h1 = Math.imul(h1 ^ dy, 16777619);
    h2 = Math.imul(h2 ^ (dy * 31 + dx), 2246822519); h2 ^= h2 >>> 13;
  }
  return { id: live.size + ':' + (h1 >>> 0).toString(36) + ':' + (h2 >>> 0).toString(36), x: mx, y: my };
}
function bbox(set){
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  set.forEach(k => { const x = kx(k), y = ky(k); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
  return set.size ? { x0, x1, y0, y1 } : null;
}
function patternSet(name){
  const p = PATTERNS[name];
  const s = new Set();
  if (!p) return s;
  if (p.random){
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (Math.random() < 0.38) s.add(key(x - 8, y - 8));
    return s;
  }
  const hgt = p.rows.length, w = Math.max.apply(null, p.rows.map(r => r.length));
  p.rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === 'O') s.add(key(x - Math.floor(w / 2), y - Math.floor(hgt / 2))); });
  return s;
}

/* ===================================================================
   4. DOM helpers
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
const btn = (label, onclick, cls) => h('button', { type:'button', class:'btn' + (cls ? ' ' + cls : ''), onclick: onclick }, label);
function check(label, on, onchange){
  const input = h('input', { type:'checkbox' });
  input.checked = !!on;
  input.addEventListener('change', () => onchange(input.checked));
  const lab = h('label', { class:'chk' }, [input, h('span', null, label)]);
  lab.input = input;
  return lab;
}
const bool = v => /^(1|on|yes|true)$/i.test(String(v));
const fmtInt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/* ===================================================================
   5. Styles (scoped to .life-lab)
   =================================================================== */
const CSS = `
.life-lab{
  --ink:#10151b; --ink-soft:#5c6874; --paper:#f2f4f7; --card:#ffffff;
  --line:#d6dce4; --line-soft:#e7ebf0; --accent:#4b3fbf; --accent-soft:#ece9fb;
  --good:#0f7a52; --warn:#b4530d; --bad:#c62828;
  --cell:#3b8ed0; --born:#1f9d55; --dies:#d1342f; --guess:#4b3fbf; --gridline:#e8ecf1; --gridline2:#d3dae3; --halo:#ffffff;
  --mono:ui-monospace,"SF Mono",SFMono-Regular,"Cascadia Mono",Menlo,Consolas,monospace;
  --sans:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
}
@media (prefers-color-scheme: dark){
  .life-lab:not([data-theme="light"]){
    --ink:#e9edf2; --ink-soft:#9aa6b4; --paper:#11151a; --card:#181d24;
    --line:#2d3641; --line-soft:#232a33; --accent:#a99bff; --accent-soft:#262038;
    --good:#4ec98f; --warn:#ffa25c; --bad:#ff7b72;
    --cell:#5aaef0; --born:#4ec98f; --dies:#ff7b72; --guess:#b9adff; --gridline:#222a34; --gridline2:#303a46; --halo:#181d24;
  }
}
.life-lab[data-theme="dark"]{
  color-scheme:dark;
  --ink:#e9edf2; --ink-soft:#9aa6b4; --paper:#11151a; --card:#181d24;
  --line:#2d3641; --line-soft:#232a33; --accent:#a99bff; --accent-soft:#262038;
  --good:#4ec98f; --warn:#ffa25c; --bad:#ff7b72;
  --cell:#5aaef0; --born:#4ec98f; --dies:#ff7b72; --guess:#b9adff; --gridline:#222a34; --gridline2:#303a46; --halo:#181d24;
}
.life-lab[data-theme="light"]{ color-scheme:light; }
.life-lab{
  all:initial; box-sizing:border-box; display:block; container-type:inline-size;
  background:var(--paper); color:var(--ink); font-family:var(--sans);
  font-size:15px; line-height:1.5; padding:14px; border-radius:10px; max-width:980px;
}
.life-lab *, .life-lab *::before, .life-lab *::after{ box-sizing:border-box; font-family:inherit; }
.life-lab h1, .life-lab h2, .life-lab h3, .life-lab p, .life-lab ul, .life-lab ol, .life-lab li, .life-lab table, .life-lab tr,
.life-lab th, .life-lab td, .life-lab details, .life-lab summary, .life-lab label, .life-lab header, .life-lab b{
  color:inherit; background:transparent; border:0; margin:0; padding:0; font-size:inherit; line-height:inherit;
  letter-spacing:normal; text-transform:none; text-align:left; box-shadow:none; max-width:none; text-indent:0;
}
.life-lab b{ font-weight:700; }
.life-lab .cl-head{ margin:0 0 12px; }
.life-lab .eyebrow{ font-family:var(--mono); font-size:11px; letter-spacing:.14em; text-transform:uppercase; color:var(--ink-soft); margin:0 0 4px; }
.life-lab .cl-head h1{ font-size:19px; margin:0; letter-spacing:-.01em; font-weight:650; line-height:1.3; color:var(--ink); }
.life-lab .cl-head p.caption{ margin:5px 0 0; color:var(--ink-soft); font-size:14px; max-width:68ch; }
.life-lab .card{ background:var(--card); border:1px solid var(--line); border-radius:10px; padding:10px 12px; min-width:0; }
.life-lab .card h2{ font-size:12px; font-family:var(--mono); letter-spacing:.1em; text-transform:uppercase; color:var(--ink-soft); margin:0 0 8px; font-weight:600; }
.life-lab .stack{ display:grid; gap:12px; }
.life-lab .panels{ display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:12px; align-items:start; }
.life-lab .col{ display:grid; gap:12px; min-width:0; }
@container (max-width:540px){ .life-lab .panels{ grid-template-columns:minmax(0,1fr); } }
.life-lab .btn{
  appearance:none; border:1px solid var(--line); background:var(--card); color:var(--ink);
  font-size:14px; line-height:1.2; padding:6px 10px; border-radius:7px; cursor:pointer; min-height:32px;
}
.life-lab .btn:hover{ border-color:var(--accent); }
.life-lab .btn:focus-visible, .life-lab input:focus-visible, .life-lab select:focus-visible, .life-lab summary:focus-visible, .life-lab canvas:focus-visible{ outline:2px solid var(--accent); outline-offset:1px; }
.life-lab .btn.primary{ background:var(--accent); color:#fff; border-color:var(--accent); }
.life-lab[data-theme="dark"] .btn.primary{ color:#11151a; }
@media (prefers-color-scheme: dark){ .life-lab:not([data-theme="light"]) .btn.primary{ color:#11151a; } }
.life-lab .btn.small{ font-size:13px; padding:4px 8px; min-height:28px; }
.life-lab .btn[aria-pressed="true"]{ background:var(--accent-soft); border-color:var(--accent); font-weight:600; }
.life-lab .btn:disabled{ opacity:.45; cursor:default; }
.life-lab .row{ display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
.life-lab .row + .row{ margin-top:8px; }
.life-lab .chk{ display:flex; gap:7px; align-items:center; font-size:14px; cursor:pointer; margin:4px 0; }
.life-lab .chk input{ width:16px; height:16px; margin:0; accent-color:var(--accent); }
.life-lab select{ font-size:15px; padding:5px 8px; border:1px solid var(--line); border-radius:7px; background:var(--card); color:var(--ink); max-width:100%; }
.life-lab .lbl{ font-size:14px; color:var(--ink-soft); }
.life-lab .muted{ color:var(--ink-soft); }
.life-lab .small{ font-size:13px; }
.life-lab .mono{ font-family:var(--mono); }
.life-lab p{ margin:0 0 8px; }
.life-lab .stats{ display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:6px; }
.life-lab .stat{ background:var(--accent-soft); border-radius:8px; padding:5px 8px; }
.life-lab .stat .k{ font-size:12px; color:var(--ink-soft); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.life-lab .stat .v{ font-size:18px; font-weight:650; font-family:var(--mono); }
.life-lab .verdict{ font-size:14px; border-left:3px solid var(--line); padding:4px 0 4px 9px; margin-top:8px; min-height:1.5em; }
.life-lab .verdict.good{ border-color:var(--good); }
.life-lab .verdict.warn{ border-color:var(--warn); }
.life-lab .chart{ display:block; width:100%; height:86px; margin-top:8px; }
.life-lab .slider{ display:grid; grid-template-columns:auto minmax(0,1fr); gap:2px 8px; align-items:center; font-size:13.5px; margin-top:8px; }
.life-lab .slider input[type=range]{ width:100%; accent-color:var(--accent); margin:6px 0; }
.life-lab details{ border-top:1px solid var(--line-soft); margin-top:10px; padding-top:6px; }
.life-lab summary{ cursor:pointer; font-size:14px; font-weight:600; }
.life-lab details > div{ font-size:14px; margin-top:6px; }
.life-lab ol.rules{ margin:4px 0 0 1.2em; padding:0; list-style:decimal; }
.life-lab ol.rules li{ margin:2px 0; padding-left:2px; }
.life-lab .legend{ display:flex; flex-wrap:wrap; gap:4px 12px; font-size:12.5px; color:var(--ink-soft); margin-top:4px; }
.life-lab .sw{ display:inline-block; width:12px; height:12px; border-radius:2px; vertical-align:-2px; margin-right:4px; }
.life-lab .hint{ font-size:12.5px; color:var(--ink-soft); margin-top:6px; }
.life-lab .feedback{ font-size:14px; margin-top:6px; }
.life-lab .feedback.good{ color:var(--good); }
.life-lab .feedback.warn{ color:var(--warn); }
.life-lab table.tbl{ border-collapse:collapse; width:100%; font-size:13.5px; margin-top:6px; }
.life-lab table.tbl th{ text-align:left; font-weight:600; color:var(--ink-soft); font-size:12px; border-bottom:1px solid var(--line); padding:3px 6px; }
.life-lab table.tbl td{ padding:3px 6px; border-bottom:1px solid var(--line-soft); font-family:var(--mono); }
.life-lab .board{ position:relative; width:100%; aspect-ratio:3 / 2; border:1px solid var(--line); border-radius:8px; overflow:hidden; background:var(--card); }
.life-lab .board canvas{ position:absolute; inset:0; width:100%; height:100%; display:block; touch-action:none; cursor:crosshair; }
.life-lab .board.move canvas{ cursor:move; }
.life-lab .board .tools{ position:absolute; top:6px; right:6px; display:flex; gap:4px; }
.life-lab .board .tools .btn{ min-height:30px; min-width:30px; padding:2px 8px; font-size:16px; background:color-mix(in srgb, var(--card) 88%, transparent); }
.life-lab .board .badge{ position:absolute; left:8px; top:6px; font-family:var(--mono); font-size:12.5px; padding:2px 7px; border-radius:6px;
  background:color-mix(in srgb, var(--card) 85%, transparent); color:var(--ink-soft); pointer-events:none; }
@media (pointer:coarse){
  .life-lab .btn{ min-height:40px; }
  .life-lab .btn.small{ min-height:36px; }
  .life-lab .board .tools .btn{ min-height:38px; min-width:38px; }
}
.life-lab, .life-lab *{ -webkit-tap-highlight-color:transparent; }
`;

/* ===================================================================
   6. Mounting, settings, and iframe sizing (as in cube-lab.js)
   =================================================================== */
const claimed = el => el.classList.contains(ROOT) || el.hasAttribute('data-emm-claimed');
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
    break;
  }
  const p = script.parentElement;
  if (p && looksLikeSlate(p) && !claimed(p)) return p;
  return null;
}
function idCandidates(mount){
  const ids = [];
  if (mount && mount.getAttribute('data-life-lab')) ids.push(mount.getAttribute('data-life-lab'));
  if (mount && mount.id){ ids.push(mount.id.replace(/-slate$/, '')); ids.push(mount.id); }
  try { if (window.frameElement && window.frameElement.id) ids.push(window.frameElement.id); } catch (_) {}
  const q = new URLSearchParams(location.search);
  if (q.get('config')) ids.push(q.get('config'));
  return ids;
}
function lookupConfig(mount){
  const tables = [window.LIFE_LAB_CONFIGS || {}, BUILTIN_CONFIGS];
  for (const raw of idCandidates(mount)){
    const forms = [raw, raw.replace(/_.*$/, '')];
    forms.slice().forEach(f => forms.push(f.replace(/^(life-lab-|life-)/, '')));
    for (const f of forms) for (const t of tables) if (t[f]) return t[f];
  }
  return {};
}
function readConfig(mount){
  let fromData = {};
  const raw = mount && mount.getAttribute('data-life-lab-config');
  if (raw){ try { fromData = JSON.parse(raw); } catch (_) {} }
  let fromQueue = {};
  if (Array.isArray(window.LIFE_LAB_QUEUE) && window.LIFE_LAB_QUEUE.length) fromQueue = window.LIFE_LAB_QUEUE.shift() || {};
  const q = new URLSearchParams(location.search);
  const fromQuery = {};
  q.forEach((v, k) => { if (k in DEFAULTS) fromQuery[k] = v; });
  const cfg = Object.assign({}, DEFAULTS, fromQuery, window.LIFE_LAB_CONFIG || {}, lookupConfig(mount), fromQueue, fromData);
  Object.keys(cfg).forEach(k => { cfg[k] = String(cfg[k]); });
  return cfg;
}
function injectStyleOnce(){
  if (document.head.querySelector('style[data-life-lab-style]')) return;
  const st = document.createElement('style');
  st.setAttribute('data-life-lab-style', '');
  st.textContent = CSS;
  document.head.appendChild(st);
}
function ensureViewportMeta(){
  if (document.querySelector('meta[name="viewport"]')) return;
  const m = document.createElement('meta');
  m.name = 'viewport'; m.content = 'width=device-width, initial-scale=1';
  document.head.insertBefore(m, document.head.firstChild);
}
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
const cssVar = (el, name, d) => getComputedStyle(el).getPropertyValue(name).trim() || d;

/* ===================================================================
   7. The widget
   =================================================================== */
function buildLife(lab, cfg){
  const S = {
    live: new Set(), start: new Set(), gen: 0,
    hist: [], pops: [], seen: new Map(), verdict: null, died: -1,
    view: { x: 0, y: 0, cell: 20 },
    playing: false, speed: Math.max(1, Math.min(60, parseFloat(cfg.speed) || 4)),
    tool: 'draw', counts: bool(cfg.counts), next: bool(cfg.next), grid: bool(cfg.grid), follow: bool(cfg.follow),
    predict: bool(cfg.predict), pred: new Set(), result: null,
    challenge: cfg.challenge, chk: null
  };
  const HIST_MAX = 2000;

  /* ---- header ---- */
  if (cfg.title || cfg.caption){
    const hd = h('header', { class:'cl-head' });
    hd.append(h('p', { class:'eyebrow', text: cfg.eyebrow || 'Life Lab' }));
    if (cfg.title) hd.append(h('h1', { text: cfg.title }));
    if (cfg.caption) hd.append(h('p', { class:'caption', text: cfg.caption }));
    lab.append(hd);
  }

  /* ---- board ---- */
  const canvas = h('canvas', { role:'img', tabindex:'0', 'aria-label':'Game of Life board' });
  const badge = h('div', { class:'badge' });
  const board = h('div', { class:'board' }, [canvas, badge,
    h('div', { class:'tools' }, [
      btn('+', () => zoomBy(1.4), 'small'), btn('\u2212', () => zoomBy(1 / 1.4), 'small'), btn('Fit', () => { fit(true); draw(); }, 'small')])]);
  const ctx = canvas.getContext('2d');
  let cw = 0, ch = 0, dpr = 1;

  /* ---- controls ---- */
  const bPlay = btn('\u25b6 Play', () => setPlaying(!S.playing), 'primary');
  const bStep = btn('Step \u25b6', () => { pause(); advance(1); }, '');
  const b10 = btn('+10', () => { pause(); advance(10); }, 'small');
  const b100 = btn('+100', () => { pause(); advance(100); }, 'small');
  const bBack = btn('\u25c0', () => { pause(); back(); }, '');
  bBack.title = 'Back one generation'; bBack.setAttribute('aria-label', 'Back one generation');
  const bReset = btn('Back to start', () => { pause(); restart(); }, 'small');
  const bClear = btn('Clear', () => { pause(); S.live = new Set(); S.pred = new Set(); S.result = null; commitStart(); fit(); draw(); }, 'small');
  const speed = h('input', { type:'range', min:'1', max:'60', step:'1', 'aria-label':'Speed' });
  speed.value = S.speed;
  const speedLbl = h('span', { class:'mono' });
  speed.addEventListener('input', () => { S.speed = +speed.value; speedLbl.textContent = S.speed + '/s'; });
  speedLbl.textContent = S.speed + '/s';
  const bDraw = btn('\u270e Draw', () => setTool('draw'), 'small');
  const bMove = btn('\u2725 Move', () => setTool('move'), 'small');
  let presetSel = null;
  const presetKeys = cfg.presets === 'none' ? [] : (cfg.presets === 'all' ? PRESET_ORDER : cfg.presets.split(',').map(s => s.trim()).filter(k => PATTERNS[k]));
  if (presetKeys.length){
    presetSel = h('select', { 'aria-label':'Load a pattern' });
    presetSel.append(h('option', { value:'' }, 'Load a pattern\u2026'));
    const book = presetKeys.filter(k => PATTERNS[k].book), more = presetKeys.filter(k => !PATTERNS[k].book);
    const grp = (label, keys) => { if (!keys.length) return; const g = h('optgroup', { label: label }); keys.forEach(k => g.append(h('option', { value:k }, PATTERNS[k].name))); presetSel.append(g); };
    grp('From Section 8.3', book); grp('More patterns', more);
    presetSel.addEventListener('change', () => { if (presetSel.value) load(presetSel.value); presetSel.value = ''; });
  }
  const followChk = check('Keep the pattern in view', S.follow, v => { S.follow = v; if (v){ keepInView(); draw(); } });
  const ctlCard = h('div', { class:'card' }, [h('h2', null, 'Controls'),
    h('div', { class:'row' }, [bPlay, bBack, bStep, b10, b100]),
    h('div', { class:'slider' }, [h('span', null, ['Speed ', speedLbl]), speed]),
    h('div', { class:'row' }, [h('span', { class:'lbl' }, 'Tool:'), bDraw, bMove]),
    h('div', { class:'row' }, [bReset, bClear, presetSel]),
    followChk,
    h('p', { class:'hint' }, 'Click or drag on the board to turn cells on and off. Move: drag with the Move tool (or Shift-drag); zoom with + and \u2212, a pinch, or Ctrl+scroll.')]);

  /* ---- what's happening ---- */
  const stGen = h('div', { class:'v' }), stPop = h('div', { class:'v' }), stStart = h('div', { class:'v' });
  const stat = (k, v) => h('div', { class:'stat' }, [h('div', { class:'k' }, k), v]);
  const verdict = h('div', { class:'verdict' });
  const chart = h('canvas', { class:'chart', 'aria-label':'Population by generation' });
  const legend = h('div', { class:'legend' });
  const showCard = h('div', { class:'card' }, [h('h2', null, 'What\u2019s happening'),
    h('div', { class:'stats' }, [stat('Generation', stGen), stat('Alive', stPop), stat('At start', stStart)]),
    verdict, chart,
    check('Neighbor counts', S.counts, v => { S.counts = v; draw(); }),
    check('Show what happens next', S.next, v => { S.next = v; draw(); }),
    check('Grid lines', S.grid, v => { S.grid = v; draw(); }),
    legend,
    h('details', null, [h('summary', null, 'The rules'), h('div', null, h('ol', { class:'rules' }, [
      h('li', null, 'A live cell with fewer than two live neighbors dies (underpopulation).'),
      h('li', null, 'A live cell with two or three live neighbors lives on.'),
      h('li', null, 'A live cell with more than three live neighbors dies (overpopulation).'),
      h('li', null, 'A dead cell with exactly three live neighbors comes alive (reproduction).')]))])]);

  /* ---- predict ---- */
  const predOut = h('div');
  const bCheck = btn('Check my prediction', () => checkPrediction(), 'primary small');
  const bCopy = btn('Start from the current pattern', () => { S.pred = new Set(S.live); S.result = null; draw(); updateText(); }, 'small');
  const bWipe = btn('Clear my marks', () => { S.pred = new Set(); S.result = null; draw(); updateText(); }, 'small');
  const predBody = h('div', null, [
    h('p', { class:'small' }, 'While Predict is on, clicking the board marks the cells you think will be alive in the next generation. Then check.'),
    h('div', { class:'row' }, [bCheck, bCopy, bWipe]), predOut]);
  const predChk = check('Predict the next generation', S.predict, v => { S.predict = v; S.result = null; if (v) pause(); draw(); updateText(); });
  const predCard = h('div', { class:'card' }, [h('h2', null, 'Predict'), predChk, predBody]);

  /* ---- challenge (Exercises 2 and 3) ---- */
  let chCard = null, chOut = null;
  if (S.challenge === 'dies' || S.challenge === 'explosion'){
    chOut = h('div');
    chCard = h('div', { class:'card' }, [h('h2', null, S.challenge === 'dies' ? 'Exercise 2' : 'Exercise 3'),
      h('p', { class:'small' }, S.challenge === 'dies' ?
        'Goal: at least 4 live cells at the start, and everything is gone after the third generation.' :
        'Goal: at most 10 live cells at the start, and the population explodes.'),
      h('div', { class:'row' }, btn('Check my starting pattern', () => runChallenge(), 'primary small')), chOut]);
  }

  lab.append(h('div', { class:'stack' }, [board,
    h('div', { class:'panels' }, [h('div', { class:'col' }, [ctlCard, chCard]), h('div', { class:'col' }, [showCard, predCard])])]));

  /* ---- generations, history, and what the pattern is doing ---- */
  function record(){
    const sg = signature(S.live);
    const prev = S.seen.get(sg.id);
    if (S.live.size === 0){
      if (S.died < 0 && S.gen > 0) S.died = S.gen;
    } else if (prev){
      const p = S.gen - prev.gen, dx = sg.x - prev.x, dy = sg.y - prev.y;
      S.verdict = { p: p, dx: dx, dy: dy, since: prev.gen };
    }
    S.seen.set(sg.id, { gen: S.gen, x: sg.x, y: sg.y });
    S.pops[S.gen] = S.live.size;
  }
  function commitStart(){
    S.start = new Set(S.live);
    S.gen = 0; S.hist = []; S.pops = []; S.seen = new Map(); S.verdict = null; S.died = -1;
    S.chk = null;
    record();
    updateText();
  }
  function advance(n){
    for (let i = 0; i < n; i++){
      S.hist.push(Array.from(S.live));
      if (S.hist.length > HIST_MAX) S.hist.shift();
      S.live = nextGen(S.live);
      S.gen++;
      record();
      if (!S.live.size) break;
    }
    if (S.result && n) S.result = null;
    if (S.follow) keepInView();
    draw(); updateText();
  }
  function back(){
    if (!S.hist.length || S.gen === 0) return;
    S.live = new Set(S.hist.pop());
    S.seen.forEach((v, k) => { if (v.gen >= S.gen) S.seen.delete(k); });
    S.pops.length = S.gen;
    S.gen--;
    if (S.died > S.gen) S.died = -1;
    if (S.verdict && S.verdict.since + S.verdict.p > S.gen) S.verdict = null;
    S.result = null;
    if (S.follow) keepInView();
    draw(); updateText();
  }
  function restart(){
    S.live = new Set(S.start);
    S.result = null;
    commitStart();
    fit(); draw(); updateText();
  }
  function load(name){
    pause();
    S.live = patternSet(name);
    S.pred = new Set(); S.result = null;
    commitStart();
    fit(); draw();
  }

  /* ---- play ---- */
  let raf = 0, lastT = 0, acc = 0;
  function setPlaying(on){
    S.playing = on;
    bPlay.textContent = on ? '\u275a\u275a Pause' : '\u25b6 Play';
    if (on){
      if (S.predict){ S.predict = false; predChk.input.checked = false; S.result = null; updateText(); }
      if (!S.live.size) { S.playing = false; bPlay.textContent = '\u25b6 Play'; return; }
      lastT = performance.now(); acc = 0;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    } else cancelAnimationFrame(raf);
  }
  function pause(){ if (S.playing) setPlaying(false); }
  function tick(t){
    if (!S.playing) return;
    acc += (t - lastT) / 1000 * S.speed; lastT = t;
    let n = Math.floor(acc);
    if (n > 0){
      acc -= n; n = Math.min(n, 8);
      advance(n);
      if (!S.live.size){ setPlaying(false); return; }
    }
    raf = requestAnimationFrame(tick);
  }

  /* ---- view ---- */
  function resize(){
    const r = board.getBoundingClientRect();
    const w = Math.round(r.width), hh = Math.round(r.height);
    const d = Math.min(2, window.devicePixelRatio || 1);
    if (w < 4 || hh < 4 || (w === cw && hh === ch && d === dpr)) return;
    const first = !cw;
    cw = w; ch = hh; dpr = d;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(hh * dpr);
    chart.width = Math.round(chart.getBoundingClientRect().width * dpr) || 300;
    chart.height = Math.round(86 * dpr);
    if (first) fit();
    draw(); drawChart();
  }
  const visibleCells = () => ({ w: cw / S.view.cell, h: ch / S.view.cell });
  function fit(force){
    if (!cw) return;
    const bb = bbox(S.live.size ? S.live : S.start);
    const fixed = parseFloat(cfg.cell);
    if (!bb){ S.view.x = 0.5; S.view.y = 0.5; if (fixed > 0) S.view.cell = fixed; return; }
    const bw = bb.x1 - bb.x0 + 1, bh = bb.y1 - bb.y0 + 1;
    S.view.x = (bb.x0 + bb.x1 + 1) / 2; S.view.y = (bb.y0 + bb.y1 + 1) / 2;
    if (fixed > 0 && !force){ S.view.cell = fixed; return; }
    const pad = Math.max(6, Math.round(Math.max(bw, bh) * 0.25));
    S.view.cell = Math.max(2, Math.min(34, Math.floor(Math.min(cw / (bw + 2 * pad), ch / (bh + 2 * pad)))));
  }
  function keepInView(){
    const bb = bbox(S.live);
    if (!bb) return;
    const v = visibleCells();
    const vx0 = S.view.x - v.w / 2, vy0 = S.view.y - v.h / 2;
    const m = 1;
    if (bb.x0 >= vx0 + m && bb.x1 + 1 <= vx0 + v.w - m && bb.y0 >= vy0 + m && bb.y1 + 1 <= vy0 + v.h - m) return;
    const bw = bb.x1 - bb.x0 + 1, bh = bb.y1 - bb.y0 + 1;
    if (bw + 4 > v.w || bh + 4 > v.h){
      S.view.cell = Math.max(2, Math.floor(Math.min(cw / (bw + 8), ch / (bh + 8))));
    }
    S.view.x = (bb.x0 + bb.x1 + 1) / 2; S.view.y = (bb.y0 + bb.y1 + 1) / 2;
  }
  function zoomBy(f, px, py){
    const c0 = S.view.cell, c1 = Math.max(2, Math.min(60, c0 * f));
    if (px != null){
      const wx = S.view.x + (px - cw / 2) / c0, wy = S.view.y + (py - ch / 2) / c0;
      S.view.x = wx - (px - cw / 2) / c1; S.view.y = wy - (py - ch / 2) / c1;
    }
    S.view.cell = c1;
    stopFollow();
    draw();
  }
  function stopFollow(){ if (S.follow){ S.follow = false; followChk.input.checked = false; } }
  function setTool(t){
    S.tool = t;
    bDraw.setAttribute('aria-pressed', t === 'draw' ? 'true' : 'false');
    bMove.setAttribute('aria-pressed', t === 'move' ? 'true' : 'false');
    board.classList.toggle('move', t === 'move');
  }

  /* ---- drawing the board ---- */
  function draw(){
    if (!cw) return;
    const el = lab;
    const cell = S.view.cell;
    const C = { card: cssVar(el, '--card', '#fff'), cell: cssVar(el, '--cell', '#3b8ed0'), grid: cssVar(el, '--gridline', '#e8ecf1'),
      grid2: cssVar(el, '--gridline2', '#d3dae3'), ink: cssVar(el, '--ink', '#10151b'), soft: cssVar(el, '--ink-soft', '#5c6874'),
      born: cssVar(el, '--born', '#1f9d55'), dies: cssVar(el, '--dies', '#d1342f'), guess: cssVar(el, '--guess', '#4b3fbf'),
      warn: cssVar(el, '--warn', '#b4530d'), good: cssVar(el, '--good', '#0f7a52') };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.card; ctx.fillRect(0, 0, cw, ch);
    const ox = cw / 2 - S.view.x * cell, oy = ch / 2 - S.view.y * cell;     /* screen position of cell (0,0) */
    const x0 = Math.floor(-ox / cell) - 1, x1 = Math.ceil((cw - ox) / cell) + 1;
    const y0 = Math.floor(-oy / cell) - 1, y1 = Math.ceil((ch - oy) / cell) + 1;
    const inView = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    if (S.grid && cell >= 6){
      ctx.lineWidth = 1;
      for (const pass of [0, 1]){
        ctx.strokeStyle = pass ? C.grid2 : C.grid;
        ctx.beginPath();
        for (let x = x0; x <= x1; x++){ if ((x % 5 === 0) !== !!pass) continue; const X = Math.round(ox + x * cell) + 0.5; ctx.moveTo(X, 0); ctx.lineTo(X, ch); }
        for (let y = y0; y <= y1; y++){ if ((y % 5 === 0) !== !!pass) continue; const Y = Math.round(oy + y * cell) + 0.5; ctx.moveTo(0, Y); ctx.lineTo(cw, Y); }
        ctx.stroke();
      }
    }
    const gap = cell >= 8 ? 1 : 0;
    const rect = (x, y, inset) => [ox + x * cell + inset, oy + y * cell + inset, cell - 2 * inset, cell - 2 * inset];
    ctx.fillStyle = C.cell;
    S.live.forEach(k => { const x = kx(k), y = ky(k); if (inView(x, y)){ const r = rect(x, y, gap); ctx.fillRect(r[0], r[1], r[2], r[3]); } });

    let counts = null, nxt = null;
    if (S.next && !S.predict){
      nxt = nextGen(S.live);
      ctx.lineWidth = Math.max(1.5, cell * 0.09);
      S.live.forEach(k => {
        if (nxt.has(k)) return;
        const x = kx(k), y = ky(k); if (!inView(x, y)) return;
        const r = rect(x, y, cell * 0.22);
        ctx.strokeStyle = C.dies; ctx.beginPath(); ctx.moveTo(r[0], r[1]); ctx.lineTo(r[0] + r[2], r[1] + r[3]); ctx.moveTo(r[0] + r[2], r[1]); ctx.lineTo(r[0], r[1] + r[3]); ctx.stroke();
      });
      ctx.setLineDash([Math.max(2, cell * 0.15), Math.max(2, cell * 0.12)]);
      nxt.forEach(k => {
        if (S.live.has(k)) return;
        const x = kx(k), y = ky(k); if (!inView(x, y)) return;
        const r = rect(x, y, Math.max(1.5, cell * 0.12));
        ctx.strokeStyle = C.born; ctx.strokeRect(r[0], r[1], r[2], r[3]);
      });
      ctx.setLineDash([]);
    }
    if (S.counts && cell >= 14){
      counts = neighborCounts(S.live);
      ctx.font = '600 ' + Math.round(Math.min(16, cell * 0.5)) + 'px ' + cssVar(el, '--mono', 'monospace');
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      counts.forEach((c, k) => {
        const x = kx(k), y = ky(k); if (!inView(x, y)) return;
        const alive = S.live.has(k);
        ctx.fillStyle = alive ? '#ffffff' : (c === 3 ? C.born : C.soft);
        ctx.fillText(String(c), ox + (x + 0.5) * cell, oy + (y + 0.5) * cell + 0.5);
      });
      ctx.fillStyle = '#ffffff';
      S.live.forEach(k => { if (!counts.has(k)){ const x = kx(k), y = ky(k); if (inView(x, y)) ctx.fillText('0', ox + (x + 0.5) * cell, oy + (y + 0.5) * cell + 0.5); } });
    }
    if (S.predict){
      ctx.lineWidth = Math.max(2, cell * 0.12);
      if (S.result){
        const R = S.result;
        R.right.forEach(k => { const x = kx(k), y = ky(k); if (!inView(x, y)) return; const r = rect(x, y, Math.max(1.5, cell * 0.08)); ctx.strokeStyle = C.good; ctx.strokeRect(r[0], r[1], r[2], r[3]); });
        ctx.setLineDash([Math.max(2, cell * 0.16), Math.max(2, cell * 0.1)]);
        R.missed.forEach(k => { const x = kx(k), y = ky(k); if (!inView(x, y)) return; const r = rect(x, y, Math.max(1.5, cell * 0.08)); ctx.strokeStyle = C.warn; ctx.strokeRect(r[0], r[1], r[2], r[3]); });
        ctx.setLineDash([]);
        R.extra.forEach(k => {
          const x = kx(k), y = ky(k); if (!inView(x, y)) return;
          const r = rect(x, y, cell * 0.24);
          ctx.strokeStyle = C.dies; ctx.beginPath(); ctx.moveTo(r[0], r[1]); ctx.lineTo(r[0] + r[2], r[1] + r[3]); ctx.moveTo(r[0] + r[2], r[1]); ctx.lineTo(r[0], r[1] + r[3]); ctx.stroke();
        });
      } else {
        S.pred.forEach(k => {
          const x = kx(k), y = ky(k); if (!inView(x, y)) return;
          const r = rect(x, y, Math.max(2, cell * 0.14));
          ctx.strokeStyle = C.guess; ctx.strokeRect(r[0], r[1], r[2], r[3]);
          ctx.globalAlpha = 0.18; ctx.fillStyle = C.guess; ctx.fillRect(r[0], r[1], r[2], r[3]); ctx.globalAlpha = 1;
        });
      }
    }
    badge.textContent = 'Generation ' + fmtInt(S.gen);
    legend.textContent = '';
    const sw = (color, dashed, text) => h('span', null, [h('span', { class:'sw', style: dashed ? 'border:2px dashed ' + color : 'background:' + color }), text]);
    if (S.next && !S.predict) legend.append(sw(C.born, true, 'will be born'), h('span', { style:'color:' + C.dies }, '\u2715 will die'));
    if (S.next && S.predict) legend.append(h('span', null, 'The preview of births and deaths is hidden while you predict.'));
    if (S.counts && cell < 14) legend.append(h('span', null, 'Zoom in to see neighbor counts.'));
  }

  function drawChart(){
    const c = chart.getContext('2d');
    const W = chart.width / dpr, H = chart.height / dpr;
    if (!W) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const el = lab;
    const pops = S.pops.slice(0, S.gen + 1);
    const n = pops.length;
    const maxP = Math.max(1, Math.max.apply(null, pops));
    c.strokeStyle = cssVar(el, '--line', '#d6dce4'); c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, H - 14.5); c.lineTo(W, H - 14.5); c.stroke();
    c.font = '11px ' + cssVar(el, '--sans', 'sans-serif'); c.fillStyle = cssVar(el, '--ink-soft', '#5c6874');
    c.textBaseline = 'top'; c.textAlign = 'left';
    c.fillText('alive (max ' + fmtInt(maxP) + ')', 2, 0);
    c.textAlign = 'right'; c.textBaseline = 'bottom';
    c.fillText('generation ' + fmtInt(S.gen), W - 2, H);
    if (n < 1) return;
    const span = Math.max(10, n - 1);
    const X = i => 2 + (W - 4) * i / span, Y = p => (H - 16) - (H - 32) * p / maxP;
    c.strokeStyle = cssVar(el, '--cell', '#3b8ed0'); c.lineWidth = 1.8; c.lineJoin = 'round';
    c.beginPath();
    const stride = Math.max(1, Math.floor(n / (W * 2)));
    for (let i = 0; i < n; i += stride) i ? c.lineTo(X(i), Y(pops[i])) : c.moveTo(X(i), Y(pops[i]));
    c.lineTo(X(n - 1), Y(pops[n - 1]));
    c.stroke();
    c.fillStyle = cssVar(el, '--cell', '#3b8ed0');
    c.beginPath(); c.arc(X(n - 1), Y(pops[n - 1]), 3, 0, 2 * Math.PI); c.fill();
  }

  /* ---- text ---- */
  function describeMove(dx, dy, p){
    const ax = Math.abs(dx), ay = Math.abs(dy);
    const dir = (dy < 0 ? 'up' : dy > 0 ? 'down' : '') + (dx && dy ? ' and ' : '') + (dx < 0 ? 'left' : dx > 0 ? 'right' : '');
    let how;
    if (ax && ay && ax === ay) how = ax + (ax === 1 ? ' cell' : ' cells') + ' diagonally (' + dir + ')';
    else if (ax && ay) how = ax + ' across and ' + ay + ' ' + (dy < 0 ? 'up' : 'down');
    else how = (ax || ay) + ((ax || ay) === 1 ? ' cell ' : ' cells ') + dir;
    return 'Spaceship! Every ' + p + ' generations the same shape comes back, moved ' + how + '.';
  }
  function updateText(){
    stGen.textContent = fmtInt(S.gen);
    stPop.textContent = fmtInt(S.live.size);
    stStart.textContent = fmtInt(S.start.size);
    bBack.disabled = !S.hist.length || S.gen === 0;
    let v = '', cls = '';
    if (S.died >= 0 && !S.live.size){ v = 'Everything died out at generation ' + fmtInt(S.died) + '.'; cls = 'warn'; }
    else if (!S.live.size && S.gen === 0){ v = 'The board is empty. Click cells to bring them to life, or load a pattern.'; }
    else if (S.verdict){
      const V = S.verdict;
      if (V.dx || V.dy) v = describeMove(V.dx, V.dy, V.p);
      else if (V.p === 1) v = 'Still life: nothing has changed since generation ' + fmtInt(V.since) + '.';
      else v = 'Oscillator: the pattern repeats every ' + V.p + ' generations' + (V.since > 0 ? ' (from generation ' + fmtInt(V.since) + ' on)' : '') + '.';
      cls = 'good';
    } else if (S.gen === 0) v = 'Press Step or Play to see what happens.';
    else v = 'Still changing\u2026';
    verdict.textContent = v;
    verdict.className = 'verdict' + (cls ? ' ' + cls : '');
    predBody.style.display = S.predict ? '' : 'none';
    predOut.textContent = '';
    if (S.predict){
      bCheck.disabled = !!S.result;
      if (S.result){
        const R = S.result, total = S.live.size;
        const perfect = !R.missed.size && !R.extra.size;
        predOut.append(h('p', { class:'feedback ' + (perfect ? 'good' : 'warn') }, perfect ?
          'Perfect! You predicted all ' + total + ' live cells of generation ' + S.gen + '.' :
          'You marked ' + R.right.size + ' of the ' + total + ' live cells correctly' +
            (R.missed.size ? ', missed ' + R.missed.size : '') + (R.extra.size ? ', and marked ' + R.extra.size + ' that are dead' : '') + '.'));
        predOut.append(h('div', { class:'legend' }, [
          h('span', null, [h('span', { class:'sw', style:'border:2px solid ' + cssVar(lab, '--good', '#0f7a52') }), 'correct']),
          h('span', null, [h('span', { class:'sw', style:'border:2px dashed ' + cssVar(lab, '--warn', '#b4530d') }), 'missed']),
          h('span', null, ['\u2715 marked, but dead'])]));
        predOut.append(h('div', { class:'row', style:'margin-top:8px' }, btn('Predict the next one', () => { S.pred = new Set(); S.result = null; draw(); updateText(); }, 'small primary')));
      } else {
        predOut.append(h('p', { class:'hint' }, 'Marked: ' + S.pred.size + (S.pred.size === 1 ? ' cell' : ' cells') + ' for generation ' + (S.gen + 1) + '.'));
      }
    }
    if (chOut) renderChallenge();
    drawChart();
  }
  function checkPrediction(){
    S.pred = new Set(S.pred);
    advance(1);
    const R = { right: new Set(), missed: new Set(), extra: new Set() };
    S.live.forEach(k => (S.pred.has(k) ? R.right : R.missed).add(k));
    S.pred.forEach(k => { if (!S.live.has(k)) R.extra.add(k); });
    S.result = R;
    draw(); updateText();
  }

  /* ---- Exercises 2 and 3 ---- */
  function runChallenge(){
    const gens = S.challenge === 'dies' ? 8 : 400;
    let s = new Set(S.start);
    const pops = [s.size];
    let maxP = s.size, maxAt = 0, died = s.size ? -1 : 0;
    for (let g = 1; g <= gens && s.size && s.size < 20000; g++){
      s = nextGen(s);
      pops.push(s.size);
      if (s.size > maxP){ maxP = s.size; maxAt = g; }
      if (!s.size && died < 0) died = g;
    }
    S.chk = { pops: pops, maxP: maxP, maxAt: maxAt, died: died, n: S.start.size, gens: pops.length - 1 };
    renderChallenge();
  }
  function renderChallenge(){
    chOut.textContent = '';
    const n = S.start.size;
    const ok = S.challenge === 'dies' ? n >= 4 : (n > 0 && n <= 10);
    chOut.append(h('p', { class:'feedback ' + (ok ? 'good' : 'warn') },
      'Live cells at the start: ' + n + (S.challenge === 'dies' ? (ok ? ' \u2713' : ' (you need at least 4)') : (n > 10 ? ' (at most 10, please)' : (ok ? ' \u2713' : '')))));
    const K = S.chk;
    if (!K || K.n !== n) return;
    if (S.challenge === 'dies'){
      const t = h('table', { class:'tbl' });
      t.innerHTML = '<tr><th>generation</th>' + K.pops.slice(0, 7).map((_, g) => '<th>' + g + '</th>').join('') + '</tr>' +
        '<tr><td>alive</td>' + K.pops.slice(0, 7).map(p => '<td>' + p + '</td>').join('') + '</tr>';
      chOut.append(t);
      chOut.append(h('p', { class:'feedback' }, K.died >= 0 ?
        'Your pattern dies out at generation ' + K.died + ': generation ' + (K.died - 1) + ' is its last generation with live cells.' :
        'Your pattern is still alive after ' + K.gens + ' generations.'));
    } else {
      chOut.append(h('p', { class:'feedback' }, K.died >= 0 ?
        'Your pattern dies out at generation ' + K.died + '.' :
        'After ' + fmtInt(K.gens) + ' generations: ' + fmtInt(K.pops[K.gens]) + ' cells alive. Largest population: ' + fmtInt(K.maxP) + ' (generation ' + fmtInt(K.maxAt) + ').'));
      if (K.died < 0 && n) chOut.append(h('p', { class:'hint' }, 'Run it (+100 a few times) and watch the population graph. Is it still growing, or has it settled down?'));
    }
  }

  /* ---- pointer: draw / mark cells, pan, pinch ---- */
  const pts = new Map();
  let g = null;
  const pos = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const cellAt = p => [Math.floor(S.view.x + (p[0] - cw / 2) / S.view.cell), Math.floor(S.view.y + (p[1] - ch / 2) / S.view.cell)];
  function paint(c){
    const target = S.predict ? S.pred : S.live, k = key(c[0], c[1]);
    if (g.value) target.add(k); else target.delete(k);
  }
  function paintLine(a, b){
    let [x, y] = a; const [x1, y1] = b;
    const dx = Math.abs(x1 - x), dy = -Math.abs(y1 - y), sx = x < x1 ? 1 : -1, sy = y < y1 ? 1 : -1;
    let err = dx + dy;
    for (let guard = 0; guard < 4000; guard++){
      paint([x, y]);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy){ err += dy; x += sx; }
      if (e2 <= dx){ err += dx; y += sy; }
    }
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    const p = pos(e);
    pts.set(e.pointerId, p);
    if (pts.size === 2){
      if (g && g.type === 'paint' && g.changed) finishPaint();
      const a = Array.from(pts.values());
      g = { type:'pinch', d: Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]), mid: [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2] };
    } else if (S.tool === 'move' || e.shiftKey || e.button === 1){
      g = { type:'pan', last: p };
    } else {
      if (S.predict && S.result){ S.result = null; S.pred = new Set(); }
      pause();
      const c = cellAt(p);
      const target = S.predict ? S.pred : S.live;
      g = { type:'paint', value: !target.has(key(c[0], c[1])), last: c, changed: true };
      paint(c);
      draw();
    }
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId) || !g) return;
    const p = pos(e);
    pts.set(e.pointerId, p);
    if (g.type === 'paint'){
      const c = cellAt(p);
      if (c[0] !== g.last[0] || c[1] !== g.last[1]){ paintLine(g.last, c); g.last = c; draw(); }
    } else if (g.type === 'pan'){
      S.view.x -= (p[0] - g.last[0]) / S.view.cell; S.view.y -= (p[1] - g.last[1]) / S.view.cell;
      g.last = p; stopFollow(); draw();
    } else if (g.type === 'pinch' && pts.size >= 2){
      const a = Array.from(pts.values());
      const d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]);
      const mid = [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2];
      S.view.x -= (mid[0] - g.mid[0]) / S.view.cell; S.view.y -= (mid[1] - g.mid[1]) / S.view.cell;
      if (g.d > 10 && d > 10) zoomBy(d / g.d, mid[0], mid[1]);
      g.d = d; g.mid = mid; stopFollow(); draw();
    }
  });
  function finishPaint(){
    if (S.predict){ updateText(); }
    else { const keepPred = S.pred; commitStart(); S.pred = keepPred; }
    draw();
  }
  const end = e => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (g && g.type === 'paint' && pts.size === 0) finishPaint();
    if (pts.size === 0) g = null;
    else if (g && g.type === 'pinch') g = { type:'pan', last: Array.from(pts.values())[0] };
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    const p = pos(e);
    zoomBy(Math.exp(-Math.max(-1, Math.min(1, e.deltaY * 0.01))), p[0], p[1]);
  }, { passive:false });
  canvas.addEventListener('keydown', e => {
    if (e.key === ' '){ e.preventDefault(); setPlaying(!S.playing); }
    else if (e.key === 'ArrowRight'){ e.preventDefault(); pause(); advance(1); }
    else if (e.key === 'ArrowLeft'){ e.preventDefault(); pause(); back(); }
  });

  /* ---- go ---- */
  setTool('draw');
  if (cfg.pattern && PATTERNS[cfg.pattern]) S.live = patternSet(cfg.pattern);
  commitStart();
  if (window.ResizeObserver) new ResizeObserver(resize).observe(board); else window.addEventListener('resize', resize);
  requestAnimationFrame(resize);
  updateText();
  /* for tests and for instructors poking at it from the console */
  lab.lifeLab = { state: S, advance: advance, back: back, load: load, nextGen: nextGen, key: key, checkPrediction: checkPrediction,
                  runChallenge: runChallenge, commitStart: commitStart, draw: draw };
}

/* ===================================================================
   8. Build and mount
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
  try { buildLife(mount, cfg); }
  catch (err){
    mount.append(h('p', { style:'color:#b3261e' }, 'Life Lab could not start: ' + (err && err.message)));
    if (window.console) console.error(err);
  }
  if (inIframeSlate) keepFrameSized(mount);
}
function boot(){
  const own = findSlate();
  if (own) build(own, true);
  const tagged = Array.from(document.querySelectorAll('[data-life-lab]')).filter(el => el.tagName !== 'STYLE' && el.tagName !== 'SCRIPT' && !claimed(el));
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