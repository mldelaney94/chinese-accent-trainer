// Drill page. 听辨: hear one word of a minimal pair/triad, pick which. 跟读: say a word, compare
// with the reference, grade yourself. Items are grouped into packs; a session draws from one
// pack. Items you miss come back more often; per-item history and each pack's last results
// live in localStorage. Audio is /api/tts, fetched once per word as a blob so its own
// leading silence can be measured for onset-aligned ▶ both.

import { LISTEN, SAY, TAGS, PACKS } from './drill-data.js';
import { ensureMic, startTake, leadingSilence, playUrl, later, stopTakes } from './practice.js';

const $ = (s) => document.querySelector(s);
const card = $('#dr-card');
const SESSION = 20;
const PASS_OF = 20, PASS = 18;  // a pack is passed at PASS right out of its last PASS_OF

const st = {
  mode: localStorage.getItem('drillMode') === 'say' ? 'say' : 'listen',
  pack: localStorage.getItem('drillPack'),
  stats: JSON.parse(localStorage.getItem('drillStats') || '{}'),       // item key -> {n, miss}
  log: JSON.parse(localStorage.getItem('drillLog') || '{}'),           // pack id -> {listen: [1|0], say: [1|0]}, newest last
  item: null, target: 0, answered: false, order: [],
  done: 0, right: 0, byTag: {}, recent: [], running: false,
  recorder: null, myUrl: null, myOnset: 0,
};

const keyOf = (it) => (it.w ? it.w : it.opts.map((o) => o[0]).join('/'));
const packById = Object.fromEntries(PACKS.map((p) => [p.id, p]));
const packOfTag = Object.fromEntries(PACKS.flatMap((p) => p.tags.map((t) => [t, p])));
const itemsOf = (p, mode) => (mode === 'listen' ? LISTEN : SAY).filter((it) => p.tags.includes(it.tag));
const pool = () => itemsOf(currentPack(), st.mode);

// ---------- packs: pass state and order ----------
// Self-grades can't be trusted while the ear is still learning, so only 听辨 counts toward a
// pass; packs with no 听辨 items (sandhi, neutral tone, 儿化) fall back to 跟读 grades.
const passMode = (p) => (itemsOf(p, 'listen').length ? 'listen' : 'say');
function passProgress(p) {
  const r = st.log[p.id]?.[passMode(p)] || [];
  return { n: r.length, ok: r.reduce((a, b) => a + b, 0) };
}
const isPassed = (p) => { const { n, ok } = passProgress(p); return n >= PASS_OF && ok >= PASS; };
const blockers = (p) => p.needs.map((id) => packById[id]).filter((q) => !isPassed(q));

function missRate(p) {
  let n = 0, miss = 0;
  for (const it of [...itemsOf(p, 'listen'), ...itemsOf(p, 'say')]) {
    const s = st.stats[keyOf(it)];
    if (s) { n += s.n; miss += s.miss; }
  }
  return (miss + 1) / (n + 2);
}

// Topological order; among packs whose prerequisites are already placed, passed packs first,
// then the highest freq × miss rate.
function plan() {
  const prio = (p) => (isPassed(p) ? Infinity : p.freq * missRate(p));
  const out = [], placed = new Set();
  while (out.length < PACKS.length) {
    const ready = PACKS.filter((p) => !placed.has(p.id) && p.needs.every((id) => placed.has(id)));
    const p = ready.reduce((a, b) => (prio(b) > prio(a) ? b : a));
    placed.add(p.id);
    out.push(p);
  }
  return out;
}
const nextPack = () => plan().find((p) => !isPassed(p) && !blockers(p).length);
const currentPack = () => packById[st.pack] || nextPack() || PACKS[0];

// ---------- audio ----------
const audioCache = new Map();  // text -> Promise<{url, onset}>
function loadAudio(text) {
  if (!audioCache.has(text)) {
    const p = (async () => {
      const r = await fetch(`/api/tts?text=${encodeURIComponent(text)}`);
      if (!r.ok) throw new Error(`tts ${r.status}`);
      const blob = await r.blob();
      return { url: URL.createObjectURL(blob), onset: await leadingSilence(blob) };
    })();
    p.catch(() => audioCache.delete(text));
    audioCache.set(text, p);
  }
  return audioCache.get(text);
}
async function playText(text) {
  try {
    const a = await loadAudio(text);
    stopTakes();
    playUrl(a.url);
  } catch {
    feedback('reference audio failed to load — restart <code>trainer serve</code> if it predates this page');
  }
}

// ---------- item selection: unseen first, then by miss rate ----------
function pick() {
  const all = pool();
  const fresh = all.filter((it) => !st.recent.includes(keyOf(it)));
  const cand = fresh.length ? fresh : all;
  const w = cand.map((it) => { const s = st.stats[keyOf(it)]; return s ? (s.miss + 1) / (s.n + 1) : 1.5; });
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < cand.length; i++) if ((r -= w[i]) <= 0) return cand[i];
  return cand[cand.length - 1];
}

