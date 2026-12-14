export interface ElevationSamplePoint {
  lat: number;
  lng: number;
  elevationMeters: number;
  distanceMeters: number;
  riseMeters: number;
}

export interface SiteTopographyProfile {
  parcelElevationMeters: number;
  avilaMaxElevationMeters: number;
  netRiseMeters: number;
  transectLengthMeters: number;
  averageSlopePercent: number;
  samples: ElevationSamplePoint[];
  source: 'google_elevation_api';
}

export interface SiteLocationResponse {
  lat: number;
  lng: number;
  altitude: number;
  formattedAddress: string;
  placeId: string | null;
  source: 'user_parcel_verified_google_maps' | 'user_parcel_exact';
  topography: SiteTopographyProfile | null;
  cachedAt: string;
}

export type SiteLocationResult =
  | { status: 200; body: SiteLocationResponse; cacheControl: string }
  | { status: 429; body: { error: 'RESOURCE_EXHAUSTED'; quotaExceeded: true; message: string } }
  | { status: 502; body: { error: 'MAPS_PROXY_NETWORK_ERROR'; message: string } };

/**
 * Coordenadas geodésicas precisas de la parcela en Altamira proporcionadas para el proyecto
 * Residencias Caroní (Transversal 8 entre 2da y 3ra Avenida, Altamira, Chacao, Caracas).
 */
export const ALTAMIRA_PARCEL_COORDS = {
  lat: 10.5077296,
  lng: -66.8548157,
  altitude: 69,
} as const;

const TRANSECT_NORTH_METERS = 3600;
const METERS_PER_DEG_LAT = 111320;
const TRANSECT_SAMPLES = 24;

// Caché en memoria de corta duración (6h, dentro del límite de ToS de GMP)
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
let cachedSiteLocation: { data: SiteLocationResponse; expiresAt: number } | null = null;

/**
 * Consulta server-side compartida entre Express y Vercel Serverless para Google Maps Platform
 * (Geocoding API v4 + Elevation API) con respaldo elegante a coordenadas exactas de Altamira.
 */
