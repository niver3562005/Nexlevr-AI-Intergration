import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Gauge,
  Play,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';

interface AuditLogEntry {
  id: string;
  timestampIso: string;
  method: string;
  toolName: string;
  clientId: string;
  sanitizedArgs: Record<string, unknown>;
  outcome: 'ok' | 'validation_error' | 'rate_limited' | 'unknown_tool';
  latencyMs: number;
  detail: string;
}

interface RateLimitStatus {
  remaining: number;
  limit: number;
  windowSeconds: number;
}

const CODE_REVIEW_FINDINGS = [
  {
    area: 'Rate-Limiter Persistence',
    currentState: 'In-memory Map sliding window per Node process',
    improvement:
      'Replace with Redis INCR + EXPIRE (or Upstash sliding window) so rate limits hold across horizontally scaled Cloud Run instances.',
  },
  {
    area: 'Schema & Coercion Validation',
    currentState: 'Manual regex & type checks inside Express switch handler',
    improvement:
      'Use Zod schema definitions shared directly between MCP tool registration and runtime argument parsing to eliminate drift.',
  },
  {
    area: 'Client Authentication & Attribution',
    currentState: 'Reads unverified x-mcp-client header for audit log attribution',
    improvement:
      'Require signed short-lived OAuth2 / JWT bearer tokens and verify client_id claims before applying per-tenant rate limits.',
  },
  {
    area: 'Audit Log Durability',
    currentState: 'In-memory circular buffer capped at 50 entries',
    improvement:
      'Stream structured JSON audit events to append-only storage (Cloud Logging / BigQuery / Postgres) with PII redaction hooks.',
  },
  {
    area: 'CSV Read Performance',
    currentState: 'Reads data/inventory.csv synchronously on every tool call',
    improvement:
      'Cache parsed catalog rows in memory with file mtime invalidation or back with SQLite/Postgres read-replica connection pooling.',
  },
];

