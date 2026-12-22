import React, { useId } from 'react';
import { buildSafeSocialHref } from '../lib/validation';

interface SocialLinksRowProps {
  instagram?: string;
  facebook?: string;
  twitter?: string;
  compact?: boolean;
  centered?: boolean;
}

export function SocialLinksRow({
  instagram,
  facebook,
  twitter,
  compact = false,
  centered = false,
}: SocialLinksRowProps) {
  const igGradId = useId();
  const igHref = buildSafeSocialHref('instagram', instagram);
  const fbHref = buildSafeSocialHref('facebook', facebook);
  const twHref = buildSafeSocialHref('twitter', twitter);

  if (!igHref && !fbHref && !twHref) return null;

  const btnSize = compact ? 'w-11 h-11 rounded-xl' : 'w-11 h-11 sm:w-10 sm:h-10 rounded-xl';
  const iconSize = compact ? 'w-5 h-5' : 'w-[22px] h-[22px]';

  return (
    <div
      className={`flex items-center gap-2.5 ${
        centered ? 'justify-center' : 'justify-start'
      }`}
    >
      {igHref && (
        <a
          href={igHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          title="Instagram"
          aria-label="Abrir Instagram do time"
          className={`${btnSize} inline-flex items-center justify-center bg-[#0B0E14] border border-[#232B3A] hover:border-[#E1306C]/70 hover:scale-105 active:scale-95 transition-all cursor-pointer`}
        >
          <svg
            viewBox="0 0 24 24"
            className={iconSize}
            aria-hidden="true"
            fill="none"
          >
            <defs>
              <linearGradient id={igGradId} x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#FEDA75" />
                <stop offset="25%" stopColor="#FA7E1E" />
                <stop offset="55%" stopColor="#D62976" />
                <stop offset="80%" stopColor="#962FBF" />
                <stop offset="100%" stopColor="#4F5BD5" />
              </linearGradient>
            </defs>
            <rect
              x="2.5"
              y="2.5"
              width="19"
              height="19"
              rx="5.5"
              stroke={`url(#${igGradId})`}
              strokeWidth="2.1"
            />
            <circle
              cx="12"
              cy="12"
              r="4.3"
              stroke={`url(#${igGradId})`}
              strokeWidth="2.1"
            />
            <circle cx="17.5" cy="6.6" r="1.3" fill={`url(#${igGradId})`} />
          </svg>
        </a>
      )}

      {fbHref && (
        <a
          href={fbHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          title="Facebook"
          aria-label="Abrir Facebook do time"
          className={`${btnSize} inline-flex items-center justify-center bg-[#0B0E14] border border-[#232B3A] hover:border-[#1877F2]/80 hover:scale-105 active:scale-95 transition-all cursor-pointer`}
        >
          <svg
            viewBox="0 0 24 24"
            className={iconSize}
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" fill="#1877F2" />
            <path
              d="M15.35 15.25l.44-2.88h-2.76v-1.87c0-.79.38-1.56 1.62-1.56H15.9V6.49s-1.13-.19-2.22-.19c-2.27 0-3.75 1.37-3.75 3.86v2.21H7.4v2.88h2.53v6.68a10.1 10.1 0 003.1 0v-6.68h2.32z"
              fill="#FFFFFF"
            />
          </svg>
        </a>
      )}

      {twHref && (
        <a
          href={twHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          title="X (Twitter)"
          aria-label="Abrir X (Twitter) do time"
          className={`${btnSize} inline-flex items-center justify-center bg-[#0B0E14] border border-[#232B3A] hover:border-[#F8FAFC]/70 hover:scale-105 active:scale-95 transition-all cursor-pointer`}
        >
          <svg
            viewBox="0 0 24 24"
            className={`${compact ? 'w-4 h-4' : 'w-[18px] h-[18px]'} text-[#F8FAFC]`}
            aria-hidden="true"
            fill="currentColor"
          >
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
        </a>
      )}
    </div>
  );
}
