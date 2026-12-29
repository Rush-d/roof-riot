import * as THREE from 'three';
import { T, M, P, HZ, bestAnchor, ball, blank } from '../shared/sim.ts'; import { anchors, crates, legs, near, groundBelow } from '../shared/track.ts'; import { PH, aim, homing, GameEvent } from '../shared/match.ts';
import { Session, LocalSession, Pose } from './session.ts'; import { buildCity } from './city.ts'; import { Runner, LOOKS } from './runner.ts'; import { Fx } from './fx.ts'; import { Sound } from './sound.ts'; import { Input } from './input.ts'; import { Hud, ITEMS } from './hud.ts'; import { HostSession, GuestSession } from './net.ts';
declare const __STATIC__: boolean;
const $ = <E extends HTMLElement>(q: string) => document.querySelector(q) as E, Q = new URLSearchParams(location.search), base = './';
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} } };

// ---- picture
const view = $('#view'), renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: Q.has('test') }); view.append(renderer.domElement);
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.02; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#ffd5bd', 90, 420); const camera = new THREE.PerspectiveCamera(68, 1, .1, 1400); scene.add(camera);
scene.add(new THREE.HemisphereLight('#bfe3ff', '#ffb48f', 1.55)); const sun = new THREE.DirectionalLight('#ffe2b8', 3.1), toSun = new THREE.Vector3(-.62, .62, .5).normalize(); sun.castShadow = true; const SR = 34; Object.assign(sun.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR, near: 1, far: 170 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .04; scene.add(sun, sun.target);
let ratio = Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.5 : 2); if (Q.has('ratio')) ratio = +Q.get('ratio')!; const size = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }; addEventListener('resize', size); size();
const city = await buildCity(scene, base), fx = new Fx(scene), sound = new Sound(base), input = new Input(renderer.domElement, $('#pad')), hud = new Hud();

// ---- racers on screen
interface Actor { id: string; look: number; r: Runner; tag: THREE.Sprite; pose: Pose; slot: number; was: number; lx: number; ly: number; lz: number; vx: number; vy: number; vz: number; trail: number }
const actors = new Map<string, Actor>(); const slots = Array(11).fill(false);
function tag(name: string, color: string) { const c = document.createElement('canvas'); c.width = 256; c.height = 56; const g = c.getContext('2d')!; g.font = '700 30px "Trebuchet MS",Arial,sans-serif'; const w = Math.min(236, g.measureText(name).width + 48); g.fillStyle = 'rgba(35,32,58,.78)'; g.beginPath(); g.roundRect(128 - w / 2, 6, w, 42, 21); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(128 - w / 2 + 21, 27, 9, 0, 7); g.fill(); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(name, 128 - w / 2 + 37, 28, 190); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false })); s.scale.set(2.3, .5, 1); return s; }
function drop(a: Actor) { scene.remove(a.r.root, a.tag); slots[a.slot] = false; fx.scarfMove(a.slot, null, 0, 0, 0, 0, 0); a.r.mesh.geometry.dispose(); (a.r.mesh.material as THREE.Material).dispose(); a.tag.material.map!.dispose(); a.tag.material.dispose(); actors.delete(a.id); }
function sync(s: Session) {
  s.state.players.forEach((p: any, id: string) => { const a = actors.get(id); if (a && a.look === p.look) return; if (a) drop(a); const slot = Math.max(0, slots.indexOf(false)); slots[slot] = true; const r = new Runner(p.look), t = tag(p.name, LOOKS[p.look].suit); t.visible = id !== s.meId; scene.add(r.root, t); fx.scarfColor(slot, LOOKS[p.look].trim); actors.set(id, { id, look: p.look, r, tag: t, pose: { x: p.x, y: p.y, z: p.z, yaw: p.yaw }, slot, was: 0, lx: p.x, ly: p.y, lz: p.z, vx: 0, vy: 0, vz: 0, trail: 0 }); });
  for (const a of [...actors.values()]) if (!s.state.players.has(a.id)) drop(a);
}

