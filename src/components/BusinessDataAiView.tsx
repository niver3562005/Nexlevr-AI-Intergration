import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Play,
  Terminal,
} from 'lucide-react';

interface CatalogProduct {
  sku: string;
  name: string;
  category: string;
  price_usd: number;
  stock_qty: number;
  reorder_threshold: number;
  warehouse: string;
  supplier: string;
  description: string;
}

interface ToolTraceItem {
  name: string;
  args: Record<string, unknown>;
  output: unknown;
}

const FASTAPI_MAIN_PY = `# main.py — FastAPI Business Data Service + Gemini Function Calling
import csv
import os
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from google import genai
from google.genai import types

app = FastAPI(title="FieldCast Business Catalog API")

def load_inventory():
    with open("data/inventory.csv", newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))

@app.get("/products")
def list_products(category: str | None = None):
    rows = load_inventory()
    if category:
        rows = [r for r in rows if r["category"].lower() == category.lower()]
    return {"count": len(rows), "products": rows}

@app.get("/stock/{sku}")
def get_stock(sku: str):
    for row in load_inventory():
        if row["sku"].upper() == sku.upper():
            return row
    raise HTTPException(status_code=404, detail="SKU not found")

class CustomerQuery(BaseModel):
    question: str

@app.post("/ask")
def ask_catalog(body: CustomerQuery):
    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    lookup_decl = types.FunctionDeclaration(
        name="get_stock",
        description="Look up stock and price for a product SKU",
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={"sku": types.Schema(type=types.Type.STRING)},
            required=["sku"],
        ),
    )
    response = client.models.generate_content(
        model="gemini-4-hydrogen",
        contents=body.question,
        config=types.GenerateContentConfig(
            tools=[types.Tool(function_declarations=[lookup_decl])]
        ),
    )
    return {"answer": response.text}`;

const SAMPLE_QUESTIONS = [
  'Do you have the FieldCast Edge Weather Sensor in stock and what does it cost?',
  'Which products are out of stock or below their reorder threshold?',
  'List all Software products and tell me their annual pricing.',
];

