// Íconos de trazo fino propios (24×24)
const P = {
  home: 'M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z',
  grid: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z',
  book: 'M5 4.5h5.5A2.5 2.5 0 0 1 13 7v13a2 2 0 0 0-2-2H5zM19 4.5h-3.5A2.5 2.5 0 0 0 13 7v13a2 2 0 0 1 2-2h4z',
  key: 'M14.5 4a5.5 5.5 0 1 1-4.6 8.5L4 18.4V20h2.6v-1.8h1.8v-1.8h1.8l1.3-1.3A5.5 5.5 0 0 1 14.5 4zm1.8 3.2h.01',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.7 3.8-6 7.5-6s6.7 2.3 7.5 6',
  search: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5 20 20',
  close: 'M6 6l12 12M18 6 6 18',
  right: 'M5 12h14M13 6l6 6-6 6',
  left: 'M19 12H5M11 6l-6 6 6 6',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  cl: 'M15 6l-6 6 6 6',
  cr: 'M9 6l6 6-6 6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  bookmark: 'M6.5 4h11v16l-5.5-4-5.5 4z',
  marker: 'M14.5 4.5l5 5-8.5 8.5H6v-5zM4 20h16',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5',
  share: 'M12 15V4M7.5 8.5 12 4l4.5 4.5M5 12v8h14v-8',
  download: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14',
  copy: 'M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4',
  clock: 'M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM12 8v4.5l3 2',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  gear: 'M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM19 12l2-1.5-2-3.5-2.4.6a7 7 0 0 0-1.6-.9L14.5 4h-5L9 6.7a7 7 0 0 0-1.6.9L5 7 3 10.5 5 12l-2 1.5L5 17l2.4-.6c.5.4 1 .7 1.6.9l.5 2.7h5l.5-2.7c.6-.2 1.1-.5 1.6-.9L19 17l2-3.5z',
  logout: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
  upload: 'M12 16V4M7.5 8.5 12 4l4.5 4.5M5 20h14',
  sun: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  calendar: 'M4.5 6h15v14h-15zM4.5 10h15M8.5 3.5v4M15.5 3.5v4',
  menu: 'M4 7h16M4 12h16M4 17h10',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9h.01',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z',
  receipt: 'M6 3.5h12v17l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5zM9 8h6M9 12h6',
  quote: 'M5 17c0-4 1.5-7 5-9M14 17c0-4 1.5-7 5-9M5 17h4v-4H5zM14 17h4v-4h-4z',
  bars: 'M5 20V10M12 20V4M19 20v-7',
  shield: 'M12 3.5 19 6v6c0 4.5-3 7.5-7 8.5-4-1-7-4-7-8.5V6z',
  type: 'M5 6V4.5h14V6M12 4.5v15M9 19.5h6',
}

export default function Icon({ name, size = 20, stroke = 1.6, className, style }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <path d={P[name] || ''} />
    </svg>
  )
}
