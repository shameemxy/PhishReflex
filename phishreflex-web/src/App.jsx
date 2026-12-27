import { useState, useEffect, Fragment, useMemo } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useNavigate, Navigate, useLocation } from 'react-router-dom';
import { api, loadSession, saveSession, clearSession } from './api';
import { AlertTriangle, Mail, Send, ShieldAlert, ShieldCheck, RefreshCw, Eye, EyeOff, Users, LogOut, Activity, BarChart3, ChevronRight, Lock } from 'lucide-react';
import { Toaster, toast } from 'react-hot-toast';
import { Dialog, Transition, Switch } from '@headlessui/react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

// --- SHARED LOGIN COMPONENT ---
function AuthGate({ isAdminRoute, onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post('/login', { username: email, password });
      const { role, username } = res.data;

      if (isAdminRoute && role !== 'admin') {
        toast.error("Unauthorized. Admin credentials required.");
        setLoading(false);
        return;
      }
      
      if (!isAdminRoute && role === 'admin') {
        toast.error("Admins must login via /admin portal.");
        setLoading(false);
        return;
      }

      saveSession(res.data);
      onLogin({ username, role });
      
      toast.success("Authentication successful.");
      navigate(role === 'admin' ? '/admin/dashboard' : '/inbox');
    } catch (err) {
      toast.error(err.response?.status === 401 ? "Invalid credentials." : "Server unavailable. Try again.");
    }
    setLoading(false);
  };

  const handleDemo = async () => {
    setLoading(true);
    try {
      const res = await api.post('/demo/session');
      saveSession(res.data);
      onLogin({ username: res.data.username, role: res.data.role });
      toast.success("Demo started. Spot the phishing emails.");
      navigate('/inbox');
    } catch {
      toast.error("Server unavailable. Try again.");
      setLoading(false);
    }
  };

  return (
    <div className="flex h-[80vh] items-center justify-center">
      <div className={`bg-slate-900/60 backdrop-blur-xl p-10 rounded-2xl border ${isAdminRoute ? 'border-rose-500/30 shadow-rose-900/20' : 'border-blue-500/30 shadow-blue-900/20'} shadow-2xl w-full max-w-md animate-glow-edge`}>
        <div className="text-center mb-8">
          {isAdminRoute ? <Lock className="mx-auto text-rose-500 mb-4" size={48} /> : <ShieldAlert className="mx-auto text-blue-500 mb-4" size={48} />}
          <h1 className="text-4xl font-editorial italic text-slate-100 mb-2">PhishReflex</h1>
          <p className="text-slate-400">{isAdminRoute ? 'Global Command Center' : 'Employee Security Portal'}</p>
        </div>
        <form onSubmit={handleLogin} className="flex flex-col gap-4">
          <input 
            type="text" placeholder={isAdminRoute ? "Admin Username" : "Employee Email (e.g. shameem@pace.edu)"} required
            className="w-full bg-slate-950/50 border border-white/10 p-4 rounded-xl text-slate-200 outline-none transition-all focus:border-white/30"
            value={email} onChange={e => setEmail(e.target.value)}
          />
          
          <div className="relative w-full">
            <input 
              type={showPassword ? "text" : "password"} 
              placeholder="Password" required
              className="w-full bg-slate-950/50 border border-white/10 p-4 rounded-xl text-slate-200 outline-none transition-all focus:border-white/30 pr-12"
              value={password} onChange={e => setPassword(e.target.value)}
            />
            <button 
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-4 top-1/2 transform -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors focus:outline-none"
            >
              {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>

          <button type="submit" disabled={loading} className={`w-full text-white font-semibold py-4 rounded-xl transition-all shadow-lg mt-2 ${isAdminRoute ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-900/50' : 'bg-blue-600 hover:bg-blue-500 shadow-blue-900/50'}`}>
            {loading ? 'Authenticating...' : 'Establish Secure Connection'}
          </button>
          {!isAdminRoute && (
            <button type="button" onClick={handleDemo} disabled={loading} className="w-full text-blue-300 font-semibold py-4 rounded-xl transition-all border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20">
              Try Live Demo
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

// --- ADMIN COMMAND CENTER (WITH GRAPH ANALYTICS) ---
function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('deployment'); 
  const [formData, setFormData] = useState({ recipients: '', subject: '', body: '', should_mutate: true });
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [userHistory, setUserHistory] = useState([]);

  const fetchUsers = async () => {
    const res = await api.get('/analytics/users');
    setUsers(res.data);
  };

  useEffect(() => { if (activeTab === 'analytics') fetchUsers(); }, [activeTab]);

  const handleSendEmail = async (e) => {
    e.preventDefault();
    try {
      const recipientList = formData.recipients.split(',').map(email => email.trim());
      await api.post('/send-email', { ...formData, recipients: recipientList });
      toast.success("Simulation deployed globally.");
      setFormData({ recipients: '', subject: '', body: '', should_mutate: true });
    } catch (err) {
      const detail = err.response?.data?.detail;
      toast.error(typeof detail === 'string' ? detail : "Deployment failed.");
    }
  };

  const fetchUserHistory = async (username) => {
    const res = await api.get(`/analytics/users/${username}/history`);
    
    let currentScore = 0;
    const graphData = res.data.map((log, index) => {
      currentScore += log.points_change;
      return { name: `Action ${index + 1}`, score: currentScore, action: log.action };
    });
    
    setUserHistory(graphData);
    setSelectedUser(username);
  };

  return (
    <div className="mt-8">
      <div className="flex gap-4 mb-8 bg-slate-900/40 p-2 rounded-2xl w-max border border-white/5">
        <button onClick={() => setActiveTab('deployment')} className={`px-6 py-3 rounded-xl font-semibold flex items-center gap-2 transition-all ${activeTab === 'deployment' ? 'bg-slate-800 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}><Send size={18}/> Deployment Engine</button>
        <button onClick={() => setActiveTab('analytics')} className={`px-6 py-3 rounded-xl font-semibold flex items-center gap-2 transition-all ${activeTab === 'analytics' ? 'bg-slate-800 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}><BarChart3 size={18}/> Telemetry & Analytics</button>
      </div>

      {activeTab === 'deployment' && (
        <div className={`max-w-3xl backdrop-blur-xl p-10 rounded-3xl border transition-colors duration-500 shadow-2xl ${formData.should_mutate ? 'bg-rose-950/20 border-rose-500/30 animate-glow-red' : 'bg-slate-900/50 border-blue-500/30 animate-glow-blue'}`}>
          <h2 className={`text-4xl mb-8 flex items-center gap-3 font-editorial transition-colors ${formData.should_mutate ? 'text-rose-400' : 'text-slate-100'}`}>
            Campaign Deployment
          </h2>
          <form onSubmit={handleSendEmail} className="flex flex-col gap-6">
            <input type="text" placeholder="Recipients (comma separated)" required className="w-full bg-slate-950/60 border border-white/5 p-4 rounded-xl text-slate-200 outline-none" value={formData.recipients} onChange={e => setFormData({...formData, recipients: e.target.value})} />
            <input type="text" placeholder="Subject" required className="w-full bg-slate-950/60 border border-white/5 p-4 rounded-xl text-slate-200 outline-none" value={formData.subject} onChange={e => setFormData({...formData, subject: e.target.value})} />
            <textarea placeholder="Email Body" required rows="5" className="w-full bg-slate-950/60 border border-white/5 p-4 rounded-xl text-slate-200 outline-none resize-none" value={formData.body} onChange={e => setFormData({...formData, body: e.target.value})}></textarea>
            
            <div className={`flex items-center justify-between p-6 rounded-xl border transition-colors ${formData.should_mutate ? 'bg-rose-950/40 border-rose-500/20' : 'bg-slate-950/40 border-white/5'}`}>
              <div>
                <p className="text-lg font-bold text-slate-200">Adaptive Agentic Mutation</p>
                <p className={`text-sm mt-1 ${formData.should_mutate ? 'text-rose-300' : 'text-slate-500'}`}>Will dynamically alter payload based on employee's XP level.</p>
              </div>
              <Switch checked={formData.should_mutate} onChange={val => setFormData({...formData, should_mutate: val})} className={`${formData.should_mutate ? 'bg-rose-600' : 'bg-slate-700'} relative inline-flex h-7 w-14 items-center rounded-full transition-colors`}><span className={`${formData.should_mutate ? 'translate-x-8' : 'translate-x-1'} inline-block h-5 w-5 transform rounded-full bg-white transition shadow-lg`} /></Switch>
            </div>
            <button type="submit" className={`w-full text-white font-semibold py-4 rounded-xl transition-all shadow-lg mt-2 ${formData.should_mutate ? 'bg-rose-600 hover:bg-rose-500' : 'bg-blue-600 hover:bg-blue-500'}`}>Deploy Payloads</button>
          </form>
        </div>
      )}

      {activeTab === 'analytics' && (
        <div className="grid grid-cols-3 gap-8 h-[700px]">
          <div className="col-span-1 bg-slate-900/50 backdrop-blur-xl border border-white/5 rounded-3xl p-6 shadow-2xl flex flex-col">
            <h3 className="text-xl font-editorial mb-4 text-slate-100 flex items-center gap-2"><Users className="text-blue-400"/> Active Directory</h3>
            <div className="flex-grow overflow-y-auto space-y-2">
              {users.map(u => (
                <div key={u.username} onClick={() => fetchUserHistory(u.username)} className={`p-4 rounded-xl border cursor-pointer transition-all flex justify-between items-center ${selectedUser === u.username ? 'bg-blue-900/20 border-blue-500/30' : 'bg-slate-950/30 border-transparent hover:bg-slate-800/40'}`}>
                  <span className="font-medium text-slate-300 truncate w-3/4">{u.username}</span>
                  <ChevronRight size={16} className="text-slate-600"/>
                </div>
              ))}
            </div>
          </div>
          
          <div className="col-span-2 bg-slate-900/50 backdrop-blur-xl border border-white/5 rounded-3xl p-8 shadow-2xl relative overflow-hidden">
            {selectedUser ? (
              <div className="h-full flex flex-col">
                <h3 className="text-3xl font-editorial mb-8 text-slate-100 border-b border-white/5 pb-4">Telemetry: {selectedUser}</h3>
                <div className="h-64 mb-8 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={userHistory}>
                      <defs>
                        <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4}/>
                          <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="name" stroke="#64748b" fontSize={12} />
                      <YAxis stroke="#64748b" fontSize={12} />
                      <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: '10px' }} />
                      <Area type="monotone" dataKey="score" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorScore)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex-grow overflow-y-auto">
                  <h4 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-4">Action Ledger</h4>
                  <div className="space-y-2">
                    {userHistory.slice().reverse().map((log, i) => (
                      <div key={i} className="flex justify-between items-center bg-slate-950/40 p-4 rounded-xl border border-white/5">
                        <span className="text-slate-300">{log.action}</span>
                        <span className={`font-mono font-bold px-3 py-1 rounded-full text-xs ${log.score >= log.score - 10 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}`}>
                          Current XP: {log.score}
                        </span>
                      </div>
                    ))}
                    {userHistory.length === 0 && <p className="text-slate-500">No actions recorded yet.</p>}
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-500 flex-col gap-4">
                <Activity size={48} className="opacity-20"/>
                <p className="font-editorial text-xl">Select an employee to view telemetry</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// --- EMPLOYEE INBOX (With XP Farming Lock) ---
function EmployeeInbox() {
  const username = loadSession()?.username;
  const [emails, setEmails] = useState([]);
  const [selectedEmail, setSelectedEmail] = useState(null);
  const [score, setScore] = useState(0);
  const [modalData, setModalData] = useState(null);
  const [revealExplanation, setRevealExplanation] = useState(false);

  const fetchData = async () => {
    try {
      const emailRes = await api.get(`/emails/${username}`);
      setEmails(emailRes.data);
      const me = await api.get('/me');
      setScore(me.data.score);
    } catch (error) { toast.error("Sync failed."); }
  };

  useEffect(() => { fetchData(); }, []);

  // The server decides whether the email was a trap and what the action is worth.
  const triggerAction = async (action, emailData) => {
    try {
      const res = await api.post('/update-score', { email_id: emailData.id, action });
      const { new_score, points, email } = res.data;
      if (points === 0) return; // opening a link in a safe email changes nothing
      setScore(new_score);
      setModalData({ ...email, points, passed: points > 0 });
      setRevealExplanation(false);
      // Instantly lock it in the UI so they don't have to refresh
      setEmails(emails.map(e => e.id === email.id ? email : e));
      setSelectedEmail(email);
      if (action === 'report' && points < 0) toast.error("False Alarm! That communication was secure.");
    } catch (e) {
      toast.error(e.response?.status === 409 ? "Already resolved." : "Could not record that action.");
    }
  };

  const handleLinkClick = (e, email) => {
    e.preventDefault();
    triggerAction('click', email);
  };

  const handleReport = (email) => triggerAction('report', email);

  return (
    <div className="flex gap-8 h-[750px] mt-8">
      <div className="w-1/3 bg-slate-900/40 backdrop-blur-md border border-white/5 rounded-3xl flex flex-col overflow-hidden shadow-2xl">
        <div className="p-6 border-b border-white/5 flex justify-between items-center">
          <span className="text-2xl font-editorial flex items-center gap-3 text-slate-100"><Mail size={22} className="text-blue-400"/> Secure Inbox</span>
          <button onClick={fetchData} className="text-slate-500 hover:text-blue-400 transition-colors"><RefreshCw size={18} /></button>
        </div>
        <div className="p-6 bg-slate-950/40 border-b border-white/5 flex justify-between items-center">
          <div>
            <p className="text-xs text-slate-500 uppercase font-semibold tracking-widest">Employee Profile</p>
            <p className="text-sm font-medium text-slate-300 truncate w-40">{username}</p>
          </div>
          <div className="text-right">
             <p className="text-xs text-slate-500 uppercase font-semibold tracking-widest">Immunity XP</p>
             <p className={`text-xl font-bold font-mono ${score >= 50 ? 'text-emerald-400' : score < 0 ? 'text-rose-400' : 'text-blue-400'}`}>{score}</p>
          </div>
        </div>
        <div className="overflow-y-auto p-3 space-y-2 flex-grow">
          {emails.map((email) => (
            <div key={email.id} onClick={() => setSelectedEmail(email)} className={`p-5 rounded-xl cursor-pointer border transition-all duration-200 ${selectedEmail?.id === email.id ? 'bg-blue-900/20 border-blue-500/30 shadow-lg' : 'bg-slate-950/30 border-transparent hover:bg-slate-800/40'} ${email.is_resolved ? 'opacity-70' : ''}`}>
              <p className="font-semibold text-lg truncate text-slate-200">{email.subject}</p>
              {email.is_resolved && <span className="text-xs text-emerald-500 font-bold tracking-wider uppercase mt-1 block">Resolved</span>}
            </div>
          ))}
        </div>
      </div>

      <div className="w-2/3 bg-slate-900/40 backdrop-blur-md border border-white/5 rounded-3xl p-10 relative overflow-hidden shadow-2xl">
        {selectedEmail ? (
           <div className="h-full flex flex-col">
           <div className="flex justify-between items-start mb-10 pb-6 border-b border-white/5">
             <div>
               <h2 className="text-4xl font-editorial mb-3 text-slate-100">{selectedEmail.subject}</h2>
               <p className="text-slate-500 text-sm tracking-wide">To: <span className="text-slate-300">{selectedEmail.recipient}</span></p>
             </div>
             {/* Only show the report button if the email has NOT been resolved */}
             {!selectedEmail.is_resolved && (
               <button onClick={() => handleReport(selectedEmail)} className="flex items-center gap-2 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 border border-rose-500/30 px-5 py-2.5 rounded-xl font-semibold transition-all text-sm">
                 <ShieldAlert size={16} /> Report Threat
               </button>
             )}
           </div>
           <div className="prose prose-invert max-w-none text-lg text-slate-300 leading-relaxed font-light">
             <p>{selectedEmail.mutated_body}</p>
             
             {/* Show "Locked" badge if resolved, otherwise show the trap link */}
             {selectedEmail.is_resolved ? (
                <div className="mt-12 pt-8 border-t border-white/5 flex items-center gap-3 text-slate-500 font-medium">
                  <ShieldCheck size={20} className="text-emerald-500/50" /> Action Logged & Locked
                </div>
             ) : (
                <div className="mt-12 pt-8 border-t border-white/5">
                   <button onClick={(e) => handleLinkClick(e, selectedEmail)} className="text-blue-400 hover:text-blue-300 underline underline-offset-4 decoration-blue-500/30 font-medium transition-colors">
                     Click here to review document 
                   </button>
                </div>
             )}
           </div>
         </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-slate-600 space-y-4">
            <ShieldCheck size={48} className="opacity-20" />
            <p className="font-editorial text-2xl">Select a communication to review</p>
          </div>
        )}
      </div>

      <Transition appear show={!!modalData} as={Fragment}>
        <Dialog as="div" className="relative z-50" onClose={() => {setModalData(null); fetchData();}}>
          <Transition.Child as={Fragment} enter="ease-out duration-300" enterFrom="opacity-0" enterTo="opacity-100" leave="ease-in duration-200" leaveFrom="opacity-100" leaveTo="opacity-0">
            <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md" />
          </Transition.Child>
          <div className="fixed inset-0 overflow-y-auto">
            <div className="flex min-h-full items-center justify-center p-4 text-center">
              <Transition.Child as={Fragment} enter="ease-out duration-300" enterFrom="opacity-0 scale-95" enterTo="opacity-100 scale-100" leave="ease-in duration-200" leaveFrom="opacity-100 scale-100" leaveTo="opacity-0 scale-95">
                <Dialog.Panel className="w-full max-w-5xl transform overflow-hidden rounded-3xl bg-slate-900 border border-white/10 p-10 text-left align-middle shadow-2xl shadow-black transition-all">
                  {modalData && (
                    <>
                      <div className="flex items-center gap-4 mb-8">
                        {modalData.passed ? <div className="p-3 bg-emerald-500/10 rounded-full border border-emerald-500/20"><ShieldCheck size={32} className="text-emerald-400"/></div> : <div className="p-3 bg-rose-500/10 rounded-full border border-rose-500/20"><AlertTriangle size={32} className="text-rose-400"/></div>}
                        <Dialog.Title as="h3" className="text-4xl font-editorial text-slate-100">{modalData.passed ? "Threat Neutralized" : "Simulation Triggered"} ({modalData.points > 0 ? "+" : ""}{modalData.points} XP)</Dialog.Title>
                      </div>
                      <div className="flex gap-6 mb-8">
                        <div className="flex-1 bg-slate-950/50 border border-white/5 p-8 rounded-2xl shadow-inner"><p className="text-emerald-400/80 font-bold uppercase text-xs tracking-widest mb-6 border-b border-white/5 pb-3">Original Safe Reference</p><p className="text-slate-300 leading-relaxed">{modalData.original_body}</p></div>
                        <div className="flex-1 bg-slate-950/50 border border-rose-500/20 p-8 rounded-2xl shadow-inner relative"><p className="text-rose-400/80 font-bold uppercase text-xs tracking-widest mb-6 border-b border-rose-500/20 pb-3">AI Mutated Trap</p><p className="text-slate-300 leading-relaxed">{modalData.mutated_body}</p></div>
                      </div>
                      <div className="mb-10">
                        <button onClick={() => setRevealExplanation(!revealExplanation)} className="flex items-center gap-2 text-slate-400 hover:text-blue-400 mb-4 font-medium text-sm transition-colors"><Eye size={16} /> {revealExplanation ? "Hide Diagnostic" : "Reveal Agent Diagnostic"}</button>
                        <Transition show={revealExplanation} enter="transition-opacity duration-300" enterFrom="opacity-0" enterTo="opacity-100" leave="transition-opacity duration-150" leaveFrom="opacity-100" leaveTo="opacity-0">
                          <div className="bg-blue-950/30 border border-blue-500/20 p-6 rounded-2xl"><p className="text-blue-300 font-mono text-sm leading-relaxed">{modalData.trap_explanation}</p></div>
                        </Transition>
                      </div>
                      <button onClick={() => { setModalData(null); fetchData(); }} className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold py-4 rounded-xl border border-white/5 transition-all">Acknowledge & Sync Database</button>
                    </>
                  )}
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </Dialog>
      </Transition>
    </div>
  );
}

// --- MAIN ROUTER COMPONENT ---
export default function App() {
  const [auth, setAuth] = useState(() => loadSession() ?? { username: null, role: null });
  const location = useLocation();

  const handleLogout = () => {
    clearSession();
    setAuth({ username: null, role: null });
  };

  // Fired by the API client when the server rejects the token.
  useEffect(() => {
    const onExpired = () => {
      setAuth({ username: null, role: null });
      toast.error("Session expired. Please sign in again.");
    };
    window.addEventListener('auth:logout', onExpired);
    return () => window.removeEventListener('auth:logout', onExpired);
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-blue-500/30 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950">
      <Toaster position="top-right" toastOptions={{ style: { background: '#0f172a', color: '#f1f5f9', border: '1px solid rgba(255,255,255,0.05)' } }} />
      
      <nav className="bg-slate-900/40 backdrop-blur-xl border-b border-white/5 p-5 flex justify-between items-center sticky top-0 z-40 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-500/10 rounded-lg border border-blue-500/20 shadow-lg shadow-blue-500/20"><ShieldAlert className="text-blue-400" size={24} /></div>
          <h1 className="text-3xl font-editorial italic text-slate-100 tracking-wide">PhishReflex</h1>
        </div>
        
        {auth.username && (
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 bg-slate-950/50 px-4 py-2 rounded-full border border-white/5">
              <Users size={16} className="text-slate-400"/>
              <span className="text-sm font-medium text-slate-300">{auth.username}</span>
            </div>
            <button onClick={handleLogout} className="text-slate-400 hover:text-rose-400 transition-colors flex items-center gap-2 text-sm font-bold bg-white/5 px-4 py-2 rounded-full hover:bg-rose-500/10">
              <LogOut size={16}/> System Logout
            </button>
          </div>
        )}
      </nav>
      
      <main className="p-8 max-w-[1500px] mx-auto">
        <Routes>
          {!auth.username && (
            <>
              <Route path="/" element={<AuthGate isAdminRoute={false} onLogin={setAuth} />} />
              <Route path="/admin" element={<AuthGate isAdminRoute={true} onLogin={setAuth} />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </>
          )}

          {auth.username && (
            <>
              {auth.role === 'admin' ? (
                <>
                  <Route path="/admin/dashboard" element={<AdminDashboard />} />
                  <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
                </>
              ) : (
                <>
                  <Route path="/inbox" element={<EmployeeInbox />} />
                  <Route path="*" element={<Navigate to="/inbox" replace />} />
                </>
              )}
            </>
          )}
        </Routes>
      </main>
    </div>
  );
}