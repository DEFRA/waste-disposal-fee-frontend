const boundary = '----test-boundary-7MA4YWxkTrZu0gW'

/**
 * A multipart/form-data body, as a browser sends a form with a file input.
 * @param {object} fields - text fields, by name
 * @param {Array<{ name: string, filename: string, contentType?: string, bytes: Uint8Array | string }>} files
 * @returns the payload and headers for server.inject
 */
export function multipartForm(fields = {}, files = []) {
  const parts = [
    ...Object.entries(fields).map(([name, value]) =>
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`
      )
    ),
    ...files.flatMap(({ name, filename, contentType = 'text/csv', bytes }) => [
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`
      ),
      Buffer.from(bytes),
      Buffer.from('\r\n')
    ]),
    Buffer.from(`--${boundary}--\r\n`)
  ]

  return {
    payload: Buffer.concat(parts),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` }
  }
}
