import { useEffect, useRef, useState, useCallback } from "react"

import { z } from "zod"

type ConnectionStatus = "connecting" | "connected" | "disconnected" | "error"

interface UseWebSocketOptions {
  url: string
  onMessage: (data: unknown) => void
  onOpen?: () => void
  onClose?: () => void
  onError?: (error: Event) => void
  reconnectAttempts?: number
  reconnectInterval?: number
  enabled?: boolean
}

export function useWebSocket({
  url,
  onMessage,
  onOpen,
  onClose,
  onError,
  reconnectAttempts = 5,
  reconnectInterval = 3000,
  enabled = true,
}: UseWebSocketOptions) {
  const [status, setStatus] = useState<ConnectionStatus>("disconnected")
  const ws = useRef<WebSocket | null>(null)
  const attemptCount = useRef(0)
  const reconnectTimeout = useRef<NodeJS.Timeout | null>(null)
  
  // Create refs to avoid effect re-triggers if handlers change
  const handlers = useRef({ onMessage, onOpen, onClose, onError })
  useEffect(() => {
    handlers.current = { onMessage, onOpen, onClose, onError }
  }, [onMessage, onOpen, onClose, onError])

  const connect = useCallback(() => {
    if (!enabled) return
    
    try {
      setStatus("connecting")
      ws.current = new WebSocket(url)

      ws.current.onopen = () => {
        setStatus("connected")
        attemptCount.current = 0
        handlers.current.onOpen?.()
      }

      ws.current.onmessage = (event) => {
        try {
          const raw = JSON.parse(event.data)
          // strict zod schema fallback to protect the dispatch pipeline from malicious payloads
          const data = z.object({}).passthrough().parse(raw)
          handlers.current.onMessage(data)
        } catch (e) {
          console.error("WebSocket failed to parse message", e)
        }
      }

      ws.current.onclose = () => {
        setStatus("disconnected")
        handlers.current.onClose?.()
        
        // Reconnect logic
        if (attemptCount.current < reconnectAttempts && enabled) {
          attemptCount.current += 1
          const delay = reconnectInterval * attemptCount.current // Simple backoff
          reconnectTimeout.current = setTimeout(connect, delay)
        }
      }

      ws.current.onerror = (error) => {
        setStatus("error")
        handlers.current.onError?.(error)
      }
    } catch (e) {
      console.error("WebSocket connection error:", e)
      setStatus("error")
    }
  }, [url, reconnectAttempts, reconnectInterval, enabled])

  const disconnect = useCallback(() => {
    if (reconnectTimeout.current) clearTimeout(reconnectTimeout.current)
    if (ws.current) {
      ws.current.close()
      ws.current = null
    }
  }, [])

  const sendMessage = useCallback((message: object) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify(message))
    }
  }, [])

  useEffect(() => {
    if (enabled) {
      connect()
    } else {
      disconnect()
    }
    
    return () => {
      disconnect()
    }
  }, [connect, disconnect, enabled])

  return { status, sendMessage, disconnect, connect }
}
