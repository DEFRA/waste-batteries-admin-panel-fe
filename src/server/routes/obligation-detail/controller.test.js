import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'

const auth = {
  strategy: 'session',
  credentials: {
    sessionId: 'sid',
    displayName: 'Test Admin',
    email: 'test@example.com',
    scope: ['admin']
  }
}

describe('#obligationDetail', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  const get = (url) => server.inject({ method: 'GET', url, auth })

  test('Should show the obligation and how it was calculated', async () => {
    const { statusCode, result } = await get('/obligations/2025/1')

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('BatteryBack')
    expect(result).toContain('2025 indicative obligation')
    expect(result).toContain('4,290 tonnes')
    expect(result).toContain('2025 (Q1, Q2, Q3 reported)')
    expect(result).toContain('2025 (estimated)')
    expect(result).toMatch(/>\s*2023\s*<[\s\S]*>\s*2024\s*<[\s\S]*2025 \(Q1/)
    expect(result).toContain('(9,800 + 9,500 + 9,300) ÷ 3 = 9,533 tonnes')
    expect(result).toContain('9,533 × 45% = 4,290 tonnes')
  })

  test('Should return not found for an unknown scheme', async () => {
    const { statusCode } = await get('/obligations/2027/unknown')

    expect(statusCode).toBe(statusCodes.notFound)
  })

  test('Should return not found for a year not offered', async () => {
    const { statusCode } = await get('/obligations/1999/1')

    expect(statusCode).toBe(statusCodes.notFound)
  })
})
