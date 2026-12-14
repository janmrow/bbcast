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
    <fieldset className="appearance">
      <legend className="visually-hidden">Motyw</legend>
      <span className="appearance-label" aria-hidden="true">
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
