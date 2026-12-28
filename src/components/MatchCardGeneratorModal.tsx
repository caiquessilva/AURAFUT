import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Share2, Sparkles, X, Loader2 } from 'lucide-react';
import { CrestBuilderConfig, DEFAULT_CREST_BUILDER, MatchItem, Team } from '../types';

type CardFormat = 'square' | 'story';

interface MatchCardGeneratorModalProps {
  match: MatchItem;
  championshipName: string;
  modalityLabel?: string;
  roundLabel: string;
  homeTeam?: Team;
  awayTeam?: Team;
  onClose: () => void;
  onToast: (msg: string) => void;
}

const FORMAT_DIMENSIONS: Record<CardFormat, { w: number; h: number; label: string; sub: string }> = {
  square: { w: 1080, h: 1080, label: 'Feed / WhatsApp', sub: '1080 × 1080' },
  story: { w: 1080, h: 1920, label: 'Story', sub: '1080 × 1920' },
};

function loadSafeImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!url || (!url.startsWith('data:image/') && !/^https?:\/\//i.test(url))) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!url.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.referrerPolicy = 'no-referrer';
    const timeout = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timeout);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };
    img.src = url;
  });
}

function traceCrestShape(
  ctx: CanvasRenderingContext2D,
  shape: CrestBuilderConfig['shape'],
  cx: number,
  cy: number,
  size: number
) {
  const s = size / 100;
  const x = cx - size / 2;
  const y = cy - size / 2;

  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(cx, cy, size * 0.4, 0, Math.PI * 2);
  } else if (shape === 'hexagon') {
    ctx.moveTo(x + 50 * s, y + 8 * s);
    ctx.lineTo(x + 86 * s, y + 28 * s);
    ctx.lineTo(x + 86 * s, y + 72 * s);
    ctx.lineTo(x + 50 * s, y + 92 * s);
    ctx.lineTo(x + 14 * s, y + 72 * s);
    ctx.lineTo(x + 14 * s, y + 28 * s);
    ctx.closePath();
  } else if (shape === 'crest') {
    ctx.moveTo(x + 14 * s, y + 14 * s);
    ctx.lineTo(x + 86 * s, y + 14 * s);
    ctx.lineTo(x + 86 * s, y + 48 * s);
    ctx.bezierCurveTo(x + 86 * s, y + 70 * s, x + 67 * s, y + 84 * s, x + 50 * s, y + 92 * s);
    ctx.bezierCurveTo(x + 33 * s, y + 84 * s, x + 14 * s, y + 70 * s, x + 14 * s, y + 48 * s);
    ctx.closePath();
  } else {
    ctx.moveTo(x + 50 * s, y + 8 * s);
    ctx.lineTo(x + 84 * s, y + 20 * s);
    ctx.lineTo(x + 84 * s, y + 48 * s);
    ctx.bezierCurveTo(x + 84 * s, y + 69 * s, x + 68 * s, y + 83 * s, x + 50 * s, y + 92 * s);
    ctx.bezierCurveTo(x + 32 * s, y + 83 * s, x + 16 * s, y + 69 * s, x + 16 * s, y + 48 * s);
    ctx.lineTo(x + 16 * s, y + 20 * s);
    ctx.closePath();
  }
}

