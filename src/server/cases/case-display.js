const statuses = {
  SUBMITTED: { text: 'Submitted', tagClass: 'govuk-tag--blue' },
  UNDER_REVIEW: { text: 'Under review', tagClass: 'govuk-tag--yellow' },
  ACCEPTED: { text: 'Accepted', tagClass: 'govuk-tag--green' },
  REJECTED: { text: 'Rejected', tagClass: 'govuk-tag--red' }
}

const notProvided = 'Not provided'

export const statusOf = (caseItem) =>
  statuses[caseItem.stateId] ?? {
    text: caseItem.stateId,
    tagClass: 'govuk-tag--grey'
  }

export const organisationNameOf = (caseItem) =>
  caseItem.displayData?.organisationName?.value ?? notProvided

export const organisationIdOf = (caseItem) =>
  caseItem.displayData?.organisationReference?.value ?? notProvided
