// Keyboard and mouse, gamepad, touch. Gives one Cmd per step.
import { JUMP, DASH, SLIDE, GRAB, DISC, SLAM, ITEM, Cmd } from '../shared/sim.ts';
const KEYS: Record<string, number> = { Space: JUMP, ShiftLeft: DASH, ShiftRight: DASH, KeyC: SLIDE, ControlLeft: SLIDE, KeyE: GRAB, KeyF: DISC, KeyQ: SLAM, KeyR: ITEM };
export class Input {
  yaw = 0; pitch = -.08; sens = 1; quiet = 9; active = false; touch = matchMedia('(pointer: coarse)').matches; private down = new Set<string>(); private hold = 0; private tap = 0; private cmd: Cmd = { mx: 0, my: 0, yaw: 0, pitch: 0, btn: 0 }; private stick = { id: -1, x: 0, y: 0, mx: 0, my: 0 }; private look = { id: -1, x: 0, y: 0 }; padBtn = 0; private tb = 0; onpause?: () => void;
  constructor(private el: HTMLElement, pad: HTMLElement) {
    addEventListener('keydown', e => { if (!this.active || (e.target as HTMLElement).tagName === 'INPUT') return; if (e.code in KEYS || /^(Key[WASD]|Arrow)/.test(e.code)) e.preventDefault(); if (e.repeat) return; this.down.add(e.code); if (KEYS[e.code]) { this.hold |= KEYS[e.code]; this.tap |= KEYS[e.code]; } });
    addEventListener('keyup', e => { this.down.delete(e.code); if (KEYS[e.code]) this.hold &= ~KEYS[e.code]; }); addEventListener('blur', () => this.clear());
    const btn = (b: number) => (b === 0 ? DISC : b === 2 ? GRAB : b === 1 ? SLAM : 0); let drag = false;
    el.addEventListener('mousedown', e => { if (!this.active || this.touch) return; const l = document.pointerLockElement === el; if (!l && !this.nolock) { this.lock(); return; } if (!l && e.button === 0) drag = true; const b = btn(e.button); this.hold |= b; this.tap |= b; });
    addEventListener('mouseup', e => { drag = false; this.hold &= ~btn(e.button); }); el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (!this.active || this.touch) return; if (document.pointerLockElement === el || (this.nolock && (drag || e.buttons))) this.turn(e.movementX, e.movementY, .0023); });
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === el) this.had = true; if (document.pointerLockElement !== el) { this.clear(); if (this.active && !this.nolock) this.onpause?.(); } });
    // Touch: left half is the stick, right half looks around, round buttons on top
    el.addEventListener('touchstart', e => { this.touch = true; document.body.classList.add('touch'); if (!this.active) return; e.preventDefault(); for (const t of Array.from(e.changedTouches)) { if (t.clientX < innerWidth * .42 && this.stick.id < 0) this.stick = { id: t.identifier, x: t.clientX, y: t.clientY, mx: 0, my: 0 }; else if (this.look.id < 0) this.look = { id: t.identifier, x: t.clientX, y: t.clientY }; } }, { passive: false });
    addEventListener('touchmove', e => { for (const t of Array.from(e.changedTouches)) { if (t.identifier === this.stick.id) { const x = (t.clientX - this.stick.x) / 52, y = (this.stick.y - t.clientY) / 52, l = Math.max(1, Math.hypot(x, y)); this.stick.mx = x / l; this.stick.my = y / l; } if (t.identifier === this.look.id) { this.turn(t.clientX - this.look.x, t.clientY - this.look.y, .0052); this.look.x = t.clientX; this.look.y = t.clientY; } } }, { passive: true });
    const end = (e: TouchEvent) => { for (const t of Array.from(e.changedTouches)) { if (t.identifier === this.stick.id) this.stick = { id: -1, x: 0, y: 0, mx: 0, my: 0 }; if (t.identifier === this.look.id) this.look.id = -1; } }; addEventListener('touchend', end); addEventListener('touchcancel', end);
    pad.querySelectorAll<HTMLElement>('[data-b]').forEach(b => { const k = +b.dataset.b!; b.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); this.tb |= k; this.tap |= k; }, { passive: false }); for (const n of ['touchend', 'touchcancel']) b.addEventListener(n, e => { e.preventDefault(); this.tb &= ~k; }, { passive: false } as any); });
  }
  nolock = false; private had = false; onnolock?: () => void;
  async lock() { if (this.touch || this.nolock) return; try { await (this.el as any).requestPointerLock(); } catch { /* the check below decides */ } setTimeout(() => { if (document.pointerLockElement === this.el) this.had = true; else if (this.active && !this.had) { this.nolock = true; this.onnolock?.(); } }, 900); }
  clear() { this.down.clear(); this.hold = this.tb = 0; }
  private turn(dx: number, dy: number, k: number) { this.yaw -= Math.max(-250, Math.min(250, dx)) * k * this.sens; this.pitch = Math.max(-1.1, Math.min(.9, this.pitch - Math.max(-250, Math.min(250, dy)) * k * this.sens)); this.quiet = 0; }
  sample = (): Cmd => {
    const c = this.cmd, d = this.down, k = (a: string, b: string) => (d.has(a) || d.has(b) ? 1 : 0); let mx = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.stick.mx, my = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + this.stick.my, b = this.hold | this.tb | this.tap; this.tap = 0;
    const g = this.gp; if (g) { mx += g.x; my += g.y; b |= g.b; } const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; } c.mx = this.active ? mx : 0; c.my = this.active ? my : 0; c.yaw = this.yaw; c.pitch = this.pitch; c.btn = this.active ? b : 0; return c;
  };
  private gp: { x: number; y: number; b: number } | null = null;
  frame(dt: number) { // gamepad
    this.quiet += dt; const p = navigator.getGamepads?.().find(q => q && q.connected && q.mapping === 'standard'); if (!p) { this.gp = null; return; } const z = (v: number) => (Math.abs(v) < .16 ? 0 : v); const B = (i: number) => p.buttons[i]?.pressed;
    this.gp = { x: z(p.axes[0]), y: -z(p.axes[1]), b: (B(0) ? JUMP : 0) | (B(5) || B(2) ? DASH : 0) | (B(1) ? SLIDE : 0) | (B(6) ? GRAB : 0) | (B(7) ? DISC : 0) | (B(3) ? SLAM : 0) | (B(4) ? ITEM : 0) }; const x = z(p.axes[2]), y = z(p.axes[3]); if (x || y) this.turn(x * dt * 1300, y * dt * 800, .0023);
  }
}
