export function isCapacitorNative() {
  return typeof window !== 'undefined' && window.__LEDGER_PLATFORM__ === 'capacitor'
}

export function isApiAvailable() {
  return typeof window !== 'undefined' && typeof window.api?.auth?.login === 'function'
}

export function isElectronApiAvailable() {
  return isApiAvailable()
}

function toBlobParts(content, mime, encoding) {
  if (content instanceof Blob) return content
  if (content instanceof ArrayBuffer) return new Blob([content], { type: mime })
  if (content instanceof Uint8Array) {
    return new Blob([content], { type: mime })
  }
  if (encoding === 'base64' && typeof content === 'string') {
    const binary = atob(content)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return new Blob([bytes], { type: mime })
  }
  return new Blob([content], { type: mime })
}

async function contentToBase64(content, encoding) {
  if (encoding === 'base64' && typeof content === 'string') return content
  if (typeof content === 'string') {
    return btoa(unescape(encodeURIComponent(content)))
  }
  const blob = content instanceof Blob ? content : toBlobParts(content, 'application/octet-stream')
  const buffer = await blob.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export function downloadTextFile({ content, filename, mime }) {
  return downloadFile({ content, filename, mime })
}

export function downloadFile({ content, filename, mime, encoding }) {
  const blob = toBlobParts(content, mime ?? 'application/octet-stream', encoding)
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export async function shareOrDownloadText(options) {
  return shareOrDownloadFile(options)
}

export async function shareOrDownloadFile({
  content,
  filename,
  mime,
  title,
  destination = 'device',
  encoding
}) {
  const resolvedMime = mime ?? 'application/octet-stream'

  if (isCapacitorNative()) {
    const isBinary =
      encoding === 'base64' ||
      content instanceof Blob ||
      content instanceof ArrayBuffer ||
      content instanceof Uint8Array ||
      /\.(xlsx|xls|pdf)$/i.test(filename ?? '')

    if (destination === 'device') {
      const pickSave = window.__LEDGER_PICK_SAVE_FILE__
      if (pickSave) {
        try {
          const payload = isBinary
            ? {
                content: await contentToBase64(content, encoding),
                filename,
                mimeType: resolvedMime,
                encoding: 'base64'
              }
            : {
                content: typeof content === 'string' ? content : await new Response(content).text(),
                filename,
                mimeType: resolvedMime,
                encoding: 'utf8'
              }
          const saved = await pickSave(payload)
          return {
            savedToDevice: true,
            path: saved.displayPath ?? saved.filename ?? filename,
            displayPath: saved.displayPath ?? saved.filename ?? filename,
            filename: saved.filename ?? filename,
            uri: saved.uri
          }
        } catch (err) {
          if (err?.code === 'CANCELLED') return { cancelled: true }
          throw err
        }
      }
    }
    if (destination === 'app') {
      const saveFile = window.__LEDGER_SAVE_FILE__
      if (saveFile) {
        const payload = isBinary
          ? {
              content: await contentToBase64(content, encoding),
              filename,
              mimeType: resolvedMime,
              encoding: 'base64'
            }
          : {
              content: typeof content === 'string' ? content : await new Response(content).text(),
              filename,
              mimeType: resolvedMime
            }
        const saved = await saveFile(payload)
        return {
          savedInApp: true,
          path: saved.path,
          displayPath: saved.displayPath,
          filename: saved.filename ?? filename,
          uri: saved.uri
        }
      }
    }
    if (destination === 'share') {
      const shareFile = window.__LEDGER_SHARE_FILE__
      if (shareFile) {
        const payload = isBinary
          ? {
              content: await contentToBase64(content, encoding),
              filename,
              mimeType: resolvedMime,
              encoding: 'base64'
            }
          : {
              content: typeof content === 'string' ? content : await new Response(content).text(),
              filename,
              mimeType: resolvedMime
            }
        const uri = await shareFile(payload)
        return { shared: true, uri, filename }
      }
      const { Share } = await import('@capacitor/share')
      await Share.share({
        title: title ?? filename,
        text: typeof content === 'string' && encoding !== 'base64' ? content : filename,
        dialogTitle: title ?? filename
      })
      return { shared: true, filename }
    }
  }

  downloadFile({ content, filename, mime: resolvedMime, encoding })
  return { downloaded: true, filename }
}
