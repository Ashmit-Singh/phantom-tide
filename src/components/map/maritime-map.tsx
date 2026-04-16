import { useCallback, useEffect, useRef, useState } from "react"
import Map, { type MapRef, type ViewStateChangeEvent } from "react-map-gl/mapbox"
import "mapbox-gl/dist/mapbox-gl.css"
import { cn } from "@/lib/utils"
import { useMaritimeMapRuntime } from "@/hooks/use-maritime-map-runtime"
import { MapControls } from "@/components/map/map-controls"
import { IntelligenceOverlays } from "@/components/map/intelligence-overlays"
import { MAP_LAYER_IDS, MAP_CONFIG } from "@/components/map/map-config"
import { useMapStore } from "@/stores/map-store"
import { useMapRuntimeStore } from "@/stores/map-runtime-store"

const rawMapboxToken = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined
const MAPBOX_TOKEN =
  (rawMapboxToken && !rawMapboxToken.startsWith("pk.your_")
    ? rawMapboxToken
    : undefined) ||
  "pk.eyJ1IjoiZHVtbXlfcGxhY2Vob2xkZXIiLCJhIjoiY2x0aGFwY2YzMGRmcTJpbzdiaDU5MTlzbSJ9.V3Z_bL6e5zxgYJ8G6M8_Nw"

const INTERACTIVE_LAYER_IDS = [
  MAP_LAYER_IDS.clusterCircles,
  MAP_LAYER_IDS.clusterCount,
  MAP_LAYER_IDS.vesselIcons,
  MAP_LAYER_IDS.vesselCircles,
]

/** Renders SENTINEL's primary Mapbox operations surface and hands the native map instance to the shared runtime. */
export function MaritimeMap() {
  const mapRef = useRef<MapRef>(null)
  const setMap = useMapRuntimeStore((state) => state.setMap)
  const viewState = useMapStore((state) => state.viewState)
  const setViewState = useMapStore((state) => state.setViewState)

  useMaritimeMapRuntime(mapRef)

  const handleMove = useCallback(
    (event: ViewStateChangeEvent) => {
      setViewState(event.viewState)
    },
    [setViewState],
  )

  const [mapLoaded, setMapLoaded] = useState(false)

  const handleLoad = useCallback(() => {
    setMapLoaded(true)
    setMap(mapRef.current?.getMap() ?? null)
  }, [setMap])

  useEffect(() => {
    return () => {
      setMap(null)
    }
  }, [setMap])

  return (
    <div className="sentinel-map-root relative h-full w-full bg-[#050912]">
      <div 
        className={cn(
          "absolute inset-0 z-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiPjxyZWN0IHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMwNTA5MTIiLz48L3N2Zz4=')] bg-cover opacity-100 transition-opacity duration-1000 pointer-events-none",
          mapLoaded && "opacity-0"
        )}
      />
      <Map
        ref={mapRef}
        longitude={viewState.longitude}
        latitude={viewState.latitude}
        zoom={viewState.zoom}
        bearing={viewState.bearing}
        pitch={viewState.pitch}
        minZoom={MAP_CONFIG.minZoom}
        maxZoom={MAP_CONFIG.maxZoom}
        antialias={MAP_CONFIG.antialias}
        attributionControl={MAP_CONFIG.attributionControl}
        interactiveLayerIds={INTERACTIVE_LAYER_IDS}
        mapStyle={MAP_CONFIG.style}
        mapboxAccessToken={MAPBOX_TOKEN}
        onLoad={handleLoad}
        onMove={handleMove}
        projection={{ name: MAP_CONFIG.projection }}
        style={{ width: "100%", height: "100%" }}
      >
        <IntelligenceOverlays />
      </Map>

      <div className="absolute right-4 top-4 z-10 hidden sm:block">
        <MapControls />
      </div>
    </div>
  )
}
