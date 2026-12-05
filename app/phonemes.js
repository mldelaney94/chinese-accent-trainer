// Articulation page: an animated vocal-tract diagram per phoneme with notes, example words
// (macOS voice rendered by the server, plus anchor clips found in the ingested corpus), and the same
// record / ▶ mine / ▶ reference / ▶ both practice loop as the broadcast page.

import { PHONEMES, GROUPS, COMPARE } from './phoneme-data.js';
import { Tract, poseOf, lerpPose } from './vocal-tract.js';
import { ensureMic, startTake, leadingSilence, playUrl, later, stopTakes, floatingPanel } from './practice.js';

const $ = (s) => document.querySelector(s);
const tract = new Tract($('#tract'));
const refAudio = $('#ref-audio');
const byId = Object.fromEntries(PHONEMES.map((p) => [p.id, p]));

const anim = { ph: null, fi: 0, t: 0, playing: true, from: null, pose: null, gap: 0, ghost: null };
const prac = { ref: null, recorder: null, myUrl: null, myOnset: 0, clipEnd: null };

// ---------- sidebar ----------
function renderList() {
  const ul = $('#phoneme-list');
  for (const g of GROUPS) {
    const h = document.createElement('li');
    h.className = 'date-group';
    h.textContent = g.title;
    ul.appendChild(h);
    for (const p of PHONEMES.filter((p) => p.group === g.id)) {
      const li = document.createElement('li');
      li.dataset.id = p.id;
      li.innerHTML = `<div class="ph-row"><span class="ph-py">${esc(p.py)}</span><span class="ph-ipa">[${esc(p.ipa)}]</span></div>
                      <div class="ph-gloss">${esc(p.desc)}</div>`;
      li.onclick = () => { location.hash = encodeURIComponent(p.id); };
      ul.appendChild(li);
    }
  }
}

// ---------- open a phoneme ----------
function openPhoneme(id) {
  const p = byId[id] || PHONEMES[0];
  anim.ph = p;
  anim.playing = true;
  anim.gap = 0;
  gotoFrame(0);
  document.querySelectorAll('#phoneme-list li[data-id]').forEach((li) => li.classList.toggle('active', li.dataset.id === p.id));
  const group = GROUPS.find((g) => g.id === p.group);
  $('#ph-group').textContent = group ? group.title : '';
  $('#ph-letter').textContent = p.py;
  $('#ph-ipa').textContent = `[${p.ipa}]`;
  $('#ph-desc').textContent = p.desc;
  $('#ph-how').innerHTML = p.how.map((s) => `<li>${esc(s)}</li>`).join('');
  $('#ph-mistakes').innerHTML = p.mistakes.map((s) => `<li>${esc(s)}</li>`).join('');

  const quick = $('#ph-compare-quick');
  quick.innerHTML = p.compare.length ? '<span class="muted">compare with</span>' : '';
  for (const c of p.compare) {
    const b = document.createElement('button');
    b.className = 'link';
    b.textContent = compareLabel(c);
    b.onclick = () => setCompare(c);
    quick.appendChild(b);
  }
  setCompare('');

  $('#frames').innerHTML = '';
  p.frames.forEach((fr, i) => {
    const li = document.createElement('li');
    li.textContent = fr.label;
    li.onclick = () => { setPlaying(false); gotoFrame(i); };
    $('#frames').appendChild(li);
  });
  markFrame();

  stopAll();
  const tts = $('#ex-tts');
  tts.innerHTML = '';
  p.words.forEach(([zh, py], i) => {
    const b = chip(tts, esc(zh), esc(py), ttsRef(zh, py));
    if (i === 0) selectRef(b._ref, b);
  });
  const con = $('#ex-contrast');
  con.innerHTML = '';
  for (const [zh, py] of p.contrast) chip(con, esc(zh), esc(py), ttsRef(zh, py));
  loadCorpus(p);
}

