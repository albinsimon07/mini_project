/**
 * Single entry point for talking to the backend.
 *
 * By default the UI runs on mock data (src/api/mockApi.js) so it can be tried
 * without the backend. To use the real FastAPI backend, create frontend/.env with:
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

export const api = USE_MOCK ? mockApi : httpApi

export { ApiError } from './errors'
