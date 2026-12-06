export type TrackFilter = 'all' | 'beginner' | 'intermediate' | 'advanced';

export type QuestId =
  | 'b1-monitor'
  | 'b1-workbench'
  | 'b1-docs'
  | 'b2-mcp-client'
  | 'b3-api-keys'
  | 'i1-custom-mcp'
  | 'i2-content-bot'
  | 'i3-business-ai'
  | 'a1-reliable-mcp'
  | 'a2-architecture';

export type AppView = 'monitor' | 'workbench' | 'docs' | 'mcp' | 'guide';

export type RegionScope = 'All' | 'Americas' | 'EMEA' | 'APAC';

export type AdvisorySeverity = 'Nominal' | 'Caution' | 'Severe';

export interface DailyForecastPoint {
  date: string;
  weatherCode: number;
  tempMax: number;
  tempMin: number;
  precipProbMax: number;
  windMax: number;
}

export interface TerritoryWeatherSnapshot {
  temperatureC: number;
  apparentTemperatureC: number;
  humidityPct: number;
  windSpeedKmh: number;
  precipitationMm: number;
  cloudCoverPct: number;
  weatherCode: number;
  isDay: boolean;
  localTimeIso: string;
  fetchedAtIso: string;
  latencyMs: number;
  daily: DailyForecastPoint[];
}

export interface SalesTerritory {
  id: string;
  territoryName: string;
  region: Exclude<RegionScope, 'All'>;
  city: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  timezone: string;
  repName: string;
  repRole: string;
  activeAccounts: number;
  weather?: TerritoryWeatherSnapshot;
  isLoading?: boolean;
  error?: string;
}

export interface QueryParamItem {
  id: string;
  key: string;
  value: string;
  type: 'string' | 'number' | 'boolean';
  required: boolean;
  enabled: boolean;
  description: string;
}

export interface HeaderItem {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
}

export interface SavedApiResponse {
  id: string;
  name: string;
  status: number;
  statusText: string;
  latencyMs: number;
  sizeBytes: number;
  capturedAtIso: string;
  requestUrl: string;
  headers: Record<string, string>;
  body: unknown;
}

export interface ApiEndpointItem {
  id: string;
  folder: string;
  name: string;
  method: 'GET' | 'POST';
  baseUrl: string;
  description: string;
  businessUseCase: string;
  queryParams: QueryParamItem[];
  headers: HeaderItem[];
  savedResponses: SavedApiResponse[];
}

export interface RequestHistoryEntry {
  id: string;
  endpointId: string;
  endpointName: string;
  method: 'GET' | 'POST';
  url: string;
  status: number;
  latencyMs: number;
  sizeBytes: number;
  timestampIso: string;
}

export interface CollectionMeta {
  name: string;
  version: string;
  author: string;
  description: string;
  isPublished: boolean;
  publishedAtIso: string | null;
}
