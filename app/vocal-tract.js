// Midsagittal vocal tract, face to the left, drawn in 360×360 coordinates (the viewBox crops
// the empty margins). A pose is the tongue's
// upper surface (underside-front, tip, blade…, root) plus lip rounding/closure, jaw drop and
// velum lowering; poses interpolate pointwise, so every shape must have the same point count.
// Airflow, frication, aspiration and voicing are drawn per frame on top.

// [underside, tip, blade, blade-back, front, middle, dorsum, back, root]
export const SHAPES = {
  rest:        [[112, 206], [110, 190], [122, 178], [140, 167], [165, 155], [195, 148], [228, 150], [258, 174], [272, 224]],
  retroClosed: [[118, 192], [133, 136], [146, 148], [162, 152], [184, 151], [208, 146], [234, 148], [260, 172], [272, 224]],
  retroFric:   [[118, 194], [133, 143], [146, 152], [162, 155], [184, 153], [208, 148], [234, 150], [260, 173], [272, 224]],
  retroApprox: [[118, 196], [134, 148], [147, 156], [163, 158], [185, 155], [208, 150], [234, 151], [260, 174], [272, 224]],
  dentClosed:  [[110, 205], [107, 168], [115, 146], [132, 149], [160, 150], [192, 148], [226, 150], [258, 174], [272, 224]],
  dentFric:    [[110, 205], [107, 172], [116, 153], [133, 153], [161, 152], [192, 150], [226, 152], [258, 175], [272, 224]],
  dentApprox:  [[110, 205], [108, 175], [118, 158], [135, 157], [162, 155], [193, 152], [226, 153], [258, 175], [272, 224]],
  palClosed:   [[112, 206], [110, 190], [118, 170], [132, 136], [160, 124], [192, 122], [226, 140], [258, 178], [272, 224]],
  palFric:     [[112, 206], [110, 190], [119, 172], [133, 143], [161, 130], [192, 128], [226, 144], [258, 179], [272, 224]],
  i:           [[112, 206], [110, 190], [120, 175], [134, 149], [162, 135], [193, 131], [226, 147], [258, 180], [272, 224]],
  alvClosed:   [[114, 200], [118, 143], [130, 149], [148, 152], [172, 152], [200, 149], [230, 151], [260, 174], [272, 224]],
  velClosed:   [[112, 206], [110, 190], [124, 183], [142, 175], [168, 164], [200, 146], [236, 122], [262, 150], [272, 224]],
  velFric:     [[112, 206], [110, 190], [124, 184], [142, 176], [168, 166], [201, 150], [237, 130], [262, 154], [272, 224]],
  ngClosed:    [[112, 206], [110, 190], [124, 184], [142, 177], [170, 165], [210, 146], [246, 128], [266, 160], [272, 224]],
  u:           [[112, 206], [110, 190], [124, 185], [142, 178], [172, 166], [208, 148], [238, 136], [262, 158], [272, 224]],
  e:           [[112, 208], [110, 193], [124, 186], [142, 180], [170, 170], [204, 155], [236, 146], [262, 166], [272, 226]],
  aFront:      [[112, 218], [110, 203], [124, 195], [142, 189], [168, 184], [200, 181], [232, 182], [260, 196], [272, 230]],
  aBack:       [[112, 218], [110, 204], [124, 198], [142, 193], [170, 189], [204, 184], [238, 176], [262, 190], [270, 228]],
  enSh:        [[114, 200], [122, 149], [132, 143], [148, 137], [172, 141], [200, 148], [230, 156], [258, 180], [272, 224]],
  enShClosed:  [[114, 200], [121, 142], [132, 137], [148, 130], [172, 138], [200, 148], [230, 156], [258, 180], [272, 224]],
  enR:         [[114, 202], [117, 182], [129, 168], [146, 152], [172, 135], [200, 133], [228, 148], [252, 178], [262, 224]],
};

