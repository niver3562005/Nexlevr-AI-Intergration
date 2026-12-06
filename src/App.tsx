import { useCallback, useEffect, useState } from 'react';
import { ApiKeysGuideView } from './components/ApiKeysGuideView';
import { ApiWorkbenchView } from './components/ApiWorkbenchView';
import { ArchitecturePlanView } from './components/ArchitecturePlanView';
import { BusinessDataAiView } from './components/BusinessDataAiView';
import { ContentAutomationView } from './components/ContentAutomationView';
import { CustomMcpServerView } from './components/CustomMcpServerView';
import { LeftRail, QUEST_ENTRIES } from './components/LeftRail';
import { McpPermissionsView } from './components/McpPermissionsView';
import { PublishModal } from './components/PublishModal';
import { PublishedDocsView } from './components/PublishedDocsView';
import { ReliableMcpView } from './components/ReliableMcpView';
import { SalesMonitorView } from './components/SalesMonitorView';
import { TopBar } from './components/TopBar';
import {
  INITIAL_COLLECTION_META,
  INITIAL_ENDPOINTS,
  INITIAL_TERRITORIES,
} from './data/initialCollection';
import type {
  ApiEndpointItem,
  CollectionMeta,
  QuestId,
  RegionScope,
  RequestHistoryEntry,
  SalesTerritory,
  SavedApiResponse,
  TrackFilter,
} from './types/weatherApi';
import {
  executeApiEndpoint,
  fetchTerritoryLiveWeather,
  type GeocodedCityCandidate,
} from './utils/weatherClient';

const STORAGE_KEY_ENDPOINTS = 'fieldcast_collection_endpoints_v1';
const STORAGE_KEY_META = 'fieldcast_collection_meta_v1';