function score(it, ok) {
  const s = (st.stats[keyOf(it)] ||= { n: 0, miss: 0 });
  s.n++;
  if (!ok) s.miss++;
  localStorage.setItem('drillStats', JSON.stringify(st.stats));
  st.done++;
  if (ok) st.right++;
  const t = (st.byTag[it.tag] ||= { n: 0, ok: 0 });
  t.n++;
  if (ok) t.ok++;
  const log = ((st.log[packOfTag[it.tag].id] ||= {})[TAGS[it.tag].mode] ||= []);
  log.push(ok ? 1 : 0);
  if (log.length > PASS_OF) log.shift();
  localStorage.setItem('drillLog', JSON.stringify(st.log));
  renderPacks();
  progress();
}

// ---------- rendering ----------
function pyHtml(py) {
  return py.split(' ').map((syl) => {
    const m = syl.match(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcs])/);
    if (!m) return esc(syl);
    const i = m[1];
    const cls = 'zh ch sh r'.split(' ').includes(i) ? 'ini-retro' : 'z c s'.split(' ').includes(i) ? 'ini-flat'
              : 'j q x'.split(' ').includes(i) ? 'ini-pal' : i === 'l' ? 'ini-l' : '';
    return cls ? `<span class="${cls}">${i}</span>${esc(syl.slice(i.length))}` : esc(syl);
  }).join('');
}
function seeLinks(tag) {
  const links = TAGS[tag].see.map((id) => `<a href="phonemes.html#${encodeURIComponent(id)}">${esc(id)}</a>`).join(' · ');
  return links ? `<span class="dr-see">see ${links}</span>` : '';
}
function feedback(html) { const f = $('#dr-feedback'); if (f) f.innerHTML = html; }
const modeName = (m) => (m === 'listen' ? '听辨' : '跟读');

function progress() {
  $('#dr-progress').textContent = st.running ? `${st.done} / ${SESSION} done · ${st.right} right` : '';
}

function renderPacks() {
  const box = $('#dr-packs');
  box.innerHTML = '';
  const cur = currentPack(), next = nextPack();
  for (const p of plan()) {
    const { n, ok } = passProgress(p);
    const passed = isPassed(p), blocked = blockers(p);
    const li = document.createElement('li');
    li.className = ['dr-pack', passed && 'passed', blocked.length && 'locked', p === next && 'next', p === cur && 'active'].filter(Boolean).join(' ');
    li.innerHTML = `<div class="dr-pack-row"><span>${esc(p.title)}</span>
        <span class="dr-acc">${passed ? '✓' : n ? `${ok} / ${n}` : '—'}</span></div>
      <div class="dr-pack-sub">${blocked.length ? `after ${blocked.map((q) => esc(q.title)).join(', ')}`
        : p === next ? 'next up' : passMode(p) === 'say' ? 'passed by 跟读' : ''}</div>`;
    li.onclick = () => selectPack(p);
    box.appendChild(li);
  }
}

function selectPack(p) {
  stopTakes();
  st.pack = p.id;
  localStorage.setItem('drillPack', p.id);
  if (!itemsOf(p, st.mode).length) setMode(st.mode === 'listen' ? 'say' : 'listen');
  renderPacks();
  startScreen();
}

function setMode(mode) {
  st.mode = mode;
  localStorage.setItem('drillMode', mode);
  document.querySelectorAll('input[name="dr-mode"]').forEach((r) => { r.checked = r.value === mode; });
}

function startScreen() {
  st.running = false;
  progress();
  const p = currentPack(), listen = st.mode === 'listen';
  const { n, ok } = passProgress(p), blocked = blockers(p);
  $('#dr-pack-title').textContent = `· ${p.title}`;
  const tags = [...new Set(pool().map((it) => it.tag))];
  card.innerHTML = `<div class="dr-intro">
    <p><b>${esc(p.title)}</b> · ${esc(p.blurb)}</p>
    ${blocked.length ? `<p class="dr-warn">Comes after ${blocked.map((q) => esc(q.title)).join(', ')}. You can drill it now, but the order is there for a reason.</p>` : ''}
    <p>${!tags.length ? `This pack has no ${modeName(st.mode)} items; switch to ${modeName(listen ? 'say' : 'listen')}.`
      : listen ? 'You hear one word; pick which it was. The options differ in one feature only.'
      : 'Read the word aloud and record it, then compare with ▶ reference or ▶ both, and grade yourself honestly.'}</p>
    <p class="muted">${SESSION} items. Items you miss come back more often.
      Passed at ${PASS} right of the last ${PASS_OF} ${modeName(passMode(p))}${isPassed(p) ? ' — passed' : n ? ` (now ${ok} / ${n})` : ''}.</p>
    ${tags.length ? `<button id="dr-start" class="dr-primary">start ${modeName(st.mode)} <kbd>enter</kbd></button>` : ''}</div>`;
  $('#dr-start')?.addEventListener('click', start);
}

