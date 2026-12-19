import { SeededRNG } from './prng.js';

const MODES = ['Classic', 'Timed', 'Moves', 'Tokens', 'Portals', 'Blackout'];
const DESC = ['Glide to the green portal. No limits.', 'Reach the portal before time runs out.', 'Reach the portal within the swipe limit.', 'Collect every gold orb to unlock the portal.', 'Paired portals warp you across the maze.', 'Only a small circle around you is visible.'];
const TIER_MODES = { easy: [0, 3], medium: [1, 2, 4], hard: [1, 2, 5] };
const PC = ['#F472B6', '#FBBF24', '#A78BFA', '#FB923C'], PEN = [523, 587, 659, 784, 880, 1047];

// Uses SeededRNG when it exposes a 0..1 method; otherwise a seeded FNV-1a + mulberry32 fallback (same on every device).
function mkRand(seed) {
  try {
    const r = new SeededRNG(seed);
    for (const m of ['random', 'next', 'nextFloat', 'rand']) {
      if (typeof r[m] === 'function') { const v = r[m](); if (typeof v === 'number' && v >= 0 && v < 1) return () => r[m](); }
    }
  } catch (e) { /* fall through */ }
  let h = 2166136261; for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function makePuzzle(tier, t, seed, dateStr) {
  const r = mkRand(seed), m = TIER_MODES[tier];
  return { gameId: 'glowmaze', difficulty: tier, dateStr, seed, size: t, shape: Math.floor(r() * 4), mode: m[Math.floor(r() * m.length)] };
}
const shuf = (a, R) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function geo(sh, t) {
  const c = [], A = []; let sp = 1, th = 1.1, Rn = 0;
  if (sh === 0) { const n = [7, 10, 14][t]; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) c.push({ x: i, y: j }); }
  else if (sh === 2) { const n = [6, 9, 12][t]; sp = 1.732; th = 1.8; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) c.push({ x: i * 1.732 + (j % 2) * .866, y: j * 1.5 }); }
  else if (sh === 3) { const n = 5 + t * 2, h = .866; sp = .577; th = .6; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (let u = 0; u < 2; u++) c.push({ x: i + u * .5 + (j % 2) * .5, y: j * h + (u ? h / 3 : 2 * h / 3) }); }
  else { Rn = [4, 6, 8][t]; c.push({ x: 0, y: 0, r: 0, pa: 0 }); for (let r = 1; r <= Rn; r++) { const n = 6 * r; for (let i = 0; i < n; i++) { const a = (i + .5) / n * 6.2832; c.push({ x: r * Math.cos(a), y: r * Math.sin(a), r, pa: a, i, n }); } } }
  c.forEach(() => A.push([])); const ln = (a, b) => { A[a].push(b); A[b].push(a); };
  if (sh === 1) { const id = (r, i) => 1 + 3 * r * (r - 1) + i; c.forEach((p, a) => { if (!p.r) return; const { r, i, n } = p; ln(a, id(r, (i + 1) % n)); if (r === 1) ln(0, a); if (r < Rn) { const m = 6 * (r + 1); for (let j = 0; j < m; j++) if (i / n < (j + 1) / m - 1e-6 && j / m < (i + 1) / n - 1e-6) ln(a, id(r + 1, j)); } }); }
  else for (let a = 0; a < c.length; a++) for (let b = a + 1; b < c.length; b++) if (Math.hypot(c[a].x - c[b].x, c[a].y - c[b].y) < th) ln(a, b);
  return { c, A, sp };
}
function gen(A, R) { const O = A.map(() => []), v = new Uint8Array(A.length), st = [0]; v[0] = 1; while (st.length) { const a = st[st.length - 1], f = A[a].filter(b => !v[b]); if (!f.length) { st.pop(); continue; } const b = f[Math.floor(R() * f.length)]; v[b] = 1; O[a].push(b); O[b].push(a); st.push(b); } return O; }
function bfs(O, s) { const p = Array(O.length).fill(-2), q = [s]; p[s] = -1; for (let k = 0; k < q.length; k++) for (const b of O[q[k]]) if (p[b] === -2) { p[b] = q[k]; q.push(b); } return { p, last: q[q.length - 1] }; }

