import { useSyncExternalStore } from 'react'
import { getMode, subscribeMode } from '../api/client'

/** 'mock' | 'live' | 'fallback' (backend unreachable or Gemini failed, using demo data). */
export function useApiMode() {
  return useSyncExternalStore(subscribeMode, getMode)
}
