import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));
const publicFiles = [
  'manifest.webmanifest',
  'favicon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

function offlineWorker() {
  return {
    name: 'sprout-offline-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle).filter((name) =>
        name.startsWith('assets/') && /\.(js|css)$/.test(name)
      );
      const files = ['index.html', ...publicFiles, ...assets].sort();
      const digest = createHash('sha256');
      for (const file of files) {
        digest.update(file);
        const emitted = bundle[file];
        if (emitted) {
          digest.update(emitted.type === 'asset' ? emitted.source : emitted.code);
        } else if (file === 'index.html') {
          digest.update(readFileSync(resolve(projectRoot, 'index.html')));
        } else {
          digest.update(readFileSync(resolve(projectRoot, 'public', file)));
        }
      }
      const version = digest.digest('hex').slice(0, 16);
      const source = readFileSync(resolve(projectRoot, 'sw-template.js'), 'utf8')
        .replace('/*__CACHE_VERSION__*/', 'const CACHE_VERSION = ' + JSON.stringify(version) + ';')
        .replace('/*__PRECACHE__*/', 'const PRECACHE = ' + JSON.stringify(files) + ';');
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [offlineWorker()],
});
