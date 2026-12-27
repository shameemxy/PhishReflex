import { useEffect, useMemo, useState } from 'react'
import { Outlet, useLocation, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import Compose from '../components/Compose'
import { Inspector, PlainBody, Sender } from '../components/MailText'
import Scorecard from '../components/Scorecard'
import Shell, { PlaceSelect } from '../components/Shell'
import { Back, Next, Star } from '../icons'
import { daysAgo, longDate, minutesText, percent, shortDate } from '../lib/format'
import { useLoad } from '../lib/hooks'
import { readMail } from '../lib/mail'
import { OUTCOME, count, departmentsOf, join, minutesToReport } from '../lib/stats'
import { useSession } from '../session'
import { Button, Card, Chip, Drawer, Face, Figure, Problem, SplitBar, SplitKey, Waiting } from '../ui'

/** Loads every figure once and shares it with the three admin screens. */
export function AdminLayout() {
  const { setUser } = useSession()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [department, setDepartment] = useState('')
  const [query, setQuery] = useState('')
  const [writing, setWriting] = useState(false)
  const [list, setList] = useState(true)
  const { data, error, reload } = useLoad(() => api.get('/analytics/overview'), [])
  const { data: me } = useLoad(async () => { const { data: account } = await api.get('/me'); return api.get(`/scorecard/${account.username}`) }, [])
  useEffect(() => { if (me) setUser((old) => ({ ...old, name: me.name })) }, [me, setUser])

  const page = pathname.split('/')[2]
  const everyday = params.get('kind') === 'everyday'
  const title = { dashboard: 'Security posture', campaigns: everyday ? 'Everyday mail' : 'Phishing tests', people: 'Leaderboard' }[page]
  const tabs = page === 'campaigns'
    ? [{ to: '/admin/campaigns', name: 'Phishing tests', active: !everyday }, { to: '/admin/campaigns?kind=everyday', name: 'Everyday mail', active: everyday }]
    : [{ to: pathname, name: title, active: true }]
  const active = data?.campaigns.filter((campaign) => campaign.active).length ?? 0
  const sent = async (trap) => { await reload(); setWriting(false); navigate(trap ? '/admin/campaigns' : '/admin/campaigns?kind=everyday') }

  return (
    <Shell
      title={title}
      tabs={tabs}
      place={<PlaceSelect label="Department" value={department} onChange={setDepartment} options={[['', 'Everyone'], ...(data ? departmentsOf(data) : []).map((name) => [name, name])]} />}
      find={{ label: 'Find a person', value: query, onChange: setQuery, onSubmit: () => navigate('/admin/people') }}
      panel={page === 'dashboard' ? null : { open: list, toggle: () => setList(!list) }}
      onAdd={data ? () => setWriting(true) : null}
      bell={{ to: '/admin/campaigns', count: active, label: `${active} active ${active === 1 ? 'campaign' : 'campaigns'}` }}
    >
      {error && <div className="p-6"><Problem retry={reload}>{error}</Problem></div>}
      {!data && !error && <div className="grid h-full content-start gap-5 p-6 lg:grid-cols-2"><Waiting label="Loading figures" className="h-32 lg:col-span-2" /><Waiting label="Loading campaigns" className="h-80" /><Waiting label="Loading departments" className="h-80" /></div>}
      {data && <Outlet context={{ data, department, query, setQuery, list, params, setParams }} />}
      <Drawer open={writing} title="New campaign" onClose={() => setWriting(false)}>{data && <Compose people={data.people} onSent={sent} />}</Drawer>
    </Shell>
  )
}

/** Share of people who reported, clicked or stayed quiet, one column per campaign in date order. */
function CampaignColumns({ campaigns, results }) {
  return (
    <ol className="grid grid-flow-col gap-3 [grid-auto-columns:1fr]">
      {campaigns.map((campaign) => {
        const counts = count(results.filter((result) => result.campaign === campaign.id))
        const parts = [['no_answer', counts.quiet], ['clicked', counts.clicked], ['reported', counts.reported]].filter(([, value]) => value)
        return (
          <li key={campaign.id} className="group relative flex flex-col items-center">
            <p className="mb-1.5 text-[17px] font-semibold tabular-nums">{percent(counts.reported, counts.total)}</p>
            <div role="img" tabIndex={0} aria-label={`${campaign.subject}: ${counts.reported} reported, ${counts.clicked} clicked, ${counts.quiet} without an answer`} className="flex h-44 w-12 flex-col gap-[2px]">{parts.map(([key, value]) => <span key={key} className={`w-full rounded-[4px] ${OUTCOME[key].bar}`} style={{ height: `${(100 * value) / counts.total}%` }} />)}</div>
            <p className="mt-2.5 text-center text-[14px] leading-snug">{campaign.subject}</p><p className="text-[13px] text-slate">{shortDate(campaign.sent_at)}{campaign.active && ', active'}</p>
            <p aria-hidden="true" className="pointer-events-none absolute top-16 z-10 w-max rounded-[4px] bg-rail px-3 py-2 text-[14px] leading-relaxed text-white opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">{counts.reported} reported<br />{counts.clicked} clicked<br />{counts.quiet} {campaign.active ? 'waiting' : 'no answer'}</p>
          </li>
        )
      })}
    </ol>
  )
}

export function DashboardPage() {
  const { data, department } = useOutletContext()
  const navigate = useNavigate()
  const results = useMemo(() => join(data, department), [data, department])
  const all = count(results)
  const tests = data.campaigns.filter(({ is_trap: trap }) => trap).reverse().slice(-6)
  const of = (campaign) => count(results.filter((result) => result.campaign === campaign.id))
  const first = tests[0] && of(tests[0])
  const finished = [...tests].reverse().find((campaign) => !campaign.active)
  const latest = finished && of(finished)
  const teams = departmentsOf(data).map((name) => ({ name, ...count(join(data, name)) })).filter(({ total }) => total).sort((a, b) => b.clicked / b.total - a.clicked / a.total)
  const risky = data.people.filter((person) => !department || person.department === department).map((person) => ({ ...person, ...count(results.filter(({ username }) => username === person.username)) })).filter(({ clicked }) => clicked).sort((a, b) => b.clicked - a.clicked || a.score - b.score).slice(0, 5)

  if (!all.total) return <div className="p-7"><p className="rounded-md bg-white p-10 text-center text-[17px]">{department ? `Nobody in ${department} has had a phishing test yet.` : 'No phishing tests yet. Press the yellow button to send the first one.'}</p></div>
  return (
    <div className="thin-scroll h-full overflow-y-auto p-4 md:p-6">
      <div className="mx-auto max-w-[1360px] space-y-5">
        <section aria-label="Key figures" className="grid grid-cols-2 gap-x-6 gap-y-6 rounded-md bg-white p-6 md:grid-cols-3 xl:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div className="col-span-full xl:col-span-1"><p className="text-[23px] font-semibold leading-snug tracking-[-0.012em]">{latest && first && tests.length > 1 ? `${percent(latest.reported, latest.total)} reported the last finished test. In the first one it was ${percent(first.reported, first.total)}.` : `${percent(all.reported, all.total)} of phishing tests were reported.`}</p></div>
          <Figure value={percent(all.reported, all.total)} label="Reported, all tests" note={`${all.reported} of ${all.total} emails`} />
          <Figure value={percent(all.clicked, all.total)} label="Clicked, all tests" note={`${all.clicked} of ${all.total} emails`} />
          <Figure value={minutesText(minutesToReport(results))} label="Usual time to report" note={all.waiting ? `${all.waiting} still to answer` : 'Everybody has answered'} />
        </section>
        <div className="grid gap-5 xl:grid-cols-[1.1fr_1fr]">
          <Card title="Who reported each test" side={<SplitKey />}><CampaignColumns campaigns={tests} results={results} /></Card>
          <Card title="Which teams click most">
            <ul className="space-y-[15px]">{teams.map((team) => <li key={team.name} className={department && department !== team.name ? 'opacity-45' : ''}><p className="mb-1.5 flex justify-between gap-4 text-[16px]"><span className="font-medium">{team.name}</span><span><span className="font-semibold">{percent(team.clicked, team.total)}</span> <span className="text-slate">clicked</span></span></p><SplitBar counts={team} /></li>)}</ul>
          </Card>
        </div>
        <div className="grid gap-5 xl:grid-cols-[1.1fr_1fr]">
          <Card title="People who could use a hand" side={<Button tone="line" onClick={() => navigate('/admin/people')}>See everybody</Button>}>
            {risky.length === 0 ? <p className="text-[16px] text-[#465062]">Nobody has clicked. Good work.</p> : <ul>{risky.map((person) => <li key={person.username}><button type="button" onClick={() => navigate(`/admin/people?who=${encodeURIComponent(person.username)}`)} className="flex w-full items-center gap-4 border-b border-line py-3 text-left hover:bg-[#fafafd]"><Face name={person.name} /><span className="min-w-0 flex-1"><span className="block text-[17px] font-medium leading-tight">{person.name}</span><span className="text-[14px] text-slate">{person.title}, {person.department}</span></span><span className="text-[15px]">{person.clicked} {person.clicked === 1 ? 'click' : 'clicks'} in {person.total} tests</span><Next size={18} className="text-slate" /></button></li>)}</ul>}
          </Card>
          <Card title="Latest campaigns" side={<Button tone="line" onClick={() => navigate('/admin/campaigns')}>All campaigns</Button>}>
            <ul>{[...tests].reverse().slice(0, 3).map((campaign) => { const counts = of(campaign); return <li key={campaign.id}><button type="button" onClick={() => navigate(`/admin/campaigns?id=${campaign.id}`)} className="block w-full border-b border-line py-3.5 text-left hover:bg-[#fafafd]"><span className="mb-2 flex items-baseline justify-between gap-4"><span className="truncate text-[17px] font-medium">{campaign.subject}</span><span className="shrink-0 text-[14px] text-slate">{campaign.active ? `${counts.waiting} waiting` : daysAgo(campaign.sent_at)}</span></span><SplitBar counts={counts} /></button></li> })}</ul>
          </Card>
        </div>
      </div>
    </div>
  )
}

export function CampaignsPage() {
  const { data, department, list, params, setParams } = useOutletContext()
  const everyday = params.get('kind') === 'everyday'
  const campaigns = data.campaigns.filter((campaign) => campaign.is_trap !== everyday)
  const results = useMemo(() => join(data, department), [data, department])
  const asked = campaigns.find(({ id }) => String(id) === params.get('id'))
  const chosen = asked ?? campaigns[0]
  const choose = (id) => setParams((old) => { const next = new URLSearchParams(old); if (id) next.set('id', id); else next.delete('id'); return next })
  if (!chosen) return <div className="p-7"><p className="rounded-md bg-white p-10 text-center text-[17px]">Nothing has been sent yet. Press the yellow button to write the first one.</p></div>
  return (
    <div className="flex h-full">
      <section aria-label="Campaigns" className={`thin-scroll h-full w-full shrink-0 overflow-y-auto border-r border-line bg-white lg:w-[340px] ${asked ? 'max-lg:hidden' : ''} ${list ? '' : 'lg:hidden'}`}>
        <ul>{campaigns.map((campaign) => {
          const counts = count(results.filter((result) => result.campaign === campaign.id))
          return (
            <li key={campaign.id}><button type="button" onClick={() => choose(campaign.id)} aria-current={chosen.id === campaign.id ? 'true' : undefined} className={`block w-full border-b border-line px-5 py-5 text-left transition-colors ${chosen.id === campaign.id ? 'bg-pane lg:shadow-[inset_4px_0_0_#ffd73a]' : 'hover:bg-[#fafafd]'}`}>
              <span className="flex items-baseline justify-between gap-3"><span className="text-[17px] font-medium leading-snug">{campaign.subject}</span><span className="shrink-0 text-[13px] text-slate">{daysAgo(campaign.sent_at)}</span></span>
              {everyday ? <span className="mt-1 block text-[14px] text-slate">No trap in this one</span> : <><span className="mb-2.5 mt-1 flex items-center justify-between text-[14px] text-[#465062]"><span>{counts.reported} reported, {counts.clicked} clicked</span>{campaign.active && <span className="rounded-full bg-sun px-2.5 py-0.5 text-[13px] font-semibold text-ink">Active</span>}</span><SplitBar counts={counts} /></>}
            </button></li>
          )
        })}</ul>
      </section>
      <div className={`thin-scroll min-w-0 flex-1 overflow-y-auto ${asked ? '' : 'max-lg:hidden'}`}><CampaignDetail key={chosen.id} campaign={chosen} results={results.filter((result) => result.campaign === chosen.id)} onBack={() => choose(null)} /></div>
    </div>
  )
}

const ORDER = ['clicked', 'waiting', 'no_answer', 'false_alarm', 'reported', 'safe']
function CampaignDetail({ campaign, results, onBack }) {
  const [version, setVersion] = useState(0)
  const counts = count(results)
  const teams = [...new Set(results.map(({ person }) => person.department))].sort().map((name) => ({ name, ...count(results.filter(({ person }) => person.department === name)) }))
  const people = [...results].sort((a, b) => ORDER.indexOf(a.outcome) - ORDER.indexOf(b.outcome) || a.person.name.localeCompare(b.person.name))
  const real = version === campaign.versions.length
  const safe = readMail(campaign.original_body)
  const tab = (active) => `press min-h-10 rounded-full px-4 text-[15px] font-medium ${active ? 'bg-rail text-white' : 'bg-field hover:bg-line'}`
  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-5 p-4 md:p-6">
      <button type="button" onClick={onBack} className="press flex self-start min-h-11 items-center gap-1.5 text-[16px] font-medium lg:hidden"><Back />Campaigns</button>
      <section aria-label="Result" className="rounded-md bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-[27px] leading-tight">{campaign.subject}</h2><p className="mt-1 text-[15px] text-slate">Sent {longDate(campaign.sent_at)} to {results.length} {results.length === 1 ? 'person' : 'people'}</p></div>{campaign.is_trap && <span className={`rounded-full px-3.5 py-1.5 text-[15px] font-semibold ${campaign.active ? 'bg-sun' : 'bg-field'}`}>{campaign.active ? `Active, ${counts.waiting} waiting` : 'Finished'}</span>}</div>
        {campaign.is_trap && <div className="mt-6 grid grid-cols-2 gap-6 lg:grid-cols-4"><Figure value={percent(counts.reported, counts.total)} label="Reported" /><Figure value={percent(counts.clicked, counts.total)} label="Clicked" /><Figure value={counts.quiet} label={campaign.active ? 'Still waiting' : 'No answer'} /><Figure value={minutesText(minutesToReport(results))} label="Usual time to report" /></div>}
      </section>
      <div className={`grid gap-5 ${campaign.is_trap ? 'xl:grid-cols-2' : ''}`}>
        {campaign.is_trap && <Card title="By department"><ul className="space-y-4">{teams.map((team) => <li key={team.name}><p className="mb-1.5 flex justify-between text-[16px]"><span className="font-medium">{team.name}</span><span className="text-slate">{team.reported} of {team.total} reported</span></p><SplitBar counts={team} /></li>)}</ul><div className="mt-5"><SplitKey quiet={campaign.active ? 'Waiting' : 'No answer'} /></div></Card>}
        <Card title="Who did what"><ul className="thin-scroll max-h-[300px] overflow-y-auto pr-2" tabIndex={0} aria-label="People and their answers">{people.map(({ person, outcome, answered_at: at }) => <li key={person.username} className="flex items-center gap-3.5 border-b border-line py-2.5 last:border-0"><Face name={person.name} size="size-10 text-[13px]" /><span className="min-w-0 flex-1"><span className="block text-[16px] font-medium leading-tight">{person.name}</span><span className="text-[14px] text-slate">{at ? `${person.department}, after ${minutesText((new Date(at) - new Date(campaign.sent_at)) / 60000)}` : person.department}</span></span><Chip outcome={outcome} /></li>)}</ul></Card>
      </div>
      <section aria-label="The email" className="rounded-md bg-white p-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5"><h2 className="text-[20px]">The email</h2>{campaign.is_trap && <div role="group" aria-label="Version" className="flex flex-wrap gap-2">{campaign.versions.map((item, index) => <button key={index} type="button" aria-pressed={version === index} onClick={() => setVersion(index)} className={tab(version === index)}>{campaign.versions.length === 1 ? 'Trap' : `Trap ${index + 1}`}</button>)}<button type="button" aria-pressed={real} onClick={() => setVersion(campaign.versions.length)} className={tab(real)}>Real email</button></div>}</div>
        {campaign.is_trap && !real ? <Inspector key={version} text={campaign.versions[version].body} original={campaign.original_body} explanation={campaign.versions[version].explanation} /> : <><Sender mail={safe} /><div className="mt-6 max-w-[68ch]"><PlainBody body={safe.body} /></div></>}
      </section>
    </div>
  )
}

