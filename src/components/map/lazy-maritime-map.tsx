import { lazy, Suspense, useEffect, useRef, useState } from "react"

const MaritimeMap = lazy(() =>
  import("@/components/map/maritime-map").then((module) => ({ default: module.MaritimeMap })),
)

export function LazyMaritimeMap() {
  const [isVisible, setIsVisible] = useState(false)
  const viewportRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const node = viewportRef.current
    if (!node) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setIsVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: "120px" },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={viewportRef} className="h-full w-full">
      {isVisible ? (
        <Suspense fallback={<div className="h-full w-full animate-pulse bg-[#050912]" />}>
          <MaritimeMap />
        </Suspense>
      ) : (
        <div className="h-full w-full bg-[#050912]" />
      )}
    </div>
  )
}
