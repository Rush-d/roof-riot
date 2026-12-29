// Movement rules. The server and the browser run exactly this code, one input per 1/60 s step.
// No drawing, no clock, no Math.random in here. Timers count steps, so they are whole numbers.
import { Box, legs, corners, near, groundBelow, rayHit, onPad, anchors } from './track.ts';

export const HZ = 60, DT = 1 / HZ, LAPS = 3, MAX_RACERS = 11;
export const JUMP = 1, DASH = 2, SLIDE = 4, GRAB = 8, DISC = 16, SLAM = 32, ITEM = 64;
export const M = { GROUND: 0, AIR: 1, WALL: 2, SLIDE: 3, DASH: 4, GRAB: 5, SLAM: 6, CLIMB: 7, STUN: 8 };
export const I = { NONE: 0, SWAP: 1, OVERDRIVE: 2, SNARE: 3, STORM: 4 };

/** Everything that can be tuned by feel. Metres, seconds, steps. */
export const T = {
  run: 11.5, accel: 62, airAccel: 24, stop: 48,
  jump: 9.6, airJump: 8.8, gUp: 24, gCut: 44, gDown: 30, fallMax: 42,
  coyote: 7, buffer: 8,
  dash: 31, dashSteps: 11, dashExit: 20, dashRegen: 200, dashMax: 2,
  slideBoost: 3.5, slideFriction: 0.45,
  wallSteps: 100, wallSpeed: 14, wallJumpOut: 7.5, wallJumpUp: 9,
  hookRange: 40, hookPull: 46, hookMax: 29,
  slamSpeed: 40, slamCd: 420, slamRadius: 7.5,
  discCd: 170, discSpeed: 46,
  boost: 27, bounce: 17.5,
  radius: 0.4, tall: 1.7, low: 0.85,
  stun: 26, slow: 115, slowTo: 0.58, guard: 170,
};

export interface P {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; pitch: number;
  mode: number; grounded: boolean; btn: number;
  coyote: number; buf: number; airJumps: number;
  wnx: number; wnz: number; wallT: number; wallCd: number; climbY: number; climbT: number;
  dashT: number; dashN: number; dashR: number; ddx: number; ddz: number;
  slideCd: number; hook: number; rope: number; hookCd: number;
  slamT: number; slamCd: number; discCd: number;
  stun: number; slow: number; guard: number; over: number; freeze: number;
  leg: number; safe: number; lap: number; run: number; item: number;
  [k: string]: any;
}
export interface Cmd { mx: number; my: number; yaw: number; pitch: number; btn: number }

export const blank = (): P => ({
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, mode: 0, grounded: false, btn: 0, coyote: 0, buf: 0, airJumps: 1,
  wnx: 0, wnz: 0, wallT: 0, wallCd: 0, climbY: 0, climbT: 0, dashT: 0, dashN: 2, dashR: 0, ddx: 0, ddz: 0, slideCd: 0,
  hook: -1, rope: 0, hookCd: 0, slamT: 0, slamCd: 0, discCd: 0, stun: 0, slow: 0, guard: 0, over: 0, freeze: 0,
  leg: 0, safe: 0, lap: 0, run: 0, item: 0,
});

/** What happened in this step. The caller turns it into sound and effects, or into hits on the server. */
export const ev = { jump: 0, land: 0, dash: 0, slamHit: 0, bounce: 0, boost: 0, fell: 0, hook: 0, disc: 0, item: 0, lap: 0, wall: 0, climb: 0, slide: 0 };
export function clearEv() { for (const k in ev) (ev as any)[k] = 0; }

export function along(p: P): number { const l = legs[p.leg]; return (p.x - l.x) * l.fx + (p.z - l.z) * l.fz; }
/** Race distance in legs: the higher, the further ahead. */
export function progress(p: P): number { return p.lap * legs.length + p.leg + Math.max(0, Math.min(0.999, along(p) / legs[p.leg].len)); }

export function respawn(p: P) {
  const l = legs[p.leg], s = l.safe[Math.min(p.safe, l.safe.length - 1)];
  p.x = s.x; p.y = s.y + 0.05; p.z = s.z; p.vx = p.vy = p.vz = 0;
  p.mode = M.AIR; p.hook = -1; p.dashT = 0; p.slamT = 0; p.wallT = 0; p.climbT = 0; p.stun = 0; p.slow = 0; p.airJumps = 1;
  p.guard = 90; p.freeze = 22; p.dashN = T.dashMax; p.dashR = 0; ev.fell = 1;
}

