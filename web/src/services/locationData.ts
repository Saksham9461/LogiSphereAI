// ==============================================================================
// LogiSphere AI — Real Google Places & Fallback Location Service (Web)
// 100% Identical to App locationService.ts logic:
// 1. Google Places Autocomplete API (via backend /api/locations/autocomplete or /api/v1/locations/autocomplete)
// 2. MapTiler Geocoding API fallback
// 3. OpenStreetMap Nominatim Geocoding fallback
// 4. PRESET_LOCATIONS (Logistics Hubs & Major Cities)
// ==============================================================================

import { apiClient } from './apiClient';

export interface LocationSuggestion {
  address: string;
  latitude: number;
  longitude: number;
  placeId?: string;
  mainText?: string;
  secondaryText?: string;
}

export const MAPTILER_API_KEY = '1x1gmikEnr5F2g6rVcgR';
export const GOOGLE_MAPS_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || 'AIzaSyAg_RMstMu2Pxbdn8jkNjjxVkix2fm7Gpk';

let activeSessionToken: string | null = null;

export function getOrCreateSessionToken(): string {
  if (!activeSessionToken) {
    activeSessionToken = `web-session-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  }
  return activeSessionToken;
}

export function resetSessionToken(): void {
  activeSessionToken = null;
}

export const PRESET_LOCATIONS: LocationSuggestion[] = [
  {
    address: 'Gandhinagar Depot, Gandhinagar, Gujarat',
    latitude: 23.2156,
    longitude: 72.6369,
    placeId: 'preset-gn-depot',
    mainText: 'Gandhinagar Depot',
    secondaryText: 'Gandhinagar, Gujarat',
  },
  {
    address: 'Ahmedabad Hub, Ahmedabad, Gujarat',
    latitude: 23.0225,
    longitude: 72.5714,
    placeId: 'preset-amd-hub',
    mainText: 'Ahmedabad Hub',
    secondaryText: 'Ahmedabad, Gujarat',
  },
  {
    address: 'Surat Logistics Center, Surat, Gujarat',
    latitude: 21.1702,
    longitude: 72.8311,
    placeId: 'preset-surat-hub',
    mainText: 'Surat Logistics Center',
    secondaryText: 'Surat, Gujarat',
  },
  {
    address: 'Mumbai North Terminal, Navi Mumbai, Maharashtra',
    latitude: 19.033,
    longitude: 73.0297,
    placeId: 'preset-mum-north',
    mainText: 'Mumbai North Terminal',
    secondaryText: 'Navi Mumbai, Maharashtra',
  },
  {
    address: 'Pune Central Warehouse, Pune, Maharashtra',
    latitude: 18.5204,
    longitude: 73.8567,
    placeId: 'preset-pune-wh',
    mainText: 'Pune Central Warehouse',
    secondaryText: 'Pune, Maharashtra',
  },
  {
    address: 'Jodhpur Freight Terminal, Jodhpur, Rajasthan',
    latitude: 26.2389,
    longitude: 73.0243,
    placeId: 'preset-jodhpur-ft',
    mainText: 'Jodhpur Freight Terminal',
    secondaryText: 'Jodhpur, Rajasthan',
  },
  {
    address: 'Jaipur Distribution Center, Jaipur, Rajasthan',
    latitude: 26.9124,
    longitude: 75.7873,
    placeId: 'preset-jaipur-dc',
    mainText: 'Jaipur Distribution Center',
    secondaryText: 'Jaipur, Rajasthan',
  },
  {
    address: 'Vadodara Transport Nagar, Vadodara, Gujarat',
    latitude: 22.3072,
    longitude: 73.1812,
    placeId: 'preset-vadodara-tn',
    mainText: 'Vadodara Transport Nagar',
    secondaryText: 'Vadodara, Gujarat',
  },
  {
    address: 'Delhi Logistics Park, New Delhi',
    latitude: 28.6139,
    longitude: 77.209,
    placeId: 'preset-delhi-lp',
    mainText: 'Delhi Logistics Park',
    secondaryText: 'New Delhi',
  },
  {
    address: 'Bengaluru Cargo Hub, Bengaluru, Karnataka',
    latitude: 12.9716,
    longitude: 77.5946,
    placeId: 'preset-blr-hub',
    mainText: 'Bengaluru Cargo Hub',
    secondaryText: 'Bengaluru, Karnataka',
  },
];

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 3500): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return response;
  } finally {
    clearTimeout(id);
  }
}

/**
 * 1. Direct Google Places API (New) Fallback in Browser
 */
async function searchDirectGooglePlaces(query: string, sessionToken: string): Promise<LocationSuggestion[]> {
  if (!GOOGLE_MAPS_KEY) return [];
  try {
    const res = await fetchWithTimeout('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': GOOGLE_MAPS_KEY,
      },
      body: JSON.stringify({
        input: query,
        regionCode: 'IN',
        languageCode: 'en',
        sessionToken,
      }),
    }, 4000);

    if (res.ok) {
      const gData = await res.json();
      if (Array.isArray(gData.suggestions) && gData.suggestions.length > 0) {
        return gData.suggestions
          .filter((s: any) => s.placePrediction)
          .map((s: any) => {
            const p = s.placePrediction;
            const rawId = p.placeId || (p.place ? p.place.replace(/^places\//, '') : '');
            const title = p.structuredFormat?.mainText?.text || p.text?.text || query;
            const secondary = p.structuredFormat?.secondaryText?.text || '';
            const fullAddress = p.text?.text || `${title}${secondary ? `, ${secondary}` : ''}`;
            return {
              address: fullAddress,
              placeId: rawId,
              latitude: 0,
              longitude: 0,
              mainText: title,
              secondaryText: secondary || fullAddress,
            };
          });
      }
    }
  } catch (err) {
    console.warn('[locationData] Direct Google Places call error:', err);
  }
  return [];
}

/**
 * 2. Primary: Google Places Autocomplete API via Backend
 */
async function searchBackendPlaces(query: string): Promise<LocationSuggestion[]> {
  const sessionToken = getOrCreateSessionToken();
  let raw: any = null;

  try {
    const res = await apiClient.post('/api/v1/locations/autocomplete', {
      query,
      sessionToken,
    });
    raw = res.data;
  } catch {
    try {
      const res = await apiClient.post('/api/locations/autocomplete', {
        query,
        sessionToken,
      });
      raw = res.data;
    } catch {
      try {
        const resp = await fetchWithTimeout('/api/v1/locations/autocomplete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query, sessionToken }),
        }, 3500);
        if (resp.ok) {
          raw = await resp.json();
        }
      } catch {
        // Ignored
      }
    }
  }

  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.data)
    ? raw.data
    : Array.isArray(raw?.serviceResult)
    ? raw.serviceResult
    : [];

  if (list.length > 0) {
    return list.map((item: any) => ({
      address: item.address || item.title,
      placeId: item.placeId,
      latitude: Number(item.latitude) || 0,
      longitude: Number(item.longitude) || 0,
      mainText: item.title || item.address?.split(',')?.[0] || item.address,
      secondaryText: item.secondaryText || item.address,
    }));
  }

  // Fallback to direct Google Places API in browser
  const directResults = await searchDirectGooglePlaces(query, sessionToken);
  if (directResults.length > 0) {
    return directResults;
  }

  return [];
}

/**
 * 2. Fallback: MapTiler Geocoding API
 */
async function searchMapTiler(query: string): Promise<LocationSuggestion[]> {
  if (!MAPTILER_API_KEY) return [];
  const maptilerUrl = `https://api.maptiler.com/geocoding/${encodeURIComponent(
    query
  )}.json?key=${MAPTILER_API_KEY}&limit=5`;

  const res = await fetchWithTimeout(maptilerUrl, {}, 3000);
  if (!res.ok) return [];

  const data = await res.json();
  if (Array.isArray(data?.features) && data.features.length > 0) {
    return data.features.map((f: any) => ({
      address: f.place_name || f.text || query,
      longitude: f.geometry?.coordinates?.[0] ?? 0,
      latitude: f.geometry?.coordinates?.[1] ?? 0,
      placeId: f.id || `maptiler-${Math.random()}`,
      mainText: f.text || f.place_name?.split(',')?.[0] || query,
      secondaryText: f.place_name || '',
    }));
  }
  return [];
}

/**
 * 3. Fallback: OpenStreetMap Nominatim Geocoding API
 */
async function searchNominatim(query: string): Promise<LocationSuggestion[]> {
  const osmUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
    query
  )}&format=json&addressdetails=1&limit=5&countrycodes=in`;

  const res = await fetchWithTimeout(
    osmUrl,
    {
      headers: {
        'User-Agent': 'LogiSphereAI-Web/1.0',
        Accept: 'application/json',
      },
    },
    3000
  );
  if (!res.ok) return [];

  const data = await res.json();
  if (Array.isArray(data) && data.length > 0) {
    return data.map((item: any) => {
      const parts = [
        item.address?.city || item.address?.town || item.address?.village || item.address?.suburb,
        item.address?.state,
        item.address?.country,
      ].filter(Boolean);

      return {
        address: item.display_name,
        placeId: `osm-${item.place_id || Math.random()}`,
        latitude: parseFloat(item.lat),
        longitude: parseFloat(item.lon),
        mainText: item.address?.road || item.name || item.display_name?.split(',')?.[0],
        secondaryText: parts.join(', ') || item.display_name,
      };
    });
  }
  return [];
}

