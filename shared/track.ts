// The course as data. No drawing code here: server, browser and bots all read this.
// Heading a: forward = (sin a, 0, cos a), right on screen = (-cos a, 0, sin a).
export type Kind = 'deck' | 'wall' | 'bar' | 'boost' | 'bounce';
export interface Box {
  x: number; y: number; z: number; hx: number; hy: number; hz: number;
  yaw: number; pitch: number; kind: Kind; leg: number;
  ax: number[]; ay: number[]; az: number[]; // axes
  top: number;
}
export interface Anchor { x: number; y: number; z: number; leg: number }
export interface Safe { d: number; x: number; y: number; z: number }
export interface Hint { d: number; lat: number; y: number; act?: 'wall' | 'grap' | 'slide' }
export interface Leg {
  i: number; name: string; x: number; y: number; z: number; y1: number; fx: number; fz: number; rx: number; rz: number;
  yaw: number; len: number; safe: Safe[]; lines: Hint[][]; low: number;
}
export interface Crate { x: number; y: number; z: number }

export const boxes: Box[] = [];
export const pads: Box[] = []; // boost and bounce areas; not solid
export const anchors: Anchor[] = [];
export const crates: Crate[] = [];
export const legs: Leg[] = [];

// Corner platforms: x, z, height.
export const corners = [
  [0, 0, 20], [0, 92, 22], [55, 138, 12], [137, 138, 12], [184, 82, 24], [168, 0, 24], [112, -52, 16], [34, -56, 16],
];
const names = ['Rooftops', 'The Chute', 'Wall Street', 'Upstairs', 'Skyhook', 'Split Decision', 'Launchpad', 'Last Swing'];
export const CORNER_HALF = 8;

function mk(x: number, y: number, z: number, hx: number, hy: number, hz: number, yaw: number, pitch: number, kind: Kind, leg: number): Box {
  const s = Math.sin(yaw), c = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  return { x, y, z, hx, hy, hz, yaw, pitch, kind, leg, ax: [c, 0, -s], ay: [-s * sp, cp, -c * sp], az: [s * cp, sp, c * cp], top: y + hy };
}

