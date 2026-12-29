// The runners: one jointed figure built from rounded parts, posed by code. No animation files.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { M, T } from '../shared/sim.ts';

export const LOOKS = [
  { suit: '#ff5a3c', trim: '#fff3d6', name: 'antenna' }, { suit: '#2f6bff', trim: '#ffd23f', name: 'horns' }, { suit: '#ffc21a', trim: '#1d2b53', name: 'mohawk' },
  { suit: '#19c39c', trim: '#ffffff', name: 'cat' }, { suit: '#8b4dff', trim: '#ffe08a', name: 'tophat' }, { suit: '#ff8a1f', trim: '#ffffff', name: 'cone' },
  { suit: '#f4f1ea', trim: '#ff4d6d', name: 'halo' }, { suit: '#30343f', trim: '#7df9ff', name: 'propeller' }, { suit: '#ff6fb5', trim: '#fff', name: 'bunny' },
  { suit: '#0f8b8d', trim: '#ffb703', name: 'crown' }, { suit: '#8bd11f', trim: '#24324a', name: 'fin' },
];
// hips chest head | left arm, forearm | right arm, forearm | left thigh, shin, foot | right thigh, shin, foot
const PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 8, 0, 10, 11];
const JOINT = [[0, .93, 0], [0, .1, 0], [0, .5, 0], [.23, .4, 0], [0, -.27, 0], [-.23, .4, 0], [0, -.27, 0], [.1, -.03, 0], [0, -.42, 0], [0, -.4, 0], [-.1, -.03, 0], [0, -.42, 0], [0, -.4, 0]];
const N = 13;

function paint(g: THREE.BufferGeometry, color: string, bone: number) {
  g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3), idx = new Uint16Array(n * 4), w = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; idx[i * 4] = bone; w[i * 4] = 1; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); g.deleteAttribute('uv'); return g;
}
/** A limb hanging down from its joint, with round ends. */
function limb(r0: number, r1: number, len: number, flat = 1) {
  const p: THREE.Vector2[] = []; for (let i = 0; i <= 4; i++) { const a = i / 4 * Math.PI / 2; p.push(new THREE.Vector2(Math.sin(a) * r0 + 1e-4, Math.cos(a) * r0)); }
  for (let i = 0; i <= 4; i++) { const a = i / 4 * Math.PI / 2; p.push(new THREE.Vector2(Math.cos(a) * r1 + 1e-4, -len - Math.sin(a) * r1)); }
  const g = new THREE.LatheGeometry(p.reverse(), 10); g.scale(1, 1, flat); return g;
}
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => { g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };

