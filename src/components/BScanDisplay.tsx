import { useEffect, useRef } from 'react'

interface BScanData {
  position: number
  time: number
  amplitude: number
}

interface BScanDisplayProps {
  data: BScanData[][]
  defectRegions?: { x: number; y: number; w: number; h: number }[]
  width?: number
  height?: number
  colorMap?: 'jet' | 'viridis' | 'hot'
}

function jetColor(value: number): string {
  const fourValue = 4 * value
  const r = Math.min(255, Math.max(0, Math.round(Math.min(fourValue - 1.5, -fourValue + 4.5) * 255)))
  const g = Math.min(255, Math.max(0, Math.round(Math.min(fourValue - 0.5, -fourValue + 3.5) * 255)))
  const b = Math.min(255, Math.max(0, Math.round(Math.min(fourValue + 0.5, -fourValue + 2.5) * 255)))
  return `rgb(${r},${g},${b})`
}

function viridisColor(value: number): string {
  const colors = [
    [68, 1, 84],
    [72, 35, 116],
    [64, 67, 135],
    [52, 94, 141],
    [41, 120, 142],
    [32, 144, 140],
    [34, 167, 132],
    [68, 190, 112],
    [121, 209, 81],
    [189, 222, 38],
    [253, 231, 37],
  ]
  const idx = Math.min(colors.length - 1, Math.floor(value * colors.length))
  const [r, g, b] = colors[idx]
  return `rgb(${r},${g},${b})`
}

function hotColor(value: number): string {
  const r = Math.min(255, Math.round(value * 3 * 255))
  const g = Math.min(255, Math.round(Math.max(0, (value - 0.33) * 3 * 255)))
  const b = Math.min(255, Math.round(Math.max(0, (value - 0.67) * 3 * 255)))
  return `rgb(${r},${g},${b})`
}

export function BScanDisplay({
  data,
  defectRegions = [],
  width = 500,
  height = 200,
  colorMap = 'jet',
}: BScanDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || data.length === 0) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.scale(dpr, dpr)

    ctx.fillStyle = '#0a0a1e'
    ctx.fillRect(0, 0, width, height)

    const positions = data.length
    const timeSteps = data[0].length
    const pixelWidth = width / positions
    const pixelHeight = height / timeSteps

    const colorFn = colorMap === 'jet' ? jetColor : colorMap === 'viridis' ? viridisColor : hotColor

    for (let x = 0; x < positions; x++) {
      for (let y = 0; y < timeSteps; y++) {
        const amplitude = data[x][y].amplitude
        const normalizedAmp = Math.min(1, Math.max(0, amplitude + 0.5))

        ctx.fillStyle = colorFn(normalizedAmp)
        ctx.fillRect(x * pixelWidth, y * pixelHeight, pixelWidth + 0.5, pixelHeight + 0.5)
      }
    }

    defectRegions.forEach((region) => {
      const rx = (region.x / positions) * width
      const ry = (region.y / timeSteps) * height
      const rw = (region.w / positions) * width
      const rh = (region.h / timeSteps) * height

      ctx.strokeStyle = '#ff0000'
      ctx.lineWidth = 2
      ctx.setLineDash([])
      ctx.strokeRect(rx, ry, rw, rh)

      ctx.fillStyle = 'rgba(255, 0, 0, 0.15)'
      ctx.fillRect(rx, ry, rw, rh)

      ctx.fillStyle = '#ff0000'
      ctx.font = 'bold 10px system-ui'
      ctx.fillText(`缺陷`, rx + 4, ry + 14)
    })

    ctx.strokeStyle = 'rgba(100, 100, 150, 0.3)'
    ctx.lineWidth = 0.5
    for (let i = 0; i <= 5; i++) {
      const x = (i / 5) * width
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }
    for (let i = 0; i <= 4; i++) {
      const y = (i / 4) * height
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
    }

    ctx.fillStyle = '#888888'
    ctx.font = '10px system-ui'
    ctx.textAlign = 'left'
    ctx.fillText('位置 (mm)', 8, height - 8)
    ctx.textAlign = 'right'
    ctx.save()
    ctx.translate(width - 8, 20)
    ctx.rotate(-Math.PI / 2)
    ctx.fillText('深度 (μs)', 0, 0)
    ctx.restore()

    const gradient = ctx.createLinearGradient(0, 0, 120, 0)
    for (let i = 0; i <= 1; i += 0.05) {
      gradient.addColorStop(i, colorFn(i))
    }

    ctx.fillStyle = gradient
    ctx.fillRect(width - 130, 10, 120, 12)

    ctx.strokeStyle = '#666666'
    ctx.lineWidth = 1
    ctx.strokeRect(width - 130, 10, 120, 12)

    ctx.fillStyle = '#888888'
    ctx.font = '9px system-ui'
    ctx.textAlign = 'left'
    ctx.fillText('弱', width - 130, 35)
    ctx.textAlign = 'right'
    ctx.fillText('强', width - 10, 35)
  }, [data, defectRegions, width, height, colorMap])

  return (
    <canvas
      ref={canvasRef}
      style={{
        width,
        height,
        borderRadius: '8px',
        border: '1px solid #3a3a5e',
      }}
    />
  )
}
