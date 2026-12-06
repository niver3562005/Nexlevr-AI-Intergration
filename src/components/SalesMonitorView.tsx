import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Wind,
  X,
} from 'lucide-react';
import type { RegionScope, SalesTerritory } from '../types/weatherApi';
import { interpretWmoWeather } from '../utils/wmoCodes';
import {
  searchPublicGeocodingCities,
  type GeocodedCityCandidate,
} from '../utils/weatherClient';
import { WeatherIcon } from './WeatherIcon';

interface SalesMonitorViewProps {
  territories: SalesTerritory[];
  selectedTerritoryId: string;
  onSelectTerritory: (id: string) => void;
  onSyncAll: () => Promise<void>;
  onSyncOne: (id: string) => Promise<void>;
  onAddTerritory: (
    candidate: GeocodedCityCandidate,
    repName: string,
    territoryName: string,
    region: Exclude<RegionScope, 'All'>
  ) => void;
  onRemoveTerritory: (id: string) => void;
  onInspectInWorkbench: (territory: SalesTerritory) => void;
  isSyncingAll: boolean;
  lastGlobalSyncIso: string | null;
}

const REGIONS: RegionScope[] = ['All', 'Americas', 'EMEA', 'APAC'];

function formatTemp(celsius: number, unit: 'C' | 'F'): string {
  if (unit === 'F') {
    return `${((celsius * 9) / 5 + 32).toFixed(1)}°F`;
  }
  return `${celsius.toFixed(1)}°C`;
}

function formatLocalTime(iso: string): string {
  const parts = iso.split('T');
  if (parts.length === 2) {
    return parts[1].slice(0, 5);
  }
  return iso;
}

