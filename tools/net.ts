// A captain and several guests over a pretend line with delay, jitter and loss, on a pretend clock: a minute of racing takes seconds.
// Usage: tsx tools/net.ts <round trip ms> <guests> <seconds> <loss 0..1> [--check] [--cut]
import { HostSession, GuestSession, Link } from '../client/net.ts'; import { Bot } from '../shared/bots.ts'; import { progress, Cmd, HZ } from '../shared/sim.ts';
const [lag = '100', count = '5', secs = '60', loss = '0'] = process.argv.slice(2), check = process.argv.includes('--check'), cut = process.argv.includes('--cut');
let now = 1000, n = 0; const mail: { at: number; n: number; f: () => void }[] = [], clock = () => now; const post = (ms: number, f: () => void) => mail.push({ at: now + ms, n: n++, f });
let s = 42; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
function pair(): [Link, Link] { const L: any[] = [0, 1].map(() => ({ dead: false, busy: 0, onmsg() {}, onfast() {}, onclose() {} })); L.forEach((l, i) => { const o = L[1 - i], d = () => +lag / 2 + rnd() * +lag * .15;
  l.send = (m: any) => { if (l.dead) return; const j = JSON.stringify(m); let t = d(); if (rnd() < +loss) t += +lag + 50; l.busy = Math.max(l.busy, now + t); post(l.busy - now, () => !o.dead && o.onmsg(JSON.parse(j))); };
  l.fast = (b: ArrayBuffer) => { if (!l.dead && rnd() >= +loss) post(d(), () => !o.dead && o.onfast(b)); }; l.close = () => { if (l.dead) return; l.dead = true; l.onclose(); post(d(), () => { if (!o.dead) { o.dead = true; o.onclose(); } }); }; }); return L as any; }
const host = new HostSession('Cap', 'TEST', 2, 11, clock); host.hold = false;
interface G { s: GuestSession; bot: Bot; rate: number; next: number; ev: any; when: any; un: number; peak: number; fixes: number; jumps: number; last: any; wait: number; key: string; far: number }
const gs: G[] = []; const knock = (name: string, key: string) => { const [a, b] = pair(); let first = a.onmsg; first = (m: any) => { if (m.t === 'in') host.add(a, name, key); }; a.onmsg = first; const g = new GuestSession(b, 'TEST', 0, clock); g.ready.catch(() => {}); return g; };
for (let i = 0; i < +count; i++) gs.push({ s: knock('Net' + i, 'k' + i), bot: new Bot(.5 + i * .08, .3), rate: [16.67, 33, 7, 22, 16.67][i % 5], next: 0, ev: {}, when: {}, un: 0, peak: 0, fixes: 0, jumps: 0, last: null, wait: 0, key: 'k' + i, far: 0 });
const view = (q: any) => ({ front: 0, state: q.state, tickN: Math.floor(now / 16.7), rnd, aimAt: () => '' }) as any, cap = new Bot(.7, .5), P = { x: 0, y: 0, z: 0, yaw: 0 }; let capJump = -1e9, hostNext = 0, lastCut = 0, ids = '';
const end = now + +secs * 1000;
while (now < end) {
  now += 1; for (;;) { let k = -1; mail.forEach((m, i) => { if (m.at <= now && (k < 0 || m.at < mail[k].at || (m.at === mail[k].at && m.n < mail[k].n))) k = i; }); if (k < 0) break; mail.splice(k, 1)[0].f(); }
  if (now >= hostNext) { hostNext = now + 16.67; host.frame(now, () => { const c = cap.think(host.me(), host.match); return c as Cmd; }); for (const e of host.events) if (['swap', 'phase', 'fell'].includes(e.t) && (e.t === 'phase' || e.id === 'me' || e.by === 'me')) capJump = now; for (const e of host.events) for (const g of gs) if (e.id === g.s.meId || e.by === g.s.meId || e.t === 'phase') g.when[e.t] = now; host.events.length = 0; }
  if (cut && !lastCut && now > 21000) { lastCut = now; const g = gs[0]; ids = g.s.meId; (g.s.link as any).close(); g.s = knock('Net0', g.key); g.last = null; g.fixes = 0; }
  for (const g of gs) if (now >= g.next) { g.next = now + g.rate; const q = g.s, p = q.me(), m = q.meta(); let c0 = q.fixes; if (c0 !== g.fixes) { if (q.corr > .02) { const near = ['hit', 'swap', 'phase', 'crate'].some(k => now - (g.when[k] ?? -1e9) < 700 + +lag * 2); if (!near) { g.un++; if (g.un < 4) console.log('  unexplained', q.meId, q.corr.toFixed(3), 'waiting', q.waiting); } g.peak = Math.max(g.peak, q.corr); } g.fixes = c0; }
    if (!p || !m) { q.frame(now, () => ({ mx: 0, my: 0, yaw: 0, pitch: 0, btn: 0 })); continue; } Object.assign(p, { place: m.place, fin: m.fin }); q.frame(now, () => { const c = g.bot.think(q.me()! as any, view(q)); if (rnd() < .004) c.btn |= 16; return c as Cmd; });
    for (const e of q.events) if (e.id === q.meId || e.by === q.meId || e.t === 'phase') { g.ev[e.t] = (g.ev[e.t] ?? 0) + 1; g.when[e.t] = now; } q.events.length = 0; g.wait = Math.max(g.wait, q.waiting);
    q.pose('me', P); if (g.last) { const d = Math.hypot(P.x - g.last.x, P.z - g.last.z), v = d / (now - g.last.now) * 1000; if (v > 60 && now - capJump > 1500) g.jumps++; } g.last = { x: P.x, z: P.z, now }; }
}
console.log(`round trip ${lag} ms, loss ${+loss * 100}%, ${count} guests, ${secs} s, ${host.state.players.size} racers, phase ${host.state.phase}, ${(host.sent / +secs / 1024 / +count).toFixed(1)} KB/s to each guest`);
let bad = 0; for (const g of gs) { const q = g.s, p = q.me(), h = host.state.players.get(q.meId); if (!p || !h) { console.log(' LOST', q.meId); bad++; continue; } if (progress(h) < 2 && !h.fin) bad++; if (g.un > 3 + +secs * +loss) bad++; if (g.jumps) bad++;
  console.log(` ${q.meId} progress ${progress(h).toFixed(2)} place ${h.place} fin ${h.fin} fixes ${g.fixes} unexplained>2cm ${g.un} peak ${g.peak.toFixed(2)} m, unanswered now ${q.waiting} max ${g.wait}, captain jumps in view ${g.jumps}`, JSON.stringify(g.ev)); }
if (cut) { const same = gs[0].s.meId === ids; console.log(' came back as the same runner:', same); if (!same) bad++; }
if (check) { console.log(bad ? 'FAILED' : 'ok'); process.exit(bad ? 1 : 0); } process.exit(0); void HZ;
