// ─── AISstream WebSocket Connector (Engine 1) ─────────────────────────────
// Direct frontend WebSocket connection to AISstream.io.
// Transforms incoming AIS messages → Vessel format and integrates with
// the anomaly scoring engine + reconciler pipeline.

import type { AISStreamMessage } from "@/types/dual-engine"
import type { Vessel, VesselType, GeoPosition } from "@/types/vessel"

// ─── MID Flag Table (top maritime nations) ───────────────────────────────────

const MID_FLAGS: Record<string, string> = {
  "201": "AL", "202": "AD", "203": "AT", "204": "PT", "205": "BE",
  "206": "BY", "207": "BG", "208": "VA", "209": "CY", "210": "CY",
  "211": "DE", "212": "CY", "213": "GE", "214": "MD", "215": "MT",
  "216": "AM", "218": "DE", "219": "DK", "220": "DK", "224": "ES",
  "225": "ES", "226": "FR", "227": "FR", "228": "FR", "229": "MT",
  "230": "FI", "231": "FO", "232": "GB", "233": "GB", "234": "GB",
  "235": "GB", "236": "GI", "237": "GR", "238": "HR", "239": "GR",
  "240": "GR", "241": "GR", "242": "MA", "243": "HU", "244": "NL",
  "245": "NL", "246": "NL", "247": "IT", "248": "MT", "249": "MT",
  "250": "IE", "251": "IS", "252": "LI", "253": "LU", "254": "MC",
  "255": "PT", "256": "MT", "257": "NO", "258": "NO", "259": "NO",
  "261": "PL", "263": "PT", "264": "RO", "265": "SE", "266": "SE",
  "267": "SK", "268": "SM", "269": "CH", "270": "CZ", "271": "TR",
  "272": "UA", "273": "RU", "274": "MK", "275": "LV", "276": "EE",
  "277": "LT", "278": "SI", "279": "RS",
  "301": "AI", "303": "US", "304": "AG", "305": "AG", "306": "CW",
  "307": "AW", "308": "BS", "309": "BS", "310": "BM", "311": "BS",
  "312": "BZ", "314": "BB", "316": "CA", "319": "KY",
  "321": "CR", "323": "CU", "325": "DM", "327": "DO",
  "329": "GP", "330": "GD", "331": "GL", "332": "GT",
  "334": "HN", "336": "HT", "338": "US", "339": "JM",
  "341": "KN", "343": "LC", "345": "MX", "347": "MQ",
  "348": "MS", "350": "NI", "351": "PA", "352": "PA", "353": "PA",
  "354": "PA", "355": "PA", "356": "PA", "357": "PA",
  "358": "PR", "359": "SV", "361": "PM",
  "362": "TT", "364": "TC", "366": "US", "367": "US",
  "368": "US", "369": "US", "370": "PA", "371": "PA", "372": "PA", "373": "PA",
  "374": "PA", "375": "VC", "376": "VC", "377": "VC",
  "401": "AF", "403": "SA", "405": "BD", "408": "BH",
  "410": "BT", "412": "CN", "413": "CN", "414": "CN",
  "416": "TW", "417": "LK", "419": "IN", "422": "IR",
  "423": "AZ", "425": "IQ", "428": "IL", "431": "JP",
  "432": "JP", "434": "TM", "436": "KZ", "437": "UZ",
  "438": "JO", "440": "KR", "441": "KR", "443": "PS",
  "445": "KP", "447": "KW", "450": "LB", "451": "KG",
  "453": "MO", "455": "MV", "457": "MN", "459": "NP",
  "461": "OM", "463": "PK", "466": "QA", "468": "SY",
  "470": "AE", "471": "AE", "472": "TJ", "473": "YE",
  "475": "AF",
  "501": "FR", "503": "AU", "506": "MM", "508": "BN",
  "510": "FM", "511": "PW", "512": "NZ", "514": "KH",
  "515": "KH", "516": "CX", "518": "CK",
  "520": "FJ", "523": "CC", "525": "ID",
  "529": "KI", "531": "LA", "533": "MY",
  "536": "MP", "538": "MH", "540": "NC",
  "542": "NU", "544": "NR", "546": "FR",
  "548": "PH", "553": "PG", "555": "PN",
  "557": "SB", "559": "AS", "561": "WS",
  "563": "SG", "564": "SG", "565": "SG", "566": "SG",
  "567": "TH", "570": "TO", "572": "TV",
  "574": "VN", "576": "VU", "577": "VU", "578": "WF",
  "601": "ZA", "603": "AO", "605": "DZ",
  "607": "FR", "608": "IO", "609": "BI",
  "610": "BJ", "611": "BW", "612": "CF",
  "613": "CM", "615": "CG", "616": "KM",
  "617": "CV", "618": "FR", "619": "CI",
  "620": "KM", "621": "DJ", "622": "EG",
  "624": "ET", "625": "ER", "626": "GA",
  "627": "GH", "629": "GM", "630": "GW",
  "631": "GQ", "632": "GN", "633": "BF",
  "634": "KE", "635": "FR", "636": "LR",
  "637": "LR", "638": "SS", "642": "LY",
  "644": "LS", "645": "MU", "647": "MG",
  "649": "ML", "650": "MZ", "654": "MR",
  "655": "MW", "656": "NE", "657": "NG",
  "659": "NA", "660": "FR", "661": "RW",
  "662": "SD", "663": "SN", "664": "SC",
  "665": "SH", "666": "SO", "667": "SL",
  "668": "ST", "669": "SZ", "670": "TD",
  "671": "TG", "672": "TN", "674": "TZ",
  "675": "UG", "676": "CD", "677": "TZ",
  "678": "ZM", "679": "ZW",
}

