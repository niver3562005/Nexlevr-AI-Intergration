import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Play,
  RefreshCw,
} from 'lucide-react';

interface CatalogProduct {
  sku: string;
  name: string;
  category: string;
  price_usd: number;
  stock_qty: number;
  reorder_threshold: number;
  warehouse: string;
}

interface BusinessTodo {
  id: string;
  title: string;
  assignee: string;
  priority: 'low' | 'medium' | 'high';
  createdAtIso: string;
}

type ToolSelection = 'lookup_product' | 'check_csv_stock' | 'create_todo';

const STANDALONE_MCP_CODE = `// mcp-server.ts — Standalone GitHub-ready stdio MCP server (3 Business Tools)
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import fs from "node:fs";
import path from "node:path";

const server = new McpServer({
  name: "fieldcast-business-mcp",
  version: "1.0.0",
});

function readCsvInventory() {
  const raw = fs.readFileSync(path.resolve("data/inventory.csv"), "utf-8");
  return raw.trim().split(/\\r?\\n/).slice(1).map((line) => {
    const [sku, name, category, price_usd, stock_qty, reorder_threshold, warehouse] = line.split(",");
    return {
      sku,
      name,
      category,
      price_usd: Number(price_usd),
      stock_qty: Number(stock_qty),
      reorder_threshold: Number(reorder_threshold),
      warehouse,
    };
  });
}

server.tool("lookup_product", { query: z.string().min(1).max(80) }, async ({ query }) => {
  const q = query.toLowerCase();
  const matches = readCsvInventory().filter(
    (p) => p.sku.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)
  );
  return { content: [{ type: "text", text: JSON.stringify({ matches }, null, 2) }] };
});

server.tool("check_csv_stock", { sku: z.string().regex(/^[A-Z0-9-]{3,20}$/) }, async ({ sku }) => {
  const item = readCsvInventory().find((p) => p.sku.toUpperCase() === sku.toUpperCase());
  return { content: [{ type: "text", text: JSON.stringify(item ?? { error: "SKU not found" }, null, 2) }] };
});

server.tool("create_todo", {
  title: z.string().min(1).max(140),
  assignee: z.string().min(1).max(60),
  priority: z.enum(["low", "medium", "high"]),
}, async ({ title, assignee, priority }) => {
  const todo = { id: \`todo-\${Date.now()}\`, title, assignee, priority };
  return { content: [{ type: "text", text: JSON.stringify(todo, null, 2) }] };
});

const transport = new StdioServerTransport();
await server.connect(transport);`;

const GITHUB_README = `# FieldCast Business MCP Server

A 3-tool Model Context Protocol (MCP) server for small-business operations:
1. \`lookup_product\` — Search SKU pricing, category, and warehouse details.
2. \`check_csv_stock\` — Inspect real-time stock quantities from \`data/inventory.csv\`.
3. \`create_todo\` — Log follow-up restock or customer action items.

## Setup Instructions
\`\`\`bash
npm install @modelcontextprotocol/sdk zod
npx tsx mcp-server.ts
\`\`\`

### Add to Claude Desktop (\`claude_desktop_config.json\`)
\`\`\`json
{
  "mcpServers": {
    "fieldcast-business": {
      "command": "npx",
      "args": ["tsx", "/absolute/path/to/mcp-server.ts"]
    }
  }
}
\`\`\``;

