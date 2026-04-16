import { GeoPosition, Vessel, VesselType } from "@/types/vessel"
import { ThreatScorer } from "./threat-scorer"

// Initial simulation state generator
const generateMmsi = () => Math.floor(100000000 + Math.random() * 900000000).toString()

const VESSEL_TYPES: VesselType[] = ["cargo", "tanker", "passenger", "fishing", "military", "other"]
const FLAGS = ["PA", "LR", "MH", "SG", "MT", "BS", "CN", "HK", "GR", "JP", "IR"]

// Focus area: Strait of Hormuz
const HORMUZ_CENTER: GeoPosition = [56.25, 26.3] // [lon, lat]

function randomOffset(base: number, variance: number) {
  return base + (Math.random() - 0.5) * variance
}

function generateInitialVessels(count: number): Vessel[] {
  const vessels: Vessel[] = []
  for (let i = 0; i < count; i++) {
    const isDark = Math.random() < 0.1 // 10% start dark
    const type = VESSEL_TYPES[Math.floor(Math.random() * VESSEL_TYPES.length)]
    
    // Distribute vessels along shipping lanes roughly
    const isInbound = Math.random() > 0.5
    // Rough coordinates for shipping lane through Hormuz
    const longitude = randomOffset(HORMUZ_CENTER[0], 2.5) // spread east/west
    const latitude = randomOffset(HORMUZ_CENTER[1] + (longitude - HORMUZ_CENTER[0]) * -0.2, 0.2)
    
    const course = isInbound ? randomOffset(300, 20) : randomOffset(120, 20)
    const speed = randomOffset(type === "tanker" || type === "cargo" ? 14 : 20, 5)

    const vessel: Vessel = {
      mmsi: generateMmsi(),
      name: `MV SIM-${i + 100}`,
      imo: `IMO${generateMmsi().substring(0, 7)}`,
      callSign: `CALL${i}`,
      vesselType: type,
      flag: FLAGS[Math.floor(Math.random() * FLAGS.length)],
      position: [longitude, latitude],
      course,
      heading: course,
      speed,
      destination: isInbound ? "AE JEA" : "IN MUN",
      eta: new Date(Date.now() + 86400000 * Math.random()).toISOString(),
      lastSeen: Date.now() - (isDark ? 900000 + Math.random() * 3600000 : Math.random() * 60000), // Dark if >15m ago
      aisStatus: isDark ? "dark" : "active",
      anomalyScore: 0,
      threatLevel: "LOW",
      threatScore: 0,
      history: [[longitude, latitude]],
      darkEvents: [],
    }

    vessel.threatScore = ThreatScorer.calculateScore(vessel)
    vessel.threatLevel = ThreatScorer.getThreatLevel(vessel.threatScore)
    vessel.anomalyScore = isDark ? Math.max(70, vessel.threatScore) : Math.max(12, vessel.threatScore)

    vessels.push(vessel)
  }
  return vessels
}

export class SimulationEngine {
  private updateInterval: NodeJS.Timeout | null = null
  private vessels: Vessel[] = []
  private onUpdate: (vessels: Vessel[]) => void

  constructor(onUpdate: (vessels: Vessel[]) => void, vesselCount = 100) {
    this.onUpdate = onUpdate
    this.vessels = generateInitialVessels(vesselCount)
  }

  public start() {
    // Initial push
    this.onUpdate(this.vessels)

    // Run simulation loop every 3 seconds
    this.updateInterval = setInterval(() => {
      this.tick()
    }, 3000)
  }

  public stop() {
    if (this.updateInterval) {
      clearInterval(this.updateInterval)
      this.updateInterval = null
    }
  }

  private tick() {
    const now = Date.now()
    const updatedVessels: Vessel[] = []

    for (let i = 0; i < this.vessels.length; i++) {
      const v = { ...this.vessels[i] }
      
      // State transitions
      const timeSinceLastSeen = now - v.lastSeen
      
      // Randomly toggle AIS status (2% chance to go dark, if dark 5% chance to come back)
      if (v.aisStatus === "active" && Math.random() < 0.005) {
        // Go dark
        // Do not update lastSeen, so it ages out
        v.aisStatus = "dark"
      } else if (v.aisStatus === "dark" && Math.random() < 0.05) {
        // Come back online
        v.lastSeen = now
        v.aisStatus = "active"
      }

      // If active, update position based on course/speed
      if (v.aisStatus === "active") {
        // Small course corrections
        v.course = v.course + (Math.random() - 0.5) * 5
        v.heading = v.course
        
        // 1 knot = 1.852 km/h
        // Convert speed to lat/lon degrees per 3 seconds (very rough approx for simulation)
        const speedDegreesPerSec = (v.speed * 1.852) / 111 / 3600
        const dist = speedDegreesPerSec * 3 * 10 // Multiply by 10 just to make movement visible in UI
        
        const courseRad = (v.course * Math.PI) / 180
        const dLat = Math.cos(courseRad) * dist
        const dLon = Math.sin(courseRad) * dist

        v.position = [v.position[0] + dLon, v.position[1] + dLat]
        v.lastSeen = now
        
        updatedVessels.push(v)
        this.vessels[i] = v
      } else {
        // Vessel is dark. Internal model moves it slightly but we don't broadcast it as an AIS update
        // We broadcast it only to trigger the dark detector to run
        updatedVessels.push(v) 
      }

      v.threatScore = ThreatScorer.calculateScore(v)
      v.threatLevel = ThreatScorer.getThreatLevel(v.threatScore)
      v.anomalyScore = v.aisStatus === "dark" ? Math.max(68, v.threatScore) : Math.max(12, v.threatScore)
    }

    if (updatedVessels.length > 0) {
      this.onUpdate(updatedVessels)
    }
  }
}
