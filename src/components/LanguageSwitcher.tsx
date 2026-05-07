import { useState, useRef, useEffect } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { Globe } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Language } from '../i18n';

export default function LanguageSwitcher() {
  const { language, setLanguage } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const languages: { code: Language; label: string }[] = [
    { code: 'va', label: 'Valencià' },
    { code: 'es', label: 'Español' },
    { code: 'en', label: 'English' },
  ];

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={dropdownRef}>
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-center bg-brand-surface border border-brand-secondary/10 w-10 h-10 hover:bg-brand-secondary hover:text-brand-bg transition-all shadow-sm group rounded-full"
        id="language-switcher-btn"
        title="Canviar idioma"
      >
        <Globe size={18} className="text-brand-primary group-hover:text-brand-bg transition-colors" />
      </motion.button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="absolute right-0 mt-2 w-40 bg-brand-surface border border-brand-secondary/10 shadow-xl z-[70] overflow-hidden"
          >
            <div className="py-1">
              {languages.map((lang) => (
                <button
                  key={lang.code}
                  onClick={() => {
                    setLanguage(lang.code);
                    setIsOpen(false);
                  }}
                  className={`w-full text-left px-4 py-3 text-[10px] uppercase font-bold tracking-[0.2em] transition-colors flex items-center justify-between ${
                    language === lang.code 
                      ? 'bg-brand-primary text-white' 
                      : 'text-brand-secondary hover:bg-brand-secondary/5'
                  }`}
                >
                  {lang.label}
                  {language === lang.code && (
                    <div className="w-1.5 h-1.5 bg-white rounded-full" />
                  )}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
