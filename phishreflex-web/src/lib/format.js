const DAY = 86400000
const midnight = (value) => new Date(value).setHours(0, 0, 0, 0)

export const daysAgo = (value) => {
  if (!value) return ''
  const days = Math.round((midnight(Date.now()) - midnight(value)) / DAY)
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 28 ? `${days} days ago` : new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
export const longDate = (value) => new Date(value).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
export const shortDate = (value) => new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
export const percent = (part, whole) => (whole ? `${Math.round((100 * part) / whole)}%` : 'None yet')
export const signed = (points) => (points > 0 ? `+${points}` : `${points}`)
export const initials = (name = '') => name.split(/[\s.@-]+/).filter(Boolean).map((word) => word[0]).slice(0, 2).join('').toUpperCase()
export const messageOf = (error, fallback) => {
  const detail = error?.response?.data?.detail
  return error?.response?.status < 500 && typeof detail === 'string' ? detail : error?.response ? fallback : 'The server is not answering. Check that it is running, then try again.'
}
export const minutesText = (minutes) => (minutes === null ? 'None yet' : minutes < 60 ? `${Math.round(minutes)} min` : `${(minutes / 60).toFixed(1)} hours`)
