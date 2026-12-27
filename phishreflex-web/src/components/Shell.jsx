import { useEffect, useRef, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Bell, Board, Campaign, Help, Hook, Inbox, Panel, People, Plus, Search, Trophy, UpDown } from '../icons'
import { Drawer, Face } from '../ui'
import { useSession } from '../session'

const NAV = {
  admin: [['/admin/dashboard', 'Overview', Board], ['/admin/campaigns', 'Campaigns', Campaign], ['/admin/people', 'People', People]],
  employee: [['/inbox', 'Inbox', Inbox], ['/score', 'My score', Trophy]]
}
const CHECKS = [
  ['Read the whole address', 'The name can say anything. The part after the @ is what counts.'],
  ['Read the link before you click', 'Hold the pointer over it, or press and hold on a phone, to see where it goes.'],
  ['Notice when you are being rushed', 'Two hours, today only, final notice. Real work can wait for a quick check.'],
  ['Never type a password or code from an email', 'Open the site yourself instead. Nobody at work needs your code.'],
  ['Ask the person another way', 'Call, or walk over. If the email says not to, that is your answer.']
]

export const Guide = ({ open, onClose }) => (
  <Drawer open={open} title="Five checks before you click" onClose={onClose}>
    <ol className="space-y-6">{CHECKS.map(([title, text], index) => <li key={title} className="flex gap-4"><span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-sun font-semibold">{index + 1}</span><span><span className="block text-[17px] font-semibold leading-snug">{title}</span><span className="mt-1 block text-[16px] leading-relaxed text-[#465062]">{text}</span></span></li>)}</ol>
    <p className="mt-8 rounded-md bg-teal-soft p-5 text-[16px] leading-relaxed text-teal-text">Not sure? Report it. A false alarm costs five points, a click costs ten.</p>
  </Drawer>
)

function Account() {
  const { user, signOut } = useSession()
  const ref = useRef(null)
  useEffect(() => {
    const close = (event) => { if (ref.current?.open && (event.key === 'Escape' || (event.type === 'click' && !ref.current.contains(event.target)))) ref.current.open = false }
    document.addEventListener('click', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', close) }
  }, [])
  const name = user.name ?? user.username
  return (
    <details ref={ref} className="relative">
      <summary className="press relative rounded-full"><Face name={name} /><span className="sr-only">Account, {name}</span></summary>
      <div className="arrive absolute right-0 z-30 mt-2 w-72 rounded-lg border border-line bg-white p-4 shadow-[0_16px_44px_rgb(37_44_54/0.2)]">
        <p className="text-[17px] font-semibold">{name}</p>
        {!user.guest && <p className="truncate text-[14px] text-slate">{user.username}</p>}
        <button type="button" onClick={signOut} className="press mt-3 min-h-11 w-full rounded-[4px] border border-[#c4cad6] text-[15px] font-semibold hover:border-teal">{user.guest ? 'Leave practice' : 'Sign out'}</button>
      </div>
    </details>
  )
}

/**
 * The frame around every signed-in screen: dark side rail, top bar, tabs, and an optional tool strip on the right.
 * `place` is the block beside the logo, `find` the search box, `panel` the list toggle.
 */
export default function Shell({ title, tabs, place, find, panel, onAdd, bell, tools, notice, children }) {
  const { user } = useSession()
  const [guide, setGuide] = useState(false)
  const links = NAV[user.role]
  return (
    <div className="h-dvh md:p-6 lg:p-7">
      <div className="mx-auto flex h-full max-w-[1560px] overflow-hidden bg-white md:rounded-frame">
        <nav aria-label="Main" className="on-dark hidden w-[72px] shrink-0 flex-col items-center bg-rail py-5 text-sun md:flex">
          <Hook />
          <ul className="mt-7 space-y-2.5">
            {links.map(([to, name, Icon]) => <li key={to}><NavLink to={to} aria-label={name} className={({ isActive }) => `press group relative grid h-11 w-12 place-items-center rounded-md ${isActive ? 'bg-sun text-rail' : 'text-rail-icon hover:text-white'}`}><Icon /><span aria-hidden="true" className="pointer-events-none absolute left-[58px] z-30 whitespace-nowrap rounded-[4px] bg-rail px-3 py-1.5 text-[14px] text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">{name}</span></NavLink></li>)}
          </ul>
          <span aria-hidden="true" className="my-5 h-px w-10 bg-rail-line" />
          <button type="button" onClick={() => setGuide(true)} aria-label="Five checks before you click" className="press group relative mt-auto grid size-12 place-items-center rounded-md text-white hover:text-sun"><Help size={24} /><span aria-hidden="true" className="pointer-events-none absolute left-[58px] z-30 whitespace-nowrap rounded-[4px] bg-rail px-3 py-1.5 text-[14px] text-white opacity-0 transition-opacity group-hover:opacity-100">Five checks</span></button>
        </nav>

        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="sr-only">{title}</h1>
          <header className="flex h-[68px] shrink-0 items-stretch border-b border-line">
            {panel && <button type="button" onClick={panel.toggle} aria-pressed={panel.open} aria-label="Show the list" className="press hidden w-[68px] shrink-0 place-items-center border-r border-line lg:grid"><Panel open={panel.open} /></button>}
            <div className="flex min-w-0 items-center border-line px-4 max-md:flex-1 md:w-[250px] md:border-r md:px-5">
              <span className="mr-3 grid size-10 shrink-0 place-items-center rounded-lg bg-rail text-sun md:hidden"><Hook size={26} /></span>
              {place}
            </div>
            {find ? (
              <form role="search" onSubmit={(event) => { event.preventDefault(); find.onSubmit?.() }} className="hidden min-w-0 flex-1 items-center gap-3 px-5 md:flex"><Search size={21} /><input type="search" value={find.value} onChange={(event) => find.onChange(event.target.value)} aria-label={find.label} placeholder={find.label} className="h-11 w-full min-w-0 max-w-md bg-transparent text-[16px] outline-none placeholder:text-slate" /></form>
            ) : <span className="hidden flex-1 md:block" />}
            <div className="flex items-center gap-2.5 pr-4 md:pr-6">
              {onAdd && <button type="button" onClick={onAdd} aria-label="New campaign" title="New campaign" className="press grid size-11 place-items-center rounded-full bg-sun hover:bg-sun-deep"><Plus /></button>}
              {bell && <NavLink to={bell.to} aria-label={bell.label} title={bell.label} className="press relative grid size-11 place-items-center rounded-full bg-field hover:bg-line max-sm:hidden"><Bell size={21} />{bell.count > 0 && <span className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full bg-[#c23f4d] text-[12px] font-semibold text-white">{bell.count}</span>}</NavLink>}
              <Account />
            </div>
          </header>
          {notice}
          <nav aria-label="Sections" className="flex h-14 shrink-0 items-stretch gap-3 overflow-x-auto border-b border-line px-3 md:px-4">
            {tabs.map((tab) => <NavLink key={tab.name} to={tab.to} end aria-current={tab.active ? 'page' : undefined} className={`press relative flex items-center whitespace-nowrap px-3 text-[14.5px] font-semibold uppercase tracking-[0.01em] ${tab.active ? 'text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-sun' : 'text-slate hover:text-ink'}`}>{tab.name}</NavLink>)}
          </nav>
          <div className="flex min-h-0 flex-1 max-md:pb-[68px]">
            <main className="min-w-0 flex-1 overflow-hidden bg-pane">{children}</main>
            {tools && <aside aria-label="Filter the inbox" className="hidden w-[92px] shrink-0 flex-col items-center border-l border-line bg-white pt-5 lg:flex">{tools}</aside>}
          </div>
        </div>
      </div>

      <nav aria-label="Main, phone" className="on-dark fixed inset-x-0 bottom-0 z-20 flex h-[68px] bg-rail px-2 md:hidden">
        {links.map(([to, name, Icon]) => <NavLink key={to} to={to} className={({ isActive }) => `press m-1.5 flex flex-1 flex-col items-center justify-center gap-0.5 rounded-md text-[13px] font-medium ${isActive ? 'bg-sun text-rail' : 'text-[#c3c9d4]'}`}><Icon size={21} />{name}</NavLink>)}
        <button type="button" onClick={() => setGuide(true)} className="press m-1.5 flex flex-1 flex-col items-center justify-center gap-0.5 rounded-md text-[13px] font-medium text-[#c3c9d4]"><Help size={21} />Checks</button>
      </nav>
      <Guide open={guide} onClose={() => setGuide(false)} />
    </div>
  )
}

export const Place = ({ label, name, children }) => (
  <div className="min-w-0 flex-1">
    <p className="text-[13px] leading-tight text-slate">{label}</p>
    {children ?? <p className="truncate text-[17px] font-medium leading-snug">{name}</p>}
  </div>
)
export const PlaceSelect = ({ label, value, onChange, options }) => (
  <label className="relative block min-w-0 flex-1">
    <span className="block text-[13px] leading-tight text-slate">{label}</span>
    <select value={value} onChange={(event) => onChange(event.target.value)} className="w-full appearance-none truncate bg-transparent pr-8 text-[17px] font-medium leading-snug outline-offset-4">{options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select>
    <UpDown size={20} className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 text-slate" />
  </label>
)
