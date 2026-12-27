// Texts with something other than words inside, such as icons or coloured numbers.

import { createElement, Fragment, type ReactElement } from 'react'
import { pieces, type TextName } from './text'

/** Like t, but the values can be parts of the page: rich('card.upkeep', { upkeep: <Upkeep ... /> }). */
export function rich(name: TextName, values: Record<string, string | number | ReactElement>) {
  return createElement(Fragment, null, ...pieces<ReactElement>(name, values))
}
