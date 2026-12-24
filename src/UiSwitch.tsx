/**
 * Bottom left on the globe: a small slide switch that hides the rest of the interface, to admire
 * the planet. Orange shows while the interface is on; the circle slides over it when it's off.
 * `faded`: the interface has faded out by itself (no input for a while), and this with it.
 */
export function UiSwitch({ on, faded, toggle }: { on: boolean; faded: boolean; toggle: () => void }) {
  const label = on ? 'Hide the interface' : 'Show the interface'
  return (
    <button
      className={`ui-switch${on ? ' on' : ''}${faded ? ' faded' : ''}`}
      role="switch"
      aria-checked={on}
      aria-label="Interface"
      title={label}
      onClick={toggle}
    >
      <span className="ui-switch-track">
        <span className="ui-switch-fill" />
        <span className="ui-switch-knob" />
      </span>
    </button>
  )
}
