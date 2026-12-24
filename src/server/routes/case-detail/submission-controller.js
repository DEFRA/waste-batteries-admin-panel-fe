import Boom from '@hapi/boom'

import { submissionKeyOf } from '#/server/cases/case-submission.js'
import { casePath } from '#/server/cases/get-case.js'
import {
  isSamePeriod,
  periodLabel,
  previousPeriod,
  quarterNumbered,
  quarters,
  shortPeriodLabel
} from '#/server/pom-submissions/quarters.js'
import {
  compareByChemistry,
  memberOf,
  replacedVersionOf,
  resubmissionsOf,
  versionsOf
} from '#/server/pom-submissions/submission-summary.js'
import { formatTonnes } from '#/server/pom-submissions/tonnes.js'
import { paginationPageNumbers } from '#/server/routes/cases/controller.js'
import { loadCase } from './load-case.js'
import {
  loadSubmissions,
  memberFiguresPath,
  memberVersionPath,
  membersPath,
  resubmissionsPath,
  submissionHeaderOf
} from './submission.js'

const membersPerPage = 30
const maxSearchLength = 100
const maxMemberOrgIdLength = 200
const yearsOffered = 3
const defaultSort = 'member'
const fromResubmissions = 'resubmissions'
const firstVersionNumber = 1