export function PeoplePage() {
  const { data, department, query, setQuery, list, params, setParams } = useOutletContext()
  const people = data.people.filter((person) => (!department || person.department === department) && `${person.name} ${person.department} ${person.username}`.toLowerCase().includes(query.trim().toLowerCase()))
  const asked = data.people.find(({ username }) => username === params.get('who'))
  const chosen = asked ?? people[0]
  const place = (person) => 1 + data.people.filter(({ score }) => score > person.score).length
  return (
    <div className="flex h-full">
      <section aria-label="Leaderboard" className={`thin-scroll h-full w-full shrink-0 overflow-y-auto border-r border-line bg-white lg:w-[380px] ${asked ? 'max-lg:hidden' : ''} ${list ? '' : 'lg:hidden'}`}>
        <div className="border-b border-line p-3.5 md:hidden"><input type="search" aria-label="Find a person" placeholder="Find a person" value={query} onChange={(event) => setQuery(event.target.value)} className="h-11 w-full rounded-md bg-field px-4 text-[16px] outline-none placeholder:text-slate" /></div>
        <ol>{people.map((person) => (
          <li key={person.username}><button type="button" onClick={() => setParams({ who: person.username })} aria-current={chosen?.username === person.username ? 'true' : undefined} className={`flex w-full items-center gap-3.5 border-b border-line px-4 py-3.5 text-left transition-colors ${chosen?.username === person.username ? 'bg-pane lg:shadow-[inset_4px_0_0_#ffd73a]' : 'hover:bg-[#fafafd]'}`}>
            <span className="w-6 text-center text-[16px] font-semibold tabular-nums text-slate"><span className="sr-only">Place </span>{place(person)}</span><Face name={person.name} />
            <span className="min-w-0 flex-1"><span className="block truncate text-[17px] font-medium leading-tight">{person.name}</span><span className="text-[14px] text-slate">{person.department}{person.streak > 1 && `, ${person.streak} in a row`}</span></span>
            <span className="flex items-center gap-1.5 text-[17px] font-semibold tabular-nums"><Star size={16} className={person.score > 0 ? 'text-sun-deep' : 'text-[#aab3c2]'} />{person.score}</span>
          </button></li>
        ))}{people.length === 0 && <li className="p-8 text-center text-[16px] text-[#465062]">Nobody matches.</li>}</ol>
      </section>
      <div className={`thin-scroll min-w-0 flex-1 overflow-y-auto p-4 md:p-6 ${asked ? '' : 'max-lg:hidden'}`}>
        <button type="button" onClick={() => setParams({})} className="press mb-2 flex min-h-11 items-center gap-1.5 text-[16px] font-medium lg:hidden"><Back />Everybody</button>
        {chosen && <PersonCard key={chosen.username} username={chosen.username} />}
      </div>
    </div>
  )
}

function PersonCard({ username }) {
  const { data, error, reload } = useLoad(() => api.get(`/scorecard/${encodeURIComponent(username)}`), [username])
  if (error) return <Problem retry={reload}>{error}</Problem>
  if (!data) return <div className="space-y-5"><Waiting label="Loading the scorecard" className="h-52" /><Waiting label="Loading answers" className="h-72" /></div>
  return <div className="mx-auto max-w-[1080px]"><Scorecard card={data} /></div>
}
