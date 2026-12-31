/**
 * @returns a Content-Disposition header that downloads the file with the
 * name: plain in filename, where browsers that can't read filename* look,
 * and exactly in filename*
 */
export function attachmentHeader(fileName) {
  const plain = fileName.replaceAll(/[^\x20-\x7e]|["\\]/g, '_')
  const encoded = encodeURIComponent(fileName).replaceAll(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`
  )
  return `attachment; filename="${plain}"; filename*=UTF-8''${encoded}`
}
