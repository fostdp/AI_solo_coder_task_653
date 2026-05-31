export interface SimulationParams {
  frequency: number
  angle: number
  probeX: number
  specimenWidth: number
  specimenHeight: number
  defectX: number
  defectY: number
  defectSize: number
}

export interface Point {
  x: number
  y: number
}

const gaussian = (x: number, mean: number, sigma: number): number => {
  return Math.exp(-Math.pow(x - mean, 2) / (2 * Math.pow(sigma, 2)))
}

export class Medium {
  readonly soundSpeed: number
  readonly density: number
  readonly attenuationCoeff: number

  constructor(soundSpeed = 5900, density = 7800, attenuationCoeff = 0.001) {
    this.soundSpeed = soundSpeed
    this.density = density
    this.attenuationCoeff = attenuationCoeff
  }

  wavelength(frequency: number): number {
    return (this.soundSpeed / (frequency * 1e6)) * 1000
  }

  waveNumber(frequency: number): number {
    return (2 * Math.PI) / this.wavelength(frequency)
  }

  acousticImpedance(): number {
    return this.density * this.soundSpeed
  }

  travelTime(distanceMm: number): number {
    return distanceMm / (this.soundSpeed * 1000)
  }

  materialAttenuation(distanceMm: number, frequency: number): number {
    return Math.exp(-this.attenuationCoeff * distanceMm * (frequency / 5))
  }
}

export class Probe {
  readonly diameter: number
  readonly pulseCycles: number
  readonly medium: Medium

  constructor(diameter = 12, pulseCycles = 3, medium: Medium = new Medium()) {
    this.diameter = diameter
    this.pulseCycles = pulseCycles
    this.medium = medium
  }

  divergenceAngle(frequency: number): number {
    const wl = this.medium.wavelength(frequency)
    return Math.asin(Math.min(1, (1.22 * wl) / this.diameter))
  }

  nearFieldLength(frequency: number): number {
    return (this.diameter * this.diameter) / (4 * this.medium.wavelength(frequency))
  }

  pulseWidth(frequency: number): number {
    return (this.pulseCycles / frequency) * 1e-6
  }

  directivity(angle: number, frequency: number): number {
    const k = this.medium.waveNumber(frequency)
    const x = k * (this.diameter / 2) * Math.sin(angle)
    return x === 0 ? 1 : Math.abs((2 * Math.sin(x)) / x)
  }
}

export class AcousticField {
  readonly probe: Probe
  readonly medium: Medium

  constructor(probe: Probe = new Probe(), medium: Medium = probe.medium) {
    this.probe = probe
    this.medium = medium
  }

  axialPressure(distance: number, frequency: number): number {
    const nearField = this.probe.nearFieldLength(frequency)
    const k = this.medium.waveNumber(frequency)

    if (distance <= nearField * 1.5) {
      const normalizedDist = distance / nearField
      const oscillation = Math.sin(
        (k * this.probe.diameter * this.probe.diameter) / (8 * (distance + 0.001))
      )
      const envelope = 1 - Math.exp(-normalizedDist * 2)
      return 1.5 + 0.8 * oscillation * envelope
    }

    return nearField / distance
  }

  pressureAt(distance: number, frequency: number, angle: number = 0): number {
    const nearField = this.probe.nearFieldLength(frequency)
    let p: number

    if (distance <= nearField * 1.5) {
      const axial = this.axialPressure(distance, frequency)
      p = angle === 0 ? axial : axial * this.probe.directivity(angle, frequency)
    } else {
      p = (nearField / distance) * this.probe.directivity(angle, frequency)
    }

    return p * this.medium.materialAttenuation(distance, frequency)
  }

  beamWidthAtDepth(depth: number, frequency: number): number {
    const divAngle = this.probe.divergenceAngle(frequency)
    return 2 * depth * Math.tan(divAngle)
  }

  resolveBeamPath(
    probeX: number,
    angle: number,
    maxDepth: number,
    specimenHeight: number
  ): Point[] {
    const rad = (angle * Math.PI) / 180
    const path: Point[] = []
    for (let d = 0; d <= maxDepth; d += 1) {
      const x = probeX + Math.sin(rad) * d
      const y = Math.cos(rad) * d
      if (y <= specimenHeight) {
        path.push({ x, y })
      } else {
        break
      }
    }
    return path
  }

