import Boom from '@hapi/boom'

import { callerOf } from '#/server/cases/caller.js'
import { organisationIdOf, statusOf } from '#/server/cases/case-display.js'
import {
  assignCasesToCaller,
  unassignCases
} from '#/server/cases/change-assignment.js'
import { caseDecisions, decideCase } from '#/server/cases/decide-case.js'
import {
  schemeNameOf,
  submissionKeyOf
} from '#/server/cases/case-submission.js'
import { casePath } from '#/server/cases/get-case.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { summaryOf } from '#/server/pom-submissions/submission-summary.js'
import { formatTonnes } from '#/server/pom-submissions/tonnes.js'
import { loadCase } from './load-case.js'
import {
  loadSubmissions,
  resubmissionsPath,
  submissionHeaderOf
} from './submission.js'

const outcomeFlashKey = 'caseDetailOutcome'
const casesListHref = '/cases'
const confirmAcceptFieldId = 'confirmAccept'
const reasonFieldId = 'reason'
export const maxReasonLength = 1000

const organisationTypes = {
  COMPLIANCE_SCHEME: 'Compliance scheme',
  DIRECT_PRODUCER: 'Direct producer'
}

const refusedDecisionStatusCodes = new Set([
  statusCodes.badRequest,
  statusCodes.notFound,
  statusCodes.conflict
])

const decisionOutcomes = {
  accept: {
    decision: caseDecisions.accept,
    success: 'Submission accepted',
    refused:
      'This submission could not be accepted. It may have been reassigned or already decided.',
    logMessage: 'Case acceptance failed'
  },
  reject: {
    decision: caseDecisions.reject,
    success: 'Submission rejected',
    refused:
      'This submission could not be rejected. It may have been reassigned or already decided.',
    logMessage: 'Case rejection failed'
  }
}

const assignmentChanges = {
  assign: {
    change: assignCasesToCaller,
    success: 'Submission assigned to you',
    refused:
      'This submission could not be assigned to you. It is already assigned or closed.',
    logMessage: 'Case assignment failed'
  },
  unassign: {
    change: unassignCases,
    success: 'Submission unassigned',
    refused:
      'This submission could not be unassigned. It is closed or no longer available.',
    logMessage: 'Case unassignment failed'
  }
}

function permissionsOf(caseItem, userId) {
  const isAssignedToCaller = caseItem.assignedToId === userId
  const offeredActionIds = new Set(
    (caseItem.availableActions ?? []).map(({ actionId }) => actionId)
  )
  const canDecide = (decision) =>
    isAssignedToCaller && offeredActionIds.has(decision.actionId)

  return {
    canAccept: canDecide(caseDecisions.accept),
    canReject: canDecide(caseDecisions.reject),
    canAssignToMe: !caseItem.isTerminal && !caseItem.assignedToId,
    canUnassign: !caseItem.isTerminal && isAssignedToCaller
  }
}

function decisionHintOf(caseItem, permissions) {
  if (caseItem.isTerminal || permissions.canAccept || permissions.canReject) {
    return null
  }
  if (permissions.canAssignToMe) {
    return 'Assign this submission to yourself to accept or reject it.'
  }
  if (!permissions.canUnassign) {
    return `Only ${caseItem.assignedToName ?? 'the person it is assigned to'} can accept or reject this submission.`
  }
  return null
}

const submissionProblems = {
  notLinked: 'Submission details are not available for this case.',
  notFound: 'No submission was found for this scheme and quarter.',
  unavailable:
    'Submission details could not be loaded. You can still manage this case.'
}

async function submissionDetailsOf(request, caseItem) {
  const submissionKey = submissionKeyOf(caseItem)
  if (!submissionKey) {
    return { problem: submissionProblems.notLinked }
  }

  let submissions
  try {
    submissions = await loadSubmissions(request, submissionKey, {
      includeSuperseded: true
    })
  } catch (error) {
    request.logger.warn(
      { statusCode: error.statusCode },
      'Submission lookup failed'
    )
    return { problem: submissionProblems.unavailable }
  }
  if (submissions.length === 0) {
    return { problem: submissionProblems.notFound }
  }

  const summary = summaryOf(submissions, caseItem.submittedAt)
  return {
    submissionType: summary.isResubmission
      ? 'Resubmission'
      : 'First submission',
    firstSubmittedAt: summary.firstSubmittedAt,
    lastSubmittedAt: summary.lastSubmittedAt,
    resubmissionsHref: summary.isResubmission
      ? resubmissionsPath(caseItem.id)
      : null,
    memberCount: summary.memberCount,
    placedOnMarket: `${formatTonnes(summary.total)} tonnes`
  }
}

function detailViewModel(caseItem, userId, submission, outcome = {}) {
  const submissionHeader = submissionHeaderOf(caseItem, 'details')
  const permissions = permissionsOf(caseItem, userId)
  const href = casePath(caseItem.id)

  return {
    pageTitle: `${submissionHeader.schemeName} ${submissionHeader.heading}`,
    submissionHeader,
    submission,
    backHref: casesListHref,
    successMessage: outcome.success,
    problemMessage: outcome.problem,
    status: statusOf(caseItem),
    submittedAt: caseItem.submittedAt,
    assignedTo: caseItem.isTerminal
      ? null
      : (caseItem.assignedToName ?? 'Unassigned'),
    organisationId: organisationIdOf(caseItem),
    organisationType:
      organisationTypes[caseItem.producerType] ?? caseItem.producerType,
    rejectionReason: caseItem.decision?.reason,
    decidedBy: caseItem.closedByName,
    decidedAt: caseItem.closedAt,
    ...permissions,
    decisionHint: decisionHintOf(caseItem, permissions),
    assignToMeAction: `${href}/assign-to-me`,
    unassignAction: `${href}/unassign`,
    acceptHref: `${href}/accept`,
    rejectHref: `${href}/reject`
  }
}

