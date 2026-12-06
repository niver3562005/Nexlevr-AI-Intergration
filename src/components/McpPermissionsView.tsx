import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Play,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { interpretWmoWeather } from '../utils/wmoCodes';

type ServerChoice = 'fetch' | 'filesystem';

interface PermissionRow {
  capability: string;
  granted: 'Granted' | 'Restricted' | 'Denied';
  scope: string;
  rationale: string;
}

const FETCH_CONFIG = `{
  "mcpServers": {
    "fetch": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-fetch"],
      "env": {}
    }
  }
}`;

const FILESYSTEM_CONFIG = `{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-filesystem",
        "/Users/sales-ops/fieldcast-reports"
      ]
    }
  }
}`;

const FETCH_PERMISSIONS: PermissionRow[] = [
  {
    capability: 'Outbound HTTPS GET (api.open-meteo.com)',
    granted: 'Granted',
    scope: 'Public weather forecast endpoints only',
    rationale:
      'Required for the AI client to retrieve live meteorological telemetry for remote sales hubs before client site visits.',
  },
  {
    capability: 'Human-in-the-loop tool confirmation',
    granted: 'Granted',
    scope: 'Prompt approval per new external domain',
    rationale:
      'Prevents silent exfiltration or unapproved third-party web requests during autonomous reasoning.',
  },
  {
    capability: 'Local filesystem read / write',
    granted: 'Denied',
    scope: 'Zero disk access',
    rationale:
      'The fetch server only needs network retrieval; denying local disk access blocks accidental reading of .env files or SSH keys.',
  },
  {
    capability: 'API keys or OAuth tokens in MCP env',
    granted: 'Denied',
    scope: 'Unauthenticated public API only',
    rationale:
      'Open-Meteo requires no secret key, eliminating credential exposure inside the MCP process environment.',
  },
];

const FILESYSTEM_PERMISSIONS: PermissionRow[] = [
  {
    capability: 'Read / list /Users/sales-ops/fieldcast-reports',
    granted: 'Granted',
    scope: 'Single scoped directory',
    rationale:
      'Allows the AI to inspect exported daily territory CSVs and briefing drafts stored inside the dedicated reports folder.',
  },
  {
    capability: 'Write markdown summaries in reports folder',
    granted: 'Restricted',
    scope: 'Explicit user confirmation before write_file',
    rationale:
      'Ensures the assistant proposes travel advisories for approval instead of silently overwriting historical territory logs.',
  },
  {
    capability: 'Access parent directories (/Users, ~/.ssh, .env)',
    granted: 'Denied',
    scope: 'Blocked by MCP server path allowlist',
    rationale:
      'Strict directory allowlisting prevents path traversal outside the workspace boundary.',
  },
  {
    capability: 'Arbitrary shell / terminal execution',
    granted: 'Denied',
    scope: 'No bash or process spawning tools',
    rationale:
      'Least-privilege design limits the server strictly to file operations without command execution.',
  },
];

interface DemoStepResult {
  stepTitle: string;
  rpcMethod: string;
  requestPayload: unknown;
  responsePayload: unknown;
  businessSummary: string;
  latencyMs: number;
}

const DEMO_HUBS = [
  { name: 'Chicago (Midwest Enterprise)', lat: 41.8781, lon: -87.6298 },
  { name: 'London (EMEA Hub)', lat: 51.5072, lon: -0.1276 },
  { name: 'Tokyo (APAC Enterprise)', lat: 35.6762, lon: 139.6503 },
];