/**
 * Main Location Autocomplete Search Function (Matches App searchLocations)
 */
export async function searchLocations(query: string): Promise<LocationSuggestion[]> {
  const trimmed = (query || '').trim();
  if (!trimmed || trimmed.length < 2) {
    return [];
  }

  const queryLower = trimmed.toLowerCase();

  // 1. PRIMARY: Try Backend or Direct Google Places API
  try {
    const backendResults = await searchBackendPlaces(trimmed);
    if (backendResults.length > 0) {
      return backendResults;
    }
  } catch (err: any) {
    console.warn('[locationData] Backend/Direct Google Places call skipped or failed, falling back:', err?.message || err);
  }

  // 2. FALLBACK: MapTiler Geocoding API
  try {
    const maptilerResults = await searchMapTiler(trimmed);
    if (maptilerResults.length > 0) return maptilerResults;
  } catch (err) {
    console.warn('[locationData] MapTiler fallback error:', err);
  }

  // 3. FALLBACK: OpenStreetMap Nominatim API
  try {
    const osmResults = await searchNominatim(trimmed);
    if (osmResults.length > 0) return osmResults;
  } catch (err) {
    console.warn('[locationData] Nominatim fallback error:', err);
  }

  // 4. FALLBACK: Filter local presets by query
  const localMatches = PRESET_LOCATIONS.filter(
    (p) =>
      p.address.toLowerCase().includes(queryLower) ||
      (p.mainText && p.mainText.toLowerCase().includes(queryLower)) ||
      (p.secondaryText && p.secondaryText.toLowerCase().includes(queryLower))
  );

  if (localMatches.length > 0) {
    return localMatches;
  }

  // 5. Fallback synthesis for typed input
  return [
    {
      address: `${trimmed.charAt(0).toUpperCase() + trimmed.slice(1)} Hub`,
      latitude: 23.0225 + (trimmed.length % 5) * 0.5,
      longitude: 72.5714 + (trimmed.length % 7) * 0.5,
      placeId: `custom-${Date.now()}`,
      mainText: `${trimmed.charAt(0).toUpperCase() + trimmed.slice(1)} Hub`,
      secondaryText: 'Custom Location',
    },
  ];
}

