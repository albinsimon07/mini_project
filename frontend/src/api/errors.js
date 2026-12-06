/** Mirrors the backend's error body: {"error": {"code", "message", "details"}}. */
export class ApiError extends Error {
  constructor(message, { code = 'unknown_error', status = 0, details = {} } = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.details = details
  }
}
