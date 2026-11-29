import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { Aura, useQuotes } from '../components/Shell'
import { Logo, Mark } from '../components/Logo'
import BookCover from '../components/BookCover'
import Icon from '../components/Icon'
import { api } from '../lib/api'
import { useApp } from '../lib/app'

const STEPS = [
  ['Elegí', 'Recorré la tienda y filtrá por autor, tema, idioma o año con un toque sobre cualquier dato.'],
  ['Recibí tu código', 'Cada compra genera un código único, firmado con tu cuenta y tu documento. Nadie más puede usarlo.'],
  ['Leé y compartí', 'Subrayá, anotá, marcá páginas y convertí tus frases favoritas en imágenes para tus historias.'],
]

export default function Landing() {
  const { user, config } = useApp()
  const quotes = useQuotes()
  const [books, setBooks] = useState([])
  useEffect(() => { api('books').then((r) => setBooks(r.books.slice(0, 3))).catch(() => {}) }, [])

  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const sx = useSpring(mx, { stiffness: 60, damping: 18 })
  const sy = useSpring(my, { stiffness: 60, damping: 18 })
  const rot = useTransform(sx, [-1, 1], [-6, 6])
  const lift = useTransform(sy, [-1, 1], [-14, 14])

  const tagline = config?.tagline || 'Libros que se quedan con vos.'
  const words = tagline.split(' ')

  return (
    <div className="landing" onPointerMove={(e) => { mx.set((e.clientX / window.innerWidth) * 2 - 1); my.set((e.clientY / window.innerHeight) * 2 - 1) }}>
      <Aura />
      <header className="land-nav glass">
        <Logo size={30} />
        <nav>
          <Link to="/tienda">Tienda</Link>
          <Link to={user ? '/cuenta' : '/ingresar'}>{user ? 'Mi biblioteca' : 'Ingresar'}</Link>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <motion.span className="label eyebrow" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}>Tienda y lector de ebooks</motion.span>
          <h1 className="serif">
            {words.map((w, i) => (
              <motion.span key={i} initial={{ opacity: 0, y: '0.5em', filter: 'blur(8px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ delay: 0.25 + i * 0.08, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>
                {w}{' '}
              </motion.span>
            ))}
          </h1>
          <motion.p className="hero-sub" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>
            Comprá, desbloqueá con tu código personal y leé en el mismo lugar. Subrayá, anotá y compartí frases con estilo.
          </motion.p>
          <motion.div className="hero-cta" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.95 }}>
            <Link to="/tienda" className="btn btn-primary"><span>Entrar a la tienda</span><Icon name="right" size={18} className="btn-arrow" /></Link>
            <Link to={user ? '/cuenta/canjear' : '/ingresar'} className="btn btn-quiet"><span>Tengo un código</span></Link>
          </motion.div>
        </div>

        <motion.div className="hero-art" style={{ rotate: rot, y: lift }}>
          <Mark className="hero-mark" size={520} />
          {books.map((b, i) => (
            <motion.div key={b.id} className={`hero-book hb-${i}`} initial={{ opacity: 0, y: 60, rotate: 0 }} animate={{ opacity: 1, y: 0, rotate: [-10, 0, 9][i] }} transition={{ delay: 0.5 + i * 0.12, type: 'spring', stiffness: 90, damping: 16 }}>
              <Link to={`/libro/${b.slug}`}><BookCover book={b} /></Link>
            </motion.div>
          ))}
        </motion.div>
        <button className="hero-scroll faint" aria-label="Ver más" onClick={() => document.getElementById('como')?.scrollIntoView({ behavior: 'smooth' })}><Icon name="down" size={18} /></button>
      </section>

      <section className="steps" id="como">
        {STEPS.map(([t, d], i) => (
          <motion.article key={t} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-80px' }} transition={{ delay: i * 0.1, duration: 0.7 }}>
            <span className="step-n serif">0{i + 1}</span>
            <h3>{t}</h3>
            <p className="muted">{d}</p>
          </motion.article>
        ))}
      </section>

      <section className="land-share">
        <div className="land-share-copy">
          <span className="label eyebrow">Marketing que nace del lector</span>
          <h2 className="serif">Tu frase favorita, lista para tus historias.</h2>
          <p className="muted">Seleccioná un fragmento mientras leés y generá una imagen con fondo transparente, firmada con el isotipo de Acopia. Elegí si comparte solo la imagen o también el enlace directo a la compra del libro.</p>
        </div>
        <motion.div className="story-demo" initial={{ opacity: 0, scale: 0.94 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ duration: 0.8 }}>
          <div className="story-demo-in">
            <Mark size={34} />
            <p className="serif">“{quotes?.quotes?.[0]?.text || 'El que lee mucho y anda mucho, ve mucho y sabe mucho.'}”</p>
            <small>{quotes?.quotes?.[0]?.author || 'Miguel de Cervantes'}</small>
            <span className="story-link"><Icon name="link" size={14} /> acopia.app</span>
          </div>
        </motion.div>
      </section>

      {quotes?.quotes?.length > 0 && (
        <section className="marquee" aria-label="Citas">
          <div className="marquee-track">
            {[...quotes.quotes, ...quotes.quotes].map((q, i) => (
              <span key={i} className="serif">“{q.text}” <em className="faint">— {q.author}</em><Mark size={18} /></span>
            ))}
          </div>
        </section>
      )}

      <section className="land-cta">
        <h2 className="serif">Tu próxima lectura ya tiene lugar.</h2>
        <Link to="/tienda" className="btn btn-primary"><span>Ver catálogo</span><Icon name="right" size={18} className="btn-arrow" /></Link>
      </section>

      <footer className="foot faint land-foot">
        <Mark size={16} /> <span>Acopia · R. Maldonado</span>
        <Link to="/terminos">Términos y privacidad</Link>
      </footer>
    </div>
  )
}
