// Triptych player with character/word highlighting synced to audio, and a paragraph
// practice panel: record a take, then play it, the reference, or both together.

import { ensureMic, startTake, leadingSilence, playUrl, later, stopTakes, floatingPanel } from './practice.js';

const $ = (s) => document.querySelector(s);
const audio = $('#audio');

const state = {
  seg: null,            // segment JSON
  aligned: [],          // chars with start times, sorted by start
  charEls: [],          // index -> <span class=ch>
  pyEls: [],            // index -> <span class=ps>
  wordOf: [],           // char index -> word {s,e}
  activeIdx: -1,
  selectedPara: -1,
  loopRange: null,      // [t0, t1] of the selected paragraph
  stopAt: null,         // pause here (set by ▶ reference); ignored while looping
  recorder: null,
  myAudioUrl: null,
  recRange: null,       // [start, t1] of the reference the last take was recorded against
  along: false,         // last take was recorded while the reference played
  myOnset: 0,           // seconds of leading silence in the last take
};

// ---------- segment list ----------
async function loadList() {
  const segs = await (await fetch('/api/segments')).json();
  const ul = $('#segment-list');
  ul.innerHTML = '';
  let lastDate = null;
  for (const s of segs) {
    if (s.date !== lastDate) {
      const g = document.createElement('li');
      g.className = 'date-group';
      g.textContent = s.date;
      ul.appendChild(g);
      lastDate = s.date;
    }
    const li = document.createElement('li');
    li.dataset.guid = s.guid;
    const dur = s.duration_s ? fmt(s.duration_s) : '';
    const usable = s.status === 'ready' || s.status === 'enriched';
    li.innerHTML = `<div class="date"><span>${dur}</span>${s.qc_flags.length ? '<span class="qc">⚠ ' + s.qc_flags.length + '</span>' : ''}<span>${s.status}</span></div>
                    <div class="headline">${esc(s.headline)}</div>
                    ${!usable && s.error ? `<div class="why">${esc(s.error)}</div>` : ''}`;
    if (!usable) { li.classList.add('unusable'); li.title = s.error || s.status; }
    else li.onclick = () => openSegment(s.guid);
    ul.appendChild(li);
  }
}

// ---------- open a segment ----------
async function openSegment(guid) {
  const r = await fetch(`/api/segments/${guid}`);
  if (!r.ok) return;
  state.seg = await r.json();
  document.querySelectorAll('#segment-list li').forEach((li) => li.classList.toggle('active', li.dataset.guid === guid));
  $('#empty').classList.add('hidden');
  $('#player').classList.remove('hidden');
  renderHeader();
  renderRows();
  audio.src = `/api/segments/${guid}/audio`;
  audio.playbackRate = parseFloat($('#rate').value);
  selectPara(-1);
}

function renderHeader() {
  const s = state.seg;
  $('#seg-date').textContent = s.broadcast_date;
  $('#seg-headline').textContent = s.headline;
  $('#seg-tags').innerHTML = (s.cctv_tags || '').split(/\s+/).filter(Boolean).map((t) => `<span>${esc(t)}</span>`).join('');
  $('#seg-qc').textContent = s.qc_flags.length ? '⚠ ' + s.qc_flags.join(' · ') : '';
}

