// What travels over the network. Same field names as the plain objects the rules use.
import { schema, t } from '@colyseus/schema';
import { blank } from './sim.ts';
const f = 'float32', b = 'uint8', w = 'uint16';
const types: Record<string, string> = {
  x: f, y: f, z: f, vx: f, vy: f, vz: f, yaw: f, pitch: f, mode: b, grounded: 'boolean', btn: b, coyote: b, buf: b, airJumps: b,
  wnx: f, wnz: f, wallT: b, wallCd: b, climbY: f, climbT: b, dashT: b, dashN: b, dashR: b, ddx: f, ddz: f, slideCd: b,
  hook: 'int8', rope: f, hookCd: b, slamT: b, slamCd: w, discCd: b, stun: b, slow: b, guard: b, over: w, freeze: w,
  leg: b, safe: b, lap: b, item: b,
};
const field = (n: string) => (t as any)[n]();
const sim: any = {}; for (const k in types) sim[k] = field(types[k]);
/** The fields the movement rules read and write: what the browser predicts for its own runner. */
export const SIM_FIELDS = Object.keys(types);
{ const extra = Object.keys(blank()).filter(k => k !== 'run' && !(k in types)); if (extra.length) throw new Error('Not on the wire: ' + extra); }
export const RacerS: any = schema({ ...sim, id: t.string(), name: t.string(), look: t.uint8(), bot: t.boolean(), place: t.uint8(), fin: t.uint16(), best: t.uint16(), away: t.boolean() }, 'Racer');
export const ShotS: any = schema({ id: t.string(), owner: t.string(), target: t.string(), x: t.float32(), y: t.float32(), z: t.float32(), vx: t.float32(), vy: t.float32(), vz: t.float32() }, 'Shot');
export const TrapS: any = schema({ id: t.string(), owner: t.string(), x: t.float32(), y: t.float32(), z: t.float32() }, 'Trap');
export const StateS: any = schema({
  phase: t.uint8(), clock: t.uint16(), laps: t.uint8(), players: t.map(RacerS), shots: t.map(ShotS), traps: t.map(TrapS), crates: t.array('uint8'),
}, 'Race');
export const InputS: any = schema({ mx: t.int8(), my: t.int8(), yaw: t.float32(), pitch: t.float32(), btn: t.uint8() }, 'Input');
const c = { mx: 0, my: 0, yaw: 0, pitch: 0, btn: 0 };
export function decode(i: any) { c.mx = i.mx / 100; c.my = i.my / 100; c.yaw = i.yaw; c.pitch = i.pitch; c.btn = i.btn; return c; }
export function makeRacer(): any { const r = new RacerS(), z = blank(); for (const k of SIM_FIELDS) r[k] = z[k]; r.away = false; return r; }
