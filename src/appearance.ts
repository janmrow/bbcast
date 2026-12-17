import { useCallback, useEffect, useState } from 'react';

export type ExplicitAppearance = 'light' | 'dark';
export type AppearancePreference = 'system' | ExplicitAppearance;
export type ResolvedAppearance = ExplicitAppearance;

export const APPEARANCE_STORAGE_KEY = 'bbcast:appearance';
export const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)';

export const THEME_COLORS: Readonly<Record<ResolvedAppearance, string>> = {
  light: '#fafaf7',
  dark: '#101a24',
};

interface ReadableStorage {
  getItem(key: string): string | null;
}

interface WritableStorage {
  setItem(key: string, value: string): void;
}

export function parseAppearancePreference(value: unknown): AppearancePreference {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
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

export function resolveAppearance(
  preference: AppearancePreference,
  prefersDark: boolean,
): ResolvedAppearance {
  if (preference === 'system') {
    return prefersDark ? 'dark' : 'light';
  }
  return preference;
}

export function readAppearancePreference(
  storage: ReadableStorage | null = browserStorage(),
): AppearancePreference {
  if (storage === null) {
    return 'system';
  }

  try {
    return parseAppearancePreference(storage.getItem(APPEARANCE_STORAGE_KEY));
  } catch {
    return 'system';
  }
}

export function writeAppearancePreference(
  appearance: ExplicitAppearance,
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

export function getSystemPrefersDark(): boolean {
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(DARK_SCHEME_QUERY).matches;
  } catch {
    return false;
  }
}

export function applyAppearance(
  appearance: ResolvedAppearance,
  doc: Document = document,
): void {
  doc.documentElement.dataset.theme = appearance;
  const themeColorMeta = doc.querySelector('meta[name="theme-color"]');
  if (themeColorMeta !== null) {
    themeColorMeta.setAttribute('content', THEME_COLORS[appearance]);
  }
}

export function subscribeToSystemAppearance(
  onChange: (prefersDark: boolean) => void,
): () => void {
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return () => undefined;
    }

    const mediaQuery = window.matchMedia(DARK_SCHEME_QUERY);
    const handleChange = (event: MediaQueryListEvent) => onChange(event.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  } catch {
    return () => undefined;
  }
}

export function useAppearance(): {
  preference: AppearancePreference;
  theme: ResolvedAppearance;
  toggleTheme: () => void;
} {
  const [preference, setPreferenceState] = useState<AppearancePreference>(() =>
    readAppearancePreference(),
  );
  const [prefersDark, setPrefersDark] = useState<boolean>(() => getSystemPrefersDark());
  const theme = resolveAppearance(preference, prefersDark);

  useEffect(() => {
    applyAppearance(theme);
  }, [theme]);

  useEffect(() => subscribeToSystemAppearance(setPrefersDark), []);

  const toggleTheme = useCallback(() => {
    const next: ExplicitAppearance = theme === 'dark' ? 'light' : 'dark';
    setPreferenceState(next);
    writeAppearancePreference(next);
  }, [theme]);

  return { preference, theme, toggleTheme };
}
