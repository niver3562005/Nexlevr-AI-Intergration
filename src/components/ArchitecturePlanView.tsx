import { useState } from 'react';
import {
  Download,
  Lock,
  ShieldCheck,
} from 'lucide-react';

interface ToolArchitectureSpec {
  id: 'email' | 'drive' | 'crm' | 'whatsapp' | 'cms';
  name: string;
  platform: string;
  signInMethod: string;
  leastAccessScopes: string[];
  allowedActions: string;
  activityLogging: string;
  neverLeaves: string[];
}

const TOOL_SPECS: ToolArchitectureSpec[] = [
  {
    id: 'email',
    name: 'Business Email',
    platform: 'Google Workspace Gmail / M365',
    signInMethod:
      'OAuth 2.0 Authorization Code + PKCE with short-lived access tokens & per-user consent',
    leastAccessScopes: [
      'gmail.readonly (restricted label: Support/Sales)',
      'gmail.compose (draft-only; human sends)',
    ],
    allowedActions:
      'Summarize inbound prospect threads and create reviewable reply drafts; never auto-send external emails.',
    activityLogging:
      'Log user_id, message_id hash, scope used, and draft_created timestamp to immutable audit table.',
    neverLeaves: [
      'HR / Payroll / Legal inbox labels',
      'Raw OAuth refresh tokens',
      'Password reset & MFA verification emails',
    ],
  },
  {
    id: 'drive',
    name: 'Google Drive',
    platform: 'Google Drive API v3',
    signInMethod:
      'Per-user OAuth 2.0 + Google Picker explicit file/folder selection (no drive.readonly org-wide)',
    leastAccessScopes: [
      'drive.file (app-opened or Picker-selected files only)',
      'drive.metadata.readonly (scoped folder ID)',
    ],
    allowedActions:
      'Read approved Sales Playbooks, Product Spec PDFs, and QBR templates selected by the user.',
    activityLogging:
      'Record file_id, file_name, actor_email, byte_count_read, and prompt_session_id.',
    neverLeaves: [
      'Board decks, M&A docs, and employee compensation sheets',
      'Unselected personal Drive folders',
      'Shared link permissions or ACL exports',
    ],
  },
  {
    id: 'crm',
    name: 'CRM',
    platform: 'HubSpot / Salesforce REST API',
    signInMethod:
      'OAuth 2.0 Connected App with IP allowlist + RBAC field-level security profile',
    leastAccessScopes: [
      'crm.objects.deals.read',
      'crm.objects.notes.write (AI-tagged activity notes only)',
    ],
    allowedActions:
      'Read deal stage & account summary; append AI-attributed meeting notes. No bulk export or deal deletion.',
    activityLogging:
      'Store crm_object_id, fields_accessed, AI_model_version, and correlation_id.',
    neverLeaves: [
      'Full customer contact CSV exports',
      'Credit card / ACH / tax ID fields',
      'Private executive compensation or commission tables',
    ],
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp Business',
    platform: 'Meta WhatsApp Cloud API',
    signInMethod:
      'System User Token stored in backend Secrets Manager + HMAC-SHA256 webhook signature verification',
    leastAccessScopes: [
      'whatsapp_business_messaging (approved templates only)',
      'Read inbound customer support window (24h session)',
    ],
    allowedActions:
      'Classify inbound customer inquiries and propose template replies in agent inbox for 1-click approval.',
    activityLogging:
      'Log masked phone number (last 4 digits), template_id, webhook_event_id, and human_approver_id.',
    neverLeaves: [
      'Unmasked customer phone numbers to third-party LLM logs',
      'Media attachments containing government IDs',
      'Bulk broadcast lists outside opt-in window',
    ],
  },
  {
    id: 'cms',
    name: 'Website CMS',
    platform: 'Contentful / Sanity / WordPress REST',
    signInMethod:
      'Scoped Content Management API Token (Drafts Space/Environment only) stored in server process.env',
    leastAccessScopes: [
      'entries:read (published & draft articles)',
      'entries:write (status=draft only; publish role denied)',
    ],
    allowedActions:
      'Generate SEO metadata and draft blog updates into Staging/Draft status; publishing requires human editor sign-off.',
    activityLogging:
      'Audit entry_id, diff_summary, author_agent_id, and editorial_reviewer_id.',
    neverLeaves: [
      'CMS Admin API master tokens',
      'Unpublished embargoed press releases',
      'Subscriber email lists & form submissions',
    ],
  },
];

