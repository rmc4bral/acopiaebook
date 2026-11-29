// ─────────────────────────────────────────────────────────────
// Modo vista previa (GitHub Pages): reproduce la API PHP dentro del navegador.
// Mismas rutas, mismas respuestas y mismas reglas (documento único, códigos
// firmados por cuenta, intentos bloqueados). Los datos quedan en este navegador.
// ─────────────────────────────────────────────────────────────
import seedBooks from '../../../sql/demo/books.json'

const KEY = 'acopia.preview.v1'
const SECRET = 'acopia-vista-previa'
const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const ASSET = (f) => `${import.meta.env.BASE_URL}demo/${f}`

let mem = null
const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ')
const err = (msg, status = 400, data = {}) => { throw Object.assign(new Error(msg), { status, data: { error: msg, ...data } }) }

function seed() {
  const t = now()
  const db = {
    seq: {}, users: [], books: [], orders: [], codes: [], attempts: [], library: [], highlights: [], bookmarks: [], progress: [], quotes: [],
    settings: {
      palette: 'prisma', tagline: 'Libros que se quedan con vos.', currency: 'ARS',
      payment_instructions: 'Transferí el importe al alias ACOPIA.LIBROS e indicá tu número de pedido en el concepto.\nApenas acreditemos el pago te enviamos tu código personal.\n\n(Vista previa: confirmá el pago vos mismo desde Administración → Pedidos.)',
    },
    session: null,
  }
  ins('users', { email: 'admin@acopia.demo', password: 'acopia-demo', name: 'R. Maldonado', role: 'admin', doc_type: 'DNI', doc_country: 'AR', doc_number: '11111111', google: false, avatar: null, created_at: t })
  seedBooks.forEach((b) => ins('books', {
    slug: b.slug, title: b.title, subtitle: b.subtitle || '', author: b.author, description: b.description, keywords: b.keywords, category: b.category,
    language: b.language, pages: b.pages, published_at: b.published_at, publisher: b.publisher || '', isbn: '', price: b.price, currency: 'ARS',
    cover_url: ASSET(b.cover), pdf: ASSET(b.pdf), status: 'published', featured: b.featured || 0, share_clicks: 0, created_at: t, updated_at: t,
  }))
  ;[
    ['El que lee mucho y anda mucho, ve mucho y sabe mucho.', 'Miguel de Cervantes', 'Don Quijote de la Mancha'],
    ['Los hermanos sean unidos, porque esa es la ley primera.', 'José Hernández', 'La vuelta de Martín Fierro'],
    ['Las ideas no se matan.', 'Domingo F. Sarmiento', 'Facundo'],
    ['Tenemos el arte para no morir de la verdad.', 'Friedrich Nietzsche', 'Fragmentos póstumos'],
    ['La lectura es a la mente lo que el ejercicio es al cuerpo.', 'Joseph Addison', 'The Tatler'],
    ['No es que tengamos poco tiempo, es que perdemos mucho.', 'Séneca', 'De la brevedad de la vida'],
  ].forEach(([text, author, source], i) => ins('quotes', { text, author, source, book_id: null, active: 1, sort: i, created_at: t }))
  return db

  function ins(table, row) { db.seq[table] = (db.seq[table] || 0) + 1; const r = { id: db.seq[table], ...row }; db[table].push(r); return r }
}

function load() {
  if (mem) return mem
  try { mem = JSON.parse(localStorage.getItem(KEY)) } catch { mem = null }
  if (!mem?.books) mem = seed()
  return mem
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(mem)) } catch { /* sin almacenamiento: queda en memoria */ } }
function insert(table, row) { const db = load(); db.seq[table] = (db.seq[table] || 0) + 1; const r = { id: db.seq[table], ...row }; db[table].push(r); return r }

/* PDFs subidos desde el panel: IndexedDB (no entran en localStorage) */
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('acopia-preview', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('pdfs')
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
}
async function putPdf(key, blob) { const d = await idb(); return new Promise((res, rej) => { const tx = d.transaction('pdfs', 'readwrite'); tx.objectStore('pdfs').put(blob, key); tx.oncomplete = res; tx.onerror = () => rej(tx.error) }) }
async function getPdf(key) { const d = await idb(); return new Promise((res) => { const q = d.transaction('pdfs').objectStore('pdfs').get(key); q.onsuccess = () => res(q.result); q.onerror = () => res(null) }) }