function drawCrestFallback(
  ctx: CanvasRenderingContext2D,
  teamName: string,
  builder: CrestBuilderConfig | undefined,
  cx: number,
  cy: number,
  size: number
) {
  const cfg = builder || DEFAULT_CREST_BUILDER;
  const initials = (
    cfg.initials?.trim() ||
    teamName
      .trim()
      .split(/\s+/)
      .slice(0, 3)
      .map((w) => w[0] || '')
      .join('') ||
    'FC'
  )
    .toUpperCase()
    .slice(0, 3);

  ctx.save();
  // Soft shadow behind shield
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;

  traceCrestShape(ctx, cfg.shape, cx, cy, size);
  ctx.fillStyle = cfg.primaryColor || '#10B981';
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // Split panels clipped to crest shape
  ctx.save();
  traceCrestShape(ctx, cfg.shape, cx, cy, size);
  ctx.clip();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = cfg.secondaryColor || '#0B0E14';
  ctx.fillRect(cx, cy - size / 2, size / 2, size);
  ctx.globalAlpha = 0.82;
  ctx.fillRect(cx - size / 2, cy + size * 0.16, size, size * 0.36);
  ctx.restore();

  // Outer accent rim
  traceCrestShape(ctx, cfg.shape, cx, cy, size);
  ctx.lineWidth = Math.max(4, size * 0.04);
  ctx.strokeStyle = cfg.accentColor || '#F5B700';
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Subtle decorative crest emblem in upper area
  ctx.fillStyle = cfg.accentColor || '#F5B700';
  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.1, size * 0.085, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(11,14,20,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Initials
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.round(size * 0.22)}px "Barlow Condensed", system-ui, sans-serif`;
  ctx.fillText(initials, cx, cy + size * 0.21);
  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        break;
      }
    }
  }
  const consumed = lines.join(' ').split(/\s+/).filter(Boolean).length;
  const remaining = words.slice(consumed).join(' ');
  let last = remaining || current;
  while (last.length > 3 && ctx.measureText(last).width > maxWidth) {
    last = `${last.slice(0, -2).trim()}…`;
  }
  lines.push(last);
  return lines.slice(0, maxLines);
}

function drawMatchCardCanvas(
  canvas: HTMLCanvasElement,
  params: {
    format: CardFormat;
    match: MatchItem;
    championshipName: string;
    modalityLabel?: string;
    roundLabel: string;
    homeTeam?: Team;
    awayTeam?: Team;
    homeImg: HTMLImageElement | null;
    awayImg: HTMLImageElement | null;
  }
) {
  const {
    format,
    match,
    championshipName,
    modalityLabel,
    roundLabel,
    homeTeam,
    awayTeam,
    homeImg,
    awayImg,
  } = params;
  const { w, h } = FORMAT_DIMENSIONS[format];
  const isStory = format === 'story';

  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. Background stadium obsidian gradient
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, '#090C12');
  bgGrad.addColorStop(0.5, '#0F1622');
  bgGrad.addColorStop(1, '#07090D');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // 2. Ambient gold & emerald floodlights
  const topGlow = ctx.createRadialGradient(w * 0.5, h * (isStory ? 0.24 : 0.16), 20, w * 0.5, h * (isStory ? 0.24 : 0.16), w * 0.72);
  topGlow.addColorStop(0, 'rgba(245, 183, 0, 0.26)');
  topGlow.addColorStop(0.45, 'rgba(245, 183, 0, 0.06)');
  topGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, w, h);

  const sideLeftGlow = ctx.createRadialGradient(w * 0.12, h * 0.55, 10, w * 0.12, h * 0.55, w * 0.55);
  sideLeftGlow.addColorStop(0, 'rgba(16, 185, 129, 0.16)');
  sideLeftGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = sideLeftGlow;
  ctx.fillRect(0, 0, w, h);

  const bottomGlow = ctx.createRadialGradient(w * 0.85, h * 0.85, 20, w * 0.85, h * 0.85, w * 0.6);
  bottomGlow.addColorStop(0, 'rgba(245, 183, 0, 0.12)');
  bottomGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, w, h);

  // 3. Subtle pitch geometry lines
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w / 2, h * (isStory ? 0.49 : 0.52), isStory ? 260 : 210, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2, 72);
  ctx.lineTo(w / 2, h - 72);
  ctx.stroke();
  ctx.restore();

  // Outer sleek frame
  ctx.save();
  drawRoundedRect(ctx, 44, 44, w - 88, h - 88, 36);
  ctx.strokeStyle = 'rgba(245, 183, 0, 0.28)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  // Diagonal light beams top corners
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 183, 0, 0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(92, 44);
  ctx.lineTo(220, 44);
  ctx.moveTo(w - 220, h - 44);
  ctx.lineTo(w - 92, h - 44);
  ctx.stroke();
  ctx.restore();

  // 4. Header: Championship name & round badge
  const topY = isStory ? 200 : 122;
  ctx.save();
  const statusBadgeText =
    match.status === 'finished' ? 'PLACAR FINAL' : 'DIA DE JOGO';
  ctx.font = '800 22px "Barlow Condensed", system-ui, sans-serif';
  const badgeW = ctx.measureText(statusBadgeText).width + 60;
  drawRoundedRect(ctx, (w - badgeW) / 2, topY - 40, badgeW, 50, 25);
  ctx.fillStyle = match.status === 'finished' ? 'rgba(16, 185, 129, 0.18)' : 'rgba(245, 183, 0, 0.18)';
  ctx.fill();
  ctx.strokeStyle = match.status === 'finished' ? 'rgba(16, 185, 129, 0.65)' : 'rgba(245, 183, 0, 0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = match.status === 'finished' ? '#34D399' : '#F5B700';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(statusBadgeText, w / 2, topY - 14);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `800 ${isStory ? 64 : 52}px "Barlow Condensed", system-ui, sans-serif`;
  const champLines = wrapTextLines(ctx, championshipName.toUpperCase(), w - 160, 2);
  let cursorY = topY + (isStory ? 44 : 30);
  for (const line of champLines) {
    ctx.fillText(line, w / 2, cursorY);
    cursorY += isStory ? 68 : 56;
  }

  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 ${isStory ? 30 : 25}px Inter, system-ui, sans-serif`;
  const subParts = [roundLabel, modalityLabel].filter(Boolean).join(' · ');
  ctx.fillText(subParts, w / 2, cursorY + 8);
  ctx.restore();

  // 5. Center matchup card
  const arenaY = isStory ? 610 : 340;
  const arenaH = isStory ? 680 : 450;
  ctx.save();
  drawRoundedRect(ctx, 74, arenaY, w - 148, arenaH, 34);
  const cardBg = ctx.createLinearGradient(0, arenaY, 0, arenaY + arenaH);
  cardBg.addColorStop(0, 'rgba(21, 27, 38, 0.9)');
  cardBg.addColorStop(1, 'rgba(11, 14, 20, 0.92)');
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  const crestSize = isStory ? 210 : 178;
  const leftCx = w * 0.27;
  const rightCx = w * 0.73;
  const crestCy = arenaY + (isStory ? 245 : 175);

  const drawClubCrest = (
    cx: number,
    img: HTMLImageElement | null,
    teamName: string,
    team?: Team
  ) => {
    if (img) {
      ctx.save();
      drawRoundedRect(ctx, cx - crestSize / 2, crestCy - crestSize / 2, crestSize, crestSize, 28);
      ctx.fillStyle = 'rgba(11, 14, 20, 0.85)';
      ctx.fill();
      ctx.clip();
      const ratio = Math.min(crestSize / img.width, crestSize / img.height);
      const dw = img.width * ratio;
      const dh = img.height * ratio;
      ctx.drawImage(img, cx - dw / 2, crestCy - dh / 2, dw, dh);
      ctx.restore();
      ctx.save();
      drawRoundedRect(ctx, cx - crestSize / 2, crestCy - crestSize / 2, crestSize, crestSize, 28);
      ctx.strokeStyle = 'rgba(245, 183, 0, 0.35)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    } else {
      drawCrestFallback(ctx, teamName, team?.crestBuilder, cx, crestCy, crestSize);
    }
  };

  drawClubCrest(leftCx, homeImg, match.homeTeamName, homeTeam);
  drawClubCrest(rightCx, awayImg, match.awayTeamName, awayTeam);

  // Center Score or VS
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (match.status === 'finished') {
    const scoreText = `${match.homeScore}  ×  ${match.awayScore}`;
    ctx.fillStyle = '#F5B700';
    ctx.font = `900 ${isStory ? 96 : 80}px "Barlow Condensed", system-ui, sans-serif`;
    ctx.shadowColor = 'rgba(245, 183, 0, 0.35)';
    ctx.shadowBlur = 24;
    ctx.fillText(scoreText, w / 2, crestCy);
    ctx.shadowColor = 'transparent';

    if (match.decidedByPenalties) {
      ctx.fillStyle = '#FDE68A';
      ctx.font = `700 ${isStory ? 28 : 23}px Inter, system-ui, sans-serif`;
      ctx.fillText(
        `Pênaltis: ${match.homePenalties ?? 0} × ${match.awayPenalties ?? 0}`,
        w / 2,
        crestCy + (isStory ? 74 : 62)
      );
    } else if (match.woAbsentTeamId) {
      ctx.fillStyle = '#F5B700';
      ctx.font = `800 ${isStory ? 28 : 22}px "Barlow Condensed", system-ui, sans-serif`;
      ctx.fillText('VITÓRIA POR W.O.', w / 2, crestCy + (isStory ? 72 : 60));
    }
  } else {
    ctx.fillStyle = '#F5B700';
    ctx.font = `900 ${isStory ? 92 : 76}px "Barlow Condensed", system-ui, sans-serif`;
    ctx.fillText('VS', w / 2, crestCy - 12);
    ctx.fillStyle = '#10B981';
    ctx.font = `800 ${isStory ? 34 : 28}px "JetBrains Mono", monospace`;
    ctx.fillText(match.scheduledTime || '--:--', w / 2, crestCy + (isStory ? 46 : 38));
  }
  ctx.restore();

  // Team names below crests
  const namesY = crestCy + crestSize / 2 + (isStory ? 44 : 30);
  const drawTeamNameBlock = (cx: number, name: string, roleLabel: string) => {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = `800 ${isStory ? 40 : 33}px "Barlow Condensed", system-ui, sans-serif`;
    const lines = wrapTextLines(ctx, name.toUpperCase(), w * 0.36, 2);
    let y = namesY;
    for (const line of lines) {
      ctx.fillText(line, cx, y);
      y += isStory ? 44 : 38;
    }
    ctx.fillStyle = roleLabel.startsWith('MANDANTE') ? '#F5B700' : '#94A3B8';
    ctx.font = `700 ${isStory ? 20 : 18}px Inter, system-ui, sans-serif`;
    ctx.fillText(roleLabel, cx, y + 8);
    ctx.restore();
  };

  drawTeamNameBlock(leftCx, match.homeTeamName, 'MANDANTE');
  drawTeamNameBlock(rightCx, match.awayTeamName, 'VISITANTE');

  // 6. Info footer strip (date, time, venue)
  const infoY = isStory ? 1390 : 842;
  ctx.save();
  drawRoundedRect(ctx, 74, infoY, w - 148, isStory ? 210 : 120, 24);
  ctx.fillStyle = 'rgba(11, 14, 20, 0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(35, 43, 58, 0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `700 ${isStory ? 38 : 30}px "Barlow Condensed", system-ui, sans-serif`;
  const scheduleLine = `${match.scheduledDay || 'Data a definir'}  ·  ${match.scheduledTime || '--:--'}`;
  ctx.fillText(scheduleLine, w / 2, infoY + (isStory ? 74 : 42));

  ctx.fillStyle = '#10B981';
  ctx.font = `600 ${isStory ? 28 : 22}px Inter, system-ui, sans-serif`;
  const venueLines = wrapTextLines(
    ctx,
    match.location || 'Local a confirmar',
    w - 220,
    isStory ? 2 : 1
  );
  if (isStory && venueLines.length === 2) {
    ctx.fillText(venueLines[0], w / 2, infoY + 130);
    ctx.fillText(venueLines[1], w / 2, infoY + 166);
  } else {
    ctx.fillText(venueLines[0] || '', w / 2, infoY + (isStory ? 144 : 84));
  }
  ctx.restore();

  // 7. Subtle signature watermark
  const footerY = h - (isStory ? 145 : 78);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(245, 183, 0, 0.9)';
  ctx.font = `900 ${isStory ? 32 : 24}px "Barlow Condensed", system-ui, sans-serif`;
  ctx.fillText('AURA FUT', w / 2, footerY);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
  ctx.font = `500 ${isStory ? 20 : 15}px Inter, system-ui, sans-serif`;
  ctx.fillText('Futebol de raiz · Gestão organizada', w / 2, footerY + (isStory ? 30 : 22));
  ctx.restore();
}

