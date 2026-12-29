// The runners: real people with recorded motions (CC0, Quaternius). One file holds all of them, see tools/assets/people.mjs.
// Every bone rests unturned, so one set of motions fits every body.
import * as THREE from 'three';
import { M } from '../shared/sim.ts';

export const LOOKS = [ // colour on the name tag, the map and the trail
  { suit: '#8b5cf6', trim: '#d9c8ff', name: 'Hoodie' }, { suit: '#e0218a', trim: '#ffb3dd', name: 'Punk' }, { suit: '#ff8a1f', trim: '#ffe08a', name: 'Builder' },
  { suit: '#19b5d8', trim: '#c4f5ff', name: 'Racer' }, { suit: '#ef3340', trim: '#ffc2c2', name: 'Mohawk' }, { suit: '#b87333', trim: '#ffdcae', name: 'Hood' },
  { suit: '#f2d13c', trim: '#fff6c4', name: 'Beach' }, { suit: '#4b5a78', trim: '#cfdcff', name: 'Suit' }, { suit: '#f5f1e6', trim: '#ffffff', name: 'Blonde' },
  { suit: '#ff5a3c', trim: '#ffd2c4', name: 'Astronaut' }, { suit: '#37c871', trim: '#c8ffdc', name: 'Witch' },
];
interface Clip { name: string; loop: number; n: number; hz: number; speed: number; rot: Int16Array; hip: Int16Array }
interface Person { geo: THREE.BufferGeometry; joints: number[][] }
let people: Person[] = [], clips: Record<string, Clip> = {}, parent: number[] = [];
const B = { HIPS: 0, SPINE: 1, CHEST: 3, NECK: 4, HEAD: 5, ARM_L: 7, FORE_L: 8, HAND_L: 9, ARM_R: 11, FORE_R: 12, HAND_R: 13, FOOT_L: 16, FOOT_R: 19 }, SCALE = .94;

