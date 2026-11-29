import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { api, pdfSource } from '../lib/api'
import { useApp } from '../lib/app'
import Icon from '../components/Icon'
import { Mark } from '../components/Logo'
import { Button, Empty, IconButton, Segmented, Sheet, Spinner, TextArea } from '../components/ui'
import { closePdf, openPdf } from './pdf'
import PdfPage from './PdfPage'
import ShareComposer from './ShareComposer'
import ReminderSheet from './ReminderSheet'
import { describe, saveLocal } from './reminders'

const COLORS = ['a', 'b', 'c', 'd']
const TONES = [{ value: 'paper', label: 'Papel' }, { value: 'sepia', label: 'Sepia' }, { value: 'night', label: 'Noche' }]
const pref = (k, d) => { try { return localStorage.getItem(k) ?? d } catch { return d } }
const setPref = (k, v) => { try { localStorage.setItem(k, v) } catch { /* sin almacenamiento */ } }

/* Deslizador propio para recorrer el libro */
function Scrubber({ value, max, onChange }) {
  const ref = useRef(null)
  const [drag, setDrag] = useState(null)
  const pageAt = (x) => {
    const r = ref.current.getBoundingClientRect()
    return Math.max(1, Math.min(max, Math.round(((x - r.left) / r.width) * (max - 1)) + 1))
  }
  const shown = drag ?? value
  return (
    <div ref={ref} className="scrub" role="slider" tabIndex={0} aria-label="Página" aria-valuemin={1} aria-valuemax={max} aria-valuenow={value}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag(pageAt(e.clientX)) }}
      onPointerMove={(e) => drag !== null && setDrag(pageAt(e.clientX))}
      onPointerUp={(e) => { const p = pageAt(e.clientX); setDrag(null); onChange(p) }}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') onChange(Math.min(max, value + 1)); if (e.key === 'ArrowLeft') onChange(Math.max(1, value - 1)) }}>
      <i className="scrub-track" />
      <i className="scrub-fill" style={{ width: `${max > 1 ? ((shown - 1) / (max - 1)) * 100 : 100}%` }} />
      <i className="scrub-knob" style={{ left: `${max > 1 ? ((shown - 1) / (max - 1)) * 100 : 100}%` }}>{drag !== null && <b>{drag}</b>}</i>
    </div>
  )
}