  resolveReflectedPath(params: SimulationParams): Point[] {
    const { probeX, angle, defectX, defectY } = params
    const rad = (angle * Math.PI) / 180
    const path: Point[] = []
    const dx = defectX - probeX
    const dy = defectY
    const dist = Math.sqrt(dx * dx + dy * dy)
    const defectAngle = Math.atan2(dx, dy)

    if (Math.abs(defectAngle - rad) < Math.PI / 4) {
      for (let d = 0; d <= dist; d += 1) {
        path.push({ x: probeX + Math.sin(rad) * d, y: Math.cos(rad) * d })
      }
      const reflectAngle = -rad
      for (let d = 0; d <= dist; d += 1) {
        const x = defectX + Math.sin(reflectAngle) * d
        const y = defectY - Math.cos(reflectAngle) * d
        if (y > 0) path.push({ x, y })
      }
    }
    return path
  }

  resolveWavefront(
    probeX: number,
    angle: number,
    time: number,
    specimenHeight: number,
    frequency: number
  ): Point[] {
    const rad = (angle * Math.PI) / 180
    const distance = this.medium.soundSpeed * time * 1000
    const divAngle = this.probe.divergenceAngle(frequency)
    const spread = Math.max(divAngle * 2, 0.3)
    const points: Point[] = []
    for (let a = rad - spread; a <= rad + spread; a += 0.03) {
      const x = probeX + Math.sin(a) * distance
      const y = Math.cos(a) * distance
      if (y > 0 && y < specimenHeight + 20) points.push({ x, y })
    }
    return points
  }

  resolveSoundField(
    probeX: number,
    angle: number,
    time: number,
    specimenHeight: number,
    frequency: number
  ): { points: Point[]; intensity: number[] } {
    const rad = (angle * Math.PI) / 180
    const distance = this.medium.soundSpeed * time * 1000
    const points: Point[] = []
    const intensity: number[] = []
    const divAngle = this.probe.divergenceAngle(frequency)
    const spread = Math.max(divAngle * 1.5, 0.2)
    const beamW = 2 * distance * Math.tan(spread)
    const step = Math.max(1, beamW / 30)

    for (let x = probeX - beamW / 2; x <= probeX + beamW / 2; x += step) {
      const relX = x - probeX
      const beamDist = Math.sqrt(relX * relX + distance * distance)
      const beamAngle = Math.atan2(relX, distance)
      const offAxis = Math.abs(beamAngle - rad)
      if (offAxis < spread) {
        const factor = 1 - offAxis / spread
        const p = this.pressureAt(beamDist, frequency, offAxis)
        const tx = probeX + Math.sin(rad) * distance + relX * 0.3
        const ty = Math.cos(rad) * distance
        if (ty > 0 && ty < specimenHeight + 30) {
          points.push({ x: tx, y: ty })
          intensity.push(factor * p * 0.5)
        }
      }
    }
    return { points, intensity }
  }
}

export class DefectScattering {
  readonly field: AcousticField

  constructor(field: AcousticField = new AcousticField()) {
    this.field = field
  }

  scatteringCrossSection(defectSize: number, frequency: number): number {
    const wl = this.field.medium.wavelength(frequency)
    const ka = (Math.PI * defectSize) / wl
    if (ka < 0.5) return Math.pow(ka, 4) * (4 / 9) * Math.pow(1 / (Math.PI), 2) * 0.1
    if (ka < Math.PI) return Math.pow(ka, 1.5) * 0.05
    return Math.min(1, ka * 0.0318)
  }

