// Emails are stored as plain text. A first line such as "From: Name <a@b.example>" is the sender.
const FROM = /^From:\s*(.+?)\s*<([^<>\s]+)>\s*\n+/i
const LINK = /https?:\/\/[^\s)]+[^\s).,;:!?]/gi

export function readMail(text = '') {
  const match = text.match(FROM)
  return { name: match?.[1] ?? 'Company mail', address: match?.[2] ?? '', body: (match ? text.slice(match[0].length) : text).trim() }
}
export const writeMail = ({ name, address, body }) => (name && address ? `From: ${name} <${address}>\n\n${body}` : body)

/** Split a line of text into plain parts and links. */
export function withLinks(text) {
  const parts = []
  let last = 0
  for (const match of text.matchAll(LINK)) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index) })
    parts.push({ text: match[0], link: true })
    last = match.index + match[0].length
  }
  if (last < text.length) parts.push({ text: text.slice(last) })
  return parts
}
export const hasLink = (text) => text.search(LINK) !== -1

const domain = (value) => value.replace(/^https?:\/\//i, '').replace(/^.*@/, '').split(/[/:?#]/)[0].toLowerCase()

// What to look for in the changed text, most telling first. Each reason is said once.
const SIGNS = [
  ['Asks for a secret', 'Nobody at work needs your password or sign-in code. Do not type it here.', /\b((your|the|work|email|current) )*(password|(\d-digit )?sign-in code|account number|pin code)\b/gi],
  ['Asks for money or a card', 'An unexpected payment is a common goal. Check it with the person first.', /\b(release fee|redelivery fee|customs payment|pay by card|with your card|gift cards?|approve the attached invoice|bank details)\b/gi],
  ['Rushes you', 'A short deadline is there to stop you from checking.', /\b(urgent|final notice|(with)?in (the next )?\d+ (minutes|hours?)|within 24 hours|before \d+ ?[ap]m today|the review is today|expires in \d+ hours)\b/gi],
  ['Threatens you', 'A threat makes people act before they think.', /\b(will be (withheld|deactivated|deleted|locked out|suspended)|you will be locked out|goes back to the sender)\b/gi],
  ['Stops you from checking', 'If you are told not to ask anybody, ask somebody.', /\b(please do not call|keep this between us|cannot talk|do not tell anyone)\b/gi],
  ['Does not know your name', 'A real colleague would use your name.', /\b(dear (user|customer|employee))\b/gi]
]

/**
 * Mark the warning signs in a trap that has already been answered.
 * Returns { sender, spans, flags }: spans are positions in the body, flags explain each number.
 */
export function redFlags(mail, original) {
  const flags = []
  const spans = []
  const safe = readMail(original)
  const add = (title, why) => flags.push({ number: flags.length + 1, title, why }) && flags.length
  let sender = null
  const home = domain(safe.address)
  if (mail.address && mail.address.toLowerCase() !== safe.address.toLowerCase()) {
    sender = add('Wrong address', home ? `It comes from ${domain(mail.address)}. Your company uses ${home}.` : `Check who owns ${domain(mail.address)}.`)
  }
  const free = (start, end) => spans.every((span) => end <= span.start || start >= span.end)
  for (const match of mail.body.matchAll(LINK)) {
    if (safe.body.includes(match[0])) continue
    const number = add('Link to an outside page', `It opens ${domain(match[0])}${home ? `, not ${home}` : ''}. Read the address before you click.`)
    spans.push({ start: match.index, end: match.index + match[0].length, number })
  }
  for (const [title, why, pattern] of SIGNS) {
    let number = null
    for (const match of mail.body.matchAll(pattern)) {
      const end = match.index + match[0].length
      if (safe.body.toLowerCase().includes(match[0].toLowerCase()) || !free(match.index, end)) continue
      number ??= add(title, why)
      spans.push({ start: match.index, end, number })
    }
  }
  return { sender, flags, spans: spans.sort((a, b) => a.start - b.start) }
}

/** Cut the body at every span, keeping paragraphs: [[{ text, number?, link? }]] */
export function annotate(body, spans) {
  const paragraphs = []
  let offset = 0
  for (const paragraph of body.split(/\n{2,}/)) {
    const start = body.indexOf(paragraph, offset)
    offset = start + paragraph.length
    const parts = []
    let at = start
    for (const span of spans.filter((item) => item.start >= start && item.end <= offset)) {
      if (span.start > at) parts.push({ text: body.slice(at, span.start) })
      parts.push({ text: body.slice(span.start, span.end), number: span.number })
      at = span.end
    }
    if (at < offset) parts.push({ text: body.slice(at, offset) })
    paragraphs.push(parts)
  }
  return paragraphs
}
