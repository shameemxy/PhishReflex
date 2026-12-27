import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, clearSession, saveSession } from '../api'
import Scene from '../components/Scene'
import { Eye, Hook } from '../icons'
import { messageOf } from '../lib/format'
import { Button, Problem } from '../ui'

/** Employees sign in at "/", admins at "/admin". Anybody can start a practice inbox without an account. */
export default function Login({ admin = false, onLogin }) {
  const [form, setForm] = useState({ username: '', password: '' })
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const enter = async (kind, request) => {
    setBusy(kind)
    setError('')
    try {
      const { data } = await request()
      if (kind === 'account' && (data.role === 'admin') !== admin) {
        clearSession()
        setError(admin ? 'This page is for admins. Employees sign in on the main page.' : 'Admins sign in on the admin page.')
        return
      }
      saveSession(data)
      onLogin({ username: data.username, role: data.role })
      navigate(data.role === 'admin' ? '/admin/dashboard' : '/inbox')
    } catch (failure) {
      setError(failure.response?.status === 401 ? 'That email and password do not match.' : messageOf(failure, 'Sign-in is not working right now. Try again in a minute.'))
    } finally {
      setBusy('')
    }
  }
  const submit = (event) => { event.preventDefault(); enter('account', () => api.post('/login', { ...form, username: form.username.trim() })) }

  return (
    <main className="min-h-dvh md:p-7">
      <div className="mx-auto flex min-h-dvh max-w-[1240px] overflow-hidden bg-white md:min-h-[calc(100dvh-56px)] md:rounded-frame">
        <div className="hidden w-[72px] shrink-0 justify-center bg-rail pt-5 text-sun md:flex"><Hook /></div>
        <div className="flex flex-1 flex-col justify-center px-6 py-10 sm:px-12 lg:max-w-[520px]">
          <span className="mb-7 grid size-14 place-items-center rounded-xl bg-rail text-sun md:hidden"><Hook /></span>
          <h1 className="text-[38px] leading-[1.08] sm:text-[44px]">{admin ? 'PhishReflex admin' : 'Spot the hook before you click'}</h1>
          <p className="mt-4 text-[18px] leading-relaxed text-[#465062]">{admin ? 'Send phishing tests and see which teams need help.' : 'Practise on realistic emails, see every red flag, and build a habit of checking.'}</p>
          <form onSubmit={submit} className="mt-8 space-y-4">
            <Problem>{error}</Problem>
            <label className="block"><span className="mb-1.5 block text-[15px] font-semibold">Work email</span><input required type="text" autoComplete="username" autoCapitalize="none" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} className="field" /></label>
            <div><label htmlFor="password" className="mb-1.5 block text-[15px] font-semibold">Password</label><div className="relative"><input id="password" required type={visible ? 'text' : 'password'} autoComplete="current-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className="field pr-14" /><button type="button" onClick={() => setVisible(!visible)} aria-pressed={visible} aria-label="Show password" className="press absolute inset-y-0 right-0 grid w-12 place-items-center text-slate hover:text-ink"><Eye /></button></div></div>
            <Button type="submit" disabled={Boolean(busy)} className="w-full">{busy === 'account' ? 'Signing in' : 'Sign in'}</Button>
          </form>
          {!admin && <div className="mt-6 rounded-md bg-[#fff6cf] p-5"><p className="text-[17px] font-semibold">No account? Try it now</p><p className="mt-1 text-[15px] leading-relaxed text-[#465062]">Five sample emails. Nothing is saved and no sign-up is needed.</p><Button tone="sun" className="mt-4" disabled={Boolean(busy)} onClick={() => enter('guest', () => api.post('/demo/session'))}>{busy === 'guest' ? 'Opening the inbox' : 'Try the live demo'}</Button></div>}
          <p className="mt-6 text-[15px]"><Link to={admin ? '/' : '/admin'} className="inline-flex min-h-8 items-center font-medium text-teal-text underline underline-offset-4">{admin ? 'Employee sign-in' : 'Admin sign-in'}</Link></p>
        </div>
        <div className="hidden flex-1 items-center justify-center bg-pane p-10 lg:flex"><Scene className="w-full max-w-[560px]" /></div>
      </div>
    </main>
  )
}
