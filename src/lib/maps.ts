export const GOOGLE_MAPS_API_KEY = (
  import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
).trim();

export const DEFAULT_MAP_ID = 'DEMO_MAP_ID';

export const GMP_ATTRIBUTION_IDS: string[] = ['gmp_mcp_codeassist_v1_aistudio'];

export const BRAZIL_DEFAULT_CENTER: google.maps.LatLngLiteral = {
  lat: -23.55052,
  lng: -46.633308,
};

/**
 * Tier 2 quota detection for async Places & Routes SDK promises/REST payloads.
 * Never treats empty results (0 places / no route) as quota exhaustion.
 */
export function isMapsQuotaError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    const status = String(obj.status || obj.code || '');
    if (
      status === '429' ||
      status === 'RESOURCE_EXHAUSTED' ||
      status === 'OVER_QUERY_LIMIT'
    ) {
      return true;
    }
  }
  const text = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  return (
    text.includes('429') ||
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('OverQuotaMapError') ||
    text.includes('QuotaExceededError')
  );
}

export function reportMapsQuotaIfNeeded(err: unknown): boolean {
  if (isMapsQuotaError(err)) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

export function buildGoogleMapsSearchUrl(params: {
  query?: string;
  placeId?: string;
  lat?: number;
  lng?: number;
}): string {
  const q = (params.query || '').trim();
  const baseQuery =
    q ||
    (typeof params.lat === 'number' && typeof params.lng === 'number'
      ? `${params.lat},${params.lng}`
      : 'Brasil');
  const search = new URLSearchParams({
    api: '1',
    query: baseQuery,
  });
  if (params.placeId) {
    search.set('query_place_id', params.placeId);
  }
  return `https://www.google.com/maps/search/?${search.toString()}`;
}