function buildLeg(i: number) {
  const A = corners[i], B = corners[(i + 1) % corners.length];
  const dx = B[0] - A[0], dz = B[1] - A[1], len = Math.hypot(dx, dz);
  const fx = dx / len, fz = dz / len, yaw = Math.atan2(fx, fz), rx = -fz, rz = fx;
  const leg: Leg = { i, name: names[i], x: A[0], y: A[2], z: A[1], y1: B[2], fx, fz, rx, rz, yaw, len, safe: [], lines: [], low: Math.min(A[2], B[2]) - 14 };
  legs.push(leg);
  const at = (d: number, lat: number) => [A[0] + fx * d + rx * lat, A[1] + fz * d + rz * lat];
  const deck = (d0: number, d1: number, lat: number, w: number, h0: number, h1 = h0) => {
    const run = d1 - d0, rise = h1 - h0, L = Math.hypot(run, rise), p = Math.atan2(rise, run), [x, z] = at((d0 + d1) / 2, lat), hy = 0.6;
    const b = mk(x, (h0 + h1) / 2, z, w / 2, hy, L / 2, yaw, p, 'deck', i);
    b.x -= b.ay[0] * hy; b.y -= b.ay[1] * hy; b.z -= b.ay[2] * hy; b.top = Math.max(h0, h1);
    boxes.push(b);
  };
  const wall = (d0: number, d1: number, lat: number, y0: number, y1: number) => {
    const [x, z] = at((d0 + d1) / 2, lat);
    boxes.push(mk(x, (y0 + y1) / 2, z, 0.35, (y1 - y0) / 2, (d1 - d0) / 2, yaw, 0, 'wall', i));
  };
  const bar = (d: number, lat: number, w: number, y: number, h = 1.5) => {
    const [x, z] = at(d, lat);
    boxes.push(mk(x, y + 1.15 + h / 2, z, w / 2, h / 2, 0.4, yaw, 0, 'bar', i));
  };
  const pad = (d: number, lat: number, w: number, y: number, kind: 'boost' | 'bounce', pitch = 0, half = 1.8) => {
    const [x, z] = at(d, lat);
    pads.push(mk(x, y + 0.03, z, w / 2, 0.05, half, yaw, pitch, kind, i));
  };
  const hook = (d: number, lat: number, y: number) => { const [x, z] = at(d, lat); anchors.push({ x, y, z, leg: i }); };
  const box = (d: number, lat: number, y: number) => { const [x, z] = at(d, lat); crates.push({ x, y: y + 1.1, z }); };
  const safe = (d: number, lat: number, y: number) => { const [x, z] = at(d, lat); leg.safe.push({ d, x, y, z }); };
  const line = (...h: [number, number, number, Hint['act']?][]) => leg.lines.push(h.map(([d, lat, y, act]) => ({ d, lat, y, act })));
  const end = len;
  safe(0, 0, A[2]);

  switch (i) {
    case 0:
      deck(7, 26, 0, 12, 19.97); deck(31, 46, 2, 10, 20.6); deck(52, 66, -2, 10, 22); deck(71, end - 6, 1, 11, 21.97);
      wall(47, 66, -8.4, 20, 27); // side wall: a faster line past the third roof
      box(38, 0, 20.6); box(38, 2.6, 20.6); box(38, 5.2, 20.6);
      safe(34, 2, 20.6); safe(55, -2, 22);
      line([26, 0, 20], [31, 1.5, 20.6], [46, 1, 20.6], [52, -1, 22], [66, -1, 22], [71, 1, 22], [end, 0, 22]);
      break;
    case 1: {
      const y = (d: number) => 21.97 + (11.6 - 21.97) * (d - 6) / 46;
      deck(6, 52, 0, 11, 21.97, 11.6); deck(57, end - 5, 0, 12, 11.97);
      const p = Math.atan2(11.6 - 21.97, 46);
      bar(21, 0, 11, y(21)); bar(35, 0, 11, y(35)); pad(45, 0, 6, y(45), 'boost', p, 2.4);
      safe(14, 0, y(14)); safe(40, 0, y(40)); safe(59, 0, 12);
      line([15, 0, y(15)], [23, 0, y(23), 'slide'], [30, 0, y(30)], [37, 0, y(37), 'slide'], [52, 0, 11.6], [57, 0, 12], [end, 0, 12]);
      break;
    }
    case 2:
      deck(7, 15, 0, 12, 11.97); wall(17, 38, 3.3, 9, 19); wall(39, 60, -3.3, 9, 19); deck(63, end - 6, 0, 11, 11.97);
      box(69, -2.6, 11.97); box(69, 0, 11.97); box(69, 2.6, 11.97);
      hook(38, 0, 25);
      safe(65, 0, 12);
      line([15, 1.6, 12], [35, 2.6, 13, 'wall'], [57, -2.6, 13, 'wall'], [64, 0, 12], [end, 0, 12]);
      break;
    case 3:
      deck(6, 18, 0, 12, 11.97); deck(17.9, 29, 0, 12, 14.2); pad(26, 0, 7, 14.2, 'bounce');
      deck(32, 44, 0, 11, 19.4); deck(43.9, 53, 0, 9, 19.38, 22.2); deck(57.5, end - 6, 0, 11, 23.97);
      wall(10, 31, 7.2, 12, 23); // run up the side wall instead of the pad
      safe(20, 0, 14.2); safe(34, 0, 19.4); safe(59, 0, 24);
      line([17, 0, 12], [24, 0, 14.2], [33, 0, 19.4], [44, 0, 19.4], [53, 0, 22.2], [58, 0, 24], [end, 0, 24]);
      break;
    case 4:
      deck(7, 14, 0, 12, 23.97); hook(29, 0, 36); hook(49, 0, 36); deck(36, 43, 5, 6, 17.5); pad(39.5, 5, 4, 17.5, 'bounce');
      deck(62, end - 6, 0, 13, 23.97);
      box(70, -3, 24); box(70, 0, 24); box(70, 3, 24);
      safe(64, 0, 24);
      line([14, 0, 24], [34, 0, 27, 'grap'], [56, 0, 27, 'grap'], [63, 0, 24], [end, 0, 24]);
      break;
    case 5:
      deck(7, 13, 0, 18, 23.97);
      deck(17, 30, -6, 8, 22.5); deck(35, 47, -7, 8, 20); deck(52, 66, -5, 8, 17.5); // wide and safe
      deck(16, 36, 5, 1.8, 23, 21); pad(26, 5, 1.8, 22, 'boost', Math.atan2(-2, 20)); // narrow and fast
      deck(43, 63, 5, 1.8, 20, 17.5); pad(53, 5, 1.8, 18.75, 'boost', Math.atan2(-2.5, 20));
      deck(65.9, end - 6, 0, 16, 15.97);
      safe(19, -6, 22.5); safe(37, -7, 20); safe(54, -5, 17.5);
      line([13, -4, 24], [18, -6, 22.5], [30, -6, 22.5], [36, -7, 20], [47, -7, 20], [53, -5, 17.5], [66, -4, 17.5], [end, 0, 16]);
      line([13, 5, 24], [17, 5, 23], [36, 5, 21], [44, 5, 20], [63, 5, 17.5], [end, 0, 16]);
      break;
    case 6:
      deck(6, 31, 0, 11, 15.97); pad(14, 0, 6, 15.97, 'boost'); pad(25, 0, 6, 15.97, 'boost'); deck(30.9, 38, 0, 11, 15.95, 18.4);
      deck(56, end - 6, 0, 13, 15.97); hook(47, 0, 28);
      box(20, -3, 16); box(20, 0, 16); box(20, 3, 16);
      safe(8, 0, 16); safe(58, 0, 16);
      line([31, 0, 16], [38, 0, 18.4], [57, 0, 16], [end, 0, 16]);
      break;
    case 7:
      deck(7, 13, 0, 12, 15.97); wall(15, 33, -3.3, 14, 24); hook(43, 0, 31); deck(50, end - 5, 0, 13, 19.97);
      safe(52, 0, 20);
      line([13, -1.6, 16], [31, -2.6, 17, 'wall'], [45, 0, 22, 'grap'], [51, 0, 20], [end, 0, 20]);
      break;
  }
}
corners.forEach((c, i) => {
  const n = corners[(i + 1) % corners.length], yaw = Math.atan2(n[0] - c[0], n[1] - c[1]);
  boxes.push(mk(c[0], c[2] - 0.6, c[1], CORNER_HALF, 0.6, CORNER_HALF, yaw, 0, 'deck', i));
});
corners.forEach((_, i) => buildLeg(i));
export const LAP_LENGTH = legs.reduce((s, l) => s + l.len, 0);
export const legStart: number[] = []; legs.reduce((s, l) => (legStart.push(s), s + l.len), 0);

