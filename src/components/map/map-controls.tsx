import { Layers, Navigation, Plus, Minus } from "lucide-react"
import { useMapStore } from "@/stores/map-store"

/** Renders analyst-facing map controls for zooming, reset, and layer visibility toggles. */
export function MapControls() {
  const activeLayers = useMapStore((state) => state.activeLayers)
  const setViewState = useMapStore((state) => state.setViewState)
  const toggleLayer = useMapStore((state) => state.toggleLayer)
  const viewState = useMapStore((state) => state.viewState)

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-1 rounded-lg border border-border bg-card/90 p-1 shadow-lg backdrop-blur-md">
        <button
          aria-label="Zoom in"
          onClick={() => setViewState({ zoom: Math.min(viewState.zoom + 1, 16) })}
          className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          title="Zoom In"
        >
          <Plus size={18} />
        </button>
        <button
          aria-label="Zoom out"
          onClick={() => setViewState({ zoom: Math.max(viewState.zoom - 1, 1.5) })}
          className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          title="Zoom Out"
        >
          <Minus size={18} />
        </button>
        <button
          aria-label="Reset map bearing"
          onClick={() => setViewState({ bearing: 0, pitch: 0 })}
          className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          title="Reset Bearing"
          style={{ transform: `rotate(${viewState.bearing}deg)` }}
        >
          <Navigation size={18} />
        </button>
      </div>

      <div className="min-w-[164px] rounded-lg border border-border bg-card/90 p-3 shadow-lg backdrop-blur-md">
        <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <Layers size={14} />
          Layers
        </h3>

        <div className="space-y-2 text-sm">
          <label className="flex cursor-pointer items-center gap-2 hover:text-primary">
            <input
              aria-label="Toggle vessels layer"
              checked={activeLayers.has("vessels")}
              className="accent-primary"
              onChange={() => toggleLayer("vessels")}
              type="checkbox"
            />
            Vessels
          </label>
          <label className="flex cursor-pointer items-center gap-2 hover:text-primary">
            <input
              aria-label="Toggle heatmap layer"
              checked={activeLayers.has("heatmap")}
              className="accent-primary"
              onChange={() => toggleLayer("heatmap")}
              type="checkbox"
            />
            AIS Heatmap
          </label>
          <label className="flex cursor-pointer items-center gap-2 hover:text-primary">
            <input
              aria-label="Toggle risk zones layer"
              checked={activeLayers.has("risk-zones")}
              className="accent-primary"
              onChange={() => toggleLayer("risk-zones")}
              type="checkbox"
            />
            Risk Zones
          </label>
        </div>
      </div>
    </div>
  )
}
