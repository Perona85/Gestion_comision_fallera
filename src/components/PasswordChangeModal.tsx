import { useState, type FormEvent } from 'react';
import { api } from '../api';
import { AlertTriangle, Lock, KeyRound, Eye, EyeOff } from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../contexts/LanguageContext';

interface Props {
  onSuccess: () => void;
}

export default function PasswordChangeModal({ onSuccess }: Props) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { t } = useLanguage();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 4) return setError('La contrasenya és massa curta');
    if (password !== confirmPassword) return setError('Les contrasenyes no coincideixen');
    setLoading(true);
    try {
      await api.auth.changePassword(password);
      onSuccess();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] grid grid-cols-1 justify-items-center items-center overflow-y-auto bg-brand-secondary/40 backdrop-blur-sm p-4 md:p-12">
      <motion.div 
        initial={{ scale: 0.98, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-brand-bg p-8 md:p-12 max-w-md w-full border border-brand-secondary/20 shadow-2xl relative my-auto"
      >
        <div className="absolute top-0 left-0 w-2 lg:w-4 h-full bg-brand-primary" />
        
        <div className="pl-6 mb-12">
          <h2 className="font-serif italic text-5xl mb-4 leading-none">{t.security.modalTitle}</h2>
          <p className="text-[10px] uppercase font-bold tracking-[0.2em] text-brand-secondary/40 mb-8">{t.security.modalSubtitle}</p>
          
          <div className="p-6 bg-brand-primary/5 border border-brand-primary/20 text-[10px] leading-loose uppercase tracking-[0.05em] font-bold text-brand-primary">
            {t.security.modalMsg}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="pl-6 space-y-10">
          <div className="space-y-2 group">
            <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">{t.security.newPass}</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all text-xl font-serif italic"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-0 top-4 text-brand-secondary/20 hover:text-brand-primary transition-colors"
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          <div className="space-y-2 group">
            <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">Confirmar Contrasenya</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all text-xl font-serif italic"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
          </div>

          {error && <p className="text-[10px] uppercase tracking-widest font-black text-brand-primary">{error}</p>}

          <button
            disabled={loading}
            className="w-full h-16 bg-brand-secondary text-brand-bg rounded-none font-bold uppercase tracking-widest text-[11px] flex items-center justify-center gap-4 hover:bg-brand-primary hover:text-white transition-all disabled:opacity-50"
          >
            {loading ? 'PROCESSANT...' : t.security.updatePass}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