// Picture guide + animated demo (self-contained, no external assets)
const GUIDE_CSS = `.gm-guide{position:fixed;inset:0;z-index:9999;display:flex;justify-content:center;align-items:flex-start;background:rgba(11,20,38,.98);overflow:auto;touch-action:pan-y}
.gm-panel{width:100%;max-width:560px;padding:14px;box-sizing:border-box;color:#E2E8F0;font:14px/1.4 Georgia,serif;text-align:center}
.gm-panel h3{margin:0 0 8px;font-size:20px;color:#E0F2FE}
.gm-close{margin-top:10px;background:rgba(56,189,248,.12);color:#38BDF8;border:1px solid rgba(56,189,248,.5);border-radius:999px;padding:9px 22px;font:600 15px Georgia,serif;cursor:pointer}
.gm-demo svg{width:100%;display:block;border-radius:12px;background:#0b1426;border:1px solid rgba(56,189,248,.35)}
.gm-cap{position:relative;height:1.6em;margin-top:8px;font-style:italic;font-size:15px;color:#BAE6FD}.gm-cap span{position:absolute;inset:0;opacity:0;animation-duration:10s;animation-iteration-count:infinite}
.gm-c1{animation-name:gm-k1}.gm-c2{animation-name:gm-k2}.gm-c3{animation-name:gm-k3}.gm-c4{animation-name:gm-k4}
@keyframes gm-k1{0%,28%{opacity:1}31%,100%{opacity:0}}@keyframes gm-k2{0%,29%{opacity:0}31%,38%{opacity:1}41%,100%{opacity:0}}@keyframes gm-k3{0%,39%{opacity:0}41%,68%{opacity:1}71%,100%{opacity:0}}@keyframes gm-k4{0%,69%{opacity:0}71%,96%{opacity:1}99%,100%{opacity:0}}
.gm-strip{display:flex;gap:10px;margin-top:12px;overflow-x:auto;scroll-snap-type:x mandatory;touch-action:pan-x pan-y;padding-bottom:8px}
.gm-cd{box-sizing:border-box;flex:0 0 148px;scroll-snap-align:start;background:#0b1426;border:2px solid var(--c);border-radius:14px;padding:8px 8px 10px;text-align:center;font-size:13px;line-height:1.3;box-shadow:0 0 10px -2px var(--c);color:#E2E8F0}
.gm-cd b{display:block;color:var(--c);letter-spacing:.14em;font-size:12px;margin-bottom:4px}.gm-cd svg{width:100%;height:auto;display:block;margin-bottom:6px}`;
const DEMO = `<svg viewBox="0 0 280 160"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M30 110H150V40H250M150 110V145" stroke="#38BDF8" stroke-width="22" opacity=".55"/><path d="M30 110H150V40H250M150 110V145" stroke="#0b1426" stroke-width="15"/></g><circle cx="250" cy="40" r="10" fill="none" stroke="#4ADE80" stroke-width="3"><animate attributeName="r" values="9;13;9" dur="2s" repeatCount="indefinite"/></circle><g><circle r="14" fill="#38BDF8" opacity=".35"/><circle r="6" fill="#E0F2FE"/><animateMotion dur="10s" repeatCount="indefinite" calcMode="linear" keyPoints="0;0;.414;.414;1;1" keyTimes="0;.1;.3;.4;.7;1" path="M30 110H150V40H250"/></g><circle cx="40" cy="135" r="9" fill="#fff" opacity="0"><animate attributeName="cx" values="40;100;100" keyTimes="0;.1;1" dur="10s" repeatCount="indefinite"/><animate attributeName="opacity" values=".9;.9;0;0" keyTimes="0;.1;.12;1" dur="10s" repeatCount="indefinite"/></circle><circle cx="190" cy="110" r="9" fill="#fff" opacity="0"><animate attributeName="cy" values="110;110;70;70" keyTimes="0;.3;.4;1" dur="10s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0;.9;.9;0;0" keyTimes="0;.3;.31;.4;.42;1" dur="10s" repeatCount="indefinite"/></circle><text x="250" y="72" text-anchor="middle" fill="#4ADE80" font-size="13" font-family="Georgia" opacity="0">Cleared!<animate attributeName="opacity" values="0;0;1;1;0" keyTimes="0;.7;.74;.95;1" dur="10s" repeatCount="indefinite"/></text></svg><div class="gm-cap"><span class="gm-c1">1 · Swipe once — the orb glides by itself.</span><span class="gm-c2">2 · At a junction, swipe again to choose.</span><span class="gm-c3">3 · It slides around corners until it stops.</span><span class="gm-c4">4 · Reach the green portal to win!</span></div>`;
const CARDS = `<div class="gm-cd" style="--c:#38BDF8"><b>YOU</b><svg viewBox="0 0 120 70"><circle cx="28" cy="35" r="3" fill="#38BDF8" opacity=".25"/><circle cx="42" cy="35" r="4" fill="#38BDF8" opacity=".4"/><circle cx="58" cy="35" r="5" fill="#38BDF8" opacity=".6"/><circle cx="80" cy="35" r="16" fill="#38BDF8" opacity=".3"/><circle cx="80" cy="35" r="8" fill="#E0F2FE"/></svg><span>The blue orb is you.</span></div><div class="gm-cd" style="--c:#4ADE80"><b>GOAL</b><svg viewBox="0 0 120 70"><circle cx="60" cy="35" r="14" fill="none" stroke="#4ADE80" stroke-width="3"><animate attributeName="r" values="12;17;12" dur="2s" repeatCount="indefinite"/></circle><circle cx="60" cy="35" r="5" fill="#4ADE80" opacity=".7"/></svg><span>Reach the green portal to win.</span></div><div class="gm-cd" style="--c:#FACC15"><b>ORBS</b><svg viewBox="0 0 120 70"><circle cx="22" cy="35" r="5" fill="#FACC15"/><circle cx="42" cy="20" r="5" fill="#FACC15"/><circle cx="42" cy="50" r="5" fill="#FACC15"/><circle cx="90" cy="35" r="15" fill="none" stroke="#475569" stroke-width="3"/><text x="90" y="41" text-anchor="middle" font-size="15">🔒</text></svg><span>Collect every gold orb to unlock it.</span></div><div class="gm-cd" style="--c:#F472B6"><b>PORTALS</b><svg viewBox="0 0 120 70"><circle cx="26" cy="35" r="12" fill="none" stroke="#F472B6" stroke-width="3"/><circle cx="94" cy="35" r="12" fill="none" stroke="#F472B6" stroke-width="3"/><path d="M42 35H78" stroke="#F472B6" stroke-width="3" stroke-dasharray="4 5"><animate attributeName="stroke-dashoffset" values="0;-18" dur="1s" repeatCount="indefinite"/></path></svg><span>Same-color portals teleport you.</span></div><div class="gm-cd" style="--c:#F87171"><b>LIMITS</b><svg viewBox="0 0 120 70"><text x="60" y="30" text-anchor="middle" fill="#F87171" font-size="17" font-family="Georgia">⏱ 25s</text><text x="60" y="56" text-anchor="middle" fill="#FBBF24" font-size="17" font-family="Georgia">Moves 9</text></svg><span>Timed and Moves levels have limits.</span></div><div class="gm-cd" style="--c:#A78BFA"><b>DARK</b><svg viewBox="0 0 120 70"><defs><radialGradient id="gm-bgl"><stop offset="0" stop-color="#38BDF8" stop-opacity=".9"/><stop offset="1" stop-color="#0b1426"/></radialGradient></defs><circle cx="60" cy="35" r="32" fill="url(#gm-bgl)"/><circle cx="60" cy="35" r="6" fill="#E0F2FE"/></svg><span>Blackout: only a small circle is lit.</span></div><div class="gm-cd" style="--c:#FB923C"><b>MOVE</b><svg viewBox="0 0 120 70"><path d="M25 35H92" stroke="#38BDF8" stroke-width="4" stroke-linecap="round"/><path d="M81 25L93 35L81 45" fill="none" stroke="#38BDF8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="25" cy="35" r="8" fill="#fff" opacity=".85"/></svg><span>Swipe, or use arrow keys / WASD.</span></div><div class="gm-cd" style="--c:#2DD4BF"><b>HINT</b><svg viewBox="0 0 120 70"><path d="M14 52H60V20H106" fill="none" stroke="#4ADE80" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="7 7"><animate attributeName="stroke-dashoffset" values="0;-28" dur="1.4s" repeatCount="indefinite"/></path><text x="14" y="30" font-size="18">💡</text></svg><span>Hints light the next steps (10, 20, 35… 🪙).</span></div>`;

