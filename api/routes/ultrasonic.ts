import express, { type Request, type Response } from 'express'
import {
  getParams,
  saveParams,
  saveSnapshot,
  getSnapshots,
  createInspectionRecord,
  getInspectionRecords,
  getInspectionRecordById,
  updateInspectionRecordStatus,
  deleteInspectionRecord,
  getInspectionStats,
} from '../db.js'

const router = express.Router()

interface SimulationParams {
  frequency: number
  angle: number
  probeX: number
  specimenWidth: number
  specimenHeight: number
  defectX: number
  defectY: number
  defectSize: number
}

function autoDetectDefectsServer(params: SimulationParams): {
  defects: Array<{
    index: number
    time: number
    amplitude: number
    depth: number
    width: number
    snr: number
    type: 'noise' | 'potential' | 'defect' | 'backwall'
  }>
  noiseLevel: number
  threshold: number
  maxAmplitude: number
  totalDefects: number
  detectionConfidence: number
} {
  const { probeX, angle, defectX, defectY, defectSize, frequency } = params
  const angleRad = (angle * Math.PI) / 180
  const dx = defectX - probeX
  const dy = defectY
  const pathDist = dx * Math.sin(angleRad) + dy * Math.cos(angleRad)
  const lateralDist = Math.abs(dx * Math.cos(angleRad) - dy * Math.sin(angleRad))

  const soundSpeed = 5900
  const probeDiameter = 12
  const wavelength = (soundSpeed / (frequency * 1e6)) * 1000
  const divergenceAngle = Math.asin(Math.min(1, (1.22 * wavelength) / probeDiameter))
  const bwAtDepth = 2 * pathDist * Math.tan(divergenceAngle)
  const inBeam = lateralDist < bwAtDepth / 2 + defectSize / 2

  const distance = Math.max(pathDist, 0.1)
  const echoTime = (2 * distance) / (soundSpeed * 1000)

  const nearField = (probeDiameter * probeDiameter) / (4 * wavelength)
  let incidentP: number
  if (distance <= nearField * 1.5) {
    const k = (2 * Math.PI) / wavelength
    const normalizedDist = distance / nearField
    const oscillation = Math.sin(
      (k * probeDiameter * probeDiameter) / (8 * (distance + 0.001))
    )
    const envelope = 1 - Math.exp(-normalizedDist * 2)
    incidentP = 1.5 + 0.8 * oscillation * envelope
  } else {
    incidentP = nearField / distance
  }
  const attenuation = Math.exp(-0.001 * distance * (frequency / 5))
  incidentP *= attenuation

  const ka = (Math.PI * defectSize) / wavelength
  let scs: number
  if (ka < 0.5) scs = Math.pow(ka, 4) * (4 / 9) * Math.pow(1 / Math.PI, 2) * 0.1
  else if (ka < Math.PI) scs = Math.pow(ka, 1.5) * 0.05
  else scs = Math.min(1, ka * 0.0318)

  const defectAngle = Math.atan2(dx, dy)
  const offAxis = Math.abs(defectAngle - angleRad)
  const angResp = Math.exp(-Math.pow(offAxis / divergenceAngle, 2))
  const coverage = inBeam
    ? Math.max(0.1, 1 - lateralDist / (bwAtDepth / 2 + defectSize / 2))
    : 0.01
  const reflCoeff = 0.8 * angResp * coverage
  const echoAmplitude = Math.max(0.01, incidentP * reflCoeff * scs)

  const noiseLevel = 0.02
  const threshold = noiseLevel * 3
  const snr = echoAmplitude / noiseLevel

  const isDefect = snr >= 6
  const isPotential = snr >= 3 && snr < 6

  return {
    defects: [
      {
        index: Math.round((echoTime * 1000) % 100),
        time: echoTime,
        amplitude: echoAmplitude,
        depth: defectY,
        width: 0.0000003 / frequency,
        snr,
        type: isDefect ? 'defect' : isPotential ? 'potential' : 'noise',
      },
    ],
    noiseLevel,
    threshold,
    maxAmplitude: echoAmplitude,
    totalDefects: isDefect ? 1 : 0,
    detectionConfidence: Math.min(1, Math.min(1, snr / 20) + 0.3),
  }
}

router.get('/params', (req: Request, res: Response) => {
  try {
    const params = getParams()
    res.json({
      success: true,
      data: params
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to get parameters'
    })
  }
})

