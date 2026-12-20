import { useCallback, useRef, useState } from 'react'
import { api } from '../api/client'

let counter = 0
const uid = () => `m${Date.now().toString(36)}${(counter++).toString(36)}`

/**
 * Conversation state per connection.
 *
 * Message shapes:
 *   { id, role: 'user', text }
 *   { id, role: 'assistant', pending: true, phase: 'ask' | 'clarify' | 'confirm' }
 *   { id, role: 'assistant', response, summary? }  // backend QueryResponse
 *     summary: { loading: true } | { text } | { error }  plain-language answer, fetched
 *     after a completed result so the table shows without waiting for it
 *   { id, role: 'assistant', error }               // ApiError
 * Clarification / confirmation messages also get `answered: true` or
 * `decision: 'approved' | 'cancelled'` once the user has acted on them.
 */
export function useChat(connectionId) {
  const [threads, setThreads] = useState({})
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)

  const messages = (connectionId && threads[connectionId]) || []

  const update = useCallback(
    (fn) => {
      if (!connectionId) return
      setThreads((prev) => ({ ...prev, [connectionId]: fn(prev[connectionId] || []) }))
    },
    [connectionId],
  )

  const run = useCallback(
    async (userText, phase, call, markSource) => {
      if (busyRef.current || !connectionId) return
      busyRef.current = true
      setBusy(true)
      const pendingId = uid()
      update((msgs) => [
        ...(markSource ? msgs.map((m) => (m.id === markSource.id ? { ...m, ...markSource.patch } : m)) : msgs),
        ...(userText ? [{ id: uid(), role: 'user', text: userText }] : []),
        { id: pendingId, role: 'assistant', pending: true, phase },
      ])
      try {
        const response = await call()
        const wantsSummary = response.status === 'completed' && response.result
        update((msgs) =>
          msgs.map((m) =>
            m.id === pendingId
              ? { id: pendingId, role: 'assistant', response, ...(wantsSummary && { summary: { loading: true } }) }
              : m,
          ),
        )
        if (wantsSummary) {
          // Not awaited: the table is already on screen and the chat is free while this runs.
          const setSummary = (summary) => update((msgs) => msgs.map((m) => (m.id === pendingId ? { ...m, summary } : m)))
          api
            .summarize(response.session_id)
            .then((s) => setSummary({ text: s.summary }))
            .catch((error) => setSummary({ error }))
        }
      } catch (error) {
        update((msgs) => msgs.map((m) => (m.id === pendingId ? { id: pendingId, role: 'assistant', error } : m)))
      } finally {
        busyRef.current = false
        setBusy(false)
      }
    },
    [connectionId, update],
  )

  const ask = useCallback(
    (question) => run(question, 'ask', () => api.ask(connectionId, question)),
    [run, connectionId],
  )

  const answer = useCallback(
    (message, text) =>
      run(text, 'clarify', () => api.clarify(message.response.session_id, text), {
        id: message.id,
        patch: { answered: true },
      }),
    [run],
  )

  const decide = useCallback(
    (message, approve) =>
      run(null, 'confirm', () => api.confirm(message.response.session_id, approve), {
        id: message.id,
        patch: { decision: approve ? 'approved' : 'cancelled' },
      }),
    [run],
  )

  const clear = useCallback(() => update(() => []), [update])

  return { messages, busy, ask, answer, decide, clear }
}
