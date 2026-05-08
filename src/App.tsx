import { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { api } from './api';
import { User, FallaInfo } from './types';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Users from './pages/Users';
import Finance from './pages/Finance';
import Roles from './pages/Roles';
import Settings from './pages/Settings';
import Profile from './pages/Profile';
import Census from './pages/Census';
import AuditLogs from './pages/AuditLogs';
import Representatives from './pages/Representatives';
import Events from './pages/Events';
import Shop from './pages/Shop';
import Sidebar from './components/Sidebar';
import PasswordChangeModal from './components/PasswordChangeModal';
import TopToolbar from './components/TopToolbar';
import { useLanguage } from './contexts/LanguageContext';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [falla, setFalla] = useState<FallaInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingFamilyCount, setPendingFamilyCount] = useState(0);
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [pendingUsersCount, setPendingUsersCount] = useState(0);
  const [hasPendingFinance, setHasPendingFinance] = useState(false);
  const [hasNewEvents, setHasNewEvents] = useState(false);
  const location = useLocation();
  const { t } = useLanguage();

  useEffect(() => {
    if (location.pathname === '/eventos') {
      setHasNewEvents(false);
    }
  }, [location.pathname]);

  const fetchPendingCounts = async () => {
    if (!user) return;
    
    const isAdmin = user.role_name?.toLowerCase() === 'administrador';
    const canViewCensus = user.can_view_census === 1;
    const canManageCharges = user.can_manage_charges === 1;

    // Fetch pending family and users
    if (isAdmin || canViewCensus || canManageCharges) {
      try {
        const pending = await api.admin.pendingFamily();
        setPendingFamilyCount(pending.length);
      } catch (e) {
        console.error('Error fetching pending family:', e);
      }

      try {
        const users = await api.users.list();
        const pendingUsers = users.filter((u: User) => u.status === 'pending');
        setPendingUsersCount(pendingUsers.length);
      } catch (e) {
        console.error('Error fetching pending users:', e);
      }
    }

    // Fetch pending orders
    const canManageOrders = isAdmin || canManageCharges;
    if (canManageOrders) {
      try {
        const orders = await api.shop.getAdminOrders();
        const pending = orders.filter((o: any) => o.status === 'pending');
        setPendingOrdersCount(pending.length);
      } catch (e) {
        console.error('Error fetching pending orders:', e);
      }
    }

    // Fetch pending finance (charges and quotas)
    const canVerifyQuotas = isAdmin || user.can_verify_quotas === 1;
    const canManageFinance = isAdmin || canManageCharges || canVerifyQuotas;
    if (canManageFinance) {
      try {
        const [charges, quotas] = await Promise.all([
          api.charges.listPending(),
          api.quotas.list()
        ]);
        
        // Match Finance.tsx logic: exclude admins and only count users who have > 0 pending
        const nonAdminQuotas = (quotas.users || [])
          .filter((u: any) => u.role_name?.toLowerCase() !== 'administrador' && u.username !== 'admin');
        
        const hasCharges = charges.some((c: any) => {
          const u = nonAdminQuotas.find((un: any) => un.id === c.user_id);
          return !!u;
        });
        
        const hasQuotas = nonAdminQuotas.some((u: any) => u.history.some((h: any) => h.status === 'pending'));
        
        // The red dot should appear if there is anything the user can actually verify/manage
        let financeBadge = false;
        if (isAdmin) {
          financeBadge = hasCharges || hasQuotas;
        } else {
          if (canManageCharges) financeBadge = financeBadge || hasCharges;
          if (canVerifyQuotas) financeBadge = financeBadge || hasQuotas;
        }
        
        setHasPendingFinance(financeBadge);
      } catch (e) {
        console.error('Error fetching pending finance:', e);
      }
    }

    // Fetch new events
    try {
      const events = await api.events.list();
      const lastSeenId = Number(localStorage.getItem('lastSeenEventId')) || 0;
      const newestId = events.reduce((max: number, e: any) => Math.max(max, e.id), 0);
      setHasNewEvents(newestId > lastSeenId);
    } catch (e) {
      console.error('Error fetching events indicator:', e);
    }
  };

  const fetchUser = async () => {
    try {
      const u = await api.auth.me.get();
      setUser(u);
      localStorage.setItem('user', JSON.stringify(u));
    } catch (e) {
      handleLogout();
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    
    const init = async () => {
      try {
        if (token && savedUser) {
          setUser(JSON.parse(savedUser));
          // fetchUser updates the user info asynhronously
          fetchUser();
        }
        
        const fallaData = await api.falla.get();
        setFalla(fallaData);
      } catch (e) {
        console.error('Initialization error:', e);
      } finally {
        setLoading(false);
      }
    };
    
    init();
  }, []);

  useEffect(() => {
    fetchPendingCounts();
    // Poll every minute if user is admin or can manage
    const interval = setInterval(fetchPendingCounts, 60000);
    return () => clearInterval(interval);
  }, [user]);

  const handleLogin = (u: User, token: string) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(u));
    setUser(u);
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  };

  if (loading) return <div className="h-screen w-full flex items-center justify-center bg-brand-bg text-brand-secondary font-serif italic text-2xl">{t.common.loading}</div>;

  return (
    user ? (
      <div className="flex h-screen overflow-hidden bg-brand-bg text-brand-secondary selection:bg-brand-primary/10 transition-colors duration-300">
          <TopToolbar user={user} onLogout={handleLogout} />
          <Sidebar 
            user={user} 
            falla={falla} 
            onLogout={handleLogout} 
            hasPendingFamily={pendingFamilyCount > 0} 
            hasPendingOrders={pendingOrdersCount > 0}
            hasPendingUsers={pendingUsersCount > 0}
            hasPendingFinance={hasPendingFinance}
            hasNewEvents={hasNewEvents}
          />
          <div className="flex-1 flex flex-col h-screen overflow-hidden">
            {/* Security Banner */}
            {user.must_change_password === 1 && (
              <div className="bg-brand-secondary text-brand-bg px-8 py-2 flex justify-between items-center text-[10px] tracking-[0.2em] uppercase font-bold shrink-0">
                <div className="flex items-center gap-4">
                  <span className="text-brand-primary animate-pulse">{t.security.banner}</span>
                  <span>{t.security.bannerMsg}</span>
                </div>
                <div className="opacity-40">{t.security.sessionLabel} {user.role_name} ({user.username})</div>
              </div>
            )}
            
            <main className="flex-1 overflow-x-hidden pt-28 pb-12 px-4 sm:px-6 md:p-20 relative min-h-screen">
              {/* Watermark Logo */}
              {falla?.logo && (
                <div className="fixed bottom-12 right-12 w-64 h-64 pointer-events-none opacity-[0.03] dark:opacity-[0.05] flex items-center justify-center grayscale select-none">
                  <img src={falla.logo} alt="" className="max-w-full max-h-full object-contain logo-profiled" />
                </div>
              )}
              <Routes>
                <Route path="/" element={<Dashboard user={user} />} />
                <Route path="/perfil" element={<Profile user={user} falla={falla} onUpdate={fetchUser} />} />
                <Route path="/representantes" element={<Representatives user={user} />} />
                <Route path="/eventos" element={<Events user={user} />} />
                <Route path="/tienda" element={<Shop user={user} />} />
                <Route 
                  path="/usuarios" 
                  element={
                    (user.role_name?.toLowerCase() === 'administrador' || user.can_view_census === 1 || user.can_manage_charges === 1) 
                      ? <Users user={user} /> 
                      : <Navigate to="/" />
                  } 
                />
                <Route 
                  path="/censo" 
                  element={
                    (user.role_name?.toLowerCase() === 'administrador' || user.can_view_census === 1) 
                      ? <Census user={user} /> 
                      : <Navigate to="/" />
                  } 
                />
                <Route 
                  path="/economia" 
                  element={
                    (user.role_name?.toLowerCase() === 'administrador' || user.can_verify_quotas === 1 || user.can_manage_charges === 1) 
                      ? <Finance user={user} /> 
                      : <Navigate to="/" />
                  } 
                />
                <Route 
                   path="/roles" 
                   element={user.role_name?.toLowerCase() === 'administrador' ? <Roles user={user} /> : <Navigate to="/" />} 
                />
                <Route 
                   path="/auditoria" 
                   element={user.role_name?.toLowerCase() === 'administrador' ? <AuditLogs user={user} /> : <Navigate to="/" />} 
                />
                <Route 
                  path="/ajustes" 
                  element={user.role_name?.toLowerCase() === 'administrador' ? <Settings user={user} falla={falla} setFalla={setFalla} /> : <Navigate to="/" />} 
                />
                <Route path="*" element={<Navigate to="/" />} />
              </Routes>
            </main>
          </div>
          {user.must_change_password === 1 && (
             <PasswordChangeModal 
               onSuccess={() => {
                 const updatedUser = { ...user, must_change_password: 0 };
                 setUser(updatedUser);
                 localStorage.setItem('user', JSON.stringify(updatedUser));
               }} 
             />
          )}
        </div>
      ) : (
        <>
          <TopToolbar />
          <Routes>
            <Route path="/login" element={<Login onLogin={handleLogin} falla={falla} />} />
            <Route path="*" element={<Navigate to="/login" />} />
          </Routes>
        </>
      )
  );
}
