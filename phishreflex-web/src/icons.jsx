/* eslint-disable react-refresh/only-export-components -- every export here is an icon component made by a helper */
// Icons drawn for this app on a 24 grid. `solid` ones match the filled icons in the side rail.
const line = (...paths) => function Icon({ size = 22, weight = 1.9, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {paths.map((d) => <path key={d} d={d} />)}
    </svg>
  )
}
const solid = (...paths) => function Icon({ size = 22, ...rest }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden="true" {...rest}>{paths.map((d) => <path key={d} d={d} />)}</svg>
}

export const Board = solid('M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z')
export const Inbox = solid('M3 13h5l1.5 2.5h5L16 13h5v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM11 3h2v5h3.5L12 12.5 7.5 8H11z')
export const Campaign = solid('M3 10a2 2 0 0 1 2-2h3l9-4.5v17L8 16H5a2 2 0 0 1-2-2zM19 9a3.5 3.5 0 0 1 0 6zM6 17h3.5l1 4H7.5z')
export const People = solid('M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 19c0-3.5 2.8-6 6.5-6s6.5 2.5 6.5 6v1h-13zM16 11a3 3 0 0 0 0-6c-.5 0-1 .1-1.4.3a5 5 0 0 1 0 5.4c.4.2.9.3 1.4.3zM17.3 20H21.5v-1.3c0-2.7-1.7-4.7-4.4-5.2A7.5 7.5 0 0 1 17.3 19z')
export const Trophy = solid('M7 3h10v2h4v2.5a4.5 4.5 0 0 1-4.6 4.5A5 5 0 0 1 13 14.9V18h3.5v2.5h-9V18H11v-3.1A5 5 0 0 1 7.6 12 4.5 4.5 0 0 1 3 7.5V5h4zM5 7v.5A2.5 2.5 0 0 0 7 9.9V7zM17 7v2.9a2.5 2.5 0 0 0 2-2.4V7z')
export const Book = line('M12 6.5C10 5 7 4.5 4 5v13.5c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5ZM12 6.5V20')
export const Exit = line('M14 5V4H5v16h9v-1M20 12h-9M17 8.5l3.5 3.5-3.5 3.5')
export const Search = line('M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM20 20l-4.8-4.8')
export const Bell = line('M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15ZM10 20.5h4')
export const Plus = line('M12 5v14M5 12h14')
export const Close = line('M6 6l12 12M18 6 6 18')
export const Back = line('M14.5 6 8.5 12l6 6')
export const Next = line('M9.5 6l6 6-6 6')
export const UpDown = line('M8 10l4-4 4 4M8 14l4 4 4-4')
export const Refresh = line('M19.5 12a7.5 7.5 0 1 1-2.3-5.4M19.5 4v4h-4')
export const Task = line('M7 5h10a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 17 20H7a1.5 1.5 0 0 1-1.5-1.5v-12A1.5 1.5 0 0 1 7 5ZM9.5 3.5h5v3h-5zM9 13l2.2 2.2L15 11')
export const Alert = line('M12 4 2.8 19.5h18.4ZM12 10v4.5M12 17v.1')
export const Shield = line('M12 3.5 4.5 6v6c0 4.5 3 7.5 7.5 8.8 4.5-1.3 7.5-4.3 7.5-8.8V6ZM8.8 12l2.2 2.2 4.2-4.4')
export const Report = line('M6 21V4M6 4.5h11.5L15 8.5l2.5 4H6')
export const Eye = line('M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6Z')
export const Clip = line('M19 11.5l-7.5 7.5a4.5 4.5 0 0 1-6.4-6.4l8-8a3 3 0 0 1 4.3 4.3l-8 8a1.5 1.5 0 0 1-2.2-2.2l7-7')
export const Star = solid('m12 2.8 2.8 5.9 6.4.8-4.7 4.5 1.2 6.4L12 17.3l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z')
export const Help = line('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.5 9.5a2.5 2.5 0 1 1 3.6 2.3c-.7.3-1.1.9-1.1 1.7M12 16.8v.1')
export const Panel = ({ size = 24, open = true }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3.5" fill="none" stroke="#2fbd8d" strokeWidth="2" />{open && <path d="M6.5 3H12v18H6.5A3.5 3.5 0 0 1 3 17.5v-11A3.5 3.5 0 0 1 6.5 3Z" fill="#2fbd8d" />}</svg>
)
export const Tick = ({ size = 18, drawn = false }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path className={drawn ? 'draw' : ''} d="M4.5 12.5l5 5L19.5 7" /></svg>
)
/** A fish hook with a spark: the PhishReflex mark. */
export const Hook = ({ size = 34 }) => (
  <svg width={size} height={size} viewBox="0 0 34 34" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 7.5V20a6.5 6.5 0 0 1-13 0v-3l4 3" /><circle cx="21" cy="5.5" r="2" /><path d="m27 21 1.5 2.8L31 25l-2.5 1.3L27 29l-1.5-2.7L23 25l2.5-1.2z" fill="currentColor" stroke="none" /></svg>
)
