import { useEffect, useRef } from 'react'
import { DefectCandidate } from '../lib/ultrasonicModel'

interface AScanDisplayProps {
  data: { time: number; amplitude: number }[]
  compareData?: { time: number; amplitude: number }[]
  peaks?: DefectCandidate[]
  gate?: { start: number; end: number; threshold: number }
  width?: number
  height?: number
}

export function AScanDisplay({
  data,
  compareData,
  peaks = [],
  gate,
  width = 400,
  height = 200,
}: AScanDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.scale(dpr, dpr)

    ctx.fillStyle = '#1a1a2e'
    ctx.fillRect(0, 0, width, height)

    ctx.strokeStyle = '#2a2a4e'
    ctx.lineWidth = 0.5
    for (let i = 0; i <= 10; i++) {
      const x = (i / 10) * width
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }
    for (let i = -5; i <= 5; i++) {
      const y = height / 2 - (i / 10) * height
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
    }

    ctx.strokeStyle = '#4a90d9'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, height / 2)

    const maxTime = data.length > 0 ? data[data.length - 1].time : 0.0001
    const xScale = width / maxTime
    const yScale = height / 2.2

    data.forEach((point, i) => {
      const x = point.time * xScale
      const y = height / 2 - point.amplitude * yScale
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.stroke()

    if (compareData && compareData.length > 0) {
      ctx.strokeStyle = 'rgba(255, 165, 0, 0.6)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      compareData.forEach((point, i) => {
        const x = point.time * xScale
        const y = height / 2 - point.amplitude * yScale
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      })
      ctx.stroke()
    }

    if (gate) {
      const gateStartX = gate.start * xScale
      const gateEndX = gate.end * xScale
      const gateY = height / 2 - gate.threshold * yScale

      ctx.fillStyle = 'rgba(0, 255, 100, 0.1)'
      ctx.fillRect(gateStartX, gateY, gateEndX - gateStartX, height / 2 - gateY + 5)

      ctx.strokeStyle = '#00ff64'
      ctx.lineWidth = 1
      ctx.setLineDash([5, 3])
      ctx.beginPath()
      ctx.moveTo(gateStartX, 0)
      ctx.lineTo(gateStartX, height)
      ctx.moveTo(gateEndX, 0)
      ctx.lineTo(gateEndX, height)
      ctx.moveTo(gateStartX, gateY)
      ctx.lineTo(gateEndX, gateY)
      ctx.stroke()
      ctx.setLineDash([])
    }

    peaks.forEach((peak) => {
      const x = peak.time * xScale
      const y = height / 2 - peak.amplitude * yScale

      let markerColor = '#ffaa00'
      if (peak.type === 'defect') markerColor = '#ff4444'
      else if (peak.type === 'backwall') markerColor = '#44ff44'
      else if (peak.type === 'noise') markerColor = '#666666'

      ctx.fillStyle = markerColor
      ctx.beginPath()
      ctx.arc(x, y, 6, 0, Math.PI * 2)
      ctx.fill()

      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 1
      ctx.stroke()

      ctx.fillStyle = markerColor
      ctx.font = '10px system-ui'
      ctx.textAlign = 'center'
      ctx.fillText(`${(peak.amplitude * 100).toFixed(0)}%`, x, y - 12)
    })

    ctx.strokeStyle = '#00ff88'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, height / 2)
    ctx.lineTo(width, height / 2)
    ctx.stroke()

    ctx.fillStyle = '#888888'
    ctx.font = '11px system-ui'
    ctx.textAlign = 'left'
    ctx.fillText(`时间: ${(maxTime * 1e6).toFixed(0)} μs`, 10, height - 8)
    ctx.textAlign = 'right'
    ctx.fillText(`幅值: ${(Math.max(...data.map((d) => d.amplitude)) * 100).toFixed(0)}%`, width - 10, 18)

    if (peaks.length > 0) {
      ctx.fillStyle = '#ff4444'
      ctx.textAlign = 'left'
      ctx.fillText(`缺陷: ${peaks.filter((p) => p.type === 'defect').length}`, 10, 18)
    }
  }, [data, compareData, peaks, gate, width, height])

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