function renderRows() {
  const s = state.seg;
  const rows = $('#rows');
  rows.innerHTML = '';
  state.charEls = [];
  state.pyEls = [];
  state.wordOf = new Array(s.chars.length).fill(null);
  for (const w of s.words) for (let i = w.s; i < w.e; i++) state.wordOf[i] = w;

  state.aligned = s.chars.filter((c) => c.start != null).sort((a, b) => a.start - b.start);

  const byPara = new Map();
  for (const c of s.chars) {
    if (!byPara.has(c.p)) byPara.set(c.p, []);
    byPara.get(c.p).push(c);
  }

  for (const [p, chars] of byPara) {
    const row = document.createElement('div');
    row.className = 'row';
    row.dataset.p = p;
    const zh = document.createElement('div'); zh.className = 'zh';
    const py = document.createElement('div'); py.className = 'py';
    const en = document.createElement('div'); en.className = 'en';

    for (const c of chars) {
      const el = document.createElement('span');
      el.className = 'ch' + (c.start == null ? ' inert' : '');
      el.textContent = c.ch;
      el.dataset.i = c.i;
      if (c.start != null) el.onclick = (e) => { e.stopPropagation(); seekInPara(c); };
      zh.appendChild(el);
      state.charEls[c.i] = el;

      const ps = document.createElement('span');
      ps.className = 'ps';
      ps.textContent = c.py || (c.start == null ? c.ch : '');
      if (!c.py && c.start == null) ps.style.color = 'var(--muted)';
      const w = state.wordOf[c.i];
      if (w && c.i === w.e - 1) ps.classList.add('sp');
      ps.dataset.i = c.i;
      if (c.start != null) ps.onclick = (e) => { e.stopPropagation(); seekInPara(c); };
      if (c.py) {
        ps.ondblclick = (e) => { e.stopPropagation(); editPinyin(c, ps); };
        markEdited(c, ps);
      }
      py.appendChild(ps);
      state.pyEls[c.i] = ps;
    }
    const english = s.english && s.english[p];
    en.textContent = english || '(no translation)';
    if (!english) en.classList.add('none');

    for (const cell of [zh, py, en]) {
      cell.onclick = () => selectPara(p);
      row.appendChild(cell);
    }
    rows.appendChild(row);
  }
}

// ---------- pinyin hand edits ----------
// Double-click a syllable. Type it with marks (cháng) or tone numbers (chang2, lv4 → lǜ);
// Enter saves, Esc cancels, an empty value reverts to pypinyin's reading.
const MARKS = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ' };
function numberedToMarked(s) {
  s = s.trim().toLowerCase().replace(/u:|v/g, 'ü');
  const m = s.match(/^([a-zü]+)([0-5])$/);
  if (!m) return s;
  const [, base, tone] = m;
  if (tone === '0' || tone === '5') return base;
  // standard placement: a or e if present, o in "ou", otherwise the last vowel
  let k = base.search(/[ae]/);
  if (k < 0) k = base.indexOf('ou');
  if (k < 0) for (let j = base.length - 1; j >= 0; j--) if (MARKS[base[j]]) { k = j; break; }
  if (k < 0) return base;
  return base.slice(0, k) + MARKS[base[k]][+tone - 1] + base.slice(k + 1);
}

function markEdited(c, ps) {
  const edited = c.py_auto != null && c.py !== c.py_auto;
  ps.classList.toggle('edited', edited);
  ps.title = edited ? `edited · pypinyin said ${c.py_auto} · double-click to change` : 'double-click to correct';
}

function editPinyin(c, ps) {
  if ($('#triptych').classList.contains('hide-py')) return;
  audio.pause();
  const input = document.createElement('input');
  input.className = 'py-edit';
  input.value = c.py;
  input.size = Math.max(4, c.py.length + 1);
  ps.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = async (save) => {
    if (done) return;
    done = true;
    input.replaceWith(ps);
    if (!save) return;
    const val = numberedToMarked(input.value);
    if (val === c.py) return;
    const r = await fetch(`/api/segments/${state.seg.guid}/chars/${c.i}/pinyin`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ py: val || null }),
    });
    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      ps.classList.add('rejected');
      ps.title = `rejected: ${err.detail || r.status}`;
      setTimeout(() => { ps.classList.remove('rejected'); markEdited(c, ps); }, 2500);
      return;
    }
    const merged = await r.json();
    c.py = merged.py;
    c.py_auto = merged.py_auto;
    ps.textContent = c.py;
    markEdited(c, ps);
  };
  input.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') finish(true);
    if (e.key === 'Escape') finish(false);
  };
  input.onclick = (e) => e.stopPropagation();
  input.onblur = () => finish(false);
}

