// Several clients over real sockets, each steered by a bot brain, without pictures.
// Measures how far the own runner is pulled back, how others move, and the traffic.
import { spawn } from 'node:child_process';
import { NetSession } from '../client/net.ts'; import { Bot } from '../shared/bots.ts'; import { progress, Cmd } from '../shared/sim.ts';
const [lag = '0', count = '4', secs = '35'] = process.argv.slice(2), port = 2600 + (+lag % 977) + +count;
const srv = spawn('npx', ['tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(port), LAG: lag, TEST_RULES: '1', NODE_ENV: 'production' }, stdio: ['ignore', 'pipe', 'inherit'], detached: true });
const stop = (c: number) => { try { process.kill(-srv.pid!); } catch {} process.exit(c); };
await new Promise<void>(ok => srv.stdout!.on('data', d => { if (String(d).includes('Race server')) ok(); }));
const all: any[] = [];
for (let i = 0; i < +count; i++) all.push(await NetSession.join(`http://localhost:${port}`, 'Net' + i, 'test', { laps: 1, diag: 1 }));
console.warn = () => {};
let bytes = 0; all[0].room.connection.transport.ws?.addEventListener('message', (e: any) => bytes += e.data.byteLength ?? e.data.length);
const s = all.map((n, i) => ({ n, bot: new Bot(0.5 + i * 0.1, 0.3), peak: 0, big: 0, own: 0, when: {} as any, jerk: 0, frames: 0, last: null as any, ev: {} as any, away: false, rtt: 0 }));
const view = (n: any) => ({ front: 0, state: n.state, tickN: Math.floor(performance.now() / 16.7), rnd: Math.random, aimAt: (p: any, y: number, q: number, id: string) => all[0].aimHelp?.(p, y, q, id) ?? '' }) as any;
const t0 = performance.now(); let start = 0;
await new Promise<void>(ok => { const iv = setInterval(() => {
  const now = performance.now();
  for (const o of s) {
    const p = o.n.me(), meta = o.n.meta(); if (!meta) continue;
    if (process.env.FREEZE && Math.floor((now - t0) / 1000) % 8 === 7) continue; // short stall of this browser every 8 s
    Object.assign(p, { place: meta.place, fin: meta.fin });
    o.n.frame(now, () => { const c = o.bot.think(p, view(o.n)); if (Math.random() < 0.004) c.btn |= 16; return c as Cmd; });
    const L = o.n.rec.lastCorrection, m = Math.hypot(L.x ?? 0, L.y ?? 0, L.z ?? 0); if (m !== o.last?.m) { if (m > 0.02) { o.big++; setTimeout(() => { if (!['hit', 'swap', 'phase'].some(k => Math.abs(now - (o.when[k] ?? -1e9)) < 600)) { o.own++; console.log('  unexplained', m.toFixed(3), JSON.stringify(o.when)); } }, 300); } if (m > o.peak) o.peak = m; }
    for (const e of o.n.events) if (e.id === o.n.meId || e.by === o.n.meId || e.t === 'phase') { o.ev[e.t] = (o.ev[e.t] ?? 0) + 1; o.when[e.t] = now; } for (const e of [] as any[]) o.ev[e.t] = (o.ev[e.t] ?? 0) + 1; o.n.events.length = 0;
    const other = s[(s.indexOf(o) + 1) % s.length]; const out = { x: 0, y: 0, z: 0, yaw: 0 }; o.n.pose(other.n.meId, out);
    if (o.last) { const v = Math.hypot(out.x - o.last.x, out.z - o.last.z) / Math.max(1, now - o.last.now) * 1000; if (v > 60) o.jerk++; }
    o.last = { ...out, m, now }; o.frames++; o.rtt = o.n.ping();
  }
  if (!start && all[0].state.phase === 2) start = now;
  if (now - t0 > +secs * 1000) { clearInterval(iv); ok(); }
}, 16); });
const sec = (performance.now() - t0) / 1000;
console.log(`lag ${lag} ms, ${count} clients, ${sec.toFixed(0)} s, ${all[0].state.players.size} racers, phase ${all[0].state.phase}, down ${(bytes / sec / 1024).toFixed(1)} KB/s`);
for (const o of s) { const p = o.n.me(), srvp = o.n.meta(); console.log(` rtt ${o.rtt} steps ${o.n.steps} progress ${progress(p).toFixed(2)} place ${srvp.place} fin ${srvp.fin} position corrections>2cm ${o.big}, without a hit or swap ${o.own}, peak ${o.peak.toFixed(2)} m drift ${o.n.drift().toFixed(4)} pending ${o.n.input.pendingCount} jumps-in-view ${o.jerk}`, JSON.stringify(o.ev)); }
stop(0);