export function SalesMonitorView({
  territories,
  selectedTerritoryId,
  onSelectTerritory,
  onSyncAll,
  onSyncOne,
  onAddTerritory,
  onRemoveTerritory,
  onInspectInWorkbench,
  isSyncingAll,
  lastGlobalSyncIso,
}: SalesMonitorViewProps) {
  const [regionFilter, setRegionFilter] = useState<RegionScope>('All');
  const [tempUnit, setTempUnit] = useState<'C' | 'F'>('C');
  const [filterText, setFilterText] = useState('');
  const [showAddPanel, setShowAddPanel] = useState(false);

  // Geocoding onboarding state
  const [cityQuery, setCityQuery] = useState('');
  const [isSearchingCity, setIsSearchingCity] = useState(false);
  const [cityResults, setCityResults] = useState<GeocodedCityCandidate[]>([]);
  const [citySearchError, setCitySearchError] = useState<string | null>(null);
  const [selectedCandidate, setSelectedCandidate] =
    useState<GeocodedCityCandidate | null>(null);
  const [newRepName, setNewRepName] = useState('');
  const [newTerritoryName, setNewTerritoryName] = useState('');
  const [newRegion, setNewRegion] =
    useState<Exclude<RegionScope, 'All'>>('Americas');

  const filteredTerritories = territories.filter((t) => {
    const matchesRegion = regionFilter === 'All' || t.region === regionFilter;
    const q = filterText.trim().toLowerCase();
    const matchesText =
      !q ||
      t.city.toLowerCase().includes(q) ||
      t.territoryName.toLowerCase().includes(q) ||
      t.repName.toLowerCase().includes(q);
    return matchesRegion && matchesText;
  });

  const selectedTerritory =
    territories.find((t) => t.id === selectedTerritoryId) ??
    filteredTerritories[0] ??
    territories[0];

  const loadedCount = territories.filter((t) => Boolean(t.weather)).length;
  const nominalCount = territories.filter((t) => {
    if (!t.weather) return false;
    return (
      interpretWmoWeather(
        t.weather.weatherCode,
        t.weather.windSpeedKmh,
        t.weather.precipitationMm
      ).severity === 'Nominal'
    );
  }).length;
  const alertCount = territories.filter((t) => {
    if (!t.weather) return false;
    const sev = interpretWmoWeather(
      t.weather.weatherCode,
      t.weather.windSpeedKmh,
      t.weather.precipitationMm
    ).severity;
    return sev === 'Caution' || sev === 'Severe';
  }).length;

  const avgLatency =
    loadedCount > 0
      ? Math.round(
          territories.reduce(
            (sum, t) => sum + (t.weather?.latencyMs ?? 0),
            0
          ) / loadedCount
        )
      : 0;

  const handleCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityQuery.trim()) return;
    setIsSearchingCity(true);
    setCitySearchError(null);
    setSelectedCandidate(null);
    try {
      const res = await searchPublicGeocodingCities(cityQuery);
      setCityResults(res.results);
      if (res.results.length === 0) {
        setCitySearchError('No matching cities returned from Open-Meteo Geocoding API.');
      }
    } catch (err) {
      setCitySearchError(
        err instanceof Error ? err.message : 'Geocoding lookup failed.'
      );
    } finally {
      setIsSearchingCity(false);
    }
  };

  const handleConfirmAddTerritory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidate) return;
    onAddTerritory(
      selectedCandidate,
      newRepName.trim() || 'Field Representative',
      newTerritoryName.trim() || `${selectedCandidate.name} Territory`,
      newRegion
    );
    setCityQuery('');
    setCityResults([]);
    setSelectedCandidate(null);
    setNewRepName('');
    setNewTerritoryName('');
    setShowAddPanel(false);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      {/* Page Title & Live Sync Strip */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            Remote Sales Territory Weather Monitor
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Real-time meteorological telemetry from the public Open-Meteo API for
            field account executives, client travel planning, and meeting risk
            advisories.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center p-0.5 bg-slate-100 border border-[#DDE3DF] rounded-lg">
            <button
              type="button"
              onClick={() => setTempUnit('C')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tempUnit === 'C'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              °C / km/h
            </button>
            <button
              type="button"
              onClick={() => setTempUnit('F')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tempUnit === 'F'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              °F / km/h
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowAddPanel((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-[#DDE3DF] rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add Territory
          </button>

          <button
            type="button"
            onClick={() => void onSyncAll()}
            disabled={isSyncingAll}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0B1914] rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 ${isSyncingAll ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {isSyncingAll ? 'Syncing Live...' : 'Sync All Live'}
          </button>
        </div>
      </div>

      {/* 4-Column Flat KPI Summary Strip */}
      <div className="bg-white border border-[#DDE3DF] rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">
            Active Sales Hubs
          </div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
            {territories.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {territories.reduce((sum, t) => sum + t.activeAccounts, 0)} client
            accounts covered
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">
            Nominal Field Conditions
          </div>
          <div className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">
            {nominalCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Clear for on-site visits
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">
            Weather Advisories
          </div>
          <div className="mt-1 text-2xl font-semibold text-amber-700 tabular-nums">
            {alertCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Caution or severe travel alerts
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">
            Public API Response Avg
          </div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {avgLatency > 0 ? `${avgLatency} ms` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {lastGlobalSyncIso
              ? `Synced ${new Date(lastGlobalSyncIso).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}`
              : 'Awaiting live fetch'}
          </div>
        </div>
      </div>

      {/* Add Territory Geocoding Panel */}
      {showAddPanel && (
        <section
          aria-label="Onboard Sales Territory via Geocoding API"
          className="bg-white border border-[#DDE3DF] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Onboard Territory via Open-Meteo Geocoding API
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Calls <span className="font-mono">geocoding-api.open-meteo.com/v1/search</span> to resolve live GPS coordinates and timezone.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddPanel(false)}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              aria-label="Close onboarding panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleCitySearch} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="Search any global city (e.g. Toronto, Singapore, Sydney, Paris)..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
              />
            </div>
            <button
              type="submit"
              disabled={isSearchingCity || !cityQuery.trim()}
              className="px-4 py-2 text-sm font-medium text-white bg-[#059669] rounded-lg hover:bg-[#047857] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSearchingCity ? 'Searching...' : 'Search City'}
            </button>
          </form>

          {citySearchError && (
            <p className="text-xs text-red-600">{citySearchError}</p>
          )}

          {cityResults.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {cityResults.map((cand) => {
                const isSelected = selectedCandidate?.id === cand.id;
                return (
                  <button
                    key={cand.id}
                    type="button"
                    onClick={() => {
                      setSelectedCandidate(cand);
                      setNewTerritoryName(`${cand.name} Hub`);
                    }}
                    className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#059669] bg-emerald-50/50'
                        : 'border-[#DDE3DF] hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-sm font-medium text-slate-900">
                      {cand.name}, {cand.country_code}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 truncate">
                      {[cand.admin1, cand.country].filter(Boolean).join(', ')}
                    </div>
                    <div className="text-xs font-mono text-slate-500 mt-1 tabular-nums">
                      {cand.latitude.toFixed(3)}, {cand.longitude.toFixed(3)} ·{' '}
                      {cand.timezone}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {selectedCandidate && (
            <form
              onSubmit={handleConfirmAddTerritory}
              className="pt-3 border-t border-[#DDE3DF] grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
            >
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Sales Rep Name
                </label>
                <input
                  type="text"
                  value={newRepName}
                  onChange={(e) => setNewRepName(e.target.value)}
                  placeholder="e.g. Nadia Kim"
                  className="w-full px-3 py-2 text-sm border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Territory Label
                </label>
                <input
                  type="text"
                  value={newTerritoryName}
                  onChange={(e) => setNewTerritoryName(e.target.value)}
                  placeholder="e.g. Benelux Field Hub"
                  className="w-full px-3 py-2 text-sm border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Sales Region
                </label>
                <select
                  value={newRegion}
                  onChange={(e) =>
                    setNewRegion(
                      e.target.value as Exclude<RegionScope, 'All'>
                    )
                  }
                  className="w-full px-3 py-2 text-sm border border-[#DDE3DF] rounded-lg bg-white focus:outline-none focus:border-[#059669]"
                >
                  <option value="Americas">Americas</option>
                  <option value="EMEA">EMEA</option>
                  <option value="APAC">APAC</option>
                </select>
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-[#0B1914] rounded-lg hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                Add & Fetch Weather
              </button>
            </form>
          )}
        </section>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 border border-[#DDE3DF] rounded-lg w-fit">
          {REGIONS.map((region) => (
            <button
              key={region}
              type="button"
              onClick={() => setRegionFilter(region)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                regionFilter === region
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {region === 'All' ? 'All Regions' : region}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter by city, territory, or rep..."
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
          />
        </div>
      </div>

      {/* Main Split: High-Density Territory Grid + Right Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Territory Telemetry Table */}
        <div className="xl:col-span-8 bg-white border border-[#DDE3DF] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#DDE3DF] bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Territory &amp; Rep</th>
                  <th className="py-3 px-3">Condition</th>
                  <th className="py-3 px-3">Travel Status</th>
                  <th className="py-3 px-3 text-right">Temp</th>
                  <th className="py-3 px-3 text-right">Wind</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredTerritories.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 px-4 text-center text-sm text-slate-500"
                    >
                      No sales territories match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredTerritories.map((territory) => {
                    const isSelected = selectedTerritory?.id === territory.id;
                    const w = territory.weather;
                    const interp = w
                      ? interpretWmoWeather(
                          w.weatherCode,
                          w.windSpeedKmh,
                          w.precipitationMm
                        )
                      : null;

                    return (
                      <tr
                        key={territory.id}
                        onClick={() => onSelectTerritory(territory.id)}
                        className={`transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-50/50'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">
                            {territory.city}, {territory.countryCode}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {territory.repName} · {territory.territoryName}
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          {territory.isLoading ? (
                            <span className="text-xs text-slate-400">
                              Fetching live...
                            </span>
                          ) : territory.error ? (
                            <span className="text-xs text-red-600">
                              Sync error
                            </span>
                          ) : w && interp ? (
                            <div className="flex items-center gap-2">
                              <WeatherIcon kind={interp.icon} />
                              <div>
                                <div className="text-slate-800 font-medium">
                                  {interp.label}
                                </div>
                                <div className="text-xs text-slate-500 font-mono tabular-nums">
                                  Local {formatLocalTime(w.localTimeIso)}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">
                              Pending
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3">
                          {interp ? (
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                                interp.severity === 'Nominal'
                                  ? 'text-emerald-700'
                                  : interp.severity === 'Caution'
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                              }`}
                            >
                              {interp.severity === 'Nominal' ? (
                                <CheckCircle2
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                              ) : (
                                <AlertTriangle
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                              )}
                              {interp.severity}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>

                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 font-medium">
                          {w ? formatTemp(w.temperatureC, tempUnit) : '—'}
                        </td>

                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                          {w ? `${w.windSpeedKmh.toFixed(1)} km/h` : '—'}
                        </td>

                        <td
                          className="py-3 px-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void onSyncOne(territory.id)}
                              title="Refresh live weather"
                              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
                              aria-label={`Refresh ${territory.city}`}
                            >
                              <RefreshCw
                                className={`w-3.5 h-3.5 ${
                                  territory.isLoading ? 'animate-spin' : ''
                                }`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => onInspectInWorkbench(territory)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#059669] hover:text-[#047857] whitespace-nowrap cursor-pointer"
                            >
                              API Request
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Detail Inspector */}
        <aside className="xl:col-span-4 bg-white border border-[#DDE3DF] rounded-xl p-5 space-y-5">
          {selectedTerritory ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500">
                    {selectedTerritory.region} · {selectedTerritory.territoryName}
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
                    {selectedTerritory.city}, {selectedTerritory.countryCode}
                  </h2>
                  <div className="text-xs text-slate-600 mt-1 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    <span className="font-mono tabular-nums">
                      {selectedTerritory.latitude.toFixed(4)},{' '}
                      {selectedTerritory.longitude.toFixed(4)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedTerritory.timezone}</span>
                  </div>
                </div>

                {territories.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemoveTerritory(selectedTerritory.id)}
                    className="text-xs text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>

              {/* Rep Details */}
              <div className="pt-4 border-t border-[#DDE3DF] flex items-center justify-between text-sm">
                <div>
                  <div className="font-medium text-slate-900">
                    {selectedTerritory.repName}
                  </div>
                  <div className="text-xs text-slate-500">
                    {selectedTerritory.repRole} ·{' '}
                    {selectedTerritory.activeAccounts} accounts
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onInspectInWorkbench(selectedTerritory)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#047857] bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open in Postman Runner
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {selectedTerritory.weather ? (
                <>
                  {(() => {
                    const w = selectedTerritory.weather!;
                    const interp = interpretWmoWeather(
                      w.weatherCode,
                      w.windSpeedKmh,
                      w.precipitationMm
                    );
                    return (
                      <>
                        {/* Current Telemetry Grid */}
                        <div className="pt-4 border-t border-[#DDE3DF] space-y-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                              <WeatherIcon
                                kind={interp.icon}
                                className="w-6 h-6"
                              />
                              <div>
                                <div className="text-sm font-semibold text-slate-900">
                                  {interp.label}
                                </div>
                                <div className="text-xs text-slate-500 font-mono tabular-nums">
                                  WMO Code {w.weatherCode} · {w.latencyMs} ms
                                </div>
                              </div>
                            </div>
                            <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                              {formatTemp(w.temperatureC, tempUnit)}
                            </div>
                          </div>

                          <p className="text-xs text-slate-700 bg-slate-50 border border-[#DDE3DF] rounded-lg p-3 leading-relaxed">
                            <span className="font-semibold text-slate-900">
                              Field Advisory ({interp.severity}):{' '}
                            </span>
                            {interp.fieldGuidance}
                          </p>

                          <div className="grid grid-cols-3 gap-3 pt-1 text-xs">
                            <div>
                              <div className="text-slate-500">Feels Like</div>
                              <div className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                                {formatTemp(w.apparentTemperatureC, tempUnit)}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-500">Humidity</div>
                              <div className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                                {w.humidityPct}%
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-500">Precip / Cloud</div>
                              <div className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                                {w.precipitationMm} mm · {w.cloudCoverPct}%
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* 5-Day Outlook */}
                        <div className="pt-4 border-t border-[#DDE3DF]">
                          <h3 className="text-xs font-semibold text-slate-700 mb-2.5">
                            5-Day Field Travel Outlook
                          </h3>
                          <div className="divide-y divide-slate-100">
                            {w.daily.map((day) => {
                              const dInterp = interpretWmoWeather(
                                day.weatherCode,
                                day.windMax,
                                0
                              );
                              return (
                                <div
                                  key={day.date}
                                  className="py-2 flex items-center justify-between text-xs gap-2"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <WeatherIcon
                                      kind={dInterp.icon}
                                      className="w-3.5 h-3.5 shrink-0"
                                    />
                                    <span className="font-mono text-slate-700 tabular-nums">
                                      {day.date.slice(5)}
                                    </span>
                                    <span className="text-slate-500 truncate">
                                      {dInterp.label}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                                    <span className="text-slate-500 inline-flex items-center gap-1">
                                      <Wind className="w-3 h-3" aria-hidden="true" />
                                      {day.windMax.toFixed(0)}
                                    </span>
                                    <span className="text-slate-900 font-medium">
                                      {formatTemp(day.tempMin, tempUnit)} /{' '}
                                      {formatTemp(day.tempMax, tempUnit)}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </>
              ) : (
                <div className="pt-6 border-t border-[#DDE3DF] text-xs text-slate-500">
                  Loading live meteorological telemetry for {selectedTerritory.city}...
                </div>
              )}
            </>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