const countOf = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`

const ariaSortValues = { asc: 'ascending', desc: 'descending' }

const compareText = (first, second) =>
  first.localeCompare(second, 'en', { sensitivity: 'base' })

const compareAmounts = (first, second) => {
  if (first === second) {
    return 0
  }
  return first < second ? -1 : 1
}

const sortableColumns = {
  member: {
    text: 'Member',
    defaultDir: 'asc',
    compare: (first, second) => compareText(first.name, second.name)
  },
  bprn: {
    text: 'BPRN',
    defaultDir: 'asc',
    compare: (first, second) => compareText(first.bprn, second.bprn)
  },
  tonnage: {
    text: 'Total tonnage',
    defaultDir: 'desc',
    compare: (first, second) => compareAmounts(first.total, second.total)
  }
}

const oppositeDir = (dir) => (dir === 'asc' ? 'desc' : 'asc')

async function loadCaseWithSubmission(request) {
  const caseItem = await loadCase(request)
  const submissionKey = submissionKeyOf(caseItem)
  if (!submissionKey) {
    throw Boom.notFound()
  }
  return { caseItem, submissionKey }
}

async function submissionsOrBadGateway(request, submissionKey, options) {
  try {
    return await loadSubmissions(request, submissionKey, options)
  } catch (error) {
    request.logger.warn(
      { statusCode: error.statusCode },
      'Submission lookup failed'
    )
    throw Boom.badGateway(error.message)
  }
}

export function parseMembersQuery(query = {}) {
  const search =
    typeof query.search === 'string'
      ? query.search.trim().slice(0, maxSearchLength)
      : ''
  const sort = Object.hasOwn(sortableColumns, query.sort)
    ? query.sort
    : defaultSort
  const dir = Object.hasOwn(ariaSortValues, query.dir)
    ? query.dir
    : sortableColumns[sort].defaultDir
  const requestedPage = Number(query.page)
  const page =
    Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  return { search, sort, dir, page }
}

function membersHref(caseId, { search, sort, dir, page }) {
  const params = new URLSearchParams()
  if (search) {
    params.set('search', search)
  }
  params.set('sort', sort)
  params.set('dir', dir)
  if (page > 1) {
    params.set('page', page)
  }
  return `${membersPath(caseId)}?${params}`
}

function matchingMembers(members, search) {
  if (!search) {
    return members
  }
  const sought = search.toLocaleLowerCase('en')
  return members.filter(
    ({ name, bprn }) =>
      name.toLocaleLowerCase('en').includes(sought) ||
      bprn.toLocaleLowerCase('en').includes(sought)
  )
}

function sortedMembers(members, { sort, dir }) {
  const { compare } = sortableColumns[sort]
  const direction = dir === 'asc' ? 1 : -1
  return [...members].sort(
    (first, second) =>
      direction * compare(first, second) || compareText(first.name, second.name)
  )
}

function paginationViewModel(caseId, membersQuery, pageCount) {
  if (pageCount < 2) {
    return null
  }

  const { page } = membersQuery
  const href = (pageNumber) =>
    membersHref(caseId, { ...membersQuery, page: pageNumber })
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

function columnViewModels(caseId, membersQuery) {
  const { sort, dir } = membersQuery
  return Object.fromEntries(
    Object.entries(sortableColumns).map(([column, { text, defaultDir }]) => {
      const isSorted = column === sort
      return [
        column,
        {
          text,
          ariaSort: isSorted ? ariaSortValues[dir] : 'none',
          href: membersHref(caseId, {
            ...membersQuery,
            sort: column,
            dir: isSorted ? oppositeDir(dir) : defaultDir,
            page: 1
          })
        }
      ]
    })
  )
}

function membersViewModel(caseItem, submissions, requestedQuery) {
  const submissionHeader = submissionHeaderOf(caseItem, 'members')
  const matches = sortedMembers(
    matchingMembers(submissions.map(memberOf), requestedQuery.search),
    requestedQuery
  )
  const pageCount = Math.max(1, Math.ceil(matches.length / membersPerPage))
  const membersQuery = {
    ...requestedQuery,
    page: Math.min(requestedQuery.page, pageCount)
  }
  const firstIndex = (membersQuery.page - 1) * membersPerPage
  const shown = matches.slice(firstIndex, firstIndex + membersPerPage)

  return {
    pageTitle: `Members, ${submissionHeader.heading}, ${submissionHeader.schemeName}`,
    submissionHeader,
    backHref: '/cases',
    search: membersQuery.search,
    sort: membersQuery.sort,
    dir: membersQuery.dir,
    searchAction: membersPath(caseItem.id),
    resetHref: membersPath(caseItem.id),
    matchCount: matches.length,
    firstShown: matches.length ? firstIndex + 1 : 0,
    lastShown: firstIndex + shown.length,
    columns: columnViewModels(caseItem.id, membersQuery),
    rows: shown.map((member) => ({
      name: member.name,
      bprn: member.bprn,
      total: formatTonnes(member.total),
      figuresHref: memberFiguresPath(caseItem.id, member.memberOrgId)
    })),
    pagination: paginationViewModel(caseItem.id, membersQuery, pageCount)
  }
}

export const caseMembersController = {
  async handler(request, h) {
    const { caseItem, submissionKey } = await loadCaseWithSubmission(request)
    const submissions = await submissionsOrBadGateway(request, submissionKey)
    return h.view(
      'case-detail/members',
      membersViewModel(caseItem, submissions, parseMembersQuery(request.query))
    )
  }
}

export const caseResubmissionsController = {
  async handler(request, h) {
    const { caseItem, submissionKey } = await loadCaseWithSubmission(request)
    const allVersions = await submissionsOrBadGateway(request, submissionKey, {
      includeSuperseded: true
    })
    const submissionHeader = submissionHeaderOf(caseItem, 'resubmissions')
    const resubmissions = resubmissionsOf(allVersions)
    const memberCount = new Set(
      resubmissions.map(({ memberOrgId }) => memberOrgId)
    ).size

    return h.view('case-detail/resubmissions', {
      pageTitle: `Resubmissions, ${submissionHeader.heading}, ${submissionHeader.schemeName}`,
      submissionHeader,
      backHref: '/cases',
      countText: `${countOf(resubmissions.length, 'resubmission')} from ${countOf(memberCount, 'member')}.`,
      rows: resubmissions.map((resubmission) => ({
        name: resubmission.name,
        bprn: resubmission.bprn,
        version: resubmission.version,
        resubmittedAt: resubmission.submittedAt,
        total: formatTonnes(resubmission.total),
        change: resubmission.change,
        figuresHref: memberVersionPath(
          caseItem.id,
          resubmission.memberOrgId,
          resubmission.version
        )
      }))
    })
  }
}

const formattedComparison = ({ current, earlier, change }) => ({
  current: formatTonnes(current),
  earlier: formatTonnes(earlier),
  change
})

export const caseMemberVersionController = {
  async handler(request, h) {
    const { caseItem, submissionKey } = await loadCaseWithSubmission(request)
    const { memberOrgId } = request.params
    const version = Number(request.params.version)
    if (
      memberOrgId.length > maxMemberOrgIdLength ||
      !Number.isInteger(version)
    ) {
      throw Boom.notFound()
    }

    const memberVersions = await submissionsOrBadGateway(
      request,
      submissionKey,
      { memberOrgId, includeSuperseded: true }
    )
    const shown = memberVersions.find(
      (submission) => submission.version === version
    )
    if (!shown) {
      throw Boom.notFound()
    }

    const replaced = replacedVersionOf(shown, memberVersions)
    const comparison = compareByChemistry(shown, replaced)
    const submissionHeader = submissionHeaderOf(caseItem)
    const versions = versionsOf(memberVersions)

    return h.view('case-detail/member-version', {
      pageTitle: `Version ${version} figures for ${shown.memberName}, ${submissionHeader.schemeName}`,
      heading: `Figures for ${shown.memberName}`,
      caption: `${submissionHeader.schemeName}, ${submissionHeader.heading}`,
      backHref: resubmissionsPath(caseItem.id),
      version,
      versionCount: versions.length,
      isFirstVersion: !replaced,
      submittedAt: shown.createdAtUtc,
      currentFiguresHref:
        shown.isCurrent === false
          ? memberFiguresPath(caseItem.id, memberOrgId)
          : null,
      shownColumn: `Version ${version}`,
      replacedColumn: replaced
        ? `Version ${replaced.version} (replaced)`
        : null,
      rows: comparison.rows.map(({ chemistry, ...amounts }) => ({
        chemistry,
        ...formattedComparison(amounts)
      })),
      total: formattedComparison(comparison.total),
      versions: versions.map((memberVersion) => ({
        text:
          memberVersion.version === firstVersionNumber
            ? `Version ${memberVersion.version} (first submission)`
            : `Version ${memberVersion.version}`,
        submittedAt: memberVersion.submittedAt,
        total: formatTonnes(memberVersion.total),
        isCurrent: memberVersion.isCurrent,
        isShown: memberVersion.version === version,
        href: memberVersionPath(caseItem.id, memberOrgId, memberVersion.version)
      }))
    })
  }
}

const yearsOfferedFor = (casePeriod) =>
  Array.from({ length: yearsOffered }, (_, index) => casePeriod.year - index)

function requestedPeriod(quarterNumber, year, offeredYears, fallback) {
  const quarter = quarterNumbered(Number(quarterNumber))
  const requestedYear = Number(year)
  return quarter && offeredYears.includes(requestedYear)
    ? { year: requestedYear, quarter }
    : fallback
}

export function parseFiguresQuery(query = {}, casePeriod) {
  const offeredYears = yearsOfferedFor(casePeriod)
  const shownPeriod = requestedPeriod(
    query.quarter,
    query.year,
    offeredYears,
    casePeriod
  )
  const comparedPeriod = requestedPeriod(
    query.compareQuarter,
    query.compareYear,
    offeredYears,
    previousPeriod(shownPeriod)
  )
  return { shownPeriod, comparedPeriod, offeredYears }
}

const selectItems = (values, selectedValue, textOf) =>
  values.map((value) => ({
    value,
    text: textOf(value),
    selected: value === selectedValue
  }))

const quarterItems = (selectedQuarter) =>
  selectItems(
    quarters.map(({ number }) => number),
    selectedQuarter.number,
    (number) => `${quarterNumbered(number).months} (Q${number})`
  )

const yearItems = (offeredYears, selectedYear) =>
  selectItems(offeredYears, selectedYear, String)

function memberSubmissionsByPeriod(request, submissionKey, memberOrgId) {
  const lookups = new Map()
  return (period) => {
    const lookupKey = `${period.year}:${period.quarter.number}`
    if (!lookups.has(lookupKey)) {
      lookups.set(
        lookupKey,
        submissionsOrBadGateway(
          request,
          { schemeOrgId: submissionKey.schemeOrgId, period },
          { memberOrgId }
        ).then(([submission]) => submission ?? null)
      )
    }
    return lookups.get(lookupKey)
  }
}

export const caseMemberFiguresController = {
  async handler(request, h) {
    const { caseItem, submissionKey } = await loadCaseWithSubmission(request)
    const { memberOrgId } = request.params
    if (memberOrgId.length > maxMemberOrgIdLength) {
      throw Boom.notFound()
    }

    const { shownPeriod, comparedPeriod, offeredYears } = parseFiguresQuery(
      request.query,
      submissionKey.period
    )
    const submissionFor = memberSubmissionsByPeriod(
      request,
      submissionKey,
      memberOrgId
    )
    const [caseSubmission, shownSubmission, comparedSubmission] =
      await Promise.all([
        submissionFor(submissionKey.period),
        submissionFor(shownPeriod),
        submissionFor(comparedPeriod)
      ])
    if (!caseSubmission) {
      throw Boom.notFound()
    }

    const submissionHeader = submissionHeaderOf(caseItem)
    const comparison = compareByChemistry(shownSubmission, comparedSubmission)
    const cameFromResubmissions = request.query.from === fromResubmissions

    return h.view('case-detail/member-figures', {
      pageTitle: `Figures for ${caseSubmission.memberName}, ${submissionHeader.schemeName}`,
      heading: `Figures for ${caseSubmission.memberName}`,
      caption: `${submissionHeader.schemeName}, ${submissionHeader.heading}`,
      backHref: cameFromResubmissions
        ? resubmissionsPath(caseItem.id)
        : membersPath(caseItem.id),
      from: cameFromResubmissions ? fromResubmissions : null,
      formAction: memberFiguresPath(caseItem.id, memberOrgId),
      quarterItems: quarterItems(shownPeriod.quarter),
      yearItems: yearItems(offeredYears, shownPeriod.year),
      compareQuarterItems: quarterItems(comparedPeriod.quarter),
      compareYearItems: yearItems(offeredYears, comparedPeriod.year),
      tableCaption: isSamePeriod(shownPeriod, comparedPeriod)
        ? `${periodLabel(shownPeriod)}, in tonnes`
        : `${periodLabel(shownPeriod)} compared with ${periodLabel(comparedPeriod)}, in tonnes`,
      shownColumn: shortPeriodLabel(shownPeriod),
      comparedColumn: shortPeriodLabel(comparedPeriod),
      rows: comparison.rows.map(({ chemistry, ...amounts }) => ({
        chemistry,
        ...formattedComparison(amounts)
      })),
      total: formattedComparison(comparison.total),
      caseHref: casePath(caseItem.id)
    })
  }
}
