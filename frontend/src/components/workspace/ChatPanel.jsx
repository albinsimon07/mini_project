import { useEffect, useRef } from 'react'
import { suggestions } from '../../mock/data'
import AssistantMessage from './AssistantMessage'

const KIND_LABEL = {
  completed: ['ok', 'Answer'],
  clarify: ['warn', 'Asks back'],
  confirm: ['info', 'Confirm'],
  rejected: ['danger', 'Blocked'],
}

function EmptyState({ connection, tables, onPick, onDraft, disabled }) {
  return (
    <div className="empty">
      <div className="empty__head">
        <span className="empty__eyebrow">{connection ? `${connection.name} (${connection.dialect_label})` : 'No database connected'}</span>
        <h2>{connection ? `Ask ${connection.name} anything.` : 'Ask a question about your data'}</h2>
        <p>
          {connection
            ? 'Write it in plain English. The generated SQL is shown before results, and any change to data waits for your approval.'
            : 'Connect a database from the panel on the left to start asking questions.'}
        </p>
      </div>

      {connection && tables?.length > 0 && (
        <div className="empty__tables" aria-label="Tables in this database">
          <span className="empty__tables-label">Start from a table</span>
          {tables.map((t, i) => (
            <button
              key={t.name}
              type="button"
              className="empty__table"
              style={{ '--i': i }}
              disabled={disabled}
              onClick={() => onDraft(`Show me 10 rows from ${t.name}`)}
            >
              {t.name}
              <small>{t.columns.length} cols</small>
            </button>
          ))}
        </div>
      )}

      <div className="suggestions" role="list" aria-label="Example questions">
        {suggestions.map((s, i) => {
          const [tone, label] = KIND_LABEL[s.kind]
          return (
            <button
              key={s.label}
              type="button"
              role="listitem"
              className="suggestion"
              style={{ '--i': i }}
              disabled={disabled}
              onClick={() => onPick(s.question)}
            >
              <span className="suggestion__num" aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="suggestion__text">{s.question}</span>
              <span className={`suggestion__kind suggestion__kind--${tone}`}>{label}</span>
              <span className="suggestion__go" aria-hidden="true">
                Run
              </span>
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
          {busy ? (
            <>
              <span className="spinner" aria-hidden="true" />
              Running
            </>
          ) : (
            <>
              Run
              <kbd aria-hidden="true">↵</kbd>
            </>
          )}
        </button>
      </div>
      <p className="composer__hint">
        <span>
          <kbd>Enter</kbd> run · <kbd>Shift</kbd> <kbd>Enter</kbd> new line
        </span>
        <span className="composer__count">{value.length} / 2000</span>
      </p>
    </form>
  )
}

export default function ChatPanel({ connection, tables, chat, draft, setDraft }) {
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
            <EmptyState connection={connection} tables={tables} onPick={send} onDraft={setDraft} disabled={!connection || busy} />
          ) : (
            messages.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="msg msg--user">
                  <span className="msg__label" aria-hidden="true">
                    Q
                  </span>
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
