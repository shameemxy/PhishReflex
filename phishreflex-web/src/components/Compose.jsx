import { useMemo, useState } from 'react'
import { api } from '../api'
import { messageOf } from '../lib/format'
import { writeMail } from '../lib/mail'
import { Field, Problem, SaveButton } from '../ui'

const DRAFTS = [
  { title: 'Start with an empty email', subject: '', name: '', body: '' },
  { title: 'Expense form', subject: 'Expense form for last month', name: 'Finance Team', body: 'Hello,\n\nPlease hand in last month\'s expense form by Friday. The form is in the staff portal, under Money.\n\nFinance Team' },
  { title: 'Meeting moved', subject: 'Our meeting has moved', name: 'Meera Joshi', body: 'Hi,\n\nOur Thursday meeting is now at 3 pm in the large room. The agenda is in the shared drive.\n\nMeera' },
  { title: 'New printer', subject: 'New printer on the second floor', name: 'IT Support', body: 'Hello,\n\nThere is a new printer on the second floor. Your computer finds it by itself, so you do not need to install anything.\n\nIT Support' }
]

/** Write one real email. The server sends it as it is, or turns it into a different trap for each person. */
export default function Compose({ people, onSent }) {
  const [form, setForm] = useState({ subject: '', name: '', address: '', body: '', should_mutate: true })
  const [chosen, setChosen] = useState(() => new Set())
  const [error, setError] = useState('')
  const teams = useMemo(() => Object.entries(people.reduce((out, person) => { (out[person.department] ??= []).push(person); return out }, {})).sort(([a], [b]) => a.localeCompare(b)), [people])
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value })
  const home = people[0]?.username.split('@')[1]
  const start = (event) => { const { subject, name, body } = DRAFTS[event.target.value]; setForm({ ...form, subject, name, address: name && home ? `${name.toLowerCase().replace(/\s+/g, '.')}@${home}` : '', body }) }
  const flip = (names, on) => setChosen((old) => { const next = new Set(old); names.forEach((name) => (on ? next.add(name) : next.delete(name))); return next })

  const send = async () => {
    if (!chosen.size) { setError('Choose at least one person.'); return false }
    if (!form.subject.trim() || !form.body.trim()) { setError('Write a subject and a message.'); return false }
    setError('')
    try {
      await api.post('/send-email', { recipients: [...chosen], subject: form.subject.trim(), body: writeMail({ ...form, body: form.body.trim() }), should_mutate: form.should_mutate })
      setTimeout(() => onSent(form.should_mutate), 1100)
      return true
    } catch (failure) {
      setError(messageOf(failure, 'The campaign was not sent. Nobody received anything. Try again.'))
      return false
    }
  }

  return (
    <div className="space-y-6">
      <Field label="Start from" as="select" defaultValue="0" onChange={start}>{DRAFTS.map((draft, index) => <option key={draft.title} value={index}>{draft.title}</option>)}</Field>
      <fieldset>
        <legend className="mb-2 flex w-full items-baseline justify-between text-[15px] font-semibold">To<span className="font-normal text-slate">{chosen.size} of {people.length} chosen</span></legend>
        <div className="space-y-1 rounded-md border border-[#a9b2c0] p-2">
          {teams.map(([team, members]) => { const all = members.every(({ username }) => chosen.has(username)); return (
            <div key={team} className="flex flex-wrap items-center gap-x-1 gap-y-1 rounded px-1.5 py-1">
              <label className="flex min-h-10 w-full items-center gap-2.5 sm:w-32 text-[15px] font-semibold"><input type="checkbox" checked={all} onChange={() => flip(members.map(({ username }) => username), !all)} className="size-[18px] accent-teal" />{team}</label>
              {members.map(({ username, name }) => <label key={username} className={`press flex min-h-9 items-center rounded-full px-3 text-[14px] has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-azure ${chosen.has(username) ? 'bg-teal text-white' : 'bg-field hover:bg-line'}`}><input type="checkbox" className="sr-only" checked={chosen.has(username)} onChange={() => flip([username], !chosen.has(username))} />{name}</label>)}
            </div>
          ) })}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Sender name" value={form.name} onChange={set('name')} /><Field label="Sender address" type="email" value={form.address} onChange={set('address')} /></div>
      <Field label="Subject" maxLength={200} value={form.subject} onChange={set('subject')} />
      <Field label="Message" as="textarea" rows={6} maxLength={4600} value={form.body} onChange={set('body')} />
      <label className={`flex items-start gap-4 rounded-md p-5 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-azure ${form.should_mutate ? 'bg-[#fff6cf]' : 'bg-field'}`}>
        <span className="flex-1"><span className="block text-[17px] font-semibold">Turn it into a phishing test</span><span className="mt-0.5 block text-[15px] leading-relaxed text-[#465062]">{form.should_mutate ? 'Each person gets their own trap. The higher their score, the harder it is to spot.' : 'It goes out as ordinary mail, with no trap.'}</span></span>
        <input type="checkbox" role="switch" className="sr-only" checked={form.should_mutate} onChange={(event) => setForm({ ...form, should_mutate: event.target.checked })} />
        <span aria-hidden="true" className={`mt-1 flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors duration-200 ${form.should_mutate ? 'bg-teal' : 'bg-[#8b95a5]'}`}><span className={`size-5 rounded-full bg-white transition-transform duration-200 ${form.should_mutate ? 'translate-x-5' : ''}`} /></span>
      </label>
      <Problem>{error}</Problem>
      <SaveButton action={send} busy={form.should_mutate ? 'Writing a trap for each person' : 'Sending'} done="Sent" className="w-full">{form.should_mutate ? 'Send the test' : 'Send the email'}</SaveButton>
    </div>
  )
}