export function bestAnchor(p: P, yaw: number, pitch: number): number {
  const dx = Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = Math.cos(yaw) * Math.cos(pitch);
  let best = -1, score = 1e9;
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i], x = a.x - p.x, y = a.y - p.y - 1.2, z = a.z - p.z, d = Math.hypot(x, y, z);
    if (d > T.hookRange || d < 4) continue;
    // Height is forgiven: only the direction on the map has to be about right.
    const flat = Math.hypot(x, z), side = flat < 0.1 ? 0 : (x * Math.sin(yaw) + z * Math.cos(yaw)) / flat;
    if (side < 0.72) continue;
    const s = (1 - (x * dx + y * dy + z * dz) / d) * 30 + d * 0.5;
    if (s < score) { score = s; best = i; }
  }
  return best;
}

const push = { hit: false, nx: 0, ny: 0, nz: 0, depth: 0 };
/** Ball against a turned box. */
export function ball(b: Box, cx: number, cy: number, cz: number, r: number): boolean {
  const ox = cx - b.x, oy = cy - b.y, oz = cz - b.z;
  const lx = ox * b.ax[0] + oz * b.ax[2], ly = ox * b.ay[0] + oy * b.ay[1] + oz * b.ay[2], lz = ox * b.az[0] + oy * b.az[1] + oz * b.az[2];
  const qx = Math.max(-b.hx, Math.min(b.hx, lx)), qy = Math.max(-b.hy, Math.min(b.hy, ly)), qz = Math.max(-b.hz, Math.min(b.hz, lz));
  let dx = lx - qx, dy = ly - qy, dz = lz - qz; const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= r * r) return false;
  if (d2 > 1e-8) { const d = Math.sqrt(d2); dx /= d; dy /= d; dz /= d; push.depth = r - d; }
  else { // middle is inside: leave by the closest side
    const px = b.hx - Math.abs(lx), py = b.hy - Math.abs(ly), pz = b.hz - Math.abs(lz); dx = dy = dz = 0;
    if (py <= px && py <= pz) { dy = ly < 0 ? -1 : 1; push.depth = py + r; }
    else if (px <= pz) { dx = lx < 0 ? -1 : 1; push.depth = px + r; } else { dz = lz < 0 ? -1 : 1; push.depth = pz + r; }
  }
  push.nx = dx * b.ax[0] + dy * b.ay[0] + dz * b.az[0]; push.ny = dy * b.ay[1] + dz * b.az[1]; push.nz = dx * b.ax[2] + dy * b.ay[2] + dz * b.az[2];
  return true;
}

const touch = { ground: false, gnx: 0, gny: 1, gnz: 0, wall: false, wnx: 0, wnz: 0, top: 0 };
function move(p: P, h: number) {
  touch.ground = touch.wall = false;
  const dist = Math.hypot(p.vx, p.vy, p.vz) * DT, n = Math.max(1, Math.ceil(dist / 0.28)), dt = DT / n, r = T.radius;
  for (let s = 0; s < n; s++) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    for (let it = 0; it < 3; it++) {
      let any = false;
      for (const b of near(p.x, p.z)) for (let k = 0; k < 3; k++) {
        const cy = p.y + (k === 0 ? r : k === 1 ? h / 2 : h - r);
        if (!ball(b, p.x, cy, p.z, r)) continue;
        any = true;
        const { nx, ny, nz, depth } = push;
        p.x += nx * depth; p.y += ny * depth; p.z += nz * depth;
        const into = p.vx * nx + p.vy * ny + p.vz * nz;
        if (into < 0) { p.vx -= nx * into; p.vy -= ny * into; p.vz -= nz * into; }
        if (ny > 0.6) { touch.ground = true; touch.gnx = nx; touch.gny = ny; touch.gnz = nz; }
        else if (Math.abs(ny) < 0.35) { const l = Math.hypot(nx, nz); touch.wall = true; touch.wnx = nx / l; touch.wnz = nz / l; touch.top = b.top; }
      }
      if (!any) break;
    }
  }
}
/** Is there a tall wall within reach beside the runner? */
function feelWall(p: P): boolean {
  for (const b of near(p.x, p.z)) {
    if (b.kind !== 'wall' && b.hy < 1.4) continue;
    if (ball(b, p.x, p.y + 0.9, p.z, T.radius + 0.22) && Math.abs(push.ny) < 0.2) {
      const l = Math.hypot(push.nx, push.nz); touch.wnx = push.nx / l; touch.wnz = push.nz / l; touch.top = b.top; return true;
    }
  }
  return false;
}
const dec = (v: number) => (v > 0 ? v - 1 : 0);
function headroom(p: P): boolean {
  for (const b of near(p.x, p.z)) if (ball(b, p.x, p.y + T.tall - T.radius, p.z, T.radius - 0.05)) return false;
  return true;
}

