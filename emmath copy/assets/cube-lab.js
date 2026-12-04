/* =========================================================================
   Cube Lab (mount version) — an interactive companion for Chapter 1 of
   "Explorations in Modern Mathematics" (emmath.org)

   For use with PreTeXt's <interactive platform="javascript"> pattern:

     <interactive platform="javascript" xml:id="cube-lab-eg1"
                  source="cube-lab.js" aspect="4:3">
       <slate xml:id="cube-lab-eg1-slate" surface="div"/>
     </interactive>

   This file finds its own <slate> div at run time (see findMount below), so
   the same cube-lab.js can be @source for every instance in the chapter —
   only the xml:id of each <slate> needs to be distinct, which PreTeXt
   requires anyway. Per-instance settings (which move to preload, whether to
   show the analysis panel, etc.) are read from, in priority order: this
   slate's data-cube-lab-config attribute (a JSON string), a same-page
   window.CUBE_LAB_QUEUE array (push one config object per instance, in
   document order, right before each <interactive>), a single shared
   window.CUBE_LAB_CONFIG object, or the page's own URL query string.
   See README.md for details and a worked example of each.
   ========================================================================= */
"use strict";
(function(){

/* Capture this NOW, synchronously, while it's still valid — document.currentScript
   is only set during a classic script's own top-level execution and is already null
   by the time any deferred callback (DOMContentLoaded, a timeout, ...) runs. Because
   our script tag is always placed after the <slate> div it belongs to, everything we
   need (that preceding sibling) already exists in the DOM at this point regardless —
   browsers build the DOM top-to-bottom as they parse, so we don't need to wait for
   the rest of the page to finish loading. */
const HOST_SCRIPT = document.currentScript;

const CUBE_LAB_CSS = '\n  .cube-lab{\n    --ink:#10151b;\n    --ink-soft:#5c6874;\n    --paper:#f2f4f7;\n    --card:#ffffff;\n    --line:#d6dce4;\n    --line-soft:#e7ebf0;\n    --accent:#4b3fbf;\n    --accent-soft:#ece9fb;\n    --plastic:#1b1f26;\n    --good:#0f7a52;\n    --warn:#a5350f;\n    --u:#fbfbfa; --d:#f2ca20; --f:#f07514; --r:#17a75a; --b:#cf2033; --l:#1060c4;\n    --mono:ui-monospace,"SF Mono",SFMono-Regular,"Cascadia Mono",Menlo,Consolas,monospace;\n    --sans:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;\n  }\n  @media (prefers-color-scheme: dark){\n    .cube-lab{ --ink:#e9edf2; --ink-soft:#9aa6b4; --paper:#11151a; --card:#181d24;\n           --line:#2d3641; --line-soft:#232a33; --accent:#a99bff; --accent-soft:#262038;\n           --plastic:#0a0c0f; --good:#4ec98f; --warn:#ff9166; }\n  }\n  .cube-lab[data-theme="light"]{ color-scheme:light; }\n  .cube-lab[data-theme="dark"]{ color-scheme:dark;\n    --ink:#e9edf2; --ink-soft:#9aa6b4; --paper:#11151a; --card:#181d24;\n    --line:#2d3641; --line-soft:#232a33; --accent:#a99bff; --accent-soft:#262038;\n    --plastic:#0a0c0f; --good:#4ec98f; --warn:#ff9166; }\n\n  .cube-lab, .cube-lab *{box-sizing:border-box}\n  .cube-lab{\n    all:initial; box-sizing:border-box; display:block;\n    background:var(--paper); color:var(--ink); font-family:var(--sans);\n    font-size:15px; line-height:1.5; padding:14px; border-radius:10px;\n    max-width:900px;\n  }\n  .cube-lab *{ box-sizing:border-box; font-family:inherit; }\n  /* ---------- header ---------- */\n  .cube-lab .cl-head{margin:0 0 12px}\n  .cube-lab .eyebrow{\n    font-family:var(--mono); font-size:11px; letter-spacing:.14em; text-transform:uppercase;\n    color:var(--ink-soft); margin:0 0 4px;\n  }\n  .cube-lab .cl-head h1{font-size:19px; margin:0; letter-spacing:-.01em; font-weight:650}\n  .cube-lab .cl-head p.caption{margin:5px 0 0; color:var(--ink-soft); font-size:14px; max-width:62ch}\n\n  /* ---------- layout ---------- */\n  .cube-lab .cl-body{display:grid; grid-template-columns:minmax(0,1fr) clamp(220px,40%,268px); gap:12px; align-items:start}\n  @media (max-width:520px){ .cube-lab .cl-body{grid-template-columns:minmax(0,1fr)} }\n\n  .cube-lab .card{background:var(--card); border:1px solid var(--line); border-radius:10px}\n  .cube-lab .stages{display:grid; gap:10px; grid-template-columns:1fr}\n  .cube-lab .stages.two{grid-template-columns:1fr 1fr}\n  .cube-lab .stages:not(.two){max-width:440px; width:100%; margin:0 auto}\n  @media (max-width:520px){ .cube-lab .stages.two{grid-template-columns:1fr} }\n\n  .cube-lab .stage{padding:8px 8px 6px; position:relative; overflow:hidden}\n  .cube-lab .stage-bar{\n    display:flex; align-items:baseline; gap:8px; padding:0 4px 6px; min-height:20px;\n    font-family:var(--mono); font-size:11px; letter-spacing:.1em; text-transform:uppercase; color:var(--ink-soft);\n  }\n  .cube-lab .stage-bar .flag{margin-left:auto; letter-spacing:.1em; font-weight:700}\n  .cube-lab .flag.on{color:var(--good)}\n  .cube-lab .flag.off{color:var(--ink-soft); opacity:.55}\n  .cube-lab svg.view{display:block; width:100%; height:auto; touch-action:none; cursor:grab; user-select:none}\n  .cube-lab svg.view.dragging{cursor:grabbing}\n  .cube-lab svg.view:focus-visible{outline:2px solid var(--accent); outline-offset:2px; border-radius:6px}\n  .cube-lab .sticker{transition:opacity .18s ease}\n  .cube-lab .sticker.dim{opacity:.22}\n  .cube-lab .slotlabel{font-family:var(--mono); font-weight:700; pointer-events:none}\n  .cube-lab .tagtext{font-family:var(--mono); font-weight:700; pointer-events:none}\n\n  /* ---------- ribbon (signature) ---------- */\n  .cube-lab .ribbon{\n    margin-top:10px; padding:9px 10px; display:flex; align-items:center; gap:10px; flex-wrap:wrap;\n  }\n  .cube-lab .ribbon-label{\n    font-family:var(--mono); font-size:10px; letter-spacing:.14em; text-transform:uppercase;\n    color:var(--ink-soft); flex:0 0 auto;\n  }\n  .cube-lab .chips{display:flex; gap:3px; flex-wrap:wrap; flex:1 1 220px; min-height:26px; align-items:center}\n  .cube-lab .chip{\n    font-family:var(--mono); font-size:14px; font-weight:600; line-height:1;\n    padding:6px 7px; border-radius:5px; border:1px solid var(--line);\n    background:var(--card); color:var(--ink); white-space:nowrap;\n  }\n  .cube-lab .chip.done{opacity:.4}\n  .cube-lab .chip.now{background:var(--ink); color:var(--card); border-color:var(--ink)}\n  .cube-lab .chip sub{font-size:9px}\n  .cube-lab .chips .empty{font-family:var(--mono); font-size:12px; color:var(--ink-soft)}\n  .cube-lab .counter{\n    font-family:var(--mono); font-size:13px; font-variant-numeric:tabular-nums;\n    color:var(--ink-soft); flex:0 0 auto; display:flex; align-items:center; gap:8px;\n  }\n  .cube-lab .stamp{\n    font-family:var(--mono); font-size:11px; letter-spacing:.12em; font-weight:700;\n    padding:3px 6px; border-radius:4px; border:1px solid transparent; text-transform:uppercase;\n  }\n  .cube-lab .stamp.solved{color:var(--good); border-color:currentColor}\n  .cube-lab .stamp.hidden{visibility:hidden}\n\n  /* ---------- controls ---------- */\n  .cube-lab .panel{padding:10px}\n  .cube-lab .panel + .panel{margin-top:10px}\n  .cube-lab .panel h2{\n    font-family:var(--mono); font-size:10px; letter-spacing:.14em; text-transform:uppercase;\n    color:var(--ink-soft); margin:0 0 8px; font-weight:600;\n  }\n  .cube-lab button{font:inherit; color:inherit}\n  .cube-lab .btn{\n    font-family:var(--mono); font-size:13px; padding:6px 9px; border-radius:6px;\n    border:1px solid var(--line); background:var(--card); cursor:pointer; line-height:1.2;\n  }\n  .cube-lab .btn:hover{border-color:var(--accent); color:var(--accent)}\n  .cube-lab .btn:active{transform:translateY(1px)}\n  .cube-lab .btn:focus-visible{outline:2px solid var(--accent); outline-offset:2px}\n  .cube-lab .btn.wide{width:100%; text-align:center}\n  .cube-lab .btn.solid{background:var(--ink); color:var(--card); border-color:var(--ink)}\n  .cube-lab .btn.solid:hover{background:var(--accent); border-color:var(--accent); color:#fff}\n  .cube-lab .btn[aria-pressed="true"]{background:var(--accent-soft); border-color:var(--accent); color:var(--accent)}\n  .cube-lab .row{display:flex; gap:6px; flex-wrap:wrap}\n  .cube-lab .turns{display:grid; grid-template-columns:repeat(4,1fr); gap:5px}\n  .cube-lab .turns .btn{padding:7px 0; text-align:center}\n  .cube-lab .turns .btn.slice{grid-column:span 2}\n  .cube-lab .algrow{display:flex; gap:6px; margin-bottom:6px}\n  .cube-lab input[type=text]{\n    font-family:var(--mono); font-size:16px; padding:9px 8px; flex:1 1 auto; min-width:0;\n    border:1px solid var(--line); border-radius:6px; background:var(--card); color:var(--ink);\n  }\n  .cube-lab input[type=text]:focus{outline:2px solid var(--accent); outline-offset:-1px; border-color:var(--accent)}\n  .cube-lab select{\n    font-family:var(--mono); font-size:16px; padding:8px 6px; width:100%;\n    border:1px solid var(--line); border-radius:6px; background:var(--card); color:var(--ink);\n  }\n  .cube-lab .err{color:var(--warn); font-size:12.5px; margin:6px 0 0; min-height:0}\n  .cube-lab .hint{color:var(--ink-soft); font-size:12.5px; margin:6px 0 0}\n  .cube-lab .toggles{display:grid; gap:5px}\n\n  /* ---------- analysis ---------- */\n  .cube-lab .analysis{margin-top:10px; padding:10px}\n  .cube-lab .analysis > summary{\n    font-family:var(--mono); font-size:10px; letter-spacing:.14em; text-transform:uppercase;\n    color:var(--ink-soft); cursor:pointer; list-style:none; display:flex; align-items:center; gap:6px;\n  }\n  .cube-lab .analysis > summary::-webkit-details-marker{display:none}\n  .cube-lab .analysis > summary::before{content:"▸"; font-size:9px; transition:transform .15s}\n  .cube-lab .analysis[open] > summary::before{transform:rotate(90deg)}\n  .cube-lab .analysis dl{display:grid; grid-template-columns:auto minmax(0,1fr); gap:5px 12px; margin:10px 0 0}\n  .cube-lab .analysis dt{\n    font-family:var(--mono); font-size:11px; letter-spacing:.06em; text-transform:uppercase;\n    color:var(--ink-soft); white-space:nowrap;\n  }\n  .cube-lab .analysis dd{margin:0; font-family:var(--mono); font-size:13.5px; word-break:break-word}\n  .cube-lab .cyc{font-weight:600}\n  .cube-lab .muted{color:var(--ink-soft)}\n  .cube-lab .sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}\n  @media (prefers-reduced-motion: reduce){ .cube-lab *{transition:none !important} }\n\n  /* ---------- touch ergonomics ---------- */\n  @media (pointer:coarse){\n    .cube-lab .btn{ padding:10px 9px; min-height:40px; font-size:14px; }\n    .cube-lab .turns .btn{ min-height:44px; }\n    .cube-lab .turns{ gap:7px; }\n    .cube-lab .row{ gap:8px; }\n  }\n  .cube-lab, .cube-lab *{ -webkit-tap-highlight-color:transparent; }\n\n  /* ---------- phone-width layout ---------- */\n  @media (max-width:400px){\n    .cube-lab{ padding:10px; }\n    .cube-lab .turns{ grid-template-columns:repeat(3,1fr); }\n    .cube-lab .turns .btn.slice{ grid-column:1 / -1; }\n    .cube-lab .ribbon{ padding:8px; }\n    .cube-lab .ribbon-label{ flex-basis:100%; }\n    .cube-lab .counter{ flex-basis:100%; justify-content:space-between; }\n  }\n\n  @media (min-width:521px){ .cube-lab .cl-body > div:first-child{position:sticky; top:0; align-self:start} }\n';


"use strict";
/* =========================================================================
   Cube Lab — an interactive companion for Chapter 1 of
   "Explorations in Modern Mathematics" (emmath.org)
   Self-contained: no network, no dependencies.
   ========================================================================= */

/* ---------------------------- 1. cube engine ---------------------------- */
const FACES = { U:[0,1,0], D:[0,-1,0], R:[1,0,0], L:[-1,0,0], F:[0,0,1], B:[0,0,-1] };
const FACE_ORDER = ['U','R','F','D','L','B'];
const I3 = [[1,0,0],[0,1,0],[0,0,1]];
const M_R = [[1,0,0],[0,0,1],[0,-1,0]];   // R : (x,y,z) -> (x, z,-y)
const M_U = [[0,0,-1],[0,1,0],[1,0,0]];   // U : (x,y,z) -> (-z,y, x)
const M_F = [[0,1,0],[-1,0,0],[0,0,1]];   // F : (x,y,z) -> (y,-x, z)

const tr  = m => [[m[0][0],m[1][0],m[2][0]],[m[0][1],m[1][1],m[2][1]],[m[0][2],m[1][2],m[2][2]]];
const mul = (a,b)=>{const r=[[0,0,0],[0,0,0],[0,0,0]];
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){let s=0;for(let k=0;k<3;k++)s+=a[i][k]*b[k][j];r[i][j]=s;}return r;};
const app = (m,v)=>[m[0][0]*v[0]+m[0][1]*v[1]+m[0][2]*v[2],
                    m[1][0]*v[0]+m[1][1]*v[1]+m[1][2]*v[2],
                    m[2][0]*v[0]+m[2][1]*v[1]+m[2][2]*v[2]];

// generator -> [quarter-turn matrix, layer test, spin axis]
const GENS = {
  R:[M_R,     p=>p[0]=== 1, [ 1,0,0]],
  L:[tr(M_R), p=>p[0]===-1, [-1,0,0]],
  U:[M_U,     p=>p[1]=== 1, [0, 1,0]],
  D:[tr(M_U), p=>p[1]===-1, [0,-1,0]],
  F:[M_F,     p=>p[2]=== 1, [0,0, 1]],
  B:[tr(M_F), p=>p[2]===-1, [0,0,-1]],
  S:[M_R,     p=>p[0]=== 0, [ 1,0,0]],   // S_R : middle slice, clockwise as seen from R
};
const LABEL = {U:'U',D:'D',L:'L',R:'R',F:'F',B:'B',S:'S'};

function solvedState(){
  const c=[];
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
    if(!x&&!y&&!z) continue;
    c.push({home:[x,y,z], m:I3});
  }
  return c;
}
const posOf = c => app(c.m, c.home);

