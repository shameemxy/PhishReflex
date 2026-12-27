import { useEffect, useMemo, useState } from 'react'
import { Outlet, useLocation, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'
import { api, saveSession } from '../api'
import { Inspector, PlainBody, Sender } from '../components/MailText'
import Scene from '../components/Scene'
import Scorecard from '../components/Scorecard'
import Shell, { Place } from '../components/Shell'
import { Alert, Back, Clip, Refresh, Report, Search, Shield, Star, Task, Tick } from '../icons'
import { daysAgo, longDate, messageOf, signed } from '../lib/format'
import { useLoad } from '../lib/hooks'
import { hasLink, readMail } from '../lib/mail'
import { useSession } from '../session'
import { Button, Face, Problem, Waiting } from '../ui'

const FILTERS = [['open', 'Open', Task, 'bg-azure'], ['reported', 'Caught', Shield, 'bg-[#5f9148]'], ['clicked', 'Missed', Alert, 'bg-[#c97a10]']]

/** Loads the inbox and the score once, for both employee screens. */
export function EmployeeLayout() {
  const { user, setUser } = useSession()
  const { pathname } = useLocation()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [list, setList] = useState(true)
  const { data, error, reload, setData } = useLoad(async () => {
    const [emails, card] = await Promise.all([api.get(`/emails/${user.username}`), api.get(`/scorecard/${user.username}`)])
    return { data: { emails: emails.data, card: card.data } }
  }, [user.username])
  const card = data?.card
  useEffect(() => { if (card) setUser((old) => ({ ...old, name: card.name, guest: card.name === 'Guest' })) }, [card, setUser])

  // How each answered email went: the history has the outcome, matched by subject.
  const mails = useMemo(() => (data?.emails ?? []).map((email) => {
    const answer = email.is_resolved ? [...card.history].reverse().find(({ subject }) => subject === email.subject) : null
    return { ...email, mail: readMail(email.mutated_body), state: answer?.outcome ?? 'open', points: answer?.points ?? 0 }
  }), [data, card])
  const filter = params.get('show') ?? ''
  const count = (state) => mails.filter((item) => item.state === state).length
  const show = (state) => { navigate(filter === state ? '/inbox' : `/inbox?show=${state}`) }
  const restart = async () => { const { data: session } = await api.post('/demo/session'); saveSession(session); setUser({ username: session.username, role: session.role, guest: true, name: 'Guest' }); navigate('/inbox') }
  const inbox = pathname === '/inbox'

  return (
    <Shell
      title={inbox ? 'Inbox' : 'My score'}
      tabs={[{ to: '/inbox', name: 'Inbox', active: inbox }, { to: '/score', name: 'My score', active: !inbox }]}
      place={<Place label={user.guest ? 'Practice inbox' : 'Your team'} name={user.guest ? 'Guest' : card?.department ?? 'Loading'} />}
      find={inbox ? { label: 'Search your mail', value: query, onChange: setQuery } : null}
      panel={inbox ? { open: list, toggle: () => setList(!list) } : null}
      bell={{ to: '/inbox?show=open', count: count('open'), label: `${count('open')} open emails` }}
      notice={user.guest && <div className="flex flex-wrap items-center gap-x-5 gap-y-1 bg-[#fff6cf] px-5 py-2 text-[15px]"><p className="flex-1 basis-60"><span className="font-semibold">This is practice.</span> Five sample emails, some of them traps. Nothing is saved.</p><button type="button" onClick={restart} className="press min-h-9 font-semibold underline underline-offset-4">Start again</button></div>}
      tools={inbox && (
        <>
          {FILTERS.map(([state, name, Icon, tone]) => <button key={state} type="button" aria-pressed={filter === state} onClick={() => show(state)} className={`press flex w-full flex-col items-center gap-1.5 border-b border-line py-4 text-[14px] font-medium ${filter === state ? 'bg-pane' : 'hover:bg-pane'}`}><span className={`grid size-10 place-items-center rounded-full text-white ${tone}`}><Icon size={21} /></span>{name}<span className="-mt-1 text-[15px] font-semibold">{count(state)}</span></button>)}
        </>
      )}
    >
      {error && <div className="p-6"><Problem retry={reload}>{error}</Problem></div>}
      {!data && !error && <div className="grid h-full gap-6 p-6 lg:grid-cols-[340px_1fr]"><Waiting label="Loading your inbox" className="h-full" /><Waiting label="Loading the message" className="h-full max-lg:hidden" /></div>}
      {data && <Outlet context={{ mails, card, query, setQuery, list, filter, show, reload, setData, params, setParams }} />}
    </Shell>
  )
}

const seenKey = (username) => `phishreflex.opened.${username}`
const readSeen = (username) => { try { return JSON.parse(sessionStorage.getItem(seenKey(username))) ?? [] } catch { return [] } }

export function InboxPage() {
  const { mails, query, setQuery, list, filter, reload, setData, params, setParams } = useOutletContext()
  const { user } = useSession()
  const [seen, setSeen] = useState(() => readSeen(user.username))
  const [spinning, setSpinning] = useState(false)
  const chosen = mails.find(({ id }) => String(id) === params.get('mail'))
  const shown = mails.filter((item) => (!filter || item.state === filter) && `${item.subject} ${item.mail.name}`.toLowerCase().includes(query.trim().toLowerCase()))
  const open = (id) => {
    setParams((old) => { const next = new URLSearchParams(old); if (id) next.set('mail', id); else next.delete('mail'); return next })
    if (id && !seen.includes(id)) { const next = [...seen, id]; setSeen(next); sessionStorage.setItem(seenKey(user.username), JSON.stringify(next)) }
  }
  const refresh = async () => { setSpinning(true); await reload(); setSpinning(false) }

  return (
    <div className="flex h-full">
      <section aria-label="Messages" className={`h-full w-full shrink-0 flex-col border-r border-line bg-white lg:w-[340px] ${chosen ? 'max-lg:hidden' : ''} ${list ? 'flex' : 'flex lg:hidden'}`}>
        <div className="flex gap-2.5 border-b border-line p-3.5">
          <label className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-md bg-field px-3.5"><Search size={20} /><input type="search" aria-label="Search messages" placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} className="w-full min-w-0 bg-transparent text-[16px] outline-none placeholder:text-slate" /></label>
          <button type="button" onClick={refresh} aria-label="Check for new mail" title="Check for new mail" className="press grid size-11 shrink-0 place-items-center rounded-md border border-line hover:border-teal"><Refresh size={20} className={`transition-transform duration-500 ${spinning ? 'rotate-180' : ''}`} /></button>
        </div>
        <div role="group" aria-label="Filter" className="flex gap-2 border-b border-line px-3.5 py-2.5 lg:hidden">{FILTERS.map(([state, name]) => <button key={state} type="button" aria-pressed={filter === state} onClick={() => setParams(filter === state ? {} : { show: state })} className={`press min-h-10 rounded-full px-4 text-[15px] font-medium ${filter === state ? 'bg-rail text-white' : 'bg-field'}`}>{name} {mails.filter((item) => item.state === state).length}</button>)}</div>
        <ul className="thin-scroll min-h-0 flex-1 overflow-y-auto">
          {shown.map((item) => {
            const fresh = item.state === 'open' && !seen.includes(item.id)
            return (
              <li key={item.id}>
                <button type="button" onClick={() => open(item.id)} aria-current={chosen?.id === item.id ? 'true' : undefined} className={`flex w-full items-start gap-3.5 border-b border-line px-4 py-[18px] text-left transition-colors ${chosen?.id === item.id ? 'bg-pane shadow-[inset_4px_0_0_#ffd73a]' : 'hover:bg-[#fafafd]'}`}>
                  <span className="flex w-11 shrink-0 flex-col items-center"><Face name={item.mail.name} />{item.points !== 0 && <span className="-mt-2 flex items-center gap-1 whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[13px] font-semibold shadow-[0_1px_5px_rgb(37_44_54/0.18)]"><Star size={12} className={item.points > 0 ? 'text-sun-deep' : 'text-[#aab3c2]'} />{signed(item.points)}</span>}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3"><span className={`truncate text-[17px] leading-tight ${fresh ? 'font-semibold' : ''}`}>{item.mail.name}</span><span className="shrink-0 text-[13px] text-slate">{daysAgo(item.created_at)}</span></span>
                    <span className="mt-1 flex items-center gap-2"><span className="min-w-0 flex-1"><span className={`block truncate text-[15px] leading-snug ${fresh ? 'text-ink' : 'text-[#465062]'}`}>{item.subject}</span><span className="block truncate text-[14px] leading-snug text-slate">{item.mail.body.replace(/\s+/g, ' ')}</span></span>{fresh && <span className="size-2.5 shrink-0 rounded-full bg-coral"><span className="sr-only">Not opened</span></span>}</span>
                  </span>
                </button>
              </li>
            )
          })}
          {shown.length === 0 && <li className="p-8 text-center text-[16px] text-[#465062]">{filter || query ? 'Nothing matches.' : 'Your inbox is empty.'}</li>}
        </ul>
      </section>
      <div className={`thin-scroll min-w-0 flex-1 overflow-y-auto ${chosen ? '' : 'max-lg:hidden'}`}>
        {chosen ? <Message key={chosen.id} item={chosen} onBack={() => open(null)} setData={setData} /> : (
          <div className="flex min-h-full flex-col items-center justify-center p-8 text-center"><Scene /><h2 className="mt-7 max-w-[20rem] text-[21px] leading-snug">Choose a message to read. Some of them are traps.</h2>{shown.length > 0 && <Button className="mt-5" onClick={() => open(shown[0].id)}>Open the first one</Button>}</div>
        )}
      </div>
    </div>
  )
}

function Message({ item, onBack, setData }) {
  const { user } = useSession()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [fresh, setFresh] = useState(false)
  const [compare, setCompare] = useState(false)
  const trap = item.is_resolved && item.original_body !== item.mutated_body

  // The server decides whether the email was a trap and what the answer is worth.
  const answer = async (action) => {
    setBusy(action)
    setError('')
    setNotice('')
    try {
      const { data: result } = await api.post('/update-score', { email_id: item.id, action })
      if (result.points === 0) { setNotice('That was fine. This email is safe, so nothing changed.'); return }
      const { data: card } = await api.get(`/scorecard/${user.username}`)
      setFresh(true)
      setData((old) => ({ card, emails: old.emails.map((email) => (email.id === result.email.id ? result.email : email)) }))
    } catch (failure) {
      setError(failure.response?.status === 409 ? 'You have already answered this email.' : messageOf(failure, 'Your answer was not saved. Try again.'))
    } finally {
      setBusy('')
    }
  }
  const attached = /attach/i.test(item.mail.body)
  const result = !item.is_resolved ? null : trap ? (item.state === 'reported' ? { tone: 'bg-teal-soft text-teal-text', title: 'You caught it', text: 'This was a phishing test, and you reported it.' } : { tone: 'bg-coral-soft text-[#8a2431]', title: 'This one was a trap', text: 'In real life, that click could have given somebody your account. Here is what to look for.' }) : { tone: 'bg-amber-soft text-[#6b4200]', title: 'False alarm', text: 'This was ordinary mail. Better one report too many than one too few.' }

  return (
    <article className="mx-auto max-w-[1080px] p-4 md:p-7">
      <button type="button" onClick={onBack} className="press mb-3 flex min-h-11 items-center gap-1.5 text-[16px] font-medium lg:hidden"><Back />Inbox</button>
      {result && (
        <div role="status" className={`mb-5 flex items-center gap-4 rounded-md p-5 ${result.tone} ${fresh ? 'arrive' : ''}`}>
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white">{item.points > 0 ? <Tick size={24} drawn={fresh} /> : <Alert size={24} />}</span>
          <div className="flex-1"><p className="text-[20px] font-semibold leading-tight">{result.title}</p><p className="mt-0.5 text-[16px] leading-snug">{result.text}</p></div>
          <p className="text-[24px] font-semibold tabular-nums">{signed(item.points)}<span className="sr-only"> points</span></p>
        </div>
      )}
      <div className="rounded-md bg-white p-5 md:p-8">
        <header className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
          <div className="min-w-0"><h2 className="text-[27px] leading-tight">{item.subject}</h2>{item.created_at && <p className="mt-1.5 text-[15px] text-slate">{longDate(item.created_at)}</p>}</div>
          {!item.is_resolved && <Button disabled={Boolean(busy)} onClick={() => answer('report')}><Report size={19} />{busy === 'report' ? 'Reporting' : 'Report as phishing'}</Button>}
          {trap && <Button tone="line" aria-pressed={compare} onClick={() => setCompare(!compare)}>{compare ? 'Show the red flags' : 'Show the real email'}</Button>}
        </header>
        <Problem>{error}</Problem>
        {trap && !compare ? <Inspector text={item.mutated_body} original={item.original_body} explanation={item.trap_explanation} to={user.guest ? '' : user.username} /> : (
          <div className={compare ? 'arrive' : ''}>
            {(() => { const mail = compare ? readMail(item.original_body) : item.mail; return <><Sender mail={mail} to={user.guest ? '' : user.username} /><div className="mt-6 max-w-[68ch]"><PlainBody body={mail.body} busy={Boolean(busy)} onLink={item.is_resolved ? undefined : () => answer('click')} /></div></> })()}
            {!item.is_resolved && !hasLink(item.mail.body) && <Button tone="line" className="mt-7" disabled={Boolean(busy)} onClick={() => answer('click')}>{attached && <Clip size={19} />}{busy === 'click' ? 'Opening' : attached ? 'Open the attachment' : 'Reply'}</Button>}
            {notice && <p role="status" className="arrive mt-6 flex items-center gap-3 rounded-md bg-azure-soft px-4 py-3 text-[16px] text-azure-text"><Tick drawn />{notice}</p>}
          </div>
        )}
      </div>
    </article>
  )
}

export function ScorePage() {
  const { card } = useOutletContext()
  return <div className="thin-scroll h-full overflow-y-auto p-4 md:p-7"><div className="mx-auto max-w-[1180px]"><Scorecard card={card} own /></div></div>
}