export function step(p: P, c: Cmd): void {
  const pressed = c.btn & ~p.btn, held = c.btn; p.btn = c.btn; p.yaw = c.yaw; p.pitch = c.pitch;
  p.buf = pressed & JUMP ? T.buffer : dec(p.buf);
  p.wallCd = dec(p.wallCd); p.slideCd = dec(p.slideCd); p.hookCd = dec(p.hookCd); p.slamCd = dec(p.slamCd); p.discCd = dec(p.discCd);
  p.slow = dec(p.slow); p.guard = dec(p.guard); p.over = dec(p.over);
  if (p.dashN < T.dashMax && ++p.dashR >= T.dashRegen) { p.dashN++; p.dashR = 0; }
  if (p.freeze > 0) { p.freeze--; p.vx = p.vz = p.vy = 0; return; }

  const s = Math.sin(c.yaw), k = Math.cos(c.yaw);
  let wx = c.my * s - c.mx * k, wz = c.my * k + c.mx * s; const wl = Math.hypot(wx, wz);
  if (wl > 1) { wx /= wl; wz /= wl; }
  const wish = Math.min(1, wl);
  const top = T.run * (p.over ? 1.42 : p.slow ? T.slowTo : 1);
  let sp = Math.hypot(p.vx, p.vz);

  if (p.stun > 0) {
    p.stun--; p.mode = M.STUN; p.vy -= T.gDown * DT; p.vx *= 0.985; p.vz *= 0.985;
    move(p, T.tall); p.grounded = touch.ground; if (!p.stun) p.mode = p.grounded ? M.GROUND : M.AIR;
    finish(p); return;
  }

  // ---- things that start with a press
  if (pressed & DISC && !p.discCd) { p.discCd = T.discCd; ev.disc = 1; }
  if (pressed & ITEM && p.item) ev.item = p.item;
  if (pressed & DASH && p.dashN > 0 && !p.dashT && !p.slamT) {
    p.dashN--; p.dashT = T.dashSteps; ev.dash = 1; p.hook = -1; p.climbT = 0;
    if (wish > 0.2) { p.ddx = wx / wish; p.ddz = wz / wish; } else { p.ddx = s; p.ddz = k; }
    const l = Math.hypot(p.ddx, p.ddz); p.ddx /= l; p.ddz /= l;
  }
  if (pressed & SLAM && !p.slamCd && !p.slamT) {
    p.slamCd = T.slamCd; p.hook = -1; p.dashT = 0; p.climbT = 0;
    if (p.grounded) { p.vy = 10; p.slamT = 40; } else { p.vy = Math.max(p.vy, 4); p.slamT = 33; }
    p.grounded = false; p.coyote = 0;
  }
  if (pressed & GRAB && !p.hookCd && !p.slamT) {
    const a = bestAnchor(p, c.yaw, c.pitch);
    if (a >= 0) {
      const o = anchors[a]; p.hook = a; p.rope = Math.hypot(o.x - p.x, o.y - p.y - 1.2, o.z - p.z); p.dashT = 0; p.climbT = 0; ev.hook = 1;
      if (p.grounded) { p.vy = 7; p.grounded = false; }
    }
  }

  // ---- slam: a short rise, then straight down
  if (p.slamT > 0) {
    p.mode = M.SLAM;
    if (p.slamT > 25) { p.slamT--; p.vy -= T.gUp * DT; p.vx += (wx * top - p.vx) * 0.08; p.vz += (wz * top - p.vz) * 0.08; }
    else { p.vy = -T.slamSpeed; p.vx *= 0.94; p.vz *= 0.94; if (p.slamT > 1) p.slamT--; }
    move(p, T.tall); p.grounded = touch.ground;
    if (touch.ground && p.slamT <= 25) { p.slamT = 0; p.mode = M.GROUND; ev.slamHit = 1; p.airJumps = 1; p.vx = wx * top; p.vz = wz * top; }
    finish(p); return;
  }
  // ---- dash
  if (p.dashT > 0) {
    p.dashT--; p.mode = M.DASH;
    const v = p.dashT ? T.dash : Math.max(T.dashExit * (p.slow ? 0.7 : 1), 0);
    p.vx = p.ddx * v; p.vz = p.ddz * v; p.vy = 0;
    if (p.buf && (p.grounded || p.coyote)) { p.dashT = 0; p.vx = p.ddx * T.dashExit; p.vz = p.ddz * T.dashExit; }
    else {
      const wasGround = p.grounded; if (wasGround) p.vy = -3;
      move(p, held & SLIDE ? T.low : T.tall); p.grounded = touch.ground; p.vy = Math.max(p.vy, 0);
      if (wasGround && !p.grounded) snap(p);
      if (p.grounded) { p.airJumps = 1; p.coyote = T.coyote; } else p.coyote = dec(p.coyote);
      if (touch.wall && tryClimb(p)) p.dashT = 0;
      finish(p); return;
    }
  }
  // ---- climbing over an edge
  if (p.climbT > 0) {
    p.climbT--; p.mode = M.CLIMB; p.vy = 8.5; p.vx = -p.wnx * 1.5; p.vz = -p.wnz * 1.5;
    move(p, T.tall);
    if (p.y > p.climbY + 0.02) { p.climbT = 0; const v = Math.max(9, 0); p.vx = -p.wnx * v; p.vz = -p.wnz * v; p.vy = 1.5; p.airJumps = 1; p.mode = M.AIR; }
    p.grounded = false; finish(p); return;
  }
  // ---- grapple
  if (p.hook >= 0) {
    const a = anchors[p.hook], ax = a.x - p.x, ay = a.y - p.y - 1.2, az = a.z - p.z, d = Math.hypot(ax, ay, az) || 1;
    const passed = ax * p.vx + az * p.vz < -0.35 * d * sp && p.vy > -2;
    if (!(held & GRAB) || d < 3 || passed || p.buf) {
      p.hook = -1; p.hookCd = 14; p.airJumps = 1; p.vy += p.buf ? 6 : 3; p.buf = 0; p.mode = M.AIR; p.coyote = 0;
      const h2 = Math.hypot(p.vx, p.vz); if (h2 > 1 && h2 < 17) { p.vx *= 17 / h2; p.vz *= 17 / h2; }
    } else {
      p.mode = M.GRAB;
      const nx = ax / d, ny = ay / d, nz = az / d;
      p.vx += (nx * T.hookPull * 0.8 + wx * 14) * DT; p.vy += (ny * T.hookPull * 0.62 - 21) * DT; p.vz += (nz * T.hookPull * 0.8 + wz * 14) * DT;
      p.rope = Math.max(5, p.rope - 7 * DT);
      if (d > p.rope) { const o = p.vx * nx + p.vy * ny + p.vz * nz; if (o < 2) { const f = 2 - o; p.vx += nx * f; p.vy += ny * f; p.vz += nz * f; } }
      const v = Math.hypot(p.vx, p.vy, p.vz); if (v > T.hookMax) { const f = T.hookMax / v; p.vx *= f; p.vy *= f; p.vz *= f; }
      move(p, T.tall); p.grounded = touch.ground; if (p.grounded) { p.airJumps = 1; }
      finish(p); return;
    }
  }

  // ---- wall run
  if (p.mode === M.WALL) {
    const on = feelWall(p);
    if (on) { p.wnx = touch.wnx; p.wnz = touch.wnz; }
    if (p.buf && on) {
      p.buf = 0; p.vx += p.wnx * T.wallJumpOut; p.vz += p.wnz * T.wallJumpOut; p.vy = T.wallJumpUp; p.airJumps = 1; p.wallCd = 14; p.wallT = 0; p.mode = M.AIR; ev.jump = 2;
    } else if (!on || p.wallT <= 0 || wish < 0.2 || p.grounded || sp < 4) { p.mode = M.AIR; p.wallCd = on ? 26 : 6; if (!on) { p.coyote = 5; } }
    else {
      p.wallT--;
      const n = p.vx * p.wnx + p.vz * p.wnz; let tx = p.vx - n * p.wnx, tz = p.vz - n * p.wnz; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const goal = Math.max(T.wallSpeed * (p.slow ? 0.7 : 1) * (p.over ? 1.3 : 1), tl - 5 * DT), v = tl + Math.min(goal - tl, 30 * DT);
      p.vx = tx * v - p.wnx * 2.5; p.vz = tz * v - p.wnz * 2.5; p.vy -= 5.5 * DT;
      move(p, T.tall); if (touch.ground) { p.grounded = true; p.mode = M.GROUND; p.airJumps = 1; }
      finish(p); return;
    }
  }

  // ---- running, sliding, falling
  let sliding = p.mode === M.SLIDE;
  if (p.grounded) {
    const want = held & SLIDE;
    if (!sliding && want) { sliding = true; if (sp > 5) ev.slide = 1; if (!p.slideCd && !p.slow && sp > 5) { const f = (sp + T.slideBoost) / sp; if (sp < 22) { p.vx *= f; p.vz *= f; sp *= f; } p.slideCd = 70; } }
    else if (sliding && !want && headroom(p)) sliding = false;
  } else if (sliding && headroom(p)) sliding = false;

  if (p.grounded) {
    if (sliding) {
      const f = Math.exp(-T.slideFriction * DT); p.vx *= f; p.vz *= f;
      if (rayGround(p)) { p.vx += rayHit.nx * 34 * DT; p.vz += rayHit.nz * 34 * DT; } // downhill makes it faster
      if (wish && sp < 5.5) steer(p, wx, wz, wish, 5.5, T.accel); // slow: crouch and creep, so nobody is stuck in front of a bar
      else if (wish) { const v = Math.hypot(p.vx, p.vz); p.vx += wx * 16 * DT; p.vz += wz * 16 * DT; const w = Math.hypot(p.vx, p.vz); if (w > v && v > 6) { p.vx *= v / w; p.vz *= v / w; } }
      const v = Math.hypot(p.vx, p.vz); if (v > 26) { p.vx *= 26 / v; p.vz *= 26 / v; }
    } else if (wish > 0.05) steer(p, wx, wz, wish, sp > top ? top + (sp - top) * Math.exp(-1.5 * DT) : top, T.accel);
    else { const d = Math.min(sp, T.stop * DT); if (sp > 0) { p.vx -= p.vx / sp * d; p.vz -= p.vz / sp * d; } }
  } else if (wish > 0.05) steer(p, wx, wz, wish, sp > top ? top + (sp - top) * Math.exp(-0.35 * DT) : top, T.airAccel);

  if (p.buf && (p.grounded || p.coyote)) {
    p.buf = 0; p.coyote = 0; p.vy = T.jump; p.grounded = false; ev.jump = 1;
    if (sliding && headroom(p)) { const v = Math.hypot(p.vx, p.vz); if (v < 20) { p.vx *= (v + 1.5) / v; p.vz *= (v + 1.5) / v; } sliding = false; }
  } else if (p.buf && !p.grounded && p.airJumps > 0) {
    p.buf = 0; p.airJumps--; p.vy = T.airJump; ev.jump = 3;
    if (wish > 0.3) { const v = Math.max(sp, top * 0.8); p.vx = p.vx * 0.4 + wx * v * 0.6; p.vz = p.vz * 0.4 + wz * v * 0.6; }
  }

  const was = p.grounded, fall = p.vy;
  if (was) { // follow the slope
    if (rayGround(p)) p.vy = -(rayHit.nx * p.vx + rayHit.nz * p.vz) / rayHit.ny - 0.5; else p.vy = -1;
  } else p.vy = Math.max(-T.fallMax, p.vy - (p.vy > 0 ? (held & JUMP || p.vy > 11 ? T.gUp : T.gCut) : T.gDown) * DT);
  move(p, sliding ? T.low : T.tall);
  p.grounded = touch.ground && p.vy < 4;
  if (was && !p.grounded) snap(p);
  if (p.grounded) {
    if (!was) { ev.land = Math.max(1, -fall); p.airJumps = 1; }
    p.coyote = T.coyote; p.wallT = T.wallSteps;
  } else {
    p.coyote = was ? T.coyote : dec(p.coyote);
    if (touch.wall && wish > 0.2 && tryClimb(p)) { finish(p); return; }
    const v = Math.hypot(p.vx, p.vz);
    if (!p.wallCd && wish > 0.2 && v > 5 && feelWall(p) && p.y + 0.6 < touch.top) {
      const into = -(p.vx * touch.wnx + p.vz * touch.wnz), look = -(s * touch.wnx + k * touch.wnz);
      if (into > -1.5 && look < 0.9 && groundBelow(p.x, p.y + 0.1, p.z, 1) === -Infinity) {
        p.mode = M.WALL; p.wnx = touch.wnx; p.wnz = touch.wnz; p.wallT = T.wallSteps; p.vy = Math.min(5.5, Math.max(p.vy, 3)); p.airJumps = 1; ev.wall = 1;
        finish(p); return;
      }
    }
  }
  p.mode = p.grounded ? (sliding ? M.SLIDE : M.GROUND) : sliding ? M.SLIDE : M.AIR;
  finish(p);
}

