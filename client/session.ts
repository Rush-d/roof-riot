// Where the race comes from: the rules running right here. net.ts adds friends to that.
import { P, Cmd, step, ev, clearEv, blank, HZ, DT, LAPS } from '../shared/sim.ts';
import { Match, State, Racer, GameEvent, PH } from '../shared/match.ts';

export interface Pose { x: number; y: number; z: number; yaw: number }
export interface Session {
  meId: string; state: State & { laps: number }; online: boolean;
  /** Own runner, already including the inputs the captain has not answered yet. */
  me(): P | undefined; meta(): Racer | undefined;
  frame(now: number, sample: () => Cmd): void;
  pose(id: string, out: Pose): void;
  shot(s: any, out: Pose): void;
  events: GameEvent[]; ping(): number; drift(): number; close(): void; lost: boolean; room: string; captain: boolean;
}
export const own = (list: GameEvent[], id: string) => { // what my own runner just did, without waiting for the captain
  if (ev.jump) list.push({ t: 'jump', id, v: ev.jump }); if (ev.dash) list.push({ t: 'dash', id }); if (ev.land > 4) list.push({ t: 'land', id, v: ev.land });
  if (ev.bounce) list.push({ t: 'bounce', id }); if (ev.boost) list.push({ t: 'boost', id }); if (ev.hook) list.push({ t: 'hook', id });
  if (ev.fell) list.push({ t: 'fell', id }); if (ev.disc) list.push({ t: 'disc', id }); if (ev.slide) list.push({ t: 'slide', id });
};
const PREDICTED = new Set(['jump', 'dash', 'land', 'bounce', 'boost', 'hook', 'fell', 'disc']);

export class LocalSession implements Session {
  meId = 'me'; online = false; lost = false; room = ''; captain = true; events: GameEvent[] = []; state: any; match: Match;
  protected last = 0; protected owed = 0; private prev = new Map<string, Pose>();
  protected tap(_e: GameEvent) {} protected before() {} protected after() {}
  constructor(name: string, laps = LAPS, field = 11) {
    this.state = { phase: PH.WARM, clock: HZ, laps, players: new Map(), shots: new Map(), traps: new Map(), crates: [] };
    this.match = new Match(this.state, { racer: () => blank() as any, shot: () => ({}) as any, trap: () => ({}) as any }, e => { this.tap(e); if (!(e.id === 'me' && PREDICTED.has(e.t))) this.events.push(e); }, field, laps, (Math.random() * 2 ** 32) >>> 0);
    this.match.join('me', name); this.state.clock = 2;
  }
  me() { return this.state.players.get('me'); } meta() { return this.state.players.get('me'); }
  frame(now: number, sample: () => Cmd) {
    const dt = this.last ? Math.min(0.12, (now - this.last) / 1000) : 0; this.last = now; this.owed += dt;
    while (this.owed >= DT) {
      this.owed -= DT;
      this.state.players.forEach((p: any, id: string) => { let o = this.prev.get(id); if (!o) this.prev.set(id, o = { x: 0, y: 0, z: 0, yaw: 0 }); o.x = p.x; o.y = p.y; o.z = p.z; o.yaw = p.yaw; });
      const p = this.me(); this.match.apply(p, sample()); own(this.events, 'me'); this.before(); this.match.tick(); this.after();
    }
  }
  pose(id: string, out: Pose) {
    const p = this.state.players.get(id), o = this.prev.get(id), a = this.owed / DT; if (!p) return;
    if (!o || Math.abs(p.x - o.x) + Math.abs(p.y - o.y) + Math.abs(p.z - o.z) > 4) { out.x = p.x; out.y = p.y; out.z = p.z; out.yaw = p.yaw; return; }
    out.x = o.x + (p.x - o.x) * a; out.y = o.y + (p.y - o.y) * a; out.z = o.z + (p.z - o.z) * a; out.yaw = p.yaw;
  }
  shot(s: any, out: Pose) { out.x = s.x + s.vx * this.owed; out.y = s.y + s.vy * this.owed; out.z = s.z + s.vz * this.owed; }
  ping() { return 0; } drift() { return 0; } close() {}
}
export { PREDICTED };