function applyMove(state, key, times){
  const [rot,inLayer] = GENS[key];
  let R = I3;
  const n = ((times % 4) + 4) % 4;
  for(let i=0;i<n;i++) R = mul(rot, R);
  return state.map(c => inLayer(posOf(c)) ? {home:c.home, m:mul(R,c.m)} : c);
}
const applySeq = (state, seq) => seq.reduce((s,mv)=>applyMove(s,mv.key,mv.times), state);

/* --------------------------- 2. notation parser -------------------------- */
/* Accepts F B R L U D (either case), S_R / Sr / S for the middle slice,
   ' ’ ′ for inverses, 2 3 ² ³ or ^n for repeats, and (…)^n groups.        */
function parseAlg(text){
  const src = String(text || '');
  let i = 0;
  const readExp = () => {
    let inv=false, n=1;
    for(;;){
      const ch = src[i];
      if(ch==="'"||ch==="\u2019"||ch==="\u2032"){ inv=!inv; i++; continue; }
      if(ch==='^'){ i++; continue; }
      if(ch && /[0-9\u00b2\u00b3\u2074]/.test(ch)){
        let d='';
        while(src[i] && /[0-9\u00b2\u00b3\u2074]/.test(src[i])){
          d += ({'\u00b2':'2','\u00b3':'3','\u2074':'4'})[src[i]] || src[i]; i++;
        }
        n = parseInt(d,10);
        if(!(n>=0 && n<=64)) throw new Error('Exponents must be between 0 and 64.');
        continue;
      }
      break;
    }
    return {inv,n};
  };
  const block = depth => {
    const seq = [];
    while(i < src.length){
      const ch = src[i];
      if(/[\s,;·*×]/.test(ch)){ i++; continue; }
      if(ch === ')'){
        if(!depth) throw new Error('There is a “)” with no matching “(”.');
        i++; return seq;
      }
      if(ch === '('){
        i++;
        const inner = block(depth+1);
        const {inv,n} = readExp();
        const unit = inv ? inner.slice().reverse().map(m=>({key:m.key, times:-m.times})) : inner;
        for(let k=0;k<n;k++) seq.push(...unit.map(m=>({key:m.key, times:m.times})));
        continue;
      }
      const up = ch.toUpperCase();
      let key;
      if(up === 'S' || up === 'M'){
        key = 'S'; i++;
        if(src[i] === '_') i++;
        if(src[i] && /[rR]/.test(src[i])) i++;
        if(up === 'M'){                       // M (standard cubing) = S_R'
          const {inv,n} = readExp();
          for(let k=0;k<n;k++) seq.push({key:'S', times: inv ? 1 : -1});
          continue;
        }
      } else if('FBRLUD'.includes(up)){
        key = up; i++;
      } else {
        throw new Error('“'+ch+'” is not a move. Use U D L R F B or S_R, with \u2032 for counterclockwise.');
      }
      const {inv,n} = readExp();
      for(let k=0;k<n;k++) seq.push({key, times: inv ? -1 : 1});
    }
    if(depth) throw new Error('There is a “(” with no matching “)”.');
    return seq;
  };
  return block(0);
}
const moveText = mv => LABEL[mv.key] + (mv.times < 0 ? '\u2032' : '');
const seqText  = seq => seq.map(moveText).join(' ');

