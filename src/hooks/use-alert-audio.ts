import { useEffect, useRef } from "react"
import { Alert } from "@/types/alerts"

type AlertAudioEvent = "critical" | "high" | "reappearance"

function createTone(context: AudioContext, frequency: number, startTime: number, durationMs: number) {
  const oscillator = context.createOscillator()
  const gain = context.createGain()

  oscillator.type = "sine"
  oscillator.frequency.setValueAtTime(frequency, startTime)
  gain.gain.setValueAtTime(0.0001, startTime)
  gain.gain.linearRampToValueAtTime(0.08, startTime + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationMs / 1000)

  oscillator.connect(gain)
  gain.connect(context.destination)
  oscillator.start(startTime)
  oscillator.stop(startTime + durationMs / 1000)
}

function playSequence(context: AudioContext, event: AlertAudioEvent) {
  const start = context.currentTime

  if (event === "critical") {
    ;[0, 0.15, 0.3].forEach((offset) => createTone(context, 880, start + offset, 80))
    return
  }

  if (event === "high") {
    createTone(context, 660, start, 100)
    return
  }

  ;[440, 550, 660].forEach((frequency, index) => createTone(context, frequency, start + index * 0.12, 90))
}

export function useAlertAudio(alerts: Alert[], enabled: boolean) {
  const audioContextRef = useRef<AudioContext | null>(null)
  const previousAlertsRef = useRef<Map<string, Alert>>(new Map())

  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      previousAlertsRef.current = new Map(alerts.map((alert) => [alert.id, alert]))
      return
    }

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (prefersReducedMotion) {
      previousAlertsRef.current = new Map(alerts.map((alert) => [alert.id, alert]))
      return
    }

    const previousAlerts = previousAlertsRef.current
    const events: AlertAudioEvent[] = []

    alerts.forEach((alert) => {
      const previous = previousAlerts.get(alert.id)

      if (!previous) {
        if (alert.category === "ANOMALY" && alert.message.toLowerCase().includes("re-emerged")) {
          events.push("reappearance")
        } else if (alert.severity === "CRITICAL") {
          events.push("critical")
        } else if (alert.severity === "HIGH") {
          events.push("high")
        }
        return
      }

      if (previous.severity !== "CRITICAL" && alert.severity === "CRITICAL") {
        events.push("critical")
      } else if (previous.severity !== "HIGH" && alert.severity === "HIGH") {
        events.push("high")
      } else if (
        previous.category !== "ANOMALY" &&
        alert.category === "ANOMALY" &&
        alert.message.toLowerCase().includes("re-emerged")
      ) {
        events.push("reappearance")
      }
    })

    if (events.length > 0) {
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContext()
      }

      const context = audioContextRef.current
      if (context.state === "suspended") {
        void context.resume().then(() => {
          playSequence(context, events[events.length - 1])
        })
      } else {
        playSequence(context, events[events.length - 1])
      }
    }

    previousAlertsRef.current = new Map(alerts.map((alert) => [alert.id, alert]))
  }, [alerts, enabled])
}