  echo(params: SimulationParams): {
    echoTime: number
    echoAmplitude: number
    echoWidth: number
    defectSizeEstimate: number
    snr: number
  } {
    const { probeX, angle, defectX, defectY, defectSize, frequency } = params
    const rad = (angle * Math.PI) / 180
    const dx = defectX - probeX
    const dy = defectY
    const pathDist = dx * Math.sin(rad) + dy * Math.cos(rad)
    const lateralDist = Math.abs(dx * Math.cos(rad) - dy * Math.sin(rad))
    const divAngle = this.field.probe.divergenceAngle(frequency)
    const bwAtDepth = 2 * pathDist * Math.tan(divAngle)
    const inBeam = lateralDist < bwAtDepth / 2 + defectSize / 2
    const distance = Math.max(pathDist, 0.1)
    const defectAngle = Math.atan2(dx, dy)
    const offAxis = Math.abs(defectAngle - rad)
    const echoTime = (2 * distance) / (this.field.medium.soundSpeed * 1000)
    const incidentP = this.field.pressureAt(distance, frequency, offAxis)
    const scs = this.scatteringCrossSection(defectSize, frequency)
    const angResp = Math.exp(-Math.pow(offAxis / divAngle, 2))
    const coverage = inBeam
      ? Math.max(0.1, 1 - lateralDist / (bwAtDepth / 2 + defectSize / 2))
      : 0.01
    const reflCoeff = 0.8 * angResp * coverage
    const echoAmplitude = Math.max(0.01, incidentP * reflCoeff * scs)
    const echoWidth = this.field.probe.pulseWidth(frequency)
    const noiseLevel = 0.02
    return {
      echoTime,
      echoAmplitude,
      echoWidth,
      defectSizeEstimate: defectSize,
      snr: echoAmplitude / noiseLevel,
    }
  }
}

export class SignalGenerator {
  readonly field: AcousticField
  readonly scattering: DefectScattering

  constructor(field: AcousticField = new AcousticField()) {
    this.field = field
    this.scattering = new DefectScattering(field)
  }

  generateAScan(
    params: SimulationParams,
    _currentTime: number = 0
  ): { time: number; amplitude: number }[] {
    const { frequency, specimenHeight, angle } = params
    const sampleRate = 100
    const maxTime = 100 / sampleRate
    const aScan: { time: number; amplitude: number }[] = []
    const defect = this.scattering.echo(params)
    const bwDist = specimenHeight / Math.cos((angle * Math.PI) / 180)
    const bwP = this.field.pressureAt(bwDist, frequency, 0)
    const bwAmp = bwP * 0.15
    const bwTime =
      (2 * specimenHeight * Math.cos((angle * Math.PI) / 180)) /
      (this.field.medium.soundSpeed * 1000)
    const bwWidth = this.field.probe.pulseWidth(frequency)

    for (let i = 0; i < sampleRate; i++) {
      const t = (i / sampleRate) * maxTime
      let amp = 0
      if (t < 0.005) amp += gaussian(t, 0.002, 0.001) * 1.0
      if (defect.echoAmplitude > 0.01)
        amp += gaussian(t, defect.echoTime, defect.echoWidth) * defect.echoAmplitude
      amp += gaussian(t, bwTime, bwWidth) * bwAmp
      amp += (Math.random() - 0.5) * 0.02
      aScan.push({ time: t, amplitude: amp })
    }
    return aScan
  }

  generateBScan(
    params: SimulationParams,
    positions: number[]
  ): { position: number; time: number; amplitude: number }[][] {
    return positions.map((pos) => {
      const local = { ...params, probeX: pos }
      return this.generateAScan(local).map((pt) => ({
        position: pos,
        time: pt.time,
        amplitude: pt.amplitude,
      }))
    })
  }
}

export interface QuantitativeAnalysis {
  defectDepth: number
  defectSize: number
  defectAmplitude: number
  signalToNoiseRatio: number
  nearFieldLength: number
  divergenceAngle: number
}

export interface DefectCandidate {
  index: number
  time: number
  amplitude: number
  depth: number
  width: number
  snr: number
  type: 'noise' | 'potential' | 'defect' | 'backwall'
}

export interface DetectionResult {
  defects: DefectCandidate[]
  noiseLevel: number
  threshold: number
  maxAmplitude: number
  totalDefects: number
  detectionConfidence: number
}

export class DefectDetector {
  readonly field: AcousticField
  readonly signalGen: SignalGenerator

