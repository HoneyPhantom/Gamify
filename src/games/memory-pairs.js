import { SeededRNG } from './prng.js';
// Audio controller: tiny Web Audio synth, no assets.
function createAudio() {
  let ctx, muted = false;
  const tone = (f, d, type = 'sine', v = .08, t0 = 0, f2) => {
    if (muted) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      const t = ctx.currentTime + t0, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + d + .05);
    } catch (e) { /* audio unavailable */ }
  };
  return {
    flip: () => tone(520, .08, 'triangle', .05, 0, 760),
    match: () => { tone(660, .18, 'sine', .08); tone(880, .28, 'sine', .08, .1); },
    miss: () => tone(240, .25, 'sawtooth', .035, 0, 160),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .55, 'sine', .07, i * .13)),
    toggle() { muted = !muted; return muted; },
    set(m) { muted = !!m; }
  };
}

// Card component + themes. Symbols are emoji so they stay crisp on any grid size.
const THEMES = {
  animals: ['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🐔','🐧','🦉'],
  fruits: ['🍎','🍌','🍇','🍓','🍉','🍒','🍑','🍍','🥝','🍋','🍊','🥭','🍐','🫐','🥥','🍈','🍏','🍅'],
  shapes: ['🔺','🟦','🟡','⭐','💜','🔷','🟢','🟥','🔶','⬛','🟣','🟠','❤️','♠️','♦️','🌙','⚡','☁️'],
  objects: ['⚽','🎈','🎁','🔔','🎲','🎸','🚗','⏰','📚','🔑','💡','🎧','☂️','🧸','🎺','🪁','🧲','🔭']
};
const THEME_KEYS = Object.keys(THEMES);
const createCard = (sym, i) => {
  const b = document.createElement('button');
  b.className = 'mp-card'; b.setAttribute('aria-label', 'Card ' + (i + 1));
  b.innerHTML = '<span class="mp-in"><span class="mp-bk">?</span><span class="mp-fr">' + sym + '</span></span>';
  return b;
};
const setFlipped = (el, v) => el.classList.toggle('flip', v);
const setMatched = el => el.classList.add('done');
const CARD_CSS = `.mp-card{perspective:700px;border:0;padding:0;background:none;font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.mp-in{position:relative;display:block;width:100%;height:100%;transform-style:preserve-3d;transition:transform .45s cubic-bezier(.3,1.3,.5,1)}
.mp-card.flip .mp-in{transform:rotateY(180deg)}
.mp-bk,.mp-fr{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;border-radius:16%;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.mp-bk{background:linear-gradient(135deg,#4F46E5,#7C3AED);color:#fff;font:700 .8em system-ui;box-shadow:0 3px 0 #3730A3}
.mp-fr{background:#fff;transform:rotateY(180deg);box-shadow:0 3px 0 #CBD5E1;border:2px solid #E2E8F0}
.mp-card.done .mp-fr{border-color:#22C55E;box-shadow:0 0 0 3px rgba(34,197,94,.35);animation:mp-pop .4s}
@keyframes mp-pop{50%{transform:rotateY(180deg) scale(1.12)}}
.mp-card.hinted-cell .mp-fr,.mp-card.hinted-cell .mp-bk{box-shadow:0 0 0 4px #FBBF24,0 0 16px #FBBF24}`;

