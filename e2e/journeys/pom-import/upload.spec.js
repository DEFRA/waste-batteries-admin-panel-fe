import { test, expect } from '@playwright/test'

import { signInAtStub, users } from '../../support/entra-stub.js'

const fixture = (name) =>
  new URL(`../../fixtures/${name}`, import.meta.url).pathname

/**
 * The temporary NPWD POM import test page (EB-382): upload a workbook, see
 * the submissions or the row errors. Nothing is saved.
 */
test.describe('POM import', { tag: '@pom-import' }, () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/pom-import')
    await signInAtStub(page, users.admin)
    await expect(
      page.getByRole('heading', { name: 'Import an NPWD POM spreadsheet' })
    ).toBeVisible()
  })

  test('shows the submissions for a valid spreadsheet', async ({ page }) => {
    await page
      .getByLabel('Spreadsheet (.xlsx)')
      .setInputFiles(fixture('handmade-valid.xlsx'))
    await page.getByRole('button', { name: 'Upload' }).click()

    await expect(
      page.getByRole('heading', { name: '7 submissions' })
    ).toBeVisible()
    await expect(page.getByTestId('submissions')).toContainText(
      'Harbour Cells Ltd'
    )
  })

  test('lists every row error', async ({ page }) => {
    await page
      .getByLabel('Spreadsheet (.xlsx)')
      .setInputFiles(fixture('handmade-row-errors.xlsx'))
    await page.getByRole('button', { name: 'Upload' }).click()

    await expect(
      page.getByRole('heading', { name: 'File errors' })
    ).toBeVisible()
    await expect(page.getByRole('table')).toContainText(
      'BPRN, year and quarter already used on row 4'
    )
  })
})
