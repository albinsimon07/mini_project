import { useEffect, useRef } from 'react'
import { suggestions } from '../../mock/data'
import AssistantMessage from './AssistantMessage'

const KIND_BADGE = {
  completed: ['badge--success', 'answer'],
  clarify: ['badge--amber', 'asks back'],
  confirm: ['badge--sky', 'confirm'],
  rejected: ['badge--danger', 'blocked'],
}

function EmptyState({ connection, onPick, disabled }) {
  return (
    <div className="empty">
      <h2>What do you want to know?</h2>
      <p>
        Ask about <strong>{connection?.name ?? 'your database'}</strong> in plain English. Select an example below or
        type your own question.
      </p>
      <div className="suggestions">
        {suggestions.map((s) => {
          const [cls, label] = KIND_BADGE[s.kind]
          return (
            <button
              key={s.label}
              type="button"
              className="suggestion"
              disabled={disabled}
              onClick={() => onPick(s.question)}
            >
              <span className="suggestion__text">{s.question}</span>
              <span className={`badge ${cls}`}>{label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Composer({ value, onChange, onSubmit, disabled, busy }) {
  const ref = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`
  }, [value])

  const submit = (e) => {
    e.preventDefault()
    if (!disabled && !busy && value.trim()) onSubmit(value.trim())
  }

  return (
    <form className="composer" onSubmit={submit}>
      <div className="composer__box">
        <textarea
          ref={ref}
          rows={1}
          value={value}
          maxLength={2000}
          disabled={disabled}
          placeholder={disabled ? 'Connect a database to start asking' : 'Ask a question about your data…'}
          aria-label="Your question"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e)
          }}
        />
        <button type="submit" className="composer__send" disabled={disabled || busy || !value.trim()}>
          {busy ? <span className="spinner" /> : 'Run query'}
        </button>
      </div>
      <p className="composer__hint">
        <kbd>Enter</kbd> to send · <kbd>Shift</kbd> + <kbd>Enter</kbd> for a new line · write operations always require confirmation
      </p>
    </form>
  )
}

export default function ChatPanel({ connection, chat, draft, setDraft }) {
  const endRef = useRef(null)
  const { messages, busy } = chat

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages])

  const send = (q) => {
    setDraft('')
    chat.ask(q)
  }

  return (
    <section className="chat" aria-label="Conversation">
      <div className="chat__scroll">
        <div className="chat__inner">
          {messages.length === 0 ? (
            <EmptyState connection={connection} onPick={send} disabled={!connection || busy} />
          ) : (
            messages.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="msg msg--user">
                  <div className="msg__bubble">{m.text}</div>
                </div>
              ) : (
                <AssistantMessage key={m.id} message={m} busy={busy} onAnswer={chat.answer} onDecide={chat.decide} />
              ),
            )
          )}
          <div ref={endRef} />
        </div>
      </div>
      <div className="chat__composer">
        <Composer value={draft} onChange={setDraft} onSubmit={send} disabled={!connection} busy={busy} />
      </div>
    </section>
  )
}
