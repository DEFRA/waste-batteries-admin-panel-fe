import { vi } from 'vitest'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'

describe('#pomSubmissionUpsert', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const asAdmin = (url) => ({
    method: 'GET',
    url,
    auth: {
      strategy: 'session',
      credentials: {
        sessionId: 'sid',
        displayName: 'Test Admin',
        email: 'test@example.com',
        scope: ['admin'],
        accessToken: 'access-token',
        idToken: 'id-token'
      }
    }
  })

  test('Should send a signed-out user to sign in', async () => {
    const { statusCode, headers } = await server.inject(
      '/pom-submission-upsert'
    )

    expect(statusCode).toBe(302)
    expect(headers.location).toBe(
      '/auth/sign-in?redirect=%2Fpom-submission-upsert'
    )
  })

  test('Should show the form before a batch is sent', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    const { statusCode, result } = await server.inject(
      asAdmin('/pom-submission-upsert')
    )

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Submission batch')
    expect(result).toContain('Harbour Cells Ltd 4200')
    expect(result).toContain('Harbour Cells Ltd 9947')
    expect(result).toContain('name="crumb"')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should ask for a JSON array before calling the service', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    const { statusCode, result } = await server.inject(
      await posted(server, '{')
    )

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Enter a JSON array of submissions')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should show the response from the submissions service', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('[]', { status: 200 }))

    const { statusCode, result } = await server.inject(
      await posted(server, '[]')
    )

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Response 200')
    expect(result).toContain('[]')
    expect(fetchMock.mock.calls[0][1].headers.authorization).toBe(
      'Bearer access-token'
    )
    expect(fetchMock.mock.calls[0][1].body).toBe('[]')
  })

  test('Should refuse a user without the required role', async () => {
    const { statusCode } = await server.inject({
      method: 'GET',
      url: '/pom-submission-upsert',
      auth: {
        strategy: 'session',
        credentials: {
          sessionId: 'sid',
          displayName: 'Test Admin',
          email: 'test@example.com',
          scope: []
        }
      }
    })

    expect(statusCode).toBe(statusCodes.forbidden)
  })
})

async function posted(server, body) {
  const page = await server.inject({
    method: 'GET',
    url: '/pom-submission-upsert',
    auth: adminAuth()
  })
  const crumb = /name="crumb" value="([^"]+)"/.exec(page.result)[1]
  const cookie = []
    .concat(page.headers['set-cookie'])
    .map((value) => value.split(';')[0])
    .join('; ')

  return {
    method: 'POST',
    url: '/pom-submission-upsert',
    headers: {
      cookie,
      'content-type': 'application/x-www-form-urlencoded'
    },
    payload: new URLSearchParams({ crumb, body }).toString(),
    auth: adminAuth()
  }
}

function adminAuth() {
  return {
    strategy: 'session',
    credentials: {
      sessionId: 'sid',
      displayName: 'Test Admin',
      email: 'test@example.com',
      scope: ['admin'],
      accessToken: 'access-token',
      idToken: 'id-token'
    }
  }
}
