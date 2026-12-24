import { describeChange, sumOf, thousandthsOf } from './tonnes.js'

const firstVersion = 1

const timeOf = (isoDate) => new Date(isoDate).getTime()

const earliestOf = (isoDates) =>
  isoDates.reduce(
    (earliest, isoDate) =>
      earliest === null || timeOf(isoDate) < timeOf(earliest)
        ? isoDate
        : earliest,
    null
  )

const latestOf = (isoDates) =>
  isoDates.reduce(
    (latest, isoDate) =>
      latest === null || timeOf(isoDate) > timeOf(latest) ? isoDate : latest,
    null
  )

const isResubmitted = (submission) => submission.version > firstVersion

export const memberTotalOf = (submission) =>
  sumOf(
    (submission.tonnageEntries ?? []).map(({ tonnes }) => thousandthsOf(tonnes))
  )

export const memberOf = (submission) => ({
  memberOrgId: submission.memberOrgId,
  name: submission.memberName,
  bprn: submission.memberBprn,
  total: memberTotalOf(submission),
  submittedAt: submission.createdAtUtc
})

export const currentOf = (allVersions) =>
  allVersions.filter((submission) => submission.isCurrent !== false)

export function summaryOf(allVersions, caseSubmittedAt) {
  const currentSubmissions = currentOf(allVersions)
  const firstSubmissions = allVersions.filter(
    (submission) => !isResubmitted(submission)
  )
  const resubmissionCount = allVersions.length - firstSubmissions.length

  return {
    memberCount: currentSubmissions.length,
    total: sumOf(currentSubmissions.map(memberTotalOf)),
    isResubmission: resubmissionCount > 0,
    resubmissionCount,
    firstSubmittedAt:
      earliestOf(firstSubmissions.map(({ createdAtUtc }) => createdAtUtc)) ??
      caseSubmittedAt,
    lastSubmittedAt: latestOf(
      allVersions.map(({ createdAtUtc }) => createdAtUtc)
    )
  }
}

export const replacedVersionOf = (submission, allVersions) =>
  allVersions.find(
    (candidate) =>
      submission.supersedesSubmissionId &&
      candidate.id === submission.supersedesSubmissionId
  ) ??
  allVersions.find(
    (candidate) =>
      candidate.memberOrgId === submission.memberOrgId &&
      candidate.version === submission.version - 1
  ) ??
  null

export const resubmissionsOf = (allVersions) =>
  allVersions
    .filter(isResubmitted)
    .map((submission) => {
      const member = memberOf(submission)
      const replaced = replacedVersionOf(submission, allVersions)
      return {
        ...member,
        version: submission.version,
        change: replaced
          ? describeChange(member.total, memberTotalOf(replaced))
          : null
      }
    })
    .sort(
      (first, second) =>
        timeOf(second.submittedAt) - timeOf(first.submittedAt) ||
        first.name.localeCompare(second.name, 'en') ||
        second.version - first.version
    )

export const versionsOf = (memberVersions) =>
  [...memberVersions]
    .sort((first, second) => first.version - second.version)
    .map((submission) => ({
      version: submission.version,
      submittedAt: submission.createdAtUtc,
      total: memberTotalOf(submission),
      isCurrent: submission.isCurrent !== false
    }))

function chemistryTotalsOf(submission) {
  const totals = new Map()
  for (const entry of submission?.tonnageEntries ?? []) {
    const chemistry = entry.classification?.chemistry ?? 'Not provided'
    totals.set(
      chemistry,
      (totals.get(chemistry) ?? 0n) + thousandthsOf(entry.tonnes)
    )
  }
  return totals
}

export function compareByChemistry(currentSubmission, earlierSubmission) {
  const currentTotals = chemistryTotalsOf(currentSubmission)
  const earlierTotals = chemistryTotalsOf(earlierSubmission)
  const chemistries = [
    ...new Set([...currentTotals.keys(), ...earlierTotals.keys()])
  ].sort((first, second) => first.localeCompare(second, 'en'))

  const comparisonOf = (current, earlier) => ({
    current,
    earlier,
    change: describeChange(current, earlier)
  })

  return {
    rows: chemistries.map((chemistry) => ({
      chemistry,
      ...comparisonOf(
        currentTotals.get(chemistry) ?? 0n,
        earlierTotals.get(chemistry) ?? 0n
      )
    })),
    total: comparisonOf(
      sumOf([...currentTotals.values()]),
      sumOf([...earlierTotals.values()])
    )
  }
}