  constructor(field: AcousticField = new AcousticField()) {
    this.field = field
    this.signalGen = new SignalGenerator(field)
  }

  detectPeaks(
    aScan: { time: number; amplitude: number }[],
    minSNR: number = 3.0,
    excludeInitial: number = 0.000005
  ): DefectCandidate[] {
    const noiseLevel = this.estimateNoise(aScan)
    const threshold = noiseLevel * minSNR
    const candidates: DefectCandidate[] = []

    for (let i = 1; i < aScan.length - 1; i++) {
      const pt = aScan[i]
      if (pt.time < excludeInitial) continue

      const isLocalMax =
        pt.amplitude > aScan[i - 1].amplitude && pt.amplitude > aScan[i + 1].amplitude

      if (isLocalMax && pt.amplitude > threshold) {
        const halfMax = pt.amplitude / 2
        let leftIdx = i
        let rightIdx = i

        while (leftIdx > 0 && aScan[leftIdx].amplitude > halfMax) leftIdx--
        while (rightIdx < aScan.length - 1 && aScan[rightIdx].amplitude > halfMax) rightIdx++

        const width = aScan[rightIdx].time - aScan[leftIdx].time
        const snr = pt.amplitude / Math.max(noiseLevel, 0.0001)
        const depth = (pt.time * this.field.medium.soundSpeed * 1000) / 2

        let type: DefectCandidate['type'] = 'potential'
        if (snr >= minSNR * 2) type = 'defect'
        else if (snr >= minSNR) type = 'potential'
        else type = 'noise'

        if (depth > 80) type = 'backwall'

        candidates.push({
          index: i,
          time: pt.time,
          amplitude: pt.amplitude,
          depth,
          width,
          snr,
          type,
        })
      }
    }

    return candidates.sort((a, b) => b.amplitude - a.amplitude)
  }

  estimateNoise(aScan: { time: number; amplitude: number }[]): number {
    const lateSegment = aScan.slice(Math.floor(aScan.length * 0.7))
    if (lateSegment.length === 0) return 0.02

    const amplitudes = lateSegment.map((p) => Math.abs(p.amplitude)).sort()
    const midIdx = Math.floor(amplitudes.length / 2)
    const median =
      amplitudes.length % 2
        ? amplitudes[midIdx]
        : (amplitudes[midIdx - 1] + amplitudes[midIdx]) / 2

    return Math.max(median * 1.4826, 0.01)
  }

  estimateDefectSize(
    amplitude: number,
    referenceAmplitude: number,
    frequency: number,
    depth: number
  ): number {
    const wl = this.field.medium.wavelength(frequency)
    const amplitudeRatio = amplitude / referenceAmplitude
    const baseSize = wl * 1.5
    const sizeFromAmplitude = baseSize * Math.sqrt(amplitudeRatio)
    const depthCorrection = 1 + depth / 100
    return sizeFromAmplitude * depthCorrection
  }

  autoDetect(params: SimulationParams): DetectionResult {
    const aScan = this.signalGen.generateAScan(params)
    const candidates = this.detectPeaks(aScan)
    const noiseLevel = this.estimateNoise(aScan)
    const threshold = noiseLevel * 3.0
    const maxAmplitude = Math.max(...aScan.map((p) => p.amplitude))

    const defects = candidates.filter((c) => c.type === 'defect')
    const totalDefects = defects.length

    const avgSNR = defects.length > 0
      ? defects.reduce((s, d) => s + d.snr, 0) / defects.length
      : 0
    const detectionConfidence = Math.min(1, Math.min(1, avgSNR / 20) + Math.min(1, totalDefects / 3))

    return {
      defects,
      noiseLevel,
      threshold,
      maxAmplitude,
      totalDefects,
      detectionConfidence,
    }
  }