const ROOT = [276, 262];
const HARD = [[106, 153], [112, 146], [120, 141], [132, 135], [146, 128], [165, 121], [190, 117], [215, 117], [238, 121]];
const VEL_UP = [[258, 127], [276, 131], [291, 137], [298, 148]];
const VEL_DOWN = [[256, 134], [270, 150], [279, 167], [283, 184]];
const PALATE_BONE = [...HARD, [238, 108], [200, 104], [150, 108], [114, 122], [103, 136]];
const NASAL_ROOF = [[104, 70], [150, 84], [220, 92], [280, 96], [296, 104]];
const PHARYNX = [[296, 100], [301, 140], [303, 240], [301, 335]];
const FACE_UPPER = [[128, 0], [120, 28], [113, 50], [104, 68], [86, 92], [66, 110], [66, 119], [82, 128]];
const EPIGLOTTIS = [ROOT, [284, 250], [289, 244]];
const UPPER_TOOTH = [[101, 140], [96, 155], [95, 170], [98, 178], [103, 176], [105, 165], [106, 153]];
const LOWER_TOOTH = [[100, 181], [97, 191], [98, 205], [102, 216], [110, 213], [109, 196], [106, 183]];
// airflow centrelines, glottis first; the oral one hugs the roof so tongue contact hides it
const ORAL_AIR = [[292, 345], [292, 290], [291, 230], [290, 185], [287, 154], [274, 140], [258, 134], [238, 124.5],
  [215, 120.5], [190, 120.5], [165, 124.5], [146, 131.5], [132, 138.5], [120, 144.5], [112, 149.5], [107, 157],
  [107, 168], [102, 179], [88, 178], [72, 177.5], [30, 178]];
const NASAL_AIR = [[292, 345], [292, 290], [291, 230], [292, 190], [294, 150], [292, 118], [270, 102], [220, 99],
  [160, 98], [110, 104], [80, 112], [66, 117], [30, 120]];
const LABELS = [
  ['alveolar ridge', 108, 100, [118, 103, 120, 139]],
  ['hard palate', 176, 115],
  ['soft palate', 244, 114],
  ['tongue', 186, 214],
  ['lips', 60, 212, null, 'end'],
];

const floor = (j) => [[255, 252 + j * 0.5], [205, 250 + j], [155, 242 + j], [122, 228 + j]];
const lerp = (a, b, t) => a + (b - a) * t;
const lerpPts = (A, B, t) => A.map((p, i) => [lerp(p[0], B[i][0], t), lerp(p[1], B[i][1], t)]);

export function poseOf(frame) {
  return {
    tongue: SHAPES[frame.shape].map((p) => [...p]),
    round: frame.round ?? 0, close: frame.close ?? 0, jaw: frame.jaw ?? 2, velum: frame.velum ?? 0,
  };
}

export function lerpPose(a, b, t) {
  if (!a) return b;
  return {
    tongue: lerpPts(a.tongue, b.tongue, t),
    round: lerp(a.round, b.round, t), close: lerp(a.close, b.close, t),
    jaw: lerp(a.jaw, b.jaw, t), velum: lerp(a.velum, b.velum, t),
  };
}

// Catmull-Rom through the points, as cubic Bézier segments [p1, c1, c2, p2]
function segments(pts, closed) {
  const n = pts.length, out = [];
  const get = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    out.push([p1, [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6],
                  [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6], p2]);
  }
  return out;
}
const f1 = (v) => Math.round(v * 10) / 10;
// `upto` draws only the first n segments of the (possibly closed) curve, with the tangents the
// whole curve would have
function smooth(pts, closed = false, upto = Infinity) {
  let d = `M${f1(pts[0][0])},${f1(pts[0][1])}`;
  for (const [, c1, c2, p2] of segments(pts, closed).slice(0, upto)) {
    d += `C${f1(c1[0])},${f1(c1[1])} ${f1(c2[0])},${f1(c2[1])} ${f1(p2[0])},${f1(p2[1])}`;
  }
  return closed && upto === Infinity ? d + 'Z' : d;
}

// the curve resampled at equal arc-length steps, for moving air particles along it
function sample(pts, step = 2) {
  const dense = [];
  for (const [p1, c1, c2, p2] of segments(pts, false)) {
    for (let k = 0; k < 24; k++) {
      const t = k / 24, s = 1 - t;
      dense.push([s * s * s * p1[0] + 3 * s * s * t * c1[0] + 3 * s * t * t * c2[0] + t * t * t * p2[0],
                  s * s * s * p1[1] + 3 * s * s * t * c1[1] + 3 * s * t * t * c2[1] + t * t * t * p2[1]]);
    }
  }
  dense.push(pts[pts.length - 1]);
  const out = [dense[0]];
  let acc = 0;
  for (let i = 1; i < dense.length; i++) {
    let [ax, ay] = dense[i - 1];
    const [bx, by] = dense[i];
    let seg = Math.hypot(bx - ax, by - ay);
    while (acc + seg >= step) {
      const t = (step - acc) / seg;
      ax += (bx - ax) * t; ay += (by - ay) * t;
      out.push([ax, ay]);
      seg = Math.hypot(bx - ax, by - ay);
      acc = 0;
    }
    acc += seg;
  }
  return out;
}

