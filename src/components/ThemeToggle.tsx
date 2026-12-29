import React from 'react';
import { Moon, Sparkles, Sun } from 'lucide-react';
import { ThemeMode, ThemeOrigin } from '../lib/theme';

interface ThemeToggleProps {
  theme: ThemeMode;
  onChange: (mode: ThemeMode, origin?: ThemeOrigin) => void;
  compact?: boolean;
}

export function ThemeToggle({ theme, onChange, compact = false }: ThemeToggleProps) {
  const isLight = theme === 'light';
  const isBlack = theme === 'black';
  const isNewYear = theme === 'newyear2027';

  const sizeClass = compact ? 'h-7 w-7 sm:h-9 sm:w-9' : 'h-9 w-9 sm:h-10 sm:w-10';
  const iconClass = compact ? 'w-3.5 h-3.5 sm:w-[18px] sm:h-[18px]' : 'w-4 h-4 sm:w-5 sm:h-5';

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
      aria-label="Alternar tema White, Black ou Ano Novo 2027"
      className={`inline-flex items-center ${
        compact ? 'gap-0.5 p-0.5 sm:gap-1 sm:p-1' : 'gap-1 p-1'
      } rounded-2xl bg-[#151B26] border border-[#F5B700]/40 shadow-[0_0_16px_rgba(245,183,0,0.12)] shrink-0`}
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
        aria-pressed={isBlack}
        aria-label="Ativar modo All Black"
        title="Modo All Black"
        className={`${sizeClass} rounded-xl inline-flex items-center justify-center transition-all duration-200 cursor-pointer ${
          isBlack
            ? 'bg-[#F5B700] text-[#0B0E14] shadow-[0_2px_10px_rgba(245,183,0,0.45)] scale-[1.03]'
            : 'text-[#94A3B8] hover:text-[#F5B700] hover:bg-[#F5B700]/10'
        }`}
      >
        <Moon
          className={`${iconClass} transition-transform duration-300 ${
            isBlack ? 'rotate-0 scale-110' : 'rotate-12'
          }`}
          strokeWidth={2.2}
        />
      </button>

      <button
        type="button"
        onClick={(e) => handleSelect('newyear2027', e)}
        aria-pressed={isNewYear}
        aria-label="Ativar modo Ano Novo 2027 com fogos suaves"
        title="Ano Novo 2027"
        className={`${sizeClass} rounded-xl inline-flex items-center justify-center transition-all duration-200 cursor-pointer ${
          isNewYear
            ? 'bg-gradient-to-br from-[#FDE68A] via-[#F5B700] to-[#D97706] text-[#0B0E14] shadow-[0_2px_12px_rgba(253,230,138,0.5)] scale-[1.03]'
            : 'text-[#FDE68A]/80 hover:text-[#FDE68A] hover:bg-[#F5B700]/15'
        }`}
      >
        <Sparkles
          className={`${iconClass} transition-transform duration-300 ${
            isNewYear ? 'rotate-0 scale-110' : '-rotate-12'
          }`}
          strokeWidth={2.2}
        />
      </button>
    </div>
  );
}
