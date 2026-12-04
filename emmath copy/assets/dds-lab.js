/* =========================================================================
   DDS Lab: discrete dynamical systems widgets for Section 4.2 of
   "Explorations in Modern Mathematics" (emmath.org, sec-dds)

   Two widgets in one file:
     Predator\u2013Prey Lab   Definition 4.2.2, Exploration 4.2.3, Activity 4.2.4
     SIR Lab             Definition 4.2.5, Activities 4.2.6\u20134.2.8, Exploration 4.2.9

   PreTeXt (same pattern as cube-lab.js):

     <interactive xml:id="dds-predprey-activity" platform="javascript"
                  source="interactives/dds-lab.js" aspect="1:1" width="100%">
       <slate xml:id="dds-predprey-activity-slate" surface="div"/>
     </interactive>

   The xml:id picks the starting setup (see BUILTIN_CONFIGS). Other ways to
   configure an instance: a data-dds-lab="sir" or data-dds-lab='{"model":"sir"}'
   attribute on the mount div, window.DDS_LAB_QUEUE (one object per instance,
   in page order), or ?dds=sir-activity on a standalone page. See README.md.

   Sizing follows what cube-lab.js learned the hard way:
     - mount INSIDE PreTeXt's nested slate (<div aspect-ratio><div id=..-slate>)
     - release the slate's fixed width/height/aspect-ratio and its wrapper's
     - let the iframe shrink on phones (max-width:100%) and grow to fit the
       content (measured from every body child; ResizeObserver + events)
     - zero the iframe page's margin only when nothing visible sits above us
     - two columns down to 520px wide so the plot stays beside the controls
   ========================================================================= */
