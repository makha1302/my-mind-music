import { useSyncExternalStore } from 'react'

// true/false ตามขนาดจอ เช่น useMediaQuery('(min-width: 1024px)') = ไอแพดแนวนอน/คอม
export function useMediaQuery(query) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}
