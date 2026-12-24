import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

import { signInAtStub, users } from '../../support/entra-stub.js'
import { caseManagementStub } from '../../support/case-management-stub.js'
import { submitStub } from '../../support/submit-stub.js'
import { obligationsStub } from '../../support/obligations-stub.js'

/** Signs in at the stub, then waits for the callback's redirect to land on path. */
async function signInAs(page, user, path = '/auth-test') {
  await signInAtStub(page, user)
  await page.waitForURL(path)
}

const fixture = (name) =>
  new URL(`../../fixtures/${name}`, import.meta.url).pathname

async function uploadFile(page, name) {
  await page.locator('input[type=file]').setInputFiles(fixture(name))
  await page.getByRole('button', { name: 'Upload', exact: true }).click()
}

const unassignedCasePath = `/cases/${caseManagementStub.unassignedCaseId}`
const memberFiguresPath = `${unassignedCasePath}/members/${submitStub.memberOrgId}`
const memberVersionPath = `${unassignedCasePath}/members/${submitStub.resubmittedMemberOrgId}/versions/${submitStub.resubmittedVersion}`
const caseUnderReviewPath = `/cases/${caseManagementStub.caseUnderReviewByAdminId}`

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
    name: 'Cases (signed in)',
    path: '/cases',
    act: (page) => signInAs(page, users.admin, '/cases')
  },
  {
    name: 'Cases with nothing selected to assign',
    path: '/cases',
    hasErrors: true,
    act: async (page) => {
      await signInAs(page, users.admin, '/cases')
      await page.getByRole('button', { name: 'Assign to me' }).click()
      await page.getByRole('alert').waitFor()
    }
  },
  {
    name: 'Cases with no submissions on the tab',
    path: '/cases?tab=completed',
    act: (page) => signInAs(page, users.admin, '/cases?tab=completed')
  },
  {
    name: 'Case detail for an unassigned submission',
    path: unassignedCasePath,
    act: (page) => signInAs(page, users.admin, unassignedCasePath)
  },
  {
    name: 'Members of a submission',
    path: `${unassignedCasePath}/members`,
    act: (page) => signInAs(page, users.admin, `${unassignedCasePath}/members`)
  },
  {
    name: 'Members of a submission with no search matches',
    path: `${unassignedCasePath}/members?search=zebra`,
    act: (page) =>
      signInAs(page, users.admin, `${unassignedCasePath}/members?search=zebra`)
  },
  {
    name: 'Figures for a member of a submission',
    path: memberFiguresPath,
    act: (page) => signInAs(page, users.admin, memberFiguresPath)
  },
  {
    name: 'Figures in a resubmission',
    path: memberVersionPath,
    act: (page) => signInAs(page, users.admin, memberVersionPath)
  },
  {
    name: 'Resubmissions of a submission',
    path: `${unassignedCasePath}/resubmissions`,
    act: (page) =>
      signInAs(page, users.admin, `${unassignedCasePath}/resubmissions`)
  },
  {
    name: 'Case detail for a submission the user can decide',
    path: caseUnderReviewPath,
    act: (page) => signInAs(page, users.admin, caseUnderReviewPath)
  },
  {
    name: 'Accept a submission with no answer',
    path: `${caseUnderReviewPath}/accept`,
    hasErrors: true,
    act: async (page) => {
      await signInAs(page, users.admin, `${caseUnderReviewPath}/accept`)
      await page.getByRole('button', { name: 'Continue' }).click()
      await page.getByRole('alert').waitFor()
    }
  },
  {
    name: 'Reject a submission with no reason',
    path: `${caseUnderReviewPath}/reject`,
    hasErrors: true,
    act: async (page) => {
      await signInAs(page, users.admin, `${caseUnderReviewPath}/reject`)
      await page.getByRole('button', { name: 'Reject submission' }).click()
      await page.getByRole('alert').waitFor()
    }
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
    name: 'Upload (signed in)',
    path: '/upload',
    act: (page) => signInAs(page, users.admin, '/upload')
  },
  {
    name: 'Upload with no file chosen',
    path: '/upload',
    hasErrors: true,
    act: async (page) => {
      await signInAs(page, users.admin, '/upload')
      await page.getByRole('button', { name: 'Upload', exact: true }).click()
      await page.getByRole('alert').waitFor()
    }
  },
  {
    name: 'Upload being checked',
    path: '/upload',
    act: async (page) => {
      await signInAs(page, users.admin, '/upload')
      // Stops the page reloading itself when the scan finishes mid-test
      await page.addInitScript(() => {
        window.setInterval = () => 0
      })
      await uploadFile(page, 'handmade-valid.xlsx')
      await page
        .getByRole('heading', { name: "We're checking your file" })
        .waitFor()
    }
  },
  {
    name: 'Upload with row errors',
    path: '/upload',
    hasErrors: true,
    act: async (page) => {
      await signInAs(page, users.admin, '/upload')
      await uploadFile(page, 'handmade-row-errors.xlsx')
      await page.getByRole('table').waitFor()
    }
  },
  {
    name: 'File uploaded',
    path: '/upload',
    act: async (page) => {
      await signInAs(page, users.admin, '/upload')
      await uploadFile(page, 'handmade-valid.xlsx')
      await page.getByRole('heading', { name: 'File uploaded' }).waitFor()
    }
  },
  {
    name: 'No access',
    path: '/auth-test',
    act: (page) => signInAs(page, users.noRoles)
  }
]

/**
 * False positive on the GOV.UK file upload button. Its name is its label plus
 * all its visible text ("Upload your file, No file chosen, Choose file or drop
 * file"), but axe trips on the visually hidden comma in the middle.
 */
const isNotFileUploadName = ({ id, nodes }) =>
  id !== 'label-content-name-mismatch' ||
  nodes.some(({ html }) => !html.includes('govuk-file-upload-button'))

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
        violations
          .filter(isNotFileUploadName)
          .map(({ id, impact, help, nodes }) => ({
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
