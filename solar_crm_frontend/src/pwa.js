// Retain install/update events even before React mounts.
export const pwa = {
  prompt: null,
  registration: null,
  waiting: null,
  isStandalone: () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
};
const changed = () => window.dispatchEvent(new Event('crm-pwa-change'));
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault(); pwa.prompt = event; changed();
});
window.addEventListener('appinstalled', () => { pwa.prompt = null; changed(); });
export async function registerPwa() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !window.isSecureContext) return;
  try {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
    pwa.registration = registration;
    const waiting = () => {
      if (registration.waiting && navigator.serviceWorker.controller) {
        pwa.waiting = registration.waiting; changed();
      }
    };
    waiting();
    registration.addEventListener('updatefound', () => {
      registration.installing?.addEventListener('statechange', waiting);
    });
    let lastCheck = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheck > 60 * 60 * 1000) {
        lastCheck = Date.now(); registration.update().catch(() => {});
      }
    });
    // Only an explicit update action reloads the page. Never interrupt a form.
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (pwa.updating) window.location.reload();
    });
  } catch (error) {
    console.warn('App installation support could not start.', error.name);
  }
}
