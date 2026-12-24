import { readFileSync } from 'node:fs'

import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { vi } from 'vitest'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { getUploadedFile } from '#/server/upload/get-uploaded-file.js'

vi.mock('#/server/upload/get-uploaded-file.js', () => ({
  getUploadedFile: vi.fn()
}))

const auth = {
  strategy: 'session',
  credentials: {
    sessionId: 'sid',
    displayName: 'Test Admin',
    email: 'test@example.com',
    scope: ['admin'],
    accessToken: 'access-token'
  }
}
const badGateway = 502
const fixture = (name) =>
  readFileSync(new URL(`../../../../e2e/fixtures/${name}`, import.meta.url))
const initiated = {
  uploadId: 'upload-1',
  uploadUrl: 'http://localhost:7337/upload-and-scan/upload-1'
}
const complete = {
  filename: 'workbook.xlsx',
  fileStatus: 'complete',
  s3Key: 'upload-1/file-1'
}

describe('#upload', () => {
  let server
  let fetchMock

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => Response.json(initiated))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const get = (url, headers) =>
    server.inject({ method: 'GET', url, auth, headers })

  const initiateRequest = () => JSON.parse(fetchMock.mock.calls[0][1].body)

  const cookieFrom = (response) =>
    response.headers['set-cookie']
      ?.map((value) => value.split(';')[0])
      .join('; ')

  /** The submit backend's answer: every posted submission created */
  const created = (body) =>
    Response.json(
      JSON.parse(body).map((_, requestIndex) => ({
        requestIndex,
        id: `id-${requestIndex}`,
        action: 'Created'
      }))
    )

  const upsertCalls = () =>
    fetchMock.mock.calls.filter(([url]) => String(url).includes('upsert-batch'))

  /**
   * Opens the form, then the page the uploader redirects to. upsert answers
   * the submit backend.
   */
  async function statusPage(status, upsert = created) {
    const form = await get('/upload')
    const cookie = cookieFrom(form)
    const { pathname } = new URL(initiateRequest().redirect)

    fetchMock.mockImplementation(async (url, options) => {
      if (String(url).includes('upsert-batch')) {
        return upsert(options.body)
      }
      return Response.json(
        String(url).includes('/status/') ? status : initiated
      )
    })
    const response = await get(pathname, { cookie })
    response.reload = () =>
      get(pathname, { cookie: cookieFrom(response) ?? cookie })
    return response
  }

  test('Should send a signed-out user to sign in', async () => {
    const { statusCode } = await server.inject('/upload')

    expect(statusCode).toBe(302)
  })

  test('Should show a form that posts to the uploader', async () => {
    const { statusCode, result, headers } = await get('/upload')

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain(`action="${initiated.uploadUrl}"`)
    expect(result).not.toContain('There is a problem')
    expect(headers['content-security-policy']).toContain(
      "form-action 'self' http://localhost:7337"
    )
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'http://localhost:7337/initiate'
    )
    expect(initiateRequest()).toEqual({
      redirect: expect.stringMatching(
        /^http:\/\/localhost:3003\/upload\/status\/[0-9a-f-]{36}$/
      ),
      s3Bucket: 'waste-batteries-admin-panel-uploads',
      mimeTypes: [
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      ],
      maxFileSize: 5_000_000
    })
  })

  test('Should say the file is being checked while the scan runs', async () => {
    const { result } = await statusPage({ uploadStatus: 'pending', form: {} })

    expect(result).toContain('checking your file')
    expect(result).toContain('data-checking-upload')
  })

  test('Should say a clean spreadsheet is uploaded', async () => {
    getUploadedFile.mockResolvedValue(fixture('handmade-valid.xlsx'))

    const { result } = await statusPage({
      uploadStatus: 'ready',
      form: { file: complete }
    })

    expect(getUploadedFile).toHaveBeenCalledWith('upload-1/file-1')
    expect(result).toContain('File uploaded')
    expect(result).toContain('workbook.xlsx')
  })

  test('Should file a clean spreadsheet and show what happened to each row', async () => {
    getUploadedFile.mockResolvedValue(fixture('handmade-valid.xlsx'))

    const { result } = await statusPage({
      uploadStatus: 'ready',
      form: { file: complete }
    })

    const [[, options]] = upsertCalls()
    expect(options.headers.authorization).toBe('Bearer access-token')
    expect(JSON.parse(options.body)).toHaveLength(7)
    expect(result).toContain('7 submissions created and 0 amended')
    expect(result).toContain('Harbour Cells Ltd')
    expect(result).toContain(
      'href="/obligations/2025/000000000000000000000001"'
    )
  })

  test('Should not file again when the page is reloaded', async () => {
    getUploadedFile.mockResolvedValue(fixture('handmade-valid.xlsx'))
    const page = await statusPage({
      uploadStatus: 'ready',
      form: { file: complete }
    })

    const { result } = await page.reload()

    expect(upsertCalls()).toHaveLength(1)
    expect(result).toContain('7 submissions created and 0 amended')
  })

  test('Should show the row the submit backend refused', async () => {
    getUploadedFile.mockResolvedValue(fixture('handmade-valid.xlsx'))

    const { result } = await statusPage(
      { uploadStatus: 'ready', form: { file: complete } },
      async () =>
        Response.json(
          { errors: { '[0].MemberName': ['Required'] } },
          { status: 400 }
        )
    )

    expect(result).toContain('Row 4: Required')
    expect(result).not.toContain('File uploaded')
  })

  test('Should say nothing was saved when the submit backend is down', async () => {
    getUploadedFile.mockResolvedValue(fixture('handmade-valid.xlsx'))

    const { result } = await statusPage(
      { uploadStatus: 'ready', form: { file: complete } },
      async () => {
        throw new TypeError('fetch failed')
      }
    )

    expect(result).toContain(
      'The submissions service could not be reached. Nothing was saved. Upload the file again'
    )
  })

  test('Should list every error for a spreadsheet with bad rows', async () => {
    getUploadedFile.mockResolvedValue(fixture('handmade-row-errors.xlsx'))

    const { result } = await statusPage({
      uploadStatus: 'ready',
      form: { file: complete }
    })

    expect(result).not.toContain('File uploaded')
    expect(result).toContain('The spreadsheet has 14 errors')
    expect(result).toContain('<table')
    expect(result).toContain('BPRN is missing')
    expect(result).toContain('BPRN, year and quarter already used on row 4')
    expect(result).toContain(`action="${initiated.uploadUrl}"`)
  })

  test.each([
    [
      'handmade-missing-column.xlsx',
      'Column &quot;Other Tonnes&quot; is missing'
    ],
    ['handmade-headers-only.xlsx', 'The spreadsheet has no rows with tonnes']
  ])('Should say what is wrong with %s', async (name, message) => {
    getUploadedFile.mockResolvedValue(fixture(name))

    const { result } = await statusPage({
      uploadStatus: 'ready',
      form: { file: complete }
    })

    expect(result).not.toContain('File uploaded')
    expect(result).toContain(message)
    expect(result).not.toContain('<table')
  })

  test('Should show a single row error on the form, without a table', async () => {
    const files = unzipSync(fixture('handmade-valid.xlsx'))
    const sheet = 'xl/worksheets/sheet1.xml'
    files[sheet] = strToU8(
      strFromU8(files[sheet]).replace('BPRN00101', 'BPRN1')
    )
    getUploadedFile.mockResolvedValue(Buffer.from(zipSync(files)))

    const { result } = await statusPage({
      uploadStatus: 'ready',
      form: { file: complete }
    })

    expect(result).toContain('Row 4: BPRN must be BPRN followed by 5 digits')
    expect(result).not.toContain('<table')
  })

  test.each([
    [
      'infected',
      {
        uploadStatus: 'ready',
        form: {
          file: {
            fileStatus: 'rejected',
            errorCode: 'FILE_VIRUS',
            errorMessage: 'The selected file contains a virus'
          }
        }
      },
      'The selected file contains a virus'
    ],
    [
      'the wrong type',
      {
        uploadStatus: 'ready',
        form: {
          file: {
            fileStatus: 'rejected',
            errorCode: 'FILE_INVALID_TYPE',
            errorMessage: 'The selected file must be a XLSX'
          }
        }
      },
      'The file must be an Excel .xlsx spreadsheet'
    ],
    ['missing', { uploadStatus: 'ready', form: {} }, 'Select a file'],
    [
      'lost part way',
      { uploadStatus: 'initiated', form: {} },
      'The selected file could not be uploaded'
    ]
  ])(
    'Should show the form again when the file is %s',
    async (_name, status, message) => {
      const { statusCode, result } = await statusPage(status)

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toContain('Error: Upload an NPWD spreadsheet')
      expect(result).toContain(message)
      expect(result).toContain(`action="${initiated.uploadUrl}"`)
      expect(getUploadedFile).not.toHaveBeenCalled()
    }
  )

  test('Should reject a clean file that is not really a spreadsheet', async () => {
    getUploadedFile.mockResolvedValue(Buffer.from('notes'))

    const { result } = await statusPage({
      uploadStatus: 'ready',
      form: { file: complete }
    })

    expect(result).toContain('The file must be an Excel .xlsx spreadsheet')
  })

  test('Should not open an upload from another session', async () => {
    const { statusCode } = await get('/upload/status/someone-elses')

    expect(statusCode).toBe(statusCodes.notFound)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should show an error page when the uploader is down', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))

    expect((await get('/upload')).statusCode).toBe(badGateway)
  })

  test('Should show an error page when the uploader refuses', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 400 }))

    expect((await get('/upload')).statusCode).toBe(badGateway)
  })

  test('Should show an error page when the file cannot be fetched', async () => {
    getUploadedFile.mockRejectedValue(new Error('NoSuchKey'))

    const { statusCode } = await statusPage({
      uploadStatus: 'ready',
      form: { file: complete }
    })

    expect(statusCode).toBe(badGateway)
  })
})
