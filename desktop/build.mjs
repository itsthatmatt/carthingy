// Builds everything into desktop/build: the client page, the PC part, the main process, the preload and the settings page.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), appDir = path.join(here, '..', 'app');
const alias = { '@deskthing/server': path.join(here, 'shim/server.ts'), '@deskthing/types': path.join(here, 'shim/types.ts') };
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
fs.rmSync(path.join(here, 'build'), { recursive: true, force: true });
execFileSync(npx, ['vite', 'build', '--config', 'vite.desktop.config.ts'], { cwd: appDir, stdio: 'inherit', shell: process.platform === 'win32' });
const node = { bundle: true, platform: 'node', format: 'cjs', target: 'node20', logLevel: 'warning' };
await build({ ...node, entryPoints: [path.join(appDir, 'server/index.ts')], outfile: path.join(here, 'build/server.cjs'), alias });
await build({ ...node, entryPoints: [path.join(here, 'src/main.ts')], outfile: path.join(here, 'build/main.cjs'), external: ['electron', './server.cjs'] });
await build({ ...node, entryPoints: [path.join(here, 'src/preload.ts')], outfile: path.join(here, 'build/preload.cjs'), external: ['electron'] });
await build({ bundle: true, platform: 'browser', format: 'iife', entryPoints: [path.join(here, 'src/settings.ts')], outfile: path.join(here, 'build/settings.js'), logLevel: 'warning' });
fs.copyFileSync(path.join(here, 'src/settings.html'), path.join(here, 'build/settings.html'));
console.log('Thingy desktop build is ready in desktop/build');
