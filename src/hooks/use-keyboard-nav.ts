import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from "react"
import { useCallback, useEffect, useState } from "react"

interface KeyboardSelectable {
  id: string
}

interface UseKeyboardNavResult {
  focusedIndex: number
  setFocusedIndex: (index: number) => void
  focusIndex: (index: number) => void
  getItemProps: (index: number) => {
    tabIndex: number
    onFocus: () => void
    onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void
    "data-alert-index": number
  }
}

function focusElement(listRef: RefObject<HTMLElement | null>, index: number) {
  const element = listRef.current?.querySelector<HTMLElement>(`[data-alert-index="${index}"]`)
  element?.focus()
}

export function useKeyboardNav<T extends KeyboardSelectable>(
  listRef: RefObject<HTMLElement | null>,
  cards: T[],
  onSelect: (card: T) => void,
  onEscape?: () => void,
): UseKeyboardNavResult {
  const [focusedIndex, setFocusedIndex] = useState(0)

  useEffect(() => {
    if (cards.length === 0) {
      setFocusedIndex(0)
      return
    }

    if (focusedIndex > cards.length - 1) {
      setFocusedIndex(cards.length - 1)
    }
  }, [cards.length, focusedIndex])

  const focusIndex = useCallback(
    (index: number) => {
      if (cards.length === 0) {
        return
      }

      const nextIndex = Math.max(0, Math.min(cards.length - 1, index))
      setFocusedIndex(nextIndex)
      window.requestAnimationFrame(() => focusElement(listRef, nextIndex))
    },
    [cards.length, listRef],
  )

  const handleKeyDown = useCallback(
    (index: number, event: ReactKeyboardEvent<HTMLElement>) => {
      if (cards.length === 0) {
        return
      }

      switch (event.key) {
        case "ArrowDown":
          event.preventDefault()
          focusIndex(index + 1)
          break
        case "ArrowUp":
          event.preventDefault()
          focusIndex(index - 1)
          break
        case "Enter":
        case " ":
          event.preventDefault()
          onSelect(cards[index])
          break
        case "Escape":
          event.preventDefault()
          onEscape?.()
          break
        default:
          break
      }
    },
    [cards, focusIndex, onEscape, onSelect],
  )

  const handleFocus = useCallback((event: React.FocusEvent<HTMLElement>) => {
    const indexStr = event.currentTarget.getAttribute("data-alert-index")
    if (indexStr !== null) {
      setFocusedIndex(parseInt(indexStr, 10))
    }
  }, [])

  const handleKeyDownWrapper = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>) => {
      const indexStr = event.currentTarget.getAttribute("data-alert-index")
      if (indexStr !== null) {
        handleKeyDown(parseInt(indexStr, 10), event)
      }
    },
    [handleKeyDown]
  )

  const getItemProps = useCallback(
    (index: number) => ({
      tabIndex: 0,
      onFocus: handleFocus,
      onKeyDown: handleKeyDownWrapper,
      "data-alert-index": index,
    }),
    [handleFocus, handleKeyDownWrapper],
  )

  return {
    focusedIndex,
    setFocusedIndex,
    focusIndex,
    getItemProps,
  }
}
