import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  GoogleGenAI,
  Type,
  type Content,
  type FunctionDeclaration,
} from '@google/genai';
import {
  bookingCalendar,
  businessTodos,
  checkMcpRateLimit,
  getRateLimitStatus,
  hasSuspiciousInput,
  loadCatalogProducts,
  mcpAuditLogs,
  readCatalogCsvRaw,
  resetRateLimitBucket,
  socialDispatches,
  type McpAuditLog,
} from './server/businessStore.ts';

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Check your Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const MCP_TOOLS = [
  {
    name: 'lookup_product',
    description:
      'Look up product specifications, pricing, and supplier details from the business catalog by SKU or product name.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Product SKU (e.g. FC-NODE-01) or keyword.',
        },
      },
      required: ['query'],
    },
    tier: 'Intermediate',
    readOnly: true,
  },
  {
    name: 'check_csv_stock',
    description:
      'Read data/inventory.csv and return live stock quantity, reorder threshold, and warehouse status for a SKU.',
    inputSchema: {
      type: 'object',
      properties: {
        sku: {
          type: 'string',
          description: 'Exact product SKU, e.g. FC-CASE-02.',
        },
      },
      required: ['sku'],
    },
    tier: 'Intermediate',
    readOnly: true,
  },
  {
    name: 'create_todo',
    description:
      'Create a business operations follow-up to-do task for a sales rep or warehouse coordinator.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short action summary.' },
        assignee: { type: 'string', description: 'Team member name.' },
        priority: {
          type: 'string',
          enum: ['low', 'medium', 'high'],
          description: 'Task urgency.',
        },
      },
      required: ['title', 'assignee', 'priority'],
    },
    tier: 'Intermediate',
    readOnly: false,
  },
  {
    name: 'readonly_catalog_query',
    description:
      'Reliable read-only query of the product database with strict category and price-ceiling validation.',
    inputSchema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          enum: ['Hardware', 'Accessories', 'Software'],
          description: 'Optional product category filter.',
        },
        max_price: {
          type: 'number',
          description: 'Optional maximum USD price filter (1 to 10000).',
        },
      },
    },
    tier: 'Advanced (Reliable Read-Only)',
    readOnly: true,
  },
  {
    name: 'readonly_booking_calendar',
    description:
      'Reliable read-only lookup of scheduled sales field visits and QBR bookings with ISO date validation.',
    inputSchema: {
      type: 'object',
      properties: {
        date: {
          type: 'string',
          description: 'Optional ISO date filter (YYYY-MM-DD).',
        },
        rep_name: {
          type: 'string',
          description: 'Optional sales representative name filter.',
        },
      },
    },
    tier: 'Advanced (Reliable Read-Only)',
    readOnly: true,
  },
];

