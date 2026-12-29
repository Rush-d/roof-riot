import { defineConfig } from 'vite'; import { execSync } from 'node:child_process';
let build = 'dev'; try { build = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch {}
const solo = process.env.SOLO === '1';
export default defineConfig({ root: 'client', base: './', publicDir: '../public', define: { __BUILD__: JSON.stringify(build), __STATIC__: solo }, build: { outDir: solo ? '../dist-solo' : '../dist', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 1500 }, server: { port: 5173, host: true } });
