import { useCallback, useMemo, useSyncExternalStore } from "react"

type SearchParamsUpdater =
  | URLSearchParams
  | ((previous: URLSearchParams) => URLSearchParams)
  | Record<string, string | null | undefined>

function subscribe(onStoreChange: () => void) {
  window.addEventListener("popstate", onStoreChange)
  return () => window.removeEventListener("popstate", onStoreChange)
}

function getSnapshot() {
  return window.location.search
}

export function useSearchParams() {
  const search = useSyncExternalStore(subscribe, getSnapshot, () => "")

  const params = useMemo(() => new URLSearchParams(search), [search])

  const setSearchParams = useCallback((next: SearchParamsUpdater) => {
    const nextParams =
      next instanceof URLSearchParams
        ? new URLSearchParams(next)
        : typeof next === "function"
          ? next(new URLSearchParams(window.location.search))
          : Object.entries(next).reduce((accumulator, [key, value]) => {
              if (value) {
                accumulator.set(key, value)
              } else {
                accumulator.delete(key)
              }
              return accumulator
            }, new URLSearchParams(window.location.search))

    const url = new URL(window.location.href)
    url.search = nextParams.toString()
    window.history.replaceState({}, "", url)
    window.dispatchEvent(new PopStateEvent("popstate"))
  }, [])

  return [params, setSearchParams] as const
}
