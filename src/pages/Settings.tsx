import React, { useState, useEffect, type FormEvent } from 'react';
import { api } from '../api';
import { User, FallaInfo, Role } from '../types';
import { motion } from 'motion/react';
import { Building2, ShieldCheck, Save, MapPin, Hash, Calendar, Plus, Trash2, KeyRound, Eye, EyeOff, Download, Upload, Mail, Settings2, BellRing, Send, User as UserIcon, Cog } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import Modal from '../components/Modal';

interface Props {
  user: User;
  falla: FallaInfo | null;
  setFalla: (f: FallaInfo) => void;
}

export default function Settings({ user, falla, setFalla }: Props) {
  const { t } = useLanguage();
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

  const currentYear = new Date().getFullYear();
  const [fallaForm, setFallaForm] = useState<FallaInfo>(falla || {
    id: 1,
    name: '',
    address: '',
    cif: '',
    foundation_year: 1950,
    logo: '',
    login_bg: '',
    login_bg_type: 'image',
    adult_quota: 60,
    child_quota: 30,
    local_cost_type: 'rent',
    local_cost_amount: 0,
    mortgage_end_date: null,
    child_age_limit: 14,
    exercise_start_date: `${currentYear}-03-20`,
    exercise_end_date: `${currentYear + 1}-03-19`
  });
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [roles, setRoles] = useState<Role[]>([]);
  const [categories, setCategories] = useState<{id: number, name: string, type: 'income' | 'expense'}[]>([]);
  const [newCat, setNewCat] = useState({ name: '', type: 'expense' as 'income' | 'expense' });
  const [loading, setLoading] = useState(true);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [changingPass, setChangingPass] = useState(false);
  const [emailSettings, setEmailSettings] = useState({
    email_enabled: '0',
    smtp_host: '',
    smtp_port: '587',
    smtp_secure: '0',
    smtp_user: '',
    smtp_pass: '',
    smtp_from: '',
    email_notify_events: '0',
    email_notify_quotas: '0',
    email_notify_charges: '0',
    email_notify_reg_confirm: '0',
    email_notify_new_charge: '0'
  });
  const [testingEmail, setTestingEmail] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [activeTab, setActiveTab] = useState('profile');
  const { language } = useLanguage();

  const isAdmin = user.role_name === 'Administrador';
  const hasChanges = JSON.stringify(fallaForm) !== JSON.stringify(falla);

  useEffect(() => {
    if (falla) {
      setFallaForm(falla);
    }
  }, [falla]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [r, cats] = await Promise.all([
          api.roles.list(),
          api.categories.list()
        ]);
        setRoles(r);
        setCategories(cats);

        if (isAdmin) {
          const email = await api.settings.getEmail();
          setEmailSettings(prev => ({ ...prev, ...email }));
        }
      } catch (err) {
        console.error('Error fetching data:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCat.name) return;
    try {
      const added = await api.categories.create(newCat);
      setCategories([...categories, added]);
      setNewCat({ name: '', type: 'expense' });
    } catch (err: any) {
      showAlert('Error', err.message);
    }
  };

  const handleDeleteCategory = async (id: number) => {
    setModalConfig({
      isOpen: true,
      type: 'danger',
      title: 'Eliminar Categoría',
      message: '¿Estás seguro? Las transacciones existentes que usen esta categoría mantendrán el nombre, pero ya no aparecerá en el desplegable de nuevos movimientos.',
      onConfirm: async () => {
        try {
          await api.categories.delete(id);
          setCategories(categories.filter(c => c.id !== id));
          setModalConfig(prev => ({ ...prev, isOpen: false }));
        } catch (err: any) {
          showAlert('Error', err.message);
        }
      }
    });
  };

  const handleExport = async () => {
    try {
      const blob = await api.admin.export();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `falla_backup_${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      showAlert('Error', 'Error en exportar dades: ' + err.message);
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setModalConfig({
      isOpen: true,
      type: 'danger',
      title: t.settings.adminTools.confirmTitle,
      message: t.settings.adminTools.confirmMessage,
      onConfirm: async () => {
        // Keep modal open but change message to show it is working
        setModalConfig(prev => ({
          ...prev,
          type: 'info',
          title: t.settings.adminTools.importing,
          message: 'Processant fitxer i important dades, per favor espera...',
          onConfirm: () => {} // Disable confirm button while importing
        }));
        
        setImporting(true);
        const reader = new FileReader();
        reader.onload = async (event) => {
          try {
            const data = JSON.parse(event.target?.result as string);
            await api.admin.import(data);
            
            // Clean up localStorage to avoid stale data issues
            // but keep the token if possible (usually we want a full fresh session though)
            // To be safe, we just reload and let init handle it
            
            setModalConfig({
              isOpen: true,
              type: 'info',
              title: 'Èxit',
              message: t.settings.adminTools.success,
              onConfirm: () => {
                setImporting(false);
                // Clear user from local storage to force a fresh fetch from the new data
                localStorage.removeItem('user');
                window.location.reload();
              }
            });
          } catch (err: any) {
            setImporting(false);
            showAlert('Error', 'Error en importar dades: ' + err.message);
          }
        };
        reader.onerror = () => {
          setImporting(false);
          showAlert('Error', 'Error en llegir el fitxer');
        };
        reader.readAsText(file);
      }
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, type: 'logo' | 'login_bg') => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      
      if (type === 'logo' || (type === 'login_bg' && file.type.startsWith('image/'))) {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = type === 'logo' ? 400 : 1280; // Limit size for base64 storage
          const scale = Math.min(MAX_WIDTH / img.width, 1);
          canvas.width = img.width * scale;
          canvas.height = img.height * scale;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', 0.6); // Compress to keep DB clean
          
          if (type === 'logo') setFallaForm({ ...fallaForm, logo: compressed });
          else setFallaForm({ ...fallaForm, login_bg: compressed, login_bg_type: 'image' });
        };
        img.src = dataUrl;
      } else if (file.type.startsWith('video/')) {
        if (file.size > 10 * 1024 * 1024) { // 10MB limit
          showAlert('Error', 'El vídeo es massa gran. Màxim 10MB.');
          return;
        }
        setFallaForm({ ...fallaForm, login_bg: dataUrl, login_bg_type: 'video' });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUpdateFalla = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.falla.update(fallaForm);
      setFalla(fallaForm as any);
      showAlert('Èxit', 'Configuració actualizada');
    } catch (err: any) {
      showAlert('Error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 4) return showAlert('Error', 'La contrasenya és massa curta');
    if (password !== confirmPassword) return showAlert('Error', 'Les contrasenyes no coincideixen');
    setChangingPass(true);
    try {
      await api.auth.changePassword(password);
      showAlert('Èxit', 'Contrasenya actualizada');
      setPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      showAlert('Error', err.message);
    } finally {
      setChangingPass(false);
    }
  };

  const handleUpdateEmailSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingEmail(true);
    try {
      await api.settings.updateEmail(emailSettings);
      showAlert('Èxit', 'Configuració de correu actualizada');
    } catch (err: any) {
      showAlert('Error', err.message);
    } finally {
      setSavingEmail(false);
    }
  };

  const handleTestEmail = async () => {
    if (!user.email) return showAlert('Error', 'Necessites un correu en el teu perfil per rebre la prova');
    setTestingEmail(true);
    try {
      await api.settings.testEmail(user.email);
      showAlert('Èxit', 'Correu de prova enviat a ' + user.email);
    } catch (err: any) {
      showAlert('Error', 'Error en la prova: ' + err.message);
    } finally {
      setTestingEmail(false);
    }
  };

  return (
    <div className="space-y-10 pb-24">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-brand-secondary/10">
        <div>
          <h1 className="text-4xl font-serif italic mb-2 leading-none">{t.settings.title}</h1>
          <p className="text-brand-secondary/40 dark:text-brand-secondary/60 mt-4 max-w-sm">{t.settings.subtitle}</p>
        </div>
      </header>

      {/* Tabs Navigation */}
      <div className="border-b border-brand-secondary/5 mb-8">
        <div className="flex flex-nowrap overflow-x-auto md:flex-wrap gap-x-8 gap-y-0 scrollbar-hide pb-0">
          <button 
            onClick={() => setActiveTab('profile')}
            className={`flex items-center gap-3 py-4 border-b-2 transition-all whitespace-nowrap px-1 ${activeTab === 'profile' ? 'border-brand-primary text-brand-secondary' : 'border-transparent text-brand-secondary/40 hover:text-brand-secondary/60'}`}
          >
            <UserIcon size={16} />
            <span className="text-[10px] font-black uppercase tracking-widest">{t.settings.tabs.profile}</span>
          </button>
          {isAdmin && (
            <>
              <button 
                onClick={() => setActiveTab('falla')}
                className={`flex items-center gap-3 py-4 border-b-2 transition-all whitespace-nowrap px-1 ${activeTab === 'falla' ? 'border-brand-primary text-brand-secondary' : 'border-transparent text-brand-secondary/40 hover:text-brand-secondary/60'}`}
              >
                <Building2 size={16} />
                <span className="text-[10px] font-black uppercase tracking-widest">{t.settings.tabs.falla}</span>
              </button>
              <button 
                onClick={() => setActiveTab('email')}
                className={`flex items-center gap-3 py-4 border-b-2 transition-all whitespace-nowrap px-1 ${activeTab === 'email' ? 'border-brand-primary text-brand-secondary' : 'border-transparent text-brand-secondary/40 hover:text-brand-secondary/60'}`}
              >
                <Mail size={16} />
                <span className="text-[10px] font-black uppercase tracking-widest">{t.settings.tabs.email}</span>
              </button>
              <button 
                onClick={() => setActiveTab('system')}
                className={`flex items-center gap-3 py-4 border-b-2 transition-all whitespace-nowrap px-1 ${activeTab === 'system' ? 'border-brand-primary text-brand-secondary' : 'border-transparent text-brand-secondary/40 hover:text-brand-secondary/60'}`}
              >
                <Cog size={16} />
                <span className="text-[10px] font-black uppercase tracking-widest">{t.settings.tabs.admin}</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="pt-4">
        {activeTab === 'profile' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-16">
            <div className="lg:col-span-8 flex flex-col gap-12">
               <section className="bg-brand-surface border border-brand-secondary/10 p-12 transition-colors">
                  <div className="flex items-center gap-4 mb-12">
                     <h3 className="text-2xl font-serif italic tracking-tight">{t.common.accountInfo}</h3>
                  </div>
                  
                  <div className="space-y-10">
                    <div className="grid md:grid-cols-2 gap-10">
                      <div className="space-y-2 group">
                        <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40">Usuari</label>
                        <p className="py-4 border-b border-brand-secondary/5 font-serif italic text-xl truncate">{user.username}</p>
                      </div>
                      <div className="space-y-2 group">
                        <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40">Rol</label>
                        <p className="py-4 border-b border-brand-secondary/5 font-black uppercase text-[10px] tracking-widest text-brand-primary">{user.role_name}</p>
                      </div>
                    </div>

                    <div className="space-y-2 group">
                      <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40">Email</label>
                      <p className="py-4 border-b border-brand-secondary/5 font-mono text-sm truncate">{user.email || 'No configurat'}</p>
                    </div>
                  </div>
               </section>
            </div>

            <div className="lg:col-span-4 flex flex-col gap-12">
               <section className="bg-brand-surface border border-brand-secondary/10 p-8 transition-colors">
                 <h5 className="text-[10px] uppercase font-bold tracking-widest text-brand-secondary/60 mb-6">{t.security.updatePass}</h5>
                 <form onSubmit={handleChangePassword} className="space-y-6">
                    <div className="space-y-2 group">
                       <label className="text-[8px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">{t.security.newPass}</label>
                       <div className="relative">
                         <input 
                           type={showPass ? "text" : "password"}
                           className="w-full px-0 py-2 bg-transparent border-b border-brand-secondary/10 font-serif italic text-lg outline-none focus:border-brand-primary transition-all"
                           value={password}
                           onChange={e => setPassword(e.target.value)}
                           required
                         />
                         <button
                           type="button"
                           onClick={() => setShowPass(!showPass)}
                           className="absolute right-0 top-2 text-brand-secondary/20 hover:text-brand-primary transition-colors"
                         >
                           {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                         </button>
                       </div>
                    </div>
                    <div className="space-y-2 group">
                       <label className="text-[8px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">Confirmar Contrasenya</label>
                       <input 
                         type={showPass ? "text" : "password"}
                         className="w-full px-0 py-2 bg-transparent border-b border-brand-secondary/10 font-serif italic text-lg outline-none focus:border-brand-primary transition-all"
                         value={confirmPassword}
                         onChange={e => setConfirmPassword(e.target.value)}
                         required
                       />
                    </div>
                    <button 
                     disabled={changingPass}
                     className="w-full py-4 bg-brand-secondary text-brand-bg font-bold uppercase tracking-widest text-[10px] hover:bg-brand-primary transition-all disabled:opacity-50"
                    >
                      {changingPass ? 'ACTUALITZANT...' : t.security.updatePass}
                    </button>
                 </form>
               </section>
            </div>
          </div>
        )}

        {activeTab === 'falla' && isAdmin && (
          <div className="max-w-4xl mx-auto flex flex-col gap-12">
            <section className="bg-brand-surface border border-brand-secondary/10 p-12 transition-colors">
               <div className="flex items-center gap-4 mb-12">
                  <h3 className="text-2xl font-serif italic tracking-tight">{t.settings.fallaData}</h3>
               </div>

               <form onSubmit={handleUpdateFalla} className="space-y-10">
                 <div className="grid md:grid-cols-2 gap-10">
                    <div className="space-y-2 group">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">{t.settings.name}</label>
                       <input 
                         disabled={!isAdmin}
                         className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 font-serif italic text-xl outline-none focus:border-brand-primary transition-all disabled:opacity-50"
                         value={fallaForm.name} 
                         onChange={e => setFallaForm({...fallaForm, name: e.target.value})} 
                       />
                    </div>
                    <div className="space-y-2 group">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">{t.settings.cif}</label>
                       <input 
                         disabled={!isAdmin}
                         className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 font-mono text-sm outline-none focus:border-brand-primary transition-all disabled:opacity-50"
                         value={fallaForm.cif} 
                         onChange={e => setFallaForm({...fallaForm, cif: e.target.value})} 
                       />
                    </div>
                 </div>

                 <div className="space-y-2 group">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">{t.settings.address}</label>
                    <input 
                      disabled={!isAdmin}
                      className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 font-serif italic text-xl outline-none focus:border-brand-primary transition-all disabled:opacity-50"
                      value={fallaForm.address} 
                      onChange={e => setFallaForm({...fallaForm, address: e.target.value})} 
                    />
                 </div>

                 <div className="grid md:grid-cols-3 gap-10 py-8 border-y border-brand-secondary/5">
                    <div className="space-y-2 group">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">{t.settings.adultQuota}</label>
                       <input 
                         type="text" 
                         inputMode="decimal"
                         disabled={!isAdmin} 
                         className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 font-mono text-xl outline-none focus:border-brand-primary transition-all" 
                         value={fallaForm.adult_quota === 0 ? '' : fallaForm.adult_quota} 
                         onChange={e => {
                           const val = e.target.value.replace(/[^0-9]/g, '');
                           setFallaForm({...fallaForm, adult_quota: val === '' ? 0 : Number(val)});
                         }} 
                       />
                    </div>
                    <div className="space-y-2 group">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">{t.settings.childQuota}</label>
                       <input 
                         type="text" 
                         inputMode="decimal"
                         disabled={!isAdmin} 
                         className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 font-mono text-xl outline-none focus:border-brand-primary transition-all" 
                         value={fallaForm.child_quota === 0 ? '' : fallaForm.child_quota} 
                         onChange={e => {
                           const val = e.target.value.replace(/[^0-9]/g, '');
                           setFallaForm({...fallaForm, child_quota: val === '' ? 0 : Number(val)});
                         }} 
                       />
                    </div>
                    <div className="space-y-2 group">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">{t.settings.childAgeLimit}</label>
                       <input 
                         type="text" 
                         inputMode="decimal"
                         disabled={!isAdmin} 
                         className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 font-mono text-xl outline-none focus:border-brand-primary transition-all" 
                         value={fallaForm.child_age_limit === 0 ? '' : fallaForm.child_age_limit} 
                         onChange={e => {
                           const val = e.target.value.replace(/[^0-9]/g, '');
                           setFallaForm({...fallaForm, child_age_limit: val === '' ? 0 : Number(val)});
                         }} 
                       />
                    </div>
                 </div>

                 <div className="grid md:grid-cols-2 gap-10">
                    <div className="space-y-2 group">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">{t.settings.localCostType}</label>
                       <select disabled={!isAdmin} className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 font-bold uppercase text-[10px] tracking-widest appearance-none" value={fallaForm.local_cost_type} onChange={e => setFallaForm({...fallaForm, local_cost_type: e.target.value as any})} >
                          <option value="rent">{t.settings.rent}</option>
                          <option value="mortgage">{t.settings.mortgage}</option>
                       </select>
                    </div>
                    <div className="space-y-2 group">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">{t.settings.localCostAmount}</label>
                       <input 
                         type="text" 
                         inputMode="decimal"
                         disabled={!isAdmin} 
                         className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/10 font-mono text-xl outline-none focus:border-brand-primary transition-all" 
                         value={fallaForm.local_cost_amount === 0 ? '' : fallaForm.local_cost_amount} 
                         onChange={e => {
                           const val = e.target.value.replace(/[^0-9]/g, '');
                           setFallaForm({...fallaForm, local_cost_amount: val === '' ? 0 : Number(val)});
                         }} 
                       />
                    </div>
                 </div>

                 <div className="grid md:grid-cols-2 gap-10">
                    <div className="space-y-2 group">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">{t.settings.exerciseStart}</label>
                       <div className="flex items-center gap-3 border-b border-brand-secondary/10 font-mono text-sm">
                          <input 
                            type="number" 
                            min="1" 
                            max="31" 
                            className="bg-transparent py-4 w-12 text-center outline-none focus:text-brand-primary" 
                            value={fallaForm.exercise_start_date?.split('-')[2] || '01'} 
                            onChange={e => {
                              const parts = (fallaForm.exercise_start_date || '2026-03-20').split('-');
                              parts[2] = e.target.value.padStart(2, '0');
                              setFallaForm({...fallaForm, exercise_start_date: parts.join('-')});
                            }}
                          />
                          <span className="opacity-20">/</span>
                          <input 
                            type="number" 
                            min="1" 
                            max="12" 
                            className="bg-transparent py-4 w-12 text-center outline-none focus:text-brand-primary" 
                            value={fallaForm.exercise_start_date?.split('-')[1] || '01'} 
                            onChange={e => {
                              const parts = (fallaForm.exercise_start_date || '2026-03-20').split('-');
                              parts[1] = e.target.value.padStart(2, '0');
                              setFallaForm({...fallaForm, exercise_start_date: parts.join('-')});
                            }}
                          />
                          <span className="opacity-20">/</span>
                          <input 
                            type="number" 
                            className="bg-transparent py-4 w-16 text-center outline-none focus:text-brand-primary" 
                            value={fallaForm.exercise_start_date?.split('-')[0] || '2026'} 
                            onChange={e => {
                              const parts = (fallaForm.exercise_start_date || '2026-03-20').split('-');
                              parts[0] = e.target.value;
                              setFallaForm({...fallaForm, exercise_start_date: parts.join('-')});
                            }}
                          />
                       </div>
                    </div>
                    <div className="space-y-2 group">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors">{t.settings.exerciseEnd}</label>
                       <div className="flex items-center gap-3 border-b border-brand-secondary/10 font-mono text-sm">
                          <input 
                            type="number" 
                            min="1" 
                            max="31" 
                            className="bg-transparent py-4 w-12 text-center outline-none focus:text-brand-primary" 
                            value={fallaForm.exercise_end_date?.split('-')[2] || '01'} 
                            onChange={e => {
                              const parts = (fallaForm.exercise_end_date || '2027-03-19').split('-');
                              parts[2] = e.target.value.padStart(2, '0');
                              setFallaForm({...fallaForm, exercise_end_date: parts.join('-')});
                            }}
                          />
                          <span className="opacity-20">/</span>
                          <input 
                            type="number" 
                            min="1" 
                            max="12" 
                            className="bg-transparent py-4 w-12 text-center outline-none focus:text-brand-primary" 
                            value={fallaForm.exercise_end_date?.split('-')[1] || '01'} 
                            onChange={e => {
                              const parts = (fallaForm.exercise_end_date || '2027-03-19').split('-');
                              parts[1] = e.target.value.padStart(2, '0');
                              setFallaForm({...fallaForm, exercise_end_date: parts.join('-')});
                            }}
                          />
                          <span className="opacity-20">/</span>
                          <input 
                            type="number" 
                            className="bg-transparent py-4 w-16 text-center outline-none focus:text-brand-primary" 
                            value={fallaForm.exercise_end_date?.split('-')[0] || '2027'} 
                            onChange={e => {
                              const parts = (fallaForm.exercise_end_date || '2027-03-19').split('-');
                              parts[0] = e.target.value;
                              setFallaForm({...fallaForm, exercise_end_date: parts.join('-')});
                            }}
                          />
                       </div>
                    </div>
                 </div>

                 <div className="grid md:grid-cols-2 gap-12 pt-8">
                    <div className="space-y-6">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40">{t.settings.appLogo}</label>
                       <div className="flex flex-col gap-4">
                          <div className="aspect-square bg-brand-bg border border-dashed border-brand-secondary/20 flex items-center justify-center p-8 overflow-hidden">
                             {fallaForm.logo ? <img src={fallaForm.logo} alt="Logo" className="max-w-full max-h-full object-contain logo-profiled" /> : <Plus size={32} className="text-brand-secondary/10" />}
                          </div>
                          <input type="file" accept="image/*" disabled={!isAdmin} id="logo-upload" className="hidden" onChange={(e) => handleFileUpload(e, 'logo')} />
                          <label htmlFor="logo-upload" className="w-full py-4 border border-brand-secondary/10 text-[10px] uppercase font-bold tracking-widest text-center cursor-pointer hover:bg-brand-secondary hover:text-brand-bg transition-all">Seleccionar Logotip</label>
                       </div>
                    </div>
                    <div className="space-y-6">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40">{t.settings.loginBackground}</label>
                       <div className="flex flex-col gap-4">
                          <div className="aspect-square bg-brand-bg border border-dashed border-brand-secondary/20 flex items-center justify-center overflow-hidden">
                             {fallaForm.login_bg ? (fallaForm.login_bg_type === 'video' ? <video src={fallaForm.login_bg} className="w-full h-full object-cover" muted autoPlay loop /> : <img src={fallaForm.login_bg} alt="Login bg" className="w-full h-full object-cover" />) : <Plus size={32} className="text-brand-secondary/10" />}
                          </div>
                          <input type="file" accept="image/*,video/*" disabled={!isAdmin} id="bg-upload" className="hidden" onChange={(e) => handleFileUpload(e, 'login_bg')} />
                          <label htmlFor="bg-upload" className="w-full py-4 border border-brand-secondary/10 text-[10px] uppercase font-bold tracking-widest text-center cursor-pointer hover:bg-brand-secondary hover:text-brand-bg transition-all">Seleccionar Fons</label>
                       </div>
                    </div>
                 </div>

                 {/* Admin save button removed from here to be floating */}
              </form>
            </section>
          </div>
        )}

        {activeTab === "email" && isAdmin && (
          <div className="max-w-4xl mx-auto flex flex-col gap-12">
             <section className="bg-brand-surface border border-brand-secondary/10 p-12 mt-12 transition-colors">
               <div className="flex items-center justify-between mb-12">
                  <div className="flex items-center gap-4">
                     <Mail className="text-brand-primary" size={24} />
                     <h3 className="text-2xl font-serif italic tracking-tight">Configuració de Correu</h3>
                  </div>
                  <div className="flex items-center gap-4">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input 
                        type="checkbox" 
                        className="sr-only peer" 
                        checked={emailSettings.email_enabled === '1'}
                        onChange={e => setEmailSettings({...emailSettings, email_enabled: e.target.checked ? '1' : '0'})}
                      />
                      <div className="w-11 h-6 bg-brand-secondary/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-primary"></div>
                      <span className="ml-3 text-[10px] font-black uppercase tracking-widest text-brand-secondary/40">
                        {emailSettings.email_enabled === '1' ? 'Activat' : 'Desactivat'}
                      </span>
                    </label>
                  </div>
               </div>

               <form onSubmit={handleUpdateEmailSettings} className="space-y-10">
                 <div className="grid md:grid-cols-2 gap-10">
                   <div className="space-y-2 group">
                      <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary">Servidor SMTP</label>
                      <div className="relative">
                       <Settings2 className="absolute left-0 top-4 text-brand-secondary/20" size={16} />
                       <input 
                         className="w-full pl-8 py-4 bg-transparent border-b border-brand-secondary/10 font-mono text-sm outline-none focus:border-brand-primary"
                         placeholder="smtp.example.com"
                         value={emailSettings.smtp_host}
                         onChange={e => setEmailSettings({...emailSettings, smtp_host: e.target.value})}
                       />
                      </div>
                   </div>
                   <div className="grid grid-cols-2 gap-4">
                     <div className="space-y-2 group">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary">Port</label>
                       <input 
                         className="w-full py-4 bg-transparent border-b border-brand-secondary/10 font-mono text-sm outline-none focus:border-brand-primary"
                         placeholder="587"
                         value={emailSettings.smtp_port}
                         onChange={e => setEmailSettings({...emailSettings, smtp_port: e.target.value})}
                       />
                     </div>
                     <div className="space-y-2 group">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary">Seguretat</label>
                       <select 
                         className="w-full py-4 bg-transparent border-b border-brand-secondary/10 font-bold uppercase text-[10px] tracking-widest appearance-none outline-none focus:border-brand-primary"
                         value={emailSettings.smtp_secure}
                         onChange={e => setEmailSettings({...emailSettings, smtp_secure: e.target.value})}
                       >
                         <option value="0">TLS (STARTTLS)</option>
                         <option value="1">SSL (Implicit)</option>
                       </select>
                     </div>
                   </div>
                 </div>

                 <div className="grid md:grid-cols-2 gap-10">
                   <div className="space-y-2 group">
                      <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary">Usuari / Email</label>
                       <input 
                         className="w-full py-4 bg-transparent border-b border-brand-secondary/10 font-mono text-sm outline-none focus:border-brand-primary"
                         value={emailSettings.smtp_user}
                         onChange={e => setEmailSettings({...emailSettings, smtp_user: e.target.value})}
                       />
                   </div>
                   <div className="space-y-2 group">
                      <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary">Contrasenya / App Key</label>
                      <div className="relative">
                       <input 
                         type="password"
                         className="w-full py-4 bg-transparent border-b border-brand-secondary/10 font-mono text-sm outline-none focus:border-brand-primary"
                         value={emailSettings.smtp_pass}
                         onChange={e => setEmailSettings({...emailSettings, smtp_pass: e.target.value})}
                       />
                      </div>
                   </div>
                 </div>

                 <div className="space-y-2 group">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/40 group-focus-within:text-brand-primary">Email Remitent (From)</label>
                    <input 
                      className="w-full py-4 bg-transparent border-b border-brand-secondary/10 font-mono text-sm outline-none focus:border-brand-primary"
                      placeholder="no-reply@falla.com"
                      value={emailSettings.smtp_from}
                      onChange={e => setEmailSettings({...emailSettings, smtp_from: e.target.value})}
                    />
                 </div>

                 <div className="pt-8 border-t border-brand-secondary/5">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-secondary/60 mb-8 flex items-center gap-2">
                       <BellRing size={12} className="text-brand-primary" />
                       Notificacions Automàtiques
                    </h4>
                    <div className="grid sm:grid-cols-3 gap-6">
                       <label className="flex items-center gap-3 cursor-pointer group">
                          <input 
                            type="checkbox" 
                            className="w-4 h-4 rounded-none border-brand-secondary/20 text-brand-primary focus:ring-brand-primary" 
                            checked={emailSettings.email_notify_events === '1'}
                            onChange={e => setEmailSettings({...emailSettings, email_notify_events: e.target.checked ? '1' : '0'})}
                          />
                          <span className="text-[10px] font-bold uppercase tracking-widest text-brand-secondary/60 group-hover:text-brand-primary transition-colors">Nous Esdeveniments</span>
                       </label>
                       <label className="flex items-center gap-3 cursor-pointer group">
                          <input 
                            type="checkbox" 
                            className="w-4 h-4 rounded-none border-brand-secondary/20 text-brand-primary focus:ring-brand-primary" 
                            checked={emailSettings.email_notify_quotas === '1'}
                            onChange={e => setEmailSettings({...emailSettings, email_notify_quotas: e.target.checked ? '1' : '0'})}
                          />
                          <span className="text-[10px] font-bold uppercase tracking-widest text-brand-secondary/60 group-hover:text-brand-primary transition-colors">Aprovació de Quotes</span>
                       </label>
                       <label className="flex items-center gap-3 cursor-pointer group">
                          <input 
                            type="checkbox" 
                            className="w-4 h-4 rounded-none border-brand-secondary/20 text-brand-primary focus:ring-brand-primary"
                            checked={emailSettings.email_notify_charges === '1'}
                            onChange={e => setEmailSettings({...emailSettings, email_notify_charges: e.target.checked ? '1' : '0'})}
                          />
                          <span className="text-[10px] font-bold uppercase tracking-widest text-brand-secondary/60 group-hover:text-brand-primary transition-colors">Aprovació de Càrrecs</span>
                       </label>
                       <label className="flex items-center gap-3 cursor-pointer group">
                          <input 
                            type="checkbox" 
                            className="w-4 h-4 rounded-none border-brand-secondary/20 text-brand-primary focus:ring-brand-primary" 
                            checked={emailSettings.email_notify_reg_confirm === '1'}
                            onChange={e => setEmailSettings({...emailSettings, email_notify_reg_confirm: e.target.checked ? '1' : '0'})}
                          />
                          <span className="text-[10px] font-bold uppercase tracking-widest text-brand-secondary/60 group-hover:text-brand-primary transition-colors">Confirmació d'Inscripció</span>
                       </label>
                       <label className="flex items-center gap-3 cursor-pointer group">
                          <input 
                            type="checkbox" 
                            className="w-4 h-4 rounded-none border-brand-secondary/20 text-brand-primary focus:ring-brand-primary" 
                            checked={emailSettings.email_notify_new_charge === '1'}
                            onChange={e => setEmailSettings({...emailSettings, email_notify_new_charge: e.target.checked ? '1' : '0'})}
                          />
                          <span className="text-[10px] font-bold uppercase tracking-widest text-brand-secondary/60 group-hover:text-brand-primary transition-colors">Nou Càrrec assignat</span>
                       </label>
                    </div>
                 </div>

                 <div className="flex flex-col sm:flex-row gap-4 pt-4">
                   <button 
                     type="submit"
                     disabled={savingEmail}
                     className="flex-1 py-4 bg-brand-secondary text-brand-bg font-bold uppercase tracking-widest text-[10px] hover:bg-brand-primary transition-all flex items-center justify-center gap-2"
                   >
                     {savingEmail ? 'Guardant...' : <><Save size={14} /> Guardar Configuració</>}
                   </button>
                   <button 
                     type="button"
                     onClick={handleTestEmail}
                     disabled={testingEmail || !emailSettings.smtp_host}
                     className="py-4 px-8 border border-brand-secondary/10 text-brand-secondary/60 font-bold uppercase tracking-widest text-[10px] hover:bg-brand-secondary/5 transition-all flex items-center justify-center gap-2"
                   >
                     {testingEmail ? 'Enviant...' : <><Send size={14} /> Prova de Correu</>}
                    </button>
                  </div>
                </form>
             </section>
          </div>
        )}

        {activeTab === 'system' && isAdmin && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-16">
            <div className="lg:col-span-8 flex flex-col gap-12">
               <section className="bg-brand-surface border border-brand-secondary/10 p-12 transition-colors">
                 <div className="flex items-center gap-4 mb-12">
                    <Cog className="text-brand-primary" size={24} />
                    <h3 className="text-2xl font-serif italic tracking-tight">Gestió del Sistema</h3>
                 </div>

                 <div className="space-y-12">
                    <div>
                       <h5 className="text-[10px] uppercase font-bold tracking-widest text-brand-secondary/60 mb-6">Categorías de Movimientos</h5>
                       <div className="space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {categories.sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name)).map(c => (
                              <div key={c.id} className="flex items-center justify-between group p-3 hover:bg-brand-primary/5 border border-brand-secondary/5 transition-colors">
                                <div className="flex flex-col">
                                  <span className="text-[10px] font-black uppercase text-brand-secondary/20 leading-none mb-1">{c.type === 'income' ? 'Ingreso' : 'Gasto'}</span>
                                  <span className="text-sm font-bold">{c.name}</span>
                                </div>
                                <button onClick={() => handleDeleteCategory(c.id)} className="p-2 text-brand-secondary/20 hover:text-rose-500 transition-colors opacity-0 group-hover:opacity-100">
                                   <Trash2 size={14} />
                                </button>
                              </div>
                            ))}
                          </div>
                          
                          <form onSubmit={handleAddCategory} className="pt-6 border-t border-brand-secondary/5 flex flex-col sm:flex-row gap-4">
                            <input 
                              type="text"
                              placeholder="Nueva categoría..."
                              className="flex-1 bg-transparent border-b border-brand-secondary/10 px-2 py-3 text-sm outline-none focus:border-brand-primary"
                              value={newCat.name}
                              onChange={e => setNewCat({...newCat, name: e.target.value})}
                            />
                            <select 
                              className="bg-transparent border-b border-brand-secondary/10 py-3 text-[10px] font-black uppercase tracking-widest outline-none focus:border-brand-primary"
                              value={newCat.type}
                              onChange={e => setNewCat({...newCat, type: e.target.value as any})}
                            >
                              <option value="expense">Gasto</option>
                              <option value="income">Ingreso</option>
                            </select>
                            <button type="submit" className="px-6 py-3 bg-brand-secondary text-brand-bg hover:bg-brand-primary transition-all flex items-center justify-center gap-2 font-bold uppercase text-[10px] tracking-widest">
                              <Plus size={16} /> Afegir
                            </button>
                          </form>
                       </div>
                    </div>

                    <div className="pt-8 border-t border-brand-secondary/5">
                      <h5 className="text-[10px] uppercase font-bold tracking-widest text-brand-secondary/60 mb-6">Roles i Permisos</h5>
                      <div className="grid sm:grid-cols-2 gap-4">
                         {roles.map(r => (
                           <div key={r.id} className="flex flex-col border border-brand-secondary/5 p-4 transition-colors">
                              <span className="text-sm font-bold mb-1">{r.name}</span>
                              <span className={`text-[9px] uppercase font-black tracking-widest ${r.can_manage_expenses ? 'text-brand-primary' : 'text-brand-secondary/20'}`}>
                                {r.can_manage_expenses ? t.settings.roles.canManageExpenses : 'ESTÀNDARD'}
                              </span>
                           </div>
                         ))}
                      </div>
                    </div>
                 </div>
               </section>
            </div>

            <div className="lg:col-span-4 flex flex-col gap-12">
               <section className="bg-brand-surface border border-brand-secondary/10 p-8 transition-colors">
                  <div className="flex items-center gap-3 mb-8">
                     <h4 className="text-xl font-serif italic">{t.settings.adminTools.title}</h4>
                  </div>
                  <div className="space-y-4">
                     <p className="text-[10px] font-bold uppercase tracking-widest text-brand-secondary/40 leading-relaxed">
                       {t.settings.adminTools.subtitle}
                     </p>
                     <div className="space-y-3 pt-4">
                        <button 
                          onClick={handleExport}
                          className="w-full flex items-center gap-4 p-4 border border-brand-secondary/10 hover:bg-brand-secondary hover:text-brand-bg transition-all group"
                        >
                           <Download size={20} className="text-brand-primary group-hover:text-brand-bg transition-colors" />
                           <span className="text-[9px] font-black uppercase tracking-widest leading-none">{t.settings.adminTools.export}</span>
                        </button>
                        
                        <div className="relative">
                          <input 
                            type="file" 
                            id="import-upload" 
                            className="hidden" 
                            accept=".json" 
                            onChange={handleImport}
                            disabled={importing}
                          />
                          <label 
                            htmlFor="import-upload"
                            className={`w-full flex items-center gap-4 p-4 border border-brand-secondary/10 hover:bg-brand-secondary hover:text-brand-bg transition-all cursor-pointer group ${importing ? 'opacity-50 cursor-not-allowed' : ''}`}
                          >
                             <Upload size={20} className="text-brand-primary group-hover:text-brand-bg transition-colors" />
                             <span className="text-[9px] font-black uppercase tracking-widest leading-none">
                               {importing ? t.settings.adminTools.importing : t.settings.adminTools.import}
                             </span>
                          </label>
                        </div>
                     </div>
                  </div>
               </section>
            </div>
          </div>
        )}
      </div>
      {isAdmin && (
        <motion.div 
          initial={{ opacity: 0, y: 100 }}
          animate={{ 
            opacity: hasChanges ? 1 : 0, 
            y: hasChanges ? 0 : 100,
            pointerEvents: hasChanges ? 'auto' : 'none'
          }}
          className="fixed bottom-12 right-12 z-[90] flex items-center gap-4"
        >
          <div className="bg-brand-bg/80 backdrop-blur-md border border-brand-secondary/10 px-6 py-4 shadow-2xl hidden md:flex items-center gap-4">
             <div className="w-2 h-2 bg-brand-primary rounded-full animate-pulse" />
             <p className="text-[10px] font-black uppercase tracking-widest text-brand-secondary italic">
               {t.settings.unsavedChanges}
             </p>
          </div>
          <button 
            onClick={handleUpdateFalla}
            disabled={saving}
            className="h-20 w-20 bg-brand-primary text-brand-bg shadow-2xl flex items-center justify-center hover:scale-110 transition-transform active:scale-95 disabled:opacity-50 border-4 border-brand-bg group relative"
          >
            <div className="absolute inset-0 bg-white/20 scale-0 group-hover:scale-100 transition-transform rounded-full" />
            {saving ? (
              <div className="w-6 h-6 border-2 border-brand-bg/20 border-t-brand-bg animate-spin" />
            ) : (
              <Save size={32} className="group-hover:rotate-12 transition-transform" />
            )}
          </button>
        </motion.div>
      )}

      <Modal 
        {...modalConfig} 
        onClose={() => setModalConfig(prev => ({ ...prev, isOpen: false }))} 
      />
    </div>
  );
}