export function McpPermissionsView() {
  const [selectedServer, setSelectedServer] = useState<ServerChoice>('fetch');
  const [selectedHubIdx, setSelectedHubIdx] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isRunningDemo, setIsRunningDemo] = useState(false);
  const [demoResult, setDemoResult] = useState<DemoStepResult | null>(null);
  const [demoError, setDemoError] = useState<string | null>(null);

  const permissions =
    selectedServer === 'fetch' ? FETCH_PERMISSIONS : FILESYSTEM_PERMISSIONS;
  const configText =
    selectedServer === 'fetch' ? FETCH_CONFIG : FILESYSTEM_CONFIG;

  const handleCopy = async (text: string, key: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleRunLiveMcpDemo = async () => {
    const hub = DEMO_HUBS[selectedHubIdx];
    setIsRunningDemo(true);
    setDemoError(null);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${hub.lat}&longitude=${hub.lon}&current=temperature_2m,weather_code,wind_speed_10m,precipitation&timezone=auto`;

    const startedAt = performance.now();
    try {
      const res = await fetch(url);
      const data = await res.json();
      const latencyMs = Math.round(performance.now() - startedAt);
      const cur = data.current ?? {};
      const interp = interpretWmoWeather(
        Number(cur.weather_code ?? 0),
        Number(cur.wind_speed_10m ?? 0),
        Number(cur.precipitation ?? 0)
      );

      setDemoResult({
        stepTitle: `MCP Tool Execution: fetch -> ${hub.name}`,
        rpcMethod: 'tools/call',
        requestPayload: {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: {
            name: 'fetch',
            arguments: {
              url,
              max_length: 5000,
              raw: true,
            },
          },
        },
        responsePayload: {
          jsonrpc: '2.0',
          id: 2,
          result: {
            isError: false,
            content: [
              {
                type: 'text',
                text: data,
              },
            ],
          },
        },
        businessSummary: `${hub.name}: ${cur.temperature_2m}°C, ${interp.label}, wind ${cur.wind_speed_10m} km/h. Field advisory (${interp.severity}): ${interp.fieldGuidance}`,
        latencyMs,
      });
    } catch (err) {
      setDemoError(
        err instanceof Error ? err.message : 'Failed to execute live fetch demo.'
      );
    } finally {
      setIsRunningDemo(false);
    }
  };

  const handleDownloadMcpNotes = () => {
    const markdown = [
      '# MCP Server Integration & Permissions Record',
      '',
      '## 1. Selected MCP Server',
      '- **Server**: `@modelcontextprotocol/server-fetch` (and optional `@modelcontextprotocol/server-filesystem`)',
      '- **Client App**: Claude Desktop / Cursor MCP Host',
      '- **Business Task**: Retrieve real-time Open-Meteo territory weather to advise remote sales reps on field travel vs. video calls.',
      '',
      '## 2. Client Configuration (`claude_desktop_config.json`)',
      '```json',
      FETCH_CONFIG,
      '```',
      '',
      '## 3. Permissions Granted & Rationale',
      '| Capability | Status | Scope | Why |',
      '| --- | --- | --- | --- |',
      ...FETCH_PERMISSIONS.map(
        (p) => `| ${p.capability} | ${p.granted} | ${p.scope} | ${p.rationale} |`
      ),
    ].join('\n');

    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mcp-server-permissions-demo.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            MCP Server Connection &amp; Permission Audit
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-3xl">
            Model Context Protocol (MCP) setup for connecting an AI host to real
            business tools, executing a live fetch task, and documenting
            least-privilege permission boundaries.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadMcpNotes}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-[#DDE3DF] rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Export MCP Demo Notes (.md)
        </button>
      </div>

      {/* Top Row: Server Config + Live Business Task Demo */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: MCP Server Setup */}
        <section className="xl:col-span-5 bg-white border border-[#DDE3DF] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">
              1. MCP Host Configuration
            </h2>
            <div className="flex items-center p-0.5 bg-slate-100 border border-[#DDE3DF] rounded-lg">
              <button
                type="button"
                onClick={() => setSelectedServer('fetch')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  selectedServer === 'fetch'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Fetch Server
              </button>
              <button
                type="button"
                onClick={() => setSelectedServer('filesystem')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  selectedServer === 'filesystem'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Filesystem Server
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            {selectedServer === 'fetch'
              ? 'The official @modelcontextprotocol/server-fetch server gives an MCP host (such as Claude Desktop or Cursor) controlled HTTP retrieval access to fetch public business data like Open-Meteo weather telemetry.'
              : 'The official @modelcontextprotocol/server-filesystem server restricts file operations strictly to an explicit allowlisted directory so an AI assistant can read and summarize sales reports without accessing sensitive root folders.'}
          </p>

          <div className="border border-[#DDE3DF] rounded-lg overflow-hidden">
            <div className="px-3 py-2 bg-slate-50 border-b border-[#DDE3DF] flex items-center justify-between text-xs">
              <span className="font-mono text-slate-700">
                claude_desktop_config.json
              </span>
              <button
                type="button"
                onClick={() => void handleCopy(configText, 'mcp-config')}
                className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {copiedKey === 'mcp-config' ? (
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
            <pre className="p-3.5 text-xs font-mono bg-[#0B1914] text-slate-100 overflow-x-auto">
              {configText}
            </pre>
          </div>

          <div className="space-y-2 pt-1">
            <div className="text-xs font-semibold text-slate-700">
              Install &amp; Verify Command
            </div>
            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-[#DDE3DF] rounded-lg">
              <code className="text-xs font-mono text-slate-800 truncate">
                {selectedServer === 'fetch'
                  ? 'npx -y @modelcontextprotocol/server-fetch'
                  : 'npx -y @modelcontextprotocol/server-filesystem /Users/sales-ops/fieldcast-reports'}
              </code>
              <button
                type="button"
                onClick={() =>
                  void handleCopy(
                    selectedServer === 'fetch'
                      ? 'npx -y @modelcontextprotocol/server-fetch'
                      : 'npx -y @modelcontextprotocol/server-filesystem /Users/sales-ops/fieldcast-reports',
                    'mcp-cmd'
                  )
                }
                className="text-xs text-slate-600 hover:text-slate-900 shrink-0 cursor-pointer"
              >
                {copiedKey === 'mcp-cmd' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </section>

        {/* Right: Live Business Task Execution Demo */}
        <section className="xl:col-span-7 bg-white border border-[#DDE3DF] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                2. Live Business Task Demo (Fetch Tool Call)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Simulates the MCP host invoking <span className="font-mono">tools/call</span> against live Open-Meteo data to produce a remote sales dispatch advisory.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <select
              value={selectedHubIdx}
              onChange={(e) => setSelectedHubIdx(Number(e.target.value))}
              aria-label="Select territory hub for MCP demo"
              className="flex-1 px-3 py-2 text-sm bg-slate-50 border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
            >
              {DEMO_HUBS.map((hub, idx) => (
                <option key={hub.name} value={idx}>
                  {hub.name} ({hub.lat}, {hub.lon})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void handleRunLiveMcpDemo()}
              disabled={isRunningDemo}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#059669] rounded-lg hover:bg-[#047857] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              {isRunningDemo ? 'Invoking Fetch Tool...' : 'Run Live MCP Demo'}
            </button>
          </div>

          {demoError && (
            <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {demoError}
            </div>
          )}

          {demoResult ? (
            <div className="space-y-4">
              <div className="p-3.5 bg-slate-50 border border-[#DDE3DF] rounded-lg space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-emerald-700 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Business Outcome Generated
                  </span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    {demoResult.latencyMs} ms
                  </span>
                </div>
                <p className="text-sm text-slate-800 leading-relaxed">
                  {demoResult.businessSummary}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-[#DDE3DF] rounded-lg overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b border-[#DDE3DF] text-xs font-medium text-slate-700 flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                    MCP Request (JSON-RPC 2.0)
                  </div>
                  <pre className="p-3 text-xs font-mono bg-white text-slate-800 overflow-x-auto max-h-64">
                    {JSON.stringify(demoResult.requestPayload, null, 2)}
                  </pre>
                </div>

                <div className="border border-[#DDE3DF] rounded-lg overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b border-[#DDE3DF] text-xs font-medium text-slate-700">
                    MCP Tool Result (Live Payload)
                  </div>
                  <pre className="p-3 text-xs font-mono bg-[#0B1914] text-slate-100 overflow-x-auto max-h-64">
                    {JSON.stringify(demoResult.responsePayload, null, 2)}
                  </pre>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-10 px-4 text-center border border-dashed border-[#DDE3DF] rounded-lg space-y-2">
              <p className="text-sm font-medium text-slate-700">
                Click Run Live MCP Demo to execute a real tool invocation
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                The app will send a live request to Open-Meteo, display the
                JSON-RPC 2.0 <span className="font-mono">tools/call</span>{' '}
                request and response, and output the resulting sales advisory.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Permissions Matrix Table */}
      <section className="bg-white border border-[#DDE3DF] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#DDE3DF] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#059669]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900">
              3. Granted Permissions &amp; Least-Privilege Rationale (
              {selectedServer === 'fetch' ? 'Fetch Server' : 'Filesystem Server'}
              )
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Zero-trust MCP boundary audit
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-[#DDE3DF] text-xs font-medium text-slate-500">
                <th className="py-3 px-5">Tool Capability / Resource</th>
                <th className="py-3 px-4">Access Level</th>
                <th className="py-3 px-4">Boundary Scope</th>
                <th className="py-3 px-5">Why This Permission Was Granted or Denied</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {permissions.map((row) => (
                <tr key={row.capability}>
                  <td className="py-3.5 px-5 font-medium text-slate-900">
                    {row.capability}
                  </td>
                  <td className="py-3.5 px-4 font-semibold whitespace-nowrap">
                    <span
                      className={
                        row.granted === 'Granted'
                          ? 'text-emerald-700'
                          : row.granted === 'Restricted'
                          ? 'text-amber-700'
                          : 'text-red-700'
                      }
                    >
                      {row.granted}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-slate-600">
                    {row.scope}
                  </td>
                  <td className="py-3.5 px-5 text-slate-600 leading-relaxed max-w-xl">
                    {row.rationale}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