// ---- own discs fly at once; the captain's device decides whom they hit
const mine: { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; target: string }[] = [];
let ses: Session | null = null, shake = 0, kick = 0, fov = 68, roll = 0, camD = 5.6, stall = 0, lastPhase = -1, beep = 9, tNow = 0, lift = 0, tipLeg = -1, crouch = 0; const focus = new THREE.Vector3(), camPos = new THREE.Vector3(), a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), eye = new THREE.Vector3();
const nameOf = (id?: string) => (id ? ses!.state.players.get(id)?.name ?? 'Someone' : 'Someone');
const TIP = ['Hold W to run, Space to jump. Space again in the air for a second jump', 'Hold C to slide under the bars. Downhill makes you faster', 'Jump at the teal wall and hold W. Space jumps off to the next wall', 'Run over the green pad, or run up along the teal wall', 'Jump, look at the yellow ring and hold E to swing. Let go to fly', 'Left is wide and safe. Right is narrow and fast', 'Pink arrows launch you. Shift in the air carries you further', 'Wall first, then swing on the ring to the finish'];
const TIP_T = ['Left thumb runs. Tap Jump twice for a second jump', 'Hold Slide to get under the bars', 'Jump at the teal wall and keep running. Jump again to the next wall', 'Run over the green pad, or along the teal wall', 'Jump, then hold Hook to swing on the ring. Let go to fly', 'Left is wide and safe. Right is narrow and fast', 'Pink arrows launch you. Zoom in the air carries you further', 'Wall first, then swing on the ring to the finish'];
const HOW = ['hit', 'flattened', 'tackled', 'snared', 'zapped'];
function onEvent(e: GameEvent) {
  const s = ses!, me = e.id === s.meId, a = e.id ? actors.get(e.id) : undefined, p = a?.pose, at = me ? undefined : p; const col = a ? LOOKS[a.look].trim : '#fff';
  switch (e.t) {
    case 'jump': sound.play(e.v === 3 ? 'jump2' : 'jump1', .7, e.v === 3 ? 1.25 : 1, at); if (a) { if (e.v === 3) { a.r.flip = 1; fx.ring(p!.x, p!.y - .2, p!.z, 1.1, .25, '#fff'); } else fx.dust(p!.x, p!.y, p!.z, 5, 2.2, .14); } break;
    case 'land': if (a) { a.r.squash = Math.min(1, .45 + e.v! / 34); fx.dust(p!.x, p!.y, p!.z, Math.min(12, 3 + e.v! / 2.5), 2 + e.v! * .14, .2); } sound.play('land', Math.min(1, .25 + e.v! / 30), 1, at); if (me) lift = -Math.min(.5, e.v! * .02); break;
    case 'dash': sound.play('dash', .9, 1.1, at); if (a) { a.trail = .34; fx.ring(p!.x, p!.y + .6, p!.z, 1.7, .25, col); } if (me) kick = 1; break;
    case 'boost': sound.play('dash', .7, .75, at); if (a) a.trail = .5; if (me) kick = 1; break;
    case 'bounce': sound.play('spring', .8, 1, at); if (a) { fx.ring(p!.x, p!.y, p!.z, 2.4, .3, '#c6ff5e'); a.r.squash = 1; } break;
    case 'hook': sound.play('hook', .8, 1, at); sound.play('chain', .35, 1.3, at); break;
    case 'slide': sound.play('slide', .8, .8, at); break;
    case 'disc': sound.play('disc', .8, 1.2, at); if (a) a.r.throwT = .34; if (me) { const m = s.me()!, y = input.yaw, t = aim(s.state.players as any, m, y, input.pitch, s.meId), pt = t ? input.pitch : Math.max(-.05, input.pitch); mine.push({ x: m.x + Math.sin(y) * .8, y: m.y + 1.2, z: m.z + Math.cos(y) * .8, vx: Math.sin(y) * Math.cos(pt) * T.discSpeed, vy: Math.sin(pt) * T.discSpeed, vz: Math.cos(y) * Math.cos(pt) * T.discSpeed, life: 80 / HZ, target: t }); } break;
    case 'clank': fx.dust(e.x!, e.y!, e.z!, 5, 3, .1); sound.play('clank', .5, 1.3, e as any); break;
    case 'slam': fx.slam(e.x!, e.y!, e.z!, T.slamRadius); sound.play('slam', 1, .85, me ? undefined : (e as any)); { const d = Math.hypot(e.x! - focus.x, e.z! - focus.z); shake = Math.max(shake, me ? .75 : Math.max(0, .6 - d * .04)); } if (a) a.r.squash = 1; break;
    case 'hit': { fx.hit(e.x!, e.y!, e.z!, ['#19e0ff', '#ff8a1f', '#ff4d6d', '#a03cff', '#c9a6ff'][e.v!]); a?.r.hit(); const own = e.by === s.meId; sound.play('hit', own || me ? 1 : .8, 1, own || me ? undefined : (e as any)); if (e.v === 4) { fx.bolt(e.x!, e.y! - 1, e.z!); sound.play('zap', .7, 1, me ? undefined : (e as any)); } if (e.v === 3) sound.play('snare', 1, 1, e as any);
      if (own) for (let i = mine.length - 1; i >= 0; i--) if (Math.hypot(mine[i].x - e.x!, mine[i].z - e.z!) < 14) mine.splice(i, 1);
      if (me) { shake = 1; sound.play('hurt', .9); hud.note(`${nameOf(e.by)} ${HOW[e.v!]} you`); stall = .07; } else if (own) { stall = .045; shake = Math.max(shake, .3); hud.feed(`You ${HOW[e.v!]} ${nameOf(e.id)}`); } break; }
    case 'block': sound.play('block', .7, 1.2, at); if (p) fx.ring(p.x, p.y + .7, p.z, 1.4, .2, '#7df9ff'); break;
    case 'crate': fx.hit(e.x!, e.y!, e.z!, '#ffd23f'); sound.play('crate', .8, 1, at); if (me) sound.play('power', .5); break;
    case 'over': sound.play('power', .9, 1.3, at); if (me) { hud.note('Overdrive!'); kick = 1; } break;
    case 'trap': sound.play('snare', .6, .7, at); break;
    case 'storm': sound.play('thunder', .8); if (!me) hud.feed(`${nameOf(e.id)} called a storm`); else hud.note('Storm!'); break;
    case 'swap': { sound.play('swap', 1, 1, me || e.by === s.meId ? undefined : at); const b = actors.get(e.by!); for (const q of [a, b]) if (q) { const o = q.pose; for (let i = 0; i < 16; i++) { const g = i * .8; fx.bit(o.x + Math.sin(g) * .7, o.y + i * .13, o.z + Math.cos(g) * .7, Math.sin(g + 1.5) * 5, 2, Math.cos(g + 1.5) * 5, .45, .2, .02, '#ffffff', '#8b4dff', 0, 2); } fx.ring(o.x, o.y, o.z, 2, .3, '#c9a6ff'); } if (me) { hud.note(`You swapped with ${nameOf(e.by)}`); turnTo(); } else if (e.by === s.meId) { hud.note(`${nameOf(e.id)} swapped places with you`); turnTo(); } break; }
    case 'fell': if (me) { turnTo(); sound.play('swap', .4, .7); hud.note('Back on the roof'); } break;
    case 'lap': if (me) { sound.play('lap', .9); hud.note(e.v === s.state.laps ? 'Last lap!' : `Lap ${e.v}`); } break;
    case 'finish': if (me) { sound.play('win', 1); sound.play('cheer', .6); hud.note(e.v === 1 ? 'You win!' : `Finished in place ${e.v}`); for (let i = 0; i < 70; i++) fx.bit(p!.x + (Math.random() - .5) * 8, p!.y + 5 + Math.random() * 4, p!.z + (Math.random() - .5) * 8, (Math.random() - .5) * 4, Math.random() * 4, (Math.random() - .5) * 4, 2.5, .12, .08, LOOKS[i % 11].suit, LOOKS[i % 11].suit, 5, 1.2); } else hud.feed(`${nameOf(e.id)} finished ${e.v}.`); break;
    case 'phase': if (e.v === PH.COUNT) { turnTo(true); beep = 9; tipLeg = -1; } if (e.v === PH.RACE) { hud.big('GO'); setTimeout(() => hud.big(''), 700); sound.play('horn', .8); } if (e.v === PH.DONE) hud.finalFor = ''; break;
  }
}
function turnTo(start = false) { const p = ses?.me(); if (!p) return; const l = legs[start ? 0 : p.leg]; input.yaw = l.yaw; input.pitch = -.08; }

