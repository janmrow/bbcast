import type { ResolvedAppearance } from './appearance';

interface AppearanceControlProps {
  theme: ResolvedAppearance;
  onToggle: () => void;
}

export function AppearanceControl({ theme, onToggle }: AppearanceControlProps) {
  const isDark = theme === 'dark';
  const label = isDark ? 'Włącz jasny motyw' : 'Włącz ciemny motyw';

  return (
    <button
      type="button"
      className="appearance-toggle"
      aria-label={label}
      title={label}
      onClick={onToggle}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {isDark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" />
          </>
        ) : (
          <path d="M20.3 14.1A8.4 8.4 0 0 1 9.9 3.7a8.5 8.5 0 1 0 10.4 10.4Z" />
        )}
      </svg>
    </button>
  );
}