/* ------------------------- 3. reading the cube --------------------------- */
const AXES = {                       // [across, down] for each face, for reading order
  U:[[1,0,0],[0,0,1]],  D:[[1,0,0],[0,0,-1]],
  F:[[1,0,0],[0,-1,0]], B:[[-1,0,0],[0,-1,0]],
  R:[[0,0,-1],[0,-1,0]],L:[[0,0,1],[0,-1,0]],
};
function slotsOf(f){
  const n = FACES[f], [ac,dn] = AXES[f], out = [];
  for(let r=-1;r<=1;r++) for(let c=-1;c<=1;c++)
    out.push([n[0]+dn[0]*r+ac[0]*c, n[1]+dn[1]*r+ac[1]*c, n[2]+dn[2]*r+ac[2]*c]);
  return out;
}
function colorOfHomeDir(d){
  for(const f of FACE_ORDER){ const n = FACES[f];
    if(n[0]===d[0] && n[1]===d[1] && n[2]===d[2]) return f; }
  return null;
}
function indexByPos(state){
  const at = {};
  for(const c of state) at[posOf(c).join(',')] = c;
  return at;
}
function stickerAt(at, pos, dir){          // color letter of the sticker at pos facing dir
  const c = at[pos.join(',')];
  return colorOfHomeDir(app(tr(c.m), dir));
}
function facelets(state){
  const at = indexByPos(state), out = {};
  for(const f of FACE_ORDER) out[f] = slotsOf(f).map(p => stickerAt(at, p, FACES[f]));
  return out;
}
const isSolved = state => {
  const fl = facelets(state);
  return FACE_ORDER.every(f => fl[f].every(c => c === fl[f][4]));
};
function solvedFaceCount(state){
  const fl = facelets(state);
  return FACE_ORDER.filter(f => fl[f].every(c => c === fl[f][4])).length;
}
function solvedLayerCount(state){
  let n = 0;
  for(const f of FACE_ORDER){
    const nv = FACES[f];
    const ok = state.every(c => {
      const home = c.home;
      const inLayer = home[0]*nv[0] + home[1]*nv[1] + home[2]*nv[2] === 1;
      if(!inLayer) return true;
      return isHome(c);
    });
    if(ok) n++;
  }
  return n;
}
const ORDER_CACHE = new Map();
function orderOf(seq, cap){
  cap = cap || 2000;
  if(!seq.length) return 1;
  const key = seq.map(m=>m.key+m.times).join('.');
  if(ORDER_CACHE.has(key)) return ORDER_CACHE.get(key);
  let s = solvedState(), found = null;
  for(let n=1;n<=cap;n++){
    s = applySeq(s, seq);
    if(isSolved(s)){ found = n; break; }
  }
  ORDER_CACHE.set(key, found);
  return found;
}
/* cubie names, following Definition 1.2.9 (lowercase; \u2113 for left) */
function slotName(p){
  let s = '';
  if(p[0]=== 1) s+='r'; else if(p[0]===-1) s+='\u2113';
  if(p[2]=== 1) s+='f'; else if(p[2]===-1) s+='b';
  if(p[1]=== 1) s+='u'; else if(p[1]===-1) s+='d';
  return s;
}
const cubieKind = h => (Math.abs(h[0])+Math.abs(h[1])+Math.abs(h[2])); // 1 centre, 2 edge, 3 corner
/* A cubie is "home" if it sits in its own slot with its stickers on the right faces.
   A centre has only one sticker, so spinning it about its own axis is invisible and must not
   count: S_R and face turns can leave a centre spun even though nothing has moved. */
const isHome = c => posOf(c).join()===c.home.join() &&
  (Math.abs(c.home[0])+Math.abs(c.home[1])+Math.abs(c.home[2]) === 1 || c.m.flat().join()===I3.flat().join());

function twistSense(c){                    // for a corner sitting in its own slot
  const a = c.home;
  // pick a sticker direction of this corner and see where it goes
  const v = [a[0],0,0], w = app(c.m, v);
  const cross = [ v[1]*w[2]-v[2]*w[1], v[2]*w[0]-v[0]*w[2], v[0]*w[1]-v[1]*w[0] ];
  const dot = cross[0]*a[0] + cross[1]*a[1] + cross[2]*a[2];
  return dot < 0 ? 'clockwise' : 'counterclockwise';   // viewed from outside the corner
}
function analyse(state){
  const perm = {}, twisted = [], flipped = [], movedCentres = [];
  for(const c of state){
    const k = cubieKind(c.home), p = posOf(c);
    if(k === 1){ if(p.join()!==c.home.join()) movedCentres.push(slotName(c.home)); continue; }
    if(p.join() !== c.home.join()){ perm[slotName(c.home)] = slotName(p); continue; }
    if(c.m.flat().join() !== I3.flat().join()){
      (k===3 ? twisted : flipped).push({name:slotName(c.home), how: k===3 ? twistSense(c) : 'flipped'});
    }
  }
  const cycles = [], seen = new Set();
  for(const start of Object.keys(perm)){
    if(seen.has(start)) continue;
    const cyc = [start]; seen.add(start);
    let cur = perm[start];
    while(cur !== start){ cyc.push(cur); seen.add(cur); cur = perm[cur]; }
    if(cyc.length > 1) cycles.push(cyc);
  }
  return { cycles, twisted, flipped, movedCentres,
           movedCount: Object.keys(perm).length,
           faces: solvedFaceCount(state), layers: solvedLayerCount(state),
           solved: isSolved(state) };
}

