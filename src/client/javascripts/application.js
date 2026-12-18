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
if (document.querySelector(`[${checkingAttribute}]`)) {
  const timer = setInterval(async () => {
    const response = await fetch(window.location.href).catch(() => null)
    if (response?.ok && !(await response.text()).includes(checkingAttribute)) {
      clearInterval(timer)
      window.location.reload()
    }
  }, 2000)
}
