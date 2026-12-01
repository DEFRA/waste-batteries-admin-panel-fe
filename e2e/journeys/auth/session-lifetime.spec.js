import { test, expect } from '@playwright/test'
import fs from 'node:fs/promises'

import { appInstances, shortSessionTtlMs } from '../../support/app-instances.js'
import { entraStub, signInAtStub, users } from '../../support/entra-stub.js'
import {
  findCookie,
  getWithCookie,
  redirectTarget
} from '../../support/http.js'
import {
  expectNoTokensInBrowser,
  sessionCookieName
} from '../../support/invariants.js'

/**
 * Token refresh and the absolute session limit, on an instance that refreshes
 * on every request and ends sessions 8 seconds after sign-in.
 */
const instance = appInstances.shortSession
const authTestPath = '/auth-test'

test.use({ baseURL: instance.url })

async function expectAdminAccess(page) {
  await expect(page.getByTestId('app-page-body')).toContainText(
    'with roles: admin'
  )
}

test.describe('Session lifetime', { tag: '@auth' }, () => {
  test('refreshes the access token and keeps the user signed in with their roles', async ({
    page
  }) => {
    await page.goto(authTestPath)
    await signInAtStub(page, users.admin)
    await expectAdminAccess(page)

    await page.reload()

    await expectAdminAccess(page)
    await expectNoTokensInBrowser(page)
    await expect
      .poll(() => fs.readFile(instance.logFile, 'utf8'))
      .toContain('Authentication event: auth.refresh succeeded')
  })

  test('activity and refresh cannot keep a session past its absolute limit', async ({
    page,
    playwright
  }) => {
    await page.goto(authTestPath)
    await signInAtStub(page, users.admin)
    // Wait out the callback's meta refresh, or the first reload aborts it
    await expectAdminAccess(page)
    const signedInAt = Date.now()
    const cookie = await findCookie(page.context(), sessionCookieName)

    // Keep using the service, refreshing each time, until near the limit
    while (Date.now() - signedInAt < shortSessionTtlMs - 2000) {
      await page.reload()
      await expectAdminAccess(page)
      await page.waitForTimeout(1000)
    }
    await page.waitForTimeout(
      shortSessionTtlMs - (Date.now() - signedInAt) + 1000
    )

    await page.goto(authTestPath)
    await expect(page).toHaveURL(new RegExp(`^${entraStub.origin}/entra/`))

    // The browser dropped the cookie; the server must refuse it too
    const replay = await getWithCookie(
      playwright,
      `${instance.url}${authTestPath}`,
      cookie
    )
    expect(replay.status()).toBe(302)
    expect(redirectTarget(replay).pathname).toBe('/auth/sign-in')
  })
})