// ---------- playback + highlighting ----------
function seek(t) {
  state.stopAt = null;  // a manual seek is ordinary playback, not a paragraph-only play
  audio.currentTime = t;
  if (audio.paused) audio.play();
}

// clicking a character both seeks to it and selects its paragraph for loop/practice
function seekInPara(c) {
  if (state.selectedPara !== c.p) selectPara(c.p);
  seek(c.start);
}

function paraRange(p) {
  const cs = state.aligned.filter((c) => c.p === p);
  if (!cs.length) return null;
  return [cs[0].start, cs[cs.length - 1].end];
}

function selectPara(p) {
  document.querySelectorAll('.row').forEach((r) => r.classList.toggle('selected', +r.dataset.p === p));
  state.selectedPara = p;
  state.loopRange = p >= 0 ? paraRange(p) : null;
  state.stopAt = null;
  const label = $('#selected-para');
  const rec = $('#btn-record'), ref = $('#btn-play-ref');
  if (!state.loopRange) {
    label.textContent = 'no paragraph selected';
    rec.disabled = ref.disabled = true;
    $('#practice-status').textContent = 'select a paragraph to practise';
    return;
  }
  const [t0, t1] = state.loopRange;
  label.textContent = `¶${p + 1}  ${fmt(t0)} – ${fmt(t1)}`;
  rec.disabled = ref.disabled = false;
  $('#practice-status').textContent = 'press record, speak the paragraph, press stop';
}

function findActive(t) {
  // binary search: last aligned char with start <= t
  const a = state.aligned;
  let lo = 0, hi = a.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid].start <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  if (ans < 0) return -1;
  // if we're past its end and before the next start, keep it (gap) unless the gap is long
  if (t > a[ans].end + 0.35) return -1;
  return a[ans].i;
}

