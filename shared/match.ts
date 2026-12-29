// The race itself: who is in it, countdown, hits, pickups, results. Runs on the server,
// and in the browser for solo play. Works on plain objects and on Colyseus state alike.
import { P, Cmd, T, I, M, MAX_RACERS, LAPS, HZ, DT, step, ev, clearEv, respawn, progress, ball, along } from './sim.ts';
import { corners, crates, near, legs } from './track.ts';
import { Bot } from './bots.ts';

export const PH = { WARM: 0, COUNT: 1, RACE: 2, DONE: 3 };
export interface Racer extends P { id: string; name: string; look: number; bot: boolean; place: number; fin: number; best: number }
export interface Shot { id: string; owner: string; target: string; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number }
export interface Trap { id: string; owner: string; x: number; y: number; z: number; life: number }
export interface GameEvent { t: string; id?: string; by?: string; x?: number; y?: number; z?: number; v?: number }
export interface State {
  phase: number; clock: number; // steps left in this phase, or steps raced
  players: Map<string, Racer>; shots: Map<string, Shot>; traps: Map<string, Trap>; crates: number[];
}
export interface Make { racer(): Racer; shot(): Shot; trap(): Trap }
const BOT_NAMES = ['Pepper', 'Biscuit', 'Turbo', 'Noodle', 'Gizmo', 'Waffles', 'Pickle', 'Zigzag', 'Mango', 'Tofu', 'Rocket'];
const CRATE_BACK = 6 * HZ;

export class Match {
  bots = new Map<string, Bot>();
  tickN = 0; front = 0; private seq = 0; private left = 0; private s = 1234567; private pre: Record<string, number> = {};
  constructor(public state: State, private make: Make, public send: (e: GameEvent) => void, public field = MAX_RACERS, public laps = LAPS, seed = 1234567) {
    this.s = seed; crates.forEach(() => state.crates.push(0)); this.fill();
  }
  rnd() { this.s = (this.s * 1664525 + 1013904223) >>> 0; return this.s / 4294967296; }

  humans() { let n = 0; this.state.players.forEach(p => { if (!p.bot) n++; }); return n; }
  private freeLook() { const used = new Set<number>(); this.state.players.forEach(p => used.add(p.look)); for (let i = 0; i < MAX_RACERS; i++) if (!used.has(i)) return i; return 0; }
  private add(id: string, name: string, bot: boolean): Racer {
    const p = this.make.racer(); p.id = id; p.name = name; p.look = this.freeLook(); p.bot = bot; p.fin = 0; p.best = 0; p.place = 1;
    this.state.players.set(id, p); this.toGrid(p, this.state.players.size - 1);
    if (this.state.phase === PH.COUNT) p.freeze = 60000;
    return p;
  }
  fill() {
    while (this.state.players.size < this.field) {
      const used = new Set<string>(); this.state.players.forEach(p => used.add(p.name));
      const id = 'bot' + ++this.seq; this.add(id, BOT_NAMES.find(n => !used.has(n)) ?? 'Bot ' + this.seq, true);
      this.bots.set(id, new Bot(this.rnd(), this.rnd()));
    }
  }
  private drop(id: string) { this.state.players.delete(id); this.bots.delete(id); }
  join(id: string, name: string): Racer | null {
    if (this.humans() >= MAX_RACERS) return null;
    if (this.humans() === 0 && this.state.phase !== PH.WARM) this.phase(PH.WARM, 10 * HZ); // empty room woke up
    else if (this.humans() === 0) this.state.clock = 10 * HZ;
    if (this.state.players.size >= Math.min(this.field, MAX_RACERS)) { let last = ''; this.state.players.forEach(p => { if (p.bot && (!last || p.place > this.state.players.get(last)!.place)) last = p.id; }); this.drop(last); }
    const clean = (name || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 14) || 'Runner';
    return this.add(id, clean, false);
  }
  leave(id: string) { this.drop(id); this.fill(); }

