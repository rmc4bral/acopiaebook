import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Icon from './Icon'
import { useApp } from '../lib/app'

/* ───────── Botones ───────── */
export function Button({ variant = 'primary', icon, iconRight, loading, children, className = '', ...p }) {
  return (
    <button className={`btn btn-${variant} ${loading ? 'is-loading' : ''} ${className}`} disabled={loading || p.disabled} {...p}>
      {icon && <Icon name={icon} size={18} />}
      {children && <span>{children}</span>}
      {iconRight && <Icon name={iconRight} size={18} className="btn-arrow" />}
    </button>
  )
}

export function IconButton({ icon, label, active, size = 20, className = '', ...p }) {
  return (
    <button className={`ibtn ${active ? 'is-active' : ''} ${className}`} aria-label={label} title={label} {...p}>
      <Icon name={icon} size={size} />
    </button>
  )
}

/* ───────── Campo: etiqueta + control + ayuda ───────── */
export function Field({ label, hint, error, children, className = '', htmlFor }) {
  return (
    <div className={`field ${error ? 'has-error' : ''} ${className}`}>
      {label && <label className="label" htmlFor={htmlFor}>{label}</label>}
      {children}
      {(error || hint) && <small className={error ? 'field-error' : 'field-hint'}>{error || hint}</small>}
    </div>
  )
}

export function TextInput({ label, hint, error, className, ...p }) {
  const id = useId()
  return (
    <Field label={label} hint={hint} error={error} className={className} htmlFor={id}>
      <input id={id} className="input" {...p} />
    </Field>
  )
}

export function TextArea({ label, hint, error, className, rows = 4, ...p }) {
  const id = useId()
  return (
    <Field label={label} hint={hint} error={error} className={className} htmlFor={id}>
      <textarea id={id} className="input textarea" rows={rows} {...p} />
    </Field>
  )
}

function useOutside(ref, onOut, active) {
  useEffect(() => {
    if (!active) return
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onOut() }
    document.addEventListener('pointerdown', h)
    return () => document.removeEventListener('pointerdown', h)
  }, [ref, onOut, active])
}

const pop = {
  initial: { opacity: 0, y: -6, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -4, scale: 0.98 },
  transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] },
}

/* ───────── Select propio (sin control nativo) ───────── */
export function Select({ label, hint, value, onChange, options, placeholder = 'Elegir…', creatable, className }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)
  const ref = useRef(null)
  useOutside(ref, () => setOpen(false), open)
  const opts = useMemo(() => options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)), [options])
  const filtered = creatable && q ? opts.filter((o) => o.label.toLowerCase().includes(q.toLowerCase())) : opts
  const canCreate = creatable && q.trim() && !opts.some((o) => o.label.toLowerCase() === q.trim().toLowerCase())
  const current = opts.find((o) => o.value === value)

  const choose = (v) => { onChange(v); setOpen(false); setQ('') }
  const onKey = (e) => {
    if (!open && (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === ' ')) { e.preventDefault(); setOpen(true); return }
    if (!open) return
    if (e.key === 'Escape') setOpen(false)
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, filtered.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)) }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (filtered[hi]) choose(filtered[hi].value)
      else if (canCreate) choose(q.trim())
    }
  }
  return (
    <Field label={label} hint={hint} className={className}>
      <div className={`select ${open ? 'is-open' : ''}`} ref={ref} onKeyDown={onKey}>
        {creatable && open ? (
          <input autoFocus className="input" value={q} placeholder={current?.label || 'Escribí para buscar o crear'} onChange={(e) => { setQ(e.target.value); setHi(0) }} />
        ) : (
          <button type="button" className="input select-btn" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}>
            <span className={current ? '' : 'faint'}>{current?.label || placeholder}</span>
          </button>
        )}
        <Icon name="down" size={16} className="select-chev" />
        <AnimatePresence>
          {open && (
            <motion.ul className="popover glass-2 select-list" role="listbox" {...pop}>
              {filtered.map((o, i) => (
                <li key={o.value} role="option" aria-selected={o.value === value}
                  className={`${i === hi ? 'is-hi' : ''} ${o.value === value ? 'is-sel' : ''}`}
                  onMouseEnter={() => setHi(i)} onClick={() => choose(o.value)}>
                  {o.label}
                  {o.value === value && <Icon name="check" size={16} />}
                </li>
              ))}
              {canCreate && <li className="is-create" onClick={() => choose(q.trim())}><Icon name="plus" size={16} /> Crear «{q.trim()}»</li>}
              {!filtered.length && !canCreate && <li className="faint">Sin opciones</li>}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>
    </Field>
  )
}

