// Finding each other: the same way Fort Wizards does it. PeerJS only introduces the devices; after that they talk directly.
// If the captain leaves, the next in line opens the same code one "generation" later, and everybody else finds them there.
import { Peer } from 'peerjs'; import type { Link } from './net.ts';
const Q = new URLSearchParams(location.search), AB = 'BCDFGHJKLMNPRSTVWXZ', PRE = 'roofriot1-', wait = (ms: number) => new Promise(r => setTimeout(r, ms));
export const newCode = () => Array.from({ length: 4 }, () => AB[Math.random() * AB.length | 0]).join('');
const opt = (): any => { const b = Q.get('broker'); if (!b) return { debug: 0 }; const [host, port] = b.split(':'); return { host, port: +port, path: '/', debug: 0, config: { iceServers: [] } }; };
const pid = (room: string, gen: number) => PRE + room.toLowerCase() + (gen ? '-' + gen : '');
const lag = Q.has('test') ? +(Q.get('lag') ?? 0) / 2 : 0, loss = Q.has('test') ? +(Q.get('loss') ?? 0) : 0; // tests only: a slow, lossy line

function wrap(c: any, done: () => void): Link {
  const f: RTCDataChannel = c.peerConnection.createDataChannel('fast', { negotiated: true, id: 77, ordered: false, maxRetransmits: 0 }); f.binaryType = 'arraybuffer'; let over = false;
  const later = (g: () => void) => (lag ? setTimeout(g, lag) : g()), bye = () => { if (!over) { over = true; l.onclose(); done(); } };
  const l: Link = { onmsg() {}, onfast() {}, onclose() {},
    send(m) { later(() => { try { if (c.open) c.send(m); } catch {} }); },
    fast(b) { if (Math.random() < loss) return; later(() => { try { if (f.readyState === 'open' && f.bufferedAmount < 30000) f.send(b); } catch {} }); },
    close() { try { c.close(); } catch {} bye(); } };
  f.onmessage = e => later(() => l.onfast(e.data)); c.on('data', (m: any) => later(() => l.onmsg(m))); c.on('close', bye); c.on('error', bye); return l;
}
/** Opens a code. Every friend who knocks comes out of `joined`. Returns how to shut the door. */
export function open(room: string, gen: number, joined: (l: Link, name: string, key: string) => void): Promise<() => void> {
  return new Promise((ok, no) => {
    if (typeof RTCPeerConnection === 'undefined') return no(new Error('no-rtc'));
    const p = new Peer(pid(room, gen), opt()); let done = false, live = false; const bad = (e: any) => { if (done) return; done = true; p.destroy(); no(e); }, to = setTimeout(() => bad(new Error('timeout')), 12000);
    p.on('open', () => { clearTimeout(to); if (done) return; done = live = true; ok(() => { live = false; setTimeout(() => p.destroy(), 400); }); });
    p.on('error', e => { clearTimeout(to); bad(e); }); p.on('disconnected', () => { if (live && !p.destroyed) setTimeout(() => { try { p.reconnect(); } catch {} }, 1500); });
    p.on('connection', c => c.on('open', () => { if (!live) return c.close(); const m: any = c.metadata ?? {}, l = wrap(c, () => {}); l.onmsg = q => { if (q?.t === 'in') joined(l, String(m.name ?? ''), String(m.key ?? Math.random())); }; })); // they may knock on several doors: only who says 'in' comes in
  });
}
/** Knocks on several doors at once and takes the newest captain who answers. */
export function join(room: string, gens: number[], ms: number, name: string, key: string): Promise<{ link: Link; gen: number }> {
  return new Promise((ok, no) => {
    if (typeof RTCPeerConnection === 'undefined') return no(new Error('no-rtc'));
    const p = new Peer(opt()), all: any[] = []; let done = false, best: { c: any; g: number } | null = null, gone = 0;
    const bad = (e: any) => { if (done) return; done = true; clearTimeout(to); p.destroy(); no(e); }, to = setTimeout(() => (best ? take() : bad(new Error('timeout'))), ms);
    const take = () => { if (done || !best) return; done = true; clearTimeout(to); const { c, g } = best; for (const q of all) if (q !== c) try { q.close(); } catch {} const link = wrap(c, () => setTimeout(() => p.destroy(), 300)); ok({ link, gen: g }); };
    p.on('error', (e: any) => { if (e.type === 'peer-unavailable') { if (++gone >= gens.length && !best) bad(e); } else if (!done) bad(e); });
    p.on('open', () => { for (const g of gens) { const c = p.connect(pid(room, g), { reliable: true, serialization: 'json', metadata: { name, key } }); all.push(c); c.on('open', () => { if (done) return; if (!best || g > best.g) best = { c, g }; setTimeout(take, gens.length === 1 ? 0 : 400); }); } });
  });
}
export async function find(room: string, gens: number[], ms: number, name: string, key: string) { const end = performance.now() + ms; for (;;) try { return await join(room, gens, Math.max(1500, Math.min(5000, end - performance.now())), name, key); } catch (e) { if (performance.now() > end - 800) throw e; await wait(400); } }