  private toGrid(p: Racer, i: number) {
    const l = legs[0], back = 2 + Math.floor(i / 4) * 2.1, lat = (i % 4 - 1.5) * 2.6 + (Math.floor(i / 4) % 2) * 0.8;
    p.stun = p.slow = p.over = p.hook = p.dashT = p.slamT = p.climbT = p.slamCd = p.discCd = p.item = 0; p.hook = -1; p.mode = 0; p.freeze = 0; p.guard = 0;
    p.x = l.x + l.rx * lat + l.fx * (4 - back); p.z = l.z + l.rz * lat + l.fz * (4 - back); p.y = l.y + 0.02; p.vx = p.vy = p.vz = 0; p.yaw = l.yaw; p.pitch = 0;
    p.leg = p.safe = p.lap = p.fin = p.best = 0; p.dashN = T.dashMax; p.dashR = 0; p.airJumps = 1; p.grounded = true; p.wallT = 0;
  }
  phase(n: number, clock: number) {
    this.state.phase = n; this.state.clock = clock;
    if (n === PH.COUNT) {
      const ids: string[] = []; this.state.players.forEach(p => ids.push(p.id));
      for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
      ids.forEach((id, i) => { const p = this.state.players.get(id)!; this.toGrid(p, i); p.freeze = 60000; });
      this.state.shots.clear(); this.state.traps.clear(); for (let i = 0; i < crates.length; i++) this.state.crates[i] = 0; this.left = 0;
    }
    if (n === PH.RACE) this.state.players.forEach(p => { p.freeze = 0; });
    this.send({ t: 'phase', v: n });
  }

  /** One input of one racer: exactly one step. */
  apply(p: Racer, c: Cmd) {
    clearEv(); step(p, c);
    const id = p.id;
    if (ev.jump) this.send({ t: 'jump', id, v: ev.jump });
    if (ev.dash) this.send({ t: 'dash', id });
    if (ev.land > 9) this.send({ t: 'land', id, v: Math.round(ev.land) });
    if (ev.bounce) this.send({ t: 'bounce', id });
    if (ev.boost) this.send({ t: 'boost', id });
    if (ev.hook) this.send({ t: 'hook', id });
    if (ev.fell) this.send({ t: 'fell', id });
    if (this.state.phase === PH.COUNT || p.fin) return;
    const fell = ev.fell, disc = ev.disc, slam = ev.slamHit, item = ev.item, lap = ev.lap;
    if (disc && !fell) this.throwDisc(p, c);
    if (slam) { this.send({ t: 'slam', id, x: p.x, y: p.y, z: p.z }); this.around(p, T.slamRadius, 3.5, 'slam'); }
    if (p.dashT > 0) this.around(p, 1.7, 1.7, 'tackle');
    if (item) this.use(p, item);
    if (lap && this.state.phase === PH.RACE) {
      const t = this.state.clock - (this.pre[id] ?? 0); this.pre[id] = this.state.clock; if (!p.best || t < p.best) p.best = t;
      if (p.lap >= this.laps) this.finish(p); else this.send({ t: 'lap', id, v: p.lap + 1 });
    }
  }
  private finish(p: Racer) {
    p.fin = this.state.clock; p.item = 0; let n = 0; this.state.players.forEach(q => { if (q.fin) n++; });
    p.place = n; this.send({ t: 'finish', id: p.id, v: n });
    if (!p.bot || n >= 3) if (!this.left) this.left = 30 * HZ;
  }
  private around(p: Racer, r: number, dy: number, kind: string) {
    this.state.players.forEach(q => {
      if (q === p || Math.abs(q.y - p.y) > dy) return;
      const x = q.x - p.x, z = q.z - p.z, d = Math.hypot(x, z);
      if (d < r) this.hit(q, p.id, kind, x / (d || 1), z / (d || 1));
    });
  }
  hit(q: Racer, by: string, kind: string, dx: number, dz: number): boolean {
    if (q.guard || q.over || q.fin || q.freeze || this.state.phase !== PH.RACE) { if (q.over && !q.guard) this.send({ t: 'block', id: q.id }); return false; }
    // Knocked about and slowed, never out of the race: some forward speed always stays.
    const push = kind === 'storm' || kind === 'snare' ? 0 : 5;
    q.vx = q.vx * 0.45 + dx * push; q.vz = q.vz * 0.45 + dz * push; q.vy = kind === 'snare' ? 2 : 5.5;
    q.stun = T.stun; q.slow = T.slow + T.stun; q.guard = T.guard; q.over = 0; q.hook = -1; q.dashT = 0; q.slamT = 0; q.climbT = 0; q.wallT = 0; q.grounded = false; q.mode = M.STUN;
    this.send({ t: 'hit', id: q.id, by, x: q.x, y: q.y + 1, z: q.z, v: ['disc', 'slam', 'tackle', 'snare', 'storm'].indexOf(kind) });
    return true;
  }

