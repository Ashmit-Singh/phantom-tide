import { Vessel } from "@/types/vessel"
import { ThreatScorer } from "./threat-scorer"

const DARK_THRESHOLD_MS = 10 * 60 * 1000 // 10 minutes

export class DarkDetector {
  public static processVessels(vessels: Vessel[], onDarkDetected: (vessel: Vessel) => void) {
    const now = Date.now()
    
    for (const vessel of vessels) {
      const timeSinceLastSeen = now - vessel.lastSeen
      
      // If it's been longer than the threshold and it's not already marked dark
      if (timeSinceLastSeen > DARK_THRESHOLD_MS && vessel.aisStatus !== "dark") {
        const updatedVessel = { ...vessel, aisStatus: "dark" as const }
        
        // Calculate new threat score
        updatedVessel.threatScore = ThreatScorer.calculateScore(updatedVessel)
        updatedVessel.threatLevel = ThreatScorer.getThreatLevel(updatedVessel.threatScore)
        updatedVessel.anomalyScore = Math.max(updatedVessel.anomalyScore, updatedVessel.threatScore, 68)
        
        onDarkDetected(updatedVessel)
      } else if (timeSinceLastSeen <= DARK_THRESHOLD_MS && vessel.aisStatus === "dark") {
        // Re-emerged
        const updatedVessel = { ...vessel, aisStatus: "active" as const }
        updatedVessel.threatScore = ThreatScorer.calculateScore(updatedVessel)
        updatedVessel.threatLevel = ThreatScorer.getThreatLevel(updatedVessel.threatScore)
        updatedVessel.anomalyScore = Math.max(28, updatedVessel.threatScore)
        
        onDarkDetected(updatedVessel)
      } else if (vessel.aisStatus === "dark") {
         // Still dark, update score as duration increases
         const newScore = ThreatScorer.calculateScore(vessel)
         if (newScore !== vessel.threatScore) {
           const updatedVessel = { 
             ...vessel, 
             anomalyScore: Math.max(vessel.anomalyScore, newScore, 68),
             threatScore: newScore,
             threatLevel: ThreatScorer.getThreatLevel(newScore)
           }
           onDarkDetected(updatedVessel)
         }
      }
    }
  }

  // Calculate probability cone for dark vessels
  public static estimatePath(vessel: Vessel, timeMs: number) {
    if (vessel.aisStatus !== "dark") return null
    if (!vessel.position || !vessel.course || !vessel.speed) return null

    const timeSinceLastSeenHrs = timeMs / (1000 * 60 * 60)
    const distanceNm = vessel.speed * timeSinceLastSeenHrs
    
    // Very rough degree approximation (1 degree lat ~= 60 NM)
    const distanceDeg = distanceNm / 60
    
    // Calculate possible polygon cone coordinates based on heading variance
    const courseRad = (vessel.course * Math.PI) / 180
    const varianceRad = (15 * Math.PI) / 180 // +/- 15 degrees
    
    const centerDist = distanceDeg // Distance
    const cx = vessel.position[0] + Math.sin(courseRad) * centerDist
    const cy = vessel.position[1] + Math.cos(courseRad) * centerDist

    const lx = vessel.position[0] + Math.sin(courseRad - varianceRad) * centerDist
    const ly = vessel.position[1] + Math.cos(courseRad - varianceRad) * centerDist

    const rx = vessel.position[0] + Math.sin(courseRad + varianceRad) * centerDist
    const ry = vessel.position[1] + Math.cos(courseRad + varianceRad) * centerDist

    return {
      center: [cx, cy],
      polygon: [
        vessel.position,
        [lx, ly],
        [rx, ry],
        vessel.position
      ]
    }
  }
}
