import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, PREVIEW } from '../../lib/api'
import { useApp } from '../../lib/app'
import Icon from '../../components/Icon'
import BookCover from '../../components/BookCover'
import { Button, ConfirmButton, DatePicker, FileDrop, Segmented, Select, Spinner, TagInput, TextArea, TextInput, Toggle } from '../../components/ui'
import { inspectPdf } from '../../reader/pdf'

const LANGS = ['Español', 'Inglés', 'Portugués', 'Francés', 'Italiano', 'Alemán', 'Catalán', 'Otro']
const CURRENCIES = ['ARS', 'USD', 'EUR', 'UYU', 'CLP', 'MXN', 'BRL']
const EMPTY = {
  id: 0, title: '', subtitle: '', author: '', description: '', keywords: [], category: '', language: 'Español', pages: '',
  published_at: '', publisher: '', isbn: '', price: '', currency: 'ARS', status: 'draft', featured: false, slug: '',
}

export default function BookForm({ id }) {
  const { toast } = useApp()
  const nav = useNavigate()
  const [f, setF] = useState(id ? null : EMPTY)
  const [pdf, setPdf] = useState(null)
  const [pdfInfo, setPdfInfo] = useState(null)
  const [cover, setCover] = useState(null) // { file } | { data }
  const [coverPreview, setCoverPreview] = useState(null)
  const [hasPdf, setHasPdf] = useState(false)
  const [busy, setBusy] = useState(false)
  const [reading, setReading] = useState(false)
  const [facets, setFacets] = useState({ category: {}, author: {} })
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    api('facets').then(setFacets).catch(() => {})
    if (!id) return
    api('admin/book', { params: { id } }).then(({ book }) => {
      setF({ ...EMPTY, ...book, pages: book.pages || '', price: book.price || '', featured: !!book.featured, published_at: book.published_at || '' })
      setHasPdf(book.has_pdf)
      setCoverPreview(book.cover_url)
    })
  }, [id])

  if (!f) return <Spinner />
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }))

  const onPdf = async (file) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) { toast('El archivo debe ser PDF.', 'error'); return }
    setPdf(file); setReading(true)
    try {
      const info = await inspectPdf(file)
      setPdfInfo(info)
      setF((x) => ({
        ...x,
        pages: info.pages,
        title: x.title || info.title,
        author: x.author || info.author,
        published_at: x.published_at || info.date,
        keywords: x.keywords.length ? x.keywords : info.keywords.split(/[,;]/).map((s) => s.trim()).filter(Boolean),
      }))
      if (!coverPreview) { setCover({ data: info.cover }); setCoverPreview(info.cover) }
    } catch (err) { console.error('inspectPdf', err); toast('No se pudo leer el PDF (¿está protegido con contraseña?).', 'error') } finally { setReading(false) }
  }
  const onCover = (file) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { toast('La portada debe ser JPG, PNG o WEBP.', 'error'); return }
    setCover({ file }); setCoverPreview(URL.createObjectURL(file))
  }

  const save = (e) => {
    e.preventDefault()
    if (!f.title.trim() || !f.author.trim()) { toast('Título y autor son obligatorios.', 'error'); return }
    const fd = new FormData()
    for (const [k, v] of Object.entries(f)) {
      if (['cover_url', 'has_pdf', 'readers', 'share_clicks', 'created_at', 'updated_at', 'related'].includes(k)) continue
      fd.append(k, k === 'keywords' ? v.join(',') : k === 'featured' ? (v ? '1' : '0') : v ?? '')
    }
    if (pdf) fd.append('pdf', pdf)
    if (cover?.file) fd.append('cover', cover.file)
    if (cover?.data) fd.append('cover_data', cover.data)
    setBusy(true); setProgress(0)
    const done = (r) => {
      toast(r.warning || 'Libro guardado.', r.warning ? 'info' : 'ok')
      nav(`/admin/libros/${r.book.id}`, { replace: true })
      setPdf(null); setCover(null); setHasPdf(hasPdf || !!pdf)
      setF((x) => ({ ...x, id: r.book.id, slug: r.book.slug, status: r.book.status }))
    }
    if (PREVIEW) {
      api('admin/books/save', { method: 'POST', form: fd }).then(done).catch((ex) => toast(ex.message, 'error')).finally(() => setBusy(false))
      return
    }
    // XHR para mostrar progreso de subida
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/?r=admin/books/save')
    xhr.setRequestHeader('X-Acopia', '1')
    xhr.upload.onprogress = (ev) => ev.lengthComputable && setProgress(Math.round((ev.loaded / ev.total) * 100))
    xhr.onload = () => {
      setBusy(false)
      let r = {}
      try { r = JSON.parse(xhr.responseText) } catch { /* vacío */ }
      if (xhr.status >= 400) { toast(r.error || 'No se pudo guardar.', 'error'); return }
      done(r)
    }
    xhr.onerror = () => { setBusy(false); toast('Error de conexión al subir.', 'error') }
    xhr.send(fd)
  }

  const del = async () => {
    try { await api('admin/books/delete', { method: 'POST', body: { id: f.id } }); toast('Libro eliminado.', 'ok'); nav('/admin/libros') }
    catch (e) { toast(e.message, 'error') }
  }

  return (
    <form onSubmit={save} className="bform">
      <aside className="bform-side">
        <div className="bform-cover">
          {coverPreview ? <BookCover book={{ ...f, cover_url: coverPreview }} /> : <BookCover book={{ ...f, title: f.title || 'Sin título', author: f.author || 'Autor' }} />}
        </div>
        <FileDrop label="Portada" accept="image/jpeg,image/png,image/webp" onFile={onCover} hint="JPG, PNG o WEBP · proporción 2:3 recomendada">
          <Icon name="image" size={22} /><span>{cover?.file ? cover.file.name : cover?.data ? 'Generada desde la página 1' : 'Elegir o arrastrar imagen'}</span>
        </FileDrop>
        {pdfInfo && <button type="button" className="btn btn-quiet" onClick={() => { setCover({ data: pdfInfo.cover }); setCoverPreview(pdfInfo.cover) }}><span>Usar la primera página del PDF</span></button>}
        <FileDrop label="Archivo PDF" accept="application/pdf,.pdf" onFile={onPdf} hint={hasPdf && !pdf ? 'Ya hay un PDF cargado. Subí otro para reemplazarlo.' : 'Se guarda en una carpeta privada: solo lo leen quienes lo desbloquean.'}>
          <Icon name="upload" size={22} />
          <span>{reading ? 'Leyendo PDF…' : pdf ? `${pdf.name} · ${(pdf.size / 1048576).toFixed(1)} MB${pdfInfo ? ` · ${pdfInfo.pages} págs.` : ''}` : hasPdf ? 'PDF cargado ✓' : 'Elegir o arrastrar PDF'}</span>
        </FileDrop>
        {busy && <div className="upbar"><i style={{ width: `${progress}%` }} /><span className="faint">{progress < 100 ? `Subiendo ${progress}%` : 'Procesando…'}</span></div>}
      </aside>

      <div className="form-grid bform-main">
        <TextInput className="span-2" label="Título" value={f.title} onChange={set('title')} required />
        <TextInput className="span-2" label="Subtítulo" value={f.subtitle} onChange={set('subtitle')} />
        <Select label="Autor" value={f.author} onChange={set('author')} options={Object.keys(facets.author || {})} creatable placeholder="Elegir o escribir" />
        <Select label="Categoría" value={f.category} onChange={set('category')} options={Object.keys(facets.category || {})} creatable placeholder="Elegir o escribir" />
        <Select label="Idioma" value={f.language} onChange={set('language')} options={LANGS} />
        <DatePicker label="Fecha de publicación" value={f.published_at} onChange={set('published_at')} />
        <TextInput label="Cantidad de páginas" value={f.pages} onChange={set('pages')} inputMode="numeric" hint={pdfInfo ? 'Detectada del PDF' : undefined} />
        <TextInput label="Editorial" value={f.publisher} onChange={set('publisher')} />
        <TextInput label="ISBN" value={f.isbn} onChange={set('isbn')} />
        <TextInput label="Enlace (slug)" value={f.slug} onChange={set('slug')} hint="Se genera desde el título si queda vacío" />
        <TextInput label="Precio" value={f.price} onChange={set('price')} inputMode="decimal" hint="0 = gratis (el código se emite al instante)" />
        <Select label="Moneda" value={f.currency} onChange={set('currency')} options={CURRENCIES} />
        <div className="span-2"><TagInput label="Palabras clave" value={f.keywords} onChange={set('keywords')} hint="Sirven como filtros clicables en la tienda" /></div>
        <TextArea className="span-2" label="Descripción" value={f.description} onChange={set('description')} rows={6} />
        <Segmented label="Estado" value={f.status} onChange={set('status')} options={[{ value: 'draft', label: 'Borrador' }, { value: 'published', label: 'Publicado' }]} />
        <Toggle label="Destacado" hint="Aparece primero en la tienda" checked={f.featured} onChange={set('featured')} />
        <div className="form-actions span-2">
          <Button loading={busy} icon="check">{f.id ? 'Guardar cambios' : 'Crear libro'}</Button>
          {f.id > 0 && f.status === 'published' && <Link className="btn btn-quiet" to={`/libro/${f.slug}`}><span>Ver en la tienda</span></Link>}
          {f.id > 0 && <Link className="btn btn-quiet" to={`/leer/${f.id}`}><span>Probar lector</span></Link>}
          {f.id > 0 && <ConfirmButton onConfirm={del}>Eliminar</ConfirmButton>}
        </div>
      </div>
    </form>
  )
}
