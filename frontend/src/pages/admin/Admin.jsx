import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { api, fdate, money } from '../../lib/api'
import { applyPalette, PALETTES, useApp } from '../../lib/app'
import BookCover from '../../components/BookCover'
import Icon from '../../components/Icon'
import { Button, ConfirmButton, Empty, IconButton, Segmented, Select, Sheet, Spinner, TextArea, TextInput, Toggle } from '../../components/ui'
import BookForm from './BookForm'

const SECTIONS = [
  { value: '', label: 'Resumen' },
  { value: 'libros', label: 'Libros' },
  { value: 'pedidos', label: 'Pedidos' },
  { value: 'codigos', label: 'Códigos' },
  { value: 'usuarios', label: 'Usuarios' },
  { value: 'citas', label: 'Citas' },
  { value: 'ajustes', label: 'Ajustes' },
]
const ST = { pending: 'Pendiente', paid: 'Pagado', cancelled: 'Cancelado', issued: 'Sin canjear', redeemed: 'Canjeado', revoked: 'Anulado', draft: 'Borrador', published: 'Publicado' }
const REASONS = { otra_cuenta: 'Código de otra cuenta', firma: 'Firma no coincide', inexistente: 'Inexistente', formato: 'Formato inválido' }

function useLoad(route, params) {
  const [data, setData] = useState(null)
  const key = JSON.stringify(params || {})
  const load = useCallback(() => api(route, { params: JSON.parse(key) }).then(setData).catch(() => setData({})), [route, key])
  useEffect(() => { load() }, [load])
  return [data, load]
}

function Stats() {
  const [s] = useLoad('admin/stats')
  if (!s) return <Spinner />
  const items = [
    ['Libros publicados', s.books, `${s.drafts} en borrador`, '/admin/libros'],
    ['Pedidos pendientes', s.pending, 'Confirmá el pago para emitir el código', '/admin/pedidos'],
    ['Ventas · 30 días', s.sales30, money(s.revenue30), '/admin/pedidos'],
    ['Usuarios', s.users, `${s.redeemed} códigos canjeados`, '/admin/usuarios'],
    ['Intentos bloqueados', s.blocked, 'Códigos usados en otra cuenta', '/admin/codigos'],
    ['Visitas por frases', s.share_clicks, 'Llegadas desde imágenes compartidas', '/admin/libros'],
  ]
  return (
    <div className="kpis">
      {items.map(([label, n, sub, to], i) => (
        <motion.div key={label} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
          <Link to={to} className="kpi">
            <span className="label">{label}</span>
            <b className="serif">{n}</b>
            <small className="muted">{sub}</small>
          </Link>
        </motion.div>
      ))}
    </div>
  )
}

function Books() {
  const [d] = useLoad('admin/books')
  const nav = useNavigate()
  if (!d) return <Spinner />
  return (
    <>
      <div className="adm-actions"><Button icon="plus" onClick={() => nav('/admin/libros/nuevo')}>Nuevo libro</Button></div>
      {!d.books?.length ? <Empty title="Todavía no hay libros cargados." /> : (
        <div className="table">
          <div className="tr th"><span /><span>Libro</span><span className="hide-sm">Categoría</span><span>Precio</span><span className="hide-sm">Lectores</span><span>Estado</span></div>
          {d.books.map((b) => (
            <Link key={b.id} to={`/admin/libros/${b.id}`} className="tr">
              <span><BookCover book={b} className="tcover" /></span>
              <span><b>{b.title}</b><small className="muted">{b.author}{!b.has_pdf && ' · sin PDF'}</small></span>
              <span className="hide-sm muted">{b.category || '—'}</span>
              <span>{money(b.price, b.currency)}</span>
              <span className="hide-sm">{b.readers} <small className="faint">· {b.share_clicks} visitas</small></span>
              <span className={`status st-${b.status}`}>{ST[b.status]}</span>
            </Link>
          ))}
        </div>
      )}
    </>
  )
}

