// Practice plumbing shared by both pages: microphone takes, voice-onset detection, playback
// bookkeeping for "stop all", and the floating, draggable practice panel.

let micStream = null;
let decodeCtx = null;

export async function ensureMic() {
  if (micStream) return;
  micStream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
}

// Starts recording at once; ensureMic() must have resolved. onDone(blob) fires after stop().
export function startTake(onDone) {
  const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus'
             : MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '';
  const rec = new MediaRecorder(micStream, mime ? { mimeType: mime } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = () => onDone(new Blob(chunks, { type: rec.mimeType }));
  rec.start(100);
  return rec;
}

// Seconds of leading silence in a recorded take: first 10 ms frame whose RMS exceeds
// -35 dBFS. Used so "both" can line my first syllable up with the reference's.
export async function leadingSilence(blob) {
  try {
    decodeCtx ??= new AudioContext();
    const buf = await decodeCtx.decodeAudioData(await blob.arrayBuffer());
    const x = buf.getChannelData(0), hop = Math.round(buf.sampleRate * 0.01), thr = 10 ** (-35 / 20);
    for (let i = 0; i + hop <= x.length; i += hop) {
      let e = 0;
      for (let k = i; k < i + hop; k++) e += x[k] * x[k];
      if (Math.sqrt(e / hop) > thr) return i / buf.sampleRate;
    }
  } catch { /* undecodable container: assume no lead */ }
  return 0;
}

// Takes being played and timers about to start something, so stopTakes() can silence them.
const playing = { extras: new Set(), timers: new Set() };
export function playUrl(url, { onEnded } = {}) {
  const a = new Audio(url);
  playing.extras.add(a);
  a.onpause = () => playing.extras.delete(a);
  a.onended = () => { playing.extras.delete(a); onEnded?.(); };
  a.play();
}
export function later(fn, ms) {
  const id = setTimeout(() => { playing.timers.delete(id); fn(); }, ms);
  playing.timers.add(id);
}
export function stopTakes() {
  for (const id of playing.timers) clearTimeout(id);
  playing.timers.clear();
  for (const a of playing.extras) { a.pause(); a.currentTime = 0; }
  playing.extras.clear();
}

// #practice is fixed-position: dragged by #practice-handle, collapsed by #btn-collapse, with
// position and collapsed state remembered across pages.
export function floatingPanel() {
  const panel = document.querySelector('#practice'), handle = document.querySelector('#practice-handle');
  const clamp = (x, y) => {
    const w = panel.offsetWidth, h = panel.offsetHeight;
    return [Math.min(Math.max(0, x), window.innerWidth - w), Math.min(Math.max(0, y), window.innerHeight - h)];
  };
  const place = (x, y) => {
    [x, y] = clamp(x, y);
    panel.style.left = `${x}px`; panel.style.top = `${y}px`;
    panel.style.right = 'auto'; panel.style.bottom = 'auto';
    return [x, y];
  };
  try {
    const saved = JSON.parse(localStorage.getItem('practicePos') || 'null');
    if (saved) place(saved.x, saved.y);
  } catch { /* ignore */ }

  let drag = null;
  handle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, input, select, label')) return;
    const r = panel.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    panel.classList.add('dragging');
    try { handle.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    e.preventDefault();
  });
  handle.addEventListener('pointermove', (e) => {
    if (!drag) return;
    place(e.clientX - drag.dx, e.clientY - drag.dy);
  });
  const end = () => {
    if (!drag) return;
    drag = null;
    panel.classList.remove('dragging');
    const r = panel.getBoundingClientRect();
    localStorage.setItem('practicePos', JSON.stringify({ x: r.left, y: r.top }));
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
  const reclamp = () => { if (panel.style.left) { const r = panel.getBoundingClientRect(); place(r.left, r.top); } };
  window.addEventListener('resize', reclamp);

  const collapseBtn = document.querySelector('#btn-collapse');
  const setCollapsed = (on) => {
    panel.classList.toggle('collapsed', on);
    collapseBtn.textContent = on ? '▴' : '▾';
    collapseBtn.title = on ? 'expand' : 'collapse to buttons only';
    localStorage.setItem('practiceCollapsed', on ? '1' : '0');
    reclamp();
  };
  collapseBtn.onclick = () => setCollapsed(!panel.classList.contains('collapsed'));
  setCollapsed(localStorage.getItem('practiceCollapsed') === '1');
}
