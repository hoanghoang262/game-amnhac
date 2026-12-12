/** On/off switch with a visible label (role="switch"). */
export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="sh-switch"
      onClick={() => onChange(!checked)}
    >
      <span className="sh-switch-track" aria-hidden="true">
        <span className="sh-switch-thumb" />
      </span>
      <span>{label}</span>
    </button>
  )
}