/* ───────── Selector de fecha propio ───────── */
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const pad = (n) => String(n).padStart(2, '0')

export function DatePicker({ label, hint, value, onChange, className }) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState('days')
  const base = value ? new Date(value + 'T12:00:00') : new Date()
  const [view, setView] = useState({ y: base.getFullYear(), m: base.getMonth() })
  const ref = useRef(null)
  useOutside(ref, () => setOpen(false), open)

  const first = new Date(view.y, view.m, 1)
  const offset = (first.getDay() + 6) % 7 // semana inicia lunes
  const days = new Date(view.y, view.m + 1, 0).getDate()
  const cells = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  const shift = (d) => setView((v) => { const m = v.m + d; return { y: v.y + Math.floor(m / 12), m: ((m % 12) + 12) % 12 } })
  const decade = Math.floor(view.y / 12) * 12
  const todayStr = new Date().toISOString().slice(0, 10)
  const display = value ? new Date(value + 'T12:00:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''

  return (
    <Field label={label} hint={hint} className={className}>
      <div className="select" ref={ref}>
        <button type="button" className="input select-btn" onClick={() => { setOpen((o) => !o); setMode('days') }}>
          <span className={display ? '' : 'faint'}>{display || 'Sin fecha'}</span>
        </button>
        <Icon name="calendar" size={16} className="select-chev" />
        <AnimatePresence>
          {open && (
            <motion.div className="popover glass-2 cal" {...pop}>
              <div className="cal-head">
                <button type="button" className="cal-title" onClick={() => setMode(mode === 'days' ? 'years' : 'days')}>
                  {mode === 'days' ? <>{MONTHS[view.m]} <span className="muted">{view.y}</span></> : `${decade} – ${decade + 11}`}
                </button>
                <IconButton type="button" icon="cl" label="Anterior" size={16} onClick={() => (mode === 'days' ? shift(-1) : setView((v) => ({ ...v, y: v.y - 12 })))} />
                <IconButton type="button" icon="cr" label="Siguiente" size={16} onClick={() => (mode === 'days' ? shift(1) : setView((v) => ({ ...v, y: v.y + 12 })))} />
              </div>
              {mode === 'days' ? (
                <div className="cal-grid">
                  {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i} className="cal-dow">{d}</span>)}
                  {cells.map((d, i) => {
                    if (!d) return <span key={i} />
                    const s = `${view.y}-${pad(view.m + 1)}-${pad(d)}`
                    return (
                      <button type="button" key={i} className={`cal-day ${s === value ? 'is-sel' : ''} ${s === todayStr ? 'is-today' : ''}`}
                        onClick={() => { onChange(s); setOpen(false) }}>{d}</button>
                    )
                  })}
                </div>
              ) : (
                <div className="cal-years">
                  {Array.from({ length: 12 }, (_, i) => decade + i).map((y) => (
                    <button type="button" key={y} className={y === view.y ? 'is-sel' : ''} onClick={() => { setView((v) => ({ ...v, y })); setMode('days') }}>{y}</button>
                  ))}
                </div>
              )}
              <div className="cal-foot">
                <button type="button" onClick={() => { onChange(todayStr); setOpen(false) }}>Hoy</button>
                {value && <button type="button" className="muted" onClick={() => { onChange(''); setOpen(false) }}>Quitar</button>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Field>
  )
}

/* ───────── Palabras clave ───────── */
export function TagInput({ label, hint, value, onChange, placeholder = 'Escribí y presioná Enter' }) {
  const [q, setQ] = useState('')
  const add = (t) => {
    const v = t.trim().replace(/,$/, '')
    if (v && !value.includes(v)) onChange([...value, v])
    setQ('')
  }
  return (
    <Field label={label} hint={hint}>
      <div className="tags input">
        {value.map((t) => (
          <span key={t} className="tag">#{t}<button type="button" aria-label={`Quitar ${t}`} onClick={() => onChange(value.filter((x) => x !== t))}><Icon name="close" size={12} /></button></span>
        ))}
        <input value={q} placeholder={value.length ? '' : placeholder} onChange={(e) => (e.target.value.endsWith(',') ? add(e.target.value) : setQ(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); add(q) }
            if (e.key === 'Backspace' && !q && value.length) onChange(value.slice(0, -1))
          }} onBlur={() => q && add(q)} />
      </div>
    </Field>
  )
}

