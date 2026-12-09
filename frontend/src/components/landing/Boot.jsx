import { useCallback, useEffect, useRef, useState } from 'react'
import SqlCode from '../ui/SqlCode'

const QUESTION = 'who just opened this page?'
const SQL = 'SELECT name FROM visitors WHERE arrived = NOW();'
const GLYPHS = '#%&*+=<>/\\|{}[]?!$01ABCDEFXYZ'
const VALUES = ['NULL', '42', 'Kochi', 'true', '2026-01-01', '7.50', 'id', 'asha@', '0x1F', 'name', '47', 'order_id', '99.9', 'Mumbai', '1', 'SUM()', 'JOIN', 'city', 'false', '3', 'Delhi', 'total', '12000', '∅']

const scramble = (revealed) =>
  SQL.split('')
    .map((c, i) => (i < revealed || c === ' ' ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
    .join('')

const pick = (list) => list[Math.floor(Math.random() * list.length)]

/** Size the grid so cells are roughly 112 x 76 px on any screen. */
const gridFor = () => {
  const w = window.innerWidth
  const h = window.innerHeight
  const cols = Math.min(16, Math.max(5, Math.round(w / 112)))
  const rows = Math.min(14, Math.max(7, Math.round(h / 76)))
  return { cols, rows, hit: Math.floor(rows * 0.64) }
}

/**
 * Opening sequence, once per visit. The screen becomes a table: cells ripple in from the centre
 * and flicker with values, a question is typed and decodes into SQL, the row behind the answer
 * ("you") lights up like a selected result, then every cell flips away in a diagonal wave to
 * reveal the page. Any key or click skips it.
 */
export default function Boot({ onReveal, onDone }) {
  const [grid] = useState(gridFor)
  const [phase, setPhase] = useState('type') // type → decode → row → exit
  const [chars, setChars] = useState(0)
  const [code, setCode] = useState('')
  const revealed = useRef(false)
  const cells = useRef([])

  const exit = useCallback(() => {
    if (revealed.current) return
    revealed.current = true
    setPhase('exit')
    onReveal()
  }, [onReveal])

  // Cells flicker with values until the grid flips away.
  useEffect(() => {
    const els = cells.current.filter(Boolean)
    els.forEach((el) => {
      if (Math.random() < 0.55) el.textContent = pick(VALUES)
    })
    if (phase === 'exit') return undefined
    const id = setInterval(() => {
      for (let n = 0; n < 7; n += 1) {
        const el = pick(els)
        el.textContent = Math.random() < 0.2 ? '' : pick(VALUES)
        el.classList.remove('is-new')
        void el.offsetWidth // restart the flash
        el.classList.add('is-new')
      }
    }, 70)
    return () => clearInterval(id)
  }, [phase])

  // Typing the question
  useEffect(() => {
    if (phase !== 'type') return undefined
    if (chars < QUESTION.length) {
      const t = setTimeout(() => setChars((c) => c + 1), chars === 0 ? 650 : 32)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => setPhase('decode'), 240)
    return () => clearTimeout(t)
  }, [phase, chars])

  // Decoding into SQL: random glyphs settle left to right
  useEffect(() => {
    if (phase !== 'decode') return undefined
    const start = performance.now()
    const id = setInterval(() => {
      const n = Math.floor(((performance.now() - start) / 720) * SQL.length)
      if (n >= SQL.length) {
        clearInterval(id)
        setCode(SQL)
        setPhase('row')
        return
      }
      setCode(scramble(n))
    }, 40)
    return () => clearInterval(id)
  }, [phase])

  useEffect(() => {
    if (phase !== 'row') return undefined
    const t = setTimeout(exit, 1100)
    return () => clearTimeout(t)
  }, [phase, exit])

  useEffect(() => {
    if (phase !== 'exit') return undefined
    const t = setTimeout(onDone, 1700)
    return () => clearTimeout(t)
  }, [phase, onDone])

  // The first key press skips the intro and is not passed on to the deck.
  useEffect(() => {
    const onKey = (e) => {
      if (revealed.current) return
      e.stopPropagation()
      exit()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [exit])

  const { cols, rows, hit } = grid
  const cr = (rows - 1) / 2
  const cc = (cols - 1) / 2

  return (
    <div
      className={`lp-boot is-${phase}`}
      style={{ '--cols': cols, '--rows': rows, '--hit': hit }}
      onClick={exit}
      role="presentation"
    >
      <div className="lp-boot__grid" aria-hidden="true">
        {Array.from({ length: rows * cols }, (_, i) => {
          const r = Math.floor(i / cols)
          const c = i % cols
          return (
            <div
              key={i}
              className={`lp-boot__cell ${r === hit ? 'is-hitrow' : ''}`}
              style={{
                '--c': c,
                '--dc': Math.max(Math.abs(r - cr), Math.abs(c - cc)),
                '--dd': r + c,
              }}
            >
              <span ref={(el) => (cells.current[i] = el)} />
            </div>
          )
        })}
      </div>

      <div className="lp-boot__screen" aria-hidden="true">
        <p className="lp-boot__ask">
          <span className="lp-boot__prompt">ask</span>
          {QUESTION.slice(0, chars)}
          {phase === 'type' && <span className="lp-boot__caret" />}
        </p>
        <p className={`lp-boot__sql ${phase === 'decode' ? 'is-decoding' : ''}`}>
          {phase === 'decode' ? code : phase === 'type' ? ' ' : <SqlCode sql={SQL} />}
        </p>
      </div>

      <div className="lp-boot__row" aria-hidden="true">
        <span className="lp-boot__col">name</span>
        <span className="lp-boot__you">you</span>
        <span className="lp-boot__meta">1 row, 0.004 s</span>
      </div>

      <button type="button" className="lp-boot__skip" onClick={exit}>
        Skip intro
      </button>
    </div>
  )
}
