import { useEffect, useRef } from 'react'
import { useSimulationStore } from '../store/useSimulationStore'
import {
  getWavefrontPoints,
  calculateBeamPath,
  calculateReflectedPath,
  calculateNearFieldLength,
  calculateDivergenceAngle,
} from '../lib/ultrasonicModel'

interface SimulationCanvasProps {
  width?: number
  height?: number
}

export default function SimulationCanvas({ width = 700, height = 400 }: SimulationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { params, simulationTime } = useSimulationStore()

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const dpr = window.devicePixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr

    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.scale(dpr, dpr)

    const scale = 3
    const offsetX = 50
    const offsetY = 80

    ctx.fillStyle = '#0a0a1a'
    ctx.fillRect(0, 0, width, height)

    ctx.strokeStyle = '#1a1a3a'
    ctx.lineWidth = 0.5
    for (let x = 0; x < width; x += 20) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }
    for (let y = 0; y < height; y += 20) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
    }

    const specX1 = offsetX
    const specY1 = offsetY
    const specX2 = offsetX + params.specimenWidth * scale
    const specY2 = offsetY + params.specimenHeight * scale

    const specimenGradient = ctx.createLinearGradient(specX1, specY1, specX1, specY2)
    specimenGradient.addColorStop(0, '#2a4a6a')
    specimenGradient.addColorStop(1, '#1a2a4a')

    ctx.fillStyle = specimenGradient
    ctx.fillRect(specX1, specY1, params.specimenWidth * scale, params.specimenHeight * scale)

    ctx.strokeStyle = '#4a7a9a'
    ctx.lineWidth = 2
    ctx.strokeRect(specX1, specY1, params.specimenWidth * scale, params.specimenHeight * scale)

    const nearField = calculateNearFieldLength(params.frequency)
    const divergenceAngle = calculateDivergenceAngle(params.frequency)

    ctx.fillStyle = 'rgba(255, 200, 100, 0.08)'
    ctx.fillRect(specX1, specY1, params.specimenWidth * scale, nearField * scale)

    ctx.strokeStyle = 'rgba(255, 200, 100, 0.4)'
    ctx.lineWidth = 1
    ctx.setLineDash([5, 5])
    ctx.beginPath()
    ctx.moveTo(specX1, specY1 + nearField * scale)
    ctx.lineTo(specX2, specY1 + nearField * scale)
    ctx.stroke()
    ctx.setLineDash([])

    const probeScreenX = offsetX + params.probeX * scale
    const probeScreenY = specY1 - 10

    const angleRad = (params.angle * Math.PI) / 180
    const beamLength = params.specimenHeight * 1.5
    const beamLeftAngle = angleRad - divergenceAngle
    const beamRightAngle = angleRad + divergenceAngle

    ctx.strokeStyle = 'rgba(100, 200, 255, 0.25)'
    ctx.lineWidth = 1
    ctx.setLineDash([2, 4])
    ctx.beginPath()
    ctx.moveTo(probeScreenX, probeScreenY + 10)
    ctx.lineTo(
      probeScreenX + Math.sin(beamLeftAngle) * beamLength * scale,
      probeScreenY + 10 + Math.cos(beamLeftAngle) * beamLength * scale
    )
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(probeScreenX, probeScreenY + 10)
    ctx.lineTo(
      probeScreenX + Math.sin(beamRightAngle) * beamLength * scale,
      probeScreenY + 10 + Math.cos(beamRightAngle) * beamLength * scale
    )
    ctx.stroke()
    ctx.setLineDash([])

    const probeGradient = ctx.createLinearGradient(probeScreenX - 20, probeScreenY, probeScreenX + 20, probeScreenY)
    probeGradient.addColorStop(0, '#3a5a8a')
    probeGradient.addColorStop(0.5, '#5a8aba')
    probeGradient.addColorStop(1, '#3a5a8a')

    ctx.fillStyle = probeGradient
    ctx.fillRect(probeScreenX - 20, probeScreenY, 40, 15)
    ctx.strokeStyle = '#7a9aca'
    ctx.lineWidth = 1
    ctx.strokeRect(probeScreenX - 20, probeScreenY, 40, 15)

    ctx.fillStyle = '#4ac4ff'
    ctx.fillRect(probeScreenX - 12, probeScreenY + 13, 24, 5)

    const defectScreenX = offsetX + params.defectX * scale
    const defectScreenY = offsetY + params.defectY * scale
    const defectRadius = params.defectSize * scale * 0.5

    const defectGradient = ctx.createRadialGradient(
      defectScreenX,
      defectScreenY,
      0,
      defectScreenX,
      defectScreenY,
      defectRadius
    )
    defectGradient.addColorStop(0, 'rgba(255, 100, 100, 0.8)')
    defectGradient.addColorStop(1, 'rgba(255, 50, 50, 0.2)')

    ctx.fillStyle = defectGradient
    ctx.beginPath()
    ctx.arc(defectScreenX, defectScreenY, defectRadius, 0, Math.PI * 2)
    ctx.fill()

    ctx.strokeStyle = '#ff6666'
    ctx.lineWidth = 2
    ctx.setLineDash([3, 3])
    ctx.beginPath()
    ctx.arc(defectScreenX, defectScreenY, defectRadius, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])

    const wavefronts = []
    for (let i = 0; i < 4; i++) {
      const t = simulationTime - i * 0.000012
      if (t > 0) {
        wavefronts.push({ time: t, alpha: 1 - i * 0.25 })
      }
    }

    wavefronts.forEach(({ time, alpha }) => {
      const points = getWavefrontPoints(
        params.probeX,
        params.angle,
        time,
        params.specimenHeight,
        params.frequency
      )

      if (points.length > 0) {
        ctx.strokeStyle = `rgba(74, 196, 255, ${alpha})`
        ctx.lineWidth = 2
        ctx.beginPath()
        points.forEach((p, i) => {
          const sx = offsetX + p.x * scale
          const sy = offsetY + p.y * scale
          if (i === 0) ctx.moveTo(sx, sy)
          else ctx.lineTo(sx, sy)
        })
        ctx.stroke()
      }
    })

    const reflectedPath = calculateReflectedPath(params)
    if (reflectedPath.length > 0) {
      ctx.strokeStyle = 'rgba(255, 150, 50, 0.6)'
      ctx.lineWidth = 2
      ctx.setLineDash([8, 4])
      ctx.beginPath()
      reflectedPath.forEach((p, i) => {
        const sx = offsetX + p.x * scale
        const sy = offsetY + p.y * scale
        if (i === 0) ctx.moveTo(sx, sy)
        else ctx.lineTo(sx, sy)
      })
      ctx.stroke()
      ctx.setLineDash([])
    }

    ctx.fillStyle = '#8899aa'
    ctx.font = '11px system-ui'
    ctx.textAlign = 'left'

    ctx.fillText('试件顶部', specX1 + 5, specY1 - 20)

    ctx.fillStyle = '#667788'
    ctx.font = '10px system-ui'
    for (let d = 0; d <= params.specimenHeight; d += 20) {
      ctx.fillText(`${d}mm`, specX1 - 40, specY1 + d * scale + 4)
    }
    for (let w = 0; w <= params.specimenWidth; w += 50) {
      ctx.fillText(`${w}mm`, specX1 + w * scale - 10, specY2 + 20)
    }

    ctx.fillStyle = '#8899aa'
    ctx.font = '11px system-ui'
    ctx.textAlign = 'right'
    ctx.fillText(`时间: ${(simulationTime * 1e6).toFixed(1)} μs`, width - 15, 25)
    ctx.fillText(`频率: ${params.frequency.toFixed(1)} MHz`, width - 15, 42)
    ctx.fillText(`角度: ${params.angle.toFixed(1)}°`, width - 15, 59)

    ctx.fillStyle = '#ffcc66'
    ctx.fillText(`近场: ${nearField.toFixed(1)} mm`, width - 15, 78)
    ctx.fillStyle = '#88ccff'
    ctx.fillText(`扩散角: ${(divergenceAngle * 180 / Math.PI).toFixed(1)}°`, width - 15, 95)
  }, [params, simulationTime, width, height])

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