function steer(p: P, wx: number, wz: number, wish: number, speed: number, accel: number) {
  const gx = wx * speed - p.vx, gz = wz * speed - p.vz, g = Math.hypot(gx, gz), a = Math.min(g, accel * DT);
  if (g > 1e-6) { p.vx += gx / g * a; p.vz += gz / g * a; }
}
function rayGround(p: P) { return groundBelow(p.x, p.y + 0.6, p.z, 1.3) > -Infinity; }
function snap(p: P) {
  const g = groundBelow(p.x, p.y + 0.4, p.z, 0.85);
  if (g > -Infinity && p.vy <= 2) { p.y = g; p.grounded = true; }
}
/** An edge between knee and reach height in front of the runner: pull up onto it. */
function tryClimb(p: P): boolean {
  const up = touch.top - p.y; if (up < 0.15 || up > 2.3) return false;
  const v = -(p.vx * touch.wnx + p.vz * touch.wnz), look = -(Math.sin(p.yaw) * touch.wnx + Math.cos(p.yaw) * touch.wnz);
  if (look < 0.45 && v < 3) return false;
  if (groundBelow(p.x - touch.wnx * 0.8, touch.top + 0.5, p.z - touch.wnz * 0.8, 1) === -Infinity) return false;
  p.climbY = touch.top; p.climbT = 24; p.wnx = touch.wnx; p.wnz = touch.wnz; p.mode = M.CLIMB; p.grounded = false; ev.climb = 1; return true;
}

