import { spawn } from 'node:child_process';
const run = (...a) => spawn('npx', a, { stdio: 'inherit', shell: process.platform === 'win32' });
const p = [run('tsx', 'watch', 'server/index.ts'), run('vite')]; process.on('SIGINT', () => { p.forEach(x => x.kill()); process.exit(); });
