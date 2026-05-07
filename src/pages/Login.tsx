import { useState, type FormEvent } from 'react';
import { api } from '../api';
import { User, FallaInfo } from '../types';
import { motion } from 'motion/react';
import { AlertCircle, ArrowRight, UserPlus, User as UserIcon, Lock, Mail, Phone, CreditCard, ChevronLeft, Eye, EyeOff } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { isValidDNI } from '../lib/validation';

interface Props {
  onLogin: (user: User, token: string) => void;
  falla: FallaInfo | null;
}

export default function Login({ onLogin, falla }: Props) {
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [dni, setDni] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const { t } = useLanguage();

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const data = await api.auth.login({ username, password });
      onLogin(data.user, data.token);
    } catch (err: any) {
      let msg = err.message;
      try { const parsed = JSON.parse(err.message); msg = parsed.error; } catch {}
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    
    if (!isValidDNI(dni)) {
      setError(t.common?.invalidDNI || 'El DNI introducido no es válido');
      return;
    }

    if (password !== confirmPassword) {
      setError('Les contrasenyes no coincideixen');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await api.auth.register({ username, password, full_name: fullName, dni, email, phone });
      setSuccess(t.login.registerSuccess);
      setIsRegister(false);
      setUsername('');
      setPassword('');
    } catch (err: any) {
      let msg = err.message;
      try { const parsed = JSON.parse(err.message); msg = parsed.error; } catch {}
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  if (isRegister) {
    return (
      <div className="min-h-screen bg-brand-bg text-brand-secondary grid place-items-center p-8 overflow-y-auto">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-2xl w-full bg-brand-surface border border-brand-secondary/10 p-8 md:p-12 shadow-2xl space-y-12 my-auto"
        >
          <button 
            onClick={() => setIsRegister(false)}
            className="flex items-center gap-2 text-[10px] uppercase font-bold tracking-[0.3em] text-brand-secondary/40 hover:text-brand-primary transition-colors"
          >
            <ChevronLeft size={16} /> {t.login.backToLogin}
          </button>

          <div className="flex flex-col items-center gap-4 py-4 border-y border-brand-secondary/5">
             {falla?.logo && <img src={falla.logo} alt="Logo" className="w-20 h-20 object-contain logo-profiled" />}
             <h1 className="font-serif italic text-2xl leading-none text-center">{falla?.name || 'Falla'}</h1>
          </div>

          <header>
             <h2 className="text-5xl font-serif italic mb-4 leading-none text-brand-secondary">{t.login.registerTitle}</h2>
             <p className="text-brand-secondary/50 text-sm">{t.login.registerSubtitle}</p>
          </header>

          <form onSubmit={handleRegister} className="grid md:grid-cols-2 gap-x-12 gap-y-8">
             <div className="space-y-2 group">
                <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-[0.2em] group-focus-within:text-brand-primary transition-colors">{t.login.username}*</label>
                <div className="relative">
                   <UserIcon className="absolute left-0 top-4 text-brand-secondary/20" size={16} />
                   <input required autoFocus value={username} onChange={e => setUsername(e.target.value)} className="w-full pl-8 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all text-lg font-serif italic" />
                </div>
             </div>
             <div className="space-y-2 group">
                <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-[0.2em] group-focus-within:text-brand-primary transition-colors">{t.login.password}*</label>
                <div className="relative">
                   <Lock className="absolute left-0 top-4 text-brand-secondary/20" size={16} />
                   <input 
                     type={showPassword ? "text" : "password"} 
                     required 
                     value={password} 
                     onChange={e => setPassword(e.target.value)} 
                     className="w-full pl-8 pr-10 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all text-lg font-serif italic" 
                   />
                   <button
                     type="button"
                     onClick={() => setShowPassword(!showPassword)}
                     className="absolute right-0 top-4 text-brand-secondary/20 hover:text-brand-primary transition-colors"
                   >
                     {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                   </button>
                </div>
             </div>
             <div className="space-y-2 group">
                <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-[0.2em] group-focus-within:text-brand-primary transition-colors">{t.login.confirmPassword}*</label>
                <div className="relative">
                   <Lock className="absolute left-0 top-4 text-brand-secondary/20" size={16} />
                   <input 
                     type={showPassword ? "text" : "password"} 
                     required 
                     value={confirmPassword} 
                     onChange={e => setConfirmPassword(e.target.value)} 
                     className="w-full pl-8 pr-10 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all text-lg font-serif italic" 
                   />
                </div>
             </div>
             <div className="space-y-2 group">
                <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-[0.2em] group-focus-within:text-brand-primary transition-colors">{t.login.fullName}*</label>
                <div className="relative">
                   <UserIcon className="absolute left-0 top-4 text-brand-secondary/20" size={16} />
                   <input required value={fullName} onChange={e => setFullName(e.target.value)} className="w-full pl-8 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all text-lg font-serif italic" />
                </div>
             </div>
             <div className="space-y-2 group">
                <label className={`text-[10px] font-bold ${dni && !isValidDNI(dni) ? 'text-brand-primary' : 'text-brand-secondary/40'} uppercase tracking-[0.2em] group-focus-within:text-brand-primary transition-colors uppercase`}>
                  DNI* {dni && !isValidDNI(dni) && <span className="lowercase font-normal tracking-normal italic">(invàlid)</span>}
                </label>
                <div className="relative">
                   <CreditCard className={`absolute left-0 top-4 ${dni && !isValidDNI(dni) ? 'text-brand-primary' : 'text-brand-secondary/20'}`} size={16} />
                   <input required value={dni} onChange={e => setDni(e.target.value)} className={`w-full pl-8 py-4 bg-transparent border-b ${dni && !isValidDNI(dni) ? 'border-brand-primary' : 'border-brand-secondary/10'} outline-none focus:border-brand-primary transition-all font-mono text-sm uppercase`} placeholder="12345678X" />
                </div>
             </div>
             <div className="space-y-2 group">
                <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-[0.2em] group-focus-within:text-brand-primary transition-colors">Email</label>
                <div className="relative">
                   <Mail className="absolute left-0 top-4 text-brand-secondary/20" size={16} />
                   <input type="email" value={email} onChange={e => setEmail(e.target.value)} className="w-full pl-8 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-sm" />
                </div>
             </div>
             <div className="space-y-2 group">
                <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-[0.2em] group-focus-within:text-brand-primary transition-colors">{t.common.phone}</label>
                <div className="relative">
                   <Phone className="absolute left-0 top-4 text-brand-secondary/20" size={16} />
                   <input value={phone} onChange={e => setPhone(e.target.value)} className="w-full pl-8 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-sm" />
                </div>
             </div>

             <div className="md:col-span-2 pt-8">
                {error && <p className="mb-6 text-brand-primary text-[10px] uppercase font-bold tracking-widest">{error}</p>}
                <button
                  disabled={loading}
                  className="w-full h-20 bg-brand-secondary text-brand-bg font-bold uppercase tracking-widest text-[11px] hover:bg-brand-primary transition-all disabled:opacity-50"
                >
                  {loading ? t.login.registering : t.login.registerButton}
                </button>
             </div>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-brand-bg text-brand-secondary">
      {/* Visual Section */}
      <div className="hidden lg:flex relative bg-brand-secondary text-brand-bg p-20 flex-col justify-between overflow-hidden transition-colors">
        {falla?.login_bg && (
          <div className="absolute inset-0 z-0">
             {falla.login_bg_type === 'video' ? (
                <video 
                   src={falla.login_bg} 
                   autoPlay 
                   loop 
                   muted 
                   playsInline 
                   className="w-full h-full object-cover opacity-40 grayscale"
                />
             ) : (
                <img 
                   src={falla.login_bg} 
                   alt="" 
                   className="w-full h-full object-cover opacity-40 grayscale"
                />
             )}
          </div>
        )}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-10"
        >
          <div className="flex flex-col items-start gap-8 mb-24">
            {falla?.logo && <img src={falla.logo} alt="Logo" className="w-48 h-48 object-contain logo-profiled hover:scale-105 transition-transform duration-700" />}
            <h1 className="font-serif italic text-6xl leading-none tracking-tighter whitespace-nowrap border-t border-brand-bg/10 pt-8 w-full">{falla?.name || 'Falla'}</h1>
          </div>
          
          <h2 className="text-[120px] font-serif italic leading-[0.82] mb-12 tracking-tighter">
            {t.login.weAreFire} <br /> <span className="text-brand-primary">{t.login.fire}</span>
          </h2>
          <p className="opacity-40 text-[10px] uppercase tracking-[0.4em] font-bold max-w-sm">
            {t.login.heritage}
          </p>
        </motion.div>

        <div className="relative z-10 grid grid-cols-2 gap-8 border-t border-brand-bg/10 pt-12">
          <div>
            <p className="opacity-30 text-[10px] uppercase tracking-widest mb-2 font-bold italic">{t.login.currentExercise}</p>
            <p className="font-serif italic text-xl">
              {falla?.exercise_start_date?.split('-')[0] || '2024'} — {falla?.exercise_end_date?.split('-')[0] || '2025'}
            </p>
          </div>
          <div>
            <p className="opacity-30 text-[10px] uppercase tracking-widest mb-2 font-bold italic">{t.login.version}</p>
            <p className="font-serif italic text-xl">Edició Editorial v2.4</p>
          </div>
        </div>

        {/* Noir overlay */}
        <div className="absolute inset-0 bg-gradient-to-tr from-brand-secondary via-transparent to-brand-primary/10" />
      </div>

      <div className="grid place-items-center p-8 md:p-12 overflow-y-auto">
        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="max-w-md w-full my-auto"
        >
          <div className="mb-20">
            <div className="lg:hidden flex flex-col items-center gap-6 mb-16">
               {falla?.logo && <img src={falla.logo} alt="Logo" className="w-32 h-32 object-contain logo-profiled" />}
               <h1 className="font-serif italic text-4xl leading-none text-center border-t border-brand-secondary/5 pt-6 w-full">{falla?.name || 'Falla'}</h1>
            </div>
            <h3 className="text-6xl font-serif italic mb-4 leading-none text-brand-secondary">{t.login.title}</h3>
            <p className="text-brand-secondary/50 text-sm">{t.login.subtitle}</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-8">
            {success && <p className="p-4 bg-emerald-500/10 text-emerald-500 text-[10px] font-bold uppercase tracking-widest border border-emerald-500/20">{success}</p>}
            
            <div className="space-y-2 group">
              <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-[0.2em] group-focus-within:text-brand-primary transition-colors">{t.login.username}</label>
              <input
                type="text"
                required
                autoFocus
                className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all text-xl font-serif italic"
                placeholder="Ex. presidente"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>

            <div className="space-y-2 group">
              <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-[0.2em] group-focus-within:text-brand-primary transition-colors">{t.login.password}</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  className="w-full pl-0 pr-10 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all text-xl font-serif italic"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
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

            {error && (
              <div className="bg-brand-primary/5 text-brand-primary p-4 rounded-none text-[10px] font-bold uppercase tracking-widest border border-brand-primary/20">
                {error}
              </div>
            )}

            <button
              disabled={loading}
              className="w-full h-16 bg-brand-secondary text-brand-bg rounded-none font-bold uppercase tracking-widest text-[11px] flex items-center justify-center gap-4 hover:bg-brand-primary hover:text-white transition-all disabled:opacity-50"
            >
              {loading ? t.login.authenticating : (
                <>
                  {t.login.loginButton}
                  <ArrowRight size={14} />
                </>
              )}
            </button>
          </form>

          <div className="mt-12 flex justify-center">
             <button 
               onClick={() => setIsRegister(true)}
               className="text-[10px] uppercase font-bold tracking-[0.3em] text-brand-secondary/30 hover:text-brand-primary transition-colors"
             >
                {t.login.noAccount} <span className="text-brand-secondary font-black">{t.login.registerHere}</span>
             </button>
          </div>

          <div className="mt-12 p-8 border border-brand-secondary/10 bg-brand-secondary/5">
             <p className="text-[10px] uppercase font-bold text-brand-secondary/30 tracking-[0.3em] mb-4">{t.login.testCredentials}</p>
             <div className="grid grid-cols-2 gap-4">
                <div>
                   <p className="text-[10px] font-bold text-brand-secondary/60 uppercase mb-1">Admin</p>
                   <p className="text-sm font-serif italic">admin / 1234</p>
                </div>
                <div>
                   <p className="text-[10px] font-bold text-brand-secondary/60 uppercase mb-1">Faller</p>
                   <p className="text-sm font-serif italic">user / 1234</p>
                </div>
             </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
