import { useState } from 'react'
import { Star } from '../icons'
import { longDate, shortDate, signed } from '../lib/format'
import { Chip, Face, Figure } from '../ui'

/** Score after every answer. Hover, or focus and use the arrow keys, to read one. */
function ScoreLine({ history }) {
  const [at, setAt] = useState(null)
  const points = [{ score: 0, subject: 'Start' }, ...history]
  const values = points.map(({ score }) => score)
  const low = Math.min(0, ...values)
  const high = Math.max(20, ...values)
  const last = points.length - 1
  const x = (index) => (last ? (index / last) * 100 : 0)
  const y = (value) => 100 - ((value - low) / (high - low)) * 100
  const line = points.map(({ score }, index) => `${index ? 'L' : 'M'}${x(index)} ${y(score)}`).join('')
  const shown = at === null ? null : points[at]
  const move = (event) => { const box = event.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(last, Math.round(((event.clientX - box.left) / box.width) * last)))) }
  const keys = (event) => { const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]; if (step) { event.preventDefault(); setAt((value) => Math.max(0, Math.min(last, (value ?? last) + step))) } }
  return (
    <div className="grid grid-cols-[34px_1fr] pt-10">
      <div aria-hidden="true" className="relative h-36 text-right text-[13px] text-slate">{[...new Set([high, 0, low])].map((value) => <span key={value} className="absolute right-2.5 -translate-y-1/2" style={{ top: `${y(value)}%` }}>{value}</span>)}</div>
      <div role="img" tabIndex={0} aria-label={`Score from 0 to ${values[last]} after ${last} answers${shown && at ? `. ${shown.subject}: ${shown.score}` : ''}`} className="relative mr-3 h-36" onMouseMove={move} onMouseLeave={() => setAt(null)} onFocus={() => setAt(last)} onBlur={() => setAt(null)} onKeyDown={keys}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          {[...new Set([high, low, 0])].map((value) => <path key={value} d={`M0 ${y(value)}H100`} stroke={value === 0 ? '#aab3c2' : '#e8eaf0'} vectorEffect="non-scaling-stroke" />)}
          <path d={line} fill="none" stroke="#00704f" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {points.map((point, index) => index > 0 && <span key={index} aria-hidden="true" className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white ${at === index ? 'size-4' : 'size-3'} ${point.points < 0 ? 'bg-clicked' : 'bg-reported'}`} style={{ left: `${x(index)}%`, top: `${y(point.score)}%` }} />)}
        {shown && at > 0 && <span aria-hidden="true" className="pointer-events-none absolute z-10 w-max max-w-[230px] -translate-x-1/2 -translate-y-full rounded-[4px] bg-rail px-3 py-2 text-[14px] leading-snug text-white" style={{ left: `clamp(80px, ${x(at)}%, calc(100% - 80px))`, top: `calc(${y(shown.score)}% - 14px)` }}>{shown.subject}<span className="block text-[13px] text-[#c3c9d4]">{signed(shown.points)}, score {shown.score}</span></span>}
      </div>
    </div>
  )
}

/** One person's record: used for the employee's own page and in the admin's list of people. */
export default function Scorecard({ card, own = false }) {
  const first = card.name.split(' ')[0]
  return (
    <div className="space-y-5">
      <section aria-label="Record" className="rounded-md bg-white p-6 md:p-7">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
          <Face name={card.name} size="size-16 text-[20px]" />
          <div className="min-w-0 flex-1"><h2 className="text-[26px] leading-tight">{card.name}</h2><p className="text-[16px] text-slate">{[card.title, card.department !== 'Other' && card.department].filter(Boolean).join(', ') || 'Practice inbox'}</p></div>
          <p className="flex items-center gap-2 text-[34px] font-semibold leading-none"><Star size={28} className="text-sun-deep" />{card.score}<span className="sr-only"> points</span></p>
        </div>
        <div className="mt-7 grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4">
          <Figure value={card.streak} label="Caught in a row" note={card.streak ? '' : 'starts with the next report'} />
          <Figure value={card.reported} label="Phishing reported" />
          <Figure value={card.clicked} label="Phishing clicked" />
          {card.rank ? <Figure value={`${card.rank} of ${card.people}`} label="Place in the company" /> : <Figure value={card.false_alarms} label="False alarms" />}
        </div>
      </section>
      {card.history.length === 0
        ? <p className="rounded-md bg-white p-8 text-center text-[17px] text-[#465062]">{own ? 'Nothing here yet. Report an email in your inbox and it shows up.' : `${first} has not answered an email yet.`}</p>
        : (
          <div className="grid gap-5 2xl:grid-cols-2">
            <section aria-label="Score over time" className="rounded-md bg-white p-6"><h3 className="text-[20px]">Score after each answer</h3><ScoreLine history={card.history} /><p className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-[14px]"><span className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full bg-reported" />Points won</span>{card.history.some(({ points }) => points < 0) && <span className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full bg-clicked" />Points lost</span>}</p></section>
            <section aria-label="Answers" className="rounded-md bg-white p-6"><h3 className="mb-1 text-[20px]">Answers</h3><ul>{[...card.history].reverse().map((item, index) => <li key={index} className="flex items-center gap-4 border-b border-line py-3 last:border-0"><span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-medium">{item.subject}</span><span className="text-[14px] text-slate" title={longDate(item.at)}>{shortDate(item.at)}</span></span><Chip outcome={item.outcome} /><span className="w-9 text-right text-[16px] font-semibold tabular-nums">{signed(item.points)}</span></li>)}</ul></section>
          </div>
        )}
    </div>
  )
}
