import { readFileSync } from 'node:fs'

import { test, expect } from '@playwright/test'

import { signInAtStub, users } from '../../support/entra-stub.js'

const fixture = (name) =>
  readFileSync(new URL(`../../fixtures/${name}`, import.meta.url))
const workbook = fixture('handmade-valid.xlsx')
const xlsx = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/**
 * Uploads through the real CDP uploader in compose.yml, whose mock scanner
 * rejects any file with "virus" in its name.
 */
test.describe('Upload', { tag: '@upload' }, () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/upload')
    await signInAtStub(page, users.admin)
    await expect(
      page.getByRole('heading', { name: 'Upload an NPWD spreadsheet' })
    ).toBeVisible()
  })

  async function upload(page, file) {
    if (file) {
      await page.locator('input[type=file]').setInputFiles(file)
    }
    await page.getByRole('button', { name: 'Upload', exact: true }).click()
  }

  test('checks a clean workbook, then says it is uploaded', async ({
    page
  }) => {
    await upload(page, {
      name: 'workbook.xlsx',
      mimeType: xlsx,
      buffer: workbook
    })

    await expect(
      page.getByRole('heading', { name: "We're checking your file" })
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { name: 'File uploaded' })
    ).toBeVisible()
    await expect(page.getByText('workbook.xlsx')).toBeVisible()
    await expect(page.getByRole('table')).toContainText('Harbour Cells Ltd')
    await expect(
      page.getByRole('link', { name: 'BatteryBack 2025' })
    ).toHaveAttribute('href', '/obligations/2025/000000000000000000000001')
  })

  test('amends every row when the same file is uploaded again', async ({
    page
  }) => {
    const file = { name: 'workbook.xlsx', mimeType: xlsx, buffer: workbook }
    await upload(page, file)
    await expect(
      page.getByRole('heading', { name: 'File uploaded' })
    ).toBeVisible()

    await page.getByRole('link', { name: 'Upload another file' }).click()
    await upload(page, file)

    await expect(
      page.getByText('0 submissions created and 7 amended')
    ).toBeVisible()
  })

  for (const { name, file, error } of [
    {
      name: 'an infected file',
      file: { name: 'virus.xlsx', mimeType: xlsx, buffer: workbook },
      error: 'The selected file contains a virus'
    },
    {
      name: 'the wrong type of file',
      file: {
        name: 'notes.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('notes')
      },
      error: 'The file must be an Excel .xlsx spreadsheet'
    },
    {
      name: 'another type of file renamed to .xlsx',
      file: {
        name: 'renamed.xlsx',
        mimeType: xlsx,
        buffer: Buffer.from('notes')
      },
      error: 'The file must be an Excel .xlsx spreadsheet'
    },
    { name: 'no file', error: 'Select a file' }
  ]) {
    test(`says why it rejected ${name}`, async ({ page }) => {
      await upload(page, file)

      await expect(page.getByRole('alert')).toContainText(error)
    })
  }

  for (const { name, error, tables = 0 } of [
    {
      name: 'handmade-row-errors.xlsx',
      error: 'The spreadsheet has 14 errors',
      tables: 1
    },
    {
      name: 'handmade-missing-column.xlsx',
      error: 'Column "Other Tonnes" is missing'
    },
    {
      name: 'handmade-headers-only.xlsx',
      error: 'The spreadsheet has no rows with tonnes'
    },
    {
      name: 'npwd-template-headers-only.xlsx',
      error: 'Column "Scheme Reference Number" is missing'
    }
  ]) {
    test(`says what is wrong with ${name}`, async ({ page }) => {
      await upload(page, { name, mimeType: xlsx, buffer: fixture(name) })

      await expect(page.getByRole('alert')).toContainText(error)
      await expect(page.getByRole('table')).toHaveCount(tables)
    })
  }

  test('accepts a good file after a rejected one', async ({ page }) => {
    await upload(page)
    await expect(page.getByRole('alert')).toBeVisible()

    await upload(page, {
      name: 'workbook.xlsx',
      mimeType: xlsx,
      buffer: workbook
    })
    await expect(
      page.getByRole('heading', { name: 'File uploaded' })
    ).toBeVisible()
  })
})
