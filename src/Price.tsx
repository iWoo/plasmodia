import type { PriceLine } from './game/Game'
import { RESOURCE_NAMES } from './game/config'
import { whole } from './format'

/** A price as resource icons and whole numbers, with the resources the field station is short of in red. */
export function Price({ price }: { price: PriceLine[] }) {
  return (
    <span className="price">
      {price.map((p) => (
        <span
          key={p.resource}
          className={p.overCap ? 'short over-cap' : p.enough ? '' : 'short'}
          title={p.overCap ? `${RESOURCE_NAMES[p.resource]}: more than you can hold. Build storage first.` : RESOURCE_NAMES[p.resource]}
        >
          <img className="res-icon" src={p.icon} alt={RESOURCE_NAMES[p.resource]} />
          {whole(p.amount)}
        </span>
      ))}
    </span>
  )
}
