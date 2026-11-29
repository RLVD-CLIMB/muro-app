import '@testing-library/jest-dom/vitest'

// jsdom no trae ResizeObserver (lo usa la librería de zoom del visor)
if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}