function start() {
  if (!pool().length) return;
  Object.assign(st, { done: 0, right: 0, byTag: {}, running: true });
  next();
}

function next() {
  stopTakes();
  if (st.done >= SESSION) return summary();
  const it = pick();
  st.item = it;
  st.answered = false;
  st.recent = [keyOf(it), ...st.recent].slice(0, 5);
  if (st.myUrl) URL.revokeObjectURL(st.myUrl);
  st.myUrl = null;
  if (st.mode === 'listen') renderListen(it); else renderSay(it);
  progress();
}

// ---------- 听辨 ----------
function renderListen(it) {
  st.target = Math.floor(Math.random() * it.opts.length);
  st.order = shuffle(it.opts.map((_, i) => i));
  card.innerHTML = `<div class="dr-prompt">Which did you hear?</div>
    <div class="dr-options">${st.order.map((i, k) => `<button class="dr-opt" data-i="${i}"><kbd>${k + 1}</kbd>
      <span class="dr-zh">${esc(it.opts[i][0])}</span><span class="dr-pyl">${pyHtml(it.opts[i][1])}</span></button>`).join('')}</div>
    <div class="dr-actions"><button id="dr-replay">▶ again <kbd>space</kbd></button>
      <button id="dr-next" class="dr-primary hidden">next → <kbd>enter</kbd></button></div>
    <div id="dr-feedback" class="muted"></div>`;
  card.querySelectorAll('.dr-opt').forEach((b) => { b.onclick = () => answer(+b.dataset.i); });
  $('#dr-replay').onclick = () => playText(it.opts[st.target][0]);
  $('#dr-next').onclick = next;
  it.opts.forEach((o) => loadAudio(o[0]).catch(() => {}));
  playText(it.opts[st.target][0]);
}

function answer(i) {
  const it = st.item;
  if (st.answered) { playText(it.opts[i][0]); return; }  // afterwards, options replay themselves
  st.answered = true;
  const ok = i === st.target;
  score(it, ok);
  card.querySelectorAll('.dr-opt').forEach((b) => {
    const j = +b.dataset.i;
    b.classList.toggle('right', j === st.target);
    b.classList.toggle('wrong', j === i && !ok);
    b.title = 'click to hear it';
  });
  const heard = it.opts[st.target];
  feedback(`${ok ? '<b class="ok">right</b>' : `<b class="bad">no</b> — it was ${esc(heard[0])} ${pyHtml(heard[1])}`}
    · click any option to hear it<br>${esc(TAGS[it.tag].tip)} ${seeLinks(it.tag)}`);
  $('#dr-next').classList.remove('hidden');
}

// ---------- 跟读 ----------
function renderSay(it) {
  card.innerHTML = `<div class="dr-word">${esc(it.w)}</div>
    <div class="dr-py ${$('#dr-hide-py').checked ? 'blur' : ''}">${pyHtml(it.py)}</div>
    <div class="dr-en muted">${esc(it.en)}</div>
    <div class="dr-actions">
      <button id="dr-rec">● record <kbd>r</kbd></button>
      <button id="dr-ref">▶ reference <kbd>space</kbd></button>
      <button id="dr-mine" disabled>▶ mine <kbd>m</kbd></button>
      <button id="dr-both" disabled>▶ both <kbd>b</kbd></button>
    </div>
    <div class="dr-grade">
      <button id="dr-ok">✓ clean <kbd>1</kbd></button>
      <button id="dr-miss">✗ slipped <kbd>2</kbd></button>
    </div>
    <div id="dr-feedback" class="muted">Say it first, then compare. ${esc(TAGS[it.tag].tip)} ${seeLinks(it.tag)}</div>`;
  $('#dr-rec').onclick = toggleRecord;
  $('#dr-ref').onclick = () => playText(it.w);
  $('#dr-mine').onclick = () => { if (st.myUrl) { stopTakes(); playUrl(st.myUrl); } };
  $('#dr-both').onclick = playBoth;
  $('#dr-ok').onclick = () => grade(true);
  $('#dr-miss').onclick = () => grade(false);
  loadAudio(it.w).catch(() => {});
}

function grade(ok) {
  if (st.mode !== 'say' || !st.running || st.recorder?.state === 'recording') return;
  score(st.item, ok);
  next();
}

