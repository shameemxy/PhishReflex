// Every figure on the admin screens is counted from `results`: one row per email with its outcome.
export const OUTCOME = {
  reported: { name: 'Reported', bar: 'bg-reported', chip: 'bg-teal-soft text-teal-text' },
  clicked: { name: 'Clicked', bar: 'bg-clicked', chip: 'bg-coral-soft text-coral-text' },
  no_answer: { name: 'No answer', bar: 'bg-[#c1c8d4]', chip: 'bg-field text-[#465062]' },
  waiting: { name: 'Waiting', bar: 'bg-[#c1c8d4]', chip: 'bg-amber-soft text-amber-text' },
  false_alarm: { name: 'False alarm', bar: 'bg-amber', chip: 'bg-amber-soft text-amber-text' },
  safe: { name: 'Safe mail', bar: 'bg-[#c1c8d4]', chip: 'bg-azure-soft text-azure-text' }
}
const TRAP = ['reported', 'clicked', 'no_answer', 'waiting']

export const count = (results) => {
  const traps = results.filter(({ outcome }) => TRAP.includes(outcome))
  const of = (outcome) => traps.filter((result) => result.outcome === outcome).length
  return { total: traps.length, reported: of('reported'), clicked: of('clicked'), quiet: of('no_answer') + of('waiting'), waiting: of('waiting') }
}

export const median = (values) => {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

/** Join results to their campaign and person, limited to one department when one is chosen. */
export function join(data, department = '') {
  const people = Object.fromEntries(data.people.map((person) => [person.username, person]))
  const campaigns = Object.fromEntries(data.campaigns.map((campaign) => [campaign.id, campaign]))
  return data.results
    .filter(({ username }) => people[username] && (!department || people[username].department === department))
    .map((result) => ({ ...result, person: people[result.username], sent: campaigns[result.campaign] }))
}
export const departmentsOf = (data) => [...new Set(data.people.map(({ department }) => department))].sort()
export const minutesToReport = (results) => median(results.filter(({ outcome, answered_at: at }) => outcome === 'reported' && at).map((result) => (new Date(result.answered_at) - new Date(result.sent.sent_at)) / 60000))
