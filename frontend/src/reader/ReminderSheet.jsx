import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useApp } from '../lib/app'
import { Button, Field, Segmented, Sheet } from '../components/ui'
import { FREQ, icsFor, parse, saveLocal } from './reminders'

function Wheel({ values, value, onChange, label }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current?.querySelector('.is-sel')
    el?.scrollIntoView({ block: 'center' })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="wheel" ref={ref} role="listbox" aria-label={label}>
      {values.map((v) => (
        <button type="button" key={v} role="option" aria-selected={v === value} className={v === value ? 'is-sel' : ''} onClick={(e) => { onChange(v); e.currentTarget.scrollIntoView({ block: 'center', behavior: 'smooth' }) }}>
          {String(v).padStart(2, '0')}
        </button>
      ))}
    </div>
  )
}

export default function ReminderSheet({ open, onClose, book, rule, onSaved }) {
  const { toast } = useApp()
  const p = parse(rule) || { freq: 'daily', h: 21, m: 0 }
  const [freq, setFreq] = useState(p.freq)
  const [h, setH] = useState(p.h)
  const [m, setM] = useState(p.m)
  const [busy, setBusy] = useState(false)
  const newRule = `${freq}@${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`

  const save = async (r) => {
    setBusy(true)
    try {
      await api('reader/reminder', { method: 'POST', body: { book_id: book.id, reminder: r || '' } })
      saveLocal(book.id, r, book)
      if (r && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission().catch(() => {})
      onSaved(r)
      toast(r ? 'Recordatorio guardado.' : 'Recordatorio desactivado.', 'ok')
      onClose()
    } catch (e) { toast(e.message, 'error') } finally { setBusy(false) }
  }
  const calendar = () => {
    const blob = new Blob([icsFor(newRule, book, `${window.location.origin}/leer/${book.id}`)], { type: 'text/calendar' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = `leer-${book.slug}.ics`; a.click()
  }

  return (
    <Sheet open={open} onClose={onClose} title="Recordatorio de lectura">
      <p className="muted" style={{ marginTop: 0 }}>Elegí tu momento para leer «{book.title}». Te avisamos en este dispositivo y podés sumarlo a tu calendario.</p>
      <Segmented label="Frecuencia" value={freq} onChange={setFreq} options={FREQ} />
      <Field label="Hora" className="wheels-field">
        <div className="wheels">
          <Wheel label="Hora" values={Array.from({ length: 24 }, (_, i) => i)} value={h} onChange={setH} />
          <span className="serif">:</span>
          <Wheel label="Minutos" values={[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]} value={m} onChange={setM} />
        </div>
      </Field>
      <div className="form-actions">
        <Button loading={busy} onClick={() => save(newRule)} icon="clock">Guardar</Button>
        <button className="btn btn-quiet" onClick={calendar}><span>Agregar al calendario</span></button>
        {rule && <button className="btn btn-danger" onClick={() => save('')}><span>Desactivar</span></button>}
      </div>
    </Sheet>
  )
}
