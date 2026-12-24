import { vi } from 'vitest'

import {
  checkEveryMs,
  checkingAttribute,
  reloadWhenChecked
} from './reload-when-checked.js'

describe('#reloadWhenChecked', () => {
  let reload

  beforeEach(() => {
    vi.useFakeTimers()
    reload = vi.fn()
    vi.stubGlobal('window', { location: { reload } })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const onPage = (checking) =>
    vi.stubGlobal('document', { querySelector: () => (checking ? {} : null) })
  const serve = (...responses) => {
    const fetch = vi.fn()
    responses.forEach((response) => fetch.mockImplementationOnce(response))
    vi.stubGlobal('fetch', fetch)
    return fetch
  }
  const page =
    (body, ok = true) =>
    async () =>
      new Response(body, { status: ok ? 200 : 500 })

  test('Should do nothing on other pages', async () => {
    onPage(false)
    const fetch = serve()

    reloadWhenChecked()
    await vi.advanceTimersByTimeAsync(checkEveryMs * 3)

    expect(fetch).not.toHaveBeenCalled()
  })

  test('Should keep checking until the scan is done, then reload once', async () => {
    onPage(true)
    const fetch = serve(
      page(`<div ${checkingAttribute}>`),
      async () => {
        throw new TypeError('offline')
      },
      page('error', false),
      page('<h1>File uploaded</h1>')
    )

    reloadWhenChecked()
    await vi.advanceTimersByTimeAsync(checkEveryMs * 3)
    expect(reload).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(checkEveryMs * 3)
    expect(fetch).toHaveBeenCalledTimes(4)
    expect(fetch).toHaveBeenCalledWith('')
    expect(reload).toHaveBeenCalledOnce()
  })

  test('Should not check again while a check is still running', async () => {
    onPage(true)
    const fetch = serve(() => new Promise(() => {}))

    reloadWhenChecked()
    await vi.advanceTimersByTimeAsync(checkEveryMs * 5)

    expect(fetch).toHaveBeenCalledOnce()
  })
})
