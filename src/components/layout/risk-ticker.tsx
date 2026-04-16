import { useMemo, useRef, useEffect, useState } from "react"
import { useVesselStore, selectVesselArray } from "@/stores/vessel-store"
import { useMapStore } from "@/stores/map-store"

/* ─── Risk Badge (xs size) ─── */
function RiskBadge({ score }: { score: number }) {
  let bg: string, text: string, border: string

  if (score >= 80) {
    bg = "bg-red-500/15"
    text = "text-red-400"
    border = "border-red-500/30"
  } else if (score >= 60) {
    bg = "bg-orange-500/15"
    text = "text-orange-400"
    border = "border-orange-500/30"
  } else if (score >= 40) {
    bg = "bg-amber-500/15"
    text = "text-amber-400"
    border = "border-amber-500/30"
  } else {
    bg = "bg-blue-500/15"
    text = "text-blue-400"
    border = "border-blue-500/30"
  }

  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0 font-mono text-[9px] font-semibold tracking-wider border ${bg} ${text} ${border}`}
    >
      {score}
    </span>
  )
}

/* ─── Ticker Item ─── */
function TickerItem({
  rank,
  vesselName,
  riskScore,
  mmsi,
}: {
  rank: number
  vesselName: string
  riskScore: number
  mmsi: string
}) {
  const selectVessel = useMapStore((s) => s.selectVessel)

  return (
    <button
      onClick={() => {
        selectVessel(mmsi)
        window.dispatchEvent(
          new CustomEvent("sentinel:fly-to-vessel", { detail: { mmsi } })
        )
      }}
      className="inline-flex items-center gap-0 whitespace-nowrap px-4 py-0 hover:bg-white/5 transition-colors cursor-pointer rounded"
    >
      <span className="font-mono text-[10px] text-white/30 mr-1">
        #{rank}
      </span>
      <span className="font-mono text-[11px] text-white/75 mr-2 max-w-[120px] truncate">
        {vesselName}
      </span>
      <RiskBadge score={riskScore} />
    </button>
  )
}

/* ═══════════════════════════════════════════
   RISK LEADERBOARD TICKER
   ═══════════════════════════════════════════ */
export function RiskTicker() {
  const vesselsMap = useVesselStore((state) => state.vessels)
  const containerRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const [animDuration, setAnimDuration] = useState(30)

  // Top 10 by threat score
  const topVessels = useMemo(() => {
    return Array.from(vesselsMap.values())
      .sort((a, b) => b.threatScore - a.threatScore)
      .slice(0, 10)
  }, [vesselsMap])

  // Calculate animation duration based on content width: 40px/sec
  useEffect(() => {
    if (!innerRef.current) return

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = entry.contentRect.width
        if (width > 0) {
          // We duplicate content, so half-width is what scrolls
          const halfWidth = width / 2
          const newDuration = halfWidth / 40
          setAnimDuration((prev) => 
            Math.abs(prev - newDuration) > 0.5 ? newDuration : prev
          )
        }
      }
    })

    observer.observe(innerRef.current)
    return () => observer.disconnect()
  }, [])

  if (topVessels.length === 0) {
    return (
      <div
        className="sentinel-risk-ticker flex h-9 items-center justify-center border-b"
        style={{
          background: "#060910",
          borderBottomColor: "rgba(255,255,255,0.06)",
          borderBottomWidth: "0.5px",
        }}
      >
        <span className="font-mono text-[10px] text-white/20 tracking-widest">
          AWAITING VESSEL DATA…
        </span>
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className="sentinel-risk-ticker relative flex h-9 items-center overflow-hidden border-b"
      style={{
        background: "#060910",
        borderBottomColor: "rgba(255,255,255,0.06)",
        borderBottomWidth: "0.5px",
      }}
    >
      {/* Label */}
      <div className="absolute left-0 top-0 bottom-0 z-10 flex items-center pl-3 pr-6"
        style={{
          background: "linear-gradient(90deg, #060910 70%, transparent 100%)",
        }}
      >
        <span className="font-mono text-[9px] text-white/25 tracking-[0.2em] uppercase">
          Risk Board
        </span>
      </div>

      {/* Scrolling content */}
      <div
        ref={innerRef}
        className="sentinel-ticker-scroll flex items-center"
        style={{
          animationDuration: `${animDuration}s`,
          paddingLeft: "90px",
        }}
      >
        {/* Original */}
        {topVessels.map((v, i) => (
          <TickerItem
            key={`a-${v.mmsi}`}
            rank={i + 1}
            vesselName={v.name || v.mmsi}
            riskScore={v.threatScore}
            mmsi={v.mmsi}
          />
        ))}
        {/* Duplicate for seamless loop */}
        {topVessels.map((v, i) => (
          <TickerItem
            key={`b-${v.mmsi}`}
            rank={i + 1}
            vesselName={v.name || v.mmsi}
            riskScore={v.threatScore}
            mmsi={v.mmsi}
          />
        ))}
      </div>

      {/* Right fade */}
      <div
        className="absolute right-0 top-0 bottom-0 w-12 pointer-events-none z-10"
        style={{
          background: "linear-gradient(270deg, #060910 0%, transparent 100%)",
        }}
      />
    </div>
  )
}
