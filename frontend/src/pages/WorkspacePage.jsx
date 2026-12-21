import { useCallback, useEffect, useRef, useState } from 'react'
import { getFallbackReason, retryBackend } from '../api/client'
import ChatPanel from '../components/workspace/ChatPanel'
import ConnectDialog from '../components/workspace/ConnectDialog'
import Sidebar from '../components/workspace/Sidebar'
import Button from '../components/ui/Button'
import Logo from '../components/ui/Logo'
import ThemeToggle from '../components/ui/ThemeToggle'
import { useApiMode } from '../hooks/useApiMode'
import { useChat } from '../hooks/useChat'
import { useConnections } from '../hooks/useConnections'
import '../styles/workspace.css'

export default function WorkspacePage({ theme, onToggleTheme }) {
  const db = useConnections()
  const chat = useChat(db.selectedId)
  const [draft, setDraft] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const mode = useApiMode()
  const [retrying, setRetrying] = useState(false)
  const [retryFailed, setRetryFailed] = useState(false)

  // Switching between the backend and mock data invalidates the chat's sessions: start fresh.
  const clearChat = chat.clear
  const firstMode = useRef(mode)
  useEffect(() => {
    if (mode === firstMode.current) return
    firstMode.current = mode
    clearChat()
  }, [mode, clearChat])

  const retry = async () => {
    setRetrying(true)
    setRetryFailed(false)
    const ok = await retryBackend()
    setRetrying(false)
    setRetryFailed(!ok)
  }

  const closeDialog = useCallback(() => setDialogOpen(false), [])
  const closeSidebar = useCallback(() => setSidebarOpen(false), [])

  return (
    <div className={`ws ${mode === 'fallback' ? 'ws--banner' : ''}`} data-theme={theme}>
      <header className="ws__header">
        <button type="button" className="ws__menu" onClick={() => setSidebarOpen(true)} aria-label="Open databases panel">
          <span aria-hidden="true" />
        </button>
        <a href="#/" className="ws__back" aria-label="Back to home page">
          <span aria-hidden="true">←</span>
          <span className="ws__back-text">Back</span>
        </a>
        <a href="#/" className="ws__brand" aria-label="Back to home">
          <Logo />
        </a>

        {db.selected && (
          <span className="ws__current">
            <span className="ws__sep" aria-hidden="true">/</span>
            <span className="ws__current-name">{db.selected.name}</span>
            <span className="ws__current-meta">{db.selected.dialect_label}</span>
          </span>
        )}

        <div className="ws__actions">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          {chat.messages.length > 0 && (
            <Button size="sm" onClick={chat.clear} disabled={chat.busy}>
              New session
            </Button>
          )}
        </div>
      </header>

      {mode === 'fallback' && (
        <div className="ws__banner" role="status">
          <span className="ws__banner-dot" aria-hidden="true" />
          <span>
            {getFallbackReason() === 'gemini' ? (
              <>
                <strong>Gemini request failed.</strong> Switched to sample demo data; results do not use your connected database.
              </>
            ) : (
              <>
                <strong>Backend offline.</strong> Showing demo data, so nothing here touches a real database.
                {retryFailed && <span className="ws__banner-note"> Still unreachable.</span>}
              </>
            )}
          </span>
          <Button size="sm" onClick={retry} disabled={retrying}>
            {retrying ? 'Checking' : getFallbackReason() === 'gemini' ? 'Return to live mode' : 'Retry backend'}
          </Button>
        </div>
      )}

      <div className="ws__body">
        <Sidebar
          db={db}
          open={sidebarOpen}
          onClose={closeSidebar}
          onNewConnection={() => {
            setSidebarOpen(false)
            setDialogOpen(true)
          }}
          onAskAbout={(table) => {
            setDraft(`Show me 10 rows from ${table}`)
            setSidebarOpen(false)
          }}
        />

        <main className="ws__main">
          {db.loadError ? (
            <div className="ws__fatal" role="alert">
              <span className="ws__fatal-code">{db.loadError.code || 'error'}</span>
              <h2>Could not load connections</h2>
              <p>{db.loadError.message}</p>
              <Button size="sm" onClick={() => window.location.reload()}>
                Retry
              </Button>
            </div>
          ) : (
            <ChatPanel connection={db.selected} tables={db.schema?.tables} chat={chat} draft={draft} setDraft={setDraft} />
          )}
        </main>
      </div>

      <footer className="ws__status" aria-label="Status">
        <span className={`ws__status-item ${db.selected ? 'is-live' : ''}`}>
          <span className="dot" aria-hidden="true" />
          {db.loading ? 'Loading' : db.selected ? 'Connected' : 'No connection'}
        </span>
        {db.selected && <span className="ws__status-item">{db.selected.dialect_label}</span>}
        {mode !== 'live' && <span className="ws__status-item">Demo data</span>}
        {db.schema?.tables && <span className="ws__status-item hide-sm">{db.schema.tables.length} tables</span>}
        <span className="ws__status-item ws__status-item--end">Read-only. Changes need your approval.</span>
        {chat.busy && (
          <span className="ws__status-item">
            <span className="spinner" aria-hidden="true" />
            Running
          </span>
        )}
      </footer>

      {dialogOpen && <ConnectDialog supported={db.supported} onConnect={db.addConnection} onClose={closeDialog} />}
    </div>
  )
}
