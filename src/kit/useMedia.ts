import { useSyncExternalStore } from 'react'

/** Whether the screen matches a CSS media query, kept up to date. */
export function useMedia(query: string) {
  return useSyncExternalStore(
    (changed) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', changed)
      return () => m.removeEventListener('change', changed)
    },
    () => window.matchMedia(query).matches,
  )
}
