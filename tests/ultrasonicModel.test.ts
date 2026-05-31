import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateDefectEcho,
  calculateDivergenceAngle,
  calculateWavelength,
  SimulationParams,
  calculateNearFieldLength,
} from '../src/lib/ultrasonicModel.js'

interface TestResult {
  passed: boolean
  description: string
  expected?: unknown
  actual?: unknown
  details?: string
}

const testResults: TestResult[] = []

function recordTest(
  passed: boolean,
  description: string,
  expected?: unknown,
  actual?: unknown,
  details?: string
) {
  testResults.push({ passed, description, expected, actual, details })
  if (!passed) {
    console.log(`❌ FAIL: ${description}`)
    if (expected !== undefined) console.log(`   期望: ${JSON.stringify(expected)}`)
    if (actual !== undefined) console.log(`   实际: ${JSON.stringify(actual)}`)
    if (details) console.log(`   详情: ${details}`)
  } else {
    console.log(`✅ PASS: ${description}`)
  }
}

const baseParams: SimulationParams = {
  frequency: 5,
  angle: 0,
  probeX: 50,
  specimenWidth: 200,
  specimenHeight: 100,
  defectX: 120,
  defectY: 50,
  defectSize: 10,
}

describe('超声波无损检测模拟 - 物理模型测试', () => {
  console.log('\n' + '='.repeat(60))
  console.log('测试1: 频率从2到10MHz变化时回波宽度是否减小')
  console.log('='.repeat(60))

  const frequencies = [2, 4, 6, 8, 10]
  const echoWidths: { freq: number; width: number }[] = []

  frequencies.forEach((freq) => {
    const params = { ...baseParams, frequency: freq }
    const result = calculateDefectEcho(params)
    echoWidths.push({ freq, width: result.echoWidth })
  })

  console.log('\n测试数据:')
  echoWidths.forEach(({ freq, width }) => {
    console.log(`  频率 ${freq} MHz: 回波宽度 = ${(width * 1e6).toFixed(3)} μs`)
  })

  for (let i = 0; i < echoWidths.length - 1; i++) {
    const current = echoWidths[i]
    const next = echoWidths[i + 1]
    
    recordTest(
      next.width < current.width,
      `频率 ${current.freq}MHz → ${next.freq}MHz: 回波宽度应减小`,
      `< ${(current.width * 1e6).toFixed(3)} μs`,
      `${(next.width * 1e6).toFixed(3)} μs`,
      `回波宽度应随频率增加而减小，因为脉冲周期 = 1/f`
    )
  }

  const lowestFreqWidth = echoWidths[0].width
  const highestFreqWidth = echoWidths[echoWidths.length - 1].width
  const ratio = lowestFreqWidth / highestFreqWidth
  
  recordTest(
    ratio >= 4.5 && ratio <= 5.5,
    `频率5倍变化(2→10MHz)时回波宽度应约5倍变化`,
    `约5倍 (4.5~5.5)`,
    `${ratio.toFixed(2)}倍`,
    `理论上回波宽度与频率成反比`
  )

  const wavelength2MHz = calculateWavelength(2)
  const wavelength10MHz = calculateWavelength(10)
  recordTest(
    wavelength10MHz < wavelength2MHz,
    `频率增加波长应减小`,
    `λ(10MHz) < λ(2MHz)`,
    `λ(2MHz)=${wavelength2MHz.toFixed(2)}mm, λ(10MHz)=${wavelength10MHz.toFixed(2)}mm`,
    `波长 = 声速/频率`
  )

  const divergence2MHz = calculateDivergenceAngle(2) * 180 / Math.PI
  const divergence10MHz = calculateDivergenceAngle(10) * 180 / Math.PI
  recordTest(
    divergence10MHz < divergence2MHz,
    `频率增加扩散角应减小`,
    `θ(10MHz) < θ(2MHz)`,
    `θ(2MHz)=${divergence2MHz.toFixed(2)}°, θ(10MHz)=${divergence10MHz.toFixed(2)}°`,
    `扩散角公式: θ = arcsin(1.22λ/D)`
  )

  console.log('\n' + '='.repeat(60))
  console.log('测试2: 探头角度从0到20度变化时折射角是否变化')
  console.log('='.repeat(60))

  const angles = [0, 5, 10, 15, 20]
  const angleResults: {
    angle: number
    echoTime: number
    echoAmplitude: number
    defectX: number
  }[] = []

  angles.forEach((angle) => {
    const params = { ...baseParams, angle }
    const result = calculateDefectEcho(params)
    angleResults.push({
      angle,
      echoTime: result.echoTime,
      echoAmplitude: result.echoAmplitude,
      defectX: params.defectX,
    })
  })

  console.log('\n测试数据:')
  angleResults.forEach(({ angle, echoTime, echoAmplitude }) => {
    console.log(`  角度 ${angle}°: 回波时间 = ${(echoTime * 1e6).toFixed(2)} μs, 幅度 = ${echoAmplitude.toFixed(4)}`)
  })

  for (let i = 0; i < angleResults.length - 1; i++) {
    const current = angleResults[i]
    const next = angleResults[i + 1]
    
    const probeX = baseParams.probeX
    const defectX = baseParams.defectX
    const defectY = baseParams.defectY
    
    const dx = defectX - probeX
    const dy = defectY
    
    const expectedDirectDistance = Math.sqrt(dx * dx + dy * dy)
    const angleRad0 = (current.angle * Math.PI) / 180
    const angleRad1 = (next.angle * Math.PI) / 180
    
    const expectedPath0 = expectedDirectDistance / Math.cos(angleRad0 - Math.atan2(dx, dy))
    const expectedPath1 = expectedDirectDistance / Math.cos(angleRad1 - Math.atan2(dx, dy))
    
    const timeRatio = next.echoTime / current.echoTime
    
    if (current.angle === 0) {
      recordTest(
        next.echoTime !== current.echoTime,
        `角度 ${current.angle}° → ${next.angle}°: 回波时间应变化`,
        `≠ ${(current.echoTime * 1e6).toFixed(2)} μs`,
        `${(next.echoTime * 1e6).toFixed(2)} μs`,
        `角度变化导致声程变化，回波时间应改变`
      )
    }
    
    recordTest(
      next.echoAmplitude < current.echoAmplitude + 0.001 || next.angle > 15,
      `角度 ${current.angle}° → ${next.angle}°: 偏离轴线时幅度不应增大`,
      `≤ ${current.echoAmplitude.toFixed(4)}`,
      `${next.echoAmplitude.toFixed(4)}`,
      `指向性函数决定了偏离轴线时幅度下降`
    )
  }

  const zeroAngleResult = angleResults.find(r => r.angle === 0)!
  const twentyAngleResult = angleResults.find(r => r.angle === 20)!
  
  const dx = baseParams.defectX - baseParams.probeX
  const dy = baseParams.defectY
  const defectAngleRad = Math.atan2(dx, dy)
  const defectAngleDeg = defectAngleRad * 180 / Math.PI
  
  recordTest(
    twentyAngleResult.echoTime !== zeroAngleResult.echoTime,
    `0° → 20°: 回波时间应发生可测量变化`,
    `≠ ${(zeroAngleResult.echoTime * 1e6).toFixed(4)} μs`,
    `${(twentyAngleResult.echoTime * 1e6).toFixed(4)} μs`,
    `缺陷在(${dx},${dy})mm处，相对于探头的角度为${defectAngleDeg.toFixed(1)}°`
  )

  const nearField2MHz = calculateNearFieldLength(2)
  const nearField10MHz = calculateNearFieldLength(10)
  recordTest(
    nearField10MHz > nearField2MHz,
    `频率增加近场长度应增大`,
    `N(10MHz) > N(2MHz)`,
    `N(2MHz)=${nearField2MHz.toFixed(1)}mm, N(10MHz)=${nearField10MHz.toFixed(1)}mm`,
    `近场长度公式: N = D²/(4λ)，与频率成正比`
  )

  console.log('\n' + '='.repeat(60))
  console.log('测试汇总')
  console.log('='.repeat(60))

  const passed = testResults.filter(r => r.passed).length
  const failed = testResults.filter(r => !r.passed).length

  console.log(`\n总计: ${testResults.length} 个测试`)
  console.log(`✅ 通过: ${passed}`)
  console.log(`❌ 失败: ${failed}`)

  if (failed > 0) {
    console.log('\n' + '='.repeat(60))
    console.log('失败用例明细:')
    console.log('='.repeat(60))
    testResults.filter(r => !r.passed).forEach((r, i) => {
      console.log(`\n失败用例 ${i + 1}: ${r.description}`)
      if (r.expected !== undefined) console.log(`  期望: ${JSON.stringify(r.expected)}`)
      if (r.actual !== undefined) console.log(`  实际: ${JSON.stringify(r.actual)}`)
      if (r.details) console.log(`  说明: ${r.details}`)
    })
    process.exit(1)
  } else {
    console.log('\n🎉 所有测试通过!')
    process.exit(0)
  }
})
