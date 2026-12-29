// Effects from a few shared parts: one pool of puffs and chips, rings, flashes, ropes, scarves.
import * as THREE from 'three';
const o = new THREE.Object3D(), v = new THREE.Vector3(), w = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s0: number; s1: number; g: number; drag: number; c: THREE.Color; c2: THREE.Color; rx: number; ry: number; long: number }
const MAX = 700;
export class Fx {
  private bits: Bit[] = []; private n = 0; private mesh: THREE.InstancedMesh; private rings: { m: THREE.Mesh; t: number; life: number; r: number }[] = []; private lights: { l: THREE.PointLight; t: number; life: number; p: number }[] = [];
  private ropes: THREE.InstancedMesh; private ropeN = 0; discs: THREE.InstancedMesh; traps: THREE.InstancedMesh; crates: THREE.InstancedMesh; private lines: THREE.InstancedMesh; private ls: { x: number; y: number; z: number }[] = [];
  private scarf: THREE.BufferGeometry; private sp: Float32Array; private pts: Float32Array[] = [];
  constructor(private scene: THREE.Scene) {
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#fff' }), MAX); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.setColorAt(0, C.set('#fff')); scene.add(this.mesh);
    for (let i = 0; i < MAX; i++) this.bits.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 1, life: 0, s0: 0, s1: 0, g: 0, drag: 0, c: new THREE.Color(), c2: new THREE.Color(), rx: 0, ry: 0, long: 1 });
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.12, .5, 40, 1, true), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, side: THREE.DoubleSide, depthWrite: false })); m.visible = false; scene.add(m); this.rings.push({ m, t: 1, life: 1, r: 1 }); }
    for (let i = 0; i < 2; i++) { const l = new THREE.PointLight('#fff', 0, 16, 1.6); scene.add(l); this.lights.push({ l, t: 1, life: 1, p: 0 }); }
    this.ropes = new THREE.InstancedMesh(new THREE.CylinderGeometry(.035, .035, 1, 6), new THREE.MeshStandardMaterial({ color: '#ffe9a8', emissive: '#ffb300', emissiveIntensity: .5 }), 12); this.ropes.frustumCulled = false; scene.add(this.ropes);
    const disc = new THREE.CylinderGeometry(.42, .42, .1, 20); this.discs = new THREE.InstancedMesh(disc, new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#19e0ff', emissiveIntensity: 1.3 }), 24); this.discs.frustumCulled = false; scene.add(this.discs);
    this.traps = new THREE.InstancedMesh(new THREE.ConeGeometry(1.15, .55, 7, 1), new THREE.MeshStandardMaterial({ color: '#5a1fb0', emissive: '#a03cff', emissiveIntensity: .8, flatShading: true }), 40); this.traps.frustumCulled = false; scene.add(this.traps);
    const e = document.createElement('canvas'); e.width = e.height = 128; const c = e.getContext('2d')!; c.fillStyle = '#8b4dff'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#fff'; c.lineWidth = 12; c.strokeRect(6, 6, 116, 116); c.fillStyle = '#ffd23f'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * .6283 - 1.5708, r = i % 2 ? 18 : 42; c.lineTo(64 + Math.cos(a) * r, 66 + Math.sin(a) * r); } c.fill();
    const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; this.crates = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), new THREE.MeshStandardMaterial({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: .35, roughness: .4 }), 24); this.crates.castShadow = true; this.crates.frustumCulled = false; scene.add(this.crates);
    this.lines = new THREE.InstancedMesh(new THREE.BoxGeometry(.018, .018, 1), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .55, depthWrite: false }), 40); this.lines.frustumCulled = false; scene.add(this.lines); for (let i = 0; i < 40; i++) this.ls.push({ x: 0, y: -999, z: 0 });
    // Scarves: 11 ribbons of 8 points in one mesh
    this.sp = new Float32Array(11 * 16 * 3); const idx: number[] = [], col = new Float32Array(11 * 16 * 3).fill(1); for (let r = 0; r < 11; r++) { this.pts.push(new Float32Array(48)); for (let i = 0; i < 7; i++) { const a = r * 16 + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    this.scarf = new THREE.BufferGeometry(); this.scarf.setAttribute('position', new THREE.BufferAttribute(this.sp, 3)); this.scarf.setAttribute('color', new THREE.BufferAttribute(col, 3)); this.scarf.setIndex(idx); const m = new THREE.Mesh(this.scarf, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.frustumCulled = false; scene.add(m);
  }
  bit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, c: string, c2 = c, g = 0, drag = 2, long = 1) {
    const b = this.bits[this.n = (this.n + 1) % MAX]; b.x = x; b.y = y; b.z = z; b.vx = vx; b.vy = vy; b.vz = vz; b.t = 0; b.life = life; b.s0 = s0; b.s1 = s1; b.c.set(c); b.c2.set(c2); b.g = g; b.drag = drag; b.long = long; b.rx = Math.random() * 6; b.ry = Math.random() * 6;
  }
  dust(x: number, y: number, z: number, n: number, sp: number, size = .2) { for (let i = 0; i < n; i++) { const a = i / n * 6.283 + Math.random(), s = sp * (.6 + Math.random() * .7); this.bit(x + Math.sin(a) * .25, y + .1, z + Math.cos(a) * .25, Math.sin(a) * s, .4 + Math.random() * 1.1, Math.cos(a) * s, .3 + Math.random() * .3, size, 0, '#fff7ea', '#e9cdb4', 0, 4); } }
  ring(x: number, y: number, z: number, r: number, life: number, c: string) { const k = this.rings.find(q => q.t >= q.life) ?? this.rings[0]; k.t = 0; k.life = life; k.r = r; k.m.position.set(x, y + .25, z); (k.m.material as THREE.MeshBasicMaterial).color.set(c); k.m.visible = true; }
  flash(x: number, y: number, z: number, c: string, p = 90, life = .22) { const k = this.lights.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b)); k.l.position.set(x, y + .6, z); k.l.color.set(c); k.p = p; k.t = 0; k.life = life; }
  hit(x: number, y: number, z: number, c: string) { // white core, colour, then dark chips
    this.flash(x, y, z, c, 120); for (let i = 0; i < 4; i++) this.bit(x, y, z, 0, 0, 0, .07, .75, .3, '#ffffff', '#ffffff');
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; this.bit(x, y, z, Math.sin(a) * 11, 3 + (i % 3) * 3, Math.cos(a) * 11, .28, .12, .03, '#ffffff', c, 12, 3, 5); }
    for (let i = 0; i < 12; i++) this.bit(x, y, z, (Math.random() - .5) * 9, 2 + Math.random() * 6, (Math.random() - .5) * 9, .7 + Math.random() * .4, .13, .02, c, '#3b2348', 20, .6);
  }
  slam(x: number, y: number, z: number, r: number) {
    this.ring(x, y, z, r, .34, '#ffffff'); this.ring(x, y, z, r * .72, .5, '#ff8a1f'); this.flash(x, y, z, '#ff9a3c', 220, .28);
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; this.bit(x + Math.sin(a), y + .2, z + Math.cos(a), Math.sin(a) * 17, 1 + Math.random() * 2.5, Math.cos(a) * 17, .5 + Math.random() * .3, .42, .05, '#fff2dc', '#c99a7d', 0, 4.5); if (i % 2) this.bit(x, y + .3, z, Math.sin(a) * 6, 6 + Math.random() * 7, Math.cos(a) * 6, .9, .16, .05, '#a8705c', '#4a2f3c', 24, .3); }
  }
  bolt(x: number, y: number, z: number) { for (let i = 0; i < 14; i++) { const k = (Math.sin(i * 12.9) * .9); this.bit(x + k, y + i * 1.1, z + Math.cos(i * 7.7) * .9, 0, 0, 0, .2 + (i % 3) * .05, .3, .02, '#ffffff', '#b98cff', 0, 0, 3.4); } this.flash(x, y + 1, z, '#c9a6ff', 260, .25); this.ring(x, y, z, 2.6, .3, '#d9c2ff'); }
  ropeStart() { this.ropeN = 0; }
  rope(a: THREE.Vector3, b: THREE.Vector3) { o.position.copy(a).add(b).multiplyScalar(.5); v.copy(b).sub(a); const l = v.length(); o.quaternion.setFromUnitVectors(up, v.divideScalar(l)); o.scale.set(1, l, 1); o.updateMatrix(); if (this.ropeN < 12) this.ropes.setMatrixAt(this.ropeN++, o.matrix); }
  ropeEnd() { this.ropes.count = this.ropeN; this.ropes.instanceMatrix.needsUpdate = true; }
  scarfColor(slot: number, c: string) { C.set(c); const a = this.scarf.attributes.color as THREE.BufferAttribute; for (let i = 0; i < 16; i++) { const k = 1 - i / 60; a.setXYZ(slot * 16 + i, C.r * k, C.g * k, C.b * k); } a.needsUpdate = true; }
  scarfMove(slot: number, neck: THREE.Vector3 | null, vx: number, vy: number, vz: number, dt: number, t: number) {
    const p = this.pts[slot], S = .17; if (!neck) { for (let i = 0; i < 16; i++) this.sp.fill(0, slot * 48, slot * 48 + 48); return; }
    if (Math.hypot(p[0] - neck.x, p[1] - neck.y, p[2] - neck.z) > 5) for (let i = 0; i < 8; i++) { p[i * 6] = p[i * 6 + 3] = neck.x; p[i * 6 + 1] = p[i * 6 + 4] = neck.y - i * S; p[i * 6 + 2] = p[i * 6 + 5] = neck.z; }
    p[0] = neck.x; p[1] = neck.y; p[2] = neck.z; const sp = Math.hypot(vx, vz), f = Math.min(1, dt * 60);
    for (let i = 1; i < 8; i++) { const a = i * 6, q = a - 6, wave = Math.sin(t * 17 - i * 1.1 + slot) * (.012 + sp * .0011) * i; for (let k = 0; k < 3; k++) { const old = p[a + k]; p[a + k] += (p[a + k] - p[a + 3 + k]) * .82 * f; p[a + 3 + k] = old; } p[a + 1] -= .011 * f; const l = sp || 1; p[a] += (vz / l * wave * .3 - vx * .0016) * f; p[a + 2] += (-vx / l * wave * .3 - vz * .0016) * f; p[a + 1] += wave * .22 * f;
      const x = p[a] - p[q], y = p[a + 1] - p[q + 1], z = p[a + 2] - p[q + 2], d = Math.hypot(x, y, z) || 1, m = S / d; p[a] = p[q] + x * m; p[a + 1] = p[q + 1] + y * m; p[a + 2] = p[q + 2] + z * m; }
    for (let i = 0; i < 8; i++) { const h = .1 - i * .006, a = i * 6, b = slot * 48 + i * 6; this.sp[b] = p[a]; this.sp[b + 1] = p[a + 1] + h; this.sp[b + 2] = p[a + 2]; this.sp[b + 3] = p[a] + .02; this.sp[b + 4] = p[a + 1] - h; this.sp[b + 5] = p[a + 2] + .02; }
    this.scarf.attributes.position.needsUpdate = true;
  }
  update(dt: number, cam: THREE.Camera, vel: { vx: number; vy: number; vz: number }) {
    let n = 0; for (const b of this.bits) { if (b.t >= b.life) continue; b.t += dt; const u = Math.min(1, b.t / b.life), d = Math.exp(-b.drag * dt); b.vx *= d; b.vz *= d; b.vy = b.vy * d - b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const s = b.s0 + (b.s1 - b.s0) * u; if (s <= .002) continue;
      o.position.set(b.x, b.y, b.z); if (b.long > 1) { v.set(b.vx, b.vy, b.vz); if (v.lengthSq() < .01) v.set(Math.sin(b.rx), 2, Math.cos(b.rx)); o.quaternion.setFromUnitVectors(up, v.normalize()); o.scale.set(s, s * b.long, s); } else { o.rotation.set(b.rx + b.t * 5, b.ry + b.t * 4, 0); o.scale.setScalar(s); } o.updateMatrix(); this.mesh.setMatrixAt(n, o.matrix); this.mesh.setColorAt(n++, C.copy(b.c).lerp(b.c2, u)); }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    for (const r of this.rings) { if (r.t >= r.life) { r.m.visible = false; continue; } r.t += dt; const u = Math.min(1, r.t / r.life), e = 1 - (1 - u) ** 3; r.m.scale.set(r.r * e + .2, 1.6 * (1 - u) + .1, r.r * e + .2); (r.m.material as THREE.MeshBasicMaterial).opacity = (1 - u) * .85; }
    for (const l of this.lights) { l.t += dt; l.l.intensity = Math.max(0, 1 - l.t / l.life) * l.p; }
    // Streaks past the camera when it gets fast
    const sp = Math.hypot(vel.vx, vel.vy, vel.vz), many = Math.round(Math.max(0, Math.min(1, (sp - 15) / 13)) * 40); this.lines.count = many; if (!many) return; v.set(vel.vx, vel.vy, vel.vz).divideScalar(sp); o.quaternion.setFromUnitVectors(w.set(0, 0, 1), v); o.scale.set(1, 1, .8 + sp * .07);
    for (let i = 0; i < many; i++) { const l = this.ls[i]; w.set(l.x, l.y, l.z).sub(cam.position); const f = w.dot(v); if (f < -3 || w.lengthSq() > 1400) { const a = Math.random() * 6.283, r = 3 + Math.random() * 6; w.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyQuaternion(cam.quaternion).addScaledVector(v, 14 + Math.random() * 20).add(cam.position); l.x = w.x; l.y = w.y; l.z = w.z; } o.position.set(l.x, l.y, l.z); o.updateMatrix(); this.lines.setMatrixAt(i, o.matrix); } this.lines.instanceMatrix.needsUpdate = true;
  }
}
