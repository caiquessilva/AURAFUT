import React, { useEffect, useRef, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [reconnected, setReconnected] = useState(false);
  const wasOfflineRef = useRef(false);

  useEffect(() => {
    let timer: number | null = null;
    const handleOnline = () => {
      setIsOnline(true);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setReconnected(true);
        timer = window.setTimeout(() => setReconnected(false), 3200);
      }
    };
    const handleOffline = () => {
      wasOfflineRef.current = true;
      setReconnected(false);
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      if (timer) window.clearTimeout(timer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline && !reconnected) return null;

  if (reconnected) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#10B981] text-[#052E1E] text-xs font-extrabold shadow-xl inline-flex items-center gap-2 whitespace-nowrap max-w-[92vw]"
      >
        <Wifi className="w-4 h-4 shrink-0" />
        Conexão restabelecida
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#F5B700] text-[#0B0E14] text-xs font-extrabold shadow-xl inline-flex items-center gap-2 whitespace-nowrap max-w-[92vw]"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      Sem internet — mostrando dados salvos
    </div>
  );
};
