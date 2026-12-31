import { getUserSession } from '#/server/auth/entra-id.js'
import { paths } from '#/server/common/constants/paths.js'
import { attachmentHeader } from './content-disposition.js'

export function downloadResultFileController({ calculatorApi }) {
  return {
    async handler(request, h) {
      const { runId } = request.params
      const { accessToken } = getUserSession(request)

      try {
        const run = await calculatorApi.getCalculatorRun(accessToken, runId)
        if (!run) {
          return h.redirect(paths.standardError)
        }

        const file = await calculatorApi.downloadResultFile(accessToken, runId)
        // The API's content type as it is, as the .NET frontend sends it
        return h
          .response(file.body)
          .type(file.contentType)
          .charset(null)
          .header('Content-Disposition', attachmentHeader(file.fileName))
      } catch (error) {
        request.logger.error(
          error,
          `Could not download the results file for run ${runId}: ${error.message}`
        )
        return h.redirect(paths.downloadError)
      }
    }
  }
}

export const downloadErrorController = {
  handler(_request, h) {
    return h.view('file-download/download-error', {
      pageTitle: 'There was a problem downloading this file'
    })
  }
}