/** Pads, falling, course progress. */
function finish(p: P) {
  const b = onPad(p.x, p.y, p.z);
  if (b && !p.stun) {
    if (b.kind === 'boost') {
      if (Math.hypot(p.vx, p.vz) < T.boost - 1) ev.boost = 1;
      const v = T.boost * (p.slow ? 0.75 : 1), h = Math.hypot(b.az[0], b.az[2]); p.vx = b.az[0] / h * v; p.vz = b.az[2] / h * v;
    } else if (p.vy < 8) { p.vy = T.bounce; p.grounded = false; p.coyote = 0; p.airJumps = 1; p.mode = M.AIR; p.climbT = 0; p.slamT = 0; ev.bounce = 1; }
  }
  const l = legs[p.leg], d = along(p), nextY = l.y1;
  if (p.grounded) while (p.safe + 1 < l.safe.length && d >= l.safe[p.safe + 1].d) p.safe++;
  const n = corners[(p.leg + 1) % corners.length], gx = p.x - n[0], gz = p.z - n[1];
  if (gx * gx + gz * gz < 100 && p.y > nextY - 3 && p.y < nextY + 14) {
    p.leg = (p.leg + 1) % corners.length; p.safe = 0;
    if (p.leg === 0) { p.lap++; ev.lap = 1; }
  } else if (p.y < l.low) respawn(p);
}