const nearest = (path, [x, y]) => {
  let best = 0, bd = Infinity;
  path.forEach(([px, py], i) => { const d = (px - x) ** 2 + (py - y) ** 2; if (d < bd) { bd = d; best = i; } });
  return best;
};

const NS = 'http://www.w3.org/2000/svg';
function el(parent, tag, attrs = {}) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent.appendChild(e);
  return e;
}

const SPEED = { flow: 55, nasal: 65, hold: 45, asp: 290, burst: 240 };

export class Tract {
  constructor(svg) {
    svg.setAttribute('viewBox', '26 48 326 312');
    svg.innerHTML = `<defs><linearGradient id="vt-tongue-fill" gradientUnits="userSpaceOnUse" x1="0" y1="140" x2="0" y2="268">
      <stop offset="0" stop-color="#d9666f" stop-opacity="0.92"/><stop offset="0.6" stop-color="#d9666f" stop-opacity="0.7"/>
      <stop offset="1" stop-color="#d9666f" stop-opacity="0"/></linearGradient></defs>`;
    el(svg, 'path', { d: smooth(NASAL_ROOF), class: 'vt-line' });
    el(svg, 'path', { d: smooth(PALATE_BONE, true), class: 'vt-bone' });
    el(svg, 'path', { d: smooth(PHARYNX), class: 'vt-line' });
    el(svg, 'path', { d: smooth(EPIGLOTTIS), class: 'vt-line' });
    el(svg, 'path', { d: smooth(FACE_UPPER), class: 'vt-face' });
    el(svg, 'path', { d: 'M284,341 L284,360 M300,341 L300,360', class: 'vt-line' });
    const air = el(svg, 'g', { class: 'vt-air' });
    this.dots = Array.from({ length: 44 }, () => el(air, 'circle', { r: 1.7 }));
    this.tongue = el(svg, 'path', { class: 'vt-tongue' });
    this.tongueEdge = el(svg, 'path', { class: 'vt-tongue-edge' });
    this.velum = el(svg, 'path', { class: 'vt-velum' });
    el(svg, 'path', { d: smooth(HARD), class: 'vt-palate' });
    el(svg, 'path', { d: smooth(UPPER_TOOTH, true), class: 'vt-tooth' });
    this.lowerTooth = el(svg, 'path', { class: 'vt-tooth' });
    this.chin = el(svg, 'path', { class: 'vt-face' });
    this.upperLip = el(svg, 'path', { class: 'vt-lip' });
    this.lowerLip = el(svg, 'path', { class: 'vt-lip' });
    this.ghost = el(svg, 'path', { class: 'vt-ghost' });
    this.fx = el(svg, 'g', { class: 'vt-fx' });
    this.folds = el(svg, 'path', { class: 'vt-folds' });
    this.voice = el(svg, 'text', { x: 306, y: 352, class: 'vt-voice' });
    this.labels = el(svg, 'g', { class: 'vt-labels' });
    for (const [text, x, y, leader, anchor] of LABELS) {
      el(this.labels, 'text', { x, y, 'text-anchor': anchor || 'start' }).textContent = text;
      if (leader) el(this.labels, 'path', { d: `M${leader[0]},${leader[1]} L${leader[2]},${leader[3]}` });
    }
    this.oral = sample(ORAL_AIR);
    this.nasal = sample(NASAL_AIR);
    this.exit = nearest(this.oral, [58, 178]);
    this.parts = this.dots.map((_, k) => ({ u: Math.random() * this.oral.length, k }));
    this.mode = null;
  }

  showLabels(on) { this.labels.style.display = on ? '' : 'none'; }

