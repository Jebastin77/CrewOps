export default function Button({ children, variant = "primary", type = "button", loading = false, disabled = false, ...rest }) {
  return (
    <button type={type} className={`btn btn-${variant}`} disabled={disabled || loading} {...rest}>
      {loading ? "Working…" : children}
    </button>
  );
}
