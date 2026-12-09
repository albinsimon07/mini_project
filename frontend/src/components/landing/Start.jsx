import { useEffect, useState } from 'react'
import SqlCode from '../ui/SqlCode'
import Window, { LiveDot } from './Window'
import Typist from './Typist'

const SCRIPTS = [
  {
    q: 'Total revenue by product category',
    sql: 'SELECT p.category, SUM(oi.quantity * p.price) AS revenue\nFROM order_items oi\nJOIN products p ON p.id = oi.product_id\nGROUP BY p.category',
    bars: [
      ['Electronics', 153500],
      ['Furniture', 14000],
      ['Stationery', 900],
    ],
    meta: '3 rows in 0.38s, read-only',
  },
  {
    q: 'Which customers in Kochi placed an order this year?',
    sql: "SELECT DISTINCT c.name, c.email\nFROM customers c\nJOIN orders o ON o.customer_id = c.id\nWHERE c.city = 'Kochi'",
    columns: ['name', 'email'],
    rows: [
      ['Asha Nair', 'asha@example.com'],
      ['John Thomas', 'john@example.com'],
    ],
    meta: '2 rows in 0.42s, read-only',
  },
]

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Plays: type the question -> send -> SQL is written -> results appear -> next question. */
function useScript(active) {
  const [reduced] = useState(reducedMotion)
  const [s, setS] = useState(() =>
    reduced
      ? { i: 0, phase: 'result', chars: SCRIPTS[0].q.length, sqlChars: SCRIPTS[0].sql.length }
      : { i: 0, phase: 'typing', chars: 0, sqlChars: 0 },
  )

  useEffect(() => {
    if (reduced || !active) return undefined
    const ex = SCRIPTS[s.i]
    let t
    const next = (patch, ms) => {
      t = setTimeout(() => setS((p) => ({ ...p, ...patch(p) })), ms)
    }
    if (s.phase === 'typing') {
      if (s.chars < ex.q.length) next((p) => ({ chars: p.chars + 1 }), 45 + Math.random() * 45)
      else next(() => ({ phase: 'sending' }), 500)
    } else if (s.phase === 'sending') {
      next(() => ({ phase: 'sql', sqlChars: 0 }), 900)
    } else if (s.phase === 'sql') {
      if (s.sqlChars < ex.sql.length) next((p) => ({ sqlChars: Math.min(p.sqlChars + 3, ex.sql.length) }), 20)
      else next(() => ({ phase: 'result' }), 350)
    } else {
      next((p) => ({ i: (p.i + 1) % SCRIPTS.length, phase: 'typing', chars: 0, sqlChars: 0 }), 4500)
    }
    return () => clearTimeout(t)
  }, [s, active, reduced])

  return s
}

const DRIFT = [
  ['Which customers live in Kochi?', 'Total revenue by category', 'Orders still pending', 'Top 5 products this month'],
  ['Who spent the most in 2025?', 'Average order value by city', 'New customers last week', 'Cancelled orders by month'],
]

/** Final slide: someone types a question, the workspace answers with SQL and results. */
export default function Start({ active }) {
  const s = useScript(active)
  const ex = SCRIPTS[s.i]
  const asked = s.phase !== 'typing'
  const done = s.phase === 'result'

  // Enter opens the workspace from this slide (unless a control has focus).
  useEffect(() => {
    if (!active) return undefined
    const onKey = (e) => {
      if (e.key !== 'Enter' || e.defaultPrevented) return
      const el = document.activeElement
      if (el && el !== document.body && el.matches('a, button, input, textarea, select')) return
      window.location.hash = '#/app'
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])

  return (
    <>
      <div className="lp-start">
        <div className="lp-start__copy">
          <h2>Connect a database and ask your first question.</h2>
          <ol className="lp-start__steps">
            <li>Connect a database</li>
            <li>Ask in plain English</li>
            <li>Check the SQL, then run it</li>
          </ol>
          <div className="lp-start__go">
            <a className="lp-btn lp-btn--mark lp-btn--xl" href="#/app">
              Open workspace
            </a>
            <span className="lp-start__key">
              or press <kbd>Enter</kbd>
            </span>
          </div>
          <p className="lp-start__note">
            <span>© {new Date().getFullYear()} Query Convertor</span>
            <span>Built to run on your own machine. Don't expose it to the public internet.</span>
          </p>
        </div>

        <div className="lp-stage">
          <Window
            title="localhost:5173/#/app"
            className="lp-ws"
            aria-hidden="true"
            status={
              <LiveDot state={done ? 'done' : asked ? 'run' : 'idle'}>
                {done ? 'Done' : asked ? 'Working' : 'Ready'}
              </LiveDot>
            }
          >
            <div className="lp-ws__grid">
              <aside className="lp-ws__side">
                <p className="lp-ws__label">Connections</p>
                <p className="lp-ws__conn is-on">
                  <span className="lp-ws__dot" />
                  sample_shop
                  <small>SQLite</small>
                </p>
                <p className="lp-ws__conn">
                  <span className="lp-ws__dot is-off" />
                  analytics
                  <small>PostgreSQL</small>
                </p>
                <p className="lp-ws__add">+ Add connection</p>
              </aside>

              <div className="lp-ws__chat">
                <div className="lp-ws__thread">
                  {asked ? (
                    <>
                      <p className="lp-ws__msg" key={`q-${s.i}`}>
                        {ex.q}
                      </p>
                      <div className="lp-ws__answer">
                        {s.phase === 'sending' ? (
                          <LiveDot state="run">Reading the schema and writing SQL</LiveDot>
                        ) : (
                          <pre className="lp-code">
                            <SqlCode sql={ex.sql.slice(0, s.sqlChars)} />
                            {s.phase === 'sql' && <span className="lp-caret lp-caret--block" />}
                          </pre>
                        )}
                        {done && (
                          <div className="lp-ws__result">
                            {ex.bars ? (
                              <ul className="lp-bars">
                                {ex.bars.map(([n, v]) => (
                                  <li key={n}>
                                    <span className="lp-bars__name">{n}</span>
                                    <span className="lp-bars__track">
                                      <span className="lp-bars__fill" style={{ '--w': `${Math.max((v / ex.bars[0][1]) * 100, 1.5)}%` }} />
                                    </span>
                                    <span className="lp-bars__val">{v.toLocaleString()}</span>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <table className="lp-grid">
                                <thead>
                                  <tr>
                                    {ex.columns.map((c) => (
                                      <th key={c}>{c}</th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {ex.rows.map((r) => (
                                    <tr key={r[0]}>
                                      {r.map((v) => (
                                        <td key={v}>{v}</td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                            <p className="lp-ws__meta">
                              <LiveDot state="done">{ex.meta}</LiveDot>
                            </p>
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="lp-ws__empty">Ask anything about sample_shop. The SQL is always shown.</p>
                  )}
                </div>

                <p className={`lp-ws__input ${asked ? '' : 'is-typing'}`}>
                  {asked ? 'Ask a question about sample_shop' : ex.q.slice(0, s.chars)}
                  <span className="lp-caret" />
                </p>
              </div>
            </div>
          </Window>

          <Typist typing={s.phase === 'typing'} link />
        </div>
      </div>
      <div className="lp-drift" aria-hidden="true">
        {DRIFT.map((row, r) => (
          <div key={r} className={`lp-drift__row ${r ? 'is-back' : ''}`}>
            {[...row, ...row].map((q, i) => (
              <span key={i}>{q}</span>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}
