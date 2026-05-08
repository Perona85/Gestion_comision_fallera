import { useState, useEffect, type ReactNode } from 'react';
import { api } from '../api';
import { CensusFamily, CensusMember, User } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { Users, User as UserIcon, Baby, Home, Search, Filter, CreditCard, X, Clock, CheckCircle, XCircle, Trash2 } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import Modal from '../components/Modal';

export default function Census({ user }: { user: User }) {
  const [census, setCensus] = useState<CensusFamily[]>([]);
  const [pendingFamily, setPendingFamily] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'families' | 'adults' | 'children' | 'pending'>('families');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUserPayments, setSelectedUserPayments] = useState<{id: number, name: string, payments: any[]} | null>(null);
  const [selectedPaymentIds, setSelectedPaymentIds] = useState<string[]>([]);
  const [rejectionModal, setRejectionModal] = useState<{userId: number, memberId: string} | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    type: 'danger' | 'info' | 'prompt';
    title: string;
    message: ReactNode;
    onConfirm: () => void;
  }>({
    isOpen: false,
    type: 'info',
    title: '',
    message: '',
    onConfirm: () => {}
  });
  
  const { t } = useLanguage();

  useEffect(() => {
    fetchCensus();
    if (user.role_name === 'Administrador' || user.can_view_census === 1) {
      fetchPendingRequests();
    }
  }, []);

  const fetchPendingRequests = async () => {
    try {
      const data = await api.admin.pendingFamily();
      setPendingFamily(data);
    } catch (e) {
      console.error(e);
    }
  };

  const handleVerifyFamily = async (userId: number, memberId: string, status: 'approved' | 'rejected', note?: string) => {
    try {
      await api.admin.verifyFamily({ userId, memberId, status, note });
      fetchPendingRequests();
      fetchCensus();
      setRejectionModal(null);
      setRejectionReason('');
    } catch (e) {
      console.error(e);
    }
  };

  const handleVerifyQuota = (userId: number, year: number, month: number, amount: number, userName: string, status: 'paid' | 'exempt' = 'paid') => {
    const monthName = t.verification.months[month - 1];
    setModalConfig({
        isOpen: true,
        type: status === 'exempt' ? 'danger' : 'info',
        title: status === 'exempt' ? 'Eximir Cuota' : t.verification.confirmTitle,
        message: status === 'exempt' 
            ? `¿Estás seguro de que deseas eximir la cuota de ${month}/${year} para ${userName}?`
            : t.verification.confirmMessage
                .replace('{month}', monthName)
                .replace('{name}', userName)
                .replace('{amount}', amount.toString()),
        onConfirm: async () => {
            try {
                await api.quotas.verify({ user_id: userId, year, month, amount, status });
                setModalConfig(prev => ({ ...prev, isOpen: false }));
                // Refresh payments
                if (selectedUserPayments) {
                    const data = await api.users.getPayments(userId);
                    setSelectedUserPayments({ ...selectedUserPayments, payments: data });
                }
            } catch (e) {
                console.error(e);
            }
        }
    });
  };

  const handleUnverifyQuota = (userId: number, year: number, month: number) => {
    const monthName = t.verification.months[month - 1];
    setModalConfig({
        isOpen: true,
        type: 'danger',
        title: t.verification.unverifyTitle,
        message: t.verification.unverifyMessage.replace('{month}', monthName),
        onConfirm: async () => {
            try {
                await api.quotas.unverify({ user_id: userId, year, month });
                setModalConfig(prev => ({ ...prev, isOpen: false }));
                // Refresh payments
                if (selectedUserPayments) {
                    const data = await api.users.getPayments(userId);
                    setSelectedUserPayments({ ...selectedUserPayments, payments: data });
                }
            } catch (e: any) {
                setModalConfig({
                    isOpen: true,
                    type: 'danger',
                    title: 'Error',
                    message: e.message || 'Error al desverificar',
                    onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false }))
                });
            }
        }
    });
  };

  const handleUnverifyTransaction = async (userId: number, transactionId: number) => {
    try {
      await api.transactions.unverify(transactionId);
      // Refresh payments
      if (selectedUserPayments) {
        const data = await api.users.getPayments(userId);
        setSelectedUserPayments({ ...selectedUserPayments, payments: data });
      }
    } catch (e: any) {
      setModalConfig({
        isOpen: true,
        type: 'danger',
        title: 'Error',
        message: e.message || 'Error al desverificar canvi',
        onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false }))
      });
    }
  };

  const handleDeleteTransaction = (id: number, userId: number) => {
    setModalConfig({
      isOpen: true,
      type: 'danger',
      title: t.users.deleteChargeTitle,
      message: t.users.deleteChargeMessage,
      onConfirm: async () => {
        try {
          await api.transactions.delete(id);
          setModalConfig(prev => ({ ...prev, isOpen: false }));
          // Refresh payments
          if (selectedUserPayments) {
            const data = await api.users.getPayments(userId);
            setSelectedUserPayments({ ...selectedUserPayments, payments: data });
          }
        } catch (e: any) {
          setModalConfig({
            isOpen: true,
            type: 'danger',
            title: 'Error',
            message: e.message || 'Error al eliminar',
            onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false }))
          });
        }
      }
    });
  };

  const handleApproveCharge = async (id: number) => {
    try {
      await api.charges.approve(id);
      if (selectedUserPayments) {
        const data = await api.users.getPayments(selectedUserPayments.id);
        setSelectedUserPayments({ ...selectedUserPayments, payments: data });
      }
      fetchCensus();
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleDeleteExtraCharge = (id: number, userId: number) => {
    setModalConfig({
      isOpen: true,
      type: 'danger',
      title: t.users.deleteChargeTitle,
      message: t.users.deleteChargeMessage,
      onConfirm: async () => {
        try {
          await api.charges.delete(id);
          setModalConfig(prev => ({ ...prev, isOpen: false }));
          // Refresh payments
          if (selectedUserPayments) {
            const data = await api.users.getPayments(userId);
            setSelectedUserPayments({ ...selectedUserPayments, payments: data });
          }
        } catch (e: any) {
          setModalConfig({
            isOpen: true,
            type: 'danger',
            title: 'Error',
            message: e.message || 'Error al eliminar cargo',
            onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false }))
          });
        }
      }
    });
  };

  const isWithin48h = (verifiedAt: string | null) => {
    if (!verifiedAt) return false;
    const verifiedDate = new Date(verifiedAt);
    const now = new Date();
    const diffHours = (now.getTime() - verifiedDate.getTime()) / (1000 * 60 * 60);
    return diffHours <= 48;
  };

  const fetchPayments = async (member: CensusMember) => {
    if (!member.isRegistered || !member.id.startsWith('user_')) return;
    const userId = Number(member.id.split('_')[1]);
    try {
      const data = await api.users.getPayments(userId);
      setSelectedUserPayments({ id: userId, name: member.name, payments: data });
    } catch (e) {
      console.error(e);
    }
  };

  const fetchCensus = async () => {
    try {
      const data = await api.census.list();
      setCensus(data);
    } catch (e) {
      console.error('Error fetching census:', e);
    } finally {
      setLoading(false);
    }
  };

  // Get unique members by ID to avoid double counting if a registered user is linked in another's family unit
  const uniqueMembersMap = new Map<string, CensusMember & { headAvatar?: string | null, headName?: string }>();
  census.forEach(f => {
    f.members.forEach(m => {
      // If already registered and we see them again, prefer the one that is registered (head of its own unit or linked)
      if (!uniqueMembersMap.has(m.id) || m.isRegistered) {
        uniqueMembersMap.set(m.id, { ...m, headAvatar: f.headAvatar, headName: f.headName });
      }
    });
  });

  const allMembers = Array.from(uniqueMembersMap.values());
  
  const filteredMembers = allMembers.filter(m => 
    (m.name || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const adults = filteredMembers.filter(m => m.isAdult);
  const children = filteredMembers.filter(m => !m.isAdult);

  const filteredFamilies = census.filter(f => 
    (f.headName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    f.members.some(m => (m.name || '').toLowerCase().includes(searchTerm.toLowerCase()))
  );

  if (loading) return null;

  return (
    <div className="max-w-7xl mx-auto">
      <header className="mb-16">
        <h2 className="text-3xl font-serif italic text-brand-secondary mb-4">{t.census.title}</h2>
        <p className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-[0.3em]">{t.census.subtitle}</p>
      </header>

      <div className="grid lg:grid-cols-12 gap-12">
        {/* Sidebar / Filters */}
        <aside className="lg:col-span-3 space-y-12">
          <div className="space-y-4">
            <p className="micro-label">{t.census.searchLabel}</p>
            <div className="relative group">
              <Search className="absolute left-0 top-1/2 -translate-y-1/2 text-brand-secondary/20 group-focus-within:text-brand-primary transition-colors" size={18} />
              <input 
                type="text" 
                placeholder={t.census.searchPlaceholder} 
                className="w-full bg-transparent border-b border-brand-secondary/10 py-3 pl-8 outline-none focus:border-brand-primary font-serif italic text-lg transition-all"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          <nav className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
            <p className="micro-label mb-4 col-span-full">{t.census.views}</p>
            <button 
              onClick={() => setActiveTab('families')}
              className={`w-full flex items-center justify-between p-4 rounded-lg transition-all ${activeTab === 'families' ? 'bg-brand-primary text-brand-bg shadow-xl shadow-brand-primary/20' : 'hover:bg-brand-secondary/5 text-brand-secondary/60'}`}
            >
              <div className="flex items-center gap-3">
                <Home size={18} />
                <span className="text-[10px] font-black uppercase tracking-widest text-inherit">{t.census.familyUnits}</span>
              </div>
              <span className="text-[10px] opacity-60 font-mono">{census.length}</span>
            </button>
            <button 
              onClick={() => setActiveTab('adults')}
              className={`w-full flex items-center justify-between p-4 rounded-lg transition-all ${activeTab === 'adults' ? 'bg-brand-primary text-brand-bg shadow-xl shadow-brand-primary/20' : 'hover:bg-brand-secondary/5 text-brand-secondary/60'}`}
            >
              <div className="flex items-center gap-3">
                <UserIcon size={18} />
                <span className="text-[10px] font-black uppercase tracking-widest text-inherit">{t.census.adultFalleros}</span>
              </div>
              <span className="text-[10px] opacity-60 font-mono">{allMembers.filter(m => m.isAdult).length}</span>
            </button>
            <button 
              onClick={() => setActiveTab('children')}
              className={`w-full flex items-center justify-between p-4 rounded-lg transition-all ${activeTab === 'children' ? 'bg-brand-primary text-brand-bg shadow-xl shadow-brand-primary/20' : 'hover:bg-brand-secondary/5 text-brand-secondary/60'}`}
            >
              <div className="flex items-center gap-3">
                <Baby size={18} />
                <span className="text-[10px] font-black uppercase tracking-widest text-inherit">{t.census.childFalleros}</span>
              </div>
              <span className="text-[10px] opacity-60 font-mono">{allMembers.filter(m => !m.isAdult).length}</span>
            </button>
            {(user.role_name === 'Administrador' || user.can_view_census === 1) && (
              <button 
                onClick={() => setActiveTab('pending')}
                className={`w-full flex items-center justify-between p-4 rounded-lg transition-all ${activeTab === 'pending' ? 'bg-brand-primary text-brand-bg shadow-xl shadow-brand-primary/20' : 'hover:bg-brand-secondary/5 text-brand-secondary/60'}`}
              >
                <div className="flex items-center gap-2 sm:gap-3">
                  <Clock size={18} />
                  <span className="text-[10px] font-black uppercase tracking-widest text-inherit leading-tight">{t.census.pendingRequests}</span>
                </div>
                <span className="bg-brand-secondary text-brand-bg px-1.5 py-0.5 rounded text-[8px] font-black font-mono">
                  {pendingFamily.length}
                </span>
              </button>
            )}
          </nav>
        </aside>

        {/* List */}
        <main className="lg:col-span-9">
          <AnimatePresence mode="wait">
            {activeTab === 'families' ? (
              <motion.div 
                key="families"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="grid md:grid-cols-2 gap-8"
              >
                {filteredFamilies.map((fam, idx) => (
                  <div key={`${fam.userId || 'fam'}-${idx}`} className="glass-card p-8 group">
                    <div className="flex items-center justify-between mb-8 pb-4 border-b border-brand-secondary/5">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-full bg-brand-secondary/5 flex items-center justify-center overflow-hidden border border-brand-secondary/10">
                          {fam.headAvatar ? (
                            <img src={fam.headAvatar} alt={fam.headName} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-xl font-serif italic text-brand-secondary/40 font-bold">
                              {(fam.headName || '?').charAt(0).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div>
                          <p className="text-[8px] font-bold text-brand-primary uppercase tracking-[0.3em] mb-1">{t.census.familyUnits}</p>
                          <h4 className="text-xl font-serif italic text-brand-secondary">{fam.headName}</h4>
                        </div>
                      </div>
                      <Home className="text-brand-secondary/10 group-hover:text-brand-primary/20 transition-colors" size={24} />
                    </div>
                    
                    <div className="space-y-4">
                      {fam.members.map((member, idx) => (
                        <div key={`${member.id || 'mem'}-${idx}`} className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="relative">
                               <div className="w-8 h-8 rounded-full bg-brand-secondary/5 flex items-center justify-center overflow-hidden border border-brand-secondary/10">
                                  {member.avatar ? (
                                    <img src={member.avatar} alt={member.name} className="w-full h-full object-cover" />
                                  ) : (
                                    <span className="text-[10px] font-serif italic text-brand-secondary/40 font-bold">
                                       {(member.name || '?').charAt(0).toUpperCase()}
                                     </span>
                                  )}
                               </div>
                               <div className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-brand-bg ${member.isRegistered ? 'bg-brand-primary' : 'bg-brand-secondary/20'}`} />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <p className={`text-sm ${member.isRegistered ? 'font-bold' : 'font-serif italic'} text-brand-secondary/80`}>{member.name}</p>
                                {member.honorary_title && (
                                  <span className="px-1.5 py-0.5 bg-brand-primary text-brand-bg text-[8px] font-black uppercase tracking-widest leading-none">
                                    {member.honorary_title}
                                  </span>
                                )}
                              </div>
                              <p className="text-[8px] font-bold text-brand-secondary/40 uppercase tracking-widest">{member.relationship}</p>
                            </div>
                          </div>
                          <div className="text-right flex items-center gap-4">
                             <div>
                               <p className="text-[9px] font-mono text-brand-secondary/40">{member.age !== null ? `${member.age} ${t.census.years}` : '-'}</p>
                               <p className={`text-[7px] font-black uppercase tracking-widest ${member.isAdult ? 'text-indigo-500' : 'text-emerald-500'}`}>
                                 {member.isAdult ? t.census.adult : t.census.child}
                               </p>
                             </div>
                             {(user.role_name === 'Administrador' || user.can_verify_quotas === 1 || user.can_manage_charges === 1) && member.isRegistered && (
                               <button 
                                 onClick={() => fetchPayments(member)}
                                 className="p-2 text-brand-secondary/20 hover:text-brand-primary transition-colors"
                               >
                                 <CreditCard size={14} />
                               </button>
                             )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </motion.div>
            ) : activeTab === 'pending' ? (
              <motion.div 
                key="pending"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="grid md:grid-cols-2 gap-8"
              >
                {pendingFamily.length === 0 ? (
                  <div className="md:col-span-2 glass-card p-12 text-center text-brand-secondary/30 italic font-serif">
                    No hay solicitudes pendientes.
                  </div>
                ) : (
                  pendingFamily.map((req, idx) => (
                    <div key={`${req.userId || 'u'}-${req.member.id || 'm'}-${idx}`} className="glass-card p-8 group">
                      <div className="flex items-center justify-between mb-8 pb-4 border-b border-brand-secondary/5">
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 rounded-full bg-brand-secondary/5 flex items-center justify-center overflow-hidden border border-brand-secondary/10">
                            {req.userAvatar ? (
                              <img src={req.userAvatar} alt={req.userName} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-lg font-serif italic text-brand-secondary/40 font-bold">
                                {(req.userName || '?').charAt(0).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div>
                            <p className="text-[8px] font-bold text-brand-primary uppercase tracking-[0.3em] mb-1">{t.census.pendingRequests}</p>
                            <h4 className="text-xl font-serif italic text-brand-secondary line-clamp-1">{req.userName}</h4>
                          </div>
                        </div>
                        <Clock className="text-brand-secondary/10 group-hover:text-brand-primary/20 transition-colors" size={24} />
                      </div>

                      <div className="space-y-6">
                        <div className="flex items-center gap-4">
                          <div className="w-14 h-14 bg-brand-secondary/5 border border-brand-secondary/10 flex items-center justify-center overflow-hidden flex-shrink-0">
                            {req.member.avatar ? (
                              <img src={req.member.avatar} alt={req.member.name} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-xl font-serif italic text-brand-secondary/40">
                                {(req.member.name || '?').charAt(0).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div>
                            <p className="font-serif italic text-xl text-brand-secondary">{req.member.name}</p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px] font-bold text-brand-secondary/40 uppercase tracking-widest mt-1">
                              <span>{req.member.relationship === 'child' ? t.users.child : t.users.spouse}</span>
                              <span className="w-1 h-1 bg-brand-secondary/20 rounded-full hidden sm:block" />
                              <span className="font-mono">{new Date(req.member.birth_date).toLocaleDateString()}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <button 
                            onClick={() => handleVerifyFamily(req.userId, req.member.id, 'approved')}
                            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-emerald-500 text-white text-[9px] font-black uppercase tracking-widest hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/10"
                          >
                            <CheckCircle size={14} />
                            {t.census.approve}
                          </button>
                          <button 
                            onClick={() => setRejectionModal({ userId: req.userId, memberId: req.member.id })}
                            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-rose-500 text-white text-[9px] font-black uppercase tracking-widest hover:bg-rose-600 transition-all shadow-lg shadow-rose-500/10"
                          >
                            <XCircle size={14} />
                            {t.census.reject}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </motion.div>
            ) : (
              <motion.div 
                key="list"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="grid md:grid-cols-2 gap-8"
              >
                {(activeTab === 'adults' ? adults : children).map((m, idx) => (
                  <div key={`${m.id || 'member'}-${idx}`} className="glass-card p-8 group">
                    <div className="flex items-center justify-between mb-8 pb-4 border-b border-brand-secondary/5">
                      <div className="flex-1 min-w-0">
                         <p className={`text-[8px] font-black uppercase tracking-[0.2em] mb-1 ${m.isAdult ? 'text-indigo-500' : 'text-emerald-500'}`}>
                            {m.isAdult ? t.census.adult : t.census.child}
                         </p>
                         <div className="flex flex-col items-start gap-1">
                            <h4 className="text-xl font-serif italic text-brand-secondary truncate w-full">{m.name}</h4>
                            <div className="flex flex-wrap gap-x-3 gap-y-1 items-center">
                              {m.honorary_title && (
                                <span className="px-1.5 py-0.5 bg-brand-primary text-white text-[8px] font-black uppercase tracking-widest leading-none">
                                  {m.honorary_title}
                                </span>
                              )}
                              <span className={`text-[8px] font-black uppercase tracking-widest flex items-center gap-1 ${m.isRegistered ? 'text-brand-primary' : 'text-brand-secondary/20'}`}>
                                {m.isRegistered && <CheckCircle size={10} />}
                                {m.isRegistered ? t.census.registeredUser : t.census.familyMember}
                              </span>
                            </div>
                         </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-6">
                      <div className="flex items-center gap-4">
                        <div className="relative flex-shrink-0">
                          <div className="w-12 h-12 rounded-full bg-brand-secondary/5 flex items-center justify-center overflow-hidden border border-brand-secondary/10">
                            {m.avatar ? (
                              <img src={m.avatar} alt={m.name} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-lg font-serif italic text-brand-secondary/40">
                                {(m.name || '?').charAt(0).toUpperCase()}
                              </span>
                            )}
                          </div>
                          {(m as any).headAvatar && (m as any).headAvatar !== m.avatar && (
                            <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full border-2 border-brand-surface bg-brand-bg overflow-hidden shadow-sm" title={`Titular: ${(m as any).headName}`}>
                              <img src={(m as any).headAvatar} alt="" className="w-full h-full object-cover shadow-inner" />
                            </div>
                          )}
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest">{m.relationship}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <p className="text-[10px] font-mono text-brand-secondary/60">
                              {m.age !== null ? `${m.age} ${t.census.years}` : '-'}
                            </p>
                            {m.birth_date && (
                              <>
                                <span className="w-1 h-1 bg-brand-secondary/10 rounded-full" />
                                <span className="text-[9px] font-mono text-brand-secondary/30">{new Date(m.birth_date).toLocaleDateString()}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {(user.role_name === 'Administrador' || user.can_verify_quotas === 1 || user.can_manage_charges === 1) && m.isRegistered && (
                        <button 
                          onClick={() => fetchPayments(m)}
                          className="w-10 h-10 flex items-center justify-center rounded-sm bg-brand-primary/5 text-brand-primary hover:bg-brand-primary hover:text-brand-bg transition-all shadow-sm"
                        >
                          <CreditCard size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>

      <AnimatePresence>
        {rejectionModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-6 bg-brand-secondary/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-brand-bg p-8 md:p-12 max-w-md w-full shadow-2xl border border-brand-secondary/5 relative"
            >
               <h3 className="text-2xl font-serif italic mb-6 text-brand-secondary">{t.census.rejectionReason}</h3>
               
               <div className="space-y-6">
                 <div className="group">
                   <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">{t.census.rejectionReason}</label>
                   <textarea 
                     className="w-full bg-transparent border-b border-brand-secondary/10 py-3 outline-none focus:border-brand-primary font-serif italic text-lg transition-all min-h-[100px]"
                     placeholder={t.census.rejectionReasonPlaceholder}
                     value={rejectionReason}
                     onChange={e => setRejectionReason(e.target.value)}
                   />
                 </div>
                 
                 <div className="flex gap-4">
                   <button 
                     onClick={() => handleVerifyFamily(rejectionModal.userId, rejectionModal.memberId, 'rejected', rejectionReason)}
                     className="flex-1 px-8 py-4 bg-rose-500 text-white text-[10px] uppercase font-black tracking-widest hover:bg-rose-600 transition-all font-sans"
                   >
                     {t.census.reject}
                   </button>
                   <button 
                     onClick={() => { setRejectionModal(null); setRejectionReason(''); }}
                     className="px-8 py-4 bg-brand-secondary/5 text-brand-secondary/40 text-[10px] uppercase font-black tracking-widest hover:bg-brand-secondary/10 transition-all font-sans"
                   >
                     {t.common.cancel}
                   </button>
                 </div>
               </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedUserPayments && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-brand-secondary/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-brand-bg p-8 md:p-12 max-w-2xl w-full shadow-2xl border border-brand-secondary/5 relative max-h-[80vh] flex flex-col"
            >
               <button 
                 onClick={() => setSelectedUserPayments(null)}
                 className="absolute right-8 top-8 text-brand-secondary/20 hover:text-brand-primary transition-colors"
               >
                 <X size={24} />
               </button>
               
               <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
                 <div>
                   <h3 className="text-4xl font-serif italic mb-2 text-brand-secondary">{selectedUserPayments.name}</h3>
                   <p className="text-[10px] font-bold text-brand-primary uppercase tracking-[0.3em]">{t.profile.paymentHistory}</p>
                 </div>
                 {selectedPaymentIds.length > 0 && (
                   <button 
                     onClick={() => {
                       const selectedItems = selectedUserPayments.payments.filter(p => selectedPaymentIds.includes(`${p.origin}-${p.id}`));
                       const canDelete = selectedItems.every(p => p.status === 'pending');
                       
                       if (!canDelete) {
                         setModalConfig({
                           isOpen: true,
                           type: 'danger',
                           title: 'Error de Selección',
                           message: 'Solo se pueden eliminar cargos o cuotas pendientes.',
                           onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false }))
                         });
                         return;
                       }

                       setModalConfig({
                         isOpen: true,
                         type: 'danger',
                         title: 'Eliminar Múltiples Cargos',
                         message: (
                           <div className="space-y-4">
                             <p>¿Estás seguro de que deseas eliminar los siguientes {selectedItems.length} elementos?</p>
                             <div className="max-h-40 overflow-y-auto border border-brand-secondary/10 bg-brand-primary/5 p-4 space-y-2">
                               {selectedItems.map((item, idx) => (
                                 <div key={`${item.origin}-${item.id}-${idx}`} className="flex justify-between text-[10px] uppercase font-bold tracking-widest leading-none">
                                   <span className="text-brand-secondary/60">{item.description || item.category_name}</span>
                                   <span className="text-brand-primary font-bold">{item.amount.toLocaleString()}€</span>
                                 </div>
                               ))}
                             </div>
                             <p className="text-[9px] font-bold text-rose-500 uppercase text-center py-2 bg-rose-500/5 whitespace-normal">ESTA ACCIÓN MARCARÁ LAS CUOTAS COMO EXENTAS Y ELIMINARÁ LOS CARGOS EXTRA.</p>
                           </div>
                         ),
                         onConfirm: async () => {
                           try {
                             await api.payments.bulkDelete({
                               user_id: selectedUserPayments.id,
                               items: selectedItems.map(item => ({
                                 origin: item.origin,
                                 id: item.id,
                                 year: item.year,
                                 month: item.month,
                                 amount: item.amount,
                                 status: 'exempt'
                               }))
                             });
                             setSelectedPaymentIds([]);
                             const data = await api.users.getPayments(selectedUserPayments.id);
                             setSelectedUserPayments({ ...selectedUserPayments, payments: data });
                             setModalConfig(prev => ({ ...prev, isOpen: false }));
                             fetchCensus();
                           } catch (err) {
                             console.error(err);
                           }
                         }
                       });
                     }}
                     className="flex items-center gap-2 bg-rose-500 px-4 py-2 text-white text-[9px] uppercase font-bold tracking-widest hover:bg-rose-600 transition-all shadow-sm rounded-sm"
                   >
                     <Trash2 size={12} /> ELIMINAR ({selectedPaymentIds.length})
                   </button>
                 )}
               </div>
               
               <div className="overflow-y-auto flex-1 pr-4 custom-scrollbar">
                  <table className="w-full">
                    <thead>
                       <tr className="border-b border-brand-secondary/10 text-left">
                         <th className="py-4 px-2 text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 whitespace-nowrap">
                           <input 
                             type="checkbox" 
                             className="accent-brand-primary cursor-pointer h-3 w-3 shadow-sm"
                             checked={selectedPaymentIds.length > 0 && selectedPaymentIds.length === selectedUserPayments.payments.filter((p: any) => p.status === 'pending').length}
                             onChange={(e) => {
                               if (e.target.checked) {
                                 const pendingIds = selectedUserPayments.payments
                                   .filter((p: any) => p.status === 'pending')
                                   .map((p: any) => `${p.origin}-${p.id}`);
                                 setSelectedPaymentIds(pendingIds);
                               } else {
                                 setSelectedPaymentIds([]);
                               }
                             }}
                           />
                         </th>
                         <th className="py-4 text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 whitespace-nowrap">{t.profile.date}</th>
                         <th className="py-4 text-[10px] font-black uppercase tracking-widest text-brand-secondary/40">{t.profile.concept}</th>
                         <th className="py-4 text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 text-right">{t.profile.amount}</th>
                         <th className="py-4 text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 text-right">{t.profile.status}</th>
                         <th className="py-4 text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 text-right">Accions</th>
                       </tr>
                     </thead>
                     <tbody className="divide-y divide-brand-secondary/5">
                       {selectedUserPayments.payments.length === 0 ? (
                         <tr>
                           <td colSpan={6} className="py-12 text-center text-sm text-brand-secondary/30 italic">
                             {t.profile.noPayments}
                           </td>
                         </tr>
                       ) : (
                         selectedUserPayments.payments.map((p: any, idx: number) => (
                           <tr key={`${p.origin}-${p.id}-${idx}`} className={`group hover:bg-brand-secondary/5 transition-all ${selectedPaymentIds.includes(`${p.origin}-${p.id}`) ? 'bg-brand-primary/5' : ''}`}>
                             <td className="py-4 px-2">
                               {p.status === 'pending' && (
                                 <input 
                                   type="checkbox"
                                   className="accent-brand-primary cursor-pointer h-3 w-3 shadow-sm"
                                   checked={selectedPaymentIds.includes(`${p.origin}-${p.id}`)}
                                   onChange={(e) => {
                                     const key = `${p.origin}-${p.id}`;
                                     if (e.target.checked) {
                                       setSelectedPaymentIds(prev => [...prev, key]);
                                     } else {
                                       setSelectedPaymentIds(prev => prev.filter(id => id !== key));
                                     }
                                   }}
                                 />
                               )}
                             </td>
                             <td className="py-4 font-mono text-[10px] whitespace-nowrap">
                              {new Date(p.date).toLocaleDateString()}
                            </td>
                            <td className="py-4">
                              <p className="text-sm font-serif italic">{p.description || p.category_name}</p>
                              <p className="text-[9px] uppercase tracking-widest text-brand-secondary/30 mb-1">{p.category_name}</p>
                              {p.metadata && (() => {
                                try {
                                  const meta = JSON.parse(p.metadata);
                                  if (meta.beneficiaries) {
                                    return (
                                      <div className="flex flex-wrap gap-1 mt-1">
                                        {meta.beneficiaries.map((b: any, idx: number) => (
                                          <span key={`${b.name}-${idx}`} className="text-[7px] bg-brand-primary/5 text-brand-primary/60 px-1 py-0.5 border border-brand-primary/10">
                                            {b.name}
                                          </span>
                                        ))}
                                      </div>
                                    );
                                  }
                                } catch (e) {
                                  return null;
                                }
                                return null;
                              })()}
                            </td>
                            <td className="py-4 text-right font-mono text-sm font-bold">
                              {p.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}€
                            </td>
                            <td className="py-4 text-right">
                              <span className={`px-2 py-0.5 text-[8px] font-black uppercase tracking-widest border ${
                                p.status === 'approved' 
                                  ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' 
                                  : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                              }`}>
                                {p.status === 'approved' ? t.profile.approved : t.profile.pending}
                              </span>
                            </td>
                            <td className="py-4 text-right">
                               <div className="flex justify-end gap-2">
                                 {p.origin === 'quota' && p.status === 'pending' && (user.role_name === 'Administrador' || user.can_verify_quotas === 1) && (
                                   <div className="flex gap-2">
                                     <button 
                                       onClick={() => handleVerifyQuota(selectedUserPayments.id, p.year, p.month, p.amount, selectedUserPayments.name)}
                                       className="px-2 py-1 bg-brand-primary text-brand-bg text-[8px] font-black uppercase tracking-widest hover:bg-brand-primary/80 transition-all font-bold"
                                     >
                                       Verificar
                                     </button>
                                     <button 
                                       onClick={() => handleVerifyQuota(selectedUserPayments.id, p.year, p.month, p.amount, selectedUserPayments.name, 'exempt')}
                                       className="p-1 text-rose-500 hover:bg-rose-500/10 transition-colors rounded-full"
                                       title="Eximir cuota"
                                     >
                                       <Trash2 size={12} />
                                     </button>
                                   </div>
                                 )}
                                 
                                 {p.status === 'pending' && (
                                   <>
                                     {p.origin === 'transaction' && (user.role_name === 'Administrador' || user.can_verify_quotas === 1) && (
                                       <button 
                                         onClick={() => handleDeleteTransaction(p.id, selectedUserPayments.id)}
                                         className="p-1.5 bg-rose-500 text-white hover:bg-rose-600 transition-all"
                                         title="Eliminar transacció"
                                       >
                                         <Trash2 size={12} />
                                       </button>
                                     )}
                                     {(p.origin === 'charge' || p.origin === 'extra_charge') && (user.role_name === 'Administrador' || user.can_manage_charges === 1) && (
                                       <div className="flex gap-2">
                                         <button 
                                           onClick={() => handleApproveCharge(p.id)}
                                           className="px-2 py-1 bg-brand-primary text-brand-bg text-[8px] font-black uppercase tracking-widest hover:bg-brand-primary/80 transition-all font-bold shadow-sm"
                                         >
                                           Verificar
                                         </button>
                                         <button 
                                           onClick={() => handleDeleteExtraCharge(p.id, selectedUserPayments.id)}
                                           className="p-1.5 bg-rose-500 text-white hover:bg-rose-600 transition-all font-bold"
                                           title="Eliminar càrrec"
                                         >
                                           <Trash2 size={12} />
                                         </button>
                                       </div>
                                     )}
                                   </>
                                 )}

                                 {/* Condition for Quotas */}
                                 {p.category_name === 'Cuotas' && p.status === 'approved' && (user.role_name === 'Administrador' || user.can_verify_quotas === 1) && (
                                   <button 
                                     onClick={() => handleUnverifyQuota(selectedUserPayments.id, p.year, p.month)}
                                     disabled={!isWithin48h(p.verified_at)}
                                     className={`px-2 py-1 text-[8px] font-black uppercase tracking-widest transition-all underline ${
                                       isWithin48h(p.verified_at)
                                         ? 'bg-brand-secondary/10 text-brand-secondary/40 hover:bg-red-500 hover:text-white decoration-red-500/30'
                                         : 'bg-brand-secondary/5 text-brand-secondary/20 cursor-not-allowed opacity-50 decoration-transparent'
                                     }`}
                                     title={!isWithin48h(p.verified_at) ? "S'han superat les 48h permeses" : ""}
                                   >
                                     Desverificar
                                   </button>
                                 )}

                                 {/* Condition for other transactions (Expenses or other Income) */}
                                 {p.origin === 'transaction' && p.category_name !== 'Cuotas' && p.status === 'approved' && (user.role_name === 'Administrador' || user.can_verify_quotas === 1 || user.can_manage_expenses === 1) && (
                                   <button 
                                     onClick={() => handleUnverifyTransaction(selectedUserPayments.id, p.id)}
                                     disabled={!isWithin48h(p.verified_at)}
                                     className={`px-2 py-1 text-[8px] font-black uppercase tracking-widest transition-all underline ${
                                       isWithin48h(p.verified_at)
                                         ? 'bg-brand-secondary/10 text-brand-secondary/40 hover:bg-red-500 hover:text-white decoration-red-500/30'
                                         : 'bg-brand-secondary/5 text-brand-secondary/20 cursor-not-allowed opacity-50 decoration-transparent'
                                     }`}
                                     title={!isWithin48h(p.verified_at) ? "S'han superat les 48h permeses" : ""}
                                   >
                                     Desverificar
                                   </button>
                                 )}
                               </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
               </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <Modal 
        {...modalConfig} 
        onClose={() => setModalConfig(prev => ({ ...prev, isOpen: false }))} 
      />
    </div>
  );
}
