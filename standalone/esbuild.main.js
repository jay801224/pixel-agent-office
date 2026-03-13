import esbuild from 'esbuild';

// Build main process
await esbuild.build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: 'dist/main.js',
  external: ['electron'],
  banner: {
    js: `
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
import { fileURLToPath as _fileURLToPath } from 'url';
import { dirname as _dirname } from 'path';
const __filename = _fileURLToPath(import.meta.url);
const __dirname = _dirname(__filename);
    `.trim(),
  },
});

// Build preload script (CJS for Electron sandboxed preload)
await esbuild.build({
  entryPoints: ['src/preload.ts'],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  outfile: 'dist/preload.js',
  external: ['electron'],
});

console.log('Main + preload built.');
