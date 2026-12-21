import { readFileSync } from 'node:fs'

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

const fixture = (name) =>
  readFileSync(new URL(`../../../../e2e/fixtures/${name}`, import.meta.url))

describe('#pomImport', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  async function upload(file) {
    const page = await server.inject({
      method: 'GET',
      url: '/pom-import',
      auth
    })
    const crumb = page.result.match(/name="crumb" value="([^"]+)"/)[1]

    const form = new FormData()
    form.append('crumb', crumb)
    form.append('file', new Blob(file ? [file] : []), file ? 'upload.xlsx' : '')
    // Response serialises FormData into a multipart body with its boundary
    const body = new Response(form)

    return server.inject({
      method: 'POST',
      url: '/pom-import',
      auth,
      headers: {
        cookie: `crumb=${crumb}`,
        'content-type': body.headers.get('content-type')
      },
      payload: Buffer.from(await body.arrayBuffer())
    })
  }

  test('Should send a signed-out user to sign in', async () => {
    const { statusCode } = await server.inject('/pom-import')

    expect(statusCode).toBe(302)
  })

  test('Should show the upload form', async () => {
    const { statusCode, result } = await server.inject({
      method: 'GET',
      url: '/pom-import',
      auth
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Import an NPWD POM spreadsheet')
    expect(result).toContain('enctype="multipart/form-data"')
    expect(result).not.toContain('There is a problem')
  })

  test('Should show the submissions for a valid spreadsheet', async () => {
    const { statusCode, result } = await upload(fixture('handmade-valid.xlsx'))

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('7 submissions')
    expect(result).toContain('Harbour Cells Ltd')
    expect(result).toContain('12.500')
  })

  test('Should list every error for a spreadsheet with bad rows', async () => {
    const { statusCode, result } = await upload(
      fixture('handmade-row-errors.xlsx')
    )

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('File errors')
    expect(result).toContain('BPRN is missing')
    expect(result).toContain('BPRN, year and quarter already used on row 4')
    expect(result).not.toContain('data-testid="submissions"')
  })

  test('Should ask for a file when none is chosen', async () => {
    const { statusCode, result } = await upload()

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Error: Import an NPWD POM spreadsheet')
    expect(result).toContain('Select a spreadsheet')
    expect(result).toContain('href="#file"')
  })
})