export async function resolveSiteLocationData(): Promise<SiteLocationResult> {
  const now = Date.now();
  if (cachedSiteLocation && cachedSiteLocation.expiresAt > now) {
    return {
      status: 200,
      body: cachedSiteLocation.data,
      cacheControl: 'public, max-age=3600',
    };
  }

  const apiKey = (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();

  let formattedAddress = 'Transversal 8, Altamira, Chacao, Caracas, Venezuela';
  let placeId: string | null = null;
  let topography: SiteTopographyProfile | null = null;

  if (!apiKey) {
    return {
      status: 200,
      body: {
        lat: ALTAMIRA_PARCEL_COORDS.lat,
        lng: ALTAMIRA_PARCEL_COORDS.lng,
        altitude: ALTAMIRA_PARCEL_COORDS.altitude,
        formattedAddress,
        placeId: null,
        source: 'user_parcel_exact',
        topography: null,
        cachedAt: new Date(now).toISOString(),
      },
      cacheControl: 'public, max-age=600',
    };
  }

  try {
    const reverseGeocodeUrl = `https://geocode.googleapis.com/v4/geocode/location/${ALTAMIRA_PARCEL_COORDS.lat},${ALTAMIRA_PARCEL_COORDS.lng}?regionCode=VE&languageCode=es`;
    const northEndLat = ALTAMIRA_PARCEL_COORDS.lat + TRANSECT_NORTH_METERS / METERS_PER_DEG_LAT;
    const elevationParams = new URLSearchParams({
      path: `${ALTAMIRA_PARCEL_COORDS.lat},${ALTAMIRA_PARCEL_COORDS.lng}|${northEndLat.toFixed(7)},${ALTAMIRA_PARCEL_COORDS.lng}`,
      samples: String(TRANSECT_SAMPLES),
      key: apiKey,
      solution_id: 'gmp_mcp_codeassist_v1_aistudio',
    });
    const elevationUrl = `https://maps.googleapis.com/maps/api/elevation/json?${elevationParams.toString()}`;

    const [geocodeRes, elevationRes] = await Promise.allSettled([
      fetch(reverseGeocodeUrl, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'results.placeId,results.formattedAddress',
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
        signal: AbortSignal.timeout(4500),
      }),
      fetch(elevationUrl, {
        method: 'GET',
        headers: {
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
        signal: AbortSignal.timeout(4500),
      }),
    ]);

    if (geocodeRes.status === 'fulfilled') {
      const response = geocodeRes.value;
      const payload = (await response.json().catch(() => ({}))) as {
        results?: Array<{ placeId?: string; formattedAddress?: string }>;
        error?: { status?: string; message?: string; code?: number };
      };

      if (
        response.status === 429 ||
        payload?.error?.status === 'RESOURCE_EXHAUSTED' ||
        payload?.error?.code === 429
      ) {
        return {
          status: 429,
          body: {
            error: 'RESOURCE_EXHAUSTED',
            quotaExceeded: true,
            message: 'Se alcanzó el límite de cuota de Google Maps Platform.',
          },
        };
      }

      if (response.ok) {
        const first = payload?.results?.[0];
        if (first?.formattedAddress) formattedAddress = first.formattedAddress;
        if (first?.placeId) placeId = first.placeId;
      }
    }

    if (elevationRes.status === 'fulfilled') {
      const response = elevationRes.value;
      const payload = (await response.json().catch(() => ({}))) as {
        status?: string;
        results?: Array<{
          elevation: number;
          location: { lat: number; lng: number };
          resolution?: number;
        }>;
      };

      if (
        response.status === 429 ||
        payload?.status === 'OVER_QUERY_LIMIT' ||
        payload?.status === 'OVER_DAILY_LIMIT'
      ) {
        return {
          status: 429,
          body: {
            error: 'RESOURCE_EXHAUSTED',
            quotaExceeded: true,
            message: 'Se alcanzó el límite de cuota de Google Maps Platform.',
          },
        };
      }

      if (
        response.ok &&
        payload?.status === 'OK' &&
        Array.isArray(payload.results) &&
        payload.results.length >= 2
      ) {
        const baseElevation = payload.results[0].elevation;
        let maxElevation = baseElevation;
        const stepMeters = TRANSECT_NORTH_METERS / Math.max(1, payload.results.length - 1);

        const samples: ElevationSamplePoint[] = payload.results.map((item, idx) => {
          const elev = Number(item.elevation);
          if (elev > maxElevation) maxElevation = elev;
          return {
            lat: item.location.lat,
            lng: item.location.lng,
            elevationMeters: Math.round(elev * 10) / 10,
            distanceMeters: Math.round(idx * stepMeters),
            riseMeters: Math.round((elev - baseElevation) * 10) / 10,
          };
        });

        const netRiseMeters = Math.max(0, Math.round((maxElevation - baseElevation) * 10) / 10);
        const averageSlopePercent =
          Math.round((netRiseMeters / TRANSECT_NORTH_METERS) * 1000) / 10;

        topography = {
          parcelElevationMeters: Math.round(baseElevation * 10) / 10,
          avilaMaxElevationMeters: Math.round(maxElevation * 10) / 10,
          netRiseMeters,
          transectLengthMeters: TRANSECT_NORTH_METERS,
          averageSlopePercent,
          samples,
          source: 'google_elevation_api',
        };
      }
    }

    const data: SiteLocationResponse = {
      lat: ALTAMIRA_PARCEL_COORDS.lat,
      lng: ALTAMIRA_PARCEL_COORDS.lng,
      altitude: ALTAMIRA_PARCEL_COORDS.altitude,
      formattedAddress,
      placeId,
      source: 'user_parcel_verified_google_maps',
      topography,
      cachedAt: new Date(now).toISOString(),
    };

    cachedSiteLocation = { data, expiresAt: now + CACHE_TTL_MS };
    return {
      status: 200,
      body: data,
      cacheControl: 'public, max-age=3600',
    };
  } catch (err) {
    console.warn('[MAPS-PROXY] Error al consultar Google Maps Platform:', (err as Error)?.message);
    return {
      status: 502,
      body: {
        error: 'MAPS_PROXY_NETWORK_ERROR',
        message: 'Error de red al consultar los datos topográficos de Google Maps Platform.',
      },
    };
  }
}
