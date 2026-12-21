import { useEffect, useState } from 'react'
import Logo from './ui/Logo'
import '../styles/loading.css'

export default function LoadingScreen({ theme = 'light' }) {
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      setProgress(Math.min(Math.floor(((Date.now() - startedAt) / 2200) * 100), 100))
    }, 40)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <main className="loading-screen" data-theme={theme} role="status" aria-label="Loading workspace">
      <div className="loading-screen__content">
        <Logo />
        <div className="loading-screen__progress">
          <div className="loading-screen__readout">
            <span>Loading...</span>
            <span>{progress}%</span>
          </div>
          <div
            className="loading-screen__bar"
            role="progressbar"
            aria-label="Loading workspace"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <span className="loading-screen__fill" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </div>
    </main>
  )
}
