import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { api } from '../lib/api'
import { useApp } from '../lib/app'
import { Aura, QuoteRotator, useQuotes } from '../components/Shell'
import { Logo } from '../components/Logo'
import { Button, Segmented, TextInput } from '../components/ui'

function loadGsi() {
  if (window.google?.accounts?.id) return Promise.resolve()
  return new Promise((res, rej) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = res
    s.onerror = rej
    document.head.appendChild(s)
  })
}

function GoogleButton({ clientId, onCredential }) {
  const ref = useRef(null)
  useEffect(() => {
    if (!clientId) return
    let alive = true
    loadGsi().then(() => {
      if (!alive || !ref.current) return
      window.google.accounts.id.initialize({ client_id: clientId, callback: (r) => onCredential(r.credential), ux_mode: 'popup' })
      const light = document.documentElement.dataset.palette === 'papel'
      window.google.accounts.id.renderButton(ref.current, {
        theme: light ? 'outline' : 'filled_black', size: 'large', shape: 'rectangular', text: 'continue_with', locale: 'es', width: Math.min(420, ref.current.offsetWidth || 360),
      })
    }).catch(() => {})
    return () => { alive = false }
  }, [clientId, onCredential])
  return <div ref={ref} className="gbtn" />
}

export function AuthLayout({ children }) {
  const quotes = useQuotes()
  return (
    <div className="auth">
      <Aura />
      <aside className="auth-art">
        <Link to="/" aria-label="Inicio"><Logo size={32} /></Link>
        <QuoteRotator quotes={quotes?.quotes} interval={8000} />
      </aside>
      <section className="auth-form">{children}</section>
    </div>
  )
}

export default function Login() {
  const { user, setUser, config, toast } = useApp()
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const next = sp.get('next') || '/cuenta'
  const [mode, setMode] = useState(sp.get('m') === 'registro' ? 'registro' : 'ingresar')
  const [f, setF] = useState({ name: '', email: '', password: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  useEffect(() => { if (user) nav(next, { replace: true }) }, [user, next, nav])
  const urlMode = sp.get('m')
  useEffect(() => { if (urlMode === 'registro') setMode('registro') }, [urlMode])

  const onGoogle = async (credential) => {
    try {
      const r = await api('auth/google', { method: 'POST', body: { credential } })
      setUser(r.user)
      toast(`Hola${r.user.name ? ', ' + r.user.name.split(' ')[0] : ''}.`, 'ok')
    } catch (e) { setErr(e.message) }
  }

  const submit = async (e) => {
    e.preventDefault()
    setErr(''); setBusy(true)
    try {
      if (mode === 'olvide') {
        await api('auth/forgot', { method: 'POST', body: { email: f.email } })
        setSent(true)
      } else {
        const r = await api(mode === 'registro' ? 'auth/register' : 'auth/login', { method: 'POST', body: f })
        setUser(r.user)
      }
    } catch (ex) { setErr(ex.message) } finally { setBusy(false) }
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  return (
    <AuthLayout>
      <h1>{mode === 'registro' ? 'Creá tu cuenta' : mode === 'olvide' ? 'Recuperar acceso' : 'Bienvenido'}</h1>
      <p>{mode === 'olvide' ? 'Te enviamos un enlace para elegir una nueva contraseña.' : 'Tu biblioteca, tus subrayados y tus códigos, en un solo lugar.'}</p>

      {mode !== 'olvide' && (
        <>
          <div style={{ maxWidth: 420, marginBottom: 28 }}>
            <Segmented value={mode} onChange={(m) => { setMode(m); setErr('') }} options={[{ value: 'ingresar', label: 'Ingresar' }, { value: 'registro', label: 'Crear cuenta' }]} />
          </div>
          {config?.google_client_id && (
            <>
              <GoogleButton clientId={config.google_client_id} onCredential={onGoogle} />
              <div className="or">o con tu correo</div>
            </>
          )}
        </>
      )}

      {config?.preview && mode !== 'olvide' && (
        <p className="note-line" style={{ maxWidth: 420, margin: '0 0 24px' }}>
          Vista previa: los datos quedan guardados solo en este navegador. Administración: <b>admin@acopia.demo</b> · clave <b>acopia-demo</b>
        </p>
      )}
      <AnimatePresence mode="wait">
        <motion.form key={mode} onSubmit={submit} className="auth-fields" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.25 }}>
          {sent ? (
            <p>Si existe una cuenta con <b>{f.email}</b>, vas a recibir el enlace en unos minutos.</p>
          ) : (
            <>
              {mode === 'registro' && <TextInput label="Nombre" value={f.name} onChange={set('name')} autoComplete="name" />}
              <TextInput label="Correo" type="email" required value={f.email} onChange={set('email')} autoComplete="email" />
              {mode !== 'olvide' && (
                <TextInput label="Contraseña" type="password" required minLength={mode === 'registro' ? 8 : undefined} value={f.password} onChange={set('password')}
                  autoComplete={mode === 'registro' ? 'new-password' : 'current-password'} hint={mode === 'registro' ? 'Mínimo 8 caracteres.' : undefined} />
              )}
              {err && <p className="field-error" role="alert">{err}</p>}
              <div className="form-actions" style={{ marginTop: 8 }}>
                <Button loading={busy} iconRight="right">{mode === 'registro' ? 'Crear cuenta' : mode === 'olvide' ? 'Enviar enlace' : 'Ingresar'}</Button>
              </div>
            </>
          )}
          <div className="form-actions" style={{ marginTop: 0 }}>
            {mode === 'ingresar' && <button type="button" className="btn btn-quiet" onClick={() => setMode('olvide')}><span>Olvidé mi contraseña</span></button>}
            {mode === 'olvide' && <button type="button" className="btn btn-quiet" onClick={() => { setMode('ingresar'); setSent(false) }}><span>Volver a ingresar</span></button>}
          </div>
        </motion.form>
      </AnimatePresence>
    </AuthLayout>
  )
}

export function ResetPassword() {
  const [sp] = useSearchParams()
  const { setUser } = useApp()
  const nav = useNavigate()
  const [pass, setPass] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('')
    try {
      const r = await api('auth/reset', { method: 'POST', body: { token: sp.get('t'), password: pass } })
      setUser(r.user); nav('/cuenta')
    } catch (ex) { setErr(ex.message) } finally { setBusy(false) }
  }
  return (
    <AuthLayout>
      <h1>Nueva contraseña</h1>
      <p>Elegí una contraseña de al menos 8 caracteres.</p>
      <form className="auth-fields" onSubmit={submit}>
        <TextInput label="Contraseña" type="password" minLength={8} required value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" error={err} />
        <div className="form-actions"><Button loading={busy} iconRight="right">Guardar</Button></div>
      </form>
    </AuthLayout>
  )
}
