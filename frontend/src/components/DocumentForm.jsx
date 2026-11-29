import { useState } from 'react'
import { api } from '../lib/api'
import { useApp } from '../lib/app'
import Icon from './Icon'
import { Button, Select, TextInput } from './ui'

export const DOC_TYPES = [
  { value: 'DNI', label: 'DNI' },
  { value: 'PASAPORTE', label: 'Pasaporte' },
  { value: 'CI', label: 'Cédula de identidad' },
  { value: 'RUT', label: 'RUT' },
  { value: 'CPF', label: 'CPF' },
  { value: 'OTRO', label: 'Otro documento nacional' },
]
export const COUNTRIES = [
  ['AR', 'Argentina'], ['UY', 'Uruguay'], ['CL', 'Chile'], ['PY', 'Paraguay'], ['BO', 'Bolivia'], ['BR', 'Brasil'], ['PE', 'Perú'],
  ['CO', 'Colombia'], ['EC', 'Ecuador'], ['VE', 'Venezuela'], ['MX', 'México'], ['ES', 'España'], ['US', 'Estados Unidos'], ['ZZ', 'Otro país'],
].map(([value, label]) => ({ value, label }))

export default function DocumentForm({ onDone, compact }) {
  const { setUser, toast } = useApp()
  const [f, setF] = useState({ doc_type: 'DNI', doc_country: 'AR', doc_number: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setErr('')
    try {
      const r = await api('profile/document', { method: 'POST', body: f })
      setUser(r.user)
      toast('Documento asociado a tu cuenta.', 'ok')
      onDone?.(r.user)
    } catch (ex) { setErr(ex.message) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit}>
      <div className="form-grid">
        <Select label="Tipo" value={f.doc_type} onChange={(v) => setF({ ...f, doc_type: v })} options={DOC_TYPES} />
        <Select label="País emisor" value={f.doc_country} onChange={(v) => setF({ ...f, doc_country: v })} options={COUNTRIES} />
        <TextInput className="span-2" label="Número" value={f.doc_number} inputMode="text" autoComplete="off" placeholder="Sin puntos ni espacios"
          onChange={(e) => setF({ ...f, doc_number: e.target.value })} error={err} />
      </div>
      <p className="note-line"><Icon name="shield" size={16} />Cada código de desbloqueo se firma con este documento: solo funciona en tu cuenta. Luego de tu primera compra no podrá modificarse.</p>
      <div className="form-actions">
        <Button loading={busy} iconRight="right">{compact ? 'Continuar' : 'Asociar documento'}</Button>
      </div>
    </form>
  )
}
