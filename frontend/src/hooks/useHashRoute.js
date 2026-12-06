import { useSyncExternalStore } from 'react'

const subscribe = (cb) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}
const getHash = () => window.location.hash

/** '#/app' -> 'app'; anything else (including in-page anchors like '#features') -> 'home'. */
export function useHashRoute() {
  const hash = useSyncExternalStore(subscribe, getHash, () => '')
  return hash.startsWith('#/app') ? 'app' : 'home'
}
