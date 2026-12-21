import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';

const dist = resolve('dist');
const read = (path) => readFileSync(join(dist, path), 'utf8');
const worker = read('sw.js');
const html = read('index.html');
const manifest = JSON.parse(read('manifest.webmanifest'));

const version = worker.match(/const CACHE_VERSION = "([a-f0-9]{16})";/);
const precacheMatch = worker.match(/const PRECACHE = (\[[^;]+\]);/);
assert.ok(version, 'versioned worker was not generated');
assert.ok(precacheMatch, 'precache list was not injected');
const precache = JSON.parse(precacheMatch[1]);

for (const path of ['index.html', 'manifest.webmanifest', 'favicon.svg',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png']) {
  assert.ok(precache.includes(path), `required app-shell asset missing from worker: ${path}`);
  assert.ok(existsSync(join(dist, path)), `required build asset missing: ${path}`);
}
for (const name of readdirSync(join(dist, 'assets'))) {
  if (/\.(js|css)$/.test(name)) {
    assert.ok(precache.includes('assets/' + name), `compiled asset not precached: ${name}`);
  }
}
assert.match(html, /rel="manifest" href="\.\/manifest\.webmanifest"/);
assert.match(worker, /cache\.addAll\(precacheUrls/);
assert.match(worker, /cache\.match\(urlFor\('index\.html'\)\)/);
assert.match(worker, /SKIP_WAITING/);
assert.equal(manifest.display, 'standalone');

for (const icon of manifest.icons) {
  const bytes = readFileSync(join(dist, icon.src));
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a',
    `invalid PNG signature for ${icon.src}`);
  const [width, height] = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  assert.equal(icon.sizes, `${width}x${height}`,
    `icon dimensions do not match manifest: ${icon.src}`);
}
console.log(`PWA build verified: ${precache.length} app-shell files, cache ${version[1]}`);