// How-to-play guide: animated demo (pure CSS, loops every 10 s) + one picture card per rule.
const pct = a => { const m = new Map(); a.forEach(([p, v]) => m.set(p, v)); return [...m].sort((x, y) => x[0] - y[0]); };
const kf = (n, a, f) => `@keyframes ${n}{${pct(a).map(([p, v]) => `${p}%{${f(v)}}`).join('')}}`;
const rot = v => `transform:rotateY(${v}deg)`, col = v => `border-color:${v}`;
const POS = [[0, 0], [80, 0], [0, 80], [80, 80]];                        // TL, TR, BL, BR
const TAPS = [[5, 0], [15, 1], [45, 3], [55, 0], [73, 1], [77, 2]];       // [time %, card]
const finger = TAPS.flatMap(([t, c]) => { const [x, y] = [POS[c][0] + 35, POS[c][1] + 35]; return [[t - 1.5, [x, y, 0]], [t, [x, y, 1]], [t + 2, [x, y, 0]]]; });
const cap = (a, b) => a === 0 ? [[0, 1], [b - 2, 1], [b, 0], [100, 0]] : [[0, 0], [a - 1, 0], [a + 1, 1], [b === 100 ? 98 : b - 2, 1], [b === 100 ? 100 : b, 0], [100, 0]];
const OK = '#E2E8F0', G = '#22C55E';
const GUIDE_CSS = [
  '.mpg-h{margin:0 0 4px;font-size:22px;color:#4338CA}.mpg-sub{opacity:.7;margin:0 0 10px;font-size:13px}',
  '.mpg-demo{background:#fff;border:1px solid #C7D2FE;border-radius:14px;padding:8px 8px 4px}',
  '.mpg-grid{position:relative;width:150px;height:150px;margin:12px auto}.mpg-c{position:absolute;width:70px;height:70px;perspective:500px}',
  '.mpg-c:nth-child(1){left:0;top:0}.mpg-c:nth-child(2){left:80px;top:0}.mpg-c:nth-child(3){left:0;top:80px}.mpg-c:nth-child(4){left:80px;top:80px}',
  '.mpg-i{display:block;position:relative;width:100%;height:100%;transform-style:preserve-3d}',
  '.mpg-bk,.mpg-fr{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;border-radius:14px;backface-visibility:hidden;-webkit-backface-visibility:hidden;font-size:34px}',
  '.mpg-bk{background:linear-gradient(135deg,#4F46E5,#7C3AED);color:#fff;font-weight:700}.mpg-fr{background:#fff;transform:rotateY(180deg);border:2px solid #E2E8F0}',
  '.mpg-f{position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;background:rgba(30,27,75,.35);border:2px solid #fff;opacity:0;animation-name:mpg-f}',
  '.mpg-i,.mpg-fr,.mpg-f,.mpg-cap span{animation-duration:10s;animation-iteration-count:infinite;animation-timing-function:linear}',
  '.mpg-cap{position:relative;height:2.7em;margin-top:4px;font-style:italic;font-size:15px;color:#4338CA}.mpg-cap span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;opacity:0}',
  kf('mpg-f', finger, v => `opacity:${v[2]};transform:translate(${v[0]}px,${v[1]}px)`),
  kf('mpg-tl', [[0, 0], [4, 0], [8, 180], [32, 180], [38, 0], [54, 0], [58, 180], [97, 180], [100, 0]], rot),
  kf('mpg-tr', [[0, 0], [14, 0], [18, 180], [32, 180], [38, 0], [72, 0], [76, 180], [97, 180], [100, 0]], rot),
  kf('mpg-bl', [[0, 0], [76, 0], [80, 180], [97, 180], [100, 0]], rot),
  kf('mpg-br', [[0, 0], [44, 0], [48, 180], [97, 180], [100, 0]], rot),
  kf('mpg-ok1', [[0, OK], [61, OK], [63, G], [97, G], [100, OK]], col), kf('mpg-ok2', [[0, OK], [81, OK], [83, G], [97, G], [100, OK]], col),
  ...[[1, 0, 32], [2, 32, 44], [3, 44, 72], [4, 72, 100]].map(([n, a, b]) => kf('mpg-k' + n, cap(a, b), v => `opacity:${v}`)),
  '.mpg-k1{animation-name:mpg-k1}.mpg-k2{animation-name:mpg-k2}.mpg-k3{animation-name:mpg-k3}.mpg-k4{animation-name:mpg-k4}',
  '.mpg-strip{display:flex;gap:10px;margin-top:12px;overflow-x:auto;scroll-snap-type:x mandatory;touch-action:pan-x pan-y;padding-bottom:8px}',
  '.mpg-cd{box-sizing:border-box;flex:0 0 140px;scroll-snap-align:start;background:#fff;border:2px solid var(--c);border-radius:14px;padding:8px 8px 10px;text-align:center;font-size:13px;line-height:1.3;color:#1E1B4B;box-shadow:0 0 10px -3px var(--c)}',
  '.mpg-cd b{display:block;color:var(--c);letter-spacing:.14em;font-size:12px}.mpg-cd i{display:block;font-style:normal;font-size:38px;margin:6px 0}',
  '.mpg-x{margin-top:12px;padding:10px 26px;border-radius:999px;border:2px solid #6366F1;background:#6366F1;color:#fff;font-family:inherit;font-weight:600;font-size:16px;cursor:pointer}',
  '@media(min-width:760px){.mpg-top{display:flex;gap:14px;align-items:flex-start}.mpg-top>.mpg-demo{flex:1}.mpg-strip{flex:1;flex-wrap:wrap;overflow:visible;margin-top:0}.mpg-cd{flex:0 0 calc(50% - 6px)}}'
].join('\n');
const cell = (n, sym, flip, ok) => `<span class="mpg-c"><i class="mpg-i" style="animation-name:${flip}"><b class="mpg-bk">?</b><b class="mpg-fr" style="animation-name:${ok}">${sym}</b></i></span>`;
const demoHtml = () => '<div class="mpg-grid">' + cell(1, '🐶', 'mpg-tl', 'mpg-ok1') + cell(2, '🐱', 'mpg-tr', 'mpg-ok2') + cell(3, '🐱', 'mpg-bl', 'mpg-ok2') + cell(4, '🐶', 'mpg-br', 'mpg-ok1') + '<span class="mpg-f"></span></div><div class="mpg-cap"><span class="mpg-k1">Tap two cards to flip them.</span><span class="mpg-k2">Different? They flip back, so remember them!</span><span class="mpg-k3">Same symbol? They stay face up.</span><span class="mpg-k4">Match every pair to win!</span></div>';
const SETS = {
  full: [['FLIP', '🃏', 'Tap a card to turn it over.', '#6366F1'], ['MATCH', '✅', 'Two the same stay face up.', '#22C55E'], ['MISS', '🔄', 'Different cards flip back.', '#F43F5E'], ['COMBO', '🔥', 'Pairs in a row build a combo.', '#F59E0B'], ['LIMITS', '⏱️', 'Some levels have a timer or move limit.', '#06B6D4'], ['STARS', '⭐', 'Fewer moves earn up to 3 stars.', '#A855F7'], ['TURNS', '👥', 'In 2-player games a match keeps your turn.', '#EC4899'], ['HINT', '💡', 'A glow shows a pair. Costs 10, 20, 35… coins you win.', '#14B8A6']],
  daily: [['FLIP', '🃏', 'Tap a card to turn it over.', '#6366F1'], ['MATCH', '✅', 'Two the same stay face up.', '#22C55E'], ['MISS', '🔄', 'Different cards flip back.', '#F43F5E'], ['COMBO', '🔥', 'Pairs in a row build a combo.', '#F59E0B'], ['DAILY', '📅', 'A new board every day, the same for everyone.', '#A855F7'], ['HINT', '💡', 'A glow shows a pair. Costs 10, 20, 35… coins you win.', '#14B8A6']]
};
const cardsHtml = set => SETS[set].map(([t, e, l, c]) => `<div class="mpg-cd" style="--c:${c}"><b>${t}</b><i>${e}</i>${l}</div>`).join('');
const guidePanel = set => `<h2 class="mpg-h">How to Play</h2><p class="mpg-sub">▶ Watch the 10-second demo</p><div class="mpg-top"><div class="mpg-demo">${demoHtml()}</div><div class="mpg-strip">${cardsHtml(set)}</div></div><button class="mpg-x" data-act="gclose">Got it</button>`;

