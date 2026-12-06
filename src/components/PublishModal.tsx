import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Globe,
  RefreshCw,
  X,
} from 'lucide-react';
import type { ApiEndpointItem, CollectionMeta } from '../types/weatherApi';
import { buildPostmanCollectionV21 } from '../utils/postmanExport';

interface PublishModalProps {
  isOpen: boolean;
  onClose: () => void;
  meta: CollectionMeta;
  onUpdateMeta: (next: CollectionMeta) => void;
  endpoints: ApiEndpointItem[];
  onRunAllAndCapture: () => Promise<void>;
  onConfirmPublish: () => void;
  isBatchRunning: boolean;
}

export function PublishModal({
  isOpen,
  onClose,
  meta,
  onUpdateMeta,
  endpoints,
  onRunAllAndCapture,
  onConfirmPublish,
  isBatchRunning,
}: PublishModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const capturedCount = endpoints.filter(
    (e) => e.savedResponses.length > 0
  ).length;

  const handleDownload = () => {
    const json = buildPostmanCollectionV21(meta, endpoints);
    const blob = new Blob([JSON.stringify(json, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${meta.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.postman_collection.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyCollection = async () => {
    const json = buildPostmanCollectionV21(meta, endpoints);
    await navigator.clipboard.writeText(JSON.stringify(json, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="publish-modal-title"
    >
      <div className="bg-white border border-[#DDE3DF] rounded-xl w-full max-w-xl overflow-hidden shadow-lg">
        <div className="px-6 py-4 border-b border-[#DDE3DF] flex items-center justify-between">
          <div>
            <h2
              id="publish-modal-title"
              className="text-base font-semibold text-slate-900"
            >
              Publish Postman Collection &amp; Documentation
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Export a Postman Collection v2.1.0 file or publish the live
              reference portal.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Collection Name
              </label>
              <input
                type="text"
                value={meta.name}
                onChange={(e) =>
                  onUpdateMeta({ ...meta, name: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Version
              </label>
              <input
                type="text"
                value={meta.version}
                onChange={(e) =>
                  onUpdateMeta({ ...meta, version: e.target.value })
                }
                className="w-full px-3 py-2 text-sm font-mono border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Publisher / Team Name
            </label>
            <input
              type="text"
              value={meta.author}
              onChange={(e) =>
                onUpdateMeta({ ...meta, author: e.target.value })
              }
              className="w-full px-3 py-2 text-sm border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Collection Summary
            </label>
            <textarea
              rows={2}
              value={meta.description}
              onChange={(e) =>
                onUpdateMeta({ ...meta, description: e.target.value })
              }
              className="w-full px-3 py-2 text-sm border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
            />
          </div>

          {/* Pre-publish completeness status */}
          <div className="p-3.5 bg-slate-50 border border-[#DDE3DF] rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  capturedCount === endpoints.length
                    ? 'text-emerald-600'
                    : 'text-amber-600'
                }`}
              />
              <div className="text-xs">
                <div className="font-semibold text-slate-900 tabular-nums">
                  {capturedCount} of {endpoints.length} endpoints have live
                  documented responses
                </div>
                <div className="text-slate-500 mt-0.5">
                  Postman v2.1 exports embed every saved request and real JSON
                  response example.
                </div>
              </div>
            </div>

            {capturedCount < endpoints.length && (
              <button
                type="button"
                onClick={() => void onRunAllAndCapture()}
                disabled={isBatchRunning}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#047857] bg-emerald-50 hover:bg-emerald-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    isBatchRunning ? 'animate-spin' : ''
                  }`}
                />
                {isBatchRunning ? 'Running...' : 'Capture Missing'}
              </button>
            )}
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-[#DDE3DF] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-[#DDE3DF] rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export .json
            </button>
            <button
              type="button"
              onClick={() => void handleCopyCollection()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-[#DDE3DF] rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy JSON
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onConfirmPublish}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#059669] rounded-lg hover:bg-[#047857] cursor-pointer"
          >
            <Globe className="w-4 h-4" />
            Publish Docs Portal
          </button>
        </div>
      </div>
    </div>
  );
}
