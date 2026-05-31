import { Play, Pause, RotateCcw, Save, Zap, History, Eye, Trash2, Check, X } from 'lucide-react'
import { useSimulationStore } from '../store/useSimulationStore'
import { useState, useMemo, useEffect } from 'react'
import {
  performQuantitativeAnalysis,
  calculateDefectEcho,
  autoDetectDefects,
  generateAScan,
} from '../lib/ultrasonicModel'

export function ControlPanel() {
  const {
    params,
    setParams,
    isPlaying,
    setPlaying,
    resetSimulation,
    setAScanData,
    setBScanData,
    setCurrentParamId,
    setDetectionResult,
    detectionResult,
    setCompareAScan,
    gate,
    setGate,
    inspectionRecords,
    setInspectionRecords,
    selectedRecord,
    setSelectedRecord,
    autoDetectEnabled,
    setAutoDetectEnabled,
    colorMap,
    setColorMap,
  } = useSimulationStore()

  const [saveStatus, setSaveStatus] = useState<string>('')
  const [activeTab, setActiveTab] = useState<'params' | 'records' | 'compare'>('params')

  const quantitativeAnalysis = useMemo(() => {
    return performQuantitativeAnalysis(params)
  }, [params])

  const defectEcho = useMemo(() => {
    return calculateDefectEcho(params)
  }, [params])

  useEffect(() => {
    if (autoDetectEnabled) {
      const result = autoDetectDefects(params)
      setDetectionResult(result)
    }
  }, [params, autoDetectEnabled, setDetectionResult])

  useEffect(() => {
    loadRecords()
  }, [])

  const loadRecords = async () => {
    try {
      const res = await fetch('/api/ultrasonic/records?limit=10')
      const data = await res.json()
      if (data.success) {
        setInspectionRecords(data.data)
      }
    } catch (e) {
      console.error('Failed to load records')
    }
  }

  const handleSaveSnapshot = async () => {
    try {
      const aScanData = generateAScan(params)
      const bScanPositions = Array.from({ length: 25 }, (_, i) => 40 + i * 5)
      const bScanData = bScanPositions.map((pos) => {
        const localParams = { ...params, probeX: pos }
        return generateAScan(localParams).map((pt) => ({
          position: pos,
          time: pt.time,
          amplitude: pt.amplitude,
        }))
      })

      setAScanData(aScanData)
      setBScanData(bScanData)

      const paramRes = await fetch('/api/ultrasonic/params', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          frequency: params.frequency,
          angle: params.angle,
          probe_x: params.probeX,
          specimen_width: params.specimenWidth,
          specimen_height: params.specimenHeight,
          defect_x: params.defectX,
          defect_y: params.defectY,
          defect_size: params.defectSize,
        }),
      })

      const paramData = await paramRes.json()
      if (paramData.success) {
        const paramId = paramData.data.id
        setCurrentParamId(paramId)

        const snapshotRes = await fetch('/api/ultrasonic/snapshot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            param_id: paramId,
            a_scan_data: aScanData,
            b_scan_data: bScanData,
            defect_depth: quantitativeAnalysis.defectDepth,
            defect_size: quantitativeAnalysis.defectSize,
            defect_amplitude: quantitativeAnalysis.defectAmplitude,
            signal_to_noise_ratio: quantitativeAnalysis.signalToNoiseRatio,
            near_field_length: quantitativeAnalysis.nearFieldLength,
            divergence_angle: quantitativeAnalysis.divergenceAngle,
            echo_time: defectEcho.echoTime,
            echo_width: defectEcho.echoWidth,
          }),
        })

        const snapshotData = await snapshotRes.json()
        if (snapshotData.success) {
          const recordName = `检测_${new Date().toLocaleTimeString()}`
          await fetch('/api/ultrasonic/records', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              record_name: recordName,
              param_id: paramId,
              snapshot_id: snapshotData.data.id,
              detection_result: detectionResult,
              defect_count: detectionResult?.totalDefects || 0,
              confidence: detectionResult?.detectionConfidence || 0,
              status: detectionResult?.totalDefects ? 'fail' : 'pass',
              notes: `频率:${params.frequency}MHz 角度:${params.angle}°`,
            }),
          })

          await loadRecords()
          setSaveStatus('保存成功!')
          setTimeout(() => setSaveStatus(''), 2000)
        }
      }
    } catch (error) {
      setSaveStatus('保存失败')
      setTimeout(() => setSaveStatus(''), 2000)
    }
  }

  const handleSelectRecord = (record: any) => {
    setSelectedRecord(record)
    if (record.detection_result?.defects) {
      setCompareAScan(null)
    }
  }

  const handleDeleteRecord = async (id: number) => {
    try {
      await fetch(`/api/ultrasonic/records/${id}`, { method: 'DELETE' })
      await loadRecords()
      if (selectedRecord?.id === id) setSelectedRecord(null)
    } catch (e) {
      console.error('Failed to delete')
    }
  }

  const handleSetCompare = (record: any) => {
    if (record.detection_result?.defects) {
      const compareData = generateAScan({
        ...params,
        frequency: record.frequency,
        angle: record.angle,
      })
      setCompareAScan(compareData)
    }
  }

  return (
    <div className="w-80 bg-gray-900/90 backdrop-blur rounded-xl p-4 space-y-4 overflow-y-auto max-h-[90vh]">
      <div className="flex gap-2 mb-4">
        {(['params', 'records', 'compare'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all ${
              activeTab === tab
                ? 'bg-blue-600 text-white'
                : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
            }`}
          >
            {tab === 'params' && '参数'}
            {tab === 'records' && '记录'}
            {tab === 'compare' && '对比'}
          </button>
        ))}
      </div>

      {activeTab === 'params' && (
        <>
          <div className="flex gap-2">
            <button
              onClick={() => setPlaying(!isPlaying)}
              className={`flex-1 py-2 px-4 rounded-lg font-medium flex items-center justify-center gap-2 transition-all ${
                isPlaying
                  ? 'bg-orange-600 hover:bg-orange-700'
                  : 'bg-green-600 hover:bg-green-700'
              } text-white`}
            >
              {isPlaying ? <Pause size={16} /> : <Play size={16} />}
              {isPlaying ? '暂停' : '播放'}
            </button>
            <button
              onClick={resetSimulation}
              className="py-2 px-4 rounded-lg bg-gray-700 hover:bg-gray-600 text-white font-medium transition-all"
            >
              <RotateCcw size={16} />
            </button>
          </div>

          <button
            onClick={handleSaveSnapshot}
            className="w-full py-2 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium flex items-center justify-center gap-2 transition-all"
          >
            <Save size={16} />
            保存检测记录
          </button>

          {saveStatus && (
            <div className="text-center text-green-400 text-sm font-medium py-2 bg-green-900/30 rounded-lg">
              {saveStatus}
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm text-gray-300 font-medium flex items-center gap-2">
                <Zap size={14} className="text-yellow-400" />
                自动缺陷检测
              </label>
              <button
                onClick={() => setAutoDetectEnabled(!autoDetectEnabled)}
                className={`w-12 h-6 rounded-full transition-all ${
                  autoDetectEnabled ? 'bg-green-600' : 'bg-gray-600'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    autoDetectEnabled ? 'translate-x-6' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="border-t border-gray-700 pt-4 space-y-4">
            <div>
              <label className="flex justify-between text-sm text-gray-300 mb-1">
                <span>频率</span>
                <span className="text-blue-400 font-mono">{params.frequency.toFixed(1)} MHz</span>
              </label>
              <input
                type="range"
                min="1"
                max="15"
                step="0.5"
                value={params.frequency}
                onChange={(e) => setParams({ frequency: Number(e.target.value) })}
                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
              />
            </div>

            <div>
              <label className="flex justify-between text-sm text-gray-300 mb-1">
                <span>探头角度</span>
                <span className="text-blue-400 font-mono">{params.angle.toFixed(1)}°</span>
              </label>
              <input
                type="range"
                min="-45"
                max="45"
                step="1"
                value={params.angle}
                onChange={(e) => setParams({ angle: Number(e.target.value) })}
                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
              />
            </div>

            <div>
              <label className="flex justify-between text-sm text-gray-300 mb-1">
                <span>探头位置 X</span>
                <span className="text-blue-400 font-mono">{params.probeX.toFixed(0)} mm</span>
              </label>
              <input
                type="range"
                min="20"
                max="180"
                step="1"
                value={params.probeX}
                onChange={(e) => setParams({ probeX: Number(e.target.value) })}
                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
              />
            </div>

            <div>
              <label className="flex justify-between text-sm text-gray-300 mb-1">
                <span>缺陷位置 X</span>
                <span className="text-red-400 font-mono">{params.defectX.toFixed(0)} mm</span>
              </label>
              <input
                type="range"
                min="40"
                max="160"
                step="1"
                value={params.defectX}
                onChange={(e) => setParams({ defectX: Number(e.target.value) })}
                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-red-500"
              />
            </div>

            <div>
              <label className="flex justify-between text-sm text-gray-300 mb-1">
                <span>缺陷深度 Y</span>
                <span className="text-red-400 font-mono">{params.defectY.toFixed(0)} mm</span>
              </label>
              <input
                type="range"
                min="10"
                max="90"
                step="1"
                value={params.defectY}
                onChange={(e) => setParams({ defectY: Number(e.target.value) })}
                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-red-500"
              />
            </div>

            <div>
              <label className="flex justify-between text-sm text-gray-300 mb-1">
                <span>缺陷大小</span>
                <span className="text-red-400 font-mono">{params.defectSize.toFixed(0)} mm</span>
              </label>
              <input
                type="range"
                min="2"
                max="30"
                step="1"
                value={params.defectSize}
                onChange={(e) => setParams({ defectSize: Number(e.target.value) })}
                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-red-500"
              />
            </div>

            <div>
              <label className="flex justify-between text-sm text-gray-300 mb-2">
                <span>B扫配色</span>
              </label>
              <div className="flex gap-2">
                {(['jet', 'viridis', 'hot'] as const).map((map) => (
                  <button
                    key={map}
                    onClick={() => setColorMap(map)}
                    className={`flex-1 py-1.5 px-2 rounded text-xs font-medium transition-all ${
                      colorMap === map
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-700 text-gray-400 hover:bg-gray-600'
                    }`}
                  >
                    {map.charAt(0).toUpperCase() + map.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="border-t border-gray-700 pt-4">
            <h3 className="text-sm font-semibold text-gray-300 mb-2">闸门设置</h3>
            <div className="space-y-3">
              <div>
                <label className="flex justify-between text-xs text-gray-400 mb-1">
                  <span>起始</span>
                  <span className="font-mono">{(gate.start * 1e6).toFixed(0)} μs</span>
                </label>
                <input
                  type="range"
                  min="0.000005"
                  max="0.0001"
                  step="0.000001"
                  value={gate.start}
                  onChange={(e) => setGate({ ...gate, start: Number(e.target.value) })}
                  className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-green-500"
                />
              </div>
              <div>
                <label className="flex justify-between text-xs text-gray-400 mb-1">
                  <span>结束</span>
                  <span className="font-mono">{(gate.end * 1e6).toFixed(0)} μs</span>
                </label>
                <input
                  type="range"
                  min="0.00001"
                  max="0.00015"
                  step="0.000001"
                  value={gate.end}
                  onChange={(e) => setGate({ ...gate, end: Number(e.target.value) })}
                  className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-green-500"
                />
              </div>
              <div>
                <label className="flex justify-between text-xs text-gray-400 mb-1">
                  <span>阈值</span>
                  <span className="font-mono">{(gate.threshold * 100).toFixed(0)}%</span>
                </label>
                <input
                  type="range"
                  min="0.02"
                  max="0.5"
                  step="0.01"
                  value={gate.threshold}
                  onChange={(e) => setGate({ ...gate, threshold: Number(e.target.value) })}
                  className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-green-500"
                />
              </div>
            </div>
          </div>
        </>
      )}

      {activeTab === 'records' && (
        <div className="space-y-3">
          <button
            onClick={loadRecords}
            className="w-full py-2 px-3 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm flex items-center justify-center gap-2"
          >
            <History size={14} />
            刷新记录
          </button>

          {inspectionRecords.length === 0 ? (
            <div className="text-center text-gray-500 py-8 text-sm">
              暂无检测记录
              <br />
              点击"保存检测记录"创建第一条记录
            </div>
          ) : (
            <div className="space-y-2 max-h-[400px] overflow-y-auto">
              {inspectionRecords.map((record) => (
                <div
                  key={record.id}
                  className={`p-3 rounded-lg border transition-all cursor-pointer ${
                    selectedRecord?.id === record.id
                      ? 'bg-blue-900/30 border-blue-500'
                      : 'bg-gray-800 border-gray-700 hover:border-gray-500'
                  }`}
                  onClick={() => handleSelectRecord(record)}
                >
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-sm font-medium text-white">{record.record_name}</span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        record.status === 'pass'
                          ? 'bg-green-900 text-green-300'
                          : 'bg-red-900 text-red-300'
                      }`}
                    >
                      {record.status === 'pass' ? (
                        <Check size={12} className="inline mr-1" />
                      ) : (
                        <X size={12} className="inline mr-1" />
                      )}
                      {record.status}
                    </span>
                  </div>
                  <div className="text-xs text-gray-400 space-y-1">
                    <div className="flex justify-between">
                      <span>频率/角度</span>
                      <span className="font-mono">
                        {record.frequency}MHz / {record.angle}°
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>缺陷数量</span>
                      <span className="font-mono text-red-400">{record.defect_count} 个</span>
                    </div>
                    <div className="flex justify-between">
                      <span>置信度</span>
                      <span className="font-mono text-yellow-400">
                        {(record.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-2 mt-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleSetCompare(record)
                      }}
                      className="flex-1 text-xs py-1.5 px-2 rounded bg-blue-900/50 hover:bg-blue-800/50 text-blue-300"
                    >
                      <Eye size={12} className="inline mr-1" />
                      加入对比
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDeleteRecord(record.id)
                      }}
                      className="px-2 py-1.5 rounded bg-red-900/50 hover:bg-red-800/50 text-red-300"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'compare' && (
        <div className="space-y-4">
          <div className="bg-gray-800 rounded-lg p-3">
            <h4 className="text-sm font-medium text-gray-300 mb-2">对比模式</h4>
            <p className="text-xs text-gray-500 mb-3">
              在"记录"标签页中点击"加入对比"按钮，将历史记录的A扫信号叠加显示在当前信号上。
            </p>
            <div className="flex items-center gap-2">
              <div className="w-4 h-0.5 bg-blue-400 rounded"></div>
              <span className="text-xs text-gray-400">当前信号</span>
            </div>
            <div className="flex items-center gap-2 mt-1">
              <div className="w-4 h-0.5 bg-orange-400 rounded opacity-60"></div>
              <span className="text-xs text-gray-400">对比信号</span>
            </div>
          </div>
        </div>
      )}

      <div className="border-t border-gray-700 pt-4 space-y-4">
        <div className="bg-gray-900 rounded-lg p-3 text-xs font-mono space-y-1.5">
          <div className="flex justify-between">
            <span className="text-gray-500">近场长度:</span>
            <span className="text-yellow-400">{quantitativeAnalysis.nearFieldLength.toFixed(1)} mm</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">扩散角:</span>
            <span className="text-blue-400">{quantitativeAnalysis.divergenceAngle.toFixed(1)}°</span>
          </div>
        </div>

        <div className="bg-gray-900 rounded-lg p-3 text-xs font-mono space-y-1.5">
          <div className="flex justify-between">
            <span className="text-gray-500">缺陷深度:</span>
            <span className="text-red-400">{quantitativeAnalysis.defectDepth.toFixed(1)} mm</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">缺陷大小:</span>
            <span className="text-red-400">{quantitativeAnalysis.defectSize.toFixed(1)} mm</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">回波幅度:</span>
            <span className="text-green-400">{(quantitativeAnalysis.defectAmplitude * 100).toFixed(1)}%</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">信噪比:</span>
            <span className="text-cyan-400">{quantitativeAnalysis.signalToNoiseRatio.toFixed(1)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">回波时间:</span>
            <span className="text-purple-400">{(defectEcho.echoTime * 1e6).toFixed(1)} μs</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">回波宽度:</span>
            <span className="text-purple-400">{(defectEcho.echoWidth * 1e6).toFixed(1)} μs</span>
          </div>
        </div>

        {detectionResult && (
          <div className="bg-gray-900 rounded-lg p-3 text-xs font-mono space-y-1.5 border-l-4 border-red-500">
            <div className="flex justify-between items-center">
              <span className="text-gray-500">检测结果:</span>
              <span
                className={`px-2 py-0.5 rounded text-xs font-bold ${
                  detectionResult.totalDefects > 0
                    ? 'bg-red-900 text-red-300'
                    : 'bg-green-900 text-green-300'
                }`}
              >
                {detectionResult.totalDefects > 0 ? '发现缺陷' : '未发现缺陷'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">缺陷数量:</span>
              <span className="text-red-400 font-bold">{detectionResult.totalDefects}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">置信度:</span>
              <span className="text-yellow-400">
                {(detectionResult.detectionConfidence * 100).toFixed(0)}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">噪声水平:</span>
              <span className="text-gray-400">{(detectionResult.noiseLevel * 100).toFixed(2)}%</span>
            </div>
            {detectionResult.defects.length > 0 && (
              <div className="mt-2 pt-2 border-t border-gray-700">
                <span className="text-gray-500 block mb-1">检测到的峰值:</span>
                {detectionResult.defects.slice(0, 3).map((d, i) => (
                  <div key={i} className="flex justify-between pl-2 border-l-2 border-red-800 ml-2">
                    <span className="text-gray-500">峰值{i + 1}</span>
                    <span className={d.type === 'defect' ? 'text-red-400' : 'text-yellow-400'}>
                      {(d.amplitude * 100).toFixed(0)}% @ {d.depth.toFixed(0)}mm
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="bg-gray-900 rounded-lg p-3 text-xs font-mono space-y-1">
          <div className="flex justify-between">
            <span className="text-gray-500">试件尺寸:</span>
            <span className="text-gray-300">
              {params.specimenWidth} × {params.specimenHeight} mm
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">声速:</span>
            <span className="text-gray-300">5900 m/s</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">材料:</span>
            <span className="text-gray-300">钢</span>
          </div>
        </div>
      </div>
    </div>
  )
}
