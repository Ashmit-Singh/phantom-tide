import { create } from "zustand"
import { Alert } from "@/types/alerts"

interface AlertState {
  alerts: Alert[]
  pushAlert: (alert: Omit<Alert, 'id' | 'timestamp' | 'read'>) => void
  markAsRead: (id: string) => void
  markAllAsRead: () => void
  clearAlerts: () => void
}

const MAX_ALERTS = 500

export const useAlertStore = create<AlertState>((set) => ({
  alerts: [],
  pushAlert: (alertData) =>
    set((state) => {
      const existingAlert = state.alerts.find((alert) => alert.vesselMmsi === alertData.vesselMmsi)

      const nextAlert: Alert = {
        id: existingAlert?.id ?? crypto.randomUUID(),
        ...alertData,
        timestamp: Date.now(),
        read: existingAlert?.read ?? false,
      }

      const nextAlerts = existingAlert
        ? state.alerts.map((alert) => (alert.id === existingAlert.id ? nextAlert : alert))
        : [nextAlert, ...state.alerts]

      const newAlerts = nextAlerts.slice(0, MAX_ALERTS)
      return { alerts: newAlerts }
    }),
  markAsRead: (id) =>
    set((state) => ({
      alerts: state.alerts.map((a) => (a.id === id ? { ...a, read: true } : a)),
    })),
  markAllAsRead: () =>
    set((state) => ({
      alerts: state.alerts.map((a) => ({ ...a, read: true })),
    })),
  clearAlerts: () => set({ alerts: [] }),
}))
