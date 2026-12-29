import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Loader2, MapPin, Search, X } from 'lucide-react';

const CACHE_KEY = 'aurafut_br_cities_v1';
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const BRAZIL_UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

const FALLBACK_CITIES: string[] = [
  'Aracaju - SE',
  'Barueri - SP',
  'Bauru - SP',
  'Belém - PA',
  'Belo Horizonte - MG',
  'Blumenau - SC',
  'Boa Vista - RR',
  'Brasília - DF',
  'Campina Grande - PB',
  'Campinas - SP',
  'Campo Grande - MS',
  'Campos dos Goytacazes - RJ',
  'Canoas - RS',
  'Carapicuíba - SP',
  'Cariacica - ES',
  'Cascavel - PR',
  'Caxias do Sul - RS',
  'Contagem - MG',
  'Cuiabá - MT',
  'Curitiba - PR',
  'Diadema - SP',
  'Duque de Caxias - RJ',
  'Feira de Santana - BA',
  'Florianópolis - SC',
  'Fortaleza - CE',
  'Franca - SP',
  'Goiânia - GO',
  'Guarulhos - SP',
  'Itaquaquecetuba - SP',
  'Jaboatão dos Guararapes - PE',
  'João Pessoa - PB',
  'Joinville - SC',
  'Juiz de Fora - MG',
  'Jundiaí - SP',
  'Londrina - PR',
  'Macapá - AP',
  'Maceió - AL',
  'Manaus - AM',
  'Maringá - PR',
  'Mauá - SP',
  'Mogi das Cruzes - SP',
  'Montes Claros - MG',
  'Natal - RN',
  'Niterói - RJ',
  'Nova Iguaçu - RJ',
  'Osasco - SP',
  'Palmas - TO',
  'Pelotas - RS',
  'Petrolina - PE',
  'Piracicaba - SP',
  'Ponta Grossa - PR',
  'Porto Alegre - RS',
  'Porto Velho - RO',
  'Praia Grande - SP',
  'Recife - PE',
  'Ribeirão Preto - SP',
  'Rio Branco - AC',
  'Rio de Janeiro - RJ',
  'Salvador - BA',
  'Santa Maria - RS',
  'Santarém - PA',
  'Santo André - SP',
  'Santos - SP',
  'São Bernardo do Campo - SP',
  'São Gonçalo - RJ',
  'São José do Rio Preto - SP',
  'São José dos Campos - SP',
  'São Luís - MA',
  'São Paulo - SP',
  'Serra - ES',
  'Sorocaba - SP',
  'Taboão da Serra - SP',
  'Teresina - PI',
  'Uberaba - MG',
  'Uberlândia - MG',
  'Vila Velha - ES',
  'Vitória - ES',
  'Vitória da Conquista - BA',
];

let memoryCitiesCache: string[] | null = null;
let inflightCitiesPromise: Promise<string[]> | null = null;

interface IbgeMunicipioRaw {
  nome?: string;
  microrregiao?: {
    mesorregiao?: {
      UF?: { sigla?: string };
    } | null;
  } | null;
  'regiao-imediata'?: {
    'regiao-intermediaria'?: {
      UF?: { sigla?: string };
    } | null;
  } | null;
}

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

async function loadAllBrazilCities(): Promise<string[]> {
  if (memoryCitiesCache && memoryCitiesCache.length > 100) {
    return memoryCitiesCache;
  }

  try {
    const cachedRaw = localStorage.getItem(CACHE_KEY);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as { ts?: number; cities?: string[] };
      if (
        parsed?.ts &&
        Date.now() - parsed.ts < CACHE_TTL_MS &&
        Array.isArray(parsed.cities) &&
        parsed.cities.length > 100
      ) {
        memoryCitiesCache = parsed.cities;
        return parsed.cities;
      }
    }
  } catch {
    // Ignore storage errors
  }

  if (!inflightCitiesPromise) {
    inflightCitiesPromise = fetch(
      'https://servicodados.ibge.gov.br/api/v1/localidades/municipios?orderBy=nome'
    )
      .then(async (res) => {
        if (!res.ok) throw new Error('IBGE API error');
        const list = (await res.json()) as IbgeMunicipioRaw[];
        const formatted: string[] = [];
        for (const item of list) {
          const name = typeof item.nome === 'string' ? item.nome.trim() : '';
          const uf =
            item['regiao-imediata']?.['regiao-intermediaria']?.UF?.sigla ||
            item.microrregiao?.mesorregiao?.UF?.sigla ||
            '';
          if (name && uf) {
            formatted.push(`${name} - ${uf}`);
          } else if (name) {
            formatted.push(name);
          }
        }
        const unique = Array.from(new Set(formatted));
        if (unique.length > 100) {
          memoryCitiesCache = unique;
          try {
            localStorage.setItem(
              CACHE_KEY,
              JSON.stringify({ ts: Date.now(), cities: unique })
            );
          } catch {
            // Ignore quota errors
          }
          return unique;
        }
        return FALLBACK_CITIES;
      })
      .catch(() => FALLBACK_CITIES)
      .finally(() => {
        inflightCitiesPromise = null;
      });
  }

  return inflightCitiesPromise;
}

