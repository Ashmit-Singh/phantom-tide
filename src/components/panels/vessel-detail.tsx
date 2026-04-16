import { useVesselStore, selectVessel } from "@/stores/vessel-store"
import { useMapStore } from "@/stores/map-store"
import { X, ShieldAlert, Navigation, FileText, Activity, Clock, Crosshair, Map as MapIcon } from "lucide-react"
import { formatCoordinate, formatTime, timeAgo } from "@/lib/utils"
// import { ResponsiveContainer, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, RadarChart } from "recharts"

export function VesselDetail() {
  const selectedMmsi = useMapStore(state => state.selectedVesselMmsi)
  const setSelectedMmsi = useMapStore(state => state.setSelectedVessel)
  
  // Use specific selector for the selected vessel
  const vessel = useVesselStore(selectVessel(selectedMmsi || ""))

  if (!selectedMmsi || !vessel) return null

  // Radar chart data based on threat score factors (simplified for demo)
  /*
  const threatFactors = [
    { subject: 'Location', A: (vessel.threatScore / 100) * 80 + 20, fullMark: 100 },
    { subject: 'History', A: vessel.darkEvents.length * 20, fullMark: 100 },
    { subject: 'Flag', A: vessel.threatScore > 50 ? 80 : 30, fullMark: 100 },
    { subject: 'Speed', A: vessel.speed > 15 ? 70 : 40, fullMark: 100 },
    { subject: 'Behavior', A: vessel.aisStatus === "dark" ? 100 : 20, fullMark: 100 },
  ]
  */

  return (
    <div className="absolute right-0 top-0 bottom-0 w-80 sm:w-96 bg-card border-l border-border shadow-2xl flex flex-col z-30 animate-in slide-in-from-right duration-300">
      {/* Header */}
      <div className="p-4 border-b border-border flex justify-between items-start bg-muted/30">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h2 className="font-bold text-lg">{vessel.name}</h2>
            <div className={`w-2.5 h-2.5 rounded-full ${vessel.aisStatus === "active" ? "bg-vessel-active" : "bg-vessel-dark animate-pulse"}`} />
          </div>
          <div className="text-xs text-muted-foreground flex gap-3 font-mono">
             <span>MMSI: {vessel.mmsi}</span>
             <span>IMO: {vessel.imo || "N/A"}</span>
          </div>
        </div>
        <button 
          onClick={() => setSelectedMmsi(null)}
          className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
        >
          <X size={20} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Threat Score Banner */}
        <div className={`p-4 border-b border-border ${
           vessel.threatLevel === "CRITICAL" ? "bg-threat-critical/10 border-threat-critical/30" : 
           vessel.threatLevel === "HIGH" ? "bg-threat-high/10 border-threat-high/30" : 
           "bg-muted/10"
        }`}>
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <ShieldAlert className={vessel.threatScore > 50 ? "text-threat-critical" : "text-muted-foreground"} size={20} />
              <span className="font-semibold text-sm uppercase tracking-wider">Threat Level</span>
            </div>
            <div className="flex items-baseline gap-1 font-mono">
              <span className="text-2xl font-bold">{vessel.threatScore}</span>
              <span className="text-xs text-muted-foreground">/100</span>
            </div>
          </div>
        </div>

        {/* Telemetry Grid */}
        <div className="p-4 border-b border-border grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <Navigation size={10} /> Course / Speed
            </div>
            <div className="text-sm font-mono">
              {vessel.course.toFixed(1)}° at {vessel.speed.toFixed(1)} kts
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <Crosshair size={10} /> Position
            </div>
            <div className="text-sm font-mono flex flex-col">
              <span>{formatCoordinate(vessel.position[1], true)}</span>
              <span>{formatCoordinate(vessel.position[0], false)}</span>
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <Activity size={10} /> Status
            </div>
            <div className="text-sm capitalize">
              {vessel.aisStatus} 
              <span className="text-xs text-muted-foreground ml-1">
                ({timeAgo(vessel.lastSeen)})
              </span>
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <MapIcon size={10} /> Destination
            </div>
            <div className="text-sm truncate" title={vessel.destination}>
              {vessel.destination || "Unknown"}
            </div>
          </div>
        </div>

        {/* Identity Details */}
        <div className="p-4 border-b border-border space-y-3">
           <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Vessel Identity</h3>
           <div className="flex justify-between text-sm">
             <span className="text-muted-foreground">Type</span>
             <span className="capitalize font-medium">{vessel.vesselType}</span>
           </div>
           <div className="flex justify-between text-sm">
             <span className="text-muted-foreground">Flag</span>
             <span className="font-medium flex items-center gap-2">
               {vessel.flag}
               <img src={`https://flagcdn.com/20x15/${vessel.flag.toLowerCase()}.png`} width="20" alt={vessel.flag} className="opacity-80" onError={(e) => e.currentTarget.style.display = 'none'} />
             </span>
           </div>
           <div className="flex justify-between text-sm">
             <span className="text-muted-foreground">Call Sign</span>
             <span className="font-mono">{vessel.callSign || "N/A"}</span>
           </div>
        </div>

        {/* Action Buttons */}
        <div className="p-4 flex flex-col gap-2">
          <button className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-medium py-2 px-4 rounded-md flex items-center justify-center gap-2 transition-colors">
            <FileText size={16} />
            Generate Intelligence Brief
          </button>
          <button className="w-full bg-secondary hover:bg-secondary/80 text-secondary-foreground font-medium py-2 px-4 rounded-md flex items-center justify-center gap-2 transition-colors">
            <Clock size={16} />
            View Historical Tracks
          </button>
        </div>
      </div>
    </div>
  )
}