async function loadCorpus(p) {
  const box = $('#ex-corpus');
  box.innerHTML = '<span class="muted">searching…</span>';
  let words;
  try {
    const r = await fetch(`/api/examples?q=${encodeURIComponent(p.q)}&limit=12`);
    if (!r.ok) throw new Error(r.status);
    words = await r.json();
  } catch {
    box.innerHTML = '<span class="muted">corpus lookup unavailable — restart <code>trainer serve</code></span>';
    return;
  }
  if (anim.ph !== p) return;
  box.innerHTML = words.length ? '' : '<span class="muted">none in the ingested segments yet</span>';
  for (const w of words) {
    const zh = w.chars.map((c) => (c.hit ? `<b>${esc(c.ch)}</b>` : esc(c.ch))).join('');
    const py = w.chars.map((c) => (c.hit ? `<b>${esc(c.py)}</b>` : esc(c.py))).join('');
    const b = chip(box, zh, py, { src: `/api/segments/${w.guid}/audio`, start: w.start, end: w.end, label: `${w.word} (anchor)` });
    b.title = `${w.headline}${w.count > 1 ? ` · ×${w.count} in corpus` : ''}`;
  }
}

const ttsRef = (zh, py) => ({ src: `/api/tts?text=${encodeURIComponent(zh)}`, label: `${zh} ${py}` });

function chip(container, zhHtml, pyHtml, ref) {
  const b = document.createElement('button');
  b.className = 'chip';
  b.innerHTML = `<span class="c-zh">${zhHtml}</span><span class="c-py">${pyHtml}</span>`;
  b._ref = ref;
  b.onclick = () => { selectRef(ref, b); stopAll(); playRef(); };
  container.appendChild(b);
  return b;
}

function selectRef(ref, el) {
  prac.ref = ref;
  document.querySelectorAll('.chip.sel').forEach((c) => c.classList.remove('sel'));
  el.classList.add('sel');
  $('#btn-play-ref').disabled = false;
  if (!prac.recorder || prac.recorder.state !== 'recording') {
    $('#practice-status').textContent = `reference: ${ref.label} · record yourself saying it`;
  }
}

// ---------- compare overlay ----------
function compareLabel(id) {
  if (COMPARE[id]) return COMPARE[id].label;
  const p = byId[id];
  return p ? `${p.py} [${p.ipa}]` : id;
}
function comparePose(id) {
  if (COMPARE[id]) return poseOf(COMPARE[id]);
  const p = byId[id];
  return p ? poseOf(p.frames[p.key]) : null;
}
function setCompare(id) {
  $('#compare').value = id;
  anim.ghost = id ? comparePose(id) : null;
  $('#compare-legend').textContent = id ? `dashed outline: ${compareLabel(id)}` : '';
}
(() => {
  const sel = $('#compare');
  const opt = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); };
  opt('', 'none');
  for (const id of Object.keys(COMPARE)) opt(id, compareLabel(id));
  for (const p of PHONEMES) opt(p.id, compareLabel(p.id));
  sel.onchange = () => setCompare(sel.value);
})();

// ---------- animation ----------
function gotoFrame(i) {
  anim.from = anim.pose;
  anim.fi = i;
  anim.t = 0;
  markFrame();
}
function markFrame() {
  const fr = anim.ph.frames[anim.fi];
  document.querySelectorAll('#frames li').forEach((li, i) => li.classList.toggle('active', i === anim.fi));
  $('#frame-note').textContent = fr.note || '';
}
function setPlaying(on) {
  anim.playing = on;
  anim.gap = 0;
  $('#anim-play').textContent = on ? '❚❚' : '▶';
  if (on && anim.fi === anim.ph.frames.length - 1 && anim.t >= anim.ph.frames[anim.fi].dur) gotoFrame(0);
}
function step(d) {
  setPlaying(false);
  const n = anim.ph.frames.length;
  gotoFrame((anim.fi + d + n) % n);
}

const ease = (x) => x * x * (3 - 2 * x);
let last = performance.now();
function tick(now) {
  const speed = parseFloat($('#anim-speed').value);
  const dt = Math.min(0.05, (now - last) / 1000) * speed;
  last = now;
  const ph = anim.ph;
  if (ph) {
    anim.t += dt * 1000;
    const fr = ph.frames[anim.fi];
    if (anim.gap > 0) {
      anim.gap -= dt * 1000;
      if (anim.gap <= 0) gotoFrame(0);
    } else if (anim.playing && anim.t >= fr.dur) {
      if (anim.fi < ph.frames.length - 1) gotoFrame(anim.fi + 1);
      else if ($('#anim-loop').checked) anim.gap = 800;
      else setPlaying(false);
    }
    const cur = ph.frames[anim.fi];
    const trans = cur.trans ?? Math.min(cur.dur * 0.45, 260);
    anim.pose = lerpPose(anim.from, poseOf(cur), ease(Math.min(1, anim.t / trans)));
    tract.draw(anim.pose, cur, now / 1000, dt, anim.ghost);
  }
  enforceClip();
  requestAnimationFrame(tick);
}

