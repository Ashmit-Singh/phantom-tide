import { useMemo } from "react"
import { Source, Layer, LayerProps } from "react-map-gl/mapbox"
import { Vessel } from "@/types/vessel"
import { DarkDetector } from "@/services/dark-detector"

export function DarkZoneLayer({ vessels }: { vessels: Vessel[] }) {
  const geoJsonData = useMemo(() => {
    const features: any[] = []
    const now = Date.now()

    vessels.forEach(v => {
      if (v.aisStatus === "dark") {
        const timeMs = now - v.lastSeen
        const estimate = DarkDetector.estimatePath(v, timeMs)
        
        if (estimate) {
            // Add the polygon cone
            features.push({
                type: "Feature",
                geometry: {
                    type: "Polygon",
                    coordinates: [estimate.polygon] // GeoJSON polygons expect array of rings
                },
                properties: {
                    mmsi: v.mmsi,
                    type: "cone"
                }
            })
            
            // Add the estimated center line
            features.push({
                type: "Feature",
                geometry: {
                    type: "LineString",
                    coordinates: [v.position, estimate.center]
                },
                properties: {
                    mmsi: v.mmsi,
                    type: "center-line"
                }
            })
        }
      }
    })

    return {
      type: "FeatureCollection" as const,
      features,
    }
  }, [vessels])

  const fillStyle: LayerProps = {
    id: "dark-zones-fill",
    type: "fill",
    source: "dark-zones",
    filter: ["==", "type", "cone"],
    paint: {
        "fill-color": "#ef4444",
        "fill-opacity": 0.15,
        "fill-outline-color": "transparent"
    }
  }

  const lineStyle: LayerProps = {
    id: "dark-zones-line",
    type: "line",
    source: "dark-zones",
    filter: ["==", "type", "cone"],
    paint: {
        "line-color": "#ef4444",
        "line-width": 1,
        "line-dasharray": [2, 4],
        "line-opacity": 0.6
    }
  }

  const centerLineStyle: LayerProps = {
    id: "dark-zones-center-line",
    type: "line",
    source: "dark-zones",
    filter: ["==", "type", "center-line"],
    paint: {
        "line-color": "#ef4444",
        "line-width": 1.5,
        "line-opacity": 0.8
    }
  }

  // Don't render source at all if no dark vessels, to save resources
  if (geoJsonData.features.length === 0) return null

  return (
    <Source id="dark-zones" type="geojson" data={geoJsonData}>
      <Layer {...fillStyle} />
      <Layer {...lineStyle} />
      <Layer {...centerLineStyle} />
    </Source>
  )
}
