import { Bell, Menu, Search, Volume2, VolumeX } from "lucide-react"
import { useUiStore } from "@/stores/ui-store"
import { useVesselStore } from "@/stores/vessel-store"

interface HeaderProps {
  onMenuToggle: () => void
}

export function Header({ onMenuToggle }: HeaderProps) {
  const alertSoundEnabled = useUiStore((state) => state.alertSoundEnabled)
  const toggleAlertSound = useUiStore((state) => state.toggleAlertSound)
  const wsStatus = useVesselStore((state) => state.wsStatus)

  const streamLabel =
    wsStatus === "connected"
      ? "AIS Stream Live"
      : wsStatus === "reconnecting"
        ? "AIS Reconnecting"
        : wsStatus === "connecting"
          ? "AIS Connecting"
          : "AIS Offline"

  return (
    <header className="sentinel-navbar h-16 border-b border-border bg-card/80 backdrop-blur-md flex items-center justify-between px-4 z-10 shadow-sm shrink-0">
      <div className="flex items-center gap-4">
        {/* Mobile menu toggle */}
        <button 
          onClick={onMenuToggle}
          className="md:hidden text-muted-foreground hover:text-foreground"
        >
          <Menu size={24} />
        </button>

        {/* Global Search */}
        <div className="relative group hidden sm:block">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" />
          <input 
            type="text" 
            placeholder="Search MMSI, Call Sign, Watchlist..." 
            className="h-9 w-64 md:w-80 lg:w-96 bg-background border border-border rounded-md pl-9 pr-4 text-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all placeholder:text-muted-foreground/50"
          />
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
            <kbd className="hidden md:inline-flex items-center justify-center rounded border border-border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground opacity-100">
              <span className="text-xs">⌘</span>K
            </kbd>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {/* Status Indicators */}
        <div className="hidden md:flex items-center gap-4 mr-4 text-xs font-medium border-r border-border pr-6">
           <div className="flex items-center gap-2">
             <div className={`w-2 h-2 rounded-full ${wsStatus === "connected" ? "bg-green-500 animate-pulse" : wsStatus === "reconnecting" ? "bg-amber-500 animate-pulse" : "bg-slate-500"}`} />
             <span className="text-muted-foreground">{streamLabel}</span>
           </div>
           <div className="flex items-center gap-2">
             <div className="w-2 h-2 rounded-full bg-blue-500" />
             <span className="text-muted-foreground">Claude 3 Ready</span>
           </div>
        </div>

        <button
          onClick={toggleAlertSound}
          aria-pressed={alertSoundEnabled}
          title={alertSoundEnabled ? "Disable alert sound" : "Enable alert sound"}
          className="relative p-2 text-muted-foreground hover:text-foreground transition-colors hover:bg-muted rounded-full"
        >
          {alertSoundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>

        {/* Notifications */}
        <button className="relative p-2 text-muted-foreground hover:text-foreground transition-colors hover:bg-muted rounded-full">
          <Bell size={20} />
          <span className="absolute top-1 right-1 w-2 h-2 bg-threat-critical rounded-full" />
        </button>

        {/* User Avatar */}
        <div className="h-8 w-8 rounded-full bg-primary/20 border border-primary/50 flex items-center justify-center cursor-pointer">
          <span className="text-sm font-bold text-primary">A1</span>
        </div>
      </div>
    </header>
  )
}
