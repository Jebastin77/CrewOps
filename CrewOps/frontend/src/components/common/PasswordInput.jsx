import { useId, useState } from "react";

export default function PasswordInput({
  label,
  value,
  onChange,
  autoComplete = "current-password",
  required = false,
  minLength,
  id,
}) {
  const [visible, setVisible] = useState(false);
  const generatedId = useId();
  const labelId = id || generatedId;

  return (
    <label htmlFor={labelId}>
      <span>{label}</span>
      <div className="password-input">
        <input
          id={labelId}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          required={required}
          minLength={minLength}
        />
        <button
          type="button"
          className="password-toggle"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </label>
  );
}
