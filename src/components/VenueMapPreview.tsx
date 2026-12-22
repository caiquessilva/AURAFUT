import { useEffect } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  Map as GoogleMap,
  Pin,
  useApiIsLoaded,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { ExternalLink, Loader2, MapPin } from 'lucide-react';
import {
  buildGoogleMapsSearchUrl,
  DEFAULT_MAP_ID,
  GMP_ATTRIBUTION_IDS,
  GOOGLE_MAPS_API_KEY,
} from '../lib/maps';

interface VenueMapPreviewProps {
  lat: number;
  lng: number;
  title?: string;
  address: string;
  placeId?: string;
  heightClass?: string;
}

function PreviewViewportSync({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    map.panTo({ lat, lng });
    map.setZoom(16);
  }, [map, lat, lng]);
  return null;
}

export function VenueMapPreview({
  lat,
  lng,
  title = 'Sede do Campeonato',
  address,
  placeId,
  heightClass = 'h-[200px]',
}: VenueMapPreviewProps) {
  const isLoaded = useApiIsLoaded();
  const loadingStatus = useApiLoadingStatus();

  const mapsUrl = buildGoogleMapsSearchUrl({
    query: address,
    placeId,
    lat,
    lng,
  });

  if (!GOOGLE_MAPS_API_KEY) {
    return null;
  }

  return (
    <div className="rounded-xl overflow-hidden border border-[#10B981]/35 bg-[#0B0E14]">
      {loadingStatus === APILoadingStatus.FAILED ||
      loadingStatus === APILoadingStatus.AUTH_FAILURE ? (
        <div className={`${heightClass} flex flex-col items-center justify-center p-4 text-center gap-2`}>
          <MapPin className="w-6 h-6 text-[#F5B700]" />
          <p className="text-xs text-[#94A3B8]">
            Não foi possível exibir a prévia do mapa aqui, mas você pode abrir o endereço direto no Google Maps.
          </p>
        </div>
      ) : !isLoaded ? (
        <div className={`${heightClass} flex items-center justify-center gap-2 text-xs text-[#94A3B8]`}>
          <Loader2 className="w-4 h-4 animate-spin text-[#10B981]" />
          Carregando mapa da sede...
        </div>
      ) : (
        <div className={`w-full ${heightClass}`}>
          <GoogleMap
            mapId={DEFAULT_MAP_ID}
            defaultCenter={{ lat, lng }}
            defaultZoom={16}
            gestureHandling="cooperative"
            streetViewControl={false}
            mapTypeControl={false}
            fullscreenControl={false}
            internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
            style={{ width: '100%', height: '100%' }}
          >
            <PreviewViewportSync lat={lat} lng={lng} />
            <AdvancedMarker position={{ lat, lng }} title={title}>
              <Pin background="#10B981" borderColor="#064E3B" glyphColor="#0B0E14" />
            </AdvancedMarker>
          </GoogleMap>
        </div>
      )}

      <div className="px-3.5 py-2.5 bg-[#151B26] border-t border-[#232B3A] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-[#F8FAFC] truncate">{address}</p>
          <p className="text-[10px] text-[#94A3B8] font-mono tabular-nums">
            {lat.toFixed(5)}, {lng.toFixed(5)}
          </p>
        </div>
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[34px] px-3 rounded-lg bg-[#10B981] text-[#0B0E14] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#059669] whitespace-nowrap shrink-0 transition-colors"
        >
          Abrir no Google Maps
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
}
