import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'

/** Database connections, the selected one, and its schema. */
export function useConnections() {
  const [connections, setConnections] = useState([])
  const [supported, setSupported] = useState([])
  const [chosenId, setChosenId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [schemas, setSchemas] = useState({}) // id -> {tables} | {error}

  // Fall back to the first connection when nothing (or a removed one) is chosen.
  const selectedId = connections.some((c) => c.id === chosenId) ? chosenId : (connections[0]?.id ?? null)

  useEffect(() => {
    let alive = true
    Promise.all([api.listConnections(), api.getSupportedDatabases()])
      .then(([conns, dbs]) => {
        if (!alive) return
        setConnections(conns)
        setSupported(dbs)
      })
      .catch((err) => alive && setLoadError(err))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  // Load the schema the first time a connection is selected.
  useEffect(() => {
    if (!selectedId || schemas[selectedId]) return undefined
    let alive = true
    api
      .getSchema(selectedId)
      .then((s) => alive && setSchemas((prev) => ({ ...prev, [selectedId]: { tables: s.tables } })))
      .catch((err) => alive && setSchemas((prev) => ({ ...prev, [selectedId]: { error: err } })))
    return () => {
      alive = false
    }
  }, [selectedId, schemas])

  const addConnection = useCallback(async (body) => {
    const conn = await api.createConnection(body)
    setConnections((prev) => [...prev, conn])
    setChosenId(conn.id)
    return conn
  }, [])

  const removeConnection = useCallback(async (id) => {
    await api.deleteConnection(id)
    setConnections((prev) => prev.filter((c) => c.id !== id))
    setSchemas((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
  }, [])

  return {
    connections,
    supported,
    selected: connections.find((c) => c.id === selectedId) ?? null,
    selectedId,
    select: setChosenId,
    schema: selectedId ? (schemas[selectedId] ?? null) : null,
    loading,
    loadError,
    addConnection,
    removeConnection,
  }
}
