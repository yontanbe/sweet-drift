// Closed Catmull-Rom loop sampled at (roughly) even arc length.
const POINTS = [
  [0, 0, -260], [150, 0, -260], [270, 3, -200], [300, 9, -60], [220, 11, 40], [280, 6, 170],
  [200, 2, 280], [50, 0, 250], [-30, 4, 160], [-130, 8, 230], [-260, 4, 260], [-310, 1, 130],
  [-220, 1, 50], [-300, 3, -60], [-290, 6, -200], [-170, 1, -270],
];

// Fractions of a lap.
export const ZONES = { jump: 0.34, bridgeStart: 0.55, bridgeEnd: 0.63 };
export const ITEM_ROWS = [0.12, 0.3, 0.47, 0.7, 0.88];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return p1.map((_, i) => 0.5 * (2 * p1[i] + (p2[i] - p0[i]) * t
    + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2
    + (3 * p1[i] - p0[i] - 3 * p2[i] + p3[i]) * t3));
}

export function createTrack(count = 900) {
  const n = POINTS.length;
  const dense = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 80; j++) {
      dense.push(catmull(POINTS[(i + n - 1) % n], POINTS[i], POINTS[(i + 1) % n], POINTS[(i + 2) % n], j / 80));
    }
  }
  const lens = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    lens.push(lens[i - 1] + Math.hypot(b[0] - a[0], b[2] - a[2]));
  }
  const length = lens[dense.length];
  const samples = [];
  let k = 0;
  for (let i = 0; i < count; i++) {
    const s = (i / count) * length;
    while (lens[k + 1] < s) k++;
    const f = (s - lens[k]) / (lens[k + 1] - lens[k] || 1);
    const a = dense[k];
    const b = dense[(k + 1) % dense.length];
    samples.push({
      s,
      x: a[0] + (b[0] - a[0]) * f,
      y: a[1] + (b[1] - a[1]) * f,
      z: a[2] + (b[2] - a[2]) * f,
    });
  }
  for (let i = 0; i < count; i++) {
    const a = samples[(i + count - 1) % count];
    const b = samples[(i + 1) % count];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const p = samples[i];
    p.tx = (b.x - a.x) / d;
    p.tz = (b.z - a.z) / d;
    p.lx = p.tz; // left normal
    p.lz = -p.tx;
    p.heading = Math.atan2(p.tx, p.tz);
  }
  return { samples, length, spacing: length / count, halfWidth: 10 };
}

export function wrapIndex(track, i) {
  const n = track.samples.length;
  return ((i % n) + n) % n;
}

export function sampleAt(track, dist) {
  return track.samples[wrapIndex(track, Math.round(dist / track.spacing))];
}

// Nearest sample, searched only around `hint` so a car can't jump to another part of the loop.
export function project(track, x, z, hint) {
  let best = hint;
  let bestD = Infinity;
  for (let o = -30; o <= 30; o++) {
    const i = wrapIndex(track, hint + o);
    const p = track.samples[i];
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const p = track.samples[best];
  return { idx: best, lateral: (x - p.x) * p.lx + (z - p.z) * p.lz };
}
