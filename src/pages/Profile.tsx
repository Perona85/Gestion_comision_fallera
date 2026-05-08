import React, { useState, FormEvent, useEffect } from 'react';
import { User, FallaInfo } from '../types';
import { api } from '../api';
import { useLanguage } from '../contexts/LanguageContext';
import { motion, AnimatePresence } from 'motion/react';
import { UserCircle, Mail, Phone, Calendar, Key, Save, Plus, Trash2, Camera, Clock, CreditCard, Shield, X, Eye, EyeOff } from 'lucide-react';
import Modal from '../components/Modal';

interface Props {
  user: User;
  falla: FallaInfo | null;
  onUpdate: () => void;
}

export default function Profile({ user, falla, onUpdate }: Props) {
  const { t } = useLanguage();
  const [payments, setPayments] = useState<any[]>([]);
  const [isPaymentsModalOpen, setIsPaymentsModalOpen] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'pending' | 'approved'>('all');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const filteredPayments = payments.filter(p => {
    if (paymentFilter === 'all') return true;
    return p.status === paymentFilter;
  });

  const yearlyStats = payments.reduce((acc: any, p: any) => {
    const year = new Date(p.date).getFullYear();
    if (!acc[year]) acc[year] = { paid: 0, pending: 0, total: 0 };
    if (p.status === 'approved') {
      acc[year].paid += p.amount;
    } else if (p.status === 'pending') {
      acc[year].pending += p.amount;
    }
    acc[year].total += p.amount;
    return acc;
  }, {});

  const years = Object.keys(yearlyStats).sort((a, b) => Number(b) - Number(a));

  const isAdmin = user.role_name === 'Administrador';
  const canModifyHonoraryTitles = isAdmin || !!user.can_view_census;

  const exerciseYearRange = falla 
    ? `${new Date(falla.exercise_start_date).getFullYear()}/${new Date(falla.exercise_end_date).getFullYear()}`
    : '';

  const [form, setForm] = useState({
    full_name: user.full_name || '',
    email: user.email || '',
    phone: user.phone || '',
    birth_date: user.birth_date || '',
    avatar: user.avatar || '',
    honorary_title: user.honorary_title || '',
    password: '',
    confirmPassword: ''
  });

  useEffect(() => {
    const fetchPayments = async () => {
      try {
        const data = await api.users.getPayments(user.id);
        setPayments(data);
      } catch (err) {
        console.error(err);
      }
    };
    fetchPayments();
  }, [user.id]);
  
  const [newMember, setNewMember] = useState({
    name: '',
    birth_date: '',
    dni: '',
    relationship: 'child' as 'child' | 'partner' | 'other',
    avatar: '',
    honorary_title: ''
  });
  
  const [loading, setLoading] = useState(false);
  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    type: 'danger' | 'info' | 'prompt';
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    type: 'info',
    title: '',
    message: '',
    onConfirm: () => {}
  });

  const showAlert = (title: string, message: string) => {
    setModalConfig({
      isOpen: true,
      type: 'info',
      title,
      message,
      onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false }))
    });
  };

  const handleUpdateProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (form.password && form.password !== form.confirmPassword) {
      return showAlert('Error', t.users.passwordsDontMatch);
    }
    
    setLoading(true);
    try {
      await api.auth.me.update(form);
      showAlert('OK', t.profile.successUpdate);
      onUpdate();
    } catch (err: any) {
      showAlert('Error', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAddFamilyMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!newMember.name || !newMember.birth_date) {
      return showAlert('Error', t.profile.allFieldsRequired);
    }

    if (newMember.relationship === 'spouse' && !newMember.dni) {
      return showAlert('Error', t.profile.dniRequired);
    }
    
    try {
      await api.auth.me.addFamily(newMember);
      setNewMember({ name: '', birth_date: '', dni: '', relationship: 'child', avatar: '', honorary_title: '' });
      showAlert('OK', t.profile.requestSent);
      onUpdate();
    } catch (err: any) {
      showAlert('Error', err.message);
    }
  };

  const handleRemoveFamilyMember = async (memberId: string) => {
    setModalConfig({
      isOpen: true,
      type: 'danger',
      title: t.profile.removeMember,
      message: t.profile.confirmRemoveMember,
      onConfirm: async () => {
        try {
          await api.auth.me.removeFamily(memberId);
          onUpdate();
          setModalConfig(prev => ({ ...prev, isOpen: false }));
        } catch (err: any) {
          showAlert('Error', err.message);
        }
      }
    });
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setForm({ ...form, avatar: reader.result as string });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleMemberAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setNewMember({ ...newMember, avatar: reader.result as string });
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="space-y-12">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-brand-secondary/10">
        <div>
          <h1 className="text-4xl font-serif italic mb-2 leading-none">{t.profile.title}.</h1>
          <p className="text-brand-secondary/40 dark:text-brand-secondary/60 mt-4 max-w-sm">{t.profile.subtitle}</p>
        </div>
        <div className="flex items-center gap-6">
           <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-widest text-brand-secondary/40 mb-1">{t.dashboard.exercise}</p>
              <p className="font-mono text-xs">{exerciseYearRange}</p>
           </div>
           <div className="w-px h-8 bg-brand-secondary/10" />
           <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-widest text-brand-secondary/40 mb-1">{t.audit.entity}</p>
              <span className={`px-2 py-0.5 text-[9px] font-black uppercase tracking-widest border ${
                user.status === 'active' 
                  ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' 
                  : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
              }`}>
                {user.status === 'active' ? t.common.active : t.profile.pending}
              </span>
           </div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Left Column: Profile Info */}
        <div className="lg:col-span-7 space-y-12">
          <section className="bg-brand-secondary/5 p-8 border border-brand-secondary/5">
            <h2 className="text-2xl font-serif italic mb-8 flex items-center gap-3">
              <UserCircle size={24} className="text-brand-primary" />
              {t.profile.personalInfo}
            </h2>
            
            <form onSubmit={handleUpdateProfile} className="space-y-8">
              <div className="flex flex-col md:flex-row gap-8 items-start">
                <div className="relative group">
                  <div className="w-32 h-32 bg-brand-secondary/10 flex items-center justify-center overflow-hidden border border-brand-secondary/10 group-hover:border-brand-primary transition-all">
                    {form.avatar ? (
                      <img src={form.avatar} alt="Avatar" className="w-full h-full object-cover" />
                    ) : (
                      <UserCircle size={48} className="text-brand-secondary/20" />
                    )}
                  </div>
                  <label className="absolute -bottom-2 -right-2 p-2 bg-brand-secondary text-brand-bg rounded-full cursor-pointer hover:bg-brand-primary transition-colors shadow-lg">
                    <Camera size={16} />
                    <input type="file" className="hidden" accept="image/*" onChange={handleAvatarChange} />
                  </label>
                </div>
                
                <div className="flex-1 w-full space-y-6">
                  <div className="group">
                    <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors italic">{t.users.table.member}</label>
                    <input 
                      className="w-full px-0 py-3 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-serif italic text-xl" 
                      value={form.full_name} 
                      onChange={e => setForm({...form, full_name: e.target.value})} 
                    />
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="group">
                      <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors italic">{t.common.email}</label>
                      <div className="flex items-center gap-3 border-b border-brand-secondary/10 focus-within:border-brand-primary transition-all">
                        <Mail size={14} className="text-brand-secondary/20" />
                        <input 
                          type="email"
                          className="w-full py-3 bg-transparent outline-none font-mono text-sm" 
                          value={form.email} 
                          onChange={e => setForm({...form, email: e.target.value})} 
                        />
                      </div>
                    </div>
                    
                    <div className="group">
                      <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">{t.common.phone}</label>
                      <div className="flex items-center gap-3 border-b border-brand-secondary/10 focus-within:border-brand-primary transition-all">
                        <Phone size={14} className="text-brand-secondary/20" />
                        <input 
                          className="w-full py-3 bg-transparent outline-none font-mono text-sm" 
                          value={form.phone} 
                          onChange={e => setForm({...form, phone: e.target.value})} 
                        />
                      </div>
                    </div>
                  </div>

                  <div className="group">
                    <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">{t.extraCharges.familyBonus}</label>
                    <div className="flex items-center gap-3 border-b border-brand-secondary/10 focus-within:border-brand-primary transition-all">
                      <Calendar size={14} className="text-brand-secondary/20" />
                      <input 
                        type="date"
                        className="w-full py-3 bg-transparent outline-none font-mono text-sm" 
                        value={form.birth_date} 
                        onChange={e => setForm({...form, birth_date: e.target.value})} 
                      />
                    </div>
                  </div>

                  {canModifyHonoraryTitles && (
                    <div className="group">
                      <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">{t.users.honoraryTitle}</label>
                      <div className="flex items-center gap-3 border-b border-brand-secondary/10 focus-within:border-brand-primary transition-all">
                        <Shield size={14} className="text-brand-secondary/20" />
                        <select 
                          className="w-full py-3 bg-transparent outline-none font-serif italic text-lg" 
                          value={form.honorary_title} 
                          onChange={e => setForm({...form, honorary_title: e.target.value})} 
                        >
                          <option value="">Cap títol</option>
                          <option value="Fallera Major">Fallera Major</option>
                          <option value="Fallera Major Infantil">Fallera Major Infantil</option>
                          <option value="President">President</option>
                          <option value="President Infantil">President Infantil</option>
                          <option value="Altres">Altres</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-8 border-t border-brand-secondary/5">
                <h3 className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-[0.2em] mb-8">{t.profile.security}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="group">
                    <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">{t.profile.newPassword || 'Nueva Contraseña'}</label>
                    <div className="flex items-center gap-3 border-b border-brand-secondary/10 focus-within:border-brand-primary transition-all relative">
                      <Key size={14} className="text-brand-secondary/20" />
                      <input 
                        type={showPassword ? "text" : "password"}
                        className="w-full py-3 bg-transparent outline-none font-sans text-sm pr-10" 
                        placeholder="••••••••"
                        value={form.password}
                        autoComplete="new-password"
                        onChange={e => setForm({...form, password: e.target.value})} 
                      />
                      <button 
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-0 top-1/2 -translate-y-1/2 text-brand-secondary/20 hover:text-brand-primary transition-colors"
                      >
                        {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>
                  <div className="group">
                    <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">{t.profile.confirmPassword || 'Confirmar Contraseña'}</label>
                    <div className="flex items-center gap-3 border-b border-brand-secondary/10 focus-within:border-brand-primary transition-all relative">
                      <Key size={14} className="text-brand-secondary/20" />
                      <input 
                        type={showConfirmPassword ? "text" : "password"}
                        className="w-full py-3 bg-transparent outline-none font-sans text-sm pr-10" 
                        placeholder="••••••••"
                        value={form.confirmPassword}
                        autoComplete="new-password"
                        onChange={e => setForm({...form, confirmPassword: e.target.value})} 
                      />
                      <button 
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-0 top-1/2 -translate-y-1/2 text-brand-secondary/20 hover:text-brand-primary transition-colors"
                      >
                        {showConfirmPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-4">
                <button 
                   disabled={loading}
                  className="flex items-center gap-3 px-8 py-4 bg-brand-secondary text-brand-bg hover:bg-brand-primary transition-all text-[10px] uppercase font-black tracking-widest disabled:opacity-50"
                >
                  <Save size={16} />
                  {t.profile.saveProfile}
                </button>
              </div>
            </form>
          </section>

          {/* Payment History Section */}
          <section className="bg-brand-secondary/5 p-8 border border-brand-secondary/5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <h2 className="text-2xl font-serif italic mb-2 flex items-center gap-3">
                  <CreditCard size={24} className="text-brand-primary" />
                  {t.profile.paymentHistory}
                </h2>
                <p className="text-brand-secondary/40 text-[10px] uppercase tracking-widest font-bold italic">
                  {payments.filter(p => p.status === 'pending').length} {t.dashboard.myPendingPaymentsSubtitle.split(' ')[1]} {t.profile.pending.toLowerCase()}
                </p>
              </div>
              <button 
                onClick={() => setIsPaymentsModalOpen(true)}
                className="flex items-center justify-center gap-3 px-8 py-4 bg-brand-secondary text-brand-bg hover:bg-brand-primary transition-all text-[10px] uppercase font-black tracking-widest shadow-lg shadow-brand-primary/10"
              >
                <Clock size={16} />
                {t.profile.viewPayments || 'Ver Historial Detallado'}
              </button>
            </div>
          </section>

          {/* Payments Modal */}
          <AnimatePresence>
            {isPaymentsModalOpen && (
              <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setIsPaymentsModalOpen(false)}
                  className="fixed inset-0 bg-brand-bg/95 backdrop-blur-md"
                />
                
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 20 }}
                  className="relative w-full max-w-5xl h-[90vh] bg-brand-bg border border-brand-secondary/10 flex flex-col shadow-2xl overflow-hidden"
                >
                  <header className="p-4 md:p-8 border-b border-brand-secondary/10 flex items-center justify-between shrink-0 bg-brand-surface/50">
                    <div>
                      <h2 className="text-2xl md:text-3xl font-serif italic flex items-center gap-2 md:gap-3">
                        <CreditCard className="text-brand-primary" size={24} />
                        {t.profile.paymentHistory}
                      </h2>
                      <p className="text-[8px] md:text-[10px] uppercase tracking-[0.2em] font-bold text-brand-secondary/40 mt-1">{user.full_name || user.username}</p>
                    </div>
                    <button 
                      onClick={() => setIsPaymentsModalOpen(false)}
                      className="w-10 h-10 md:w-12 md:h-12 flex items-center justify-center border border-brand-secondary/10 hover:border-brand-primary transition-all text-brand-secondary/30 hover:text-brand-primary"
                    >
                      <X size={20} />
                    </button>
                  </header>

                  <div className="flex-1 overflow-y-auto custom-scrollbar p-4 md:p-8">
                    {/* Totals by Year */}
                    <div className="mb-8 md:mb-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
                      {years.map(year => (
                        <div key={year} className="p-5 md:p-6 bg-brand-secondary/[0.03] border border-brand-secondary/5 relative overflow-hidden group">
                          <div className="absolute -top-4 -right-4 font-serif italic text-5xl md:text-6xl text-brand-secondary/[0.03] select-none group-hover:text-brand-primary/5 transition-colors">{year}</div>
                          <div className="relative z-10">
                            <h4 className="text-[10px] uppercase font-black tracking-widest text-brand-secondary/20 mb-4">{year}</h4>
                            <div className="space-y-4">
                              <div className="flex justify-between items-end">
                                <span className="text-[10px] font-bold text-brand-secondary/40 uppercase">{t.profile.approved}</span>
                                <span className="font-mono text-base md:text-lg font-bold text-emerald-600">
                                  {yearlyStats[year].paid.toLocaleString(undefined, { minimumFractionDigits: 2 })}€
                                </span>
                              </div>
                              <div className="flex justify-between items-end">
                                <span className="text-[10px] font-bold text-brand-secondary/40 uppercase">{t.profile.pending}</span>
                                <span className="font-mono text-base md:text-lg font-bold text-amber-500">
                                  {yearlyStats[year].pending.toLocaleString(undefined, { minimumFractionDigits: 2 })}€
                                </span>
                              </div>
                              <div className="pt-4 border-t border-brand-secondary/5 flex justify-between items-end">
                                <span className="text-[10px] font-black uppercase tracking-widest">{t.shop.total}</span>
                                <span className="font-serif italic text-lg md:text-xl">
                                  {yearlyStats[year].total.toLocaleString(undefined, { minimumFractionDigits: 2 })}€
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Filter and List */}
                    <div className="space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-brand-secondary/10 pb-4 gap-4">
                        <h3 className="text-xs md:text-sm font-black uppercase tracking-widest text-brand-secondary/30">{t.finance.filters.all}</h3>
                        <div className="flex gap-2 overflow-x-auto pb-2 sm:pb-0 scrollbar-none">
                          {(['all', 'pending', 'approved'] as const).map(filter => (
                            <button
                              key={filter}
                              onClick={() => setPaymentFilter(filter)}
                              className={`px-3 md:px-4 py-1.5 text-[8px] md:text-[9px] font-black uppercase tracking-widest transition-all border whitespace-nowrap ${
                                paymentFilter === filter 
                                ? 'bg-brand-secondary text-brand-bg border-brand-secondary' 
                                : 'bg-transparent text-brand-secondary/40 border-brand-secondary/10 hover:border-brand-primary'
                              }`}
                            >
                              {filter === 'all' ? t.common.all : filter === 'pending' ? t.profile.pending : t.profile.approved}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Desktop View */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full">
                          <thead>
                            <tr className="text-left">
                              <th className="py-4 text-[10px] font-black uppercase tracking-widest text-brand-secondary/40">{t.profile.date}</th>
                              <th className="py-4 text-[10px] font-black uppercase tracking-widest text-brand-secondary/40">{t.profile.concept}</th>
                              <th className="py-4 text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 text-right">{t.profile.amount}</th>
                              <th className="py-4 text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 text-right">{t.profile.status}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-brand-secondary/5">
                            {filteredPayments.length === 0 ? (
                              <tr>
                                <td colSpan={4} className="py-12 text-center text-sm text-brand-secondary/20 italic">
                                  {t.profile.noPayments}
                                </td>
                              </tr>
                            ) : (
                              filteredPayments.map((p) => (
                                <tr key={`${p.origin}-${p.id}-${p.status}`} className="group hover:bg-brand-secondary/[0.02] transition-colors">
                                  <td className="py-4 font-mono text-[10px] text-brand-secondary/40">
                                    {new Date(p.date).toLocaleDateString()}
                                  </td>
                                  <td className="py-4">
                                    <p className="text-sm font-serif italic group-hover:text-brand-primary transition-colors">{p.description || p.category_name}</p>
                                    <p className="text-[9px] uppercase tracking-widest text-brand-secondary/20">{p.category_name} • {new Date(p.date).getFullYear()}</p>
                                  </td>
                                  <td className="py-4 text-right font-mono text-sm font-bold">
                                    {p.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}€
                                  </td>
                                  <td className="py-4 text-right">
                                    <span className={`px-3 py-1 text-[8px] font-black uppercase tracking-widest border border-current transition-all ${
                                      p.status === 'approved' 
                                        ? 'text-emerald-500 bg-emerald-500/5' 
                                        : p.status === 'pending'
                                        ? 'text-amber-500 bg-amber-500/5'
                                        : 'text-rose-500 bg-rose-500/5'
                                    }`}>
                                      {p.status === 'approved' ? t.profile.approved : t.profile.pending}
                                    </span>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile View */}
                      <div className="md:hidden space-y-4">
                        {filteredPayments.length === 0 ? (
                          <div className="py-12 text-center text-sm text-brand-secondary/20 italic">
                            {t.profile.noPayments}
                          </div>
                        ) : (
                          filteredPayments.map((p) => (
                            <div key={`${p.origin}-${p.id}-${p.status}-mobile`} className="p-5 bg-brand-secondary/[0.02] border border-brand-secondary/5 space-y-4">
                              <div className="flex justify-between items-start gap-4">
                                <div className="flex-1">
                                  <p className="text-[10px] font-mono text-brand-secondary/30 mb-1">{new Date(p.date).toLocaleDateString()}</p>
                                  <p className="font-serif italic text-lg leading-tight text-brand-secondary/80">{p.description || p.category_name}</p>
                                  <p className="text-[9px] uppercase font-bold tracking-widest text-brand-secondary/20 mt-2">{p.category_name} • {new Date(p.date).getFullYear()}</p>
                                </div>
                                <span className={`shrink-0 px-2.5 py-1 text-[8px] font-black uppercase tracking-widest border border-current ${
                                  p.status === 'approved' 
                                    ? 'text-emerald-500 bg-emerald-500/5' 
                                    : p.status === 'pending'
                                    ? 'text-amber-500 bg-amber-500/5'
                                    : 'text-rose-500 bg-rose-500/5'
                                }`}>
                                  {p.status === 'approved' ? t.profile.approved : t.profile.pending}
                                </span>
                              </div>
                              <div className="pt-4 border-t border-brand-secondary/5 flex justify-between items-end">
                                <span className="text-[9px] font-black uppercase tracking-widest text-brand-secondary/20">{t.profile.amount}</span>
                                <span className="font-mono text-xl font-bold">
                                  {p.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}€
                                </span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </div>

        {/* Right Column: Family */}
        <div className="lg:col-span-5 space-y-8">
          <section className="bg-brand-secondary/5 p-4 md:p-8 border border-brand-secondary/5">
            <h2 className="text-xl md:text-2xl font-serif italic mb-2 flex items-center gap-3">
              <Plus size={24} className="text-brand-primary" />
              {t.profile.myFamily}
            </h2>
            <p className="text-brand-secondary/40 text-[9px] md:text-[10px] uppercase tracking-widest font-bold mb-8 italic">{t.profile.pendingApproval}</p>
            
            <div className="space-y-4 mb-8 md:mb-12">
              <AnimatePresence mode='popLayout'>
                {Array.isArray(user.family_members) && user.family_members.length > 0 ? (
                  user.family_members.map((member) => (
                    <motion.div 
                      key={member.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className="p-4 bg-brand-bg border border-brand-secondary/5 group hover:border-brand-primary/20 transition-all shadow-sm"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                          <div className="relative group/member-avatar shadow-sm shrink-0">
                             <div className="w-12 h-12 bg-brand-secondary/5 flex items-center justify-center overflow-hidden border border-brand-secondary/10 group-hover/member-avatar:border-brand-primary transition-all">
                                {member.avatar ? (
                                  <img src={member.avatar} alt={member.name} className="w-full h-full object-cover" />
                                ) : (
                                  <UserCircle size={24} className="text-brand-secondary/20" />
                                )}
                             </div>
                             <div className={`absolute -top-1 -left-1 w-3 h-3 rounded-full border-2 border-brand-bg ${member.status === 'approved' ? 'bg-emerald-500' : member.status === 'rejected' ? 'bg-rose-500' : 'bg-amber-500 animate-pulse'}`} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                              <p className="font-serif italic text-base md:text-lg leading-none truncate">{member.name}</p>
                              {member.linked_user_id && (
                                <span className="text-[7px] font-black uppercase tracking-[0.2em] bg-brand-primary text-brand-bg px-1.5 py-0.5 rounded-full shrink-0">{t.profile.linked}</span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-y-1 gap-x-2 text-[8px] md:text-[9px] font-bold text-brand-secondary/40 uppercase tracking-widest">
                              <span className="font-mono">{new Date(member.birth_date).toLocaleDateString()}</span>
                              <span className="w-1 h-1 bg-brand-secondary/10 rounded-full shrink-0" />
                              <span className="truncate">{member.relationship === 'child' ? t.users.child : t.users.spouse}</span>
                              {member.honorary_title && (
                                <>
                                  <span className="w-1 h-1 bg-brand-primary rounded-full mx-1 shrink-0" />
                                  <span className="text-brand-primary truncate">{member.honorary_title}</span>
                                </>
                              )}
                            </div>
                            {member.status === 'rejected' && member.rejection_note && (
                              <p className="text-[8px] text-rose-500 font-bold mt-1 uppercase tracking-wider">{t.profile.rejectionNote.replace('{note}', member.rejection_note)}</p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 pt-3 sm:pt-0 border-t sm:border-none border-brand-secondary/5">
                          <div className="flex items-center gap-2">
                            {member.status === 'pending' && (
                              <div className="flex items-center gap-1.5 px-2 py-1 bg-amber-500/10 text-amber-600 text-[8px] font-black uppercase tracking-tighter rounded">
                                <Clock size={10} />
                                {t.profile.pending}
                              </div>
                            )}
                            {member.status === 'approved' && (
                               <div className="px-2 py-1 bg-emerald-500/10 text-emerald-600 text-[8px] font-black uppercase tracking-tighter rounded">
                                   {t.profile.approved}
                               </div>
                            )}
                            {member.status === 'rejected' && (
                               <div className="px-2 py-1 bg-rose-500/10 text-rose-600 text-[8px] font-black uppercase tracking-tighter rounded">
                                   {t.census.reject}
                               </div>
                            )}
                          </div>
                          {!member.linked_user_id && (
                            <button 
                              onClick={() => handleRemoveFamilyMember(member.id)}
                              className="p-1.5 text-brand-secondary/10 hover:text-rose-500 transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  ))
                ) : (
                  <p className="text-center py-8 text-brand-secondary/20 font-serif italic">{t.profile.noFamily}</p>
                )}
              </AnimatePresence>
            </div>

            <div className="pt-8 border-t border-brand-secondary/10">
              <h3 className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-[0.2em] mb-8 italic">{t.profile.addFamily}</h3>
              <form onSubmit={handleAddFamilyMember} className="space-y-8">
                <div className="flex flex-col sm:flex-row gap-8 items-start">
                   <div className="relative group/new-avatar shrink-0 mx-auto sm:mx-0">
                      <div className="w-24 h-24 bg-brand-secondary/5 flex items-center justify-center overflow-hidden border border-brand-secondary/10 group-hover/new-avatar:border-brand-primary transition-all">
                        {newMember.avatar ? (
                          <img src={newMember.avatar} alt="New Member" className="w-full h-full object-cover" />
                        ) : (
                          <UserCircle size={40} className="text-brand-secondary/20" />
                        )}
                      </div>
                      <label className="absolute -bottom-2 -right-2 p-2 bg-brand-secondary text-brand-bg rounded-full cursor-pointer hover:bg-brand-primary transition-colors shadow-lg">
                        <Camera size={14} />
                        <input type="file" className="hidden" accept="image/*" onChange={handleMemberAvatarChange} />
                      </label>
                   </div>
                   
                   <div className="flex-1 w-full space-y-8">
                      <div className="group">
                        <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors italic">{t.sidebar.census}</label>
                        <input 
                          className="w-full px-0 py-3 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-serif italic text-lg md:text-xl" 
                          value={newMember.name} 
                          placeholder="Nom del familiar"
                          onChange={e => setNewMember({...newMember, name: e.target.value})} 
                        />
                      </div>
                      
                      {canModifyHonoraryTitles && (
                        <div className="group">
                          <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors italic">{t.users.honoraryTitle}</label>
                          <select 
                            className="w-full px-0 py-3 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-serif italic text-lg"
                            value={newMember.honorary_title}
                            onChange={e => setNewMember({...newMember, honorary_title: e.target.value})}
                          >
                            <option value="">Cap títol</option>
                            <option value="Fallera Major">Fallera Major</option>
                            <option value="Fallera Major Infantil">Fallera Major Infantil</option>
                            <option value="President">President</option>
                            <option value="President Infantil">President Infantil</option>
                            <option value="Altres">Altres</option>
                          </select>
                        </div>
                      )}
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="group">
                          <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">{t.extraCharges.familyBonus}</label>
                          <input 
                            type="date"
                            className="w-full px-0 py-3 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-sm" 
                            value={newMember.birth_date} 
                            onChange={e => setNewMember({...newMember, birth_date: e.target.value})} 
                          />
                        </div>
                        <div className="group">
                          <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors italic">{t.users.relationship}</label>
                          <select 
                            className="w-full px-0 py-3 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all text-[10px] uppercase font-bold tracking-widest h-[42px]"
                            value={newMember.relationship}
                            onChange={e => setNewMember({...newMember, relationship: e.target.value as any})}
                          >
                            <option value="child">{t.users.child}</option>
                            <option value="spouse">{t.users.spouse}</option>
                          </select>
                        </div>
                      </div>

                      {newMember.relationship === 'spouse' && (
                        <div className="group">
                          <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">DNI</label>
                          <input 
                            className="w-full px-0 py-3 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-sm uppercase" 
                            value={newMember.dni}
                            placeholder="12345678X"
                            onChange={e => setNewMember({...newMember, dni: e.target.value})} 
                          />
                        </div>
                      )}
                   </div>
                </div>

                <button 
                  type="submit"
                  className="w-full flex items-center justify-center gap-3 px-8 py-5 bg-brand-secondary/10 text-brand-secondary hover:bg-brand-secondary hover:text-brand-bg transition-all text-[10px] uppercase font-black tracking-widest shadow-xl shadow-brand-secondary/5"
                >
                  <Plus size={16} />
                  {t.profile.requestAdd}
                </button>
              </form>
            </div>
          </section>
        </div>
      </div>

      <Modal 
        {...modalConfig} 
        onClose={() => setModalConfig(prev => ({ ...prev, isOpen: false }))} 
      />
    </div>
  );
}