export const KNOWN_CITIES: Record<string, { lat: number; lng: number }> = {
  gandhinagar: { lat: 23.2156, lng: 72.6369 },
  ahmedabad: { lat: 23.0225, lng: 72.5714 },
  surat: { lat: 21.1702, lng: 72.8311 },
  vadodara: { lat: 22.3072, lng: 73.1812 },
  baroda: { lat: 22.3072, lng: 73.1812 },
  rajkot: { lat: 22.3039, lng: 70.8022 },
  bhavnagar: { lat: 21.7645, lng: 72.1519 },
  jamnagar: { lat: 22.4707, lng: 70.0577 },
  junagadh: { lat: 21.5222, lng: 70.4579 },
  anand: { lat: 22.5645, lng: 72.9289 },
  nadiad: { lat: 22.6916, lng: 72.8634 },
  bharuch: { lat: 21.7051, lng: 72.9959 },
  ankleshwar: { lat: 21.6264, lng: 73.0033 },
  vapi: { lat: 20.3893, lng: 72.9106 },
  valsad: { lat: 20.5992, lng: 72.9342 },
  navsari: { lat: 20.9467, lng: 72.952 },
  mehsana: { lat: 23.588, lng: 72.3693 },
  morbi: { lat: 22.8173, lng: 70.837 },
  gandhidham: { lat: 23.0753, lng: 70.1337 },
  kandla: { lat: 23.0063, lng: 70.2166 },
  mundra: { lat: 22.8389, lng: 69.7214 },
  bhuj: { lat: 23.242, lng: 69.6669 },
  porbandar: { lat: 21.6417, lng: 69.6293 },
  somnath: { lat: 20.888, lng: 70.4013 },
  veraval: { lat: 20.9077, lng: 70.3679 },
  palanpur: { lat: 24.1724, lng: 72.4346 },
  himmatnagar: { lat: 23.5977, lng: 73.0645 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  'navi mumbai': { lat: 19.033, lng: 73.0297 },
  thane: { lat: 19.2183, lng: 72.9781 },
  pune: { lat: 18.5204, lng: 73.8567 },
  nashik: { lat: 19.9975, lng: 73.7898 },
  nagpur: { lat: 21.1458, lng: 79.0882 },
  aurangabad: { lat: 19.8762, lng: 75.3433 },
  'chhatrapati sambhajinagar': { lat: 19.8762, lng: 75.3433 },
  solapur: { lat: 17.6599, lng: 75.9064 },
  kolhapur: { lat: 16.705, lng: 74.2433 },
  delhi: { lat: 28.6139, lng: 77.209 },
  'new delhi': { lat: 28.6139, lng: 77.209 },
  noida: { lat: 28.5355, lng: 77.391 },
  gurgaon: { lat: 28.4595, lng: 77.0266 },
  gurugram: { lat: 28.4595, lng: 77.0266 },
  faridabad: { lat: 28.4089, lng: 77.3178 },
  ghaziabad: { lat: 28.6692, lng: 77.4538 },
  jaipur: { lat: 26.9124, lng: 75.7873 },
  jodhpur: { lat: 26.2389, lng: 73.0243 },
  udaipur: { lat: 24.5854, lng: 73.7125 },
  kota: { lat: 25.2138, lng: 75.8648 },
  ajmer: { lat: 26.4499, lng: 74.6399 },
  bikaner: { lat: 28.0229, lng: 73.3119 },
  indore: { lat: 22.7196, lng: 75.8577 },
  bhopal: { lat: 23.2599, lng: 77.4126 },
  gwalior: { lat: 26.2183, lng: 78.1828 },
  jabalpur: { lat: 23.1815, lng: 79.9864 },
  ujjain: { lat: 23.1765, lng: 75.7885 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  mysore: { lat: 12.2958, lng: 76.6394 },
  mysuru: { lat: 12.2958, lng: 76.6394 },
  hubli: { lat: 15.3647, lng: 75.124 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  coimbatore: { lat: 11.0168, lng: 76.9558 },
  madurai: { lat: 9.9252, lng: 78.1198 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  secunderabad: { lat: 17.4399, lng: 78.4983 },
  vijayawada: { lat: 16.5062, lng: 80.648 },
  visakhapatnam: { lat: 17.6868, lng: 83.2185 },
  kolkata: { lat: 22.5726, lng: 88.3639 },
  howrah: { lat: 22.5958, lng: 88.2636 },
  lucknow: { lat: 26.8467, lng: 80.9462 },
  kanpur: { lat: 26.4499, lng: 80.3319 },
  agra: { lat: 27.1767, lng: 78.0081 },
  varanasi: { lat: 25.3176, lng: 82.9739 },
  prayagraj: { lat: 25.4358, lng: 81.8463 },
  allahabad: { lat: 25.4358, lng: 81.8463 },
  chandigarh: { lat: 30.7333, lng: 76.7794 },
  ludhiana: { lat: 30.901, lng: 75.8573 },
  amritsar: { lat: 31.634, lng: 74.8723 },
  dehradun: { lat: 30.3165, lng: 78.0322 },
  patna: { lat: 25.5941, lng: 85.1376 },
  ranchi: { lat: 23.3441, lng: 85.3096 },
  jamshedpur: { lat: 22.8046, lng: 86.2029 },
  raipur: { lat: 21.2514, lng: 81.6296 },
  goa: { lat: 15.2993, lng: 74.124 },
  panaji: { lat: 15.4909, lng: 73.8278 },
  kochi: { lat: 9.9312, lng: 76.2673 },
  cochin: { lat: 9.9312, lng: 76.2673 },
  thiruvananthapuram: { lat: 8.5241, lng: 76.9366 },
};

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function estimateRoadDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const straightLine = haversineKm(lat1, lon1, lat2, lon2);
  const roadKm = Math.round(straightLine * 1.3);
  return roadKm > 0 ? roadKm : 1;
}

export function resolveCoords(
  loc: LocationSuggestion | null,
  text: string
): { lat: number; lng: number } | null {
  if (loc && loc.latitude != null && loc.longitude != null && (loc.latitude !== 0 || loc.longitude !== 0)) {
    return { lat: loc.latitude, lng: loc.longitude };
  }
  const clean = text.trim().toLowerCase();
  if (!clean) return null;

  for (const [name, coords] of Object.entries(KNOWN_CITIES)) {
    if (clean.includes(name)) return coords;
  }

  const matchPreset = PRESET_LOCATIONS.find(
    (p) =>
      p.address.toLowerCase().includes(clean) ||
      clean.includes(p.mainText?.toLowerCase() || '') ||
      clean.includes(p.secondaryText?.toLowerCase() || '')
  );
  if (matchPreset) {
    return { lat: matchPreset.latitude, lng: matchPreset.longitude };
  }
  return null;
}

export async function geocodeAddressFallback(address: string): Promise<{ lat: number; lng: number } | null> {
  const clean = address.trim().toLowerCase();
  if (!clean) return null;

  for (const [name, coords] of Object.entries(KNOWN_CITIES)) {
    if (clean.includes(name)) return coords;
  }

  const matchPreset = PRESET_LOCATIONS.find(
    (p) =>
      p.address.toLowerCase().includes(clean) ||
      clean.includes(p.mainText?.toLowerCase() || '') ||
      clean.includes(p.secondaryText?.toLowerCase() || '')
  );
  if (matchPreset) {
    return { lat: matchPreset.latitude, lng: matchPreset.longitude };
  }

  try {
    const osmUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      address
    )}&format=json&limit=1&countrycodes=in`;
    const res = await fetchWithTimeout(osmUrl, {
      headers: {
        'User-Agent': 'LogiSphereAI-Web/1.0',
        Accept: 'application/json',
      },
    }, 2500);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0 && data[0].lat && data[0].lon) {
        return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
      }
    }
  } catch {
    // ignore
  }

  return null;
}

export async function getPlaceDetails(location: LocationSuggestion): Promise<LocationSuggestion> {
  if (location.latitude !== 0 && location.longitude !== 0 && (!location.placeId || !location.placeId.startsWith('gplace-'))) {
    return location;
  }

  const pid = location.placeId;
  if (pid && !pid.startsWith('preset-') && !pid.startsWith('custom-') && !pid.startsWith('maptiler-') && !pid.startsWith('osm-')) {
    const cleanId = pid.replace(/^places\//, '');
    try {
      const sessionToken = getOrCreateSessionToken();
      const res = await apiClient.get(`/api/v1/locations/details/${encodeURIComponent(cleanId)}`, {
        params: { sessionToken },
      });
      resetSessionToken();
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        return {
          ...location,
          address: d.formattedAddress || d.name || location.address,
          latitude: Number(d.latitude) || 0,
          longitude: Number(d.longitude) || 0,
          placeId: d.placeId || cleanId,
        };
      }
    } catch {
      if (GOOGLE_MAPS_KEY) {
        try {
          const directResp = await fetchWithTimeout(
            `https://places.googleapis.com/v1/places/${encodeURIComponent(cleanId)}`,
            {
              headers: {
                'X-Goog-Api-Key': GOOGLE_MAPS_KEY,
                'X-Goog-FieldMask': 'id,displayName,formattedAddress,location',
              },
            },
            3500
          );
          if (directResp.ok) {
            const gData = await directResp.json();
            return {
              ...location,
              address: gData.formattedAddress || location.address,
              latitude: gData.location?.latitude ?? 0,
              longitude: gData.location?.longitude ?? 0,
              placeId: gData.id || cleanId,
            };
          }
        } catch {
          // ignore
        }
      }
    }
  }

  if (location.latitude === 0 && location.longitude === 0) {
    const geocoded = await geocodeAddressFallback(location.address);
    if (geocoded) {
      return {
        ...location,
        latitude: geocoded.lat,
        longitude: geocoded.lng,
      };
    }
  }

  return location;
}

export function getFilteredLocationSuggestions(query: string): LocationSuggestion[] {
  const q = (query || '').trim().toLowerCase();
  if (!q || q.length < 2) {
    return [];
  }
  return PRESET_LOCATIONS.filter(
    (loc) =>
      loc.address.toLowerCase().includes(q) ||
      (loc.mainText && loc.mainText.toLowerCase().includes(q)) ||
      (loc.secondaryText && loc.secondaryText.toLowerCase().includes(q))
  );
}
