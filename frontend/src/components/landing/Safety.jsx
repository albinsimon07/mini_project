import { useEffect, useState } from 'react'
import SqlCode from '../ui/SqlCode'

const RULES = [
  { kind: 'ok', sql: "SELECT name FROM customers WHERE city = 'Kochi';", note: 'Runs straight away, read-only.' },
  { kind: 'wait', sql: "INSERT INTO products (name, price) VALUES ('Desk lamp', 1200);", note: 'Runs after you confirm.' },
  { kind: 'wait', sql: 'DELETE FROM orders WHERE id = 42;', note: 'Runs after you confirm. Rolled back if it touches too many rows.' },
  { kind: 'no', sql: 'DROP TABLE customers;', note: 'Refused: changes the schema.' },
  { kind: 'no', sql: 'DELETE FROM orders;', note: 'Refused: no WHERE clause.' },
  { kind: 'no', sql: 'UPDATE products SET price = 0 WHERE 1 = 1;', note: 'Refused: matches every row.' },
  { kind: 'no', sql: 'GRANT ALL ON orders TO guest;', note: 'Refused: changes permissions.' },
  { kind: 'no', sql: 'SELECT 1; DELETE FROM users;', note: 'Refused: more than one statement.' },
]

// How long the statement spends in each phase, per outcome.
const PLAN = {
  ok: [['enter', 900], ['check', 700], ['pass', 800]],
  wait: [['enter', 900], ['check', 700], ['hold', 1400], ['pass', 800]],
  no: [['enter', 900], ['check', 700], ['blocked', 1100], ['drop', 700]],
}

const STAMP = { hold: 'Needs your approval', blocked: 'Blocked' }

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function Safety({ active }) {
  const [queue, setQueue] = useState(() => RULES.map((_, i) => i))
  const [step, setStep] = useState(0) // index into PLAN[kind]
  const [counts, setCounts] = useState({ ok: 0, wait: 0, no: 0 })
  const [tray, setTray] = useState([])
  const [last, setLast] = useState(null)

  const current = queue.length ? RULES[queue[0]] : null
  const plan = current ? PLAN[current.kind] : null
  const phase = plan ? plan[step]?.[0] : 'idle'

  useEffect(() => {
    if (!active || !current) return undefined
    const scale = reduced() ? 0.25 : 1
    const t = setTimeout(() => {
      if (step < plan.length - 1) {
        setStep(step + 1)
        return
      }
      setCounts((c) => ({ ...c, [current.kind]: c[current.kind] + 1 }))
      if (current.kind === 'no') setTray((t) => [...t.slice(-4), { sql: current.sql, id: `${Date.now()}` }])
      setLast(current)
      setStep(0)
      setQueue((q) => q.slice(1))
    }, plan[step][1] * scale)
    return () => clearTimeout(t)
  }, [active, current, plan, step])

  const run = (idx) => setQueue((q) => (q.length ? [...q, idx] : [idx]))
  const replay = () => {
    setStep(0)
    setCounts({ ok: 0, wait: 0, no: 0 })
    setTray([])
    setLast(null)
    setQueue(RULES.map((_, i) => i))
  }

  // Only reveal the verdict once the statement has been judged at the gate.
  const judged = phase === 'hold' || phase === 'blocked' || phase === 'drop' || phase === 'pass'
  const shown = judged ? current : last
  const light = phase === 'check' ? 'scan' : phase === 'hold' ? 'wait' : phase === 'blocked' || phase === 'drop' ? 'no' : phase === 'pass' ? 'ok' : 'idle'

  return (
    <div className="lp-gate">
      <div className="lp-gate__copy">
        <h2>Safe by default</h2>
        <p className="lp-lead">
          These rules are enforced in code, not left to the model. Nothing changes in your database without your
          approval.
        </p>
      </div>

      <div className="lp-gate__scene" data-light={light}>
        <div className="lp-gate__belt" aria-hidden="true" />

        {current && (
          <span key={`${counts.ok + counts.wait + counts.no}-${current.sql}`} className={`lp-gate__pill is-${current.kind} is-${phase}`} aria-hidden="true">
            <SqlCode sql={current.sql} />
            {STAMP[phase] && <span className={`lp-gate__stamp is-${phase}`}>{STAMP[phase]}</span>}
          </span>
        )}

        <div className="lp-gate__arch" aria-hidden="true">
          <span className="lp-gate__lamp" />
          <span className="lp-gate__beam" />
          <span className="lp-gate__sign">SQL guard</span>
        </div>

        <div className="lp-gate__db" aria-hidden="true">
          <span className="lp-gate__db-top" />
          <span className="lp-gate__db-body">
            <b>{counts.ok + counts.wait}</b>
            <small>ran</small>
          </span>
        </div>

        <div className="lp-gate__tray" aria-hidden="true">
          {tray.map((t) => (
            <span key={t.id} className="lp-gate__scrap">
              {t.sql}
            </span>
          ))}
          <p className="lp-gate__tray-label">{counts.no} refused</p>
        </div>
      </div>

      <div className="lp-gate__bottom">
        <div className="lp-gate__caption" aria-live="polite">
          {shown ? (
            <>
              <p className="lp-gate__sql">
                <SqlCode sql={shown.sql} />
              </p>
              <p className={`lp-gate__note is-${shown.kind}`}>{shown.note}</p>
            </>
          ) : (
            <p className="lp-gate__note">Pick a statement to send it through the guard.</p>
          )}
        </div>

        <dl className="lp-gate__tally">
          <div className="is-ok">
            <dt>Ran</dt>
            <dd>{counts.ok}</dd>
          </div>
          <div className="is-wait">
            <dt>Approved first</dt>
            <dd>{counts.wait}</dd>
          </div>
          <div className="is-no">
            <dt>Blocked</dt>
            <dd>{counts.no}</dd>
          </div>
        </dl>
      </div>

      <div className="lp-gate__try">
        <p className="lp-gate__try-label">Send one through</p>
        {RULES.map((r, i) => (
          <button key={r.sql} type="button" className={`lp-gate__btn is-${r.kind}`} onClick={() => run(i)}>
            <SqlCode sql={r.sql} />
          </button>
        ))}
        <button type="button" className="lp-gate__replay" onClick={replay}>
          Replay all
        </button>
      </div>
    </div>
  )
}
