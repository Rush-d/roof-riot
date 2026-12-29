import { legs, corners } from '../shared/track.ts'; import { P, T, I, LAPS, HZ } from '../shared/sim.ts'; import { LOOKS } from './runner.ts';
const $ = <E extends HTMLElement>(q: string) => document.querySelector(q) as E;
export const ITEMS = ['', 'Swap', 'Overdrive', 'Snare', 'Storm'];
const ICON = ['', 'M7 4l-5 5 5 5v-3h9V7H7V4zm10 6v3H8v4h9v3l5-5-5-5z', 'M13 1L4 14h6l-1 9 9-13h-6l1-9z', 'M12 3l3 6 6 1-4 5 1 6-6-3-6 3 1-6-4-5 6-1z', 'M6 14a5 5 0 0 1 1-10 6 6 0 0 1 11 2 4 4 0 0 1 0 8h-3l1-3h-4l-3 6h3l-2 6 7-9H6z'];
const st = (n: number) => (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
export const clock = (steps: number) => { const s = steps / HZ; return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`; };
export class Hud {
  private dots = new Map<string, SVGCircleElement>(); private lastPlace = 0; private boardAt = 0; private cache = new Map<string, string>(); private bigT = '';
  constructor() {
    const xs = corners.map(c => c[0]), zs = corners.map(c => c[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), k = 84 / Math.max(Math.max(...xs) - x0, Math.max(...zs) - z0); this.map = (x, z) => [92 - (x - x0) * k, 94 - (z - z0) * k];
    const d = corners.map((c, i) => (i ? 'L' : 'M') + this.map(c[0], c[1]).map(v => v.toFixed(1)).join(' ')).join('') + 'Z', m = $('#map'), [sx, sy] = this.map(corners[0][0], corners[0][1]); m.innerHTML = `<path d="${d}" fill="none" stroke="#23203a" stroke-width="7" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fffaf0" stroke-width="4" stroke-linejoin="round"/><path d="M${sx - 5} ${sy}h10" stroke="#ff5a3c" stroke-width="3"/>`;
  }
  private map: (x: number, z: number) => [number, number];
  private set(q: string, v: string) { if (this.cache.get(q) !== v) { this.cache.set(q, v); $(q).textContent = v; } }
  note(t: string) { const n = $('#note'); n.textContent = t; n.classList.remove('on'); void n.offsetWidth; n.classList.add('on'); }
  feed(t: string) { const d = document.createElement('div'); d.textContent = t; const f = $('#feed'); f.append(d); while (f.children.length > 5) f.firstChild!.remove(); setTimeout(() => d.remove(), 4000); }
  big(t: string) { if (t !== this.bigT) { this.bigT = t; $('#big').textContent = t; } }
  update(s: any, me: P, meta: any, meId: string, now: number, ping: number, fps: number, online: boolean, lost: boolean, captain: boolean) {
    const n = s.players.size, pl = meta.place; if (pl !== this.lastPlace) { const p = $('#place'); p.className = ''; void p.offsetWidth; p.className = pl < this.lastPlace ? 'up' : 'dn'; this.lastPlace = pl; } this.set('#place b', String(pl)); this.set('#place span', st(pl)); this.set('#place i', '/' + n);
    this.set('#lap', s.phase === 0 ? 'Warm-up' : meta.fin ? 'Finished' : `Lap ${Math.min(s.laps, me.lap + 1)}/${s.laps}`); this.set('#time', meta.fin ? clock(meta.fin) : s.phase === 2 ? clock(s.clock) : s.phase === 0 ? s.clock > 1200 ? (captain ? 'waiting for friends' : 'the captain starts the race') : `starts in ${Math.ceil(s.clock / HZ)}` : '0:00.0'); this.set('#speed b', String(Math.round(Math.hypot(me.vx, me.vz) * 3.6))); this.set('#net', (online ? (lost ? 'Connection lost, trying again…' : captain ? 'you are the captain · ' : `${ping} ms · `) : '') + `${fps} fps · build ${__BUILD__}`);
    const cd = (k: string, f: number, off: boolean) => { const e = $(`.s[data-k=${k}]`), v = `scaleY(${f.toFixed(2)})|${off}`; if (this.cache.get(k) === v) return; this.cache.set(k, v); (e.querySelector('u') as HTMLElement).style.transform = `scaleY(${f.toFixed(2)})`; e.classList.toggle('wait', off); };
    cd('dash', me.dashN ? 0 : 1 - me.dashR / T.dashRegen, !me.dashN); this.set('.s[data-k=dash] em', String(me.dashN)); cd('hook', me.hookCd / 14, false); cd('disc', me.discCd / T.discCd, me.discCd > 0); cd('slam', me.slamCd / T.slamCd, me.slamCd > 0);
    if (this.cache.get('item') !== String(me.item)) { this.cache.set('item', String(me.item)); $('#itemicon').setAttribute('d', ICON[me.item]); $('#itemname').textContent = ITEMS[me.item]; $('.s.item').classList.toggle('none', !me.item); }
    s.players.forEach((p: any, id: string) => { let d = this.dots.get(id); if (!d) { d = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); d.setAttribute('stroke', '#23203a'); $('#map').append(d); this.dots.set(id, d); } const own = id === meId, [x, y] = this.map(p.x, p.z); d.setAttribute('cx', x.toFixed(1)); d.setAttribute('cy', y.toFixed(1)); d.setAttribute('r', own ? '5' : '3'); d.setAttribute('stroke-width', own ? '2' : '1'); d.setAttribute('fill', LOOKS[p.look].suit); if (own && d.nextSibling) d.parentNode!.append(d); });
    for (const [id, d] of this.dots) if (!s.players.has(id)) { d.remove(); this.dots.delete(id); }
    if (now - this.boardAt > 250) { this.boardAt = now; const l: any[] = []; s.players.forEach((p: any, id: string) => l.push({ id, p })); l.sort((a, b) => a.p.place - b.p.place); $('#board').replaceChildren(...l.map(({ id, p }) => { const e = document.createElement('li'), a = document.createElement('s'), i = document.createElement('i'), t = document.createElement('span'); a.textContent = String(p.place); i.style.background = LOOKS[p.look].suit; t.textContent = p.name + (p.away ? ' (away)' : ''); if (id === meId) e.className = 'me'; e.append(a, i, t); return e; })); }
  }
  private tipT = 0;
  tip(t: string) { const e = $('#tip'); clearTimeout(this.tipT); if (!t) { e.classList.remove('on'); return; } const s = document.createElement('span'); s.textContent = t; e.replaceChildren(s); e.classList.add('on'); this.tipT = setTimeout(() => e.classList.remove('on'), 4500) as any; }
  final(s: any, meId: string, on: boolean) {
    const f = $('#final'); f.hidden = !on; $('#skills').hidden = $('#tip').hidden = on; if (!on) return; const me = s.players.get(meId); f.querySelector('h2')!.textContent = me?.place === 1 && me.fin ? 'You win!' : `You came ${me?.place}${st(me?.place ?? 0)}`; f.querySelector('p')!.textContent = `Next race in ${Math.ceil(s.clock / HZ)} seconds`;
    if (this.finalFor === s.players.size + ':' + me?.place) return; this.finalFor = s.players.size + ':' + me?.place; const l: any[] = []; s.players.forEach((p: any, id: string) => l.push({ id, p })); l.sort((a, b) => a.p.place - b.p.place);
    f.querySelector('ol')!.replaceChildren(...l.map(({ id, p }) => { const e = document.createElement('li'); for (const v of [p.place, p.name, p.fin ? clock(p.fin) : 'not finished']) { const q = document.createElement('span'); q.textContent = String(v); e.append(q); } if (id === meId) e.className = 'me'; return e; }));
  }
  finalFor = '';
}
declare const __BUILD__: string;