function hat(name: string, suit: string, trim: string): THREE.BufferGeometry[] {
  const H = 2, s: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, c: string) => s.push(paint(g, c, H)), top = .4;
  const cyl = (a: number, b: number, h: number, n = 12) => new THREE.CylinderGeometry(a, b, h, n), ball = (r: number) => new THREE.SphereGeometry(r, 10, 8);
  switch (name) {
    case 'antenna': add(at(cyl(.012, .02, .24), 0, top + .1, -.03, -.2), trim); add(at(ball(.06), 0, top + .23, -.06), '#ffd23f'); break;
    case 'horns': for (const k of [1, -1]) { add(at(cyl(.035, .06, .16), .17 * k, .3, 0, 0, 0, -1.0 * k), trim); add(at(cyl(.004, .036, .18), .26 * k, .41, 0, 0, 0, -.15 * k), trim); } break;
    case 'mohawk': for (let i = 0; i < 6; i++) { const a = -1.0 + i * .42; add(at(new THREE.ConeGeometry(.055, .2, 6), 0, .2 + Math.cos(a) * .27, -Math.sin(a) * .27, -a), trim === '#1d2b53' ? '#ff3b6b' : trim); } break;
    case 'cat': for (const k of [1, -1]) add(at(new THREE.ConeGeometry(.085, .17, 4), .12 * k, .42, 0, 0, .78, -.32 * k), trim); break;
    case 'tophat': add(at(cyl(.25, .25, .03, 18), 0, .37, -.02, -.12), '#241a3a'); add(at(cyl(.17, .15, .25, 18), 0, .5, -.035, -.12), '#241a3a'); add(at(cyl(.158, .156, .05, 18), 0, .41, -.024, -.12), trim); break;
    case 'cone': add(at(new THREE.BoxGeometry(.36, .03, .36), 0, .36, 0), '#ff5a1f'); add(at(cyl(.09, .15, .17, 14), 0, .45, 0), '#ff5a1f'); add(at(cyl(.06, .09, .08, 14), 0, .57, 0), '#fff'); add(at(cyl(.02, .06, .12, 14), 0, .67, 0), '#ff5a1f'); break;
    case 'halo': add(at(new THREE.TorusGeometry(.17, .025, 8, 20), 0, .54, -.02, 1.45), '#ffd23f'); add(at(cyl(.01, .01, .16), 0, .46, -.17, .2), '#c9c4b8'); break;
    case 'propeller': add(at(cyl(.02, .02, .14), 0, .45, 0), trim); for (const k of [0, 1]) add(at(new THREE.BoxGeometry(.46, .015, .07), 0, .52, 0, .15, k * Math.PI / 2), k ? '#ff4d6d' : trim); break;
    case 'bunny': for (const k of [1, -1]) { const e = limb(.05, .055, .22); add(at(e, .09 * k, .62, -.03, -.12, 0, -.14 * k), suit); } break;
    case 'crown': add(at(cyl(.17, .155, .09, 14), 0, .4, 0), trim); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; add(at(new THREE.ConeGeometry(.04, .11, 5), Math.sin(a) * .15, .49, Math.cos(a) * .15), trim); } break;
    case 'fin': { const f = new THREE.ConeGeometry(.17, .34, 4); f.scale(.22, 1, 1); add(at(f, 0, .47, -.07, -.45), trim); break; }
  }
  return s;
}
function body(look: number): THREE.BufferGeometry {
  const { suit, trim, name } = LOOKS[look], skin = '#2a2f3d', shoe = '#ffffff', dark = look === 7 ? '#4b5163' : '#2b3147', p: THREE.BufferGeometry[] = [];
  const hip = new THREE.SphereGeometry(.155, 14, 10); hip.scale(1, .85, .8); p.push(paint(hip, dark, 0));
  p.push(paint(at(new THREE.CylinderGeometry(.15, .15, .05, 14), 0, .09, 0), trim, 0));
  const chest = limb(.19, .135, .3, .72); p.push(paint(at(chest, 0, .33, 0), suit, 1));
  p.push(paint(at(new THREE.BoxGeometry(.2, .27, .1), 0, .27, -.16, .06), trim, 1)); p.push(paint(at(new THREE.CylinderGeometry(.045, .045, .11, 10), .055, .3, -.23), '#8f97a8', 1), paint(at(new THREE.CylinderGeometry(.045, .045, .11, 10), -.055, .3, -.23), '#8f97a8', 1));
  p.push(paint(at(new THREE.CylinderGeometry(.055, .065, .1, 10), 0, .5, 0), skin, 1));
  const head = new THREE.SphereGeometry(.205, 20, 16); head.scale(1, 1, 1.02); p.push(paint(at(head, 0, .2, 0), suit, 2));
  const visor = new THREE.SphereGeometry(.212, 20, 10, Math.PI / 2 - 1.05, 2.1, 1.12, .72); p.push(paint(at(visor, 0, .2, .003), look === 7 ? '#7df9ff' : '#141a2b', 2));
  const glint = new THREE.SphereGeometry(.216, 8, 6, Math.PI / 2 + .35, .4, 1.22, .2); p.push(paint(at(glint, 0, .2, .004), '#e8fbff', 2));
  p.push(...hat(name, suit, trim));
  for (const [u, f] of [[3, 4], [5, 6]]) { p.push(paint(limb(.075, .055, .27), suit, u)); p.push(paint(limb(.056, .045, .2), look === 7 ? suit : trim, f)); const h = new THREE.SphereGeometry(.068, 10, 8); h.scale(.85, 1.1, 1); p.push(paint(at(h, 0, -.27, .01), dark, f)); }
  for (const [t, s, f] of [[7, 8, 9], [10, 11, 12]]) {
    p.push(paint(limb(.098, .068, .42), dark, t)); p.push(paint(limb(.07, .05, .36), dark, s)); p.push(paint(at(new THREE.CylinderGeometry(.075, .06, .07, 10), 0, -.33, 0), suit, s));
    const sh = limb(.068, .075, .15); sh.rotateX(-Math.PI / 2); sh.scale(1, .82, 1); p.push(paint(at(sh, 0, -.035, -.045), shoe, f)); const so = limb(.066, .074, .16); so.rotateX(-Math.PI / 2); so.scale(1.04, .3, 1.04); p.push(paint(at(so, 0, -.078, -.045), suit, f));
  }
  return mergeGeometries(p)!;
}
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: 0 });

