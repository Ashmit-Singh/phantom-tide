import type { Map as MapboxMap } from "mapbox-gl"

const ICON_SIZE = 40
const ICON_ID_PATTERN = /^(cargo|tanker|fishing|naval)-(normal|degraded|dark)-(\d{1,3})$/

interface StyleImageMissingEvent {
  id: string
}

function getStatusColor(status: string) {
  switch (status) {
    case "dark":
      return "#E24B4A"
    case "degraded":
      return "#EF9F27"
    default:
      return "#1D9E75"
  }
}

function buildShapePath(ctx: CanvasRenderingContext2D, type: string) {
  switch (type) {
    case "tanker":
      ctx.ellipse(0, 0, 7, 14, 0, 0, Math.PI * 2)
      break
    case "fishing":
      ctx.moveTo(0, -14)
      ctx.lineTo(11, 10)
      ctx.lineTo(-11, 10)
      ctx.closePath()
      break
    case "naval":
      ctx.moveTo(0, -14)
      ctx.lineTo(10, 0)
      ctx.lineTo(0, 14)
      ctx.lineTo(-10, 0)
      ctx.closePath()
      break
    default:
      ctx.roundRect(-8, -14, 16, 28, 3)
      break
  }
}

function paintCrosshatch(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.strokeStyle = "rgba(255,255,255,0.36)"
  ctx.lineWidth = 1

  for (let offset = -18; offset <= 18; offset += 4) {
    ctx.beginPath()
    ctx.moveTo(offset, -18)
    ctx.lineTo(offset + 18, 18)
    ctx.stroke()
  }

  ctx.restore()
}

function renderVesselImage(type: string, status: string, heading: number) {
  const canvas = document.createElement("canvas")
  canvas.width = ICON_SIZE
  canvas.height = ICON_SIZE

  const ctx = canvas.getContext("2d")
  if (!ctx) {
    return null
  }

  ctx.clearRect(0, 0, ICON_SIZE, ICON_SIZE)
  ctx.translate(ICON_SIZE / 2, ICON_SIZE / 2)
  ctx.rotate((heading * Math.PI) / 180)

  ctx.beginPath()
  buildShapePath(ctx, type)
  ctx.fillStyle = getStatusColor(status)
  ctx.fill()

  if (status === "dark") {
    ctx.save()
    ctx.clip()
    paintCrosshatch(ctx)
    ctx.restore()
  }

  ctx.lineWidth = 2
  ctx.strokeStyle = "rgba(255,255,255,0.88)"
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(0, -16)
  ctx.lineTo(0, -7)
  ctx.strokeStyle = "rgba(255,255,255,0.95)"
  ctx.lineWidth = 2
  ctx.stroke()

  return ctx.getImageData(0, 0, ICON_SIZE, ICON_SIZE)
}

function onStyleImageMissing(map: MapboxMap, event: StyleImageMissingEvent) {
  const match = event.id.match(ICON_ID_PATTERN)
  if (!match || map.hasImage(event.id)) {
    return
  }

  const [, vesselType, vesselStatus, headingValue] = match
  const imageData = renderVesselImage(vesselType, vesselStatus, Number(headingValue))

  if (imageData) {
    map.addImage(event.id, imageData, { pixelRatio: 2 })
  }
}

export function registerVesselIconFactory(map: MapboxMap) {
  const handler = (event: StyleImageMissingEvent) => onStyleImageMissing(map, event)
  map.on("styleimagemissing", handler)

  return () => {
    map.off("styleimagemissing", handler)
  }
}
