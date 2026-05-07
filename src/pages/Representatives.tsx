import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { User as UserIcon, Award, Star, Plus, Trash2, Calendar, Search, X, AlertCircle } from 'lucide-react';
import { api } from '../api';
import { useLanguage } from '../contexts/LanguageContext';
import { Representative, User } from '../types';
import Modal from '../components/Modal';

interface RepresentativesProps {
  user: User | null;
}

export default function Representatives({ user }: RepresentativesProps) {
  const [representatives, setRepresentatives] = useState<Representative[]>([]);
  const [availableYears, setAvailableYears] = useState<number[]>([]);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [currentExerciseYear, setCurrentExerciseYear] = useState<number>(new Date().getFullYear());
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [newRep, setNewRep] = useState<Partial<Representative>>({
    title: '',
    exercise_year: new Date().getFullYear()
  });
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
  
  const { t } = useLanguage();
  const isAdmin = user?.role_name === 'Administrador';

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

  const sortReps = (reps: Representative[]) => {
    return [...reps].sort((a, b) => {
      const orderA = TITLE_ORDER[a.title.toLowerCase()] || 99;
      const orderB = TITLE_ORDER[b.title.toLowerCase()] || 99;
      return orderA - orderB;
    });
  };

  useEffect(() => {
    // Fetch falla info for current year and years history
    Promise.all([
      api.falla.get(),
      api.representatives.history()
    ]).then(([falla, history]) => {
      const year = falla ? new Date(falla.exercise_start_date).getFullYear() : new Date().getFullYear();
      setCurrentExerciseYear(year);
      setSelectedYear(year);
      
      const yearsSet = new Set<number>([year, ...history]);
      setAvailableYears(Array.from(yearsSet).sort((a, b) => b - a));
      
      return api.representatives.getByYear(year);
    }).then(reps => setRepresentatives(sortReps(reps)))
    .finally(() => setLoading(false));
  }, []);

  const handleYearChange = (year: number) => {
    setLoading(true);
    setSelectedYear(year);
    api.representatives.getByYear(year)
      .then(reps => setRepresentatives(sortReps(reps)))
      .finally(() => setLoading(false));
  };

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    if (query.length < 2) {
      setSearchResults([]);
      return;
    }
    
    // Search in users
    try {
      const users = await api.users.list();
      const filtered = users.flatMap((u: User) => {
        const matches = [];
        if (u.full_name?.toLowerCase().includes(query.toLowerCase())) {
          matches.push({ type: 'user', id: u.id, name: u.full_name, avatar: u.avatar });
        }
        u.family_members?.forEach(m => {
          if (m.name.toLowerCase().includes(query.toLowerCase())) {
            matches.push({ type: 'family', id: m.id, userId: u.id, name: m.name, avatar: m.avatar });
          }
        });
        return matches;
      });
      setSearchResults(filtered);
    } catch (err) {
      console.error('Error searching users:', err);
    }
  };

  const handleSelectPerson = (person: any) => {
    setNewRep({
      ...newRep,
      name: person.name,
      avatar: person.avatar || null,
      user_id: person.type === 'user' ? person.id : null,
      family_member_id: person.type === 'family' ? person.id : null,
      exercise_year: selectedYear
    });
    setSearchQuery('');
    setSearchResults([]);
  };

  const handleSaveRepresentative = async () => {
    if (!newRep.name || !newRep.title) return;
    
    try {
      await api.representatives.save(newRep);
      setShowAddModal(false);
      setNewRep({ title: '', exercise_year: selectedYear });
      handleYearChange(selectedYear); // Refresh
    } catch (err) {
      console.error('Error saving representative:', err);
    }
  };

  const handleDeleteRepresentative = (id: number | string) => {
    setModalConfig({
      isOpen: true,
      type: 'danger',
      title: t.common.confirmDelete || 'Confirmar eliminación',
      message: 'Estàs segur que vols eliminar aquest representant? Aquesta acció no es pot desfer.',
      onConfirm: async () => {
        try {
          await api.representatives.delete(id);
          handleYearChange(selectedYear); // Refresh
          setModalConfig(prev => ({ ...prev, isOpen: false }));
        } catch (err: any) {
          console.error('Error deleting representative:', err);
          setModalConfig({
            isOpen: true,
            type: 'danger',
            title: 'Error',
            message: err.message || 'Error en eliminar el representant',
            onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false }))
          });
        }
      }
    });
  };

  if (loading && !representatives.length) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-brand-secondary/40 font-serif italic animate-pulse">{t.common.loading}</div>
      </div>
    );
  }

  return (
    <>
      <div className="max-w-6xl mx-auto px-4 py-4 md:py-8">
        <header className="mb-8 md:mb-12 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <motion.h2 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-4xl md:text-5xl font-serif italic text-brand-secondary mb-2"
            >
              {t.representatives.title}
            </motion.h2>
            <motion.p 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="text-[10px] uppercase tracking-[0.4em] font-black text-brand-secondary/30"
            >
              {t.representatives.subtitle}
            </motion.p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="relative flex-1 md:flex-none">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-primary" size={16} />
              <select 
                value={selectedYear}
                onChange={(e) => handleYearChange(parseInt(e.target.value))}
                className="w-full md:w-auto pl-10 pr-8 py-2 bg-brand-surface border border-brand-secondary/10 text-[11px] font-black uppercase tracking-widest text-brand-secondary cursor-pointer hover:border-brand-primary/40 transition-colors appearance-none"
              >
                {availableYears.map(year => (
                  <option key={year} value={year}>
                    {t.representatives.exerciseYear} {year}/{year + 1} {year === currentExerciseYear ? `(${t.login.currentExercise || 'Actual'})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {isAdmin && (
              <button 
                onClick={() => {
                  setNewRep({ ...newRep, exercise_year: selectedYear });
                  setShowAddModal(true);
                }}
                className="p-2 bg-brand-primary text-white hover:bg-brand-secondary transition-all shadow-lg ml-auto"
              >
                <Plus size={20} />
              </button>
            )}
          </div>
        </header>

        <AnimatePresence mode="wait">
          {representatives.length === 0 ? (
            <motion.div 
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="bg-white/40 backdrop-blur-sm border border-brand-secondary/5 py-24 text-center shadow-inner"
            >
              <Award className="mx-auto mb-6 text-brand-secondary/10" size={64} strokeWidth={1} />
              <p className="font-serif italic text-xl text-brand-secondary/40 px-4">
                {t.representatives.noRepresentatives}
              </p>
            </motion.div>
          ) : (
            <motion.div 
              key={selectedYear}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-12"
            >
            {representatives.map((rep, index) => (
              <motion.div
                key={rep.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                className="group relative"
              >
                <div className="aspect-[3/4] overflow-hidden bg-brand-secondary/5 border border-brand-secondary/10 relative">
                  {rep.avatar ? (
                    <img 
                      src={rep.avatar} 
                      alt={rep.name} 
                      className="w-full h-full object-cover grayscale-0 xl:grayscale xl:group-hover:grayscale-0 transition-all duration-1000"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <UserIcon size={80} className="text-brand-secondary/5" />
                    </div>
                  )}
                  
                  {/* Decorative Frame Overlay */}
                  <div className="absolute inset-4 border border-white/20 group-hover:border-brand-primary/30 transition-colors duration-500 z-20 pointer-events-none" />
                  
                  {/* Info Overlay */}
                  <div className="absolute bottom-0 left-0 right-0 p-8 pt-12 bg-gradient-to-t from-brand-secondary via-brand-secondary/60 to-transparent text-white z-30 translate-y-2 group-hover:translate-y-0 transition-transform duration-500">
                    <div className="flex items-center gap-1 mb-3 text-brand-primary">
                      <Star size={10} fill="currentColor" />
                      <Star size={10} fill="currentColor" />
                      <Star size={10} fill="currentColor" />
                    </div>
                    
                    <h3 className="text-2xl font-serif italic mb-1">
                      {rep.name}
                    </h3>
                    <p className="text-[10px] uppercase tracking-[0.2em] font-black text-white/60">
                      {rep.title}
                    </p>
                  </div>

                  {isAdmin && (
                    <button 
                      onClick={() => rep.id && handleDeleteRepresentative(rep.id)}
                      className="absolute top-6 right-6 p-2 bg-rose-500 text-white opacity-0 group-hover:opacity-100 transition-all hover:scale-110 z-40"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Modal */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 bg-brand-secondary/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-brand-bg w-full max-w-lg shadow-2xl relative overflow-hidden max-h-[90vh] overflow-y-auto"
            >
              <div className="absolute top-0 left-0 w-1 h-full bg-brand-primary" />
              
              <div className="p-8">
                <div className="flex items-center justify-between mb-8">
                  <div>
                    <h3 className="text-2xl font-serif italic text-brand-secondary">{t.representatives.addRepresentative}</h3>
                    <p className="text-[10px] uppercase tracking-widest font-bold text-brand-secondary/40">{t.representatives.exerciseYear} {selectedYear}/{selectedYear + 1}</p>
                  </div>
                  <button onClick={() => setShowAddModal(false)} className="text-brand-secondary/40 hover:text-brand-primary transition-colors">
                    <X size={24} />
                  </button>
                </div>

                <div className="space-y-4">
                  {/* User Search */}
                  <div className="relative group">
                    <label className="text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors block mb-2">
                       {t.representatives.searchPlaceholder}
                    </label>
                    <div className="relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-secondary/20 group-focus-within:text-brand-primary transition-colors" size={16} />
                      <input 
                        type="text"
                        value={searchQuery}
                        onChange={(e) => handleSearch(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 bg-brand-secondary/5 border border-brand-secondary/10 group-focus-within:border-brand-primary/30 outline-none transition-all text-sm"
                      />
                    </div>

                    {/* Results dropdown */}
                    {searchResults.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-brand-secondary/10 shadow-2xl z-50 max-h-60 overflow-auto">
                        {searchResults.map((person, idx) => (
                          <button
                            key={idx}
                            onClick={() => handleSelectPerson(person)}
                            className="w-full p-4 flex items-center gap-4 hover:bg-brand-primary/5 transition-colors border-b border-brand-secondary/2 last:border-0"
                          >
                            <div className="w-10 h-10 bg-brand-secondary/5 rounded-full overflow-hidden shrink-0">
                              {person.avatar ? <img src={person.avatar} className="w-full h-full object-cover" /> : <UserIcon size={20} className="m-auto mt-2.5 text-brand-secondary/20" />}
                            </div>
                            <div className="text-left">
                              <p className="font-serif italic text-brand-secondary">{person.name}</p>
                              <p className="text-[9px] uppercase tracking-widest font-black text-brand-secondary/30">{person.type === 'user' ? t.representatives.fallero : t.representatives.relative}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="group">
                      <label className="text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors block mb-2">{t.representatives.name}</label>
                      <input 
                        type="text"
                        value={newRep.name || ''}
                        onChange={e => setNewRep({...newRep, name: e.target.value})}
                        className="w-full px-4 py-3 bg-brand-secondary/5 border border-brand-secondary/10 group-focus-within:border-brand-primary/30 outline-none transition-all text-sm"
                      />
                    </div>
                    <div className="group">
                      <label className="text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 group-focus-within:text-brand-primary transition-colors block mb-2">{t.representatives.titleLabel}</label>
                      <input 
                        type="text"
                        value={newRep.title || ''}
                        onChange={e => setNewRep({...newRep, title: e.target.value})}
                        className="w-full px-4 py-3 bg-brand-secondary/5 border border-brand-secondary/10 group-focus-within:border-brand-primary/30 outline-none transition-all text-sm"
                        placeholder={t.representatives.titlePlaceholder}
                      />
                    </div>
                  </div>

                  <div className="pt-4 flex gap-4">
                    <button 
                      onClick={() => setShowAddModal(false)}
                      className="flex-1 py-4 text-[10px] font-black uppercase tracking-widest text-brand-secondary/40 hover:text-brand-secondary transition-colors"
                    >
                      {t.common.cancel}
                    </button>
                    <button 
                      onClick={handleSaveRepresentative}
                      disabled={!newRep.name || !newRep.title}
                      className="flex-1 py-4 bg-brand-primary text-white text-[10px] font-black uppercase tracking-widest hover:bg-brand-secondary transition-colors shadow-lg disabled:opacity-50"
                    >
                      {t.common.save}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <Modal
        isOpen={modalConfig.isOpen}
        onClose={() => setModalConfig(prev => ({ ...prev, isOpen: false }))}
        onConfirm={modalConfig.onConfirm}
        title={modalConfig.title}
        message={modalConfig.message}
        type={modalConfig.type}
      />
      </div>
    </>
  );
}
