import { annotate, readMail, redFlags, withLinks } from '../lib/mail'
import { Face } from '../ui'

const Number = ({ children }) => <sup aria-hidden="true" className="ml-0.5 inline-grid size-[19px] place-items-center rounded-full bg-[#c23f4d] align-middle text-[11.5px] font-semibold leading-none text-white">{children}</sup>

export const Sender = ({ mail, flag, to }) => (
  <div className="flex items-center gap-3.5">
    <Face name={mail.name} />
    <div className="min-w-0"><p className="text-[17px] font-semibold leading-snug">{mail.name}</p><p className="break-words text-[15px] text-slate">{mail.address ? <span className={flag ? 'flag text-ink' : ''}>{mail.address}</span> : 'No address shown'}{flag && <Number>{flag}</Number>}{to && <span className="max-sm:hidden"> to {to}</span>}</p></div>
  </div>
)

/** The email as it arrived. `onLink` runs when a link is followed. */
export const PlainBody = ({ body, onLink, busy }) => (
  <div className="space-y-4 text-[17px] leading-relaxed">
    {body.split(/\n{2,}/).map((paragraph) => <p key={paragraph} className="break-words">{withLinks(paragraph).map((part, index) => part.link ? (onLink ? <button key={index} type="button" disabled={busy} title={part.text} onClick={onLink} className="break-all text-left text-azure-text underline underline-offset-4 hover:no-underline">{part.text}</button> : <span key={index} className="break-all text-azure-text underline underline-offset-4">{part.text}</span>) : <span key={index}>{part.text}</span>)}</p>)}
  </div>
)

/** An answered trap with every warning sign marked and explained. */
export function Inspector({ text, original, explanation, to }) {
  const mail = readMail(text)
  const { sender, flags, spans } = redFlags(mail, original)
  return (
    <div className="grid gap-x-9 gap-y-8 2xl:grid-cols-[1.15fr_1fr] xl:grid-cols-[1.05fr_1fr]">
      <div>
        <Sender mail={mail} flag={sender} to={to} />
        <div className="mt-6 space-y-4 text-[17px] leading-[1.75]">{annotate(mail.body, spans).map((parts, index) => <p key={index} className="break-words">{parts.map((part, at) => part.number ? <span key={at}><mark className="flag break-words text-ink">{part.text}</mark><Number>{part.number}</Number></span> : <span key={at}>{part.text}</span>)}</p>)}</div>
      </div>
      <div>
        <h3 className="text-[18px]">{flags.length ? `${flags.length} red ${flags.length === 1 ? 'flag' : 'flags'} in this email` : 'What gave it away'}</h3>
        <ol className="mt-3">{flags.map((flag) => <li key={flag.number} className="flex gap-3 border-b border-line py-3 last:border-0"><span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-[#c23f4d] text-[13px] font-semibold text-white">{flag.number}</span><span><span className="block text-[16px] font-semibold leading-snug">{flag.title}</span><span className="block text-[15px] leading-relaxed text-[#465062]">{flag.why}</span></span></li>)}</ol>
        {explanation && <p className="mt-4 rounded-md bg-amber-soft p-4 text-[15px] leading-relaxed text-[#5c3a00]">{explanation}</p>}
      </div>
    </div>
  )
}
