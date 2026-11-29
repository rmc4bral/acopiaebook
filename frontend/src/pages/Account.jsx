import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { api, fdate, money } from '../lib/api'
import { useApp } from '../lib/app'
import BookCover from '../components/BookCover'
import DocumentForm from '../components/DocumentForm'
import Icon from '../components/Icon'
import { Button, Empty, Segmented, Spinner, TextInput } from '../components/ui'

const TABS = [
  { value: '', label: 'Biblioteca' },
  { value: 'pedidos', label: 'Pedidos y códigos' },
  { value: 'canjear', label: 'Canjear código' },
  { value: 'perfil', label: 'Perfil' },
]
const STATUS = { pending: 'Pago pendiente', paid: 'Pagado', cancelled: 'Cancelado', issued: 'Sin canjear', redeemed: 'Canjeado', revoked: 'Anulado' }

function Library() {
  const [books, setBooks] = useState(null)
  useEffect(() => { api('library').then((r) => setBooks(r.books)).catch(() => setBooks([])) }, [])
  if (!books) return <Spinner />
  if (!books.length) return (
    <Empty title="Tu biblioteca está esperando su primer libro." action={<Link to="/tienda" className="btn btn-primary"><span>Ir a la tienda</span><Icon name="right" size={18} className="btn-arrow" /></Link>}>
      Cuando canjees un código, el libro aparece acá listo para leer.
    </Empty>
  )
  return (
    <div className="lib-grid">
      {books.map((b, i) => (
        <motion.div key={b.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
          <Link to={`/leer/${b.id}`} className="bcard">
            <BookCover book={b} />
            <span className="bcard-meta">
              <span className="bcard-title">{b.title}</span>
              <span className="bcard-author">{b.progress ? `${b.progress}% leído · pág. ${b.last_page}` : 'Sin empezar'}</span>
              <span className="progress"><i style={{ width: `${b.progress}%` }} /></span>
            </span>
          </Link>
        </motion.div>
      ))}
    </div>
  )
}

function Orders() {
  const [data, setData] = useState(null)
  const nav = useNavigate()
  useEffect(() => { api('orders/mine').then(setData).catch(() => setData({ orders: [], codes: [] })) }, [])
  if (!data) return <Spinner />
  const items = [
    ...data.orders.map((o) => ({ ...o, kind: 'order' })),
    ...data.codes.map((c) => ({ ...c, kind: 'gift' })),
  ]
  if (!items.length) return <Empty title="Todavía no hiciste pedidos." />
  return (
    <div className="rows">
      {items.map((o, i) => (
        <div className="row" key={i}>
          <span>
            <Link to={`/libro/${o.slug}`}><b>{o.title}</b></Link>
            <div className="sub">
              {o.kind === 'order' ? <>Pedido <span className="mono">{o.ref}</span> · {money(Number(o.amount), o.currency)} · {fdate(o.created_at)}</> : <>Código enviado por Acopia · {fdate(o.created_at)}</>}
            </div>
            {o.code && (
              <div style={{ marginTop: 10, display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="mono" style={{ color: 'var(--accent)' }}>{o.code}</span>
                {o.code_status === 'issued' && <button className="btn btn-quiet" onClick={() => nav(`/cuenta/canjear?c=${o.code}`)}><span>Canjear</span></button>}
              </div>
            )}
          </span>
          <span className={`status st-${o.code_status || o.status}`}>{STATUS[o.code_status || o.status]}</span>
        </div>
      ))}
    </div>
  )
}

function Redeem() {
  const { user, toast } = useApp()
  const loc = useLocation()
  const nav = useNavigate()
  const [code, setCode] = useState(() => new URLSearchParams(loc.search).get('c') || '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)

  if (!user.document) return (
    <div className="redeem">
      <p className="muted" style={{ marginTop: 0 }}>Para canjear códigos necesitás tener tu documento asociado.</p>
      <DocumentForm />
    </div>
  )
  const fmt = (v) => {
    const c = v.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^ACP/, '').slice(0, 12)
    return c ? 'ACP-' + c.match(/.{1,4}/g).join('-') : ''
  }
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('')
    try {
      const r = await api('codes/redeem', { method: 'POST', body: { code } })
      setDone(r.book)
      toast(r.already ? 'Ese código ya estaba canjeado en tu cuenta.' : 'Libro desbloqueado.', 'ok')
    } catch (ex) { setErr(ex.message) } finally { setBusy(false) }
  }
  if (done) return (
    <div className="redeem">
      <span className="label">Desbloqueado</span>
      <h2 className="serif" style={{ fontSize: 'var(--t-2xl)', fontWeight: 400, margin: '10px 0 24px', lineHeight: 1 }}>{done.title}</h2>
      <div className="form-actions">
        <Button onClick={() => nav(`/leer/${done.id}`)} icon="book">Empezar a leer</Button>
        <button className="btn btn-quiet" onClick={() => { setDone(null); setCode('') }}><span>Canjear otro</span></button>
      </div>
    </div>
  )
  return (
    <form className="redeem" onSubmit={submit}>
      <TextInput label="Código de desbloqueo" placeholder="ACP-XXXX-XXXX-XXXX" value={code} onChange={(e) => setCode(fmt(e.target.value))} autoComplete="off" spellCheck={false} error={err} />
      <p className="note-line"><Icon name="shield" size={16} />Los códigos son personales: están firmados con tu cuenta y {user.document.label}. Si se ingresan en otra cuenta, se rechazan y el intento queda registrado.</p>
      <div className="form-actions"><Button loading={busy} disabled={code.length < 18} iconRight="right">Desbloquear</Button></div>
    </form>
  )
}

function Profile() {
  const { user, setUser, logout, toast } = useApp()
  const nav = useNavigate()
  const [f, setF] = useState({ name: user.name || '', password: '', new_password: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErr('')
    try {
      const r = await api('profile', { method: 'POST', body: f })
      setUser(r.user); setF({ ...f, password: '', new_password: '' }); toast('Perfil actualizado.', 'ok')
    } catch (ex) { setErr(ex.message) } finally { setBusy(false) }
  }
  return (
    <div className="profile-cols">
      <section>
        <h3>Datos personales</h3>
        <p>{user.email}{user.google ? ' · vinculada con Google' : ''}</p>
        <form onSubmit={save} className="form-grid">
          <TextInput className="span-2" label="Nombre" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          {user.has_password && <TextInput label="Contraseña actual" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="current-password" />}
          <TextInput className={user.has_password ? '' : 'span-2'} label={user.has_password ? 'Nueva contraseña' : 'Crear contraseña'} type="password" value={f.new_password} onChange={(e) => setF({ ...f, new_password: e.target.value })} autoComplete="new-password" hint="Opcional" />
          {err && <p className="field-error span-2">{err}</p>}
          <div className="form-actions span-2" style={{ marginTop: 0 }}>
            <Button loading={busy}>Guardar cambios</Button>
            <button type="button" className="btn btn-quiet" onClick={async () => { await logout(); nav('/') }}><Icon name="logout" size={18} /><span>Cerrar sesión</span></button>
          </div>
        </form>
      </section>
      <section>
        <h3>Documento de identidad</h3>
        <p>Es el dato al que se vincula el número de serie de cada ebook que comprás.</p>
        {user.document ? (
          <div className="docbadge"><Icon name="shield" size={20} /> {user.document.label} <span className="faint">· {user.document.country}</span></div>
        ) : <DocumentForm />}
      </section>
    </div>
  )
}

export default function Account() {
  const { user } = useApp()
  const { tab = '' } = useParams()
  const nav = useNavigate()
  const loc = useLocation()
  if (user === undefined) return <Spinner />
  if (!user) return <Navigate to={`/ingresar?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  const titles = { '': 'Mi biblioteca', pedidos: 'Pedidos y códigos', canjear: 'Canjear código', perfil: 'Mi cuenta' }
  return (
    <>
      <header className="phead">
        <div>
          <span className="label eyebrow">Hola{user.name ? `, ${user.name.split(' ')[0]}` : ''}</span>
          <h1>{titles[tab] ?? 'Mi cuenta'}</h1>
        </div>
      </header>
      <Segmented className="acc-tabs" value={tab} onChange={(v) => nav(`/cuenta${v ? '/' + v : ''}`)} options={TABS} />
      {tab === '' && <Library />}
      {tab === 'pedidos' && <Orders />}
      {tab === 'canjear' && <Redeem />}
      {tab === 'perfil' && <Profile />}
    </>
  )
}