  aimAt(p: P, yaw: number, pitch: number, skip: string): string { return aim(this.state.players, p, yaw, pitch, skip); }
  private throwDisc(p: Racer, c: Cmd) {
    const s = this.make.shot(), cp = Math.cos(c.pitch), yaw = c.yaw; s.id = 's' + ++this.seq; s.owner = p.id;
    s.target = this.aimAt(p, yaw, c.pitch, p.id);
    s.x = p.x + Math.sin(yaw) * 0.8; s.y = p.y + 1.2; s.z = p.z + Math.cos(yaw) * 0.8;
    const pitch = s.target ? c.pitch : Math.max(-0.05, c.pitch), v = T.discSpeed; s.vx = Math.sin(yaw) * Math.cos(pitch) * v; s.vy = Math.sin(pitch) * v; s.vz = Math.cos(yaw) * cp * v; s.life = 80;
    this.state.shots.set(s.id, s); this.send({ t: 'disc', id: p.id });
  }
  private use(p: Racer, item: number) {
    p.item = 0;
    if (item === I.OVERDRIVE) { p.over = 4 * HZ; p.slow = 0; p.dashN = T.dashMax; this.send({ t: 'over', id: p.id }); }
    if (item === I.SNARE) {
      const t = this.make.trap(), v = Math.hypot(p.vx, p.vz) || 1; t.id = 't' + ++this.seq; t.owner = p.id; t.life = 25 * HZ;
      t.x = p.x - p.vx / v * 1.6; t.z = p.z - p.vz / v * 1.6; t.y = p.y; this.state.traps.set(t.id, t); this.send({ t: 'trap', id: p.id });
    }
    if (item === I.STORM) {
      const me = progress(p); this.send({ t: 'storm', id: p.id });
      this.state.players.forEach(q => { if (q !== p && progress(q) > me) this.hit(q, p.id, 'storm', 0, 0); });
    }
    if (item === I.SWAP) {
      const me = progress(p); let q: Racer | null = null, gap = 1e9;
      this.state.players.forEach(o => { const g = progress(o) - me; if (o !== p && !o.fin && !o.freeze && g > 0 && g < gap) { gap = g; q = o; } });
      if (!q) { p.item = item; return; }
      const o = q as Racer;
      for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'leg', 'safe', 'lap']) { const v = p[k]; p[k] = o[k]; o[k] = v; }
      for (const r of [p, o]) { r.hook = -1; r.dashT = r.slamT = r.climbT = r.wallT = 0; r.mode = M.AIR; r.grounded = false; r.airJumps = 1; r.guard = 45; }
      this.send({ t: 'swap', id: p.id, by: o.id, x: p.x, y: p.y, z: p.z });
    }
  }
  private roll(p: Racer): number {
    // The further back, the wilder.
    const back = (p.place - 1) / Math.max(1, this.state.players.size - 1), r = this.rnd();
    if (p.place === 1) return r < 0.75 ? I.SNARE : I.OVERDRIVE;
    if (back > 0.55 && r < 0.2) return I.STORM;
    return r < 0.48 ? I.SWAP : r < 0.8 ? I.OVERDRIVE : I.SNARE;
  }

  /** One step of everything that is not a human's own movement. */
  tick() {
    const S = this.state; this.tickN++;
    if (S.phase === PH.RACE) S.clock++; else S.clock--;
    if (S.phase === PH.WARM && S.clock <= 0) this.phase(PH.COUNT, 4 * HZ);
    else if (S.phase === PH.COUNT && S.clock <= 0) { this.pre = {}; this.phase(PH.RACE, 0); }
    else if (S.phase === PH.DONE && S.clock <= 0) this.phase(PH.COUNT, 4 * HZ);
    else if (S.phase === PH.RACE) {
      let running = 0; S.players.forEach(p => { if (!p.fin) running++; });
      if (!running || (this.left && --this.left === 0) || S.clock > 12 * 60 * HZ) { this.rank(true); this.phase(PH.DONE, 14 * HZ); }
    }
    this.bots.forEach((b, id) => { const p = S.players.get(id)!; this.apply(p, b.think(p, this)); });
    if (this.tickN % 6 === 0) this.rank();

    S.players.forEach(p => {
      if (p.fin || p.stun || p.freeze) return;
      for (let i = 0; i < crates.length; i++) {
        const c = crates[i]; if (S.crates[i] || Math.abs(c.x - p.x) > 1.5 || Math.abs(c.z - p.z) > 1.5 || Math.abs(c.y - p.y - 0.9) > 1.8) continue;
        S.crates[i] = 1; this.crateAt[i] = this.tickN + CRATE_BACK; if (!p.item) p.item = this.roll(p); this.send({ t: 'crate', id: p.id, x: c.x, y: c.y, z: c.z });
      }
    });
    for (let i = 0; i < crates.length; i++) if (S.crates[i] && this.tickN >= (this.crateAt[i] ?? 0)) S.crates[i] = 0;
    const gone: string[] = [];
    S.traps.forEach(t => {
      if (--t.life <= 0) { gone.push(t.id); return; }
      S.players.forEach(p => { if (!gone.includes(t.id) && (p.id !== t.owner || t.life < 24 * HZ) && Math.hypot(p.x - t.x, p.z - t.z) < 1.5 && Math.abs(p.y - t.y) < 1.2 && !p.freeze) { this.hit(p, t.owner, 'snare', 0, 0); gone.push(t.id); } });
    });
    gone.forEach(id => S.traps.delete(id)); gone.length = 0;
    S.shots.forEach(s => { if (this.fly(s)) gone.push(s.id); }); gone.forEach(id => S.shots.delete(id));
  }
  private crateAt: number[] = [];
  private fly(s: Shot): boolean {
    s.life--; const q = this.state.players.get(s.target); homing(s, q);
    const x0 = s.x, y0 = s.y, z0 = s.z; s.x += s.vx * DT; s.y += s.vy * DT; s.z += s.vz * DT;
    let done = s.life <= 0;
    this.state.players.forEach(p => { // the whole way of this step, so a fast disc cannot jump through someone
      if (done || p.id === s.owner) return;
      const ax = s.x - x0, ay = s.y - y0, az = s.z - z0, u = Math.max(0, Math.min(1, ((p.x - x0) * ax + (p.y + 0.9 - y0) * ay + (p.z - z0) * az) / (ax * ax + ay * ay + az * az)));
      const dx = x0 + ax * u - p.x, dy = (y0 + ay * u - p.y - 0.9) * 0.7, dz = z0 + az * u - p.z;
      if (dx * dx + dy * dy + dz * dz < 0.95) { const v = Math.hypot(s.vx, s.vz) || 1; if (this.hit(p, s.owner, 'disc', s.vx / v, s.vz / v) || p.over || p.guard) done = true; }
    });
    if (!done) for (const b of near(s.x, s.z)) if (ball(b, s.x, s.y, s.z, 0.1)) { done = true; this.send({ t: 'clank', x: s.x, y: s.y, z: s.z }); break; }
    return done;
  }
  rank(final = false) {
    this.front = 0; this.state.players.forEach(p => { if (!p.bot) this.front = Math.max(this.front, progress(p)); });
    const list: Racer[] = []; this.state.players.forEach(p => list.push(p));
    list.sort((a, b) => (a.fin && b.fin ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : progress(b) - progress(a)));
    list.forEach((p, i) => { if (p.place !== i + 1 && !(p.fin && !final)) p.place = i + 1; });
  }
}

