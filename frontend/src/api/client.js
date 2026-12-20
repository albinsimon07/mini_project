/**
 * Single entry point for talking to the backend.
 *
 * Modes:
 *   - 'mock'     VITE_USE_MOCK is not 'false': always use mock data (src/api/mockApi.js).
 *   - 'live'     VITE_USE_MOCK=false and the backend answers: use the real FastAPI backend.
 *   - 'fallback' VITE_USE_MOCK=false but the backend could not be reached: the UI switches
 *                to mock data so it keeps working, until retryBackend() finds it running again.
 *
 * To use the real backend, create frontend/.env with:
 *
 *   VITE_USE_MOCK=false
 *   VITE_API_URL=http://127.0.0.1:8000
 *
 * Both implementations expose the same functions and return the same shapes
 * as the backend's API, so components never need to know which one is active.
 */
import * as httpApi from './httpApi'
import * as mockApi from './mockApi'

export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false'

let mode = USE_MOCK ? 'mock' : 'live'
const listeners = new Set()

function setMode(next) {
  if (next === mode) return
  mode = next
  listeners.forEach((fn) => fn())
}

export const getMode = () => mode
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

/** Call the real backend; if it cannot be reached at all, fall back to the mock. */
function withFallback(name) {
  return async (...args) => {
    if (mode !== 'live') return mockApi[name](...args)
    try {
      return await httpApi[name](...args)
    } catch (err) {
      if (err?.code !== 'network_error') throw err
      setMode('fallback')
      return mockApi[name](...args)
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