$('#anim-play').onclick = () => setPlaying(!anim.playing);
$('#anim-prev').onclick = () => step(-1);
$('#anim-next').onclick = () => step(1);
const labels = $('#anim-labels');
labels.checked = localStorage.getItem('tractLabels') !== '0';
labels.onchange = () => { tract.showLabels(labels.checked); localStorage.setItem('tractLabels', labels.checked ? '1' : '0'); };
tract.showLabels(labels.checked);

// ---------- reference audio: server-rendered macOS voice (/api/tts) or an anchor clip ----------
// Both are plain files through one <audio>; the browser's speechSynthesis truncates zh-CN voices.
$('#tts-voice').textContent = '· macOS voice, rendered by the server';

// start/end in seconds; end null plays to the end of the file
function playClip({ src, start = 0, end = null }) {
  const go = () => {
    refAudio.playbackRate = $('#slow').checked ? 0.7 : 1;
    prac.clipEnd = end == null ? null : end + 0.12;
    refAudio.currentTime = Math.max(0, start - 0.08);
    refAudio.play();
  };
  if (!refAudio.src.endsWith(src)) {
    refAudio.src = src;
    refAudio.addEventListener('loadedmetadata', go, { once: true });
  } else go();
}
// rAF is throttled in background tabs, so timeupdate also enforces the clip end
function enforceClip() {
  if (prac.clipEnd != null && !refAudio.paused && refAudio.currentTime >= prac.clipEnd) {
    refAudio.pause();
    prac.clipEnd = null;
  }
}
refAudio.addEventListener('timeupdate', enforceClip);
refAudio.addEventListener('error', () => {
  $('#practice-status').textContent = 'reference audio failed to load — restart trainer serve if it predates this page';
});

function playRef() {
  if (prac.ref) playClip(prac.ref);
}

function stopAll() {
  stopTakes();
  refAudio.pause();
  prac.clipEnd = null;
}

// ---------- practice: record, then listen ----------
$('#btn-record').onclick = async () => {
  const btn = $('#btn-record');
  if (prac.recorder && prac.recorder.state === 'recording') {
    prac.recorder.stop();
    return;
  }
  stopAll();
  await ensureMic();
  prac.recorder = startTake(onRecorded);
  btn.textContent = '■ stop';
  btn.classList.add('recording');
  $('#practice-status').textContent = 'recording…';
};

async function onRecorded(blob) {
  const btn = $('#btn-record');
  btn.textContent = '● record';
  btn.classList.remove('recording');
  if (prac.myUrl) URL.revokeObjectURL(prac.myUrl);
  prac.myUrl = URL.createObjectURL(blob);
  prac.myOnset = await leadingSilence(blob);
  $('#btn-play-mine').disabled = false;
  $('#btn-play-both').disabled = false;
  $('#practice-status').textContent = `take saved · ▶ mine, ▶ reference${prac.ref ? ` (${prac.ref.label})` : ''}, or ▶ both`;
}

$('#btn-play-ref').onclick = () => { stopAll(); playRef(); };
$('#btn-play-mine').onclick = () => { stopAll(); if (prac.myUrl) playUrl(prac.myUrl); };
$('#btn-stop-all').onclick = stopAll;
// My take sets the duration; the reference is delayed by my leading silence so onsets coincide.
$('#btn-play-both').onclick = () => {
  if (!prac.myUrl) return;
  stopAll();
  playUrl(prac.myUrl, { onEnded: stopAll });
  if (prac.myOnset > 0.05) later(playRef, prac.myOnset * 1000);
  else playRef();
};

document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') { e.preventDefault(); setPlaying(!anim.playing); }
  if (e.code === 'ArrowLeft') { e.preventDefault(); step(-1); }
  if (e.code === 'ArrowRight') { e.preventDefault(); step(1); }
  if (e.code === 'KeyR') $('#btn-record').click();
  if (e.code === 'Escape') stopAll();
});

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

floatingPanel();
renderList();
window.addEventListener('hashchange', () => openPhoneme(decodeURIComponent(location.hash.slice(1))));
openPhoneme(decodeURIComponent(location.hash.slice(1)));
requestAnimationFrame(tick);
