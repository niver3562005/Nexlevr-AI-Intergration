import fs from 'fs';
import path from 'path';

export interface CatalogProduct {
  sku: string;
  name: string;
  category: 'Hardware' | 'Accessories' | 'Software';
  price_usd: number;
  stock_qty: number;
  reorder_threshold: number;
  warehouse: string;
  supplier: string;
  description: string;
}

export interface BusinessTodo {
  id: string;
  title: string;
  assignee: string;
  priority: 'low' | 'medium' | 'high';
  createdAtIso: string;
}

export interface BookingEntry {
  id: string;
  date: string;
  timeUtc: string;
  repName: string;
  clientAccount: string;
  city: string;
  meetingType: 'On-Site Demo' | 'Executive QBR' | 'Remote Call';
}

export interface McpAuditLog {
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

export interface SocialDispatchRecord {
  id: string;
  channel: 'Slack' | 'Discord' | 'Telegram';
  articleTitle: string;
  caption: string;
  status: 'Dispatched' | 'Webhook Delivered' | 'Webhook Failed';
  dispatchedAtIso: string;
}

const CSV_PATH = path.resolve(import.meta.dirname, '../data/inventory.csv');

export function readCatalogCsvRaw(): string {
  return fs.readFileSync(CSV_PATH, 'utf-8');
}

export function loadCatalogProducts(): CatalogProduct[] {
  const raw = readCatalogCsvRaw();
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const rows: CatalogProduct[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    if (cols.length < 9) continue;
    const [
      sku,
      name,
      category,
      price_usd,
      stock_qty,
      reorder_threshold,
      warehouse,
      supplier,
      ...descParts
    ] = cols;
    rows.push({
      sku: sku.trim(),
      name: name.trim(),
      category: category.trim() as CatalogProduct['category'],
      price_usd: Number(price_usd),
      stock_qty: Number(stock_qty),
      reorder_threshold: Number(reorder_threshold),
      warehouse: warehouse.trim(),
      supplier: supplier.trim(),
      description: descParts.join(',').trim(),
    });
  }
  return rows;
}

export const businessTodos: BusinessTodo[] = [
  {
    id: 'todo-seed-1',
    title: 'Restock Pelican Field Kit Enclosures for Seattle-DC',
    assignee: 'Priya Patel',
    priority: 'high',
    createdAtIso: new Date(Date.now() - 3600_000 * 3).toISOString(),
  },
  {
    id: 'todo-seed-2',
    title: 'Confirm Calibration Pack ETA with Sensirion Labs',
    assignee: 'Marcus Chen',
    priority: 'medium',
    createdAtIso: new Date(Date.now() - 3600_000).toISOString(),
  },
];

export const bookingCalendar: BookingEntry[] = [
  {
    id: 'bk-101',
    date: '2026-12-07',
    timeUtc: '14:00',
    repName: 'Elena Vance',
    clientAccount: 'Northstar Logistics',
    city: 'Chicago',
    meetingType: 'On-Site Demo',
  },
  {
    id: 'bk-102',
    date: '2026-12-07',
    timeUtc: '16:30',
    repName: 'Oliver Brooks',
    clientAccount: 'Thames Grid Partners',
    city: 'London',
    meetingType: 'Executive QBR',
  },
  {
    id: 'bk-103',
    date: '2026-12-08',
    timeUtc: '09:00',
    repName: 'Kenji Sato',
    clientAccount: 'Kanto Robotics',
    city: 'Tokyo',
    meetingType: 'On-Site Demo',
  },
  {
    id: 'bk-104',
    date: '2026-12-08',
    timeUtc: '18:00',
    repName: 'Priya Patel',
    clientAccount: 'Cascade Agritech',
    city: 'Seattle',
    meetingType: 'Remote Call',
  },
  {
    id: 'bk-105',
    date: '2026-12-09',
    timeUtc: '13:00',
    repName: 'Lukas Weber',
    clientAccount: 'Rheinwerk Mobility',
    city: 'Berlin',
    meetingType: 'Executive QBR',
  },
];

export const mcpAuditLogs: McpAuditLog[] = [];
export const socialDispatches: SocialDispatchRecord[] = [];

// Sliding-window rate limiter (default: 8 requests per 30 seconds)
const RATE_LIMIT_MAX = 8;
const RATE_LIMIT_WINDOW_MS = 30_000;
const requestBuckets = new Map<string, number[]>();

export function checkMcpRateLimit(clientId: string) {
  const now = Date.now();
  const timestamps = (requestBuckets.get(clientId) ?? []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  if (timestamps.length >= RATE_LIMIT_MAX) {
    const oldest = timestamps[0] ?? now;
    const resetInMs = Math.max(0, RATE_LIMIT_WINDOW_MS - (now - oldest));
    requestBuckets.set(clientId, timestamps);
    return {
      allowed: false,
      remaining: 0,
      limit: RATE_LIMIT_MAX,
      windowSeconds: RATE_LIMIT_WINDOW_MS / 1000,
      resetInMs,
    };
  }
  timestamps.push(now);
  requestBuckets.set(clientId, timestamps);
  return {
    allowed: true,
    remaining: RATE_LIMIT_MAX - timestamps.length,
    limit: RATE_LIMIT_MAX,
    windowSeconds: RATE_LIMIT_WINDOW_MS / 1000,
    resetInMs: RATE_LIMIT_WINDOW_MS,
  };
}

export function getRateLimitStatus(clientId: string) {
  const now = Date.now();
  const timestamps = (requestBuckets.get(clientId) ?? []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  requestBuckets.set(clientId, timestamps);
  return {
    remaining: Math.max(0, RATE_LIMIT_MAX - timestamps.length),
    limit: RATE_LIMIT_MAX,
    windowSeconds: RATE_LIMIT_WINDOW_MS / 1000,
  };
}

export function resetRateLimitBucket(clientId: string) {
  requestBuckets.delete(clientId);
}

export function hasSuspiciousInput(value: string): boolean {
  return /(<script|;|--|\/\*|\*\/|\$\{)/i.test(value);
}
