import { useCallback, useEffect, useState } from 'react';

export type Appearance = 'light' | 'dark';

export const APPEARANCE_STORAGE_KEY = 'bbcast:appearance';
export const DEFAULT_APPEARANCE: Appearance = 'dark';

export const THEME_COLORS: Readonly<Record<Appearance, string>> = {
  light: '#f4efe6',
  dark: '#101a24',
};

interface ReadableStorage {
  getItem(key: string): string | null;
}

interface WritableStorage {
  setItem(key: string, value: string): void;
}

export function parseAppearancePreference(value: unknown): Appearance {
  return value === 'light' || value === 'dark' ? value : DEFAULT_APPEARANCE;
}

function browserStorage(): (ReadableStorage & WritableStorage) | null {
  try {
    if (typeof window === 'undefined') {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readAppearancePreference(
  storage: ReadableStorage | null = browserStorage(),
): Appearance {
  if (storage === null) {
    return DEFAULT_APPEARANCE;
  }

  try {
    return parseAppearancePreference(storage.getItem(APPEARANCE_STORAGE_KEY));
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function writeAppearancePreference(
  appearance: Appearance,
  storage: WritableStorage | null = browserStorage(),
): void {
  if (storage === null) {
    return;
  }

  try {
    storage.setItem(APPEARANCE_STORAGE_KEY, appearance);
  } catch {
    // Storage can be full, blocked or disabled; the in-memory choice still applies.
  }
}

export function applyAppearance(
  appearance: Appearance,
  doc: Document = document,
): void {
  doc.documentElement.dataset.theme = appearance;
  const themeColorMeta = doc.querySelector('meta[name="theme-color"]');
  if (themeColorMeta !== null) {
    themeColorMeta.setAttribute('content', THEME_COLORS[appearance]);
  }
}

export function useAppearance(): {
  theme: Appearance;
  toggleTheme: () => void;
} {
  const [theme, setThemeState] = useState<Appearance>(() => readAppearancePreference());

  useEffect(() => {
    applyAppearance(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    const next: Appearance = theme === 'dark' ? 'light' : 'dark';
    setThemeState(next);
    writeAppearancePreference(next);
  }, [theme]);

  return { theme, toggleTheme };
}
