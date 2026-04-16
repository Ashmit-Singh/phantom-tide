import type { Feature, FeatureCollection, LineString, Point } from "geojson"
import { ThreatScorer } from "@/services/threat-scorer"
import type {
  AISStatus,
  GeoPosition,
  Vessel,
  VesselMapStatus,
  VesselPosition,
  VesselRouteWaypoint,
  VesselType,
} from "@/types/vessel"

export interface VesselFeatureProperties {
  mmsi: string
  name: string
  status: VesselMapStatus
  aisStatus: AISStatus
  vessel_type: VesselType
  speed: number
  heading: number
  course: number
  last_seen: number
  anomaly_score: number
  threat_score: number
  icon_group: string
  heading_bucket: number
}

const FALLBACK_VESSEL_TYPE: VesselType = "cargo"

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function normaliseVesselType(value: string | undefined): VesselType {
  switch ((value || "").toLowerCase()) {
    case "tanker":
      return "tanker"
    case "cargo":
      return "cargo"
    case "fishing":
      return "fishing"
    case "naval":
    case "military":
      return "naval"
    case "passenger":
      return "passenger"
    case "other":
      return "other"
    default:
      return FALLBACK_VESSEL_TYPE
  }
}

export function normaliseHeading(value: number | undefined, fallback = 0) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return fallback
  }

  return ((Math.round(value) % 360) + 360) % 360
}

export function toMapStatus(vessel: Pick<Vessel, "aisStatus" | "threatScore" | "anomalyScore">): VesselMapStatus {
  if (vessel.aisStatus === "dark") {
    return "dark"
  }

  if (vessel.aisStatus === "spoofed" || vessel.aisStatus === "unknown" || vessel.threatScore >= 45 || vessel.anomalyScore >= 45) {
    return "degraded"
  }

  return "normal"
}

export function toIconGroup(vessel: Pick<Vessel, "aisStatus" | "threatScore" | "anomalyScore" | "vesselType">) {
  const mapStatus = toMapStatus(vessel)
  const iconStatus = mapStatus === "normal" ? "normal" : mapStatus
  const iconType =
    vessel.vesselType === "naval" || vessel.vesselType === "military"
      ? "naval"
      : vessel.vesselType === "fishing"
        ? "fishing"
        : vessel.vesselType === "tanker"
          ? "tanker"
          : "cargo"

  return `${iconType}-${iconStatus}`
}

export function buildGeoJSON(vessels: Vessel[]): FeatureCollection<Point, VesselFeatureProperties> {
  return {
    type: "FeatureCollection",
    features: [...vessels]
      .sort((left, right) => left.mmsi.localeCompare(right.mmsi))
      .map<Feature<Point, VesselFeatureProperties>>((vessel) => ({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: vessel.position,
        },
        properties: {
          mmsi: vessel.mmsi,
          name: vessel.name,
          status: toMapStatus(vessel),
          aisStatus: vessel.aisStatus,
          vessel_type: vessel.vesselType,
          speed: vessel.speed,
          heading: normaliseHeading(vessel.heading, vessel.course),
          course: vessel.course,
          last_seen: vessel.lastSeen,
          anomaly_score: clamp(vessel.anomalyScore, 0, 100),
          threat_score: clamp(vessel.threatScore, 0, 100),
          icon_group: toIconGroup(vessel),
          heading_bucket: normaliseHeading(vessel.heading, vessel.course),
        },
      })),
  }
}

function coerceTimestamp(value: number | undefined, fallback: number) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return fallback
  }

  // Accept either seconds or milliseconds.
  return value < 10_000_000_000 ? value * 1000 : value
}

function coercePosition(position: VesselPosition): GeoPosition | null {
  if (Array.isArray(position.position) && position.position.length === 2) {
    return [Number(position.position[0]), Number(position.position[1])]
  }

  const longitude = position.longitude ?? position.lng
  const latitude = position.latitude ?? position.lat

  if (typeof longitude !== "number" || typeof latitude !== "number") {
    return null
  }

  return [longitude, latitude]
}

function coerceStatus(status: string | undefined): AISStatus {
  switch ((status || "").toLowerCase()) {
    case "dark":
      return "dark"
    case "degraded":
    case "spoofed":
      return "spoofed"
    case "unknown":
      return "unknown"
    default:
      return "active"
  }
}

