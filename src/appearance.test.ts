import { describe, expect, it, vi } from 'vitest';
import {
  APPEARANCE_STORAGE_KEY,
  applyAppearance,
  DARK_SCHEME_QUERY,
  getSystemPrefersDark,
  parseAppearancePreference,
  readAppearancePreference,
  resolveAppearance,
  subscribeToSystemAppearance,
  THEME_COLORS,
  writeAppearancePreference,
} from './appearance';

/**
 * Replaces `window.matchMedia` with a colour-scheme query whose result the
 * test controls, so the system-preference contract can be observed directly.
 */
function installMatchMedia(initialMatches: boolean): {
  setMatches: (matches: boolean) => void;
  restore: () => void;
} {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  let matches = initialMatches;
  const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'matchMedia');

  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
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
      dispatchEvent: () => false,
    }),
  });

  return {
    setMatches(next: boolean) {
      matches = next;
      const event = { matches: next, media: DARK_SCHEME_QUERY } as MediaQueryListEvent;
      for (const listener of [...listeners]) {
        listener(event);
      }
    },
    restore() {
      if (originalDescriptor !== undefined) {
        Object.defineProperty(window, 'matchMedia', originalDescriptor);
      }
    },
  };
}

describe('appearance preferences', () => {
  it.each(['system', 'light', 'dark'] as const)('accepts the stored value %s', (value) => {
    expect(parseAppearancePreference(value)).toBe(value);
  });

  it.each([null, undefined, '', 'Dark', 'sepia', '{}'])(
    'falls back to the system preference for %s',
    (value) => {
      expect(parseAppearancePreference(value)).toBe('system');
    },
  );

  it('reads a valid preference from the namespaced storage key', () => {
    const storage = { getItem: vi.fn(() => 'dark') };

    expect(readAppearancePreference(storage)).toBe('dark');
    expect(storage.getItem).toHaveBeenCalledWith(APPEARANCE_STORAGE_KEY);
  });

  it('treats invalid stored data and unavailable or failing storage as system', () => {
    expect(readAppearancePreference({ getItem: () => 'sepia' })).toBe('system');
    expect(readAppearancePreference(null)).toBe('system');
    expect(
      readAppearancePreference({
        getItem: () => {
          throw new DOMException('Blocked', 'SecurityError');
        },
      }),
    ).toBe('system');
  });

  it('writes the explicit preference and tolerates failing storage', () => {
    const setItem = vi.fn();
    writeAppearancePreference('light', { setItem });
    expect(setItem).toHaveBeenCalledWith(APPEARANCE_STORAGE_KEY, 'light');

    expect(() =>
      writeAppearancePreference('dark', {
        setItem: () => {
          throw new DOMException('Full', 'QuotaExceededError');
        },
      }),
    ).not.toThrow();
    expect(() => writeAppearancePreference('system', null)).not.toThrow();
  });

  it('resolves explicit choices independently of the system preference', () => {
    expect(resolveAppearance('system', true)).toBe('dark');
    expect(resolveAppearance('system', false)).toBe('light');
    expect(resolveAppearance('light', true)).toBe('light');
    expect(resolveAppearance('dark', false)).toBe('dark');
  });

  it('applies the theme attribute and browser theme-color metadata', () => {
    const doc = document.implementation.createHTMLDocument('test');
    const meta = doc.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    doc.head.append(meta);

    applyAppearance('dark', doc);
    expect(doc.documentElement.dataset.theme).toBe('dark');
    expect(meta.getAttribute('content')).toBe(THEME_COLORS.dark);

    applyAppearance('light', doc);
    expect(doc.documentElement.dataset.theme).toBe('light');
    expect(meta.getAttribute('content')).toBe(THEME_COLORS.light);
  });

  it('applies the theme without theme-color metadata', () => {
    const doc = document.implementation.createHTMLDocument('test');

    expect(() => applyAppearance('dark', doc)).not.toThrow();
    expect(doc.documentElement.dataset.theme).toBe('dark');
  });
});

describe('the system colour-scheme', () => {
  it('reports the system preference from the media query', () => {
    const media = installMatchMedia(true);

    try {
      expect(getSystemPrefersDark()).toBe(true);
    } finally {
      media.restore();
    }
  });

  it('reports no dark preference when the browser cannot answer', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'matchMedia');
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: undefined });

    try {
      expect(getSystemPrefersDark()).toBe(false);
    } finally {
      if (originalDescriptor !== undefined) {
        Object.defineProperty(window, 'matchMedia', originalDescriptor);
      }
    }
  });

  it('reports no dark preference when the media query fails', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'matchMedia');
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: () => {
        throw new DOMException('Blocked', 'SecurityError');
      },
    });

    try {
      expect(getSystemPrefersDark()).toBe(false);
    } finally {
      if (originalDescriptor !== undefined) {
        Object.defineProperty(window, 'matchMedia', originalDescriptor);
      }
    }
  });

  it('delivers system changes to a subscriber until it unsubscribes', () => {
    const media = installMatchMedia(false);
    const changes: boolean[] = [];

    try {
      const unsubscribe = subscribeToSystemAppearance((prefersDark) => {
        changes.push(prefersDark);
      });

      media.setMatches(true);
      unsubscribe();
      media.setMatches(false);

      expect(changes).toEqual([true]);
    } finally {
      media.restore();
    }
  });

  it('subscribes to nothing when the browser has no media query', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'matchMedia');
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: undefined });

    try {
      const unsubscribe = subscribeToSystemAppearance(() => {
        throw new Error('the subscriber must not be called');
      });

      expect(() => unsubscribe()).not.toThrow();
    } finally {
      if (originalDescriptor !== undefined) {
        Object.defineProperty(window, 'matchMedia', originalDescriptor);
      }
    }
  });
});
