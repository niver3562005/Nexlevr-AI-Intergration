import type { ApiEndpointItem, CollectionMeta } from '../types/weatherApi';

export function buildRequestUrl(endpoint: ApiEndpointItem): string {
  const activeParams = endpoint.queryParams.filter(
    (p) => p.enabled && p.key.trim().length > 0
  );
  if (activeParams.length === 0) {
    return endpoint.baseUrl;
  }
  const query = activeParams
    .map(
      (p) =>
        `${encodeURIComponent(p.key.trim())}=${encodeURIComponent(p.value)}`
    )
    .join('&');
  return `${endpoint.baseUrl}${endpoint.baseUrl.includes('?') ? '&' : '?'}${query}`;
}

export function generateCurlSnippet(endpoint: ApiEndpointItem): string {
  const url = buildRequestUrl(endpoint);
  const activeHeaders = endpoint.headers.filter(
    (h) => h.enabled && h.key.trim().length > 0
  );
  const headerLines = activeHeaders
    .map((h) => `  -H "${h.key}: ${h.value}" \\`)
    .join('\n');

  if (activeHeaders.length === 0) {
    return `curl --location --request ${endpoint.method} '${url}'`;
  }
  return `curl --location --request ${endpoint.method} '${url}' \\\n${headerLines.replace(/\\$/, '')}`.trim();
}

export function generateFetchSnippet(endpoint: ApiEndpointItem): string {
  const url = buildRequestUrl(endpoint);
  const activeHeaders = endpoint.headers.filter(
    (h) => h.enabled && h.key.trim().length > 0
  );
  if (activeHeaders.length === 0) {
    return `const response = await fetch("${url}");
if (!response.ok) {
  throw new Error(\`HTTP \${response.status}: \${response.statusText}\`);
}
const data = await response.json();
console.log(data);`;
  }

  const headersObj = activeHeaders.reduce<Record<string, string>>((acc, h) => {
    acc[h.key] = h.value;
    return acc;
  }, {});

  return `const response = await fetch("${url}", {
  method: "${endpoint.method}",
  headers: ${JSON.stringify(headersObj, null, 2)}
});
const data = await response.json();
console.log(data);`;
}

function parseUrlParts(baseUrl: string) {
  try {
    const parsed = new URL(baseUrl);
    return {
      protocol: parsed.protocol.replace(':', ''),
      host: parsed.hostname.split('.'),
      path: parsed.pathname.split('/').filter(Boolean),
    };
  } catch {
    return {
      protocol: 'https',
      host: ['api', 'open-meteo', 'com'],
      path: ['v1', 'forecast'],
    };
  }
}

export function buildPostmanCollectionV21(
  meta: CollectionMeta,
  endpoints: ApiEndpointItem[]
) {
  const folderMap = new Map<string, ApiEndpointItem[]>();
  for (const ep of endpoints) {
    const list = folderMap.get(ep.folder) ?? [];
    list.push(ep);
    folderMap.set(ep.folder, list);
  }

  const convertEndpoint = (ep: ApiEndpointItem) => {
    const fullUrl = buildRequestUrl(ep);
    const parts = parseUrlParts(ep.baseUrl);
    const query = ep.queryParams
      .filter((q) => q.key.trim().length > 0)
      .map((q) => ({
        key: q.key,
        value: q.value,
        disabled: !q.enabled,
        description: `${q.required ? '[Required] ' : '[Optional] '}(${q.type}) ${q.description}`,
      }));

    const header = ep.headers
      .filter((h) => h.enabled && h.key.trim().length > 0)
      .map((h) => ({
        key: h.key,
        value: h.value,
        type: 'text',
      }));

    const responses = ep.savedResponses.map((res) => ({
      name: res.name,
      originalRequest: {
        method: ep.method,
        header,
        url: {
          raw: res.requestUrl,
          protocol: parts.protocol,
          host: parts.host,
          path: parts.path,
          query,
        },
      },
      status: res.statusText || 'OK',
      code: res.status,
      _postman_previewlanguage: 'json',
      header: Object.entries(res.headers).map(([key, value]) => ({
        key,
        value,
      })),
      cookie: [],
      body: JSON.stringify(res.body, null, 2),
    }));

    return {
      name: ep.name,
      request: {
        method: ep.method,
        header,
        url: {
          raw: fullUrl,
          protocol: parts.protocol,
          host: parts.host,
          path: parts.path,
          query,
        },
        description: `${ep.description}\n\n**Business Purpose:** ${ep.businessUseCase}`,
      },
      response: responses,
    };
  };

  const items = Array.from(folderMap.entries()).map(([folderName, list]) => ({
    name: folderName,
    item: list.map(convertEndpoint),
  }));

  return {
    info: {
      _postman_id: 'fieldcast-remote-sales-weather-collection',
      name: meta.name,
      description: `${meta.description}\n\nVersion: ${meta.version}\nAuthor: ${meta.author}`,
      schema:
        'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    item: items,
  };
}

export function buildMarkdownDocumentation(
  meta: CollectionMeta,
  endpoints: ApiEndpointItem[]
): string {
  const lines: string[] = [
    `# ${meta.name}`,
    '',
    `${meta.description}`,
    '',
    `- **Version**: ${meta.version}`,
    `- **Author**: ${meta.author}`,
    `- **Status**: ${meta.isPublished ? `Published (${meta.publishedAtIso ?? 'Now'})` : 'Draft'}`,
    '',
    '---',
    '',
  ];

  endpoints.forEach((ep, idx) => {
    const url = buildRequestUrl(ep);
    lines.push(`## ${idx + 1}. ${ep.name}`);
    lines.push('');
    lines.push(`**Folder:** ${ep.folder}  `);
    lines.push(`**Endpoint:** \`${ep.method} ${url}\``);
    lines.push('');
    lines.push(ep.description);
    lines.push('');
    lines.push(`> **Remote Sales Use Case:** ${ep.businessUseCase}`);
    lines.push('');
    lines.push('### Query Parameters');
    lines.push('');
    lines.push('| Parameter | Type | Required | Example | Description |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (const q of ep.queryParams) {
      lines.push(
        `| \`${q.key}\` | \`${q.type}\` | ${q.required ? 'Yes' : 'No'} | \`${q.value}\` | ${q.description} |`
      );
    }
    lines.push('');
    lines.push('### cURL Example');
    lines.push('');
    lines.push('```bash');
    lines.push(generateCurlSnippet(ep));
    lines.push('```');
    lines.push('');
    if (ep.savedResponses.length > 0) {
      const latest = ep.savedResponses[0];
      lines.push(
        `### Documented Response (${latest.status} ${latest.statusText} · ${latest.latencyMs} ms)`
      );
      lines.push('');
      lines.push('```json');
      lines.push(JSON.stringify(latest.body, null, 2));
      lines.push('```');
      lines.push('');
    } else {
      lines.push('### Documented Response');
      lines.push('');
      lines.push('_No live response captured yet. Run request to save an example._');
      lines.push('');
    }
    lines.push('---');
    lines.push('');
  });

  return lines.join('\n');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
