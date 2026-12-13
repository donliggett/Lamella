// Lamella loader. Injected into jellyfin-web's index.html by the server plugin.
// Keep this file tiny: everything else is imported on demand.
import { boot } from './core/host.js';

boot(new URL('./', import.meta.url)).catch((err) => {
  console.warn('[Lamella] failed to start', err);
});
