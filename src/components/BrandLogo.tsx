import { useState } from 'react';
import { Shield } from 'lucide-react';

export const BRAND_LOGO_URL =
  '/assets/aistudio/Gemini_Generated_Image_j8kx8nj8kx8nj8kx_fcca7612.jpeg';

interface BrandLogoProps {
  variant?: 'banner' | 'mark';
  className?: string;
  alt?: string;
}

export function BrandLogo({
  variant = 'banner',
  className = '',
  alt = 'Logo AURA FUT',
}: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  if (variant === 'mark') {
    return (
      <div
        className={`relative overflow-hidden rounded-xl bg-[#07090C] border border-[#F5B700]/40 shrink-0 flex items-center justify-center ${className}`}
      >
        {!failed ? (
          <img
            src={BRAND_LOGO_URL}
            alt={alt}
            onError={() => setFailed(true)}
            className="w-full h-full object-cover scale-[1.85] origin-[50%_28%] select-none pointer-events-none"
          />
        ) : (
          <Shield className="w-4 h-4 text-[#F5B700]" />
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-[#07090C] border border-[#232B3A] shadow-[0_8px_32px_rgba(0,0,0,0.55)] ${className}`}
    >
      {!failed ? (
        <img
          src={BRAND_LOGO_URL}
          alt={alt}
          onError={() => setFailed(true)}
          className="w-full h-full object-cover select-none pointer-events-none"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center py-6 px-4">
          <span className="font-display text-3xl font-extrabold tracking-wide">
            <span className="text-[#F8FAFC]">AURA</span>{' '}
            <span className="text-[#F5B700]">FUT</span>
          </span>
        </div>
      )}
    </div>
  );
}