export default function Reader() {
  const { id } = useParams()
  const bookId = Number(id)
  const { user, toast } = useApp()
  const nav = useNavigate()
  const scroller = useRef(null)

  const [state, setState] = useState(null)
  const [error, setError] = useState(null)
  const [pdf, setPdf] = useState(null)
  const [base, setBase] = useState({ w: 595, h: 842 })
  const [page, setPage] = useState(1)
  const [zoom, setZoom] = useState(() => Number(pref('acopia.zoom', 1)))
  const [tone, setTone] = useState(() => pref('acopia.tone', 'paper'))
  const [width, setWidth] = useState(800)
  const [chrome, setChrome] = useState(true)
  const [panel, setPanel] = useState(null) // 'notes' | 'marks' | 'search'
  const [sel, setSel] = useState(null) // selección activa
  const [hlPop, setHlPop] = useState(null)
  const [noteFor, setNoteFor] = useState(null)
  const [share, setShare] = useState(null)
  const [remind, setRemind] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState(null)
  const textCache = useRef({})
  const restored = useRef(false)

  /* carga de estado y PDF */
  useEffect(() => {
    if (!user) return
    let doc
    api('reader/state', { params: { book: bookId } })
      .then(async (s) => {
        setState(s)
        setPage(s.page)
        if (s.reminder) saveLocal(bookId, s.reminder, s.book)
        const src = await pdfSource(bookId)
        if (!src) throw new Error('El archivo del libro no está disponible.')
        doc = await openPdf(src)
        const p1 = await doc.getPage(1)
        const vp = p1.getViewport({ scale: 1 })
        setBase({ w: vp.width, h: vp.height })
        setPdf(doc)
      })
      .catch((e) => setError(e.status === 403 ? 'locked' : e.message || 'No se pudo abrir el libro.'))
    return () => closePdf(doc)
  }, [bookId, user])

  /* ancho disponible */
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [pdf])

  const scale = useMemo(() => {
    const avail = Math.min(width - (width < 700 ? 16 : 96), 880)
    return Math.max(0.3, (avail / base.w) * zoom)
  }, [width, base.w, zoom])

  const goTo = useCallback((n, smooth = true) => {
    const el = scroller.current?.querySelector(`[data-page="${n}"]`)
    el?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
  }, [])

  /* restaurar la última página leída */
  useEffect(() => {
    if (pdf && state && !restored.current) {
      restored.current = true
      requestAnimationFrame(() => goTo(state.page, false))
    }
  }, [pdf, state, goTo])

  /* página actual + ocultar barras al bajar */
  useEffect(() => {
    const el = scroller.current
    if (!el || !pdf) return
    let last = el.scrollTop
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const mid = el.getBoundingClientRect().top + el.clientHeight * 0.35
        const pages = el.querySelectorAll('.pv-page')
        for (const p of pages) {
          const r = p.getBoundingClientRect()
          if (r.top <= mid && r.bottom >= mid) { setPage(Number(p.dataset.page)); break }
        }
        const d = el.scrollTop - last
        if (Math.abs(d) > 12) { setChrome(d < 0); last = el.scrollTop }
      })
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [pdf])

  /* guardar progreso */
  useEffect(() => {
    if (!pdf || !restored.current) return
    const t = setTimeout(() => api('reader/progress', { method: 'POST', body: { book_id: bookId, page, total: pdf.numPages } }).catch(() => {}), 1200)
    return () => clearTimeout(t)
  }, [page, pdf, bookId])

  /* selección de texto → barra flotante */
  useEffect(() => {
    let t
    const read = () => {
      const s = window.getSelection()
      if (!s || s.isCollapsed || !s.rangeCount) { setSel(null); return }
      const range = s.getRangeAt(0)
      const startEl = (range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement)?.closest('.pv-page')
      if (!startEl) { setSel(null); return }
      const text = s.toString().replace(/\s+/g, ' ').trim()
      if (text.length < 2) { setSel(null); return }
      const pr = startEl.getBoundingClientRect()
      const rects = []
      for (const r of range.getClientRects()) {
        if (r.width < 1 || r.height < 1) continue
        if (r.bottom < pr.top || r.top > pr.bottom) continue
        rects.push([(r.left - pr.left) / pr.width, (r.top - pr.top) / pr.height, r.width / pr.width, r.height / pr.height])
      }
      if (!rects.length) { setSel(null); return }
      const box = range.getBoundingClientRect()
      setSel({ text, rects: mergeRects(rects), page: Number(startEl.dataset.page), x: box.left + box.width / 2, top: box.top, bottom: box.bottom })
    }
    const onChange = () => { clearTimeout(t); t = setTimeout(read, 220) }
    document.addEventListener('selectionchange', onChange)
    return () => { document.removeEventListener('selectionchange', onChange); clearTimeout(t) }
  }, [])

  const clearSel = () => { window.getSelection()?.removeAllRanges(); setSel(null) }

  const addHighlight = async (color, note = '') => {
    if (!sel) return null
    const payload = { book_id: bookId, page: sel.page, text: sel.text, color, note, rects: sel.rects }
    try {
      const r = await api('reader/highlight', { method: 'POST', body: payload })
      const hl = { id: r.id, page: sel.page, text: sel.text, color, note: note || null, rects: sel.rects, created_at: new Date().toISOString() }
      setState((s) => ({ ...s, highlights: [...s.highlights, hl] }))
      clearSel()
      return hl
    } catch (e) { toast(e.message, 'error'); return null }
  }
  const updateHl = async (hl, patch) => {
    await api('reader/highlight/update', { method: 'POST', body: { id: hl.id, ...patch } }).catch((e) => toast(e.message, 'error'))
    setState((s) => ({ ...s, highlights: s.highlights.map((h) => (h.id === hl.id ? { ...h, ...patch } : h)) }))
  }
  const deleteHl = async (hl) => {
    await api('reader/highlight/delete', { method: 'POST', body: { id: hl.id } }).catch(() => {})
    setState((s) => ({ ...s, highlights: s.highlights.filter((h) => h.id !== hl.id) }))
    setHlPop(null)
  }
  const toggleBookmark = async () => {
    try {
      const r = await api('reader/bookmark', { method: 'POST', body: { book_id: bookId, page, label: `Página ${page}` } })
      setState((s) => ({
        ...s,
        bookmarks: r.on ? [...s.bookmarks, { id: r.id, page, label: `Página ${page}` }].sort((a, b) => a.page - b.page) : s.bookmarks.filter((b) => b.page !== page),
      }))
      toast(r.on ? `Página ${page} marcada.` : 'Marcador quitado.', 'ok')
    } catch (e) { toast(e.message, 'error') }
  }

  const runSearch = async (e) => {
    e?.preventDefault()
    const q = query.trim().toLowerCase()
    if (!q || !pdf) return
    setResults('loading')
    const out = []
    for (let n = 1; n <= pdf.numPages; n++) {
      if (!textCache.current[n]) {
        const tc = await (await pdf.getPage(n)).getTextContent()
        textCache.current[n] = tc.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ')
      }
      const t = textCache.current[n]
      let idx = t.toLowerCase().indexOf(q)
      let count = 0
      while (idx !== -1 && count < 3) {
        out.push({ page: n, snippet: t.slice(Math.max(0, idx - 50), idx + q.length + 60), at: idx - Math.max(0, idx - 50) })
        idx = t.toLowerCase().indexOf(q, idx + q.length); count++
      }
      if (out.length > 120) break
    }
    setResults(out)
  }

  const byPage = useMemo(() => {
    const m = {}
    for (const h of state?.highlights || []) (m[h.page] ||= []).push(h)
    return m
  }, [state?.highlights])
  const marked = useMemo(() => new Set((state?.bookmarks || []).map((b) => b.page)), [state?.bookmarks])
  const onHlClick = useCallback((hl, e) => { e.stopPropagation(); setHlPop({ hl, x: e.clientX, y: e.clientY }) }, [])

  useEffect(() => setPref('acopia.zoom', zoom), [zoom])
  useEffect(() => setPref('acopia.tone', tone), [tone])

  if (user === null) return <Navigate to={`/ingresar?next=/leer/${id}`} replace />
  if (error === 'locked') return (
    <div className="reader-msg"><Empty title="Este libro todavía no está en tu biblioteca." action={<Link to="/cuenta/canjear" className="btn btn-primary"><span>Canjear un código</span></Link>} /></div>
  )
  if (error) return <div className="reader-msg"><Empty title={error} action={<Link to="/cuenta" className="btn btn-quiet"><span>Volver</span></Link>} /></div>
  if (!state) return <div className="reader-msg"><Spinner /></div>

  const book = state.book
  const total = pdf?.numPages || book.pages || 1
  const isTouch = typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches

  return (
    <div className={`reader tone-${tone}`}>
      <AnimatePresence>
        {chrome && (
          <motion.header className="rbar glass" initial={{ y: -80 }} animate={{ y: 0 }} exit={{ y: -80 }} transition={{ type: 'spring', stiffness: 400, damping: 40 }}>
            <IconButton icon="left" label="Volver" onClick={() => nav(-1)} />
            <div className="rbar-title">
              <b>{book.title}</b>
              <small className="muted">{book.author}</small>
            </div>
            <div className="rbar-tools">
              <IconButton icon="search" label="Buscar en el libro" onClick={() => setPanel('search')} />
              <IconButton icon="marker" label="Resaltados y notas" onClick={() => setPanel('notes')} />
              <IconButton icon="bookmark" label={marked.has(page) ? 'Quitar marcador' : 'Marcar página'} active={marked.has(page)} onClick={toggleBookmark} />
              <IconButton icon="clock" label={describe(state.reminder)} active={!!state.reminder} onClick={() => setRemind(true)} />
              <span className="rbar-sep hide-sm" />
              <IconButton className="hide-sm" icon="minus" label="Achicar" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.1).toFixed(2)))} />
              <span className="rbar-zoom hide-sm">{Math.round(zoom * 100)}%</span>
              <IconButton className="hide-sm" icon="plus" label="Agrandar" onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.1).toFixed(2)))} />
              <IconButton icon="sun" label="Tono de página" onClick={() => setTone(TONES[(TONES.findIndex((t) => t.value === tone) + 1) % 3].value)} />
            </div>
          </motion.header>
        )}
      </AnimatePresence>

      <div ref={scroller} className="rscroll" onClick={(e) => { if (!e.target.closest('.hl') && !window.getSelection()?.toString()) { setHlPop(null); if (isTouch) setChrome((c) => !c) } }}>
        {!pdf ? <Spinner label="Abriendo libro" /> : (
          <div className="rpages">
            {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
              <PdfPage key={n} pdf={pdf} num={n} scale={scale} base={base} highlights={byPage[n] || []} license={state.license}
                onHighlightClick={onHlClick} bookmarked={marked.has(n)} />
            ))}
            <div className="rend"><Mark size={28} /><span className="faint">Fin de «{book.title}»</span></div>
          </div>
        )}
      </div>

      <AnimatePresence>
        {chrome && pdf && (
          <motion.footer className="rfoot glass" initial={{ y: 90 }} animate={{ y: 0 }} exit={{ y: 90 }} transition={{ type: 'spring', stiffness: 400, damping: 40 }}>
            <span className="rfoot-n"><b>{page}</b> <span className="faint">/ {total}</span></span>
            <Scrubber value={page} max={total} onChange={(p) => goTo(p, false)} />
            <span className="rfoot-n faint">{Math.round((page / total) * 100)}%</span>
          </motion.footer>
        )}
      </AnimatePresence>

      {/* barra de selección */}
      <AnimatePresence>
        {sel && (
          <motion.div className="selbar glass-2" initial={{ opacity: 0, y: 8, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
            style={{ x: '-50%', left: Math.max(170, Math.min(sel.x, window.innerWidth - 170)), top: Math.min(window.innerHeight - 140, Math.max(80, isTouch || sel.top < 140 ? sel.bottom + 14 : sel.top - 62)) }}
            onMouseDown={(e) => e.preventDefault()}>
            {COLORS.map((c) => <button key={c} className={`swatch hl-${c}`} aria-label={`Resaltar color ${c}`} onClick={() => addHighlight(c)} />)}
            <span className="selbar-sep" />
            <IconButton icon="note" label="Agregar nota" size={18} onClick={() => setNoteFor({ new: true, sel })} />
            <IconButton icon="copy" label="Copiar" size={18} onClick={() => { navigator.clipboard?.writeText(sel.text); toast('Frase copiada.', 'ok'); clearSel() }} />
            <IconButton icon="share" label="Compartir frase" size={18} onClick={() => { setShare(sel.text); clearSel() }} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* acciones sobre un resaltado existente */}
      <AnimatePresence>
        {hlPop && (
          <motion.div className="selbar glass-2" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            style={{ x: '-50%', left: Math.max(170, Math.min(hlPop.x, window.innerWidth - 170)), top: Math.min(window.innerHeight - 140, Math.max(80, hlPop.y - 66)) }}>
            {COLORS.map((c) => <button key={c} className={`swatch hl-${c} ${hlPop.hl.color === c ? 'is-on' : ''}`} aria-label={`Color ${c}`} onClick={() => { updateHl(hlPop.hl, { color: c }); setHlPop(null) }} />)}
            <span className="selbar-sep" />
            <IconButton icon="note" label="Nota" size={18} onClick={() => { setNoteFor({ hl: hlPop.hl }); setHlPop(null) }} />
            <IconButton icon="share" label="Compartir" size={18} onClick={() => { setShare(hlPop.hl.text); setHlPop(null) }} />
            <IconButton icon="trash" label="Borrar" size={18} onClick={() => deleteHl(hlPop.hl)} />
          </motion.div>
        )}
      </AnimatePresence>

      <NoteSheet target={noteFor} onClose={() => setNoteFor(null)}
        onSave={async (note) => {
          if (noteFor?.hl) await updateHl(noteFor.hl, { note })
          else if (noteFor?.sel) await addHighlightWith(noteFor.sel, note)
          setNoteFor(null)
        }} />

      <Sheet open={!!panel} onClose={() => setPanel(null)} title={book.title} side>
        <Segmented value={panel || 'notes'} onChange={setPanel} options={[{ value: 'notes', label: `Resaltados ${state.highlights.length || ''}` }, { value: 'marks', label: `Marcadores ${state.bookmarks.length || ''}` }, { value: 'search', label: 'Buscar' }]} />
        <div className="rpanel">
          {panel === 'notes' && (state.highlights.length ? state.highlights.map((h) => (
            <article key={h.id} className="rnote">
              <button className={`rnote-text hlbar-${h.color}`} onClick={() => { goTo(h.page); setPanel(null) }}>
                <span className="label">Pág. {h.page}</span>
                <span className="serif">{h.text}</span>
                {h.note && <em>{h.note}</em>}
              </button>
              <div className="rnote-act">
                <IconButton icon="note" label="Editar nota" size={16} onClick={() => setNoteFor({ hl: h })} />
                <IconButton icon="share" label="Compartir" size={16} onClick={() => setShare(h.text)} />
                <IconButton icon="trash" label="Borrar" size={16} onClick={() => deleteHl(h)} />
              </div>
            </article>
          )) : <p className="muted">Seleccioná texto mientras leés para resaltarlo, anotarlo o compartirlo.</p>)}
          {panel === 'marks' && (state.bookmarks.length ? state.bookmarks.map((b) => (
            <button key={b.id} className="rmark" onClick={() => { goTo(b.page); setPanel(null) }}>
              <Icon name="bookmark" size={16} /> <span>Página {b.page}</span><Icon name="right" size={16} className="faint" />
            </button>
          )) : <p className="muted">Usá el ícono de marcador en la barra superior para guardar páginas.</p>)}
          {panel === 'search' && (
            <>
              <form onSubmit={runSearch} className="sidesearch" style={{ margin: '8px 0 18px' }}>
                <Icon name="search" size={18} />
                <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Palabra o frase" />
              </form>
              {results === 'loading' && <Spinner />}
              {Array.isArray(results) && (results.length ? results.map((r, i) => (
                <button key={i} className="rresult" onClick={() => { goTo(r.page); setPanel(null) }}>
                  <span className="label">Pág. {r.page}</span>
                  <span>…{r.snippet.slice(0, r.at)}<mark>{r.snippet.slice(r.at, r.at + query.trim().length)}</mark>{r.snippet.slice(r.at + query.trim().length)}…</span>
                </button>
              )) : <p className="muted">Sin resultados.</p>)}
            </>
          )}
        </div>
        <div style={{ marginTop: 28 }}>
          <Segmented label="Tono de página" value={tone} onChange={setTone} options={TONES} />
        </div>
      </Sheet>

      {share && <ShareComposer open={!!share} text={share} book={book} onClose={() => setShare(null)} />}
      <ReminderSheet key={String(remind) + state.reminder} open={remind} onClose={() => setRemind(false)} book={book} rule={state.reminder}
        onSaved={(r) => setState((s) => ({ ...s, reminder: r || null }))} />
    </div>
  )

  async function addHighlightWith(s, note) {
    try {
      const r = await api('reader/highlight', { method: 'POST', body: { book_id: bookId, page: s.page, text: s.text, color: 'a', note, rects: s.rects } })
      setState((st) => ({ ...st, highlights: [...st.highlights, { id: r.id, page: s.page, text: s.text, color: 'a', note, rects: s.rects }] }))
      clearSel()
      toast('Nota guardada.', 'ok')
    } catch (e) { toast(e.message, 'error') }
  }
}

function NoteSheet({ target, onClose, onSave }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { setNote(target?.hl?.note || '') }, [target])
  const text = target?.hl?.text || target?.sel?.text || ''
  return (
    <Sheet open={!!target} onClose={onClose} title="Nota">
      <blockquote className="serif note-quote">{text}</blockquote>
      <TextArea label="Tu nota" value={note} onChange={(e) => setNote(e.target.value)} rows={5} autoFocus />
      <div className="form-actions">
        <Button loading={busy} onClick={async () => { setBusy(true); await onSave(note); setBusy(false) }}>Guardar nota</Button>
      </div>
    </Sheet>
  )
}

/** Une rectángulos contiguos de la misma línea para un resaltado más limpio. */
function mergeRects(rects) {
  const sorted = [...rects].sort((a, b) => a[1] - b[1] || a[0] - b[0])
  const out = []
  for (const r of sorted) {
    const last = out[out.length - 1]
    if (last && Math.abs(last[1] - r[1]) < 0.006 && r[0] <= last[0] + last[2] + 0.012) {
      const right = Math.max(last[0] + last[2], r[0] + r[2])
      last[3] = Math.max(last[3], r[3])
      last[2] = right - last[0]
    } else out.push([...r])
  }
  return out.slice(0, 200)
}