/** Bends a disc towards its target: this is what makes up for the delay between two screens. */
export function homing(s: { x: number; y: number; z: number; vx: number; vy: number; vz: number }, q: { x: number; y: number; z: number } | undefined, rate = 3.2) {
  if (!q) return; const x = q.x - s.x, y = q.y + 0.9 - s.y, z = q.z - s.z, d = Math.hypot(x, y, z) || 1, v = Math.hypot(s.vx, s.vy, s.vz);
  if (x * s.vx + y * s.vy + z * s.vz < 0) return;
  const f = Math.min(1, rate * DT); s.vx += (x / d * v - s.vx) * f; s.vy += (y / d * v - s.vy) * f; s.vz += (z / d * v - s.vz) * f;
  const w = v / Math.hypot(s.vx, s.vy, s.vz); s.vx *= w; s.vy *= w; s.vz *= w;
}
/** Who the aim is on: the racer closest to the middle of the view, up to 48 m away. */
export function aim(players: { forEach(f: (p: any, id: string) => void): void }, p: { x: number; y: number; z: number }, yaw: number, pitch: number, skip: string): string {
  const dx = Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = Math.cos(yaw) * Math.cos(pitch); let best = '', score = 0.93;
  players.forEach((q, id) => {
    if (id === skip || q.fin) return; const x = q.x - p.x, y = (q.y - p.y) * 0.6, z = q.z - p.z, d = Math.hypot(x, y, z); if (d > 48 || d < 1) return;
    const c = (x * dx + y * dy * 0.4 + z * dz) / d - d * 0.0006; if (c > score) { score = c; best = id; }
  });
  return best;
}
