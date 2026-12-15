import { DARK_SCHEME_QUERY } from '../appearance';

export interface SystemAppearance {
  setPrefersDark: (prefersDark: boolean) => void;
  restore: () => void;
}

function restoreWindowProperty(
  name: 'matchMedia' | 'localStorage',
  descriptor?: PropertyDescriptor,
): void {
  if (descriptor !== undefined) {
    Object.defineProperty(window, name, descriptor);
    return;
  }
  delete (window as unknown as Record<string, unknown>)[name];
}

export function replaceMatchMedia(value: unknown): () => void {
  const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'matchMedia');
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value,
  });
  return () => restoreWindowProperty('matchMedia', originalDescriptor);
}

/**
 * Replaces `window.matchMedia` with a controllable colour-scheme query whose
 * result the test controls, so the system-preference contract can be observed
 * directly.
 */
export function installSystemAppearance(prefersDark: boolean): SystemAppearance {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  let matches = prefersDark;

  const restore = replaceMatchMedia(
    (query: string): MediaQueryList =>
      ({
        media: query,
        get matches() {
          return matches;
        },
        onchange: null,
        addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
          listeners.add(listener);
        },
        removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
          listeners.delete(listener);
        },
        addListener: (listener: (event: MediaQueryListEvent) => void) => {
          listeners.add(listener);
        },
        removeListener: (listener: (event: MediaQueryListEvent) => void) => {
          listeners.delete(listener);
        },
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  );

  return {
    setPrefersDark(next: boolean) {
      matches = next;
      const event = { matches: next, media: DARK_SCHEME_QUERY } as MediaQueryListEvent;
      for (const listener of [...listeners]) {
        listener(event);
      }
    },
    restore() {
      listeners.clear();
      restore();
    },
  };
}

/**
 * Replaces `window.localStorage`. `null` simulates a browser that refuses to
 * expose storage at all, which throws on property access.
 */
export function installStorage(replacement: Storage | null): () => void {
  const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');

  if (replacement === null) {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    });
  } else {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      writable: true,
      value: replacement,
    });
  }

  return () => restoreWindowProperty('localStorage', originalDescriptor);
}
