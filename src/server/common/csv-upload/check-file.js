// 50 KB
export const maxFileBytes = 51_200

export const fileErrorMessages = {
  notSelected: 'Please select a file',
  notCsv: 'Your file must have the extension .csv',
  tooBig: 'The CSV must be smaller than 50KB'
}

/**
 * @param {{ filename: string, bytes: Uint8Array } | undefined} file - the
 * uploaded file, or undefined when none was chosen
 * @returns the problems with the file itself, before its contents are read
 */
export function fileErrors(file) {
  if (!file) {
    return [fileErrorMessages.notSelected]
  }

  return [
    !file.filename.toLowerCase().endsWith('.csv') && fileErrorMessages.notCsv,
    file.bytes.length > maxFileBytes && fileErrorMessages.tooBig
  ].filter(Boolean)
}