export function ArchitecturePlanView() {
  const [selectedId, setSelectedId] = useState<ToolArchitectureSpec['id']>('email');
  const activeTool =
    TOOL_SPECS.find((t) => t.id === selectedId) ?? TOOL_SPECS[0];

  const handleDownloadSpec = () => {
    const md = [
      '# Enterprise 5-Tool AI Integration Architecture',
      '',
      '## Core Control Plane Principles',
      '1. **Zero-Trust Identity & Sign-In**: End-user OAuth 2.0 PKCE for workspace tools (Email, Drive, CRM) and server-side Secrets Manager tokens for service APIs (WhatsApp, CMS).',
      '2. **Least-Privilege Scopes**: Read/Draft-only separation—the AI prepares drafts or notes, while human operators retain send/publish/delete authority.',
      '3. **Centralized Activity Logs & PII Redaction**: Every tool call passes through an API Policy Gateway that strips PII/secrets before LLM context injection and writes immutable audit logs.',
      '4. **Data That Must Never Leave**: Payroll, HR, M&A folders, payment tokens, and unmasked customer phone/email dumps are blocked at the gateway.',
      '',
      '## Tool-by-Tool Architecture Matrix',
      ...TOOL_SPECS.flatMap((t) => [
        `### ${t.name} (${t.platform})`,
        `- **Sign-In**: ${t.signInMethod}`,
        `- **Least Access Scopes**: ${t.leastAccessScopes.join('; ')}`,
        `- **Allowed Actions**: ${t.allowedActions}`,
        `- **Activity Logs**: ${t.activityLogging}`,
        `- **Data That Must Never Leave**: ${t.neverLeaves.join('; ')}`,
        '',
      ]),
    ].join('\n');

    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ai-5-tool-integration-architecture.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-[1200px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#52655D]">
            Advanced Track · Quest 2 · 300 XP
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0B1914] mt-0.5 text-balance">
            AI Integration Architecture (5 Business Tools)
          </h1>
          <p className="mt-1 text-sm text-[#4A5D55] max-w-2xl">
            Zero-trust integration blueprint connecting an AI orchestration layer
            to Email, Google Drive, CRM, WhatsApp Business, and Website CMS with
            strict sign-in, least-privilege scopes, activity logging, and
            exfiltration boundaries.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadSpec}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#059669] rounded-lg hover:bg-[#047857] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Download Architecture Spec (.md)
        </button>
      </div>

      {/* Interactive SVG Topology Diagram + Selected Tool Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 bg-[#0B1914] text-[#F0F5F2] border border-[#183027] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Interactive System Topology (Click any tool node)
            </h2>
            <span className="text-xs font-mono text-[#8EA49B]">
              Policy Gateway + DLP Boundary
            </span>
          </div>

          {/* Crisp SVG Architecture Diagram */}
          <svg
            viewBox="0 0 680 390"
            className="w-full h-auto"
            role="img"
            aria-label="AI 5-Tool Integration Architecture Diagram"
          >
            {/* Connecting lines from Gateway (x=340, y=170) to 5 Tool Nodes */}
            {[
              { id: 'email', x: 90, y: 315 },
              { id: 'drive', x: 215, y: 315 },
              { id: 'crm', x: 340, y: 315 },
              { id: 'whatsapp', x: 465, y: 315 },
              { id: 'cms', x: 590, y: 315 },
            ].map((node) => {
              const isSelected = selectedId === node.id;
              return (
                <line
                  key={node.id}
                  x1="340"
                  y1="205"
                  x2={node.x}
                  y2={node.y - 26}
                  stroke={isSelected ? '#34D399' : '#2C4A3E'}
                  strokeWidth={isSelected ? '2.5' : '1.5'}
                  strokeDasharray={isSelected ? undefined : '4 4'}
                />
              );
            })}

            {/* AI Orchestrator -> Policy Gateway */}
            <line
              x1="340"
              y1="78"
              x2="340"
              y2="132"
              stroke="#34D399"
              strokeWidth="2"
            />

            {/* Policy Gateway -> Immutable Audit Log */}
            <line
              x1="460"
              y1="168"
              x2="525"
              y2="168"
              stroke="#8EA49B"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />

            {/* Top Box: AI Orchestrator */}
            <rect
              x="210"
              y="18"
              width="260"
              height="60"
              rx="8"
              fill="#132920"
              stroke="#2C4A3E"
            />
            <text
              x="340"
              y="44"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="13"
              fontWeight="600"
            >
              AI Agent &amp; Human Approval UI
            </text>
            <text
              x="340"
              y="62"
              textAnchor="middle"
              fill="#8EA49B"
              fontSize="11"
            >
              Draft-first workflow · Never holds raw secrets
            </text>

            {/* Center Box: Policy & DLP Gateway */}
            <rect
              x="190"
              y="132"
              width="270"
              height="74"
              rx="8"
              fill="#0F241C"
              stroke="#34D399"
              strokeWidth="1.5"
            />
            <text
              x="325"
              y="158"
              textAnchor="middle"
              fill="#34D399"
              fontSize="12"
              fontWeight="700"
            >
              API Policy, OAuth &amp; DLP Gateway
            </text>
            <text
              x="325"
              y="177"
              textAnchor="middle"
              fill="#DCE6E1"
              fontSize="10.5"
            >
              Least-Privilege Scopes · Rate Limit · PII Redaction
            </text>
            <text
              x="325"
              y="194"
              textAnchor="middle"
              fill="#8EA49B"
              fontSize="10"
            >
              Blocks Payroll, HR, Card Data &amp; Raw Tokens
            </text>

            {/* Right Box: Activity Logs Sink */}
            <rect
              x="525"
              y="138"
              width="140"
              height="60"
              rx="8"
              fill="#132920"
              stroke="#2C4A3E"
            />
            <text
              x="595"
              y="164"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="11.5"
              fontWeight="600"
            >
              Immutable Logs
            </text>
            <text
              x="595"
              y="181"
              textAnchor="middle"
              fill="#8EA49B"
              fontSize="10"
            >
              SIEM / Audit Trail
            </text>

            {/* Bottom 5 Clickable Business Tool Nodes */}
            {[
              { id: 'email' as const, label: 'Email', sub: 'OAuth PKCE', x: 90 },
              {
                id: 'drive' as const,
                label: 'Google Drive',
                sub: 'drive.file',
                x: 215,
              },
              { id: 'crm' as const, label: 'CRM', sub: 'RBAC Scoped', x: 340 },
              {
                id: 'whatsapp' as const,
                label: 'WhatsApp',
                sub: 'HMAC + 24h',
                x: 465,
              },
              {
                id: 'cms' as const,
                label: 'Website CMS',
                sub: 'Draft Only',
                x: 590,
              },
            ].map((node) => {
              const active = selectedId === node.id;
              return (
                <g
                  key={node.id}
                  onClick={() => setSelectedId(node.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x={node.x - 54}
                    y={289}
                    width="108"
                    height="62"
                    rx="8"
                    fill={active ? '#059669' : '#132920'}
                    stroke={active ? '#6EE7B7' : '#2C4A3E'}
                    strokeWidth={active ? '2' : '1'}
                  />
                  <text
                    x={node.x}
                    y={316}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="12"
                    fontWeight="600"
                  >
                    {node.label}
                  </text>
                  <text
                    x={node.x}
                    y={334}
                    textAnchor="middle"
                    fill={active ? '#ECFDF5' : '#8EA49B'}
                    fontSize="10"
                  >
                    {node.sub}
                  </text>
                </g>
              );
            })}
          </svg>
        </section>

        {/* Right: Selected Tool Governance Inspector */}
        <aside className="xl:col-span-5 bg-white border border-[#DDE3DF] rounded-lg p-5 space-y-4">
          <div>
            <div className="text-xs font-mono text-[#059669] font-semibold">
              {activeTool.platform}
            </div>
            <h2 className="text-lg font-bold text-[#0B1914] mt-0.5">
              {activeTool.name} Security Boundary
            </h2>
          </div>

          <div className="space-y-3 text-xs border-t border-[#DDE3DF] pt-4">
            <div>
              <div className="font-semibold text-[#0B1914]">
                Sign-In &amp; Authentication
              </div>
              <p className="text-[#4A5D55] mt-0.5 leading-relaxed">
                {activeTool.signInMethod}
              </p>
            </div>

            <div>
              <div className="font-semibold text-[#0B1914]">
                Least-Privilege Scopes
              </div>
              <ul className="mt-1 space-y-1 font-mono text-[#065F46]">
                {activeTool.leastAccessScopes.map((s) => (
                  <li key={s}>· {s}</li>
                ))}
              </ul>
            </div>

            <div>
              <div className="font-semibold text-[#0B1914]">
                Allowed AI Behavior
              </div>
              <p className="text-[#4A5D55] mt-0.5 leading-relaxed">
                {activeTool.allowedActions}
              </p>
            </div>

            <div>
              <div className="font-semibold text-[#0B1914]">
                Activity Log Contract
              </div>
              <p className="text-[#4A5D55] mt-0.5 leading-relaxed">
                {activeTool.activityLogging}
              </p>
            </div>

            <div className="p-3 bg-red-50/70 border border-red-200 rounded-lg">
              <div className="font-semibold text-[#B91C1C] inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                Data That Must Never Leave
              </div>
              <ul className="mt-1.5 space-y-1 text-[#7F1D1D]">
                {activeTool.neverLeaves.map((n) => (
                  <li key={n}>· {n}</li>
                ))}
              </ul>
            </div>
          </div>
        </aside>
      </div>

      {/* Complete 5-Tool Reference Matrix */}
      <section className="bg-white border border-[#DDE3DF] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#DDE3DF] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#059669]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#0B1914]">
            5-Tool Integration Control Matrix
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8FAF8] border-b border-[#DDE3DF] text-[#52655D]">
                <th className="py-3 px-4">Tool</th>
                <th className="py-3 px-3">Sign-In Mechanism</th>
                <th className="py-3 px-3">Least-Access Scope</th>
                <th className="py-3 px-3">Activity Logs</th>
                <th className="py-3 px-4">Data That Must Never Leave</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDE3DF]">
              {TOOL_SPECS.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => setSelectedId(t.id)}
                  className={`cursor-pointer transition-colors ${
                    selectedId === t.id ? 'bg-emerald-50/40' : 'hover:bg-[#F8FAF8]'
                  }`}
                >
                  <td className="py-3 px-4 font-semibold text-[#0B1914] whitespace-nowrap">
                    {t.name}
                  </td>
                  <td className="py-3 px-3 text-[#4A5D55] max-w-[200px]">
                    {t.signInMethod}
                  </td>
                  <td className="py-3 px-3 font-mono text-[#065F46] max-w-[200px]">
                    {t.leastAccessScopes.join(' · ')}
                  </td>
                  <td className="py-3 px-3 text-[#4A5D55] max-w-[200px]">
                    {t.activityLogging}
                  </td>
                  <td className="py-3 px-4 text-[#B91C1C] max-w-[220px]">
                    {t.neverLeaves.join(' · ')}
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
