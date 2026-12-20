import { useState } from 'react'
import Button from '../ui/Button'
import ResultView from './ResultView'
import SqlBlock from './SqlBlock'

const PHASE_STEPS = {
  ask: ['Checking the request', 'Clarity engine', 'Writing SQL', 'Validating SQL', 'Running query'],
  clarify: ['Reading your answer', 'Clarity engine', 'Writing SQL', 'Validating SQL', 'Running query'],
  confirm: ['Re-checking the statement', 'Running in a transaction', 'Verifying rows affected'],
}

/** While waiting: the steps as stations on a line, with a marker travelling along it. */
function Pending({ phase }) {
  const steps = PHASE_STEPS[phase] || PHASE_STEPS.ask
  return (
    <div className="card card--pending" aria-live="polite" aria-busy="true">
      <div className="card__head">
        <span className="badge badge--neutral">
          <span className="spinner" aria-hidden="true" />
          Working
        </span>
      </div>
      <div className="pending" style={{ '--n': steps.length }}>
        <span className="pending__rail" aria-hidden="true">
          <span className="pending__fill" />
        </span>
        <ol className="pending__steps">
          {steps.map((s, i) => (
            <li key={s} className="pending__step" style={{ '--i': i }}>
              <span className="pending__dot" aria-hidden="true" />
              <span className="pending__label">{s}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

function Assumptions({ items }) {
  if (!items?.length) return null
  return (
    <div className="assumptions">
      <span className="assumptions__label">Assumed</span>
      {items.map((a) => (
        <span key={a} className="badge badge--neutral">
          {a}
        </span>
      ))}
    </div>
  )
}

function Clarification({ message, onAnswer, disabled }) {
  const { response } = message
  const [text, setText] = useState('')
  const submit = (e) => {
    e.preventDefault()
    if (text.trim()) onAnswer(message, text.trim())
  }
  return (
    <div className="card card--clarify">
      <div className="card__head">
        <span className="badge badge--amber">Needs clarification</span>
        <p className="card__lead">{response.message}</p>
      </div>
      <ol className="questions">
        {response.clarification_questions.map((q) => (
          <li key={q}>{q}</li>
        ))}
      </ol>
      {message.answered ? (
        <p className="card__done">Answered</p>
      ) : (
        <form className="answer" onSubmit={submit}>
          <input
            className="input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type your answer…"
            aria-label="Your answer"
            disabled={disabled}
            autoFocus
          />
          <Button type="submit" variant="primary" disabled={disabled || !text.trim()}>
            Answer
          </Button>
        </form>
      )}
    </div>
  )
}

function Confirmation({ message, onDecide, disabled }) {
  const { response, decision } = message
  return (
    <div className="card card--confirm">
      <div className="card__head">
        <span className="badge badge--amber">Confirm change</span>
        <p className="card__lead">{response.message}</p>
      </div>
      {response.explanation && <p className="card__text">{response.explanation}</p>}
      <SqlBlock sql={response.sql} label="Will run" tone="warn" />
      {decision ? (
        <p className={`card__done ${decision === 'cancelled' ? 'is-cancel' : ''}`}>
          {decision === 'approved' ? 'Approved' : 'Cancelled'}
        </p>
      ) : (
        <div className="card__actions">
          <Button variant="primary" disabled={disabled} onClick={() => onDecide(message, true)}>
            Run this change
          </Button>
          <Button disabled={disabled} onClick={() => onDecide(message, false)}>
            Cancel
          </Button>
        </div>
      )}
    </div>
  )
}

/** Plain-language answer, written from the results. Arrives after the table. */
function Summary({ summary }) {
  if (!summary) return null
  if (summary.loading) {
    return (
      <div className="summary summary--loading" aria-live="polite" aria-busy="true">
        <span className="summary__label">Answer</span>
        <span className="summary__text">
          <span className="spinner" aria-hidden="true" />
          Writing a plain-language answer…
        </span>
      </div>
    )
  }
  if (summary.error) {
    return (
      <div className="summary summary--error">
        <span className="summary__label">Answer</span>
        <span className="summary__text">Could not write a plain-language answer: {summary.error.message}</span>
      </div>
    )
  }
  return (
    <div className="summary" aria-live="polite">
      <span className="summary__label">Answer</span>
      <p className="summary__text">{summary.text}</p>
    </div>
  )
}

function Completed({ response, summary }) {
  return (
    <div className="card card--result">
      <div className="card__head">
        <span className="badge badge--success">{response.message || 'Done'}</span>
        {response.resolved_question && <p className="card__lead">{response.resolved_question}</p>}
      </div>
      <Summary summary={summary} />
      <Assumptions items={response.assumptions} />
      {response.sql && <SqlBlock sql={response.sql} />}
      {response.explanation && <p className="card__text">{response.explanation}</p>}
      {response.result && <ResultView result={response.result} question={response.resolved_question || response.question} />}
    </div>
  )
}

const NOTICE = {
  rejected: { badge: 'Rejected', tone: 'danger' },
  cancelled: { badge: 'Cancelled', tone: 'neutral' },
  error: { badge: 'Could not answer', tone: 'danger' },
}

function Notice({ status, message, sql, code }) {
  const n = NOTICE[status] || NOTICE.error
  return (
    <div className={`card card--notice card--${n.tone}`}>
      <div className="card__head">
        <span className={`badge badge--${n.tone}`}>
          {n.badge}
          {code ? ` · ${code}` : ''}
        </span>
        <p className="card__lead">{message}</p>
      </div>
      {sql && <SqlBlock sql={sql} label="Last SQL" />}
    </div>
  )
}

export default function AssistantMessage({ message, onAnswer, onDecide, busy }) {
  let body
  if (message.pending) {
    body = <Pending phase={message.phase} />
  } else if (message.error) {
    body = <Notice status="error" message={message.error.message} code={message.error.code} />
  } else {
    const r = message.response
    if (r.status === 'needs_clarification') body = <Clarification message={message} onAnswer={onAnswer} disabled={busy} />
    else if (r.status === 'needs_confirmation') body = <Confirmation message={message} onDecide={onDecide} disabled={busy} />
    else if (r.status === 'completed') body = <Completed response={r} summary={message.summary} />
    else body = <Notice status={r.status} message={r.message} sql={r.status === 'error' ? r.sql : null} />
  }

  return (
    <div className="msg msg--assistant">
      <div className="msg__body">{body}</div>
    </div>
  )
}
