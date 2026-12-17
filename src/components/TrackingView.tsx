import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Compass,
  Crosshair,
  Flag,
  Info,
  LocateFixed,
  MapPin,
  Maximize2,
  Navigation,
  Pause,
  Play,
  Route as RouteIcon,
  Search,
  Truck,
} from 'lucide-react';
import type { TripHistoryEntry, VehicleTrackingState } from '../types/svms';
import { formatShortDate } from '../utils/fleetMetrics';
import { SemanticStatus } from './StatusText';

interface LatLngPoint {
  lat: number;
  lng: number;
}

interface LatLngLike {
  lat: number | (() => number);
  lng: number | (() => number);
}

interface ComputedRouteInfo {
  distanceKm: string;
  durationMin: string;
  path: LatLngPoint[];
}

export interface TrackingLocationUpdate {
  lat?: number;
  lng?: number;
  lastLocationName?: string;
  address?: string;
  destinationName?: string;
  destinationLatLng?: LatLngPoint;
}

interface TrackingViewProps {
  initialTracking: VehicleTrackingState[];
  trips: TripHistoryEntry[];
  darkMode: boolean;
  initialSelectedVehicleId?: string | null;
  onUpdateTracking?: (vehicleId: string, payload: TrackingLocationUpdate) => Promise<void>;
}

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';
const INDIA_CORRIDOR_CENTER: LatLngPoint = { lat: 19.045, lng: 72.925 };
const MAP_LIBRARIES: ('marker' | 'routes' | 'places')[] = ['marker', 'routes', 'places'];

function extractLatLng(pt: LatLngLike | null | undefined): LatLngPoint | null {
  if (!pt) return null;
  const lat = typeof pt.lat === 'function' ? pt.lat() : Number(pt.lat);
  const lng = typeof pt.lng === 'function' ? pt.lng() : Number(pt.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function checkQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

interface SuggestionItem {
  placeId: string;
  label: string;
  toPlace: () => {
    fetchFields: (opts: { fields: string[] }) => Promise<unknown>;
    location?: LatLngLike | null;
    formattedAddress?: string | null;
    displayName?: string | null;
  };
}

function useIndianPlaceSuggestions(inputValue: string) {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef = useRef<unknown>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const trimmed = inputValue.trim();

  useEffect(() => {
    if (!placesLib) return;

    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::in::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      setIsLoading(true);
      setError(null);

      (AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        includedRegionCodes: ['in'],
        language: 'en',
        region: 'IN',
        sessionToken: sessionTokenRef.current as never,
      }) as Promise<{
        suggestions?: Array<{
          placePrediction?: {
            placeId?: string;
            text: { text: string };
            toPlace: () => unknown;
          } | null;
        }>;
      }>)
        .then((res) => {
          if (cancelled) return;
          completed = true;
          const items: SuggestionItem[] = (res.suggestions || [])
            .filter((s) => Boolean(s.placePrediction))
            .map((s) => {
              const pred = s.placePrediction!;
              return {
                placeId: pred.placeId || pred.text.text,
                label: pred.text.text,
                toPlace: () => pred.toPlace() as ReturnType<SuggestionItem['toPlace']>,
              };
            });
          setSuggestions(items);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          checkQuotaError(err);
          setSuggestions([]);
          setIsLoading(false);
          setError('Unable to load Google Places suggestions.');
        });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed) {
        if (lastFetchedKeyRef.current === requestKey) {
          lastFetchedKeyRef.current = null;
        }
        setIsLoading(false);
      }
    };
  }, [placesLib, trimmed, retryCount]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setError(null);
    setSuggestions([]);
    setIsLoading(false);
  }, []);

  return { suggestions, isLoading, error, retry, resetSession };
}