  analyzeBScan(bScan: { position: number; time: number; amplitude: number }[][], threshold: number = 0.1): {
    defectMap: boolean[][]
    defectCount: number
    defectRegions: { x: number; y: number; w: number; h: number }[]
  } {
    const defectMap: boolean[][] = []
    const defectRegions: { x: number; y: number; w: number; h: number }[] = []
    let totalDefectPixels = 0

    for (let x = 0; x < bScan.length; x++) {
      defectMap[x] = []
      for (let y = 0; y < bScan[x].length; y++) {
        const isDefect = bScan[x][y].amplitude > threshold
        defectMap[x][y] = isDefect
        if (isDefect) totalDefectPixels++
      }
    }

    const visited = new Set<string>()
    for (let x = 0; x < bScan.length; x++) {
      for (let y = 0; y < bScan[x].length; y++) {
        const key = `${x},${y}`
        if (defectMap[x][y] && !visited.has(key)) {
          const region = this.floodFill(defectMap, x, y, visited)
          if (region.w * region.h > 4) {
            defectRegions.push(region)
          }
        }
      }
    }

    return { defectMap, defectCount: defectRegions.length, defectRegions }
  }

  private floodFill(map: boolean[][], startX: number, startY: number, visited: Set<string>): {
    x: number; y: number; w: number; h: number
  } {
    const stack = [[startX, startY]]
    let minX = startX, maxX = startX, minY = startY, maxY = startY

    while (stack.length > 0) {
      const [x, y] = stack.pop()!
      const key = `${x},${y}`
      if (visited.has(key) || x < 0 || y < 0 || x >= map.length || y >= map[x].length || !map[x][y]) continue

      visited.add(key)
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)

      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1])
    }

    return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 }
  }
}

const defaultField = new AcousticField()
export const defaultDetector = new DefectDetector(defaultField)

export function detectDefects(aScan: { time: number; amplitude: number }[]): DefectCandidate[] {
  return defaultDetector.detectPeaks(aScan)
}

export function autoDetectDefects(params: SimulationParams): DetectionResult {
  return defaultDetector.autoDetect(params)
}

export function calculateWavelength(frequency: number): number {
  return defaultField.medium.wavelength(frequency)
}

export function calculateDivergenceAngle(frequency: number): number {
  return defaultField.probe.divergenceAngle(frequency)
}

export function calculateNearFieldLength(frequency: number): number {
  return defaultField.probe.nearFieldLength(frequency)
}

export function calculateAcousticPressure(
  distance: number,
  frequency: number,
  angle: number = 0
): number {
  return defaultField.pressureAt(distance, frequency, angle)
}

export function calculateSoundField(
  probeX: number,
  angle: number,
  time: number,
  specimenHeight: number,
  frequency: number
): { points: Point[]; intensity: number[] } {
  return defaultField.resolveSoundField(probeX, angle, time, specimenHeight, frequency)
}

export function calculateDefectEcho(params: SimulationParams) {
  return new DefectScattering(defaultField).echo(params)
}

export function generateAScan(params: SimulationParams, currentTime: number = 0) {
  return new SignalGenerator(defaultField).generateAScan(params, currentTime)
}

export function generateBScan(params: SimulationParams, positions: number[]) {
  return new SignalGenerator(defaultField).generateBScan(params, positions)
}

export function calculateBeamPath(
  probeX: number,
  angle: number,
  maxDistance: number,
  specimenHeight: number
): Point[] {
  return defaultField.resolveBeamPath(probeX, angle, maxDistance, specimenHeight)
}

export function calculateReflectedPath(params: SimulationParams): Point[] {
  return defaultField.resolveReflectedPath(params)
}

export function getWavefrontPoints(
  probeX: number,
  angle: number,
  time: number,
  specimenHeight: number,
  frequency: number
): Point[] {
  return defaultField.resolveWavefront(probeX, angle, time, specimenHeight, frequency)
}

export function performQuantitativeAnalysis(params: SimulationParams): QuantitativeAnalysis {
  const defectEcho = calculateDefectEcho(params)
  return {
    defectDepth: params.defectY,
    defectSize: params.defectSize,
    defectAmplitude: defectEcho.echoAmplitude,
    signalToNoiseRatio: defectEcho.snr,
    nearFieldLength: defaultField.probe.nearFieldLength(params.frequency),
    divergenceAngle:
      defaultField.probe.divergenceAngle(params.frequency) * (180 / Math.PI),
  }
}