export function BusinessDataAiView() {
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [question, setQuestion] = useState(SAMPLE_QUESTIONS[0]);
  const [isAsking, setIsAsking] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [toolTrace, setToolTrace] = useState<ToolTraceItem[]>([]);
  const [activeTab, setActiveTab] = useState<'demo' | 'fastapi'>('demo');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void fetch('/api/catalog/products')
      .then((r) => r.json())
      .then((d) => setProducts(d.products ?? []))
      .catch(() => undefined);
  }, []);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setIsAsking(true);
    setAiError(null);
    setAnswer(null);
    setToolTrace([]);

    try {
      const res = await fetch('/api/ai/ask-catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Function calling request failed');
      }
      setAnswer(data.answer);
      setToolTrace(data.toolTrace ?? []);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setIsAsking(false);
    }
  };

  const handleCopyFastApi = async () => {
    await navigator.clipboard.writeText(FASTAPI_MAIN_PY);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="p-6 max-w-[1200px] mx-auto space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#52655D]">
            Intermediate Track · Quest 3 · 200 XP
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0B1914] mt-0.5 text-balance">
            Connect AI to Business Data (Function Calling)
          </h1>
          <p className="mt-1 text-sm text-[#4A5D55] max-w-2xl">
            Wraps <code className="font-mono text-xs">data/inventory.csv</code>{' '}
            in live REST endpoints (<span className="font-mono text-xs">/api/catalog/products</span>)
            and connects Gemini <span className="font-mono text-xs">gemini-4-hydrogen</span>{' '}
            via <span className="font-mono text-xs">FunctionDeclaration</span>{' '}
            so customer questions trigger real inventory lookups.
          </p>
        </div>

        <div className="flex items-center p-0.5 bg-[#E6EBE8] border border-[#DDE3DF] rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('demo')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'demo'
                ? 'bg-white text-[#0B1914] shadow-xs'
                : 'text-[#52655D] hover:text-[#0B1914]'
            }`}
          >
            Live Customer Q&amp;A
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('fastapi')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'fastapi'
                ? 'bg-white text-[#0B1914] shadow-xs'
                : 'text-[#52655D] hover:text-[#0B1914]'
            }`}
          >
            FastAPI Reference (main.py)
          </button>
        </div>
      </div>

      {activeTab === 'demo' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Customer Question + Live Function Call Trace */}
          <div className="xl:col-span-7 space-y-5">
            <section className="bg-white border border-[#DDE3DF] rounded-lg p-5 space-y-4">
              <h2 className="text-sm font-semibold text-[#0B1914]">
                Customer Question Simulator
              </h2>

              <div className="flex flex-wrap gap-2">
                {SAMPLE_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQuestion(q)}
                    className="text-left px-2.5 py-1.5 text-xs bg-[#F8FAF8] border border-[#DDE3DF] rounded-md text-[#4A5D55] hover:text-[#0B1914] hover:border-[#059669] cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <form onSubmit={handleAsk} className="space-y-3">
                <textarea
                  rows={2}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  className="w-full p-3 text-sm bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
                />
                <button
                  type="submit"
                  disabled={isAsking}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#059669] rounded-lg hover:bg-[#047857] disabled:opacity-60 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  {isAsking
                    ? 'Running Function Calling Loop...'
                    : 'Ask AI with Live Function Calling'}
                </button>
              </form>

              {aiError && (
                <div className="p-3 text-xs text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg">
                  {aiError}
                </div>
              )}

              {answer && (
                <div className="p-4 bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg space-y-1.5">
                  <div className="text-xs font-semibold text-[#059669]">
                    Grounded AI Customer Answer
                  </div>
                  <p className="text-sm text-[#0B1914] leading-relaxed whitespace-pre-wrap">
                    {answer}
                  </p>
                </div>
              )}
            </section>

            {/* Function Calling Execution Trace */}
            <section className="bg-white border border-[#DDE3DF] rounded-lg p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#059669]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#0B1914]">
                  Gemini Function Calling Trace ({toolTrace.length} calls)
                </h2>
              </div>

              {toolTrace.length === 0 ? (
                <p className="text-xs text-[#52655D]">
                  Submit a customer question above to inspect the exact{' '}
                  <span className="font-mono">functionCall</span> arguments and{' '}
                  <span className="font-mono">functionResponse</span> payloads
                  executed against <span className="font-mono">inventory.csv</span>.
                </p>
              ) : (
                <div className="space-y-3">
                  {toolTrace.map((step, i) => (
                    <div
                      key={i}
                      className="border border-[#DDE3DF] rounded-lg overflow-hidden"
                    >
                      <div className="px-3 py-2 bg-[#0B1914] text-[#F0F5F2] text-xs font-mono flex items-center justify-between">
                        <span>
                          Step {i + 1}: {step.name}({JSON.stringify(step.args)})
                        </span>
                      </div>
                      <pre className="p-3 text-xs font-mono bg-[#F8FAF8] text-[#0F1B16] overflow-x-auto max-h-48">
                        {JSON.stringify(step.output, null, 2)}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right: Live Business Data Endpoint Preview */}
          <aside className="xl:col-span-5 bg-white border border-[#DDE3DF] rounded-lg overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[#DDE3DF] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[#059669]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#0B1914]">
                  GET /api/catalog/products
                </h2>
              </div>
              <a
                href="/api/catalog/products"
                target="_blank"
                rel="noreferrer"
                className="text-xs font-medium text-[#059669] hover:underline"
              >
                Open JSON
              </a>
            </div>
            <div className="divide-y divide-[#DDE3DF]">
              {products.map((p) => (
                <div key={p.sku} className="p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#0B1914]">
                      {p.name}
                    </span>
                    <span className="font-mono font-semibold text-[#0B1914] tabular-nums">
                      ${p.price_usd.toFixed(2)}
                    </span>
                  </div>
                  <div className="text-[#52655D] flex items-center justify-between font-mono tabular-nums">
                    <span>
                      {p.sku} · {p.category}
                    </span>
                    <span
                      className={
                        p.stock_qty <= p.reorder_threshold
                          ? 'text-[#B91C1C]'
                          : 'text-[#059669]'
                      }
                    >
                      Stock: {p.stock_qty}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      ) : (
        <div className="bg-white border border-[#DDE3DF] rounded-lg overflow-hidden">
          <div className="px-4 py-3 bg-[#F8FAF8] border-b border-[#DDE3DF] flex items-center justify-between text-xs">
            <span className="font-mono font-semibold text-[#0B1914]">
              main.py — FastAPI + @google/genai Equivalent
            </span>
            <button
              type="button"
              onClick={() => void handleCopyFastApi()}
              className="inline-flex items-center gap-1 text-[#52655D] hover:text-[#0B1914] cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#059669]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Python Code
                </>
              )}
            </button>
          </div>
          <pre className="p-4 text-xs font-mono bg-[#0B1914] text-[#F0F5F2] overflow-x-auto">
            {FASTAPI_MAIN_PY}
          </pre>
        </div>
      )}
    </div>
  );
}
