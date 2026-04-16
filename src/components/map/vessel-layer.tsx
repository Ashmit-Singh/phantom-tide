import { useMemo } from "react"
import { Source, Layer, LayerProps } from "react-map-gl/mapbox"
import type { Expression } from "mapbox-gl"
import { Vessel } from "@/types/vessel"

export function VesselLayer({ vessels, selectedMmsi }: { vessels: Vessel[], selectedMmsi: string | null }) {
  const geoJsonData = useMemo(() => {
    return {
      type: "FeatureCollection" as const,
      features: vessels.map((v) => ({
        type: "Feature" as const,
        geometry: {
          type: "Point" as const,
          coordinates: v.position,
        },
        properties: {
          mmsi: v.mmsi,
          type: v.vesselType,
          status: v.aisStatus,
          threatLevel: v.threatLevel,
          course: v.course,
          heading: v.heading,
          speed: v.speed,
          isSelected: v.mmsi === selectedMmsi, // boolean flag for styling
        },
      })),
    }
  }, [vessels, selectedMmsi])

  // Styling based on status
  const getColorExpression: Expression = [
    "match",
    ["get", "status"],
    "active", "#10b981", // green
    "dark", "#ef4444",   // red
    "spoofed", "#f59e0b", // yellow
    "#3b82f6"            // fallback blue
  ]

  const circleLayerStyle: LayerProps = {
    id: "vessels-layer-circles",
    type: "circle",
    source: "vessels",
    paint: {
      "circle-radius": [
        "interpolate", ["linear"], ["zoom"],
        2, 2, // At zoom 2, radius is 2px
        8, 4,
        14, [
          "case",
          ["get", "isSelected"], 8, // Selected marker is larger
          6
        ]
      ],
      "circle-color": getColorExpression,
      "circle-stroke-width": [
        "case",
        ["get", "isSelected"], 2,
        1
      ],
      "circle-stroke-color": "#ffffff",
      "circle-opacity": 0.9,
    },
  }
  
  // Heading indicator (triangle pointing towards heading)
  // Note: we'd ideally use a custom icon here, but using text/Symbol layer with a caret is a fallback
  const headingLayerStyle: LayerProps = {
    id: "vessels-layer-heading",
    type: "symbol",
    source: "vessels",
    layout: {
      "text-field": "▲",
      "text-size": [
        "interpolate", ["linear"], ["zoom"],
        5, 6,
        14, 16
      ],
      "text-rotate": ["get", "heading"],
      "text-offset": [0, -1], // Offset slightly so base of triangle is at dot
      "text-allow-overlap": true,
      "text-ignore-placement": true,
    },
    paint: {
      "text-color": getColorExpression,
    }
  }

  // Label layer (only visible zoomed in)
  const labelLayerStyle: LayerProps = {
    id: "vessels-layer-labels",
    type: "symbol",
    source: "vessels",
    layout: {
      "text-field": [
        "case",
        ["get", "isSelected"], ["concat", "MMSI: ", ["get", "mmsi"]], // Show label always if selected
        ["concat", "MMSI: ", ["get", "mmsi"]]
      ],
      "text-font": ["Open Sans Regular"],
      "text-size": 11,
      "text-offset": [0, 1.5],
      "text-anchor": "top",
    },
    paint: {
      "text-color": "#e2e8f0",
      "text-halo-color": "#0a1628",
      "text-halo-width": 1,
      "text-opacity": [
        "interpolate", ["linear"], ["zoom"],
        7, 0, // hidden when zoomed far out
        8, 1  // visible zoomed in
      ]
    }
  }

  return (
    <Source id="vessels" type="geojson" data={geoJsonData}>
      <Layer {...circleLayerStyle} />
      <Layer {...headingLayerStyle} />
      <Layer {...labelLayerStyle} />
    </Source>
  )
}
