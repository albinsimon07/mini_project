/** Real backend client. Used when VITE_USE_MOCK=false and the backend is reachable (see client.js). */
import { ApiError } from './errors'

const BASE_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')

async function request(path, { method = 'GET', body } = {}) {
  let res
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(`Cannot reach the backend at ${BASE_URL}. Is it running?`, { code: 'network_error' })
  }

  if (res.status === 204) return null
  const data = await res.json().catch(() => null)

  if (!res.ok) {
    if (data?.error) {
      throw new ApiError(data.error.message, { code: data.error.code, status: res.status, details: data.error.details })
    }
    // FastAPI validation errors: {"detail": [{msg, loc}, ...]}
    const detail = Array.isArray(data?.detail) ? data.detail.map((d) => d.msg).join('; ') : data?.detail
    throw new ApiError(detail || `Request failed (${res.status})`, { code: 'http_error', status: res.status })
  }
  return data
}

export const getSupportedDatabases = () => request('/api/databases/supported')
export const listConnections = () => request('/api/connections')
export const createConnection = (body) => request('/api/connections', { method: 'POST', body })
export const getSchema = (id) => request(`/api/connections/${id}/schema`)
export const deleteConnection = (id) => request(`/api/connections/${id}`, { method: 'DELETE' })

/** Close connections while the page unloads. sendBeacon survives tab close; text/plain avoids a CORS preflight. */
export function releaseConnections(ids) {
  if (!ids.length) return
  const body = JSON.stringify({ ids })
  if (!navigator.sendBeacon?.(`${BASE_URL}/api/connections/release`, body)) {
    fetch(`${BASE_URL}/api/connections/release`, { method: 'POST', body, keepalive: true }).catch(() => {})
  }
}

export const ask = (connectionId, question) =>
  request('/api/query', { method: 'POST', body: { connection_id: connectionId, question } })
export const clarify = (sessionId, answer) =>
  request(`/api/query/${sessionId}/clarify`, { method: 'POST', body: { answer } })
export const confirm = (sessionId, approve) =>
  request(`/api/query/${sessionId}/confirm`, { method: 'POST', body: { approve } })
export const summarize = (sessionId) => request(`/api/query/${sessionId}/summary`, { method: 'POST' })

export const checkHealth = () => request('/health')
