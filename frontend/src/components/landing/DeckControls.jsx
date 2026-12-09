export default function DeckControls({ slides, index, go, next, prev }) {
  const atStart = index === 0
  const atEnd = index === slides.length - 1

  return (
    <footer className="lp-controls">
      <p className="lp-controls__count" aria-live="polite">
        <strong>{String(index + 1).padStart(2, '0')}</strong>
        <span className="lp-controls__of">/ {String(slides.length).padStart(2, '0')}</span>
        <span className="lp-controls__name">{slides[index].label}</span>
      </p>

      <div className="lp-controls__dots" role="group" aria-label="Go to section">
        {slides.map((s, i) => (
          <button
            key={s.id}
            type="button"
            className={i === index ? 'is-on' : i < index ? 'is-past' : ''}
            aria-label={`${i + 1}: ${s.label}`}
            aria-current={i === index ? 'true' : undefined}
            onClick={() => go(i)}
          >
            <span />
          </button>
        ))}
      </div>

      <div className="lp-controls__nav">
        <span className="lp-controls__hint" aria-hidden="true">
          <kbd>←</kbd>
          <kbd>→</kbd>
        </span>
        <button type="button" className="lp-btn lp-btn--line lp-btn--sm" onClick={prev} disabled={atStart} aria-label="Previous section">
          <span className="lp-show-sm" aria-hidden="true">←</span>
          <span className="lp-hide-sm">Previous</span>
        </button>
        {atEnd ? (
          <button type="button" className="lp-btn lp-btn--line lp-btn--sm" onClick={() => go(0)} aria-label="Back to start">
            <span className="lp-show-sm" aria-hidden="true">↺</span>
            <span className="lp-hide-sm">Back to start</span>
          </button>
        ) : (
          <button type="button" className="lp-btn lp-btn--ink lp-btn--sm" onClick={next} aria-label={`Next: ${slides[index + 1].label}`}>
            <span className="lp-show-sm" aria-hidden="true">→</span>
            <span className="lp-hide-sm">Next: {slides[index + 1].label}</span>
          </button>
        )}
      </div>
    </footer>
  )
}
