// Computer racers. They only produce the same inputs a person does: stick, view and buttons.
import { P, Cmd, M, T, I, HZ, JUMP, DASH, SLIDE, GRAB, DISC, SLAM, ITEM, bestAnchor, along, progress } from './sim.ts';
import { legs, groundBelow, anchors, near, corners } from './track.ts';
import type { Match, Racer } from './match.ts';

export class Bot {
  private cmd: Cmd = { mx: 0, my: 1, yaw: 0, pitch: 0, btn: 0 }; private last = 0; private line = 0; private leg = -1; private wait = 0; private act = 0; private itemAt = 0; private wob = 0;
  constructor(public skill: number, public seed: number) {}
  think(p: Racer, m: Match): Cmd {
    const l = legs[p.leg], c = this.cmd; let b = 0;
    if (p.leg !== this.leg) { this.leg = p.leg; this.line = Math.floor(m.rnd() * l.lines.length); this.wob = (m.rnd() - 0.5) * 2; }
    let d = along(p); const line = l.lines[this.line]; let i = 0;
    while (i < line.length - 1 && d > line[i].d - (line[i].act === 'wall' ? 0 : 1)) i++;
    const h = line[i];
    const lat = h.lat + (h.act || l.i === 5 ? 0 : this.wob * 2.2); // spread out where there is room
    let gd = Math.min(h.d, d + 9); if (h.act === 'wall') gd = Math.min(h.d + 4, d + 6);
    const gx = l.x + l.fx * gd + l.rx * lat, gz = l.z + l.fz * gd + l.rz * lat;
    let want = Math.atan2(gx - p.x, gz - p.z);
    if (p.mode === M.WALL) want = Math.atan2(p.vx, p.vz);
    let turn = want - c.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); c.yaw += turn * 0.22; c.pitch = 0.1;
    c.mx = 0; c.my = 0.8 + this.skill * 0.17; const lead = progress(p) - m.front; // a little slower when far ahead of the best person, a little faster when far behind
    if (m.front > 0) c.my = Math.min(1, c.my - Math.max(-0.05, Math.min(0.09, lead * 0.06)));
    if (Math.abs(turn) > 1.2) c.my = 0.35;
    if (m.state.phase === 1) c.my = 0;
    const sp = Math.hypot(p.vx, p.vz), vx = sp > 1 ? p.vx / sp : Math.sin(c.yaw), vz = sp > 1 ? p.vz / sp : Math.cos(c.yaw);
    if (this.wait > 0) this.wait--;
    const tapJump = () => { if (!(this.last & JUMP) && !this.wait) { b |= JUMP; this.wait = 9; } };
    if (this.last & JUMP && p.vy > 1 && this.wait > 0) b |= JUMP; // hold for full height

    if (p.grounded) {
      const ahead = Math.max(1, sp * 0.09);
      const gap = groundBelow(p.x + vx * ahead, p.y + 1, p.z + vz * ahead, 3.2) === -Infinity;
      if (gap && d < l.len + 4) tapJump();
      if (h.act === 'slide' || p.mode === M.SLIDE) for (const q of near(p.x + vx * 4, p.z + vz * 4)) if (q.kind === 'bar') { const a = (q.x - p.x) * l.fx + (q.z - p.z) * l.fz; if (a > -1.6 && a < 5) b |= SLIDE; }
      if (h.y - p.y > 0.7 && h.d - d < 2.6) tapJump(); // a step up
      if (!gap && sp > 6 && sp < 14 && p.dashN > 0 && m.rnd() < 0.004 + this.skill * 0.006 && Math.abs(turn) < 0.2 && h.d - d > 9) b |= DASH;
    } else {
      if (p.mode === M.WALL) { if (d > h.d - 2.5 || p.wallT < 8 || p.vy < -4) tapJump(); }
      else if (h.act === 'grap' && p.hook < 0 && !p.hookCd && p.vy < 6) { const a = bestAnchor(p, c.yaw, c.pitch); if (a >= 0 && (anchors[a].x - p.x) * l.fx + (anchors[a].z - p.z) * l.fz > 5) b |= this.last & GRAB ? 0 : GRAB; }
      if (p.hook >= 0) { const a = anchors[p.hook], f = (a.x - p.x) * l.fx + (a.z - p.z) * l.fz; if (f > -2.5) b |= GRAB; }
      else if (p.mode === M.AIR && p.vy < -3 && p.airJumps > 0 && h.act !== 'grap') {
        const under = groundBelow(p.x + p.vx * 0.3, p.y + 0.5, p.z + p.vz * 0.3, 7); if (under === -Infinity || under > p.y - 0.4) tapJump();
      } else if (p.mode === M.AIR && p.vy < -5 && !p.airJumps && p.dashN && p.y < h.y + 1 && groundBelow(p.x, p.y, p.z, 9) === -Infinity) b |= DASH;
    }
    // ---- mischief
    if (m.state.phase === 2 && !p.fin) {
      if (--this.act <= 0) {
        this.act = 40 + m.rnd() * 160 * (1.4 - this.skill);
        if (!p.discCd && p.lap + p.leg > 0) { const t = m.aimAt(p, c.yaw, c.pitch, p.id); if (t && m.rnd() < 0.55) b |= DISC; }
        if (!p.slamCd && p.grounded && sp > 5) { let n = 0; m.state.players.forEach(q => { if (q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 5 && Math.abs(q.y - p.y) < 2) n++; }); if (n > 1 && m.rnd() < 0.4 && groundBelow(p.x + vx * 7, p.y + 1, p.z + vz * 7, 3) > -Infinity) b |= SLAM; }
      }
      if (p.item) { if (!this.itemAt) this.itemAt = m.tickN + 60 + m.rnd() * 300; if (m.tickN > this.itemAt && p.grounded) { b |= ITEM & ~this.last; this.itemAt = 0; } } else this.itemAt = 0;
    }
    this.last = b; c.btn = b; return c;
  }
}