export default function App() {
  const [activeTrack, setActiveTrack] = useState<TrackFilter>('all');
  const [activeQuest, setActiveQuest] = useState<QuestId>('b1-monitor');
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);

  // Remote Sales Territories State
  const [territories, setTerritories] =
    useState<SalesTerritory[]>(INITIAL_TERRITORIES);
  const [selectedTerritoryId, setSelectedTerritoryId] = useState<string>(
    INITIAL_TERRITORIES[0].id
  );
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [lastGlobalSyncIso, setLastGlobalSyncIso] = useState<string | null>(
    null
  );

  // Postman Collection & Workbench State
  const [collectionMeta, setCollectionMeta] = useState<CollectionMeta>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_META);
      if (saved) return JSON.parse(saved) as CollectionMeta;
    } catch {
      // ignore storage errors
    }
    return INITIAL_COLLECTION_META;
  });

  const [endpoints, setEndpoints] = useState<ApiEndpointItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ENDPOINTS);
      if (saved) {
        const parsed = JSON.parse(saved) as ApiEndpointItem[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_ENDPOINTS;
  });

  const [selectedEndpointId, setSelectedEndpointId] = useState<string>(
    INITIAL_ENDPOINTS[0].id
  );
  const [activeResponses, setActiveResponses] = useState<
    Record<string, SavedApiResponse>
  >({});
  const [executingEndpointId, setExecutingEndpointId] = useState<string | null>(
    null
  );
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [history, setHistory] = useState<RequestHistoryEntry[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ENDPOINTS, JSON.stringify(endpoints));
    } catch {
      // ignore quota errors
    }
  }, [endpoints]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_META, JSON.stringify(collectionMeta));
    } catch {
      // ignore quota errors
    }
  }, [collectionMeta]);

  const handleSelectTrack = (track: TrackFilter) => {
    setActiveTrack(track);
    if (track !== 'all') {
      const currentEntry = QUEST_ENTRIES.find((q) => q.id === activeQuest);
      if (!currentEntry || currentEntry.track !== track) {
        const firstInTrack = QUEST_ENTRIES.find((q) => q.track === track);
        if (firstInTrack) setActiveQuest(firstInTrack.id);
      }
    }
  };

  const appendHistory = useCallback((entry: RequestHistoryEntry) => {
    setHistory((prev) => [entry, ...prev].slice(0, 40));
  }, []);

  const syncSingleTerritory = useCallback(
    async (territory: SalesTerritory) => {
      setTerritories((prev) =>
        prev.map((t) =>
          t.id === territory.id ? { ...t, isLoading: true, error: undefined } : t
        )
      );
      try {
        const result = await fetchTerritoryLiveWeather(territory);
        setTerritories((prev) =>
          prev.map((t) =>
            t.id === territory.id
              ? {
                  ...t,
                  weather: result.snapshot,
                  isLoading: false,
                  error: undefined,
                }
              : t
          )
        );
        appendHistory({
          id: `hist-${Date.now()}-${territory.id}`,
          endpointId: 'ep-current-weather',
          endpointName: `Monitor Sync: ${territory.city}`,
          method: 'GET',
          url: result.requestUrl,
          status: result.status,
          latencyMs: result.snapshot.latencyMs,
          sizeBytes: result.sizeBytes,
          timestampIso: result.snapshot.fetchedAtIso,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Weather fetch failed';
        setTerritories((prev) =>
          prev.map((t) =>
            t.id === territory.id ? { ...t, isLoading: false, error: msg } : t
          )
        );
      }
    },
    [appendHistory]
  );

  const handleSyncAll = useCallback(async () => {
    setIsSyncingAll(true);
    await Promise.all(territories.map((t) => syncSingleTerritory(t)));
    setLastGlobalSyncIso(new Date().toISOString());
    setIsSyncingAll(false);
  }, [territories, syncSingleTerritory]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      setIsSyncingAll(true);
      await Promise.all(
        INITIAL_TERRITORIES.map(async (t) => {
          if (!active) return;
          await syncSingleTerritory(t);
        })
      );
      if (active) {
        setLastGlobalSyncIso(new Date().toISOString());
        setIsSyncingAll(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSyncOneById = async (id: string) => {
    const target = territories.find((t) => t.id === id);
    if (!target) return;
    await syncSingleTerritory(target);
    setLastGlobalSyncIso(new Date().toISOString());
  };

  const handleAddTerritory = async (
    candidate: GeocodedCityCandidate,
    repName: string,
    territoryName: string,
    region: Exclude<RegionScope, 'All'>
  ) => {
    const newTerritory: SalesTerritory = {
      id: `city-${candidate.id}-${Date.now()}`,
      territoryName,
      region,
      city: candidate.name,
      countryCode: candidate.country_code || 'INT',
      latitude: candidate.latitude,
      longitude: candidate.longitude,
      timezone: candidate.timezone || 'auto',
      repName,
      repRole: 'Field Account Executive',
      activeAccounts: 18,
      isLoading: true,
    };
    setTerritories((prev) => [newTerritory, ...prev]);
    setSelectedTerritoryId(newTerritory.id);
    await syncSingleTerritory(newTerritory);
    setLastGlobalSyncIso(new Date().toISOString());
  };

  const handleRemoveTerritory = (id: string) => {
    setTerritories((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (selectedTerritoryId === id && next.length > 0) {
        setSelectedTerritoryId(next[0].id);
      }
      return next;
    });
  };

  const handleExecuteEndpoint = useCallback(
    async (endpoint: ApiEndpointItem): Promise<SavedApiResponse | null> => {
      setExecutingEndpointId(endpoint.id);
      const result = await executeApiEndpoint(endpoint);
      setActiveResponses((prev) => ({
        ...prev,
        [endpoint.id]: result.response,
      }));
      appendHistory({
        id: `hist-${Date.now()}-${endpoint.id}`,
        endpointId: endpoint.id,
        endpointName: endpoint.name,
        method: endpoint.method,
        url: result.response.requestUrl,
        status: result.response.status,
        latencyMs: result.response.latencyMs,
        sizeBytes: result.response.sizeBytes,
        timestampIso: result.response.capturedAtIso,
      });
      setExecutingEndpointId(null);
      return result.response;
    },
    [appendHistory]
  );

  const handleSaveResponseExample = useCallback(
    (endpointId: string, response: SavedApiResponse) => {
      setEndpoints((prev) =>
        prev.map((ep) => {
          if (ep.id !== endpointId) return ep;
          const exists = ep.savedResponses.some((r) => r.id === response.id);
          if (exists) return ep;
          return {
            ...ep,
            savedResponses: [response, ...ep.savedResponses].slice(0, 6),
          };
        })
      );
    },
    []
  );

  const handleDeleteSavedResponse = (endpointId: string, responseId: string) => {
    setEndpoints((prev) =>
      prev.map((ep) =>
        ep.id === endpointId
          ? {
              ...ep,
              savedResponses: ep.savedResponses.filter(
                (r) => r.id !== responseId
              ),
            }
          : ep
      )
    );
  };

  const handleUpdateEndpoint = (updated: ApiEndpointItem) => {
    setEndpoints((prev) =>
      prev.map((ep) => (ep.id === updated.id ? updated : ep))
    );
  };

  const handleAddEndpoint = () => {
    const newId = `ep-custom-${Date.now()}`;
    const custom: ApiEndpointItem = {
      id: newId,
      folder: 'Custom Requests',
      name: 'New Weather API Request',
      method: 'GET',
      baseUrl: 'https://api.open-meteo.com/v1/forecast',
      description: 'Custom public weather API request.',
      businessUseCase: 'Ad-hoc territory weather verification.',
      queryParams: [
        {
          id: `p-${Date.now()}-1`,
          key: 'latitude',
          value: '40.7128',
          type: 'number',
          required: true,
          enabled: true,
          description: 'Territory latitude.',
        },
        {
          id: `p-${Date.now()}-2`,
          key: 'longitude',
          value: '-74.0060',
          type: 'number',
          required: true,
          enabled: true,
          description: 'Territory longitude.',
        },
        {
          id: `p-${Date.now()}-3`,
          key: 'current',
          value: 'temperature_2m,wind_speed_10m,weather_code',
          type: 'string',
          required: true,
          enabled: true,
          description: 'Current weather metrics.',
        },
      ],
      headers: [
        {
          id: `h-${Date.now()}`,
          key: 'Accept',
          value: 'application/json',
          enabled: true,
        },
      ],
      savedResponses: [],
    };
    setEndpoints((prev) => [...prev, custom]);
    setSelectedEndpointId(newId);
  };

  const handleInspectTerritoryInWorkbench = async (
    territory: SalesTerritory
  ) => {
    const targetId = 'ep-current-weather';
    const baseEp = endpoints.find((e) => e.id === targetId) ?? endpoints[0];
    if (!baseEp) return;

    const updatedEp: ApiEndpointItem = {
      ...baseEp,
      queryParams: baseEp.queryParams.map((p) => {
        if (p.key === 'latitude') {
          return { ...p, value: territory.latitude.toFixed(4), enabled: true };
        }
        if (p.key === 'longitude') {
          return { ...p, value: territory.longitude.toFixed(4), enabled: true };
        }
        return p;
      }),
    };

    handleUpdateEndpoint(updatedEp);
    setSelectedEndpointId(updatedEp.id);
    setActiveQuest('b1-workbench');
    await handleExecuteEndpoint(updatedEp);
  };

  const handleRunSingleAndCapture = async (endpoint: ApiEndpointItem) => {
    const response = await handleExecuteEndpoint(endpoint);
    if (response && response.status >= 200 && response.status < 300) {
      handleSaveResponseExample(endpoint.id, {
        ...response,
        name: `${response.status} ${response.statusText} — Verified Sample`,
      });
    }
  };

  const handleRunAllAndCapture = async () => {
    setIsBatchRunning(true);
    for (const ep of endpoints) {
      const response = await handleExecuteEndpoint(ep);
      if (response && response.status >= 200 && response.status < 300) {
        handleSaveResponseExample(ep.id, {
          ...response,
          name: `${response.status} ${response.statusText} — Verified Sample`,
        });
      }
    }
    setIsBatchRunning(false);
  };

  const handleConfirmPublish = () => {
    setCollectionMeta((prev) => ({
      ...prev,
      isPublished: true,
      publishedAtIso: new Date().toISOString(),
    }));
    setIsPublishModalOpen(false);
    setActiveQuest('b1-docs');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F4] text-[#0F1B16]">
      <TopBar
        activeTrack={activeTrack}
        onSelectTrack={handleSelectTrack}
        onOpenPublish={() => setIsPublishModalOpen(true)}
      />

      <div className="flex-1 flex flex-col lg:flex-row">
        <LeftRail
          activeTrack={activeTrack}
          activeQuest={activeQuest}
          onSelectQuest={setActiveQuest}
        />

        <main className="flex-1 min-w-0 overflow-y-auto">
          {activeQuest === 'b1-monitor' && (
            <SalesMonitorView
              territories={territories}
              selectedTerritoryId={selectedTerritoryId}
              onSelectTerritory={setSelectedTerritoryId}
              onSyncAll={handleSyncAll}
              onSyncOne={handleSyncOneById}
              onAddTerritory={handleAddTerritory}
              onRemoveTerritory={handleRemoveTerritory}
              onInspectInWorkbench={(t) =>
                void handleInspectTerritoryInWorkbench(t)
              }
              isSyncingAll={isSyncingAll}
              lastGlobalSyncIso={lastGlobalSyncIso}
            />
          )}

          {activeQuest === 'b1-workbench' && (
            <ApiWorkbenchView
              endpoints={endpoints}
              selectedEndpointId={selectedEndpointId}
              onSelectEndpoint={setSelectedEndpointId}
              onUpdateEndpoint={handleUpdateEndpoint}
              onAddEndpoint={handleAddEndpoint}
              onExecuteEndpoint={handleExecuteEndpoint}
              onSaveResponseExample={handleSaveResponseExample}
              onDeleteSavedResponse={handleDeleteSavedResponse}
              activeResponses={activeResponses}
              executingEndpointId={executingEndpointId}
              history={history}
            />
          )}

          {activeQuest === 'b1-docs' && (
            <PublishedDocsView
              meta={collectionMeta}
              endpoints={endpoints}
              onRunAllAndCapture={handleRunAllAndCapture}
              onRunSingleAndCapture={handleRunSingleAndCapture}
              onOpenInWorkbench={(id) => {
                setSelectedEndpointId(id);
                setActiveQuest('b1-workbench');
              }}
              isBatchRunning={isBatchRunning}
              runningEndpointId={executingEndpointId}
            />
          )}

          {activeQuest === 'b2-mcp-client' && <McpPermissionsView />}

          {activeQuest === 'b3-api-keys' && <ApiKeysGuideView />}

          {activeQuest === 'i1-custom-mcp' && <CustomMcpServerView />}

          {activeQuest === 'i2-content-bot' && <ContentAutomationView />}

          {activeQuest === 'i3-business-ai' && <BusinessDataAiView />}

          {activeQuest === 'a1-reliable-mcp' && <ReliableMcpView />}

          {activeQuest === 'a2-architecture' && <ArchitecturePlanView />}
        </main>
      </div>

      <PublishModal
        isOpen={isPublishModalOpen}
        onClose={() => setIsPublishModalOpen(false)}
        meta={collectionMeta}
        onUpdateMeta={setCollectionMeta}
        endpoints={endpoints}
        onRunAllAndCapture={handleRunAllAndCapture}
        onConfirmPublish={handleConfirmPublish}
        isBatchRunning={isBatchRunning}
      />
    </div>
  );
}
