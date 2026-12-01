import { test, expect } from '@playwright/test'
import fs from 'node:fs/promises'

import { appInstances } from '../../support/app-instances.js'
import { jwtPattern } from '../../support/invariants.js'

/**
 * Runs after every journey (see the logs project in playwright.config.js), so
 * the app logs hold sign-in, refusal, refresh and sign-out from real
 * journeys. Checks each outcome was recorded and nothing sensitive was.
 */
test.describe('Auth logs', { tag: '@logs' }, () => {
  test('record each auth outcome and nothing sensitive', async () => {
    const logs = (
      await Promise.all(
        Object.values(appInstances).map(({ logFile }) =>
          fs.readFile(logFile, 'utf8')
        )
      )
    ).join('\n')

    for (const outcome of [
      'auth.login succeeded',
      'auth.login failed',
      'auth.refresh succeeded',
      'auth.logout succeeded'
    ]) {
      expect(logs).toContain(`Authentication event: ${outcome}`)
    }

    expect(logs, 'a token').not.toMatch(jwtPattern)
    expect(logs, 'the client secret').not.toContain('local-client-secret')
    // An iron-sealed cookie value: the session, yar or OIDC state cookie
    expect(logs, 'a cookie value').not.toContain('Fe26.2*')
    // The cancelled sign-in journey sends this as Entra's error description
    expect(logs, 'provider error text').not.toContain(
      'fake-private-error-description'
    )
  })
})
