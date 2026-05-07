import React, { useEffect, useState, useMemo } from 'react';
import { api } from '../api';
import { User } from '../types';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';
import { 
  History, 
  Search, 
  Filter, 
  Clock, 
  User as UserIcon, 
  Tag, 
  Database,
  ArrowRight,
  Info,
  Calendar,
  Layers
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

export default function AuditLogs({ user }: { user: User }) {
  const [logs, setLogs] = useState<any[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const { t } = useLanguage();

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const [logsData, usersData] = await Promise.all([
        api.audit.list(),
        api.users.list()
      ]);
      setLogs(logsData);
      setUsers(usersData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user.role_name?.toLowerCase() === 'administrador') {
      fetchLogs();
    }
  }, [user]);

  if (user.role_name?.toLowerCase() !== 'administrador') {
    return <div className="p-20 text-center font-serif italic text-2xl">{t.audit.restricted}</div>;
  }

  if (loading) return <div className="flex items-center justify-center h-full font-serif italic text-2xl bg-brand-bg text-brand-secondary">{t.common.loading}</div>;

  const filteredLogs = logs.filter(log => 
    (log.action || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    log.username?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    log.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    log.entity_type?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const fieldLabels: Record<string, string> = {
    full_name: 'Nombre Completo',
    username: 'Usuario',
    email: 'Email',
    phone: 'Teléfono',
    dni: 'DNI',
    role_name: 'Rol',
    status: 'Estado',
    amount: 'Importe',
    date: 'Fecha',
    description: 'Descripción',
    category_name: 'Categoría',
    family_members: 'Miembros Familiares',
    birth_date: 'Fecha Nacimiento',
    registration_date: 'Fecha Alta',
    withdrawal_date: 'Fecha Baja',
    honorary_title: 'Cargo Honorífico',
    adult_quota: 'Cuota Adulto',
    child_quota: 'Cuota Infantil',
    verified_at: 'Verificado el',
    year: 'Año',
    month: 'Mes',
    concept: 'Concepto'
  };

  const actionLabels: Record<string, string> = {
    LOGIN: 'Inicio de Sesión',
    CHANGE_PASSWORD: 'Cambio de Contraseña',
    ADD_USER: 'Alta de Usuario',
    UPDATE_USER: 'Edición de Usuario',
    DELETE_USER: 'Eliminación de Usuario',
    UPDATE_FALLA: 'Edición Datos Falla',
    UPDATE_ROLE: 'Edición de Rol',
    VERIFY_FAMILY_APPROVED: 'Familiar Aprobado',
    VERIFY_FAMILY_REJECTED: 'Familiar Rechazado'
  };

  const renderChanges = (oldVal: string | null, newVal: string | null) => {
    let oldData: any = {};
    let newData: any = {};

    try {
      if (oldVal && (oldVal.startsWith('{') || oldVal.startsWith('['))) oldData = JSON.parse(oldVal);
      if (newVal && (newVal.startsWith('{') || newVal.startsWith('['))) newData = JSON.parse(newVal);
    } catch (e) {
      return (
        <div className="flex items-center gap-4 bg-brand-surface border border-brand-secondary/10 p-4">
          <div className="flex-1">
            <p className="text-[8px] font-black uppercase text-brand-secondary/30 mb-1">Anterior</p>
            <p className="text-xs font-mono text-brand-secondary/40">{oldVal || '-'}</p>
          </div>
          <ArrowRight size={14} className="text-brand-secondary/10" />
          <div className="flex-1">
            <p className="text-[8px] font-black uppercase text-brand-primary/40 mb-1">Nuevo</p>
            <p className="text-xs font-mono text-brand-secondary">{newVal || '-'}</p>
          </div>
        </div>
      );
    }

    const allKeys = Array.from(new Set([...Object.keys(oldData), ...Object.keys(newData)]))
      .filter(key => !['id', 'created_at', 'updated_at', 'verified_at', 'verified_by', 'denied_at', 'denied_by', 'approved_at', 'approved_by', 'password'].includes(key));

    if (allKeys.length === 0) return (
      <div className="flex items-center gap-2 text-brand-secondary/10 italic text-[10px]">
        <Info size={12} /> Sin detalles de cambios registrados
      </div>
    );

    return (
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        {allKeys.map(key => {
          const label = fieldLabels[key] || key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
          const oldV = oldData[key];
          const newV = newData[key];
          const isChanged = JSON.stringify(oldV) !== JSON.stringify(newV);

          const formatVal = (v: any) => {
            if (v === null || v === undefined || v === '') return null;
            if (typeof v === 'boolean') return v ? 'Sí' : 'No';
            if (typeof v === 'object') return 'Estructura compleja';
            let s = String(v);
            if (key === 'user_id' || key === 'verified_by' || key === 'userId') {
              const u = users.find(u => u.id === parseInt(v));
              return u ? u.full_name || u.username : v;
            }
            if (key === 'status') {
              const statusMap: any = { active: 'Activo', pending: 'Pendiente', blocked: 'Bloqueado', paid: 'Pagado', exempt: 'Exento' };
              return statusMap[v] || v;
            }
            if (key === 'month') {
               const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
               return months[v-1] || v;
            }
            if (key.includes('amount') || key.includes('quota')) return `${v}€`;
            return s;
          };

          const formattedOld = formatVal(oldV);
          const formattedNew = formatVal(newV);

          if (!isChanged || (!formattedOld && !formattedNew)) return null;

          return (
            <div key={key} className="bg-brand-surface border border-brand-secondary/5 p-4 relative overflow-hidden group transition-all hover:border-brand-primary/20">
               <p className="text-[9px] font-black uppercase tracking-widest text-brand-secondary/40 mb-3 border-b border-brand-secondary/5 pb-2">
                 {label}
               </p>
               <div className="space-y-3">
                  {formattedOld && (
                    <div className="flex flex-col">
                      <span className="text-[7px] font-black uppercase text-brand-secondary/20 mb-0.5">Anterior</span>
                      <span className="text-[11px] font-serif italic text-brand-secondary/30 line-through decoration-brand-secondary/10">{formattedOld}</span>
                    </div>
                  )}
                  <div className="flex flex-col">
                    <span className="text-[7px] font-black uppercase text-brand-primary/40 mb-0.5">{formattedOld ? 'Actual' : 'Valor'}</span>
                    <span className="text-sm font-serif italic text-brand-secondary font-bold group-hover:text-brand-primary transition-colors">
                      {formattedNew || <span className="text-brand-secondary/20 italic font-normal">$-$</span>}
                    </span>
                  </div>
               </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-brand-bg p-8 pt-24 lg:p-20 lg:pt-32">
      <header className="mb-16 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
        <div>
          <h1 className="text-4xl lg:text-5xl font-serif italic mb-4 leading-none tracking-tighter text-brand-secondary">{t.audit.title}</h1>
          <p className="text-brand-secondary/40 font-bold uppercase text-[10px] tracking-[0.2em]">{t.audit.subtitle}</p>
        </div>
        
        <div className="relative group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-secondary/20 group-focus-within:text-brand-primary transition-colors" size={16} />
          <input 
            type="text" 
            placeholder={t.audit.searchPlaceholder}
            className="pl-12 pr-6 py-4 bg-transparent border-b border-brand-secondary/10 outline-none focus:border-brand-primary transition-all font-serif italic w-64 lg:w-96"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </header>

      <div className="space-y-12">
        {filteredLogs.map((log, i) => (
          <motion.div 
            key={log.id}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.01 }}
            className="relative pl-12 border-l border-brand-secondary/10 pb-8 last:pb-0"
          >
            <div className="absolute left-0 top-0 -translate-x-1/2 w-4 h-4 bg-brand-primary rounded-none" />
            
            <div className="flex flex-col lg:flex-row lg:items-start gap-6">
              <div className="min-w-[180px] space-y-4">
                <div className="flex items-center gap-2 text-brand-secondary/30 bg-brand-secondary/5 px-3 py-1 w-fit rounded-full">
                  <Clock size={10} />
                  <span className="text-[9px] font-black uppercase tracking-widest">
                    {format(new Date(log.timestamp), 'dd/MM/yyyy HH:mm')}
                  </span>
                </div>
                
                <div className="space-y-1">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-none bg-brand-secondary/5 border border-brand-secondary/10 flex items-center justify-center font-serif italic text-lg text-brand-primary/40">
                      {(log.full_name || log.username || '?').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-[11px] font-black uppercase tracking-tight text-brand-secondary leading-none mb-1">{log.full_name || log.username}</p>
                      <p className="text-[9px] text-brand-secondary/30 font-bold tracking-widest uppercase italic">@{log.username}</p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 pt-3 border-t border-brand-secondary/5">
                   <div className="text-[8px] font-black uppercase tracking-[0.2em] text-brand-primary/60">Acción</div>
                   <div className="font-serif italic text-lg text-brand-secondary/80">
                     {actionLabels[log.action] || log.action.replace(/_/g, ' ')}
                   </div>
                </div>
              </div>

              <div className="flex-1 space-y-4">
                {(log.entity_type || log.entity_id) && (
                  <div className="flex items-center gap-6 border-b border-brand-secondary/5 pb-3">
                    {log.entity_type && (
                      <div className="flex items-center gap-1.5">
                        <Tag size={10} className="text-brand-secondary/20" />
                        <span className="text-[8px] font-bold uppercase text-brand-secondary/30">{t.audit.entity}:</span>
                        <span className="text-[10px] font-serif italic text-brand-secondary/60">{log.entity_type}</span>
                      </div>
                    )}
                    {log.entity_id && (
                      <div className="flex items-center gap-1.5">
                        <Database size={10} className="text-brand-secondary/20" />
                        <span className="text-[8px] font-bold uppercase text-brand-secondary/30">{t.audit.id}:</span>
                        <span className="text-[10px] font-mono text-brand-secondary/60">
                          {log.entity_type === 'users' ? 
                            (users.find(u => u.id === log.entity_id)?.full_name || log.entity_id) : 
                            log.entity_id}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-4">
                  {renderChanges(log.old_values, log.new_values)}
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