export async function loadPeople(base: string) {
  const r = await fetch(base + 'models/people.bin'); if (!r.ok) throw new Error('people ' + r.status); let raw = await r.arrayBuffer();
  if (new Uint8Array(raw, 0, 2)[0] === 0x1f) raw = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); // some hosts unpack it already
  const n = new DataView(raw).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), at = 4 + n, get = (T: any, [o, l]: number[]) => new T(raw, at + o, l); parent = h.bones;
  for (const c of h.clips) clips[c.name] = { ...c, rot: get(Int16Array, c.rot), hip: get(Int16Array, c.hip) };
  people = h.people.map((p: any) => { const g = new THREE.BufferGeometry(), pos = get(Int16Array, p.pos) as Int16Array, f = new Float32Array(pos.length); for (let i = 0; i < f.length; i++) f[i] = pos[i] / 12000; const c = get(Uint8Array, p.col) as Uint8Array, col = new Float32Array(c.length), C = new THREE.Color(); for (let i = 0; i < c.length; i += 3) { C.setRGB(c[i] / 255, c[i + 1] / 255, c[i + 2] / 255, THREE.SRGBColorSpace); col[i] = C.r; col[i + 1] = C.g; col[i + 2] = C.b; }
    g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setAttribute('normal', new THREE.BufferAttribute(get(Int8Array, p.nor), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(get(Uint8Array, p.joint), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(get(Uint8Array, p.weight), 4, true)); g.setIndex(new THREE.BufferAttribute(get(Uint16Array, p.index), 1)); return { geo: g, joints: p.joints }; });
}

export const lengths = () => Object.fromEntries(Object.values(clips).map(c => [c.name, (c.n - 1) / c.hz]));
export interface Mood { mode: number; vx: number; vy: number; vz: number; yaw: number; wnx: number; wnz: number; grounded: boolean; stun: number; slow: number; fin: boolean; hx: number; hy: number; hz: number; wait: boolean }
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), RIGHT = new THREE.Vector3(-1, 0, 0), INV = 1 / 32767;
const ease = (k: number) => k * k * (3 - 2 * k);
class Pose { q = new Float32Array(80); hx = 0; hy = 0; hz = 0; copy(p: Pose) { this.q.set(p.q); this.hx = p.hx; this.hy = p.hy; this.hz = p.hz; } }
function sample(c: Clip, t: number, out: Pose) {
  let f = t * c.hz; const last = c.n - 1; if (c.loop) { f %= last; if (f < 0) f += last; } else f = Math.max(0, Math.min(last, f)); const a = Math.min(last, Math.floor(f)), b = Math.min(last, a + 1), k = f - a, A = a * 80, Z = b * 80;
  for (let i = 0; i < 80; i++) out.q[i] = (c.rot[A + i] + (c.rot[Z + i] - c.rot[A + i]) * k) * INV; const h = c.hip; out.hx = (h[a * 3] + (h[b * 3] - h[a * 3]) * k) / 5000; out.hy = (h[a * 3 + 1] + (h[b * 3 + 1] - h[a * 3 + 1]) * k) / 5000; out.hz = (h[a * 3 + 2] + (h[b * 3 + 2] - h[a * 3 + 2]) * k) / 5000;
}
/** Turns by the shorter way; good enough for blending two poses. */
function blend(a: Pose, b: Pose, k: number, from = 0, to = 20) {
  for (let i = from * 4; i < to * 4; i += 4) { const s = a.q[i] * b.q[i] + a.q[i + 1] * b.q[i + 1] + a.q[i + 2] * b.q[i + 2] + a.q[i + 3] * b.q[i + 3] < 0 ? -1 : 1; for (let j = 0; j < 4; j++) a.q[i + j] += (b.q[i + j] * s - a.q[i + j]) * k; }
  if (!from) { a.hx += (b.hx - a.hx) * k; a.hy += (b.hy - a.hy) * k; a.hz += (b.hz - a.hz) * k; }
}
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, metalness: 0, envMapIntensity: 1.7 });
mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float rim=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),2.5);outgoingLight=outgoingLight*1.12+diffuseColor.rgb*.1+vec3(1.,.9,.74)*rim*.38;\n#include <opaque_fragment>'); }; // a light edge, so that runners stand out from the city

