import { create } from "zustand"

export interface Notification {
  id: string
  type: "critical_alert" | "sanctions_match" | "vessel_reappeared" | "brief_generated"
  title: string
  message: string
  timestamp: number
  read: boolean
  vesselMmsi?: string
  actionLabel?: string
}

interface UiState {
  // Sound
  alertSoundEnabled: boolean
  setAlertSoundEnabled: (enabled: boolean) => void
  toggleAlertSound: () => void

  // Analytics
  analyticsOpen: boolean
  setAnalyticsOpen: (open: boolean) => void
  toggleAnalyticsOpen: () => void

  // Sidebar
  sidebarCollapsed: boolean
  setSidebarCollapsed: (collapsed: boolean) => void
  toggleSidebar: () => void

  // Command palette
  commandPaletteOpen: boolean
  setCommandPaletteOpen: (open: boolean) => void
  toggleCommandPalette: () => void

  // Keyboard shortcuts overlay
  shortcutOverlayOpen: boolean
  setShortcutOverlayOpen: (open: boolean) => void
  toggleShortcutOverlay: () => void

  // Notification center
  notificationPanelOpen: boolean
  setNotificationPanelOpen: (open: boolean) => void
  toggleNotificationPanel: () => void
  notifications: Notification[]
  pushNotification: (notification: Omit<Notification, "id" | "timestamp" | "read">) => void
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => void
  clearNotifications: () => void
  unreadCount: () => number

}

const MAX_NOTIFICATIONS = 100
const AUDIO_MUTE_KEY = "sentinel:audio:muted"

function readInitialAudioState() {
  if (typeof window === "undefined") {
    return import.meta.env.VITE_AUDIO_ENABLED !== "false"
  }

  const muted = window.localStorage.getItem(AUDIO_MUTE_KEY)
  if (muted !== null) {
    return muted !== "true"
  }

  return import.meta.env.VITE_AUDIO_ENABLED !== "false"
}

function persistAudioState(enabled: boolean) {
  if (typeof window === "undefined") {
    return
  }

  window.localStorage.setItem(AUDIO_MUTE_KEY, String(!enabled))
}

export const useUiStore = create<UiState>((set, get) => ({
  // Sound
  alertSoundEnabled: readInitialAudioState(),
  setAlertSoundEnabled: (enabled) => {
    persistAudioState(enabled)
    set({ alertSoundEnabled: enabled })
  },
  toggleAlertSound: () =>
    set((state) => {
      const nextEnabled = !state.alertSoundEnabled
      persistAudioState(nextEnabled)
      return {
        alertSoundEnabled: nextEnabled,
      }
    }),

  // Analytics
  analyticsOpen: false,
  setAnalyticsOpen: (open) => set({ analyticsOpen: open }),
  toggleAnalyticsOpen: () =>
    set((state) => ({ analyticsOpen: !state.analyticsOpen })),

  // Sidebar
  sidebarCollapsed: false,
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  toggleSidebar: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

  // Command palette
  commandPaletteOpen: false,
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  toggleCommandPalette: () =>
    set((state) => ({ commandPaletteOpen: !state.commandPaletteOpen })),

  // Keyboard shortcuts overlay
  shortcutOverlayOpen: false,
  setShortcutOverlayOpen: (open) => set({ shortcutOverlayOpen: open }),
  toggleShortcutOverlay: () =>
    set((state) => ({ shortcutOverlayOpen: !state.shortcutOverlayOpen })),

  // Notification center
  notificationPanelOpen: false,
  setNotificationPanelOpen: (open) => set({ notificationPanelOpen: open }),
  toggleNotificationPanel: () =>
    set((state) => ({ notificationPanelOpen: !state.notificationPanelOpen })),
  notifications: [],
  pushNotification: (data) =>
    set((state) => {
      const notification: Notification = {
        ...data,
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        read: false,
      }
      return {
        notifications: [notification, ...state.notifications].slice(0, MAX_NOTIFICATIONS),
      }
    }),
  markNotificationRead: (id) =>
    set((state) => ({
      notifications: state.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
    })),
  markAllNotificationsRead: () =>
    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, read: true })),
    })),
  clearNotifications: () => set({ notifications: [] }),
  unreadCount: () => get().notifications.filter((n) => !n.read).length,
}))
