import WebSocket, { WebSocketServer } from "ws"
import { Server } from "node:http"
import { log } from "./logger.ts"

export function attachWebSocketMultiplexer(server: Server, aisstreamKey: string) {
  const wss = new WebSocketServer({ server, path: "/ws/vessels" })
  let aisSocket: WebSocket | null = null

  // Broadcast to all connected FE UI clients
  const broadcast = (data: WebSocket.RawData) => {
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data)
      }
    }
  }

  const connectToAisStream = () => {
    const ws = new WebSocket("wss://stream.aisstream.io/v0/stream")

    ws.on("open", () => {
      log("info", "aisstream.connected", { traceId: "ws-proxy", tenantId: null, actorId: null, role: null }, {})
      const subscriptionMessage = {
        APIKey: aisstreamKey,
        BoundingBoxes: [[[-90, -180], [90, 180]]],
        FilterMessageTypes: ["PositionReport"],
      }
      ws.send(JSON.stringify(subscriptionMessage))
    })

    ws.on("message", (data) => {
      broadcast(data)
    })

    ws.on("error", (error) => {
      log("error", "aisstream.error", { traceId: "ws-proxy", tenantId: null, actorId: null, role: null }, { error: error.message })
    })

    ws.on("close", () => {
      log("warn", "aisstream.disconnected", { traceId: "ws-proxy", tenantId: null, actorId: null, role: null }, {})
      setTimeout(connectToAisStream, 3000)
    })

    aisSocket = ws
  }

  // Only open the 1 stream if we have frontend clients connected to prevent 429
  wss.on("connection", (client) => {
    log("info", "client.connected", { traceId: "ws-proxy", tenantId: null, actorId: null, role: null }, { connectedCount: wss.clients.size })
    
    if (!aisSocket || aisSocket.readyState !== WebSocket.OPEN) {
      connectToAisStream()
    }
    
    client.on("close", () => {
      if (wss.clients.size === 0 && aisSocket) {
        log("info", "aisstream.closing_idle", { traceId: "ws-proxy", tenantId: null, actorId: null, role: null }, {})
        aisSocket.close()
        aisSocket = null
      }
    })
  })
}
