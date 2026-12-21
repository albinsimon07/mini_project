import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Boot from '../components/landing/Boot'
import DeckControls from '../components/landing/DeckControls'
import Features from '../components/landing/Features'
import Hero from '../components/landing/Hero'
import HowItWorks from '../components/landing/HowItWorks'
import Navbar from '../components/landing/Navbar'
import Safety from '../components/landing/Safety'
import Start from '../components/landing/Start'
import '../styles/landing.css'

const SLIDES = [
  { id: 'intro', label: 'Intro', Comp: Hero, theme: 'paper' },
  { id: 'features', label: 'Features', Comp: Features, theme: 'yellow' },
  { id: 'how-it-works', label: 'How it works', Comp: HowItWorks, theme: 'navy' },
  { id: 'safety', label: 'Safety', Comp: Safety, theme: 'paper' },
  { id: 'start', label: 'Get started', Comp: Start, theme: 'navy' },
]

const ROWS = 9 // bars in the transition wipe
const PRINT_ROW = 4 // the yellow row that prints the "query" for the next slide

/** '#features' -> 1. Unknown or empty hashes (and '#/', '#databases') -> intro. */
const slideFromHash = () => {
  const id = window.location.hash.replace(/^#\/?/, '')
  const i = SLIDES.findIndex((s) => s.id === id)
  return i === -1 ? 0 : i
}

// The opening sequence plays once per browser session.
const BOOT_KEY = 'qc-intro-seen'
const shouldBoot = () => {
  try {
    return !sessionStorage.getItem(BOOT_KEY) && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

const isTypingTarget = (el) => el?.closest?.('input, textarea, select, [contenteditable="true"]')
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * The landing page is a horizontal deck. Moving between slides runs a "result set" wipe:
 * table rows sweep across the screen, one yellow row prints the query for the next slide,
 * then the rows clear to reveal it. Tabs, the bottom controls, arrow keys, swipes and the
 * mouse wheel all move the deck; the URL hash follows the slide without touching #/app.
 */
export default function LandingPage({ theme: appTheme, onToggleTheme }) {
  const [index, setIndex] = useState(slideFromHash)
  const [wipeLabel, setWipeLabel] = useState('')
  const [boot, setBoot] = useState(shouldBoot) // overlay mounted
  const [revealed, setRevealed] = useState(!boot) // slides may start their entrance
  const reveal = useCallback(() => {
    setRevealed(true)
    try {
      sessionStorage.setItem(BOOT_KEY, '1')
    } catch {
      /* private mode: replay next time */
    }
  }, [])
  const endBoot = useCallback(() => setBoot(false), [])
  const indexRef = useRef(index)
  const busy = useRef(false)
  const bodies = useRef([])
  const bars = useRef([])
  const deckRef = useRef(null)
  const lock = useRef(0)

  useEffect(() => {
    indexRef.current = index
  }, [index])

  const go = useCallback((target) => {
    const from = indexRef.current
    const to = Math.max(0, Math.min(SLIDES.length - 1, target))
    if (to === from || busy.current) return
    if (reducedMotion()) {
      setIndex(to)
      return
    }
    busy.current = true
    const forward = to > from
    setWipeLabel(`SELECT * FROM slides WHERE name = '${SLIDES[to].id}';`)
    const els = bars.current.filter(Boolean)
    els.forEach((el) => el.getAnimations().forEach((an) => an.cancel()))
    const order = forward ? els : [...els].reverse()
    const ease = 'cubic-bezier(0.7, 0, 0.3, 1)'
    // Rows sweep in from the side we are heading towards, and leave the same way.
    const hidden = forward ? 'inset(0 100% 0 0)' : 'inset(0 0 0 100%)'
    const shown = 'inset(0 0 0 0)'
    const gone = forward ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)'
    const cover = order.map((el, i) =>
      el.animate([{ clipPath: hidden }, { clipPath: shown }], {
        duration: 380,
        delay: i * 34,
        easing: ease,
        fill: 'forwards',
      }).finished,
    )
    Promise.all(cover).then(() => {
      setIndex(to)
      requestAnimationFrame(() => {
        const reveal = order.map((el, i) =>
          el.animate([{ clipPath: shown }, { clipPath: gone }], {
            duration: 420,
            delay: 160 + i * 34,
            easing: ease,
            fill: 'forwards',
          }).finished,
        )
        Promise.all(reveal).then(() => {
          busy.current = false
        })
      })
    })
  }, [])

  const next = useCallback(() => go(indexRef.current + 1), [go])
  const prev = useCallback(() => go(indexRef.current - 1), [go])

  // Keep the hash in step with the slide (replaceState does not fire hashchange).
  useEffect(() => {
    const id = SLIDES[index].id
    const hash = id === 'intro' ? '#/' : `#${id}`
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash)
  }, [index])

  // In-page links such as href="#how-it-works" move the deck.
  useEffect(() => {
    const onHash = () => {
      if (!window.location.hash.startsWith('#/app')) go(slideFromHash())
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [go])

  // Keyboard.
  useEffect(() => {
    const onKey = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target)) return
      const map = {
        ArrowRight: next,
        PageDown: next,
        ArrowLeft: prev,
        PageUp: prev,
        Home: () => go(0),
        End: () => go(SLIDES.length - 1),
      }
      const fn = map[e.key]
      if (fn) {
        e.preventDefault()
        fn()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [next, prev, go])

  // Mouse wheel / trackpad.
  useEffect(() => {
    const deck = deckRef.current
    let acc = 0
    let accTimer
    const onWheel = (e) => {
      const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY)
      const delta = horizontal ? e.deltaX : e.deltaY
      if (Date.now() < lock.current) return
      acc += delta
      clearTimeout(accTimer)
      accTimer = setTimeout(() => (acc = 0), 180)
      if (Math.abs(acc) > 60) {
        lock.current = Date.now() + 1300
        if (acc > 0) next()
        else prev()
        acc = 0
      }
    }
    deck.addEventListener('wheel', onWheel, { passive: true })
    return () => {
      deck.removeEventListener('wheel', onWheel)
      clearTimeout(accTimer)
    }
  }, [next, prev])

  // Touch swipe.
  const touch = useRef(null)
  const onTouchStart = (e) => {
    const t = e.touches[0]
    touch.current = { x: t.clientX, y: t.clientY }
  }
  const onTouchEnd = (e) => {
    const start = touch.current
    touch.current = null
    if (!start) return
    const t = e.changedTouches[0]
    const dx = t.clientX - start.x
    const dy = t.clientY - start.y
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) next()
      else prev()
    }
  }

  // No slide ever scrolls: when a slide's content is taller than the screen, scale it down to fit.
  useLayoutEffect(() => {
    const live = bodies.current.filter(Boolean)
    const fits = live.map((body) => {
      const content = body.firstElementChild
      return () => {
        const cs = getComputedStyle(body)
        const room = body.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
        const natural = content.offsetHeight
        const scale = natural > room && room > 0 ? Math.max(room / natural, 0.45) : 1
        content.style.setProperty('--fit', scale.toFixed(4))
      }
    })
    const fitAll = () => fits.forEach((fit) => fit())
    const ro = new ResizeObserver(fitAll)
    live.forEach((body) => {
      ro.observe(body)
      ro.observe(body.firstElementChild)
    })
    window.addEventListener('resize', fitAll)
    document.fonts?.ready.then(fitAll)
    fitAll()
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', fitAll)
    }
  }, [])

  const theme = SLIDES[index].theme

  return (
    <div className="lp" data-theme={theme} data-user-theme={appTheme} ref={deckRef} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <Navbar slides={SLIDES} index={index} go={go} theme={appTheme} onToggleTheme={onToggleTheme} />

      <main className="lp-viewport" aria-roledescription="carousel" aria-label="Query Convertor">
        <div className="lp-track" style={{ '--i': index }}>
          {SLIDES.map(({ id, label, Comp, theme: t }, i) => (
            <section
              key={id}
              id={id}
              className={`lp-slide lp-slide--${t} ${i === index && revealed ? 'is-active' : ''}`}
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${SLIDES.length}: ${label}`}
              inert={i !== index}
            >
              <div className="lp-slide__body" ref={(el) => (bodies.current[i] = el)}>
                <Comp active={i === index && revealed} />
              </div>
            </section>
          ))}
        </div>

        {/* The transition: a result set sweeping across the screen */}
        <div className="lp-wipe" aria-hidden="true">
          {Array.from({ length: ROWS }, (_, r) => (
            <div key={r} ref={(el) => (bars.current[r] = el)} className={`lp-wipe__row ${r === PRINT_ROW ? 'is-print' : ''}`}>
              <span className="lp-wipe__num">{String(r + 1).padStart(2, '0')}</span>
              {r === PRINT_ROW && <span className="lp-wipe__sql">{wipeLabel}</span>}
            </div>
          ))}
        </div>
      </main>

      <DeckControls slides={SLIDES} index={index} go={go} next={next} prev={prev} />

      {boot && <Boot onReveal={reveal} onDone={endBoot} />}
    </div>
  )
}
