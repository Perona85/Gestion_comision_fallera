import { useState, useEffect, type FormEvent, type ReactNode } from 'react';
import { api } from '../api';
import { Transaction, User, UserCharge } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  Search, 
  ArrowUpCircle, 
  ArrowDownCircle, 
  Euro, 
  Calendar, 
  Filter,
  Users as UsersIcon,
  CreditCard,
  History,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ChevronRight,
  ChevronDown,
  TrendingUp,
  Download,
  Trash2,
  PieChart as PieChartIcon,
  BarChart3
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { format } from 'date-fns';
import { useLanguage } from '../contexts/LanguageContext';
import Modal from '../components/Modal';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  PieChart,
  Pie
} from 'recharts';

type TabType = 'movements' | 'collections' | 'statistics';

export default function Finance({ user }: { user: User }) {
  const [activeTab, setActiveTab] = useState<TabType>('movements');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [pendingCharges, setPendingCharges] = useState<UserCharge[]>([]);
  const [dbCategories, setDbCategories] = useState<{name: string, type: string}[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showExtraChargeModal, setShowExtraChargeModal] = useState(false);
  const [editingCharge, setEditingCharge] = useState<any | null>(null);
  const [extraCharge, setExtraCharge] = useState({
    concept: '',
    amount: '',
    scope: 'all' as 'all' | 'families' | 'selected',
    selected_user_id: '' as string | number
  });
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [yearFilter, setYearFilter] = useState<number>(new Date().getFullYear());
  const [expandedTxs, setExpandedTxs] = useState<number[]>([]);
  const [expandedDebts, setExpandedDebts] = useState<string[]>([]);

  const toggleExpand = (id: number) => {
    setExpandedTxs(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const toggleDebtExpand = (key: string) => {
    setExpandedDebts(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
  };
  const [monthFilter, setMonthFilter] = useState<number>(0); // 0 means all months
  const [searchTerm, setSearchTerm] = useState('');
  const [quotaData, setQuotaData] = useState<{ months: any[], users: any[] } | null>(null);
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  
  const { t } = useLanguage();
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

  const showAlert = (title: string, message: string, type: 'info' | 'danger' = 'info') => {
    setModalConfig({
      isOpen: true,
      type,
      title,
      message,
      onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false }))
    });
  };

  const [newTx, setNewTx] = useState({
    type: 'expense' as 'income' | 'expense',
    category_name: '',
    amount: '',
    date: format(new Date(), 'yyyy-MM-dd'),
    description: '',
    receipt_path: '',
    user_id: '' as string | number
  });

  const categoriesByGroup = {
    income: dbCategories.filter(c => c.type === 'income').map(c => c.name).sort((a, b) => a.localeCompare(b)),
    expense: dbCategories.filter(c => c.type === 'expense').map(c => c.name).sort((a, b) => a.localeCompare(b))
  };

  const isAdmin = user.role_name?.toLowerCase() === 'administrador';
  const canManageCharges = isAdmin || user.can_manage_charges === 1;
  const canVerifyQuotas = isAdmin || user.can_verify_quotas === 1;

  useEffect(() => {
    // If user only has collections permissions, switch to that tab
    if (!isAdmin && (canVerifyQuotas || canManageCharges) && activeTab === 'movements') {
      setActiveTab('collections');
    }
    fetchData();
  }, [activeTab]);

  const fetchData = async () => {
    try {
      // In collections tab or on mount, we need almost everything for badges
      // In movements tab we need transactions
      
      const promises: any[] = [
        api.users.list(),
        api.charges.listPending(),
        api.quotas.list(),
        api.categories.list()
      ];

      if (isAdmin && activeTab === 'movements') {
        promises.push(api.transactions.list());
      } else if (isAdmin && transactions.length === 0) {
        // Fetch transactions once if we don't have them yet, for statistics or future use
        promises.push(api.transactions.list());
      }

      const [usersList, charges, quotas, cats, txs] = await Promise.all(promises);
      
      setUsers(usersList);
      setPendingCharges(charges);
      setQuotaData(quotas);
      setDbCategories(cats);
      
      if (txs) {
        setTransactions(txs);
      }

      // Initialize category_name if empty
      if (newTx.category_name === '' && cats.length > 0) {
        const firstExpense = cats.find((c: any) => c.type === 'expense');
        if (firstExpense) {
          setNewTx(prev => ({ ...prev, category_name: firstExpense.name }));
        }
      }
    } catch (err) {
      console.error('Error fetching finance data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.transactions.create({ 
        ...newTx, 
        amount: parseFloat(newTx.amount),
        user_id: newTx.user_id === '' ? undefined : Number(newTx.user_id)
      });
      setShowAddModal(false);
      setNewTx({ ...newTx, amount: '', description: '', user_id: '' });
      fetchData();
    } catch (err: any) {
      showAlert('Error', err.message, 'danger');
    }
  };

  const handleVerifyQuota = async (userId: number, year: number, month: number, amount: number, status: 'paid' | 'exempt' = 'paid') => {
    try {
        await api.quotas.verify({ user_id: userId, year, month, amount, status });
        setModalConfig(prev => ({ ...prev, isOpen: false }));
        fetchData();
    } catch (err: any) {
        showAlert('Error', err.message, 'danger');
    }
  };

  const handleApproveCharge = async (id: number) => {
    try {
      await api.charges.approve(id);
      fetchData();
    } catch (err: any) {
      showAlert('Error', err.message, 'danger');
    }
  };

  const handleCreateExtraCharge = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.charges.create({
        concept: extraCharge.concept,
        amount: parseFloat(extraCharge.amount),
        apply_to_all: extraCharge.scope === 'all' || extraCharge.scope === 'families',
        include_families: extraCharge.scope === 'families',
        user_ids: extraCharge.scope === 'selected' ? [Number(extraCharge.selected_user_id)] : undefined
      });
      setShowExtraChargeModal(false);
      setExtraCharge({ concept: '', amount: '', scope: 'all', selected_user_id: '' });
      fetchData();
      showAlert('OK', t.users.successCharge || 'Cargo extra registrado');
    } catch (err: any) {
      showAlert('Error', err.message, 'danger');
    }
  };

  const handleUpdateCharge = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingCharge) return;
    try {
      await api.charges.update(editingCharge.id, {
        concept: editingCharge.concept,
        amount: parseFloat(editingCharge.amount)
      });
      setEditingCharge(null);
      fetchData();
    } catch (err: any) {
      showAlert('Error', err.message, 'danger');
    }
  };

  const handleDeleteCharge = async (id: number, type: 'quota' | 'charge') => {
    setModalConfig({
        isOpen: true,
        type: 'danger',
        title: t.users.deleteChargeTitle,
        message: t.users.deleteChargeMessage,
        onConfirm: async () => {
            try {
                if (type === 'charge') {
                    await api.charges.delete(id);
                } else {
                    await api.transactions.delete(id);
                }
                setModalConfig(prev => ({ ...prev, isOpen: false }));
                fetchData();
            } catch (err: any) {
                showAlert('Error', err.message, 'danger');
            }
        }
    });
  };

  const exportExcel = () => {
    const ws = XLSX.utils.json_to_sheet(transactions);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Balances");
    XLSX.writeFile(wb, "Comissio_Economia.xlsx");
  };

  const years = Array.from(new Set([new Date().getFullYear(), ...transactions.map(t => new Date(t.date).getFullYear())])).sort((a, b) => b - a);
  const yearFiltered = transactions.filter(tx => new Date(tx.date).getFullYear() === yearFilter);
  const filteredMovements = yearFiltered.filter(t => 
    (typeFilter === 'all' || t.type === typeFilter) &&
    (t.description?.toLowerCase().includes(searchTerm.toLowerCase()) || 
     t.category_name?.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const totals = yearFiltered.reduce((acc, tx) => {
    if (tx.type === 'income') acc.income += tx.amount;
    else acc.expense += tx.amount;
    return acc;
  }, { income: 0, expense: 0 });

  // Debts calculation
  const userDebtsBase = users
    .filter(u => u.role_name?.toLowerCase() !== 'administrador' && u.username !== 'admin')
    .map(u => {
      const pQuotasAll = (quotaData?.users.find(qu => qu.id === u.id)?.history || []).filter((h: any) => h.status === 'pending');
      const pCharges = pendingCharges.filter(c => c.user_id === u.id);
      
      const totalPendingBase = pQuotasAll.reduce((sum: number, q: any) => sum + q.amount, 0) + 
                               pCharges.reduce((sum: number, c: any) => sum + c.amount, 0);
      
      // Filtered version for display
      let pQuotas = pQuotasAll;
      if (monthFilter !== 0) {
          pQuotas = pQuotas.filter((q: any) => q.month === monthFilter);
      }
      
      const totalPending = pQuotas.reduce((sum: number, q: any) => sum + q.amount, 0) + 
                           pCharges.reduce((sum: number, c: any) => sum + c.amount, 0);
      
      return { ...u, pQuotas, pCharges, totalPending, totalPendingBase };
    });

  const debtorsWithPendingCount = userDebtsBase.filter(u => u.totalPendingBase > 0).length;

  const filteredDebtors = userDebtsBase
    .filter(u => u.totalPending > 0)
    .filter(u => 
      u.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) || 
      u.username?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.family_members || []).some((fm: any) => fm.name?.toLowerCase().includes(searchTerm.toLowerCase()))
    ).sort((a, b) => b.totalPending - a.totalPending);

  // Statistics Data
  const monthlyData = Array.from({ length: 12 }, (_, i) => {
    const month = i + 1;
    const monthTxs = yearFiltered.filter(tx => new Date(tx.date).getMonth() === i);
    const income = monthTxs.filter(tx => tx.type === 'income').reduce((sum, tx) => sum + tx.amount, 0);
    const expense = monthTxs.filter(tx => tx.type === 'expense').reduce((sum, tx) => sum + tx.amount, 0);
    return {
      name: format(new Date(yearFilter, i), 'MMM'),
      income,
      expense
    };
  });

  const categoryData = yearFiltered.reduce((acc: any[], tx) => {
    const existing = acc.find(item => item.name === tx.category_name);
    if (existing) {
      existing.value += tx.amount;
    } else {
      acc.push({ name: tx.category_name, value: tx.amount, type: tx.type });
    }
    return acc;
  }, []);

  const expenseCategories = categoryData.filter(c => c.type === 'expense').sort((a, b) => b.value - a.value);
  const incomeCategories = categoryData.filter(c => c.type === 'income').sort((a, b) => b.value - a.value);

  const COLORS = ['#812332', '#C6A969', '#2C2C2C', '#666666', '#A1A1A1'];

  if (loading) return (
    <div className="flex flex-col items-center justify-center h-full gap-4 text-brand-secondary/40">
      <div className="w-12 h-12 border-4 border-brand-primary/20 border-t-brand-primary rounded-full animate-spin" />
      <span className="font-serif italic text-xl">{t.common.loading}</span>
    </div>
  );

  return (
    <div className="space-y-12">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
        <div>
          <div className="flex items-center gap-3 mb-4 opacity-40">
             <TrendingUp size={14} />
             <span className="text-[10px] font-black uppercase tracking-[0.3em]">{t.sidebar.finance}</span>
          </div>
          <h1 className="text-4xl font-serif italic mb-2 leading-none">{t.finance.title}</h1>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-4">
           <div className="relative group">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-secondary/20 group-focus-within:text-brand-primary transition-colors" size={16} />
              <input 
                type="text" 
                placeholder={t.finance.searchPlaceholder}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-12 pr-6 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-serif italic w-64 lg:w-80"
              />
           </div>
           {activeTab === 'movements' && (
             <button 
              onClick={() => setShowAddModal(true)}
              className="px-8 py-4 bg-brand-secondary text-brand-bg text-[11px] font-black uppercase tracking-[0.2em] hover:bg-brand-primary transition-all shadow-xl shadow-brand-primary/5 active:scale-95"
             >
                {t.finance.addNew}
             </button>
           )}
        </div>
      </header>

      {/* Stats Board */}
      {activeTab === 'movements' && (
        <div className="grid grid-cols-1 md:grid-cols-3 border-y border-brand-secondary py-8 md:py-12 divide-y md:divide-y-0 md:divide-x divide-brand-secondary/10">
          <div className="px-6 md:px-12 py-6 md:py-0">
              <p className="text-[9px] font-black uppercase tracking-widest text-brand-secondary/30 mb-4">{t.finance.income}</p>
              <h4 className="text-4xl md:text-5xl font-serif italic text-emerald-600">+{totals.income.toLocaleString()}€</h4>
          </div>
          <div className="px-6 md:px-12 py-6 md:py-0">
              <p className="text-[9px] font-black uppercase tracking-widest text-brand-secondary/30 mb-4">{t.finance.expenses}</p>
              <h4 className="text-4xl md:text-5xl font-serif italic text-brand-primary">-{totals.expense.toLocaleString()}€</h4>
          </div>
          <div className="px-6 md:px-12 py-6 md:py-0">
              <p className="text-[9px] font-black uppercase tracking-widest text-brand-secondary/30 mb-4">{t.finance.balance}</p>
              <h4 className="text-4xl md:text-5xl font-serif italic text-brand-secondary">{(totals.income - totals.expense).toLocaleString()}€</h4>
          </div>
        </div>
      )}

      {/* Enhanced Tabs */}
    <div className="flex border-b border-brand-secondary/10 gap-4 md:gap-12 overflow-x-auto no-scrollbar whitespace-nowrap">
        {isAdmin && (
          <button 
            onClick={() => { setActiveTab('movements'); setSearchTerm(''); }}
            className={`pb-4 text-[9px] md:text-[11px] font-black uppercase tracking-widest md:tracking-[0.3em] transition-all relative ${activeTab === 'movements' ? 'text-brand-secondary' : 'text-brand-secondary/20 hover:text-brand-secondary/40'}`}
          >
            {t.finance.movements || 'Libre de Caja'}
            {activeTab === 'movements' && <motion.div layoutId="tab-underline" className="absolute bottom-0 left-0 right-0 h-0.5 bg-brand-primary" />}
          </button>
        )}
        <button 
          onClick={() => { setActiveTab('collections'); setSearchTerm(''); }}
          className={`pb-4 text-[9px] md:text-[11px] font-black uppercase tracking-widest md:tracking-[0.3em] transition-all relative group ${activeTab === 'collections' ? 'text-brand-secondary' : 'text-brand-secondary/20 hover:text-brand-secondary/40'}`}
        >
          {t.finance.collections || 'Cobros y Deudas'}
          {debtorsWithPendingCount > 0 && <span className="ml-2 px-1.5 py-0.5 bg-brand-primary text-brand-bg text-[8px] rounded-full group-hover:scale-110 transition-transform">{debtorsWithPendingCount}</span>}
          {activeTab === 'collections' && <motion.div layoutId="tab-underline" className="absolute bottom-0 left-0 right-0 h-0.5 bg-brand-primary" />}
        </button>
        {isAdmin && (
          <button 
            onClick={() => { setActiveTab('statistics'); }}
            className={`pb-4 text-[9px] md:text-[11px] font-black uppercase tracking-widest md:tracking-[0.3em] transition-all relative ${activeTab === 'statistics' ? 'text-brand-secondary' : 'text-brand-secondary/20 hover:text-brand-secondary/40'}`}
          >
            {t.sidebar.statistics}
            {activeTab === 'statistics' && <motion.div layoutId="tab-underline" className="absolute bottom-0 left-0 right-0 h-0.5 bg-brand-primary" />}
          </button>
        )}
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'movements' ? (
          <motion.div 
            key="movements"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 10 }}
            className="space-y-6"
          >
            <div className="flex items-center gap-2 mb-8">
              <Filter size={14} className="text-brand-secondary/20" />
              <div className="flex bg-brand-secondary/5 rounded-none p-1">
                {['all', 'income', 'expense'].map((t) => (
                  <button
                    key={t}
                    onClick={() => setTypeFilter(t as any)}
                    className={`px-4 py-1.5 text-[9px] font-black uppercase tracking-widest transition-all ${typeFilter === t ? 'bg-brand-secondary text-brand-bg shadow-lg' : 'text-brand-secondary/40 hover:text-brand-secondary/60'}`}
                  >
                    {t === 'all' ? 'Todos' : t === 'income' ? 'Ingresos' : 'Gastos'}
                  </button>
                ))}
              </div>
            </div>

            <div className="border border-brand-secondary/10 bg-brand-surface divide-y divide-brand-secondary/5">
              {filteredMovements.map((tx, i) => {
                const isExpanded = expandedTxs.includes(tx.id);
                // metadata might be a string (JSON) or undefined
                let metadata: any = null;
                try {
                  metadata = tx.metadata ? JSON.parse(tx.metadata) : null;
                } catch (e) {
                  // Silent
                }
                const hasBeneficiaries = metadata && metadata.beneficiaries && metadata.beneficiaries.length > 0;

                return (
                  <div key={tx.id} className="transition-all">
                    <div className="p-4 md:p-8 flex items-center justify-between group hover:bg-brand-primary/[0.02] transition-all cursor-pointer"
                      onClick={() => hasBeneficiaries && toggleExpand(tx.id)}
                    >
                      <div className="flex gap-4 md:gap-8 items-center flex-1 min-w-0">
                        <div className={`p-3 md:p-4 ${tx.type === 'income' ? 'bg-emerald-50 text-emerald-600' : 'bg-brand-primary/5 text-brand-primary'} border border-current/10 shrink-0`}>
                          {tx.type === 'income' ? <ArrowUpCircle size={18} strokeWidth={1} /> : <ArrowDownCircle size={18} strokeWidth={1} />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 md:gap-3">
                            <h5 className="font-serif italic text-lg md:text-xl group-hover:translate-x-1 transition-transform block truncate">{tx.description}</h5>
                            {hasBeneficiaries && (
                               <motion.div
                                 animate={{ rotate: isExpanded ? 180 : 0 }}
                                 className="text-brand-primary shrink-0"
                               >
                                 <ChevronDown size={14} />
                               </motion.div>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 md:gap-3 mt-1 md:mt-2 text-[9px] md:text-[10px] font-bold uppercase tracking-widest text-brand-secondary/30">
                            <span className="font-mono">{format(new Date(tx.date), 'dd.MM.yyyy')}</span>
                            <span className="hidden sm:inline w-1 h-1 bg-current rounded-full" />
                            <span>{tx.category_name}</span>
                            {(tx.full_name || tx.username) && (
                               <>
                                 <span className="hidden sm:inline w-1 h-1 bg-current rounded-full" />
                                 <span className="text-brand-primary/80 flex items-center gap-1.5 min-w-0">
                                   <UsersIcon size={10} className="shrink-0" />
                                   <span className="truncate">{tx.full_name || tx.username}</span>
                                 </span>
                               </>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="text-right flex flex-col items-end gap-1 md:gap-2 ml-2">
                        <p className={`text-xl md:text-2xl font-serif italic ${tx.type === 'income' ? 'text-emerald-600' : 'text-brand-secondary'}`}>
                          {tx.type === 'income' ? '+' : '-'}{tx.amount.toLocaleString()}€
                        </p>
                        {hasBeneficiaries && !isExpanded && (
                          <span className="text-[8px] font-black uppercase tracking-widest text-brand-primary/40 bg-brand-primary/5 px-2 py-0.5 border border-brand-primary/10">
                            Familiar (+{metadata.beneficiaries.length - 1})
                          </span>
                        )}
                      </div>
                    </div>

                    <AnimatePresence>
                      {isExpanded && metadata && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden bg-brand-primary/[0.01]"
                        >
                          <div className="px-6 md:px-24 py-6 border-t border-brand-secondary/5 space-y-4">
                            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-primary/40 border-b border-brand-primary/10 pb-2">Desglose del Cobro</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-8">
                              {metadata.beneficiaries.map((b: any, idx: number) => (
                                <div key={idx} className="flex items-center justify-between sm:flex-col sm:items-start gap-1 p-3 bg-white/50 border border-brand-secondary/5">
                                  <div className="flex flex-col">
                                    <span className="text-[7px] uppercase font-black tracking-[0.2em] text-brand-secondary/30">
                                      {b.type === 'head' ? 'Titular' : 'Familiar'}
                                    </span>
                                    <span className="font-serif italic text-sm text-brand-secondary">
                                      {b.name}
                                    </span>
                                  </div>
                                  <span className="font-mono text-xs font-bold text-brand-primary">
                                    {b.amount ? `${b.amount.toLocaleString()}€` : '--€'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
              {filteredMovements.length === 0 && (
                <div className="p-20 text-center text-brand-secondary/20 italic font-serif text-lg">No se han encontrado movimientos.</div>
              )}
            </div>
          </motion.div>
        ) : activeTab === 'collections' ? (
          <motion.div 
            key="collections"
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            className="space-y-8"
          >
            {/* Legend & Filter */}
            <div className="flex flex-col md:flex-row justify-between gap-6">
              <div className="flex flex-wrap gap-8 text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/30 items-center">
                 <div className="flex items-center gap-2"><div className="w-3 h-3 bg-brand-primary/20" /> Cuotas Pendientes</div>
                 <div className="flex items-center gap-2"><div className="w-3 h-3 bg-brand-secondary/20" /> Cargos Específicos</div>
                 {selectedItems.length > 0 && (
                   <button 
                     onClick={() => {
                       // Group items by user_id
                       const groups: { [key: number]: any[] } = {};
                       selectedItems.forEach(itemKey => {
                         const [userId, origin, id, month] = itemKey.split('-');
                         const uId = Number(userId);
                         if (!groups[uId]) groups[uId] = [];
                         
                         const user = users.find(u => u.id === uId);
                         const pendingQuotas = (quotaData?.users.find(qu => qu.id === uId)?.history || []).filter((h: any) => h.status === 'pending');
                         const userCharges = pendingCharges.filter(c => c.user_id === uId);

                         if (origin === 'quota') {
                           const q = pendingQuotas.find((q: any) => q.year === Number(id) && q.month === Number(month));
                           if (q) groups[uId].push({ origin: 'quota', id: `${q.year}-${q.month}`, year: q.year, month: q.month, amount: q.amount, description: `Cuota ${q.month}/${q.year}` });
                         } else {
                           const c = userCharges.find(c => c.id === Number(id));
                           if (c) groups[uId].push({ origin: 'charge', id: c.id, amount: c.amount, description: c.concept });
                         }
                       });

                       const totalCount = selectedItems.length;
                       
                       setModalConfig({
                         isOpen: true,
                         type: 'danger',
                         title: 'Eliminar Múltiples Elementos',
                         message: (
                           <div className="space-y-4">
                             <p>¿Estás seguro de que deseas eliminar estos {totalCount} elementos seleccionados?</p>
                             <div className="max-h-40 overflow-y-auto border border-brand-secondary/10 bg-brand-primary/5 p-4 space-y-4">
                               {Object.entries(groups).map(([userId, items]) => {
                                 const user = users.find(u => u.id === Number(userId));
                                 return (
                                   <div key={userId} className="space-y-1">
                                     <p className="text-[8px] font-black uppercase text-brand-primary/60">{user?.full_name}</p>
                                     {items.map((item, idx) => (
                                       <div key={idx} className="flex justify-between text-[10px] uppercase font-bold tracking-widest leading-none pl-2 border-l border-brand-secondary/20">
                                         <span className="text-brand-secondary/60">{item.description}</span>
                                         <span className="text-brand-primary font-bold">{item.amount.toLocaleString()}€</span>
                                       </div>
                                     ))}
                                   </div>
                                 );
                               })}
                             </div>
                             <p className="text-[9px] font-bold text-rose-500 uppercase text-center py-2 bg-rose-500/5 whitespace-normal leading-normal">ESTA ACCIÓN MARCARÁ LAS CUOTAS COMO EXENTAS Y ELIMINARÁ LOS CARGOS EXTRA PENDIENTES.</p>
                           </div>
                         ),
                         onConfirm: async () => {
                           try {
                             // Call bulkDelete for each user
                             for (const [userId, items] of Object.entries(groups)) {
                               await api.payments.bulkDelete({
                                 user_id: Number(userId),
                                 items: items.map(i => ({ ...i, status: 'exempt' }))
                               });
                             }
                             setSelectedItems([]);
                             fetchData();
                             setModalConfig(prev => ({ ...prev, isOpen: false }));
                           } catch (err: any) {
                             showAlert('Error', err.message, 'danger');
                           }
                         }
                       });
                     }}
                     className="flex items-center gap-2 bg-rose-500 px-4 py-2 text-white text-[9px] uppercase font-bold tracking-widest hover:bg-rose-600 transition-all shadow-lg active:scale-95"
                   >
                     <Trash2 size={12} /> ELIMINAR SELECCIONADOS ({selectedItems.length})
                   </button>
                 )}
              </div>
              
          <div className="flex bg-brand-secondary/5 p-1">
            {canManageCharges && (
              <button
                onClick={() => setShowExtraChargeModal(true)}
                className={`px-6 py-2 bg-brand-primary text-brand-bg text-[9px] font-black uppercase tracking-widest hover:bg-brand-secondary transition-all shadow-xl active:scale-95 mr-2`}
              >
                {t.users.bulkCharge || 'CARGAR EXTRA'}
              </button>
            )}
              <button
                onClick={() => setMonthFilter(0)}
                className={`px-4 py-1.5 text-[9px] font-black uppercase tracking-widest transition-all ${monthFilter === 0 ? 'bg-brand-secondary text-brand-bg shadow-lg' : 'text-brand-secondary/40 hover:text-brand-secondary/60'}`}
              >
              Tots els mesos
            </button>
            <select 
              value={monthFilter === 0 ? "" : monthFilter}
              onChange={(e) => setMonthFilter(Number(e.target.value))}
              className="bg-transparent border-none text-[9px] font-black uppercase tracking-widest focus:ring-0 px-4 cursor-pointer text-brand-secondary/60"
            >
              <option value="" disabled>Seleccionar mes</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                <option key={m} value={m}>{format(new Date(2024, m - 1), 'MMMM')}</option>
              ))}
            </select>
          </div>
        </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {filteredDebtors.map((u, i) => (
                <motion.div 
                  key={u.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="bg-brand-surface border border-brand-secondary/10 p-8 hover:border-brand-primary/30 transition-all group"
                >
                  <div className="flex justify-between items-start mb-8">
                    <div className="flex items-center gap-4">
                      {(canVerifyQuotas || canManageCharges) && (
                        <input 
                          type="checkbox"
                          className="accent-brand-primary h-5 w-5 cursor-pointer shadow-sm"
                          checked={
                            (u.pQuotas.length + u.pCharges.length) > 0 && 
                            [
                              ...(canVerifyQuotas ? u.pQuotas.map((q: any) => `${u.id}-quota-${q.year}-${q.month}`) : []),
                              ...(canManageCharges ? u.pCharges.map((c: any) => `${u.id}-charge-${c.id}`) : [])
                            ].every(key => selectedItems.includes(key))
                          }
                          onChange={(e) => {
                            const userItemKeys = [
                              ...(canVerifyQuotas ? u.pQuotas.map((q: any) => `${u.id}-quota-${q.year}-${q.month}`) : []),
                              ...(canManageCharges ? u.pCharges.map((c: any) => `${u.id}-charge-${c.id}`) : [])
                            ];
                            if (e.target.checked) {
                              setSelectedItems(prev => [...new Set([...prev, ...userItemKeys])]);
                            } else {
                              setSelectedItems(prev => prev.filter(key => !userItemKeys.includes(key)));
                            }
                          }}
                        />
                      )}
                      <div>
                        <h4 className="font-serif italic text-2xl group-hover:text-brand-primary transition-colors">{u.full_name}</h4>
                        <p className="text-[10px] font-black uppercase text-brand-secondary/30 mt-1 tracking-tighter">@{u.username} • {u.role_name}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-3xl font-serif italic text-brand-secondary">{u.totalPending.toLocaleString()}€</p>
                      <p className="text-[8px] font-black uppercase tracking-widest text-brand-primary/60 mt-1">Total Pendiente</p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {/* Quotas Section */}
                    {u.pQuotas.length > 0 && (
                      <div className="space-y-2">
                        {u.pQuotas.map((q: any) => {
                          const itemKey = `${u.id}-quota-${q.year}-${q.month}`;
                          const isExpanded = expandedDebts.includes(itemKey);
                          const hasBreakdown = q.breakdown && (q.breakdown.main_user || (q.breakdown.family_members && q.breakdown.family_members.length > 0));

                          return (
                            <div key={`${q.year}-${q.month}`} className="border-l-2 border-brand-primary overflow-hidden">
                              <div className={`flex flex-col sm:flex-row sm:items-center justify-between p-4 transition-colors gap-4 sm:gap-0 ${selectedItems.includes(itemKey) ? 'bg-brand-primary/10' : 'bg-brand-primary/5 hover:bg-brand-primary/10'}`}>
                                <div className="flex items-center gap-4 flex-1 cursor-pointer" onClick={() => hasBreakdown && toggleDebtExpand(itemKey)}>
                                  {canVerifyQuotas && (
                                    <input 
                                      type="checkbox"
                                      className="accent-brand-primary h-4 w-4 cursor-pointer shrink-0"
                                      checked={selectedItems.includes(itemKey)}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setSelectedItems(prev => [...prev, itemKey]);
                                        } else {
                                          setSelectedItems(prev => prev.filter(id => id !== itemKey));
                                        }
                                      }}
                                      onClick={(e) => e.stopPropagation()}
                                    />
                                  )}
                                  <div className="min-w-0 text-left">
                                     <div className="flex items-center gap-2">
                                       <p className="text-[10px] font-black uppercase tracking-widest truncate">Cuota {q.month}/{q.year}</p>
                                       {hasBreakdown && (
                                         <ChevronDown size={10} className={`text-brand-primary transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                                       )}
                                     </div>
                                     <p className="text-[9px] font-serif italic text-brand-secondary/40">Mensualidad ordinaria</p>
                                  </div>
                                </div>
                                <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-6 shrink-0">
                                  <span className="font-serif italic text-lg">{q.amount}€</span>
                                  {canVerifyQuotas && (
                                    <div className="flex gap-2">
                                      <button 
                                        onClick={() => handleVerifyQuota(u.id, q.year, q.month, q.amount, 'paid')}
                                        className="p-2 bg-brand-secondary text-brand-bg hover:bg-brand-primary transition-all rounded-full"
                                        title="Verificar Pago"
                                      >
                                        <CheckCircle2 size={16} />
                                      </button>
                                      <button 
                                        onClick={() => {
                                          setModalConfig({
                                            isOpen: true,
                                            type: 'danger',
                                            title: 'Eximir Cuota',
                                            message: `¿Estás seguro de que deseas eximir la cuota de ${q.month}/${q.year} para ${u.full_name}? No se generará ningún ingreso ni deuda por este mes.`,
                                            onConfirm: () => handleVerifyQuota(u.id, q.year, q.month, q.amount, 'exempt')
                                          });
                                        }}
                                        className="p-2 bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white transition-all rounded-full"
                                        title="Eximir Cuota (Eliminar deuda)"
                                      >
                                        <Trash2 size={16} />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                              <AnimatePresence>
                                {isExpanded && hasBreakdown && (
                                  <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    className="bg-brand-primary/[0.02] border-t border-brand-primary/5 px-8 py-3 space-y-2"
                                  >
                                    <div className="flex justify-between items-center text-[9px] uppercase font-bold tracking-widest text-brand-secondary/60">
                                      <span>{q.breakdown.main_user.name} (Titular)</span>
                                      <span>{q.breakdown.main_user.amount}€</span>
                                    </div>
                                    {q.breakdown.family_members.map((fm: any, idx: number) => (
                                      <div key={idx} className="flex justify-between items-center text-[9px] uppercase font-bold tracking-widest text-brand-secondary/40">
                                        <span>{fm.name} ({fm.type === 'child' ? 'Infantil' : 'Adulto'})</span>
                                        <span>{fm.amount}€</span>
                                      </div>
                                    ))}
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Extra Charges Section */}
                    {u.pCharges.length > 0 && (
                      <div className="space-y-2">
                        {u.pCharges.map((c: any) => {
                          const itemKey = `${u.id}-charge-${c.id}`;
                          const isExpanded = expandedDebts.includes(itemKey);
                          let metadata: any = null;
                          try {
                            metadata = c.metadata ? JSON.parse(c.metadata) : null;
                          } catch (e) { /* ignore */ }
                          const hasBreakdown = metadata && metadata.beneficiaries && metadata.beneficiaries.length > 0;

                          return (
                            <div key={c.id} className="border-l-2 border-brand-secondary overflow-hidden">
                              <div className={`flex flex-col sm:flex-row sm:items-center justify-between p-4 transition-colors gap-4 sm:gap-0 ${selectedItems.includes(itemKey) ? 'bg-brand-secondary/10' : 'bg-brand-secondary/5 hover:bg-brand-secondary/10'}`}>
                                <div className="flex items-start sm:items-center gap-4 flex-1 min-w-0 cursor-pointer" onClick={() => hasBreakdown && toggleDebtExpand(itemKey)}>
                                  {canManageCharges && (
                                    <input 
                                      type="checkbox"
                                      className="accent-brand-primary h-4 w-4 cursor-pointer shrink-0 mt-1 sm:mt-0"
                                      checked={selectedItems.includes(itemKey)}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setSelectedItems(prev => [...prev, itemKey]);
                                        } else {
                                          setSelectedItems(prev => prev.filter(id => id !== itemKey));
                                        }
                                      }}
                                      onClick={(e) => e.stopPropagation()}
                                    />
                                  )}
                                  <div className="min-w-0 text-left">
                                     <div className="flex items-center gap-2">
                                       <p className="text-[10px] font-black uppercase tracking-widest whitespace-normal sm:truncate block" title={c.concept}>{c.concept}</p>
                                       {hasBreakdown && (
                                         <ChevronDown size={10} className={`text-brand-secondary transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                                       )}
                                     </div>
                                     <p className="text-[9px] font-serif italic text-brand-secondary/40">Cargo extra puntual</p>
                                  </div>
                                </div>
                                <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-6 shrink-0 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-none border-brand-secondary/5">
                                  <span className="font-serif italic text-lg">{c.amount}€</span>
                                  {canManageCharges && (
                                    <div className="flex gap-2">
                                      <button 
                                        onClick={() => handleApproveCharge(c.id)}
                                        className="p-2 bg-brand-secondary text-brand-bg hover:bg-brand-primary transition-all rounded-full"
                                        title="Verificar Pago"
                                      >
                                        <CheckCircle2 size={16} />
                                      </button>
                                      <button 
                                        onClick={() => setEditingCharge({ id: c.id, concept: c.concept, amount: c.amount })}
                                        className="p-2 bg-brand-secondary/5 text-brand-secondary/40 hover:text-brand-primary transition-all rounded-full"
                                        title="Editar"
                                      >
                                        <BarChart3 size={16} className="rotate-90 scale-75" />
                                      </button>
                                      <button 
                                        onClick={() => handleDeleteCharge(c.id, 'charge')}
                                        className="p-2 bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white transition-all rounded-full"
                                      >
                                        <Trash2 size={16} />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                              <AnimatePresence>
                                {isExpanded && hasBreakdown && (
                                  <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    className="bg-brand-secondary/[0.02] border-t border-brand-secondary/5 px-8 py-3 space-y-2"
                                  >
                                    {metadata.beneficiaries.map((b: any, idx: number) => (
                                      <div key={idx} className="flex justify-between items-center text-[9px] uppercase font-bold tracking-widest text-brand-secondary/60">
                                        <span>{b.name} ({b.type === 'head' ? 'Titular' : 'Familiar'})</span>
                                        <span>{b.amount ? `${b.amount}€` : `${(c.amount / metadata.beneficiaries.length).toFixed(2)}€`}</span>
                                      </div>
                                    ))}
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
            
            {filteredDebtors.length === 0 && (
              <div className="p-20 text-center space-y-4">
                 <CheckCircle2 size={64} strokeWidth={1} className="mx-auto text-emerald-500 opacity-20" />
                 <p className="text-brand-secondary/20 italic font-serif text-xl">Sin deudas pendientes registradas.</p>
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div 
            key="statistics"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-12"
          >
            {/* Monthly Chart */}
            <div className="bg-brand-surface border border-brand-secondary/10 p-12">
               <div className="flex items-center justify-between mb-12">
                  <div>
                    <h3 className="text-3xl font-serif italic">{t.finance.monthlyOverview || 'Evolución Mensual'}</h3>
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/30 mt-2">Ingresos vs Gastos {yearFilter}/{yearFilter + 1}</p>
                  </div>
                  <BarChart3 size={32} className="text-brand-secondary/10" />
               </div>
               
               <div className="h-[400px] min-h-[400px] w-full">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                    <BarChart data={monthlyData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E5E5" />
                      <XAxis 
                        dataKey="name" 
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#666', fontSize: 10, fontWeight: 700 }}
                      />
                      <YAxis 
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#666', fontSize: 10, fontWeight: 700 }}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: '#2C2C2C', 
                          border: 'none', 
                          color: '#FFF',
                          borderRadius: '0',
                          fontSize: '12px',
                          fontFamily: 'Inter'
                        }}
                        cursor={{ fill: 'rgba(129, 35, 50, 0.05)' }}
                      />
                      <Bar dataKey="income" name="Ingresos" fill="#10B981" radius={[2, 2, 0, 0]} />
                      <Bar dataKey="expense" name="Gastos" fill="#812332" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
               </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
              {/* Categories Expense */}
              <div className="bg-brand-surface border border-brand-secondary/10 p-12">
                <div className="flex items-center gap-4 mb-12 border-b border-brand-secondary/5 pb-6">
                  <PieChartIcon className="text-brand-primary" size={24} />
                  <h3 className="text-2xl font-serif italic">Distribución de Gastos</h3>
                </div>
                <div className="h-[300px] min-h-[300px]">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                    <PieChart>
                      <Pie
                        data={expenseCategories}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={100}
                        paddingAngle={5}
                        dataKey="value"
                      >
                        {expenseCategories.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-4 mt-8">
                  {expenseCategories.map((cat, i) => (
                    <div key={cat.name} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-3 h-3" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                        <span className="text-[11px] font-bold uppercase tracking-widest text-brand-secondary/60">{cat.name}</span>
                      </div>
                      <span className="font-mono text-sm font-bold">{cat.value.toLocaleString()}€</span>
                    </div>
                  ))}
                </div>
              </div>

               {/* Categories Income */}
               <div className="bg-brand-surface border border-brand-secondary/10 p-12">
                <div className="flex items-center gap-4 mb-12 border-b border-brand-secondary/5 pb-6">
                  <TrendingUp className="text-emerald-500" size={24} />
                  <h3 className="text-2xl font-serif italic">Fuentes de Ingresos</h3>
                </div>
                <div className="h-[300px] min-h-[300px]">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                    <PieChart>
                      <Pie
                        data={incomeCategories}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={100}
                        paddingAngle={5}
                        dataKey="value"
                      >
                        {incomeCategories.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={['#10B981', '#34D399', '#6EE7B7', '#A7F3D0'][index % 4]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-4 mt-8">
                  {incomeCategories.map((cat, i) => (
                    <div key={cat.name} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-3 h-3" style={{ backgroundColor: ['#10B981', '#34D399', '#6EE7B7', '#A7F3D0'][i % 4] }} />
                        <span className="text-[11px] font-bold uppercase tracking-widest text-brand-secondary/60">{cat.name}</span>
                      </div>
                      <span className="font-mono text-sm font-bold">{cat.value.toLocaleString()}€</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Extra Charge Creation Modal */}
      {showExtraChargeModal && (
        <div className="fixed inset-0 z-[100] flex justify-center overflow-y-auto bg-brand-secondary/80 backdrop-blur-md p-8 sm:p-20">
           <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-brand-bg p-12 max-w-xl w-full shadow-2xl relative border border-brand-secondary/10 my-auto"
           >
              <button 
                onClick={() => setShowExtraChargeModal(false)}
                className="absolute top-8 right-8 p-2 hover:bg-brand-secondary/5 transition-colors"
              >
                <Plus className="rotate-45 text-brand-secondary/40" size={24} />
              </button>
              <header className="mb-12">
                <h2 className="text-5xl font-serif italic mb-2 leading-none">{t.extraCharges?.title || 'Nuevo Cargo'}.</h2>
                <div className="w-12 h-0.5 bg-brand-primary mt-4" />
                <p className="text-brand-secondary/40 mt-6 uppercase text-[9px] font-bold tracking-[0.2em]">{t.extraCharges?.formSubtitle}</p>
              </header>

              <form onSubmit={handleCreateExtraCharge} className="space-y-10">
                 <div className="grid grid-cols-2 gap-10">
                    <div className="space-y-2 group">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">{t.extraCharges?.amount || 'Importe'}</label>
                       <input required type="number" step="0.01" className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-xl"
                         placeholder="0.00" value={extraCharge.amount} onChange={e => setExtraCharge({...extraCharge, amount: e.target.value})} />
                    </div>
                    <div className="space-y-2 group">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">{t.extraCharges?.concept || 'Concepto'}</label>
                       <input required className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-serif italic text-xl"
                         placeholder="Ex: Llibret" value={extraCharge.concept} onChange={e => setExtraCharge({...extraCharge, concept: e.target.value})} />
                    </div>
                 </div>

                 <div className="space-y-6">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40">{t.census.views || 'Destinatarios'}</label>
                    <div className="grid grid-cols-1 gap-3">
                       {[
                         { id: 'all', label: 'Todos los usuarios (Titulares)', hint: 'Solo se carga al titular de cada cuenta' },
                         { id: 'families', label: 'Todos los usuarios y familiares', hint: 'Se aplica el cargo a cada miembro aprobado de la unidad familiar' },
                         { id: 'selected', label: 'Usuario específico', hint: 'Seleccione un titular de la lista' }
                       ].map(option => (
                         <label key={option.id} className={`p-4 border transition-all cursor-pointer ${extraCharge.scope === option.id ? 'bg-brand-primary/5 border-brand-primary' : 'border-brand-secondary/10 hover:border-brand-secondary/30'}`}>
                           <div className="flex items-center gap-3">
                             <input 
                               type="radio" 
                               name="scope" 
                               checked={extraCharge.scope === option.id}
                               onChange={() => setExtraCharge({ ...extraCharge, scope: option.id as any })}
                               className="text-brand-primary focus:ring-brand-primary"
                             />
                             <div className="flex-1">
                               <p className="text-[11px] font-bold uppercase tracking-wider">{option.label}</p>
                               <p className="text-[9px] text-brand-secondary/30 italic mt-0.5">{option.hint}</p>
                             </div>
                           </div>
                         </label>
                       ))}
                    </div>
                 </div>

                 {extraCharge.scope === 'selected' && (
                    <div className="space-y-2 group animate-in slide-in-from-top-2">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">Seleccionar Usuario</label>
                       <select required className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-bold uppercase text-[10px] tracking-widest appearance-none"
                         value={extraCharge.selected_user_id} onChange={e => setExtraCharge({...extraCharge, selected_user_id: e.target.value})}>
                          <option value="">-- Seleccionar --</option>
                          {users
                            .filter(u => u.role_name?.toLowerCase() !== 'administrador' && u.username !== 'admin')
                            .map(u => <option key={u.id} value={u.id}>{u.full_name} ({u.username})</option>)}
                       </select>
                    </div>
                 )}

                 <div className="pt-8">
                    <button className="w-full h-16 bg-brand-secondary text-brand-bg font-bold uppercase tracking-widest text-[11px] hover:bg-brand-primary transition-all shadow-xl shadow-brand-primary/10">
                       {t.extraCharges?.submit || 'Aplicar Cargo'}
                    </button>
                 </div>
              </form>
           </motion.div>
        </div>
      )}
      {showAddModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-brand-secondary/80 backdrop-blur-md p-4 sm:p-8">
           <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-brand-bg p-8 md:p-12 max-w-xl w-full shadow-2xl relative border border-brand-secondary/10 flex flex-col max-h-[95vh]"
           >
              <button 
                onClick={() => setShowAddModal(false)}
                className="absolute top-6 right-6 p-2 hover:bg-brand-secondary/5 transition-colors z-10"
              >
                <Plus className="rotate-45 text-brand-secondary/40" size={24} />
              </button>
              
              <div className="overflow-y-auto flex-1 no-scrollbar pr-2">
                <header className="mb-8">
                  <h2 className="text-4xl md:text-5xl font-serif italic mb-2 leading-none">{t.finance.addNew}.</h2>
                  <div className="w-12 h-0.5 bg-brand-primary mt-4" />
                </header>

                <form onSubmit={handleAdd} className="space-y-6 md:space-y-8">
                   <div className="flex bg-brand-secondary/5 p-1 rounded-none">
                      {['expense', 'income'].map((type) => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setNewTx({ ...newTx, type: type as any, category_name: categoriesByGroup[type as 'income'|'expense'][0] || '' })}
                          className={`flex-1 py-3 text-[10px] font-bold uppercase tracking-widest transition-all ${
                            newTx.type === type ? 'bg-brand-secondary text-brand-bg' : 'text-brand-secondary/30 hover:text-brand-secondary'
                          }`}
                        >
                          {type === 'income' ? 'Ingreso' : 'Gasto'}
                        </button>
                      ))}
                   </div>

                   <div className="grid grid-cols-2 gap-8 md:gap-10">
                      <div className="space-y-1 group">
                         <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">Import (€)</label>
                         <input required type="number" step="0.01" className="w-full px-0 py-2 md:py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-xl"
                           placeholder="0.00" value={newTx.amount} onChange={e => setNewTx({...newTx, amount: e.target.value})} />
                      </div>
                      <div className="space-y-1 group">
                         <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">Categoria</label>
                         <select className="w-full px-0 py-2 md:py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-bold uppercase text-[10px] tracking-widest appearance-none"
                           value={newTx.category_name} onChange={e => setNewTx({...newTx, category_name: e.target.value})}>
                            {categoriesByGroup[newTx.type as 'income'|'expense'].map(c => <option key={c} value={c}>{c}</option>)}
                         </select>
                      </div>
                   </div>

                   <div className="space-y-1 group">
                      <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">Concepte / Descripció</label>
                      <input required className="w-full px-0 py-2 md:py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-serif italic text-xl"
                        placeholder="Ej: Pago banda de música" value={newTx.description} onChange={e => setNewTx({...newTx, description: e.target.value})} />
                   </div>

                   <div className="space-y-1 group">
                      <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">Data</label>
                      <input type="date" className="w-full px-0 py-2 md:py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-sm"
                        value={newTx.date} onChange={e => setNewTx({...newTx, date: e.target.value})} />
                   </div>

                   <div className="space-y-1 group">
                      <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">Assignar a Membre (Opcional)</label>
                      <select className="w-full px-0 py-2 md:py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-bold uppercase text-[10px] tracking-widest appearance-none"
                        value={newTx.user_id} onChange={e => setNewTx({...newTx, user_id: e.target.value})}>
                         <option value="">Cap membre (General)</option>
                         {users.map(u => <option key={u.id} value={u.id}>{u.full_name} ({u.username})</option>)}
                      </select>
                   </div>

                   <div className="pt-4 md:pt-8">
                      <button className="w-full h-16 bg-brand-secondary text-brand-bg font-bold uppercase tracking-widest text-[11px] hover:bg-brand-primary transition-all active:scale-[0.98]">
                         Registrar Moviment
                      </button>
                   </div>
                </form>
              </div>
           </motion.div>
        </div>
      )}
      {/* Edit Charge Modal */}
      {editingCharge && (
        <div className="fixed inset-0 z-[100] flex justify-center overflow-y-auto bg-brand-secondary/80 backdrop-blur-md p-8 sm:p-20">
           <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-brand-bg p-12 max-w-lg w-full shadow-2xl relative border border-brand-secondary/10 my-auto"
           >
              <button 
                onClick={() => setEditingCharge(null)}
                className="absolute top-8 right-8 p-2 hover:bg-brand-secondary/5 transition-colors"
              >
                <Plus className="rotate-45 text-brand-secondary/40" size={24} />
              </button>
              <h2 className="text-5xl font-serif italic mb-12 leading-none text-brand-secondary">{t.common.edit} {t.sidebar.extraCharges}.</h2>
              
              <form onSubmit={handleUpdateCharge} className="space-y-10">
                <div className="space-y-2 group">
                  <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors italic">{t.extraCharges.concept}</label>
                  <input required className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-serif italic text-xl" 
                    value={editingCharge.concept} 
                    onChange={e => setEditingCharge({...editingCharge, concept: e.target.value})} />
                </div>
                
                <div className="space-y-2 group">
                  <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">{t.extraCharges.amount}</label>
                  <input required type="number" step="0.01" className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-xl" 
                    value={editingCharge.amount} 
                    onChange={e => setEditingCharge({...editingCharge, amount: e.target.value})} />
                </div>

                <div className="pt-8">
                  <button className="w-full h-16 bg-brand-secondary text-brand-bg font-bold uppercase tracking-widest text-[11px] hover:bg-brand-primary transition-all shadow-xl shadow-brand-primary/10">
                    {t.common.save}
                  </button>
                </div>
              </form>
           </motion.div>
        </div>
      )}

      <Modal 
        {...modalConfig} 
        onClose={() => setModalConfig(prev => ({ ...prev, isOpen: false }))} 
      />
    </div>
  );
}
