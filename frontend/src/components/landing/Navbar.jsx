import ThemeToggle from '../ui/ThemeToggle'

export default function Navbar({ slides, index, go, theme, onToggleTheme }) {
  return (
    <header className="lp-nav">
      <a
        href="#/"
        className="lp-brand"
        aria-label="Query Convertor, back to start"
        onClick={(e) => {
          e.preventDefault()
          go(0)
        }}
      >
        <span className="lp-brand__mark" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        Query Convertor
      </a>

      <nav className="lp-nav__tabs" aria-label="Sections">
        {slides.map((s, i) => (
          <button key={s.id} type="button" aria-current={i === index ? 'true' : undefined} onClick={() => go(i)}>
            {s.label}
          </button>
        ))}
      </nav>

      <div className="lp-nav__actions">
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        <a className="lp-btn lp-btn--ink lp-btn--sm lp-nav__cta" href="#/app">
          Get started
        </a>
      </div>
    </header>
  )
}
