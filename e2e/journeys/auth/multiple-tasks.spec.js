import { test, expect } from '@playwright/test'

import { appInstances } from '../../support/app-instances.js'
import { signInAtStub, users } from '../../support/entra-stub.js'
import {
  findCookie,
  getWithCookie,
  redirectTarget
} from '../../support/http.js'
import { sessionCookieName } from '../../support/invariants.js'

/**
 * CDP runs several tasks of the service behind one load balancer, sharing
 * sessions through Redis. Two instances on one Redis stand in for that.
 */
const { taskA, taskB } = appInstances

test.describe('Multiple tasks', { tag: '@auth' }, () => {
  test('a session from one task works on another, and signing out on either ends it on both', async ({
    page,
    playwright
  }) => {
    await page.goto(`${taskA.url}/auth-test`)
    await signInAtStub(page, users.admin)
    await expect(page).toHaveURL(`${taskA.url}/auth-test`)
    const cookie = await findCookie(page.context(), sessionCookieName)

    await page.goto(`${taskB.url}/auth-test`)
    await expect(page.getByTestId('app-page-body')).toContainText(
      users.admin.claims.name
    )

    await page.getByRole('link', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(`${taskB.url}/`)

    const replay = await getWithCookie(
      playwright,
      `${taskA.url}/auth-test`,
      cookie
    )
    expect(replay.status()).toBe(302)
    expect(redirectTarget(replay).pathname).toBe('/auth/sign-in')
  })
})
