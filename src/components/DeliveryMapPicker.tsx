import { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Crosshair, Loader2, MapPin, Search, AlertCircle } from 'lucide-react';
import {
  DEFAULT_STORE_CENTER,
  estimateRoadKmFallback,
} from '../lib/shipping';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

export interface PickedLocation {
  lat: number;
  lng: number;
  label?: string;
}

interface DeliveryMapPickerProps {
  mode: 'store' | 'delivery';
  storeCenter?: { lat: number; lng: number } | null;
  value?: PickedLocation | null;
  onChange: (loc: PickedLocation) => void;
  onRouteDistance?: (info: { distanceKm: number; durationMin: number; isFallback: boolean } | null) => void;
  heightClassName?: string;
  placeholder?: string;
}

function isQuotaError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err);
  const lower = text.toLowerCase();
  return (
    lower.includes('resource_exhausted') ||
    lower.includes('over_query_limit') ||
    lower.includes('overquotamaperror') ||
    lower.includes('quota') ||
    text.includes('429')
  );
}

function dispatchQuotaWarning() {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
}

interface AutocompleteBoxProps {
  biasCenter: { lat: number; lng: number };
  placeholder: string;
  onSelectPlace: (loc: PickedLocation) => void;
}

function PlacesSearchInput({ biasCenter, placeholder, onSelectPlace }: AutocompleteBoxProps) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const trimmed = query.trim();
  const biasKey = `${biasCenter.lat.toFixed(3)},${biasCenter.lng.toFixed(3)}`;

  useEffect(() => {
    if (!placesLib || trimmed.length < 3) {
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${biasKey}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      setLoading(true);
      setSearchError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        includedRegionCodes: ['id'],
        language: 'id',
        locationBias: {
          center: { lat: biasCenter.lat, lng: biasCenter.lng },
          radius: 30000,
        },
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          setSuggestions(res.suggestions || []);
          setOpen(true);
          setLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setSuggestions([]);
          setLoading(false);
          if (isQuotaError(err)) {
            dispatchQuotaWarning();
            setSearchError('Kuota pencarian peta sedang penuh. Geser/ketuk peta langsung.');
          } else {
            setSearchError('Tidak dapat memuat saran alamat. Anda bisa mengetuk titik langsung di peta.');
          }
        });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [placesLib, trimmed, biasKey, biasCenter.lat, biasCenter.lng]);

  const handleChoose = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    const prediction = suggestion.placePrediction;
    if (!prediction) return;
    const labelText = prediction.text?.text || '';
    setOpen(false);
    setQuery(labelText);
    setLoading(true);

    try {
      const place = prediction.toPlace();
      await place.fetchFields({ fields: ['location', 'formattedAddress', 'displayName'] });
      sessionTokenRef.current = null;
      if (place.location) {
        onSelectPlace({
          lat: place.location.lat(),
          lng: place.location.lng(),
          label: place.formattedAddress || labelText,
        });
      }
    } catch (err: unknown) {
      if (isQuotaError(err)) {
        dispatchQuotaWarning();
      }
      setSearchError('Gagal mengambil titik lokasi. Silakan ketuk peta langsung.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative">
      <div className="relative">
        <Search className="w-4 h-4 text-[#8E7D74] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => {
            if (suggestions.length > 0) setOpen(true);
          }}
          placeholder={placeholder}
          className="w-full rounded-xl border border-[#E2D6C5] bg-white pl-9 pr-9 py-2.5 text-xs sm:text-sm outline-none focus:border-[#C26D1F]"
        />
        {loading && (
          <Loader2 className="w-4 h-4 text-[#C26D1F] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
        )}
      </div>

      {open && suggestions.length > 0 && (
        <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-[#EAE0D2] rounded-xl shadow-lg overflow-hidden max-h-56 overflow-y-auto">
          {suggestions.map((sug, idx) => {
            const pred = sug.placePrediction;
            if (!pred) return null;
            return (
              <button
                key={`${pred.placeId}-${idx}`}
                type="button"
                onClick={() => handleChoose(sug)}
                className="w-full px-3.5 py-2.5 text-left hover:bg-[#FDFBF7] border-b border-[#F3ECE1] last:border-b-0 flex items-start gap-2.5 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-[#C26D1F] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#231A16] truncate">
                    {pred.mainText?.text || pred.text?.text}
                  </p>
                  {pred.secondaryText?.text && (
                    <p className="text-[11px] text-[#6B5B53] truncate">
                      {pred.secondaryText.text}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {searchError && (
        <p className="text-[11px] text-amber-800 mt-1 flex items-center gap-1">
          <AlertCircle className="w-3 h-3 shrink-0" />
          <span>{searchError}</span>
        </p>
      )}
    </div>
  );
}

interface RouteLayerProps {
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  onRouteResult: (info: { distanceKm: number; durationMin: number; isFallback: boolean } | null) => void;
}

/** Menghitung jarak rute berkendara dengan Routes API modern (Route.computeRoutes) */
function DeliveryRouteLayer({ origin, destination, onRouteResult }: RouteLayerProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;
  } | null>(null);
  const onRouteResultRef = useRef(onRouteResult);

  useEffect(() => {
    onRouteResultRef.current = onRouteResult;
  });

  const originLat = Number(origin.lat.toFixed(5));
  const originLng = Number(origin.lng.toFixed(5));
  const destLat = Number(destination.lat.toFixed(5));
  const destLng = Number(destination.lng.toFixed(5));
  const requestKey = `${originLat},${originLng}->${destLat},${destLng}`;

  useEffect(() => {
    if (!map || !routesLib) return;

    // Abaikan jika jarak origin dan destination nyaris sama
    if (Math.abs(originLat - destLat) < 0.0001 && Math.abs(originLng - destLng) < 0.0001) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      onRouteResultRef.current({ distanceKm: 0.1, durationMin: 1, isFallback: false });
      return;
    }

    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      activePromise = routesLib.Route.computeRoutes({
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      });
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;

        const primary = routes?.[0];
        if (!primary) {
          const fallbackKm = estimateRoadKmFallback(originLat, originLng, destLat, destLng);
          onRouteResultRef.current({ distanceKm: fallbackKm, durationMin: Math.max(5, Math.round(fallbackKm * 3)), isFallback: true });
          return;
        }

        const newLines = primary.createPolylines();
        newLines.forEach((line) => {
          line.setOptions({
            strokeColor: '#C26D1F',
            strokeWeight: 5,
            strokeOpacity: 0.9,
          });
          line.setMap(map);
        });
        polylinesRef.current = newLines;

        if (primary.viewport) {
          map.fitBounds(primary.viewport, 48);
        }

        const km = Math.max(0.1, Math.round(((primary.distanceMeters ?? 0) / 1000) * 10) / 10);
        const mins = Math.max(1, Math.round((primary.durationMillis ?? 0) / 60000));
        onRouteResultRef.current({ distanceKm: km, durationMin: mins, isFallback: false });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;
        if (isQuotaError(err)) {
          dispatchQuotaWarning();
        }
        const fallbackKm = estimateRoadKmFallback(originLat, originLng, destLat, destLng);
        onRouteResultRef.current({
          distanceKm: fallbackKm,
          durationMin: Math.max(5, Math.round(fallbackKm * 3)),
          isFallback: true,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, requestKey, originLat, originLng, destLat, destLng]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function MapCameraSync({ target }: { target: { lat: number; lng: number } | null }) {
  const map = useMap();
  const lastTargetRef = useRef<string>('');
  const key = target ? `${target.lat.toFixed(5)},${target.lng.toFixed(5)}` : '';

  useEffect(() => {
    if (!map || !target || !key || lastTargetRef.current === key) return;
    lastTargetRef.current = key;
    map.panTo(target);
  }, [map, key, target]);

  return null;
}

export function DeliveryMapPicker({
  mode,
  storeCenter,
  value,
  onChange,
  onRouteDistance,
  heightClassName = 'h-64',
  placeholder,
}: DeliveryMapPickerProps) {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [panTarget, setPanTarget] = useState<{ lat: number; lng: number } | null>(null);

  const effectiveStore = storeCenter && Number.isFinite(storeCenter.lat) && Number.isFinite(storeCenter.lng)
    ? storeCenter
    : DEFAULT_STORE_CENTER;

  const initialCenter =
    value && Number.isFinite(value.lat) && Number.isFinite(value.lng)
      ? { lat: value.lat, lng: value.lng }
      : effectiveStore;

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGeoError('Browser ini tidak mendukung fitur lokasi GPS.');
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setPanTarget(next);
        onChange({ ...next, label: value?.label });
        setLocating(false);
      },
      () => {
        setGeoError('Izin lokasi ditolak. Silakan cari alamat atau ketuk titik langsung di peta.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleRouteResult = useCallback(
    (info: { distanceKm: number; durationMin: number; isFallback: boolean } | null) => {
      onRouteDistance?.(info);
    },
    [onRouteDistance]
  );

  if (!MAPS_API_KEY) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
        Peta interaktif belum tersedia saat ini. Silakan gunakan pilihan Zona Ongkir cadangan atau konfirmasi via WhatsApp.
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      language="id"
      region="ID"
      libraries={['marker', 'places', 'routes']}
    >
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1">
            <PlacesSearchInput
              biasCenter={effectiveStore}
              placeholder={
                placeholder ||
                (mode === 'store'
                  ? 'Cari alamat / nama jalan toko Anda...'
                  : 'Cari nama jalan, komplek, atau patokan...')
              }
              onSelectPlace={(loc) => {
                setPanTarget({ lat: loc.lat, lng: loc.lng });
                onChange(loc);
              }}
            />
          </div>
          <button
            type="button"
            disabled={locating}
            onClick={handleLocateMe}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#EAE0D2] bg-white hover:bg-[#F7F1E7] disabled:opacity-60 text-xs font-semibold text-[#231A16] cursor-pointer whitespace-nowrap shrink-0"
          >
            {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C26D1F]" /> : <Crosshair className="w-3.5 h-3.5 text-[#C26D1F]" />}
            Lokasi Saya
          </button>
        </div>

        {geoError && (
          <p className="text-[11px] text-[#9F1239]">{geoError}</p>
        )}

        <div className={`w-full ${heightClassName} rounded-xl overflow-hidden border border-[#EAE0D2] bg-[#F7F1E7] relative`}>
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={initialCenter}
            defaultZoom={mode === 'store' ? 14 : 13}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
            fullscreenControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            onClick={(ev) => {
              const latLng = ev.detail.latLng;
              if (!latLng) return;
              onChange({ lat: latLng.lat, lng: latLng.lng, label: value?.label });
            }}
            style={{ width: '100%', height: '100%' }}
          >
            <MapCameraSync target={panTarget} />

            {/* Pin Lokasi Toko */}
            {mode === 'delivery' && storeCenter && (
              <AdvancedMarker
                position={storeCenter}
                title="Lokasi Toko BuyaNoor"
              >
                <Pin background="#C26D1F" borderColor="#7C3F0A" glyphColor="#FFFFFF" />
              </AdvancedMarker>
            )}

            {/* Pin Pilihan (Toko saat mode=store, Pembeli saat mode=delivery) */}
            {value && Number.isFinite(value.lat) && Number.isFinite(value.lng) && (
              <AdvancedMarker
                position={{ lat: value.lat, lng: value.lng }}
                draggable
                title={mode === 'store' ? 'Titik Lokasi Toko (geser untuk koreksi)' : 'Titik Pengantaran (geser untuk koreksi)'}
                onDragEnd={(ev) => {
                  const pos = ev.latLng;
                  if (!pos) return;
                  onChange({ lat: pos.lat(), lng: pos.lng(), label: value?.label });
                }}
              >
                <Pin
                  background={mode === 'store' ? '#C26D1F' : '#BE123C'}
                  borderColor={mode === 'store' ? '#7C3F0A' : '#881337'}
                  glyphColor="#FFFFFF"
                />
              </AdvancedMarker>
            )}

            {/* Rute & Jarak Otomatis saat mode=delivery */}
            {mode === 'delivery' && storeCenter && value && Number.isFinite(value.lat) && Number.isFinite(value.lng) && (
              <DeliveryRouteLayer
                origin={storeCenter}
                destination={{ lat: value.lat, lng: value.lng }}
                onRouteResult={handleRouteResult}
              />
            )}
          </GoogleMap>
        </div>

        <p className="text-[11px] text-[#6B5B53]">
          {mode === 'store'
            ? 'Ketuk atau geser pin oranye tepat di titik dapur/toko Anda.'
            : 'Ketuk atau geser pin merah muda tepat di rumah/titik terima pesanan untuk menghitung jarak & ongkir otomatis.'}
        </p>
      </div>
    </APIProvider>
  );
}
