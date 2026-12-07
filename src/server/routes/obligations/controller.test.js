import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { complianceSchemes } from './compliance-schemes.js'

const [{ id: schemeId }] = complianceSchemes

const auth = {
  strategy: 'session',
  credentials: {
    sessionId: 'sid',
    displayName: 'Test Admin',
    email: 'test@example.com',
    scope: ['admin']
  }
}

describe('#obligations', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  async function post(payload) {
    const page = await server.inject({
      method: 'GET',
      url: '/obligations',
      auth
    })
    const crumb = page.result.match(/name="crumb" value="([^"]+)"/)[1]

    return server.inject({
      method: 'POST',
      url: '/obligations',
      auth,
      headers: { cookie: `crumb=${crumb}` },
      payload: { crumb, ...payload }
    })
  }

  test('Should send a signed-out user to sign in', async () => {
    const { statusCode } = await server.inject('/obligations')

    expect(statusCode).toBe(302)
  })

  test('Should show the years and schemes', async () => {
    const { statusCode, result } = await server.inject({
      method: 'GET',
      url: '/obligations',
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('View an indicative obligation')
    expect(result).toContain('2027')
    expect(result).toContain('Valpak Ltd')
    expect(result).not.toContain('There is a problem')
  })

  test('Should show both errors when nothing is selected', async () => {
    const { statusCode, result } = await post({})

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Error: View an indicative obligation')
    expect(result).toContain('href="#year"')
    expect(result).toContain('href="#schemeId"')
  })

  test('Should keep the selected year when the scheme is missing', async () => {
    const { result } = await post({ year: '2026' })

    expect(result).toMatch(/value="2026" checked/)
    expect(result).not.toContain('href="#year"')
    expect(result).toContain('Select a compliance scheme')
  })

  test('Should redirect to the obligation when both are selected', async () => {
    const { statusCode, headers } = await post({
      year: '2027',
      schemeId
    })

    expect(statusCode).toBe(302)
    expect(headers.location).toBe(`/obligations/2027/${schemeId}`)
  })
})
