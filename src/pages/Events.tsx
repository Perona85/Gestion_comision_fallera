import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Calendar, 
  Users, 
  Clock, 
  MapPin, 
  Plus, 
  Trash2, 
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  X,
  UserPlus,
  Baby,
  User,
  Edit
} from 'lucide-react';
import { format, isWithinInterval, parseISO } from 'date-fns';
import { es, ca, enUS } from 'date-fns/locale';
import { api } from '../api';
import type { User as UserType } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import Modal from '../components/Modal';

interface Event {
  id: number;
  title: string;
  description: string;
  image_url: string;
  event_date: string;
  registration_start: string;
  registration_end: string;
  max_attendees: number | null;
  current_attendees: number;
  total_adults: number;
  total_infants: number;
  created_by: number;
}

interface Registration {
  id: number;
  event_id: number;
  user_id: number;
  adult_count: number;
  infant_count: number;
  total_attendees: number;
  full_name: string;
  username: string;
}

export default function Events({ user }: { user: UserType }) {
  const { language, t } = useLanguage();
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [myRegistration, setMyRegistration] = useState<Registration | null>(null);
  const [permissions, setPermissions] = useState<any>(null);
  const [childAgeLimit, setChildAgeLimit] = useState(14);
  const [selectedFamilyIds, setSelectedFamilyIds] = useState<string[]>([]);
  const [includeMe, setIncludeMe] = useState(true);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    image_url: '',
    event_date: '',
    registration_start: '',
    registration_end: '',
    max_attendees: ''
  });

  const [uploading, setUploading] = useState(false);
  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: 'info' | 'danger';
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    type: 'info',
    onConfirm: () => {}
  });

  const showAlert = (title: string, message: string, type: 'info' | 'danger' = 'info') => {
    setModalConfig({
      isOpen: true,
      title,
      message,
      type,
      onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false }))
    });
  };

  const showConfirm = (title: string, message: string, onConfirm: () => void, type: 'info' | 'danger' = 'info') => {
    setModalConfig({
      isOpen: true,
      title,
      message,
      type,
      onConfirm: () => {
        onConfirm();
        setModalConfig(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 1200;
          const MAX_HEIGHT = 1200;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          
          // Compressed base64
          const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
          resolve(dataUrl);
        };
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const compressed = await compressImage(file);
      setFormData(prev => ({ ...prev, image_url: compressed }));
    } catch (err) {
      console.error('Error uploading image:', err);
      showAlert('Error', 'Error al procesar la imagen', 'danger');
    } finally {
      setUploading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
    fetchPermissions();
    fetchFallaInfo();
  }, []);

  const fetchFallaInfo = async () => {
    try {
      const data = await api.falla.get();
      setChildAgeLimit(data.child_age_limit || 14);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchPermissions = async () => {
    try {
      const roles = await api.roles.list();
      const myRole = roles.find((r: any) => r.name === user.role_name);
      setPermissions(myRole);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchEvents = async () => {
    try {
      const data = await api.events.list();
      setEvents(data);
      
      // Mark as seen
      if (data.length > 0) {
        const newestId = data.reduce((max: number, e: any) => Math.max(max, e.id), 0);
        localStorage.setItem('lastSeenEventId', String(newestId));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchRegistrations = async (eventId: number) => {
    try {
      const data = await api.events.getRegistrations(eventId);
      setRegistrations(data);
      const mine = data.find((r: any) => r.user_id === user.id);
      setMyRegistration(mine || null);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...formData,
        max_attendees: formData.max_attendees ? parseInt(formData.max_attendees) : null
      };

      if (editingId) {
        await api.events.update(editingId, payload);
      } else {
        await api.events.create(payload);
      }

      setShowAddModal(false);
      setEditingId(null);
      fetchEvents();
      setFormData({
        title: '',
        description: '',
        image_url: '',
        event_date: '',
        registration_start: '',
        registration_end: '',
        max_attendees: ''
      });
      showAlert('Èxit', editingId ? 'Esdeveniment actualitzat' : 'Esdeveniment creat');
    } catch (err: any) {
      showAlert('Error', err.message, 'danger');
    }
  };

  const openEditModal = (event: Event) => {
    setEditingId(event.id);
    setFormData({
      title: event.title,
      description: event.description,
      image_url: event.image_url || '',
      event_date: event.event_date.slice(0, 16), // Format for datetime-local
      registration_start: event.registration_start.slice(0, 16),
      registration_end: event.registration_end.slice(0, 16),
      max_attendees: event.max_attendees?.toString() || ''
    });
    setShowAddModal(true);
    setSelectedEvent(null); // Close detail modal if open
  };

  const handleDeleteEvent = async (id: number) => {
    showConfirm(
      t.events.deleteEvent,
      'Estàs segur que vols eliminar aquest esdeveniment? Aquesta acció no es pot desfer.',
      async () => {
        try {
          await api.events.delete(id);
          fetchEvents();
          setSelectedEvent(null);
          showAlert(t.common.save, 'Esdeveniment eliminat correctament');
        } catch (err: any) {
          showAlert('Error', err.message, 'danger');
        }
      },
      'danger'
    );
  };

  const handleRegister = async (eventId: number) => {
    const counts = getRegCounts();
    if (counts.adult_count + counts.infant_count === 0) {
      showAlert('Atenció', 'Has de seleccionar almenys una persona', 'danger');
      return;
    }
    try {
      await api.events.register(eventId, counts);
      fetchEvents();
      fetchRegistrations(eventId);
      setSelectedFamilyIds([]);
      setIncludeMe(true);
      showAlert(t.events.myRegistration, 'La teva inscripció s\'ha realitzat correctament.');
    } catch (err: any) {
      showAlert('Error d\'inscripció', err.message, 'danger');
    }
  };

  const isAdult = (birthDate: string | null | undefined) => {
    if (!birthDate) return true;
    const birth = new Date(birthDate);
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    const m = now.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
      age--;
    }
    return age >= childAgeLimit;
  };

  const getRegCounts = () => {
    let adults = includeMe ? 1 : 0;
    let infants = 0;

    user.family_members?.forEach(m => {
      if (selectedFamilyIds.includes(m.id) && m.status === 'approved') {
        if (isAdult(m.birth_date)) {
          adults++;
        } else {
          infants++;
        }
      }
    });

    return { adult_count: adults, infant_count: infants };
  };

  const handleUnregister = async (eventId: number) => {
    showConfirm(
      t.events.unregister,
      'Vols cancel·lar la teva inscripció a aquest esdeveniment?',
      async () => {
        try {
          await api.events.unregister(eventId);
          fetchEvents();
          fetchRegistrations(eventId);
          showAlert('Cancel·lat', 'Inscripció cancel·lada correctament');
        } catch (err: any) {
          showAlert('Error', err.message, 'danger');
        }
      },
      'danger'
    );
  };

  const getRegistrationStatus = (event: Event) => {
    const now = new Date();
    const start = parseISO(event.registration_start);
    const end = parseISO(event.registration_end);

    if (now < start) return 'not_started';
    if (now > end) return 'closed';
    return 'open';
  };

  const getDateLocale = () => {
    if (language === 'va') return ca;
    if (language === 'en') return enUS;
    return es;
  };

  const isAdmin = user.role_name === 'Administrador' || permissions?.can_manage_events;

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-12">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="space-y-1">
          <h1 className="text-5xl font-serif italic tracking-tight text-brand-secondary">{t.events.title}</h1>
          <p className="text-brand-secondary/40 text-sm font-medium tracking-wide uppercase">{t.events.subtitle}</p>
        </div>
        {isAdmin && (
          <button 
            onClick={() => setShowAddModal(true)}
            className="group flex items-center gap-3 bg-brand-secondary text-brand-bg px-6 py-3 hover:bg-brand-primary transition-all shadow-xl hover:shadow-brand-primary/20"
          >
            <Plus size={18} />
            <span className="text-[10px] font-black uppercase tracking-widest">{t.events.createEvent}</span>
          </button>
        )}
      </header>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {[1,2,3].map(i => (
            <div key={i} className="aspect-[4/5] bg-brand-secondary/5 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {events.map((event) => (
            <motion.div 
              key={event.id}
              layoutId={`event-${event.id}`}
              onClick={() => {
                setSelectedEvent(event);
                fetchRegistrations(event.id);
              }}
              className="group bg-brand-surface border border-brand-secondary/5 hover:border-brand-primary/20 transition-all cursor-pointer overflow-hidden flex flex-col"
            >
              <div className="aspect-video relative overflow-hidden bg-brand-secondary/5">
                {event.image_url ? (
                  <img src={event.image_url} alt={event.title} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-brand-secondary/10">
                    <Calendar size={48} />
                  </div>
                )}
                <div className="absolute top-4 right-4 bg-white/90 backdrop-blur-sm px-3 py-1 border border-brand-secondary/10">
                  <span className="text-[10px] font-black uppercase text-brand-secondary">
                    {format(parseISO(event.event_date), 'dd MMM', { locale: getDateLocale() })}
                  </span>
                </div>
              </div>

              <div className="p-6 space-y-4 flex-1 flex flex-col">
                <div className="space-y-1">
                  <h3 className="text-xl font-serif italic text-brand-secondary group-hover:text-brand-primary transition-colors">
                    {event.title}
                  </h3>
                  <p className="text-xs text-brand-secondary/40 line-clamp-2 leading-relaxed">
                    {event.description}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-brand-secondary/5 mt-auto">
                  <div className="flex items-center gap-2 text-brand-secondary/40">
                    <Users size={14} />
                    <span className="text-[10px] font-bold uppercase tracking-wider">
                      {event.current_attendees} {event.max_attendees ? `/ ${event.max_attendees}` : ''}
                    </span>
                  </div>
                  <div className={`px-2 py-1 text-[8px] font-black uppercase tracking-widest ${
                    getRegistrationStatus(event) === 'open' ? 'bg-emerald-50 text-emerald-600' : 
                    getRegistrationStatus(event) === 'not_started' ? 'bg-amber-50 text-amber-600' :
                    'bg-brand-secondary/5 text-brand-secondary/30'
                  }`}>
                    {getRegistrationStatus(event) === 'open' ? t.events.open : 
                     getRegistrationStatus(event) === 'not_started' ? t.events.notStarted : 
                     t.events.closed}
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      <AnimatePresence>
        {selectedEvent && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-secondary/80 backdrop-blur-sm"
          >
            <motion.div 
              layoutId={`event-${selectedEvent.id}`}
              className="bg-brand-surface w-full max-w-4xl max-h-[90vh] overflow-y-auto relative border border-brand-secondary/10"
            >
              <button 
                onClick={() => setSelectedEvent(null)}
                className="absolute top-6 right-6 z-10 p-2 bg-white text-brand-secondary hover:text-brand-primary transition-colors border border-brand-secondary/5"
              >
                <X size={20} />
              </button>

              <div className="grid grid-cols-1 md:grid-cols-2">
                <div className="aspect-square md:aspect-auto bg-brand-secondary/5">
                  {selectedEvent.image_url ? (
                    <img src={selectedEvent.image_url} alt={selectedEvent.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-brand-secondary/10">
                      <Calendar size={64} />
                    </div>
                  )}
                </div>

                <div className="p-8 space-y-8">
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-brand-primary">
                        <Clock size={12} />
                        <span className="text-[10px] font-black uppercase tracking-[0.2em]">
                          {format(parseISO(selectedEvent.event_date), language === 'en' ? "EEEE, MMMM d" : "EEEE d 'de' MMMM", { locale: getDateLocale() })}
                        </span>
                      </div>
                      <h2 className="text-4xl font-serif italic text-brand-secondary">{selectedEvent.title}</h2>
                    </div>
                    <p className="text-sm text-brand-secondary/60 leading-relaxed font-serif italic">
                      {selectedEvent.description}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                     <div className="p-4 border border-brand-secondary/5 bg-brand-secondary/[0.02]">
                        <span className="text-[8px] font-black uppercase text-brand-secondary/30 block mb-1">{t.events.adults}</span>
                        <span className="text-xl font-serif italic text-brand-secondary">{selectedEvent.total_adults}</span>
                     </div>
                     <div className="p-4 border border-brand-secondary/5 bg-brand-secondary/[0.02]">
                        <span className="text-[8px] font-black uppercase text-brand-secondary/30 block mb-1">{t.events.infants}</span>
                        <span className="text-xl font-serif italic text-brand-secondary">{selectedEvent.total_infants}</span>
                     </div>
                     <div className="col-span-2 p-4 border border-brand-primary/10 bg-brand-primary/5">
                        <div className="flex justify-between items-center">
                          <div>
                            <span className="text-[8px] font-black uppercase text-brand-primary block mb-1">{t.events.total}</span>
                            <span className="text-2xl font-serif italic text-brand-secondary font-bold">{selectedEvent.current_attendees}</span>
                          </div>
                          {selectedEvent.max_attendees && (
                            <div className="text-right">
                              <span className="text-[8px] font-black uppercase text-brand-secondary/30 block mb-1">{t.events.maxAttendees}</span>
                              <span className="text-lg font-serif italic text-brand-secondary/40">{selectedEvent.max_attendees}</span>
                            </div>
                          )}
                        </div>
                     </div>
                  </div>

                  {myRegistration ? (
                    <div className="p-6 border border-emerald-100 bg-emerald-50/30 space-y-4">
                      <div className="flex items-center gap-3 text-emerald-600">
                        <CheckCircle2 size={20} />
                        <span className="text-xs font-black uppercase tracking-widest">{t.events.myRegistration}</span>
                      </div>
                      <div className="flex gap-4">
                        <div className="text-[10px] text-emerald-700/60 uppercase font-bold">
                          {myRegistration.adult_count} {t.events.adults} | {myRegistration.infant_count} {t.events.infants}
                        </div>
                      </div>
                      <button 
                        onClick={() => handleUnregister(selectedEvent.id)}
                        className="text-[9px] font-black uppercase text-rose-500 hover:text-rose-600 transition-colors border-b border-rose-500/20"
                      >
                        {t.events.unregister}
                      </button>
                    </div>
                  ) : getRegistrationStatus(selectedEvent) === 'open' ? (
                    <div className="space-y-6">
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 border-b border-brand-secondary/5 pb-2">{t.events.registrationSummary}</h4>
                        
                        <div className="space-y-2">
                          <label className="flex items-center gap-3 p-3 border border-brand-secondary/10 hover:bg-brand-secondary/5 cursor-pointer transition-colors group">
                            <input 
                              type="checkbox" 
                              checked={includeMe} 
                              onChange={e => setIncludeMe(e.target.checked)}
                              className="w-4 h-4 rounded-none border-brand-secondary/20 text-brand-primary focus:ring-brand-primary"
                            />
                            <div className="flex-1">
                              <p className="text-xs font-bold text-brand-secondary group-hover:text-brand-primary transition-colors">{user.full_name || user.username} (Tu)</p>
                              <p className="text-[8px] uppercase tracking-widest text-brand-secondary/40">{t.dashboard.adult}</p>
                            </div>
                            <User size={14} className="text-brand-secondary/20 group-hover:text-brand-primary transition-colors" />
                          </label>

                          {user.family_members?.filter(m => m.status === 'approved').map(member => {
                            const adult = isAdult(member.birth_date);
                            return (
                              <label key={member.id} className="flex items-center gap-3 p-3 border border-brand-secondary/10 hover:bg-brand-secondary/5 cursor-pointer transition-colors group">
                                <input 
                                  type="checkbox" 
                                  checked={selectedFamilyIds.includes(member.id)}
                                  onChange={e => {
                                    if (e.target.checked) {
                                      setSelectedFamilyIds([...selectedFamilyIds, member.id]);
                                    } else {
                                      setSelectedFamilyIds(selectedFamilyIds.filter(id => id !== member.id));
                                    }
                                  }}
                                  className="w-4 h-4 rounded-none border-brand-secondary/20 text-brand-primary focus:ring-brand-primary"
                                />
                                <div className="flex-1">
                                  <p className="text-xs font-bold text-brand-secondary group-hover:text-brand-primary transition-colors">{member.name}</p>
                                  <p className="text-[8px] uppercase tracking-widest text-brand-secondary/40">{adult ? t.dashboard.adult : t.dashboard.child}</p>
                                </div>
                                {adult ? (
                                  <User size={14} className="text-brand-secondary/20 group-hover:text-brand-primary transition-colors" />
                                ) : (
                                  <Baby size={14} className="text-brand-secondary/20 group-hover:text-brand-primary transition-colors" />
                                )}
                              </label>
                            );
                          })}
                        </div>

                        <div className="pt-4 border-t border-brand-secondary/5 flex justify-between items-center">
                          <span className="text-[9px] font-black uppercase tracking-widest text-brand-secondary/40">{t.events.registrationSummary}</span>
                          <div className="flex gap-4">
                            <div className="text-center">
                              <p className="text-lg font-serif italic text-brand-secondary">{getRegCounts().adult_count}</p>
                              <p className="text-[7px] font-black uppercase text-brand-secondary/30">{t.events.adults}</p>
                            </div>
                            <div className="text-center">
                              <p className="text-lg font-serif italic text-brand-secondary">{getRegCounts().infant_count}</p>
                              <p className="text-[7px] font-black uppercase text-brand-secondary/30">{t.events.infants}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                      <button 
                        onClick={() => handleRegister(selectedEvent.id)}
                        className="w-full bg-brand-secondary text-brand-bg py-4 font-black uppercase text-[10px] tracking-[0.3em] hover:bg-brand-primary transition-all shadow-xl hover:shadow-brand-primary/20"
                      >
                        {t.events.register}
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 text-brand-secondary/30 bg-brand-secondary/5 p-4 italic text-xs font-serif">
                      <AlertCircle size={16} />
                      {getRegistrationStatus(selectedEvent) === 'not_started' 
                        ? t.events.notStarted 
                        : t.events.closedPeriod}
                    </div>
                  )}

                  {isAdmin && (
                    <div className="pt-8 border-t border-brand-secondary/5 flex items-center justify-between">
                      {new Date(selectedEvent.event_date) > new Date() && (
                        <button 
                          onClick={() => openEditModal(selectedEvent)}
                          className="flex items-center gap-2 text-brand-primary hover:text-brand-secondary transition-colors text-[9px] font-black uppercase tracking-widest"
                        >
                          <Edit size={14} />
                          {t.events.editEvent}
                        </button>
                      )}
                      
                      <button 
                        onClick={() => handleDeleteEvent(selectedEvent.id)}
                        className="flex items-center gap-2 text-rose-500 hover:text-rose-600 transition-colors text-[9px] font-black uppercase tracking-widest"
                      >
                        <Trash2 size={14} />
                        {t.events.deleteEvent}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-secondary/90 backdrop-blur-md">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-brand-surface w-full max-w-2xl p-8 border border-brand-secondary/20 shadow-2xl relative"
          >
            <button 
              onClick={() => {
                setShowAddModal(false);
                setEditingId(null);
                setFormData({
                  title: '',
                  description: '',
                  image_url: '',
                  event_date: '',
                  registration_start: '',
                  registration_end: '',
                  max_attendees: ''
                });
              }}
              className="absolute top-6 right-6 text-brand-secondary/40 hover:text-brand-primary transition-colors"
            >
              <X size={20} />
            </button>
            <div className="space-y-8">
              <div className="space-y-1">
                <h2 className="text-3xl font-serif italic text-brand-secondary">
                  {editingId ? t.events.editEvent : t.events.createEvent}
                </h2>
                <p className="text-[9px] font-bold uppercase tracking-[0.3em] text-brand-primary">Planificación de actos</p>
              </div>

              <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="md:col-span-2 space-y-2 group">
                  <label className="text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 group-focus-within:text-brand-primary">{t.events.eventTitle}</label>
                  <input required value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} className="w-full bg-transparent border-b border-brand-secondary/10 py-3 outline-none focus:border-brand-primary font-serif italic text-lg" />
                </div>
                <div className="md:col-span-2 space-y-2 group">
                  <label className="text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 group-focus-within:text-brand-primary">{t.events.eventDescription}</label>
                  <textarea rows={3} value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} className="w-full bg-transparent border-b border-brand-secondary/10 py-3 outline-none focus:border-brand-primary font-serif italic text-sm resize-none" />
                </div>
                <div className="md:col-span-2 space-y-2 group">
                  <label className="text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 group-focus-within:text-brand-primary">{t.events.image}</label>
                  <div className="flex gap-4 items-center">
                    <div className="flex-1 relative">
                      <ImageIcon className="absolute left-0 top-3 text-brand-secondary/20" size={16} />
                      <input 
                        value={formData.image_url} 
                        onChange={e => setFormData({...formData, image_url: e.target.value})} 
                        className="w-full pl-8 bg-transparent border-b border-brand-secondary/10 py-3 outline-none focus:border-brand-primary font-serif italic text-xs" 
                        placeholder="URL de la imagen o sube una..." 
                      />
                    </div>
                    <label className="cursor-pointer bg-brand-secondary/5 border border-brand-secondary/10 px-4 py-2 hover:bg-brand-primary/10 transition-all flex items-center gap-2">
                      <Plus size={14} className="text-brand-primary" />
                      <span className="text-[8px] font-black uppercase tracking-widest">
                        {uploading ? t.common.loading : t.extraCharges.submit}
                      </span>
                      <input 
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        onChange={handleImageUpload}
                        disabled={uploading}
                      />
                    </label>
                  </div>
                  {formData.image_url && (
                    <div className="mt-2 aspect-video w-32 border border-brand-secondary/10 overflow-hidden bg-brand-secondary/5 relative group/preview">
                      <img src={formData.image_url} alt="Preview" className="w-full h-full object-cover" />
                      <button 
                        type="button"
                        onClick={() => setFormData({...formData, image_url: ''})}
                        className="absolute inset-0 bg-rose-500/80 text-white opacity-0 group-hover/preview:opacity-100 transition-opacity flex items-center justify-center"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  )}
                </div>
                
                <div className="space-y-2 group">
                  <label className="text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 group-focus-within:text-brand-primary">{t.finance.date}</label>
                  <input required type="datetime-local" value={formData.event_date} onChange={e => setFormData({...formData, event_date: e.target.value})} className="w-full bg-transparent border-b border-brand-secondary/10 py-3 outline-none focus:border-brand-primary text-xs uppercase" />
                </div>
                <div className="space-y-2 group">
                  <label className="text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 group-focus-within:text-brand-primary">{t.events.maxAttendees}</label>
                  <input type="number" placeholder="Sin límite" value={formData.max_attendees} onChange={e => setFormData({...formData, max_attendees: e.target.value})} className="w-full bg-transparent border-b border-brand-secondary/10 py-3 outline-none focus:border-brand-primary text-xs" />
                </div>
                <div className="space-y-2 group">
                  <label className="text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 group-focus-within:text-brand-primary">{t.events.start}</label>
                  <input required type="datetime-local" value={formData.registration_start} onChange={e => setFormData({...formData, registration_start: e.target.value})} className="w-full bg-transparent border-b border-brand-secondary/10 py-3 outline-none focus:border-brand-primary text-xs uppercase" />
                </div>
                <div className="space-y-2 group">
                  <label className="text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 group-focus-within:text-brand-primary">{t.events.end}</label>
                  <input required type="datetime-local" value={formData.registration_end} onChange={e => setFormData({...formData, registration_end: e.target.value})} className="w-full bg-transparent border-b border-brand-secondary/10 py-3 outline-none focus:border-brand-primary text-xs uppercase" />
                </div>

                <div className="md:col-span-2 pt-6">
                  <button type="submit" className="w-full bg-brand-secondary text-brand-bg py-4 font-black uppercase text-[10px] tracking-[0.3em] hover:bg-brand-primary transition-all shadow-xl">
                    {editingId ? t.events.editEvent : t.events.createEvent}
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        </div>
      )}

      <Modal
        isOpen={modalConfig.isOpen}
        onClose={() => setModalConfig(prev => ({ ...prev, isOpen: false }))}
        onConfirm={modalConfig.onConfirm}
        title={modalConfig.title}
        message={modalConfig.message}
        type={modalConfig.type}
        confirmText="D'acord"
        cancelText="Tornar"
      />
    </div>
  );
}