export function Toggle({ label, checked, onChange, hint }) {
  return (
    <div className="toggle-row">
      <div>
        <span className="toggle-label">{label}</span>
        {hint && <small className="field-hint">{hint}</small>}
      </div>
      <button type="button" role="switch" aria-checked={checked} className={`toggle ${checked ? 'is-on' : ''}`} onClick={() => onChange(!checked)}>
        <motion.i layout transition={{ type: 'spring', stiffness: 600, damping: 34 }} />
      </button>
    </div>
  )
}

export function Segmented({ value, onChange, options, label, className = '' }) {
  const id = useId()
  return (
    <Field label={label} className={className}>
      <div className="seg" role="tablist">
        {options.map((o) => {
          const opt = typeof o === 'string' ? { value: o, label: o } : o
          const on = opt.value === value
          return (
            <button type="button" key={opt.value} role="tab" aria-selected={on} className={on ? 'is-on' : ''} onClick={() => onChange(opt.value)}>
              {opt.label}
              {on && <motion.i layoutId={`seg-${id}`} className="seg-bar" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
            </button>
          )
        })}
      </div>
    </Field>
  )
}

export function FileDrop({ label, accept, onFile, children, hint }) {
  const [over, setOver] = useState(false)
  const inp = useRef(null)
  return (
    <Field label={label} hint={hint}>
      <div className={`drop ${over ? 'is-over' : ''}`} onClick={() => inp.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) onFile(f) }}
        role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && inp.current?.click()}>
        <input ref={inp} type="file" accept={accept} hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = '' }} />
        {children}
      </div>
    </Field>
  )
}

/* ───────── Hoja modal de vidrio ───────── */
export function Sheet({ open, onClose, title, children, wide, side }) {
  useEffect(() => {
    if (!open) return
    const h = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = '' }
  }, [open, onClose])
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className={`sheet-wrap ${side ? 'is-side' : ''}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <div className="sheet-scrim" onClick={onClose} />
          <motion.section role="dialog" aria-modal="true" aria-label={title} className={`sheet glass-2 ${wide ? 'is-wide' : ''}`}
            initial={side ? { x: '100%' } : { y: 40, opacity: 0 }} animate={side ? { x: 0 } : { y: 0, opacity: 1 }} exit={side ? { x: '100%' } : { y: 30, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}>
            <header className="sheet-head">
              <h2 className="serif">{title}</h2>
              <IconButton icon="close" label="Cerrar" onClick={onClose} />
            </header>
            <div className="sheet-body">{children}</div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function Toasts() {
  const { toasts } = useApp()
  return createPortal(
    <div className="toasts" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} className={`toast glass-2 tone-${t.tone}`} layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }}>
            <i />{t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  )
}

export function Spinner({ label = 'Cargando' }) {
  return <div className="spinner" role="status"><i /><span className="sr">{label}</span></div>
}

export function Empty({ title, children, action }) {
  return (
    <div className="empty">
      <p className="serif">{title}</p>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  )
}

/** Acción destructiva con confirmación en dos toques (sin diálogos nativos). */
export function ConfirmButton({ onConfirm, children, confirmText = 'Tocá de nuevo para confirmar' }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(t)
  }, [armed])
  return (
    <button type="button" className="btn btn-danger" onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}>
      <span>{armed ? confirmText : children}</span>
    </button>
  )
}
