import fetch from 'node-fetch'

async function testDetectAPI() {
  const params = {
    frequency: 5.0,
    angle: 0,
    probeX: 50,
    specimenWidth: 200,
    specimenHeight: 100,
    defectX: 120,
    defectY: 50,
    defectSize: 10,
  }

  try {
    const res = await fetch('http://localhost:3001/api/ultrasonic/detect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    })

    const data = await res.json()
    console.log('缺陷检测API测试结果:')
    console.log(JSON.stringify(data, null, 2))
  } catch (e) {
    console.error('测试失败:', e)
  }
}

testDetectAPI()