// Game engine + state: builds a deck, runs flips, matches, combos and timing.

const shuffle = (a, r = Math.random) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function createEngine({ el, cols, rows, theme = 'animals', rnd = Math.random, audio, on = () => {} }) {
  if (cols !== rows && (el.clientHeight > el.clientWidth) !== (rows > cols)) [cols, rows] = [rows, cols];
  const n = (cols * rows) >> 1, syms = shuffle(THEMES[theme].slice(), rnd).slice(0, n), deck = shuffle([...syms, ...syms], rnd);
  const st = { moves: 0, pairs: n, matches: 0, combo: 0, maxCombo: 0, t0: 0, t1: 0, over: false, open: [], lock: false, done: new Set(), input: true };
  let timers = [];
  const after = (f, ms) => timers.push(setTimeout(f, ms));
  el.innerHTML = '';
  const cards = deck.map((s, i) => { const c = createCard(s, i); c.onclick = () => { if (st.input) flip(i); }; el.appendChild(c); return c; });
  function flip(i) {
    if (st.lock || st.over || st.done.has(i) || st.open.includes(i)) return false;
    if (!st.t0) st.t0 = Date.now();
    setFlipped(cards[i], true); audio.flip(); st.open.push(i); on({ type: 'flip', i, sym: deck[i] });
    if (st.open.length < 2) return true;
    const [a, b] = st.open; st.moves++; st.lock = true; on({ type: 'move' });
    if (deck[a] === deck[b]) {
      st.matches++; st.combo++; st.maxCombo = Math.max(st.maxCombo, st.combo);
      after(() => {
        [a, b].forEach(k => { setMatched(cards[k]); st.done.add(k); });
        audio.match(); st.open = []; st.lock = false;
        on({ type: 'match', a, b, sym: deck[a], combo: st.combo });
        if (st.matches === n) { st.over = true; st.t1 = Date.now(); audio.win(); on({ type: 'win' }); }
      }, 420);
    } else {
      st.combo = 0;
      after(() => { [a, b].forEach(k => setFlipped(cards[k], false)); audio.miss(); st.open = []; st.lock = false; on({ type: 'miss', a, b }); }, 800);
    }
    return true;
  }
  const hint = () => { const m = {}; deck.forEach((s, i) => { if (!st.done.has(i)) (m[s] = m[s] || []).push(i); }); for (const k in m) if (m[k].length === 2) return m[k]; return null; };
  const peek = (ids, ms) => { ids.forEach(i => { cards[i].classList.add('hinted-cell'); setFlipped(cards[i], true); }); after(() => ids.forEach(i => { cards[i].classList.remove('hinted-cell'); if (!st.open.includes(i) && !st.done.has(i)) setFlipped(cards[i], false); }), ms); };
  const lay = () => {
    const g = 8, s = Math.max(28, Math.floor(Math.min((el.clientWidth - g * (cols - 1)) / cols, (el.clientHeight - g * (rows - 1)) / rows)));
    Object.assign(el.style, { display: 'grid', gap: g + 'px', gridTemplateColumns: `repeat(${cols},${s}px)`, gridAutoRows: s + 'px', justifyContent: 'center', alignContent: 'center', fontSize: s * .55 + 'px' });
  };
  const ro = new ResizeObserver(lay); ro.observe(el); lay();
  return { st, deck, flip, hint, peek, time: () => st.t0 ? Math.floor(((st.t1 || Date.now()) - st.t0) / 1000) : 0, setInput(v) { st.input = v; }, destroy() { timers.forEach(clearTimeout); ro.disconnect(); } };
}

