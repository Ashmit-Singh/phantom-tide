import { Map, ShieldAlert, FileText, BarChart3, Ship, Settings, ChevronLeft, ChevronRight } from "lucide-react"
import { useVesselStore, selectDarkVessels } from "@/stores/vessel-store"
import { cn } from "@/lib/utils"

interface AppSidebarProps {
  isOpen: boolean
  onToggle: () => void
}

export function AppSidebar({ isOpen, onToggle }: AppSidebarProps) {
  const darkVesselsCount = useVesselStore(state => selectDarkVessels(state).length)

  const navItems = [
    { icon: Map, label: "Threat Map", id: "map", active: true },
    { icon: ShieldAlert, label: "Alerts", id: "alerts", badge: darkVesselsCount > 0 ? darkVesselsCount : null },
    { icon: FileText, label: "Intel Briefs", id: "briefs" },
    { icon: BarChart3, label: "Analytics", id: "analytics" },
    { icon: Ship, label: "Fleet Log", id: "fleet" },
  ]

  return (
    <div 
      className={cn(
        "sentinel-sidebar h-full bg-sidebar flex flex-col border-r border-sidebar-border transition-all duration-300 relative z-20 shadow-xl",
        isOpen ? "w-64" : "w-[72px]"
      )}
    >
      {/* Top spacer (logo lives in navbar now) */}
      <div className="h-3" />

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto py-4 px-3 flex flex-col gap-1">
        {navItems.map((item) => (
          <button
            key={item.id}
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-md transition-colors group relative",
              item.active 
                ? "bg-sidebar-primary text-sidebar-primary-foreground" 
                : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            )}
            title={!isOpen ? item.label : undefined}
          >
            <item.icon size={20} className="flex-shrink-0" />
            
            {isOpen && (
              <span className="font-medium text-sm text-left flex-1">{item.label}</span>
            )}
            
            {item.badge !== null && (
              <div className={cn(
                "flex items-center justify-center text-[10px] font-bold rounded-full",
                isOpen ? "bg-red-500 text-white w-5 h-5" : "absolute top-1 right-1 w-3 h-3 bg-red-500 rounded-full"
              )}>
                {isOpen ? item.badge : ""}
              </div>
            )}
          </button>
        ))}
      </div>

      {/* Bottom Actions */}
      <div className="p-3 border-t border-sidebar-border flex flex-col gap-1">
        <button
          className="flex items-center gap-3 px-3 py-2.5 rounded-md text-sidebar-foreground hover:bg-sidebar-accent transition-colors"
          title={!isOpen ? "Settings" : undefined}
        >
          <Settings size={20} className="flex-shrink-0 text-muted-foreground" />
          {isOpen && <span className="font-medium text-sm text-muted-foreground">Settings</span>}
        </button>
      </div>

      {/* Collapse Toggle */}
      <button 
        onClick={onToggle}
        className="absolute -right-3 top-20 bg-sidebar border border-sidebar-border rounded-full p-1 text-sidebar-foreground shadow-md hover:bg-sidebar-accent focus:outline-none"
      >
        {isOpen ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
      </button>
    </div>
  )
}
