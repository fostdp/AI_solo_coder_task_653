import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'

interface TestResult {
  passed: boolean
  description: string
  expected?: unknown
  actual?: unknown
  details?: string
}

const testResults: TestResult[] = []
let createdParamId: number | null = null
let createdSnapshotId: number | null = null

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

const API_BASE = 'http://localhost:3001/api/ultrasonic'

const testParams = {
  frequency: 7.5,
  angle: 15,
  probe_x: 60,
  specimen_width: 200,
  specimen_height: 100,
  defect_x: 130,
  defect_y: 60,
  defect_size: 15,
}

const testQuantitativeData = {
  defect_depth: 60,
  defect_size: 15,
  defect_amplitude: 0.45,
  signal_to_noise_ratio: 22.5,
  near_field_length: 45.8,
  divergence_angle: 3.8,
  echo_time: 0.000042,
  echo_width: 0.0000004,
}

describe('超声波无损检测模拟 - 后端API测试', async () => {
  console.log('\n' + '='.repeat(60))
  console.log('测试3: 后端信号数据是否已增加缺陷尺寸数值')
  console.log('='.repeat(60))

  console.log('\n步骤1: 测试健康检查...')
  try {
    const healthRes = await fetch('http://localhost:3001/api/health')
    const healthData = await healthRes.json()
    recordTest(
      healthData.success === true,
      'API健康检查应返回success=true',
      true,
      healthData.success,
      '验证后端服务正常运行'
    )
  } catch (error) {
    recordTest(
      false,
      'API健康检查失败',
      '服务可访问',
      `错误: ${(error as Error).message}`,
      '请确认后端服务已启动在端口3001'
    )
  }

  console.log('\n步骤2: 测试保存检测参数...')
  try {
    const paramRes = await fetch(`${API_BASE}/params`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testParams),
    })
    const paramData = await paramRes.json()
    
    recordTest(
      paramData.success === true,
      '保存参数API应返回success=true',
      true,
      paramData.success,
      '验证参数保存接口正常工作'
    )
    
    recordTest(
      paramData.data?.id !== undefined && paramData.data.id > 0,
      '保存参数后应返回有效的param_id',
      '> 0',
      paramData.data?.id,
      '验证参数成功写入数据库'
    )
    
    createdParamId = paramData.data?.id
  } catch (error) {
    recordTest(
      false,
      '保存参数API调用失败',
      '成功响应',
      `错误: ${(error as Error).message}`,
      'POST /api/ultrasonic/params'
    )
  }

  console.log('\n步骤3: 测试保存信号快照（含定量数据）...')
  const mockAScan = Array.from({ length: 100 }, (_, i) => ({
    time: i * 0.000001,
    amplitude: Math.sin(i * 0.1) * 0.5,
  }))
  
  const mockBScan = Array.from({ length: 25 }, (_, posIdx) =>
    Array.from({ length: 100 }, (_, timeIdx) => ({
      position: 40 + posIdx * 5,
      time: timeIdx * 0.000001,
      amplitude: Math.sin(timeIdx * 0.1 + posIdx * 0.05) * 0.3,
    }))
  )
  
  try {
    if (createdParamId) {
      const snapshotRes = await fetch(`${API_BASE}/snapshot`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          param_id: createdParamId,
          a_scan_data: mockAScan,
          b_scan_data: mockBScan,
          ...testQuantitativeData,
        }),
      })
      const snapshotData = await snapshotRes.json()
      
      recordTest(
        snapshotData.success === true,
        '保存快照API应返回success=true',
        true,
        snapshotData.success,
        '验证快照保存接口正常工作'
      )
      
      recordTest(
        snapshotData.data?.id !== undefined && snapshotData.data.id > 0,
        '保存快照后应返回有效的snapshot_id',
        '> 0',
        snapshotData.data?.id,
        '验证快照成功写入数据库'
      )
      
      createdSnapshotId = snapshotData.data?.id
    } else {
      recordTest(
        false,
        '无法测试快照保存 - param_id未创建',
        '有效的param_id',
        null,
        '前序测试失败导致无法继续'
      )
    }
  } catch (error) {
    recordTest(
      false,
      '保存快照API调用失败',
      '成功响应',
      `错误: ${(error as Error).message}`,
      'POST /api/ultrasonic/snapshot'
    )
  }

  console.log('\n步骤4: 测试获取快照列表并验证定量数据...')
  try {
    const snapshotsRes = await fetch(`${API_BASE}/snapshots?limit=5`)
    const snapshotsData = await snapshotsRes.json()
    
    recordTest(
      snapshotsData.success === true,
      '获取快照列表API应返回success=true',
      true,
      snapshotsData.success,
      '验证快照查询接口正常工作'
    )
    
    recordTest(
      Array.isArray(snapshotsData.data),
      '快照数据应为数组格式',
      'Array',
      typeof snapshotsData.data,
      '验证返回数据结构'
    )
    
    if (Array.isArray(snapshotsData.data) && snapshotsData.data.length > 0) {
      const latestSnapshot = snapshotsData.data[0]
      
      const requiredFields = [
        'defect_depth', 'defect_size', 'defect_amplitude',
        'signal_to_noise_ratio', 'near_field_length', 'divergence_angle',
        'echo_time', 'echo_width'
      ]
      
      console.log('\n最新快照数据字段检查:')
      requiredFields.forEach(field => {
        const hasField = latestSnapshot[field] !== undefined && latestSnapshot[field] !== null
        const fieldValue = latestSnapshot[field]
        console.log(`  ${field}: ${fieldValue ?? 'NULL/UNDEFINED'} ${hasField ? '✅' : '❌'}`)
        
        recordTest(
          hasField,
          `快照数据应包含${field}字段`,
          '数值或null（但字段必须存在）',
          latestSnapshot[field],
          '验证数据库新增字段已生效'
        )
      })
      
      if (latestSnapshot.defect_size !== undefined && latestSnapshot.defect_size !== null) {
        const defectSizeIsNumber = typeof latestSnapshot.defect_size === 'number'
        recordTest(
          defectSizeIsNumber,
          'defect_size字段应为数值类型',
          'number',
          typeof latestSnapshot.defect_size,
          '验证缺陷尺寸数据类型'
        )
        
        if (createdSnapshotId && latestSnapshot.id === createdSnapshotId) {
          recordTest(
            Math.abs(latestSnapshot.defect_size - testQuantitativeData.defect_size) < 0.1,
            '保存的defect_size应与输入值一致',
            testQuantitativeData.defect_size,
            latestSnapshot.defect_size,
            '验证数据完整性 - 缺陷尺寸'
          )
        }
      }
      
      recordTest(
        latestSnapshot.a_scan_data !== undefined,
        '快照数据应包含a_scan_data字段',
        '存在',
        latestSnapshot.a_scan_data ? '存在' : '缺失',
        '验证信号数据完整性'
      )
      
      recordTest(
        latestSnapshot.b_scan_data !== undefined,
        '快照数据应包含b_scan_data字段',
        '存在',
        latestSnapshot.b_scan_data ? '存在' : '缺失',
        '验证信号数据完整性'
      )
      
      const hasFrequency = latestSnapshot.frequency !== undefined
      recordTest(
        hasFrequency,
        '快照数据应包含关联的frequency参数',
        '存在',
        latestSnapshot.frequency ?? '缺失',
        '验证JOIN查询正常工作'
      )
      
      const hasDefectSize = latestSnapshot.defect_size !== undefined && latestSnapshot.defect_size !== null
      const hasDepth = latestSnapshot.defect_depth !== undefined && latestSnapshot.defect_depth !== null
      const hasAmplitude = latestSnapshot.defect_amplitude !== undefined && latestSnapshot.defect_amplitude !== null
      
      recordTest(
        hasDefectSize && hasDepth && hasAmplitude,
        '快照数据应包含完整的缺陷定量评估数据',
        'defect_size, defect_depth, defect_amplitude 均存在',
        {
          defect_size: latestSnapshot.defect_size,
          defect_depth: latestSnapshot.defect_depth,
          defect_amplitude: latestSnapshot.defect_amplitude
        },
        '验证缺陷评估所需的关键字段完整'
      )
      
      if (latestSnapshot.a_scan_data && Array.isArray(latestSnapshot.a_scan_data)) {
        recordTest(
          latestSnapshot.a_scan_data.length > 0,
          'a_scan_data应为非空数组',
          'length > 0',
          `length = ${latestSnapshot.a_scan_data.length}`,
          '验证A扫信号数据有效性'
        )
      }
    } else {
      recordTest(
        false,
        '快照列表为空',
        '至少有一条记录',
        `0条记录`,
        '可能是首次运行测试，建议先保存一条快照'
      )
    }
  } catch (error) {
    recordTest(
      false,
      '获取快照列表API调用失败',
      '成功响应',
      `错误: ${(error as Error).message}`,
      'GET /api/ultrasonic/snapshots'
    )
  }

  console.log('\n步骤5: 测试数据库schema迁移 - 验证新列存在...')
  try {
    const columnsRes = await fetch(`${API_BASE}/snapshots?limit=1`)
    const columnsData = await columnsRes.json()
    
    if (Array.isArray(columnsData.data) && columnsData.data.length > 0) {
      const sample = columnsData.data[0]
      const actualColumns = Object.keys(sample).sort()
      
      const expectedNewColumns = [
        'defect_depth', 'defect_size', 'defect_amplitude',
        'signal_to_noise_ratio', 'near_field_length', 'divergence_angle',
        'echo_time', 'echo_width'
      ]
      
      const missingColumns = expectedNewColumns.filter(col => !actualColumns.includes(col))
      
      recordTest(
        missingColumns.length === 0,
        '数据库表应包含所有8个新增定量字段',
        `包含: ${expectedNewColumns.join(', ')}`,
        `缺失: ${missingColumns.length > 0 ? missingColumns.join(', ') : '无'}`,
        '验证ALTER TABLE迁移脚本执行成功'
      )
      
      console.log('\n数据库字段列表:')
      actualColumns.forEach(col => {
        const isNew = expectedNewColumns.includes(col)
        console.log(`  ${col} ${isNew ? '(新增)' : '(原有)'}`)
      })
    }
  } catch (error) {
    recordTest(
      false,
      '无法验证数据库schema',
      '成功查询',
      `错误: ${(error as Error).message}`,
      '验证数据库迁移'
    )
  }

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
