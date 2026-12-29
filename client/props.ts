// Cars, trees, roof things and drones: shapes with colours per corner, packed by tools/assets/props.mjs. Flat shaded, so no normals in the file.
import * as THREE from 'three';
export type Props = Record<string, THREE.BufferGeometry>;
export async function loadProps(base: string): Promise<Props> {
  const r = await fetch(base + 'models/props.bin'); if (!r.ok) throw new Error('props ' + r.status); let raw = await r.arrayBuffer();
  if (new Uint8Array(raw, 0, 2)[0] === 0x1f) raw = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(raw).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), at = 4 + n, out: Props = {}, C = new THREE.Color();
  for (const [name, p] of Object.entries<any>(h)) {
    const pos = new Int16Array(raw, at + p.pos[0], p.pos[1]), c = new Uint8Array(raw, at + p.col[0], p.col[1]), ix = new Uint16Array(raw, at + p.index[0], p.index[1]), P = new Float32Array(ix.length * 3), K = new Float32Array(ix.length * 3);
    for (let i = 0; i < ix.length; i++) { const v = ix[i] * 3; C.setRGB(c[v] / 255, c[v + 1] / 255, c[v + 2] / 255, THREE.SRGBColorSpace); P.set([pos[v] / p.q, pos[v + 1] / p.q, pos[v + 2] / p.q], i * 3); K.set([C.r, C.g, C.b], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(K, 3)); g.computeVertexNormals(); out[name] = g;
  }
  return out;
}
