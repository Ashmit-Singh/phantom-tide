// ─── Audio Alerts Hook ─────────────────────────────────────────────────────
// Subscribes to the alert store and fires audio + toast notifications
// when new alerts appear or escalate. Bridges the audio system, Sonner
// toasts, and the UI notification centre together.

import { useEffect, useRef } from "react"
import { sentinelAudio } from "@/audio/sentinel-audio"
import {
  notifyAISLoss,
  notifyReappearance,
  notifySanctionsMatch,
  notifyThreatEscalation,
} from "@/notifications/alert-toasts"
import { useAlertStore } from "@/stores/alert-store"
import { useMapStore } from "@/stores/map-store"
import { useUiStore } from "@/stores/ui-store"
import { useVesselStore } from "@/stores/vessel-store"
import { useReplayStore } from "@/stores/replay-store"
import type { Alert } from "@/types/alerts"

/**
 * Watches for new/escalated alerts and triggers:
 *  1. Web Audio API sounds via sentinelAudio
 *  2. Sonner toast notifications
 *  3. UI notification centre entries
 */
export function useAudioAlerts(): void {
  const alerts = useAlertStore((s) => s.alerts)
  const isReplayMode = useReplayStore((s) => s.isReplayMode)
  const soundEnabled = useUiStore((s) => s.alertSoundEnabled)
  const pushNotification = useUiStore((s) => s.pushNotification)
  const prevAlertsRef = useRef<Map<string, Alert>>(new Map())
  const initializedRef = useRef(false)

  // Keep audio system in sync with UI toggle
  useEffect(() => {
    sentinelAudio.setEnabled(soundEnabled)
  }, [soundEnabled])

  useEffect(() => {
    if (isReplayMode) {
      prevAlertsRef.current = new Map()
      return
    }

    // On first render, snapshot current alerts without firing
    if (!initializedRef.current) {
      prevAlertsRef.current = new Map(
        alerts.map((a) => [a.id, a]),
      )
      initializedRef.current = true
      return
    }

    const previous = prevAlertsRef.current

    for (const alert of alerts) {
      const prev = previous.get(alert.id)

      if (!prev) {
        // ── New alert ──────────────────────────────────────────────
        const vessel = useVesselStore
          .getState()
          .vessels.get(alert.vesselMmsi)

        if (alert.severity === "CRITICAL") {
          sentinelAudio.playCritical()
          if (vessel) notifyAISLoss(vessel)
          if (vessel) {
            useMapStore.getState().selectVessel(vessel.mmsi)
          }
          pushNotification({
            type: "critical_alert",
            title: `CRITICAL — ${alert.vesselName}`,
            message: alert.message,
            vesselMmsi: alert.vesselMmsi,
            actionLabel: "View Brief",
          })
        } else if (alert.severity === "HIGH") {
          sentinelAudio.playHigh()
          pushNotification({
            type: "critical_alert",
            title: `HIGH — ${alert.vesselName}`,
            message: alert.message,
            vesselMmsi: alert.vesselMmsi,
          })
        }

        // Check for reappearance
        if (
          alert.category === "ANOMALY" &&
          (alert.message.toLowerCase().includes("re-emerged") ||
            alert.message.toLowerCase().includes("reappeared"))
        ) {
          sentinelAudio.playReappearance()
          if (vessel) notifyReappearance(vessel)
          pushNotification({
            type: "vessel_reappeared",
            title: `REAPPEARED — ${alert.vesselName}`,
            message: alert.message,
            vesselMmsi: alert.vesselMmsi,
          })
        }

        if (
          alert.category === "INTELLIGENCE" &&
          alert.message.toLowerCase().includes("sanction") &&
          vessel
        ) {
          notifySanctionsMatch(vessel, alert.message)
        }
      } else if (prev.severity !== alert.severity) {
        // ── Severity escalation ────────────────────────────────────
        const severityRank = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 }
        const prevRank =
          severityRank[prev.severity as keyof typeof severityRank] ?? 0
        const newRank =
          severityRank[alert.severity as keyof typeof severityRank] ?? 0

        if (newRank > prevRank) {
          if (alert.severity === "CRITICAL") {
            sentinelAudio.playCritical()
          } else if (alert.severity === "HIGH") {
            sentinelAudio.playHigh()
          }
          notifyThreatEscalation(
            alert.vesselName,
            alert.vesselMmsi,
            alert.severity,
          )
        }
      }
    }

    prevAlertsRef.current = new Map(alerts.map((a) => [a.id, a]))
  }, [alerts, isReplayMode, pushNotification])
}
