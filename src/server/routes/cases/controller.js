import Boom from '@hapi/boom'

import { callerOf } from '#/server/cases/caller.js'
import { organisationIdOf, statusOf } from '#/server/cases/case-display.js'
import { schemeNameOf } from '#/server/cases/case-submission.js'
import {
  assignCasesToCaller,
  maxCasesPerChange,
  unassignCases
} from '#/server/cases/change-assignment.js'
import { casePath } from '#/server/cases/get-case.js'
import { caseTabs, listCases } from '#/server/cases/list-cases.js'

const heading = 'View POM submissions'
const pageSize = 20
const defaultTab = 'unassigned'
const defaultSort = 'date'
const outcomeFlashKey = 'casesAssignmentOutcome'
const firstRowCheckboxId = 'select-case-1'

const selectionsByTab = {
  unassigned: {
    action: '/cases/assign-to-me',
    buttonText: 'Assign to me',
    buttonHiddenText: 'selected unassigned submissions',
    buttonClasses: ''
  },
  mine: {
    action: '/cases/unassign',
    buttonText: 'Unassign',
    buttonHiddenText: 'selected submissions assigned to me',
    buttonClasses: 'govuk-button--secondary'
  }
}

const countOfSubmissions = (count) =>
  `${count} ${count === 1 ? 'submission' : 'submissions'}`

const assignmentChanges = {
  assign: {
    change: assignCasesToCaller,
    changed: (count) => `${countOfSubmissions(count)} assigned to you`,
    failed: (count) =>
      `${countOfSubmissions(count)} could not be assigned to you. ${count === 1 ? 'It is' : 'They are'} already assigned or closed.`,
    logMessage: 'Case assignment failed'
  },
  unassign: {
    change: unassignCases,
    changed: (count) => `${countOfSubmissions(count)} unassigned`,
    failed: (count) =>
      `${countOfSubmissions(count)} could not be unassigned. ${count === 1 ? 'It is' : 'They are'} closed or no longer available.`,
    logMessage: 'Case unassignment failed'
  }
}

const tabText = {
  unassigned: {
    label: 'Unassigned',
    describe: (noun) => `unassigned ${noun}`
  },
  mine: {
    label: 'Assigned to me',
    describe: (noun) => `${noun} assigned to me`
  },
  team: {
    label: 'Assigned to others',
    describe: (noun) => `${noun} assigned to others`
  },
  completed: {
    label: 'Completed',
    describe: (noun) => `completed ${noun}`
  }
}

const sortableColumns = {
  name: { text: 'Organisation name', defaultDir: 'asc' },
  date: { text: 'Date submitted', defaultDir: 'desc' },
  status: { text: 'Submission status', defaultDir: 'asc' }
}

const ariaSortValues = { asc: 'ascending', desc: 'descending' }

const capitalised = (text) => text.charAt(0).toUpperCase() + text.slice(1)

const oppositeDir = (dir) => (dir === 'asc' ? 'desc' : 'asc')

function listHref({ tab, sort, dir, page }) {
  const params = new URLSearchParams({ tab, sort, dir })
  if (page > 1) {
    params.set('page', page)
  }
  return `/cases?${params}`
}

export function parseListQuery(query = {}) {
  const tab = caseTabs.includes(query.tab) ? query.tab : defaultTab
  const sort = Object.hasOwn(sortableColumns, query.sort)
    ? query.sort
    : defaultSort
  const dir = Object.hasOwn(ariaSortValues, query.dir)
    ? query.dir
    : sortableColumns[sort].defaultDir
  const requestedPage = Number(query.page)
  const page =
    Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  return { tab, sort, dir, page }
}

export function paginationPageNumbers(currentPage, pageCount) {
  const shown = [1, currentPage - 1, currentPage, currentPage + 1, pageCount]
  return [...new Set(shown)]
    .filter((pageNumber) => pageNumber >= 1 && pageNumber <= pageCount)
    .sort((a, b) => a - b)
}

function paginationViewModel({ tab, sort, dir, page }, totalCount) {
  const pageCount = Math.ceil(totalCount / pageSize)
  if (pageCount < 2) {
    return null
  }

  const href = (pageNumber) => listHref({ tab, sort, dir, page: pageNumber })
  const items = []
  let previousPageNumber = 0
  for (const pageNumber of paginationPageNumbers(page, pageCount)) {
    if (pageNumber - previousPageNumber > 1) {
      items.push({ ellipsis: true })
    }
    items.push({
      number: pageNumber,
      href: href(pageNumber),
      current: pageNumber === page
    })
    previousPageNumber = pageNumber
  }

  return {
    items,
    ...(page > 1 && { previous: { href: href(page - 1) } }),
    ...(page < pageCount && { next: { href: href(page + 1) } })
  }
}

