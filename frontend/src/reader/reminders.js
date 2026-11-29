// Recordatorios de lectura: se guardan en el servidor y en este dispositivo.
// En el dispositivo se avisan con una notificación mientras Acopia esté abierta,
// y se puede agregar un evento recurrente al calendario (.ics) para avisos con la app cerrada.
const KEY = 'acopia.reminders'

export const FREQ = [
  { value: 'daily', label: 'Todos los días' },
  { value: 'weekdays', label: 'Lunes a viernes' },
  { value: 'weekend', label: 'Fines de semana' },
]

export function readAll() {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} }
}
export function saveLocal(bookId, rule, book) {
  const all = readAll()
  if (rule) all[bookId] = { rule, title: book.title, last: all[bookId]?.last || '' }
  else delete all[bookId]
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* sin almacenamiento */ }
}

export function parse(rule) {
  const m = /^(daily|weekdays|weekend)@(\d{2}):(\d{2})$/.exec(rule || '')
  return m ? { freq: m[1], h: +m[2], m: +m[3] } : null
}
export function describe(rule) {
  const p = parse(rule)
  if (!p) return 'Sin recordatorio'
  return `${FREQ.find((f) => f.value === p.freq).label} a las ${String(p.h).padStart(2, '0')}:${String(p.m).padStart(2, '0')}`
}

function matchesDay(freq, d) {
  const wd = d.getDay()
  return freq === 'daily' || (freq === 'weekdays' && wd >= 1 && wd <= 5) || (freq === 'weekend' && (wd === 0 || wd === 6))
}

/** Revisa los recordatorios y dispara los que correspondan (una vez por día). */
export function checkDue(onDue) {
  const all = readAll()
  const now = new Date()
  const today = now.toISOString().slice(0, 10)
  let changed = false
  for (const [id, r] of Object.entries(all)) {
    const p = parse(r.rule)
    if (!p || r.last === today || !matchesDay(p.freq, now)) continue
    const due = new Date(now); due.setHours(p.h, p.m, 0, 0)
    const diff = now - due
    if (diff >= 0 && diff < 1000 * 60 * 90) {
      r.last = today
      changed = true
      onDue(id, r)
    }
  }
  if (changed) try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* sin almacenamiento */ }
}

export function icsFor(rule, book, url) {
  const p = parse(rule)
  const start = new Date()
  start.setHours(p.h, p.m, 0, 0)
  const f = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`
  const end = new Date(start.getTime() + 30 * 60000)
  const byday = { daily: '', weekdays: ';BYDAY=MO,TU,WE,TH,FR', weekend: ';BYDAY=SA,SU' }[p.freq]
  const esc = (s) => s.replace(/[,;\\]/g, (c) => '\\' + c)
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Acopia//Lector//ES', 'BEGIN:VEVENT',
    `UID:acopia-${book.id}-${Date.now()}@acopia`, `DTSTAMP:${f(new Date())}`,
    `DTSTART:${f(start)}`, `DTEND:${f(end)}`, `RRULE:FREQ=${p.freq === 'daily' ? 'DAILY' : 'WEEKLY'}${byday}`,
    `SUMMARY:${esc('Leer: ' + book.title)}`, `DESCRIPTION:${esc('Tu momento de lectura en Acopia')}`, `URL:${url}`,
    'BEGIN:VALARM', 'TRIGGER:-PT0M', 'ACTION:DISPLAY', `DESCRIPTION:${esc('Leer: ' + book.title)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n')
}
