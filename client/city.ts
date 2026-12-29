// Draws the course from the same boxes the rules use, plus the city around it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { boxes, pads, anchors, legs, corners, CORNER_HALF, Box } from '../shared/track.ts';

export const CLOUD = -7;
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = true) {
  const e = document.createElement('canvas'); e.width = w; e.height = h; draw(e.getContext('2d')!); const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const speck = (c: CanvasRenderingContext2D, w: number, h: number, n: number, a: number) => { for (let i = 0; i < n; i++) { c.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${rnd() * a})`; const s = 1 + rnd() * 3; c.fillRect(rnd() * w, rnd() * h, s, s); } };
const tex = {
  deck: () => canvas(512, 512, c => { // 6 m of roof: slabs with joints, stains and wear
    c.fillStyle = '#f2ece0'; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = 226 + rnd() * 24; c.fillStyle = `rgb(${v},${v - 5},${v - 14})`; c.fillRect(i * 128 + 2, j * 128 + 2, 124, 124); }
    for (let i = 0; i < 14; i++) { const x = rnd() * 512, y = rnd() * 512, r = 20 + rnd() * 70, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(120,95,70,.10)'); g.addColorStop(1, 'rgba(120,95,70,0)'); c.fillStyle = g; c.fillRect(0, 0, 512, 512); }
    speck(c, 512, 512, 2600, .09); c.fillStyle = 'rgba(80,60,50,.38)'; for (let i = 0; i < 4; i++) { c.fillRect(i * 128 - 1, 0, 3, 512); c.fillRect(0, i * 128 - 1, 512, 3); } }),
  house: () => canvas(512, 512, c => { // 8 m wide, 8 m high: two floors of windows
    c.fillStyle = '#fff'; c.fillRect(0, 0, 512, 512); speck(c, 512, 512, 1500, .06);
    for (let j = 0; j < 2; j++) { c.fillStyle = 'rgba(60,30,40,.16)'; c.fillRect(0, j * 256 + 236, 512, 12); c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(0, j * 256 + 230, 512, 6);
      for (let i = 0; i < 3; i++) { const x = i * 170.6 + 40, y = j * 256 + 50; c.fillStyle = 'rgba(50,25,45,.35)'; c.fillRect(x - 6, y - 6, 104, 150); const g = c.createLinearGradient(x, y, x + 60, y + 140); g.addColorStop(0, '#4d7f9e'); g.addColorStop(.5, '#28465f'); g.addColorStop(1, '#1b2c42'); c.fillStyle = g; c.fillRect(x, y, 92, 138);
        c.fillStyle = 'rgba(255,244,214,.55)'; c.beginPath(); c.moveTo(x + 8, y + 70); c.lineTo(x + 50, y + 4); c.lineTo(x + 68, y + 4); c.lineTo(x + 8, y + 98); c.fill(); c.fillStyle = '#fff'; c.fillRect(x + 43, y, 6, 138); c.fillRect(x, y + 60, 92, 5); c.fillRect(x - 10, y + 138, 112, 9);
        if (rnd() < .5) { c.fillStyle = '#ff7a4d'; for (let q = 0; q < 6; q++) { c.fillStyle = q % 2 ? '#fff' : '#ff7a4d'; c.fillRect(x - 8 + q * 18, y - 14, 18, 26); } } } } }),
  wall: () => canvas(512, 512, c => { // 6 m of running wall
    c.fillStyle = '#10a7a0'; c.fillRect(0, 0, 512, 512); c.fillStyle = '#0c8f8d'; for (let i = 0; i < 4; i++) c.fillRect(i * 128, 0, 5, 512); c.fillStyle = '#19c5b8'; for (let i = 0; i < 4; i++) c.fillRect(i * 128 + 5, 0, 4, 512);
    c.lineWidth = 34; c.strokeStyle = '#eafff6'; c.lineJoin = 'miter'; for (const x of [70, 150]) { c.beginPath(); c.moveTo(x, 150); c.lineTo(x + 90, 256); c.lineTo(x, 362); c.stroke(); } speck(c, 512, 512, 1600, .1); }),
  bar: () => canvas(256, 128, c => { c.fillStyle = '#ffc21a'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#2a2235'; for (let i = -1; i < 5; i++) { c.beginPath(); c.moveTo(i * 64, 128); c.lineTo(i * 64 + 32, 128); c.lineTo(i * 64 + 96, 0); c.lineTo(i * 64 + 64, 0); c.fill(); } }),
  boost: () => canvas(256, 256, c => { c.fillStyle = '#d61f69'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#ffd9ec'; for (const y of [30, 115, 200]) { c.beginPath(); c.moveTo(30, y + 50); c.lineTo(128, y - 20); c.lineTo(226, y + 50); c.lineTo(226, y + 22); c.lineTo(128, y - 48); c.lineTo(30, y + 22); c.fill(); } }),
  bounce: () => canvas(256, 256, c => { c.fillStyle = '#2f8f1f'; c.fillRect(0, 0, 256, 256); c.lineWidth = 20; for (const r of [100, 62, 24]) { c.strokeStyle = r === 62 ? '#fff' : '#c6ff5e'; c.beginPath(); c.arc(128, 128, r, 0, 7); c.stroke(); } }),
};
/** A box with texture coordinates in metres, so nothing is stretched. */
function solid(hx: number, hy: number, hz: number, m: number, color: THREE.ColorRepresentation, sideShade = 1): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), uv = g.attributes.uv, n = g.attributes.normal, p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(color);
  for (let i = 0; i < p.count; i++) {
    const X = Math.abs(n.getX(i)) > .5, Y = Math.abs(n.getY(i)) > .5; uv.setXY(i, (X ? p.getZ(i) + hz : p.getX(i) + hx) / m, (Y ? p.getZ(i) + hz : p.getY(i) - hy) / m);
    const s = Y ? 1 : sideShade; col[i * 3] = c.r * s; col[i * 3 + 1] = c.g * s; col[i * 3 + 2] = c.b * s;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
const place = (g: THREE.BufferGeometry, x: number, y: number, z: number, yaw = 0, pitch = 0) => { g.rotateX(-pitch); g.rotateY(yaw); g.translate(x, y, z); return g; };
const HOUSES = ['#f08a5d', '#f6c177', '#e8655a', '#f2dcc0', '#d9839a', '#7fb7b2', '#f3a67d', '#c96a56'];
const TINT = ['#fff4e2', '#ffe3cf', '#e9f4ee', '#fff0cc', '#ffe6e0', '#f0ecff', '#ffe9c9', '#e6f3ff'];

export async function buildCity(scene: THREE.Scene, base = './') {
  const deck: THREE.BufferGeometry[] = [], house: THREE.BufferGeometry[] = [], wall: THREE.BufferGeometry[] = [], bar: THREE.BufferGeometry[] = [], flat: THREE.BufferGeometry[] = [], boost: THREE.BufferGeometry[] = [], bounce: THREE.BufferGeometry[] = [];
  const plain = (hx: number, hy: number, hz: number, x: number, y: number, z: number, yaw: number, c: string, pitch = 0) => flat.push(place(solid(hx, hy, hz, 1, c), x, y, z, yaw, pitch));
  const local = (b: Box, lx: number, ly: number, lz: number) => [b.x + b.ax[0] * lx + b.ay[0] * ly + b.az[0] * lz, b.y + b.ay[1] * ly + b.az[1] * lz, b.z + b.ax[2] * lx + b.ay[2] * ly + b.az[2] * lz] as const;
  for (const b of boxes) {
    const corner = b.hx === CORNER_HALF && b.hz === CORNER_HALF;
    if (b.kind === 'deck') {
      deck.push(place(solid(b.hx, b.hy, b.hz, 6, TINT[b.leg], .8), b.x, b.y, b.z, b.yaw, b.pitch));
      for (const e of [1, -1]) { // white lips, and a bright line where you jump off
        const [x, y, z] = local(b, 0, b.hy + .012, e * (b.hz - .3)); if (!corner) plain(b.hx, .012, .3, x, y, z, b.yaw, e > 0 ? '#ff5a3c' : '#ffffff', b.pitch);
        const [x2, y2, z2] = local(b, e * (b.hx - .1), b.hy + .012, 0); if (!corner && b.hx > 1.5) plain(.1, .012, b.hz, x2, y2, z2, b.yaw, '#ffffff', b.pitch);
        const [x3, y3, z3] = local(b, 0, -.1, e * (b.hz + .06)); plain(b.hx + .06, .22, .06, x3, y3, z3, b.yaw, '#fffaf0', b.pitch); const [x4, y4, z4] = local(b, e * (b.hx + .06), -.1, 0); plain(.06, .22, b.hz + .1, x4, y4, z4, b.yaw, '#fffaf0', b.pitch);
      }
      const foot = CLOUD - 14, c = HOUSES[(b.leg * 3 + Math.round(Math.abs(b.x + b.z))) % HOUSES.length];
      if (Math.abs(b.pitch) < .01 && b.hx > 2) { const top = b.y - b.hy, h = (top - foot) / 2; house.push(place(solid(b.hx - .45, h, b.hz - .45, 8, c, 1), b.x, top - h, b.z, b.yaw)); }
      else for (const lz of [-.7, 0, .7]) for (const lx of b.hx > 2 ? [-.8, .8] : [0]) { // ramps and beams stand on posts
        const [x, y, z] = local(b, lx * b.hx, -b.hy, lz * b.hz), h = (y - foot) / 2; plain(.28, h, .28, x, y - h, z, b.yaw, '#8a5a6b'); if (lx <= 0) { const [x5, y5, z5] = local(b, 0, -b.hy - .5, lz * b.hz); plain(b.hx * .85, .18, .18, x5, y5, z5, b.yaw, '#a86c78'); }
      }
    } else if (b.kind === 'wall') {
      wall.push(place(solid(b.hx, b.hy, b.hz, 6, '#ffffff', 1), b.x, b.y, b.z, b.yaw));
      for (const e of [1, -1]) { const [x, y, z] = local(b, 0, e * (b.hy + .12), 0); plain(.5, .12, b.hz + .15, x, y, z, b.yaw, '#fffaf0'); const [x2, , z2] = local(b, 0, 0, e * (b.hz + .08)); plain(.5, b.hy, .1, x2, b.y, z2, b.yaw, '#fffaf0'); }
      for (const lz of [-.75, 0, .75]) { const [x, , z] = local(b, 0, 0, lz * b.hz), y = b.y - b.hy, h = (y - CLOUD + 14) / 2; plain(.3, h, .3, x, y - h, z, b.yaw, '#8a5a6b'); }
    } else { bar.push(place(solid(b.hx, b.hy, b.hz, 3, '#ffffff', 1), b.x, b.y, b.z, b.yaw)); for (const e of [1, -1]) { const [x, , z] = local(b, e * (b.hx - .15), 0, 0); plain(.15, 2.2, .15, x, b.y - 1.6, z, b.yaw, '#4a3550'); } }
  }
  for (const b of pads) { const g = solid(b.hx, .06, b.hz, 1, '#fff'), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / b.hx / 2 * (b.kind === 'boost' ? Math.max(1, Math.round(b.hx / 1.5)) : 1) + (b.kind === 'boost' ? 0 : .5), (p.getZ(i) / b.hz + 1) / 2); (b.kind === 'boost' ? boost : bounce).push(place(g, b.x, b.y + .02, b.z, b.yaw, b.pitch)); }

  // Signs at every corner: a big arrow to where it goes on.
  legs.forEach((l, i) => {
    const q = legs[(i + legs.length - 1) % legs.length], turn = Math.atan2(Math.sin(l.yaw - q.yaw), Math.cos(l.yaw - q.yaw)), side = turn > 0 ? 1 : -1; if (!i) return; // +1: to the runner's left
    const x = l.x + q.fx * 10.5, z = l.z + q.fz * 10.5, y = l.y + 4.2; plain(3.6, 1.5, .15, x, y, z, q.yaw, '#23203a'); for (const e of [-2.8, 2.8]) plain(.14, 3.4, .14, x + q.rx * e, y - 3.4, z + q.rz * e, q.yaw, '#4a3550');
    for (let k = -1; k < 2; k++) for (const s of [1, -1]) { const g = solid(.72, .19, .06, 1, '#ffd23f'); g.rotateZ(s * .85); g.translate(0, s * .541, 0); const o = -(k * 1.9) * side; if (side < 0) g.rotateZ(0); else g.rotateZ(Math.PI); g.translate(-o, 0, -.2); flat.push(place(g, x, y, z, q.yaw)); }
  });

  const near = (x: number, z: number) => legs.reduce((m, l) => { const d = Math.max(0, Math.min(l.len, (x - l.x) * l.fx + (z - l.z) * l.fz)); return Math.min(m, Math.hypot(x - l.x - l.fx * d, z - l.z - l.fz * d)); }, 1e9);
  const roofs: { x: number; y: number; z: number; w: number; near: number }[] = [];
  for (let i = 0; i < 900 && roofs.length < 170; i++) {
    const a = rnd() * 6.283, r = 40 + rnd() * 250, x = 90 + Math.cos(a) * r, z = 45 + Math.sin(a) * r, n = near(x, z), w = 7 + rnd() * 9; if (n < 17 + w || roofs.some(o => Math.hypot(o.x - x, o.z - z) < w + o.w + 3)) continue;
    const y = -3 + rnd() * (n > 60 ? 38 : 19), yaw = Math.floor(rnd() * 6) * .5, d = w * (.7 + rnd() * .5), h = (y - CLOUD + 12) / 2, c = HOUSES[Math.floor(rnd() * HOUSES.length)]; roofs.push({ x, y, z, w, near: n });
    house.push(place(solid(w * .7, h, d * .7, 8, c, 1), x, y - h, z, yaw)); deck.push(place(solid(w * .7 + .4, .5, d * .7 + .4, 6, '#fff2dd', .85), x, y + .3, z, yaw));
    if (rnd() < .5) { const g = solid(w * .25, 1.4, d * .25, 8, c, 1); house.push(place(g, x + w * .2, y + 2, z, yaw)); plain(w * .25 + .2, .15, d * .25 + .2, x + w * .2, y + 3.5, z, yaw, '#fffaf0'); }
    if (rnd() < .4) { const t = new THREE.CylinderGeometry(1.7, 1.7, 2.8, 14), cone = new THREE.ConeGeometry(2, 1.2, 14); for (const [g, yy, cc] of [[t, 4.2, '#b5654a'], [cone, 6.2, '#7a4552']] as const) { const cl = new THREE.Color(cc), n2 = g.attributes.position.count, arr = new Float32Array(n2 * 3); for (let k = 0; k < n2; k++) arr.set([cl.r, cl.g, cl.b], k * 3); g.setAttribute('color', new THREE.BufferAttribute(arr, 3)); g.translate(x - w * .3, y + yy, z); flat.push(g); } for (const [ex, ez] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) plain(.12, 1.4, .12, x - w * .3 + ex, y + 1.6, z + ez, 0, '#6b4a5a'); }
  }
  // Small roof things on the course's own buildings, beside the running line.
  for (const b of boxes) if (b.kind === 'deck' && Math.abs(b.pitch) < .01 && b.hx > 4.4 && b.hz > 5 && b.hx !== CORNER_HALF) for (const e of [1, -1]) { const [x, y, z] = local(b, e * (b.hx + 1.6), -2.4, (rnd() - .5) * b.hz); plain(1.3, .8, .9, x, y, z, b.yaw, '#dfe6e6'); plain(.9, .06, .6, x, y + .85, z, b.yaw, '#5a6a78'); }

  const mat = (map: THREE.Texture | null, o: any = {}) => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .85, ...o });
  const put = (list: THREE.BufferGeometry[], m: THREE.Material, cast = true) => { const mesh = new THREE.Mesh(mergeGeometries(list.map(g => (g.index ? g.toNonIndexed() : g)))!, m); mesh.castShadow = cast; mesh.receiveShadow = true; scene.add(mesh); return mesh; };
  put(deck, mat(tex.deck())); put(house, mat(tex.house())); put(wall, mat(tex.wall(), { roughness: .5 })); put(bar, mat(tex.bar())); put(flat, mat(null));
  const tBoost = tex.boost(); put(boost, mat(tBoost, { emissive: '#ff2e88', emissiveMap: tBoost, emissiveIntensity: .7 }), false); const tb = tex.bounce(); put(bounce, mat(tb, { emissive: '#7bff3a', emissiveMap: tb, emissiveIntensity: .35 }), false);

  // Start gate
  const l0 = legs[0], gate = canvas(1024, 192, c => { c.fillStyle = '#23203a'; c.fillRect(0, 0, 1024, 192); for (let i = 0; i < 32; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#fff' : '#23203a'; c.fillRect(i * 32, j * 24, 32, 24); c.fillRect(i * 32, 144 + j * 24, 32, 24); } c.fillStyle = '#ffd23f'; c.font = '900 84px "Arial Black",Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ROOF RIOT', 512, 100); }, false);
  const gx = l0.x + l0.fx * 7, gz = l0.z + l0.fz * 7, banner = new THREE.Mesh(new THREE.BoxGeometry(14, 2.6, .4), new THREE.MeshStandardMaterial({ map: gate, roughness: .7 })); banner.position.set(gx, l0.y + 6.4, gz); banner.rotation.y = l0.yaw + Math.PI; banner.castShadow = true; scene.add(banner);
  const post = new THREE.Mesh(mergeGeometries([place(solid(.35, 3.9, .35, 1, '#ff5a3c'), gx + l0.rx * 6.7, l0.y + 3.9, gz + l0.rz * 6.7, l0.yaw), place(solid(.35, 3.9, .35, 1, '#ff5a3c'), gx - l0.rx * 6.7, l0.y + 3.9, gz - l0.rz * 6.7, l0.yaw)])!, mat(null)); post.castShadow = true; scene.add(post);

  // Grapple rings hang under striped balloons
  const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(1.05, .2, 10, 28), new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ffa600', emissiveIntensity: .75, roughness: .4 }), anchors.length);
  const bp: THREE.Vector2[] = []; for (let i = 0; i <= 14; i++) { const t = i / 14, r = Math.sin(Math.pow(t, .72) * Math.PI) * 3 + (i === 0 ? .7 : 0); bp.push(new THREE.Vector2(Math.max(.001, r + (t < .3 ? .55 * (1 - t / .3) : 0)), t * 7.4)); }
  const bg = new THREE.LatheGeometry(bp, 24).toNonIndexed(), bc = new Float32Array(bg.attributes.position.count * 3), A = new THREE.Color('#ff5a3c'), B = new THREE.Color('#fff3d6'); for (let i = 0; i < bc.length / 3; i += 3) { const x = bg.attributes.position.getX(i) + bg.attributes.position.getX(i + 1) + bg.attributes.position.getX(i + 2), z = bg.attributes.position.getZ(i) + bg.attributes.position.getZ(i + 1) + bg.attributes.position.getZ(i + 2), c = Math.floor((Math.atan2(z, x) / 6.2832 + 1) * 12) % 2 ? A : B; for (let k = 0; k < 3; k++) bc.set([c.r, c.g, c.b], (i + k) * 3); } bg.setAttribute('color', new THREE.BufferAttribute(bc, 3)); bg.deleteAttribute('uv');
  const parts = [bg]; for (const [x, z] of [[.5, 0], [-.5, 0], [0, .5], [0, -.5]]) { const g = new THREE.CylinderGeometry(.03, .03, 2.4, 5).toNonIndexed(); g.translate(x, -1, z); g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3).fill(.25); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(g); }
  const balloons = new THREE.InstancedMesh(mergeGeometries(parts)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7 }), anchors.length + 9); balloons.castShadow = true; const far = Array.from({ length: 9 }, () => ({ x: -90 + rnd() * 360, y: 30 + rnd() * 45, z: -140 + rnd() * 370, s: 1.2 + rnd() * 1.6 })).filter(f => near(f.x, f.z) > 30);
  balloons.count = anchors.length + far.length; scene.add(rings, balloons); const o = new THREE.Object3D();

  // Clouds the city stands in
  const puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ color: '#fff6ee', roughness: 1, emissive: '#ffb9a0', emissiveIntensity: .22 }), 420); let pn = 0;
  for (let i = 0; i < 420; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 330, x = 90 + Math.cos(a) * r, z = 45 + Math.sin(a) * r, s = 11 + rnd() * 17; o.position.set(x, CLOUD - s * .32 - rnd() * 2, z); o.rotation.set(0, rnd() * 6, 0); o.scale.set(s, s * (.3 + rnd() * .16), s * (.7 + rnd() * .4)); o.updateMatrix(); puff.setMatrixAt(pn++, o.matrix); } scene.add(puff);
  const sea = new THREE.Mesh(new THREE.CircleGeometry(700, 40), new THREE.MeshBasicMaterial({ color: '#ffdcc6' })); sea.rotation.x = -Math.PI / 2; sea.position.set(90, CLOUD - 2.5, 45); scene.add(sea);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(650, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: new THREE.Vector3(-.62, .42, .5).normalize() } }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 sun;float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(vec3(1.,.80,.66),vec3(.46,.77,.93),smoothstep(0.,.26,y));c=mix(c,vec3(.10,.38,.78),smoothstep(.2,.95,y));float s=max(dot(v,sun),0.);c+=vec3(1.,.75,.45)*(pow(s,9.)*.22+pow(s,900.)*2.);
    vec2 p=v.xz/(y+.12)*vec2(1.1,2.6);float k=n(p)*.55+n(p*2.3)*.3+n(p*5.1)*.15;c=mix(c,vec3(1.,.97,.94),smoothstep(.56,.8,k)*smoothstep(.06,.25,y)*.75);gl_FragColor=vec4(c,1.);}` })); sky.position.set(90, 0, 45); scene.add(sky);

  // Library models (CC0) on roofs
  const load = new GLTFLoader();
  const scatter = async (file: string, height: number, list: { x: number; y: number; z: number }[]) => { try {
    const root = (await load.loadAsync(base + 'models/' + file + '.glb')).scene; root.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(root), s = height / (bb.max.y - bb.min.y), fix = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2));
    root.traverse((q: any) => { if (!q.isMesh) return; const im = new THREE.InstancedMesh(q.geometry, q.material, list.length); list.forEach((p, i) => { o.position.set(p.x, p.y, p.z); const k = .8 + (i * .37 % 1) * .45; o.scale.setScalar(k); o.rotation.set(0, i * 2.4, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix.clone().multiply(fix).multiply(q.matrixWorld)); }); im.castShadow = im.receiveShadow = true; scene.add(im); });
  } catch (e) { console.warn('model missing', file, e); } };
  const spots = (k: number) => roofs.filter((_, i) => i % 3 === k).flatMap(r => [[.35, .3], [-.35, -.1], [.1, -.4]].map(([a, b]) => ({ x: r.x + a * r.w, y: r.y + .8, z: r.z + b * r.w }))), side: { x: number; y: number; z: number }[] = [];
  corners.forEach((c, i) => { const l = legs[i], q = legs[(i + 7) % 8]; let bx = l.fx - q.fx, bz = l.fz - q.fz; const n = Math.hypot(bx, bz); if (n < .3) return; bx /= -n; bz /= -n; side.push({ x: c[0] + bx * 6.2 + l.rx * 2, y: c[2], z: c[1] + bz * 6.2 + l.rz * 2 }); });
  await Promise.all([scatter('low-poly-tall-palm-tree', 5.5, [...spots(0), ...side]), scatter('low-poly-game-oak-tree', 5, spots(1)), scatter('low-poly-round-pine-tree', 5, spots(2)), scatter('cooling-tower', 15, roofs.filter(r => r.near > 70).filter((_, i) => i % 7 === 0).map(r => ({ x: r.x, y: r.y, z: r.z })))]);

  return (t: number) => {
    anchors.forEach((a, i) => { o.scale.setScalar(1); const b = Math.sin(t * .8 + i) * .12; o.position.set(a.x, a.y + b * .3, a.z); o.rotation.set(0, legs[a.leg].yaw + Math.sin(t * .6 + i) * .2, 0); o.updateMatrix(); rings.setMatrixAt(i, o.matrix); o.position.y = a.y + 3.1 + b; o.updateMatrix(); balloons.setMatrixAt(i, o.matrix); });
    far.forEach((f, i) => { o.position.set(f.x + Math.sin(t * .05 + i) * 8, f.y + Math.sin(t * .3 + i * 2) * 1.5, f.z); o.scale.setScalar(f.s); o.rotation.set(0, t * .04 + i, 0); o.updateMatrix(); balloons.setMatrixAt(anchors.length + i, o.matrix); }); rings.instanceMatrix.needsUpdate = balloons.instanceMatrix.needsUpdate = true; tBoost.offset.y = -(t * 1.1) % 1;
  };
}
