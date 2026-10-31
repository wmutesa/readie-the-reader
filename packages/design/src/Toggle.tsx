import "./components.css";

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Accessible name. Shown next to the switch when `showLabel` is set. */
  label: string;
  showLabel?: boolean;
  disabled?: boolean;
}

export function Toggle({ checked, onChange, label, showLabel, disabled }: ToggleProps) {
  return (
    <label className="wr-toggle">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        aria-label={showLabel ? undefined : label}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      <span className="wr-toggle__track" aria-hidden="true">
        <span className="wr-toggle__knob" />
      </span>
      {showLabel && <span>{label}</span>}
    </label>
  );
}