/* firma de códigos (HMAC-SHA256, igual que en PHP) */
const b32 = (bytes, n) => [...bytes].slice(0, n).map((b) => ALPHA[b & 31]).join('')
async function sign(rand, u, bookId) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const s = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`${rand}|${u.id}|${u.doc_country}${u.doc_type}${u.doc_number}|${bookId}`))
  return b32(new Uint8Array(s), 4)
}
async function issueCode(u, bookId, orderId = null) {
  const rand = b32(crypto.getRandomValues(new Uint8Array(16)), 8)
  const code = `ACP-${rand.slice(0, 4)}-${rand.slice(4)}-${await sign(rand, u, bookId)}`
  return insert('codes', { code, user_id: u.id, book_id: bookId, order_id: orderId, status: 'issued', created_at: now(), redeemed_at: null })
}
function normCode(raw) {
  let c = String(raw).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1').replace(/U/g, 'V')
  if (c.length === 15 && c.startsWith('ACP')) c = c.slice(3)
  return c.length === 12 ? `ACP-${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8)}` : ''
}

const mask = (n) => (n.length <= 3 ? n : '•'.repeat(n.length - 3) + n.slice(-3))
function pubUser(u) {
  if (!u) return null
  return {
    id: u.id, email: u.email, name: u.name, avatar: u.avatar, role: u.role, has_password: !!u.password, google: false,
    document: u.doc_number ? { label: `${u.doc_type} ${mask(u.doc_number)}`, type: u.doc_type, country: u.doc_country } : null, created_at: u.created_at,
  }
}
function pubBook(b) {
  const { pdf, ...rest } = b // eslint-disable-line no-unused-vars
  return { ...rest, keywords: String(b.keywords || '').split(',').map((s) => s.trim()).filter(Boolean) }
}
const me = () => load().users.find((u) => u.id === load().session) || null
const needUser = () => me() || err('Iniciá sesión para continuar.', 401)
const needAdmin = () => { const u = needUser(); if (u.role !== 'admin') err('Acceso solo para administración.', 403); return u }
const needDoc = (u) => { if (!u.doc_number) err('Antes de tu primera compra asociá tu documento de identidad.', 409, { need: 'document' }) }
const owns = (uid, bid) => load().library.some((l) => l.user_id === uid && l.book_id === bid)
const bookById = (id) => load().books.find((b) => b.id === Number(id))
function readerBook(u, id) {
  const b = bookById(id) || err('Libro no encontrado.', 404)
  if (u.role !== 'admin' && !owns(u.id, b.id)) err('Este libro no está desbloqueado en tu cuenta.', 403)
  return b
}
const published = () => load().books.filter((b) => b.status === 'published')
function countBy(list, fn) { const m = {}; list.forEach((x) => { const k = fn(x); if (k) m[k] = (m[k] || 0) + 1 }); return Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1])) }
function formToObj(fd) { const o = {}; for (const [k, v] of fd.entries()) o[k] = v; return o }
const fileToDataUrl = (f) => new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f) })

