import { describe, expect, it, vi } from 'vitest';
import {
  APPEARANCE_STORAGE_KEY,
  applyAppearance,
  parseAppearancePreference,
  readAppearancePreference,
  resolveAppearance,
  THEME_COLORS,
  writeAppearancePreference,
} from './appearance';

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
});
