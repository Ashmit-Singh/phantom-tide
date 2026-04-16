import { useMemo } from "react"
import { Layer, Source, type LayerProps } from "react-map-gl/mapbox"
import { useIntelligenceStore } from "@/stores/intelligence-store"
import { useReplayStore, selectReplayAlertById } from "@/stores/replay-store"
import { useVesselStore } from "@/stores/vessel-store"

function makeCircle(center: [number, number], radiusKm: number, steps = 48) {
  const points: [number, number][] = []
  const latRad = (center[1] * Math.PI) / 180
  const lngDegPerKm = 1 / (111.32 * Math.cos(latRad))
  const latDegPerKm = 1 / 110.57
  for (let i = 0; i <= steps; i += 1) {
    const theta = (i / steps) * Math.PI * 2
    points.push([center[0] + Math.cos(theta) * radiusKm * lngDegPerKm, center[1] + Math.sin(theta) * radiusKm * latDegPerKm])
  }
  return points
}

export function IntelligenceOverlays() {
  const predictions = useIntelligenceStore((state) => Object.values(state.predictionsByMmsi))
  const correlations = useIntelligenceStore((state) => state.correlations)
  const vessels = useVesselStore((state) => state.vessels)
  const isReplayMode = useReplayStore((state) => state.isReplayMode)
  const currentFrame = useReplayStore((state) => state.currentFrame)
  const selectedAlertId = useReplayStore((state) => state.selectedAlertId)
  const selectedArtifactId = useReplayStore((state) => state.selectedArtifactId)

  const activeReplayAlert = useMemo(
    () => selectReplayAlertById(currentFrame?.active_alerts || [], selectedAlertId),
    [currentFrame?.active_alerts, selectedAlertId],
  )

  const selectedReplayArtifact =
    (selectedArtifactId && activeReplayAlert?.triage_payload.evidence_tree[selectedArtifactId]) || null

  const predictionGeojson = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: predictions.map((prediction) => ({
        type: "Feature" as const,
        geometry: { type: "Polygon" as const, coordinates: [makeCircle(prediction.center, prediction.radiusKm)] },
        properties: { mmsi: prediction.mmsi, radius: prediction.radiusKm },
      })),
    }),
    [predictions],
  )

  const correlationGeojson = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: correlations
        .map((link) => {
          const a = vessels.get(link.aMmsi)
          const b = vessels.get(link.bMmsi)
          if (!a || !b) return null
          return {
            type: "Feature" as const,
            geometry: { type: "LineString" as const, coordinates: [a.position, b.position] },
            properties: { type: link.type, strength: link.strength },
          }
        })
        .filter((value): value is NonNullable<typeof value> => value !== null),
    }),
    [correlations, vessels],
  )

  const replayGapGeojson = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: (isReplayMode ? currentFrame?.data_gaps || [] : []).map((gap) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: gap.coordinates },
        properties: { label: gap.label, source_state: gap.source_state },
      })),
    }),
    [currentFrame?.data_gaps, isReplayMode],
  )

  const replayArtifactGeojson = useMemo(() => {
    if (!isReplayMode || !selectedReplayArtifact) {
      return { type: "FeatureCollection" as const, features: [] as Array<{ type: "Feature"; geometry: { type: "Point" | "LineString"; coordinates: [number, number] | [number, number][] }; properties: Record<string, unknown> }> }
    }

    if (selectedReplayArtifact.track && selectedReplayArtifact.track.length > 1) {
      return {
        type: "FeatureCollection" as const,
        features: [
          {
            type: "Feature" as const,
            geometry: { type: "LineString" as const, coordinates: selectedReplayArtifact.track },
            properties: { artifact_id: selectedReplayArtifact.artifact_id },
          },
        ],
      }
    }

    if (selectedReplayArtifact.coordinates) {
      return {
        type: "FeatureCollection" as const,
        features: [
          {
            type: "Feature" as const,
            geometry: { type: "Point" as const, coordinates: selectedReplayArtifact.coordinates },
            properties: { artifact_id: selectedReplayArtifact.artifact_id },
          },
        ],
      }
    }

    return { type: "FeatureCollection" as const, features: [] as Array<{ type: "Feature"; geometry: { type: "Point" | "LineString"; coordinates: [number, number] | [number, number][] }; properties: Record<string, unknown> }> }
  }, [isReplayMode, selectedReplayArtifact])

  const predictionFillLayer: LayerProps = {
    id: "prediction-radius-fill",
    type: "fill",
    source: "prediction-radius",
    paint: { "fill-color": "#f59e0b", "fill-opacity": 0.08 },
  }
  const predictionLineLayer: LayerProps = {
    id: "prediction-radius-line",
    type: "line",
    source: "prediction-radius",
    paint: { "line-color": "#f59e0b", "line-width": 1.5, "line-opacity": 0.65 },
  }
  const correlationLineLayer: LayerProps = {
    id: "correlation-lines",
    type: "line",
    source: "correlation-lines-source",
    paint: {
      "line-color": ["match", ["get", "type"], "rendezvous", "#ef4444", "convoy", "#38bdf8", "#a78bfa"],
      "line-width": ["interpolate", ["linear"], ["get", "strength"], 0, 1, 1, 3],
      "line-opacity": 0.85,
    },
  }
  const replayGapLayer: LayerProps = {
    id: "replay-gap-points",
    type: "circle",
    source: "replay-gap-points-source",
    paint: {
      "circle-radius": 10,
      "circle-color": "#0a0d14",
      "circle-stroke-color": "#ef9f27",
      "circle-stroke-width": 2,
      "circle-opacity": 0.9,
      "circle-stroke-opacity": 0.95,
    },
  }
  const replayArtifactLineLayer: LayerProps = {
    id: "replay-artifact-line",
    type: "line",
    source: "replay-artifact-source",
    paint: {
      "line-color": "#38bdf8",
      "line-width": 4,
      "line-opacity": 0.9,
      "line-dasharray": [1.2, 0.8],
    },
    filter: ["==", ["geometry-type"], "LineString"],
  }
  const replayArtifactPointLayer: LayerProps = {
    id: "replay-artifact-point",
    type: "circle",
    source: "replay-artifact-source",
    paint: {
      "circle-radius": 9,
      "circle-color": "#38bdf8",
      "circle-stroke-color": "#e0f2fe",
      "circle-stroke-width": 2,
      "circle-opacity": 0.95,
    },
    filter: ["==", ["geometry-type"], "Point"],
  }

  return (
    <>
      <Source id="prediction-radius" type="geojson" data={predictionGeojson}>
        <Layer {...predictionFillLayer} />
        <Layer {...predictionLineLayer} />
      </Source>
      <Source id="correlation-lines-source" type="geojson" data={correlationGeojson}>
        <Layer {...correlationLineLayer} />
      </Source>
      <Source id="replay-gap-points-source" type="geojson" data={replayGapGeojson}>
        <Layer {...replayGapLayer} />
      </Source>
      <Source id="replay-artifact-source" type="geojson" data={replayArtifactGeojson as never}>
        <Layer {...replayArtifactLineLayer} />
        <Layer {...replayArtifactPointLayer} />
      </Source>
    </>
  )
}
