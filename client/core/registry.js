// Component registry: resolves component ids to their module + stylesheet and loads them once.
import { h } from './dom.js';

export class Registry {
  constructor(components, resolve) {
    this.resolve = resolve;
    this.byId = new Map(components.map((c) => [c.id, c]));
    this.modules = new Map();
  }

  has(id) {
    return this.byId.has(id);
  }

  info(id) {
    return this.byId.get(id);
  }

  /** Imports a component's module (and its CSS) once. Rejects if unknown or broken. */
  load(id) {
    if (!this.modules.has(id)) {
      const c = this.byId.get(id);
      if (!c) return Promise.reject(new Error(`unknown component ${id}`));
      if (c.css && !document.querySelector(`link[data-lamella-css="${id}"]`)) {
        document.head.append(h('link', { rel: 'stylesheet', href: this.resolve(c.baseUrl + c.css), 'data-lamella-css': id }));
      }
      this.modules.set(id, import(this.resolve(c.baseUrl + c.entry)));
    }
    return this.modules.get(id);
  }
}
