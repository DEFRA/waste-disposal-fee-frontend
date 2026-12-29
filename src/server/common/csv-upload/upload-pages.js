import { paths } from '#/server/common/constants/paths.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  financialYear,
  selectedRelativeYear
} from '#/server/common/helpers/relative-year.js'
import { fileErrorMessages, fileErrors } from './check-file.js'
import { readCsv } from './read-csv.js'
import { validationMessages } from './validation-problem.js'

/**
 * The pages for uploading a CSV file of values for the year, shared by each
 * kind of upload. `upload` describes one kind: see
 * src/server/routes/default-parameters/upload.js.
 */

function errorCount(errors) {
  return errors.length === 1
    ? 'The file contains 1 error'
    : `The file contains ${errors.length} errors`
}

/**
 * @returns the upload page's view model, showing errors when there are any
 */
export function uploadPage({ upload, relativeYear, errors = [] }) {
  const hasErrors = errors.length > 0

  return {
    pageTitle: hasErrors ? `Error: ${upload.title}` : upload.title,
    heading: upload.title,
    financialYear: financialYear(relativeYear),
    backLink: upload.paths.back,
    template: {
      description: upload.template.description,
      linkText: upload.template.linkText,
      href: upload.paths.template
    },
    uploadUrl: upload.paths.upload,
    errors,
    errorCount: hasErrors ? errorCount(errors) : undefined,
    fixHeading:
      errors.length > 1
        ? 'Fix the errors before uploading the file again'
        : 'Fix the error before uploading the file again'
  }
}

export function showUploadPage({
  upload,
  sessionRelativeYear,
  now,
  relativeYearStartingMonth
}) {
  const relativeYear = selectedRelativeYear({
    sessionRelativeYear,
    now,
    startingMonth: relativeYearStartingMonth
  })

  return { view: 'upload', viewModel: uploadPage({ upload, relativeYear }) }
}

/**
 * A request too big to read: its file isn't checked or read.
 */
export function showFileTooBig({
  upload,
  sessionRelativeYear,
  now,
  relativeYearStartingMonth
}) {
  const relativeYear = selectedRelativeYear({
    sessionRelativeYear,
    now,
    startingMonth: relativeYearStartingMonth
  })

  return {
    view: 'upload',
    viewModel: uploadPage({
      upload,
      relativeYear,
      errors: [fileErrorMessages.tooBig]
    })
  }
}

/**
 * Checks and reads the uploaded file. A file that can be read goes on to the
 * uploading page, whose script sends its values to be saved.
 * @param {{ filename: string, bytes: Uint8Array } | undefined} file
 */
export function submitUpload({
  upload,
  file,
  sessionRelativeYear,
  now,
  relativeYearStartingMonth
}) {
  const relativeYear = selectedRelativeYear({
    sessionRelativeYear,
    now,
    startingMonth: relativeYearStartingMonth
  })

  const problemsWithFile = fileErrors(file)
  if (problemsWithFile.length > 0) {
    return {
      view: 'upload',
      viewModel: uploadPage({ upload, relativeYear, errors: problemsWithFile })
    }
  }

  const { records, contentErrors } = readCsv(file.bytes, upload.columns)
  if (contentErrors.length > 0) {
    return {
      view: 'upload',
      viewModel: uploadPage({ upload, relativeYear, errors: contentErrors })
    }
  }

  return {
    view: 'uploading',
    viewModel: {
      pageTitle: 'Uploading file and validating data',
      processUrl: upload.paths.process,
      successUrl: upload.paths.confirmation,
      errorUrl: upload.paths.errors,
      payload: JSON.stringify(
        upload.saveRequest({ filename: file.filename, relativeYear, records })
      )
    }
  }
}

/**
 * Saves what the uploading page sends. When the API rejects it, its answer
 * is kept in the session for the errors page. A body that isn't what the
 * page sends is refused, leaving nothing for the errors page to show.
 */
export async function saveUpload({ upload, accessToken, body, calculatorApi }) {
  const saveRequest = upload.readSaveRequest(body)
  if (!saveRequest) {
    return { statusCode: statusCodes.badRequest, session: {} }
  }

  const result = await upload.save(calculatorApi, accessToken, saveRequest)

  return result.saved
    ? { statusCode: statusCodes.noContent, session: {} }
    : {
        statusCode: statusCodes.badRequest,
        session: { [upload.sessionKey]: result.body }
      }
}

/**
 * Shows the API's reasons for rejecting the upload, once. Anything else the
 * API answered, or nothing at all, is an unexpected error.
 */
export function showUploadErrors({
  upload,
  savedAnswer,
  sessionRelativeYear,
  now,
  relativeYearStartingMonth
}) {
  const session = { [upload.sessionKey]: null }
  const messages = validationMessages(savedAnswer)

  if (!messages) {
    return { redirect: paths.standardError, session }
  }

  const relativeYear = selectedRelativeYear({
    sessionRelativeYear,
    now,
    startingMonth: relativeYearStartingMonth
  })

  return {
    view: 'upload',
    viewModel: uploadPage({ upload, relativeYear, errors: messages }),
    session
  }
}

export function showConfirmation({
  upload,
  sessionRelativeYear,
  now,
  relativeYearStartingMonth
}) {
  const year = financialYear(
    selectedRelativeYear({
      sessionRelativeYear,
      now,
      startingMonth: relativeYearStartingMonth
    })
  )
  const title = upload.confirmation.title(year)

  return {
    view: 'saved',
    viewModel: {
      pageTitle: title,
      title,
      financialYear: year,
      viewLink: upload.confirmation.viewLink,
      viewLinkText: upload.confirmation.viewLinkText
    }
  }
}
