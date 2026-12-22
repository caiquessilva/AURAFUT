import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiIsLoaded,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Car,
  Compass,
  ExternalLink,
  Footprints,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Shield,
  Star,
  TrainFront,
  Trophy,
  X,
} from 'lucide-react';
import {
  BRAZIL_DEFAULT_CENTER,
  buildGoogleMapsSearchUrl,
  DEFAULT_MAP_ID,
  GMP_ATTRIBUTION_IDS,
  GOOGLE_MAPS_API_KEY,
  reportMapsQuotaIfNeeded,
} from '../lib/maps';
import {
  Challenge,
  Championship,
  FORMAT_LABELS,
  MatchItem,
  MODALITY_LABELS,
  Team,
} from '../types';

export interface ArenaMapFocusTarget {
  id: string;
  kind: 'match' | 'club' | 'challenge' | 'place' | 'championship';
  title: string;
  subtitle: string;
  queryText: string;
  lat?: number;
  lng?: number;
  placeId?: string;
}

interface MapPinItem {
  id: string;
  kind: 'match' | 'club' | 'challenge' | 'place' | 'championship';
  title: string;
  subtitle: string;
  address?: string;
  position: google.maps.LatLngLiteral;
  placeId?: string;
  rating?: number;
  userRatingCount?: number;
}

interface ArenaMapExplorerProps {
  teams: Team[];
  matches: MatchItem[];
  championships?: Championship[];
  challenges?: Challenge[];
  myTeam?: Team | null;
  focusedTarget?: ArenaMapFocusTarget | null;
  onClearFocusTarget?: () => void;
  onSelectVenue?: (venue: {
    name: string;
    address: string;
    placeId?: string;
    lat: number;
    lng: number;
  }) => void;
}

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

interface RouteOverlayProps {
  originLat: number | null;
  originLng: number | null;
  destLat: number | null;
  destLng: number | null;
  travelMode: google.maps.TravelModeString;
  onRouteSummary: (
    summary: { distanceMeters: number; durationMillis: number } | null,
    errorMsg: string | null,
    loading: boolean
  ) => void;
}