export class Runner {
  root = new THREE.Group(); mesh: THREE.SkinnedMesh; stepped = false; private bones: THREE.Bone[] = []; private tilt = new THREE.Group();
  private now = new Pose(); private from = new Pose(); private over = new Pose(); private clip = clips.idle; private t = 0; private rate = 1; private fade = 1; private fadeLen = .15; private once = 0; private throwT = 9; private yaw = 0; private yawSet = false; private lean = 0; private pitch = 0; private low = 0; private lastFoot = 0; private wasMode = -1; private wasStun = 0; private cheered = false; private reach = 0; private wall = 1; private tricks = Math.floor(Math.random() * 3);
  constructor(look: number) {
    const p = people[look]; p.joints.forEach((j, i) => { const b = new THREE.Bone(), k = parent[i]; if (k < 0) b.position.set(j[0], j[1], j[2]); else { const o = p.joints[k]; b.position.set(j[0] - o[0], j[1] - o[1], j[2] - o[2]); this.bones[k].add(b); } this.bones.push(b); });
    const inv = p.joints.map(j => new THREE.Matrix4().makeTranslation(-j[0], -j[1], -j[2])); this.mesh = new THREE.SkinnedMesh(p.geo, mat); this.mesh.add(this.bones[0]); this.mesh.bind(new THREE.Skeleton(this.bones, inv), new THREE.Matrix4()); this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    this.home = this.bones[0].position.clone(); this.tilt.add(this.mesh); this.tilt.scale.setScalar(SCALE); this.root.add(this.tilt); this.yaw = 0; sample(this.clip, 0, this.now); this.t = Math.random() * 2;
  }
  private home: THREE.Vector3;
  play(name: string, fade = .12, rate = 1, at = 0, once = 0) { if (this.clip === clips[name] && !once) { this.rate = rate; return; } this.from.copy(this.now); this.clip = clips[name]; this.t = at; this.rate = rate; this.fade = 0; this.fadeLen = fade; this.once = once; }
  // things that happen once
  jump(kind: number, style = this.tricks++) { const side = this.wall; if (kind === 2) this.play(side > 0 ? 'wallJumpL' : 'wallJumpR', .06, 1.25, .04, .42); else if (kind === 3) style % 3 ? this.play('double', .07, 1.3, .06, .5) : this.play('flip', .06, 1.9, .38, .42); else this.play('jump', .07, 1.5, .42, .28); }
  land(v: number, speed: number) { if (v > 15 && speed > 6) this.play('roll', .06, 1.9, .45, .4); else if (v > 5 && speed < 4) this.play('land', .06, 1.4, .1, .35); else this.low = Math.min(.16, v * .009); }
  throw() { this.throwT = .3; }
  hit() { this.play('hit', .04, .9, .1, .43); }
  show(name: string, t: number) { this.clip = clips[name]; sample(this.clip, t, this.now); this.write(); } // for looking at single motions
  private side(m: Mood) { return Math.sign(m.wnx * -Math.cos(this.yaw) + m.wnz * Math.sin(this.yaw)); } // +1: the wall is on the left
  update(dt: number, m: Mood) {
    const sp = Math.hypot(m.vx, m.vz); this.once -= dt; const busy = this.once > 0;
    if (m.fin) { if (!this.cheered && m.grounded) { this.cheered = true; this.play('cheer', .2, 1, 0, 3.4); } else if (!busy && m.grounded) sp > 2 ? this.play('jog', .2) : this.play('dance', .3); } else this.cheered = false;
    if (m.stun && !this.wasStun && !busy) this.hit(); this.wasStun = m.stun;
    if (!m.fin && !(m.stun && busy)) {
      const c = this.clip, foot = (k: string) => sp / Math.max(1, clips[k].speed);
      if (m.stun) { if (!busy) this.play('hitAir', .15); }
      else if (m.mode === M.CLIMB) { if (this.wasMode !== M.CLIMB) this.play('climb', .05, 2.2, .35, .4); }
      else if (m.mode === M.WALL) this.play((this.wall = this.side(m) || 1) > 0 ? 'wallL' : 'wallR', .1, Math.min(1.9, foot('wallL')));
      else if (m.mode === M.SLIDE) { if (sp < 4.5) this.play('crouch', .15, .6 + sp * .5); else if (c !== clips.slide && c !== clips.slideIn) this.play('slideIn', .07, 2.4, .3, .22); else if (!busy) this.play('slide', .1); }
      else if (m.mode === M.DASH) { if (this.wasMode !== M.DASH) this.play('dash', .05, 1.5, .3, .3); }
      else if (m.mode === M.GRAB) this.play('air', .12);
      else if (m.grounded) { if (!busy || c === clips.jump || c === clips.double || c === clips.flip) sp < .6 ? this.play('idle', .18) : sp < 7 ? this.play('jog', .15, Math.max(.6, foot('jog'))) : this.play('sprint', this.wasMode === M.SLIDE ? .2 : .12, Math.min(2, foot('sprint'))); }
      else if (!busy) this.play(m.vy < -9 ? 'fall' : 'air', .22);
    }
    this.wasMode = m.mode;
    this.t += dt * this.rate; sample(this.clip, this.t, this.now); const flying = !m.grounded && m.mode !== M.WALL && m.mode !== M.SLIDE; if (flying || this.clip === clips.climb) { this.now.hy = Math.max(-.25, Math.min(.1, this.now.hy)); }
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / this.fadeLen); blend(this.now, this.from, 1 - ease(this.fade)); }
    const th = clips.throw; if (this.throwT < 1.05) { this.throwT += dt * 1.9; sample(th, this.throwT, this.over); blend(this.now, this.over, Math.max(0, Math.min(1, (this.throwT - .3) / .12, (1.05 - this.throwT) / .3)), 1, 14); }
    // the whole body: heading, leaning into turns, tipping with the slope of a jump
    let want = sp > 1.2 && m.mode !== M.CLIMB ? Math.atan2(m.vx, m.vz) : m.yaw; if (m.mode === M.CLIMB || m.mode === M.WALL && sp < 1) want = Math.atan2(-m.wnx, -m.wnz); if (m.stun || m.wait) want = m.stun ? this.yaw : m.yaw; if (!this.yawSet) { this.yaw = want; this.yawSet = true; } const d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)); this.yaw += d * (1 - Math.exp(-15 * dt));
    this.lean += ((m.grounded ? Math.max(-.35, Math.min(.35, -d * sp * .07)) : 0) - this.lean) * (1 - Math.exp(-9 * dt)); const tip = m.mode === M.GRAB ? Math.max(-.6, Math.min(.7, sp * .03)) : m.mode === M.DASH ? .28 : flying && !busy ? Math.max(-.1, Math.min(.35, -m.vy * .012 + sp * .008)) : m.grounded && sp > 7 && m.mode !== M.SLIDE ? .06 : 0; this.pitch += (tip - this.pitch) * (1 - Math.exp(-8 * dt)); this.low += (0 - this.low) * (1 - Math.exp(-8 * dt));
    this.root.rotation.set(0, this.yaw, 0); this.tilt.rotation.set(this.pitch, 0, this.lean); this.tilt.position.y = -this.low;
    this.reach += ((m.hx || m.hy || m.hz ? 1 : 0) - this.reach) * (1 - Math.exp(-16 * dt)); this.write(); if (this.reach > .02 && (m.hx || m.hy || m.hz)) this.point(m);
    const cyc = this.clip.loop && this.clip.speed > 3 ? Math.floor(this.t * this.clip.hz / (this.clip.n - 1) * 2) : this.lastFoot; this.stepped = cyc !== this.lastFoot && (m.grounded || m.mode === M.WALL) && sp > 2; this.lastFoot = cyc;
  }
  private write() { const p = this.now; for (let i = 0; i < 20; i++) this.bones[i].quaternion.set(p.q[i * 4], p.q[i * 4 + 1], p.q[i * 4 + 2], p.q[i * 4 + 3]).normalize(); this.bones[0].position.set(this.home.x + p.hx, this.home.y + p.hy, this.home.z + p.hz); }
  /** Right arm up along the rope, left arm close behind it. */
  private point(m: Mood) {
    this.root.updateMatrixWorld(true); for (const [arm, fore, side] of [[B.ARM_R, B.FORE_R, -1], [B.ARM_L, B.FORE_L, 1]]) { const a = this.bones[arm]; a.getWorldPosition(v1); v2.set(m.hx + this.root.position.x - v1.x, m.hy + this.root.position.y - v1.y, m.hz + this.root.position.z - v1.z).normalize(); a.parent!.getWorldQuaternion(q1).invert(); v2.applyQuaternion(q1); if (side > 0) { v2.x -= .28; v2.normalize(); } q2.setFromUnitVectors(side < 0 ? RIGHT : v1.set(1, 0, 0), v2); a.quaternion.slerp(q2, this.reach); this.bones[fore].quaternion.slerp(q1.identity(), this.reach * .85); }
  }
  hand(o: THREE.Vector3) { return this.bones[B.HAND_R].localToWorld(o.set(-.1, 0, 0)); }
  neck(o: THREE.Vector3) { return this.bones[B.NECK].localToWorld(o.set(0, .02, -.07)); }
}