/* ---------------------------- 4. projection ------------------------------ */
function rodrigues(axis, deg){
  const n = Math.hypot(axis[0],axis[1],axis[2]);
  const [x,y,z] = [axis[0]/n, axis[1]/n, axis[2]/n];
  const t = deg*Math.PI/180, c = Math.cos(t), s = Math.sin(t), k = 1-c;
  return [[c+x*x*k, x*y*k-z*s, x*z*k+y*s],
          [y*x*k+z*s, c+y*y*k, y*z*k-x*s],
          [z*x*k-y*s, z*y*k+x*s, c+z*z*k]];
}
const yawPitch = (yaw,pitch) => mul(rodrigues([1,0,0],pitch), rodrigues([0,1,0],yaw));

/* --------------------------- 5. one cube view ---------------------------- */
const SVGNS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs) => { const n = document.createElementNS(SVGNS, tag);
  for(const k in attrs) n.setAttribute(k, attrs[k]); return n; };

const TAG_LETTERS = ['A','B','C','D','E','F'];

class CubeView {
  constructor(opts){
    this.opts = opts;
    this.state = solvedState();
    this.tags = {};                       // "hx,hy,hz" -> letter index
    this.yaw = opts.yaw; this.pitch = opts.pitch;
    this.anim = null;
    this.labels = opts.labels;
    this.highlight = opts.highlight;
    this.showNet = false;

    this.root = document.createElement('section');
    this.root.className = 'card stage';
    this.bar = document.createElement('div');
    this.bar.className = 'stage-bar';
    this.name = document.createElement('span');
    this.flag = document.createElement('span');
    this.flag.className = 'flag off';
    this.bar.append(this.name, this.flag);
    this.svg = el('svg', {class:'view', viewBox:'-118 -118 236 236', tabindex:'0',
                          role:'img', 'aria-label':'Rubik\u2019s cube'});
    this.root.append(this.bar, this.svg);
    this.bindDrag();
  }
  setName(t){ this.name.textContent = t || ''; }

  bindDrag(){
    let id=null, lx=0, ly=0, moved=0;
    this.svg.addEventListener('pointerdown', e=>{
      id=e.pointerId; lx=e.clientX; ly=e.clientY; moved=0;
      try{ this.svg.setPointerCapture(id); }catch(_){}
      this.svg.classList.add('dragging');
    });
    this.svg.addEventListener('pointermove', e=>{
      if(e.pointerId!==id) return;
      const dx=e.clientX-lx, dy=e.clientY-ly; lx=e.clientX; ly=e.clientY;
      moved += Math.abs(dx)+Math.abs(dy);
      this.yaw   -= dx*0.55;
      this.pitch  = Math.max(-82, Math.min(82, this.pitch - dy*0.55));
      this.render();
    });
    const end = e=>{
      if(e.pointerId!==id) return;
      this.svg.classList.remove('dragging');
      if(moved < 4 && e.target && e.target.dataset && e.target.dataset.home) this.toggleTag(e.target.dataset.home);
      id=null;
    };
    this.svg.addEventListener('pointerup', end);
    this.svg.addEventListener('pointercancel', end);
    this.svg.addEventListener('keydown', e=>{
      const step = e.shiftKey ? 15 : 6;
      if(e.key==='ArrowLeft'){ this.yaw+=step; } else if(e.key==='ArrowRight'){ this.yaw-=step; }
      else if(e.key==='ArrowUp'){ this.pitch=Math.min(82,this.pitch+step); }
      else if(e.key==='ArrowDown'){ this.pitch=Math.max(-82,this.pitch-step); }
      else return;
      e.preventDefault(); this.render();
    });
  }
  toggleTag(homeKey){
    if(!this.opts.tags) return;
    if(homeKey in this.tags){ delete this.tags[homeKey]; }
    else {
      const used = new Set(Object.values(this.tags));
      let k = 0; while(used.has(k) && k < TAG_LETTERS.length) k++;
      if(k < TAG_LETTERS.length) this.tags[homeKey] = k;
    }
    this.render();
    if(this.opts.onChange) this.opts.onChange();
  }
  clearTags(){ this.tags = {}; this.render(); }

  /* --- turning --- */
  turn(key, times, ms, done){
    const [ , inLayer, axis] = GENS[key];
    const total = -90 * times;              // screen-space sweep for this quarter turn
    if(!ms){ this.state = applyMove(this.state, key, times); this.anim=null; this.render(); done && done(); return; }
    const t0 = performance.now();
    const tick = now => {
      const u = Math.min(1, (now - t0)/ms);
      const e = 1 - Math.pow(1-u, 3);
      this.anim = { inLayer, axis, deg: total*e };
      this.render();
      if(u < 1){ requestAnimationFrame(tick); }
      else { this.anim = null; this.state = applyMove(this.state, key, times); this.render(); done && done(); }
    };
    requestAnimationFrame(tick);
  }
  setState(s){ this.state = s; this.anim = null; this.render(); }

