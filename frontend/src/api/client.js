/**
 * Single entry point for talking to the backend.
 *
 * Modes:
 *   - 'mock'     VITE_USE_MOCK=true: always use mock data (src/api/mockApi.js).
 *   - 'live'     VITE_USE_MOCK is unset or false and the backend answers: use the real FastAPI backend.
 *   - 'fallback' the backend could not be reached or Gemini failed: the UI switches to demo data
 *                until retryBackend() switches it back to the live backend.
 *
 * To use the demo data, create frontend/.env with:
 *
 *   VITE_USE_MOCK=true
 *
 * Both implementations expose the same functions and return the same shapes
 * as the backend's API, so components never need to know which one is active.
 */
import * as httpApi from './httpApi'
import * as mockApi from './mockApi'

export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true'

let mode = USE_MOCK ? 'mock' : 'live'
const listeners = new Set()
let fallbackReason = null

function setMode(next, reason = null) {
  const nextReason = next === 'fallback' ? reason : null
  if (next === mode && nextReason === fallbackReason) return
  mode = next
  fallbackReason = nextReason
  listeners.forEach((fn) => fn())
}

export const getMode = () => mode
export const getFallbackReason = () => fallbackReason
export const isMockData = () => mode !== 'live'

/** For useSyncExternalStore: subscribe to mode changes. */
export function subscribeMode(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Check the backend again; switch back to it if it is running. Returns true when live. */
export async function retryBackend() {
  if (USE_MOCK) return false
  try {
    await httpApi.checkHealth()
    setMode('live')
    return true
  } catch {
    return false
  }
}

/** Call the real backend; fall back to demo data when offline or when Gemini fails. */
function withFallback(name) {
  return async (...args) => {
    if (mode !== 'live') return mockApi[name](...args)
    try {
      return await httpApi[name](...args)
    } catch (err) {
      if (err?.code === 'network_error') {
        setMode('fallback', 'backend')
        return mockApi[name](...args)
      }
      if (err?.code === 'llm_error' || err?.code === 'llm_not_configured') {
        if (name === 'ask') {
          mockApi.useDemoConnection(args[0])
          setMode('fallback', 'gemini')
          return mockApi[name](...args)
        }
        setMode('fallback', 'gemini')
      }
      throw err
    }
  }
}

export const api = {
  getSupportedDatabases: withFallback('getSupportedDatabases'),
  listConnections: withFallback('listConnections'),
  createConnection: withFallback('createConnection'),
  getSchema: withFallback('getSchema'),
  deleteConnection: withFallback('deleteConnection'),
  ask: withFallback('ask'),
  clarify: withFallback('clarify'),
  confirm: withFallback('confirm'),
  summarize: withFallback('summarize'),
  // Fire-and-forget on tab close: only the real backend holds connections to release.
  releaseConnections: (ids) => (mode === 'live' ? httpApi.releaseConnections(ids) : mockApi.releaseConnections(ids)),
}

export { ApiError } from './errors'
