import { useCallback } from "react"
import { useWebSocket } from "./use-websocket"
import { useVesselStore } from "@/stores/vessel-store"
import { GeoPosition, Vessel } from "@/types/vessel"

// This would be the real API integration, but since we decided to use simulation 
// for the demo, this hook won't be actively used in the main app unless enabled.
// Keeping it to show the architectural capability.

interface AISPositionReport {
  MessageType: "PositionReport"
  MetaData: {
    MMSI: number
    ShipName: string
    time_utc: string
  }
  Message: {
    PositionReport: {
      Latitude: number
      Longitude: number
      Sog: number
      Cog: number
      TrueHeading: number
    }
  }
}

interface AISShipStaticData {
  MessageType: "ShipStaticData"
  MetaData: {
    MMSI: number
    ShipName: string
    time_utc: string
  }
  Message: {
    ShipStaticData: {
      CallSign: string
      Destination: string
      Type: number // Need mapping
      Eta: {
        Month: number
        Day: number
        Hour: number
        Minute: number
      }
    }
  }
}

type AISMessage = AISPositionReport | AISShipStaticData

export function useAISStream(apiKey: string | undefined, enabled = false) {
  const upsertVessel = useVesselStore((state) => state.upsertVessel)
  const vessels = useVesselStore((state) => state.vessels)

  const handleMessage = useCallback(
    (data: AISMessage) => {
      const mmsi = data.MetaData.MMSI.toString()
      
      if (data.MessageType === "PositionReport") {
        const msg = data.Message.PositionReport
        const position: GeoPosition = [msg.Longitude, msg.Latitude]
        
        const existing = vessels.get(mmsi)
        
        if (existing) {
          upsertVessel({
            ...existing,
            position,
            speed: msg.Sog,
            course: msg.Cog,
            heading: msg.TrueHeading === 511 ? msg.Cog : msg.TrueHeading,
            lastSeen: Date.now(),
            aisStatus: "active",
            // History is managed inside the upsertVessel action
          })
        } else {
          // Create new stub vessel
          upsertVessel({
            mmsi,
            name: data.MetaData.ShipName ? data.MetaData.ShipName.trim() : `Unknown (${mmsi})`,
            imo: "",
            callSign: "",
            vesselType: "other", // Needs derivation
            flag: "Unknown",
            position,
            course: msg.Cog,
            heading: msg.TrueHeading === 511 ? msg.Cog : msg.TrueHeading,
            speed: msg.Sog,
            destination: "",
            eta: "",
            lastSeen: Date.now(),
            aisStatus: "active",
            anomalyScore: 0,
            threatLevel: "LOW",
            threatScore: 0,
            history: [position],
            darkEvents: [],
          })
        }
      } else if (data.MessageType === "ShipStaticData") {
        const msg = data.Message.ShipStaticData
        const existing = vessels.get(mmsi)
        if (existing) {
          upsertVessel({
            ...existing,
            name: data.MetaData.ShipName.trim() || existing.name,
            callSign: msg.CallSign.trim() || existing.callSign,
            destination: msg.Destination.trim() || existing.destination,
            // Logic mapping msg.Type to our VesselType would go here
          })
        }
      }
    },
    [upsertVessel, vessels]
  )

  const handleOpen = useCallback(() => {}, [])

  const { status, sendMessage, connect, disconnect } = useWebSocket({
    url: "wss://stream.aisstream.io/v0/stream",
    onMessage: handleMessage,
    onOpen: handleOpen,
    enabled: enabled && !!apiKey,
  })

  return { status, connect, disconnect }
}
