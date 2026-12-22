import { expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

function workerFixture() {
  const events = {};
  const cachedHtml = { source: 'offline app shell' };
  const cache = {
    addAll: vi.fn().mockResolvedValue(undefined),
    match: vi.fn(async (request) =>
      String(request).endsWith('/index.html') ? cachedHtml : undefined
    ),
  };
  const stores = {
    open: vi.fn().mockResolvedValue(cache),
    keys: vi.fn().mockResolvedValue(['sprout-static-old', 'sprout-static-test', 'other-site']),
    delete: vi.fn().mockResolvedValue(true),
  };
  const self = {
    location: { origin: 'https://example.test' },
    registration: { scope: 'https://example.test/app/' },
    clients: { claim: vi.fn().mockResolvedValue(undefined) },
    skipWaiting: vi.fn(),
    addEventListener: (name, callback) => { events[name] = callback; },
  };
  const network = vi.fn().mockRejectedValue(new Error('simulated offline'));
  class FakeRequest {
    constructor(url, options) { this.url = url; this.cache = options?.cache; }
  }
  const template = readFileSync(resolve(process.cwd(), 'sw-template.js'), 'utf8');
  const source = template
    .replace('/*__CACHE_VERSION__*/', 'const CACHE_VERSION = "test";')
    .replace('/*__PRECACHE__*/', 'const PRECACHE = ["index.html", "assets/app.js"];');
  runInNewContext(source, { self, caches: stores, URL, Request: FakeRequest, fetch: network });
  return { events, cache, stores, self, network, cachedHtml };
}

it('precaches the app shell at install and keeps a waiting worker pending', async () => {
  const t = workerFixture();
  const event = { waitUntil: vi.fn() };
  t.events.install(event);
  await event.waitUntil.mock.calls[0][0];
  expect(t.cache.addAll).toHaveBeenCalledOnce();
  const requests = t.cache.addAll.mock.calls[0][0];
  expect(requests.map((request) => request.url)).toEqual([
    'https://example.test/app/index.html',
    'https://example.test/app/assets/app.js',
  ]);
  expect(t.self.skipWaiting).not.toHaveBeenCalled();
});

it('returns cached navigation HTML when the network is offline', async () => {
  const t = workerFixture();
  const event = {
    request: { method: 'GET', url: 'https://example.test/app/index.html#/today', mode: 'navigate' },
    respondWith: vi.fn(),
  };
  t.events.fetch(event);
  expect(event.respondWith).toHaveBeenCalledOnce();
  await expect(event.respondWith.mock.calls[0][0]).resolves.toBe(t.cachedHtml);
  expect(t.network).not.toHaveBeenCalled();
});

it('does not intercept other origins, paths or non-GET requests', () => {
  const t = workerFixture();
  for (const request of [
    { method: 'POST', url: 'https://example.test/app/index.html', mode: 'navigate' },
    { method: 'GET', url: 'https://another.test/app/index.html', mode: 'navigate' },
    { method: 'GET', url: 'https://example.test/other/index.html', mode: 'navigate' },
  ]) {
    const event = { request, respondWith: vi.fn() };
    t.events.fetch(event);
    expect(event.respondWith).not.toHaveBeenCalled();
  }
});

it('activates updates only on request and deletes only old Sprout caches', async () => {
  const t = workerFixture();
  t.events.message({ data: { type: 'SOMETHING_ELSE' } });
  expect(t.self.skipWaiting).not.toHaveBeenCalled();
  t.events.message({ data: { type: 'SKIP_WAITING' } });
  expect(t.self.skipWaiting).toHaveBeenCalledOnce();
  const event = { waitUntil: vi.fn() };
  t.events.activate(event);
  await event.waitUntil.mock.calls[0][0];
  expect(t.stores.delete).toHaveBeenCalledOnce();
  expect(t.stores.delete).toHaveBeenCalledWith('sprout-static-old');
  expect(t.self.clients.claim).toHaveBeenCalledOnce();
});
