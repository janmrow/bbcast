import { describe, expect, it, vi } from 'vitest';
import {
  APPEARANCE_STORAGE_KEY,
  DEFAULT_APPEARANCE,
  applyAppearance,
  parseAppearancePreference,
  readAppearancePreference,
  THEME_COLORS,
  writeAppearancePreference,
} from './appearance';

describe('appearance preferences', () => {
  it.each(['light', 'dark'] as const)('accepts the stored value %s', (value) => {
    expect(parseAppearancePreference(value)).toBe(value);
  });

  it.each([null, undefined, '', 'Dark', 'system', 'sepia', '{}'])(
    'resolves %s to the dark default',
    (value) => {
      expect(parseAppearancePreference(value)).toBe('dark');
      expect(DEFAULT_APPEARANCE).toBe('dark');
    },
  );

  it('reads a valid explicit preference from the namespaced storage key', () => {
    const storage = { getItem: vi.fn(() => 'light') };

    expect(APPEARANCE_STORAGE_KEY).toBe('bbcast:appearance');
    expect(readAppearancePreference(storage)).toBe('light');
    expect(storage.getItem).toHaveBeenCalledWith('bbcast:appearance');
  });

  it('treats invalid stored data and unavailable or failing storage as dark', () => {
    expect(readAppearancePreference({ getItem: () => 'sepia' })).toBe('dark');
    expect(readAppearancePreference({ getItem: () => 'system' })).toBe('dark');
    expect(readAppearancePreference(null)).toBe('dark');
    expect(
      readAppearancePreference({
        getItem: () => {
          throw new DOMException('Blocked', 'SecurityError');
        },
      }),
    ).toBe('dark');
  });

  it('writes only explicit preferences and tolerates failing storage', () => {
    const setItem = vi.fn();
    writeAppearancePreference('light', { setItem });
    expect(setItem).toHaveBeenCalledWith(APPEARANCE_STORAGE_KEY, 'light');

    writeAppearancePreference('dark', { setItem });
    expect(setItem).toHaveBeenCalledWith(APPEARANCE_STORAGE_KEY, 'dark');

    expect(() =>
      writeAppearancePreference('dark', {
        setItem: () => {
          throw new DOMException('Full', 'QuotaExceededError');
        },
      }),
    ).not.toThrow();
    expect(() => writeAppearancePreference('dark', null)).not.toThrow();
  });

  it('applies the theme attribute and matching browser theme-color metadata', () => {
    const doc = document.implementation.createHTMLDocument('test');
    const meta = doc.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    doc.head.append(meta);

    applyAppearance('dark', doc);
    expect(doc.documentElement.dataset.theme).toBe('dark');
    expect(meta.getAttribute('content')).toBe('#101a24');

    applyAppearance('light', doc);
    expect(doc.documentElement.dataset.theme).toBe('light');
    expect(meta.getAttribute('content')).toBe('#f4efe6');

    expect(THEME_COLORS).toEqual({ light: '#f4efe6', dark: '#101a24' });
  });

  it('applies the theme without theme-color metadata', () => {
    const doc = document.implementation.createHTMLDocument('test');

    expect(() => applyAppearance('dark', doc)).not.toThrow();
    expect(doc.documentElement.dataset.theme).toBe('dark');
  });
});
