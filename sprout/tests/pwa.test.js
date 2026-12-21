import { expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { registerPwa } from '../src/pwa.js';

function setup({ controller = {}, waiting = null } = {}) {
  const callbacks = {};
  const swEvents = {};
  const elementEvents = {};
  const elements = Object.fromEntries([
    'install-app', 'update-banner', 'update-app', 'update-later',
  ].map((id) => [id, {
    hidden: true,
    disabled: false,
    addEventListener: vi.fn((type, callback) => { elementEvents[id + ':' + type] = callback; }),
  }]));
  const registration = {
    waiting,
    installing: null,
    addEventListener: vi.fn((type, callback) => { callbacks[type] = callback; }),
  };
  const serviceWorker = {
    controller,
    register: vi.fn().mockResolvedValue(registration),
    addEventListener: vi.fn((type, callback) => { swEvents[type] = callback; }),
  };
  const win = {
    document: { readyState: 'complete', getElementById: (id) => elements[id] },
    location: { href: 'https://example.test/sprout/index.html#/today', reload: vi.fn() },
    addEventListener: vi.fn((type, callback) => { callbacks['window:' + type] = callback; }),
  };
  return { callbacks, swEvents, elementEvents, elements, registration, serviceWorker, win };
}

it('provides a scoped manifest with 192px, 512px and maskable icons', () => {
  const manifest = JSON.parse(readFileSync(resolve(process.cwd(), 'public/manifest.webmanifest'), 'utf8'));
  expect(manifest.display).toBe('standalone');
  expect(manifest.start_url).toBe('.');
  expect(manifest.scope).toBe('.');
  expect(manifest.icons.map((icon) => icon.sizes)).toEqual(['192x192', '512x512', '512x512']);
  expect(manifest.icons[2].purpose).toBe('maskable');
});

it('registers the worker under the deployed subdirectory, not the site root', async () => {
  const t = setup({ controller: null });
  registerPwa({ win: t.win, nav: { serviceWorker: t.serviceWorker }, production: true, base: './' });
  await vi.waitFor(() => expect(t.serviceWorker.register).toHaveBeenCalledWith(
    'https://example.test/sprout/sw.js', { scope: '/sprout/' }
  ));
  expect(t.elements['update-banner'].hidden).toBe(true);
});

it('waits for a user click to activate an update, then reloads exactly once', async () => {
  const pending = { postMessage: vi.fn() };
  const t = setup({ controller: {}, waiting: pending });
  registerPwa({ win: t.win, nav: { serviceWorker: t.serviceWorker }, production: true, base: './' });
  await vi.waitFor(() => expect(t.elements['update-banner'].hidden).toBe(false));
  expect(pending.postMessage).not.toHaveBeenCalled();
  t.elements['update-later'].onclick();
  expect(t.elements['update-banner'].hidden).toBe(true);
  t.elements['update-app'].onclick();
  expect(pending.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  t.swEvents.controllerchange();
  t.swEvents.controllerchange();
  expect(t.win.location.reload).toHaveBeenCalledTimes(1);
});

it('exposes an install button only when the browser offers installation', async () => {
  const t = setup();
  registerPwa({ win: t.win, nav: {}, production: true, base: './' });
  expect(t.elements['install-app'].hidden).toBe(true);
  const prompt = { preventDefault: vi.fn(), prompt: vi.fn().mockResolvedValue(undefined) };
  t.callbacks['window:beforeinstallprompt'](prompt);
  expect(prompt.preventDefault).toHaveBeenCalledOnce();
  expect(t.elements['install-app'].hidden).toBe(false);
  await t.elementEvents['install-app:click']();
  expect(prompt.prompt).toHaveBeenCalledOnce();
  expect(t.elements['install-app'].hidden).toBe(true);
});

it('does not register a worker on the Vite development server', () => {
  const t = setup();
  registerPwa({ win: t.win, nav: { serviceWorker: t.serviceWorker }, production: false });
  expect(t.serviceWorker.register).not.toHaveBeenCalled();
});
