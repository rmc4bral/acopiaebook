import { useEffect, useRef, useState } from 'react'
import { markSvgString } from '../components/Logo'
import { Button, Segmented, Sheet, Toggle } from '../components/ui'
import { useApp } from '../lib/app'
import { appLink } from '../lib/api'

const FORMATS = {
  story: { w: 1080, h: 1920, label: 'Historia 9:16' },
  post: { w: 1080, h: 1350, label: 'Post 4:5' },
  square: { w: 1080, h: 1080, label: 'Cuadrado' },
}

const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim()

function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src })
}

function wrap(ctx, text, maxW) {
  const words = text.split(/\s+/)
  const lines = []
  let line = ''
  for (const w of words) {
    const t = line ? `${line} ${w}` : w
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w } else line = t
  }
  if (line) lines.push(line)
  return lines
}

export function shareLink(book) {
  return appLink(`/libro/${book.slug}?ref=frase`)
}

/** Dibuja la imagen de la frase. Fondo transparente por defecto para usar como sticker en historias. */
async function draw(canvas, { text, book, format, bg, tone, withLink }) {
  const { w, h } = FORMATS[format]
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, w, h)
  await Promise.all([
    document.fonts.load('400 80px "Instrument Serif"'),
    document.fonts.load('500 40px "Jost Variable"'),
  ]).catch(() => {})

  const accent = css('--accent')
  if (bg === 'aura') {
    ctx.fillStyle = css('--bg'); ctx.fillRect(0, 0, w, h)
    const blob = (x, y, r, c, a) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, c); g.addColorStop(1, 'transparent')
      ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1
    }
    blob(w * 0.1, h * 0.12, w * 1.0, css('--aura-1'), 0.55)
    blob(w * 0.95, h * 0.9, w * 1.1, css('--aura-2'), 0.6)
    blob(w * 0.6, h * 0.5, w * 0.5, css('--aura-3'), 0.18)
  } else if (bg === 'solid') {
    ctx.fillStyle = css('--bg'); ctx.fillRect(0, 0, w, h)
  }
  const ink = bg === 'transparent' ? (tone === 'light' ? '#ffffff' : '#111111') : css('--ink')
  const soft = bg === 'transparent' ? (tone === 'light' ? 'rgba(255,255,255,.75)' : 'rgba(17,17,17,.7)') : css('--ink-2')
  const pad = 96

  // isotipo + nombre
  const mark = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markSvgString(ink)))
  ctx.drawImage(mark, pad, pad, 84, 84)
  ctx.fillStyle = ink
  ctx.font = '500 44px "Jost Variable", Jost, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText('Acopia', pad + 104, pad + 44)

  // frase con tamaño adaptable
  const maxW = w - pad * 2
  const top = pad + 200
  const bottom = h - pad - (withLink ? 230 : 170)
  let size = format === 'story' ? 104 : 92
  let lines
  for (; size >= 40; size -= 4) {
    ctx.font = `400 ${size}px "Instrument Serif", serif`
    lines = wrap(ctx, `“${text.trim()}”`, maxW)
    if (lines.length * size * 1.12 <= bottom - top) break
  }
  const lh = size * 1.12
  const blockH = lines.length * lh
  let y = top + Math.max(0, (bottom - top - blockH) / 2)
  ctx.textBaseline = 'top'
  ctx.fillStyle = ink
  lines.forEach((l, i) => {
    ctx.fillText(l, pad, y)
    if (i === 0) { // comilla de apertura en color acento
      ctx.fillStyle = accent; ctx.fillText('“', pad, y); ctx.fillStyle = ink
    }
    y += lh
  })
  // autor y libro
  y += 36
  ctx.fillStyle = accent
  ctx.fillRect(pad, y + 16, 48, 3)
  ctx.fillStyle = soft
  ctx.font = '500 34px "Jost Variable", Jost, sans-serif'
  ctx.fillText(book.author.toUpperCase().split('').join(String.fromCharCode(8202)), pad + 72, y)
  ctx.font = 'italic 400 40px "Instrument Serif", serif'
  ctx.fillText(book.title, pad + 72, y + 50)

  if (withLink) {
    const url = shareLink(book).replace(/^https?:\/\//, '').replace(/\?.*$/, '').replace('/#/', '/')
    ctx.font = '500 30px "Jost Variable", Jost, sans-serif'
    ctx.fillStyle = soft
    ctx.fillText('LEELO COMPLETO EN', pad, h - pad - 92)
    ctx.fillStyle = accent
    ctx.font = '500 40px "Jost Variable", Jost, sans-serif'
    ctx.fillText(url, pad, h - pad - 46)
  }
}