function decisionFormViewModel(caseItem, { heading, errorText, fieldId }) {
  return {
    pageTitle: errorText ? `Error: ${heading}` : heading,
    heading,
    backHref: casePath(caseItem.id),
    errorText,
    errorList: errorText ? [{ text: errorText, href: `#${fieldId}` }] : []
  }
}

const acceptFormViewModel = (caseItem, errorText) =>
  decisionFormViewModel(caseItem, {
    heading: `Are you sure you want to accept this submission for ${schemeNameOf(caseItem)}?`,
    errorText,
    fieldId: confirmAcceptFieldId
  })

const rejectFormViewModel = (caseItem, errorText, reason = '') => ({
  ...decisionFormViewModel(caseItem, {
    heading: `Why are you rejecting the submission for ${schemeNameOf(caseItem)}?`,
    errorText,
    fieldId: reasonFieldId
  }),
  reason
})

const backToCase = (request, h) => h.redirect(casePath(request.params.caseId))

export const caseDetailController = {
  async handler(request, h) {
    const caseItem = await loadCase(request)
    const outcome = request.yar.flash(outcomeFlashKey).at(0)
    const submission = await submissionDetailsOf(request, caseItem)
    return h.view(
      'case-detail/index',
      detailViewModel(
        caseItem,
        request.auth.credentials.id,
        submission,
        outcome
      )
    )
  }
}

function assignmentController({ change, success, refused, logMessage }) {
  return {
    async handler(request, h) {
      const caseItem = await loadCase(request)

      let counts
      try {
        counts = await change({
          ...callerOf(request),
          userName: request.auth.credentials.displayName,
          caseIds: [caseItem.id]
        })
      } catch (error) {
        request.logger.warn({ statusCode: error.statusCode }, logMessage)
        throw Boom.badGateway(error.message)
      }

      request.yar.flash(
        outcomeFlashKey,
        counts.changedCount > 0 ? { success } : { problem: refused }
      )
      return backToCase(request, h)
    }
  }
}

export const assignCaseToMeController = assignmentController(
  assignmentChanges.assign
)

export const unassignCaseController = assignmentController(
  assignmentChanges.unassign
)

async function loadCaseToDecide(request, permission) {
  const caseItem = await loadCase(request)
  const permissions = permissionsOf(caseItem, request.auth.credentials.id)
  return permissions[permission] ? caseItem : null
}

async function decide(request, h, caseItem, outcome, reason) {
  const { decision, success, refused, logMessage } = outcome
  const { displayName, email } = request.auth.credentials
  try {
    await decideCase({
      ...callerOf(request),
      caseId: caseItem.id,
      decision,
      reason,
      userName: displayName,
      userEmail: email
    })
  } catch (error) {
    request.logger.warn({ statusCode: error.statusCode }, logMessage)
    if (!refusedDecisionStatusCodes.has(error.statusCode)) {
      throw Boom.badGateway(error.message)
    }
    request.yar.flash(outcomeFlashKey, { problem: refused })
    return backToCase(request, h)
  }

  request.yar.flash(outcomeFlashKey, { success })
  return backToCase(request, h)
}

export const acceptCaseFormController = {
  async handler(request, h) {
    const caseItem = await loadCaseToDecide(request, 'canAccept')
    return caseItem
      ? h.view('case-detail/accept', acceptFormViewModel(caseItem))
      : backToCase(request, h)
  }
}

export const acceptCaseController = {
  async handler(request, h) {
    const caseItem = await loadCaseToDecide(request, 'canAccept')
    const answer = request.payload?.confirmAccept
    if (!caseItem || answer === 'no') {
      return backToCase(request, h)
    }
    if (answer !== 'yes') {
      return h.view(
        'case-detail/accept',
        acceptFormViewModel(
          caseItem,
          'Select yes if you want to accept this submission'
        )
      )
    }
    return decide(request, h, caseItem, decisionOutcomes.accept)
  }
}

export function reasonErrorOf(reason) {
  if (!reason) {
    return 'Enter a reason for rejecting this submission'
  }
  return reason.length > maxReasonLength
    ? `Reason must be ${maxReasonLength.toLocaleString('en-GB')} characters or fewer`
    : null
}

export const rejectCaseFormController = {
  async handler(request, h) {
    const caseItem = await loadCaseToDecide(request, 'canReject')
    return caseItem
      ? h.view('case-detail/reject', rejectFormViewModel(caseItem))
      : backToCase(request, h)
  }
}

export const rejectCaseController = {
  async handler(request, h) {
    const caseItem = await loadCaseToDecide(request, 'canReject')
    if (!caseItem) {
      return backToCase(request, h)
    }

    const submittedReason = request.payload?.reason
    const reason =
      typeof submittedReason === 'string' ? submittedReason.trim() : ''
    const reasonError = reasonErrorOf(reason)
    if (reasonError) {
      return h.view(
        'case-detail/reject',
        rejectFormViewModel(caseItem, reasonError, reason)
      )
    }
    return decide(request, h, caseItem, decisionOutcomes.reject, reason)
  }
}
