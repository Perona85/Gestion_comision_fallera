import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { User as UserIcon, LogOut, ChevronDown, UserCircle } from 'lucide-react';
import LanguageSwitcher from './LanguageSwitcher';
import ThemeSwitcher from './ThemeSwitcher';
import { User } from '../types';
import { useLanguage } from '../contexts/LanguageContext';

interface TopToolbarProps {
  user?: User | null;
  onLogout?: () => void;
}

export default function TopToolbar({ user, onLogout }: TopToolbarProps) {
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { t } = useLanguage();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="fixed top-4 md:top-8 right-4 md:right-8 z-40 flex items-center gap-2 md:gap-4 p-1 md:p-2 rounded-full bg-brand-surface border border-brand-secondary/20 shadow-2xl backdrop-blur-md">
      <div className="flex items-center gap-2">
        <LanguageSwitcher />
        <ThemeSwitcher />
      </div>

      {user && (
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
            className="flex items-center gap-3 pl-2 pr-1 py-1 rounded-full bg-brand-secondary/5 hover:bg-brand-secondary/10 transition-all border border-brand-secondary/5 group"
          >
            <span className="text-[10px] font-black uppercase tracking-wider text-brand-secondary/60 group-hover:text-brand-secondary transition-colors pl-2">
              {user.full_name?.split(' ')[0] || user.username}
            </span>
            <div className="w-8 h-8 rounded-full bg-brand-primary/10 flex items-center justify-center overflow-hidden border border-brand-primary/20">
              {user.avatar ? (
                <img src={user.avatar} alt={user.full_name} className="w-full h-full object-cover" />
              ) : (
                <UserIcon size={14} className="text-brand-primary" />
              )}
            </div>
            <ChevronDown 
              size={14} 
              className={`text-brand-secondary/30 transition-transform duration-300 mr-2 ${isUserMenuOpen ? 'rotate-180' : ''}`} 
            />
          </button>

          <AnimatePresence>
            {isUserMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                className="absolute right-0 mt-2 w-48 bg-brand-bg border border-brand-secondary/10 rounded-2xl shadow-xl overflow-hidden backdrop-blur-xl"
              >
                <div className="p-4 border-b border-brand-secondary/5">
                  <p className="text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 mb-1">
                    {t.security?.sessionLabel || 'Sessió'}
                  </p>
                  <p className="text-xs font-bold text-brand-secondary truncate">
                    {user.full_name}
                  </p>
                </div>
                <div className="p-2">
                  <Link
                    to="/perfil"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="flex items-center gap-3 w-full px-4 py-3 text-xs font-bold text-brand-secondary/60 hover:text-brand-primary hover:bg-brand-primary/5 rounded-xl transition-all group"
                  >
                    <UserCircle size={16} className="group-hover:scale-110 transition-transform" />
                    {t.users?.profile || 'Ver perfil'}
                  </Link>
                  <button
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      onLogout?.();
                    }}
                    className="flex items-center gap-3 w-full px-4 py-3 text-xs font-bold text-rose-500 hover:bg-rose-50 rounded-xl transition-all group"
                  >
                    <LogOut size={16} className="group-hover:translate-x-1 transition-transform" />
                    {t.common?.logout || 'Tancar sessió'}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
