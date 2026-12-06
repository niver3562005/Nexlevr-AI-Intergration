import type {
  ApiEndpointItem,
  DailyForecastPoint,
  SalesTerritory,
  SavedApiResponse,
  TerritoryWeatherSnapshot,
} from '../types/weatherApi';
import { buildRequestUrl } from './postmanExport';

export interface LiveExecutionResult {
  response: SavedApiResponse;
  ok: boolean;
  errorMessage?: string;
}

export async function executeApiEndpoint(
  endpoint: ApiEndpointItem
): Promise<LiveExecutionResult> {
  const url = buildRequestUrl(endpoint);
  const activeHeaders: Record<string, string> = {};
  for (const h of endpoint.headers) {
    if (h.enabled && h.key.trim()) {
      activeHeaders[h.key.trim()] = h.value;
    }
  }

  const startedAt = performance.now();
  try {
    const res = await fetch(url, {
      method: endpoint.method,
      headers: activeHeaders,
    });
    const rawText = await res.text();
    const latencyMs = Math.round(performance.now() - startedAt);
    const sizeBytes = new Blob([rawText]).size;

    let parsedBody: unknown = rawText;
    try {
      parsedBody = JSON.parse(rawText);
    } catch {
      parsedBody = { raw: rawText };
    }

    const resHeaders: Record<string, string> = {};
    res.headers.forEach((value, key) => {
      resHeaders[key] = value;
    });

    const saved: SavedApiResponse = {
      id: `resp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${res.status} ${res.statusText || 'OK'} — Live Capture`,
      status: res.status,
      statusText: res.statusText || (res.ok ? 'OK' : 'Error'),
      latencyMs,
      sizeBytes,
      capturedAtIso: new Date().toISOString(),
      requestUrl: url,
      headers: resHeaders,
      body: parsedBody,
    };

    return {
      response: saved,
      ok: res.ok,
      errorMessage: res.ok ? undefined : `HTTP ${res.status} ${res.statusText}`,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - startedAt);
    const message =
      err instanceof Error ? err.message : 'Network request failed';
    const saved: SavedApiResponse = {
      id: `resp-${Date.now()}`,
      name: 'Network Error',
      status: 0,
      statusText: 'Network Error',
      latencyMs,
      sizeBytes: 0,
      capturedAtIso: new Date().toISOString(),
      requestUrl: url,
      headers: {},
      body: { error: message },
    };
    return {
      response: saved,
      ok: false,
      errorMessage: message,
    };
  }
}

export interface TerritoryFetchResult {
  snapshot: TerritoryWeatherSnapshot;
  requestUrl: string;
  sizeBytes: number;
  status: number;
}

export async function fetchTerritoryLiveWeather(
  territory: SalesTerritory
): Promise<TerritoryFetchResult> {
  const params = new URLSearchParams({
    latitude: territory.latitude.toString(),
    longitude: territory.longitude.toString(),
    current:
      'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max',
    forecast_days: '5',
    timezone: 'auto',
  });

  const requestUrl = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const startedAt = performance.now();
  const res = await fetch(requestUrl);
  const text = await res.text();
  const latencyMs = Math.round(performance.now() - startedAt);
  const sizeBytes = new Blob([text]).size;

  if (!res.ok) {
    throw new Error(`Open-Meteo returned HTTP ${res.status}`);
  }

  const data = JSON.parse(text);
  const cur = data.current ?? {};
  const dailyData = data.daily ?? {};
  const dates: string[] = Array.isArray(dailyData.time) ? dailyData.time : [];

  const daily: DailyForecastPoint[] = dates.map((date: string, i: number) => ({
    date,
    weatherCode: Number(dailyData.weather_code?.[i] ?? 0),
    tempMax: Number(dailyData.temperature_2m_max?.[i] ?? 0),
    tempMin: Number(dailyData.temperature_2m_min?.[i] ?? 0),
    precipProbMax: Number(dailyData.precipitation_probability_max?.[i] ?? 0),
    windMax: Number(dailyData.wind_speed_10m_max?.[i] ?? 0),
  }));

  const snapshot: TerritoryWeatherSnapshot = {
    temperatureC: Number(cur.temperature_2m ?? 0),
    apparentTemperatureC: Number(cur.apparent_temperature ?? 0),
    humidityPct: Number(cur.relative_humidity_2m ?? 0),
    windSpeedKmh: Number(cur.wind_speed_10m ?? 0),
    precipitationMm: Number(cur.precipitation ?? 0),
    cloudCoverPct: Number(cur.cloud_cover ?? 0),
    weatherCode: Number(cur.weather_code ?? 0),
    isDay: Boolean(cur.is_day ?? 1),
    localTimeIso: String(cur.time ?? new Date().toISOString()),
    fetchedAtIso: new Date().toISOString(),
    latencyMs,
    daily,
  };

  return { snapshot, requestUrl, sizeBytes, status: res.status };
}

export interface GeocodedCityCandidate {
  id: number;
  name: string;
  country: string;
  country_code: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export async function searchPublicGeocodingCities(
  query: string
): Promise<{ results: GeocodedCityCandidate[]; requestUrl: string; latencyMs: number; sizeBytes: number }> {
  const params = new URLSearchParams({
    name: query.trim(),
    count: '6',
    language: 'en',
    format: 'json',
  });
  const requestUrl = `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`;
  const startedAt = performance.now();
  const res = await fetch(requestUrl);
  const raw = await res.text();
  const latencyMs = Math.round(performance.now() - startedAt);
  const sizeBytes = new Blob([raw]).size;
  if (!res.ok) {
    throw new Error(`Geocoding API HTTP ${res.status}`);
  }
  const data = JSON.parse(raw);
  return {
    results: Array.isArray(data.results) ? data.results : [],
    requestUrl,
    latencyMs,
    sizeBytes,
  };
}
