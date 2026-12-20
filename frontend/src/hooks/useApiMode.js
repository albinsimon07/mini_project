import { useSyncExternalStore } from 'react'
import { getMode, subscribeMode } from '../api/client'

/** 'mock' | 'live' | 'fallback' (backend unreachable, using mock data). */
export function useApiMode() {
  return useSyncExternalStore(subscribeMode, getMode)
}
