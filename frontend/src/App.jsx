import { useEffect, useState } from 'react'
import { useHashRoute } from './hooks/useHashRoute'
import useTheme from './hooks/useTheme'
import LandingPage from './pages/LandingPage'
import WorkspacePage from './pages/WorkspacePage'
import LoadingScreen from './components/LoadingScreen'

function WorkspaceEntry({ theme, onToggleTheme }) {
  const [workspaceReady, setWorkspaceReady] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setWorkspaceReady(true), 2200)
    return () => window.clearTimeout(timer)
  }, [])

  return workspaceReady ? <WorkspacePage theme={theme} onToggleTheme={onToggleTheme} /> : <LoadingScreen theme={theme} />
}

export default function App() {
  const route = useHashRoute()
  const { theme, toggleTheme } = useTheme()

  useEffect(() => {
    document.title = route === 'app' ? 'Workspace · Query Convertor' : 'Query Convertor · Ask your database in plain English'
    if (route === 'app') window.scrollTo(0, 0)
  }, [route])

  return route === 'app' ? (
    <WorkspaceEntry theme={theme} onToggleTheme={toggleTheme} />
  ) : (
    <LandingPage theme={theme} onToggleTheme={toggleTheme} />
  )
}