router.post('/params', (req: Request, res: Response) => {
  try {
    const { frequency, angle, probe_x, specimen_width, specimen_height, defect_x, defect_y, defect_size } = req.body
    const paramId = saveParams({
      frequency,
      angle,
      probe_x,
      specimen_width,
      specimen_height,
      defect_x,
      defect_y,
      defect_size
    })
    res.json({
      success: true,
      data: { id: paramId }
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to save parameters'
    })
  }
})

router.post('/snapshot', (req: Request, res: Response) => {
  try {
    const { 
      param_id, 
      a_scan_data, 
      b_scan_data,
      defect_depth,
      defect_size,
      defect_amplitude,
      signal_to_noise_ratio,
      near_field_length,
      divergence_angle,
      echo_time,
      echo_width
    } = req.body
    
    const snapshotId = saveSnapshot({
      param_id,
      a_scan_data: JSON.stringify(a_scan_data),
      b_scan_data: JSON.stringify(b_scan_data),
      defect_depth,
      defect_size,
      defect_amplitude,
      signal_to_noise_ratio,
      near_field_length,
      divergence_angle,
      echo_time,
      echo_width
    })
    
    res.json({
      success: true,
      data: { id: snapshotId }
    })
  } catch (error) {
    console.error('Error saving snapshot:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to save snapshot',
      details: error instanceof Error ? error.message : String(error)
    })
  }
})

router.get('/snapshots', (req: Request, res: Response) => {
  try {
    const limit = Number(req.query.limit) || 10
    const snapshots = getSnapshots(limit)
    const parsedSnapshots = snapshots.map((s: any) => ({
      ...s,
      a_scan_data: JSON.parse(s.a_scan_data),
      b_scan_data: JSON.parse(s.b_scan_data),
    }))
    res.json({
      success: true,
      data: parsedSnapshots,
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to get snapshots',
    })
  }
})


router.post('/detect', (req: Request, res: Response) => {
  try {
    const params = req.body as SimulationParams
    const result = autoDetectDefectsServer(params)

    res.json({
      success: true,
      data: result,
    })
  } catch (error) {
    console.error('Error detecting defects:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to detect defects',
      details: error instanceof Error ? error.message : String(error),
    })
  }
})

router.post('/records', (req: Request, res: Response) => {
  try {
    const { record_name, param_id, snapshot_id, detection_result, defect_count, confidence, status, notes } = req.body

    const recordId = createInspectionRecord({
      record_name,
      param_id,
      snapshot_id,
      detection_result: JSON.stringify(detection_result),
      defect_count,
      confidence,
      status,
      notes,
    })

    res.json({
      success: true,
      data: { id: recordId },
    })
  } catch (error) {
    console.error('Error creating record:', error)
    res.status(500).json({
      success: false,
      error: 'Failed to create inspection record',
      details: error instanceof Error ? error.message : String(error),
    })
  }
})

router.get('/records', (req: Request, res: Response) => {
  try {
    const limit = Number(req.query.limit) || 20
    const records = getInspectionRecords(limit)
    const parsedRecords = records.map((r: any) => ({
      ...r,
      detection_result: JSON.parse(r.detection_result),
    }))
    res.json({
      success: true,
      data: parsedRecords,
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to get records',
    })
  }
})

router.get('/records/:id', (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id)
    const record = getInspectionRecordById(id)
    if (!record) {
      res.status(404).json({
        success: false,
        error: 'Record not found',
      })
      return
    }
    res.json({
      success: true,
      data: {
        ...record,
        detection_result: JSON.parse((record as any).detection_result),
      },
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to get record',
    })
  }
})

router.patch('/records/:id/status', (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id)
    const { status, notes } = req.body
    const updated = updateInspectionRecordStatus(id, status, notes)
    res.json({
      success: updated,
      data: { updated },
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to update record',
    })
  }
})

router.delete('/records/:id', (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id)
    const deleted = deleteInspectionRecord(id)
    res.json({
      success: deleted,
      data: { deleted },
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to delete record',
    })
  }
})

router.get('/stats', (req: Request, res: Response) => {
  try {
    const stats = getInspectionStats()
    res.json({
      success: true,
      data: {
        total: stats.total || 0,
        withDefects: stats.withDefects || 0,
        avgConfidence: stats.avgConfidence || 0,
        passRate: stats.passRate || 0,
      },
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to get stats',
    })
  }
})

export default router