function RouteOverlay({
  originLat,
  originLng,
  destLat,
  destLng,
  travelMode,
  onRouteSummary,
}: RouteOverlayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);
  const onRouteSummaryRef = useRef(onRouteSummary);

  useEffect(() => {
    onRouteSummaryRef.current = onRouteSummary;
  });

  useEffect(() => {
    if (
      originLat == null ||
      originLng == null ||
      destLat == null ||
      destLng == null
    ) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onRouteSummaryRef.current(null, null, false);
      return;
    }

    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      return;
    }

    const requestKey = `${originLat},${originLng}->${destLat},${destLng}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };
      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onRouteSummaryRef.current(null, null, true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        if (!routes || routes.length === 0) {
          onRouteSummaryRef.current(
            null,
            'Nenhuma rota encontrada para este modo de transporte.',
            false
          );
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#10B981',
            strokeOpacity: 0.92,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport);
        }

        onRouteSummaryRef.current(
          {
            distanceMeters: primaryRoute.distanceMeters ?? 0,
            durationMillis: primaryRoute.durationMillis ?? 0,
          },
          null,
          false
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        const isQuota = reportMapsQuotaIfNeeded(err);
        onRouteSummaryRef.current(
          null,
          isQuota
            ? 'Limite diário de rotas atingido no momento.'
            : 'Não foi possível calcular a rota para este trajeto.',
          false
        );
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originLat, originLng, destLat, destLng, travelMode]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function MapViewportSync({
  targetLat,
  targetLng,
  zoom = 14,
}: {
  targetLat: number | null;
  targetLng: number | null;
  zoom?: number;
}) {
  const map = useMap();
  useEffect(() => {
    if (!map || targetLat == null || targetLng == null) return;
    map.panTo({ lat: targetLat, lng: targetLng });
    const currentZoom = map.getZoom() ?? 11;
    if (currentZoom < zoom) {
      map.setZoom(zoom);
    }
  }, [map, targetLat, targetLng, zoom]);
  return null;
}

interface PinMarkerProps {
  item: MapPinItem;
  isSelected: boolean;
  onMarkerMount: (
    id: string,
    marker: google.maps.marker.AdvancedMarkerElement | null
  ) => void;
  onSelect: (
    item: MapPinItem,
    marker: google.maps.marker.AdvancedMarkerElement | null
  ) => void;
}

function PinMarker({ item, isSelected, onMarkerMount, onSelect }: PinMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  useEffect(() => {
    onMarkerMount(item.id, marker);
    return () => onMarkerMount(item.id, null);
  }, [item.id, marker, onMarkerMount]);

  const colors =
    item.kind === 'match'
      ? { background: '#10B981', borderColor: '#064E3B', glyphColor: '#0B0E14' }
      : item.kind === 'championship'
      ? { background: '#A855F7', borderColor: '#581C87', glyphColor: '#F8FAFC' }
      : item.kind === 'club'
      ? { background: '#F5B700', borderColor: '#78350F', glyphColor: '#0B0E14' }
      : item.kind === 'challenge'
      ? { background: '#38BDF8', borderColor: '#0C4A6E', glyphColor: '#0B0E14' }
      : { background: '#10B981', borderColor: '#064E3B', glyphColor: '#F8FAFC' };

  return (
    <AdvancedMarker
      ref={markerRef}
      position={item.position}
      title={item.title}
      zIndex={
        isSelected
          ? 1000
          : item.kind === 'championship'
          ? 60
          : item.kind === 'match'
          ? 50
          : 10
      }
      onClick={() => onSelect(item, marker)}
    >
      <Pin
        background={isSelected ? '#F8FAFC' : colors.background}
        borderColor={isSelected ? '#F5B700' : colors.borderColor}
        glyphColor={isSelected ? '#0B0E14' : colors.glyphColor}
        scale={isSelected ? 1.15 : 1}
      />
    </AdvancedMarker>
  );
}

export function ArenaMapExplorer({
  teams,
  matches,
  championships = [],
  challenges = [],
  myTeam,
  focusedTarget,
  onClearFocusTarget,
  onSelectVenue,
}: ArenaMapExplorerProps) {
  const isLoaded = useApiIsLoaded();
  const loadingStatus = useApiLoadingStatus();
  const placesLib = useMapsLibrary('places');

  const [layerFilter, setLayerFilter] = useState<'all' | 'matches' | 'champs' | 'clubs' | 'arenas'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchedArenas, setSearchedArenas] = useState<MapPinItem[]>([]);
  const [locatedItem, setLocatedItem] = useState<MapPinItem | null>(null);
  const [locatingText, setLocatingText] = useState(false);

  const [selectedPin, setSelectedPin] = useState<MapPinItem | null>(null);
  const markerInstancesRef = useRef<
    Record<string, google.maps.marker.AdvancedMarkerElement | null>
  >({});

  const handleMarkerMount = useCallback(
    (id: string, marker: google.maps.marker.AdvancedMarkerElement | null) => {
      markerInstancesRef.current[id] = marker;
    },
    []
  );

  const [userLocation, setUserLocation] = useState<google.maps.LatLngLiteral | null>(null);
  const [gettingGps, setGettingGps] = useState(false);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);

  const [routeDestination, setRouteDestination] = useState<MapPinItem | null>(null);
  const [travelMode, setTravelMode] = useState<google.maps.TravelModeString>('DRIVING');
  const [routeSummary, setRouteSummary] = useState<{
    distanceMeters: number;
    durationMillis: number;
  } | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [computingRoute, setComputingRoute] = useState(false);

  const [panTarget, setPanTarget] = useState<google.maps.LatLngLiteral | null>(null);

  // Build pins from registered matches, challenges, clubs, and searched places
  const matchPins = useMemo<MapPinItem[]>(() => {
    const list: MapPinItem[] = [];
    for (const m of matches) {
      if (typeof m.locationLat === 'number' && typeof m.locationLng === 'number') {
        list.push({
          id: `match-${m.id}`,
          kind: 'match',
          title: `${m.homeTeamName} x ${m.awayTeamName}`,
          subtitle: `${m.scheduledDay} · ${m.scheduledTime}`,
          address: m.location,
          placeId: m.locationPlaceId,
          position: { lat: m.locationLat, lng: m.locationLng },
        });
      }
    }
    return list;
  }, [matches]);

  const challengePins = useMemo<MapPinItem[]>(() => {
    const list: MapPinItem[] = [];
    for (const c of challenges) {
      if (
        c.status !== 'declined' &&
        typeof c.locationLat === 'number' &&
        typeof c.locationLng === 'number'
      ) {
        list.push({
          id: `chal-${c.id}`,
          kind: 'challenge',
          title: `${c.challengerTeamName} x ${c.challengedTeamName}`,
          subtitle: `Desafio · ${c.proposedDate} às ${c.proposedTime}`,
          address: c.location,
          placeId: c.locationPlaceId,
          position: { lat: c.locationLat, lng: c.locationLng },
        });
      }
    }
    return list;
  }, [challenges]);

  const clubPins = useMemo<MapPinItem[]>(() => {
    const list: MapPinItem[] = [];
    for (const t of teams) {
      if (typeof t.homeLat === 'number' && typeof t.homeLng === 'number') {
        list.push({
          id: `club-${t.id}`,
          kind: 'club',
          title: t.name,
          subtitle: `${MODALITY_LABELS[t.preferredFormat]} · ${t.city}`,
          address: t.homeVenue || t.city,
          placeId: t.homePlaceId,
          position: { lat: t.homeLat, lng: t.homeLng },
        });
      }
    }
    return list;
  }, [teams]);

  const champPins = useMemo<MapPinItem[]>(() => {
    const list: MapPinItem[] = [];
    for (const c of championships) {
      if (typeof c.venueLat === 'number' && typeof c.venueLng === 'number') {
        list.push({
          id: `champ-${c.id}`,
          kind: 'championship',
          title: c.name,
          subtitle: `Sede · ${FORMAT_LABELS[c.format]} · ${c.city}`,
          address: c.venueAddress || c.city,
          placeId: c.venuePlaceId,
          position: { lat: c.venueLat, lng: c.venueLng },
        });
      }
    }
    return list;
  }, [championships]);

  const visiblePins = useMemo<MapPinItem[]>(() => {
    const merged: MapPinItem[] = [];
    if (layerFilter === 'all' || layerFilter === 'champs') {
      merged.push(...champPins);
    }
    if (layerFilter === 'all' || layerFilter === 'matches') {
      merged.push(...matchPins, ...challengePins);
    }
    if (layerFilter === 'all' || layerFilter === 'clubs') {
      merged.push(...clubPins);
    }
    if (layerFilter === 'all' || layerFilter === 'arenas') {
      merged.push(...searchedArenas);
    }
    if (locatedItem && !merged.some((p) => p.id === locatedItem.id)) {
      merged.push(locatedItem);
    }
    return merged;
  }, [
    layerFilter,
    champPins,
    matchPins,
    challengePins,
    clubPins,
    searchedArenas,
    locatedItem,
  ]);

  const defaultCenter = useMemo<google.maps.LatLngLiteral>(() => {
    if (focusedTarget?.lat != null && focusedTarget?.lng != null) {
      return { lat: focusedTarget.lat, lng: focusedTarget.lng };
    }
    if (myTeam?.homeLat != null && myTeam?.homeLng != null) {
      return { lat: myTeam.homeLat, lng: myTeam.homeLng };
    }
    if (visiblePins[0]) {
      return visiblePins[0].position;
    }
    return BRAZIL_DEFAULT_CENTER;
  }, [focusedTarget?.lat, focusedTarget?.lng, myTeam?.homeLat, myTeam?.homeLng, visiblePins]);

  const routeOrigin = useMemo<google.maps.LatLngLiteral | null>(() => {
    if (userLocation) return userLocation;
    if (myTeam?.homeLat != null && myTeam?.homeLng != null) {
      return { lat: myTeam.homeLat, lng: myTeam.homeLng };
    }
    return null;
  }, [userLocation, myTeam?.homeLat, myTeam?.homeLng]);

  const locateByTextQuery = useCallback(
    async (target: ArenaMapFocusTarget) => {
      if (!placesLib || !target.queryText.trim()) return;
      setLocatingText(true);
      setSearchError(null);
      try {
        const { places } = await placesLib.Place.searchByText({
          textQuery: target.queryText,
          fields: ['displayName', 'formattedAddress', 'location', 'id'],
          language: 'pt-BR',
          region: 'br',
          maxResultCount: 1,
          internalUsageAttributionIds: GMP_ATTRIBUTION_IDS,
        });

        const first = places?.[0];
        if (!first?.location) {
          setSearchError(
            `Não foi possível localizar "${target.queryText}" no mapa. Use a busca acima para escolher a arena exata.`
          );
          return;
        }

        const pin: MapPinItem = {
          id: target.id,
          kind: target.kind,
          title: target.title,
          subtitle: target.subtitle,
          address: first.formattedAddress || first.displayName || target.queryText,
          placeId: first.id,
          position: { lat: first.location.lat(), lng: first.location.lng() },
        };
        setLocatedItem(pin);
        setSelectedPin(pin);
        setPanTarget(pin.position);
      } catch (err) {
        const isQuota = reportMapsQuotaIfNeeded(err);
        setSearchError(
          isQuota
            ? 'Cota diária do Google Maps atingida.'
            : 'Erro ao buscar localização da partida.'
        );
      } finally {
        setLocatingText(false);
      }
    },
    [placesLib]
  );

  // Sync incoming focusedTarget (e.g., user clicked "Ver no Mapa" on a match card)
  const lastFocusIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!focusedTarget) {
      lastFocusIdRef.current = null;
      return;
    }
    if (lastFocusIdRef.current === focusedTarget.id) return;
    lastFocusIdRef.current = focusedTarget.id;

    if (
      typeof focusedTarget.lat === 'number' &&
      typeof focusedTarget.lng === 'number'
    ) {
      const pin: MapPinItem = {
        id: focusedTarget.id,
        kind: focusedTarget.kind,
        title: focusedTarget.title,
        subtitle: focusedTarget.subtitle,
        address: focusedTarget.queryText,
        placeId: focusedTarget.placeId,
        position: { lat: focusedTarget.lat, lng: focusedTarget.lng },
      };
      setLocatedItem(pin);
      setSelectedPin(pin);
      setPanTarget(pin.position);
    } else if (placesLib) {
      void locateByTextQuery(focusedTarget);
    }
  }, [focusedTarget, placesLib, locateByTextQuery]);

  async function handleSearchArenas(customQuery?: string) {
    const q = (customQuery ?? searchQuery).trim();
    if (!placesLib || q.length < 2) return;

    setSearchingPlaces(true);
    setSearchError(null);
    try {
      const cityHint = myTeam?.city ? ` ${myTeam.city}` : '';
      const fullQuery =
        q.toLowerCase().includes('brasil') || cityHint === ''
          ? q
          : `${q}${cityHint}`;

      const { places } = await placesLib.Place.searchByText({
        textQuery: fullQuery,
        fields: [
          'displayName',
          'formattedAddress',
          'location',
          'id',
          'rating',
          'userRatingCount',
        ],
        language: 'pt-BR',
        region: 'br',
        locationBias: panTarget || defaultCenter,
        maxResultCount: 8,
        internalUsageAttributionIds: GMP_ATTRIBUTION_IDS,
      });

      const found: MapPinItem[] = [];
      for (const p of places || []) {
        if (!p.location) continue;
        found.push({
          id: `place-${p.id || Math.random().toString(36).slice(2)}`,
          kind: 'place',
          title: p.displayName || 'Arena Esportiva',
          subtitle: 'Campo / Quadra no Google Maps',
          address: p.formattedAddress || undefined,
          placeId: p.id,
          rating: typeof p.rating === 'number' ? p.rating : undefined,
          userRatingCount:
            typeof p.userRatingCount === 'number' ? p.userRatingCount : undefined,
          position: { lat: p.location.lat(), lng: p.location.lng() },
        });
      }

      setSearchedArenas(found);
      if (found.length === 0) {
        setSearchError(
          'Nenhuma arena ou campo encontrado para essa busca. Tente incluir o bairro ou cidade.'
        );
      } else {
        setLayerFilter((prev) => (prev === 'matches' || prev === 'clubs' ? 'all' : prev));
        setPanTarget(found[0].position);
        setSelectedPin(found[0]);
      }
    } catch (err) {
      const isQuota = reportMapsQuotaIfNeeded(err);
      setSearchError(
        isQuota
          ? 'Cota diária do Google Maps atingida.'
          : 'Não foi possível pesquisar campos no momento.'
      );
    } finally {
      setSearchingPlaces(false);
    }
  }

  function handleRequestUserLocation(afterLocate?: (coords: google.maps.LatLngLiteral) => void) {
    if (!navigator.geolocation) {
      setGpsMessage('Seu navegador não suporta geolocalização.');
      return;
    }
    setGettingGps(true);
    setGpsMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserLocation(coords);
        setPanTarget(coords);
        setGettingGps(false);
        setGpsMessage('Localização atual ativada para cálculo de rota.');
        afterLocate?.(coords);
      },
      () => {
        setGettingGps(false);
        setGpsMessage(
          'Permissão de localização não concedida. Defina um campo-sede no seu clube ou habilite o GPS.'
        );
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  function handleStartRouteTo(item: MapPinItem) {
    setRouteDestination(item);
    setSelectedPin(item);
    setPanTarget(item.position);
    if (!routeOrigin) {
      handleRequestUserLocation();
    }
  }

  const handleRouteSummary = useCallback(
    (
      summary: { distanceMeters: number; durationMillis: number } | null,
      errMsg: string | null,
      loading: boolean
    ) => {
      setRouteSummary(summary);
      setRouteError(errMsg);
      setComputingRoute(loading);
    },
    []
  );

  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <div className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-6 text-center space-y-2">
        <MapPin className="w-8 h-8 text-[#94A3B8] mx-auto" />
        <p className="text-sm font-semibold text-[#F8FAFC]">
          Google Maps não configurado neste ambiente
        </p>
        <p className="text-xs text-[#94A3B8]">
          Defina a chave <code className="font-mono text-[#F8FAFC]">VITE_GOOGLE_MAPS_API_KEY</code> para ativar o mapa interativo de campos e rotas.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Focused Match / Venue Banner */}
      {focusedTarget && (
        <div className="rounded-xl bg-[#151B26] border border-[#10B981]/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#10B981]">
              Local em destaque
            </p>
            <p className="text-sm font-bold text-[#F8FAFC] truncate">{focusedTarget.title}</p>
            <p className="text-xs text-[#94A3B8] truncate">
              {focusedTarget.subtitle} · {focusedTarget.queryText}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {locatingText && (
              <span className="text-xs text-[#10B981] inline-flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Localizando...
              </span>
            )}
            {onClearFocusTarget && (
              <button
                type="button"
                onClick={onClearFocusTarget}
                className="min-h-[34px] px-2.5 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-xs text-[#94A3B8] hover:text-[#F8FAFC] inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                Limpar foco
              </button>
            )}
          </div>
        </div>
      )}

      {/* Search & Layer Controls */}
      <div className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-4 space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSearchArenas();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar campos de futebol, quadras society ou ginásios..."
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
            />
          </div>
          <button
            type="submit"
            disabled={searchingPlaces || !placesLib || searchQuery.trim().length < 2}
            className="min-h-[44px] px-4 rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 hover:bg-[#D9A300] disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
          >
            {searchingPlaces ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            Buscar Arenas
          </button>
        </form>

        {/* Quick Arena Categories + Origin GPS Button */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: 'Campos de Futebol', query: 'Campo de Futebol' },
              { label: 'Quadras Society', query: 'Quadra Society' },
              { label: 'Ginásios Futsal', query: 'Ginásio Futsal' },
            ].map((preset) => (
              <button
                key={preset.query}
                type="button"
                disabled={searchingPlaces || !placesLib}
                onClick={() => {
                  setSearchQuery(preset.query);
                  void handleSearchArenas(preset.query);
                }}
                className="min-h-[34px] px-3 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-xs font-medium text-[#94A3B8] hover:border-[#F5B700]/50 hover:text-[#F8FAFC] transition-colors disabled:opacity-50"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={gettingGps}
            onClick={() => handleRequestUserLocation()}
            className="min-h-[34px] px-3 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-xs font-semibold text-[#10B981] hover:border-[#10B981]/50 inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {gettingGps ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Compass className="w-3.5 h-3.5" />
            )}
            {userLocation ? 'GPS ativo' : 'Usar minha localização'}
          </button>
        </div>

        {/* Layer Switcher Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#232B3A]">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Todos (${visiblePins.length})` },
                ...(champPins.length > 0
                  ? [{ id: 'champs' as const, label: `Sedes (${champPins.length})` }]
                  : []),
                {
                  id: 'matches',
                  label: `Jogos (${matchPins.length + challengePins.length})`,
                },
                { id: 'clubs', label: `Clubes (${clubPins.length})` },
                { id: 'arenas', label: `Arenas (${searchedArenas.length})` },
              ] as Array<{
                id: 'all' | 'matches' | 'champs' | 'clubs' | 'arenas';
                label: string;
              }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLayerFilter(opt.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-bold transition-colors ${
                  layerFilter === opt.id
                    ? 'bg-[#F5B700] text-[#0B0E14]'
                    : 'bg-[#0B0E14] text-[#94A3B8] hover:text-[#F8FAFC] border border-[#232B3A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-[11px] text-[#94A3B8]">
            {champPins.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#A855F7] inline-block" />
                Sedes
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] inline-block" />
              Jogos
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#F5B700] inline-block" />
              Clubes
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] inline-block" />
              Arenas
            </span>
          </div>
        </div>

        {searchError && (
          <p className="text-xs text-[#F5B700] bg-[#F5B700]/10 border border-[#F5B700]/30 rounded-xl px-3 py-2">
            {searchError}
          </p>
        )}
        {gpsMessage && (
          <p className="text-xs text-[#94A3B8] bg-[#0B0E14] border border-[#232B3A] rounded-xl px-3 py-2">
            {gpsMessage}
          </p>
        )}
      </div>

      {/* Map Canvas Container (Explicit Height Required - CF2) */}
      <div className="rounded-2xl overflow-hidden border border-[#232B3A] bg-[#0B0E14] relative">
        {loadingStatus === APILoadingStatus.FAILED ||
        loadingStatus === APILoadingStatus.AUTH_FAILURE ? (
          <div className="w-full h-[380px] sm:h-[440px] flex flex-col items-center justify-center p-6 text-center space-y-2">
            <MapPin className="w-8 h-8 text-[#F5B700]" />
            <p className="text-sm font-semibold text-[#F8FAFC]">
              Não foi possível carregar o Google Maps neste momento
            </p>
            <p className="text-xs text-[#94A3B8] max-w-md">
              Verifique sua conexão ou as configurações da chave do Google Maps Platform.
            </p>
          </div>
        ) : !isLoaded ? (
          <div className="w-full h-[380px] sm:h-[440px] flex flex-col items-center justify-center p-6 text-center space-y-2">
            <Loader2 className="w-7 h-7 text-[#10B981] animate-spin" />
            <p className="text-xs text-[#94A3B8]">Carregando mapa de arenas e partidas...</p>
          </div>
        ) : (
          <div className="w-full h-[380px] sm:h-[440px]">
            <GoogleMap
              mapId={DEFAULT_MAP_ID}
              defaultCenter={defaultCenter}
              defaultZoom={12}
              gestureHandling="greedy"
              streetViewControl={false}
              mapTypeControl={false}
              internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
              onClick={() => setSelectedPin(null)}
              style={{ width: '100%', height: '100%' }}
            >
              <MapViewportSync
                targetLat={panTarget?.lat ?? null}
                targetLng={panTarget?.lng ?? null}
              />

              {userLocation && (
                <AdvancedMarker
                  position={userLocation}
                  title="Sua localização atual"
                  zIndex={900}
                >
                  <div className="w-4 h-4 rounded-full bg-sky-400 border-2 border-white shadow-lg" />
                </AdvancedMarker>
              )}

              {visiblePins.map((item) => (
                <PinMarker
                  key={item.id}
                  item={item}
                  isSelected={selectedPin?.id === item.id}
                  onMarkerMount={handleMarkerMount}
                  onSelect={(picked) => {
                    setSelectedPin(picked);
                  }}
                />
              ))}

              {selectedPin && (
                <InfoWindow
                  anchor={markerInstancesRef.current[selectedPin.id] || undefined}
                  position={
                    markerInstancesRef.current[selectedPin.id]
                      ? undefined
                      : selectedPin.position
                  }
                  pixelOffset={[0, -4]}
                  onCloseClick={() => setSelectedPin(null)}
                >
                  <div className="text-zinc-900 max-w-[230px] p-0.5 space-y-1.5">
                    <p className="text-xs font-bold leading-snug">{selectedPin.title}</p>
                    <p className="text-[11px] text-zinc-600">{selectedPin.subtitle}</p>
                    {selectedPin.address && (
                      <p className="text-[11px] text-zinc-700 leading-snug">
                        {selectedPin.address}
                      </p>
                    )}
                    {typeof selectedPin.rating === 'number' && (
                      <p className="text-[11px] font-semibold text-amber-700 flex items-center gap-1">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        {selectedPin.rating.toFixed(1)}
                        {selectedPin.userRatingCount
                          ? ` (${selectedPin.userRatingCount})`
                          : ''}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleStartRouteTo(selectedPin)}
                        className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700"
                      >
                        Traçar Rota
                      </button>
                      <a
                        href={buildGoogleMapsSearchUrl({
                          query: selectedPin.address || selectedPin.title,
                          placeId: selectedPin.placeId,
                          lat: selectedPin.position.lat,
                          lng: selectedPin.position.lng,
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-md bg-zinc-200 text-zinc-900 text-[11px] font-semibold hover:bg-zinc-300 inline-flex items-center gap-1"
                      >
                        Google Maps
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                      {onSelectVenue && (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectVenue({
                              name: selectedPin.title,
                              address: selectedPin.address || selectedPin.subtitle,
                              placeId: selectedPin.placeId,
                              lat: selectedPin.position.lat,
                              lng: selectedPin.position.lng,
                            })
                          }
                          className="px-2.5 py-1 rounded-md bg-zinc-900 text-white text-[11px] font-semibold hover:bg-zinc-800"
                        >
                          Usar este local
                        </button>
                      )}
                    </div>
                  </div>
                </InfoWindow>
              )}

              <RouteOverlay
                originLat={routeDestination ? routeOrigin?.lat ?? null : null}
                originLng={routeDestination ? routeOrigin?.lng ?? null : null}
                destLat={routeDestination?.position.lat ?? null}
                destLng={routeDestination?.position.lng ?? null}
                travelMode={travelMode}
                onRouteSummary={handleRouteSummary}
              />
            </GoogleMap>
          </div>
        )}
      </div>

      {/* Active Route Details Card */}
      {routeDestination && (
        <div className="rounded-2xl bg-[#151B26] border border-[#10B981]/40 p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#10B981] flex items-center gap-1.5">
                <Navigation className="w-3.5 h-3.5" />
                Rota até o campo
              </p>
              <p className="text-sm font-bold text-[#F8FAFC] truncate mt-0.5">
                {routeDestination.title}
              </p>
              {routeDestination.address && (
                <p className="text-xs text-[#94A3B8] truncate">
                  {routeDestination.address}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setRouteDestination(null);
                setRouteSummary(null);
                setRouteError(null);
              }}
              className="min-h-[34px] min-w-[34px] rounded-lg bg-[#0B0E14] border border-[#232B3A] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] shrink-0"
              aria-label="Fechar rota"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { mode: 'DRIVING', label: 'Carro', Icon: Car },
                { mode: 'TRANSIT', label: 'Transporte', Icon: TrainFront },
                { mode: 'WALKING', label: 'A pé', Icon: Footprints },
              ] as const
            ).map(({ mode, label, Icon }) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTravelMode(mode)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 border transition-colors ${
                  travelMode === mode
                    ? 'bg-[#F5B700] text-[#0B0E14] border-[#F5B700]'
                    : 'bg-[#0B0E14] text-[#94A3B8] border-[#232B3A] hover:text-[#F8FAFC]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}

            {!routeOrigin && (
              <button
                type="button"
                onClick={() => handleRequestUserLocation()}
                className="min-h-[36px] px-3 rounded-lg bg-[#F5B700] text-[#0B0E14] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#D9A300]"
              >
                <Compass className="w-3.5 h-3.5" />
                Definir minha partida (GPS)
              </button>
            )}
          </div>

          {computingRoute && (
            <p className="text-xs text-[#94A3B8] flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#10B981]" />
              Calculando trajeto pelo Google Routes...
            </p>
          )}

          {routeError && !computingRoute && (
            <p className="text-xs text-[#F5B700]">{routeError}</p>
          )}

          {routeSummary && !computingRoute && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#232B3A]">
              <div className="flex items-center gap-4 text-xs">
                <span className="font-mono font-bold text-[#F8FAFC] tabular-nums">
                  {(routeSummary.distanceMeters / 1000).toFixed(1)} km
                </span>
                <span className="font-mono font-bold text-[#10B981] tabular-nums">
                  ~{Math.max(1, Math.round(routeSummary.durationMillis / 60000))} min
                </span>
              </div>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${routeDestination.position.lat},${routeDestination.position.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[34px] px-3 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-xs font-semibold text-[#10B981] inline-flex items-center gap-1.5 hover:border-[#10B981]/50"
              >
                Abrir no Google Maps
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>
      )}

      {/* Quick List of Plotted Locations */}
      {visiblePins.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {visiblePins.slice(0, 8).map((item) => (
            <div
              key={`list-${item.id}`}
              className="rounded-xl bg-[#151B26] border border-[#232B3A] p-3 flex items-center justify-between gap-2.5"
            >
              <button
                type="button"
                onClick={() => {
                  setPanTarget(item.position);
                  setSelectedPin(item);
                }}
                className="min-w-0 text-left flex items-start gap-2.5 flex-1"
              >
                {item.kind === 'match' ? (
                  <Trophy className="w-4 h-4 text-[#10B981] mt-0.5 shrink-0" />
                ) : item.kind === 'championship' ? (
                  <Trophy className="w-4 h-4 text-[#A855F7] mt-0.5 shrink-0" />
                ) : item.kind === 'club' ? (
                  <Shield className="w-4 h-4 text-[#F5B700] mt-0.5 shrink-0" />
                ) : (
                  <MapPin className="w-4 h-4 text-[#10B981] mt-0.5 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#F8FAFC] truncate">{item.title}</p>
                  <p className="text-[11px] text-[#94A3B8] truncate">
                    {item.address || item.subtitle}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleStartRouteTo(item)}
                className="min-h-[32px] px-2.5 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-[11px] font-semibold text-[#10B981] hover:border-[#10B981]/50 shrink-0"
              >
                Rota
              </button>
            </div>
          ))}
        </div>
      )}

      <p className="text-[11px] text-[#94A3B8] text-center">
        Mapas e rotas fornecidos pelo Google Maps Platform. O uso está sujeito aos Termos de Serviço do Google Maps.
      </p>
    </div>
  );
}