async function toggleRecord() {
  if (st.recorder?.state === 'recording') { st.recorder.stop(); return; }
  stopTakes();
  await ensureMic();
  const item = st.item;
  st.recorder = startTake(async (blob) => {
    const btn = $('#dr-rec');
    if (btn) { btn.innerHTML = '● record <kbd>r</kbd>'; btn.classList.remove('recording'); }
    if (st.item !== item) return;
    if (st.myUrl) URL.revokeObjectURL(st.myUrl);
    st.myUrl = URL.createObjectURL(blob);
    st.myOnset = await leadingSilence(blob);
    $('#dr-mine').disabled = $('#dr-both').disabled = false;
    playBoth();
  });
  const btn = $('#dr-rec');
  btn.innerHTML = '■ stop <kbd>r</kbd>';
  btn.classList.add('recording');
}

// both files have their own leading silence; delay whichever starts speaking sooner
async function playBoth() {
  if (!st.myUrl) return;
  let ref;
  try { ref = await loadAudio(st.item.w); } catch { return; }
  stopTakes();
  const d = st.myOnset - ref.onset;
  if (d >= 0) {
    playUrl(st.myUrl, { onEnded: stopTakes });
    later(() => playUrl(ref.url), d * 1000);
  } else {
    playUrl(ref.url);
    later(() => playUrl(st.myUrl, { onEnded: stopTakes }), -d * 1000);
  }
}

// ---------- end of session ----------
function summary() {
  st.running = false;
  progress();
  const rows = Object.entries(st.byTag).sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n)
    .map(([tag, t]) => `<tr><td>${esc(TAGS[tag].label)}</td><td>${t.ok} / ${t.n}</td>
      <td>${t.ok < t.n ? seeLinks(tag) : ''}</td></tr>`).join('');
  const p = currentPack(), { n, ok } = passProgress(p);
  const pass = passMode(p) !== st.mode ? `${modeName(passMode(p))} decides whether ${esc(p.title)} is passed.`
    : isPassed(p) ? `<b class="ok">${esc(p.title)} passed.</b>` + (nextPack() ? ` Next up: ${esc(nextPack().title)}.` : ' Every pack is passed.')
    : `${esc(p.title)}: ${ok} right of the last ${n}; passed at ${PASS} of ${PASS_OF}.`;
  card.innerHTML = `<div class="dr-intro">
    <p><b>${st.right} / ${SESSION}</b> ${st.mode === 'listen' ? 'heard correctly' : 'graded clean'}.</p>
    <p>${pass}</p>
    <table class="dr-summary">${rows}</table>
    <button id="dr-start" class="dr-primary">again <kbd>enter</kbd></button></div>`;
  $('#dr-start').onclick = start;
}

// ---------- controls ----------
document.querySelectorAll('input[name="dr-mode"]').forEach((r) => {
  r.checked = r.value === st.mode;
  r.onchange = () => {
    stopTakes();
    setMode(r.value);
    startScreen();
  };
});
const hidePy = $('#dr-hide-py');
hidePy.checked = localStorage.getItem('drillHidePy') === '1';
hidePy.onchange = () => {
  localStorage.setItem('drillHidePy', hidePy.checked ? '1' : '0');
  $('.dr-py')?.classList.toggle('blur', hidePy.checked);
};
$('#dr-reset').onclick = () => {
  if (!confirm('Forget all drill history, including which packs are passed?')) return;
  st.stats = {};
  st.log = {};
  localStorage.removeItem('drillStats');
  localStorage.removeItem('drillLog');
  renderPacks();
  if (!st.running) startScreen();
};

document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.metaKey || e.ctrlKey) return;
  const k = e.code;
  const handled = () => e.preventDefault();
  if (!st.running) {
    if (k === 'Enter' && $('#dr-start')) { handled(); $('#dr-start').click(); }
    return;
  }
  if (k === 'KeyP') { handled(); hidePy.click(); }
  if (st.mode === 'listen') {
    const n = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 }[k];
    if (n != null && n < st.order.length) { handled(); answer(st.order[n]); }
    if (k === 'Space') { handled(); $('#dr-replay').click(); }
    if (k === 'Enter' && st.answered) { handled(); next(); }
  } else {
    if (k === 'KeyR') { handled(); toggleRecord(); }
    if (k === 'Space') { handled(); $('#dr-ref').click(); }
    if (k === 'KeyM') { handled(); $('#dr-mine').click(); }
    if (k === 'KeyB') { handled(); playBoth(); }
    if (k === 'Digit1') { handled(); grade(true); }
    if (k === 'Digit2') { handled(); grade(false); }
  }
  if (k === 'Escape') stopTakes();
});

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

if (!packById[st.pack]) st.pack = currentPack().id;
if (!itemsOf(currentPack(), st.mode).length) setMode(st.mode === 'listen' ? 'say' : 'listen');
renderPacks();
startScreen();