export default function ShareComposer({ open, onClose, text, book }) {
  const { toast } = useApp()
  const canvas = useRef(null)
  const [opt, setOpt] = useState({ format: 'story', bg: 'transparent', tone: 'light', withLink: true })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open || !text) return
    const t = setTimeout(() => canvas.current && draw(canvas.current, { text, book, ...opt }), 30)
    return () => clearTimeout(t)
  }, [open, text, book, opt])

  const blob = () => new Promise((r) => canvas.current.toBlob(r, 'image/png'))
  const fileName = `acopia-${book.slug}.png`

  const doShare = async () => {
    setBusy(true)
    try {
      const file = new File([await blob()], fileName, { type: 'image/png' })
      const link = shareLink(book)
      if (opt.withLink) await navigator.clipboard?.writeText(link).catch(() => {})
      const data = { files: [file], title: book.title }
      if (opt.withLink) data.text = `“${text.trim().slice(0, 140)}” — ${book.title}\n${link}`
      if (navigator.canShare?.(data)) {
        await navigator.share(data)
        if (opt.withLink) toast('Enlace copiado: pegalo como sticker de enlace en tu historia.', 'ok')
      } else {
        await download()
        if (opt.withLink) toast('Imagen descargada y enlace copiado al portapapeles.', 'ok')
      }
    } catch (e) { if (e?.name !== 'AbortError') toast('No se pudo compartir. Probá descargar la imagen.', 'error') } finally { setBusy(false) }
  }
  const download = async () => {
    const url = URL.createObjectURL(await blob())
    const a = document.createElement('a')
    a.href = url; a.download = fileName; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  const set = (k) => (v) => setOpt((o) => ({ ...o, [k]: v }))

  return (
    <Sheet open={open} onClose={onClose} title="Compartir frase" wide>
      <div className="share">
        <div className={`share-preview ${opt.bg === 'transparent' ? 'is-transparent' : ''} tone-${opt.tone}`}>
          <canvas ref={canvas} style={{ aspectRatio: `${FORMATS[opt.format].w} / ${FORMATS[opt.format].h}` }} />
        </div>
        <div className="share-opts">
          <Segmented label="Formato" value={opt.format} onChange={set('format')} options={Object.entries(FORMATS).map(([value, f]) => ({ value, label: f.label }))} />
          <Segmented label="Fondo" value={opt.bg} onChange={set('bg')} options={[{ value: 'transparent', label: 'Transparente' }, { value: 'aura', label: 'Aura' }, { value: 'solid', label: 'Sólido' }]} />
          {opt.bg === 'transparent' && <Segmented label="Texto" value={opt.tone} onChange={set('tone')} options={[{ value: 'light', label: 'Claro' }, { value: 'dark', label: 'Oscuro' }]} />}
          <Toggle label="Vincular a la compra" checked={opt.withLink} onChange={set('withLink')}
            hint={opt.withLink ? 'Se incluye el enlace directo a la página del libro.' : 'Se comparte solo la imagen con el isotipo de Acopia.'} />
          <div className="form-actions">
            <Button icon="share" loading={busy} onClick={doShare}>Compartir</Button>
            <button className="btn btn-quiet" onClick={download}><span>Descargar PNG</span></button>
            {opt.withLink && <button className="btn btn-quiet" onClick={() => navigator.clipboard?.writeText(shareLink(book)).then(() => toast('Enlace copiado.', 'ok'))}><span>Copiar enlace</span></button>}
          </div>
        </div>
      </div>
    </Sheet>
  )
}