const R = {
  'GET config': () => ({ ...load().settings, google_client_id: null, app_url: location.origin, preview: true }),

  'GET books': (p) => {
    let list = published()
    for (const k of ['category', 'author', 'language', 'publisher']) if (p[k]) list = list.filter((b) => b[k] === p[k])
    if (p.year) list = list.filter((b) => (b.published_at || '').startsWith(p.year))
    if (p.keyword) list = list.filter((b) => pubBook(b).keywords.includes(p.keyword))
    if (p.q) { const q = p.q.toLowerCase(); list = list.filter((b) => `${b.title} ${b.author} ${b.keywords} ${b.description}`.toLowerCase().includes(q)) }
    const s = { title: (a, b) => a.title.localeCompare(b.title), price: (a, b) => a.price - b.price, published: (a, b) => (b.published_at || '').localeCompare(a.published_at || '') }[p.sort]
      || ((a, b) => b.featured - a.featured || b.created_at.localeCompare(a.created_at) || b.id - a.id)
    return { books: [...list].sort(s).map(pubBook) }
  },
  'GET facets': () => {
    const l = published()
    const kw = {}
    l.forEach((b) => pubBook(b).keywords.forEach((k) => { kw[k] = (kw[k] || 0) + 1 }))
    return {
      category: countBy(l, (b) => b.category), author: countBy(l, (b) => b.author), language: countBy(l, (b) => b.language),
      year: Object.fromEntries(Object.entries(countBy(l, (b) => (b.published_at || '').slice(0, 4))).sort((a, b) => b[0].localeCompare(a[0]))),
      keyword: Object.fromEntries(Object.entries(kw).sort((a, b) => b[1] - a[1]).slice(0, 30)),
    }
  },
  'GET book': (p) => {
    const b = published().find((x) => x.slug === p.slug) || err('Libro no encontrado.', 404)
    const u = me()
    const po = u && load().orders.filter((o) => o.user_id === u.id && o.book_id === b.id && o.status === 'pending').pop()
    return {
      ...pubBook(b), owned: u ? owns(u.id, b.id) : false,
      pending_order: po ? { ref: po.ref, status: po.status, amount: po.amount, currency: po.currency } : null,
      related: published().filter((x) => x.id !== b.id && (x.author === b.author || x.category === b.category)).slice(0, 6).map(pubBook),
    }
  },
  'POST share/hit': (_, body) => { const b = bookById(body.book_id); if (b && !sessionStorage.getItem(`hit${b.id}`)) { b.share_clicks++; sessionStorage.setItem(`hit${b.id}`, '1') } return { ok: true } },
  'GET quotes': () => ({
    quotes: load().quotes.filter((q) => q.active).sort((a, b) => a.sort - b.sort || b.id - a.id).map((q) => ({ ...q, slug: q.book_id ? bookById(q.book_id)?.slug : null })),
    new: [...published()].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id).slice(0, 5).map(pubBook),
  }),

  'GET auth/me': () => ({ user: pubUser(me()) }),
  'POST auth/register': (_, b) => {
    const email = String(b.email || '').toLowerCase().trim()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) err('Ingresá un correo válido.')
    if (String(b.password || '').length < 8) err('La contraseña debe tener al menos 8 caracteres.')
    if (load().users.some((u) => u.email === email)) err('Ya existe una cuenta con ese correo.', 409)
    const u = insert('users', { email, password: b.password, name: b.name || '', role: 'user', doc_type: null, doc_country: null, doc_number: null, avatar: null, created_at: now() })
    load().session = u.id
    return { user: pubUser(u) }
  },
  'POST auth/login': (_, b) => {
    const u = load().users.find((x) => x.email === String(b.email || '').toLowerCase().trim())
    if (!u || u.password !== b.password) err('Correo o contraseña incorrectos.', 401)
    load().session = u.id
    return { user: pubUser(u) }
  },
  'POST auth/google': () => err('El ingreso con Google funciona en la versión publicada en Hostinger.', 400),
  'POST auth/logout': () => { load().session = null; return { ok: true } },
  'POST auth/forgot': () => ({ ok: true }),
  'POST auth/reset': () => err('Disponible en la versión publicada en Hostinger.', 410),
  'POST profile': (_, b) => {
    const u = needUser()
    u.name = String(b.name || '').slice(0, 120)
    if (b.new_password) {
      if (u.password && u.password !== b.password) err('La contraseña actual no es correcta.', 401)
      if (b.new_password.length < 8) err('La nueva contraseña debe tener al menos 8 caracteres.')
      u.password = b.new_password
    }
    return { user: pubUser(u) }
  },
  'POST profile/document': (_, b) => {
    const u = needUser()
    const number = String(b.doc_number || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (!['DNI', 'PASAPORTE', 'CI', 'RUT', 'CPF', 'OTRO'].includes(b.doc_type)) err('Elegí el tipo de documento.')
    if (number.length < 5 || number.length > 20) err('El número de documento no parece válido.')
    if (u.doc_number && (load().codes.some((c) => c.user_id === u.id) || load().orders.some((o) => o.user_id === u.id && o.status !== 'cancelled'))) err('Tu documento ya está vinculado a compras. Para cambiarlo escribinos.', 409)
    if (load().users.some((x) => x.id !== u.id && x.doc_number === number && x.doc_type === b.doc_type && x.doc_country === b.doc_country)) err('Ese documento ya está asociado a otra cuenta.', 409)
    Object.assign(u, { doc_type: b.doc_type, doc_country: b.doc_country, doc_number: number })
    return { user: pubUser(u) }
  },
  'POST orders': async (_, body) => {
    const u = needUser(); needDoc(u)
    const b = published().find((x) => x.id === Number(body.book_id)) || err('Libro no disponible.', 404)
    if (owns(u.id, b.id)) err('Ya tenés este libro en tu biblioteca.', 409)
    const pend = load().orders.find((o) => o.user_id === u.id && o.book_id === b.id && o.status === 'pending')
    if (pend) return { order: pend, existing: true }
    const free = b.price <= 0
    const o = insert('orders', { ref: 'A' + b32(crypto.getRandomValues(new Uint8Array(8)), 7), user_id: u.id, book_id: b.id, amount: b.price, currency: b.currency, status: free ? 'paid' : 'pending', share_ref: sessionStorage.getItem('ref'), created_at: now(), paid_at: free ? now() : null })
    const code = free ? (await issueCode(u, b.id, o.id)).code : null
    return { order: o, code }
  },
  'GET orders/mine': () => {
    const u = needUser()
    const db = load()
    const orders = db.orders.filter((o) => o.user_id === u.id).reverse().map((o) => {
      const b = bookById(o.book_id); const c = db.codes.find((x) => x.order_id === o.id)
      return { ...o, title: b?.title, slug: b?.slug, book_id: o.book_id, code: c?.code, code_status: c?.status }
    })
    const codes = db.codes.filter((c) => c.user_id === u.id && !c.order_id).reverse().map((c) => ({ code: c.code, code_status: c.status, created_at: c.created_at, title: bookById(c.book_id)?.title, slug: bookById(c.book_id)?.slug, book_id: c.book_id }))
    return { orders, codes }
  },
  'POST codes/redeem': async (_, body) => {
    const u = needUser(); needDoc(u)
    const db = load()
    const since = new Date(Date.now() - 15 * 60000).toISOString().slice(0, 19).replace('T', ' ')
    if (db.attempts.filter((a) => a.user_id === u.id && a.created_at > since).length >= 8) err('Demasiados intentos fallidos. Probá de nuevo en 15 minutos.', 429)
    const log = (code, reason, owner = null) => { insert('attempts', { user_id: u.id, code, reason, owner_id: owner, ip: 'navegador', created_at: now() }); save() }
    const code = normCode(body.code || '')
    if (!code) { log(String(body.code).slice(0, 40), 'formato'); err('El formato del código no es válido. Debe verse como ACP-XXXX-XXXX-XXXX.') }
    const row = db.codes.find((c) => c.code === code)
    if (!row) { log(code, 'inexistente'); err('Ese código no existe. Revisá que esté bien escrito.') }
    if (row.user_id !== u.id) { log(code, 'otra_cuenta', row.user_id); err('Este código está asociado a otra cuenta y documento. No puede usarse aquí.', 403) }
    const rand = code.slice(4).replace(/-/g, '').slice(0, 8)
    if ((await sign(rand, u, row.book_id)) !== code.slice(-4)) { log(code, 'firma'); err('El código no coincide con el documento de esta cuenta.', 403) }
    if (row.status === 'revoked') err('Este código fue anulado. Escribinos si creés que es un error.', 410)
    const b = bookById(row.book_id)
    const book = { id: b.id, slug: b.slug, title: b.title }
    if (row.status === 'redeemed') return { already: true, book }
    Object.assign(row, { status: 'redeemed', redeemed_at: now() })
    if (!owns(u.id, b.id)) insert('library', { user_id: u.id, book_id: b.id, code_id: row.id, created_at: now() })
    return { already: false, book }
  },
  'GET library': () => {
    const u = needUser()
    const db = load()
    return {
      books: db.library.filter((l) => l.user_id === u.id).map((l) => {
        const b = bookById(l.book_id); const p = db.progress.find((x) => x.user_id === u.id && x.book_id === b.id)
        return { ...pubBook(b), last_page: p?.page || 0, progress: p?.total ? Math.round((p.page / p.total) * 100) : 0, _t: p?.updated_at || l.created_at }
      }).sort((a, b) => b._t.localeCompare(a._t)),
    }
  },

  'GET reader/state': (p) => {
    const u = needUser(); const b = readerBook(u, p.book); const db = load()
    const pr = db.progress.find((x) => x.user_id === u.id && x.book_id === b.id)
    return {
      book: pubBook(b), page: pr?.page || 1, reminder: pr?.reminder || null,
      highlights: db.highlights.filter((h) => h.user_id === u.id && h.book_id === b.id).sort((a, c) => a.page - c.page || a.id - c.id),
      bookmarks: db.bookmarks.filter((h) => h.user_id === u.id && h.book_id === b.id).sort((a, c) => a.page - c.page),
      license: `${u.name || u.email}${u.doc_number ? ` · ${u.doc_type} ${mask(u.doc_number)}` : ''}`,
    }
  },
  'POST reader/progress': (_, b) => { const u = needUser(); readerBook(u, b.book_id); upsertProgress(u.id, Number(b.book_id), { page: Math.max(1, b.page | 0), total: b.total | 0 }); return { ok: true } },
  'POST reader/reminder': (_, b) => {
    const u = needUser(); readerBook(u, b.book_id)
    if (b.reminder && !/^(daily|weekdays|weekend)@([01]\d|2[0-3]):[0-5]\d$/.test(b.reminder)) err('Recordatorio inválido.')
    upsertProgress(u.id, Number(b.book_id), { reminder: b.reminder || null }); return { ok: true }
  },
  'POST reader/highlight': (_, b) => {
    const u = needUser(); readerBook(u, b.book_id)
    const h = insert('highlights', { user_id: u.id, book_id: Number(b.book_id), page: b.page, text: String(b.text).slice(0, 4000), color: ['a', 'b', 'c', 'd'].includes(b.color) ? b.color : 'a', note: b.note || null, rects: b.rects, created_at: now() })
    return { id: h.id }
  },
  'POST reader/highlight/update': (_, b) => {
    const u = needUser(); const h = load().highlights.find((x) => x.id === b.id && x.user_id === u.id) || err('Resaltado no encontrado.', 404)
    if (b.color) h.color = b.color
    if ('note' in b) h.note = b.note || null
    return { ok: true }
  },
  'POST reader/highlight/delete': (_, b) => { const u = needUser(); const db = load(); db.highlights = db.highlights.filter((h) => !(h.id === b.id && h.user_id === u.id)); return { ok: true } },
  'POST reader/bookmark': (_, b) => {
    const u = needUser(); readerBook(u, b.book_id); const db = load()
    const ex = db.bookmarks.find((x) => x.user_id === u.id && x.book_id === Number(b.book_id) && x.page === b.page)
    if (ex) { db.bookmarks = db.bookmarks.filter((x) => x !== ex); return { on: false } }
    return { on: true, id: insert('bookmarks', { user_id: u.id, book_id: Number(b.book_id), page: b.page, label: b.label || '', created_at: now() }).id }
  },

  'GET admin/stats': () => {
    needAdmin(); const db = load(); const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 19).replace('T', ' ')
    const paid = db.orders.filter((o) => o.status === 'paid' && o.paid_at > since)
    return {
      books: published().length, drafts: db.books.filter((b) => b.status === 'draft').length, users: db.users.length,
      pending: db.orders.filter((o) => o.status === 'pending').length, sales30: paid.length, revenue30: paid.reduce((s, o) => s + Number(o.amount), 0),
      redeemed: db.codes.filter((c) => c.status === 'redeemed').length, blocked: db.attempts.filter((a) => ['otra_cuenta', 'firma'].includes(a.reason)).length,
      share_clicks: db.books.reduce((s, b) => s + b.share_clicks, 0),
    }
  },
  'GET admin/books': () => { needAdmin(); return { books: [...load().books].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map((b) => ({ ...pubBook(b), has_pdf: !!b.pdf, readers: load().library.filter((l) => l.book_id === b.id).length })) } },
  'GET admin/book': (p) => { needAdmin(); const b = bookById(p.id) || err('Libro no encontrado.', 404); return { book: { ...pubBook(b), has_pdf: !!b.pdf } } },
  'POST admin/books/save': async (_, __, form) => {
    needAdmin()
    const f = formToObj(form)
    if (!f.title?.trim() || !f.author?.trim()) err('Título y autor son obligatorios.')
    const db = load()
    const slugBase = (f.slug || f.title).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'libro'
    let slug = slugBase; let i = 2
    while (db.books.some((b) => b.slug === slug && b.id !== Number(f.id))) slug = `${slugBase}-${i++}`
    const fields = {
      title: f.title, subtitle: f.subtitle || '', author: f.author, description: f.description || '',
      keywords: [...new Set(String(f.keywords || '').split(',').map((s) => s.trim()).filter(Boolean))].join(','),
      category: f.category || '', language: f.language || 'Español', pages: Number(f.pages) || 0, published_at: f.published_at || null,
      publisher: f.publisher || '', isbn: f.isbn || '', price: Math.max(0, Number(String(f.price || 0).replace(',', '.')) || 0), currency: f.currency || 'ARS',
      status: f.status === 'published' ? 'published' : 'draft', featured: f.featured === '1' ? 1 : 0, slug, updated_at: now(),
    }
    let b = Number(f.id) ? bookById(f.id) : null
    if (b) Object.assign(b, fields)
    else b = insert('books', { ...fields, cover_url: null, pdf: null, share_clicks: 0, created_at: now() })
    const pdf = form.get('pdf')
    if (pdf instanceof Blob && pdf.size) {
      const head = new Uint8Array(await pdf.slice(0, 5).arrayBuffer())
      if (String.fromCharCode(...head) !== '%PDF-') err('El archivo no es un PDF válido.')
      await putPdf(`b${b.id}`, pdf)
      b.pdf = `idb:b${b.id}`
    }
    const cover = form.get('cover')
    if (cover instanceof Blob && cover.size) b.cover_url = await fileToDataUrl(cover)
    else if (f.cover_data) b.cover_url = f.cover_data
    if (b.status === 'published' && !b.pdf) { b.status = 'draft'; return { book: pubBook(b), warning: 'Se guardó como borrador: falta el PDF.' } }
    return { book: pubBook(b) }
  },
  'POST admin/books/delete': (_, b) => {
    needAdmin(); const db = load()
    if (db.library.some((l) => l.book_id === b.id)) err('Hay lectores con este libro: despublicalo en lugar de borrarlo.', 409)
    db.books = db.books.filter((x) => x.id !== b.id); db.orders = db.orders.filter((o) => o.book_id !== b.id); db.codes = db.codes.filter((c) => c.book_id !== b.id)
    return { ok: true }
  },
  'GET admin/orders': (p) => {
    needAdmin(); const db = load()
    return {
      orders: db.orders.filter((o) => !p.status || o.status === p.status).reverse().map((o) => {
        const u = db.users.find((x) => x.id === o.user_id); const c = db.codes.find((x) => x.order_id === o.id)
        return { ...o, email: u?.email, name: u?.name, doc_type: u?.doc_type, doc_number: u?.doc_number, title: bookById(o.book_id)?.title, code: c?.code, code_status: c?.status }
      }),
    }
  },
  'POST admin/orders/confirm': async (_, b) => {
    needAdmin(); const db = load()
    const o = db.orders.find((x) => x.id === b.id) || err('Pedido no encontrado.', 404)
    const ex = db.codes.find((c) => c.order_id === o.id)
    if (ex) return { code: ex.code }
    Object.assign(o, { status: 'paid', paid_at: now() })
    return { code: (await issueCode(db.users.find((u) => u.id === o.user_id), o.book_id, o.id)).code }
  },
  'POST admin/orders/cancel': (_, b) => { needAdmin(); const o = load().orders.find((x) => x.id === b.id && x.status === 'pending'); if (o) o.status = 'cancelled'; return { ok: true } },
  'GET admin/codes': () => {
    needAdmin(); const db = load(); const mail = (id) => db.users.find((u) => u.id === id)?.email
    return {
      codes: [...db.codes].reverse().map((c) => ({ ...c, email: mail(c.user_id), name: '', title: bookById(c.book_id)?.title })),
      attempts: [...db.attempts].reverse().slice(0, 100).map((a) => ({ ...a, email: mail(a.user_id), owner_email: a.owner_id ? mail(a.owner_id) : null })),
    }
  },
  'POST admin/codes/issue': async (_, b) => {
    needAdmin()
    const u = load().users.find((x) => x.email === String(b.email || '').toLowerCase().trim()) || err('No existe una cuenta con ese correo.', 404)
    if (!u.doc_number) err('Esa cuenta todavía no asoció su documento.', 409)
    const book = bookById(b.book_id) || err('Libro no encontrado.', 404)
    return { code: (await issueCode(u, book.id)).code }
  },
  'POST admin/codes/revoke': (_, b) => {
    needAdmin(); const db = load(); const c = db.codes.find((x) => x.id === b.id) || err('Código no encontrado.', 404)
    c.status = 'revoked'
    if (b.remove_access === '1') db.library = db.library.filter((l) => !(l.code_id === c.id))
    return { ok: true }
  },
  'GET admin/users': () => { needAdmin(); const db = load(); return { users: [...db.users].reverse().map((u) => ({ ...u, password: undefined, books: db.library.filter((l) => l.user_id === u.id).length })) } },
  'POST admin/users/role': (_, b) => { const a = needAdmin(); if (b.id === a.id) err('No podés cambiar tu propio rol.'); const u = load().users.find((x) => x.id === b.id); if (u) u.role = b.role === 'admin' ? 'admin' : 'user'; return { ok: true } },
  'POST admin/users/document': (_, b) => {
    needAdmin()
    if (load().codes.some((c) => c.user_id === b.id && c.status === 'issued')) err('El usuario tiene códigos sin canjear: anulalos antes de cambiar su documento.', 409)
    const u = load().users.find((x) => x.id === b.id); if (u) Object.assign(u, { doc_type: null, doc_country: null, doc_number: null }); return { ok: true }
  },
  'GET admin/quotes': () => { needAdmin(); return { quotes: [...load().quotes].sort((a, b) => a.sort - b.sort || b.id - a.id).map((q) => ({ ...q, book_title: q.book_id ? bookById(q.book_id)?.title : null })) } },
  'POST admin/quotes/save': (_, b) => {
    needAdmin(); if (!String(b.text || '').trim()) err('Escribí la cita.')
    const f = { text: b.text, author: b.author || '', source: b.source || '', book_id: Number(b.book_id) || null, active: b.active === '0' ? 0 : 1, sort: Number(b.sort) || 0 }
    const q = b.id && load().quotes.find((x) => x.id === b.id)
    if (q) Object.assign(q, f); else insert('quotes', { ...f, created_at: now() })
    return { ok: true }
  },
  'POST admin/quotes/delete': (_, b) => { needAdmin(); const db = load(); db.quotes = db.quotes.filter((q) => q.id !== b.id); return { ok: true } },
  'GET admin/settings': () => { needAdmin(); return { ...load().settings, google_configured: false, app_url: location.origin } },
  'POST admin/settings': (_, b) => {
    needAdmin(); const s = load().settings
    if (['prisma', 'lima', 'papel'].includes(b.palette)) s.palette = b.palette
    for (const k of ['tagline', 'payment_instructions', 'currency']) if (k in b) s[k] = b[k]
    return { ok: true }
  },
}

function upsertProgress(uid, bid, set) {
  const db = load()
  let p = db.progress.find((x) => x.user_id === uid && x.book_id === bid)
  if (!p) { p = { user_id: uid, book_id: bid, page: 1, total: 0, reminder: null }; db.progress.push(p) }
  Object.assign(p, set, { updated_at: now() })
}

export async function mockApi(route, { method = 'GET', body, params, form } = {}) {
  const fn = R[`${method} ${route}`]
  await new Promise((r) => setTimeout(r, 60)) // latencia mínima, como una red real
  if (!fn) err('Ruta inexistente.', 404)
  const res = await fn(params || {}, body || {}, form)
  save()
  return JSON.parse(JSON.stringify(res))
}

/** URL del PDF de un libro en la vista previa (archivo del repo o PDF subido desde el panel). */
export async function mockPdfSource(bookId) {
  const b = bookById(bookId)
  if (!b?.pdf) return null
  if (b.pdf.startsWith('idb:')) {
    const blob = await getPdf(b.pdf.slice(4))
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null
  }
  return b.pdf
}
