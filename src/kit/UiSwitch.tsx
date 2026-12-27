/**
 * Bottom left: a small slide switch that hides the rest of the interface, to admire the view. Orange shows while the interface is on; the circle slides over it when it's off.
 * `faded`: the interface has faded out by itself (no input for a while), and this with it.
 * `words`: in the game's language.
 */
export function UiSwitch({ on, faded, toggle, words = { name: 'Interface', hide: 'Hide the interface', show: 'Show the interface' } }: {
  on: boolean
  faded: boolean
  toggle: () => void
  words?: { name: string; hide: string; show: string }
}) {
  return (
    <button
      className={`ui-switch${on ? ' on' : ''}${faded ? ' faded' : ''}`}
      role="switch"
      aria-checked={on}
      aria-label={words.name}
      title={on ? words.hide : words.show}
      onClick={toggle}
    >
      <span className="ui-switch-track">
        <span className="ui-switch-fill" />
        <span className="ui-switch-knob" />
      </span>
    </button>
  )
}