interface BrazilCityPickerProps {
  value: string;
  onChange: (nextCity: string) => void;
  placeholder?: string;
  maxLength?: number;
  required?: boolean;
  inputClassName?: string;
}

export function BrazilCityPicker({
  value,
  onChange,
  placeholder = 'Digite ou filtre sua cidade no Brasil...',
  maxLength = 60,
  required = false,
  inputClassName,
}: BrazilCityPickerProps) {
  const [cities, setCities] = useState<string[]>(() => memoryCitiesCache || FALLBACK_CITIES);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [ufFilter, setUfFilter] = useState<string>('ALL');
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    if (!memoryCitiesCache || memoryCitiesCache.length <= 100) {
      setLoading(true);
      loadAllBrazilCities()
        .then((loaded) => {
          if (active) setCities(loaded);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredCities = useMemo(() => {
    const q = normalizeSearch(value);
    const matches: string[] = [];
    for (const c of cities) {
      if (ufFilter !== 'ALL' && !c.endsWith(` - ${ufFilter}`)) {
        continue;
      }
      if (!q) {
        matches.push(c);
      } else {
        const norm = normalizeSearch(c);
        if (norm.includes(q)) {
          matches.push(c);
        }
      }
      if (matches.length >= 60) break;
    }

    if (q) {
      matches.sort((a, b) => {
        const na = normalizeSearch(a);
        const nb = normalizeSearch(b);
        const aStarts = na.startsWith(q) ? 0 : 1;
        const bStarts = nb.startsWith(q) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.localeCompare(b, 'pt-BR');
      });
    }
    return matches;
  }, [cities, ufFilter, value]);

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <MapPin className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          required={required}
          maxLength={maxLength}
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            if (!open) setOpen(true);
          }}
          placeholder={placeholder}
          className={
            inputClassName ||
            'w-full min-h-[44px] pl-9 pr-16 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-base sm:text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]'
          }
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(true);
              }}
              aria-label="Limpar cidade"
              className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label="Abrir filtro de cidades do Brasil"
            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F5B700]"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F5B700]" />
            ) : (
              <ChevronDown
                className={`w-4 h-4 transition-transform ${open ? 'rotate-180 text-[#F5B700]' : ''}`}
              />
            )}
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute z-40 left-0 right-0 mt-1.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] shadow-2xl overflow-hidden">
          {/* State UF Filter Header */}
          <div className="px-3 py-2 bg-[#151B26] border-b border-[#232B3A] flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#94A3B8] flex items-center gap-1.5 truncate">
              <Search className="w-3 h-3 text-[#F5B700] shrink-0" />
              {cities.length > 500
                ? `${cities.length.toLocaleString('pt-BR')} cidades do Brasil`
                : 'Cidades do Brasil (ou digite livremente)'}
            </span>
            <select
              value={ufFilter}
              onChange={(e) => setUfFilter(e.target.value)}
              aria-label="Filtrar por estado"
              className="h-7 px-2 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-[11px] font-bold text-[#F5B700] focus:outline-none focus:border-[#F5B700]"
            >
              <option value="ALL">Todos UF</option>
              {BRAZIL_UFS.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </select>
          </div>

          {/* Matching Cities List */}
          <div className="max-h-52 overflow-y-auto divide-y divide-[var(--app-border)]/60">
            {filteredCities.length > 0 ? (
              filteredCities.map((cityLabel) => (
                <button
                  key={cityLabel}
                  type="button"
                  onClick={() => {
                    onChange(cityLabel.slice(0, maxLength));
                    setOpen(false);
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs text-[var(--app-text)] hover:bg-[var(--app-surface-hover)] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <span className="truncate">{cityLabel}</span>
                  {value.trim().toLowerCase() === cityLabel.toLowerCase() && (
                    <span className="text-[11px] font-bold text-[#10B981]">Selecionada</span>
                  )}
                </button>
              ))
            ) : (
              <div className="px-3.5 py-3 text-xs text-[#94A3B8] space-y-1">
                <p>Nenhuma cidade listada com esse termo.</p>
                {value.trim().length >= 2 && (
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="text-[#F5B700] font-semibold hover:underline"
                  >
                    Usar &ldquo;{value.trim()}&rdquo; assim mesmo
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