// ---- camera behind the runner, clear of walls
function look(dt: number, p: P, pose: Pose) {
  const sp = Math.hypot(p.vx, p.vz), full = Math.hypot(sp, p.vy);
  if (input.quiet > 1.3 && sp > 5) { let d = Math.atan2(p.vx, p.vz) - input.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 2) input.yaw += d * (1 - Math.exp(-(input.touch ? 1.9 : 1.1) * dt)); input.pitch += (-.1 - input.pitch) * (1 - Math.exp(-.7 * dt)); }
  lift += (0 - lift) * (1 - Math.exp(-9 * dt)); crouch += ((p.mode === M.SLIDE ? 1 : 0) - crouch) * (1 - Math.exp(-12 * dt)); const fy = pose.y + 1.5 - crouch * .85 + lift; if (focus.distanceToSquared(a3.set(pose.x, fy, pose.z)) > 90) focus.copy(a3); const e = 1 - Math.exp(-26 * dt); focus.x += (pose.x - focus.x) * e; focus.z += (pose.z - focus.z) * e; focus.y += (fy - focus.y) * (1 - Math.exp(-15 * dt));
  const cp = Math.cos(input.pitch), dx = Math.sin(input.yaw) * cp, dy = Math.sin(input.pitch), dz = Math.cos(input.yaw) * cp, want = 4.9 + Math.min(2.2, full * .06); let d = want; const side = .55, rx = -Math.cos(input.yaw), rz = Math.sin(input.yaw);
  for (let i = 1; i <= 12; i++) { const q = want * i / 12, x = focus.x - dx * q + rx * side, y = focus.y - dy * q + .45 - crouch * .3, z = focus.z - dz * q + rz * side; let hit = false; for (const b of near(x, z)) if (b.kind !== 'bar' && ball(b, x, y, z, .3)) { hit = true; break; } if (hit) { d = Math.max(.9, want * (i - 1) / 12); break; } }
  camD += (d - camD) * (1 - Math.exp(-(d < camD ? 30 : 5) * dt)); camPos.set(focus.x - dx * camD + rx * side, focus.y - dy * camD + .45 - crouch * .3, focus.z - dz * camD + rz * side);
  shake = Math.max(0, shake - dt * 2.6); kick = Math.max(0, kick - dt * 2.4); const sh = shake * shake * .32; camPos.x += Math.sin(tNow * 71) * sh; camPos.y += Math.sin(tNow * 83 + 1) * sh; camera.position.copy(camPos);
  camera.lookAt(camPos.x + dx * 10, camPos.y + dy * 10, camPos.z + dz * 10); const wall = p.mode === M.WALL ? Math.sign(p.wnx * -Math.cos(input.yaw) + p.wnz * Math.sin(input.yaw)) : 0; roll += (wall * -.15 - roll) * (1 - Math.exp(-8 * dt)); camera.rotateZ(roll);
  const f = 68 + Math.max(0, Math.min(1, (full - 11) / 18)) * 17 + kick * 9; fov += (f - fov) * (1 - Math.exp(-7 * dt)); if (Math.abs(camera.fov - fov) > .02) { camera.fov = fov; camera.updateProjectionMatrix(); }
  sound.ear.x = focus.x; sound.ear.y = focus.y; sound.ear.z = focus.z; sound.ear.rx = rx; sound.ear.rz = rz; sound.speed(full);
}