export function normaliseIncomingVessel(position: VesselPosition, fallbackTimestamp: number): Vessel | null {
  const coordinates = coercePosition(position)

  if (!coordinates) {
    return null
  }

  const lastSeen = coerceTimestamp(position.last_seen ?? position.lastSeen ?? position.timestamp, fallbackTimestamp)
  const anomalyScore = clamp(
    position.anomaly_score ?? position.anomalyScore ?? position.threat_score ?? position.threatScore ?? 0,
    0,
    100,
  )
  const threatScore = clamp(position.threat_score ?? position.threatScore ?? ThreatScorer.calculateScore({
    mmsi: String(position.mmsi),
    name: position.name || `Vessel ${position.mmsi}`,
    imo: position.imo || "",
    callSign: position.call_sign || position.callSign || "",
    vesselType: normaliseVesselType(String(position.vessel_type ?? position.vesselType ?? "")),
    flag: position.flag || "UN",
    position: coordinates,
    course: position.course ?? position.cog ?? 0,
    heading: normaliseHeading(position.heading, position.course ?? position.cog ?? 0),
    speed: position.speed ?? position.sog ?? 0,
    destination: position.destination || "",
    eta: position.eta || "",
    lastSeen,
    aisStatus: coerceStatus(position.status),
    anomalyScore,
    threatLevel: "LOW",
    threatScore: 0,
    history: [coordinates],
    darkEvents: [],
  }), 0, 100)

  return {
    mmsi: String(position.mmsi),
    name: position.name || `Vessel ${position.mmsi}`,
    imo: position.imo || "",
    callSign: position.call_sign || position.callSign || "",
    vesselType: normaliseVesselType(String(position.vessel_type ?? position.vesselType ?? "")),
    flag: position.flag || "UN",
    position: coordinates,
    course: position.course ?? position.cog ?? 0,
    heading: normaliseHeading(position.heading, position.course ?? position.cog ?? 0),
    speed: position.speed ?? position.sog ?? 0,
    destination: position.destination || "",
    eta: position.eta || "",
    lastSeen,
    aisStatus: coerceStatus(position.status),
    anomalyScore,
    threatLevel: ThreatScorer.getThreatLevel(threatScore),
    threatScore,
    history: [coordinates],
    darkEvents: [],
  }
}

export function buildSelectedPointSource(vessel: Vessel | null): FeatureCollection<Point, { mmsi: string }> {
  return {
    type: "FeatureCollection",
    features: vessel
      ? [
          {
            type: "Feature",
            geometry: {
              type: "Point",
              coordinates: vessel.position,
            },
            properties: {
              mmsi: vessel.mmsi,
            },
          },
        ]
      : [],
  }
}

export function buildRouteGeoJSON(waypoints: VesselRouteWaypoint[]): FeatureCollection<LineString, { waypointCount: number }> {
  return {
    type: "FeatureCollection",
    features:
      waypoints.length >= 2
        ? [
            {
              type: "Feature",
              geometry: {
                type: "LineString",
                coordinates: waypoints.map((waypoint) => waypoint.coordinates),
              },
              properties: {
                waypointCount: waypoints.length,
              },
            },
          ]
        : [],
  }
}

export function estimateDarkRadiusKm(vessel: Vessel, now = Date.now()) {
  if (vessel.aisStatus !== "dark") {
    return 0
  }

  const hoursDark = Math.max(0, now - vessel.lastSeen) / 3_600_000
  return clamp(vessel.speed * 1.852 * hoursDark, 2, 160)
}

export function normaliseRoutePayload(payload: unknown, fallbackTimestamp = Date.now()): VesselRouteWaypoint[] {
  if (!payload) {
    return []
  }

  if (Array.isArray(payload)) {
    return payload
      .map((item) => normaliseRouteWaypoint(item, fallbackTimestamp))
      .filter((item): item is VesselRouteWaypoint => item !== null)
  }

  if (typeof payload === "object" && payload !== null) {
    const record = payload as Record<string, unknown>

    if (Array.isArray(record.waypoints)) {
      return record.waypoints
        .map((item) => normaliseRouteWaypoint(item, fallbackTimestamp))
        .filter((item): item is VesselRouteWaypoint => item !== null)
    }

    if (record.type === "FeatureCollection" && Array.isArray(record.features)) {
      const coordinates = (record.features as Array<Record<string, unknown>>)
        .flatMap((feature) => {
          const geometry = feature.geometry as Record<string, unknown> | undefined
          if (geometry?.type === "LineString" && Array.isArray(geometry.coordinates)) {
            return geometry.coordinates
          }
          return []
        })

      return coordinates
        .map((value) => {
          if (!Array.isArray(value) || value.length < 2) {
            return null
          }

          return {
            coordinates: [Number(value[0]), Number(value[1])] as GeoPosition,
            timestamp: fallbackTimestamp,
          }
        })
        .filter((item): item is VesselRouteWaypoint => item !== null)
    }
  }

  return []
}

function normaliseRouteWaypoint(value: unknown, fallbackTimestamp: number): VesselRouteWaypoint | null {
  if (Array.isArray(value) && value.length >= 2) {
    return {
      coordinates: [Number(value[0]), Number(value[1])],
      timestamp: fallbackTimestamp,
    }
  }

  if (typeof value !== "object" || value === null) {
    return null
  }

  const waypoint = value as Record<string, unknown>
  const longitude = waypoint.longitude ?? waypoint.lng ?? waypoint.lon
  const latitude = waypoint.latitude ?? waypoint.lat

  if (typeof longitude !== "number" || typeof latitude !== "number") {
    return null
  }

  return {
    coordinates: [longitude, latitude],
    timestamp: coerceTimestamp(
      typeof waypoint.timestamp === "number" ? waypoint.timestamp : undefined,
      fallbackTimestamp,
    ),
  }
}
