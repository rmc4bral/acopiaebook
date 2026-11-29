import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { api, money } from '../lib/api'
import BookCover from '../components/BookCover'
import Icon from '../components/Icon'
import { QuoteRotator, useQuotes } from '../components/Shell'
import { Empty, Segmented, Spinner } from '../components/ui'

export const FILTER_LABELS = { q: 'Búsqueda', category: 'Categoría', author: 'Autor', language: 'Idioma', keyword: 'Palabra clave', year: 'Año', publisher: 'Editorial' }

export function BookCard({ book, i = 0 }) {
  return (
    <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.05, 0.4), duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
      <Link to={`/libro/${book.slug}`} className="bcard">
        <BookCover book={book} />
        <span className="bcard-meta">
          <span className="bcard-title">{book.title}</span>
          <span className="bcard-author">{book.author}</span>
          {book.price !== undefined && <span className="bcard-price">{money(book.price, book.currency)}</span>}
        </span>
      </Link>
    </motion.div>
  )
}

function FacetRow({ label, name, values, params, setParam }) {
  const entries = Object.entries(values || {})
  if (!entries.length) return null
  return (
    <div className="frow">
      <span className="label">{label}</span>
      <div className="frow-list">
        {entries.map(([v, n]) => (
          <button key={v} className={`chip ${params.get(name) === v ? 'is-on' : ''}`} onClick={() => setParam(name, params.get(name) === v ? '' : v)}>
            {name === 'keyword' ? `#${v}` : v}<sup>{n}</sup>
          </button>
        ))}
      </div>
    </div>
  )
}

export default function Store() {
  const [params, setParams] = useSearchParams()
  const [books, setBooks] = useState(null)
  const [facets, setFacets] = useState(null)
  const quotes = useQuotes()
  const sort = params.get('sort') || ''

  useEffect(() => { api('facets').then(setFacets).catch(() => {}) }, [])
  useEffect(() => {
    setBooks(null)
    api('books', { params: Object.fromEntries(params) }).then((r) => setBooks(r.books)).catch(() => setBooks([]))
  }, [params])

  const setParam = (k, v) => {
    const p = new URLSearchParams(params)
    if (v) p.set(k, v); else p.delete(k)
    setParams(p)
  }
  const active = Object.keys(FILTER_LABELS).filter((k) => params.get(k))

  return (
    <>
      <div className="store-quote"><QuoteRotator quotes={quotes?.quotes} /></div>
      <header className="phead">
        <div>
          <span className="label eyebrow">Catálogo</span>
          <h1>Tienda</h1>
          <p>Tocá cualquier dato de un libro (autor, categoría, idioma, año o palabra clave) para filtrar.</p>
        </div>
      </header>

      {facets && (
        <div className="filters">
          <FacetRow label="Categoría" name="category" values={facets.category} params={params} setParam={setParam} />
          <FacetRow label="Idioma" name="language" values={facets.language} params={params} setParam={setParam} />
          <FacetRow label="Año" name="year" values={facets.year} params={params} setParam={setParam} />
          <FacetRow label="Temas" name="keyword" values={facets.keyword} params={params} setParam={setParam} />
        </div>
      )}

      {active.length > 0 && (
        <div className="active-filters">
          <span className="label">Filtrando</span>
          {active.map((k) => (
            <button key={k} className="chip" onClick={() => setParam(k, '')}>
              <span className="faint">{FILTER_LABELS[k]}:</span> {params.get(k)} <Icon name="close" size={14} />
            </button>
          ))}
          <button className="chip" onClick={() => setParams({})}>Limpiar todo</button>
        </div>
      )}

      <div className="sortbar">
        <span className="muted">{books ? `${books.length} ${books.length === 1 ? 'libro' : 'libros'}` : ' '}</span>
        <Segmented value={sort} onChange={(v) => setParam('sort', v)} options={[
          { value: '', label: 'Destacados' }, { value: 'published', label: 'Recientes' }, { value: 'title', label: 'A–Z' }, { value: 'price', label: 'Precio' },
        ]} />
      </div>

      {!books ? <Spinner /> : books.length ? (
        <div className="bgrid">{books.map((b, i) => <BookCard key={b.id} book={b} i={i} />)}</div>
      ) : (
        <Empty title="No encontramos libros con esos filtros." action={<button className="btn btn-quiet" onClick={() => setParams({})}><span>Ver todo el catálogo</span></button>} />
      )}
    </>
  )
}
