import React, { useState, useEffect } from 'react';
import { api } from '../api';
import { Role, User } from '../types';
import { Shield, Plus, Trash2, CheckCircle2, XCircle } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import Modal from '../components/Modal';

export default function Roles({ user }: { user: User }) {
  const { t } = useLanguage();
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    type: 'danger' | 'info' | 'prompt';
    title: string;
    message: string;
    confirmText?: string;
    onConfirm: (val?: string) => void;
    defaultValue?: string;
    placeholder?: string;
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

  useEffect(() => {
    fetchRoles();
  }, []);

  const fetchRoles = async () => {
    try {
      const data = await api.roles.list();
      setRoles(data);
    } catch (err) {
      console.error('Error fetching roles:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAddRole = () => {
    setModalConfig({
      isOpen: true,
      type: 'prompt',
      title: t.settings.roles.addRole,
      message: 'Introdueix el nom del nou rol per a la comissió.',
      placeholder: 'Ex: Vocal, Delegat...',
      confirmText: 'Crear Rol',
      onConfirm: async (name) => {
        if (name && name.trim()) {
          try {
            await api.roles.create({ 
              name: name.trim(), 
              permissions: [], 
              can_manage_expenses: 0,
              can_manage_charges: 0,
              can_verify_quotas: 0,
              can_view_census: 0
            });
            setModalConfig(prev => ({ ...prev, isOpen: false }));
            fetchRoles();
          } catch (err: any) {
            showAlert('Error', err.message);
          }
        }
      }
    });
  };

  const handleDeleteRole = (id: number) => {
    setModalConfig({
      isOpen: true,
      type: 'danger',
      title: 'Eliminar Rol',
      message: 'Estàs segur que vols eliminar aquest rol? Aquesta acció no es pot desfer i pot afectar als usuaris assignats.',
      confirmText: t.common.delete,
      onConfirm: async () => {
        try {
          await api.roles.delete(id);
          setModalConfig(prev => ({ ...prev, isOpen: false }));
          fetchRoles();
        } catch (err: any) {
          showAlert('Error', err.message);
        }
      }
    });
  };

  if (loading) return null;

  return (
    <div className="space-y-10 pb-24">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-brand-secondary/10">
        <div>
          <h1 className="text-4xl font-serif italic mb-2 leading-none">{t.settings.roles.title}</h1>
          <p className="text-brand-secondary/40 dark:text-brand-secondary/60 mt-4 max-w-sm">{t.settings.roles.subtitle}</p>
        </div>
        <button 
          onClick={handleAddRole}
          className="h-14 px-8 bg-brand-primary text-brand-bg font-bold uppercase tracking-widest text-[11px] flex items-center gap-3 hover:opacity-90 transition-all"
        >
          <Plus size={16} />
          {t.settings.roles.addRole}
        </button>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {roles.map((role) => (
          <div key={role.id} className="bg-brand-surface border border-brand-secondary/10 p-8 flex flex-col justify-between group">
            <div>
              <div className="flex items-center justify-between mb-6">
                <div className="w-10 h-10 bg-brand-secondary/5 flex items-center justify-center">
                  <Shield size={20} className="text-brand-primary" />
                </div>
                {role.name !== 'Administrador' && role.name !== 'Usuario' && (
                  <button 
                    onClick={() => handleDeleteRole(role.id)}
                    className="text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity p-2 hover:bg-rose-500/10"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
              <h3 className="text-2xl font-serif italic mb-2">{role.name}</h3>
              <p className="text-[10px] uppercase font-bold tracking-widest text-brand-secondary/40 mb-8">
                {role.name === 'Administrador' ? 'Access Total al Sistema' : 'Comissió Fallera'}
              </p>
            </div>

                <div className="space-y-4 pt-6 border-t border-brand-secondary/5">
                  {/* Gestión de Eventos */}
                  <button 
                    onClick={async () => {
                       try {
                         await api.roles.update(role.id, { 
                           ...role, 
                           can_manage_events: role.can_manage_events === 1 ? 0 : 1 
                         });
                         fetchRoles();
                       } catch (err: any) {
                         showAlert('Error', err.message);
                       }
                    }}
                    disabled={role.name === 'Administrador'}
                    className="w-full flex items-center justify-between p-4 bg-brand-bg/50 border border-brand-secondary/5 hover:border-brand-primary/20 transition-all"
                  >
                    <div className="text-left">
                      <p className="text-[10px] font-bold uppercase tracking-widest leading-none mb-1">
                        Gestión de Eventos
                      </p>
                      <p className="text-[8px] text-brand-secondary/40 uppercase tracking-tighter">
                        Permite crear y eliminar eventos de la comisión
                      </p>
                    </div>
                    {role.can_manage_events === 1 ? (
                      <CheckCircle2 size={18} className="text-brand-primary" />
                    ) : (
                      <XCircle size={18} className="text-brand-secondary/20" />
                    )}
                  </button>

                  {/* Gastos Extra a Usuarios */}
              <button 
                onClick={async () => {
                   try {
                     await api.roles.update(role.id, { 
                       ...role, 
                       can_manage_charges: role.can_manage_charges === 1 ? 0 : 1 
                     });
                     fetchRoles();
                   } catch (err: any) {
                     showAlert('Error', err.message);
                   }
                }}
                disabled={role.name === 'Administrador'}
                className="w-full flex items-center justify-between p-4 bg-brand-bg/50 border border-brand-secondary/5 hover:border-brand-primary/20 transition-all"
              >
                <div className="text-left">
                  <p className="text-[10px] font-bold uppercase tracking-widest leading-none mb-1">
                    {t.settings.roles.canManageCharges}
                  </p>
                  <p className="text-[8px] text-brand-secondary/40 uppercase tracking-tighter">
                    {t.settings.roles.canManageChargesHelp}
                  </p>
                </div>
                {role.can_manage_charges === 1 ? (
                  <CheckCircle2 size={18} className="text-brand-primary" />
                ) : (
                  <XCircle size={18} className="text-brand-secondary/20" />
                )}
              </button>

              {/* Verificación de Cuotas */}
              <button 
                onClick={async () => {
                   try {
                     await api.roles.update(role.id, { 
                       ...role, 
                       can_verify_quotas: role.can_verify_quotas === 1 ? 0 : 1 
                     });
                     fetchRoles();
                   } catch (err: any) {
                     showAlert('Error', err.message);
                   }
                }}
                disabled={role.name === 'Administrador'}
                className="w-full flex items-center justify-between p-4 bg-brand-bg/50 border border-brand-secondary/5 hover:border-brand-primary/20 transition-all"
              >
                <div className="text-left">
                  <p className="text-[10px] font-bold uppercase tracking-widest leading-none mb-1">
                    {t.settings.roles.canVerifyQuotas}
                  </p>
                  <p className="text-[8px] text-brand-secondary/40 uppercase tracking-tighter">
                    {t.settings.roles.canVerifyQuotasHelp}
                  </p>
                </div>
                {role.can_verify_quotas === 1 ? (
                  <CheckCircle2 size={18} className="text-brand-primary" />
                ) : (
                  <XCircle size={18} className="text-brand-secondary/20" />
                )}
              </button>

              {/* Ver Censo */}
              <button 
                onClick={async () => {
                   try {
                     await api.roles.update(role.id, { 
                       ...role, 
                       can_view_census: role.can_view_census === 1 ? 0 : 1 
                     });
                     fetchRoles();
                   } catch (err: any) {
                     showAlert('Error', err.message);
                   }
                }}
                disabled={role.name === 'Administrador'}
                className="w-full flex items-center justify-between p-4 bg-brand-bg/50 border border-brand-secondary/5 hover:border-brand-primary/20 transition-all"
              >
                <div className="text-left">
                  <p className="text-[10px] font-bold uppercase tracking-widest leading-none mb-1">
                    {t.settings.roles.canViewCensus}
                  </p>
                  <p className="text-[8px] text-brand-secondary/40 uppercase tracking-tighter">
                    {t.settings.roles.canViewCensusHelp}
                  </p>
                </div>
                {role.can_view_census === 1 ? (
                  <CheckCircle2 size={18} className="text-brand-primary" />
                ) : (
                  <XCircle size={18} className="text-brand-secondary/20" />
                )}
              </button>
            </div>
          </div>
        ))}
      </div>
      <Modal 
        {...modalConfig} 
        onClose={() => setModalConfig(prev => ({ ...prev, isOpen: false }))} 
      />
    </div>
  );
}
