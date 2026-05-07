import { useTheme } from '../contexts/ThemeContext';
import { Sun, Moon } from 'lucide-react';
import { motion } from 'motion/react';

export default function ThemeSwitcher() {
  const { theme, toggleTheme } = useTheme();

  return (
    <motion.button
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
      onClick={toggleTheme}
      className="flex items-center justify-center w-10 h-10 bg-brand-surface border border-brand-secondary/10 hover:bg-brand-secondary hover:text-brand-bg transition-all shadow-sm group rounded-full"
      id="theme-switcher"
      title={theme === 'light' ? 'Activar Modo Oscuro' : 'Activar Modo Claro'}
    >
      {theme === 'light' ? (
        <Moon size={16} className="text-brand-secondary group-hover:text-brand-bg" />
      ) : (
        <Sun size={16} className="text-brand-primary group-hover:text-brand-secondary" />
      )}
    </motion.button>
  );
}
