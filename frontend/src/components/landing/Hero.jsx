import Button from '../ui/Button'
import HeroDemo from './HeroDemo'

export default function Hero() {
  return (
    <section className="hero" id="top">
      <div className="container hero__inner">
        <div className="hero__copy">
          <h1 className="hero__title">
            Ask your database anything.
            <span className="hero__title-sub">In plain English.</span>
          </h1>
          <p className="hero__lead">
            Convert natural language questions into accurate, schema-aware SQL. Executed in read-only mode by default,
            with explicit confirmation required for any write operation.
          </p>
          <div className="hero__cta">
            <Button variant="primary" size="lg" href="#/app">
              Open workspace
            </Button>
            <Button size="lg" href="#how-it-works">
              See how it works
            </Button>
          </div>
          <ul className="hero__points">
            <li>Asks before guessing</li>
            <li>No DROP or bulk deletes</li>
            <li>6 SQL databases supported</li>
          </ul>
        </div>

        <div className="hero__visual">
          <HeroDemo />
        </div>
      </div>
    </section>
  )
}
