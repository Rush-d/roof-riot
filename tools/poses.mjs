// One picture with the runner in every pose, from the side/behind, on the start roof.
import { chromium } from 'playwright'; import { spawn } from 'node:child_process'; import fs from 'node:fs'; fs.mkdirSync('shots', { recursive: true });
const port = 4900 + Math.floor(Math.random() * 90), srv = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { stdio: 'ignore', detached: true }); await new Promise(r => setTimeout(r, 1300));
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 1500, height: 900 } });
p.on('response', r => { if (r.status() >= 400) console.log(r.status(), r.url()); }); p.on('pageerror', e => console.log(e.stack)); await p.goto(`http://localhost:${port}/?test=1&ratio=1`); await p.waitForFunction(() => window.game);
for (const view of ['side', 'back']) { await p.evaluate(view => {
  const g = window.game, T = g.THREE; g.renderer.setAnimationLoop(null); document.querySelector('#menu').hidden = true; (window.rs ?? []).forEach(r => g.scene.remove(r.root)); window.rs = [];
  const base = { vx: 0, vy: 0, vz: 11.5, yaw: 0, wnx: 0, wnz: 0, grounded: true, stun: 0, fin: false, hx: 0, hy: 0, hz: 0, slow: 0 };
  const list = [[0, { vz: 0 }], [0, {}, .0], [0, {}, .11], [0, {}, .22], [1, { vy: 8 }], [1, { vy: -8 }], [2, { wnx: 1 }], [3, { vz: 15 }], [4, { vz: 30 }], [5, { hx: 0, hy: 10, hz: 7 }], [6, { vy: 5 }], [6, { vy: -40 }], [7, { vy: 8 }], [8, { stun: 9 }], [0, { fin: true, vz: 0 }]];
  list.forEach(([mode, o, t], i) => { const r = new g.Runner(i % 11); r.phase = 0; for (let k = 0; k < 50; k++) r.update(1 / 60, { ...base, mode, ...o }); if (t) for (let k = 0; k < t * 60; k++) r.update(1 / 60, { ...base, mode, ...o }); const col = i % 8, row = Math.floor(i / 8);
    if (view === 'side') r.root.position.set(60, 60 - row * 2.6 + (mode ? .3 : 0), -col * 2.3); else r.root.position.set(60 - col * 1.9, 60 - row * 2.6, 0); g.scene.add(r.root); window.rs.push(r); });
  const c = g.camera; c.fov = 30; c.updateProjectionMatrix(); if (view === 'side') { c.position.set(80, 60, -8); c.lookAt(60, 59.6, -8); } else { c.position.set(53.4, 61, -15); c.lookAt(53.4, 59.6, 0); } g.scene.updateMatrixWorld(true); g.renderer.render(g.scene, c);
}, view); await p.screenshot({ path: `shots/pose-${view}.png` }); }
await b.close(); process.kill(-srv.pid);
