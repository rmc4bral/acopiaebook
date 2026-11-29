// Cliente de la API PHP (api/index.php?r=ruta)
const BASE = '/api/'
/** Vista previa (GitHub Pages): sin PHP, la API corre dentro del navegador. */
export const PREVIEW = import.meta.env.VITE_PREVIEW === '1'

/** Enlace absoluto a una ruta de la app (funciona con o sin servidor). */
export function appLink(path) {
  return PREVIEW ? `${location.origin}${location.pathname}#${path}` : `${location.origin}${path}`
}

export async function api(route, options = {}) {
  if (PREVIEW) return (await import("./mock.js")).mockApi(route, options)
  const { method = "GET", body, params, form } = options
  const qs = new URLSearchParams({ r: route })
  if (params) for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') qs.set(k, v)
  const opts = { method, credentials: 'same-origin', headers: {} }
  if (method !== 'GET') opts.headers['X-Acopia'] = '1'
  if (form) opts.body = form
  else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json'
    opts.body = JSON.stringify(body)
  }
  let res
  try {
    res = await fetch(`${BASE}?${qs}`, opts)
  } catch {
    throw Object.assign(new Error('Sin conexión con el servidor.'), { status: 0 })
  }
  let data = {}
  try { data = await res.json() } catch { /* respuesta vacía */ }
  if (!res.ok) throw Object.assign(new Error(data.error || 'Ocurrió un error.'), { status: res.status, data })
  return data
}

export const pdfUrl = (bookId) => `${BASE}?r=reader/pdf&book=${bookId}`
export async function pdfSource(bookId) {
  if (PREVIEW) return (await import('./mock.js')).mockPdfSource(bookId)
  return pdfUrl(bookId)
}

export function money(v, cur = 'ARS') {
  if (!v) return 'Gratis'
  try {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency: cur, maximumFractionDigits: v % 1 ? 2 : 0 }).format(v)
  } catch {
    return `${cur} ${v}`
  }
}

export function fdate(s, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!s) return '—'
  const d = new Date(s.length <= 10 ? s + 'T12:00:00' : s.replace(' ', 'T') + 'Z')
  return isNaN(d) ? s : d.toLocaleDateString('es-AR', opts)
}