export function CustomMcpServerView() {
  const [selectedTool, setSelectedTool] =
    useState<ToolSelection>('lookup_product');
  const [queryArg, setQueryArg] = useState('Sensor');
  const [skuArg, setSkuArg] = useState('FC-CASE-02');
  const [todoTitle, setTodoTitle] = useState(
    'Order 20 Pelican enclosures for Seattle-DC'
  );
  const [todoAssignee, setTodoAssignee] = useState('Priya Patel');
  const [todoPriority, setTodoPriority] = useState<'low' | 'medium' | 'high'>(
    'high'
  );

  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [todos, setTodos] = useState<BusinessTodo[]>([]);
  const [isCalling, setIsCalling] = useState(false);
  const [rpcExchange, setRpcExchange] = useState<{
    request: unknown;
    response: unknown;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<'runner' | 'github'>('runner');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadState = async () => {
    try {
      const res = await fetch('/api/mcp/state');
      if (!res.ok) return;
      const data = await res.json();
      setProducts(data.products ?? []);
      setTodos(data.todos ?? []);
    } catch {
      // ignore initial poll failure
    }
  };

  useEffect(() => {
    void loadState();
  }, []);

  const handleCopy = async (text: string, key: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleInvokeTool = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCalling(true);

    const args =
      selectedTool === 'lookup_product'
        ? { query: queryArg }
        : selectedTool === 'check_csv_stock'
        ? { sku: skuArg }
        : {
            title: todoTitle,
            assignee: todoAssignee,
            priority: todoPriority,
          };

    const rpcRequest = {
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: {
        name: selectedTool,
        arguments: args,
      },
    };

    try {
      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rpcRequest),
      });
      const rpcResponse = await res.json();
      setRpcExchange({ request: rpcRequest, response: rpcResponse });
      await loadState();
    } catch (err) {
      setRpcExchange({
        request: rpcRequest,
        response: {
          error: err instanceof Error ? err.message : 'Request failed',
        },
      });
    } finally {
      setIsCalling(false);
    }
  };

  const handleDownloadGithubZipGuide = () => {
    const bundle = `${GITHUB_README}\n\n---\n\n## mcp-server.ts\n\n\`\`\`ts\n${STANDALONE_MCP_CODE}\n\`\`\``;
    const blob = new Blob([bundle], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fieldcast-mcp-server-github-guide.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-[1200px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#52655D]">
            Intermediate Track · Quest 1 · 200 XP
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0B1914] mt-0.5 text-balance">
            Custom Business MCP Server (3 Live Tools)
          </h1>
          <p className="mt-1 text-sm text-[#4A5D55] max-w-2xl">
            Live JSON-RPC 2.0 MCP endpoint at{' '}
            <code className="font-mono text-xs bg-white border border-[#DDE3DF] px-1.5 py-0.5 rounded">
              POST /api/mcp
            </code>{' '}
            exposing <span className="font-mono text-xs">lookup_product</span>,{' '}
            <span className="font-mono text-xs">check_csv_stock</span>, and{' '}
            <span className="font-mono text-xs">create_todo</span> against real
            CSV inventory.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center p-0.5 bg-[#E6EBE8] border border-[#DDE3DF] rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('runner')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'runner'
                  ? 'bg-white text-[#0B1914] shadow-xs'
                  : 'text-[#52655D] hover:text-[#0B1914]'
              }`}
            >
              Live Tool Runner
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('github')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'github'
                  ? 'bg-white text-[#0B1914] shadow-xs'
                  : 'text-[#52655D] hover:text-[#0B1914]'
              }`}
            >
              GitHub Package &amp; Setup
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadGithubZipGuide}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#059669] rounded-lg hover:bg-[#047857] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export Repo Docs
          </button>
        </div>
      </div>

      {activeTab === 'runner' ? (
        <div className="space-y-6">
          {/* Interactive Tool Executor + Live JSON-RPC Output */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleInvokeTool}
              className="xl:col-span-5 bg-white border border-[#DDE3DF] rounded-lg p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#0B1914]">
                  Invoke MCP Tool
                </h2>
                <button
                  type="button"
                  onClick={() => void loadState()}
                  className="text-xs text-[#52655D] hover:text-[#0B1914] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Sync State
                </button>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#52655D]">
                  Select Tool
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {(
                    [
                      {
                        id: 'lookup_product',
                        title: '1. lookup_product',
                        desc: 'Find SKU pricing, supplier & specs',
                      },
                      {
                        id: 'check_csv_stock',
                        title: '2. check_csv_stock',
                        desc: 'Read data/inventory.csv stock levels',
                      },
                      {
                        id: 'create_todo',
                        title: '3. create_todo',
                        desc: 'Create & persist an operations follow-up task',
                      },
                    ] as const
                  ).map((tool) => (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => setSelectedTool(tool.id)}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        selectedTool === tool.id
                          ? 'border-[#059669] bg-emerald-50/50'
                          : 'border-[#DDE3DF] hover:bg-[#F8FAF8]'
                      }`}
                    >
                      <div className="font-mono text-xs font-semibold text-[#0B1914]">
                        {tool.title}
                      </div>
                      <div className="text-xs text-[#52655D] mt-0.5">
                        {tool.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {selectedTool === 'lookup_product' && (
                <div>
                  <label className="block text-xs font-medium text-[#52655D] mb-1">
                    Search Query (SKU or Keyword)
                  </label>
                  <input
                    type="text"
                    value={queryArg}
                    onChange={(e) => setQueryArg(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
                  />
                </div>
              )}

              {selectedTool === 'check_csv_stock' && (
                <div>
                  <label className="block text-xs font-medium text-[#52655D] mb-1">
                    Product SKU
                  </label>
                  <select
                    value={skuArg}
                    onChange={(e) => setSkuArg(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
                  >
                    {products.map((p) => (
                      <option key={p.sku} value={p.sku}>
                        {p.sku} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {selectedTool === 'create_todo' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#52655D] mb-1">
                      Task Title
                    </label>
                    <input
                      type="text"
                      value={todoTitle}
                      onChange={(e) => setTodoTitle(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#52655D] mb-1">
                        Assignee
                      </label>
                      <input
                        type="text"
                        value={todoAssignee}
                        onChange={(e) => setTodoAssignee(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#52655D] mb-1">
                        Priority
                      </label>
                      <select
                        value={todoPriority}
                        onChange={(e) =>
                          setTodoPriority(
                            e.target.value as 'low' | 'medium' | 'high'
                          )
                        }
                        className="w-full px-3 py-2 text-sm bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
                      >
                        <option value="low">low</option>
                        <option value="medium">medium</option>
                        <option value="high">high</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isCalling}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#0B1914] rounded-lg hover:bg-[#142B23] disabled:opacity-60 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                {isCalling ? 'Executing JSON-RPC...' : `Call ${selectedTool}`}
              </button>
            </form>

            {/* Right: Live JSON-RPC Request & Response */}
            <div className="xl:col-span-7 bg-white border border-[#DDE3DF] rounded-lg p-5 space-y-4">
              <h2 className="text-sm font-semibold text-[#0B1914]">
                Live JSON-RPC 2.0 Exchange
              </h2>

              {rpcExchange ? (
                <div className="space-y-4">
                  <div className="border border-[#DDE3DF] rounded-lg overflow-hidden">
                    <div className="px-3 py-2 bg-[#F8FAF8] border-b border-[#DDE3DF] text-xs font-mono text-[#52655D]">
                      Request -&gt; POST /api/mcp
                    </div>
                    <pre className="p-3 text-xs font-mono bg-white text-[#0B1914] overflow-x-auto max-h-48">
                      {JSON.stringify(rpcExchange.request, null, 2)}
                    </pre>
                  </div>

                  <div className="border border-[#DDE3DF] rounded-lg overflow-hidden">
                    <div className="px-3 py-2 bg-[#0B1914] text-xs font-mono text-[#8EA49B]">
                      MCP Server Response
                    </div>
                    <pre className="p-3 text-xs font-mono bg-[#0B1914] text-[#F0F5F2] overflow-x-auto max-h-72">
                      {JSON.stringify(rpcExchange.response, null, 2)}
                    </pre>
                  </div>
                </div>
              ) : (
                <div className="py-16 text-center text-xs text-[#52655D] border border-dashed border-[#DDE3DF] rounded-lg">
                  Select a tool on the left and click Call to inspect the live
                  JSON-RPC payload from <span className="font-mono">/api/mcp</span>.
                </div>
              )}
            </div>
          </div>

          {/* Bottom Split: Real CSV Inventory Table + Live Operations To-Do Queue */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <section className="xl:col-span-8 bg-white border border-[#DDE3DF] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#DDE3DF] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#0B1914]">
                  Live CSV Source (data/inventory.csv)
                </h2>
                <a
                  href="/api/catalog/csv"
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-[#059669] hover:underline"
                >
                  Open Raw CSV
                </a>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F8FAF8] border-b border-[#DDE3DF] text-[#52655D]">
                      <th className="py-2.5 px-4">SKU</th>
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-3">Warehouse</th>
                      <th className="py-2.5 px-3 text-right">Price</th>
                      <th className="py-2.5 px-4 text-right">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DDE3DF]">
                    {products.map((p) => (
                      <tr key={p.sku}>
                        <td className="py-2.5 px-4 font-mono font-semibold text-[#0B1914]">
                          {p.sku}
                        </td>
                        <td className="py-2.5 px-3 text-[#0F1B16]">{p.name}</td>
                        <td className="py-2.5 px-3 text-[#52655D]">
                          {p.warehouse}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          ${p.price_usd.toFixed(2)}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums ${
                            p.stock_qty <= p.reorder_threshold
                              ? 'text-[#B91C1C]'
                              : 'text-[#059669]'
                          }`}
                        >
                          {p.stock_qty}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="xl:col-span-4 bg-white border border-[#DDE3DF] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#DDE3DF] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#0B1914]">
                  Business To-Do Queue ({todos.length})
                </h2>
              </div>
              <div className="divide-y divide-[#DDE3DF] max-h-80 overflow-y-auto">
                {todos.map((t) => (
                  <div key={t.id} className="p-3.5 text-xs space-y-1">
                    <div className="font-medium text-[#0B1914]">{t.title}</div>
                    <div className="text-[#52655D] flex items-center gap-2">
                      <span>{t.assignee}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-mono font-semibold ${
                          t.priority === 'high'
                            ? 'text-[#B91C1C]'
                            : t.priority === 'medium'
                            ? 'text-[#B45309]'
                            : 'text-[#52655D]'
                        }`}
                      >
                        {t.priority}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-[#DDE3DF] rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-[#F8FAF8] border-b border-[#DDE3DF] flex items-center justify-between text-xs">
              <span className="font-mono font-semibold text-[#0B1914]">
                mcp-server.ts (Standalone @modelcontextprotocol/sdk)
              </span>
              <button
                type="button"
                onClick={() => void handleCopy(STANDALONE_MCP_CODE, 'mcp-ts')}
                className="inline-flex items-center gap-1 text-[#52655D] hover:text-[#0B1914] cursor-pointer"
              >
                {copiedKey === 'mcp-ts' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#059669]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Code
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 text-xs font-mono bg-[#0B1914] text-[#F0F5F2] overflow-x-auto max-h-[540px]">
              {STANDALONE_MCP_CODE}
            </pre>
          </div>

          <div className="lg:col-span-5 bg-white border border-[#DDE3DF] rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-[#F8FAF8] border-b border-[#DDE3DF] flex items-center justify-between text-xs">
              <span className="font-mono font-semibold text-[#0B1914]">
                README.md (GitHub Setup Instructions)
              </span>
              <button
                type="button"
                onClick={() => void handleCopy(GITHUB_README, 'mcp-readme')}
                className="inline-flex items-center gap-1 text-[#52655D] hover:text-[#0B1914] cursor-pointer"
              >
                {copiedKey === 'mcp-readme' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#059669]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy README
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 text-xs font-mono bg-white text-[#0F1B16] overflow-x-auto whitespace-pre-wrap leading-relaxed">
              {GITHUB_README}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
