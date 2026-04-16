import { Vessel, ThreatLevel } from "@/types/vessel"

export class ThreatScorer {
  public static calculateScore(vessel: Vessel): number {
    let score = 0

    // 1. Dark Duration (up to 40 pts)
    if (vessel.aisStatus === "dark") {
      const minutesDark = (Date.now() - vessel.lastSeen) / 60000
      if (minutesDark > 60) score += 40
      else if (minutesDark > 30) score += 30
      else if (minutesDark > 15) score += 20
      else score += 10
    }

    // 2. High-Risk Flags (up to 20 pts)
    const highRiskFlags = ["IR", "KP", "SY", "RU"]
    const mediumRiskFlags = ["PA", "LR", "MH"]
    if (highRiskFlags.includes(vessel.flag)) score += 20
    else if (mediumRiskFlags.includes(vessel.flag)) score += 10

    // 3. Vessel Type (up to 15 pts)
    if (vessel.vesselType === "tanker") score += 15
    else if (vessel.vesselType === "cargo") score += 10
    else if (vessel.vesselType === "fishing") score += 5

    // 4. Spoofing/Anomalies (up to 25 pts)
    if (vessel.aisStatus === "spoofed") score += 25

    return Math.min(100, Math.max(0, score))
  }

  public static getThreatLevel(score: number): ThreatLevel {
    if (score >= 80) return "CRITICAL"
    if (score >= 60) return "HIGH"
    if (score >= 40) return "MEDIUM"
    return "LOW"
  }
}
