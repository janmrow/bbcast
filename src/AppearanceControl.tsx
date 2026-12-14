import {
  APPEARANCE_OPTIONS,
  type AppearancePreference,
} from './appearance';

interface AppearanceControlProps {
  preference: AppearancePreference;
  onChange: (preference: AppearancePreference) => void;
}

export function AppearanceControl({ preference, onChange }: AppearanceControlProps) {
  return (
    <fieldset className="appearance" aria-labelledby="appearance-label">
      <span className="appearance-label" id="appearance-label">
        Motyw
      </span>
      <div className="appearance-options">
        {APPEARANCE_OPTIONS.map((option) => (
          <label className="appearance-option" key={option.value}>
            <input
              className="visually-hidden"
              type="radio"
              name="appearance"
              value={option.value}
              checked={preference === option.value}
              onChange={() => onChange(option.value)}
            />
            <span className="appearance-option-label">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
