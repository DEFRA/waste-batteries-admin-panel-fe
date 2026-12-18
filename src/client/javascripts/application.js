import {
  createAll,
  Button,
  Checkboxes,
  ErrorSummary,
  FileUpload,
  Radios,
  SkipLink
} from 'govuk-frontend'

createAll(Button)
createAll(Checkboxes)
createAll(ErrorSummary)
createAll(FileUpload)
createAll(Radios)
createAll(SkipLink)

// Reloads the "We're checking your file" page when the virus scan finishes
const checkingAttribute = 'data-checking-upload'
const checkEveryMs = 2000
if (document.querySelector(`[${checkingAttribute}]`)) {
  const timer = setInterval(async () => {
    // An empty URL is this page, so no URL is built from the address bar
    const response = await fetch('').catch(() => null)
    if (response?.ok && !(await response.text()).includes(checkingAttribute)) {
      clearInterval(timer)
      window.location.reload()
    }
  }, checkEveryMs)
}