// Grid for fast lookup. Cells hold every box whose outline touches them.
const CELL = 8, grid = new Map<number, Box[]>(), none: Box[] = [];
const key = (i: number, j: number) => (i + 512) * 1024 + (j + 512);
for (const b of boxes) {
  const ex = Math.abs(b.ax[0]) * b.hx + Math.abs(b.ay[0]) * b.hy + Math.abs(b.az[0]) * b.hz + 1.2;
  const ez = Math.abs(b.ax[2]) * b.hx + Math.abs(b.ay[2]) * b.hy + Math.abs(b.az[2]) * b.hz + 1.2;
  for (let i = Math.floor((b.x - ex) / CELL); i <= Math.floor((b.x + ex) / CELL); i++)
    for (let j = Math.floor((b.z - ez) / CELL); j <= Math.floor((b.z + ez) / CELL); j++) {
      const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k)!.push(b);
    }
}
export const near = (x: number, z: number) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? none;

/** Height of the first surface straight below, or -Infinity. Fills rayHit with the slope. */
export const rayHit = { y: 0, nx: 0, ny: 1, nz: 0, box: null as Box | null };
export function groundBelow(x: number, y: number, z: number, max = 60): number {
  let best = -Infinity;
  for (const b of near(x, z)) {
    const ox = x - b.x, oy = y - b.y, oz = z - b.z;
    const lx = ox * b.ax[0] + oz * b.ax[2], ly = ox * b.ay[0] + oy * b.ay[1] + oz * b.ay[2], lz = ox * b.az[0] + oy * b.az[1] + oz * b.az[2];
    // Direction (0,-1,0) in the box: (0, -ay.y, -az.y)
    const dy = -b.ay[1], dz = -b.az[1];
    if (Math.abs(lx) > b.hx || ly < b.hy) continue;
    const t = (b.hy - ly) / dy; if (t < 0 || t > max) continue;
    if (Math.abs(lz + dz * t) > b.hz) continue;
    if (y - t > best) { best = y - t; rayHit.y = best; rayHit.nx = b.ay[0]; rayHit.ny = b.ay[1]; rayHit.nz = b.ay[2]; rayHit.box = b; }
  }
  return best;
}
export function onPad(x: number, y: number, z: number): Box | null {
  for (const b of pads) {
    const ox = x - b.x, oy = y - b.y, oz = z - b.z;
    if (Math.abs(ox) > 6 || Math.abs(oz) > 6) continue;
    if (Math.abs(ox * b.ax[0] + oz * b.ax[2]) < b.hx + 0.3 && Math.abs(ox * b.az[0] + oy * b.az[1] + oz * b.az[2]) < b.hz &&
      Math.abs(ox * b.ay[0] + oy * b.ay[1] + oz * b.ay[2]) < 0.5) return b;
  }
  return null;
}