  /* --- drawing --- */
  render(){
    while(this.svg.firstChild) this.svg.removeChild(this.svg.firstChild);
    if(this.showNet) this.renderNet(); else this.renderCube();
    const a = analyse(this.state);
    this.flag.textContent = a.solved ? 'solved' : '';
    this.flag.className = 'flag ' + (a.solved ? 'on' : 'off');
  }
  renderCube(){
    const cam = yawPitch(this.yaw, this.pitch);
    const S = 34, quads = [];
    const anim = this.anim ? rodrigues(this.anim.axis, this.anim.deg) : null;

    for(const c of this.state){
      const p0 = posOf(c);                                  // settled slot (integers)
      const spun = anim && this.anim.inLayer(p0);
      for(const f of FACE_ORDER){
        const n = FACES[f];
        if(p0[0]*n[0] + p0[1]*n[1] + p0[2]*n[2] !== 1) continue;   // not on the surface
        const col = colorOfHomeDir(app(tr(c.m), n));               // sticker colour
        if(!col) continue;
        // face geometry in world coordinates, then the in-flight rotation, then the camera
        const ax = Math.abs(n[0]) > 0.5 ? [0,1,0] : [1,0,0];
        const a1 = cross(n, ax), a2 = cross(n, a1);
        const centre = [p0[0]+n[0]*0.5, p0[1]+n[1]*0.5, p0[2]+n[2]*0.5];
        const world = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([s,t])=>{
          let p = [centre[0]+(a1[0]*s+a2[0]*t)*0.5,
                   centre[1]+(a1[1]*s+a2[1]*t)*0.5,
                   centre[2]+(a1[2]*s+a2[2]*t)*0.5];
          return spun ? app(anim, p) : p;
        });
        const nw = spun ? app(anim, n) : n;
        if(app(cam, nw)[2] <= 0.001) continue;                     // facing away
        const pts = world.map(p => app(cam, p));
        quads.push({ pts, depth: pts.reduce((s,p)=>s+p[2],0)/4, col,
                     cubie:c, slot:p0, dim: this.highlight && isHome(c) });
      }
    }
    quads.sort((a,b)=>a.depth-b.depth);
    const g = el('g', {});
    for(const q of quads){
      const P = q.pts.map(p=>[p[0]*S, -p[1]*S]);
      const path = P.map(p=>p[0].toFixed(2)+','+p[1].toFixed(2)).join(' ');
      g.append(el('polygon', {points:path, fill:'var(--plastic)', stroke:'var(--plastic)',
                              'stroke-width':4, 'stroke-linejoin':'round'}));
      const cx = P.reduce((s,p)=>s+p[0],0)/4, cy = P.reduce((s,p)=>s+p[1],0)/4;
      const inner = P.map(p=>[cx + (p[0]-cx)*0.80, cy + (p[1]-cy)*0.80]);
      const sticker = el('polygon', {
        points: inner.map(p=>p[0].toFixed(2)+','+p[1].toFixed(2)).join(' '),
        fill:'var(--'+q.col.toLowerCase()+')', stroke:'var(--'+q.col.toLowerCase()+')',
        'stroke-width':5, 'stroke-linejoin':'round',
        class:'sticker'+(q.dim?' dim':''), 'data-home': q.cubie.home.join(',')
      });
      if(this.opts.tags) sticker.style.cursor = 'pointer';
      g.append(sticker);

      const scale = Math.sqrt(Math.abs((P[1][0]-P[0][0])*(P[3][1]-P[0][1]) - (P[3][0]-P[0][0])*(P[1][1]-P[0][1])));
      if(this.labels){
        const t = el('text', {x:cx, y:cy, 'text-anchor':'middle', 'dominant-baseline':'central',
          'font-size': Math.max(6, scale*0.30).toFixed(1), fill:labelInk(q.col), opacity:.8, class:'slotlabel'});
        t.textContent = slotName(q.slot);
        g.append(t);
      }
      const tagKey = q.cubie.home.join(',');
      if(tagKey in this.tags){
        const r = Math.max(4, scale*0.26);
        g.append(el('circle', {cx, cy, r, fill:'#11151b', stroke:'#fff', 'stroke-width':1.5, 'pointer-events':'none'}));
        const t = el('text', {x:cx, y:cy+0.5, 'text-anchor':'middle', 'dominant-baseline':'central',
          'font-size': (r*1.25).toFixed(1), fill:'#fff', class:'tagtext'});
        t.textContent = TAG_LETTERS[this.tags[tagKey]];
        g.append(t);
      }
    }
    this.svg.append(g);
  }
  renderNet(){
    const fl = facelets(this.state);
    const at = indexByPos(this.state);
    const cell = 22, gap = 2, pad = 3;
    const grid = { U:[1,0], L:[0,1], F:[1,1], R:[2,1], B:[3,1], D:[1,2] };
    const g = el('g', {});
    const W = 4*(3*cell+2*gap+pad*2), H = 3*(3*cell+2*gap+pad*2);
    const ox = -W/2, oy = -H/2;
    for(const f of FACE_ORDER){
      const [gx,gy] = grid[f];
      const bx = ox + gx*(3*cell+2*gap+pad*2) + pad, by = oy + gy*(3*cell+2*gap+pad*2) + pad;
      const slots = slotsOf(f);
      g.append(el('rect',{x:bx-pad, y:by-pad, width:3*cell+2*gap+pad*2, height:3*cell+2*gap+pad*2,
                          rx:5, fill:'var(--plastic)'}));
      const lab = el('text',{x:bx+(3*cell+2*gap)/2, y:by-pad-4, 'text-anchor':'middle',
                             'font-size':9, fill:'var(--ink-soft)', class:'slotlabel'});
      lab.textContent = f; g.append(lab);
      for(let i=0;i<9;i++){
        const r = Math.floor(i/3), c = i%3;
        const x = bx + c*(cell+gap), y = by + r*(cell+gap);
        const cub = at[slots[i].join(',')];
        const dim = this.highlight && isHome(cub);
        const rect = el('rect',{x, y, width:cell, height:cell, rx:3,
          fill:'var(--'+fl[f][i].toLowerCase()+')', class:'sticker'+(dim?' dim':''),
          'data-home': cub.home.join(',')});
        if(this.opts.tags) rect.style.cursor='pointer';
        g.append(rect);
        if(this.labels){
          const t = el('text',{x:x+cell/2, y:y+cell/2, 'text-anchor':'middle','dominant-baseline':'central',
            'font-size':7.5, fill:labelInk(fl[f][i]), opacity:.8, class:'slotlabel'});
          t.textContent = slotName(slots[i]); g.append(t);
        }
        const tagKey = cub.home.join(',');
        if(tagKey in this.tags){
          g.append(el('circle',{cx:x+cell/2, cy:y+cell/2, r:6, fill:'#11151b', stroke:'#fff','stroke-width':1.2,'pointer-events':'none'}));
          const t = el('text',{x:x+cell/2, y:y+cell/2+0.5,'text-anchor':'middle','dominant-baseline':'central',
            'font-size':8, fill:'#fff', class:'tagtext'});
          t.textContent = TAG_LETTERS[this.tags[tagKey]]; g.append(t);
        }
      }
    }
    this.svg.setAttribute('viewBox', (ox-6)+' '+(oy-14)+' '+(W+12)+' '+(H+20));
    this.svg.append(g);
  }
}
function cross(a,b){ return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
const labelInk = col => ('BL'.includes(col) ? '#ffffff' : '#12161c');   // blue & red need light type (now B=red, L=blue)

/* ------------------------------ 6. presets ------------------------------- */
const PRESETS = [
  ['', 'Choose a move from the chapter\u2026'],
  ['R', 'R \u2014 one quarter turn (Definition 1.2.12)'],
  ['LD', 'LD \u2014 compare with DL (Exploration 1.2.13)'],
  ['DL', 'DL \u2014 compare with LD (Exploration 1.2.13)'],
  ['RF2U(LDR)3', 'RF\u00b2U(LDR)\u00b3 \u2014 reading a long move (Exploration 1.2.13)'],
  ['RUR\u2032U\u2032', 'RUR\u2032U\u2032 \u2014 order practice (Exploration 1.2.17)'],
  ['RL', 'RL \u2014 Exercise 1.2.1'],
  ['S_R', 'S_R \u2014 the middle slice (Definition 1.3.5)'],
  ['U\u2032R\u2032D\u2032RUR\u2032DR', 'Cube Move 1.3.1 \u2014 moving corners'],
  ['S_R2 U\u2032 S_R\u2032 U2 S_R U\u2032 S_R2', 'Cube Move 1.3.6 \u2014 moving edges'],
  ['(R\u2032D2RB\u2032U2B)2', 'Cube Move 1.4.1 \u2014 reorienting corners'],
  ['(S_R U)3 U (S_R\u2032 U)3 U', 'Cube Move 1.4.4 \u2014 reorienting edges'],
  ['(S_R U)3 U (S_R\u2032 U)3 U (S_R U)3 U (S_R\u2032 U)3 U U2 (S_R U)3 U (S_R\u2032 U)3 U',
   'Toward the superflip \u2014 Exercise 1.4.4'],
];

/* ------------------------------ 7. the lab ------------------------------- */
/* ---- finding our own mount point -----------------------------------------
   PreTeXt's <interactive platform="javascript"> emits a <script src="..."> next
   to (or inside) the <slate> div it is meant to fill. We walk outward from the
   currently-executing <script> tag to find that div, rather than assuming a
   hardcoded xml:id, so one cube-lab.js file can serve every instance in the
   chapter. If no such div can be found (e.g. this file is opened on its own,
   or embedded some other way), we fall back to a div we create ourselves. */
function findMount(){
  const script = HOST_SCRIPT;
  const looksLikeSlate = el => el.nodeType === 1 &&
    (/\bslate\b/i.test(el.className || '') || (el.id && /slate/i.test(el.id)));
  if(script){
    if(script.dataset && script.dataset.cubeLabMount){
      const named = document.getElementById(script.dataset.cubeLabMount);
      if(named) return named;
    }
    /* PreTeXt wraps the slate: <div style="aspect-ratio:..."><div id="X-slate" ...></div></div>
       <script src=...>. So look at each preceding sibling itself AND inside it, nearest first,
       skipping slates another copy of this script has already claimed. */
    const free = el => !el.classList.contains('cube-lab');
    let node = script.previousElementSibling;
    while(node){
      if(looksLikeSlate(node) && free(node)) return node;
      const inner = node.querySelectorAll ? node.querySelectorAll('[id*="slate"], .slate') : [];
      for(let i = inner.length - 1; i >= 0; i--) if(free(inner[i])) return inner[i];
      node = node.previousElementSibling;
    }
    if(script.parentElement && looksLikeSlate(script.parentElement)) return script.parentElement;
    if(script.parentElement && script.parentElement !== document.body &&
       script.parentElement !== document.head) return script.parentElement;
  }
  let host = document.getElementById('lab') || document.getElementById('cube-lab-mount');
  if(!host){
    host = document.createElement('div');
    (script && script.parentNode || document.body).appendChild(host);
  }
  return host;
}

/* ---- config --------------------------------------------------------------
   Priority: this mount element's own data-cube-lab-config (a JSON string, for
   setups that can put attributes on the <slate>) > a same-page global queue
   (window.CUBE_LAB_QUEUE, pushed to right before each interactive so
   multiple instances on one page each get their own settings, consumed in
   document order) > window.CUBE_LAB_CONFIG (a single shared object, fine
   when there's one instance per page) > the URL's query string, for when
   this same script happens to be loaded as a standalone page or iframe. */
/* ---- per-instance settings, keyed by the xml:id of each <interactive> ---------
   PreTeXt generates the iframe's page itself, so there is no query string, no
   data- attribute and no place for a <script> to set options. The one thing every
   instance does carry is its xml:id: PreTeXt writes it on the iframe
   (id="cube-lab-1-3-1") and on the slate (id="cube-lab-1-3-1-slate"). So settings
   live in this table, looked up by that id. Edit it here, or extend it from another
   file with window.CUBE_LAB_CONFIGS = {"your-id": {...}} loaded before this one. */
const BUILTIN_CONFIGS = {
     "cube-lab-1-3-1": { alg: "U'R'D'RUR'DR", title: "Moving Corners", caption: "Moving corners", analysis: "reveal" },
     "cube-lab-1-3-2": { alg: "S_R2 U' S_R' U2 S_R U' S_R2", title: "Moving Edges" },
     "cube-lab-1-4-2": { alg: "(S_R U)3 U (S_R' U)3 U", title: "Reorienting Edges"},
     "cube-lab-1-4-1": { alg: "(R'D2RB'U2B)2", title: "Reorienting Corners" },
     "exploring-cube": {  title: "Exploring the Cube" },
     "exploring-cube-order": {  title: "Exploring Order" },
     "cube-lab-1-2-compare": { compare: 1, alg: "LD", alg2: "DL" },
   };
function lookupConfigById(mount){
  const ids = [];
  if(mount && mount.id){ ids.push(mount.id); ids.push(mount.id.replace(/-slate$/, '')); }
  try{ if(window.frameElement && window.frameElement.id) ids.push(window.frameElement.id); }catch(_){}
  const tables = [window.CUBE_LAB_CONFIGS || {}, BUILTIN_CONFIGS];
  for(const id of ids) for(const t of tables) if(t[id]) return t[id];
  return {};
}

function readConfig(mount){
  let fromData = {};
  if(mount && mount.dataset && mount.dataset.cubeLabConfig){
    try{ fromData = JSON.parse(mount.dataset.cubeLabConfig); }catch(_){ /* ignore malformed */ }
  }
  let fromQueue = {};
  if(Array.isArray(window.CUBE_LAB_QUEUE) && window.CUBE_LAB_QUEUE.length){
    fromQueue = window.CUBE_LAB_QUEUE.shift() || {};
  }
  const fromGlobal = window.CUBE_LAB_CONFIG || {};
  const q = new URLSearchParams(location.search);
  const inline = Object.assign({}, fromGlobal, lookupConfigById(mount), fromQueue, fromData);
  const get = (k, dflt) => {
    if(k in inline) return String(inline[k]);
    if(q.has(k)) return q.get(k);
    return dflt;
  };
  const bool = (k,d) => /^(1|on|yes|true)$/i.test(get(k, d ? '1':'0'));
  const cfg = {
    title:    get('title',''),
    caption:  get('caption',''),
    eyebrow:  get('eyebrow','Cube Lab'),
    alg:      get('alg',''),
    alg2:     get('alg2',''),
    scramble: get('scramble',''),
    compare:  bool('compare', false) || !!get('alg2',''),
    labels:   bool('labels', false),
    highlight:bool('highlight', false),
    tags:     bool('tags', true),
    analysis: get('analysis','reveal'),        // reveal | on | off
    order:    bool('order', true),
    presets:  bool('presets', true),
    net:      bool('net', true),
    turns:    bool('turns', true),
    sequence: bool('sequence', true),
    ribbon:   bool('ribbon', true),
    show:     bool('show', true),
    speed:    parseInt(get('speed','230'),10),
    theme:    get('theme',''),
    colors:   get('colors',''),
  };
  return cfg;
}

function injectStyleOnce(){
  if(document.head.querySelector('style[data-cube-lab]')) return;
  const style = document.createElement('style');
  style.setAttribute('data-cube-lab', '');
  style.textContent = CUBE_LAB_CSS;
  document.head.appendChild(style);
}

/* PreTeXt's own generated document for this iframe may or may not include a viewport
   meta tag; without one, mobile browsers render the iframe at desktop width and scale
   the whole thing down, making everything tiny. Adding one ourselves is safe even if
   PreTeXt already sets one (we check first) and costs nothing if it's not needed. */
function ensureViewportMeta(){
  if(document.querySelector('meta[name="viewport"]')) return;
  const meta = document.createElement('meta');
  meta.name = 'viewport';
  meta.content = 'width=device-width, initial-scale=1';
  document.head.insertBefore(meta, document.head.firstChild);
}

/* If our mount is the very first thing in this document's body -- i.e. nothing else
   (an instructions paragraph, a caption) precedes it -- it's safe to zero out the
   browser's default body margin, which otherwise adds a small blank strip above the
   widget inside its own iframe. If something else is there first, leave it alone so we
   don't crowd whatever PreTeXt put above us. */
function trimIframeChrome(mount){
  /* PreTeXt reserves a fixed box for the slate (e.g. width:600px; height:720px; aspect-ratio:...)
     and wraps it in a second aspect-ratio div. We size to our content instead, so release both.
     This is what leaves a big blank gap if left alone. */
  const release = el => {
    if(!el || el === document.body || el === document.documentElement) return;
    el.style.setProperty('aspect-ratio', 'auto');
    el.style.setProperty('height', 'auto');
    el.removeAttribute('height');
  };
  mount.style.setProperty('width', '100%');
  mount.removeAttribute('width');
  release(mount);
  release(mount.parentElement);

  let fe; try{ fe = window.frameElement; }catch(_){ fe = null; }
  if(!fe) return;
  /* PreTeXt gives the iframe a fixed pixel width (e.g. 600px). Let it shrink on narrow screens. */
  fe.style.setProperty('max-width', '100%');

  /* Zero the document margin/padding if nothing visible precedes our block in <body>
     (PreTeXt puts only a hidden macros div before it). If real content precedes us
     (an instructions paragraph, say), leave it alone. */
  let top = mount;
  while(top.parentElement && top.parentElement !== document.body) top = top.parentElement;
  let visibleBefore = false;
  for(let n = top.previousElementSibling; n; n = n.previousElementSibling){
    if(/^(SCRIPT|STYLE|LINK|META)$/.test(n.tagName)) continue;
    let hidden = false;
    try{ hidden = window.getComputedStyle(n).display === 'none'; }catch(_){}
    if(!hidden){ visibleBefore = true; break; }
  }
  if(!visibleBefore){
    for(const el of [document.documentElement, document.body]){
      el.style.setProperty('margin', '0');
      el.style.setProperty('padding', '0');
    }
    document.body.style.setProperty('max-width', 'none');
  }
}

function build(){
  const mount = findMount();
  injectStyleOnce();
  ensureViewportMeta();
  trimIframeChrome(mount);
  mount.classList.add('cube-lab');
  const cfg = readConfig(mount);
  if(cfg.theme) mount.setAttribute('data-theme', cfg.theme);
  if(cfg.colors) cfg.colors.split(',').forEach(pair=>{
    const [f,c] = pair.split(':');
    if(f && c) mount.style.setProperty('--'+f.trim().toLowerCase(), c.trim());
  });
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const speed = reduced ? 0 : Math.max(0, cfg.speed);
  const lab = mount;

  /* ---- header ---- */
  if(cfg.title || cfg.caption){
    const h = document.createElement('header');
    h.className = 'cl-head';
    h.innerHTML =
      (cfg.eyebrow ? '<p class="eyebrow"></p>' : '') +
      (cfg.title ? '<h1></h1>' : '') +
      (cfg.caption ? '<p class="caption"></p>' : '');
    if(cfg.eyebrow) h.querySelector('.eyebrow').textContent = cfg.eyebrow;
    if(cfg.title)   h.querySelector('h1').textContent = cfg.title;
    if(cfg.caption) h.querySelector('.caption').textContent = cfg.caption;
    lab.append(h);
  }

  const body = document.createElement('div'); body.className = 'cl-body';
  const left = document.createElement('div');
  const side = document.createElement('div');
  body.append(left, side); lab.append(body);

  /* ---- stages ---- */
  const stages = document.createElement('div');
  stages.className = 'stages' + (cfg.compare ? ' two' : '');
  left.append(stages);

  const mk = () => new CubeView({ yaw:-34, pitch:20, labels:cfg.labels,
                                  highlight:cfg.highlight, tags:cfg.tags, onChange:()=>refresh() });
  const views = [mk()];
  if(cfg.compare) views.push(mk());
  views.forEach(v => stages.append(v.root));
  if(cfg.compare){ views[0].setName('cube 1'); views[1].setName('cube 2'); }

  /* ---- ribbon ---- */
  const ribbon = document.createElement('div');
  ribbon.className = 'card ribbon';
  ribbon.innerHTML =
    '<span class="ribbon-label">move</span>' +
    '<span class="chips"></span>' +
    '<span class="counter"><span class="reps"></span><span class="stamp hidden">solved</span></span>';
  if(cfg.ribbon) left.append(ribbon);
  const chipBox = ribbon.querySelector('.chips');
  const repBox  = ribbon.querySelector('.reps');
  const stamp   = ribbon.querySelector('.stamp');

  /* ---- side panels ---- */
  const panel = (title, show) => {
    const p = document.createElement('div'); p.className = 'card panel';
    if(title){ const h = document.createElement('h2'); h.textContent = title; p.append(h); }
    if(show !== false) side.append(p);
    return p;
  };

  const pTurn = panel('Turn a face', cfg.turns);
  const turns = document.createElement('div'); turns.className = 'turns';
  const turnButtons = [['U',1],['U',-1],['D',1],['D',-1],
                       ['L',1],['L',-1],['R',1],['R',-1],
                       ['F',1],['F',-1],['B',1],['B',-1]];
  for(const [k,t] of turnButtons){
    const b = document.createElement('button');
    b.className = 'btn'; b.type = 'button';
    b.textContent = LABEL[k] + (t<0 ? '\u2032' : '');
    b.addEventListener('click', ()=> queueSingle(k,t));
    turns.append(b);
  }
  for(const t of [1,-1]){
    const b = document.createElement('button');
    b.className = 'btn slice'; b.type = 'button';
    b.innerHTML = 'S<sub>R</sub>' + (t<0 ? '\u2032' : '');
    b.addEventListener('click', ()=> queueSingle('S',t));
    turns.append(b);
  }
  pTurn.append(turns);
  const rowA = document.createElement('div'); rowA.className = 'row'; rowA.style.marginTop = '8px';
  const bSolve = document.createElement('button'); bSolve.className='btn'; bSolve.type='button'; bSolve.textContent='Reset to solved';
  const bScr   = document.createElement('button'); bScr.className='btn'; bScr.type='button'; bScr.textContent='Scramble';
  rowA.append(bSolve, bScr); pTurn.append(rowA);

  const pAlg = panel('Run a sequence', cfg.sequence);
  const algRow = document.createElement('div'); algRow.className = 'algrow';
  const input = document.createElement('input');
  input.type='text'; input.value = cfg.alg;
  input.setAttribute('aria-label','Sequence of moves');
  input.placeholder = "e.g. R U R' U'";
  const bRun = document.createElement('button'); bRun.className='btn solid'; bRun.type='button'; bRun.textContent='Run';
  algRow.append(input, bRun); pAlg.append(algRow);
  const row2 = document.createElement('div'); row2.className='row';
  const bStep = document.createElement('button'); bStep.className='btn'; bStep.type='button'; bStep.textContent='Step \u25b8';
  const bBack = document.createElement('button'); bBack.className='btn'; bBack.type='button'; bBack.textContent='\u25c2 Back';
  const bRep  = document.createElement('button'); bRep.className='btn'; bRep.type='button'; bRep.textContent='Repeat \u21bb';
  row2.append(bBack, bStep, bRep); pAlg.append(row2);
  const err = document.createElement('p'); err.className='err'; err.setAttribute('role','status'); pAlg.append(err);

  let input2 = null;
  if(cfg.compare){
    const algRow2 = document.createElement('div'); algRow2.className='algrow'; algRow2.style.marginTop='6px';
    input2 = document.createElement('input');
    input2.type='text'; input2.value = cfg.alg2; input2.setAttribute('aria-label','Sequence for cube 2');
    input2.placeholder = "cube 2, e.g. U' R' ...";
    algRow2.append(input2); pAlg.append(algRow2);
    const verdict = document.createElement('p'); verdict.className='hint'; verdict.id='verdict'; pAlg.append(verdict);
  }

  if(cfg.presets){
    const sel = document.createElement('select');
    sel.setAttribute('aria-label','Moves from the chapter');
    for(const [v,t] of PRESETS){ const o=document.createElement('option'); o.value=v; o.textContent=t; sel.append(o); }
    sel.style.marginTop = '6px';
    sel.addEventListener('change', ()=>{
      if(!sel.value) return;
      input.value = sel.value; err.textContent=''; resetAll(); loadAlg();
    });
    pAlg.append(sel);
  }

  const pView = panel('Show', cfg.show);
  const tog = document.createElement('div'); tog.className='toggles';
  const toggle = (label, initial, fn) => {
    const b = document.createElement('button');
    b.className='btn wide'; b.type='button'; b.textContent=label;
    b.setAttribute('aria-pressed', initial ? 'true':'false');
    b.addEventListener('click', ()=>{
      const on = b.getAttribute('aria-pressed')!=='true';
      b.setAttribute('aria-pressed', on?'true':'false'); fn(on);
    });
    tog.append(b); return b;
  };
  toggle('Cubie names', cfg.labels, on => views.forEach(v=>{ v.labels=on; v.render(); }));
  toggle('Highlight what moved', cfg.highlight, on => views.forEach(v=>{ v.highlight=on; v.render(); }));
  if(cfg.net) toggle('Flat net view', false, on => views.forEach(v=>{
    v.showNet=on;
    if(!on) v.svg.setAttribute('viewBox','-118 -118 236 236');
    v.render();
  }));
  const bClearTags = document.createElement('button');
  bClearTags.className='btn wide'; bClearTags.type='button'; bClearTags.textContent='Clear cubie marks';
  tog.append(bClearTags);
  pView.append(tog);
  const hint = document.createElement('p'); hint.className='hint';
  hint.textContent = cfg.tags
    ? 'Drag the cube to turn it around. Tap a cubie to mark it and watch where it travels.'
    : 'Drag the cube to turn it around.';
  pView.append(hint);

  /* ---- analysis ---- */
  const det = document.createElement('details');
  det.className = 'card analysis';
  det.innerHTML = '<summary>What this move did</summary><dl></dl>';
  const dl = det.querySelector('dl');
  if(cfg.analysis === 'on') det.open = true;
  if(cfg.analysis !== 'off') left.append(det);

  /* ---- state / driving ---- */
  let seq = [], seq2 = [], at = 0, reps = 0, busy = false;
  const baseState = () => cfg.scramble ? applySeq(solvedState(), parseAlg(cfg.scramble)) : solvedState();

  function resetAll(){
    views.forEach(v => v.setState(baseState()));
    at = 0; reps = 0; refresh();
  }
  function loadAlg(){
    try{
      seq = parseAlg(input.value);
      seq2 = input2 ? parseAlg(input2.value) : [];
      err.textContent = '';
    }catch(e){ err.textContent = e.message; seq = []; seq2 = []; }
    at = 0; refresh();
  }
  function drawChips(){
    chipBox.textContent = '';
    if(!seq.length){
      const s = document.createElement('span'); s.className='empty';
      s.textContent = 'no sequence loaded \u2014 type one above, or turn a face';
      chipBox.append(s); return;
    }
    seq.forEach((mv,i)=>{
      const c = document.createElement('span');
      c.className = 'chip ' + (i < at ? 'done' : (i === at ? 'now' : ''));
      if(mv.key === 'S'){ c.innerHTML = 'S<sub>R</sub>' + (mv.times<0?'\u2032':''); }
      else c.textContent = moveText(mv);
      chipBox.append(c);
    });
  }
  function refresh(){
    drawChips();
    repBox.textContent = reps ? '\u00d7' + reps : '';
    const solved = views.every(v => isSolved(v.state));
    stamp.className = 'stamp' + (solved && (reps || at) ? ' solved' : ' hidden');
    if(cfg.compare){
      const v = document.getElementById('verdict');
      if(v){
        const a = JSON.stringify(facelets(views[0].state)), b = JSON.stringify(facelets(views[1].state));
        const same = a === b;
        v.textContent = (at || reps)
          ? (same ? 'The two cubes are in the same state.' : 'The two cubes are in different states.')
          : 'Run both sequences to compare them.';
        v.style.color = (at||reps) ? (same ? 'var(--good)' : 'var(--warn)') : '';
      }
    }
    updateAnalysis();
  }
  function updateAnalysis(){
    if(cfg.analysis === 'off') return;
    const a = analyse(views[0].state);
    const rows = [];
    const cyc = a.cycles.length
      ? a.cycles.map(c => '(' + c.join(' \u2192 ') + ')').join('  ')
      : '\u2014';
    rows.push(['cubies moved', a.movedCount ? a.movedCount + '   ' + cyc : 'none']);
    const reor = a.twisted.map(t=>t.name+' twisted '+t.how)
              .concat(a.flipped.map(t=>t.name+' flipped'));
    rows.push(['reoriented in place', reor.length ? reor.join(', ') : 'none']);
    if(a.movedCentres.length) rows.push(['centres moved', a.movedCentres.join(', ')]);
    rows.push(['faces solved', a.faces + ' of 6']);
    rows.push(['layers solved', a.layers + ' of 6']);
    if(cfg.order){
      const o = seq.length ? orderOf(seq) : null;
      rows.push(['order of this move', seq.length
        ? (o ? '|M| = ' + o : 'more than 2000') : '\u2014 (load a sequence)']);
    }
    dl.textContent = '';
    for(const [k,v] of rows){
      const dt = document.createElement('dt'); dt.textContent = k;
      const dd = document.createElement('dd'); dd.textContent = v;
      if(v === 'none' || v === '\u2014') dd.className = 'muted';
      dl.append(dt, dd);
    }
  }

  /* ---- move queue ---- */
  function runQueue(list, done){
    if(busy) return;
    busy = true;
    let i = 0;
    const next = () => {
      if(i >= list.length){ busy = false; refresh(); done && done(); return; }
      const {view, key, times} = list[i++];
      view.turn(key, times, speed, ()=>{ refresh(); next(); });
    };
    next();
  }
  function queueSingle(key, times){
    runQueue(views.map(v=>({view:v, key, times})));
  }
  bStep.addEventListener('click', ()=>{
    if(busy) return;
    if(!seq.length) loadAlg();
    if(!seq.length) return;
    if(at >= seq.length){ at = 0; }
    const list = [{view:views[0], key:seq[at].key, times:seq[at].times}];
    if(cfg.compare && seq2[at]) list.push({view:views[1], key:seq2[at].key, times:seq2[at].times});
    at++;
    runQueue(list);
  });
  bBack.addEventListener('click', ()=>{
    if(busy || at === 0) return;
    at--;
    const list = [{view:views[0], key:seq[at].key, times:-seq[at].times}];
    if(cfg.compare && seq2[at]) list.push({view:views[1], key:seq2[at].key, times:-seq2[at].times});
    runQueue(list);
  });
  const fullPass = () => {
    if(!cfg.compare) return seq.map(mv=>({view:views[0], key:mv.key, times:mv.times}));
    const list = [];
    for(let i=0;i<Math.max(seq.length, seq2.length);i++){       // step the two cubes together
      if(seq[i])  list.push({view:views[0], key:seq[i].key,  times:seq[i].times});
      if(seq2[i]) list.push({view:views[1], key:seq2[i].key, times:seq2[i].times});
    }
    return list;
  };
  bRun.addEventListener('click', ()=>{
    if(busy) return;
    loadAlg();
    if(!seq.length && !seq2.length) return;
    at = seq.length; reps = 1;
    runQueue(fullPass());
  });
  bRep.addEventListener('click', ()=>{
    if(busy) return;
    if(!seq.length) loadAlg();
    if(!seq.length && !seq2.length) return;
    at = seq.length; reps++;
    runQueue(fullPass());
  });
  input.addEventListener('keydown', e=>{ if(e.key==='Enter') bRun.click(); });
  if(input2) input2.addEventListener('keydown', e=>{ if(e.key==='Enter') bRun.click(); });
  bSolve.addEventListener('click', ()=>{ if(!busy) resetAll(); });
  bScr.addEventListener('click', ()=>{
    if(busy) return;
    const keys = ['U','D','L','R','F','B'];
    let last = '', out = [];
    for(let i=0;i<22;i++){
      let k; do { k = keys[Math.floor(Math.random()*6)]; } while(k === last);
      last = k;
      out.push({key:k, times:[1,-1,2][Math.floor(Math.random()*3)]});
    }
    views.forEach(v => v.setState(applySeq(baseState(), out)));
    at = 0; reps = 0; refresh();
  });
  bClearTags.addEventListener('click', ()=> views.forEach(v=>v.clearTags()));

  /* ---- go ---- */
  if(!side.children.length) body.style.gridTemplateColumns = 'minmax(0,1fr)';
  resetAll();
  if(cfg.alg) loadAlg();
  views.forEach(v=>v.render());
  refresh();
  /* ---- keep our own iframe sized to fit us --------------------------------
     PreTeXt sizes the <iframe> once from @aspect, but our actual height
     depends on which panels are showing, compare mode, window width, etc.,
     so a fixed aspect can leave a lot of blank space (or cut us off). Since
     the iframe is same-origin, we can read and resize window.frameElement
     directly from in here — no cooperation needed from the parent page. */
  (function keepFrameSized(){
    let fe;
    try{ fe = window.frameElement; }catch(_){ fe = null; }
    if(!fe) return;                      // not in an iframe, or cross-origin: nothing we can do
    const px = v => parseFloat(v) || 0;
    /* Height of everything in this document: the lowest visible edge of any block in <body>,
       plus the margins and padding around it, plus whatever the widget itself overflows by.
       (Measuring only the widget's own box misses those and clips the bottom.) */
    const contentHeight = () => {
      const sy = window.pageYOffset || 0;
      let bottom = 0;
      for(const el of document.body.children){
        if(/^(SCRIPT|STYLE|LINK|META)$/.test(el.tagName)) continue;
        const cs = window.getComputedStyle(el);
        if(cs.display === 'none' || cs.position === 'fixed') continue;
        bottom = Math.max(bottom, el.getBoundingClientRect().bottom + sy + px(cs.marginBottom));
      }
      const labTop = lab.getBoundingClientRect().top + sy;
      bottom = Math.max(bottom, labTop + lab.scrollHeight);
      const bs = window.getComputedStyle(document.body);
      bottom += px(bs.paddingBottom) + px(bs.marginBottom);
      return Math.ceil(bottom);
    };
    let last = 0;
    const apply = () => {
      const h = contentHeight() + 12;    // small cushion so rounding or a scrollbar never clips
      if(h > 12 && h !== last){
        last = h;
        fe.style.setProperty('height', h + 'px', 'important');
        fe.style.setProperty('aspect-ratio', 'auto', 'important');
        fe.removeAttribute('height');
      }
    };
    apply();
    requestAnimationFrame(apply);        // after first layout
    window.addEventListener('load', apply);
    window.addEventListener('resize', apply);
    document.addEventListener('toggle', apply, true);   // the "What this move did" drawer opening
    document.addEventListener('click', () => setTimeout(apply, 0), true);
    if(document.fonts && document.fonts.ready) document.fonts.ready.then(apply);
    [250, 1000, 2500].forEach(ms => setTimeout(apply, ms));   // late layout / slow fonts
    if(window.ResizeObserver){
      const ro = new ResizeObserver(apply);
      ro.observe(lab); ro.observe(document.body);
    }
  })();
}
build();

})();