/** Decodes the Maritime Identification Digits (first 3 digits of MMSI) to ISO country code. */
export function decodeMIDFlag(midPrefix: string): string {
  return MID_FLAGS[midPrefix] || "UN"
}

// ─── AIS Type Mapping ────────────────────────────────────────────────────────

const AIS_TYPE_MAP: Record<number, VesselType> = {
  30: "fishing",
  31: "fishing", 32: "fishing",
  60: "passenger", 61: "passenger", 62: "passenger", 63: "passenger",
  64: "passenger", 65: "passenger", 66: "passenger", 67: "passenger",
  68: "passenger", 69: "passenger",
  70: "cargo", 71: "cargo", 72: "cargo", 73: "cargo",
  74: "cargo", 75: "cargo", 76: "cargo", 77: "cargo",
  78: "cargo", 79: "cargo",
  80: "tanker", 81: "tanker", 82: "tanker", 83: "tanker",
  84: "tanker", 85: "tanker", 86: "tanker", 87: "tanker",
  88: "tanker", 89: "tanker",
  35: "military",
  55: "military",
}

/** Maps AIS numeric ship type to our VesselType enum. */
export function mapAISTypeToLabel(type: number): VesselType {
  return AIS_TYPE_MAP[type] || "other"
}

// ─── Message Transformer ─────────────────────────────────────────────────────

export interface PartialVesselUpdate {
  mmsi: string
  name?: string
  position?: GeoPosition
  heading?: number
  speed?: number
  course?: number
  lastSeen?: number
  aisStatus?: "active" | "dark"
  flag?: string
  vesselType?: VesselType
  callSign?: string
  destination?: string
}

/** Transforms an AISstream message into a partial vessel update. */
export function transformAISMessage(
  msg: AISStreamMessage,
): PartialVesselUpdate | null {
  const { MetaData, Message, MessageType } = msg
  if (!MetaData.MMSI) return null

  const mmsi = String(MetaData.MMSI)

  if (MessageType === "PositionReport" && Message.PositionReport) {
    const pr = Message.PositionReport
    return {
      mmsi,
      name: MetaData.ShipName?.trim() || `VESSEL-${mmsi}`,
      position: [MetaData.longitude, MetaData.latitude],
      heading: pr.TrueHeading === 511 ? pr.Cog : pr.TrueHeading,
      speed: pr.Sog,
      course: pr.Cog,
      lastSeen: new Date(MetaData.time_utc).getTime() || Date.now(),
      aisStatus: pr.NavigationalStatus === 15 ? "dark" : "active",
      flag: decodeMIDFlag(mmsi.slice(0, 3)),
    }
  }

  if (MessageType === "ShipStaticData" && Message.ShipStaticData) {
    const sd = Message.ShipStaticData
    return {
      mmsi,
      name: MetaData.ShipName?.trim() || undefined,
      vesselType: mapAISTypeToLabel(sd.Type),
      callSign: sd.CallSign?.trim() || undefined,
      destination: sd.Destination?.trim() || undefined,
      flag: decodeMIDFlag(mmsi.slice(0, 3)),
    }
  }

  return null
}

// ─── AISstream Connection Manager ────────────────────────────────────────────

export interface AISStreamCallbacks {
  onVesselUpdate: (update: PartialVesselUpdate) => void
  onStatusChange: (status: "live" | "reconnecting" | "offline") => void
}

export class AISStreamConnector {
  private ws: WebSocket | null = null
  private reconnectDelay = 1000
  private manualClose = false
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private apiKey: string
  private callbacks: AISStreamCallbacks

  constructor(apiKey: string, callbacks: AISStreamCallbacks) {
    this.apiKey = apiKey
    this.callbacks = callbacks
  }

  connect(): void {
    if (!this.apiKey) {
      console.warn("[AISstream] No API key — skipping connection")
      return
    }

    this.manualClose = false
    const ws = new WebSocket("wss://stream.aisstream.io/v0/stream")
    this.ws = ws

    ws.onopen = () => {
      console.log("[AISstream] Connected")
      this.callbacks.onStatusChange("live")
      this.reconnectDelay = 1000

      ws.send(
        JSON.stringify({
          APIkey: this.apiKey,
          BoundingBoxes: [[[-180, -90], [180, 90]]],
          FilterMessageTypes: ["PositionReport", "ShipStaticData"],
        }),
      )
    }

    ws.onmessage = (event: MessageEvent<string>) => {
      try {
        const msg = JSON.parse(event.data) as AISStreamMessage
        const update = transformAISMessage(msg)
        if (update) {
          this.callbacks.onVesselUpdate(update)
        }
      } catch {
        // Ignore malformed messages
      }
    }

    ws.onclose = () => {
      if (this.manualClose) return
      this.callbacks.onStatusChange("reconnecting")
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null
        this.connect()
      }, Math.min(this.reconnectDelay, 30_000))
      this.reconnectDelay = Math.min(this.reconnectDelay * 2, 30_000)
    }

    ws.onerror = () => {
      ws.close()
    }
  }

  disconnect(): void {
    this.manualClose = true
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    this.ws?.close()
    this.ws = null
    this.callbacks.onStatusChange("offline")
  }
}
