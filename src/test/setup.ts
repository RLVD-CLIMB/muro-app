import '@testing-library/jest-dom/vitest'

// jsdom no trae ResizeObserver (lo usa la librería de zoom del visor)
if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

// La copia para usar sin conexión (src/data/offlineCache.ts) no debe pasar de un test a otro
afterEach(() => localStorage.clear())
