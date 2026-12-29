// Plays races without graphics. Shows whether the course can be finished and where racers fall.
import { Match, State, PH } from '../shared/match.ts'; import { blank, HZ } from '../shared/sim.ts'; import { legs, LAP_LENGTH } from '../shared/track.ts';
const races = +(process.argv[2] ?? 3); const falls = legs.map(() => 0), hits: Record<string, number> = {}; const t0 = Date.now(); let steps = 0;
let dnf = 0; const time = legs.map(() => 0);
for (let r = 0; r < races; r++) {
  const state: State = { phase: PH.WARM, clock: 1, players: new Map(), shots: new Map(), traps: new Map(), crates: [] };
  const m = new Match(state, { racer: () => blank() as any, shot: () => ({} as any), trap: () => ({} as any) }, e => {
    if (state.phase === PH.RACE && e.t === 'fell') falls[state.players.get(e.id!)!.leg]++; if (['hit', 'swap', 'storm', 'block', 'over', 'slam', 'disc', 'trap'].includes(e.t)) { const k = e.t + (e.t === 'hit' ? e.v : ''); hits[k] = (hits[k] ?? 0) + 1; } }, 11, 3, 77 + r * 991);
  while (state.phase !== PH.DONE && steps < 60 * 60 * 40) { m.tick(); steps++; if (state.phase === PH.RACE) state.players.forEach(p => { if (!p.fin) time[p.leg] += 1 / HZ; }); }
  state.players.forEach(p => { if (!p.fin) dnf++; }); console.log('race', r, [...state.players.values()].sort((a, b) => a.place - b.place).map(p => p.fin ? (p.fin / HZ).toFixed(0) : `--${p.lap}.${p.leg}`).join(' '));
}
console.log('lap', LAP_LENGTH.toFixed(0), 'm; falls per lap', legs.map((l, i) => `${l.name} ${(falls[i] / races / 33).toFixed(2)} (${(time[i] / races / 33).toFixed(1)}s)`).join(', '));
console.log(hits, 'µs per racer step', ((Date.now() - t0) * 1000 / steps / 11).toFixed(1));
if (process.argv.includes('--check')) { const f = falls.reduce((a, b) => a + b, 0) / races / 33; if (dnf > races || f > 1.5) { console.error(`FAILED: ${dnf} racers did not finish, ${f.toFixed(2)} falls per lap`); process.exit(1); } console.log('ok'); }
