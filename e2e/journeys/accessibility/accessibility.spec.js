import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

import { signInAtStub, users } from '../../support/entra-stub.js'
import { obligationsStub } from '../../support/obligations-stub.js'

/** Signs in at the stub, then waits for the callback's redirect to land on path. */
async function signInAs(page, user, path = '/auth-test') {
  await signInAtStub(page, user)
  await page.waitForURL(path)
}

const fixture = (name) =>
  new URL(`../../fixtures/${name}`, import.meta.url).pathname

/** Each page, and how to reach it. */
const pages = [
  { name: 'Home (signed out)', path: '/' },
  { name: 'About (signed out)', path: '/about' },
  { name: 'Not found', path: '/no-such-page' },
  {
    name: 'Auth test (signed in)',
    path: '/auth-test',
    act: (page) => signInAs(page, users.admin)
  },
  {
    name: 'Obligations (signed in)',
    path: '/obligations',
    act: (page) => signInAs(page, users.admin, '/obligations')
  },
  {
    name: 'Obligations with errors',
    path: '/obligations',
    hasErrors: true,
    act: async (page) => {
      await signInAs(page, users.admin, '/obligations')
      await page
        .getByRole('button', { name: 'View indicative obligation' })
        .click()
    }
  },
  {
    name: 'Indicative obligation (signed in)',
    path: `/obligations/2025/${obligationsStub.schemeOrgId}`,
    act: (page) =>
      signInAs(
        page,
        users.admin,
        `/obligations/2025/${obligationsStub.schemeOrgId}`
      )
  },
  {
    name: 'POM import (signed in)',
    path: '/pom-import',
    act: (page) => signInAs(page, users.admin, '/pom-import')
  },
  {
    name: 'POM import with no file chosen',
    path: '/pom-import',
    hasErrors: true,
    act: async (page) => {
      await signInAs(page, users.admin, '/pom-import')
      await page.getByRole('button', { name: 'Upload' }).click()
    }
  },
  {
    name: 'POM import showing row errors',
    path: '/pom-import',
    act: async (page) => {
      await signInAs(page, users.admin, '/pom-import')
      await page
        .getByLabel('Spreadsheet (.xlsx)')
        .setInputFiles(fixture('handmade-row-errors.xlsx'))
      await page.getByRole('button', { name: 'Upload' }).click()
      await page.getByRole('table').waitFor()
    }
  },
  {
    name: 'No access',
    path: '/auth-test',
    act: (page) => signInAs(page, users.noRoles)
  }
]

test.describe('Accessibility', { tag: '@a11y' }, () => {
  for (const { name, path, act, hasErrors } of pages) {
    const open = async (page) => {
      await page.goto(path)
      await act?.(page)
    }

    test(`${name} meets WCAG 2.2 AA`, async ({ page }) => {
      await open(page)

      const { violations } = await new AxeBuilder({ page })
        /**
         * Axe's tags are not cumulative, so AA means listing every level up to it.
         * best-practice adds axe's non-WCAG rules, such as landmarks.
         */
        .withTags([
          'wcag2a',
          'wcag2aa',
          'wcag21a',
          'wcag21aa',
          'wcag22a',
          'wcag22aa',
          'best-practice'
        ])
        .analyze()

      expect(
        violations.map(({ id, impact, help, nodes }) => ({
          id,
          impact,
          help,
          targets: nodes.map((node) => node.target.join(' '))
        }))
      ).toEqual([])
    })

    test(`${name} has a title that matches its heading`, async ({ page }) => {
      await open(page)

      // GOV.UK pattern: "<h1> | <service>", prefixed "Error: " when the page
      // shows a validation error, so screen readers announce it first
      const heading = (await page.locator('h1').innerText()).trim()
      const [titleStart] = (await page.title()).split(' | ')

      expect(titleStart).toBe(`${hasErrors ? 'Error: ' : ''}${heading}`)
    })
  }
})
