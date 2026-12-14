// Lamella loader. Injected into jellyfin-web's index.html by the server plugin.
// Keep this file tiny: everything else is imported on demand.
import { boot } from './core/host.js';

// When Lamella takes over Home, hide the native home until the redirect happens, so it doesn't
// flash. The flag is remembered from the last manifest; the host clears the gate (with a safety timeout).
// The same gate hides a native details page while the host redirects it to Lamella's.
const gate = document.createElement('style');
gate.textContent = 'html.lm-gate #indexPage,html.lm-gate #itemDetailPage{visibility:hidden!important}';
document.head.append(gate);
try {
  if (localStorage.getItem('lamella.takeOverHome') === '1') {
    document.documentElement.classList.add('lm-gate');
    setTimeout(() => document.documentElement.classList.remove('lm-gate'), 4000);
  }
} catch { /* storage may be unavailable */ }

boot(new URL('./', import.meta.url)).catch((err) => {
  document.documentElement.classList.remove('lm-gate');
  console.warn('[Lamella] failed to start', err);
});
