import http from 'node:http'; import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server, Room, Client } from '@colyseus/core'; import { WebSocketTransport } from '@colyseus/ws-transport';
import { Match, GameEvent } from '../shared/match.ts'; import { MAX_RACERS, HZ, LAPS } from '../shared/sim.ts';
import { StateS, InputS, ShotS, TrapS, makeRacer, decode } from '../shared/schema.ts';

const fin = (v: number, a: number, b: number) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : 0);

class RaceRoom extends Room {
  maxClients = MAX_RACERS; patchRate = 1000 / 30;
  // Browsers send only stick, view and buttons. Everything out of range is pulled back in.
  inputs: any = (this as any).defineInput(InputS, { bufferMaxSize: 40, sanitize: (i: any) => {
    i.mx = fin(i.mx, -100, 100); i.my = fin(i.my, -100, 100); i.pitch = fin(i.pitch, -1.4, 1.4); i.yaw = fin(i.yaw, -1e4, 1e4);
  } });
  match!: Match; private out: GameEvent[] = []; private credit = new Map<string, number>(); private n = 0;

  onCreate(o: any) {
    const S = new StateS(); S.phase = 0; S.clock = 0; this.state = S;
    const test = process.env.TEST_RULES === '1';
    S.laps = test && o.laps ? fin(o.laps, 1, 5) : LAPS;
    this.match = new Match(S, { racer: makeRacer, shot: () => new ShotS(), trap: () => new TrapS() }, e => this.out.push(e), test && o.field !== undefined ? fin(o.field, 1, 11) : MAX_RACERS, S.laps, (Math.random() * 2 ** 32) >>> 0);
    this.onMessage('ping', c => c.send('pong'));
    (this as any).setFixedTimestep(() => this.tick(), HZ);
  }
  tick() {
    const m = this.match;
    for (const client of this.clients) {
      const p = m.state.players.get(client.sessionId); if (!p) continue;
      // One step per 1/60 s of real time. Late inputs may catch up, more than that is not possible.
      let c = Math.min((this.credit.get(client.sessionId) ?? 0) + 1, 24); const q = this.inputs.get(client.sessionId);
      while (c >= 1 && q.size > 0) { const i = q.next(); if (!i) break; m.apply(p, decode(i)); c--; }
      this.credit.set(client.sessionId, c);
    }
    m.tick();
    if (++this.n % 2 === 0 && this.out.length) { this.broadcast('e', this.out); this.out = []; }
  }
  onJoin(client: Client, o: any) { if (!this.match.join(client.sessionId, String(o?.name ?? ''))) throw new Error('full'); }
  onDrop(client: Client) { const p: any = this.match.state.players.get(client.sessionId); if (p) p.away = true; this.allowReconnection(client, 15); }
  onReconnect(client: Client) { const p: any = this.match.state.players.get(client.sessionId); if (p) p.away = false; this.credit.set(client.sessionId, 0); }
  onLeave(client: Client) { this.credit.delete(client.sessionId); this.match.leave(client.sessionId); }
}

const app = express(), here = path.dirname(fileURLToPath(import.meta.url));
const dist = [path.join(here, '../dist'), path.join(here, 'dist')].find(d => fs.existsSync(d));
app.get('/health', (_q, r) => { r.send('ok'); });
if (dist) app.use(express.static(dist));
const server = new Server({ transport: new WebSocketTransport({ server: http.createServer(app), pingInterval: 4000 }), greet: false } as any);
server.define('race', RaceRoom).filterBy(['code']);
const port = +(process.env.PORT ?? 2567);
await server.listen(port);
if (process.env.LAG) server.simulateLatency(+process.env.LAG); // round trip in ms, for tests
console.log(`Race server on http://localhost:${port}${process.env.LAG ? ` with ${process.env.LAG} ms delay` : ''}`);