export interface Mood { mode: number; vx: number; vy: number; vz: number; yaw: number; wnx: number; wnz: number; grounded: boolean; stun: number; fin: boolean; hx: number; hy: number; hz: number; slow: number }
/** Poses are lists of bone turns; each mode writes a goal and the figure eases into it. */
export class Runner {
  root = new THREE.Group(); mesh: THREE.SkinnedMesh; bones: THREE.Bone[] = [];
  private cur = new Float32Array(N * 3 + 5); private goal = new Float32Array(N * 3 + 5); // + offset y, lean x, twist y, roll z, flip
  phase = Math.random() * 6; private face = 0; private roll = 0; flip = 0; throwT = 0; squash = 0; private lastYaw = 0; private turn = 0; private t = Math.random() * 9; stepped = false; private flash = 0;
  private mat: THREE.MeshStandardMaterial;
  constructor(look: number) {
    for (let i = 0; i < N; i++) { const b = new THREE.Bone(); b.rotation.order = 'YXZ'; b.position.set(JOINT[i][0], JOINT[i][1], JOINT[i][2]); this.bones.push(b); if (i) this.bones[PARENT[i]].add(b); }
    this.mat = material.clone(); this.mesh = new THREE.SkinnedMesh(body(look), this.mat); this.mesh.add(this.bones[0]); this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    // Parts are modelled around their own joint, so the bind matrices are all identity.
    this.mesh.bind(new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4())), new THREE.Matrix4()); this.root.add(this.mesh); this.root.rotation.order = 'YXZ';
  }
  hit() { this.flash = .16; }
  update(dt: number, m: Mood) {
    const g = this.goal, sp = Math.hypot(m.vx, m.vz); this.t += dt; g.fill(0);
    const set = (b: number, x: number, y = 0, z = 0) => { g[b * 3] = x; g[b * 3 + 1] = y; g[b * 3 + 2] = z; }, X = N * 3;
    let k = 16, want = sp > 1.2 ? Math.atan2(m.vx, m.vz) : m.yaw; const run = Math.min(1, sp / 11.5);
    let old = Math.floor(this.phase / Math.PI);
    const legs = (amp: number, knee: number, off = 0) => {
      const s = Math.sin(this.phase), c = Math.cos(this.phase);
      set(7, -s * amp - off, 0, 0); set(8, knee * (.25 + .9 * Math.max(0, c)) + off * .4, 0, 0); set(9, .25 * -c, 0, 0); // forward swing bends the knee
      set(10, s * amp - off, 0, 0); set(11, knee * (.25 + .9 * Math.max(0, -c)) + off * .4, 0, 0); set(12, .25 * c, 0, 0); return s;
    };
    switch (m.mode) {
      case M.GROUND: {
        if (m.fin && sp < 3) { const j = Math.abs(Math.sin(this.t * 7)); set(3, -.3, 0, 2.5 + j * .3); set(5, -.3, 0, -2.5 - j * .3); set(4, -.5); set(6, -.5); g[X] = j * .22; set(7, -.2 * j, 0, .1); set(10, -.2 * j, 0, -.1); set(8, .5 * j); set(11, .5 * j); break; }
        if (sp > .8) {
          this.phase += dt * (3.2 + sp * .92); k = 26; const s = legs(.55 + run * .5, 1.0 + run * .75, .12 * run);
          g[X] = Math.abs(Math.cos(this.phase)) * .075 * run - .06; g[X + 1] = .1 + run * .2; set(1, .08, -s * .28 * run, 0); set(0, 0, s * .16 * run, 0); set(2, -.16 * run, s * .12, 0);
          const a = .5 + run * .55; set(3, s * a + .1, 0, .16); set(5, -s * a + .1, 0, -.16); set(4, -1.1 - run * .5); set(6, -1.1 - run * .5);
          if (m.slow) { set(1, .5, -s * .1, Math.sin(this.t * 9) * .1); set(3, .3, 0, .5); set(5, .3, 0, -.5); }
        } else { // standing is never still
          const b = Math.sin(this.t * 2.1), w = Math.sin(this.t * .7); g[X] = -.05 + b * .008; set(1, .06 + b * .02, w * .1, 0); set(2, -.04, Math.sin(this.t * .9) * .35, 0); set(3, .1 + b * .03, 0, .2); set(5, .1 - b * .03, 0, -.2); set(4, -.45); set(6, -.45);
          set(7, -.24, 0, .13); set(8, .42); set(9, -.18); set(10, .02, 0, -.13); set(11, .3); set(12, -.3);
        } break;
      }
      case M.SLIDE: k = 22; if (sp < 6) { this.phase += dt * (3 + sp); legs(.5, 1.2, 1.1); g[X] = -.42; g[X + 1] = .5; set(3, -.6, 0, .3); set(5, -.6, 0, -.3); set(4, -1); set(6, -1); set(2, -.5); break; }
        g[X] = -.66; g[X + 1] = -.72; set(1, .35, .25, 0); set(2, .35, -.2, 0); set(7, -1.0, 0, .1); set(8, .12); set(9, .3); set(10, -1.5, 0, -.25); set(11, 1.9); set(12, .2); set(3, .9, 0, .5); set(4, -.3); set(5, -.7, 0, -.9); set(6, -.5); break;
      case M.WALL: {
        this.phase += dt * (4 + sp * .85); k = 26; const s = legs(.85, 1.5, .1), side = Math.sign(m.wnx * Math.cos(want) - m.wnz * Math.sin(want)) || 1; // +1: the wall is on the runner's right
        g[X + 3] = -.42 * side; g[X + 1] = .18; set(1, .1, -s * .2, 0); set(2, -.15, 0, .3 * side);
        const wall = side > 0 ? 5 : 3, out = side > 0 ? 3 : 5; set(wall, -.5 + s * .2, 0, side > 0 ? -1.15 : 1.15); set(wall + 1, -.5); set(out, s * .7, 0, side > 0 ? 1.0 : -1.0); set(out + 1, -.7); break;
      }
      case M.DASH: k = 34; g[X + 1] = 1.05; g[X] = .1; set(1, .1); set(2, -.75); set(3, .9, 0, .25); set(5, .9, 0, -.25); set(4, -.1); set(6, -.1); set(7, .15); set(8, .25); set(9, .7); set(10, -.75); set(11, 1.6); set(12, .6); break;
      case M.GRAB: { // hangs from the right hand, body trailing the swing
        k = 14; want = Math.atan2(m.hx, m.hz); const w = Math.sin(this.t * 6) * .15, tilt = Math.atan2(Math.hypot(m.hx, m.hz), Math.max(.5, m.hy)); g[X + 1] = tilt * .55;
        set(5, -2.95 + Math.max(0, .5 - tilt * .4), 0, -.1); set(6, -.12); set(3, -.4 + w, 0, .7); set(4, -.6); set(1, -.12, -.3, 0); set(2, -.3); set(7, .25 + w); set(8, .5); set(9, .6); set(10, -.55 - w); set(11, 1.15); set(12, .5); break;
      }
      case M.SLAM: if (m.vy > -10) { k = 24; g[X + 1] = .3; set(1, .5); set(3, -2.9, 0, -.15); set(5, -2.9, 0, .15); set(4, -.8); set(6, -.8); set(7, -1.5); set(10, -1.5); set(8, 1.9); set(11, 1.9); }
        else { k = 40; g[X + 1] = .25; set(1, .65); set(2, -.4); set(3, -.7, 0, .1); set(5, -.7, 0, -.1); set(4, 0); set(6, 0); set(7, -.9, 0, .2); set(8, 1.6); set(10, .1, 0, -.1); set(11, .9); } break;
      case M.CLIMB: k = 30; g[X + 1] = .12; set(3, -2.2, 0, .15); set(5, -2.5, 0, -.15); set(4, -.7); set(6, -.4); set(7, -1.7); set(8, 1.9); set(10, .1); set(11, .5); set(2, -.4); break;
      case M.STUN: { const w = this.t * 15; k = 20; set(1, -.35, Math.sin(w) * .3, Math.cos(w * .8) * .25); set(2, -.45, Math.sin(w * .7) * .5, 0); set(3, -1.2 + Math.sin(w), 0, 1.5); set(5, -1.2 + Math.cos(w), 0, -1.5); set(4, -.5); set(6, -.5); set(7, -.7 + Math.sin(w) * .4, 0, .35); set(10, -.3 + Math.cos(w) * .4, 0, -.35); set(8, .9); set(11, .7); g[X + 1] = -.45; break; }
      default: { // in the air
        k = 13; const up = Math.max(-1, Math.min(1, m.vy / 8)), u = Math.max(0, up), d = Math.max(0, -up), w = Math.sin(this.t * 11) * .12 * d, side = Math.sin(this.phase) > 0 ? 1 : -1, A = side > 0 ? 7 : 10, B = side > 0 ? 10 : 7;
        g[X + 1] = .12 + .1 * u; set(1, .1 + .1 * d); set(2, -.1 + .15 * d);
        set(A, -1.25 * u - .75 * d); set(A + 1, 1.5 * u + .75 * d); set(A + 2, .3); set(B, .5 * u - .25 * d); set(B + 1, .5 * u + .45 * d); set(B + 2, .6);
        set(side > 0 ? 5 : 3, -1.5 * u - .3 * d, 0, (side > 0 ? -1 : 1) * (.25 * u + 1.35 * d + w)); set(side > 0 ? 3 : 5, .7 * u - .3 * d, 0, (side > 0 ? 1 : -1) * (.35 * u + 1.35 * d - w)); set(4, -.9 * u - .35 * d); set(6, -.9 * u - .35 * d);
      }
    }
    this.stepped = (m.mode === M.GROUND || m.mode === M.WALL) && sp > 3 && Math.floor(this.phase / Math.PI) !== old;
    if (this.throwT > 0) { // the throw runs through hips, chest, arm and wrist, one after the other
      this.throwT -= dt; const u = 1 - this.throwT / .34, wind = u < .28 ? u / .28 : 0, go = u >= .28 ? Math.min(1, (u - .28) / .3) : 0; k = 40;
      set(1, .1 + go * .25, -.7 * wind + .75 * go * (1 - Math.max(0, u - .7) * 2), 0); set(5, -1.2 * wind - 1.5 * go, 0, -1.4 * wind - .5 * go); set(6, -1.4 * wind - .1 * go);
    }
    const f = 1 - Math.exp(-k * dt), c = this.cur; for (let i = 0; i < c.length; i++) c[i] += (g[i] - c[i]) * f;
    for (let i = 0; i < N; i++) this.bones[i].rotation.set(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]);
    // facing and lean into turns
    let da = want - this.face; da = Math.atan2(Math.sin(da), Math.cos(da)); this.face += da * (1 - Math.exp(-14 * dt));
    let dy = this.face - this.lastYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.lastYaw = this.face; this.turn += (Math.max(-1, Math.min(1, dy / Math.max(dt, .004) * .09)) - this.turn) * (1 - Math.exp(-8 * dt));
    this.squash = Math.max(0, this.squash - dt * 5.5); const q = Math.sin(this.squash * Math.PI) * .32;
    if (this.flip > 0) this.flip = Math.max(0, this.flip - dt / .42); const fl = this.flip > 0 ? (1 - this.flip) : 0, turnover = fl * fl * (3 - 2 * fl) * Math.PI * 2;
    this.bones[0].position.y = .93 + c[X] - q * .5; this.bones[0].rotation.x += turnover + c[X + 1]; this.bones[0].rotation.y += c[X + 2]; this.bones[0].rotation.z += c[X + 3] - (m.mode === M.GROUND ? this.turn * .32 : 0);
    if (q) { this.bones[7].rotation.x -= q * 1.6; this.bones[10].rotation.x -= q * 1.6; this.bones[8].rotation.x += q * 3; this.bones[11].rotation.x += q * 3; this.bones[1].rotation.x += q; }
    if (this.flip > 0) for (const b of [7, 10]) { this.bones[b].rotation.x -= 1.1 * Math.sin(fl * Math.PI); this.bones[b + 1].rotation.x += 1.3 * Math.sin(fl * Math.PI); }
    this.root.rotation.y = this.face; this.flash = Math.max(0, this.flash - dt); this.mat.emissive.setScalar(this.flash > 0 ? .9 : 0); this.mat.color.setScalar(m.slow && !m.stun ? .72 : 1);
  }
  hand(out: THREE.Vector3, right = true) { return this.bones[right ? 6 : 4].localToWorld(out.set(0, -.3, 0)); }
  neck(out: THREE.Vector3) { return this.bones[1].localToWorld(out.set(0, .46, -.08)); }
}
