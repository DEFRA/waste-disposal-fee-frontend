import { buffer } from 'node:stream/consumers'

import { config } from '#/config/config.js'
import { getUserSession } from '#/server/auth/entra-id.js'
import { sessionKeys } from '#/server/common/constants/session-keys.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  saveUpload,
  showConfirmation,
  showFileTooBig,
  showUploadErrors,
  showUploadPage,
  submitUpload
} from './upload-pages.js'

/**
 * Comfortably more than the 50KB a file may be, so a larger file gets the
 * page's own message rather than an error. Bodies over this get the same
 * message, without the file name being checked.
 */
const maxUploadBytes = 10 * 1024 * 1024

function yearInputs(request, clock) {
  return {
    sessionRelativeYear: request.yar.get(sessionKeys.relativeYear),
    now: clock(),
    relativeYearStartingMonth: config.get('relativeYearStartingMonth')
  }
}

function applySession(request, session = {}) {
  for (const [key, value] of Object.entries(session)) {
    if (value === null) {
      request.yar.clear(key)
    } else {
      request.yar.set(key, value)
    }
  }
}

function respond(request, h, result) {
  applySession(request, result.session)

  if (result.redirect) {
    return h.redirect(result.redirect)
  }

  return h.view(`csv-upload/${result.view}`, result.viewModel)
}

/**
 * The file comes as a stream of the bytes sent, so its type doesn't change
 * how it's read. A browser sends an empty file name when none was chosen.
 * @returns the file the form sent, or undefined when none was chosen
 */
async function uploadedFile(payload) {
  // As .NET, the first file if more than one is sent
  const [part] = [payload?.fileUpload].flat()

  if (!part?.hapi?.filename) {
    return undefined
  }

  return {
    filename: part.hapi.filename,
    bytes: new Uint8Array(await buffer(part))
  }
}

function pageRoute({ upload, clock }) {
  return {
    method: 'GET',
    path: upload.paths.page,
    handler: (request, h) =>
      respond(
        request,
        h,
        showUploadPage({ upload, ...yearInputs(request, clock) })
      )
  }
}

function uploadRoute({ upload, clock }) {
  return {
    method: 'POST',
    path: upload.paths.upload,
    options: {
      payload: {
        output: 'data',
        parse: true,
        multipart: { output: 'stream' },
        allow: 'multipart/form-data',
        maxBytes: maxUploadBytes,
        failAction(request, h, error) {
          if (error.output?.statusCode !== statusCodes.payloadTooLarge) {
            throw error
          }

          // Payload parsing comes before crumb makes the form's token
          request.server.plugins.crumb.generate(request, h)
          return respond(
            request,
            h,
            showFileTooBig({ upload, ...yearInputs(request, clock) })
          ).takeover()
        }
      }
    },
    handler: async (request, h) =>
      respond(
        request,
        h,
        submitUpload({
          upload,
          file: await uploadedFile(request.payload),
          ...yearInputs(request, clock)
        })
      )
  }
}

function processRoute({ upload, calculatorApi }) {
  return {
    method: 'POST',
    path: upload.paths.process,
    options: {
      // The uploading page's script sends its token in a header
      plugins: { crumb: { restful: true } }
    },
    async handler(request, h) {
      const { statusCode, session } = await saveUpload({
        upload,
        accessToken: getUserSession(request).accessToken,
        body: request.payload,
        calculatorApi
      })

      applySession(request, session)
      return h.response().code(statusCode)
    }
  }
}

function errorsRoute({ upload, clock }) {
  return {
    method: 'GET',
    path: upload.paths.errors,
    handler: (request, h) =>
      respond(
        request,
        h,
        showUploadErrors({
          upload,
          savedAnswer: request.yar.get(upload.sessionKey),
          ...yearInputs(request, clock)
        })
      )
  }
}

function templateRoute({ upload }) {
  return {
    method: 'GET',
    path: upload.paths.template,
    handler: (_request, h) =>
      h.file(upload.template.file, {
        mode: 'attachment',
        filename: upload.template.filename,
        // The file's path is the feature's own, not one from the request
        confine: false
      })
  }
}

function confirmationRoute({ upload, clock }) {
  return {
    method: 'GET',
    path: upload.paths.confirmation,
    handler: (request, h) =>
      respond(
        request,
        h,
        showConfirmation({ upload, ...yearInputs(request, clock) })
      )
  }
}

/**
 * The routes for one kind of CSV upload: its page, the form's target, saving
 * from the uploading page, the API's errors, the template and the
 * confirmation page.
 * @param {object} upload - see src/server/routes/default-parameters/upload.js
 */
export function csvUploadRoutes(options) {
  return [
    pageRoute(options),
    uploadRoute(options),
    processRoute(options),
    errorsRoute(options),
    templateRoute(options),
    confirmationRoute(options)
  ]
}