(function () {
  'use strict';
  var SCRIPT = document.currentScript;          // capture now; it is null later

  /* ------------------------------------------------------------------ */
  /* 1. Models (pure functions; exposed on window.DDSLab for testing)     */
  /* ------------------------------------------------------------------ */
  var LIMIT = 1e12;

  /* Definition 4.2.2:  H_{t+1} = H_t + b H_t \u2212 a L_t H_t
                        L_{t+1} = L_t + c L_t H_t \u2212 d L_t
     a, b, c, d are the per-step values that appear in the equations. */
  function simPredPrey(p, steps) {
    var H = [p.H0], L = [p.L0], neg = null, blow = null;
    for (var t = 0; t < steps; t++) {
      var h = H[t], l = L[t];
      var h1 = h + p.b * h - p.a * l * h;
      var l1 = l + p.c * l * h - p.d * l;
      if (!isFinite(h1) || !isFinite(l1) || Math.abs(h1) > LIMIT || Math.abs(l1) > LIMIT) { blow = t + 1; break; }
      H.push(h1); L.push(l1);
      if (!neg && (h1 < 0 || l1 < 0)) neg = { t: t + 1, who: h1 < 0 ? 'H' : 'L', v: h1 < 0 ? h1 : l1 };
    }
    return { H: H, L: L, n: H.length - 1, neg: neg, blow: blow };
  }

  /* Definition 4.2.5:  S_{t+1} = S_t \u2212 b S_t I_t
                        I_{t+1} = I_t + b S_t I_t \u2212 a I_t
                        R_{t+1} = R_t + a I_t          with S_0 = N \u2212 I_0 \u2212 R_0 */
  function simSIR(p, steps) {
    var S = [p.N - p.I0 - p.R0], I = [p.I0], R = [p.R0], neg = null, blow = null;
    for (var t = 0; t < steps; t++) {
      var inf = p.b * S[t] * I[t], rec = p.a * I[t];
      var s1 = S[t] - inf, i1 = I[t] + inf - rec, r1 = R[t] + rec;
      if (!isFinite(s1) || !isFinite(i1) || Math.abs(s1) > LIMIT || Math.abs(i1) > LIMIT) { blow = t + 1; break; }
      S.push(s1); I.push(i1); R.push(r1);
      if (!neg && (s1 < 0 || i1 < 0)) neg = { t: t + 1, who: s1 < 0 ? 'S' : 'I', v: s1 < 0 ? s1 : i1 };
    }
    return { S: S, I: I, R: R, n: S.length - 1, neg: neg, blow: blow };
  }

  /* Activity 4.2.8: cases caused within k periods, C_k = r0 + r0^2 + ... + r0^k */
  function casesAfter(r0, k) {
    var s = 0, pw = 1;
    for (var i = 1; i <= k; i++) { pw *= r0; s += pw; }
    return s;
  }

  /* local maxima strictly inside 0..upTo (so the point after the peak is visible) */
  function localPeaks(v, upTo) {
    var out = [];
    for (var i = 1; i < Math.min(upTo, v.length - 1); i++) if (v[i] > v[i - 1] && v[i] >= v[i + 1]) out.push(i);
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* 2. Presets and per-instance configurations                          */
  /* ------------------------------------------------------------------ */
  var PP_PRESETS = {
    act424: { label: 'Activity 4.2.4 (per month, as printed)', short: 'Activity 4.2.4',
              a: 0.001167, b: 0.05, c: 0.001167, d: 0.0583, H0: 20, L0: 35, units: 'month' },
    yearly: { label: 'Activity 4.2.4 with per-year rates', short: 'a = c = 0.014/yr',
              a: 0.014 / 12, b: 0.6 / 12, c: 0.014 / 12, d: 0.7 / 12, H0: 20, L0: 35, units: 'year' },
    part2:  { label: 'Part 2: a = c = 0.05 per year', short: 'a = c = 0.05/yr',
              a: 0.05 / 12, b: 0.6 / 12, c: 0.05 / 12, d: 0.7 / 12, H0: 20, L0: 35, units: 'year' },
    sage:   { label: 'Sage cell (H\u2080 = L\u2080 = 10)', short: 'H\u2080 = L\u2080 = 10',
              a: 0.014 / 12, b: 0.6 / 12, c: 0.014 / 12, d: 0.7 / 12, H0: 10, L0: 10, units: 'year' },
    equil:  { label: 'Start at equilibrium (H\u2080 = d/c, L\u2080 = b/a)', short: 'equilibrium',
              a: 0.014 / 12, b: 0.6 / 12, c: 0.014 / 12, d: 0.7 / 12, H0: 'd/c', L0: 'b/a', units: 'year' }
  };
  var PP_ORDER = ['act424', 'yearly', 'part2', 'sage', 'equil'];

  var SIR_BASE = { N: 10000, I0: 50, R0: 0, a: 0.1, b: 0.0001 };
  var SIR_PRESETS = {
    act426: { label: 'Activity 4.2.6 (r\u2080 = 10)', group: 'Activity 4.2.6' },
    b05:    { label: 'b = 0.00005 (r\u2080 = 5)',  group: 'Exploration 4.2.9: change b', b: 0.00005 },
    b10:    { label: 'b = 0.0001 (r\u2080 = 10)',  group: 'Exploration 4.2.9: change b', b: 0.0001 },
    b20:    { label: 'b = 0.0002 (r\u2080 = 20)',  group: 'Exploration 4.2.9: change b', b: 0.0002 },
    a05:    { label: 'a = 0.05 (r\u2080 = 20)',    group: 'Exploration 4.2.9: change a', a: 0.05 },
    a10:    { label: 'a = 0.1 (r\u2080 = 10)',     group: 'Exploration 4.2.9: change a', a: 0.1 },
    a20:    { label: 'a = 0.2 (r\u2080 = 5)',      group: 'Exploration 4.2.9: change a', a: 0.2 },
    dist:   { label: 'Social distancing (r\u2080 = 1.25)', group: 'More', b: 0.0000125 },
    below:  { label: 'r\u2080 = 0.8 (below 1)',    group: 'More', b: 0.000008 }
  };
  var SIR_ORDER = ['act426', 'b05', 'b10', 'b20', 'a05', 'a10', 'a20', 'dist', 'below'];

  /* Keyed by xml:id (minus a leading "dds-", a trailing "-slate", and any
     "_suffix", so "dds-sir-vary-b_2" reuses "sir-vary-b"). */
  var BUILTIN_CONFIGS = {
    'predprey':          { model: 'predprey', preset: 'act424', start: 'end' },
    'predprey-activity': { model: 'predprey', preset: 'act424', start: 'zero', table: 'open' },
    'predprey-part2':    { model: 'predprey', preset: 'yearly', start: 'end', pinFirst: true },
    'predprey-sage':     { model: 'predprey', preset: 'sage', start: 'end' },
    'predprey-phase':    { model: 'predprey', preset: 'sage', view: 'phase', equilibrium: true, start: 'end', horizon: 480 },
    'predprey-equilibrium': { model: 'predprey', preset: 'act424', equilibrium: true, start: 'end' },
    'sir':               { model: 'sir', preset: 'act426', start: 'end' },
    'sir-activity':      { model: 'sir', preset: 'act426', start: 'zero', table: 'open' },
    'sir-vary-b':        { model: 'sir', preset: 'b05', start: 'end', presets: ['b05', 'b10', 'b20'] },
    'sir-vary-a':        { model: 'sir', preset: 'a05', start: 'end', presets: ['a05', 'a10', 'a20'] },
    'sir-r0':            { model: 'sir', preset: 'act426', start: 'end', r0panel: 'open' },
    'sir-threshold':     { model: 'sir', preset: 'act426', start: 'end', threshold: true }
  };

  /* ------------------------------------------------------------------ */
  /* 3. Formatting                                                        */
  /* ------------------------------------------------------------------ */
  var MINUS = '\u2212';
  function has(o, k) { return o != null && Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined && o[k] !== null; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function group3(s) { var i = s.indexOf('.'), a = i < 0 ? s : s.slice(0, i), b = i < 0 ? '' : s.slice(i); return a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + b; }
  /* fixed decimals, true minus sign, optional thousands separators */
  function fmt(x, dp, commas) {
    if (!isFinite(x)) return isNaN(x) ? '?' : (x < 0 ? MINUS : '') + '\u221e';
    var s = Math.abs(x).toFixed(dp);
    if (commas) s = group3(s);
    return (x < 0 && Number(Math.abs(x).toFixed(dp)) !== 0 ? MINUS : '') + s;
  }
  /* up to dp decimals, trailing zeros dropped */
  function fmtT(x, dp, commas) {
    if (!isFinite(x)) return fmt(x, 0);
    var f = Math.pow(10, dp), r = Math.round(Math.abs(x) * f) / f;
    var s = r.toFixed(dp);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    if (commas) s = group3(s);
    return (x < 0 && r !== 0 ? MINUS : '') + s;
  }
  /* parameters: up to 6 significant digits, never exponent notation */
  function fmtParam(x) {
    if (!isFinite(x)) return '';
    if (x === 0) return '0';
    var s = String(Number(x.toPrecision(6)));
    if (/e/i.test(s)) { s = x.toFixed(12); s = s.replace(/0+$/, '').replace(/\.$/, ''); }
    return s;
  }
  function parseNum(s) {
    s = String(s).replace(/,/g, '').replace(/\u2212/g, '-').trim();
    if (!/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s)) return NaN;
    return parseFloat(s);
  }
  function sym(v, sub) { return '<i>' + v + '</i><sub>' + sub + '</sub>'; }
  function paren(x) { var s = fmtParam(x); return '(' + (x < 0 ? MINUS + s.slice(1) : s) + ')'; }
  function parenV(x) { return '(' + fmtT(x, 4) + ')'; }

  /* ------------------------------------------------------------------ */
  /* 4. Styles (all scoped to .dds-lab; nothing touches body or :root)    */
  /* ------------------------------------------------------------------ */
  var CSS = `
.dds-lab{--ink:#1d232b;--ink-soft:#5b6673;--line:#d5dbe2;--card:#fff;--bg:#f5f7f9;--accent:#1b62c4;--accent-soft:#e6effb;
  --bad:#b42318;--bad-soft:#fdeceb;--up:#18794e;--dn:#b42318;
  --mono:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;
  --sans:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
  --math:"STIX Two Text","Cambria Math",Cambria,"Times New Roman",serif;
  container-type:inline-size;container-name:ddslab;
  font-family:var(--sans);font-size:14px;line-height:1.4;color:var(--ink);background:var(--card);
  border:1px solid var(--line);border-radius:10px;padding:12px;width:100%;max-width:920px;margin:0 auto;text-align:left;box-sizing:border-box}
.dds-lab *,.dds-lab *::before,.dds-lab *::after{box-sizing:border-box}
.dds-lab .dl-head{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:4px 14px}
.dds-lab .dl-title{font-size:16px;font-weight:650;margin:0;line-height:1.25}
.dds-lab .dl-eq{font-family:var(--math);font-size:15px;line-height:1.35;color:var(--ink)}
.dds-lab .dl-eq div{white-space:nowrap}
.dds-lab .dl-eq sub,.dds-lab .dl-calc sub,.dds-lab .dl-sum sub,.dds-lab .dl-panel sub,.dds-lab .dl-warn sub,.dds-lab table sub{font-size:.72em;line-height:0}
.dds-lab .dl-body{display:grid;grid-template-columns:minmax(0,1fr) clamp(220px,40%,268px);gap:12px;align-items:start;margin-top:10px}
.dds-lab .dl-main{position:sticky;top:0;min-width:0;background:var(--card);z-index:1}
.dds-lab .dl-side{display:flex;flex-direction:column;gap:8px;min-width:0}
.dds-lab .dl-viewbar{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;flex-wrap:wrap}
.dds-lab .dl-tnow{font-family:var(--mono);font-size:12.5px;color:var(--ink-soft);font-variant-numeric:tabular-nums;white-space:nowrap}
.dds-lab .dl-tnow b{color:var(--ink)}
.dds-lab svg.dl-plot{display:block;width:100%;height:auto;max-width:600px;margin:0 auto;border:1px solid var(--line);border-radius:8px;background:#fff;touch-action:manipulation}
.dds-lab .dl-pbg{fill:#fff}
.dds-lab .dl-grid{stroke:#e8ecf0;stroke-width:1}
.dds-lab .dl-axis{stroke:#9aa5b1;stroke-width:1}
.dds-lab .dl-zero{stroke:#66717d;stroke-width:1}
.dds-lab .dl-tick{font:10px var(--mono);fill:var(--ink-soft)}
.dds-lab .dl-axtitle{font:10.5px var(--sans);fill:var(--ink-soft)}
.dds-lab .dl-hline{stroke-width:1.2;stroke-dasharray:3 3;opacity:.85}
.dds-lab .dl-hlabel,.dds-lab .dl-endlab,.dds-lab .dl-marktext{font:600 10.5px var(--sans);paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round}
.dds-lab .dl-negzone{fill:#fdeceb}
.dds-lab .dl-negtext{font:10px var(--sans);fill:var(--bad)}
.dds-lab .dl-legend{display:flex;flex-wrap:wrap;gap:4px 12px;margin:6px 2px 0;font-size:12.5px;align-items:center}
.dds-lab .dl-key{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.dds-lab .dl-key svg,.dds-lab .dl-pin svg{width:22px;height:10px;flex:0 0 auto}
.dds-lab .dl-pin{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;color:var(--ink-soft);background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:1px 4px 1px 7px;max-width:100%}
.dds-lab .dl-pin span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dds-lab .dl-pin button{border:0;background:none;color:var(--ink-soft);font:inherit;font-size:14px;line-height:1;padding:0 3px;cursor:pointer;border-radius:8px}
@media (hover:hover){.dds-lab .dl-pin button:hover{color:var(--bad)}}
.dds-lab .dl-sum{font-size:12.5px;color:var(--ink-soft);margin:5px 2px 0;line-height:1.45}
.dds-lab .dl-sum b{color:var(--ink);font-weight:600}
.dds-lab .dl-steps{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;margin-top:8px}
.dds-lab .dl-btn{font-family:var(--mono);font-size:13px;line-height:1.2;padding:7px 6px;min-height:34px;border:1px solid var(--line);border-radius:6px;
  background:var(--card);color:var(--ink);cursor:pointer;text-align:center;white-space:nowrap;-webkit-tap-highlight-color:transparent}
@media (hover:hover){.dds-lab .dl-btn:hover:not(:disabled){border-color:var(--accent);color:var(--accent)}}
.dds-lab .dl-btn:active:not(:disabled){transform:translateY(1px)}
.dds-lab .dl-btn:focus-visible,.dds-lab input:focus-visible,.dds-lab select:focus-visible,.dds-lab summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.dds-lab .dl-btn:disabled{opacity:.4;cursor:default}
.dds-lab .dl-btn.dl-solid{background:var(--ink);border-color:var(--ink);color:#fff}
@media (hover:hover){.dds-lab .dl-btn.dl-solid:hover:not(:disabled){background:var(--accent);border-color:var(--accent);color:#fff}}
.dds-lab .dl-seg{display:inline-flex;border:1px solid var(--line);border-radius:7px;overflow:hidden}
.dds-lab .dl-seg .dl-btn{border:0;border-radius:0;min-height:28px;padding:4px 9px;font-size:12px}
.dds-lab .dl-seg .dl-btn+.dl-btn{border-left:1px solid var(--line)}
.dds-lab .dl-seg .dl-btn[aria-pressed="true"]{background:var(--accent-soft);color:var(--accent)}
.dds-lab .dl-calc{margin-top:8px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);font-family:var(--mono);font-size:12.5px;line-height:1.5;font-variant-numeric:tabular-nums;min-height:48px}
.dds-lab .dl-calc .dl-ct{font-family:var(--sans);font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-soft);font-weight:600;margin-bottom:2px}
.dds-lab .dl-cl{display:grid;grid-template-columns:2.6em minmax(0,1fr);column-gap:2px}
.dds-lab .dl-cl+.dl-cl.dl-gap{margin-top:5px}
.dds-lab .dl-cl i{font-family:var(--math);font-size:14px}
.dds-lab .dl-up{color:var(--up)}
.dds-lab .dl-dn{color:var(--dn)}
.dds-lab .dl-why{font-family:var(--sans);font-size:11.5px;color:var(--ink-soft)}
.dds-lab .dl-hint{font-family:var(--sans);font-size:13px;margin:0;color:var(--ink-soft)}
.dds-lab .dl-hint i{font-family:var(--math);font-size:14px}
.dds-lab .dl-panel{border:1px solid var(--line);border-radius:8px;padding:7px 9px;background:var(--bg)}
.dds-lab .dl-panel>*+*{margin-top:5px}
.dds-lab .dl-ph{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:0}
.dds-lab .dl-ph h2{font-family:var(--mono);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-soft);margin:0;font-weight:600}
.dds-lab .dl-grid2{display:grid;grid-template-columns:1fr 1fr;gap:6px 8px}
.dds-lab .dl-field{display:flex;flex-direction:column;gap:2px;min-width:0}
.dds-lab .dl-cap{font-size:12.5px;color:var(--ink)}
.dds-lab .dl-cap i{font-family:var(--math);font-size:14px}
.dds-lab input[type=text],.dds-lab select{font-family:var(--mono);font-size:14px;padding:4px 7px;width:100%;min-width:0;border:1px solid var(--line);border-radius:6px;background:#fff;color:var(--ink);margin:0;height:auto}
.dds-lab input[type=text]:disabled{background:#eef1f4;color:var(--ink-soft)}
.dds-lab input[aria-invalid="true"]{border-color:var(--bad);background:var(--bad-soft)}
.dds-lab select{font-family:var(--sans);font-size:13.5px}
.dds-lab .dl-check{display:flex;align-items:center;gap:7px;font-size:13px;margin-top:4px;cursor:pointer}
.dds-lab .dl-check input{width:16px;height:16px;margin:0;flex:0 0 auto}
.dds-lab .dl-small{font-size:11.5px;color:var(--ink-soft);margin:5px 0 0;line-height:1.35}
.dds-lab .dl-small i{font-family:var(--math);font-size:13px}
.dds-lab .dl-big{font-family:var(--mono);font-size:13px;margin-top:6px}
.dds-lab .dl-big b{font-size:15px}
.dds-lab .dl-row{display:flex;gap:6px;flex-wrap:wrap}
.dds-lab .dl-row .dl-btn{flex:1 1 auto}
.dds-lab .dl-warn{margin-top:10px;padding:8px 10px;border:1px solid #f1b8b2;background:var(--bad-soft);color:#7a1a12;border-radius:8px;font-size:13px}
.dds-lab .dl-warn[hidden]{display:none}
.dds-lab details.dl-drawer{margin-top:10px;border:1px solid var(--line);border-radius:8px;background:var(--card)}
.dds-lab details.dl-drawer>summary{cursor:pointer;padding:8px 10px;font-size:13px;font-weight:600;list-style-position:inside}
.dds-lab details.dl-drawer[open]>summary{border-bottom:1px solid var(--line)}
.dds-lab .dl-dbody{padding:8px 10px}
.dds-lab .dl-tablewrap{max-height:240px;overflow:auto;-webkit-overflow-scrolling:touch}
.dds-lab table{border-collapse:collapse;width:100%;font-family:var(--mono);font-size:12.5px;font-variant-numeric:tabular-nums;margin:0}
.dds-lab th,.dds-lab td{padding:3px 8px;text-align:right;border:0;border-bottom:1px solid #edf0f3;white-space:nowrap;background:none}
.dds-lab th{position:sticky;top:0;background:var(--bg);font-family:var(--sans);font-weight:600;font-size:12px;z-index:1}
.dds-lab th i{font-family:var(--math);font-size:14px}
.dds-lab tr.dl-now td{background:var(--accent-soft)}
.dds-lab td.dl-neg{color:var(--bad);font-weight:700}
.dds-lab .dl-chips{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0}
.dds-lab .dl-chips .dl-btn{flex:0 0 auto;min-height:30px;padding:4px 8px;font-size:12px}
.dds-lab .dl-r0grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px 10px;max-width:420px}
.dds-lab .dl-conc{margin:8px 0 0;font-size:13px}
.dds-lab .dl-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (pointer:coarse){
  .dds-lab .dl-btn{min-height:42px;font-size:14px}
  .dds-lab .dl-seg .dl-btn{min-height:36px}
  .dds-lab .dl-check input{width:20px;height:20px}
  .dds-lab input[type=text],.dds-lab select{font-size:16px;padding:6px 7px}
  .dds-lab .dl-pin button{font-size:18px;padding:2px 6px}
}
@container ddslab (max-width:500px){
  .dds-lab .dl-body{grid-template-columns:minmax(0,1fr)}
  .dds-lab .dl-main{position:static}
}
@supports not (container-type:inline-size){
  @media (max-width:526px){ .dds-lab .dl-body{grid-template-columns:minmax(0,1fr)} .dds-lab .dl-main{position:static} }
}
@media (max-width:420px){ .dds-lab{padding:9px;border-radius:8px} .dds-lab .dl-eq{font-size:14px} }
@media print{ .dds-lab .dl-steps,.dds-lab .dl-chips{display:none} }
`;

  function injectCSS() {
    if (document.getElementById('dds-lab-style')) return;
    var st = document.createElement('style');
    st.id = 'dds-lab-style';
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  /* ------------------------------------------------------------------ */
  /* 5. Small DOM helpers                                                 */
  /* ------------------------------------------------------------------ */
  var uid = 0;
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function btn(html, cls, title) {
    var b = el('button', 'dl-btn' + (cls ? ' ' + cls : ''), html);
    b.type = 'button';
    if (title) b.title = title;
    return b;
  }
  function field(capHTML) {
    var w = el('label', 'dl-field'), c = el('span', 'dl-cap', capHTML), i = document.createElement('input');
    i.type = 'text'; i.setAttribute('inputmode', 'decimal'); i.autocomplete = 'off'; i.spellcheck = false;
    w.appendChild(c); w.appendChild(i);
    return { wrap: w, input: i };
  }
  function check(labelHTML, on) {
    var w = el('label', 'dl-check'), i = document.createElement('input');
    i.type = 'checkbox'; i.checked = !!on;
    w.appendChild(i); w.appendChild(el('span', '', labelHTML));
    return { wrap: w, input: i };
  }
  function panel(title, extraHead) {
    var p = el('div', 'dl-panel'), h = el('div', 'dl-ph');
    h.appendChild(el('h2', '', title));
    if (extraHead) h.appendChild(extraHead);
    p.appendChild(h);
    return p;
  }
  function segmented(opts, value, onPick, label) {
    var g = el('div', 'dl-seg');
    g.setAttribute('role', 'group');
    if (label) g.setAttribute('aria-label', label);
    function set(v) { for (var i = 0; i < g.children.length; i++) g.children[i].setAttribute('aria-pressed', String(g.children[i].getAttribute('data-v') === v)); }
    opts.forEach(function (o) {
      var b = btn(o.label);
      b.setAttribute('data-v', o.v);
      b.addEventListener('click', function () { set(o.v); onPick(o.v); });
      g.appendChild(b);
    });
    set(value);
    return { el: g, set: set };
  }
  function selectEl(groups, value) {
    /* groups: [{label|null, items:[{v,label}]}] */
    var s = document.createElement('select');
    groups.forEach(function (g) {
      var parent = s;
      if (g.label) { parent = document.createElement('optgroup'); parent.label = g.label; s.appendChild(parent); }
      g.items.forEach(function (it) { var o = document.createElement('option'); o.value = it.v; o.textContent = it.label; parent.appendChild(o); });
    });
    s.value = value;
    return s;
  }
  var reducedMotion = false;
  try { reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) {}

  /* ------------------------------------------------------------------ */
  /* 6. Plotting (SVG strings; viewBox fixed so the plot scales with width)*/
  /* ------------------------------------------------------------------ */
  var PW = 360, PH = 228;

  function niceStep(range, target) {
    if (!(range > 0)) return 1;
    var raw = range / target, mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), r = raw / mag;
    return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
  }
  function ticksFor(lo, hi, target) {
    var st = niceStep(hi - lo, target), out = [];
    for (var v = Math.ceil(lo / st - 1e-9) * st; v <= hi + st * 1e-9; v += st) out.push(Number(v.toFixed(10)));
    return out;
  }
  function tickLabel(v, big) {
    if (big && Math.abs(v) >= 1000) return fmtT(v / 1000, 1) + 'k';
    return fmtT(v, 4, true);
  }
  /* time ticks: multiples of `unit` (12 for months) when the horizon is long enough */
  function timeTicks(xMax, unit) {
    var st;
    if (unit > 1 && xMax >= unit * 2) st = unit * Math.max(1, niceStep(xMax / unit, 6));
    else st = Math.max(1, niceStep(xMax, 6));
    var out = [];
    for (var v = 0; v <= xMax + 1e-9; v += st) out.push(Math.round(v));
    return out;
  }
  function n1(x) { return (Math.round(x * 10) / 10).toString(); }
  function pts(vals, upto, X, Y) {
    var s = [], m = Math.min(upto, vals.length - 1);
    for (var i = 0; i <= m; i++) s.push(n1(X(i)) + ',' + n1(Y(vals[i])));
    return s.join(' ');
  }
  function dashSwatch(color, dash, width, opacity) {
    return '<svg viewBox="0 0 22 10" aria-hidden="true"><line x1="1" y1="5" x2="21" y2="5" stroke="' + color + '" stroke-width="' + (width || 2.2) +
      '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + (opacity ? ' opacity="' + opacity + '"' : '') + '/></svg>';
  }

  /* o: {xMax, tNow, tUnit, xTitle, ymin, ymax, series:[{vals,color,dash,width,label,dots}],
         pins:[{vals,color,dash,label}], hlines:[{y,color,label}], marks:[{i,v,color,text}]} */
  function plotTime(svg, o) {
    var m = { l: 44, r: 16, t: 10, b: 32 };
    var x0 = m.l, x1 = PW - m.r, y0 = m.t, y1 = PH - m.b;
    var ymin = Math.min(0, o.ymin), ymax = Math.max(o.ymax, ymin + 1);
    ymax += (ymax - ymin) * 0.05;
    if (ymin < 0) ymin -= (ymax - ymin) * 0.03;
    var X = function (i) { return x0 + (i / o.xMax) * (x1 - x0); };
    var Y = function (v) { return y0 + (ymax - v) / (ymax - ymin) * (y1 - y0); };
    var big = ymax >= 10000, s = [];
    s.push('<rect class="dl-pbg" x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '"/>');
    if (ymin < 0) {
      var yz = Y(0);
      s.push('<rect class="dl-negzone" x="' + x0 + '" y="' + n1(yz) + '" width="' + (x1 - x0) + '" height="' + n1(y1 - yz) + '"/>');
      s.push('<text class="dl-negtext" x="' + (x0 + 4) + '" y="' + n1(y1 - 4) + '">below 0: not a real population</text>');
    }
    ticksFor(ymin, ymax, 5).forEach(function (v) {
      var y = Y(v); if (y < y0 - 0.5 || y > y1 + 0.5) return;
      s.push('<line class="dl-grid" x1="' + x0 + '" x2="' + x1 + '" y1="' + n1(y) + '" y2="' + n1(y) + '"/>');
      s.push('<text class="dl-tick" x="' + (x0 - 5) + '" y="' + n1(y + 3.5) + '" text-anchor="end">' + tickLabel(v, big) + '</text>');
    });
    timeTicks(o.xMax, o.tUnit || 1).forEach(function (v) {
      var x = X(v);
      s.push('<line class="dl-grid" x1="' + n1(x) + '" x2="' + n1(x) + '" y1="' + y0 + '" y2="' + y1 + '"/>');
      s.push('<text class="dl-tick" x="' + n1(x) + '" y="' + (y1 + 12) + '" text-anchor="middle">' + v + '</text>');
    });
    s.push('<line class="dl-axis" x1="' + x0 + '" x2="' + x0 + '" y1="' + y0 + '" y2="' + y1 + '"/>');
    s.push('<line class="dl-zero" x1="' + x0 + '" x2="' + x1 + '" y1="' + n1(Y(0)) + '" y2="' + n1(Y(0)) + '"/>');
    s.push('<text class="dl-axtitle" x="' + x1 + '" y="' + (PH - 5) + '" text-anchor="end">' + esc(o.xTitle) + '</text>');
    var hl = (o.hlines || []).filter(function (h) { return h.y >= ymin && h.y <= ymax; })
      .map(function (h) { return { y: Y(h.y), h: h }; }).sort(function (a, b) { return a.y - b.y; });
    hl.forEach(function (L, k) {
      var ty = L.y - 3;
      if (k > 0 && L.y - hl[k - 1].y < 13) ty = L.y + 11;            /* close to the line above: label below */
      var right = k % 2 === 1;
      s.push('<line class="dl-hline" stroke="' + L.h.color + '" x1="' + x0 + '" x2="' + x1 + '" y1="' + n1(L.y) + '" y2="' + n1(L.y) + '"/>');
      s.push('<text class="dl-hlabel" fill="' + L.h.color + '" x="' + (right ? x1 - 4 : x0 + 4) + '" y="' + n1(ty) + '"' + (right ? ' text-anchor="end"' : '') + '>' + L.h.label + '</text>');
    });
    (o.pins || []).forEach(function (p) {
      s.push('<polyline fill="none" stroke="' + p.color + '" stroke-width="1.6" stroke-dasharray="' + p.dash + '" opacity=".55" points="' + pts(p.vals, o.xMax, X, Y) + '"/>');
      if (p.label) {
        var pk = 0; for (var i = 1; i <= Math.min(o.xMax, p.vals.length - 1); i++) if (p.vals[i] > p.vals[pk]) pk = i;
        s.push('<text class="dl-marktext" fill="' + p.color + '" opacity=".9" x="' + n1(X(pk) + 4) + '" y="' + n1(Y(p.vals[pk]) - 4) + '">' + p.label + '</text>');
      }
    });
    o.series.forEach(function (se) {
      s.push('<polyline fill="none" stroke="' + se.color + '" stroke-width="' + (se.width || 1.8) + '"' + (se.dash ? ' stroke-dasharray="' + se.dash + '"' : '') +
        ' stroke-linejoin="round" points="' + pts(se.vals, o.tNow, X, Y) + '"/>');
      if (se.dots && o.tNow <= 240) {
        var r = o.tNow <= 60 ? 2.1 : 1.5, d = [];
        for (var i = 0; i <= Math.min(o.tNow, se.vals.length - 1); i++) d.push('M' + n1(X(i) - r) + ',' + n1(Y(se.vals[i])) + 'a' + r + ',' + r + ' 0 1,0 ' + (2 * r) + ',0a' + r + ',' + r + ' 0 1,0 ' + (-2 * r) + ',0');
        s.push('<path fill="' + se.color + '" d="' + d.join('') + '"/>');
      }
    });
    /* current values: emphasised dot + label, nudged apart if they would collide */
    var labs = [];
    o.series.forEach(function (se) {
      var i = Math.min(o.tNow, se.vals.length - 1);
      labs.push({ x: X(i), y: Y(se.vals[i]), se: se });
    });
    labs.sort(function (a, b) { return a.y - b.y; });
    var lo = y0 + 9, hiY = y1 - 4;
    labs.forEach(function (L) { L.ly = Math.max(lo, Math.min(hiY, L.y)); });
    for (var k = 1; k < labs.length; k++) if (labs[k].ly - labs[k - 1].ly < 11) labs[k].ly = labs[k - 1].ly + 11;
    for (var k2 = labs.length - 1; k2 >= 0; k2--) labs[k2].ly = Math.min(labs[k2].ly, k2 === labs.length - 1 ? hiY : labs[k2 + 1].ly - 11);
    labs.forEach(function (L) {
      s.push('<circle cx="' + n1(L.x) + '" cy="' + n1(L.y) + '" r="3.6" fill="' + L.se.color + '" stroke="#fff" stroke-width="1.5"/>');
      var ly = L.ly, right = L.x > x1 - 26;
      s.push('<text class="dl-endlab" fill="' + L.se.color + '" x="' + n1(right ? L.x - 6 : L.x + 6) + '" y="' + n1(ly + 4) + '"' + (right ? ' text-anchor="end"' : '') + '>' + L.se.label + '</text>');
    });
    (o.marks || []).forEach(function (mk) {
      var x = X(mk.i), y = Y(mk.v);
      s.push('<circle cx="' + n1(x) + '" cy="' + n1(y) + '" r="5" fill="none" stroke="' + mk.color + '" stroke-width="1.6"/>');
      var right = x > (x0 + x1) / 2;
      s.push('<text class="dl-marktext" fill="' + mk.color + '" x="' + n1(right ? x - 8 : x + 8) + '" y="' + n1(Math.max(y0 + 10, y - 6)) + '"' + (right ? ' text-anchor="end"' : '') + '>' + mk.text + '</text>');
    });
    svg.innerHTML = s.join('');
  }

  /* phase plane: x = hares H, y = lynx L */
  function plotPhase(svg, o) {
    var m = { l: 44, r: 16, t: 10, b: 32 };
    var x0 = m.l, x1 = PW - m.r, y0 = m.t, y1 = PH - m.b;
    var xmin = Math.min(0, o.xmin), xmax = Math.max(o.xmax, xmin + 1) * 1.05;
    var ymin = Math.min(0, o.ymin), ymax = Math.max(o.ymax, ymin + 1) * 1.05;
    var X = function (v) { return x0 + (v - xmin) / (xmax - xmin) * (x1 - x0); };
    var Y = function (v) { return y0 + (ymax - v) / (ymax - ymin) * (y1 - y0); };
    var s = [];
    s.push('<rect class="dl-pbg" x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '"/>');
    ticksFor(ymin, ymax, 5).forEach(function (v) {
      var y = Y(v); if (y < y0 - 0.5 || y > y1 + 0.5) return;
      s.push('<line class="dl-grid" x1="' + x0 + '" x2="' + x1 + '" y1="' + n1(y) + '" y2="' + n1(y) + '"/>');
      s.push('<text class="dl-tick" x="' + (x0 - 5) + '" y="' + n1(y + 3.5) + '" text-anchor="end">' + tickLabel(v, false) + '</text>');
    });
    ticksFor(xmin, xmax, 6).forEach(function (v) {
      var x = X(v); if (x < x0 - 0.5 || x > x1 + 0.5) return;
      s.push('<line class="dl-grid" x1="' + n1(x) + '" x2="' + n1(x) + '" y1="' + y0 + '" y2="' + y1 + '"/>');
      s.push('<text class="dl-tick" x="' + n1(x) + '" y="' + (y1 + 12) + '" text-anchor="middle">' + tickLabel(v, false) + '</text>');
    });
    s.push('<line class="dl-axis" x1="' + n1(X(0)) + '" x2="' + n1(X(0)) + '" y1="' + y0 + '" y2="' + y1 + '"/>');
    s.push('<line class="dl-axis" x1="' + x0 + '" x2="' + x1 + '" y1="' + n1(Y(0)) + '" y2="' + n1(Y(0)) + '"/>');
    s.push('<text class="dl-axtitle" x="' + x1 + '" y="' + (PH - 5) + '" text-anchor="end">hares H \u2192</text>');
    s.push('<text class="dl-axtitle" x="' + (x0 + 4) + '" y="' + (y0 + 10) + '">lynx L \u2191</text>');
    if (o.showEq) {
      var ex = X(o.eqx), ey = Y(o.eqy);
      if (o.eqx >= xmin && o.eqx <= xmax) {
        s.push('<line class="dl-hline" stroke="' + o.colL + '" x1="' + n1(ex) + '" x2="' + n1(ex) + '" y1="' + y0 + '" y2="' + y1 + '"/>');
        s.push('<text class="dl-hlabel" fill="' + o.colL + '" x="' + n1(ex + 4) + '" y="' + (y1 - 5) + '">H = d/c</text>');
      }
      if (o.eqy >= ymin && o.eqy <= ymax) {
        s.push('<line class="dl-hline" stroke="' + o.colH + '" x1="' + x0 + '" x2="' + x1 + '" y1="' + n1(ey) + '" y2="' + n1(ey) + '"/>');
        s.push('<text class="dl-hlabel" fill="' + o.colH + '" x="' + (x1 - 4) + '" y="' + n1(ey - 4) + '" text-anchor="end">L = b/a</text>');
      }
      s.push('<path d="M' + n1(ex - 4) + ',' + n1(ey - 4) + 'l8,8m0,-8l-8,8" stroke="var(--ink)" stroke-width="1.8"/>');
    }
    (o.pins || []).forEach(function (p) {
      var a = [], m2 = Math.min(o.xMaxT, p.H.length - 1);
      for (var i = 0; i <= m2; i++) a.push(n1(X(p.H[i])) + ',' + n1(Y(p.L[i])));
      s.push('<polyline fill="none" stroke="#7b8794" stroke-width="1.4" stroke-dasharray="' + p.dash + '" opacity=".6" points="' + a.join(' ') + '"/>');
    });
    var t = Math.min(o.tNow, o.H.length - 1), path = [];
    for (var i = 0; i <= t; i++) path.push(n1(X(o.H[i])) + ',' + n1(Y(o.L[i])));
    s.push('<polyline fill="none" stroke="#5a3e9b" stroke-width="1.8" stroke-linejoin="round" points="' + path.join(' ') + '"/>');
    /* direction arrows */
    var every = Math.max(4, Math.round(t / 14));
    for (var j = every; j < t; j += every) {
      var ax = X(o.H[j]), ay = Y(o.L[j]), bx = X(o.H[j + 1]), by = Y(o.L[j + 1]);
      var ang = Math.atan2(by - ay, bx - ax) * 180 / Math.PI;
      if (!isFinite(ang) || (Math.abs(bx - ax) + Math.abs(by - ay)) < 0.2) continue;
      s.push('<path d="M-4,-3.2L3,0L-4,3.2z" fill="#5a3e9b" transform="translate(' + n1(ax) + ',' + n1(ay) + ') rotate(' + n1(ang) + ')"/>');
    }
    s.push('<circle cx="' + n1(X(o.H[0])) + '" cy="' + n1(Y(o.L[0])) + '" r="3.6" fill="#fff" stroke="#5a3e9b" stroke-width="1.6"/>');
    s.push('<text class="dl-marktext" fill="#5a3e9b" x="' + n1(X(o.H[0]) + 6) + '" y="' + n1(Y(o.L[0]) + 12) + '">start</text>');
    s.push('<circle cx="' + n1(X(o.H[t])) + '" cy="' + n1(Y(o.L[t])) + '" r="4" fill="#5a3e9b" stroke="#fff" stroke-width="1.5"/>');
    svg.innerHTML = s.join('');
  }

  /* ------------------------------------------------------------------ */
  /* 7. Shared shell: header, two columns, stepper, drawers               */
  /* ------------------------------------------------------------------ */
  function shell(root, title, eqHTML) {
    root.classList.add('dds-lab');
    root.innerHTML = '';
    var u = { root: root };
    var head = el('div', 'dl-head');
    head.appendChild(el('div', 'dl-title', esc(title)));
    head.appendChild(el('div', 'dl-eq', eqHTML));
    root.appendChild(head);
    var body = el('div', 'dl-body');
    u.main = el('div', 'dl-main');
    u.side = el('div', 'dl-side');
    body.appendChild(u.main); body.appendChild(u.side);
    root.appendChild(body);
    u.viewbar = el('div', 'dl-viewbar');
    u.tnow = el('div', 'dl-tnow');
    u.tnow.setAttribute('aria-live', 'polite');
    u.viewbar.appendChild(u.tnow);
    u.main.appendChild(u.viewbar);
    u.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    u.svg.setAttribute('class', 'dl-plot');
    u.svg.setAttribute('viewBox', '0 0 ' + PW + ' ' + PH);
    u.svg.setAttribute('role', 'img');
    u.main.appendChild(u.svg);
    u.legend = el('div', 'dl-legend');
    u.main.appendChild(u.legend);
    u.sum = el('div', 'dl-sum');
    u.main.appendChild(u.sum);
    u.steps = el('div', 'dl-steps');
    u.main.appendChild(u.steps);
    u.calc = el('div', 'dl-calc');
    u.calc.setAttribute('aria-live', 'polite');
    u.main.appendChild(u.calc);
    u.warn = el('div', 'dl-warn');
    u.warn.setAttribute('role', 'status');
    u.warn.hidden = true;
    root.appendChild(u.warn);
    return u;
  }

  function stepper(u, bigStep, bigTitle, api) {
    var bReset = btn('Reset', '', 'Back to t = 0');
    var b1 = btn('+1', '', 'Compute one more step');
    var bBig = btn('+' + bigStep, '', bigTitle);
    var bRun = btn('Run', 'dl-solid', 'Animate to the end');
    var bEnd = btn('End', '', 'Jump to the end');
    [bReset, b1, bBig, bRun, bEnd].forEach(function (b) { u.steps.appendChild(b); });
    var anim = null;
    function stop() { if (anim) { cancelAnimationFrame(anim); anim = null; } bRun.textContent = 'Run'; }
    bReset.addEventListener('click', function () { stop(); api.setT(0); });
    b1.addEventListener('click', function () { stop(); api.setT(api.t() + 1); });
    bBig.addEventListener('click', function () { stop(); api.setT(api.t() + bigStep); });
    bEnd.addEventListener('click', function () { stop(); api.setT(api.n()); });
    bRun.addEventListener('click', function () {
      if (anim) { stop(); return; }
      if (api.t() >= api.n()) api.setT(0);
      if (reducedMotion) { api.setT(api.n()); return; }
      bRun.textContent = 'Pause';
      var per = Math.max(1, Math.round(api.n() / 150));
      var tick = function () {
        api.setT(Math.min(api.n(), api.t() + per));
        if (api.t() >= api.n()) { stop(); return; }
        anim = requestAnimationFrame(tick);
      };
      anim = requestAnimationFrame(tick);
    });
    return {
      stop: stop,
      update: function () {
        var t = api.t(), n = api.n();
        bReset.disabled = t === 0; b1.disabled = t >= n; bBig.disabled = t >= n; bEnd.disabled = t >= n;
      }
    };
  }

  function drawer(root, summaryHTML, open) {
    var d = el('details', 'dl-drawer');
    var s = el('summary', '', summaryHTML);
    d.appendChild(s);
    var b = el('div', 'dl-dbody');
    d.appendChild(b);
    if (open) d.open = true;
    root.appendChild(d);
    return { d: d, body: b };
  }

  /* bind a text field to a numeric setter; invalid input is marked, not applied */
  function bindNum(f, ok, apply) {
    var go = function () {
      var x = parseNum(f.input.value);
      var good = isFinite(x) && ok(x);
      f.input.setAttribute('aria-invalid', String(!good));
      if (good) apply(x);
    };
    f.input.addEventListener('input', go);
    f.input.addEventListener('change', go);
    f.input.addEventListener('blur', function () { if (f.input.getAttribute('aria-invalid') !== 'true') f.sync && f.sync(); });
  }
  function setField(f, x) {
    if (document.activeElement === f.input) return;   /* never fight the user's typing */
    f.input.value = fmtParam(x);
    f.input.setAttribute('aria-invalid', 'false');
  }

  /* ------------------------------------------------------------------ */
  /* 8. Predator\u2013Prey Lab                                                */
  /* ------------------------------------------------------------------ */
  var COL_H = '#1f5fbf', COL_L = '#c8352b';
  var STEP_NAMES = { 1: 'year', 4: 'quarter', 12: 'month', 52: 'week', 365: 'day' };
  var PIN_DASH = ['6 3', '2 3', '9 3 2 3', '1 2'];

  function buildPredPrey(root, cfg) {
    var spy = has(cfg, 'stepsPerYear') ? Math.max(1, +cfg.stepsPerYear) : 12;
    var unitName = STEP_NAMES[spy] || 'step';
    var st = { p: {}, units: 'month', link: true, horizon: 240, t: 0, view: 'time', eq: false, dots: true, pins: [], preset: '' };
    var run = null;

    function applyPreset(key) {
      var pr = PP_PRESETS[key] || PP_PRESETS.act424;
      st.p = { a: pr.a, b: pr.b, c: pr.c, d: pr.d, H0: 0, L0: 0 };
      st.p.H0 = pr.H0 === 'd/c' ? st.p.d / st.p.c : pr.H0;
      st.p.L0 = pr.L0 === 'b/a' ? st.p.b / st.p.a : pr.L0;
      st.units = pr.units;
      st.link = st.p.a === st.p.c;
      st.preset = PP_PRESETS[key] ? key : 'act424';
    }
    applyPreset(cfg.preset);
    if (has(cfg, 'units')) st.units = cfg.units === 'year' ? 'year' : 'month';
    var mult = function () { return st.units === 'year' ? spy : 1; };
    ['a', 'b', 'c', 'd'].forEach(function (k) { if (has(cfg, k)) { st.p[k] = (+cfg[k]) / mult(); st.preset = ''; } });
    ['H0', 'L0'].forEach(function (k) { if (has(cfg, k)) { st.p[k] = +cfg[k]; st.preset = ''; } });
    if (has(cfg, 'link')) st.link = !!cfg.link;
    if (st.link) st.p.c = st.p.a;
    if (has(cfg, 'horizon')) st.horizon = Math.max(2, Math.min(5000, Math.round(+cfg.horizon)));
    if (cfg.view === 'phase') st.view = 'phase';
    st.eq = !!cfg.equilibrium;
    if (has(cfg, 'dots')) st.dots = !!cfg.dots;

    var u = shell(root, cfg.title || 'Predator\u2013Prey Lab',
      '<div>' + sym('H', 't+1') + ' = ' + sym('H', 't') + ' + <i>b</i>' + sym('H', 't') + ' \u2212 <i>a</i>' + sym('L', 't') + sym('H', 't') + '</div>' +
      '<div>' + sym('L', 't+1') + ' = ' + sym('L', 't') + ' + <i>c</i>' + sym('L', 't') + sym('H', 't') + ' \u2212 <i>d</i>' + sym('L', 't') + '</div>');

    /* view toggle */
    var seg = segmented([{ v: 'time', label: 'Over time' }, { v: 'phase', label: 'Phase plane' }], st.view,
      function (v) { st.view = v; render(); }, 'Plot type');
    u.viewbar.insertBefore(seg.el, u.tnow);

    var stp = stepper(u, spy, 'Compute one more year (' + spy + ' steps)', {
      t: function () { return st.t; }, n: function () { return run.n; },
      setT: function (t) { st.t = Math.max(0, Math.min(run.n, t)); render(); }
    });

    /* --- side panels --- */
    var pSetup = panel('Setup');
    var presetSel = selectEl([{ label: null, items: PP_ORDER.map(function (k) { return { v: k, label: PP_PRESETS[k].label }; }).concat([{ v: '', label: 'Custom' }]) }], st.preset);
    presetSel.setAttribute('aria-label', 'Starting setup');
    pSetup.appendChild(presetSel);
    u.side.appendChild(pSetup);

    var unitSeg = segmented([{ v: 'month', label: 'per ' + unitName }, { v: 'year', label: 'per year' }], st.units,
      function (v) { st.units = v; syncInputs(); render(); }, 'Rate units');
    if (spy === 1) unitSeg.el.style.display = 'none';
    var pRates = panel('Rates', unitSeg.el);
    var g = el('div', 'dl-grid2'), F = {};
    [['a', 'hares eaten'], ['b', 'hare births'], ['c', 'lynx fed'], ['d', 'lynx deaths']].forEach(function (k) {
      F[k[0]] = field('<i>' + k[0] + '</i> <span class="dl-small">' + k[1] + '</span>');
      g.appendChild(F[k[0]].wrap);
    });
    pRates.appendChild(g);
    var linkC = check('keep <i>c</i> = <i>a</i>', st.link);
    pRates.appendChild(linkC.wrap);
    var unitNote = el('p', 'dl-small');
    pRates.appendChild(unitNote);
    u.side.appendChild(pRates);

    var pStart = panel('Start');
    var g2 = el('div', 'dl-grid2');
    F.H0 = field(sym('H', '0') + ' hares');
    F.L0 = field(sym('L', '0') + ' lynx');
    g2.appendChild(F.H0.wrap); g2.appendChild(F.L0.wrap);
    pStart.appendChild(g2);
    var horizonOpts = [5, 10, 20, 40, 100].map(function (y) { return { v: String(y * spy), label: 'Run ' + y + ' years (' + (y * spy) + ' ' + unitName + 's)' }; });
    if (!horizonOpts.some(function (o) { return +o.v === st.horizon; })) horizonOpts.push({ v: String(st.horizon), label: 'Run ' + st.horizon + ' ' + unitName + 's' });
    u.side.appendChild(pStart);
    var hzSel = selectEl([{ label: null, items: horizonOpts }], String(st.horizon));
    hzSel.setAttribute('aria-label', 'How long to run');
    pSetup.appendChild(hzSel);

    var pShow = panel('Show and compare');
    var cEq = check('equilibrium lines', st.eq);
    var cDots = check('dots for each ' + unitName, st.dots);
    pShow.appendChild(cEq.wrap); pShow.appendChild(cDots.wrap);
    var row = el('div', 'dl-row');
    var bPin = btn('Pin run', '', 'Keep a faded copy of this run on the plot, then change a rate to compare');
    var bClr = btn('Clear pins');
    row.appendChild(bPin); row.appendChild(bClr);
    pShow.appendChild(row);
    u.side.appendChild(pShow);

    var tbl = drawer(root, 'Table of values', cfg.table === 'open');

    /* --- wiring --- */
    function syncInputs() {
      ['a', 'b', 'c', 'd'].forEach(function (k) { setField(F[k], st.p[k] * mult()); });
      setField(F.H0, st.p.H0); setField(F.L0, st.p.L0);
      F.c.input.disabled = st.link;
      unitSeg.set(st.units);
      presetSel.value = st.preset;
      unitNote.innerHTML = st.units === 'year'
        ? 'Rates per year. Each step is one ' + unitName + ', so the model uses rate \u00f7 ' + spy + '.'
        : 'Rates per ' + unitName + ' (one step). Multiply by ' + spy + ' for per-year rates.';
    }
    ['a', 'b', 'c', 'd'].forEach(function (k) {
      F[k].sync = function () { setField(F[k], st.p[k] * mult()); };
      bindNum(F[k], function (x) { return x >= 0; }, function (x) {
        st.p[k] = x / mult();
        if (st.link && k === 'a') { st.p.c = st.p.a; setField(F.c, st.p.c * mult()); }
        st.preset = ''; presetSel.value = '';
        recompute();
      });
    });
    ['H0', 'L0'].forEach(function (k) {
      F[k].sync = function () { setField(F[k], st.p[k]); };
      bindNum(F[k], function (x) { return x >= 0; }, function (x) { st.p[k] = x; st.preset = ''; presetSel.value = ''; recompute(); });
    });
    linkC.input.addEventListener('change', function () {
      st.link = linkC.input.checked;
      if (st.link) { st.p.c = st.p.a; st.preset = ''; }
      syncInputs(); recompute();
    });
    presetSel.addEventListener('change', function () {
      if (!presetSel.value) return;
      applyPreset(presetSel.value); linkC.input.checked = st.link; syncInputs(); recompute();
    });
    hzSel.addEventListener('change', function () {
      var atEnd = st.t >= run.n;
      st.horizon = +hzSel.value;
      recompute(atEnd);
    });
    cEq.input.addEventListener('change', function () { st.eq = cEq.input.checked; render(); });
    cDots.input.addEventListener('change', function () { st.dots = cDots.input.checked; render(); });
    bPin.addEventListener('click', function () {
      if (st.pins.length >= 4) st.pins.shift();
      var per = st.units === 'year' ? '/yr' : '/' + unitName.slice(0, 2);
      var lab = st.preset ? PP_PRESETS[st.preset].short
        : '<i>a</i> = ' + fmtParam(st.p.a * mult()) + (st.link ? '' : ', <i>c</i> = ' + fmtParam(st.p.c * mult())) + per +
          ', ' + sym('H', 0) + ' = ' + fmtParam(st.p.H0) + ', ' + sym('L', 0) + ' = ' + fmtParam(st.p.L0);
      st.pins.push({ H: run.H.slice(), L: run.L.slice(), label: lab });
      render();
    });
    bClr.addEventListener('click', function () { st.pins = []; render(); });
    tbl.d.addEventListener('toggle', function () { renderTable(); });

    function recompute(toEnd) {
      var wasEnd = run && st.t >= run.n;
      run = simPredPrey(st.p, st.horizon);
      if (toEnd || wasEnd) st.t = run.n;
      st.t = Math.min(st.t, run.n);
      render();
    }

    /* --- rendering --- */
    function render() {
      var t = st.t, p = st.p;
      u.tnow.innerHTML = '<i>t</i> = <b>' + t + '</b> ' + unitName + (t === 1 ? '' : 's') + (spy > 1 && t >= spy ? ' (' + fmtT(t / spy, 1) + ' yr)' : '');
      var eqH = p.c > 0 ? p.d / p.c : Infinity, eqL = p.a > 0 ? p.b / p.a : Infinity;
      if (st.view === 'time') {
        var all = run.H.concat(run.L), lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
        st.pins.forEach(function (pn) {
          for (var i = 0; i <= Math.min(st.horizon, pn.H.length - 1); i++) { hi = Math.max(hi, pn.H[i], pn.L[i]); lo = Math.min(lo, pn.H[i], pn.L[i]); }
        });
        plotTime(u.svg, {
          xMax: st.horizon, tNow: t, tUnit: spy, xTitle: 't (' + unitName + 's)', ymin: lo, ymax: hi,
          series: [{ vals: run.H, color: COL_H, width: 1.8, label: 'H', dots: st.dots },
                   { vals: run.L, color: COL_L, width: 1.8, dash: '5 3', label: 'L', dots: st.dots }],
          pins: [].concat.apply([], st.pins.map(function (pn, k) {
            return [{ vals: pn.H, color: COL_H, dash: PIN_DASH[k % 4] }, { vals: pn.L, color: COL_L, dash: PIN_DASH[k % 4] }];
          })),
          hlines: st.eq ? [{ y: eqL, color: COL_L, label: 'b/a: hares grow if L is below' },
                           { y: eqH, color: COL_H, label: 'd/c: lynx grow if H is above' }] : []
        });
        u.svg.setAttribute('aria-label', 'Hare and lynx populations for t = 0 to ' + t + '. Now H = ' + fmtT(run.H[t], 2) + ', L = ' + fmtT(run.L[t], 2) + '.');
      } else {
        var mx = 0, my = 0, nx = 0, ny = 0;
        for (var i = 0; i <= run.n; i++) { mx = Math.max(mx, run.H[i]); my = Math.max(my, run.L[i]); nx = Math.min(nx, run.H[i]); ny = Math.min(ny, run.L[i]); }
        st.pins.forEach(function (pn) { for (var i = 0; i <= Math.min(st.horizon, pn.H.length - 1); i++) { mx = Math.max(mx, pn.H[i]); my = Math.max(my, pn.L[i]); } });
        if (st.eq) { if (isFinite(eqH)) mx = Math.max(mx, eqH); if (isFinite(eqL)) my = Math.max(my, eqL); }
        plotPhase(u.svg, {
          H: run.H, L: run.L, tNow: t, xmin: nx, ymin: ny, xmax: mx, ymax: my, showEq: st.eq, eqx: eqH, eqy: eqL,
          colH: COL_H, colL: COL_L, xMaxT: st.horizon,
          pins: st.pins.map(function (pn, k) { return { H: pn.H, L: pn.L, dash: PIN_DASH[k % 4] }; })
        });
        u.svg.setAttribute('aria-label', 'Phase plane: lynx L against hares H for t = 0 to ' + t + '.');
      }
      /* legend */
      var lg = '';
      if (st.view === 'time') {
        lg += '<span class="dl-key">' + dashSwatch(COL_H, '') + 'Hares <i>H</i></span>';
        lg += '<span class="dl-key">' + dashSwatch(COL_L, '5 3') + 'Lynx <i>L</i></span>';
      } else {
        lg += '<span class="dl-key">' + dashSwatch('#5a3e9b', '') + 'path of (<i>H</i>, <i>L</i>)</span>';
      }
      u.legend.innerHTML = lg;
      st.pins.forEach(function (pn, k) {
        var chip = el('span', 'dl-pin', dashSwatch(st.view === 'time' ? COL_H : '#7b8794', PIN_DASH[k % 4], 1.8, 0.7) + '<span>' + pn.label + '</span>');
        chip.title = chip.textContent;
        var x = btn('\u00d7'); x.className = ''; x.setAttribute('aria-label', 'Remove pinned run');
        x.addEventListener('click', function () { st.pins.splice(k, 1); render(); });
        chip.appendChild(x);
        u.legend.appendChild(chip);
      });
      /* summary */
      var sm = [];
      if (st.eq) sm.push('Hares grow while <i>L</i> &lt; <i>b</i>/<i>a</i> = <b>' + fmtT(eqL, 2) + '</b>; lynx grow while <i>H</i> &gt; <i>d</i>/<i>c</i> = <b>' + fmtT(eqH, 2) + '</b>.');
      var pk = localPeaks(run.H, t);
      if (pk.length) {
        var gaps = pk.length > 1 ? (pk[pk.length - 1] - pk[0]) / (pk.length - 1) : 0;
        sm.push('Hare peaks at <i>t</i> = ' + pk.slice(0, 6).join(', ') + (pk.length > 6 ? ', \u2026' : '') +
          (gaps ? ' (about every <b>' + fmtT(gaps, 0) + '</b> ' + unitName + 's' + (spy > 1 ? ' \u2248 ' + fmtT(gaps / spy, 1) + ' years' : '') + ')' : '') + '.');
      }
      u.sum.innerHTML = sm.join('<br>');
      u.sum.style.display = sm.length ? '' : 'none';
      /* this step */
      u.calc.innerHTML = calcHTML();
      /* warnings */
      var w = [];
      if (run.neg && run.neg.t <= t) w.push('At <i>t</i> = ' + run.neg.t + ' the ' + (run.neg.who === 'H' ? 'hare' : 'lynx') + ' population is negative (' + fmtT(run.neg.v, 3) +
        '). A real population can\u2019t go below 0, so the model stops making sense here.');
      if (run.blow && run.blow - 1 <= t) w.push('The populations blew up (grew past 10\u00b9\u00b2) at <i>t</i> = ' + run.blow + ', so the run stops there.');
      u.warn.innerHTML = w.join('<br>');
      u.warn.hidden = !w.length;
      stp.update();
      renderTable();
    }

    function calcHTML() {
      var p = st.p;
      if (st.t === 0) {
        return '<div class="dl-ct">This step</div><p class="dl-hint">Press <b>+1</b> to compute ' + sym('H', 1) + ' and ' + sym('L', 1) +
          ' from ' + sym('H', 0) + ' = ' + fmtT(p.H0, 4) + ' and ' + sym('L', 0) + ' = ' + fmtT(p.L0, 4) + '.</p>';
      }
      var k = st.t - 1, h = run.H[k], l = run.L[k];
      var births = p.b * h, eaten = p.a * l * h, fed = p.c * l * h, deaths = p.d * l;
      var K = String(k), K1 = String(k + 1);
      return '<div class="dl-ct">This step: t = ' + k + ' \u2192 ' + (k + 1) + '</div>' +
        '<div class="dl-cl"><span>' + sym('H', K1) + '</span><span>= ' + sym('H', K) + ' + <i>b</i>' + sym('H', K) + ' \u2212 <i>a</i>' + sym('L', K) + sym('H', K) + '</span></div>' +
        '<div class="dl-cl"><span></span><span>= ' + fmtT(h, 4) + ' + ' + paren(p.b) + parenV(h) + ' \u2212 ' + paren(p.a) + parenV(l) + parenV(h) + '</span></div>' +
        '<div class="dl-cl"><span></span><span>= ' + fmtT(h, 4) + ' + <span class="dl-up">' + fmtT(births, 4) + '</span> \u2212 <span class="dl-dn">' + fmtT(eaten, 4) +
          '</span> = <b>' + fmtT(run.H[k + 1], 4) + '</b></span></div>' +
        '<div class="dl-cl dl-why"><span></span><span><span class="dl-up">' + fmtT(births, 4) + ' born</span> \u00b7 <span class="dl-dn">' + fmtT(eaten, 4) + ' eaten</span></span></div>' +
        '<div class="dl-cl dl-gap"><span>' + sym('L', K1) + '</span><span>= ' + sym('L', K) + ' + <i>c</i>' + sym('L', K) + sym('H', K) + ' \u2212 <i>d</i>' + sym('L', K) + '</span></div>' +
        '<div class="dl-cl"><span></span><span>= ' + fmtT(l, 4) + ' + ' + paren(p.c) + parenV(l) + parenV(h) + ' \u2212 ' + paren(p.d) + parenV(l) + '</span></div>' +
        '<div class="dl-cl"><span></span><span>= ' + fmtT(l, 4) + ' + <span class="dl-up">' + fmtT(fed, 4) + '</span> \u2212 <span class="dl-dn">' + fmtT(deaths, 4) +
          '</span> = <b>' + fmtT(run.L[k + 1], 4) + '</b></span></div>' +
        '<div class="dl-cl dl-why"><span></span><span><span class="dl-up">' + fmtT(fed, 4) + ' from eating hares</span> \u00b7 <span class="dl-dn">' + fmtT(deaths, 4) + ' died</span></span></div>';
    }

    var tableKey = '';
    function renderTable() {
      if (!tbl.d.open) return;
      var key = st.t + '|' + run.n + '|' + JSON.stringify(st.p);
      if (key === tableKey) return;
      tableKey = key;
      var r = ['<div class="dl-tablewrap"><table><thead><tr><th><i>t</i></th><th>' + sym('H', 't') + '</th><th>' + sym('L', 't') + '</th></tr></thead><tbody>'];
      for (var i = 0; i <= st.t; i++) {
        r.push('<tr' + (i === st.t ? ' class="dl-now"' : '') + '><td>' + i + '</td><td' + (run.H[i] < 0 ? ' class="dl-neg"' : '') + '>' + fmt(run.H[i], 4) +
          '</td><td' + (run.L[i] < 0 ? ' class="dl-neg"' : '') + '>' + fmt(run.L[i], 4) + '</td></tr>');
      }
      r.push('</tbody></table></div>');
      tbl.body.innerHTML = r.join('');
      var wrap = tbl.body.firstChild; wrap.scrollTop = wrap.scrollHeight;
    }

    syncInputs();
    run = simPredPrey(st.p, st.horizon);
    st.t = cfg.start === 'zero' ? 0 : run.n;
    if (has(cfg, 't')) st.t = Math.max(0, Math.min(run.n, Math.round(+cfg.t)));
    if (cfg.pinFirst) bPin.click();
    render();
  }

  /* ------------------------------------------------------------------ */
  /* 9. SIR Lab                                                          */
  /* ------------------------------------------------------------------ */
  var COL_S = '#1f5fbf', COL_I = '#1e8a4c', COL_R = '#b8620f';

  function buildSIR(root, cfg) {
    var st = { p: {}, horizon: 60, t: 0, thr: false, dots: true, pins: [], preset: '' };
    var run = null;
    var allowed = Array.isArray(cfg.presets) && cfg.presets.length ? cfg.presets.filter(function (k) { return SIR_PRESETS[k]; }) : SIR_ORDER;
    if (!allowed.length) allowed = SIR_ORDER;

    function applyPreset(key) {
      var pr = SIR_PRESETS[key] || SIR_PRESETS.act426;
      st.p = {};
      ['N', 'I0', 'R0', 'a', 'b'].forEach(function (k) { st.p[k] = has(pr, k) ? pr[k] : SIR_BASE[k]; });
      st.preset = SIR_PRESETS[key] ? key : 'act426';
    }
    applyPreset(cfg.preset);
    ['N', 'I0', 'R0', 'a', 'b'].forEach(function (k) { if (has(cfg, k)) { st.p[k] = +cfg[k]; st.preset = ''; } });
    if (has(cfg, 'S0') && !has(cfg, 'N')) { st.p.N = +cfg.S0 + st.p.I0 + st.p.R0; st.preset = ''; }
    if (has(cfg, 'horizon')) st.horizon = Math.max(2, Math.min(5000, Math.round(+cfg.horizon)));
    st.thr = !!cfg.threshold;
    if (has(cfg, 'dots')) st.dots = !!cfg.dots;
    var stepWord = cfg.stepLabel || 'step';

    var u = shell(root, cfg.title || 'SIR Lab',
      '<div>' + sym('S', 't+1') + ' = ' + sym('S', 't') + ' \u2212 <i>b</i>' + sym('S', 't') + sym('I', 't') + '</div>' +
      '<div>' + sym('I', 't+1') + ' = ' + sym('I', 't') + ' + <i>b</i>' + sym('S', 't') + sym('I', 't') + ' \u2212 <i>a</i>' + sym('I', 't') + '</div>' +
      '<div>' + sym('R', 't+1') + ' = ' + sym('R', 't') + ' + <i>a</i>' + sym('I', 't') + '</div>');

    var stp = stepper(u, 10, 'Compute ten more steps', {
      t: function () { return st.t; }, n: function () { return run.n; },
      setT: function (t) { st.t = Math.max(0, Math.min(run.n, t)); render(); }
    });

    /* --- side --- */
    var pSetup = panel('Setup');
    var groups = [], seen = {};
    allowed.forEach(function (k) {
      var gname = SIR_PRESETS[k].group;
      if (!seen[gname]) { seen[gname] = { label: allowed.length > 3 ? gname : null, items: [] }; groups.push(seen[gname]); }
      seen[gname].items.push({ v: k, label: SIR_PRESETS[k].label });
    });
    groups.push({ label: null, items: [{ v: '', label: 'Custom' }] });
    var presetSel = selectEl(groups, st.preset);
    presetSel.setAttribute('aria-label', 'Starting setup');
    pSetup.appendChild(presetSel);
    u.side.appendChild(pSetup);

    var pRates = panel('Rates');
    var g = el('div', 'dl-grid2'), F = {};
    F.b = field('<i>b</i> <span class="dl-small">infection</span>');
    F.a = field('<i>a</i> <span class="dl-small">recovery</span>');
    g.appendChild(F.b.wrap); g.appendChild(F.a.wrap);
    pRates.appendChild(g);
    var r0line = el('div', 'dl-big');
    pRates.appendChild(r0line);
    u.side.appendChild(pRates);

    var pStart = panel('Start');
    var g2 = el('div', 'dl-grid2');
    F.N = field('<i>N</i> total');
    F.I0 = field(sym('I', '0') + ' infected');
    F.R0 = field(sym('R', '0') + ' recovered');
    var s0box = el('div', 'dl-field');
    s0box.appendChild(el('span', 'dl-cap', sym('S', '0') + ' = <i>N</i> \u2212 ' + sym('I', 0) + ' \u2212 ' + sym('R', 0)));
    var s0val = el('div', 'dl-big');
    s0val.style.marginTop = '4px';
    s0box.appendChild(s0val);
    [F.N.wrap, F.I0.wrap, F.R0.wrap, s0box].forEach(function (w) { g2.appendChild(w); });
    pStart.appendChild(g2);
    u.side.appendChild(pStart);
    var hzOpts = [20, 40, 60, 100, 200].map(function (n) { return { v: String(n), label: 'Run ' + n + ' ' + stepWord + 's' }; });
    if (!hzOpts.some(function (o) { return +o.v === st.horizon; })) hzOpts.push({ v: String(st.horizon), label: 'Run ' + st.horizon + ' ' + stepWord + 's' });
    var hzSel = selectEl([{ label: null, items: hzOpts }], String(st.horizon));
    hzSel.setAttribute('aria-label', 'How long to run');
    pSetup.appendChild(hzSel);

    var pShow = panel('Show and compare');
    var cThr = check('threshold line <i>S</i> = <i>a</i>/<i>b</i>', st.thr);
    var cDots = check('dots for each ' + stepWord, st.dots);
    pShow.appendChild(cThr.wrap); pShow.appendChild(cDots.wrap);
    var row = el('div', 'dl-row');
    var bPin = btn('Pin run', '', 'Keep a faded copy of this infection curve, labeled by its r0');
    var bClr = btn('Clear pins');
    row.appendChild(bPin); row.appendChild(bClr);
    pShow.appendChild(row);
    u.side.appendChild(pShow);

    var tbl = drawer(root, 'Table of values', cfg.table === 'open');

    /* r0 case counter (Activity 4.2.8) */
    var r0d = null, r0st = { r0: null, k: 6 };
    if (cfg.r0panel !== 'off' && cfg.r0panel !== false) {
      r0d = drawer(root, '<i>r</i><sub>0</sub> case counter (Activity 4.2.8)', cfg.r0panel === 'open');
      var rg = el('div', 'dl-r0grid');
      var fr0 = field('<i>r</i><sub>0</sub> <span class="dl-small">new cases per case</span>');
      var kf = el('label', 'dl-field');
      kf.appendChild(el('span', 'dl-cap', '5-day periods'));
      var kSel = selectEl([{ label: null, items: [1, 2, 3, 4, 5, 6].map(function (k) { return { v: String(k), label: k + ' (' + (5 * k) + ' days)' }; }) }], '6');
      kf.appendChild(kSel);
      rg.appendChild(fr0.wrap); rg.appendChild(kf);
      r0d.body.appendChild(rg);
      var chips = el('div', 'dl-chips');
      var chipModel = btn('this model');
      chips.appendChild(chipModel);
      [['1.25', 'distancing'], ['2.38', 'original'], ['3.28', 'Feb 2020'], ['5.1', 'Delta'], ['10', 'Omicron']].forEach(function (c) {
        var b = btn(c[0] + ' <span class="dl-small">' + c[1] + '</span>');
        b.addEventListener('click', function () { r0st.r0 = +c[0]; setField(fr0, r0st.r0); renderR0(); });
        chips.appendChild(b);
      });
      r0d.body.appendChild(chips);
      var r0out = el('div', '');
      r0d.body.appendChild(r0out);
      chipModel.addEventListener('click', function () { r0st.r0 = r0Model(); setField(fr0, r0st.r0); renderR0(); });
      bindNum(fr0, function (x) { return x >= 0 && x <= 1000; }, function (x) { r0st.r0 = x; renderR0(); });
      fr0.sync = function () { setField(fr0, r0st.r0); };
      kSel.addEventListener('change', function () { r0st.k = +kSel.value; renderR0(); });
      if (has(cfg, 'r0')) r0st.r0 = +cfg.r0;
    }
    function r0Model() { return st.p.a > 0 ? st.p.b * st.p.N / st.p.a : Infinity; }
    function renderR0() {
      if (!r0d) return;
      var r0 = r0st.r0 == null ? r0Model() : r0st.r0;
      if (!isFinite(r0)) { r0out.innerHTML = ''; return; }
      if (r0st.r0 == null) setField(fr0, r0);
      var rows = ['<div class="dl-tablewrap"><table><thead><tr><th>period</th><th>days</th><th>new cases <i>r</i><sub>0</sub><sup>k</sup></th><th>total <i>C</i><sub>k</sub></th></tr></thead><tbody>'];
      var pw = 1, tot = 0;
      for (var k = 1; k <= r0st.k; k++) {
        pw *= r0; tot += pw;
        rows.push('<tr><td>' + k + '</td><td>' + 5 * k + '</td><td>' + bigNum(pw) + '</td><td>' + bigNum(tot) + '</td></tr>');
      }
      rows.push('</tbody></table></div>');
      rows.push('<p class="dl-conc">Within ' + 5 * r0st.k + ' days, one case causes about <b>' + bigNum(tot) + '</b> new cases (' +
        '<i>r</i><sub>0</sub> = ' + fmtParam(r0) + ').</p>');
      r0out.innerHTML = rows.join('');
    }
    function bigNum(x) { return Math.abs(x) < 100 ? fmtT(x, 2, true) : fmt(x, 0, true); }

    /* --- wiring --- */
    function syncInputs() {
      ['a', 'b', 'N', 'I0', 'R0'].forEach(function (k) { setField(F[k], st.p[k]); });
      presetSel.value = allowed.indexOf(st.preset) >= 0 ? st.preset : '';
    }
    var okRule = { a: function (x) { return x >= 0 && x <= 1; }, b: function (x) { return x >= 0; },
                   N: function (x) { return x > 0; }, I0: function (x) { return x >= 0; }, R0: function (x) { return x >= 0; } };
    ['a', 'b', 'N', 'I0', 'R0'].forEach(function (k) {
      F[k].sync = function () { setField(F[k], st.p[k]); };
      bindNum(F[k], okRule[k], function (x) { st.p[k] = x; st.preset = ''; presetSel.value = ''; recompute(); });
    });
    presetSel.addEventListener('change', function () {
      if (!presetSel.value) return;
      applyPreset(presetSel.value); syncInputs(); recompute();
    });
    hzSel.addEventListener('change', function () { var atEnd = st.t >= run.n; st.horizon = +hzSel.value; recompute(atEnd); });
    cThr.input.addEventListener('change', function () { st.thr = cThr.input.checked; render(); });
    cDots.input.addEventListener('change', function () { st.dots = cDots.input.checked; render(); });
    bPin.addEventListener('click', function () {
      if (st.pins.length >= 4) st.pins.shift();
      var r0 = r0Model();
      var diff = [];
      [['b', '<i>b</i>'], ['a', '<i>a</i>'], ['N', '<i>N</i>'], ['I0', sym('I', 0)], ['R0', sym('R', 0)]].forEach(function (q) {
        if (st.p[q[0]] !== SIR_BASE[q[0]]) diff.push(q[1] + ' = ' + fmtParam(st.p[q[0]]));
      });
      st.pins.push({ I: run.I.slice(), label: 'r\u2080 = ' + fmtT(r0, 2),
        long: '<i>r</i><sub>0</sub> = ' + fmtT(r0, 2) + ': ' + (diff.length ? diff.join(', ') : 'book values') });
      render();
    });
    bClr.addEventListener('click', function () { st.pins = []; render(); });
    tbl.d.addEventListener('toggle', function () { renderTable(); });

    function recompute(toEnd) {
      var wasEnd = run && st.t >= run.n;
      run = simSIR(st.p, st.horizon);
      if (toEnd || wasEnd) st.t = run.n;
      st.t = Math.min(st.t, run.n);
      render();
    }

    function peakInfo(t) {
      /* peak of I among 0..t, and whether I has started falling after it */
      var pk = 0;
      for (var i = 1; i <= t; i++) if (run.I[i] > run.I[pk]) pk = i;
      return { i: pk, v: run.I[pk], falling: pk < t };
    }

    function render() {
      var t = st.t, p = st.p, S0 = p.N - p.I0 - p.R0, r0 = r0Model(), thr = p.b > 0 ? p.a / p.b : Infinity;
      u.tnow.innerHTML = '<i>t</i> = <b>' + t + '</b>';
      s0val.innerHTML = S0 < 0 ? '<span style="color:var(--bad)">' + fmtT(S0, 2, true) + '</span>' : '<b>' + fmtT(S0, 2, true) + '</b>';
      r0line.innerHTML = '<i>r</i><sub>0</sub> \u2248 <i>bN</i>/<i>a</i> = <b>' + (isFinite(r0) ? fmtT(r0, 3, true) : '\u221e') + '</b> ' +
        (isFinite(r0) ? (r0 > 1 ? '<span class="dl-small">(&gt; 1: spreads)</span>' : r0 < 1 ? '<span class="dl-small">(&lt; 1: dies out)</span>' : '') : '');
      var lo = 0, hi = 0;
      ['S', 'I', 'R'].forEach(function (k) { for (var i = 0; i <= run.n; i++) { lo = Math.min(lo, run[k][i]); hi = Math.max(hi, run[k][i]); } });
      st.pins.forEach(function (pn) { for (var i = 0; i <= Math.min(st.horizon, pn.I.length - 1); i++) hi = Math.max(hi, pn.I[i]); });
      var pk = peakInfo(t), marks = [];
      if (pk.falling && pk.i > 0) marks.push({ i: pk.i, v: pk.v, color: COL_I, text: 'peak ' + fmtT(pk.v, 1, true) + ' at t = ' + pk.i });
      plotTime(u.svg, {
        xMax: st.horizon, tNow: t, tUnit: 1, xTitle: 't (' + stepWord + 's)', ymin: lo, ymax: hi,
        series: [{ vals: run.S, color: COL_S, width: 1.8, label: 'S', dots: st.dots },
                 { vals: run.I, color: COL_I, width: 2.6, label: 'I', dots: st.dots },
                 { vals: run.R, color: COL_R, width: 1.8, dash: '6 3', label: 'R', dots: st.dots }],
        pins: st.pins.map(function (pn, k) { return { vals: pn.I, color: COL_I, dash: PIN_DASH[k % 4], label: pn.label }; }),
        hlines: st.thr && isFinite(thr) ? [{ y: thr, color: COL_S, label: 'a/b: I grows while S is above' }] : [],
        marks: marks
      });
      u.svg.setAttribute('aria-label', 'S, I and R for t = 0 to ' + t + '. Now S = ' + fmtT(run.S[t], 2) + ', I = ' + fmtT(run.I[t], 2) + ', R = ' + fmtT(run.R[t], 2) + '.');
      var lg = '<span class="dl-key">' + dashSwatch(COL_S, '') + 'Susceptible <i>S</i></span>' +
               '<span class="dl-key">' + dashSwatch(COL_I, '', 3) + 'Infected <i>I</i></span>' +
               '<span class="dl-key">' + dashSwatch(COL_R, '6 3') + 'Recovered <i>R</i></span>';
      u.legend.innerHTML = lg;
      st.pins.forEach(function (pn, k) {
        var chip = el('span', 'dl-pin', dashSwatch(COL_I, PIN_DASH[k % 4], 1.8, 0.7) + '<span>' + pn.long + '</span>');
        chip.title = chip.textContent;
        var x = btn('\u00d7'); x.className = ''; x.setAttribute('aria-label', 'Remove pinned run');
        x.addEventListener('click', function () { st.pins.splice(k, 1); render(); });
        chip.appendChild(x);
        u.legend.appendChild(chip);
      });
      var sm = [];
      if (t === 0) sm.push('Press <b>+1</b> or <b>Run</b> to start the outbreak.');
      else if (p.I0 === 0 && run.I[t] === 0) sm.push('No one is infected (' + sym('I', 0) + ' = 0), so nothing changes.');
      else if (pk.falling && pk.i === 0) sm.push('<i>I</i> falls from the start: the infection dies out.');
      else if (pk.falling) sm.push('Peak: <b>' + fmtT(pk.v, 2, true) + '</b> infected at <i>t</i> = <b>' + pk.i + '</b>.');
      else sm.push('<i>I</i> is still rising.');
      if (t > 0) sm.push('Never infected so far: <i>S</i> = ' + fmtT(run.S[t], 2, true) + ' (' + fmtT(100 * run.S[t] / p.N, 1) + '% of <i>N</i>).');
      if (st.thr && isFinite(thr)) sm.push('<i>I</i> grows exactly while <i>S</i> &gt; <i>a</i>/<i>b</i> = ' + fmtT(thr, 2, true) + ' = <i>N</i>/<i>r</i><sub>0</sub>.');
      u.sum.innerHTML = sm.join('<br>');
      u.calc.innerHTML = calcHTML();
      var w = [];
      if (S0 < 0) w.push(sym('I', 0) + ' + ' + sym('R', 0) + ' is larger than <i>N</i>, so ' + sym('S', 0) + ' would be negative. Check the start values.');
      if (run.neg && run.neg.t <= t) {
        var k = run.neg.t - 1;
        w.push('At <i>t</i> = ' + run.neg.t + ', ' + (run.neg.who === 'S' ? '<i>S</i>' : '<i>I</i>') + ' is negative (' + fmtT(run.neg.v, 2, true) + '). ' +
          (run.neg.who === 'S' ? 'The step before, <i>b</i>' + sym('I', k) + ' = ' + fmtT(p.b * run.I[k], 3) + ' was bigger than 1, so the model removed more people from <i>S</i> than there were. '
            : '') + 'A real population can\u2019t go below 0, so the model stops making sense here.');
      }
      if (run.blow && run.blow - 1 <= t) w.push('The values blew up at <i>t</i> = ' + run.blow + ', so the run stops there.');
      u.warn.innerHTML = w.join('<br>');
      u.warn.hidden = !w.length;
      stp.update();
      renderTable();
      renderR0();
    }

    function calcHTML() {
      var p = st.p;
      if (st.t === 0) {
        return '<div class="dl-ct">This step</div><p class="dl-hint">Press <b>+1</b> to compute ' + sym('S', 1) + ', ' + sym('I', 1) + ' and ' + sym('R', 1) +
          ' from ' + sym('S', 0) + ' = ' + fmtT(run.S[0], 4, true) + ', ' + sym('I', 0) + ' = ' + fmtT(p.I0, 4, true) + ', ' + sym('R', 0) + ' = ' + fmtT(p.R0, 4, true) + '.</p>';
      }
      var k = st.t - 1, s = run.S[k], i = run.I[k], r = run.R[k], K = String(k), K1 = String(k + 1);
      var inf = p.b * s * i, rec = p.a * i;
      var c = function (x) { return fmtT(x, 4, true); };
      var pv = function (x) { return '(' + fmtT(x, 4, true) + ')'; };
      return '<div class="dl-ct">This step: t = ' + k + ' \u2192 ' + (k + 1) + '</div>' +
        '<div class="dl-cl dl-why"><span></span><span>new infections <i>b</i>' + sym('S', K) + sym('I', K) + ' = ' + paren(p.b) + pv(s) + pv(i) + ' = <b class="dl-dn">' + c(inf) + '</b></span></div>' +
        '<div class="dl-cl dl-why"><span></span><span>recoveries <i>a</i>' + sym('I', K) + ' = ' + paren(p.a) + pv(i) + ' = <b class="dl-up">' + c(rec) + '</b></span></div>' +
        '<div class="dl-cl dl-gap"><span>' + sym('S', K1) + '</span><span>= ' + c(s) + ' \u2212 <span class="dl-dn">' + c(inf) + '</span> = <b>' + c(run.S[k + 1]) + '</b></span></div>' +
        '<div class="dl-cl"><span>' + sym('I', K1) + '</span><span>= ' + c(i) + ' + <span class="dl-dn">' + c(inf) + '</span> \u2212 <span class="dl-up">' + c(rec) + '</span> = <b>' + c(run.I[k + 1]) + '</b></span></div>' +
        '<div class="dl-cl"><span>' + sym('R', K1) + '</span><span>= ' + c(r) + ' + <span class="dl-up">' + c(rec) + '</span> = <b>' + c(run.R[k + 1]) + '</b></span></div>' +
        '<div class="dl-cl dl-why dl-gap"><span></span><span>check: ' + sym('S', K1) + ' + ' + sym('I', K1) + ' + ' + sym('R', K1) + ' = ' +
          c(run.S[k + 1] + run.I[k + 1] + run.R[k + 1]) + ' = <i>N</i></span></div>';
    }

    var tableKey = '';
    function renderTable() {
      if (!tbl.d.open) return;
      var key = st.t + '|' + run.n + '|' + JSON.stringify(st.p);
      if (key === tableKey) return;
      tableKey = key;
      var r = ['<div class="dl-tablewrap"><table><thead><tr><th><i>t</i></th><th>' + sym('S', 't') + '</th><th>' + sym('I', 't') + '</th><th>' + sym('R', 't') +
        '</th><th><i>S</i>+<i>I</i>+<i>R</i></th></tr></thead><tbody>'];
      for (var i = 0; i <= st.t; i++) {
        r.push('<tr' + (i === st.t ? ' class="dl-now"' : '') + '><td>' + i + '</td><td' + (run.S[i] < 0 ? ' class="dl-neg"' : '') + '>' + fmt(run.S[i], 2, true) +
          '</td><td' + (run.I[i] < 0 ? ' class="dl-neg"' : '') + '>' + fmt(run.I[i], 2, true) + '</td><td>' + fmt(run.R[i], 2, true) + '</td><td>' +
          fmt(run.S[i] + run.I[i] + run.R[i], 2, true) + '</td></tr>');
      }
      r.push('</tbody></table></div>');
      tbl.body.innerHTML = r.join('');
      var wrap = tbl.body.firstChild; wrap.scrollTop = wrap.scrollHeight;
    }

    syncInputs();
    run = simSIR(st.p, st.horizon);
    st.t = cfg.start === 'zero' ? 0 : run.n;
    if (has(cfg, 't')) st.t = Math.max(0, Math.min(run.n, Math.round(+cfg.t)));
    if (cfg.pinFirst) bPin.click();
    render();
  }

  /* ------------------------------------------------------------------ */
  /* 10. Finding the mount, choosing the config, sizing the iframe        */
  /* ------------------------------------------------------------------ */
  function frameEl() { try { return window.frameElement; } catch (_) { return null; } }

  function configKeyFrom(id) {
    if (!id) return null;
    var s = String(id).toLowerCase().replace(/\.html?$/, '').replace(/-if$/, '').replace(/-slate$/, '');
    s = s.replace(/_.*$/, '').replace(/^dds-(lab-)?/, '');
    if (BUILTIN_CONFIGS[s]) return s;
    var best = null;
    Object.keys(BUILTIN_CONFIGS).forEach(function (k) { if (s.indexOf(k + '-') === 0 && (!best || k.length > best.length)) best = k; });
    if (best) return best;
    if (/(^|[^a-z])sir([^a-z]|$)|epidem/.test(s)) return 'sir';
    if (/pred|prey|lynx|hare|lotka/.test(s)) return 'predprey';
    return null;
  }

  function parseCfgAttr(v) {
    if (!v) return null;
    v = String(v).trim();
    if (v.charAt(0) === '{') { try { return JSON.parse(v); } catch (_) { return null; } }
    var k = configKeyFrom(v);
    return k ? Object.assign({}, BUILTIN_CONFIGS[k]) : null;
  }

  function resolveConfig(mount) {
    var cfg = parseCfgAttr(mount.getAttribute('data-dds-lab')) || parseCfgAttr(mount.getAttribute('data-dds-lab-config'));
    if (!cfg) {
      var fe = frameEl(), ids = [mount.id, fe && fe.id, location.pathname.split('/').pop()];
      for (var i = 0; i < ids.length && !cfg; i++) { var k = configKeyFrom(ids[i]); if (k) cfg = Object.assign({}, BUILTIN_CONFIGS[k]); }
    }
    if (!cfg && Array.isArray(window.DDS_LAB_QUEUE) && window.DDS_LAB_QUEUE.length) {
      var q = window.DDS_LAB_QUEUE.shift();
      cfg = typeof q === 'string' ? parseCfgAttr(q) : q;
    }
    if (!cfg) {
      var m = /[?&]dds=([^&#]+)/.exec(location.search);
      if (m) cfg = parseCfgAttr(decodeURIComponent(m[1]));
    }
    cfg = cfg || Object.assign({}, BUILTIN_CONFIGS.predprey);
    if (!cfg.model) cfg.model = /sir/i.test(String(cfg.preset || '')) || SIR_PRESETS[cfg.preset] ? 'sir' : 'predprey';
    return cfg;
  }

  function looksLikeSlate(n) {
    return n && n.nodeType === 1 && !/^(SCRIPT|STYLE|LINK|META)$/.test(n.tagName) &&
      ((n.id && /slate/i.test(n.id)) || (n.classList && n.classList.contains('slate')) || n.hasAttribute('data-dds-lab'));
  }
  function free(n) { return !n.classList.contains('dds-lab'); }

  /* PreTeXt: <div style="aspect-ratio:\u2026"><div id="X-slate" style="width:600px;height:\u2026"></div></div><script src=\u2026>
     so look at each preceding sibling itself AND inside it, nearest first. */
  function findSlateNear(script) {
    if (!script || !script.parentNode) return null;
    for (var node = script.previousElementSibling; node; node = node.previousElementSibling) {
      if (looksLikeSlate(node) && free(node)) return node;
      var inner = node.querySelectorAll ? node.querySelectorAll('[id*="slate"], .slate, [data-dds-lab]') : [];
      for (var i = inner.length - 1; i >= 0; i--) if (free(inner[i])) return inner[i];
    }
    return null;
  }

  function releaseBox(el) {
    if (!el || el === document.body || el === document.documentElement) return;
    var st = el.getAttribute('style') || '';
    if (!/aspect-ratio|height/i.test(st) && !el.hasAttribute('height')) return;
    el.style.setProperty('aspect-ratio', 'auto');
    el.style.setProperty('height', 'auto');
    el.removeAttribute('height');
  }

  function trimIframeChrome(mount) {
    mount.style.setProperty('width', '100%');
    mount.style.setProperty('max-width', '100%');
    mount.removeAttribute('width');
    releaseBox(mount);
    releaseBox(mount.parentElement);
    var fe = frameEl();
    if (!fe) return;
    fe.style.setProperty('max-width', '100%');
    var top = mount;
    while (top.parentElement && top.parentElement !== document.body) top = top.parentElement;
    var visibleBefore = false;
    for (var n = top.previousElementSibling; n; n = n.previousElementSibling) {
      if (/^(SCRIPT|STYLE|LINK|META)$/.test(n.tagName)) continue;
      var hidden = false;
      try { hidden = window.getComputedStyle(n).display === 'none'; } catch (_) {}
      if (!hidden) { visibleBefore = true; break; }
    }
    if (!visibleBefore) {
      [document.documentElement, document.body].forEach(function (e) { e.style.setProperty('margin', '0'); e.style.setProperty('padding', '0'); });
      document.body.style.setProperty('max-width', 'none');
    }
  }

  function keepFrameSized() {
    var fe = frameEl();
    if (!fe || window.__ddsLabSizer) return;
    window.__ddsLabSizer = true;
    var px = function (v) { return parseFloat(v) || 0; };
    var contentHeight = function () {
      var sy = window.pageYOffset || 0, bottom = 0;
      for (var i = 0; i < document.body.children.length; i++) {
        var e = document.body.children[i];
        if (/^(SCRIPT|STYLE|LINK|META)$/.test(e.tagName)) continue;
        var cs = window.getComputedStyle(e);
        if (cs.display === 'none' || cs.position === 'fixed') continue;
        bottom = Math.max(bottom, e.getBoundingClientRect().bottom + sy + px(cs.marginBottom));
      }
      var labs = document.querySelectorAll('.dds-lab');
      for (var j = 0; j < labs.length; j++) bottom = Math.max(bottom, labs[j].getBoundingClientRect().top + sy + labs[j].scrollHeight);
      var bs = window.getComputedStyle(document.body);
      return Math.ceil(bottom + px(bs.paddingBottom) + px(bs.marginBottom));
    };
    var last = 0, queued = false;
    var apply = function () {
      queued = false;
      var h = contentHeight() + 4;
      if (h > 20 && Math.abs(h - last) > 1) {
        last = h;
        fe.style.setProperty('height', h + 'px', 'important');
        fe.style.setProperty('aspect-ratio', 'auto', 'important');
        fe.removeAttribute('height');
        var w = fe.parentElement;            /* PreTeXt may wrap the iframe in an aspect-ratio box too */
        if (w && /aspect-ratio|height/i.test(w.getAttribute('style') || '')) {
          w.style.setProperty('aspect-ratio', 'auto', 'important');
          w.style.setProperty('height', 'auto', 'important');
        }
      }
    };
    var soon = function () { if (!queued) { queued = true; requestAnimationFrame(apply); } };
    apply();
    requestAnimationFrame(apply);
    window.addEventListener('load', apply);
    window.addEventListener('resize', soon);
    document.addEventListener('toggle', soon, true);
    document.addEventListener('click', function () { setTimeout(soon, 0); }, true);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(apply);
    [250, 1000, 2500].forEach(function (ms) { setTimeout(apply, ms); });
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(soon);
      ro.observe(document.body);
      var labs = document.querySelectorAll('.dds-lab');
      for (var i = 0; i < labs.length; i++) ro.observe(labs[i]);
    }
  }

  function build(mount, cfgOverride) {
    if (!mount || mount.classList.contains('dds-lab')) return;
    injectCSS();
    var cfg = cfgOverride || resolveConfig(mount);
    try {
      trimIframeChrome(mount);
      if (cfg.model === 'sir') buildSIR(mount, cfg); else buildPredPrey(mount, cfg);
    } catch (err) {
      mount.classList.add('dds-lab');
      mount.innerHTML = '<p style="color:#b42318">DDS Lab could not start: ' + esc(err && err.message || err) + '</p>';
      if (window.console) console.error(err);
    }
    keepFrameSized();
  }

  function start() {
    /* explicit markers first (standalone pages), then PreTeXt's slate, then a fresh div */
    var tagged = document.querySelectorAll('[data-dds-lab]:not(.dds-lab)');
    if (tagged.length) { for (var i = 0; i < tagged.length; i++) build(tagged[i]); return; }
    var slate = findSlateNear(SCRIPT);
    if (slate) { build(slate); return; }
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', start, { once: true }); return; }
    if (document.querySelector('[data-dds-lab]')) return;   /* a second copy of this script on a marked page */
    var div = document.createElement('div');
    if (SCRIPT && SCRIPT.parentNode && SCRIPT.parentNode !== document.head) SCRIPT.parentNode.insertBefore(div, SCRIPT.nextSibling);
    else document.body.appendChild(div);
    build(div);
  }

  if (!window.DDSLab) {
    window.DDSLab = { simPredPrey: simPredPrey, simSIR: simSIR, casesAfter: casesAfter, configs: BUILTIN_CONFIGS,
      presets: { predprey: PP_PRESETS, sir: SIR_PRESETS }, configKeyFrom: configKeyFrom,
      mount: function (elm, cfg) { build(elm, cfg ? Object.assign({}, cfg) : null); } };
  }
  start();
})();