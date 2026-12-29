import { useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { CheckCircle2, Loader2, MapPin, RefreshCw, X } from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import { GOOGLE_MAPS_API_KEY, reportMapsQuotaIfNeeded } from '../lib/maps';

export interface SelectedPlaceVenue {
  label: string;
  formattedAddress: string;
  cityCandidate?: string;
  placeId: string;
  lat: number;
  lng: number;
}

interface PlaceVenuePickerProps {
  value: string;
  onChangeText: (nextValue: string) => void;
  onSelectPlace: (venue: SelectedPlaceVenue) => void;
  onClearCoordinates?: () => void;
  hasCoordinates?: boolean;
  placeholder?: string;
  maxLength?: number;
  required?: boolean;
  mode?: 'venue' | 'city';
  labelPreference?: 'name' | 'address';
  accentColor?: 'green' | 'amber';
}

export function PlaceVenuePicker({
  value,
  onChangeText,
  onSelectPlace,
  onClearCoordinates,
  hasCoordinates = false,
  placeholder = 'Buscar arena, campo ou endereço...',
  maxLength = 100,
  required = false,
  mode = 'venue',
  labelPreference = 'name',
  accentColor = 'green',
}: PlaceVenuePickerProps) {
  const placesLib = useMapsLibrary('places');
  const [focused, setFocused] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [fetchingDetails, setFetchingDetails] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const requestOpts =
    mode === 'city'
      ? { includedPrimaryTypes: ['locality', 'administrative_area_level_2'] }
      : {};

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(
      GOOGLE_MAPS_API_KEY && focused ? searchTerm : '',
      requestOpts
    );

  useEffect(() => {
    function handleOutsideClick(ev: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(ev.target as Node)
      ) {
        setFocused(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  async function handleSelectSuggestion(
    suggestion: google.maps.places.AutocompleteSuggestion
  ) {
    const pred = suggestion.placePrediction;
    if (!placesLib || !pred) return;

    setFetchingDetails(true);
    try {
      const place = pred.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'id'],
      });

      const loc = place.location;
      const lat = loc ? loc.lat() : undefined;
      const lng = loc ? loc.lng() : undefined;
      const displayName = place.displayName || pred.mainText?.text || pred.text.text;
      const formattedAddress = place.formattedAddress || pred.text.text;
      const cleanLabel =
        mode === 'city'
          ? (pred.text.text || displayName).slice(0, maxLength)
          : labelPreference === 'address'
          ? (formattedAddress || pred.text.text || displayName).slice(0, maxLength)
          : displayName.slice(0, maxLength);

      onChangeText(cleanLabel);

      if (typeof lat === 'number' && typeof lng === 'number') {
        onSelectPlace({
          label: cleanLabel,
          formattedAddress,
          cityCandidate: pred.secondaryText?.text || formattedAddress,
          placeId: place.id || pred.placeId || '',
          lat,
          lng,
        });
      }
      resetSession();
      setSearchTerm('');
      setFocused(false);
    } catch (err) {
      reportMapsQuotaIfNeeded(err);
    } finally {
      setFetchingDetails(false);
    }
  }

  const focusBorderClass =
    accentColor === 'amber'
      ? 'focus:border-[#F5B700]'
      : 'focus:border-[#F5B700]';

  const showDropdown =
    focused &&
    Boolean(GOOGLE_MAPS_API_KEY) &&
    Boolean(placesLib) &&
    searchTerm.trim().length >= 2 &&
    (isLoading || suggestions.length > 0 || Boolean(error));

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <MapPin className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          required={required}
          maxLength={maxLength}
          value={value}
          onFocus={() => {
            setFocused(true);
            setSearchTerm(value);
          }}
          onChange={(e) => {
            const next = e.target.value;
            onChangeText(next);
            setSearchTerm(next);
            setFocused(true);
          }}
          placeholder={placeholder}
          className={`w-full min-h-[44px] pl-10 pr-10 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none ${focusBorderClass}`}
        />
        {(fetchingDetails || isLoading) && (
          <Loader2 className="w-4 h-4 text-[#F5B700] animate-spin absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        )}
        {!fetchingDetails && !isLoading && hasCoordinates && onClearCoordinates && (
          <button
            type="button"
            title="Remover pino do mapa"
            onClick={onClearCoordinates}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#232B3A]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {hasCoordinates && (
        <p className="text-[11px] text-[#10B981] flex items-center gap-1 mt-1">
          <CheckCircle2 className="w-3 h-3 shrink-0" />
          Localização exata vinculada ao Google Maps
        </p>
      )}

      {showDropdown && (
        <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-50 rounded-xl bg-[#151B26] border border-[#232B3A] shadow-2xl overflow-hidden max-h-60 overflow-y-auto">
          {isLoading && (
            <div className="px-3.5 py-2.5 text-xs text-[#94A3B8] flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F5B700]" />
              Buscando no Google Maps...
            </div>
          )}

          {error && !isLoading && (
            <div className="px-3.5 py-2.5 text-xs text-[#F5B700] flex items-center justify-between gap-2">
              <span>Não foi possível carregar sugestões.</span>
              <button
                type="button"
                onClick={retry}
                className="inline-flex items-center gap-1 text-[#F5B700] font-semibold hover:underline shrink-0"
              >
                <RefreshCw className="w-3 h-3" />
                Tentar de novo
              </button>
            </div>
          )}

          {!isLoading &&
            !error &&
            suggestions.map((sug, idx) => {
              const pred = sug.placePrediction;
              if (!pred) return null;
              return (
                <button
                  key={pred.placeId || `${pred.text.text}-${idx}`}
                  type="button"
                  onMouseDown={(ev) => ev.preventDefault()}
                  onClick={() => void handleSelectSuggestion(sug)}
                  className="w-full text-left px-3.5 py-2.5 border-b border-[var(--app-border)] last:border-b-0 hover:bg-[var(--app-surface-hover)] transition-colors flex items-start gap-2.5 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#10B981] mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--app-text)] truncate">
                      {pred.mainText?.text || pred.text.text}
                    </p>
                    {pred.secondaryText?.text && (
                      <p className="text-[11px] text-[var(--app-muted)] truncate">
                        {pred.secondaryText.text}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
        </div>
      )}
    </div>
  );
}
