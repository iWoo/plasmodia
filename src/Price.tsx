import type { PriceLine } from './game/Game'
import { RESOURCE_NAMES } from './game/config'
import { fmt } from './format'

/** A price, with the resources the colony is short of in red. */
export function Price({ price }: { price: PriceLine[] }) {
  return (
    <span className="price">
      {price.map((p) => (
        <span key={p.resource} className={p.enough ? '' : 'short'}>
          {fmt(p.amount)} {RESOURCE_NAMES[p.resource]}
        </span>
      ))}
    </span>
  )
}