export function MatchCardGeneratorModal({
  match,
  championshipName,
  modalityLabel,
  roundLabel,
  homeTeam,
  awayTeam,
  onClose,
  onToast,
}: MatchCardGeneratorModalProps) {
  const [format, setFormat] = useState<CardFormat>('square');
  const [rendering, setRendering] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [sharing, setSharing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imagesRef = useRef<{ home: HTMLImageElement | null; away: HTMLImageElement | null; ready: boolean }>({
    home: null,
    away: null,
    ready: false,
  });

  const renderToDataUrl = useCallback(
    (nextFormat: CardFormat, useImages: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) return '';
      drawMatchCardCanvas(canvas, {
        format: nextFormat,
        match,
        championshipName,
        modalityLabel,
        roundLabel,
        homeTeam,
        awayTeam,
        homeImg: useImages ? imagesRef.current.home : null,
        awayImg: useImages ? imagesRef.current.away : null,
      });
      try {
        return canvas.toDataURL('image/png');
      } catch {
        // External image tainted the canvas; redraw safely with vector crests
        drawMatchCardCanvas(canvas, {
          format: nextFormat,
          match,
          championshipName,
          modalityLabel,
          roundLabel,
          homeTeam,
          awayTeam,
          homeImg: null,
          awayImg: null,
        });
        return canvas.toDataURL('image/png');
      }
    },
    [match, championshipName, modalityLabel, roundLabel, homeTeam, awayTeam]
  );

  useEffect(() => {
    let cancelled = false;
    setRendering(true);

    const loadAll = async () => {
      const [hImg, aImg] = await Promise.all([
        homeTeam?.crestType === 'upload' && homeTeam.crestImageUrl
          ? loadSafeImage(homeTeam.crestImageUrl)
          : Promise.resolve(null),
        awayTeam?.crestType === 'upload' && awayTeam.crestImageUrl
          ? loadSafeImage(awayTeam.crestImageUrl)
          : Promise.resolve(null),
      ]);
      if (cancelled) return;
      imagesRef.current = { home: hImg, away: aImg, ready: true };
      const url = renderToDataUrl(format, true);
      setPreviewUrl(url);
      setRendering(false);
    };

    loadAll();
    return () => {
      cancelled = true;
    };
  }, [homeTeam, awayTeam, format, renderToDataUrl]);

  const safeFilename = () => {
    const slug = `${match.homeTeamName}-x-${match.awayTeamName}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    return `aura-fut-${slug || 'jogo'}-${format === 'story' ? 'story' : 'feed'}.png`;
  };

  const getSafeBlob = (): Promise<Blob | null> => {
    const canvas = canvasRef.current;
    if (!canvas) return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        canvas.toBlob((blob) => resolve(blob), 'image/png');
      } catch {
        // Redraw without cross-origin images and retry once
        renderToDataUrl(format, false);
        try {
          canvas.toBlob((blob) => resolve(blob), 'image/png');
        } catch {
          resolve(null);
        }
      }
    });
  };

  const handleDownload = async () => {
    const blob = await getSafeBlob();
    if (!blob) {
      onToast('Não foi possível gerar a imagem agora. Tente novamente.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeFilename();
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast('Arte PNG baixada com sucesso!');
  };

  const handleShare = async () => {
    setSharing(true);
    try {
      const blob = await getSafeBlob();
      if (!blob) {
        onToast('Não foi possível preparar a arte para compartilhamento.');
        return;
      }
      const file = new File([blob], safeFilename(), { type: 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (nav.canShare && nav.canShare({ files: [file] }) && navigator.share) {
        await navigator.share({
          title: `${match.homeTeamName} x ${match.awayTeamName}`,
          text: `${championshipName} · ${roundLabel} — ${match.scheduledDay} às ${match.scheduledTime}`,
          files: [file],
        });
        onToast('Arte compartilhada!');
        return;
      }
      // Fallback: download PNG directly
      await handleDownload();
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name !== 'AbortError') {
        await handleDownload();
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Gerar arte do jogo"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl bg-[#151B26] border border-[#232B3A] shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#232B3A]">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[#F5B700] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#F8FAFC] truncate">
                Arte do Jogo
              </h2>
              <p className="text-[11px] text-[#94A3B8] truncate">
                Gere grátis em PNG para WhatsApp, feed ou Story
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar gerador de arte"
            className="min-h-[38px] min-w-[38px] rounded-lg bg-[#0B0E14] border border-[#232B3A] text-[#94A3B8] hover:text-[#F8FAFC] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Format Toggle */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#0B0E14] border border-[#232B3A]">
            {(['square', 'story'] as CardFormat[]).map((key) => {
              const info = FORMAT_DIMENSIONS[key];
              const active = format === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFormat(key)}
                  className={`min-h-[42px] rounded-lg px-3 py-1.5 text-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F5B700] text-[#0B0E14] font-bold'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  <span className="block text-xs font-bold leading-tight">{info.label}</span>
                  <span
                    className={`block text-[10px] font-mono leading-tight ${
                      active ? 'text-[#0B0E14]/75' : 'text-[#94A3B8]/80'
                    }`}
                  >
                    {info.sub}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Preview Area */}
          <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3 flex items-center justify-center min-h-[260px] max-h-[56dvh] overflow-hidden">
            {rendering ? (
              <div className="flex flex-col items-center gap-2 text-xs text-[#94A3B8] py-10">
                <Loader2 className="w-6 h-6 text-[#F5B700] animate-spin" />
                <span>Montando arte em alta resolução...</span>
              </div>
            ) : (
              <img
                src={previewUrl}
                alt={`Prévia da arte ${match.homeTeamName} x ${match.awayTeamName}`}
                className={`rounded-lg shadow-xl object-contain ${
                  format === 'story' ? 'max-h-[52dvh] w-auto' : 'max-h-[48dvh] w-auto max-w-full'
                }`}
              />
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              disabled={rendering}
              onClick={handleDownload}
              className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#F5B700] text-[#0B0E14] text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#D9A300] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Baixar PNG
            </button>
            <button
              type="button"
              disabled={rendering || sharing}
              onClick={handleShare}
              className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#0B0E14] border border-[#10B981]/55 text-[#10B981] text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#10B981]/10 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              {sharing ? 'Preparando...' : 'Compartilhar'}
            </button>
          </div>
        </div>

        {/* Hidden high-res canvas */}
        <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
      </div>
    </div>
  );
}