export const gameConfig = {
  id: 'glowmaze',
  slug: 'glowmaze',
  title: 'Glowmaze',
  description: 'Slide a glowing orb through calming mazes. Square, circular, hex and triangular layouts with a new daily twist.',
  icon: '🔵',
  isFree: true,
  gameUnlockCost: 0,
  difficulties: {
    easy: { tier: 'easy', unlockCost: 0, rewardCoins: 15, generateDailyPuzzle: (d) => makePuzzle('easy', 0, `${d}:glowmaze:easy`, d) },
    medium: { tier: 'medium', unlockCost: 150, rewardCoins: 35, generateDailyPuzzle: (d) => makePuzzle('medium', 1, `${d}:glowmaze:medium`, d) },
    hard: { tier: 'hard', unlockCost: 300, rewardCoins: 75, generateDailyPuzzle: (d) => makePuzzle('hard', 2, `${d}:glowmaze:hard`, d) }
  },
  unlimitedPlayground: {
    tier: 'playground', unlockCost: 250,
    generatePlaygroundPuzzle: (tier = 'medium') => { const t = { easy: 0, medium: 1, hard: 2 }[tier] ?? 1; const p = makePuzzle(tier in TIER_MODES ? tier : 'medium', t, `glowmaze-${Date.now()}-${Math.random()}`, undefined); p.isPlayground = true; return p; }
  },

  mount: (el, pz, { onWin, showStatus }) => {
    const R = mkRand(pz.seed + ':maze'), md = pz.mode, { c, A, sp } = geo(pz.shape, pz.size), O = gen(A, R);
    const a0 = bfs(O, 0).last, rr = bfs(O, a0), ex = rr.last; let pa = [], x = ex; while (x >= 0) { pa.push(x); x = rr.p[x]; }
    const jc = pa.slice(1, -1).filter(i => O[i].length > 2).length + 1, TL = 25 + pa.length * .8, LIM = Math.ceil(jc * 1.5) + 3;
    const fr = shuf(c.map((_, i) => i).filter(i => i !== a0 && i !== ex), R), TK = md === 3 ? fr.slice(0, 3 + 2 * pz.size) : [], PT = {};
    if (md === 4) { const d = fr.filter(i => O[i].length === 1); for (let k = 0; k < Math.min(1 + pz.size, d.length >> 1); k++) { const u = d[2 * k], v = d[2 * k + 1]; PT[u] = { to: v, col: PC[k] }; PT[v] = { to: u, col: PC[k] }; } }

    el.innerHTML = ''; const cv = document.createElement('canvas'); cv.style.cssText = 'width:100%;display:block;touch-action:none;border-radius:16px;background:#0F172A'; el.appendChild(cv);
    if (!document.getElementById('gm-style')) { const sty = document.createElement('style'); sty.id = 'gm-style'; sty.textContent = GUIDE_CSS; document.head.appendChild(sty); }
    el.style.position = 'relative';
    const hb = document.createElement('button'); hb.textContent = '?'; hb.setAttribute('aria-label', 'How to play');
    hb.style.cssText = 'position:absolute;top:8px;right:8px;width:34px;height:34px;border-radius:50%;border:1px solid rgba(56,189,248,.6);background:rgba(15,23,42,.7);color:#38BDF8;font:700 16px Georgia,serif;cursor:pointer;z-index:2';
    const gd = document.createElement('div'); gd.className = 'gm-guide'; gd.style.display = 'none';
    const closeG = () => { gd.style.display = 'none'; gd.innerHTML = ''; };
    const openG = () => { gd.innerHTML = '<div class="gm-panel"><h3>How to Play</h3><div class="gm-demo">' + DEMO + '</div><div class="gm-strip">' + CARDS + '</div><button class="gm-close">Close</button></div>'; gd.style.display = 'flex'; gd.querySelector('.gm-close').onclick = closeG; };
    hb.onclick = openG; el.append(hb, gd);
    try { if (!localStorage.glowmazeSeen) { localStorage.glowmazeSeen = 1; openG(); } } catch (e) { /* storage unavailable */ }
    const cx = cv.getContext('2d'), D = Math.min(window.devicePixelRatio || 1, 2), startTime = Date.now(), FF = Array.from({ length: 36 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.4 + .8, s: Math.random() * .5 + .2, p: Math.random() * 6.3, w: Math.random() > .7 }));
    let W, H, s, ox, oy, m, g, AC, raf, tm, ps, dead = 0, lt = 0;
    const X = p => ox + p.x * s, Y = p => oy + p.y * s;

    function snd(f, d = .4, ty = 'sine', v = .07, f2, t0 = 0) { if (!AC) return; const t = AC.currentTime + t0, o = AC.createOscillator(), gn = AC.createGain(); o.type = ty; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(v, t + .02); gn.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(gn).connect(AC.destination); o.start(t); o.stop(t + d + .05); }
    const wake = () => { if (!AC) try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } if (AC && AC.state === 'suspended') AC.resume(); };
    function reset() { g = { cur: a0, moves: 0, t0: 0, over: 0, tok: new Set(TK), tr: [], hint: 0, fl: 0, anim: 0, q: 0, time: TL, hp: null }; }
    function layout() {
      W = el.clientWidth || 360; H = Math.round(Math.min(W * 1.1, window.innerHeight * .72)); cv.width = W * D; cv.height = H * D; cv.style.height = H + 'px';
      let a = 1e9, b = -1e9, e = 1e9, f = -1e9; c.forEach(p => { a = Math.min(a, p.x); b = Math.max(b, p.x); e = Math.min(e, p.y); f = Math.max(f, p.y); });
      const pd = sp * .6, aw = W - 16, ah = H - 56; s = Math.min(aw / (b - a + 2 * pd), ah / (f - e + 2 * pd)); ox = W / 2 - (a + b) / 2 * s; oy = 48 + ah / 2 - (e + f) / 2 * s;
      m = document.createElement('canvas'); m.width = W * D; m.height = H * D; const q = m.getContext('2d'); q.scale(D, D); q.lineCap = 'round'; const lw = s * sp * .3;
      for (const [w, col, bl] of [[lw + 5, '#38BDF8', 12], [lw, '#0b1426', 0]]) {
        q.lineWidth = w; q.strokeStyle = col; q.shadowColor = '#38BDF8'; q.shadowBlur = bl;
        O.forEach((n, i) => n.forEach(j => { if (j < i) return; const P = c[i], Q = c[j]; q.beginPath(); if (P.r && P.r === Q.r) { let d = Q.pa - P.pa; d -= Math.round(d / 6.2832) * 6.2832; q.arc(ox, oy, P.r * s, P.pa, P.pa + d, d < 0); } else { q.moveTo(X(P), Y(P)); q.lineTo(X(Q), Y(Q)); } q.stroke(); }));
      }
    }
    function lp(a, b, t) { const P = c[a], Q = c[b]; if (P.r && P.r === Q.r) { let d = Q.pa - P.pa; d -= Math.round(d / 6.2832) * 6.2832; const q = P.pa + d * t; return [ox + P.r * s * Math.cos(q), oy + P.r * s * Math.sin(q)]; } return [X(P) + (X(Q) - X(P)) * t, Y(P) + (Y(Q) - Y(P)) * t]; }
    function pick(a, v) { let best = -1, bd = .35; for (const b of O[a]) { const P = c[a], Q = c[b], dx = Q.x - P.x, dy = Q.y - P.y, d = (dx * v[0] + dy * v[1]) / Math.hypot(dx, dy); if (d > bd) { bd = d; best = b; } } return best; }
    function go(v) {
      if (g.over) return; if (g.anim) { g.q = v; return; } const f = pick(g.cur, v); if (f < 0) return; const p = [f]; let pr = g.cur, cc = f;
      while (cc !== ex && !PT[cc]) { const n = O[cc].filter(z => z !== pr); if (n.length !== 1) break; pr = cc; cc = n[0]; p.push(cc); }
      g.anim = { p, i: 0, t: 0 }; g.moves++; g.t0 = 1; snd(PEN[g.moves % 6], .5);
    }
    function lose(t) { g.over = 1; snd(110, .9, 'sawtooth', .05, 60); showStatus(`${t}. Restarting the same maze…`, '#F87171'); tm = setTimeout(() => { if (!dead) reset(); }, 1500); }
    function win() { g.over = 1;[262, 330, 392, 494, 587].forEach((f, i) => snd(f, 3.5, 'sine', .06, 0, i * .14)); showStatus(`✨ Cleared in ${g.moves} moves`, 'var(--accent)'); onWin({ moves: g.moves, timeMs: Date.now() - startTime }); }
    function endMove() {
      const p = PT[g.cur]; if (p) { g.cur = p.to; snd(180, .7, 'sine', .1, 1500); g.tr = []; }
      if (g.cur === ex) { if (md === 3 && g.tok.size) { g.fl = 1.8; snd(150, .3, 'triangle'); } else return win(); }
      else if (md === 2 && g.moves >= LIM) return lose('Out of moves');
      if (g.q) { const v = g.q; g.q = 0; go(v); }
    }
    function step(dt) {
      const a = g.anim; if (a) { a.t += dt / .085; while (a.t >= 1 && a.i < a.p.length) { a.t -= 1; g.cur = a.p[a.i++]; if (g.tok.delete(g.cur)) snd(1319, .5, 'sine', .06); } if (a.i >= a.p.length) { g.anim = 0; endMove(); } }
      g.hint -= dt; g.fl -= dt; if (md === 1 && g.t0 && !g.over) { g.time -= dt; if (g.time <= 0) lose('Time is up'); }
    }
    function glow(px, py, r, col) { const gr = cx.createRadialGradient(px, py, 0, px, py, r * 3); gr.addColorStop(0, col); gr.addColorStop(.35, col + '66'); gr.addColorStop(1, col + '00'); cx.fillStyle = gr; cx.beginPath(); cx.arc(px, py, r * 3, 0, 6.3); cx.fill(); }
    function draw(ts) {
      cx.setTransform(D, 0, 0, D, 0, 0); const t = ts / 1000, u = s * sp, xy = i => [X(c[i]), Y(c[i])];
      let gr = cx.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0A1122'); gr.addColorStop(.6, '#0F172A'); gr.addColorStop(1, '#10283a'); cx.fillStyle = gr; cx.fillRect(0, 0, W, H);
      [['#38BDF8', .2, .3, .16], ['#4ADE80', .75, .5, .09], ['#A78BFA', .45, .85, .12]].forEach(([col, px, py, al], i) => { const mx = W * (px + .12 * Math.sin(t * .06 + i * 2)), my = H * (py + .08 * Math.cos(t * .05 + i)), q = cx.createRadialGradient(mx, my, 0, mx, my, Math.max(W, H) * .5); q.addColorStop(0, col); q.addColorStop(1, col + '00'); cx.globalAlpha = al; cx.fillStyle = q; cx.fillRect(0, 0, W, H); }); cx.globalAlpha = 1;
      for (const f of FF) { cx.globalAlpha = .2 + .4 * Math.sin(t * f.s * 2 + f.p) ** 2; glow((f.x + .02 * Math.sin(t * f.s + f.p)) * W, (((f.y - t * .004 * f.s) % 1) + 1) % 1 * H, f.r, f.w ? '#FDE68A' : '#BAE6FD'); } cx.globalAlpha = 1;
      cx.drawImage(m, 0, 0, W, H);
      g.tok.forEach(i => glow(...xy(i), u * .1, '#FACC15'));
      for (const k in PT) { const [px, py] = xy(k), p = PT[k], r = u * .2; glow(px, py, r * .5, p.col); cx.strokeStyle = p.col; cx.lineWidth = 2.5; cx.beginPath(); cx.arc(px, py, r, ts / 250, ts / 250 + 4.2); cx.stroke(); }
      { const [px, py] = xy(ex), col = md === 3 && g.tok.size ? '#475569' : '#4ADE80', r = u * (.2 + .04 * Math.sin(ts / 280)); glow(px, py, r * .7, col); cx.strokeStyle = col; cx.lineWidth = 2.5; cx.beginPath(); cx.arc(px, py, r, 0, 6.3); cx.stroke(); }
      let qx, qy; const an = g.anim; if (an && an.i < an.p.length) [qx, qy] = lp(g.cur, an.p[an.i], Math.min(an.t, 1)); else [qx, qy] = xy(g.cur);
      g.tr.push([qx, qy, ts]); g.tr = g.tr.filter(p => ts - p[2] < 700); const Rr = u * .16;
      for (const p of g.tr) { const k = 1 - (ts - p[2]) / 700; cx.globalAlpha = k * .5; glow(p[0], p[1], Rr * .6 * k, '#38BDF8'); } cx.globalAlpha = 1;
      glow(qx, qy, Rr, '#38BDF8'); cx.fillStyle = '#E0F2FE'; cx.beginPath(); cx.arc(qx, qy, Rr * .55, 0, 6.3); cx.fill();
      if (md === 5) { const rr2 = u * 3.2, q = cx.createRadialGradient(qx, qy, rr2 * .25, qx, qy, rr2); q.addColorStop(0, 'rgba(15,23,42,0)'); q.addColorStop(1, '#0F172A'); cx.fillStyle = q; cx.fillRect(0, 0, W, H); }
      if (g.hint > 0 && g.hp) { cx.strokeStyle = 'rgba(74,222,128,' + Math.min(1, g.hint) + ')'; cx.lineWidth = 4; cx.lineCap = 'round'; cx.shadowColor = '#4ADE80'; cx.shadowBlur = 12; cx.beginPath(); g.hp.forEach((i, k) => cx[k ? 'lineTo' : 'moveTo'](...xy(i))); cx.stroke(); cx.shadowBlur = 0; }
      const st = g.fl > 0 ? 'Collect all orbs first' : md === 1 ? '⏱ ' + Math.ceil(Math.max(0, g.time)) + 's' : md === 2 ? 'Moves left ' + (LIM - g.moves) : md === 3 ? 'Orbs left ' + g.tok.size : '';
      cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = '#E2E8F0'; cx.font = '600 15px Georgia,serif'; cx.fillText(MODES[md] + (st ? '  ·  ' + st : ''), W / 2, 18); cx.fillStyle = 'rgba(148,163,184,.8)'; cx.font = 'italic 12px Georgia,serif'; cx.fillText(DESC[md], W / 2, 36);
    }
    function frame(ts) { if (dead) return; const dt = Math.min((ts - lt) / 1000, .05); lt = ts; if (!g.over) step(dt); draw(ts); raf = requestAnimationFrame(frame); }
    const KY = { ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0], q: [-.7, -.7], e: [.7, -.7], z: [-.7, .7], c: [.7, .7] };
    const onKey = e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (gd.style.display !== 'none') return; wake(); const v = KY[e.key.length > 1 ? e.key : e.key.toLowerCase()]; if (v) { e.preventDefault(); go(v); } };
    const onDown = e => { wake(); ps = [e.clientX, e.clientY]; };
    const onUp = e => { if (!ps) return; const dx = e.clientX - ps[0], dy = e.clientY - ps[1], mm = Math.hypot(dx, dy); ps = 0; if (mm > 24) go([dx / mm, dy / mm]); };
    const ro = new ResizeObserver(() => layout());
    window.addEventListener('keydown', onKey); cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointerup', onUp); ro.observe(el);
    reset(); layout(); raf = requestAnimationFrame(frame);

    // Single unified hint: Gamify's header button calls this after charging coins.
    const provideHint = (cost = 10) => {
      const p = bfs(O, ex).p; let z = g.cur; const h = [z]; for (let i = 0; i < 8 && p[z] >= 0; i++) { z = p[z]; h.push(z); }
      g.hp = h; g.hint = 2.5; snd(880, .6, 'sine', .05); showStatus(`💡 Hint: follow the glowing path! (-${cost} 🪙)`, 'var(--accent)');
    };
    return { provideHint, cleanup: () => { dead = 1; cancelAnimationFrame(raf); clearTimeout(tm); ro.disconnect(); window.removeEventListener('keydown', onKey); cv.removeEventListener('pointerdown', onDown); cv.removeEventListener('pointerup', onUp); if (AC) try { AC.close(); } catch (e) { } } };
  }
};
