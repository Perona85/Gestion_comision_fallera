import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Users as UsersIcon, 
  Wallet, 
  Settings, 
  Menu, 
  X,
  ShieldAlert,
  UserCircle,
  ClipboardList,
  History,
  Award,
  ShoppingBag,
  Calendar
} from 'lucide-react';
import { useState } from 'react';
import { User, FallaInfo } from '../types';
import { useLanguage } from '../contexts/LanguageContext';

interface SidebarProps {
  user: User;
  falla: FallaInfo | null;
  onLogout: () => void;
  hasPendingFamily?: boolean;
  hasPendingOrders?: boolean;
  hasPendingUsers?: boolean;
  hasPendingFinance?: boolean;
  hasNewEvents?: boolean;
}

export default function Sidebar({ 
  user, 
  falla, 
  onLogout, 
  hasPendingFamily, 
  hasPendingOrders,
  hasPendingUsers,
  hasPendingFinance,
  hasNewEvents
}: SidebarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { t } = useLanguage();
  const isAdmin = user.role_name?.toLowerCase() === 'administrador';
  const canManageCharges = isAdmin || user.can_manage_charges === 1;
  const canViewCensus = isAdmin || user.can_view_census === 1;
  const canVerifyQuotas = isAdmin || user.can_verify_quotas === 1;

  const links = [
    { to: '/', icon: LayoutDashboard, label: t.sidebar?.dashboard || 'Panel', show: true },
    { to: '/representantes', icon: Award, label: t.sidebar?.representatives || 'Representantes', show: true },
    { to: '/eventos', icon: Calendar, label: t.sidebar?.events || 'Eventos', show: true, badge: hasNewEvents },
    { to: '/tienda', icon: ShoppingBag, label: t.shop?.title || 'Tienda', show: true, badge: hasPendingOrders && (isAdmin || canManageCharges) },
    { to: '/censo', icon: ClipboardList, label: t.sidebar?.census || 'Censo', show: canViewCensus, badge: hasPendingFamily },
    { to: '/economia', icon: Wallet, label: t.sidebar?.finance || 'Economía', show: canVerifyQuotas || canManageCharges, badge: hasPendingFinance },
    { to: '/usuarios', icon: UsersIcon, label: t.sidebar?.users || 'Usuarios', show: canViewCensus, badge: hasPendingFamily || hasPendingUsers },
    { to: '/roles', icon: ShieldAlert, label: t.settings?.roles?.title || 'Roles', show: isAdmin },
    { to: '/auditoria', icon: History, label: t.sidebar?.audit || 'Auditoría', show: isAdmin },
    { to: '/ajustes', icon: Settings, label: t.sidebar?.settings || 'Ajustes', show: isAdmin },
  ].filter(l => l.show);

  const hasAnyPending = hasPendingFamily || hasPendingOrders || hasPendingUsers || hasPendingFinance || hasNewEvents;

  return (
    <>
      {/* Mobile Toggle */}
      <button 
        className="fixed top-4 left-4 z-[60] p-2 bg-brand-surface text-brand-secondary rounded-none border border-brand-secondary/10 shadow-sm md:hidden"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="relative">
          {isOpen ? <X size={20} /> : <Menu size={20} />}
          {!isOpen && hasAnyPending && (
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-500 rounded-full border-2 border-brand-surface shadow-[0_0_8px_rgba(244,63,94,0.5)] animate-pulse" />
          )}
        </div>
      </button>

      {/* Sidebar */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-50 w-60 bg-brand-surface border-r border-brand-secondary/10 flex flex-col p-6 pt-16 md:pt-6
          transition-transform duration-300 ease-in-out
          md:relative md:translate-x-0 md:flex h-screen
          ${isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0'}
        `}
      >
        <div className="mb-8 shrink-0 flex flex-col items-center text-center">
          {falla?.logo && (
            <img 
              src={falla.logo} 
              alt="Logo" 
              className="w-16 h-16 object-contain logo-profiled mb-4 hover:scale-105 transition-transform duration-500" 
            />
          )}
          <h1 className="text-2xl font-serif italic leading-tight mb-4">{falla?.name || 'Falla'}</h1>
          <p className="text-[8px] uppercase tracking-[0.4em] font-bold text-brand-secondary/30 mt-1 border-t border-brand-secondary/5 pt-4 w-full">
            {t.sidebar.portalLabel}
          </p>
        </div>

        <nav className="flex flex-col gap-1 overflow-y-auto flex-1 -mx-2 px-2 scrollbar-hide">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              onClick={() => setIsOpen(false)}
              className={({ isActive }) => `
                group flex items-center gap-3 px-3 py-2 transition-all duration-200 border-l-2
                ${isActive 
                  ? 'text-brand-primary border-brand-primary bg-brand-primary/5' 
                  : 'text-brand-secondary/50 border-transparent hover:text-brand-secondary hover:bg-brand-secondary/5'}
              `}
            >
              {({ isActive }) => (
                <>
                  <link.icon size={16} className={`shrink-0 transition-colors ${isActive ? 'text-brand-primary' : 'text-brand-secondary/40 group-hover:text-brand-secondary'}`} />
                  <span className="font-serif italic text-sm flex-1">
                    {link.label}
                  </span>
                  {link.badge && (
                    <span className="w-2 h-2 bg-rose-500 rounded-full shadow-[0_0_8px_rgba(244,63,94,0.5)] animate-pulse" />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto pt-6 shrink-0 border-t border-brand-secondary/5 mt-4">
          <p className="text-[8px] uppercase tracking-[0.2em] font-bold text-brand-secondary/15 text-center px-4">
            {falla?.name} &copy; {new Date().getFullYear()}
          </p>
        </div>
      </aside>

      {/* Overlay for mobile */}
      {isOpen && (
        <div 
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-sm md:hidden" 
          onClick={() => setIsOpen(false)} 
        />
      )}
    </>
  );
}
