import { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  FileText,
  FolderOpen,
  History,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  ApiEndpointItem,
  RequestHistoryEntry,
  SavedApiResponse,
} from '../types/weatherApi';
import {
  buildRequestUrl,
  formatBytes,
  generateCurlSnippet,
  generateFetchSnippet,
} from '../utils/postmanExport';

interface ApiWorkbenchViewProps {
  endpoints: ApiEndpointItem[];
  selectedEndpointId: string;
  onSelectEndpoint: (id: string) => void;
  onUpdateEndpoint: (updated: ApiEndpointItem) => void;
  onAddEndpoint: () => void;
  onExecuteEndpoint: (endpoint: ApiEndpointItem) => Promise<SavedApiResponse | null>;
  onSaveResponseExample: (endpointId: string, response: SavedApiResponse) => void;
  onDeleteSavedResponse: (endpointId: string, responseId: string) => void;
  activeResponses: Record<string, SavedApiResponse>;
  executingEndpointId: string | null;
  history: RequestHistoryEntry[];
}

type RequestTab = 'params' | 'headers' | 'docs' | 'code';
type ResponseTab = 'pretty' | 'raw' | 'headers' | 'examples';

export function ApiWorkbenchView({
  endpoints,
  selectedEndpointId,
  onSelectEndpoint,
  onUpdateEndpoint,
  onAddEndpoint,
  onExecuteEndpoint,
  onSaveResponseExample,
  onDeleteSavedResponse,
  activeResponses,
  executingEndpointId,
  history,
}: ApiWorkbenchViewProps) {
  const [reqTab, setReqTab] = useState<RequestTab>('params');
  const [resTab, setResTab] = useState<ResponseTab>('pretty');
  const [sidebarMode, setSidebarMode] = useState<'collection' | 'history'>(
    'collection'
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selectedEndpoint =
    endpoints.find((ep) => ep.id === selectedEndpointId) ?? endpoints[0];

  const liveUrl = useMemo(
    () => (selectedEndpoint ? buildRequestUrl(selectedEndpoint) : ''),
    [selectedEndpoint]
  );

  const latestResponse = selectedEndpoint
    ? activeResponses[selectedEndpoint.id] ??
      selectedEndpoint.savedResponses[0] ??
      null
    : null;

  const groupedFolders = useMemo(() => {
    const map = new Map<string, ApiEndpointItem[]>();
    for (const ep of endpoints) {
      const list = map.get(ep.folder) ?? [];
      list.push(ep);
      map.set(ep.folder, list);
    }
    return Array.from(map.entries());
  }, [endpoints]);

  const handleCopy = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(label);
    setTimeout(() => setCopiedId(null), 1600);
  };

  if (!selectedEndpoint) return null;

  const isRunning = executingEndpointId === selectedEndpoint.id;

  const updateParam = (
    paramId: string,
    patch: Partial<ApiEndpointItem['queryParams'][number]>
  ) => {
    onUpdateEndpoint({
      ...selectedEndpoint,
      queryParams: selectedEndpoint.queryParams.map((p) =>
        p.id === paramId ? { ...p, ...patch } : p
      ),
    });
  };

  const addParam = () => {
    onUpdateEndpoint({
      ...selectedEndpoint,
      queryParams: [
        ...selectedEndpoint.queryParams,
        {
          id: `p-${Date.now()}`,
          key: '',
          value: '',
          type: 'string',
          required: false,
          enabled: true,
          description: '',
        },
      ],
    });
  };

  const removeParam = (paramId: string) => {
    onUpdateEndpoint({
      ...selectedEndpoint,
      queryParams: selectedEndpoint.queryParams.filter((p) => p.id !== paramId),
    });
  };

  const updateHeader = (
    headerId: string,
    patch: Partial<ApiEndpointItem['headers'][number]>
  ) => {
    onUpdateEndpoint({
      ...selectedEndpoint,
      headers: selectedEndpoint.headers.map((h) =>
        h.id === headerId ? { ...h, ...patch } : h
      ),
    });
  };

  const addHeader = () => {
    onUpdateEndpoint({
      ...selectedEndpoint,
      headers: [
        ...selectedEndpoint.headers,
        { id: `h-${Date.now()}`, key: '', value: '', enabled: true },
      ],
    });
  };

  const removeHeader = (headerId: string) => {
    onUpdateEndpoint({
      ...selectedEndpoint,
      headers: selectedEndpoint.headers.filter((h) => h.id !== headerId),
    });
  };

  const isAlreadySaved = Boolean(
    latestResponse &&
      selectedEndpoint.savedResponses.some((r) => r.id === latestResponse.id)
  );

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar: Postman Collection Explorer */}
        <aside className="lg:col-span-3 bg-white border border-[#DDE3DF] rounded-xl overflow-hidden">
          <div className="p-3 border-b border-[#DDE3DF] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setSidebarMode('collection')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  sidebarMode === 'collection'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                Collection
              </button>
              <button
                type="button"
                onClick={() => setSidebarMode('history')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  sidebarMode === 'history'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                History ({history.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onAddEndpoint}
              title="Add custom API request"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
              aria-label="New API Request"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {sidebarMode === 'collection' ? (
            <div className="divide-y divide-slate-200">
              {groupedFolders.map(([folderName, list]) => (
                <div key={folderName} className="p-3 space-y-1">
                  <div className="px-2 py-1 text-xs font-semibold text-slate-500">
                    {folderName}
                  </div>
                  {list.map((ep) => {
                    const active = ep.id === selectedEndpoint.id;
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => onSelectEndpoint(ep.id)}
                        className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                          active
                            ? 'bg-emerald-50 text-slate-900 font-medium'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[11px] font-semibold text-emerald-700 shrink-0">
                            {ep.method}
                          </span>
                          <span className="text-xs truncate">{ep.name}</span>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                          {ep.savedResponses.length}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-slate-200 max-h-[560px] overflow-y-auto">
              {history.length === 0 ? (
                <div className="p-5 text-xs text-slate-500 text-center">
                  No live requests executed yet. Click Send on any endpoint to
                  log HTTP calls here.
                </div>
              ) : (
                history.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectEndpoint(item.endpointId)}
                    className="w-full text-left p-3 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-emerald-700">
                        {item.method} · {item.status}
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {item.latencyMs} ms
                      </span>
                    </div>
                    <div className="text-xs font-medium text-slate-800 mt-1 truncate">
                      {item.endpointName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                      {new Date(item.timestampIso).toLocaleTimeString()}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </aside>

        {/* Right Main Workbench */}
        <div className="lg:col-span-9 space-y-6">
          {/* Request Builder Card */}
          <section className="bg-white border border-[#DDE3DF] rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-xs text-slate-500">
                  {selectedEndpoint.folder}
                </div>
                <h1 className="text-lg font-semibold text-slate-900">
                  {selectedEndpoint.name}
                </h1>
              </div>

              <div className="text-xs text-slate-500 tabular-nums">
                {selectedEndpoint.savedResponses.length} documented example
                {selectedEndpoint.savedResponses.length === 1 ? '' : 's'}
              </div>
            </div>

            {/* Postman URL + Send Bar */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2">
              <div className="flex-1 flex items-center bg-slate-50 border border-[#DDE3DF] rounded-lg overflow-hidden focus-within:border-[#059669]">
                <span className="px-3 py-2.5 text-xs font-mono font-semibold text-emerald-700 border-r border-[#DDE3DF] bg-white shrink-0">
                  {selectedEndpoint.method}
                </span>
                <input
                  type="text"
                  value={selectedEndpoint.baseUrl}
                  onChange={(e) =>
                    onUpdateEndpoint({
                      ...selectedEndpoint,
                      baseUrl: e.target.value,
                    })
                  }
                  aria-label="Endpoint Base URL"
                  className="w-full px-3 py-2 text-xs font-mono text-slate-800 bg-transparent focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => void onExecuteEndpoint(selectedEndpoint)}
                disabled={isRunning}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-[#059669] rounded-lg hover:bg-[#047857] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                {isRunning ? 'Sending...' : 'Send'}
              </button>
            </div>

            {/* Resolved Query Preview */}
            <div className="flex items-center justify-between gap-3 px-3 py-2 bg-slate-50 border border-[#DDE3DF] rounded-lg">
              <div className="text-xs font-mono text-slate-600 truncate">
                {liveUrl}
              </div>
              <button
                type="button"
                onClick={() => void handleCopy(liveUrl, 'url')}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedId === 'url' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy URL
                  </>
                )}
              </button>
            </div>

            {/* Request Config Tabs */}
            <div className="border-b border-[#DDE3DF] flex items-center gap-6 overflow-x-auto">
              {(
                [
                  {
                    id: 'params',
                    label: `Query Params (${selectedEndpoint.queryParams.filter((p) => p.enabled).length})`,
                  },
                  {
                    id: 'headers',
                    label: `Headers (${selectedEndpoint.headers.filter((h) => h.enabled).length})`,
                  },
                  { id: 'docs', label: 'Documentation' },
                  { id: 'code', label: 'cURL / Fetch' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReqTab(tab.id)}
                  className={`py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    reqTab === tab.id
                      ? 'border-[#059669] text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Params Editor */}
            {reqTab === 'params' && (
              <div className="space-y-3">
                <div className="overflow-x-auto border border-[#DDE3DF] rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-[#DDE3DF] text-slate-500">
                        <th className="py-2 px-3 w-10">On</th>
                        <th className="py-2 px-3">Key</th>
                        <th className="py-2 px-3">Value</th>
                        <th className="py-2 px-3">Description</th>
                        <th className="py-2 px-3 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {selectedEndpoint.queryParams.map((param) => (
                        <tr key={param.id}>
                          <td className="py-2 px-3">
                            <input
                              type="checkbox"
                              checked={param.enabled}
                              onChange={(e) =>
                                updateParam(param.id, {
                                  enabled: e.target.checked,
                                })
                              }
                              aria-label={`Enable ${param.key}`}
                              className="rounded border-slate-300 text-[#059669]"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={param.key}
                              onChange={(e) =>
                                updateParam(param.id, { key: e.target.value })
                              }
                              placeholder="key"
                              className="w-full font-mono text-slate-900 bg-transparent focus:outline-none"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={param.value}
                              onChange={(e) =>
                                updateParam(param.id, { value: e.target.value })
                              }
                              placeholder="value"
                              className="w-full font-mono text-slate-700 bg-transparent focus:outline-none"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={param.description}
                              onChange={(e) =>
                                updateParam(param.id, {
                                  description: e.target.value,
                                })
                              }
                              placeholder="Parameter description"
                              className="w-full text-slate-600 bg-transparent focus:outline-none"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => removeParam(param.id)}
                              className="text-slate-400 hover:text-red-600 cursor-pointer"
                              aria-label="Remove parameter"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <button
                  type="button"
                  onClick={addParam}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#059669] hover:text-[#047857] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Query Parameter
                </button>
              </div>
            )}

            {/* Headers Editor */}
            {reqTab === 'headers' && (
              <div className="space-y-3">
                <div className="overflow-x-auto border border-[#DDE3DF] rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-[#DDE3DF] text-slate-500">
                        <th className="py-2 px-3 w-10">On</th>
                        <th className="py-2 px-3">Header Key</th>
                        <th className="py-2 px-3">Value</th>
                        <th className="py-2 px-3 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {selectedEndpoint.headers.map((header) => (
                        <tr key={header.id}>
                          <td className="py-2 px-3">
                            <input
                              type="checkbox"
                              checked={header.enabled}
                              onChange={(e) =>
                                updateHeader(header.id, {
                                  enabled: e.target.checked,
                                })
                              }
                              aria-label={`Enable ${header.key}`}
                              className="rounded border-slate-300 text-[#059669]"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={header.key}
                              onChange={(e) =>
                                updateHeader(header.id, { key: e.target.value })
                              }
                              placeholder="Header"
                              className="w-full font-mono text-slate-900 bg-transparent focus:outline-none"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={header.value}
                              onChange={(e) =>
                                updateHeader(header.id, {
                                  value: e.target.value,
                                })
                              }
                              placeholder="Value"
                              className="w-full font-mono text-slate-700 bg-transparent focus:outline-none"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => removeHeader(header.id)}
                              className="text-slate-400 hover:text-red-600 cursor-pointer"
                              aria-label="Remove header"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <button
                  type="button"
                  onClick={addHeader}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#059669] hover:text-[#047857] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Header
                </button>
              </div>
            )}

            {/* Documentation Editor */}
            {reqTab === 'docs' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Request Name
                  </label>
                  <input
                    type="text"
                    value={selectedEndpoint.name}
                    onChange={(e) =>
                      onUpdateEndpoint({
                        ...selectedEndpoint,
                        name: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Collection Folder
                  </label>
                  <input
                    type="text"
                    value={selectedEndpoint.folder}
                    onChange={(e) =>
                      onUpdateEndpoint({
                        ...selectedEndpoint,
                        folder: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Endpoint Documentation
                  </label>
                  <textarea
                    rows={3}
                    value={selectedEndpoint.description}
                    onChange={(e) =>
                      onUpdateEndpoint({
                        ...selectedEndpoint,
                        description: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Remote Sales Business Use Case
                  </label>
                  <textarea
                    rows={2}
                    value={selectedEndpoint.businessUseCase}
                    onChange={(e) =>
                      onUpdateEndpoint({
                        ...selectedEndpoint,
                        businessUseCase: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
                  />
                </div>
              </div>
            )}

            {/* cURL / Fetch Snippets */}
            {reqTab === 'code' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-[#DDE3DF] rounded-lg overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b border-[#DDE3DF] flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">cURL</span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          generateCurlSnippet(selectedEndpoint),
                          'curl'
                        )
                      }
                      className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      {copiedId === 'curl' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-3 text-xs font-mono text-slate-800 overflow-x-auto bg-white">
                    {generateCurlSnippet(selectedEndpoint)}
                  </pre>
                </div>

                <div className="border border-[#DDE3DF] rounded-lg overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b border-[#DDE3DF] flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">
                      JavaScript Fetch
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          generateFetchSnippet(selectedEndpoint),
                          'fetch'
                        )
                      }
                      className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      {copiedId === 'fetch' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-3 text-xs font-mono text-slate-800 overflow-x-auto bg-white">
                    {generateFetchSnippet(selectedEndpoint)}
                  </pre>
                </div>
              </div>
            )}
          </section>

          {/* Response Inspector Pane */}
          <section className="bg-white border border-[#DDE3DF] rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-sm font-semibold text-slate-900">
                  Response
                </h2>
                {latestResponse && (
                  <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-600">
                    <span
                      className={`font-semibold ${
                        latestResponse.status >= 200 &&
                        latestResponse.status < 300
                          ? 'text-emerald-700'
                          : 'text-red-600'
                      }`}
                    >
                      {latestResponse.status} {latestResponse.statusText}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{latestResponse.latencyMs} ms</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(latestResponse.sizeBytes)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {new Date(
                        latestResponse.capturedAtIso
                      ).toLocaleTimeString()}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {latestResponse && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          JSON.stringify(latestResponse.body, null, 2),
                          'json'
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-[#DDE3DF] rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      {copiedId === 'json' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Copied JSON
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy JSON
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isAlreadySaved}
                      onClick={() =>
                        onSaveResponseExample(
                          selectedEndpoint.id,
                          latestResponse
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0B1914] rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      {isAlreadySaved
                        ? 'Example Documented'
                        : 'Save as Example'}
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Response Sub-tabs */}
            <div className="border-b border-[#DDE3DF] flex items-center gap-6">
              {(
                [
                  { id: 'pretty', label: 'Pretty JSON' },
                  { id: 'raw', label: 'Raw' },
                  { id: 'headers', label: 'Headers' },
                  {
                    id: 'examples',
                    label: `Saved Examples (${selectedEndpoint.savedResponses.length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setResTab(tab.id)}
                  className={`py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    resTab === tab.id
                      ? 'border-[#059669] text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {!latestResponse && resTab !== 'examples' ? (
              <div className="py-12 text-center space-y-3">
                <FileText
                  className="w-8 h-8 text-slate-300 mx-auto"
                  aria-hidden="true"
                />
                <div className="text-sm font-medium text-slate-700">
                  No response captured for this endpoint yet
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Click Send to call the live Open-Meteo public API, inspect the
                  real JSON payload, and save it as a documented Postman
                  example.
                </p>
              </div>
            ) : resTab === 'pretty' && latestResponse ? (
              <pre className="p-4 bg-[#0B1914] text-slate-100 rounded-lg text-xs font-mono overflow-x-auto max-h-[440px] leading-relaxed">
                {JSON.stringify(latestResponse.body, null, 2)}
              </pre>
            ) : resTab === 'raw' && latestResponse ? (
              <pre className="p-4 bg-slate-50 border border-[#DDE3DF] text-slate-800 rounded-lg text-xs font-mono overflow-x-auto max-h-[440px] break-all whitespace-pre-wrap">
                {JSON.stringify(latestResponse.body)}
              </pre>
            ) : resTab === 'headers' && latestResponse ? (
              <div className="border border-[#DDE3DF] rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-[#DDE3DF] text-slate-500">
                      <th className="py-2 px-3">Response Header</th>
                      <th className="py-2 px-3">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono">
                    {Object.entries(latestResponse.headers).length === 0 ? (
                      <tr>
                        <td
                          colSpan={2}
                          className="py-4 px-3 text-slate-500 font-sans"
                        >
                          No CORS-exposed headers returned for this response.
                        </td>
                      </tr>
                    ) : (
                      Object.entries(latestResponse.headers).map(([k, v]) => (
                        <tr key={k}>
                          <td className="py-2 px-3 text-slate-900 font-medium">
                            {k}
                          </td>
                          <td className="py-2 px-3 text-slate-600">{v}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="space-y-3">
                {selectedEndpoint.savedResponses.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    No saved examples yet. Execute a live request and click Save
                    as Example.
                  </div>
                ) : (
                  selectedEndpoint.savedResponses.map((ex) => (
                    <div
                      key={ex.id}
                      className="border border-[#DDE3DF] rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900">
                          {ex.name}
                        </div>
                        <div className="text-xs font-mono text-slate-500 mt-0.5 truncate">
                          {ex.status} {ex.statusText} · {ex.latencyMs} ms ·{' '}
                          {formatBytes(ex.sizeBytes)} ·{' '}
                          {new Date(ex.capturedAtIso).toLocaleString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setResTab('pretty');
                          }}
                          className="text-xs font-medium text-[#059669] hover:text-[#047857] cursor-pointer"
                        >
                          View JSON
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onDeleteSavedResponse(selectedEndpoint.id, ex.id)
                          }
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          aria-label="Delete saved example"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