function VehiclePinMarker({
  vehicle,
  isSelected,
  infoOpen,
  onSelect,
  onCloseInfo,
}: {
  vehicle: VehicleTrackingState;
  isSelected: boolean;
  infoOpen: boolean;
  onSelect: (v: VehicleTrackingState) => void;
  onCloseInfo: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  const statusColor =
    vehicle.movementStatus === 'Moving'
      ? '#06B6D4'
      : vehicle.movementStatus === 'Idling'
        ? '#D97706'
        : vehicle.movementStatus === 'In Service'
          ? '#DC2626'
          : '#64748B';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: vehicle.lat, lng: vehicle.lng }}
        onClick={() => onSelect(vehicle)}
        title={`${vehicle.registrationNumber} · ${vehicle.vehicleName}`}
        zIndex={isSelected ? 50 : 10}
      >
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border shadow-md transition-transform cursor-pointer ${
            isSelected
              ? 'bg-[#081021] text-white border-cyan-400 scale-110'
              : 'bg-white text-slate-900 border-slate-300 hover:scale-105'
          }`}
        >
          <span
            className="h-2.5 w-2.5 rounded-full shrink-0"
            style={{ backgroundColor: statusColor }}
          />
          <span className="font-mono text-[11px] font-bold whitespace-nowrap">
            {vehicle.registrationNumber}
          </span>
        </div>
      </AdvancedMarker>

      {infoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={270} onCloseClick={onCloseInfo}>
          <div className="p-1 text-slate-900 space-y-1">
            <p className="font-mono text-xs font-bold text-cyan-800">
              {vehicle.registrationNumber}
            </p>
            <p className="text-sm font-bold text-slate-900">{vehicle.vehicleName}</p>
            <p className="text-xs text-slate-600">{vehicle.address}</p>
            <div className="pt-1 flex items-center justify-between text-[11px] font-mono text-slate-700 border-t border-slate-200">
              <span>{vehicle.movementStatus}</span>
              <span>{vehicle.speedKmh} km/h</span>
              <span>{vehicle.driverName}</span>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function DestinationPinMarker({
  selected,
  routeInfo,
}: {
  selected: VehicleTrackingState;
  routeInfo: ComputedRouteInfo | null;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={selected.destinationLatLng}
        onClick={() => setOpen((v) => !v)}
        title={`Destination: ${selected.destinationName}`}
        zIndex={35}
      >
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-emerald-400 bg-emerald-700 text-white shadow-md cursor-pointer">
          <Flag className="h-3 w-3 shrink-0" />
          <span className="text-[11px] font-semibold whitespace-nowrap max-w-[140px] truncate">
            {selected.destinationName}
          </span>
        </div>
      </AdvancedMarker>

      {open && marker && (
        <InfoWindow anchor={marker} maxWidth={250} onCloseClick={() => setOpen(false)}>
          <div className="p-1 text-slate-900 space-y-1">
            <p className="text-[10px] font-mono font-bold uppercase text-emerald-700">
              Active Route Destination
            </p>
            <p className="text-xs font-bold text-slate-900">{selected.destinationName}</p>
            <p className="font-mono text-[11px] text-slate-600">
              {selected.destinationLatLng.lat.toFixed(4)}, {selected.destinationLatLng.lng.toFixed(4)}
            </p>
            {routeInfo && (
              <p className="pt-1 border-t border-slate-200 font-mono text-[11px] font-semibold text-cyan-800">
                {routeInfo.distanceKm} km · ~{routeInfo.durationMin} min drive
              </p>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function FleetMapController({
  selected,
  routePath,
  fitTrigger,
  fitMode,
  fleetPoints,
}: {
  selected: VehicleTrackingState | undefined;
  routePath: LatLngPoint[];
  fitTrigger: number;
  fitMode: 'route' | 'fleet';
  fleetPoints: VehicleTrackingState[];
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const coreLib = useMapsLibrary('core');
  const polylineRef = useRef<{ setMap: (m: unknown) => void } | null>(null);
  const lastFittedVehicleKeyRef = useRef<string | null>(null);
  const lastFitTriggerRef = useRef<number>(0);

  // Draw active road polyline cleanly using useRef
  useEffect(() => {
    if (!map || !mapsLib?.Polyline) return;
    if (polylineRef.current) {
      polylineRef.current.setMap(null);
      polylineRef.current = null;
    }
    if (routePath.length > 1) {
      polylineRef.current = new mapsLib.Polyline({
        path: routePath,
        geodesic: true,
        strokeColor: '#06B6D4',
        strokeOpacity: 0.92,
        strokeWeight: 4,
        map,
      });
    }
    return () => {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
    };
  }, [map, mapsLib, routePath]);

  // Fit bounds on vehicle selection change or explicit Fit Route / Fit Fleet button click
  const selectedId = selected?.vehicleId || '';
  const selectedDestLat = selected?.destinationLatLng.lat ?? 0;
  const selectedDestLng = selected?.destinationLatLng.lng ?? 0;

  useEffect(() => {
    if (!map || !coreLib?.LatLngBounds) return;

    const explicitFit = fitTrigger !== lastFitTriggerRef.current;
    const vehicleSelectionKey = `${selectedId}:${selectedDestLat.toFixed(4)},${selectedDestLng.toFixed(4)}`;
    const vehicleChanged = lastFittedVehicleKeyRef.current !== vehicleSelectionKey;

    if (!explicitFit && !vehicleChanged) return;

    lastFitTriggerRef.current = fitTrigger;
    lastFittedVehicleKeyRef.current = vehicleSelectionKey;

    const bounds = new coreLib.LatLngBounds();

    if (explicitFit && fitMode === 'fleet') {
      fleetPoints.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, { top: 55, right: 55, bottom: 55, left: 55 });
      }
      return;
    }

    if (selected) {
      bounds.extend({ lat: selected.lat, lng: selected.lng });
      bounds.extend({ lat: selectedDestLat, lng: selectedDestLng });
      routePath.forEach((pt) => bounds.extend(pt));
      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, { top: 55, right: 55, bottom: 55, left: 55 });
      }
    }
  }, [
    map,
    coreLib,
    selectedId,
    selectedDestLat,
    selectedDestLng,
    fitTrigger,
    fitMode,
    fleetPoints,
    selected,
    routePath,
  ]);

  return null;
}

function FleetGoogleMapInner({
  fleetPoints,
  baseSelected,
  selected,
  infoOpenId,
  onSelect,
  onCloseInfo,
  darkMode,
  computedRoutesMap,
  onRouteComputed,
  onUpdateTracking,
}: {
  fleetPoints: VehicleTrackingState[];
  baseSelected: VehicleTrackingState | undefined;
  selected: VehicleTrackingState | undefined;
  infoOpenId: string | null;
  onSelect: (v: VehicleTrackingState) => void;
  onCloseInfo: () => void;
  darkMode: boolean;
  computedRoutesMap: Record<string, ComputedRouteInfo>;
  onRouteComputed: (vehicleId: string, info: ComputedRouteInfo) => void;
  onUpdateTracking?: (vehicleId: string, payload: TrackingLocationUpdate) => Promise<void>;
}) {
  const loadingStatus = useApiLoadingStatus();
  const routesLib = useMapsLibrary('routes');
  const placesLib = useMapsLibrary('places');

  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [fitMode, setFitMode] = useState<'route' | 'fleet'>('route');

  // StrictMode-safe refs & session cache for auto Route.computeRoutes
  const routeCacheRef = useRef<Record<string, ComputedRouteInfo>>({});
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ReturnType<NonNullable<typeof routesLib>['Route']['computeRoutes']>;
  } | null>(null);
  const onRouteComputedRef = useRef(onRouteComputed);
  useEffect(() => {
    onRouteComputedRef.current = onRouteComputed;
  });

  // Google Places search input state
  const [placeTarget, setPlaceTarget] = useState<'origin' | 'destination'>('origin');
  const [placeQuery, setPlaceQuery] = useState('');
  const [updatingPlace, setUpdatingPlace] = useState(false);
  const [placeFeedback, setPlaceFeedback] = useState<string | null>(null);

  const {
    suggestions,
    isLoading: suggestionsLoading,
    error: suggestionsError,
    retry: retrySuggestions,
    resetSession,
  } = useIndianPlaceSuggestions(placeQuery);

  // Automatically compute real Google Maps road route whenever the selected vehicle's origin or destination changes
  const baseVehicleId = baseSelected?.vehicleId || '';
  const originLat = baseSelected?.lat ?? 0;
  const originLng = baseSelected?.lng ?? 0;
  const destLat = baseSelected?.destinationLatLng.lat ?? 0;
  const destLng = baseSelected?.destinationLatLng.lng ?? 0;

  useEffect(() => {
    if (!routesLib || !baseVehicleId) return;

    const requestKey = `${baseVehicleId}:${originLat.toFixed(5)},${originLng.toFixed(5)}->${destLat.toFixed(5)},${destLng.toFixed(5)}`;
    const cached = routeCacheRef.current[requestKey];
    if (cached) {
      setRouteError(null);
      setRouteLoading(false);
      onRouteComputedRef.current(baseVehicleId, cached);
      return;
    }

    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ReturnType<typeof routesLib.Route.computeRoutes>;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      activePromise = routesLib.Route.computeRoutes({
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      });
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    setRouteLoading(true);
    setRouteError(null);

    (activePromise as Promise<{
      routes?: Array<{
        path?: LatLngLike[];
        distanceMeters?: number;
        durationMillis?: number;
      }>;
    }>)
      .then((response) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        setRouteLoading(false);

        const firstRoute = response.routes?.[0];
        if (!firstRoute) {
          setRouteError('No drivable road route found; showing corridor path.');
          return;
        }

        const pathPts: LatLngPoint[] = (firstRoute.path || [])
          .map((p: LatLngLike) => extractLatLng(p))
          .filter((p): p is LatLngPoint => Boolean(p));

        if (pathPts.length < 2) {
          setRouteError('Showing corridor fallback waypoints.');
          return;
        }

        const info: ComputedRouteInfo = {
          distanceKm: ((firstRoute.distanceMeters || 0) / 1000).toFixed(1),
          durationMin: String(Math.max(1, Math.round((firstRoute.durationMillis || 0) / 60000))),
          path: pathPts,
        };
        routeCacheRef.current[requestKey] = info;
        onRouteComputedRef.current(baseVehicleId, info);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        setRouteLoading(false);
        checkQuotaError(err);
        setRouteError('Showing verified road corridor waypoints.');
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, baseVehicleId, originLat, originLng, destLat, destLng]);

  const handleSelectSuggestion = async (item: SuggestionItem) => {
    if (!selected || !onUpdateTracking) return;
    setUpdatingPlace(true);
    setPlaceFeedback(null);
    try {
      const place = item.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location'],
      });
      const coords = extractLatLng(place.location);
      if (!coords) {
        setPlaceFeedback('Selected place has no map coordinates.');
        return;
      }
      const name = place.displayName || item.label.split(',')[0] || item.label;
      const addr = place.formattedAddress || item.label;

      if (placeTarget === 'origin') {
        await onUpdateTracking(selected.vehicleId, {
          lat: coords.lat,
          lng: coords.lng,
          lastLocationName: name,
          address: addr,
        });
      } else {
        await onUpdateTracking(selected.vehicleId, {
          destinationName: name,
          destinationLatLng: coords,
        });
      }

      setPlaceQuery('');
      resetSession();
      setFitMode('route');
      setFitTrigger((c) => c + 1);
    } catch (err: unknown) {
      checkQuotaError(err);
      setPlaceFeedback('Unable to fetch coordinates from Google Places.');
    } finally {
      setUpdatingPlace(false);
    }
  };

  const handleSnapPinToPlace = async () => {
    if (!selected || !placesLib || !onUpdateTracking) return;
    setUpdatingPlace(true);
    setPlaceFeedback(null);
    try {
      const { places } = await placesLib.Place.searchByText({
        textQuery: `${selected.address}, Maharashtra, India`,
        fields: ['displayName', 'formattedAddress', 'location'],
        region: 'IN',
        maxResultCount: 1,
      });
      const top = places?.[0];
      const coords = extractLatLng(top?.location as LatLngLike | null | undefined);
      if (!top || !coords) {
        setPlaceFeedback('No closer Google Place match found for this address.');
        return;
      }
      await onUpdateTracking(selected.vehicleId, {
        lat: coords.lat,
        lng: coords.lng,
        lastLocationName: (top.displayName as string) || selected.lastLocationName,
        address: (top.formattedAddress as string) || selected.address,
      });
      setPlaceFeedback('Pin snapped to verified Google Place coordinates.');
      setFitMode('route');
      setFitTrigger((c) => c + 1);
    } catch (err: unknown) {
      checkQuotaError(err);
      setPlaceFeedback('Google Places verification unavailable right now.');
    } finally {
      setUpdatingPlace(false);
    }
  };

  if (
    loadingStatus === APILoadingStatus.FAILED ||
    loadingStatus === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div className="h-[460px] lg:h-[520px] flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-900 p-6 text-center">
        <MapPin className="h-8 w-8 text-amber-600 mb-3" />
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Google Maps could not be initialized
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md">
          Please check network connectivity or API key restrictions. Vehicle coordinates remain listed in the fleet sidebar.
        </p>
      </div>
    );
  }

  const activeRouteInfo = selected ? computedRoutesMap[selected.vehicleId] || null : null;
  const activePath = activeRouteInfo?.path || selected?.routeCoordinates || [];

  return (
    <div className="relative w-full">
      {/* Map Viewport Controls Bar */}
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-white">
            {selected ? `${selected.registrationNumber} → ${selected.destinationName}` : 'Fleet Map'}
          </span>
          {routeLoading ? (
            <span className="font-mono text-[11px] text-cyan-700 dark:text-cyan-400">
              Snapping to roads...
            </span>
          ) : activeRouteInfo ? (
            <span className="font-mono text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 tabular-nums">
              · {activeRouteInfo.distanceKm} km (~{activeRouteInfo.durationMin} min via Roads)
            </span>
          ) : routeError ? (
            <span className="text-[11px] text-amber-700 dark:text-amber-400">· {routeError}</span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setFitMode('route');
              setFitTrigger((c) => c + 1);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500 transition-colors"
          >
            <LocateFixed className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
            Fit Route
          </button>
          <button
            type="button"
            onClick={() => {
              setFitMode('fleet');
              setFitTrigger((c) => c + 1);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500 transition-colors"
          >
            <Maximize2 className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
            All Fleet
          </button>
        </div>
      </div>

      {/* Map Canvas */}
      <div className="w-full h-[440px] lg:h-[490px]">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={selected ? { lat: selected.lat, lng: selected.lng } : INDIA_CORRIDOR_CENTER}
          defaultZoom={11}
          gestureHandling="greedy"
          colorScheme={darkMode ? 'DARK' : 'LIGHT'}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
        >
          <FleetMapController
            selected={selected}
            routePath={activePath}
            fitTrigger={fitTrigger}
            fitMode={fitMode}
            fleetPoints={fleetPoints}
          />
          {fleetPoints.map((v) => (
            <VehiclePinMarker
              key={v.vehicleId}
              vehicle={v}
              isSelected={selected?.vehicleId === v.vehicleId}
              infoOpen={infoOpenId === v.vehicleId}
              onSelect={onSelect}
              onCloseInfo={onCloseInfo}
            />
          ))}
          {selected && (
            <DestinationPinMarker selected={selected} routeInfo={activeRouteInfo} />
          )}
        </GoogleMap>
      </div>

      {/* Google Places Location Correction / Destination Setter Bar */}
      {selected && (
        <div className="px-4 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
              <Crosshair className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <span>Correct Pin or Destination via Google Places ({selected.registrationNumber})</span>
            </div>

            {onUpdateTracking && (
              <button
                type="button"
                disabled={!placesLib || updatingPlace}
                onClick={handleSnapPinToPlace}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B162C] dark:bg-cyan-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 transition-colors disabled:opacity-50 whitespace-nowrap self-start sm:self-auto"
              >
                <MapPin className="h-3.5 w-3.5 text-cyan-400 dark:text-white" />
                {updatingPlace ? 'Verifying...' : 'Snap Current Pin to Google Place'}
              </button>
            )}
          </div>

          {onUpdateTracking && (
            <div className="relative flex flex-col sm:flex-row gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 shrink-0">
                <button
                  type="button"
                  onClick={() => setPlaceTarget('origin')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    placeTarget === 'origin'
                      ? 'bg-[#0B162C] dark:bg-cyan-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Vehicle Pin
                </button>
                <button
                  type="button"
                  onClick={() => setPlaceTarget('destination')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    placeTarget === 'destination'
                      ? 'bg-[#0B162C] dark:bg-cyan-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Destination
                </button>
              </div>

              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={placeQuery}
                  onChange={(e) => setPlaceQuery(e.target.value)}
                  disabled={!placesLib || updatingPlace}
                  placeholder={
                    placeTarget === 'origin'
                      ? 'Search exact Mumbai / India location for vehicle pin...'
                      : 'Search exact destination landmark or hub on Google Maps...'
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-cyan-500 disabled:opacity-60"
                />

                {suggestions.length > 0 && (
                  <ul className="absolute left-0 right-0 bottom-full mb-1.5 max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D182D] shadow-xl z-40 divide-y divide-slate-100 dark:divide-slate-800">
                    {suggestions.map((s) => (
                      <li key={s.placeId}>
                        <button
                          type="button"
                          onClick={() => void handleSelectSuggestion(s)}
                          className="w-full text-left px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-100 hover:bg-cyan-50 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <MapPin className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                          <span className="truncate">{s.label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {(suggestionsLoading || suggestionsError || placeFeedback) && (
            <div className="flex items-center justify-between text-[11px]">
              {suggestionsLoading && (
                <span className="text-slate-500 dark:text-slate-400">
                  Searching Google Places India...
                </span>
              )}
              {suggestionsError && (
                <span className="text-amber-700 dark:text-amber-400">
                  {suggestionsError}{' '}
                  <button
                    type="button"
                    onClick={retrySuggestions}
                    className="underline font-semibold ml-1"
                  >
                    Retry
                  </button>
                </span>
              )}
              {placeFeedback && !suggestionsError && (
                <span className="text-cyan-700 dark:text-cyan-300 font-medium">{placeFeedback}</span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function TrackingView({
  initialTracking,
  trips,
  darkMode,
  initialSelectedVehicleId,
  onUpdateTracking,
}: TrackingViewProps) {
  const [fleetPoints, setFleetPoints] = useState<VehicleTrackingState[]>(initialTracking);
  const [selectedId, setSelectedId] = useState<string>(
    initialSelectedVehicleId || initialTracking[0]?.vehicleId || ''
  );
  const [infoOpenId, setInfoOpenId] = useState<string | null>(
    initialSelectedVehicleId || initialTracking[0]?.vehicleId || null
  );
  const [simulating, setSimulating] = useState(false);
  const [computedRoutesMap, setComputedRoutesMap] = useState<Record<string, ComputedRouteInfo>>({});
  const simStepRef = useRef<Record<string, number>>({});

  useEffect(() => {
    setFleetPoints(initialTracking);
    simStepRef.current = {};
  }, [initialTracking]);

  useEffect(() => {
    if (initialSelectedVehicleId) {
      setSelectedId(initialSelectedVehicleId);
      setInfoOpenId(initialSelectedVehicleId);
    }
  }, [initialSelectedVehicleId]);

  const handleRouteComputed = useCallback((vehicleId: string, info: ComputedRouteInfo) => {
    setComputedRoutesMap((prev) => ({
      ...prev,
      [vehicleId]: info,
    }));
  }, []);

  // Step moving vehicles along real computed Google Maps road vertices (never across water/buildings)
  useEffect(() => {
    if (!simulating) return;
    const timer = window.setInterval(() => {
      setFleetPoints((prev) =>
        prev.map((item) => {
          if (item.movementStatus !== 'Moving') return item;
          const roadPath = computedRoutesMap[item.vehicleId]?.path || item.routeCoordinates || [];
          if (roadPath.length < 2) return item;

          const currentStep = simStepRef.current[item.vehicleId] ?? 0;
          const stride = Math.max(1, Math.floor(roadPath.length / 18));
          const nextIdx = currentStep + stride >= roadPath.length ? 0 : currentStep + stride;
          simStepRef.current[item.vehicleId] = nextIdx;
          const pt = roadPath[nextIdx];

          return {
            ...item,
            lat: Number(pt.lat.toFixed(5)),
            lng: Number(pt.lng.toFixed(5)),
            speedKmh: Math.max(
              32,
              Math.min(68, item.speedKmh + (Math.random() > 0.5 ? 2 : -2))
            ),
            lastUpdatedAt: new Date().toISOString(),
          };
        })
      );
    }, 1600);
    return () => window.clearInterval(timer);
  }, [simulating, computedRoutesMap]);

  const baseSelected =
    initialTracking.find((f) => f.vehicleId === selectedId) || initialTracking[0];
  const selected = fleetPoints.find((f) => f.vehicleId === selectedId) || fleetPoints[0];
  const selectedTrips = trips.filter((t) => t.vehicleId === selected?.vehicleId);
  const selectedRouteInfo = selected ? computedRoutesMap[selected.vehicleId] || null : null;

  const movementTone = (status: VehicleTrackingState['movementStatus']) => {
    if (status === 'Moving') return 'good';
    if (status === 'Idling') return 'warning';
    if (status === 'In Service') return 'critical';
    return 'neutral';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Google Maps Fleet Tracking
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Verified Mumbai &amp; Navi Mumbai hub coordinates, road-snapped Routes API paths, and Google Places pin updates.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSimulating((s) => !s)}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            simulating
              ? 'bg-cyan-600 text-white hover:bg-cyan-700'
              : 'bg-[#0B162C] dark:bg-cyan-600 text-white hover:bg-slate-800 dark:hover:bg-cyan-500'
          }`}
        >
          {simulating ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 text-cyan-400 dark:text-white" />}
          {simulating ? 'Pause Telemetry Simulation' : 'Simulate Road Movement'}
        </button>
      </div>

      {/* Explicit Simulated Telemetry Disclosure Banner */}
      <div className="rounded-xl border border-cyan-200 dark:border-cyan-900/60 bg-cyan-50/70 dark:bg-cyan-950/30 px-4 py-3 flex items-start gap-3">
        <Info className="h-4 w-4 text-cyan-800 dark:text-cyan-400 shrink-0 mt-0.5" />
        <p className="text-xs text-cyan-950 dark:text-cyan-100 leading-relaxed">
          <strong className="font-semibold">Google Maps Platform Active · Sample Fleet Telemetry:</strong>{' '}
          Routes automatically follow Google Maps driving roads and you can adjust any vehicle pin or destination using Google Places above, while live motion represents simulated sample telemetry (no physical AIS-140 / OBD-II GPS hardware connected).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Google Maps Canvas */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
              <Compass className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              <span>Mumbai – Navi Mumbai Commercial Logistics Corridor</span>
            </div>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {fleetPoints.filter((p) => p.movementStatus === 'Moving').length} Moving · {fleetPoints.length} Tracked
            </span>
          </div>

          {MAPS_API_KEY ? (
            <APIProvider
              apiKey={MAPS_API_KEY}
              language="en"
              region="IN"
              libraries={MAP_LIBRARIES}
            >
              <FleetGoogleMapInner
                fleetPoints={fleetPoints}
                baseSelected={baseSelected}
                selected={selected}
                infoOpenId={infoOpenId}
                onSelect={(v) => {
                  setSelectedId(v.vehicleId);
                  setInfoOpenId(v.vehicleId);
                }}
                onCloseInfo={() => setInfoOpenId(null)}
                darkMode={darkMode}
                computedRoutesMap={computedRoutesMap}
                onRouteComputed={handleRouteComputed}
                onUpdateTracking={onUpdateTracking}
              />
            </APIProvider>
          ) : (
            <div className="h-[460px] flex flex-col items-center justify-center p-6 text-center bg-slate-50 dark:bg-slate-900">
              <MapPin className="h-8 w-8 text-amber-500 mb-2" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Google Maps API key not detected
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md">
                Configure VITE_GOOGLE_MAPS_API_KEY in environment secrets and restart the server to display the interactive map.
              </p>
            </div>
          )}
        </div>

        {/* Fleet Selector & Selected Vehicle Telemetry */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-4">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-3">
              Tracked Fleet ({fleetPoints.length})
            </h2>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {fleetPoints.map((v) => {
                const active = selected?.vehicleId === v.vehicleId;
                return (
                  <button
                    key={v.vehicleId}
                    type="button"
                    onClick={() => {
                      setSelectedId(v.vehicleId);
                      setInfoOpenId(v.vehicleId);
                    }}
                    className={`w-full text-left rounded-xl border p-3 transition-colors ${
                      active
                        ? 'border-cyan-600 bg-cyan-50/70 dark:bg-cyan-950/40 dark:border-cyan-500'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                        {v.registrationNumber}
                      </span>
                      <SemanticStatus
                        label={v.movementStatus}
                        tone={movementTone(v.movementStatus)}
                      />
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {v.vehicleName} · {v.driverName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {v.address}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {selected && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                    {selected.registrationNumber}
                  </span>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {selected.vehicleName}
                  </h3>
                </div>
                <SemanticStatus
                  label={selected.movementStatus}
                  tone={movementTone(selected.movementStatus)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Navigation className="h-3 w-3 text-cyan-600 dark:text-cyan-400" /> Speed
                  </span>
                  <p className="font-mono text-sm font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                    {selected.speedKmh} km/h
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Truck className="h-3 w-3 text-cyan-600 dark:text-cyan-400" /> Energy / Fuel
                  </span>
                  <p className="font-mono text-sm font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                    {selected.fuelLevelPct}%
                  </p>
                </div>
              </div>

              <div className="text-xs space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-start gap-2 text-slate-700 dark:text-slate-200">
                  <MapPin className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {selected.lastLocationName}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">{selected.address}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2 text-slate-700 dark:text-slate-200">
                  <Flag className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Destination: {selected.destinationName}
                    </p>
                    {selectedRouteInfo && (
                      <p className="font-mono text-[11px] text-cyan-700 dark:text-cyan-300 tabular-nums">
                        Road Distance: {selectedRouteInfo.distanceKm} km · ~{selectedRouteInfo.durationMin} min
                      </p>
                    )}
                  </div>
                </div>
                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  GPS: {selected.lat.toFixed(4)}, {selected.lng.toFixed(4)} · Driver: {selected.driverName}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Trip History Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RouteIcon className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Dispatch Trip History {selected ? `· ${selected.registrationNumber}` : ''}
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Verified corridor manifests
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Driver</th>
                <th className="py-3 px-4">Origin → Destination</th>
                <th className="py-3 px-4 text-right">Distance</th>
                <th className="py-3 px-4 text-right">Duration</th>
                <th className="py-3 px-4">Trip Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {(selectedTrips.length > 0 ? selectedTrips : trips).map((trp) => (
                <tr key={trp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                    {formatShortDate(trp.date)}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                    {trp.driverName}
                  </td>
                  <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                    <div>
                      {trp.origin} → {trp.destination}
                    </div>
                    {trp.originAddress && trp.destinationAddress && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {trp.originAddress} → {trp.destinationAddress}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-slate-800 dark:text-slate-200 tabular-nums">
                    {trp.distanceKm} km
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    {trp.durationMin} min ({trp.avgSpeedKmh} km/h)
                  </td>
                  <td className="py-3 px-4">
                    <SemanticStatus
                      label={trp.status}
                      tone={trp.status === 'Completed' ? 'good' : 'info'}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
