// Racing together. One device, the captain's, runs the race; the others send their inputs and get pictures of it back.
// This file knows nothing about WebRTC: it talks through Links, so tools/net.ts can test it with any delay and loss.
import { step, clearEv, blank, Cmd, HZ, DT, P } from '../shared/sim.ts'; import { PH, GameEvent } from '../shared/match.ts';
import { packSnap, readSnap, packInput, readInput, round, Numbered, Snap } from '../shared/wire.ts';
import { LocalSession, Session, Pose, PREDICTED, own } from './session.ts';

/** send: arrives for sure and in order. fast: newest first, may get lost. */
export interface Link { send(m: any): void; fast(b: ArrayBuffer): void; close(): void; onmsg: (m: any) => void; onfast: (b: ArrayBuffer) => void; onclose: () => void }
export const DELAY = 100; // others are drawn this many ms in the past, so their movement stays smooth
const SILENT = 5000, KEEP = 15000;
interface Guest { link: Link | null; id: string; key: string; q: Numbered[]; got: number; ack: number; credit: number; seen: number }

export class HostSession extends LocalSession {
  online = true; guests: Guest[] = []; hold = true; private out: GameEvent[] = []; private nums = new Map<string, number>(); private num = 0; private who = ''; private n = 0; private count = 0; sent = 0;
  onsleep?: () => void; onend?: () => void;
  constructor(name: string, public room: string, laps?: number, field?: number, private clock = () => performance.now()) { super(name, laps, field); }
  protected tap(e: GameEvent) { this.out?.push(e); }
  /** Somebody knocks. With a key we know, they get their runner back. */
  add(link: Link, name: string, key: string) {
    let g = this.guests.find(q => q.key === key);
    if (g) { const old = g.link; g.link = null; old?.close(); g.q = []; g.got = g.ack = 0; g.credit = 0; }
    else { const id = 'p' + ++this.count; if (!this.match.join(id, name)) { link.send({ t: 'full' }); setTimeout(() => link.close(), 400); return; } g = { link: null, id, key, q: [], got: 0, ack: 0, credit: 0, seen: 0 }; this.guests.push(g); }
    const me = g; g.link = link; g.seen = this.clock();
    link.onfast = b => { try { me.seen = this.clock(); for (const i of readInput(b)) if (i.seq > me.got) { me.got = i.seq; me.q.push(i); } if (me.q.length > 40) me.q.splice(0, me.q.length - 40); } catch {} };
    link.onmsg = m => { me.seen = this.clock(); if (m?.t === 'ping') link.send({ t: 'pong', at: m.at }); if (m?.t === 'bye') this.gone(me); };
    link.onclose = () => { if (me.link === link) { me.link = null; me.seen = this.clock(); } };
    this.roster(); link.send({ t: 'hi', id: g.id, r: this.list(), order: this.order() });
  }
  private gone(g: Guest) { const l = g.link; g.link = null; l?.close(); this.guests = this.guests.filter(q => q !== g); this.match.leave(g.id); }
  private order() { return this.guests.map(g => g.id); }
  private list() { const l: any[] = []; this.state.players.forEach((p: any, id: string) => l.push([this.nums.get(id), id, p.name, p.look, p.bot])); return l; }
  private roster() {
    let k = ''; this.state.players.forEach((_: any, id: string) => { k += id + ' '; if (!this.nums.has(id)) { do this.num = this.num % 255 + 1; while ([...this.nums.values()].includes(this.num)); this.nums.set(id, this.num); } });
    if (k === this.who) return; this.who = k; for (const id of [...this.nums.keys()]) if (!this.state.players.has(id)) this.nums.delete(id);
    for (const g of this.guests) g.link?.send({ t: 'who', r: this.list(), order: this.order() });
  }
  protected before() {
    if (this.hold && this.state.phase === PH.WARM) this.state.clock = 60000;
    for (const g of this.guests) {
      const p = this.state.players.get(g.id); if (!p) continue;
      // One step per 1/60 s. Late inputs may catch up, a waiting pile is worked off a little faster, more is not possible.
      g.credit = Math.min(g.credit + (g.q.length > 4 ? 1.15 : 1), 24);
      while (g.credit >= 1 && g.q.length) { const i = g.q.shift()!; this.match.apply(p, i.c); g.ack = i.seq; g.credit--; }
    }
  }
  protected after() {
    if (++this.n % 2) return; const now = this.clock(); this.roster();
    for (const g of [...this.guests]) {
      if (!g.link) { if (now - g.seen > KEEP) this.gone(g); continue; }
      if (now - g.seen > SILENT) { const l = g.link; g.link = null; l.close(); continue; }
      const b = packSnap(this.state, this.n, g.ack, g.id, this.nums); this.sent += b.byteLength; g.link.fast(b); if (this.out.length) g.link.send({ t: 'e', l: this.out });
    }
    this.out = [];
  }
  start() { this.hold = false; if (this.state.phase === PH.WARM) this.state.clock = 1; }
  frame(now: number, sample: () => Cmd) {
    const gap = this.last ? now - this.last : 0; // this device was asleep: the others have moved on
    if (gap > SILENT + 1000 && this.guests.length) { this.last = now; this.onsleep?.(); return; }
    super.frame(now, sample);
  }
  close() { for (const g of this.guests) g.link?.send({ t: 'bye' }); this.onend?.(); }
}

