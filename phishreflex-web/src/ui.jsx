import { useEffect, useRef, useState } from 'react'
import { Close, Tick } from './icons'
import { initials } from './lib/format'
import { OUTCOME } from './lib/stats'

const BUTTON = {
  teal: 'bg-teal text-white hover:bg-teal-dark',
  sun: 'bg-sun text-ink hover:bg-sun-deep',
  line: 'border border-[#c4cad6] bg-white hover:border-teal',
  coral: 'bg-[#c23f4d] text-white hover:bg-[#a72c3a]'
}
const buttonClass = (tone, extra) => `press inline-flex min-h-11 items-center justify-center gap-2 rounded-[4px] px-5 text-[15px] font-semibold disabled:opacity-55 ${BUTTON[tone]} ${extra}`
export const Button = ({ tone = 'teal', className = '', ...rest }) => <button type="button" {...rest} className={buttonClass(tone, className)} />

/** Runs an action, then shows a drawn tick with the finished word for a moment. */
export function SaveButton({ action, children, busy, done, className = '', ...rest }) {
  const [phase, setPhase] = useState('idle')
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const run = async () => {
    setPhase('busy')
    const ok = await action()
    setPhase(ok ? 'done' : 'idle')
    if (ok) timer.current = setTimeout(() => setPhase('idle'), 2000)
  }
  return (
    <button type="button" {...rest} disabled={rest.disabled || phase === 'busy'} aria-live="polite" onClick={() => phase === 'idle' && run()} className={buttonClass('teal', `${phase === 'done' ? '!bg-reported' : ''} ${className}`)}>
      {phase === 'done' && <Tick drawn />}{phase === 'busy' ? busy : phase === 'done' ? done : children}
    </button>
  )
}

export const Field = ({ label, hint, as: Tag = 'input', children, ...rest }) => (
  <label className="block"><span className="mb-1.5 block text-[15px] font-semibold">{label}</span><Tag {...rest} className="field">{children}</Tag>{hint && <span className="mt-1.5 block text-[14px] leading-snug text-slate">{hint}</span>}</label>
)

const FACE = ['bg-[#d9e6f7] text-[#25539b]', 'bg-[#dcefe5] text-[#1f5a50]', 'bg-[#fbe3e5] text-[#a72c3a]', 'bg-[#fdeccd] text-[#7f4e00]', 'bg-[#e6e1f4] text-[#54458c]', 'bg-[#dfe4ec] text-[#3a4454]']
/** A round face with initials. The colour belongs to the name, so it never changes. */
export const Face = ({ name, size = 'size-11 text-[14px]' }) => {
  const tone = FACE[[...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % FACE.length]
  return <span aria-hidden="true" className={`grid ${size} shrink-0 place-items-center rounded-full font-semibold ${tone}`}>{initials(name)}</span>
}

export const Chip = ({ outcome }) => <span className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-[14px] font-medium ${OUTCOME[outcome].chip}`}>{OUTCOME[outcome].name}</span>

/** Reported, clicked and unanswered as parts of one bar, with the shares written beside it. */
export function SplitBar({ counts }) {
  const parts = [['reported', counts.reported], ['clicked', counts.clicked], ['no_answer', counts.quiet]].filter(([, value]) => value > 0)
  const text = counts.total ? parts.map(([key, value]) => `${value} ${key === 'no_answer' ? 'without an answer' : key}`).join(', ') : 'No phishing emails yet'
  return <span role="img" aria-label={text} title={text} className="flex h-3.5 w-full gap-[2px]">{counts.total ? parts.map(([key, value]) => <span key={key} className={`h-full rounded-[3px] ${OUTCOME[key].bar}`} style={{ width: `${(100 * value) / counts.total}%` }} />) : <span className="h-full w-full rounded-[3px] bg-field" />}</span>
}
export const SplitKey = ({ quiet = 'No answer' }) => (
  <p className="flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-[#3a4454]">{[['reported', 'Reported'], ['clicked', 'Clicked'], ['no_answer', quiet]].map(([key, name]) => <span key={key} className="flex items-center gap-2"><span aria-hidden="true" className={`size-3 rounded-[3px] ${OUTCOME[key].bar}`} />{name}</span>)}</p>
)

export function Drawer({ open, title, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => {
    if (open && !ref.current.open) ref.current.showModal()
    if (!open && ref.current.open) ref.current.close()
  }, [open])
  return (
    <dialog ref={ref} className="drawer" aria-label={title} onClose={onClose} onClick={(event) => event.target === ref.current && onClose()}>
      <div className="min-h-full p-7 sm:p-8">
        <div className="mb-6 flex items-start justify-between gap-4"><h2 className="text-[26px] leading-tight">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="press grid size-11 shrink-0 place-items-center rounded-full bg-field hover:bg-line"><Close /></button></div>
        {open && children}
      </div>
    </dialog>
  )
}

export const Problem = ({ children, retry }) => children ? <div role="alert" className="arrive flex flex-wrap items-center gap-4 rounded-md bg-coral-soft px-5 py-4 text-[15px] text-[#7d1f2b]"><span className="flex-1">{children}</span>{retry && <Button tone="line" onClick={retry}>Try again</Button>}</div> : null
export const Waiting = ({ label, className = 'h-64' }) => <div role="status" aria-label={label} className={`waiting rounded-md ${className}`} />
export const Card = ({ title, side, children, className = '' }) => <section aria-label={title} className={`rounded-md bg-white p-6 ${className}`}><div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2"><h2 className="text-[20px]">{title}</h2>{side}</div>{children}</section>
export const Figure = ({ value, label, note }) => <div><p className="text-[32px] font-semibold leading-none tracking-[-0.02em]">{value}</p><p className="mt-2 text-[15px]">{label}</p>{note && <p className="mt-0.5 text-[14px] text-slate">{note}</p>}</div>
