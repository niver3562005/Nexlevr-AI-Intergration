import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Play,
  RefreshCw,
} from 'lucide-react';
import type { ApiEndpointItem, CollectionMeta } from '../types/weatherApi';
import {
  buildMarkdownDocumentation,
  buildPostmanCollectionV21,
  buildRequestUrl,
  formatBytes,
  generateCurlSnippet,
  generateFetchSnippet,
} from '../utils/postmanExport';

interface PublishedDocsViewProps {
  meta: CollectionMeta;
  endpoints: ApiEndpointItem[];
  onRunAllAndCapture: () => Promise<void>;
  onRunSingleAndCapture: (endpoint: ApiEndpointItem) => Promise<void>;
  onOpenInWorkbench: (endpointId: string) => void;
  isBatchRunning: boolean;
  runningEndpointId: string | null;
}

export function PublishedDocsView({
  meta,
  endpoints,
  onRunAllAndCapture,
  onRunSingleAndCapture,
  onOpenInWorkbench,
  isBatchRunning,
  runningEndpointId,
}: PublishedDocsViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [snippetLang, setSnippetLang] = useState<Record<string, 'curl' | 'fetch'>>({});

  const documentedCount = endpoints.filter(
    (e) => e.savedResponses.length > 0
  ).length;

  const handleCopy = async (text: string, key: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleDownloadPostmanJson = () => {
    const collection = buildPostmanCollectionV21(meta, endpoints);
    const blob = new Blob([JSON.stringify(collection, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${meta.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.postman_collection.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadMarkdown = () => {
    const md = buildMarkdownDocumentation(meta, endpoints);
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${meta.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.docs.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      {/* Published Documentation Header */}
      <section className="bg-white border border-[#DDE3DF] rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-3xl">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span
              className={`font-semibold ${
                meta.isPublished ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {meta.isPublished ? 'Published Collection' : 'Draft Collection'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">v{meta.version}</span>
            <span aria-hidden="true">·</span>
            <span>{meta.author}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {documentedCount}/{endpoints.length} endpoints with live responses
            </span>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            {meta.name}
          </h1>

          <p className="text-sm text-slate-600 leading-relaxed">
            {meta.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void onRunAllAndCapture()}
            disabled={isBatchRunning}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#059669] rounded-lg hover:bg-[#047857] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 ${isBatchRunning ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {isBatchRunning
              ? 'Capturing Live Examples...'
              : 'Run & Document All'}
          </button>

          <button
            type="button"
            onClick={handleDownloadPostmanJson}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-[#DDE3DF] rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Postman v2.1 JSON
          </button>

          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-[#DDE3DF] rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Markdown Docs
          </button>
        </div>
      </section>

      {/* Docs Layout: Sticky Outline + Full Endpoint Reference */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Table of Contents */}
        <aside className="lg:col-span-3 bg-white border border-[#DDE3DF] rounded-xl p-4 lg:sticky lg:top-22 space-y-3">
          <div className="text-xs font-semibold text-slate-500">
            Collection Endpoints ({endpoints.length})
          </div>
          <nav aria-label="Documented Endpoints" className="space-y-1">
            {endpoints.map((ep, idx) => (
              <a
                key={ep.id}
                href={`#doc-${ep.id}`}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              >
                <span className="truncate">
                  <span className="font-mono text-emerald-700 font-semibold mr-1.5">
                    {ep.method}
                  </span>
                  {idx + 1}. {ep.name}
                </span>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                  {ep.savedResponses.length > 0 ? '200' : '—'}
                </span>
              </a>
            ))}
          </nav>

          <div className="pt-3 border-t border-[#DDE3DF]">
            <button
              type="button"
              onClick={() =>
                void handleCopy(
                  JSON.stringify(
                    buildPostmanCollectionV21(meta, endpoints),
                    null,
                    2
                  ),
                  'copy-collection'
                )
              }
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-[#DDE3DF] rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              {copiedKey === 'copy-collection' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Collection JSON Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Postman Collection JSON
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Main Endpoint Documentation Reader */}
        <div className="lg:col-span-9 space-y-6">
          {endpoints.map((ep, idx) => {
            const fullUrl = buildRequestUrl(ep);
            const activeLang = snippetLang[ep.id] ?? 'curl';
            const latestExample = ep.savedResponses[0] ?? null;
            const isRunningThis = runningEndpointId === ep.id;

            return (
              <article
                key={ep.id}
                id={`doc-${ep.id}`}
                className="bg-white border border-[#DDE3DF] rounded-xl p-6 space-y-5 scroll-mt-24"
              >
                {/* Endpoint Title & Quick Actions */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500">
                      {ep.folder} · Request {idx + 1} of {endpoints.length}
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      {ep.name}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onRunSingleAndCapture(ep)}
                      disabled={isRunningThis || isBatchRunning}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0B1914] rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      {isRunningThis ? 'Capturing...' : 'Run & Capture Live'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenInWorkbench(ep.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-[#DDE3DF] rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      Edit in Workbench
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Method + Endpoint URL */}
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-50 border border-[#DDE3DF] rounded-lg">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs font-semibold text-emerald-700 shrink-0">
                      {ep.method}
                    </span>
                    <code className="text-xs font-mono text-slate-800 truncate">
                      {fullUrl}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(fullUrl, `url-${ep.id}`)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 shrink-0 cursor-pointer"
                  >
                    {copiedKey === `url-${ep.id}` ? (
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

                {/* Description & Sales Business Value */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-700">
                      Endpoint Overview
                    </div>
                    <p className="text-slate-600 leading-relaxed text-xs">
                      {ep.description}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-700">
                      Remote Sales Team Use Case
                    </div>
                    <p className="text-slate-600 leading-relaxed text-xs">
                      {ep.businessUseCase}
                    </p>
                  </div>
                </div>

                {/* Query Parameter Reference Table */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-700">
                    Query Parameters
                  </h3>
                  <div className="border border-[#DDE3DF] rounded-lg overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-[#DDE3DF] text-slate-500">
                          <th className="py-2 px-3">Parameter</th>
                          <th className="py-2 px-3">Type</th>
                          <th className="py-2 px-3">Requirement</th>
                          <th className="py-2 px-3">Example Value</th>
                          <th className="py-2 px-3">Description</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {ep.queryParams.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2 px-3 font-mono font-medium text-slate-900">
                              {p.key}
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-500">
                              {p.type}
                            </td>
                            <td className="py-2 px-3 text-slate-700">
                              {p.required ? 'Required' : 'Optional'}
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-700 max-w-[200px] truncate">
                              {p.value}
                            </td>
                            <td className="py-2 px-3 text-slate-600">
                              {p.description}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Code & Live Captured Response Side-by-Side */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {/* Request Snippet */}
                  <div className="border border-[#DDE3DF] rounded-lg overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 border-b border-[#DDE3DF] flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSnippetLang((prev) => ({
                              ...prev,
                              [ep.id]: 'curl',
                            }))
                          }
                          className={`text-xs font-medium cursor-pointer ${
                            activeLang === 'curl'
                              ? 'text-slate-900 underline underline-offset-4'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          cURL
                        </button>
                        <span className="text-slate-300">/</span>
                        <button
                          type="button"
                          onClick={() =>
                            setSnippetLang((prev) => ({
                              ...prev,
                              [ep.id]: 'fetch',
                            }))
                          }
                          className={`text-xs font-medium cursor-pointer ${
                            activeLang === 'fetch'
                              ? 'text-slate-900 underline underline-offset-4'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          Fetch JS
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(
                            activeLang === 'curl'
                              ? generateCurlSnippet(ep)
                              : generateFetchSnippet(ep),
                            `code-${ep.id}`
                          )
                        }
                        className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        {copiedKey === `code-${ep.id}` ? (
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
                    <pre className="p-3 text-xs font-mono text-slate-800 bg-white overflow-x-auto max-h-72">
                      {activeLang === 'curl'
                        ? generateCurlSnippet(ep)
                        : generateFetchSnippet(ep)}
                    </pre>
                  </div>

                  {/* Documented Live Response Example */}
                  <div className="border border-[#DDE3DF] rounded-lg overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 border-b border-[#DDE3DF] flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <span className="font-sans font-semibold text-slate-700">
                          Example Response
                        </span>
                        {latestExample && (
                          <>
                            <span className="text-emerald-700 font-semibold">
                              {latestExample.status} {latestExample.statusText}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-500">
                              {latestExample.latencyMs} ms
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-500">
                              {formatBytes(latestExample.sizeBytes)}
                            </span>
                          </>
                        )}
                      </div>
                      {latestExample && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(
                              JSON.stringify(latestExample.body, null, 2),
                              `res-${ep.id}`
                            )
                          }
                          className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          {copiedKey === `res-${ep.id}` ? (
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
                      )}
                    </div>

                    {latestExample ? (
                      <pre className="p-3 text-xs font-mono bg-[#0B1914] text-slate-100 overflow-x-auto max-h-72">
                        {JSON.stringify(latestExample.body, null, 2)}
                      </pre>
                    ) : (
                      <div className="p-6 text-center text-xs text-slate-500 bg-white">
                        No live response captured yet. Click{' '}
                        <span className="font-medium text-slate-700">
                          Run &amp; Capture Live
                        </span>{' '}
                        to record the real response payload for this endpoint.
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