function columnViewModels({ tab, sort, dir }) {
  return Object.entries(sortableColumns).map(
    ([column, { text, defaultDir }]) => {
      const isSorted = column === sort
      return {
        column,
        text,
        ariaSort: isSorted ? ariaSortValues[dir] : 'none',
        href: listHref({
          tab,
          sort: column,
          dir: isSorted ? oppositeDir(dir) : defaultDir
        })
      }
    }
  )
}

function rowViewModel(caseItem, index) {
  return {
    caseId: caseItem.id,
    href: casePath(caseItem.id),
    checkboxId: `select-case-${index + 1}`,
    organisationName: schemeNameOf(caseItem),
    organisationId: organisationIdOf(caseItem),
    submittedAt: caseItem.submittedAt,
    status: statusOf(caseItem)
  }
}

function viewModel(listQuery, casePagesByTab, outcome = {}) {
  const { tab, sort, dir, page } = listQuery
  const activePage = casePagesByTab[tab]
  const submissionNoun =
    activePage.totalCount === 1 ? 'submission' : 'submissions'
  const columns = columnViewModels(listQuery)

  return {
    pageTitle: outcome.error ? `Error: ${heading}` : heading,
    heading,
    errorList: outcome.error
      ? [{ text: outcome.error, href: `#${firstRowCheckboxId}` }]
      : [],
    successMessage: outcome.success,
    problemMessage: outcome.problem,
    selection: selectionsByTab[tab],
    listQuery: { tab, sort, dir, page },
    tabs: caseTabs.map((caseTab) => ({
      text: `${tabText[caseTab].label} (${casePagesByTab[caseTab].totalCount})`,
      href: listHref({ tab: caseTab, sort, dir }),
      current: caseTab === tab
    })),
    panelId: tab,
    totalCount: activePage.totalCount,
    countDescription: tabText[tab].describe(submissionNoun),
    tableCaption: capitalised(tabText[tab].describe('submissions')),
    nameColumn: columns.find(({ column }) => column === 'name'),
    dateColumn: columns.find(({ column }) => column === 'date'),
    statusColumn: columns.find(({ column }) => column === 'status'),
    rows: activePage.items.map(rowViewModel),
    pagination: paginationViewModel(listQuery, activePage.totalCount)
  }
}

export const casesController = {
  async handler(request, h) {
    const listQuery = parseListQuery(request.query)
    const { tab, sort, dir, page } = listQuery
    const caller = callerOf(request)

    let casePages
    try {
      casePages = await Promise.all(
        caseTabs.map((caseTab) =>
          caseTab === tab
            ? listCases({ ...caller, tab, sort, dir, page, pageSize })
            : listCases({ ...caller, tab: caseTab, page: 1, pageSize: 1 })
        )
      )
    } catch (error) {
      request.logger.warn(
        { statusCode: error.statusCode },
        'Case list lookup failed'
      )
      throw Boom.badGateway(error.message)
    }

    const casePagesByTab = Object.fromEntries(
      caseTabs.map((caseTab, index) => [caseTab, casePages[index]])
    )
    const activePage = casePagesByTab[tab]
    if (activePage.items.length === 0 && activePage.totalCount > 0) {
      const lastPage = Math.ceil(activePage.totalCount / pageSize)
      return h.redirect(listHref({ tab, sort, dir, page: lastPage }))
    }

    const outcome = request.yar.flash(outcomeFlashKey).at(0)
    return h.view('cases/index', viewModel(listQuery, casePagesByTab, outcome))
  }
}

export function selectedCaseIds(payload) {
  return [...new Set([payload?.caseIds].flat())]
    .filter((caseId) => typeof caseId === 'string' && caseId)
    .slice(0, maxCasesPerChange)
}

function assignmentController({ change, changed, failed, logMessage }) {
  return {
    async handler(request, h) {
      const backToList = () =>
        h.redirect(listHref(parseListQuery(request.payload)))
      const caseIds = selectedCaseIds(request.payload)
      if (caseIds.length === 0) {
        request.yar.flash(outcomeFlashKey, {
          error: 'Select at least one submission'
        })
        return backToList()
      }

      let counts
      try {
        counts = await change({
          ...callerOf(request),
          userName: request.auth.credentials.displayName,
          caseIds
        })
      } catch (error) {
        request.logger.warn({ statusCode: error.statusCode }, logMessage)
        throw Boom.badGateway(error.message)
      }

      request.yar.flash(outcomeFlashKey, {
        ...(counts.changedCount > 0 && {
          success: changed(counts.changedCount)
        }),
        ...(counts.failedCount > 0 && { problem: failed(counts.failedCount) })
      })
      return backToList()
    }
  }
}

export const assignToMeController = assignmentController(
  assignmentChanges.assign
)

export const unassignController = assignmentController(
  assignmentChanges.unassign
)
