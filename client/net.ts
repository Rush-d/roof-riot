import { Client, Predict } from '@colyseus/sdk';
import { StateS, InputS, SIM_FIELDS, decode } from '../shared/schema.ts';
import { step, clearEv, Cmd, HZ, P } from '../shared/sim.ts';
import type { GameEvent } from '../shared/match.ts';
import { Session, Pose, PREDICTED, own } from './session.ts';

export const DELAY = 100; // other runners are drawn this many ms in the past, so their movement stays smooth
export class NetSession implements Session {
  online = true; lost = false; events: GameEvent[] = []; meId: string; private rec: any; private predict: any; private input: any; steps = 0;
  static async join(url: string, name: string, code: string, extra: any = {}) {
    const room = await new Client(url).joinOrCreate('race', { name, code, ...extra }, StateS as any);
    if (!(room.state as any)?.players?.get(room.sessionId)) await new Promise<void>((ok, no) => {
      const t = setTimeout(() => no(new Error('no state')), 8000); const f = () => { if ((room.state as any).players?.get(room.sessionId)) { clearTimeout(t); ok(); } }; room.onStateChange(f); });
    return new NetSession(room, extra);
  }
  constructor(public room: any, extra: any = {}) {
    this.meId = room.sessionId;
    this.predict = Predict.get(room, { mode: 'lerp', delay: DELAY });
    this.predict.attachAll('players', { mode: 'lerp', fields: ['x', 'y', 'z'], snap: 7 });
    this.predict.attachAll('players', { mode: 'lerp', fields: ['yaw'], angle: true });
    this.predict.attachAll('shots', { mode: 'extrapolate', fields: ['x', 'y', 'z'] });
    this.input = room.input({ type: InputS });
    this.rec = this.predict.reconciler(room.state.players.get(this.meId), {
      input: this.input, fields: SIM_FIELDS, smoothMs: 70, snap: 5, ...(extra.diag ? { warnOnDivergence: 0.5 } : {}),
      step: (ctx: any, s: P, i: any) => { clearEv(); step(s, decode(i)); if (!ctx.isReplay) own(this.events, this.meId); },
    });
    room.onMessage('e', (l: GameEvent[]) => { for (const e of l) if (!(e.id === this.meId && PREDICTED.has(e.t))) this.events.push(e); });
    room.onMessage('pong', () => {});
    room.onDrop?.(() => { this.lost = true; }); room.onReconnect?.(() => { this.lost = false; }); room.onLeave(() => { this.lost = true; this.onclose?.(); });
  }
  onclose?: () => void;
  get state() { return this.room.state; }
  me() { return this.rec.state; } meta() { return this.room.state.players.get(this.meId); }
  frame(now: number, sample: () => Cmd) {
    const n = Math.min(12, this.predict.tick(now)), d = this.input.data;
    for (let i = 0; i < n; i++) { const c = sample(); d.mx = Math.round(c.mx * 100); d.my = Math.round(c.my * 100); d.yaw = c.yaw; d.pitch = c.pitch; d.btn = c.btn; if (this.input.send()) this.steps++; }
  }
  pose(id: string, out: Pose) { const p = this.room.state.players.get(id); if (!p) return; const v = this.predict; out.x = v.value(p, 'x'); out.y = v.value(p, 'y'); out.z = v.value(p, 'z'); out.yaw = id === this.meId ? this.rec.state.yaw : v.value(p, 'yaw'); }
  shot(s: any, out: Pose) { out.x = this.predict.value(s, 'x'); out.y = this.predict.value(s, 'y'); out.z = this.predict.value(s, 'z'); }
  ping() { return Math.round(this.room.clock?.smoothedRtt?.() ?? 0); } drift() { return this.rec.drift?.ema ?? 0; } get rtdrift() { return this.rec.drift; }
  close() { this.room.leave(); }
}
