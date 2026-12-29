// What travels between the captain's device and the others, packed small.
// Your own runner arrives in full precision, so repeating your last inputs on top gives the very same place. Everyone else is rounded.
import { P, Cmd, blank } from './sim.ts'; import type { State } from './match.ts';

const F64 = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch', 'wnx', 'wnz', 'climbY', 'ddx', 'ddz', 'rope'];
const INT = ['btn', 'mode', 'coyote', 'buf', 'airJumps', 'wallT', 'wallCd', 'climbT', 'dashT', 'dashN', 'dashR', 'slideCd', 'hook', 'hookCd', 'slamT', 'slamCd', 'discCd', 'stun', 'slow', 'guard', 'over', 'freeze', 'leg', 'safe', 'lap', 'item'];
{ const all = new Set([...F64, ...INT, 'grounded', 'run']), miss = Object.keys(blank()).filter(k => !all.has(k)); if (miss.length) throw new Error('Not on the wire: ' + miss); }
export const SNAP = 1, INPUT = 2;
const buf = new ArrayBuffer(8192), d = new DataView(buf); let o = 0;
const u8 = (v: number) => { d.setUint8(o, v); o++; }, i8 = (v: number) => { d.setInt8(o, v); o++; }, u16 = (v: number) => { d.setUint16(o, Math.max(0, Math.min(65535, v))); o += 2; }, i16 = (v: number) => { d.setInt16(o, Math.max(-32768, Math.min(32767, Math.round(v)))); o += 2; }, u32 = (v: number) => { d.setUint32(o, v); o += 4; }, f32 = (v: number) => { d.setFloat32(o, v); o += 4; }, f64 = (v: number) => { d.setFloat64(o, v); o += 8; };
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), num = (id: string) => +id.slice(1);

/** One picture of the race for one guest. `nums` gives every racer a short number, the names travel separately. */
export function packSnap(s: State & { laps: number }, tick: number, ack: number, meId: string, nums: Map<string, number>): ArrayBuffer {
  o = 0; u8(SNAP); u32(tick); u32(ack); u8(s.phase); u16(s.clock); u8(s.laps);
  const me = s.players.get(meId)!; for (const k of F64) f64(me[k]); for (const k of INT) i16(me[k]); u8(me.grounded ? 1 : 0);
  u8(s.players.size); s.players.forEach((p, id) => {
    u8(nums.get(id)!); f32(p.x); f32(p.y); f32(p.z); i16(p.vx * 100); i16(p.vy * 100); i16(p.vz * 100); i16(turn(p.yaw) * 10000); i8(Math.round(p.wnx * 100)); i8(Math.round(p.wnz * 100));
    u8(p.mode | (p.grounded ? 128 : 0)); i8(p.hook); u8(p.stun); u8(p.slow); u8(p.guard); u16(p.over); u16(p.freeze); u8(p.lap); u8(p.leg); u8(p.place); u8(p.item); u16(p.fin); u16(p.best);
  });
  let bits = 0; u8(s.crates.length); s.crates.forEach((c, i) => { if (c) bits |= 1 << (i % 8); if (i % 8 === 7 || i === s.crates.length - 1) { u8(bits); bits = 0; } });
  u8(Math.min(30, s.shots.size)); let n = 0; s.shots.forEach(q => { if (n++ >= 30) return; u32(num(q.id)); u8(nums.get(q.owner) ?? 0); f32(q.x); f32(q.y); f32(q.z); f32(q.vx); f32(q.vy); f32(q.vz); });
  u8(Math.min(60, s.traps.size)); n = 0; s.traps.forEach(q => { if (n++ >= 60) return; u32(num(q.id)); f32(q.x); f32(q.y); f32(q.z); });
  return buf.slice(0, o);
}
export interface Snap { tick: number; ack: number; phase: number; clock: number; laps: number; me: any; players: any[]; crates: number[]; shots: any[]; traps: any[] }
export function readSnap(b: ArrayBuffer): Snap {
  const v = new DataView(b); let i = 1; const U8 = () => v.getUint8(i++), I8 = () => v.getInt8(i++), U16 = () => { i += 2; return v.getUint16(i - 2); }, I16 = () => { i += 2; return v.getInt16(i - 2); }, U32 = () => { i += 4; return v.getUint32(i - 4); }, F32 = () => { i += 4; return v.getFloat32(i - 4); }, F = () => { i += 8; return v.getFloat64(i - 8); };
  const s: Snap = { tick: U32(), ack: U32(), phase: U8(), clock: U16(), laps: U8(), me: {}, players: [], crates: [], shots: [], traps: [] };
  for (const k of F64) s.me[k] = F(); for (const k of INT) s.me[k] = I16(); s.me.grounded = !!U8();
  for (let n = U8(); n > 0; n--) { const p: any = { num: U8(), x: F32(), y: F32(), z: F32(), vx: I16() / 100, vy: I16() / 100, vz: I16() / 100, yaw: I16() / 10000, wnx: I8() / 100, wnz: I8() / 100 }, m = U8(); p.mode = m & 127; p.grounded = m > 127; p.hook = I8(); p.stun = U8(); p.slow = U8(); p.guard = U8(); p.over = U16(); p.freeze = U16(); p.lap = U8(); p.leg = U8(); p.place = U8(); p.item = U8(); p.fin = U16(); p.best = U16(); s.players.push(p); }
  const c = U8(); for (let k = 0, x = 0; k < c; k++) { if (k % 8 === 0) x = U8(); s.crates.push(x >> (k % 8) & 1); }
  for (let n = U8(); n > 0; n--) s.shots.push({ id: 's' + U32(), num: U8(), x: F32(), y: F32(), z: F32(), vx: F32(), vy: F32(), vz: F32() });
  for (let n = U8(); n > 0; n--) s.traps.push({ id: 't' + U32(), x: F32(), y: F32(), z: F32() });
  return s;
}
export interface Numbered { seq: number; c: Cmd }
/** Rounds an input the way the wire does, so both sides compute with the same numbers. */
export const round = (c: Cmd): Cmd => ({ mx: Math.round(c.mx * 100) / 100, my: Math.round(c.my * 100) / 100, yaw: Math.fround(c.yaw), pitch: Math.fround(c.pitch), btn: c.btn });
/** The last few inputs again in every packet: a lost packet then costs nothing. */
export function packInput(l: Numbered[]): ArrayBuffer { o = 0; u8(INPUT); u32(l[0].seq); u8(l.length); for (const { c } of l) { i8(Math.round(c.mx * 100)); i8(Math.round(c.my * 100)); f32(c.yaw); f32(c.pitch); u8(c.btn); } return buf.slice(0, o); }
const fin = (v: number, a: number, b: number) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : 0);
export function readInput(b: ArrayBuffer): Numbered[] {
  const v = new DataView(b), first = v.getUint32(1), n = v.getUint8(5), out: Numbered[] = [];
  for (let k = 0, i = 6; k < n; k++, i += 11) out.push({ seq: first + k, c: { mx: fin(v.getInt8(i) / 100, -1, 1), my: fin(v.getInt8(i + 1) / 100, -1, 1), yaw: fin(v.getFloat32(i + 2), -1e4, 1e4), pitch: fin(v.getFloat32(i + 6), -1.4, 1.4), btn: v.getUint8(i + 10) & 127 } });
  return out;
}
export type { P };
