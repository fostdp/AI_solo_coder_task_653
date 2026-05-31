import { useEffect } from 'react'
import { useSimulationStore } from '../store/useSimulationStore'
import SimulationCanvas from '../components/SimulationCanvas'
import { AScanDisplay } from '../components/AScanDisplay'
import { BScanDisplay } from '../components/BScanDisplay'
import { ControlPanel } from '../components/ControlPanel'
import { generateAScan, generateBScan } from '../lib/ultrasonicModel'

export default function Home() {
  const {
    params,
    isPlaying,
    simulationTime,
    setSimulationTime,
    aScanData,
    setAScanData,
    bScanData,
    setBScanData,
    detectionResult,
    compareAScan,
    gate,
    colorMap,
  } = useSimulationStore()

  useEffect(() => {
    const positions = Array.from({ length: 25 }, (_, i) => 40 + i * 5)
    const bScan = generateBScan(params, positions)
    setBScanData(bScan)
  }, [params.frequency, params.angle, params.defectX, params.defectY, params.defectSize, setBScanData])

  useEffect(() => {
    if (!isPlaying) return

    const interval = setInterval(() => {
      setSimulationTime((prev) => {
        const next = prev + 0.0000008
        if (next > 0.00008) {
          return 0
        }
        return next
      })
    }, 16)

    return () => clearInterval(interval)
  }, [isPlaying, setSimulationTime])

  useEffect(() => {
    const aScan = generateAScan(params)
    setAScanData(aScan)
  }, [params, setAScanData])

  const aScanPeaks = detectionResult?.defects || []

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white">
      <header className="p-4 border-b border-slate-700/50 backdrop-blur bg-slate-900/50">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">
              超声波无损检测模拟
            </h1>
            <p className="text-sm text-slate-400 mt-1">Ultrasonic NDT Simulation</p>
          </div>
          <div className="flex items-center gap-4 text-sm text-slate-400">
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${isPlaying ? 'bg-green-500 animate-pulse' : 'bg-slate-500'}`} />
              {isPlaying ? '运行中' : '已暂停'}
            </div>
            <div>仿真时间: {(simulationTime * 1e6).toFixed(1)} μs</div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4">
        <div className="flex gap-4">
          <div className="flex-1 space-y-4">
            <div className="bg-slate-800/50 backdrop-blur rounded-xl p-4 border border-slate-700/50">
              <h2 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-500" />
                声场仿真
              </h2>
              <SimulationCanvas width={700} height={400} />
              <div className="mt-4 flex items-center justify-between text-sm text-slate-500">
                <div className="flex gap-4 flex-wrap">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-1 bg-blue-400 rounded" />
                    <span>入射波</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-1 bg-orange-400 rounded" style={{ borderStyle: 'dashed' }} />
                    <span>反射波</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-full border-2 border-red-400 border-dashed" />
                    <span>缺陷</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-1 bg-yellow-500/50 rounded" />
                    <span>近场区</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-0.5 border-t border-dashed border-blue-400/50" />
                    <span>扩散角</span>
                  </div>
                </div>
                <div className="text-xs">声速: 5900 m/s (钢材)</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-800/50 backdrop-blur rounded-xl p-4 border border-slate-700/50">
                <h2 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-cyan-500" />
                  A扫信号
                  {compareAScan && (
                    <span className="text-xs font-normal text-orange-400 ml-2">（对比模式）</span>
                  )}
                </h2>
                <AScanDisplay
                  data={aScanData}
                  compareData={compareAScan || undefined}
                  peaks={aScanPeaks}
                  gate={gate}
                  width={338}
                  height={180}
                />
              </div>

              <div className="bg-slate-800/50 backdrop-blur rounded-xl p-4 border border-slate-700/50">
                <h2 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-green-500" />
                  B扫成像
                </h2>
                <BScanDisplay
                  data={bScanData}
                  defectRegions={[]}
                  width={338}
                  height={180}
                  colorMap={colorMap}
                />
              </div>
            </div>
          </div>

          <ControlPanel />
        </div>

        <footer className="mt-8 text-center text-xs text-slate-500 pb-4">
          <p>超声波无损检测模拟系统 | 基于声学物理模型的实时仿真</p>
          <p className="mt-1">包含声场扩散、近场振荡、缺陷散射的完整物理计算</p>
        </footer>
      </main>
    </div>
  )
}
