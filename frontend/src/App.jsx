import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, HashRouter, Link, Route, Routes, useNavigate } from 'react-router-dom'
import { AppProvider, useApp } from './lib/app'
import Shell from './components/Shell'
import { Spinner, Toasts } from './components/ui'
import Landing from './pages/Landing'
import Store from './pages/Store'
import BookDetail from './pages/BookDetail'
import Login, { ResetPassword } from './pages/Login'
import Account from './pages/Account'
import { checkDue } from './reader/reminders'
import { PREVIEW } from './lib/api'

const Router = PREVIEW ? HashRouter : BrowserRouter

const Reader = lazy(() => import('./reader/Reader'))
const Admin = lazy(() => import('./pages/admin/Admin'))

/** Avisa los recordatorios de lectura mientras la app está abierta. */
function ReminderWatcher() {
  const { user, toast } = useApp()
  const nav = useNavigate()
  useEffect(() => {
    if (!user) return
    const tick = () => checkDue((id, r) => {
      toast(`Es tu momento de lectura: «${r.title}».`, 'ok')
      if ('Notification' in window && Notification.permission === 'granted') {
        const n = new Notification('Acopia · Hora de leer', { body: r.title, icon: `${import.meta.env.BASE_URL}favicon.svg`, tag: `acopia-${id}` })
        n.onclick = () => { window.focus(); nav(`/leer/${id}`) }
      }
    })
    tick()
    const t = setInterval(tick, 60000)
    return () => clearInterval(t)
  }, [user, toast, nav])
  return null
}

function Terms() {
  return (
    <div className="legal">
      <header className="phead"><div><span className="label eyebrow">Legal</span><h1>Términos y privacidad</h1></div></header>
      <p>Acopia es una tienda y lector de libros digitales administrada por R. Maldonado.</p>
      <h2>Licencia de uso</h2>
      <p>Cada compra otorga una licencia personal e intransferible para leer el libro dentro de Acopia. El código de desbloqueo queda vinculado a una única cuenta y a su documento de identidad; no puede usarse en otra cuenta.</p>
      <h2>Datos que guardamos</h2>
      <p>Correo, nombre, documento de identidad (para vincular las licencias), pedidos, progreso de lectura, resaltados, notas y marcadores. No compartimos estos datos con terceros. El documento se muestra enmascarado en la interfaz.</p>
      <h2>Frases compartidas</h2>
      <p>Las imágenes que generás para compartir incluyen el isotipo de Acopia y, si así lo elegís, un enlace a la página del libro.</p>
      <h2>Contacto</h2>
      <p>Para consultas, cambios de documento o bajas de cuenta, escribinos desde el correo asociado a tu cuenta.</p>
    </div>
  )
}

function NotFound() {
  return (
    <div className="empty">
      <p className="serif">Esta página no existe.</p>
      <Link to="/tienda" className="btn btn-quiet"><span>Ir a la tienda</span></Link>
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <Router>
        <ReminderWatcher />
        <Suspense fallback={<Spinner />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/ingresar" element={<Login />} />
            <Route path="/restablecer" element={<ResetPassword />} />
            <Route path="/leer/:id" element={<Reader />} />
            <Route element={<Shell />}>
              <Route path="/tienda" element={<Store />} />
              <Route path="/libro/:slug" element={<BookDetail />} />
              <Route path="/cuenta/:tab?" element={<Account />} />
              <Route path="/admin/:section?/:id?" element={<Admin />} />
              <Route path="/terminos" element={<Terms />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </Suspense>
        <Toasts />
      </Router>
    </AppProvider>
  )
}
