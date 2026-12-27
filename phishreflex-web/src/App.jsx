import { useEffect, useMemo, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { clearSession, loadSession } from './api'
import { AdminLayout, CampaignsPage, DashboardPage, PeoplePage } from './pages/Admin'
import { EmployeeLayout, InboxPage, ScorePage } from './pages/Employee'
import Login from './pages/Login'
import { Session } from './session'
import { Problem } from './ui'

export default function App() {
  const [user, setUser] = useState(() => { const saved = loadSession(); return saved ? { username: saved.username, role: saved.role } : null })
  const [expired, setExpired] = useState(false)

  // Fired by the API client when the server rejects the token.
  useEffect(() => {
    const onExpired = () => { setUser(null); setExpired(true) }
    window.addEventListener('auth:logout', onExpired)
    return () => window.removeEventListener('auth:logout', onExpired)
  }, [])
  const session = useMemo(() => ({ user, setUser, signOut: () => { clearSession(); setUser(null) } }), [user])
  const enter = (person) => { setExpired(false); setUser(person) }

  return (
    <Session.Provider value={session}>
      {expired && !user && <div className="fixed inset-x-4 top-4 z-40 mx-auto max-w-lg"><Problem>Your session has ended. Sign in again to go on.</Problem></div>}
      <Routes>
        {!user && <><Route path="/" element={<Login onLogin={enter} />} /><Route path="/admin" element={<Login key="admin" admin onLogin={enter} />} /><Route path="/admin/*" element={<Navigate to="/admin" replace />} /><Route path="*" element={<Navigate to="/" replace />} /></>}
        {user?.role === 'admin' && (
          <Route element={<AdminLayout />}>
            <Route path="/admin/dashboard" element={<DashboardPage />} />
            <Route path="/admin/campaigns" element={<CampaignsPage />} />
            <Route path="/admin/people" element={<PeoplePage />} />
          </Route>
        )}
        {user && user.role !== 'admin' && (
          <Route element={<EmployeeLayout key={user.username} />}>
            <Route path="/inbox" element={<InboxPage />} />
            <Route path="/score" element={<ScorePage />} />
          </Route>
        )}
        {/* Outside the layouts, so nobody waits for data before being sent to their own screen. */}
        {user && <Route path="*" element={<Navigate to={user.role === 'admin' ? '/admin/dashboard' : '/inbox'} replace />} />}
      </Routes>
    </Session.Provider>
  )
}