const o = new THREE.Object3D(), mood: any = {}; let last = performance.now(), fpsN = 0, fpsT = 0, fps = 60, slow = 0, orbit = 0; const ringEl = $('#ring');
function mark(x: number, y: number, z: number, cls: string) { a3.set(x, y, z).project(camera); if (a3.z > 1 || Math.abs(a3.x) > 1 || Math.abs(a3.y) > 1) { ringEl.style.display = 'none'; return; } ringEl.className = cls; ringEl.style.display = 'block'; ringEl.style.transform = `translate(${((a3.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - a3.y) / 2 * innerHeight).toFixed(1)}px)`; }
function frame(now: number) {
  const real = Math.min(.1, (now - last) / 1000); last = now; tNow += real; fpsN++; fpsT += real; if (fpsT > .5) { fps = Math.round(fpsN / fpsT); fpsN = fpsT = 0; }
  if (!Q.has('ratio')) { slow = real > .026 ? slow + 1 : Math.max(0, slow - 1); if (slow > 80 && ratio > .7) { ratio = Math.max(.7, ratio * .82); slow = 0; size(); } }
  city(tNow); let dt = real; if (stall > 0) { stall -= real; dt = real * .12; } // a hit freezes only the picture, never the race
  if (!ses) { orbit += real * .05; const x = 88 + Math.sin(orbit + 2.2) * 118, z = 42 + Math.cos(orbit + 2.2) * 112; camera.position.set(x, 47, z); camera.lookAt(88 + Math.cos(orbit) * 12, 16, 42); camera.fov = 58; camera.updateProjectionMatrix(); light(a3.set(88, 14, 42)); renderer.render(scene, camera); return; }
  const s = ses; input.frame(real); s.frame(now, input.sample); if (ses !== s) return; const me = s.me(), meta = s.meta(); if (!me || !meta) { renderer.render(scene, camera); return; }
  sync(s); s.state.players.forEach((_: any, id: string) => { const a = actors.get(id)!; a.lx = a.pose.x; a.ly = a.pose.y; a.lz = a.pose.z; s.pose(id, a.pose); });
  for (const e of s.events) onEvent(e); s.events.length = 0;
  const own = actors.get(s.meId)!; look(dt, me, own.pose); fx.ropeStart();
  for (const a of actors.values()) {
    const p: any = s.state.players.get(a.id), mineA = a.id === s.meId, q = mineA ? me : p, r = a.r, o2 = a.pose; r.root.position.set(o2.x, o2.y, o2.z); const k = 1 - Math.exp(-20 * dt); a.vx += (q.vx - a.vx) * k; a.vy += (q.vy - a.vy) * k; a.vz += (q.vz - a.vz) * k;
    const h = q.hook >= 0 ? anchors[q.hook] : null; mood.mode = q.mode; mood.vx = a.vx; mood.vy = a.vy; mood.vz = a.vz; mood.yaw = q.freeze > 0 && s.state.phase !== PH.RACE ? legs[0].yaw : o2.yaw; mood.wnx = q.wnx; mood.wnz = q.wnz; mood.grounded = q.grounded; mood.stun = q.stun; mood.slow = q.slow; mood.fin = p.fin > 0; mood.hx = h ? h.x - o2.x : 0; mood.hy = h ? h.y - o2.y : 0; mood.hz = h ? h.z - o2.z : 0;
    r.update(dt, mood); r.root.updateMatrixWorld(true); r.mesh.visible = !mineA || camD > 1.3; const speed = Math.hypot(a.vx, a.vz);
    if (h) { r.hand(a3); fx.rope(a3, b3.set(h.x, h.y - .9, h.z)); } r.neck(a3); fx.scarfMove(a.slot, a3, a.vx, a.vy, a.vz, dt, tNow);
    if (r.stepped) { const far = !mineA && Math.hypot(o2.x - focus.x, o2.z - focus.z) > 26; if (!far) sound.play('step' + (1 + Math.floor(Math.random() * 3)), mineA ? .5 : .4, 1, mineA ? undefined : o2); if (speed > 8 && !far) fx.bit(o2.x, o2.y + .08, o2.z, -a.vx * .08, .7, -a.vz * .08, .3, .13, 0, '#fff7ea', '#ecd2ba', 0, 3); }
    a.trail = Math.max(0, a.trail - dt); const t = LOOKS[a.look]; if (dt > .001) {
      if (a.trail > 0 || q.over) for (let i = 0; i < 2; i++) fx.bit(o2.x + (Math.random() - .5) * .5, o2.y + .3 + Math.random() * 1.3, o2.z + (Math.random() - .5) * .5, a.vx * .25, 0, a.vz * .25, .34, q.over ? .2 : .13, .01, q.over ? '#ffffff' : t.trim, q.over ? '#ff8a1f' : t.suit, 0, 3, 5);
      if (q.mode === M.SLIDE && speed > 6 && q.grounded) fx.bit(o2.x, o2.y + .1, o2.z, -a.vx * .1 + (Math.random() - .5) * 3, 1 + Math.random(), -a.vz * .1 + (Math.random() - .5) * 3, .4, .17, 0, '#fff3dd', '#dcb79c', 0, 3);
      if (q.mode === M.WALL && Math.random() < .5) fx.bit(o2.x - q.wnx * .35, o2.y + .2, o2.z - q.wnz * .35, q.wnx * 2, .8, q.wnz * 2, .35, .12, 0, '#eafff6', '#19c5b8', 0, 3);
      if (q.slow && !q.stun && Math.random() < .25) fx.bit(o2.x + (Math.random() - .5) * .7, o2.y + 1.9, o2.z + (Math.random() - .5) * .7, 0, .6, 0, .5, .08, .02, '#ffd23f', '#ff5a3c', 0, 1);
    }
    if (!mineA) { a.tag.position.set(o2.x, o2.y + 2.55, o2.z); const d = a.tag.position.distanceTo(camera.position), z = Math.max(.5, d / 11); a.tag.scale.set(2 * z, .44 * z, 1); a.tag.visible = d < 75 && d > 2.5; a.tag.material.opacity = Math.min(1, (75 - d) / 20, (d - 2.5) / 2.5); }
  }
  fx.ropeEnd();
  // discs
  let n = 0; const disc = (x: number, y: number, z: number) => { o.position.set(x, y, z); o.rotation.set(.25, tNow * 20, .1); o.scale.setScalar(1); o.updateMatrix(); if (n < 24) fx.discs.setMatrixAt(n++, o.matrix); fx.bit(x, y, z, 0, 0, 0, .22, .2, .02, '#ffffff', '#19a8ff', 0, 0); };
  for (let i = mine.length - 1; i >= 0; i--) { const m = mine[i], t = actors.get(m.target)?.pose; m.life -= dt; for (let k = 0, c = Math.max(1, Math.round(dt * HZ)); k < c; k++) homing(m, t); m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt; let gone = m.life <= 0; for (const b of near(m.x, m.z)) if (ball(b, m.x, m.y, m.z, .2)) gone = true; if (gone) mine.splice(i, 1); else disc(m.x, m.y, m.z); }
  const sp: Pose = { x: 0, y: 0, z: 0, yaw: 0 }; s.state.shots.forEach((q: any) => { if (q.owner === s.meId) return; s.shot(q, sp); disc(sp.x, sp.y, sp.z); }); fx.discs.count = n; fx.discs.instanceMatrix.needsUpdate = true;
  n = 0; s.state.traps.forEach((t: any) => { o.position.set(t.x, t.y + .28, t.z); o.rotation.set(0, tNow * 2, 0); o.scale.set(1, 1 + Math.sin(tNow * 8) * .15, 1); o.updateMatrix(); if (n < 40) fx.traps.setMatrixAt(n++, o.matrix); }); fx.traps.count = n; fx.traps.instanceMatrix.needsUpdate = true;
  n = 0; crates.forEach((c, i) => { if (s.state.crates[i]) return; o.position.set(c.x, c.y + Math.sin(tNow * 2.4 + i) * .12, c.z); o.rotation.set(.35, tNow * 1.3 + i, 0); o.scale.setScalar(1); o.updateMatrix(); fx.crates.setMatrixAt(n++, o.matrix); }); fx.crates.count = n; fx.crates.instanceMatrix.needsUpdate = true;
  fx.update(dt, camera, me);
  const ph = s.state.phase; if (ph === PH.COUNT) { const c = Math.ceil(s.state.clock / HZ); if (c <= 3 && c > 0 && c !== beep) { beep = c; hud.big(String(c)); sound.play('click', 1, .8); } } else if (ph !== PH.RACE) hud.big('');
  if (ph !== lastPhase) lastPhase = ph;
  const h = me.hook < 0 ? bestAnchor(me, input.yaw, input.pitch) : -1, t = !me.discCd && ph === PH.RACE ? aim(s.state.players as any, me, input.yaw, input.pitch, s.meId) : ''; if (h >= 0) mark(anchors[h].x, anchors[h].y, anchors[h].z, 'hook'); else if (t) { const q = actors.get(t)!.pose; mark(q.x, q.y + 1, q.z, ''); } else ringEl.style.display = 'none';
  hud.update(s.state, me, meta, s.meId, now, s.ping(), fps, s.online, s.lost, s.captain); hud.final(s.state, s.meId, ph === PH.DONE);
  if (ph === PH.RACE && me.lap === 0 && me.leg !== tipLeg) { tipLeg = me.leg; hud.tip((input.touch ? TIP_T : TIP)[me.leg]); }
  light(focus); renderer.render(scene, camera);
}
function light(p: THREE.Vector3) { const u = SR * 2 / 2048; sun.target.position.set(Math.round(p.x / u / 8) * u * 8, Math.round(p.y / u / 8) * u * 8, Math.round(p.z / u / 8) * u * 8); sun.position.copy(sun.target.position).addScaledVector(toSun, 85); }

