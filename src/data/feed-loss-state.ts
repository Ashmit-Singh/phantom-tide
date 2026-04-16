export interface FeedLossController {
  onConnected: () => void
  onConnectionLost: () => void
  dispose: () => void
}

export function createFeedLossController(timeoutMs: number, onDegraded: () => void): FeedLossController {
  let timeoutId: ReturnType<typeof setTimeout> | null = null

  const clearTimer = () => {
    if (timeoutId !== null) {
      clearTimeout(timeoutId)
      timeoutId = null
    }
  }

  return {
    onConnected() {
      clearTimer()
    },
    onConnectionLost() {
      clearTimer()
      timeoutId = setTimeout(() => {
        timeoutId = null
        onDegraded()
      }, timeoutMs)
    },
    dispose() {
      clearTimer()
    },
  }
}
