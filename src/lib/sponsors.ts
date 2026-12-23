import sponsorFfcImg from '../assets/images/sponsor_ffc.jpg';
import sponsorLlLanchesImg from '../assets/images/sponsor_ll_lanches.webp';

export interface OfficialSponsor {
  id: string;
  alt: string;
  imageUrl: string;
  frameShape: 'circle' | 'rounded';
  imgClass: string;
  imgFit: 'cover' | 'contain';
  scaleClass: string;
}

// ES-imported so Vite always bundles them cleanly across AI Studio, Vercel, Android, iOS & PWA.
export const OFFICIAL_SPONSORS: OfficialSponsor[] = [
  {
    id: 'ffc',
    alt: 'FFC',
    imageUrl: sponsorFfcImg,
    frameShape: 'circle',
    imgClass: 'aura-sponsor-img-ffc',
    imgFit: 'cover',
    scaleClass: 'scale-[1.03]',
  },
  {
    id: 'll-lanches',
    alt: 'L&L Lanches',
    imageUrl: sponsorLlLanchesImg,
    frameShape: 'rounded',
    imgClass: 'aura-sponsor-img-ll',
    imgFit: 'contain',
    scaleClass: 'scale-[1.02]',
  },
];