function setActive(i) {
  if (i === state.activeIdx) return;
  document.querySelectorAll('.active, .word').forEach((el) => el.classList.remove('active', 'word'));
  state.activeIdx = i;
  if (i < 0) return;
  state.charEls[i]?.classList.add('active');
  state.pyEls[i]?.classList.add('active');
  if ($('#show-words').checked) {
    const w = state.wordOf[i];
    if (w) for (let k = w.s; k < w.e; k++) {
      if (k !== i) { state.charEls[k]?.classList.add('word'); state.pyEls[k]?.classList.add('word'); }
    }
  }
  const el = state.charEls[i];
  if (el) {
    const r = el.getBoundingClientRect();
    const p = $('#practice').getBoundingClientRect();
    const behindPanel = r.right > p.left && r.left < p.right && r.bottom > p.top && r.top < p.bottom;
    if (r.top < 120 || r.bottom > window.innerHeight - 40 || behindPanel) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

// What happens when the playhead reaches the end of the selected paragraph, in one place:
// loop back if "loop paragraph" is on, otherwise stop if a paragraph-only play (▶ reference)
// asked for it. Driven from both rAF and `timeupdate`, because rAF is throttled or suspended
// when the window is occluded or the tab is not frontmost, and the loop must survive that.
function enforceRange() {
  if (!state.seg || audio.paused) return;
  const t = audio.currentTime;
  const recording = state.recorder?.state === 'recording';
  if (state.loopRange && $('#loop').checked && !recording && t >= state.loopRange[1]) {
    audio.currentTime = state.loopRange[0];
    return;
  }
  if (state.stopAt != null && t >= state.stopAt) {
    audio.pause();
    state.stopAt = null;
  }
}
audio.addEventListener('timeupdate', enforceRange);

function tick() {
  if (state.seg) {
    enforceRange();
    const t = audio.currentTime;
    setActive(findActive(t));
    $('#time').textContent = `${fmt(t)} / ${fmt(audio.duration || 0)}`;
    $('#btn-play').textContent = audio.paused ? '▶' : '❚❚';
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

$('#btn-play').onclick = () => (audio.paused ? audio.play() : audio.pause());
$('#rate').onchange = () => (audio.playbackRate = parseFloat($('#rate').value));
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') { e.preventDefault(); $('#btn-play').click(); }
  if (e.code === 'ArrowLeft') audio.currentTime = Math.max(0, audio.currentTime - 3);
  if (e.code === 'ArrowRight') audio.currentTime += 3;
  if (e.code === 'KeyR' && !$('#btn-record').disabled) $('#btn-record').click();
  if (e.code === 'KeyP') $('#hide-py').click();
  if (e.code === 'Escape') stopAll();
});

// ---------- practice: record, then listen ----------
$('#btn-record').onclick = async () => {
  const btn = $('#btn-record');
  if (state.recorder && state.recorder.state === 'recording') {
    state.recorder.stop();
    return;
  }
  await ensureMic();
  // "along": start the reference from the highlighted character (or the paragraph start if
  // the playhead is outside it) and record over it
  const [t0, t1] = state.loopRange;
  let start = t0;
  state.along = $('#play-along').checked;
  if (state.along) {
    const t = audio.currentTime;
    start = t >= t0 && t < t1 - 0.5 ? t : t0;
    playReference(start);
  }
  state.recRange = [start, t1];
  state.recorder = startTake(onRecorded);
  btn.textContent = '■ stop';
  btn.classList.add('recording');
  $('#practice-status').textContent = state.along ? `recording along from ${fmt(start)}…` : 'recording…';
};

async function onRecorded(blob) {
  const btn = $('#btn-record');
  btn.textContent = '● record';
  btn.classList.remove('recording');
  if (state.along) audio.pause();
  if (state.myAudioUrl) URL.revokeObjectURL(state.myAudioUrl);
  state.myAudioUrl = URL.createObjectURL(blob);
  state.myOnset = state.along ? 0 : await leadingSilence(blob);
  $('#btn-play-mine').disabled = false;
  $('#btn-play-both').disabled = false;
  const [s] = state.recRange;
  $('#practice-status').textContent = `take saved from ${fmt(s)} · ▶ mine, ▶ reference, or ▶ both`;
}

// Everything that can make sound, so "stop all" can silence it: the main <audio>, any
// Audio() playing my take, and timers that are about to start one of them.
function playMine({ onEnded } = {}) {
  if (state.myAudioUrl) playUrl(state.myAudioUrl, { onEnded });
}
function stopAll() {
  audio.pause();
  state.stopAt = null;
  stopTakes();
}

function playReference(from) {
  const [t0, t1] = state.loopRange;
  state.stopAt = t1;  // enforceRange() pauses here unless loop is on
  audio.currentTime = typeof from === 'number' ? from : t0;
  audio.play();
}
$('#btn-play-ref').onclick = () => playReference();
$('#btn-play-mine').onclick = () => playMine();
$('#btn-stop-all').onclick = stopAll;

// Both at once. An "along" take was recorded in sync with the reference from recRange[0], so
// they simply start together. A solo take has my hesitation before the first syllable as
// leading silence; the reference is delayed by that much so the onsets coincide. My take sets
// the duration: when it ends, everything stops.
$('#btn-play-both').onclick = () => {
  if (!state.myAudioUrl) return;
  const from = state.recRange ? state.recRange[0] : undefined;
  playMine({ onEnded: stopAll });
  if (state.myOnset > 0.05) later(() => playReference(from), state.myOnset * 1000);
  else playReference(from);
};

// ---------- utils ----------
function fmt(s) {
  s = Math.max(0, s || 0);
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${m}:${r.toString().padStart(2, '0')}`;
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

floatingPanel();

// ---------- hide pinyin ----------
const hidePy = $('#hide-py');
function applyHidePy() {
  $('#triptych').classList.toggle('hide-py', hidePy.checked);
  localStorage.setItem('hidePy', hidePy.checked ? '1' : '0');
}
hidePy.checked = localStorage.getItem('hidePy') === '1';
hidePy.addEventListener('change', applyHidePy);
applyHidePy();

loadList();
