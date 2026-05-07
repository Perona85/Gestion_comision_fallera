import { useState, useEffect, ReactNode } from 'react';
import { api } from '../api';
import { Stats, User } from '../types';
import { motion } from 'motion/react';
import { Users, User as UserIcon, TrendingUp, TrendingDown, Wallet, ArrowUpRight, ArrowDownRight, Calendar, CreditCard, Shield, ShieldCheck, Trash2, X } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import Modal from '../components/Modal';

const COLORS = ['#ea580c', '#0f172a', '#334155', '#94a3b8'];

export default function Dashboard({ user }: { user: User }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingCharges, setPendingCharges] = useState<any[]>([]);
  const [pendingQuotas, setPendingQuotas] = useState<any[]>([]);
  const [representatives, setRepresentatives] = useState<any[]>([]);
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
  const [yearScope, setYearScope] = useState<number>(new Date().getFullYear());
  const { t } = useLanguage();
  const { theme } = useTheme();
  const isAdminOrManager = user.role_name === 'Administrador' || user.can_manage_charges === 1 || user.can_verify_quotas === 1;

  useEffect(() => {
    setLoading(true);
    const basePromises = [
      api.stats.get(yearScope),
      api.users.representatives(),
      api.users.getPayments(user.id)
    ];

    const TITLE_ORDER: Record<string, number> = {
      'fallera mayor': 1,
      'fallera major': 1,
      'fallera mayor infantil': 2,
      'fallera major infantil': 2,
      'fallera mayor inf': 2,
      'fallera major inf': 2,
      'presidente': 3,
      'president': 3,
      'presidente infantil': 4,
      'president infantil': 4,
      'presidente inf': 4,
      'president inf': 4
    };

    Promise.all(basePromises).then(([s, r, p]) => {
      setStats(s || {
        totalFalleros: 0,
        totalCensus: 0,
        adultCount: 0,
        childCount: 0,
        totalIncome: 0,
        totalExpense: 0,
        balance: 0,
        categories: [],
        projectedQuotaIncome: 0
      });
      const pending = (p || []).filter((item: any) => item.status === 'pending');
      setPendingCharges(pending.filter((item: any) => item.origin === 'charge'));
      setPendingQuotas(pending.filter((item: any) => item.origin === 'transaction' || item.origin === 'quota'));
      
      const sortedReps = (r || []).sort((a: any, b: any) => {
        const orderA = TITLE_ORDER[a.title.toLowerCase()] || 99;
        const orderB = TITLE_ORDER[b.title.toLowerCase()] || 99;
        return orderA - orderB;
      });
      setRepresentatives(sortedReps);
    }).catch(err => {
      console.error("Dashboard data load error:", err);
      setStats({
        totalFalleros: 0,
        totalCensus: 0,
        adultCount: 0,
        childCount: 0,
        totalIncome: 0,
        totalExpense: 0,
        balance: 0,
        categories: [],
        projectedQuotaIncome: 0
      });
    }).finally(() => setLoading(false));
  }, [yearScope, user.id, user.role_name, user.can_manage_charges, user.can_verify_quotas]);

  const handleRemovePendingItem = async () => {
    // Refresh only personal payments
    try {
      const p = await api.users.getPayments(user.id);
      const pending = (p || []).filter((item: any) => item.status === 'pending');
      setPendingCharges(pending.filter((item: any) => item.origin === 'charge'));
      setPendingQuotas(pending.filter((item: any) => item.origin === 'transaction' || item.origin === 'quota'));
    } catch (err) {
      console.error("Error refreshing personal payments:", err);
    }
  };

  const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

  if (loading || !stats) return <div className="flex items-center justify-center h-full font-serif italic text-2xl bg-brand-bg text-brand-secondary">{t.common.loading}</div>;

  const chartTextColor = theme === 'dark' ? '#FDFCF8' : '#1A1A1A';
  const chartGridColor = theme === 'dark' ? 'rgba(255,255,255,0.1)' : '#E5E7EB';

  const isAdmin = user.role_name === 'Administrador';

  const cardStats = [
    { 
      label: t.dashboard.censusFalleros, 
      val: stats.totalCensus, 
      icon: Users, 
      color: 'text-blue-600',
      sub: `${stats.adultCount} ${t.dashboard.adult} / ${stats.childCount} ${t.dashboard.child}`
    },
    ...(isAdmin ? [
      { label: t.dashboard.censusUsers, val: stats.totalFalleros, icon: Shield, color: 'text-indigo-600' },
    ] : []),
    { label: t.dashboard.projectedIncome, val: `${stats.projectedQuotaIncome.toLocaleString()}€`, icon: CreditCard, color: 'text-indigo-600' },
    { label: t.dashboard.totalIncome, val: `${stats.totalIncome.toLocaleString()}€`, icon: TrendingUp, color: 'text-emerald-600' },
    { label: t.dashboard.totalExpenses, val: `${stats.totalExpense.toLocaleString()}€`, icon: TrendingDown, color: 'text-rose-600' },
  ];

  return (
    <div className="space-y-12">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-brand-secondary/10">
        <div>
          <h1 className="text-4xl font-serif italic mb-2 leading-none">{t.dashboard.title}</h1>
          <p className="text-brand-secondary/40 dark:text-brand-secondary/60 mt-4 max-w-md">{t.dashboard.subtitle} {t.dashboard.exercise} {t.dashboard.member} {yearScope}/{yearScope + 1}.</p>
        </div>
        <div />
      </header>
      
      {/* representatives / Quadro d'Honor */}
      {representatives.length > 0 && (
        <section className="py-2">
          <div className="flex flex-col gap-8">
            <div className="flex items-center gap-4">
              <h2 className="text-2xl font-serif italic text-brand-secondary">{t.dashboard.honoraryBoard}</h2>
              <div className="h-px flex-1 bg-brand-secondary/10" />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-4 gap-8">
              {representatives.map((rep, idx) => (
                <motion.div 
                  key={`${rep.id}-${idx}`}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="bg-brand-surface p-8 border border-brand-secondary/5 flex flex-col items-center text-center group hover:border-brand-primary/20 transition-all shadow-sm"
                >
                  <div className="w-24 h-24 mb-6 relative">
                    <div className="absolute inset-0 border-2 border-brand-primary/20 rotate-45 group-hover:rotate-180 transition-transform duration-700" />
                    <div className="absolute inset-2 bg-brand-secondary/5 flex items-center justify-center overflow-hidden">
                      {rep.avatar ? (
                        <img src={rep.avatar} alt={rep.name} className="w-full h-full object-cover" />
                      ) : (
                        <UserIcon className="text-brand-secondary/10" size={40} />
                      )}
                    </div>
                  </div>
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-primary mb-2 italic">
                    {rep.title}
                  </p>
                  <p className="font-serif italic text-xl text-brand-secondary leading-tight">
                    {rep.name}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Pending Charges Alert (Personal Summary) */}
      {(pendingCharges.length > 0 || pendingQuotas.length > 0) && (
        <div className="space-y-6">
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-8 bg-brand-primary/5 border border-brand-primary/10"
          >
            <div className="flex items-center gap-4 mb-8">
              <div className="w-12 h-12 bg-brand-primary/10 flex items-center justify-center">
                <Wallet className="text-brand-primary" size={24} />
              </div>
              <div>
                <h4 className="text-2xl font-serif italic text-brand-secondary">{(t.dashboard as any).myPendingPayments}</h4>
                <p className="text-[10px] font-bold uppercase tracking-widest text-brand-primary">
                  {(t.dashboard as any).myPendingPaymentsSubtitle.replace('{count}', (pendingCharges.length + pendingQuotas.length).toString())}
                </p>
              </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[...pendingCharges, ...pendingQuotas].map((item, idx) => (
                <div key={`${item.id}-${idx}`} className="bg-brand-surface p-6 border border-brand-secondary/5 flex justify-between items-center group">
                  <div>
                    <p className="micro-label mb-1">{item.concept || item.description || (item.origin === 'quota' ? t.dashboard.monthlyQuota : '')}</p>
                    <p className="text-xl font-serif italic">{item.amount.toLocaleString()}€</p>
                    <p className="text-[9px] font-bold text-brand-secondary/40 uppercase mt-1 tracking-tighter">
                      {item.origin === 'quota' ? `${t.verification.months[item.month - 1]} ${item.year}` : (item.date ? new Date(item.date).toLocaleDateString() : '')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 bg-amber-500/10 text-amber-600 text-[8px] font-black uppercase tracking-[0.2em]">
                      {t.profile.pending}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            {!isAdminOrManager && (
              <p className="mt-8 text-[10px] text-brand-secondary/40 italic">
                * {t.extraCharges.help}
              </p>
            )}
          </motion.div>
        </div>
      )}

      {/* Stats Grid - Visible border pattern */}
      <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-${cardStats.length} border-y border-brand-secondary py-8`}>
        {cardStats.map((stat, i) => (
          <motion.div
            key={`stat-${i}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: i * 0.1 }}
            className={`px-6 ${i !== cardStats.length - 1 ? 'md:border-r border-brand-secondary/10' : ''} mb-8 lg:mb-0`}
          >
            <p className="micro-label mb-2">{stat.label}</p>
            <div className="flex flex-col">
              <h3 className="text-2xl font-serif italic text-brand-secondary">{stat.val}</h3>
              {stat.sub && <p className="text-[9px] font-bold text-brand-secondary/40 uppercase tracking-widest mt-1">{stat.sub}</p>}
            </div>
          </motion.div>
        ))}
      </div>
      {/* Charts section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Main Chart */}
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="lg:col-span-8 flex flex-col"
        >
          <div className="flex justify-between items-center mb-8">
            <h3 className="text-xl font-serif italic tracking-tight">{t.dashboard.movements}</h3>
            <div className="flex gap-6 text-[9px] uppercase tracking-[0.2em] font-black text-brand-secondary/40">
               <div className="flex items-center gap-2">
                 <div className="w-2 h-2 bg-brand-primary" /> {t.dashboard.income}
               </div>
               <div className="flex items-center gap-2">
                 <div className="w-2 h-2 bg-brand-secondary" /> {t.dashboard.expenses}
               </div>
            </div>
          </div>
          <div className="h-80 min-h-[320px] bg-brand-surface border border-brand-secondary/10 p-4">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
              <BarChart data={[
                { name: 'Total', ingresos: stats.totalIncome, gastos: stats.totalExpense }
              ]}>
                <CartesianGrid strokeDasharray="0" vertical={false} stroke={chartGridColor} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: chartTextColor, fontSize: 10, fontWeight: 700 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: chartTextColor, fontSize: 10, fontWeight: 700 }} />
                <Tooltip 
                   cursor={{ fill: theme === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)' }}
                   contentStyle={{ 
                     backgroundColor: theme === 'dark' ? '#1A1A1A' : '#FFFFFF',
                     borderRadius: '0', 
                     border: `1px solid ${chartTextColor}`, 
                     fontSize: '10px', 
                     textTransform: 'uppercase',
                     color: chartTextColor
                   }}
                   itemStyle={{ color: chartTextColor }}
                />
                <Bar dataKey="ingresos" fill="#FF6321" barSize={80} />
                <Bar dataKey="gastos" fill={chartTextColor} barSize={80} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Distribution Chart */}
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="lg:col-span-4 flex flex-col pt-2"
        >
          <h3 className="text-xl font-serif italic mb-8">{t.dashboard.distribution}</h3>
          <div className="h-64 min-h-[256px] border border-brand-secondary/10 bg-brand-surface mb-6">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
              <PieChart>
                <Pie
                  data={stats.categories}
                  cx="50%"
                  cy="50%"
                  innerRadius={40}
                  outerRadius={60}
                  paddingAngle={0}
                  dataKey="value"
                >
                  {stats.categories.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip 
                   contentStyle={{ 
                     backgroundColor: theme === 'dark' ? '#1A1A1A' : '#FFFFFF',
                     borderRadius: '0', 
                     border: `1px solid ${chartTextColor}`, 
                     fontSize: '10px',
                     color: chartTextColor
                   }}
                   itemStyle={{ color: chartTextColor }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-4">
             {stats.categories.map((cat, i) => (
                <div key={`category-${cat.name}-${i}`} className="flex justify-between border-b border-brand-secondary/5 pb-2">
                   <div className="flex items-center gap-3">
                      <div className="w-1.5 h-1.5" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                      <span className="text-[10px] uppercase font-bold tracking-widest text-brand-secondary/60">{cat.name}</span>
                   </div>
                   <span className="font-mono text-xs font-bold">{cat.value.toLocaleString()}€</span>
                </div>
             ))}
          </div>
        </motion.div>
      </div>

      <Modal 
        {...modalConfig} 
        onClose={() => setModalConfig(prev => ({ ...prev, isOpen: false }))} 
      />
    </div>
  );
}
