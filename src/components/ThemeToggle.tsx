import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { ThemeMode, ThemeOrigin } from '../lib/theme';

interface ThemeToggleProps {
  theme: ThemeMode;
  onChange: (mode: ThemeMode, origin?: ThemeOrigin) => void;
  compact?: boolean;
}

export function ThemeToggle({ theme, onChange, compact = false }: ThemeToggleProps) {
  const isLight = theme === 'light';
  const sizeClass = compact ? 'h-8 w-8 sm:h-9 sm:w-9' : 'h-10 w-10';
  const iconClass = compact ? 'w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]' : 'w-5 h-5';

  function handleSelect(mode: ThemeMode, e: React.MouseEvent<HTMLButtonElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    onChange(mode, {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
  }

  return (
    <div
      role="group"
      aria-label="Alternar tema claro e escuro"
      className="inline-flex items-center gap-1 p-1 rounded-2xl bg-[#151B26] border border-[#F5B700]/40 shadow-[0_0_16px_rgba(245,183,0,0.12)] shrink-0"
    >
      <button
        type="button"
        onClick={(e) => handleSelect('light', e)}
        aria-pressed={isLight}
        aria-label="Ativar modo White"
        title="Modo White"
        className={`${sizeClass} rounded-xl inline-flex items-center justify-center transition-all duration-200 cursor-pointer ${
          isLight
            ? 'bg-[#F5B700] text-[#0B0E14] shadow-[0_2px_10px_rgba(245,183,0,0.45)] scale-[1.03]'
            : 'text-[#94A3B8] hover:text-[#F5B700] hover:bg-[#F5B700]/10'
        }`}
      >
        <Sun
          className={`${iconClass} transition-transform duration-300 ${
            isLight ? 'rotate-0 scale-110' : '-rotate-45'
          }`}
          strokeWidth={2.2}
        />
      </button>

      <button
        type="button"
        onClick={(e) => handleSelect('black', e)}
        aria-pressed={!isLight}
        aria-label="Ativar modo All Black"
        title="Modo All Black"
        className={`${sizeClass} rounded-xl inline-flex items-center justify-center transition-all duration-200 cursor-pointer ${
          !isLight
            ? 'bg-[#F5B700] text-[#0B0E14] shadow-[0_2px_10px_rgba(245,183,0,0.45)] scale-[1.03]'
            : 'text-[#94A3B8] hover:text-[#F5B700] hover:bg-[#F5B700]/10'
        }`}
      >
        <Moon
          className={`${iconClass} transition-transform duration-300 ${
            !isLight ? 'rotate-0 scale-110' : 'rotate-12'
          }`}
          strokeWidth={2.2}
        />
      </button>
    </div>
  );
}
