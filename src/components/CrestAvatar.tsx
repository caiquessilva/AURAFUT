import { useId, useState } from 'react';
import { CrestBuilderConfig, DEFAULT_CREST_BUILDER } from '../types';

interface CrestAvatarProps {
  crestType: 'upload' | 'builder';
  crestImageUrl?: string;
  crestBuilder?: CrestBuilderConfig;
  teamName: string;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  fit?: 'cover' | 'contain';
  frameless?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-9 h-9',
  md: 'w-12 h-12',
  lg: 'w-16 h-16',
  xl: 'w-24 h-24',
  '2xl': 'w-28 h-28 sm:w-32 sm:h-32',
};

function renderIconPath(icon: CrestBuilderConfig['icon'], color: string) {
  switch (icon) {
    case 'star':
      return (
        <polygon
          points="50,24 56,38 71,39 59,49 63,64 50,55 37,64 41,49 29,39 44,38"
          fill={color}
        />
      );
    case 'crown':
      return (
        <path
          d="M28 58 L32 34 L43 45 L50 28 L57 45 L68 34 L72 58 Z"
          fill={color}
        />
      );
    case 'bolt':
      return (
        <path
          d="M54 22 L34 51 L48 51 L44 72 L66 42 L51 42 Z"
          fill={color}
        />
      );
    case 'flame':
      return (
        <path
          d="M52 22 C58 34 67 39 67 52 C67 63 59 71 50 71 C40 71 33 63 33 52 C33 43 40 37 42 32 C45 36 47 39 47 39 C47 39 48 29 52 22 Z"
          fill={color}
        />
      );
    case 'shield':
      return (
        <path
          d="M50 25 L68 32 V49 C68 60 59 68 50 72 C41 68 32 60 32 49 V32 Z"
          fill="none"
          stroke={color}
          strokeWidth="4.5"
        />
      );
    case 'ball':
    default:
      return (
        <g>
          <circle cx="50" cy="45" r="15" fill="none" stroke={color} strokeWidth="3.2" />
          <polygon
            points="50,36 57,41 54,49 46,49 43,41"
            fill={color}
          />
          <line x1="50" y1="30" x2="50" y2="36" stroke={color} strokeWidth="2.4" />
          <line x1="63" y1="40" x2="57" y2="41" stroke={color} strokeWidth="2.4" />
          <line x1="59" y1="56" x2="54" y2="49" stroke={color} strokeWidth="2.4" />
          <line x1="41" y1="56" x2="46" y2="49" stroke={color} strokeWidth="2.4" />
          <line x1="37" y1="40" x2="43" y2="41" stroke={color} strokeWidth="2.4" />
        </g>
      );
  }
}

export function CrestAvatar({
  crestType,
  crestImageUrl,
  crestBuilder,
  teamName,
  size = 'md',
  fit = 'contain',
  frameless = false,
  className = '',
}: CrestAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const reactId = useId();
  const clipId = `crest-clip-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const cfg = crestBuilder || DEFAULT_CREST_BUILDER;
  const sizeCls = SIZE_MAP[size];

  if (crestType === 'upload' && crestImageUrl && !imgFailed) {
    return (
      <div
        className={`${sizeCls} shrink-0 flex items-center justify-center overflow-hidden ${
          frameless
            ? ''
            : 'rounded-xl bg-[#151B26] border border-[#232B3A]'
        } ${className}`}
      >
        <img
          src={crestImageUrl}
          alt={`Brasão do ${teamName}`}
          referrerPolicy="no-referrer"
          decoding="async"
          onError={() => setImgFailed(true)}
          className={`w-full h-full ${
            fit === 'cover' ? 'object-cover' : 'object-contain'
          }`}
        />
      </div>
    );
  }

  const shapePath = (() => {
    switch (cfg.shape) {
      case 'crest':
        return 'M14 14 H86 V48 C86 70 67 84 50 92 C33 84 14 70 14 48 Z';
      case 'hexagon':
        return 'M50 8 L86 28 V72 L50 92 L14 72 V28 Z';
      case 'circle':
        return 'M50 10 A40 40 0 1 1 49.9 10 Z';
      case 'shield':
      default:
        return 'M50 8 L84 20 V48 C84 69 68 83 50 92 C32 83 16 69 16 48 V20 Z';
    }
  })();

  return (
    <div
      className={`${sizeCls} shrink-0 flex items-center justify-center select-none ${className}`}
      aria-label={`Brasão do ${teamName}`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-md">
        <defs>
          <clipPath id={clipId}>
            <path d={shapePath} />
          </clipPath>
        </defs>
        <path
          d={shapePath}
          fill={cfg.primaryColor}
          stroke={cfg.accentColor}
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <g clipPath={`url(#${clipId})`}>
          <rect x="50" y="0" width="50" height="100" fill={cfg.secondaryColor} opacity="0.55" />
          <path d="M0 70 H100 V100 H0 Z" fill={cfg.secondaryColor} opacity="0.82" />
        </g>
        <path
          d={shapePath}
          fill="none"
          stroke={cfg.accentColor}
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        {renderIconPath(cfg.icon, cfg.accentColor)}
        <text
          x="50"
          y="81"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="13"
          fontWeight="700"
          fontFamily="Barlow Condensed, sans-serif"
          letterSpacing="1"
        >
          {cfg.initials}
        </text>
      </svg>
    </div>
  );
}