function recordAudit(entry: Omit<McpAuditLog, 'id' | 'timestampIso'>) {
  mcpAuditLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestampIso: new Date().toISOString(),
    ...entry,
  });
  if (mcpAuditLogs.length > 50) {
    mcpAuditLogs.length = 50;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, status: 'healthy' });
  });

  // =========================================================================
  // Business Data REST API (CSV & JSON Catalog + Bookings)
  // =========================================================================
  app.get('/api/catalog/products', (_req, res) => {
    try {
      const products = loadCatalogProducts();
      res.json({ count: products.length, products });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load catalog',
      });
    }
  });

  app.get('/api/catalog/csv', (_req, res) => {
    try {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.send(readCatalogCsvRaw());
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to read CSV',
      });
    }
  });

  app.get('/api/catalog/bookings', (_req, res) => {
    res.json({ count: bookingCalendar.length, bookings: bookingCalendar });
  });

  // =========================================================================
  // MCP Server JSON-RPC 2.0 Endpoint (Intermediate + Advanced Reliable MCP)
  // =========================================================================
  app.get('/api/mcp/state', (req, res) => {
    const clientId = String(req.headers['x-mcp-client'] || 'studio-session');
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      tools: MCP_TOOLS,
      todos: businessTodos,
      bookings: bookingCalendar,
      products: loadCatalogProducts(),
      logs: mcpAuditLogs,
      rateLimit: getRateLimitStatus(clientId),
    });
  });

  app.post('/api/mcp/reset-rate-limit', (req, res) => {
    const clientId = String(req.headers['x-mcp-client'] || 'studio-session');
    resetRateLimitBucket(clientId);
    recordAudit({
      method: 'POST /api/mcp/reset-rate-limit',
      toolName: 'rate_limiter',
      clientId,
      sanitizedArgs: {},
      outcome: 'ok',
      latencyMs: 1,
      detail: 'Sliding-window rate-limit bucket manually reset to 8/8.',
    });
    res.json({
      ok: true,
      rateLimit: getRateLimitStatus(clientId),
      logs: mcpAuditLogs,
    });
  });

  app.post('/api/mcp', (req, res) => {
    const startedAt = performance.now();
    const clientId = String(req.headers['x-mcp-client'] || 'studio-session');
    const { jsonrpc, id, method, params } = req.body ?? {};

    if (jsonrpc !== '2.0' || typeof method !== 'string') {
      return res.status(400).json({
        jsonrpc: '2.0',
        id: id ?? null,
        error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request.' },
      });
    }

    if (method === 'initialize') {
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2025-03-26',
          serverInfo: {
            name: 'fieldcast-business-mcp',
            version: '1.2.0',
          },
          capabilities: { tools: {} },
        },
      });
    }

    if (method === 'tools/list') {
      return res.json({
        jsonrpc: '2.0',
        id,
        result: { tools: MCP_TOOLS },
      });
    }

    if (method !== 'tools/call') {
      return res.status(404).json({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      });
    }

    const toolName = String(params?.name ?? '');
    const args = (params?.arguments ?? {}) as Record<string, unknown>;

    // Enforce sliding-window rate limit on tools/call
    const rate = checkMcpRateLimit(clientId);
    if (!rate.allowed) {
      const latencyMs = Math.round(performance.now() - startedAt);
      recordAudit({
        method,
        toolName: toolName || 'unknown',
        clientId,
        sanitizedArgs: args,
        outcome: 'rate_limited',
        latencyMs,
        detail: `Rate limit exceeded (${rate.limit} req/${rate.windowSeconds}s). Retry in ${Math.ceil(rate.resetInMs / 1000)}s.`,
      });
      return res.status(429).json({
        jsonrpc: '2.0',
        id,
        error: {
          code: 429,
          message: `Rate limit exceeded (${rate.limit} requests per ${rate.windowSeconds}s). Retry in ${Math.ceil(rate.resetInMs / 1000)}s.`,
          data: rate,
        },
      });
    }

    const products = loadCatalogProducts();

    const failValidation = (reason: string) => {
      const latencyMs = Math.round(performance.now() - startedAt);
      recordAudit({
        method,
        toolName,
        clientId,
        sanitizedArgs: args,
        outcome: 'validation_error',
        latencyMs,
        detail: reason,
      });
      return res.status(400).json({
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: `Validation error: ${reason}` },
      });
    };

    if (toolName === 'lookup_product') {
      const query = String(args.query ?? '').trim();
      if (!query || query.length > 80 || hasSuspiciousInput(query)) {
        return failValidation(
          'query must be a clean non-empty string (max 80 chars, no script/SQL characters).'
        );
      }
      const qLower = query.toLowerCase();
      const matches = products.filter(
        (p) =>
          p.sku.toLowerCase().includes(qLower) ||
          p.name.toLowerCase().includes(qLower) ||
          p.category.toLowerCase().includes(qLower)
      );
      const latencyMs = Math.round(performance.now() - startedAt);
      recordAudit({
        method,
        toolName,
        clientId,
        sanitizedArgs: { query },
        outcome: 'ok',
        latencyMs,
        detail: `Matched ${matches.length} product(s).`,
      });
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          isError: false,
          rateLimit: rate,
          content: [
            {
              type: 'text',
              text: JSON.stringify({ query, matches }, null, 2),
            },
          ],
        },
      });
    }

    if (toolName === 'check_csv_stock') {
      const sku = String(args.sku ?? '').trim().toUpperCase();
      if (!/^[A-Z0-9-]{3,20}$/.test(sku)) {
        return failValidation(
          'sku must match alphanumeric/dash format (e.g. FC-NODE-01).'
        );
      }
      const found = products.find((p) => p.sku.toUpperCase() === sku);
      const latencyMs = Math.round(performance.now() - startedAt);
      recordAudit({
        method,
        toolName,
        clientId,
        sanitizedArgs: { sku },
        outcome: 'ok',
        latencyMs,
        detail: found
          ? `${found.sku} stock=${found.stock_qty} (${found.warehouse})`
          : `SKU ${sku} not found in CSV.`,
      });
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          isError: !found,
          rateLimit: rate,
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                found
                  ? {
                      sku: found.sku,
                      name: found.name,
                      stock_qty: found.stock_qty,
                      reorder_threshold: found.reorder_threshold,
                      needs_reorder: found.stock_qty <= found.reorder_threshold,
                      warehouse: found.warehouse,
                      source: 'data/inventory.csv',
                    }
                  : { error: `SKU ${sku} not found in data/inventory.csv` },
                null,
                2
              ),
            },
          ],
        },
      });
    }

    if (toolName === 'create_todo') {
      const title = String(args.title ?? '').trim();
      const assignee = String(args.assignee ?? '').trim();
      const priority = String(args.priority ?? 'medium').trim().toLowerCase();
      if (!title || title.length > 140 || hasSuspiciousInput(title)) {
        return failValidation('title must be 1–140 safe characters.');
      }
      if (!assignee || assignee.length > 60 || hasSuspiciousInput(assignee)) {
        return failValidation('assignee must be 1–60 safe characters.');
      }
      if (!['low', 'medium', 'high'].includes(priority)) {
        return failValidation('priority must be one of low, medium, high.');
      }
      const newTodo = {
        id: `todo-${Date.now()}`,
        title,
        assignee,
        priority: priority as 'low' | 'medium' | 'high',
        createdAtIso: new Date().toISOString(),
      };
      businessTodos.unshift(newTodo);
      const latencyMs = Math.round(performance.now() - startedAt);
      recordAudit({
        method,
        toolName,
        clientId,
        sanitizedArgs: { title, assignee, priority },
        outcome: 'ok',
        latencyMs,
        detail: `Created to-do ${newTodo.id} for ${assignee}.`,
      });
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          isError: false,
          rateLimit: rate,
          content: [{ type: 'text', text: JSON.stringify(newTodo, null, 2) }],
        },
      });
    }

    if (toolName === 'readonly_catalog_query') {
      const category = args.category ? String(args.category).trim() : undefined;
      const maxPrice =
        args.max_price !== undefined && args.max_price !== ''
          ? Number(args.max_price)
          : undefined;

      if (
        category &&
        !['Hardware', 'Accessories', 'Software'].includes(category)
      ) {
        return failValidation(
          'category must be Hardware, Accessories, or Software.'
        );
      }
      if (
        maxPrice !== undefined &&
        (Number.isNaN(maxPrice) || maxPrice < 1 || maxPrice > 10000)
      ) {
        return failValidation('max_price must be a number between 1 and 10000.');
      }

      const filtered = products.filter((p) => {
        if (category && p.category !== category) return false;
        if (maxPrice !== undefined && p.price_usd > maxPrice) return false;
        return true;
      });
      const latencyMs = Math.round(performance.now() - startedAt);
      recordAudit({
        method,
        toolName,
        clientId,
        sanitizedArgs: { category: category ?? null, max_price: maxPrice ?? null },
        outcome: 'ok',
        latencyMs,
        detail: `Read-only query returned ${filtered.length} rows.`,
      });
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          isError: false,
          rateLimit: rate,
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                { readOnly: true, count: filtered.length, items: filtered },
                null,
                2
              ),
            },
          ],
        },
      });
    }

    if (toolName === 'readonly_booking_calendar') {
      const date = args.date ? String(args.date).trim() : undefined;
      const repName = args.rep_name ? String(args.rep_name).trim() : undefined;

      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return failValidation('date must follow strict YYYY-MM-DD format.');
      }
      if (repName && (repName.length > 60 || hasSuspiciousInput(repName))) {
        return failValidation('rep_name contains invalid characters.');
      }

      const matches = bookingCalendar.filter((b) => {
        if (date && b.date !== date) return false;
        if (repName && !b.repName.toLowerCase().includes(repName.toLowerCase()))
          return false;
        return true;
      });

      const latencyMs = Math.round(performance.now() - startedAt);
      recordAudit({
        method,
        toolName,
        clientId,
        sanitizedArgs: { date: date ?? null, rep_name: repName ?? null },
        outcome: 'ok',
        latencyMs,
        detail: `Read-only booking lookup returned ${matches.length} booking(s).`,
      });
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          isError: false,
          rateLimit: rate,
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                { readOnly: true, count: matches.length, bookings: matches },
                null,
                2
              ),
            },
          ],
        },
      });
    }

    const latencyMs = Math.round(performance.now() - startedAt);
    recordAudit({
      method,
      toolName,
      clientId,
      sanitizedArgs: args,
      outcome: 'unknown_tool',
      latencyMs,
      detail: `Unknown tool requested: ${toolName}`,
    });
    return res.status(404).json({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Unknown MCP tool: ${toolName}` },
    });
  });

  // =========================================================================
  // Intermediate Quest 3: Business Data Service + Gemini Function Calling
  // =========================================================================
  app.post('/api/ai/ask-catalog', async (req, res) => {
    const question = String(req.body?.question ?? '').trim();
    if (!question) {
      return res.status(400).json({ error: 'Question is required.' });
    }

    try {
      const ai = getGeminiClient();
      const products = loadCatalogProducts();

      const lookupProductDecl: FunctionDeclaration = {
        name: 'lookup_product',
        description:
          'Search the business product catalog by SKU or keyword to find pricing, category, supplier, and specs.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            query: {
              type: Type.STRING,
              description: 'SKU or keyword such as sensor, enclosure, or license.',
            },
          },
          required: ['query'],
        },
      };

      const checkStockDecl: FunctionDeclaration = {
        name: 'check_stock',
        description:
          'Check live CSV warehouse inventory quantity and reorder threshold for a product SKU.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            sku: {
              type: Type.STRING,
              description: 'Exact SKU like FC-NODE-01 or FC-CAL-05.',
            },
          },
          required: ['sku'],
        },
      };

      const listCategoryDecl: FunctionDeclaration = {
        name: 'list_products_by_category',
        description:
          'List all available business offerings in a category (Hardware, Accessories, Software, or All).',
        parameters: {
          type: Type.OBJECT,
          properties: {
            category: {
              type: Type.STRING,
              description: 'Hardware, Accessories, Software, or All.',
            },
          },
          required: ['category'],
        },
      };

      const tools = [
        {
          functionDeclarations: [
            lookupProductDecl,
            checkStockDecl,
            listCategoryDecl,
          ],
        },
      ];

      const contents: Content[] = [
        { role: 'user', parts: [{ text: question }] },
      ];

      const toolTrace: {
        name: string;
        args: Record<string, unknown>;
        output: unknown;
      }[] = [];

      const systemInstruction =
        'You are a concise customer product specialist for FieldCast Hardware & Telemetry. Always use the provided catalog functions to verify pricing, warehouse stock, and product details before answering customer questions. Never invent SKUs or prices.';

      let finalResponse = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: { systemInstruction, tools },
      });

      // Up to 3 function-calling turns
      for (let step = 0; step < 3; step++) {
        const calls = finalResponse.functionCalls;
        if (!calls || calls.length === 0) break;

        const modelContent = finalResponse.candidates?.[0]?.content;
        if (modelContent) {
          contents.push(modelContent);
        }

        const responseParts = calls.map((call) => {
          const args = (call.args ?? {}) as Record<string, unknown>;
          let output: unknown = {};

          if (call.name === 'lookup_product') {
            const q = String(args.query ?? '').toLowerCase();
            const matches = products.filter(
              (p) =>
                p.sku.toLowerCase().includes(q) ||
                p.name.toLowerCase().includes(q) ||
                p.description.toLowerCase().includes(q) ||
                p.category.toLowerCase().includes(q)
            );
            output = { matches };
          } else if (call.name === 'check_stock') {
            const sku = String(args.sku ?? '').toUpperCase();
            const item = products.find((p) => p.sku.toUpperCase() === sku);
            output = item
              ? {
                  sku: item.sku,
                  name: item.name,
                  stock_qty: item.stock_qty,
                  in_stock: item.stock_qty > 0,
                  warehouse: item.warehouse,
                }
              : { error: `SKU ${sku} not found` };
          } else if (call.name === 'list_products_by_category') {
            const cat = String(args.category ?? 'All').toLowerCase();
            const matches =
              cat === 'all'
                ? products
                : products.filter((p) => p.category.toLowerCase() === cat);
            output = { count: matches.length, products: matches };
          }

          toolTrace.push({
            name: call.name ?? 'unknown',
            args,
            output,
          });

          return {
            functionResponse: {
              id: call.id,
              name: call.name ?? 'unknown',
              response: { result: output },
            },
          };
        });

        contents.push({ role: 'user', parts: responseParts });

        finalResponse = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: { systemInstruction, tools },
        });
      }

      res.json({
        answer:
          finalResponse.text ??
          'Unable to generate a response from the catalog.',
        toolTrace,
        model: 'gemini-4-hydrogen',
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gemini function calling failed.';
      res.status(500).json({ error: msg });
    }
  });

  // =========================================================================
  // Intermediate Quest 2: Content Automation Bot (RSS -> AI Captions -> Slack/Discord/Telegram)
  // =========================================================================
  app.post('/api/automation/fetch-rss', async (req, res) => {
    const feedUrl = String(req.body?.feedUrl ?? '').trim();
    if (!feedUrl || !/^https?:\/\//i.test(feedUrl)) {
      return res
        .status(400)
        .json({ error: 'Provide a valid http:// or https:// RSS/Atom feed URL.' });
    }

    try {
      const response = await fetch(feedUrl, {
        headers: {
          'User-Agent': 'FieldCast-ContentBot/1.0',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
        },
      });
      if (!response.ok) {
        return res
          .status(502)
          .json({ error: `RSS feed returned HTTP ${response.status}` });
      }
      const xml = await response.text();
      const items: {
        title: string;
        link: string;
        pubDate: string;
        summary: string;
      }[] = [];

      const stripCdata = (s: string) =>
        s
          .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

      const itemMatches = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) ?? [];
      for (const block of itemMatches.slice(0, 6)) {
        const titleMatch = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
        const linkHrefMatch = block.match(/<link\b[^>]*href=["']([^"']+)["']/i);
        const linkTextMatch = block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i);
        const dateMatch = block.match(
          /<(pubDate|updated|published)\b[^>]*>([\s\S]*?)<\/\1>/i
        );
        const descMatch = block.match(
          /<(description|summary|content)\b[^>]*>([\s\S]*?)<\/\1>/i
        );

        const title = titleMatch ? stripCdata(titleMatch[1]) : 'Untitled Post';
        const link =
          linkHrefMatch?.[1] ??
          (linkTextMatch ? stripCdata(linkTextMatch[1]) : feedUrl);
        const pubDate = dateMatch ? stripCdata(dateMatch[2]) : '';
        const summary = descMatch
          ? stripCdata(descMatch[2]).slice(0, 320)
          : '';

        items.push({ title, link, pubDate, summary });
      }

      res.json({ feedUrl, count: items.length, items });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to parse RSS feed.',
      });
    }
  });

  app.post('/api/automation/generate-captions', async (req, res) => {
    const title = String(req.body?.title ?? '').trim();
    const summary = String(req.body?.summary ?? '').trim();
    const link = String(req.body?.link ?? '').trim();
    const brandVoice = String(
      req.body?.brandVoice ?? 'B2B Field Sales & Engineering'
    ).trim();

    if (!title) {
      return res.status(400).json({ error: 'Post title is required.' });
    }

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate 3 distinct social media captions for this newly published blog post for human approval before posting.\n\nBrand Voice: ${brandVoice}\nTitle: ${title}\nSummary: ${summary}\nURL: ${link}`,
        config: {
          systemInstruction:
            'You are a concise B2B social media strategist. Output 3 platform-native captions ready for human review in Slack/Discord/Telegram.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              linkedin: {
                type: Type.STRING,
                description:
                  'Insightful 2-3 sentence LinkedIn post with a clear takeaway and CTA.',
              },
              x_post: {
                type: Type.STRING,
                description: 'Punchy post under 260 characters for X/Twitter.',
              },
              telegram_slack: {
                type: Type.STRING,
                description:
                  'Conversational community/newsletter blurb for Telegram or Discord.',
              },
              hashtags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['linkedin', 'x_post', 'telegram_slack', 'hashtags'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ captions: parsed, model: 'gemini-4-hydrogen' });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to generate social captions.',
      });
    }
  });

  app.get('/api/automation/dispatches', (_req, res) => {
    res.json({ dispatches: socialDispatches });
  });

  app.post('/api/automation/dispatch', async (req, res) => {
    const channel = (req.body?.channel ?? 'Slack') as
      | 'Slack'
      | 'Discord'
      | 'Telegram';
    const articleTitle = String(req.body?.articleTitle ?? 'Blog Post');
    const caption = String(req.body?.caption ?? '').trim();
    const webhookUrl = String(req.body?.webhookUrl ?? '').trim();

    if (!caption) {
      return res.status(400).json({ error: 'Caption text is required.' });
    }

    let status: 'Dispatched' | 'Webhook Delivered' | 'Webhook Failed' =
      'Dispatched';

    if (webhookUrl && /^https:\/\//i.test(webhookUrl)) {
      try {
        const payload =
          channel === 'Discord'
            ? { content: `**[Approval Queue] ${articleTitle}**\n${caption}` }
            : { text: `*[Approval Queue] ${articleTitle}*\n${caption}` };
        const hookRes = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        status = hookRes.ok ? 'Webhook Delivered' : 'Webhook Failed';
      } catch {
        status = 'Webhook Failed';
      }
    }

    const record = {
      id: `disp-${Date.now()}`,
      channel,
      articleTitle,
      caption,
      status,
      dispatchedAtIso: new Date().toISOString(),
    };
    socialDispatches.unshift(record);
    res.json({ record, dispatches: socialDispatches });
  });

  // =========================================================================
  // Vite Dev Middleware or Production Static Serving
  // =========================================================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nexlevr Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
