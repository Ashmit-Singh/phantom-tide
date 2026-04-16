import { useUiStore, type Notification } from "@/stores/ui-store"
import { AlertTriangle, Shield, Ship, FileText, X, Check } from "lucide-react"

const ICON_MAP: Record<Notification["type"], React.ElementType> = {
  critical_alert: AlertTriangle,
  sanctions_match: Shield,
  vessel_reappeared: Ship,
  brief_generated: FileText,
}

const ICON_COLOR_MAP: Record<Notification["type"], string> = {
  critical_alert: "text-red-400 bg-red-500/10",
  sanctions_match: "text-amber-400 bg-amber-500/10",
  vessel_reappeared: "text-emerald-400 bg-emerald-500/10",
  brief_generated: "text-blue-400 bg-blue-500/10",
}

function timeAgo(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000)
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

function NotificationItem({ notification }: { notification: Notification }) {
  const markNotificationRead = useUiStore((s) => s.markNotificationRead)
  const Icon = ICON_MAP[notification.type]
  const colorClass = ICON_COLOR_MAP[notification.type]

  return (
    <div
      className={`flex items-start gap-3 px-4 py-3 border-b border-white/[0.04] hover:bg-white/[0.03] transition-colors ${
        !notification.read ? "bg-white/[0.02]" : ""
      }`}
    >
      {/* Icon */}
      <div className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${colorClass}`}>
        <Icon size={14} />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="font-mono text-[11px] text-white/80 truncate font-medium">
            {notification.title}
          </p>
          {!notification.read && (
            <span className="h-1.5 w-1.5 rounded-full bg-blue-400 shrink-0" />
          )}
        </div>
        <p className="font-mono text-[10px] text-white/40 mt-0.5 truncate">
          {notification.message}
        </p>
        <div className="flex items-center gap-2 mt-1.5">
          <span className="font-mono text-[9px] text-white/25">
            {timeAgo(notification.timestamp)}
          </span>
          {notification.actionLabel && (
            <button className="font-mono text-[9px] text-blue-400 hover:text-blue-300 transition-colors">
              {notification.actionLabel}
            </button>
          )}
        </div>
      </div>

      {/* Mark read */}
      {!notification.read && (
        <button
          onClick={() => markNotificationRead(notification.id)}
          className="mt-1 p-0.5 text-white/20 hover:text-white/50 transition-colors"
          title="Mark as read"
        >
          <Check size={10} />
        </button>
      )}
    </div>
  )
}

export function NotificationCenter() {
  const notifications = useUiStore((s) => s.notifications)
  const markAllNotificationsRead = useUiStore((s) => s.markAllNotificationsRead)
  const clearNotifications = useUiStore((s) => s.clearNotifications)
  const setNotificationPanelOpen = useUiStore((s) => s.setNotificationPanelOpen)

  return (
    <div
      className="absolute top-full right-0 mt-2 w-[360px] max-h-[400px] rounded-lg border border-white/[0.08] shadow-2xl overflow-hidden"
      style={{
        background: "linear-gradient(180deg, #0e1320 0%, #0a0f1a 100%)",
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-2">
          <h3 className="font-mono text-xs text-white/80 font-semibold tracking-wide">
            NOTIFICATIONS
          </h3>
          <span className="font-mono text-[9px] text-white/25">
            ({notifications.length})
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={markAllNotificationsRead}
            className="font-mono text-[9px] text-blue-400/70 hover:text-blue-400 transition-colors"
          >
            MARK ALL READ
          </button>
          <button
            onClick={() => setNotificationPanelOpen(false)}
            className="p-0.5 text-white/30 hover:text-white/60 transition-colors"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      {/* Scrollable list */}
      <div className="overflow-y-auto max-h-[320px] sentinel-notification-scroll">
        {notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 gap-2">
            <div className="h-10 w-10 rounded-full bg-white/5 flex items-center justify-center">
              <Shield size={16} className="text-white/20" />
            </div>
            <p className="font-mono text-[11px] text-white/30">No notifications</p>
            <p className="font-mono text-[9px] text-white/15">You're all clear</p>
          </div>
        ) : (
          notifications.map((n) => (
            <NotificationItem key={n.id} notification={n} />
          ))
        )}
      </div>

      {/* Footer */}
      {notifications.length > 0 && (
        <div className="border-t border-white/[0.06] px-4 py-2 flex justify-center">
          <button
            onClick={clearNotifications}
            className="font-mono text-[9px] text-white/25 hover:text-white/50 transition-colors tracking-wider"
          >
            CLEAR ALL
          </button>
        </div>
      )}
    </div>
  )
}
