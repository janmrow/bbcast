import { describe, expect, it, vi } from 'vitest';
import {
  APPEARANCE_STORAGE_KEY,
  applyAppearance,
  getSystemPrefersDark,
  parseAppearancePreference,
  readAppearancePreference,
  resolveAppearance,
  subscribeToSystemAppearance,
  writeAppearancePreference,
} from './appearance';
import { installSystemAppearance, replaceMatchMedia } from './test/appearance';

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

    expect(APPEARANCE_STORAGE_KEY).toBe('bbcast:appearance');
    expect(readAppearancePreference(storage)).toBe('dark');
    expect(storage.getItem).toHaveBeenCalledWith('bbcast:appearance');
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
    expect(meta.getAttribute('content')).toBe('#191613');

    applyAppearance('light', doc);
    expect(doc.documentElement.dataset.theme).toBe('light');
    expect(meta.getAttribute('content')).toBe('#f3efe6');
  });

  it('applies the theme without theme-color metadata', () => {
    const doc = document.implementation.createHTMLDocument('test');

    expect(() => applyAppearance('dark', doc)).not.toThrow();
    expect(doc.documentElement.dataset.theme).toBe('dark');
  });
});

describe('the system colour-scheme', () => {
  it('reports the system preference from the media query', () => {
    const media = installSystemAppearance(true);

    try {
      expect(getSystemPrefersDark()).toBe(true);
    } finally {
      media.restore();
    }
  });

  it('reports no dark preference when the browser cannot answer', () => {
    const restore = replaceMatchMedia(undefined);

    try {
      expect(getSystemPrefersDark()).toBe(false);
    } finally {
      restore();
    }
  });

  it('reports no dark preference when the media query fails', () => {
    const restore = replaceMatchMedia(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });

    try {
      expect(getSystemPrefersDark()).toBe(false);
    } finally {
      restore();
    }
  });

  it('delivers system changes to a subscriber until it unsubscribes', () => {
    const media = installSystemAppearance(false);
    const changes: boolean[] = [];

    try {
      const unsubscribe = subscribeToSystemAppearance((prefersDark) => {
        changes.push(prefersDark);
      });

      media.setPrefersDark(true);
      unsubscribe();
      media.setPrefersDark(false);

      expect(changes).toEqual([true]);
    } finally {
      media.restore();
    }
  });

  it('subscribes to nothing when the browser has no media query', () => {
    const restore = replaceMatchMedia(undefined);

    try {
      const unsubscribe = subscribeToSystemAppearance(() => {
        throw new Error('the subscriber must not be called');
      });

      expect(() => unsubscribe()).not.toThrow();
    } finally {
      restore();
    }
  });
});
