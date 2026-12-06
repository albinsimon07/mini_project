import { useEffect, useRef, useState } from 'react'
import Button from '../ui/Button'
import Logo from '../ui/Logo'

const LINKS = [
  { href: '#features', label: 'Features' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#safety', label: 'Safety' },
  { href: '#databases', label: 'Databases' },
]

export default function Navbar() {
  const ref = useRef(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => ref.current?.classList.toggle('nav--scrolled', window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header ref={ref} className={`nav ${open ? 'nav--open' : ''}`}>
      <div className="container nav__inner">
        <a href="#/" className="nav__brand" aria-label="Query Convertor home">
          <Logo />
        </a>

        <nav className="nav__links" aria-label="Main">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)}>
              {l.label}
            </a>
          ))}
        </nav>

        <div className="nav__actions">
          <Button variant="primary" size="sm" href="#/app">
            Open workspace
          </Button>
          <button
            type="button"
            className="nav__toggle"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? 'Close' : 'Menu'}
          </button>
        </div>
      </div>

      <div className="nav__mobile" hidden={!open}>
        {LINKS.map((l) => (
          <a key={l.href} href={l.href} onClick={() => setOpen(false)}>
            {l.label}
          </a>
        ))}
        <Button variant="primary" href="#/app">
          Open workspace
        </Button>
      </div>
    </header>
  )
}
