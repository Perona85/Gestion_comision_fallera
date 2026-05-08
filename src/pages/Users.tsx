import { useState, useEffect, type FormEvent, type ReactNode } from 'react';
import { api } from '../api';
import { User, Role } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Plus, Trash2, Download, Filter, UserPlus, Phone, Mail, UserCheck, Ban, Edit2, X, Shield, Eye, EyeOff, Camera, UserCircle } from 'lucide-react';
import { saveAs } from 'file-saver';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useLanguage } from '../contexts/LanguageContext';
import Modal from '../components/Modal';
import { isValidDNI } from '../lib/validation';

export default function Users({ user: currentUser }: { user: User }) {
  const [users, setUsers] = useState<User[]>([]);
  const [balances, setBalances] = useState<Record<number, any>>({});
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [selectedUsers, setSelectedUsers] = useState<number[]>([]);
  const [showChargeModal, setShowChargeModal] = useState(false);
  const [includeFamilies, setIncludeFamilies] = useState(false);
  const [newCharge, setNewCharge] = useState({ concept: '', amount: '' });
  const [selectedFamilyMembers, setSelectedFamilyMembers] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'blocked'>('all');
  const [sortConfig, setSortConfig] = useState<{ key: keyof User; direction: 'asc' | 'desc' } | null>({
    key: 'full_name',
    direction: 'asc'
  });
  const { t } = useLanguage();

  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    type: 'danger' | 'info' | 'prompt';
    title: string;
    message: ReactNode;
    confirmText?: string;
    onConfirm: (val?: string) => void;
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

  const isAdmin = currentUser.role_name?.toLowerCase() === 'administrador';
  const canModifyHonoraryTitles = isAdmin || currentUser.can_view_census === 1;
  const canManageCharges = isAdmin || currentUser.can_manage_charges === 1;
  const canVerifyQuotas = isAdmin || currentUser.can_verify_quotas === 1;
  const canViewFinancialData = canManageCharges || canVerifyQuotas;

  const handleUpdateStatus = async (id: number, u: User, status: string) => {
    try {
      await api.users.update(id, { ...u, status });
      fetchData();
    } catch (err: any) { showAlert('Error', err.message); }
  };

  const handleEditUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    
    if (editingUser.dni && !isValidDNI(editingUser.dni)) {
      showAlert('Error', 'El DNI introducido no es válido.');
      return;
    }

    if (editingUser.password && editingUser.password !== (editingUser as any).confirmPassword) {
      showAlert('Error', t.users.passwordsDontMatch);
      return;
    }

    if (editingUser.family_members?.some((m: any) => m.relationship === 'spouse' && !m.dni)) {
      showAlert('Error', t.profile.dniRequired);
      return;
    }

    try {
      await api.users.update(editingUser.id, editingUser);
      setEditingUser(null);
      fetchData();
    } catch (err: any) { showAlert('Error', err.message); }
  };
  const [newUser, setNewUser] = useState({
    username: '',
    password: '',
    confirmPassword: '',
    full_name: '',
    dni: '',
    phone: '',
    email: '',
    birth_date: '',
    registration_date: new Date().toISOString().split('T')[0],
    role_name: 'Usuario',
    honorary_title: '',
    family_members: [] as any[],
    linked_from_user_id: null as number | null,
    linked_from_member_id: null as string | null
  });
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [u, r, b] = await Promise.all([
        api.users.list(), 
        api.roles.list(),
        canViewFinancialData ? api.users.balances() : Promise.resolve([])
      ]);
      setUsers(u);
      setRoles(r);
      const balanceMap: Record<number, any> = {};
      b.forEach((item: any) => { balanceMap[item.user_id] = item; });
      setBalances(balanceMap);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCharge = async (e: FormEvent) => {
    e.preventDefault();
    if (selectedUsers.length === 0) return showAlert('Error', t.extraCharges.selectAtLeastOne);
    try {
      await api.charges.create({
        user_ids: selectedUsers,
        concept: newCharge.concept,
        amount: parseFloat(newCharge.amount),
        family_member_ids: selectedFamilyMembers,
        include_families: includeFamilies
      });
      setShowChargeModal(false);
      setNewCharge({ concept: '', amount: '' });
      setSelectedFamilyMembers([]);
      setIncludeFamilies(false);
      setSelectedUsers([]);
      showAlert('OK', t.users.successCharge);
      fetchData();
    } catch (err: any) {
      showAlert('Error', err.message);
    }
  };

  const handleAddUser = async (e: FormEvent) => {
    e.preventDefault();
    
    if (newUser.dni && !isValidDNI(newUser.dni)) {
      showAlert('Error', 'El DNI introducido no es válido.');
      return;
    }

    if (newUser.password && newUser.password !== newUser.confirmPassword) {
      showAlert('Error', t.users.passwordsDontMatch);
      return;
    }

    if (newUser.family_members?.some((m: any) => m.relationship === 'spouse' && !m.dni)) {
      showAlert('Error', t.profile.dniRequired);
      return;
    }

    try {
      await api.users.create(newUser);
      setShowAddModal(false);
      fetchData();
    } catch (err: any) {
      showAlert('Error', err.message);
    }
  };

  const handleDeleteUser = (id: number) => {
    setModalConfig({
      isOpen: true,
      type: 'danger',
      title: 'Donar de baixa',
      message: '¿Seguro que quieres dar de baja a este fallero?',
      confirmText: 'Baixa',
      onConfirm: async () => {
        try {
          await api.users.delete(id);
          setModalConfig(prev => ({ ...prev, isOpen: false }));
          fetchData();
        } catch (err: any) {
          showAlert('Error', err.message);
        }
      }
    });
  };

  const exportCensusToExcel = () => {
    const ws = XLSX.utils.json_to_sheet(users.map(u => ({
      [t.users.table.member]: u.full_name,
      [t.users.table.id]: u.dni,
      [t.sidebar.finance]: u.phone,
      'Email': u.email,
      [t.users.table.role]: u.role_name,
      [t.users.table.status]: u.status
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Cens");
    XLSX.writeFile(wb, "Cens.xlsx");
  };

  const exportCensusToPDF = () => {
    const doc = new jsPDF() as any;
    doc.text(t.users.title, 14, 15);
    autoTable(doc, {
      head: [[t.users.table.member, t.users.table.id, t.sidebar.finance, 'Email', t.users.table.role]],
      body: users.map(u => [u.full_name, u.dni, u.phone, u.email, u.role_name]),
      startY: 20,
    });
    doc.save("Cens.pdf");
  };

  const exportAllBalancesToExcel = async () => {
    setLoading(true);
    try {
      const bData = await api.users.balances();
      const report = bData.map((b: any) => ({
        [t.users.table.member]: b.full_name,
        [t.users.table.id]: b.username,
        [t.users.table.totalPaid]: b.total_paid,
        [t.users.table.totalCharges]: b.total_charges,
        [t.users.table.balance]: b.total_paid - b.total_charges,
        [t.security.status.title]: b.debt > 0 ? 'Pendent' : 'OK'
      }));
      const ws = XLSX.utils.json_to_sheet(report);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Saldos");
      XLSX.writeFile(wb, "Balances_Globales.xlsx");
    } finally {
      setLoading(false);
    }
  };

  const exportAllBalancesToPDF = async () => {
    setLoading(true);
    try {
      const bData = await api.users.balances();
      const doc = new jsPDF() as any;
      doc.text("Resum de Saldos Global de la Falla", 14, 15);
      autoTable(doc, {
        head: [[t.users.table.member, t.users.table.totalPaid, t.users.table.totalCharges, t.users.table.balance]],
        body: bData.map((b: any) => [
          b.full_name,
          `${b.total_paid.toLocaleString()}€`,
          `${b.total_charges.toLocaleString()}€`,
          `${(b.total_paid - b.total_charges).toLocaleString()}€`
        ]),
        startY: 20,
        styles: { fontSize: 8 }
      });
      doc.save("Balances_Globales.pdf");
    } finally {
      setLoading(false);
    }
  };

  const filteredUsers = users.filter(u => {
    const matchesSearch = (u.full_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.username || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.dni?.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesStatus = statusFilter === 'all' || u.status === statusFilter;
    
    return matchesSearch && matchesStatus;
  });

  const sortedUsers = [...filteredUsers].sort((a, b) => {
    if (!sortConfig) return 0;
    
    let aValue: any = a[sortConfig.key as keyof User];
    let bValue: any = b[sortConfig.key as keyof User];

    if (typeof aValue === 'string') aValue = aValue.toLowerCase();
    if (typeof bValue === 'string') bValue = bValue.toLowerCase();

    if (aValue === bValue) return 0;
    if (aValue === null || aValue === undefined) return 1;
    if (bValue === null || bValue === undefined) return -1;

    if (sortConfig.direction === 'asc') {
      return aValue > bValue ? 1 : -1;
    } else {
      return aValue < bValue ? 1 : -1;
    }
  });

  const requestSort = (key: keyof User) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const getSortIcon = (key: keyof User) => {
    if (!sortConfig || sortConfig.key !== key) return <Filter size={10} className="ml-1 opacity-0 group-hover:opacity-100 transition-opacity" />;
    return sortConfig.direction === 'asc' ? <Plus size={10} className="ml-1 rotate-45" /> : <Plus size={10} className="ml-1" />;
  };

  const stats = {
    total: users.length,
    active: users.filter(u => u.status === 'active').length,
    pending: users.filter(u => u.status === 'pending').length,
    blocked: users.filter(u => u.status === 'blocked').length
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-brand-secondary/10 px-4 md:px-0">
        <div className="flex-1">
          <h1 className="text-3xl md:text-4xl font-serif italic mb-2 leading-none">{t.users.title}</h1>
          <p className="text-brand-secondary/40 dark:text-brand-secondary/60 mt-2 md:mt-4 max-w-sm text-xs md:text-sm">{t.users.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 md:gap-3">
           {canViewFinancialData && (
             <div className="flex flex-wrap gap-3 items-center">
               <button onClick={exportAllBalancesToPDF} className="flex items-center gap-2 bg-brand-primary text-brand-bg px-4 py-2 text-[10px] uppercase font-bold tracking-widest hover:bg-brand-secondary transition-all shadow-lg group">
                  <Download size={12} className="group-hover:translate-y-0.5 transition-transform" /> {t.users.table.balance} PDF
               </button>
               <button onClick={exportAllBalancesToExcel} className="flex items-center gap-2 bg-brand-primary text-brand-bg px-4 py-2 text-[10px] uppercase font-bold tracking-widest hover:bg-brand-secondary transition-all shadow-lg group">
                  <Download size={12} className="group-hover:translate-y-0.5 transition-transform" /> {t.users.table.balance} Excel
               </button>
               <div className="hidden xl:block w-px h-8 bg-brand-secondary/10 mx-2" />
             </div>
           )}
           <div className="flex flex-wrap gap-3">
             <button onClick={exportCensusToPDF} className="flex items-center gap-2 bg-brand-surface px-4 py-2 border border-brand-secondary/20 text-[10px] uppercase font-bold tracking-widest hover:bg-brand-secondary hover:text-brand-bg transition-all">
                Cens PDF
             </button>
             <button onClick={exportCensusToExcel} className="flex items-center gap-2 bg-brand-surface px-4 py-2 border border-brand-secondary/20 text-[10px] uppercase font-bold tracking-widest hover:bg-brand-secondary hover:text-brand-bg transition-all">
                Cens Excel
             </button>
           </div>
            {isAdmin && (
              <div className="flex flex-wrap gap-3 w-full sm:w-auto">
                {selectedUsers.length > 0 && (
                  <button 
                   onClick={() => setShowChargeModal(true)}
                   className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-brand-secondary text-brand-bg px-6 py-2 text-[10px] uppercase font-bold tracking-widest hover:bg-brand-primary transition-all shadow-lg"
                  >
                     {t.users.bulkCharge} ({selectedUsers.length})
                  </button>
                )}
               <button 
                onClick={() => setShowAddModal(true)}
                className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-brand-primary text-brand-bg px-6 py-2 text-[10px] uppercase font-bold tracking-widest hover:bg-brand-secondary transition-all"
               >
                  {t.users.addNew}
               </button>
              </div>
           )}
        </div>
      </header>

      {/* Summary Statistics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <button 
          onClick={() => setStatusFilter('all')}
          className={`bg-brand-surface border transition-all p-4 md:p-6 shadow-sm text-left group ${statusFilter === 'all' ? 'border-brand-primary ring-1 ring-brand-primary/20 bg-brand-primary/5' : 'border-brand-secondary/10 hover:border-brand-secondary/30'}`}
        >
          <div className="flex items-center gap-2 md:gap-3 mb-2 md:mb-4 text-brand-secondary/40 group-hover:text-brand-secondary transition-colors">
            <Shield size={14} className="shrink-0" />
            <span className="text-[8px] md:text-[10px] uppercase font-bold tracking-widest truncate">Total Falleros</span>
          </div>
          <p className="text-3xl md:text-4xl font-serif italic text-brand-secondary leading-none">{stats.total}</p>
        </button>
        <button 
          onClick={() => setStatusFilter('active')}
          className={`bg-brand-surface border transition-all p-4 md:p-6 shadow-sm text-left group ${statusFilter === 'active' ? 'border-emerald-500 ring-1 ring-emerald-500/20 bg-emerald-500/5' : 'border-brand-secondary/10 hover:border-brand-secondary/30'}`}
        >
          <div className="flex items-center gap-2 md:gap-3 mb-2 md:mb-4 text-emerald-600/60 group-hover:text-emerald-600 transition-colors">
            <UserCheck size={14} className="shrink-0" />
            <span className="text-[8px] md:text-[10px] uppercase font-bold tracking-widest truncate">Aprobados</span>
          </div>
          <p className="text-3xl md:text-4xl font-serif italic text-emerald-600 leading-none">{stats.active}</p>
        </button>
        <button 
          onClick={() => setStatusFilter('pending')}
          className={`bg-brand-surface border transition-all p-4 md:p-6 shadow-sm text-left group ${statusFilter === 'pending' ? 'border-amber-500 ring-1 ring-amber-500/20 bg-amber-500/5' : 'border-brand-secondary/10 hover:border-brand-secondary/30'}`}
        >
          <div className="flex items-center gap-2 md:gap-3 mb-2 md:mb-4 text-amber-600/60 group-hover:text-amber-600 transition-colors">
            <Shield size={14} className="text-amber-600/40 shrink-0" />
            <span className="text-[8px] md:text-[10px] uppercase font-bold tracking-widest truncate">Sin Aprobar</span>
          </div>
          <p className="text-3xl md:text-4xl font-serif italic text-amber-600 leading-none">{stats.pending}</p>
        </button>
        <button 
          onClick={() => setStatusFilter('blocked')}
          className={`bg-brand-surface border transition-all p-4 md:p-6 shadow-sm text-left group ${statusFilter === 'blocked' ? 'border-rose-500 ring-1 ring-rose-500/20 bg-rose-500/5' : 'border-brand-secondary/10 hover:border-brand-secondary/30'}`}
        >
          <div className="flex items-center gap-2 md:gap-3 mb-2 md:mb-4 text-rose-600/60 group-hover:text-rose-600 transition-colors">
            <Ban size={14} className="shrink-0" />
            <span className="text-[8px] md:text-[10px] uppercase font-bold tracking-widest truncate">Bloqueados</span>
          </div>
          <p className="text-3xl md:text-4xl font-serif italic text-rose-600 leading-none">{stats.blocked}</p>
        </button>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col md:flex-row gap-0 items-stretch border border-brand-secondary/10 bg-brand-surface transition-colors">
        <div className="relative flex-1">
          <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-brand-secondary/20" size={16} />
          <input 
            type="text" 
            placeholder={t.users.searchPlaceholder}
            className="w-full pl-14 pr-6 py-5 bg-transparent outline-none text-sm font-medium"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="flex border-l border-brand-secondary/10">
          <select 
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-8 py-5 bg-transparent outline-none text-[10px] uppercase font-bold tracking-widest text-brand-secondary cursor-pointer border-r border-brand-secondary/10"
          >
            <option value="all">Filtre d'Estat: Tots</option>
            <option value="active">Solo Aprobados</option>
            <option value="pending">Solo Sin Aprobar</option>
            <option value="blocked">Solo Bloqueados</option>
          </select>
          <button className="flex items-center gap-2 px-8 py-5 text-[10px] uppercase font-bold tracking-widest text-brand-secondary/40 hover:text-brand-secondary transition-colors">
            <Filter size={14} />
          </button>
        </div>
      </div>

      {/* Content - Desktop Table View */}
      <div className="hidden lg:block border border-brand-secondary/10 bg-brand-surface transition-colors shadow-sm relative">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse table-auto">
            <thead className="sticky top-0 z-20 bg-brand-surface shadow-[0_1px_0_rgba(0,0,0,0.1)]">
              <tr className="border-b border-brand-secondary/10">
                {isAdmin && (
                  <th className="px-6 py-5 w-16 sticky left-0 bg-brand-surface z-30">
                    <input 
                      type="checkbox"
                      className="w-4 h-4 rounded-none border-brand-secondary/20 text-brand-primary focus:ring-brand-primary cursor-pointer"
                      checked={selectedUsers.length === filteredUsers.length && filteredUsers.length > 0}
                      onChange={(e) => {
                        if (e.target.checked) setSelectedUsers(filteredUsers.map(u => u.id));
                        else setSelectedUsers([]);
                      }}
                    />
                  </th>
                )}
                <th 
                  onClick={() => requestSort('full_name')}
                  className="px-6 py-5 w-auto max-w-[250px] micro-label sticky left-[64px] bg-brand-surface z-30 cursor-pointer group hover:bg-brand-secondary/5 transition-colors"
                >
                  <div className="flex items-center">
                    {t.users.table.member}
                    {getSortIcon('full_name')}
                  </div>
                </th>
                <th 
                  onClick={() => requestSort('dni')}
                  className="px-6 py-5 w-32 micro-label cursor-pointer group hover:bg-brand-secondary/5 transition-colors"
                >
                  <div className="flex items-center">
                    {t.users.table.id}
                    {getSortIcon('dni')}
                  </div>
                </th>
                <th 
                  onClick={() => requestSort('role_name')}
                  className="px-6 py-5 w-32 micro-label cursor-pointer group hover:bg-brand-secondary/5 transition-colors"
                >
                  <div className="flex items-center">
                    {t.users.table.role}
                    {getSortIcon('role_name')}
                  </div>
                </th>
                <th 
                  onClick={() => requestSort('status')}
                  className="px-6 py-5 w-32 micro-label cursor-pointer group hover:bg-brand-secondary/5 transition-colors"
                >
                  <div className="flex items-center">
                    {t.users.table.status}
                    {getSortIcon('status')}
                  </div>
                </th>
                <th className="px-6 py-5 w-24 micro-label text-center">{t.users.family}</th>
                <th className="px-4 py-5 w-48 bg-brand-surface sticky right-0 z-30 shadow-[-10px_0_15px_-5px_rgba(0,0,0,0.05)] border-l border-brand-secondary/5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-secondary/5">
              {sortedUsers.map((u, i) => (
                <motion.tr 
                  key={u.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: i * 0.01 }}
                  className={`${selectedUsers.includes(u.id) ? 'bg-brand-primary/5' : 'hover:bg-brand-secondary/[0.02]'} transition-colors group cursor-pointer`}
                  onClick={() => {
                    if (!isAdmin) return;
                    if (selectedUsers.includes(u.id)) setSelectedUsers(selectedUsers.filter(id => id !== u.id));
                    else setSelectedUsers([...selectedUsers, u.id]);
                  }}
                >
                  {isAdmin && (
                    <td className="px-6 py-4 sticky left-0 bg-inherit z-10">
                      <input 
                        type="checkbox"
                        className="w-4 h-4 rounded-none border-brand-secondary/20 text-brand-primary focus:ring-brand-primary cursor-pointer"
                        checked={selectedUsers.includes(u.id)}
                        onChange={() => {}} // Controlled by row click
                      />
                    </td>
                  )}
                  <td className="px-6 py-4 sticky left-[64px] bg-inherit z-10 border-r border-brand-secondary/5 shadow-[5px_0_10px_-5px_rgba(0,0,0,0.02)]">
                    <div className="flex items-center gap-4 max-w-[250px]">
                      <div className="w-10 h-10 bg-brand-secondary/10 dark:bg-brand-secondary/30 rounded-none flex items-center justify-center font-bold text-brand-secondary/20 text-xs flex-shrink-0">
                        {(u.username || 'U')[0].toUpperCase()}
                      </div>
                      <div className="truncate">
                        <div className="flex items-center gap-2 mb-1">
                          <p className="font-serif italic text-lg text-brand-secondary leading-none truncate">{u.full_name || u.username}</p>
                          {(u.family_members || []).some((m: any) => m.status === 'pending') && (
                            <div className="w-2 h-2 bg-rose-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(244,63,94,0.3)] flex-shrink-0" />
                          )}
                        </div>
                        <p className="font-mono text-[9px] text-brand-primary uppercase tracking-tighter truncate">@{u.username}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="space-y-1 font-mono text-[10px] text-brand-secondary/60">
                      <p>{u.dni || t.users.noDNI}</p>
                      <p>{u.phone || '--'}</p>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-brand-secondary/80">
                      {u.role_name}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center">
                       <span className={`px-2 py-1 text-[9px] font-black uppercase tracking-widest border transition-colors ${
                         u.status === 'active' 
                           ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 group-hover:bg-emerald-500 group-hover:text-white' 
                           : u.status === 'pending'
                             ? 'bg-amber-500/10 text-amber-600 border-amber-500/20 animate-pulse'
                             : 'bg-rose-500/10 text-rose-600 border-rose-500/20 group-hover:bg-rose-500 group-hover:text-white'
                       }`}>
                         {u.status === 'active' ? t.common.active : u.status === 'pending' ? t.security.status.pending : t.security.status.blocked}
                       </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <span className="font-mono text-xs text-brand-secondary/40">
                        {Array.isArray(u.family_members) ? u.family_members.length : 0}
                      </span>
                      {(u.family_members || []).some((m: any) => m.status === 'pending') && (
                        <div className="w-1.5 h-1.5 bg-rose-500 rounded-full" />
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-4 text-right sticky right-0 bg-inherit z-10 border-l border-brand-secondary/5 shadow-[-10px_0_15px_-5px_rgba(0,0,0,0.05)]">
                    <div className="flex items-center justify-end gap-1.5 overflow-x-visible">
                      {isAdmin && u.status === 'pending' && (
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleUpdateStatus(u.id, u, 'active'); }}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500 hover:text-white transition-all text-[9px] font-black uppercase tracking-tighter"
                        >
                          <UserCheck size={12} />
                        </button>
                      )}
                      
                      {isAdmin && u.status === 'active' && u.id !== currentUser.id && (
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleUpdateStatus(u.id, u, 'blocked'); }}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/10 text-amber-600 hover:bg-amber-500 hover:text-white transition-all text-[9px] font-black uppercase tracking-tighter"
                        >
                          <Ban size={12} />
                        </button>
                      )}

                      {isAdmin && u.status === 'blocked' && (
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleUpdateStatus(u.id, u, 'active'); }}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500 hover:text-white transition-all text-[9px] font-black uppercase tracking-tighter"
                        >
                          <UserCheck size={12} />
                        </button>
                      )}

                      {isAdmin && (
                        <button 
                          onClick={(e) => { e.stopPropagation(); setEditingUser(u); }}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-secondary/5 text-brand-secondary/60 hover:bg-brand-secondary hover:text-brand-bg transition-all text-[9px] font-black uppercase tracking-tighter"
                        >
                          <Edit2 size={12} />
                        </button>
                      )}

                      {isAdmin && u.id !== currentUser.id && (
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleDeleteUser(u.id); }}
                          className="p-1.5 text-rose-500 hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Content - Mobile Card View */}
      <div className="grid grid-cols-1 gap-4 lg:hidden">
        {sortedUsers.map((u, i) => (
          <motion.div
            key={u.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className={`p-6 border border-brand-secondary/10 bg-brand-surface relative ${selectedUsers.includes(u.id) ? 'border-brand-primary ring-1 ring-brand-primary/20' : ''}`}
            onClick={() => {
              if (!isAdmin) return;
              if (selectedUsers.includes(u.id)) setSelectedUsers(selectedUsers.filter(id => id !== u.id));
              else setSelectedUsers([...selectedUsers, u.id]);
            }}
          >
            <div className="flex justify-between items-start mb-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-brand-secondary/5 flex items-center justify-center font-bold text-brand-secondary/20 font-serif italic text-xl">
                  {u.username[0].toUpperCase()}
                </div>
                <div>
                  <h3 className="font-serif italic text-xl text-brand-secondary leading-tight">{u.full_name || u.username}</h3>
                  <p className="font-mono text-[10px] text-brand-primary uppercase tracking-widest mt-1">@{u.username}</p>
                </div>
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className={`px-2 py-1 text-[8px] font-black uppercase tracking-widest border ${
                   u.status === 'active' 
                     ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' 
                     : u.status === 'pending'
                       ? 'bg-amber-500/10 text-amber-600 border-amber-500/20 animate-pulse'
                       : 'bg-rose-500/10 text-rose-600 border-rose-500/20'
                 }`}>
                   {u.status === 'active' ? t.common.active : u.status === 'pending' ? t.security.status.pending : t.security.status.blocked}
                </span>
                <span className="text-[9px] font-bold uppercase tracking-widest text-brand-secondary/40">{u.role_name}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 py-4 border-y border-brand-secondary/5 mb-4">
              <div className="space-y-1">
                <p className="text-[8px] uppercase font-black tracking-widest text-brand-secondary/20">Identificación</p>
                <p className="font-mono text-xs text-brand-secondary/60">{u.dni || 'Sense DNI'}</p>
              </div>
              <div className="space-y-1 text-right">
                <p className="text-[8px] uppercase font-black tracking-widest text-brand-secondary/20">Teléfono</p>
                <p className="font-mono text-xs text-brand-secondary/60">{u.phone || '--'}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[8px] uppercase font-black tracking-widest text-brand-secondary/20">Familiares</p>
                <p className="font-mono text-xs text-brand-secondary/60">{Array.isArray(u.family_members) ? u.family_members.length : 0} membres</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              {isAdmin && u.status === 'pending' && (
                <button onClick={(e) => { e.stopPropagation(); handleUpdateStatus(u.id, u, 'active'); }} className="flex-1 py-3 bg-emerald-500 text-brand-bg text-[9px] font-black uppercase tracking-widest flex items-center justify-center gap-2"><UserCheck size={14}/> Validar</button>
              )}
              {isAdmin && (
                <button onClick={(e) => { e.stopPropagation(); setEditingUser(u); }} className="flex-1 py-3 bg-brand-secondary text-brand-bg text-[9px] font-black uppercase tracking-widest flex items-center justify-center gap-2"><Edit2 size={14}/> Editar</button>
              )}
              {isAdmin && u.id !== currentUser.id && (
                <button onClick={(e) => { e.stopPropagation(); handleDeleteUser(u.id); }} className="p-3 bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white transition-all"><Trash2 size={16}/></button>
              )}
            </div>
          </motion.div>
        ))}
      </div>


      {/* Modals */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-brand-secondary/80 backdrop-blur-md p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-brand-bg p-12 max-w-2xl w-full max-h-[90vh] overflow-auto shadow-2xl relative border border-brand-secondary/10"
            >
              <button 
                onClick={() => setShowAddModal(false)}
                className="absolute top-8 right-8 p-2 hover:bg-brand-secondary/5 transition-colors"
              >
                 <Plus className="rotate-45 text-brand-secondary/40" size={24} />
              </button>
              <h2 className="text-5xl font-serif italic mb-2 leading-none">{t.users.addNew}.</h2>
              <p className="text-brand-secondary/40 mt-6 mb-12 uppercase text-[10px] font-bold tracking-widest">{t.users.subtitle}</p>
              
              <form onSubmit={handleAddUser} className="grid md:grid-cols-2 gap-10">
                <div className="space-y-2 group">
                  <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">Nom d'Usuari*</label>
                  <input required className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-serif italic text-xl" 
                    value={newUser.username} onChange={e => setNewUser({...newUser, username: e.target.value})} />
                </div>
                <div className="space-y-2 group">
                  <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">Contrasenya</label>
                  <div className="relative">
                    <input 
                      type={showPassword ? "text" : "password"}
                      className="w-full pl-0 pr-10 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-serif italic text-xl" 
                      value={newUser.password} onChange={e => setNewUser({...newUser, password: e.target.value})} 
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
                  <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">Confirmar Contrasenya</label>
                  <input 
                    type={showPassword ? "text" : "password"}
                    className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-serif italic text-xl" 
                    value={newUser.confirmPassword} onChange={e => setNewUser({...newUser, confirmPassword: e.target.value})} 
                  />
                </div>
                <div className="grid grid-cols-2 gap-8">
                  <div className="space-y-2 group">
                    <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">Nom Complet</label>
                    <input className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-serif italic text-xl" 
                      value={newUser.full_name} onChange={e => setNewUser({...newUser, full_name: e.target.value})} />
                  </div>
                  {canModifyHonoraryTitles && (
                    <div className="space-y-2 group">
                      <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">{t.users.honoraryTitle}</label>
                      <select className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-bold uppercase text-[10px] tracking-widest appearance-none"
                        value={newUser.honorary_title} onChange={e => setNewUser({...newUser, honorary_title: e.target.value})}>
                        <option value="">Cap</option>
                        <option value="Presidente">Presidente</option>
                        <option value="Fallera Mayor">Fallera Mayor</option>
                        <option value="Fallera Major Infantil">Fallera Major Infantil</option>
                        <option value="President Infantil">President Infantil</option>
                      </select>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-8">
                  <div className="space-y-2 group">
                    <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">Data Naixement</label>
                    <input type="date" className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-sm" 
                      value={newUser.birth_date} onChange={e => setNewUser({...newUser, birth_date: e.target.value})} />
                  </div>
                  <div className="space-y-2 group">
                    <label className={`text-[10px] font-bold ${newUser.dni && !isValidDNI(newUser.dni) ? 'text-rose-500' : 'text-brand-secondary/40'} uppercase tracking-widest group-focus-within:text-brand-primary transition-colors`}>
                      DNI {newUser.dni && !isValidDNI(newUser.dni) && <span className="lowercase font-normal tracking-normal italic">(No vàlid)</span>}
                    </label>
                    <input className={`w-full px-0 py-4 bg-transparent border-b ${newUser.dni && !isValidDNI(newUser.dni) ? 'border-rose-500' : 'border-brand-secondary/10'} outline-none focus:border-brand-primary transition-all font-mono text-sm uppercase`} 
                      placeholder="12345678X"
                      value={newUser.dni} onChange={e => setNewUser({...newUser, dni: e.target.value})} />
                  </div>
                </div>
                  <div className="space-y-2 group">
                    <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-all">Data d'Alta</label>
                    <input type="date" className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-sm" 
                      value={newUser.registration_date} onChange={e => setNewUser({...newUser, registration_date: e.target.value})} />
                  </div>
                <div className="space-y-2 group">
                  <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">Telèfon</label>
                  <input className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-sm" 
                    value={newUser.phone} onChange={e => setNewUser({...newUser, phone: e.target.value})} />
                </div>
                <div className="md:col-span-2 space-y-2 group">
                  <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">Email</label>
                  <input type="email" className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-sm" 
                    value={newUser.email} onChange={e => setNewUser({...newUser, email: e.target.value})} />
                </div>
                <div className="space-y-2 group">
                  <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">Rol Asignat</label>
                  <select className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-bold uppercase text-[10px] tracking-widest appearance-none"
                    value={newUser.role_name} onChange={e => setNewUser({...newUser, role_name: e.target.value})}>
                    {roles.map(r => <option key={r.id} value={r.name}>{r.name}</option>)}
                  </select>
                </div>

                <div className="md:col-span-2 space-y-6 pt-6 border-t border-brand-secondary/5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold uppercase tracking-widest text-brand-secondary/60">{t.users.family}</h4>
                    <button 
                      type="button"
                      onClick={() => setNewUser({...newUser, family_members: [...newUser.family_members, { name: '', birth_date: '', dni: '', relationship: 'child', status: 'approved' }]})}
                      className="text-[10px] font-black underline uppercase tracking-widest text-brand-primary"
                    >
                      + {t.users.addFamily}
                    </button>
                  </div>
                  
                  <div className="space-y-4">
                    {Array.isArray(newUser.family_members) && newUser.family_members.map((member, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-4 items-center bg-brand-secondary/5 p-4 relative group/child">
                        <div className="col-span-12 md:col-span-1">
                          <div className="relative group/fm-avatar">
                            <div className="w-10 h-10 bg-brand-secondary/10 flex items-center justify-center overflow-hidden border border-brand-secondary/10 group-hover/fm-avatar:border-brand-primary transition-all">
                              {member.avatar ? (
                                <img src={member.avatar} alt="FM" className="w-full h-full object-cover" />
                              ) : (
                                <UserCircle size={20} className="text-brand-secondary/20" />
                              )}
                            </div>
                            <label className="absolute -bottom-1 -right-1 p-1 bg-brand-secondary text-brand-bg rounded-full cursor-pointer hover:bg-brand-primary transition-colors shadow-sm">
                              <Camera size={10} />
                              <input 
                                type="file" 
                                className="hidden" 
                                accept="image/*" 
                                onChange={e => {
                                  const file = e.target.files?.[0];
                                  if (file) {
                                    const reader = new FileReader();
                                    reader.onloadend = () => {
                                      const updated = [...newUser.family_members];
                                      updated[idx].avatar = reader.result as string;
                                      setNewUser({...newUser, family_members: updated});
                                    };
                                    reader.readAsDataURL(file);
                                  }
                                }} 
                              />
                            </label>
                          </div>
                        </div>
                        <div className="col-span-12 md:col-span-3 space-y-1">
                          <label className="text-[8px] font-bold uppercase text-brand-secondary/40">Nom del Familiar</label>
                          <input 
                            className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary font-serif italic text-sm py-1"
                            value={member.name}
                            onChange={e => {
                              const updated = [...newUser.family_members];
                              updated[idx].name = e.target.value;
                              setNewUser({...newUser, family_members: updated});
                            }}
                          />
                        </div>
                        {canModifyHonoraryTitles && (
                          <div className="col-span-12 md:col-span-4 space-y-1">
                            <label className="text-[8px] font-bold uppercase text-brand-secondary/40">{t.users.honoraryTitle}</label>
                            <select 
                              className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary font-mono text-[10px] py-1 h-[25px] appearance-none"
                              value={member.honorary_title || ''}
                              onChange={e => {
                                const updated = [...newUser.family_members];
                                updated[idx].honorary_title = e.target.value;
                                setNewUser({...newUser, family_members: updated});
                              }}
                            >
                              <option value="">Cap</option>
                              <option value="Presidente Inf">Presidente Inf</option>
                              <option value="Fallera Mayor Inf">Fallera Mayor Inf</option>
                            </select>
                          </div>
                        )}
                        <div className="col-span-6 md:col-span-3 space-y-1">
                          <label className="text-[8px] font-bold uppercase text-brand-secondary/40">Data Naixement</label>
                          <input 
                            type="date"
                            className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary font-mono text-[10px] py-1"
                            value={member.birth_date}
                            onChange={e => {
                              const updated = [...newUser.family_members];
                              updated[idx].birth_date = e.target.value;
                              setNewUser({...newUser, family_members: updated});
                            }}
                          />
                        </div>
                        <div className="col-span-5 md:col-span-3 space-y-1">
                          <label className="text-[8px] font-bold uppercase text-brand-secondary/40">{t.users.relationship}</label>
                          <select 
                            className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary font-mono text-[10px] py-1 h-[25px] appearance-none"
                            value={member.relationship}
                            onChange={e => {
                              const updated = [...newUser.family_members];
                              updated[idx].relationship = e.target.value;
                              setNewUser({...newUser, family_members: updated});
                            }}
                          >
                            <option value="child">{t.users.child}</option>
                            <option value="spouse">{t.users.spouse}</option>
                          </select>
                        </div>
                        {member.relationship === 'spouse' && (
                          <div className="col-span-12 md:col-span-3 space-y-1">
                            <label className="text-[8px] font-bold uppercase text-brand-secondary/40">DNI</label>
                            <input 
                              className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary font-mono text-[10px] py-1 uppercase"
                              value={member.dni || ''}
                              placeholder="12345678X"
                              onChange={e => {
                                const updated = [...newUser.family_members];
                                updated[idx].dni = e.target.value;
                                setNewUser({...newUser, family_members: updated});
                              }}
                            />
                          </div>
                        )}
                        <div className="col-span-1 flex justify-end">
                          <button 
                            type="button"
                            onClick={() => {
                              const updated = newUser.family_members.filter((_, i) => i !== idx);
                              setNewUser({...newUser, family_members: updated});
                            }}
                            className="p-1 text-rose-500 hover:bg-rose-500/10 transition-colors"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="md:col-span-2 pt-8">
                  <button className="w-full h-16 bg-brand-secondary text-brand-bg font-bold uppercase tracking-widest text-[11px] hover:bg-brand-primary transition-all">
                    {t.users.registerMember}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {showChargeModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-brand-secondary/80 backdrop-blur-md p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-brand-bg p-12 max-w-lg w-full shadow-2xl relative border border-brand-secondary/10"
            >
              <button 
                onClick={() => {
                  setShowChargeModal(false);
                  setSelectedFamilyMembers([]);
                }}
                className="absolute top-8 right-8 p-2 hover:bg-brand-secondary/5 transition-colors"
              >
                 <X className="text-brand-secondary/40" size={24} />
              </button>
              <h2 className="text-5xl font-serif italic mb-2 leading-none text-brand-secondary">{t.users.bulkCharge}.</h2>
              <p className="text-brand-secondary/40 mt-6 mb-12 uppercase text-[10px] font-bold tracking-widest">
                {selectedUsers.length} {t.users.table.member}s
              </p>
              
              <form onSubmit={handleCreateCharge} className="space-y-10">
                <div className="space-y-2 group">
                  <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors italic">{t.extraCharges.concept}</label>
                  <input required className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-serif italic text-xl" 
                    placeholder="Ej: Llibret"
                    value={newCharge.concept} 
                    onChange={e => setNewCharge({...newCharge, concept: e.target.value})} />
                </div>
                
                <div className="space-y-2 group">
                  <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">{t.extraCharges.amount}</label>
                  <input required type="number" step="0.01" className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-xl" 
                    placeholder="0.00"
                    value={newCharge.amount} 
                    onChange={e => setNewCharge({...newCharge, amount: e.target.value})} />
                </div>

                {selectedUsers.length === 1 ? (
                  <div className="space-y-4">
                    <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest block italic">
                      {t.extraCharges.selectFamilyMembers}:
                    </label>
                    <div className="max-h-40 overflow-y-auto space-y-2 border border-brand-secondary/5 p-4 bg-brand-secondary/5">
                      {users.find(u => u.id === selectedUsers[0])?.family_members?.filter((m: any) => m.status === 'approved').map((m: any) => (
                        <label key={m.id} className="flex items-center gap-3 cursor-pointer group">
                          <input 
                            type="checkbox" 
                            className="w-4 h-4 rounded-none border-brand-secondary/20 text-brand-primary focus:ring-brand-primary cursor-pointer"
                            checked={selectedFamilyMembers.includes(m.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedFamilyMembers([...selectedFamilyMembers, m.id]);
                              } else {
                                setSelectedFamilyMembers(selectedFamilyMembers.filter(id => id !== m.id));
                              }
                            }}
                          />
                          <span className="text-[10px] font-bold uppercase tracking-widest text-brand-secondary/80 group-hover:text-brand-secondary transition-colors">
                            {m.full_name}
                          </span>
                        </label>
                      ))}
                      {(!users.find(u => u.id === selectedUsers[0])?.family_members?.filter((m: any) => m.status === 'approved').length) && (
                        <p className="text-[9px] uppercase tracking-widest text-brand-secondary/30 italic">{t.extraCharges.noFamilyApproved}</p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4 p-4 border border-brand-secondary/5 bg-brand-secondary/5">
                    <label className="flex items-center gap-3 cursor-pointer group">
                      <input 
                        type="checkbox" 
                        className="w-4 h-4 rounded-none border-brand-secondary/20 text-brand-primary focus:ring-brand-primary cursor-pointer"
                        checked={includeFamilies}
                        onChange={(e) => setIncludeFamilies(e.target.checked)}
                      />
                      <div className="flex-1">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-brand-secondary/80 group-hover:text-brand-secondary transition-colors">
                          Incluir familiares aprobados
                        </span>
                        <p className="text-[9px] text-brand-secondary/30 italic mt-0.5">Se multiplicará el cargo para cada miembro de la familia</p>
                      </div>
                    </label>
                  </div>
                )}

                <div className="pt-8">
                  <button className="w-full h-16 bg-brand-secondary text-brand-bg font-bold uppercase tracking-widest text-[11px] hover:bg-brand-primary transition-all">
                    {t.users.generateCharges} {selectedFamilyMembers.length > 0 ? `(${(parseFloat(newCharge.amount || '0') * (1 + selectedFamilyMembers.length)).toFixed(2)}€ ${t.dashboard.distribution})` : ''}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {editingUser && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-brand-secondary/80 backdrop-blur-md p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-brand-bg p-12 max-w-2xl w-full max-h-[90vh] overflow-auto shadow-2xl relative border border-brand-secondary/10"
            >
              <button 
                onClick={() => setEditingUser(null)}
                className="absolute top-8 right-8 p-2 hover:bg-brand-secondary/5 transition-colors"
              >
                 <X className="text-brand-secondary/40" size={24} />
              </button>
              <h2 className="text-5xl font-serif italic mb-2 leading-none">{t.users.editProfile}.</h2>
              <p className="text-brand-secondary/40 mt-6 mb-12 uppercase text-[10px] font-bold tracking-widest">{t.users.editProfileSubtitle}</p>
              
              <form onSubmit={handleEditUser} className="grid md:grid-cols-2 gap-10">
                <div className="space-y-4">
                  <div className="group">
                    <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors italic">Nom Complet</label>
                    <input className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-serif italic text-xl" 
                      value={editingUser.full_name || ''} onChange={e => setEditingUser({...editingUser, full_name: e.target.value})} />
                  </div>
                  
                  <div className="grid grid-cols-2 gap-6">
                    <div className="group">
                      <label className={`text-[10px] font-bold ${editingUser.dni && !isValidDNI(editingUser.dni) ? 'text-rose-500' : 'text-brand-secondary/40'} uppercase tracking-widest group-focus-within:text-brand-primary transition-all`}>
                        DNI {editingUser.dni && !isValidDNI(editingUser.dni) && <span className="lowercase font-normal tracking-normal italic">(No vàlid)</span>}
                      </label>
                      <input className={`w-full px-0 py-4 bg-transparent border-b ${editingUser.dni && !isValidDNI(editingUser.dni) ? 'border-rose-500' : 'border-brand-secondary/10'} outline-none focus:border-brand-primary transition-all font-mono text-sm uppercase`} 
                        placeholder="12345678X"
                        value={editingUser.dni || ''} onChange={e => setEditingUser({...editingUser, dni: e.target.value})} />
                    </div>
                    <div className="group">
                      <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-all">Naixement</label>
                      <input type="date" className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-sm" 
                        value={editingUser.birth_date || ''} onChange={e => setEditingUser({...editingUser, birth_date: e.target.value})} />
                    </div>
                  </div>

                  {canModifyHonoraryTitles && (
                    <div className="group">
                      <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-all">{t.users.honoraryTitle}</label>
                      <select className="w-full py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-bold uppercase text-[10px] tracking-widest appearance-none"
                        value={editingUser.honorary_title || ''} onChange={e => setEditingUser({...editingUser, honorary_title: e.target.value})}>
                        <option value="">Cap</option>
                        <option value="Presidente">Presidente</option>
                        <option value="Fallera Mayor">Fallera Mayor</option>
                        <option value="Fallera Major Infantil">Fallera Major Infantil</option>
                        <option value="President Infantil">President Infantil</option>
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-6">
                    <div className="group">
                      <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-all">Data d'Alta</label>
                      <input type="date" className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-sm" 
                        value={editingUser.registration_date?.split('T')[0] || ''} onChange={e => setEditingUser({...editingUser, registration_date: e.target.value})} />
                    </div>
                    <div className="group">
                      <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-all">Data de Baixa</label>
                      <input type="date" className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-sm" 
                        value={editingUser.withdrawal_date?.split('T')[0] || ''} onChange={e => setEditingUser({...editingUser, withdrawal_date: e.target.value})} />
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-6">
                    <div className="group">
                      <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">Rol</label>
                      <select className="w-full py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-bold uppercase text-[10px] tracking-widest appearance-none"
                        value={editingUser.role_name} onChange={e => setEditingUser({...editingUser, role_name: e.target.value})}>
                        {roles.map(r => <option key={r.id} value={r.name}>{r.name}</option>)}
                      </select>
                    </div>
                    <div className="group">
                      <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">Estat</label>
                      <select className="w-full py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-bold uppercase text-[10px] tracking-widest appearance-none"
                        value={editingUser.status} onChange={e => setEditingUser({...editingUser, status: e.target.value})}>
                        <option value="active">{t.common.active}</option>
                        <option value="pending">{t.security.status.pending}</option>
                        <option value="blocked">{t.security.status.blocked}</option>
                      </select>
                    </div>
                  </div>

                  <div className="group">
                    <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">Telèfon</label>
                    <input className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-sm" 
                      value={editingUser.phone || ''} onChange={e => setEditingUser({...editingUser, phone: e.target.value})} />
                  </div>

                  <div className="group">
                    <label className="text-[10px] font-bold text-brand-secondary/40 uppercase tracking-widest group-focus-within:text-brand-primary transition-colors">Email</label>
                    <input type="email" className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-mono text-sm" 
                      value={editingUser.email || ''} onChange={e => setEditingUser({...editingUser, email: e.target.value})} />
                  </div>
                </div>

                <div className="md:col-span-2 space-y-6 pt-12 border-t border-brand-secondary/10">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <h4 className="text-xl font-serif italic text-brand-secondary/80">{t.users.manageFamily}</h4>
                      {(editingUser.family_members || []).some((m: any) => m.status === 'pending') && (
                        <div className="w-2 h-2 bg-rose-500 rounded-full animate-pulse" />
                      )}
                    </div>
                    <button 
                      type="button"
                      onClick={() => setEditingUser({...editingUser, family_members: [...(editingUser.family_members || []), { id: Math.random().toString(36).substr(2, 9), name: '', birth_date: '', dni: '', relationship: 'child', status: 'approved' }]})}
                      className="text-[10px] font-black underline uppercase tracking-widest text-brand-primary"
                    >
                      + {t.users.addFamily}
                    </button>
                  </div>
                  
                  <div className="space-y-4">
                    {Array.isArray(editingUser.family_members) && editingUser.family_members.map((member, idx) => (
                      <div key={member.id || idx} className="grid grid-cols-12 gap-4 items-center bg-brand-secondary/5 p-6 relative group/child">
                        <div className="col-span-12 md:col-span-1">
                           <div className="relative group/fm-avatar">
                            <div className="w-12 h-12 bg-brand-secondary/10 flex items-center justify-center overflow-hidden border border-brand-secondary/10 group-hover/fm-avatar:border-brand-primary transition-all">
                              {member.avatar ? (
                                <img src={member.avatar} alt="FM" className="w-full h-full object-cover" />
                              ) : (
                                <UserCircle size={24} className="text-brand-secondary/20" />
                              )}
                            </div>
                            <label className="absolute -bottom-1 -right-1 p-1 bg-brand-secondary text-brand-bg rounded-full cursor-pointer hover:bg-brand-primary transition-colors shadow-sm">
                              <Camera size={12} />
                              <input 
                                type="file" 
                                className="hidden" 
                                accept="image/*" 
                                onChange={e => {
                                  const file = e.target.files?.[0];
                                  if (file) {
                                    const reader = new FileReader();
                                    reader.onloadend = () => {
                                      const updated = [...(editingUser.family_members || [])];
                                      updated[idx].avatar = reader.result as string;
                                      setEditingUser({...editingUser, family_members: updated});
                                    };
                                    reader.readAsDataURL(file);
                                  }
                                }} 
                              />
                            </label>
                          </div>
                        </div>
                        <div className="col-span-12 md:col-span-3 space-y-1">
                          <div className="flex items-center gap-1.5">
                            <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest italic">Nom del Familiar</label>
                            {member.status === 'pending' && <div className="w-1.5 h-1.5 bg-rose-500 rounded-full" />}
                          </div>
                          <input 
                            className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary font-serif italic text-lg py-1"
                            value={member.name}
                            onChange={e => {
                              const updated = [...(editingUser.family_members || [])];
                              updated[idx].name = e.target.value;
                              setEditingUser({...editingUser, family_members: updated});
                            }}
                          />
                        </div>
                        {canModifyHonoraryTitles && (
                          <div className="col-span-12 md:col-span-3 space-y-1">
                            <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest">{t.users.honoraryTitle}</label>
                            <select 
                              className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary font-mono text-[10px] py-1 h-[25px] appearance-none"
                              value={member.honorary_title || ''}
                              onChange={e => {
                                const updated = [...(editingUser.family_members || [])];
                                updated[idx].honorary_title = e.target.value;
                                setEditingUser({...editingUser, family_members: updated});
                              }}
                            >
                              <option value="">Cap</option>
                              <option value="Presidente Inf">Presidente Inf</option>
                              <option value="Fallera Mayor Inf">Fallera Mayor Inf</option>
                            </select>
                          </div>
                        )}
                        <div className="col-span-6 md:col-span-3 space-y-1">
                          <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest">Naixement</label>
                          <input 
                            type="date"
                            className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary font-mono text-[10px] py-1"
                            value={member.birth_date}
                            onChange={e => {
                              const updated = [...(editingUser.family_members || [])];
                              updated[idx].birth_date = e.target.value;
                              setEditingUser({...editingUser, family_members: updated});
                            }}
                          />
                        </div>
                        <div className="col-span-5 md:col-span-3 space-y-1">
                          <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest">{t.users.relationship}</label>
                          <select 
                            className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary font-mono text-[10px] py-1 h-[25px] appearance-none"
                            value={member.relationship}
                            onChange={e => {
                              const updated = [...(editingUser.family_members || [])];
                              updated[idx].relationship = e.target.value;
                              setEditingUser({...editingUser, family_members: updated});
                            }}
                          >
                            <option value="child">{t.users.child}</option>
                            <option value="spouse">{t.users.spouse}</option>
                          </select>
                        </div>
                        {member.relationship === 'spouse' && (
                          <div className="col-span-12 md:col-span-3 space-y-1">
                            <label className="text-[8px] font-bold uppercase text-brand-secondary/40 tracking-widest">DNI</label>
                            <input 
                              className="w-full bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary font-mono text-[10px] py-1 uppercase"
                              value={member.dni || ''}
                              placeholder="12345678X"
                              onChange={e => {
                                const updated = [...(editingUser.family_members || [])];
                                updated[idx].dni = e.target.value;
                                setEditingUser({...editingUser, family_members: updated});
                              }}
                            />
                          </div>
                        )}
                        <div className="col-span-1 flex justify-end">
                          <button 
                            type="button"
                            onClick={() => {
                              const updated = (editingUser.family_members || []).filter((_, i) => i !== idx);
                              setEditingUser({...editingUser, family_members: updated});
                            }}
                            className="p-1 text-rose-500 hover:bg-rose-500/10 transition-colors"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                        <div className="col-span-12 mt-4 pt-4 border-t border-brand-secondary/5">
                           <div className="flex flex-col gap-2">
                              {member.status === 'pending' ? (
                                <div className="flex gap-1 w-full">
                                   <button 
                                     type="button"
                                     onClick={() => {
                                       const updated = [...(editingUser.family_members || [])];
                                       updated[idx].status = 'approved';
                                       setEditingUser({...editingUser, family_members: updated});
                                     }}
                                     className="flex-1 py-1.5 bg-emerald-500/10 text-emerald-600 text-[8px] font-black uppercase tracking-widest hover:bg-emerald-500 hover:text-white transition-all flex items-center justify-center gap-1"
                                   >
                                      Aprovar
                                   </button>
                                   <button 
                                     type="button"
                                     onClick={() => {
                                       const updated = (editingUser.family_members || []).filter((_, i) => i !== idx);
                                       setEditingUser({...editingUser, family_members: updated});
                                     }}
                                     className="flex-1 py-1.5 bg-rose-500/10 text-rose-600 text-[8px] font-black uppercase tracking-widest hover:bg-rose-500 hover:text-white transition-all flex items-center justify-center gap-1"
                                   >
                                      Rebutjar
                                   </button>
                                </div>
                              ) : (
                                <div className="flex flex-col gap-2">
                                  <span className="text-[8px] font-black uppercase text-emerald-500 tracking-[0.2em] px-3 py-1.5 bg-emerald-500/5 rounded text-center">Aprovat</span>
                                  {!member.linked_user_id && member.birth_date && (() => {
                                    const bday = new Date(member.birth_date);
                                    const now = new Date();
                                    let age = now.getFullYear() - bday.getFullYear();
                                    if (now.getMonth() < bday.getMonth() || (now.getMonth() === bday.getMonth() && now.getDate() < bday.getDate())) {
                                      age--;
                                    }
                                    
                                    if (age < 14) return null;

                                    return (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const safeName = member.name || 'usuari';
                                          const baseUsername = safeName.toLowerCase().replace(/\s+/g, '.').split('').filter(c => /[a-z0-9.]/.test(c)).join('');
                                          setNewUser({
                                            ...newUser,
                                            full_name: member.name,
                                            birth_date: member.birth_date,
                                            username: baseUsername + Math.floor(Math.random() * 100),
                                            registration_date: new Date().toISOString().split('T')[0],
                                            family_members: [],
                                            linked_from_user_id: editingUser.id,
                                            linked_from_member_id: member.id
                                          });
                                          setShowAddModal(true);
                                        }}
                                        className="py-1 bg-brand-primary/10 text-brand-primary text-[7px] font-black uppercase tracking-widest hover:bg-brand-primary hover:text-brand-bg transition-all rounded"
                                      >
                                        Promocionar a Usuari
                                      </button>
                                    );
                                  })()}
                                </div>
                              )}
                           </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="md:col-span-2 pt-8">
                  <button className="w-full h-16 bg-brand-secondary text-brand-bg font-bold uppercase tracking-widest text-[11px] hover:bg-brand-primary transition-all">
                    Guardar Canvis
                  </button>
                </div>
              </form>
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