export function ReliableMcpView() {
  const [tool, setTool] = useState<
    'readonly_booking_calendar' | 'readonly_catalog_query'
  >('readonly_booking_calendar');
  const [bookingDate, setBookingDate] = useState('2026-12-07');
  const [repName, setRepName] = useState('');
  const [category, setCategory] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('500');

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [rateLimit, setRateLimit] = useState<RateLimitStatus>({
    remaining: 8,
    limit: 8,
    windowSeconds: 30,
  });
  const [lastResponse, setLastResponse] = useState<unknown>(null);
  const [rateActionNote, setRateActionNote] = useState<string | null>(null);
  const [isCalling, setIsCalling] = useState(false);

  const loadState = async () => {
    try {
      const res = await fetch('/api/mcp/state', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setLogs(data.logs ?? []);
      if (data.rateLimit) setRateLimit(data.rateLimit);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadState();
  }, []);

  const callReadOnlyTool = async (overrideArgs?: Record<string, unknown>) => {
    setIsCalling(true);
    setRateActionNote(null);
    const args =
      overrideArgs ??
      (tool === 'readonly_booking_calendar'
        ? {
            ...(bookingDate ? { date: bookingDate } : {}),
            ...(repName ? { rep_name: repName } : {}),
          }
        : {
            ...(category ? { category } : {}),
            ...(maxPrice ? { max_price: Number(maxPrice) } : {}),
          });

    try {
      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: { name: tool, arguments: args },
        }),
      });
      const json = await res.json();
      setLastResponse({ httpStatus: res.status, body: json });
      await loadState();
    } catch (err) {
      setLastResponse({
        httpStatus: 0,
        error: err instanceof Error ? err.message : 'Network error',
      });
    } finally {
      setIsCalling(false);
    }
  };

  const handleTestInvalidInput = async () => {
    if (tool === 'readonly_booking_calendar') {
      await callReadOnlyTool({ date: '2026-99-99; DROP TABLE bookings' });
    } else {
      await callReadOnlyTool({ category: 'InvalidCategory', max_price: -50 });
    }
  };

  const handleBurstTest = async () => {
    setIsCalling(true);
    setRateActionNote(null);
    const burstResults: { call: number; httpStatus: number; outcome: string }[] = [];
    const burstArgs =
      tool === 'readonly_booking_calendar'
        ? { date: bookingDate || '2026-12-07' }
        : { ...(category ? { category } : {}), max_price: Number(maxPrice) || 500 };

    try {
      for (let i = 0; i < 4; i++) {
        const res = await fetch('/api/mcp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: Date.now() + i,
            method: 'tools/call',
            params: {
              name: tool,
              arguments: burstArgs,
            },
          }),
        });
        const body = await res.json().catch(() => ({}));
        burstResults.push({
          call: i + 1,
          httpStatus: res.status,
          outcome:
            res.status === 429
              ? 'Rate Limited (429)'
              : res.ok
              ? 'OK (200)'
              : `Error (${res.status})`,
        });
        if (i === 3) {
          setLastResponse({
            burstSummary: burstResults,
            lastCallBody: body,
          });
        }
      }
      const okCount = burstResults.filter((r) => r.httpStatus === 200).length;
      const limitedCount = burstResults.filter((r) => r.httpStatus === 429).length;
      setRateActionNote(
        `Burst complete: ${okCount} succeeded (200), ${limitedCount} rate-limited (429).`
      );
      await loadState();
    } catch (err) {
      setRateActionNote(
        err instanceof Error ? err.message : 'Burst test failed'
      );
    } finally {
      setIsCalling(false);
    }
  };

  const handleResetRateLimit = async () => {
    setIsCalling(true);
    try {
      const res = await fetch('/api/mcp/reset-rate-limit', {
        method: 'POST',
        cache: 'no-store',
      });
      const data = await res.json();
      if (data.rateLimit) setRateLimit(data.rateLimit);
      if (Array.isArray(data.logs)) setLogs(data.logs);
      setRateActionNote(
        `Rate-limit bucket reset to ${data.rateLimit?.remaining ?? 8} / ${data.rateLimit?.limit ?? 8} remaining.`
      );
      setLastResponse({ resetResult: data });
    } catch (err) {
      setRateActionNote(
        err instanceof Error ? err.message : 'Reset bucket failed'
      );
    } finally {
      setIsCalling(false);
    }
  };

  const handleDownloadReview = () => {
    const md = [
      '# Reliable Read-Only MCP Server — Code Review & Improvements',
      '',
      '## Implemented Safeguards',
      '- **Read-Only Surface**: Exposes strictly `readonly_booking_calendar` and `readonly_catalog_query` with zero mutation methods.',
      '- **Strict Input Validation**: Rejects malformed ISO dates, out-of-range numeric ceilings, invalid enums, and suspicious script/SQL characters (`-32602`).',
      '- **Sliding-Window Rate Limiting**: Enforces 8 requests per 30 seconds per client key, returning HTTP 429 on burst abuse.',
      '- **Structured Audit Logging**: Captures timestamp, tool name, sanitized args, outcome, and latency in milliseconds.',
      '',
      '## Self Code Review & What I Would Improve Next',
      '| Area | Current Implementation | Next Production Improvement |',
      '| --- | --- | --- |',
      ...CODE_REVIEW_FINDINGS.map(
        (f) => `| ${f.area} | ${f.currentState} | ${f.improvement} |`
      ),
    ].join('\n');

    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'reliable-mcp-code-review.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-[1200px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#52655D]">
            Advanced Track · Quest 1 · 300 XP
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0B1914] mt-0.5 text-balance">
            Reliable Read-Only MCP Server (Validated, Rate-Limited, Logged)
          </h1>
          <p className="mt-1 text-sm text-[#4A5D55] max-w-2xl">
            Hardened read-only MCP endpoints for booking calendars and product
            databases with strict validation, live sliding-window rate limiting,
            structured audit logging, and an engineering self-review.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadReview}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#059669] rounded-lg hover:bg-[#047857] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Export Code Review (.md)
        </button>
      </div>

      {/* Rate Limiter Telemetry Strip */}
      <div className="bg-white border border-[#DDE3DF] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Gauge className="w-5 h-5 text-[#059669] shrink-0" aria-hidden="true" />
          <div>
            <div className="text-sm font-semibold text-[#0B1914] tabular-nums">
              Rate-Limit Window: {rateLimit.remaining} / {rateLimit.limit}{' '}
              requests remaining ({rateLimit.windowSeconds}s window)
            </div>
            <div className="text-xs text-[#52655D]">
              {rateActionNote ? (
                <span className="font-medium text-[#0B1914]">
                  {rateActionNote}
                </span>
              ) : (
                <>
                  Enforced on <span className="font-mono">POST /api/mcp</span>{' '}
                  (<span className="font-mono">tools/call</span>). Triggers HTTP
                  429 when exhausted.
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleBurstTest()}
            disabled={isCalling}
            className="px-3 py-1.5 text-xs font-medium text-[#B45309] bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {isCalling ? 'Running...' : 'Burst Test (4 Calls)'}
          </button>
          <button
            type="button"
            onClick={() => void handleResetRateLimit()}
            disabled={isCalling}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#0B1914] bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Bucket
          </button>
        </div>
      </div>

      {/* Test Console + Live Audit Logs */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Validated Tool Tester */}
        <section className="xl:col-span-5 bg-white border border-[#DDE3DF] rounded-lg p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#0B1914]">
            Test Validation &amp; Read-Only Queries
          </h2>

          <div className="flex items-center p-0.5 bg-[#E6EBE8] border border-[#DDE3DF] rounded-lg">
            <button
              type="button"
              onClick={() => setTool('readonly_booking_calendar')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                tool === 'readonly_booking_calendar'
                  ? 'bg-white text-[#0B1914] shadow-xs'
                  : 'text-[#52655D]'
              }`}
            >
              Booking Calendar
            </button>
            <button
              type="button"
              onClick={() => setTool('readonly_catalog_query')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                tool === 'readonly_catalog_query'
                  ? 'bg-white text-[#0B1914] shadow-xs'
                  : 'text-[#52655D]'
              }`}
            >
              Product Database
            </button>
          </div>

          {tool === 'readonly_booking_calendar' ? (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#52655D] mb-1">
                  Date Filter (YYYY-MM-DD, optional)
                </label>
                <input
                  type="text"
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  placeholder="2026-12-07"
                  className="w-full px-3 py-2 text-xs font-mono bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52655D] mb-1">
                  Sales Rep Filter (optional)
                </label>
                <input
                  type="text"
                  value={repName}
                  onChange={(e) => setRepName(e.target.value)}
                  placeholder="e.g. Elena Vance"
                  className="w-full px-3 py-2 text-xs bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#52655D] mb-1">
                  Category Filter
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
                >
                  <option value="">All Categories</option>
                  <option value="Hardware">Hardware</option>
                  <option value="Accessories">Accessories</option>
                  <option value="Software">Software</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52655D] mb-1">
                  Max Price USD (1 – 10000)
                </label>
                <input
                  type="number"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void callReadOnlyTool()}
              disabled={isCalling}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B1914] rounded-lg hover:bg-[#142B23] cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Run Validated Call
            </button>
            <button
              type="button"
              onClick={() => void handleTestInvalidInput()}
              disabled={isCalling}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
            >
              Test Injection / Bad Input
            </button>
          </div>

          {lastResponse !== null && (
            <pre className="p-3 text-xs font-mono bg-[#0B1914] text-[#F0F5F2] rounded-lg overflow-x-auto max-h-60">
              {JSON.stringify(lastResponse, null, 2)}
            </pre>
          )}
        </section>

        {/* Right: Structured Audit Log Stream */}
        <section className="xl:col-span-7 bg-white border border-[#DDE3DF] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#DDE3DF] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0B1914]">
              Structured MCP Audit Logs ({logs.length})
            </h2>
            <span className="text-xs text-[#52655D]">
              Live server-recorded invocations
            </span>
          </div>

          <div className="overflow-x-auto max-h-[380px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8FAF8] border-b border-[#DDE3DF] text-[#52655D]">
                  <th className="py-2.5 px-4">Time</th>
                  <th className="py-2.5 px-3">Tool</th>
                  <th className="py-2.5 px-3">Outcome</th>
                  <th className="py-2.5 px-3 text-right">Latency</th>
                  <th className="py-2.5 px-4">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDE3DF]">
                {logs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 px-4 text-center text-[#52655D]"
                    >
                      Run a validated call, bad-input test, or burst test to
                      inspect structured audit events.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 px-4 font-mono text-[#52655D] tabular-nums whitespace-nowrap">
                        {new Date(log.timestampIso).toLocaleTimeString()}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-medium text-[#0B1914]">
                        {log.toolName}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-mono font-semibold ${
                            log.outcome === 'ok'
                              ? 'text-[#059669]'
                              : log.outcome === 'rate_limited'
                              ? 'text-[#B45309]'
                              : 'text-[#B91C1C]'
                          }`}
                        >
                          {log.outcome === 'ok' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <AlertTriangle className="w-3 h-3" />
                          )}
                          {log.outcome}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#52655D]">
                        {log.latencyMs} ms
                      </td>
                      <td className="py-2.5 px-4 text-[#4A5D55]">
                        {log.detail}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Self Code Review & Improvement List */}
      <section className="bg-white border border-[#DDE3DF] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#DDE3DF] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#059669]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#0B1914]">
            Self Code Review &amp; Production Hardening Roadmap
          </h2>
        </div>

        <div className="divide-y divide-[#DDE3DF]">
          {CODE_REVIEW_FINDINGS.map((item, idx) => (
            <div
              key={item.area}
              className="p-4 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs items-start"
            >
              <div className="md:col-span-3 font-semibold text-[#0B1914]">
                0{idx + 1}. {item.area}
              </div>
              <div className="md:col-span-4 text-[#52655D]">
                <span className="font-medium text-[#0B1914]">Current: </span>
                {item.currentState}
              </div>
              <div className="md:col-span-5 text-[#4A5D55] leading-relaxed">
                <span className="font-medium text-[#059669]">
                  Improvement:{' '}
                </span>
                {item.improvement}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
