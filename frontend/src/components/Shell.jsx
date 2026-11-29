import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Logo, Mark } from './Logo'
import Icon from './Icon'
import { useApp } from '../lib/app'
import { api } from '../lib/api'
import BookCover from './BookCover'

export function Aura() {
  return (
    <div className="aura" aria-hidden="true">
      <motion.i animate={{ x: [0, 60, -20, 0], y: [0, 40, 80, 0] }} transition={{ duration: 28, repeat: Infinity, ease: 'easeInOut' }} />
      <motion.i animate={{ x: [0, -80, 20, 0], y: [0, -50, 30, 0] }} transition={{ duration: 34, repeat: Infinity, ease: 'easeInOut' }} />
      <motion.i animate={{ x: [0, 120, -60, 0], y: [0, -60, 40, 0], scale: [1, 1.2, 0.9, 1] }} transition={{ duration: 40, repeat: Infinity, ease: 'easeInOut' }} />
    </div>
  )
}

let quotesCache = null
export function useQuotes() {
  const [data, setData] = useState(quotesCache)
  useEffect(() => {
    if (quotesCache) return
    api('quotes').then((d) => { quotesCache = d; setData(d) }).catch(() => setData({ quotes: [], new: [] }))
  }, [])
  return data
}

export function QuoteRotator({ quotes, interval = 9000, className = '' }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (!quotes?.length) return
    const t = setInterval(() => setI((x) => (x + 1) % quotes.length), interval)
    return () => clearInterval(t)
  }, [quotes, interval])
  if (!quotes?.length) return null
  const q = quotes[i % quotes.length]
  const body = (
    <AnimatePresence mode="wait">
      <motion.figure key={q.id} className="qr-fig" initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -8, filter: 'blur(6px)' }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
        <blockquote className="serif">{q.text}</blockquote>
        <figcaption><span>{q.author}</span>{q.source && <span className="faint"> · {q.source}</span>}</figcaption>
      </motion.figure>
    </AnimatePresence>
  )
  return (
    <div className={`qr ${className}`}>
      {q.slug ? <Link to={`/libro/${q.slug}`}>{body}</Link> : body}
      <div className="qr-dots">
        {quotes.map((x, k) => (
          <button key={x.id} aria-label={`Cita ${k + 1}`} className={k === i % quotes.length ? 'is-on' : ''} onClick={() => setI(k)}>
            {k === i % quotes.length && <motion.i key={i} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: interval / 1000, ease: 'linear' }} />}
          </button>
        ))}
      </div>
    </div>
  )
}

function SideNav({ onNavigate }) {
  const { user } = useApp()
  const items = [
    { to: '/tienda', icon: 'grid', label: 'Tienda' },
    { to: '/cuenta', icon: 'book', label: 'Mi biblioteca', end: true },
    { to: '/cuenta/canjear', icon: 'key', label: 'Canjear código' },
    { to: '/cuenta/pedidos', icon: 'receipt', label: 'Pedidos' },
  ]
  if (user?.role === 'admin') items.push({ to: '/admin', icon: 'sliders', label: 'Administración' })
  return (
    <nav className="sidenav">
      {items.map((it) => (
        <NavLink key={it.to} to={it.to} end={it.end} onClick={onNavigate} className={({ isActive }) => (isActive ? 'is-on' : '')}>
          {({ isActive }) => (
            <>
              {isActive && <motion.i layoutId="sidenav-mark" className="sidenav-mark" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <Icon name={it.icon} size={19} />
              <span>{it.label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

function SearchBox({ onDone }) {
  const nav = useNavigate()
  const loc = useLocation()
  const [q, setQ] = useState(() => new URLSearchParams(loc.search).get('q') || '')
  return (
    <form className="sidesearch" role="search" onSubmit={(e) => { e.preventDefault(); nav(`/tienda${q ? `?q=${encodeURIComponent(q)}` : ''}`); onDone?.() }}>
      <Icon name="search" size={18} />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar título, autor, tema" aria-label="Buscar" />
    </form>
  )
}

function UserSlot() {
  const { user } = useApp()
  if (user === undefined) return <div className="userslot" />
  if (!user) return <Link to="/ingresar" className="userslot"><span className="avatar"><Icon name="user" size={16} /></span><span>Ingresar</span><Icon name="right" size={16} className="faint" /></Link>
  return (
    <Link to="/cuenta/perfil" className="userslot">
      <span className="avatar">{user.avatar ? <img src={user.avatar} alt="" referrerPolicy="no-referrer" /> : (user.name || user.email)[0].toUpperCase()}</span>
      <span className="userslot-name"><b>{user.name || 'Mi cuenta'}</b><small className="faint">{user.email}</small></span>
    </Link>
  )
}

export function Sidebar() {
  const data = useQuotes()
  return (
    <aside className="sidebar glass">
      <Link to="/" className="sidebar-logo" aria-label="Inicio Acopia"><Logo size={30} /></Link>
      <SearchBox />
      <SideNav />
      <section className="side-quotes">
        <span className="label">Cita</span>
        <QuoteRotator quotes={data?.quotes} />
      </section>
      {data?.new?.length > 0 && (
        <section className="side-new">
          <span className="label">Recién llegados</span>
          {data.new.slice(0, 3).map((b) => (
            <Link key={b.id} to={`/libro/${b.slug}`} className="side-new-row">
              <BookCover book={b} className="side-new-cover" />
              <span><b>{b.title}</b><small className="muted">{b.author}</small></span>
            </Link>
          ))}
        </section>
      )}
      <UserSlot />
    </aside>
  )
}

function MobileBar() {
  const [menu, setMenu] = useState(false)
  const loc = useLocation()
  useEffect(() => setMenu(false), [loc.pathname])
  return (
    <>
      <header className="mobilebar glass">
        <Link to="/" aria-label="Inicio"><Logo size={26} /></Link>
        <button className="ibtn" aria-label="Menú" onClick={() => setMenu(true)}><Icon name="menu" /></button>
      </header>
      <AnimatePresence>
        {menu && (
          <motion.div className="mobilemenu glass-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="mobilemenu-head">
              <Logo size={26} />
              <button className="ibtn" aria-label="Cerrar" onClick={() => setMenu(false)}><Icon name="close" /></button>
            </div>
            <SearchBox onDone={() => setMenu(false)} />
            <SideNav onNavigate={() => setMenu(false)} />
            <UserSlot />
          </motion.div>
        )}
      </AnimatePresence>
      <nav className="tabbar glass">
        {[
          ['/tienda', 'grid', 'Tienda'],
          ['/cuenta', 'book', 'Biblioteca'],
          ['/cuenta/canjear', 'key', 'Canjear'],
          ['/cuenta/perfil', 'user', 'Cuenta'],
        ].map(([to, icon, label]) => (
          <NavLink key={to} to={to} end className={({ isActive }) => (isActive ? 'is-on' : '')}>
            <Icon name={icon} size={21} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </>
  )
}

export default function Shell() {
  const loc = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [loc.pathname])
  return (
    <div className="shell">
      <Aura />
      <Sidebar />
      <MobileBar />
      <main className="main">
        <motion.div key={loc.pathname} className="page" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
          <Outlet />
        </motion.div>
        <footer className="foot faint">
          <Mark size={16} /> <span>Acopia · R. Maldonado</span>
          <Link to="/terminos">Términos y privacidad</Link>
        </footer>
      </main>
    </div>
  )
}