function Orders() {
  const { toast } = useApp()
  const [status, setStatus] = useState('pending')
  const [d, load] = useLoad('admin/orders', { status })
  const confirm = async (o) => {
    try {
      const r = await api('admin/orders/confirm', { method: 'POST', body: { id: o.id } })
      toast(`Pago confirmado. Código ${r.code} enviado a ${o.email}.`, 'ok'); load()
    } catch (e) { toast(e.message, 'error') }
  }
  const cancel = async (o) => { await api('admin/orders/cancel', { method: 'POST', body: { id: o.id } }); load() }
  return (
    <>
      <Segmented value={status} onChange={setStatus} options={[{ value: 'pending', label: 'Pendientes' }, { value: 'paid', label: 'Pagados' }, { value: 'cancelled', label: 'Cancelados' }, { value: '', label: 'Todos' }]} />
      {!d ? <Spinner /> : !d.orders?.length ? <Empty title="No hay pedidos en esta vista." /> : (
        <div className="rows" style={{ marginTop: 24 }}>
          {d.orders.map((o) => (
            <div className="row" key={o.id}>
              <span>
                <b>{o.title}</b> <span className="mono faint">{o.ref}</span>
                <div className="sub">{o.name || o.email} · {o.email} · {o.doc_type} {o.doc_number} · {fdate(o.created_at)}{o.share_ref ? ' · vino de una frase compartida' : ''}</div>
                {o.code && <div className="mono" style={{ color: 'var(--accent)', marginTop: 6 }}>{o.code} <span className={`status st-${o.code_status}`} style={{ marginLeft: 10 }}>{ST[o.code_status]}</span></div>}
              </span>
              <span className="row-end">
                <b>{money(Number(o.amount), o.currency)}</b>
                {o.status === 'pending' ? (
                  <span className="row-btns">
                    <Button onClick={() => confirm(o)} icon="check">Confirmar pago</Button>
                    <ConfirmButton onConfirm={() => cancel(o)}>Cancelar</ConfirmButton>
                  </span>
                ) : <span className={`status st-${o.status}`}>{ST[o.status]}</span>}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

function Codes() {
  const { toast } = useApp()
  const [d, load] = useLoad('admin/codes')
  const [books] = useLoad('admin/books')
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ email: '', book_id: '', notify: true })
  const [busy, setBusy] = useState(false)
  const [issued, setIssued] = useState(null)
  const issue = async (e) => {
    e.preventDefault(); setBusy(true)
    try {
      const r = await api('admin/codes/issue', { method: 'POST', body: { ...f, notify: f.notify ? '1' : '0' } })
      setIssued(r.code); load()
    } catch (ex) { toast(ex.message, 'error') } finally { setBusy(false) }
  }
  const revoke = async (c) => { await api('admin/codes/revoke', { method: 'POST', body: { id: c.id, remove_access: '1' } }); toast('Código anulado y acceso retirado.', 'ok'); load() }
  if (!d) return <Spinner />
  return (
    <>
      <div className="adm-actions"><Button icon="key" onClick={() => { setOpen(true); setIssued(null) }}>Emitir código</Button></div>
      <div className="table">
        <div className="tr th codes"><span>Código</span><span>Libro</span><span className="hide-sm">Cuenta</span><span className="hide-sm">Emitido</span><span>Estado</span><span /></div>
        {d.codes?.map((c) => (
          <div key={c.id} className="tr codes">
            <span className="mono">{c.code}</span>
            <span>{c.title}</span>
            <span className="hide-sm muted">{c.email}</span>
            <span className="hide-sm muted">{fdate(c.created_at)}</span>
            <span className={`status st-${c.status}`}>{ST[c.status]}</span>
            <span>{c.status !== 'revoked' && <ConfirmButton onConfirm={() => revoke(c)} confirmText="¿Anular?">Anular</ConfirmButton>}</span>
          </div>
        ))}
      </div>
      <h3 className="adm-h3"><Icon name="shield" size={18} /> Intentos rechazados</h3>
      {!d.attempts?.length ? <p className="muted">Sin intentos fallidos.</p> : (
        <div className="rows">
          {d.attempts.map((a) => (
            <div key={a.id} className="row">
              <span><span className="mono">{a.code}</span><div className="sub">{a.email} intentó · {REASONS[a.reason] || a.reason}{a.owner_email ? ` (pertenece a ${a.owner_email})` : ''} · IP {a.ip || '—'}</div></span>
              <span className="muted">{fdate(a.created_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
            </div>
          ))}
        </div>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="Emitir código">
        {issued ? (
          <>
            <span className="label">Código generado</span>
            <div className="bigcode">{issued}</div>
            <p className="muted">Solo funciona en la cuenta {f.email}, firmado con su documento.</p>
            <div className="form-actions"><Button onClick={() => navigator.clipboard?.writeText(issued).then(() => toast('Copiado.', 'ok'))} icon="copy">Copiar</Button></div>
          </>
        ) : (
          <form onSubmit={issue} className="form-grid">
            <TextInput className="span-2" label="Correo de la cuenta" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} hint="La cuenta debe tener su documento asociado." />
            <Select className="span-2" label="Libro" value={f.book_id} onChange={(v) => setF({ ...f, book_id: v })} options={(books?.books || []).map((b) => ({ value: b.id, label: b.title }))} />
            <div className="span-2"><Toggle label="Enviar por correo" checked={f.notify} onChange={(v) => setF({ ...f, notify: v })} /></div>
            <div className="form-actions span-2"><Button loading={busy} disabled={!f.book_id}>Generar</Button></div>
          </form>
        )}
      </Sheet>
    </>
  )
}

function Users() {
  const { user: me, toast } = useApp()
  const [d, load] = useLoad('admin/users')
  const [q, setQ] = useState('')
  if (!d) return <Spinner />
  const list = (d.users || []).filter((u) => !q || `${u.email} ${u.name} ${u.doc_number}`.toLowerCase().includes(q.toLowerCase()))
  const role = async (u) => { try { await api('admin/users/role', { method: 'POST', body: { id: u.id, role: u.role === 'admin' ? 'user' : 'admin' } }); load() } catch (e) { toast(e.message, 'error') } }
  const resetDoc = async (u) => { try { await api('admin/users/document', { method: 'POST', body: { id: u.id } }); toast('Documento liberado.', 'ok'); load() } catch (e) { toast(e.message, 'error') } }
  return (
    <>
      <div className="sidesearch" style={{ maxWidth: 420, marginBottom: 24 }}><Icon name="search" size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por correo, nombre o documento" /></div>
      <div className="rows">
        {list.map((u) => (
          <div key={u.id} className="row">
            <span>
              <b>{u.name || '—'}</b> {u.role === 'admin' && <span className="status st-paid" style={{ marginLeft: 8 }}>Admin</span>}
              <div className="sub">{u.email}{u.google ? ' · Google' : ''} · {u.doc_number ? `${u.doc_type} ${u.doc_number} (${u.doc_country})` : 'sin documento'} · {u.books} libros · alta {fdate(u.created_at)}</div>
            </span>
            <span className="row-btns">
              {u.id !== me.id && <button className="btn btn-quiet" onClick={() => role(u)}><span>{u.role === 'admin' ? 'Quitar admin' : 'Hacer admin'}</span></button>}
              {u.doc_number && <ConfirmButton onConfirm={() => resetDoc(u)} confirmText="¿Liberar?">Liberar documento</ConfirmButton>}
            </span>
          </div>
        ))}
      </div>
    </>
  )
}

function Quotes() {
  const { toast } = useApp()
  const [d, load] = useLoad('admin/quotes')
  const [books] = useLoad('admin/books')
  const [edit, setEdit] = useState(null)
  const save = async (e) => {
    e.preventDefault()
    try { await api('admin/quotes/save', { method: 'POST', body: { ...edit, active: edit.active ? '1' : '0' } }); setEdit(null); load() }
    catch (ex) { toast(ex.message, 'error') }
  }
  const del = async (q) => { await api('admin/quotes/delete', { method: 'POST', body: { id: q.id } }); load() }
  if (!d) return <Spinner />
  return (
    <>
      <p className="muted" style={{ marginTop: 0 }}>Las citas rotan en el sidebar, la landing y el inicio de sesión. Vinculalas a un libro para que lleven a su página de compra.</p>
      <div className="adm-actions"><Button icon="plus" onClick={() => setEdit({ text: '', author: '', source: '', book_id: '', active: true, sort: 0 })}>Nueva cita</Button></div>
      <div className="rows">
        {d.quotes?.map((q) => (
          <div key={q.id} className="row">
            <button style={{ textAlign: 'left' }} onClick={() => setEdit({ ...q, active: !!Number(q.active), book_id: q.book_id || '' })}>
              <span className="serif" style={{ fontSize: 'var(--t-lg)', lineHeight: 1.25 }}>“{q.text}”</span>
              <div className="sub">{q.author}{q.source && ` · ${q.source}`}{q.book_title && ` · enlaza a ${q.book_title}`}{!Number(q.active) && ' · oculta'}</div>
            </button>
            <IconButton icon="trash" label="Borrar" onClick={() => del(q)} />
          </div>
        ))}
      </div>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar cita' : 'Nueva cita'}>
        {edit && (
          <form onSubmit={save} className="form-grid">
            <TextArea className="span-2" label="Cita" value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} rows={3} />
            <TextInput label="Autor" value={edit.author} onChange={(e) => setEdit({ ...edit, author: e.target.value })} />
            <TextInput label="Obra" value={edit.source} onChange={(e) => setEdit({ ...edit, source: e.target.value })} />
            <Select className="span-2" label="Libro de la tienda (opcional)" value={edit.book_id} onChange={(v) => setEdit({ ...edit, book_id: v })}
              options={[{ value: '', label: 'Ninguno' }, ...(books?.books || []).map((b) => ({ value: b.id, label: b.title }))]} />
            <TextInput label="Orden" value={edit.sort} inputMode="numeric" onChange={(e) => setEdit({ ...edit, sort: e.target.value })} />
            <Toggle label="Visible" checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} />
            <div className="form-actions span-2"><Button>Guardar</Button></div>
          </form>
        )}
      </Sheet>
    </>
  )
}

function Settings() {
  const { toast, config, setConfig } = useApp()
  const [d] = useLoad('admin/settings')
  const [f, setF] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (d) setF(d) }, [d])
  // al salir sin guardar, vuelve la paleta vigente
  useEffect(() => () => applyPalette(config?.palette), [config?.palette])
  if (!f) return <Spinner />
  const pick = (p) => { setF({ ...f, palette: p }); applyPalette(p) }
  const save = async () => {
    setBusy(true)
    try {
      await api('admin/settings', { method: 'POST', body: { palette: f.palette, tagline: f.tagline, payment_instructions: f.payment_instructions, currency: f.currency } })
      setConfig((c) => ({ ...c, palette: f.palette, tagline: f.tagline, payment_instructions: f.payment_instructions }))
      toast('Ajustes guardados para toda la web.', 'ok')
    } catch (e) { toast(e.message, 'error') } finally { setBusy(false) }
  }
  return (
    <div className="settings">
      <section>
        <h3 className="adm-h3">Paleta de color</h3>
        <p className="muted">Se aplica a todas las pantallas: landing, tienda, inicio de sesión, lector y administración.</p>
        <div className="palettes">
          {Object.entries(PALETTES).map(([k, p]) => (
            <button key={k} className={`palette ${f.palette === k ? 'is-on' : ''}`} onClick={() => pick(k)}>
              <span className="palette-sw">{p.swatch.map((c) => <i key={c} style={{ background: c }} />)}</span>
              <b>{p.name}</b>
              <small className="muted">{p.note}</small>
              {f.palette === k && <motion.span layoutId="pal-on" className="palette-on" />}
            </button>
          ))}
        </div>
      </section>
      <section className="form-grid">
        <TextInput className="span-2" label="Frase de portada" value={f.tagline} onChange={(e) => setF({ ...f, tagline: e.target.value })} />
        <TextArea className="span-2" label="Instrucciones de pago" value={f.payment_instructions} rows={5} onChange={(e) => setF({ ...f, payment_instructions: e.target.value })}
          hint="Se muestran al confirmar un pedido (alias, CBU, enlace de Mercado Pago, etc.)." />
        <TextInput label="Moneda por defecto" value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value.toUpperCase().slice(0, 3) })} />
        <div className="field"><span className="label">Inicio con Google</span><span style={{ padding: '10px 0' }}>{f.google_configured ? 'Configurado' : 'Sin configurar · completá google_client_id en api/config.php'}</span></div>
        <div className="form-actions span-2"><Button loading={busy} onClick={save} icon="check">Guardar ajustes</Button></div>
      </section>
    </div>
  )
}

export default function Admin() {
  const { user } = useApp()
  const { section = '', id } = useParams()
  const nav = useNavigate()
  if (user === undefined) return <Spinner />
  if (!user || user.role !== 'admin') return <Navigate to="/ingresar?next=/admin" replace />
  const editing = section === 'libros' && id
  return (
    <>
      <header className="phead">
        <div>
          <span className="label eyebrow">Administración</span>
          <h1>{editing ? (id === 'nuevo' ? 'Nuevo libro' : 'Editar libro') : SECTIONS.find((s) => s.value === section)?.label}</h1>
        </div>
        {editing && <button className="chip" onClick={() => nav('/admin/libros')}><Icon name="left" size={16} /> Todos los libros</button>}
      </header>
      {!editing && <Segmented className="acc-tabs" value={section} onChange={(v) => nav(`/admin${v ? '/' + v : ''}`)} options={SECTIONS} />}
      {section === '' && <Stats />}
      {section === 'libros' && (editing ? <BookForm key={id} id={id === 'nuevo' ? 0 : Number(id)} /> : <Books />)}
      {section === 'pedidos' && <Orders />}
      {section === 'codigos' && <Codes />}
      {section === 'usuarios' && <Users />}
      {section === 'citas' && <Quotes />}
      {section === 'ajustes' && <Settings />}
    </>
  )
}