// ---- menu
const nameEl = $<HTMLInputElement>('#name'), sens = $<HTMLInputElement>('#sens'), err = $('#err'); nameEl.value = store.get('rr-name') ?? ''; sens.value = store.get('rr-sens') ?? '1'; input.sens = +sens.value; sens.oninput = () => { input.sens = +sens.value; store.set('rr-sens', sens.value); };
$('#mute').onclick = () => { sound.mute(!sound.muted); $('#mute').textContent = sound.muted ? 'Sound off' : 'Sound on'; };
function showMenu(on: boolean) { $('#menu').hidden = on ? false : !!ses; input.active = !!ses && !on; $('#form').hidden = !!ses; $('#resume').hidden = !ses; $('#hud').hidden = !ses; $('#lead').hidden = !!ses; document.body.classList.toggle('play', !!ses && !on); if (on && document.pointerLockElement) document.exitPointerLock(); }
input.onpause = () => showMenu(true); input.onnolock = () => hud.note('Hold a mouse button and move to look around'); addEventListener('keydown', e => { if (e.code === 'Escape' && ses && input.nolock) showMenu($('#menu').hidden); });
$('#back').onclick = () => { showMenu(false); sound.wake(); input.lock(); };
$('#pause').onclick = () => showMenu(true);
$('#quit').onclick = () => { ses?.close(); leave(); };
function leave(msg = '') { ses = null; turnN++; invite(); for (const a of [...actors.values()]) drop(a); mine.length = 0; hud.big(''); hud.final(null, '', false); err.textContent = msg; showMenu(true); }
// ---- playing together: one is the captain, the others join with a four letter code
const codeEl = $<HTMLInputElement>('#code'), key = Math.random().toString(36).slice(2) + Date.now().toString(36), clean = (c: string) => c.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); codeEl.value = clean(Q.get('join') ?? ''); codeEl.oninput = () => { codeEl.value = clean(codeEl.value); };
const peer = () => import('./peer.ts'), myName = () => nameEl.value.trim() || 'Runner', rules = (): [number | undefined, number | undefined] => (Q.has('test') ? [+(Q.get('laps') ?? 3), +(Q.get('field') ?? 11)] : [undefined, undefined]); let gen = 0, turnN = 0;
const why = (e: any) => (e?.message === 'no-rtc' ? 'This browser cannot connect to friends. You can still race the computer.' : e?.message === 'full' ? 'That race is full: 11 people are in it.' : e?.type === 'peer-unavailable' ? 'Nobody is racing with that code. Check the four letters.' : 'Could not connect. Check your internet and try again.');
async function captain(room: string, g: number, hold: boolean) {
  const { open } = await peer(); let h: HostSession | null = null; const shut = await open(room, g, (l, n, k) => h?.add(l, n, k)); gen = g; h = new HostSession(myName(), room, ...rules()); h.hold = hold; h.onend = shut;
  h.onsleep = () => { shut(); if (ses === h) { codeEl.value = room; leave('Your device was asleep, so the race went on without you. Press Join to get back in.'); } }; return h;
}
function guest(link: any, room: string, g: number) { const s = new GuestSession(link, room, g); gen = g; s.onlost = bye => { if (ses === s) recover(s, bye); }; return s; }
/** The line broke, or the captain left. Look for the race, and if it is gone, the next in line opens it again. */
async function recover(old: GuestSession, bye: boolean) {
  const my = ++turnN, { find } = await peer(), room = old.room, g = old.gen, up = [1, 2, 3, 4].map(i => g + i), at = Math.max(0, old.order.indexOf(old.meId)), still = () => my === turnN && ses === old; hud.note(bye ? 'The captain left. Finding everyone' : 'Connection lost. Finding the race');
  const go = async (gens: number[], ms: number) => { const { link, gen: n } = await find(room, gens, ms, myName(), key); if (!still()) return link.close(); const s = guest(link, room, n); await s.ready; if (!still()) return s.close(); swapIn(s); };
  const lead = async () => { const h = await captain(room, g + 1, false); if (!still()) return h.close(); swapIn(h); hud.note('You are the captain now. New race!'); };
  const plan = [...(bye ? [] : [() => go([g, ...up], 6000)]), ...(at ? [() => go(up, 7000 + at * 5000), lead] : [lead, () => go(up, 8000)])];
  for (const f of plan) { try { await f(); return; } catch (e) { console.warn('recover', e); if (!still()) return; } }
  codeEl.value = room; leave('The connection to the race was lost. Press Join to try again.');
}
function swapIn(s: Session) { ses = s; mine.length = 0; for (const a of [...actors.values()]) drop(a); hud.finalFor = ''; turnTo(true); invite(); }
function invite() { const on = !!ses?.room; $('#invite').hidden = !on; if (on) $('#invite b').textContent = ses!.room; const w = ses instanceof HostSession && ses.hold; $('#start').hidden = !w; $('#back').textContent = w ? 'Warm up while you wait' : 'Keep racing'; }
const share = async () => { const url = location.origin + location.pathname + '?join=' + ses!.room; try { if (input.touch && navigator.share) return await navigator.share({ title: 'Roof Riot', text: 'Race me on the rooftops!', url }); await navigator.clipboard.writeText(url); hud.note('Link copied. Send it to your friends'); $('#share').textContent = 'Link copied'; setTimeout(() => ($('#share').textContent = 'Invite friends'), 2500); } catch (e: any) { if (e?.name !== 'AbortError') prompt('Send this link to your friends', url); } };
$('#share').onclick = share; const startRace = () => { if (ses instanceof HostSession && ses.hold) { ses.start(); invite(); if (!$('#menu').hidden) { showMenu(false); input.lock(); } } }; $('#start').onclick = startRace; addEventListener('keydown', e => { if (e.code === 'Enter' && ses && $('#menu').hidden) startRace(); });
async function begin(how: 'solo' | 'host' | 'join') {
  const name = myName(), code = codeEl.value; store.set('rr-name', nameEl.value.trim()); err.textContent = ''; if (how === 'join' && code.length !== 4) { err.textContent = 'Type the four letters your friend sees.'; codeEl.focus(); return; }
  sound.wake(); if (how !== 'host') input.lock(); const b = document.querySelectorAll<HTMLButtonElement>('#form button'); b.forEach(x => (x.disabled = true)); if (how !== 'solo') err.textContent = 'Connecting…'; turnN++;
  try {
    if (how === 'host') { const { newCode } = await peer(); for (let i = 0; ; i++) try { ses = await captain(newCode(), 0, true); break; } catch (e: any) { if (e?.type !== 'unavailable-id' || i > 3) throw e; } }
    else if (how === 'join') { const { join } = await peer(), { link, gen: g } = await join(code, [0, 1, 2, 3, 4, 5, 6, 7], 15000, name, key), s = guest(link, code, g); await Promise.race([s.ready, new Promise((_, no) => setTimeout(() => { if (!s.me()) { s.close(); no(new Error('timeout')); } }, 9000))]); ses = s; }
    else ses = new LocalSession(name, ...rules());
    err.textContent = ''; showMenu(how === 'host'); turnTo(true); invite();
  } catch (e) { console.warn(e); if (document.pointerLockElement) document.exitPointerLock(); err.textContent = why(e); }
  b.forEach(x => (x.disabled = false));
}
$('#online').onclick = () => begin('host'); $('#join').onclick = () => begin('join'); $('#solo').onclick = () => begin('solo'); codeEl.onkeydown = e => { if (e.key === 'Enter') begin('join'); }; if (codeEl.value.length === 4) document.body.classList.add('asked');
if (__STATIC__) { $('#online').hidden = $('#joinrow').hidden = true; $('#solo').textContent = 'Start the race'; }
// A captain who looks at another tab must not stop the race for everybody. Timers in a worker keep running there.
const idle = { mx: 0, my: 0, yaw: 0, pitch: 0, btn: 0 }, ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' }))); ticker.onmessage = () => { if (document.hidden && ses instanceof HostSession && ses.guests.length) { idle.yaw = input.yaw; ses.frame(performance.now(), () => idle); if (ses) ses.events.length = 0; } };
addEventListener('pagehide', () => ses?.close());
if (input.touch) document.body.classList.add('touch'); $('#hud').hidden = true; void blank; void groundBelow; void ITEMS;
if (Q.has('test')) Object.assign(window as any, { game: { get ses() { return ses; }, input, actors, renderer, camera, scene, begin, fx, Runner, THREE, frame, Bot: (await import('../shared/bots.ts')).Bot } });
renderer.setAnimationLoop(frame);