// Uses SeededRNG when it exposes a 0..1 method; otherwise a seeded FNV-1a + mulberry32 fallback (same on every device).
function mkRand(seed) {
  try { const r = new SeededRNG(seed); for (const m of ['random', 'next', 'nextFloat', 'rand']) { if (typeof r[m] === 'function') { const v = r[m](); if (typeof v === 'number' && v >= 0 && v < 1) return () => r[m](); } } } catch (e) { /* fall through */ }
  let h = 2166136261; for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const TIERS = { easy: { cols: 3, rows: 4 }, medium: { cols: 4, rows: 4 }, hard: { cols: 5, rows: 6 } };
const makePuzzle = (tier, dateStr, seed) => { const r = mkRand(seed + ':theme'), t = TIERS[tier]; return { gameId: 'memory-pairs', difficulty: tier, dateStr, seed, cols: t.cols, rows: t.rows, theme: THEME_KEYS[Math.floor(r() * THEME_KEYS.length)] }; };
const WRAP_CSS = '.mp-hud{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 10px;font:600 14px system-ui}.mp-board{width:100%;max-width:520px;height:min(70vh,115vw);margin:0 auto}.mp-hud button{border:0;background:none;font-size:18px;cursor:pointer}.mp-q{font-weight:700;color:#4338CA}.mpg-ov{position:fixed;inset:0;z-index:9999;display:flex;justify-content:center;align-items:flex-start;background:rgba(238,242,255,.98);overflow:auto;color:#1E1B4B;font:14px/1.4 system-ui;text-align:center;touch-action:pan-y}.mpg-p{width:100%;max-width:820px;padding:14px;box-sizing:border-box}';

export const gameConfig = {
  id: 'memory-pairs',
  slug: 'memory-pairs',
  title: 'Memory Pairs',
  description: 'Flip cards, find every matching pair and train your memory with a fresh daily board.',
  icon: '🃏',
  isFree: true,
  gameUnlockCost: 0,
  difficulties: {
    easy: { tier: 'easy', unlockCost: 0, rewardCoins: 15, generateDailyPuzzle: d => makePuzzle('easy', d, `${d}:memory-pairs:easy`) },
    medium: { tier: 'medium', unlockCost: 150, rewardCoins: 35, generateDailyPuzzle: d => makePuzzle('medium', d, `${d}:memory-pairs:medium`) },
    hard: { tier: 'hard', unlockCost: 300, rewardCoins: 75, generateDailyPuzzle: d => makePuzzle('hard', d, `${d}:memory-pairs:hard`) }
  },
  unlimitedPlayground: {
    tier: 'playground', unlockCost: 250,
    generatePlaygroundPuzzle: (tier = 'medium') => { const k = TIERS[tier] ? tier : 'medium', p = makePuzzle(k, undefined, `memory-pairs-${Date.now()}-${Math.random()}`); p.isPlayground = true; return p; }
  },
  mount: (el, pz, { onWin, showStatus }) => {
    if (!document.getElementById('mp-style')) { const s = document.createElement('style'); s.id = 'mp-style'; s.textContent = CARD_CSS + GUIDE_CSS + WRAP_CSS; document.head.appendChild(s); }
    el.innerHTML = '<div class="mp-hud"><span class="mp-m"></span><span class="mp-t"></span><span class="mp-c"></span><button class="mp-q" aria-label="How to play">?</button><button class="mp-s" aria-label="Sound">🔊</button></div><div class="mp-board"></div>';
    const q = s => el.querySelector(s), audio = createAudio(); let tick;
    const hud = () => { q('.mp-m').textContent = 'Moves ' + eng.st.moves; q('.mp-t').textContent = '⏱ ' + eng.time() + 's'; q('.mp-c').textContent = eng.st.combo > 1 ? 'Combo ×' + eng.st.combo : ''; };
    const eng = createEngine({ el: q('.mp-board'), cols: pz.cols, rows: pz.rows, theme: pz.theme, rnd: mkRand(pz.seed), audio, on: e => {
      if (e.type === 'move' || e.type === 'flip' || e.type === 'miss') hud();
      if (e.type === 'match') { hud(); if (e.combo > 1) showStatus('🔥 Combo ×' + e.combo, 'var(--accent)'); }
      if (e.type === 'win') { clearInterval(tick); hud(); showStatus('✨ All pairs found in ' + eng.st.moves + ' moves!', 'var(--accent)'); onWin({ moves: eng.st.moves, timeMs: eng.time() * 1000, maxCombo: eng.st.maxCombo }); }
    } });
    const ov = document.createElement('div'); ov.className = 'mpg-ov'; ov.style.display = 'none'; el.appendChild(ov);
    const closeG = () => { ov.style.display = 'none'; ov.innerHTML = ''; };
    const openG = () => { ov.innerHTML = '<div class="mpg-p">' + guidePanel('daily') + '</div>'; ov.style.display = 'flex'; ov.querySelector('.mpg-x').onclick = closeG; };
    q('.mp-q').onclick = openG;
    try { if (!localStorage.mpSeen) { localStorage.mpSeen = 1; openG(); } } catch (e) { /* storage unavailable */ }
    q('.mp-s').onclick = () => { q('.mp-s').textContent = audio.toggle() ? '🔇' : '🔊'; };
    tick = setInterval(hud, 1000); hud();
    // Single unified hint: Gamify's header button calls this after charging coins.
    const provideHint = (cost = 10) => {
      const h = eng.hint(); if (!h) { showStatus('No hint available', '#F87171'); return; }
      eng.peek(h, 1300); showStatus(`💡 Hint: the glowing cards match! (-${cost} 🪙)`, 'var(--accent)');
    };
    return { provideHint, cleanup: () => { clearInterval(tick); eng.destroy(); } };
  }
};
