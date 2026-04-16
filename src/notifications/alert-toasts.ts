// ─── Alert Toast Notifications ─────────────────────────────────────────────
// Sonner-based notification system for all SENTINEL alert types.
// Each function fires a styled toast and optionally triggers audio.

import { toast } from "sonner"
import type { ReconciliationFlag } from "@/types/dual-engine"
import type { Vessel } from "@/types/vessel"
import { useMapStore } from "@/stores/map-store"

// ─── AIS Signal Loss ─────────────────────────────────────────────────────────

export function notifyAISLoss(vessel: Vessel): void {
  toast.error(`AIS SIGNAL LOST — ${vessel.name}`, {
    description: `MMSI ${vessel.mmsi} · Score ${Math.round(vessel.anomalyScore)}/100`,
    duration: 8_000,
    action: {
      label: "View Brief",
      onClick: () => useMapStore.getState().selectVessel(vessel.mmsi),
    },
    icon: "🔴",
    className: "sentinel-toast-critical",
  })
}

// ─── Reappearance Detected ───────────────────────────────────────────────────

export function notifyReappearance(vessel: Vessel): void {
  toast.warning(`REAPPEARANCE DETECTED — ${vessel.name}`, {
    description: "Signal regained after gap. Verify position integrity.",
    duration: 10_000,
    icon: "⚠️",
  })
}

// ─── Sanctions Match ─────────────────────────────────────────────────────────

export function notifySanctionsMatch(vessel: Vessel, entity: string): void {
  toast.error(`SANCTIONS MATCH — ${vessel.name}`, {
    description: `Matched: ${entity}`,
    duration: Infinity, // must be manually dismissed
    action: {
      label: "Open Intel Brief",
      onClick: () => useMapStore.getState().selectVessel(vessel.mmsi),
    },
    icon: "🚨",
    className: "sentinel-toast-critical",
  })
}

// ─── Reconciliation Flag ─────────────────────────────────────────────────────

const FLAG_MESSAGES: Record<ReconciliationFlag, string> = {
  POSITION_MISMATCH:
    "Data engines disagree on position — manual review recommended",
  SPEED_ANOMALY: "Physically impossible speed detected",
  HEADING_DIVERGENCE: "Heading inconsistent with trajectory",
  SIGNAL_GHOST: "Ghost signal — vessel absent from ground truth",
  GROUND_TRUTH_ONLY:
    "Vessel in ground truth but absent from AIS — spoofing suspect",
  DARK_CONFIRMED: "Both engines confirm vessel has gone dark",
  REAPPEARANCE_DETECTED:
    "Vessel reappeared after confirmed dark period",
  TELEPORTATION_DETECTED:
    "Position jump exceeds physically possible speed — data integrity alert",
}

export function notifyReconciliationFlag(
  mmsi: string,
  flag: ReconciliationFlag,
): void {
  toast.warning(FLAG_MESSAGES[flag], {
    description: `MMSI: ${mmsi}`,
    duration: 6_000,
  })
}

// ─── Generic Threat Escalation ───────────────────────────────────────────────

export function notifyThreatEscalation(
  vesselName: string,
  mmsi: string,
  newLevel: string,
): void {
  toast.error(`THREAT ESCALATION — ${vesselName}`, {
    description: `MMSI ${mmsi} elevated to ${newLevel}`,
    duration: 6_000,
    action: {
      label: "Select",
      onClick: () => useMapStore.getState().selectVessel(mmsi),
    },
    icon: "⬆️",
  })
}

// ─── Dual-Engine Status ──────────────────────────────────────────────────────

export function notifyEngineStatus(
  engine: "AISstream" | "GroundTruth",
  status: "connected" | "disconnected" | "error",
): void {
  if (status === "connected") {
    toast.success(`${engine} connected`, { duration: 3_000, icon: "✅" })
  } else if (status === "disconnected") {
    toast.warning(`${engine} disconnected`, { duration: 5_000, icon: "⚡" })
  } else {
    toast.error(`${engine} error`, { duration: 5_000, icon: "❌" })
  }
}
