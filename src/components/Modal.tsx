import { motion, AnimatePresence } from 'motion/react';
import { X, AlertCircle, HelpCircle } from 'lucide-react';
import { useState, useEffect, ReactNode } from 'react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (value?: string) => void;
  title: string;
  message: ReactNode;
  confirmText?: string;
  cancelText?: string;
  type?: 'danger' | 'info' | 'prompt';
  placeholder?: string;
  defaultValue?: string;
}

export default function Modal({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Confirmar',
  cancelText = 'Cancel·lar',
  type = 'info',
  placeholder = '',
  defaultValue = ''
}: ModalProps) {
  const [value, setValue] = useState(defaultValue);

  useEffect(() => {
    if (isOpen) setValue(defaultValue);
  }, [isOpen, defaultValue]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-brand-bg/80 backdrop-blur-sm"
        />
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="relative w-full max-w-md bg-brand-bg border border-brand-secondary/10 shadow-2xl p-8 overflow-hidden"
        >
          {/* Background Decorative Element */}
          <div className="absolute -top-24 -right-24 w-48 h-48 bg-brand-primary/5 rounded-full blur-3xl pointer-events-none" />
          
          <div className="relative z-10">
            <div className="flex items-center gap-4 mb-6">
              <div className={`w-12 h-12 flex items-center justify-center ${type === 'danger' ? 'bg-rose-500/10 text-rose-500' : 'bg-brand-primary/10 text-brand-primary'}`}>
                {type === 'danger' ? <AlertCircle size={24} /> : <HelpCircle size={24} />}
              </div>
              <div>
                <h3 className="text-2xl font-serif italic leading-none">{title}</h3>
                <p className="text-[10px] uppercase tracking-[0.2em] font-bold text-brand-secondary/40 mt-2">{type === 'prompt' ? 'Acció requerida' : 'Confirmació'}</p>
              </div>
            </div>

            <div className="text-brand-secondary/60 text-sm mb-8 leading-relaxed">
              {message}
            </div>

            {type === 'prompt' && (
              <div className="mb-8">
                <input
                  autoFocus
                  type="text"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder={placeholder}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onConfirm?.(value);
                    if (e.key === 'Escape') onClose();
                  }}
                  className="w-full px-0 py-4 bg-transparent border-b border-brand-secondary/20 outline-none focus:border-brand-primary transition-all font-serif italic text-xl"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-4 pt-4">
              <button
                onClick={onClose}
                className="px-6 py-3 text-[10px] uppercase tracking-widest font-black text-brand-secondary/40 hover:text-brand-secondary transition-colors"
              >
                {cancelText}
              </button>
              <button
                onClick={() => onConfirm?.(type === 'prompt' ? value : undefined)}
                className={`px-8 py-3 text-[10px] uppercase tracking-widest font-black transition-all ${
                  type === 'danger' 
                    ? 'bg-rose-500 text-white hover:bg-rose-600' 
                    : 'bg-brand-secondary text-brand-bg hover:bg-brand-primary'
                }`}
              >
                {confirmText}
              </button>
            </div>
          </div>

          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 text-brand-secondary/20 hover:text-brand-secondary transition-colors"
          >
            <X size={16} />
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
