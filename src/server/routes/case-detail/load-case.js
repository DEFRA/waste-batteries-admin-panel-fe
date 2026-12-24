import Boom from '@hapi/boom'

import { callerOf } from '#/server/cases/caller.js'
import { getCase } from '#/server/cases/get-case.js'

const caseIdPattern = /^[0-9A-Za-z]{1,128}$/

export async function loadCase(request) {
  const { caseId } = request.params
  if (!caseIdPattern.test(caseId)) {
    throw Boom.notFound()
  }

  let caseItem
  try {
    caseItem = await getCase({ ...callerOf(request), caseId })
  } catch (error) {
    request.logger.warn({ statusCode: error.statusCode }, 'Case lookup failed')
    throw Boom.badGateway(error.message)
  }
  if (!caseItem) {
    throw Boom.notFound()
  }
  return caseItem
}
