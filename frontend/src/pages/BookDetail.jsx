import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, fdate, money } from '../lib/api'
import { useApp } from '../lib/app'
import BookCover from '../components/BookCover'
import DocumentForm from '../components/DocumentForm'
import Icon from '../components/Icon'
import { Button, Empty, Sheet, Spinner } from '../components/ui'
import { BookCard } from './Store'

function BuySheet({ book, open, onClose, onOwned }) {
  const { user, config, toast } = useApp()
  const nav = useNavigate()
  const [order, setOrder] = useState(book.pending_order || null)
  const [code, setCode] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const step = !user?.document ? 0 : code ? 2 : order ? 1 : 1

  const create = async () => {
    setBusy(true); setErr('')
    try {
      const r = await api('orders', { method: 'POST', body: { book_id: book.id } })
      setOrder(r.order)
      if (r.code) setCode(r.code)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const redeemNow = async () => {
    setBusy(true)
    try {
      await api('codes/redeem', { method: 'POST', body: { code } })
      toast('Libro desbloqueado. ¡Buena lectura!', 'ok')
      onOwned()
      nav(`/leer/${book.id}`)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <Sheet open={open} onClose={onClose} title={book.price ? 'Comprar ebook' : 'Obtener ebook'}>
      <div className="steps-mini">
        {['Documento', book.price ? 'Pago' : 'Pedido', 'Código'].map((s, i) => (
          <span key={s} className={i === step ? 'is-on' : i < step ? 'is-done' : ''}>{String(i + 1).padStart(2, '0')} {s}</span>
        ))}
      </div>
      {!user?.document ? (
        <>
          <p className="muted">Antes de tu primera compra asociá tu documento. Es el dato al que se vincula el número de serie de cada ebook.</p>
          <DocumentForm compact />
        </>
      ) : code ? (
        <>
          <span className="label">Tu código personal</span>
          <div className="bigcode">{code}</div>
          <p className="muted">Este código está firmado con tu cuenta y tu documento. No funciona en ninguna otra cuenta.</p>
          {err && <p className="field-error">{err}</p>}
          <div className="form-actions"><Button loading={busy} onClick={redeemNow} iconRight="right">Canjear y leer</Button></div>
        </>
      ) : order ? (
        <>
          <p>Pedido <span className="mono">{order.ref}</span> · <b>{money(Number(order.amount), order.currency)}</b></p>
          <div className="paybox">{config?.payment_instructions || 'Te contactaremos para coordinar el pago.'}</div>
          <p className="muted">Cuando se acredite el pago vas a recibir tu código por correo y también lo verás en <Link className="meta-link" to="/cuenta/pedidos">Pedidos</Link>.</p>
          <div className="form-actions">
            <Link to="/cuenta/canjear" className="btn btn-primary"><span>Ya tengo mi código</span><Icon name="right" size={18} className="btn-arrow" /></Link>
            <button className="btn btn-quiet" onClick={onClose}><span>Seguir explorando</span></button>
          </div>
        </>
      ) : (
        <>
          <div className="row" style={{ borderTop: 0 }}>
            <span><b>{book.title}</b><br /><span className="sub">{book.author}</span></span>
            <span className="price">{money(book.price, book.currency)}</span>
          </div>
          <p className="note-line"><Icon name="shield" size={16} />Se vinculará a {user.document.label}.</p>
          {err && <p className="field-error">{err}</p>}
          <div className="form-actions"><Button loading={busy} onClick={create} iconRight="right">{book.price ? 'Confirmar pedido' : 'Obtener gratis'}</Button></div>
        </>
      )}
    </Sheet>
  )
}

export default function BookDetail() {
  const { slug } = useParams()
  const [sp] = useSearchParams()
  const { user } = useApp()
  const nav = useNavigate()
  const loc = useLocation()
  const [book, setBook] = useState(undefined)
  const [buy, setBuy] = useState(false)

  const load = () => api('book', { params: { slug } }).then(setBook).catch(() => setBook(null))
  useEffect(() => { setBook(undefined); load() }, [slug, user?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (book?.id && sp.get('ref')) api('share/hit', { method: 'POST', body: { book_id: book.id, ref: sp.get('ref') } }).catch(() => {})
  }, [book?.id, sp])

  if (book === undefined) return <Spinner />
  if (!book) return <Empty title="Este libro no está disponible." action={<Link to="/tienda" className="btn btn-quiet"><span>Volver a la tienda</span></Link>} />

  const f = (k, v) => `/tienda?${k}=${encodeURIComponent(v)}`
  const meta = [
    ['Autor', book.author, f('author', book.author)],
    ['Categoría', book.category, f('category', book.category)],
    ['Idioma', book.language, f('language', book.language)],
    ['Publicación', book.published_at && fdate(book.published_at, { day: 'numeric', month: 'long', year: 'numeric' }), book.published_at && f('year', book.published_at.slice(0, 4))],
    ['Editorial', book.publisher, f('publisher', book.publisher)],
    ['Páginas', book.pages || null],
    ['ISBN', book.isbn || null],
  ].filter((m) => m[1])

  const onBuy = () => (user ? setBuy(true) : nav(`/ingresar?next=${encodeURIComponent(loc.pathname)}`))

  return (
    <>
      <div className="bdetail">
        <div className="bdetail-cover">
          <BookCover book={book} />
          <div className="reflect" aria-hidden="true"><BookCover book={book} /></div>
        </div>
        <div>
          <Link to="/tienda" className="chip" style={{ marginBottom: 24 }}><Icon name="left" size={16} /> Tienda</Link>
          <h1>{book.title}</h1>
          {book.subtitle && <p className="subtitle">{book.subtitle}</p>}
          <p className="byline">de <Link className="meta-link" to={f('author', book.author)}>{book.author}</Link></p>

          <div className="buybar">
            {book.owned ? (
              <>
                <Link to={`/leer/${book.id}`} className="btn btn-primary"><Icon name="book" size={18} /><span>Leer ahora</span></Link>
                <span className="status st-redeemed">En tu biblioteca</span>
              </>
            ) : (
              <>
                <span className="price">{money(book.price, book.currency)}</span>
                <Button onClick={onBuy} iconRight="right">{book.pending_order ? 'Ver mi pedido' : book.price ? 'Comprar' : 'Obtener gratis'}</Button>
                {book.pending_order && <span className="status st-pending">Pago pendiente</span>}
              </>
            )}
          </div>

          <p className="desc">{book.description}</p>

          <dl className="metalist">
            {meta.map(([k, v, to]) => (
              <div key={k} style={{ display: 'contents' }}>
                <dt className="label">{k}</dt>
                <dd>{to ? <Link className="meta-link" to={to}>{v}</Link> : v}</dd>
              </div>
            ))}
            {book.keywords.length > 0 && (
              <>
                <dt className="label">Temas</dt>
                <dd className="kw">{book.keywords.map((k) => <Link key={k} to={f('keyword', k)}>#{k}</Link>)}</dd>
              </>
            )}
          </dl>
        </div>
      </div>

      {book.related?.length > 0 && (
        <section className="related" style={{ marginTop: 72 }}>
          <h2>También te puede gustar</h2>
          <div className="bgrid">{book.related.map((b, i) => <BookCard key={b.id} book={b} i={i} />)}</div>
        </section>
      )}
      {!book.owned && <BuySheet key={book.pending_order?.ref || "new"} book={book} open={buy} onClose={() => { setBuy(false); load() }} onOwned={load} />}
    </>
  )
}
