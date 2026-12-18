import {
  createAll,
  Button,
  Checkboxes,
  ErrorSummary,
  FileUpload,
  Radios,
  SkipLink
} from 'govuk-frontend'

import { reloadWhenChecked } from './reload-when-checked.js'

createAll(Button)
createAll(Checkboxes)
createAll(ErrorSummary)
createAll(FileUpload)
createAll(Radios)
createAll(SkipLink)

reloadWhenChecked()