export class GuestSession implements Session {
  online = true; lost = false; captain = false; events: GameEvent[] = []; state: any = { phase: 0, clock: 0, laps: 3, players: new Map(), shots: new Map(), traps: new Map(), crates: [] };
  meId = ''; order: string[] = []; ready: Promise<void>; onlost?: (bye: boolean) => void; bytes = 0; corr = 0; fixes = 0;
  private ok!: () => void; private no!: (e: Error) => void; private p: P | null = null; private seq = 0; private pending: Numbered[] = []; private tick = 0; private ack = 0; private names = new Map<number, string>();
  private track = new Map<string, { t: number; x: number; y: number; z: number; yaw: number }[]>(); private off = 1e12; private seen: number; private last = 0; private owed = 0; private old = { x: 0, y: 0, z: 0 }; private e = { x: 0, y: 0, z: 0 }; private rtt = 0; private pinged = 0; private over = false; private now = 0; private shotAt = 0;
  constructor(public link: Link, public room: string, public gen = 0, private clock = () => performance.now()) {
    this.seen = clock(); this.ready = new Promise((ok, no) => { this.ok = ok; this.no = no; });
    link.onmsg = m => this.msg(m); link.onfast = b => { try { this.snap(readSnap(b), b.byteLength); } catch (e) { console.error(e); } }; link.onclose = () => this.end(false); link.send({ t: 'in' });
  }
  private end(bye: boolean) { if (this.over) return; this.over = true; this.lost = true; this.no(new Error('closed')); this.link.close(); this.onlost?.(bye); }
  private msg(m: any) {
    this.seen = this.clock(); if (!m || this.over) return;
    if (m.t === 'full') { this.over = true; this.no(new Error('full')); this.link.close(); }
    if (m.t === 'hi') this.meId = m.id;
    if (m.t === 'hi' || m.t === 'who') { this.order = m.order; const here = new Set<string>(); this.names.clear(); for (const [n, id, name, look, bot] of m.r) { here.add(id); this.names.set(n, id); if (!this.state.players.has(id)) this.state.players.set(id, { ...blank(), id, name: String(name), look: look % 11, bot, place: 1, fin: 0, best: 0 }); } for (const id of [...this.state.players.keys()]) if (!here.has(id)) { this.state.players.delete(id); this.track.delete(id); } }
    if (m.t === 'e') for (const e of m.l) if (!(e.id === this.meId && PREDICTED.has(e.t))) this.events.push(e);
    if (m.t === 'pong') this.rtt = this.clock() - m.at; if (m.t === 'bye') this.end(true);
  }
  private snap(s: Snap, size: number) {
    this.seen = this.clock(); this.bytes += size; if (s.tick <= this.tick || !this.meId || this.over) return; this.tick = s.tick; const S = this.state, t = s.tick * 1000 / HZ, o = this.seen - t;
    this.off = o < this.off || o - this.off > 1000 ? o : this.off + Math.min(.5, (o - this.off) * .02); // fastest recent packet sets the clock
    S.phase = s.phase; S.clock = s.clock; S.laps = s.laps; S.crates = s.crates;
    for (const q of s.players) { const id = this.names.get(q.num), p = id && S.players.get(id); if (!p) continue; Object.assign(p, q); let l = this.track.get(id); if (!l) this.track.set(id, l = []); l.push({ t, x: q.x, y: q.y, z: q.z, yaw: q.yaw }); if (l.length > 24) l.shift(); }
    S.shots.clear(); for (const q of s.shots) { q.owner = this.names.get(q.num) ?? ''; S.shots.set(q.id, q); } this.shotAt = this.seen; S.traps.clear(); for (const q of s.traps) S.traps.set(q.id, q);
    this.fix(s); this.ok();
  }
  /** The captain's word on my runner, plus everything I pressed since. */
  private fix(s: Snap) {
    if (s.ack < this.ack) return; this.ack = s.ack; while (this.pending.length && this.pending[0].seq <= s.ack) this.pending.shift();
    const n = Object.assign(blank(), s.me) as P, was = this.p; for (const i of this.pending) { clearEv(); step(n, i.c); } this.p = n;
    if (!was) { this.old = { x: n.x, y: n.y, z: n.z }; return; }
    const x = was.x - n.x, y = was.y - n.y, z = was.z - n.z, d = Math.hypot(x, y, z); if (d < 1e-6) return;
    this.corr = d; this.fixes++; if (d > 5) { this.e.x = this.e.y = this.e.z = 0; this.old = { x: n.x, y: n.y, z: n.z }; return; }
    this.e.x += x; this.e.y += y; this.e.z += z; this.old.x -= x; this.old.y -= y; this.old.z -= z; // picture stays put, then glides over
  }
  me() { return this.p ?? undefined; } meta() { return this.p ? this.state.players.get(this.meId) : undefined; }
  frame(now: number, sample: () => Cmd) {
    const real = this.last ? now - this.last : 0; this.last = now; this.now = this.clock(); if (!this.p || this.over) return; if (real > 3000) this.seen = this.now;
    this.lost = this.now - this.seen > 1500; if (this.now - this.seen > SILENT) return this.end(false);
    if (this.now - this.pinged > 1000) { this.pinged = this.now; this.link.send({ t: 'ping', at: this.now }); }
    const k = Math.exp(-real / 70); this.e.x *= k; this.e.y *= k; this.e.z *= k;
    if (this.pending.length > 90) { this.owed = 0; this.link.fast(packInput(this.pending.slice(-20))); return; } // no answer for 1.5 s: wait
    this.owed += Math.min(.25, real / 1000); let sent = false;
    while (this.owed >= DT) { this.owed -= DT; const c = round(sample()), p = this.p; this.old.x = p.x; this.old.y = p.y; this.old.z = p.z; clearEv(); step(p, c); own(this.events, this.meId); this.pending.push({ seq: ++this.seq, c }); sent = true; }
    if (sent) this.link.fast(packInput(this.pending.slice(-20)));
  }
  pose(id: string, out: Pose) {
    if (id === this.meId && this.p) { const p = this.p, o = this.old, a = this.owed / DT, far = Math.abs(p.x - o.x) + Math.abs(p.y - o.y) + Math.abs(p.z - o.z) > 4; out.x = (far ? p.x : o.x + (p.x - o.x) * a) + this.e.x; out.y = (far ? p.y : o.y + (p.y - o.y) * a) + this.e.y; out.z = (far ? p.z : o.z + (p.z - o.z) * a) + this.e.z; out.yaw = p.yaw; return; }
    const l = this.track.get(id); if (!l?.length) return; const t = this.now - this.off - DELAY; let i = l.length - 1; while (i > 0 && l[i].t > t) i--; const a = l[i], b = l[i + 1];
    if (!b || t <= a.t || Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 7) { const q = b && t > a.t ? b : a; out.x = q.x; out.y = q.y; out.z = q.z; out.yaw = q.yaw; return; }
    const f = Math.min(1, (t - a.t) / (b.t - a.t)); out.x = a.x + (b.x - a.x) * f; out.y = a.y + (b.y - a.y) * f; out.z = a.z + (b.z - a.z) * f; out.yaw = a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * f;
  }
  shot(s: any, out: Pose) { const t = Math.min(.15, (this.now - this.shotAt) / 1000); out.x = s.x + s.vx * t; out.y = s.y + s.vy * t; out.z = s.z + s.vz * t; }
  ping() { return Math.round(this.rtt); } drift() { return this.corr; } get waiting() { return this.pending.length; }
  close() { if (this.over) return; this.over = true; this.link.send({ t: 'bye' }); setTimeout(() => this.link.close(), 300); }
}
