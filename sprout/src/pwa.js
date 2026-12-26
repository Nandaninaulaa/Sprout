/**
 * Register the production-only offline worker and expose install/update controls.
 * The browser owns task storage: we never delete or migrate sprout.v1.
 */
export function registerPwa({
  win = window,
  nav = navigator,
  production = import.meta.env.PROD,
  base = import.meta.env.BASE_URL,
} = {}) {
  if (!production) return;

  const installButton = win.document.getElementById('install-app');
  let installPrompt = null;

  if (installButton) {
    win.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      installPrompt = event;
      installButton.hidden = false;
    });
    installButton.addEventListener('click', async () => {
      if (!installPrompt) return;
      const prompt = installPrompt;
      installPrompt = null;
      installButton.hidden = true;
      await prompt.prompt();
      // Not every browser exposes userChoice; the browser controls installation.
      if (prompt.userChoice) await prompt.userChoice;
    });
    win.addEventListener('appinstalled', () => {
      installPrompt = null;
      installButton.hidden = true;
    });
  }

  if (!('serviceWorker' in nav)) return;

  const banner = win.document.getElementById('update-banner');
  const updateButton = win.document.getElementById('update-app');
  const laterButton = win.document.getElementById('update-later');
  let reloadForUpdate = false;
  let reloaded = false;

  nav.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadForUpdate && !reloaded) {
      reloaded = true;
      win.location.reload();
    }
  });

  const offerUpdate = (registration) => {
    // Do not show an update for the initial installation.
    if (!registration.waiting || !nav.serviceWorker.controller ||
        !banner || !updateButton || !laterButton) return;
    banner.hidden = false;
    updateButton.onclick = () => {
      if (!registration.waiting) return;
      reloadForUpdate = true;
      updateButton.disabled = true;
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    };
    laterButton.onclick = () => { banner.hidden = true; };
  };

  const start = async () => {
    try {
      const url = new URL(base + 'sw.js', win.location.href);
      const scope = new URL(base, win.location.href).pathname;
      const registration = await nav.serviceWorker.register(url.href, { scope });
      offerUpdate(registration);
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed') offerUpdate(registration);
        });
      });
    } catch (error) {
      // An offline or unsupported registration must not block the planner.
      console.warn('Sprout offline support could not be enabled.', error);
    }
  };

  if (win.document.readyState === 'complete') void start();
  else win.addEventListener('load', start, { once: true });
}

registerPwa();
