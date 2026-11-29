import { memo, useEffect, useRef, useState } from 'react'
import { TextLayer } from './pdf'

/**
 * Una página del libro: canvas + capa de texto seleccionable + capa de resaltados.
 * Se dibuja solo cuando se acerca al área visible (lectura fluida en libros largos).
 */
function PdfPage({ pdf, num, scale, base, highlights, license, onHighlightClick, bookmarked }) {
  const wrap = useRef(null)
  const canvasRef = useRef(null)
  const textRef = useRef(null)
  const [near, setNear] = useState(num <= 2)
  const [dims, setDims] = useState(base)

  useEffect(() => {
    const el = wrap.current
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: '1400px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!near || !pdf) return
    let cancelled = false
    let task = null
    let tl = null
    ;(async () => {
      const page = await pdf.getPage(num)
      if (cancelled) return
      const vp = page.getViewport({ scale })
      setDims({ w: vp.width / scale, h: vp.height / scale })
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
      const canvas = canvasRef.current
      canvas.width = Math.floor(vp.width * dpr)
      canvas.height = Math.floor(vp.height * dpr)
      canvas.style.width = `${vp.width}px`
      canvas.style.height = `${vp.height}px`
      task = page.render({ canvas, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined })
      try { await task.promise } catch { return }
      if (cancelled) return
      const tdiv = textRef.current
      tdiv.replaceChildren()
      tl = new TextLayer({ textContentSource: page.streamTextContent(), container: tdiv, viewport: vp })
      try { await tl.render() } catch { /* cancelado */ }
      const end = document.createElement('div')
      end.className = 'endOfContent'
      tdiv.append(end)
    })()
    return () => { cancelled = true; task?.cancel(); tl?.cancel() }
  }, [near, pdf, num, scale])

  const w = dims.w * scale
  const h = dims.h * scale
  return (
    <div ref={wrap} className="pv-page" data-page={num} style={{ width: w, height: h, '--scale-factor': scale, '--total-scale-factor': scale, '--user-unit': 1 }}>
      <canvas ref={canvasRef} className="pv-canvas" />
      <div className="pv-hl" aria-hidden="true">
        {highlights.map((hl) => hl.rects.map((r, i) => (
          <i key={`${hl.id}-${i}`} className={`hl hl-${hl.color} ${hl.note ? 'has-note' : ''}`}
            style={{ left: `${r[0] * 100}%`, top: `${r[1] * 100}%`, width: `${r[2] * 100}%`, height: `${r[3] * 100}%` }}
            onClick={(e) => onHighlightClick(hl, e)} />
        )))}
      </div>
      <div ref={textRef} className="textLayer pv-text" />
      {bookmarked && <span className="pv-ribbon" aria-label="Página marcada" />}
      <span className="pv-lic">{license}</span>
      {!near && <span className="pv-num faint">{num}</span>}
    </div>
  )
}

export default memo(PdfPage)