  // frame supplies the discrete parts (air, voice, at); t is seconds, dt the scaled step
  draw(pose, frame, t, dt, ghost) {
    const j = pose.jaw;
    const outline = [...pose.tongue, ROOT, ...floor(j)];
    this.tongue.setAttribute('d', smooth(outline, true));
    this.tongueEdge.setAttribute('d', smooth(outline, true, pose.tongue.length));  // underside → root only
    this.velum.setAttribute('d', smooth([HARD[HARD.length - 1], ...lerpPts(VEL_UP, VEL_DOWN, pose.velum)]));
    this.lowerTooth.setAttribute('d', smooth(LOWER_TOOTH.map(([x, y]) => [x, y + j]), true));

    const r = pose.round, cl = pose.close;
    const dx = r > 0 ? -r * 8 : -r * 3;  // rounding protrudes the lips, spreading draws them back
    const ue = 174 + cl * 3 + Math.max(0, r) * 1.5;
    const le = lerp(180 + j - Math.max(0, r) * 2, 177.5, cl);
    this.upperLip.setAttribute('d', smooth([[82, 128], [72, 145], [66 + dx * 0.5, 160], [68 + dx, 170], [72 + dx, ue],
      [85 + dx * 0.5, ue - 0.5], [94, 168], [97, 152], [100, 140]], true));
    this.lowerLip.setAttribute('d', smooth([[74 + dx, le], [86 + dx * 0.5, le + 0.5], [95, 189 + j], [96, 202 + j],
      [89, 213 + j], [71 + dx * 0.5, le + 19], [67 + dx, le + 9]], true));
    this.chin.setAttribute('d', smooth([[89, 213 + j], [80, 233 + j], [86, 252 + j], [110, 263 + j],
      [160, 268 + j * 0.5], [205, 292], [214, 360]]));

    this.ghost.setAttribute('d', ghost ? smooth([...ghost.tongue, ROOT, ...floor(ghost.jaw)], true, ghost.tongue.length) : '');
    this.drawAir(frame, t, dt);

    const g = frame.voice ? 0.6 + 1.6 * Math.abs(Math.sin(t * 70)) : 5;
    this.folds.setAttribute('d', `M283,341 L${292 - g},336 M301,341 L${292 + g},336`);
    this.folds.classList.toggle('on', !!frame.voice);
    this.voice.textContent = frame.voice ? '∿ voice' : 'no voice';
    this.voice.classList.toggle('on', !!frame.voice);
  }

  drawAir(frame, t, dt) {
    const air = frame.air || 'none';
    const path = air === 'nasal' ? this.nasal : this.oral;
    const L = path.length;
    frame._c ??= frame.at ? nearest(this.oral, frame.at) : L;
    const c = frame._c;
    if (air !== this.mode) {
      for (const p of this.parts) {
        if (air === 'hold' && p.u > c - 2) p.u = Math.random() * c * 0.6;
        if (air === 'nasal' || this.mode === 'nasal') p.u = Math.random() * L;
      }
      this.mode = air;
    }
    const turbulent = air === 'fric' || air === 'asp' || air === 'burst';
    for (const p of this.parts) {
      const dot = this.dots[p.k];
      if (air === 'none') { dot.style.display = 'none'; continue; }
      const v = air === 'fric' ? (p.u < c ? 85 : 210) : SPEED[air];
      p.u += v * dt * (0.8 + (p.k % 5) * 0.1);
      if (air === 'hold') p.u = Math.min(p.u, c - 3 - (p.k % 16) * 2);  // queue up behind the seal
      if (p.u >= L - 1) p.u = Math.random() * 12;
      const [x, y] = path[Math.max(0, Math.floor(p.u))];
      const jit = turbulent && p.u > c ? 2.4 : air === 'hold' ? 0.6 : 0;
      dot.setAttribute('cx', x + (Math.random() - 0.5) * 2 * jit);
      dot.setAttribute('cy', y + (Math.random() - 0.5) * 2 * jit);
      dot.style.display = '';
    }

    let fx = '';
    if (frame.at && (air === 'hold' || air === 'nasal')) {
      fx += `<circle class="vt-ring" cx="${frame.at[0]}" cy="${frame.at[1]}" r="${f1(5 + 1.5 * Math.sin(t * 9))}"/>`;
    }
    if (turbulent && frame.at) {
      for (let m = 0; m < 3; m++) {
        const i = Math.min(L - 3, c + 3 + m * 5), [x0, y0] = this.oral[i], [x1, y1] = this.oral[i + 2];
        const nx = -(y1 - y0), ny = x1 - x0, k = (Math.random() - 0.5) * 3;
        fx += `<path class="vt-hiss" d="M${f1(x0 - nx * 2)},${f1(y0 - ny * 2)} L${f1(x0 + nx * k)},${f1(y0 + ny * k)} L${f1(x1 + nx * 2)},${f1(y1 + ny * 2)}"/>`;
      }
    }
    if (air === 'asp' || air === 'burst') {
      const [x, y] = this.oral[this.exit];
      const n = air === 'asp' ? 3 : 1;
      for (let m = 0; m < n; m++) {
        const ph = (t * 2.5 + m / n) % 1;
        fx += `<circle class="vt-puff" cx="${f1(x - ph * 14)}" cy="${y}" r="${f1(3 + ph * 12)}" opacity="${f1(1 - ph)}"/>`;
      }
    }
    this.fx.innerHTML = fx;
  }
}
