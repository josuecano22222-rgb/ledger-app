import { registerPlugin } from '@capacitor/core'

const SaveFileNative = registerPlugin('SaveFile')

const MIME_BY_EXT = {
  csv: 'text/csv',
  json: 'application/json',
  xml: 'application/xml',
  txt: 'text/plain',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  pdf: 'application/pdf'
}

function mimeForFilename(filename, fallback = 'text/plain') {
  const ext = filename.split('.').pop()?.toLowerCase()
  return MIME_BY_EXT[ext] ?? fallback
}

function decodeContent(content, encoding) {
  if (encoding === 'base64' && typeof content === 'string') {
    const binary = atob(content)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return bytes
  }
  return content
}

async function saveViaFileSystemApi({ content, filename, mimeType, encoding }) {
  if (typeof window.showSaveFilePicker !== 'function') return null

  const ext = filename.includes('.') ? `.${filename.split('.').pop()}` : ''
  const mime = mimeType ?? mimeForFilename(filename)
  const payload = decodeContent(content, encoding)

  const handle = await window.showSaveFilePicker({
    suggestedName: filename,
    types: [
      {
        description: ext ? ext.slice(1).toUpperCase() : 'Export',
        accept: { [mime]: ext ? [ext] : [] }
      }
    ]
  })

  const writable = await handle.createWritable()
  await writable.write(payload)
  await writable.close()

  return {
    saved: true,
    savedToDevice: true,
    filename: handle.name ?? filename,
    displayPath: handle.name ?? filename,
    uri: null
  }
}

export async function pickSaveFileOnDevice({ content, filename, mimeType, encoding = 'utf8' }) {
  try {
    const fsResult = await saveViaFileSystemApi({ content, filename, mimeType, encoding })
    if (fsResult) return fsResult
  } catch (err) {
    if (err?.name === 'AbortError') {
      const cancel = new Error('User cancelled')
      cancel.code = 'CANCELLED'
      throw cancel
    }
    console.warn('[save-file] File System Access API failed, using native picker', err)
  }

  try {
    const result = await SaveFileNative.pickAndSave({
      content,
      filename,
      mimeType: mimeType ?? mimeForFilename(filename),
      encoding
    })
    return {
      saved: true,
      savedToDevice: true,
      filename: result.filename ?? filename,
      displayPath: result.displayPath ?? result.filename ?? filename,
      uri: result.uri ?? null
    }
  } catch (err) {
    if (err?.code === 'CANCELLED' || err?.message?.includes('cancel')) {
      const cancel = new Error('User cancelled')
      cancel.code = 'CANCELLED'
      throw cancel
    }
    throw err
  }
}
