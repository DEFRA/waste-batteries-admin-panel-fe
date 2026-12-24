/**
 * Fake waste-batteries-submit-backend for the e2e suite: upsert-batch creates
 * a submission the first time it sees its scheme, member, year and quarter,
 * and amends it after that, as the real one does.
 * Run by Playwright (playwright.config.js): `node e2e/support/submit-stub.js`
 */
import { createServer } from 'node:http'
import { text } from 'node:stream/consumers'
import { fileURLToPath } from 'node:url'

export const submitStub = {
  port: 3111,
  url: 'http://localhost:3111'
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const saved = new Set()
  createServer(async (req, res) => {
    const submissions = JSON.parse(await text(req))
    const results = submissions.map((submission, requestIndex) => {
      const key = [
        submission.schemeOrgId,
        submission.memberOrgId,
        submission.compliancePeriodYear,
        submission.compliancePeriodQuarter
      ].join('|')
      const action = saved.has(key) ? 'Amended' : 'Created'
      saved.add(key)
      return { requestIndex, id: `id-${requestIndex}`, action }
    })
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify(results))
  }).listen(submitStub.port)
}
