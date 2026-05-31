import { create } from 'zustand'
import { SimulationParams, DefectCandidate, DetectionResult } from '../lib/ultrasonicModel'

interface InspectionRecord {
  id: number
  record_name: string
  param_id: number
  snapshot_id: number
  detection_result: DetectionResult
  defect_count: number
  confidence: number
  status: string
  notes?: string
  created_at: string
  frequency: number
  angle: number
}

interface SimulationState {
  params: SimulationParams
  isPlaying: boolean
  simulationTime: number
  aScanData: { time: number; amplitude: number }[]
  bScanData: { position: number; time: number; amplitude: number }[][]
  currentParamId: number | null
  detectionResult: DetectionResult | null
  compareAScan: { time: number; amplitude: number }[] | null
  gate: { start: number; end: number; threshold: number }
  inspectionRecords: InspectionRecord[]
  selectedRecord: InspectionRecord | null
  autoDetectEnabled: boolean
  colorMap: 'jet' | 'viridis' | 'hot'

  setParams: (params: Partial<SimulationParams>) => void
  setPlaying: (playing: boolean) => void
  setSimulationTime: (time: number | ((prev: number) => number)) => void
  setAScanData: (data: { time: number; amplitude: number }[]) => void
  setBScanData: (data: { position: number; time: number; amplitude: number }[][]) => void
  setCurrentParamId: (id: number | null) => void
  setDetectionResult: (result: DetectionResult | null) => void
  setCompareAScan: (data: { time: number; amplitude: number }[] | null) => void
  setGate: (gate: { start: number; end: number; threshold: number }) => void
  setInspectionRecords: (records: InspectionRecord[]) => void
  setSelectedRecord: (record: InspectionRecord | null) => void
  setAutoDetectEnabled: (enabled: boolean) => void
  setColorMap: (map: 'jet' | 'viridis' | 'hot') => void
  resetSimulation: () => void
}

export const useSimulationStore = create<SimulationState>((set) => ({
  params: {
    frequency: 5.0,
    angle: 0.0,
    probeX: 50.0,
    specimenWidth: 200.0,
    specimenHeight: 100.0,
    defectX: 120.0,
    defectY: 50.0,
    defectSize: 10.0,
  },
  isPlaying: false,
  simulationTime: 0,
  aScanData: [],
  bScanData: [],
  currentParamId: null,
  detectionResult: null,
  compareAScan: null,
  gate: { start: 0.00001, end: 0.00008, threshold: 0.1 },
  inspectionRecords: [],
  selectedRecord: null,
  autoDetectEnabled: true,
  colorMap: 'jet',

  setParams: (newParams) =>
    set((state) => ({
      params: { ...state.params, ...newParams },
    })),

  setPlaying: (playing) => set({ isPlaying: playing }),

  setSimulationTime: (time) =>
    set((state) => ({
      simulationTime: typeof time === 'function' ? time(state.simulationTime) : time,
    })),

  setAScanData: (data) => set({ aScanData: data }),

  setBScanData: (data) => set({ bScanData: data }),

  setCurrentParamId: (id) => set({ currentParamId: id }),

  setDetectionResult: (result) => set({ detectionResult: result }),

  setCompareAScan: (data) => set({ compareAScan: data }),

  setGate: (gate) => set({ gate }),

  setInspectionRecords: (records) => set({ inspectionRecords: records }),

  setSelectedRecord: (record) => set({ selectedRecord: record }),

  setAutoDetectEnabled: (enabled) => set({ autoDetectEnabled: enabled }),

  setColorMap: (map) => set({ colorMap: map }),

  resetSimulation: () => set({ simulationTime: 0, isPlaying: false }),
}))
