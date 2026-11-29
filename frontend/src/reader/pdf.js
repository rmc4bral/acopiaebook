import { getDocument, GlobalWorkerOptions, TextLayer } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

export { getDocument, TextLayer }

/** Abre un PDF desde una URL o un ArrayBuffer/File. */
export async function openPdf(src) {
  const params = typeof src === 'string'
    ? { url: src, withCredentials: true, disableRange: true, disableAutoFetch: true }
    : { data: src }
  const task = getDocument({ ...params, isEvalSupported: false })
  const pdf = await task.promise
  tasks.set(pdf, task)
  return pdf
}

const tasks = new WeakMap()
/** Libera el documento y su worker. */
export function closePdf(pdf) {
  if (!pdf) return
  try { (tasks.get(pdf) || pdf).destroy?.() } catch { /* ya cerrado */ }
}

/** Lee metadatos y páginas de un PDF local (admin) y genera una portada desde la primera página. */
export async function inspectPdf(file) {
  const buf = await file.arrayBuffer()
  const pdf = await openPdf(new Uint8Array(buf))
  const meta = await pdf.getMetadata().catch(() => ({}))
  const page = await pdf.getPage(1)
  const vp0 = page.getViewport({ scale: 1 })
  const scale = 900 / vp0.width
  const vp = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = vp.width
  canvas.height = vp.height
  await page.render({ canvas, viewport: vp }).promise
  const cover = canvas.toDataURL('image/jpeg', 0.86)
  const info = meta.info || {}
  let date = ''
  const m = /D:(\d{4})(\d{2})(\d{2})/.exec(info.CreationDate || '')
  if (m) date = `${m[1]}-${m[2]}-${m[3]}`
  const out = { pages: pdf.numPages, title: info.Title || '', author: info.Author || '', keywords: info.Keywords || '', date, cover }
  closePdf(pdf)
  return out
}
