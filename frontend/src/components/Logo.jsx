import { useId } from 'react'

// Isotipo Acopia: silueta orgánica de "A" con contraforma ovalada (el ojo que lee)
// y un corte curvo que sale del óvalo como una página que se da vuelta.
export const MARK_PATH =
  'M60 12 C 70 12 76 21 81 32 L 104 82 C 110 95 102 106 90 106 C 79 106 72 98 60 96 C 48 98 41 106 30 106 C 18 106 10 95 16 82 L 39 32 C 44 21 50 12 60 12 Z'

export function Mark({ size = 32, color = 'currentColor', className, style }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} style={style} aria-hidden="true">
      <defs>
        <mask id={`m${id}`}>
          <rect width="120" height="120" fill="#fff" />
          <ellipse cx="61" cy="63" rx="8.5" ry="17" transform="rotate(-22 61 63)" fill="#000" />
          <path d="M67 77 C 80 70, 95 66, 114 66" fill="none" stroke="#000" strokeWidth="4.2" strokeLinecap="round" />
        </mask>
      </defs>
      <path mask={`url(#m${id})`} fill={color} d={MARK_PATH} />
    </svg>
  )
}

export function Logo({ size = 28, word = true, className }) {
  return (
    <span className={`logo ${className || ''}`}>
      <Mark size={size} />
      {word && <span className="logo-word">Acopia</span>}
    </span>
  )
}

/** SVG serializado del isotipo para dibujarlo en canvas (imágenes para compartir). */
export function markSvgString(color) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><mask id="c"><rect width="120" height="120" fill="#fff"/><ellipse cx="61" cy="63" rx="8.5" ry="17" transform="rotate(-22 61 63)" fill="#000"/><path d="M67 77 C 80 70, 95 66, 114 66" fill="none" stroke="#000" stroke-width="4.2" stroke-linecap="round"/></mask></defs><path mask="url(#c)" fill="${color}" d="${MARK_PATH}"/></svg>`
}
