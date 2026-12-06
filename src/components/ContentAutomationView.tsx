import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Rss,
  Send,
  Sparkles,
} from 'lucide-react';

interface RssPost {
  title: string;
  link: string;
  pubDate: string;
  summary: string;
}

interface GeneratedCaptions {
  linkedin: string;
  x_post: string;
  telegram_slack: string;
  hashtags: string[];
}

interface DispatchRecord {
  id: string;
  channel: 'Slack' | 'Discord' | 'Telegram';
  articleTitle: string;
  caption: string;
  status: string;
  dispatchedAtIso: string;
}

const PRESET_FEEDS = [
  {
    label: 'Cloudflare Blog RSS',
    url: 'https://blog.cloudflare.com/rss/',
  },
  {
    label: 'GitHub Engineering Blog',
    url: 'https://github.blog/engineering/feed/',
  },
  {
    label: 'Hacker News Frontpage',
    url: 'https://hnrss.org/frontpage',
  },
];

function buildN8nWorkflowJson(feedUrl: string, channel: string) {
  return {
    name: 'RSS to AI 3 Social Captions (Human Approval)',
    nodes: [
      {
        id: '1',
        name: 'RSS Feed Trigger',
        type: 'n8n-nodes-base.rssFeedReadTrigger',
        parameters: { pollTimes: { item: [{ mode: 'everyHour' }] }, feedUrl },
        position: [200, 300],
      },
      {
        id: '2',
        name: 'Gemini Generate 3 Captions',
        type: 'n8n-nodes-base.httpRequest',
        parameters: {
          method: 'POST',
          url: '={{$env.APP_URL}}/api/automation/generate-captions',
          sendBody: true,
          bodyParameters: {
            parameters: [
              { name: 'title', value: '={{$json.title}}' },
              { name: 'summary', value: '={{$json.contentSnippet}}' },
              { name: 'link', value: '={{$json.link}}' },
            ],
          },
        },
        position: [460, 300],
      },
      {
        id: '3',
        name: `Post to ${channel} for Approval`,
        type: 'n8n-nodes-base.httpRequest',
        parameters: {
          method: 'POST',
          url: '={{$env.APPROVAL_WEBHOOK_URL}}',
          sendBody: true,
        },
        position: [720, 300],
      },
    ],
    connections: {
      'RSS Feed Trigger': {
        main: [[{ node: 'Gemini Generate 3 Captions', type: 'main', index: 0 }]],
      },
      'Gemini Generate 3 Captions': {
        main: [
          [{ node: `Post to ${channel} for Approval`, type: 'main', index: 0 }],
        ],
      },
    },
  };
}

export function ContentAutomationView() {
  const [feedUrl, setFeedUrl] = useState(PRESET_FEEDS[0].url);
  const [posts, setPosts] = useState<RssPost[]>([]);
  const [isFetchingRss, setIsFetchingRss] = useState(false);
  const [rssError, setRssError] = useState<string | null>(null);

  const [selectedTitle, setSelectedTitle] = useState(
    'Real-Time Telemetry for Distributed Field Sales Teams'
  );
  const [selectedLink, setSelectedLink] = useState(
    'https://fieldcast.example.com/blog/remote-sales-telemetry'
  );
  const [selectedSummary, setSelectedSummary] = useState(
    'How regional enterprise sales teams combine live weather APIs, automated calendar risk flags, and fast remote fallbacks to protect QBR attendance rates.'
  );

  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [captions, setCaptions] = useState<GeneratedCaptions | null>(null);

  const [channel, setChannel] = useState<'Slack' | 'Discord' | 'Telegram'>(
    'Slack'
  );
  const [webhookUrl, setWebhookUrl] = useState('');
  const [isDispatching, setIsDispatching] = useState(false);
  const [dispatches, setDispatches] = useState<DispatchRecord[]>([]);

  useEffect(() => {
    void fetch('/api/automation/dispatches')
      .then((r) => r.json())
      .then((d) => setDispatches(d.dispatches ?? []))
      .catch(() => undefined);
  }, []);

  const handleFetchRss = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsFetchingRss(true);
    setRssError(null);
    try {
      const res = await fetch('/api/automation/fetch-rss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feedUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to fetch RSS feed');
      }
      setPosts(data.items ?? []);
      if (data.items?.[0]) {
        setSelectedTitle(data.items[0].title);
        setSelectedLink(data.items[0].link);
        setSelectedSummary(data.items[0].summary || data.items[0].title);
      }
    } catch (err) {
      setRssError(err instanceof Error ? err.message : 'RSS fetch error');
    } finally {
      setIsFetchingRss(false);
    }
  };

  const handleGenerateCaptions = async () => {
    setIsGenerating(true);
    setGenError(null);
    try {
      const res = await fetch('/api/automation/generate-captions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: selectedTitle,
          summary: selectedSummary,
          link: selectedLink,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Caption generation failed');
      }
      setCaptions(data.captions);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDispatchCaption = async (captionText: string) => {
    setIsDispatching(true);
    try {
      const res = await fetch('/api/automation/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          articleTitle: selectedTitle,
          caption: captionText,
          webhookUrl,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setDispatches(data.dispatches ?? []);
      }
    } finally {
      setIsDispatching(false);
    }
  };

  const handleDownloadN8n = () => {
    const workflow = buildN8nWorkflowJson(feedUrl, channel);
    const blob = new Blob([JSON.stringify(workflow, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rss-ai-social-approval-n8n-workflow.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-[1200px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#52655D]">
            Intermediate Track · Quest 2 · 200 XP
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0B1914] mt-0.5 text-balance">
            Content Automation Bot (RSS -&gt; AI Captions -&gt; Approval)
          </h1>
          <p className="mt-1 text-sm text-[#4A5D55] max-w-2xl">
            Pulls live RSS articles, invokes Gemini on the server to write 3
            platform-native social captions, and sends approved drafts to Slack,
            Discord, or Telegram.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadN8n}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#059669] rounded-lg hover:bg-[#047857] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Export n8n Workflow (.json)
        </button>
      </div>

      {/* Step 1: RSS Source */}
      <section className="bg-white border border-[#DDE3DF] rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Rss className="w-4 h-4 text-[#059669]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#0B1914]">
              Step 1 · Fetch Live RSS Blog Feed
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {PRESET_FEEDS.map((preset) => (
              <button
                key={preset.url}
                type="button"
                onClick={() => setFeedUrl(preset.url)}
                className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                  feedUrl === preset.url
                    ? 'border-[#059669] bg-emerald-50 text-[#0B1914] font-medium'
                    : 'border-[#DDE3DF] text-[#52655D] hover:text-[#0B1914]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleFetchRss} className="flex flex-col sm:flex-row gap-3">
          <input
            type="url"
            value={feedUrl}
            onChange={(e) => setFeedUrl(e.target.value)}
            placeholder="https://example.com/rss.xml"
            className="flex-1 px-3 py-2 text-xs font-mono bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
          />
          <button
            type="submit"
            disabled={isFetchingRss}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1914] rounded-lg hover:bg-[#142B23] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isFetchingRss ? 'Polling RSS...' : 'Fetch Latest Posts'}
          </button>
        </form>

        {rssError && (
          <div className="text-xs text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg p-3">
            {rssError}
          </div>
        )}

        {posts.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {posts.map((post, idx) => (
              <button
                key={`${post.link}-${idx}`}
                type="button"
                onClick={() => {
                  setSelectedTitle(post.title);
                  setSelectedLink(post.link);
                  setSelectedSummary(post.summary || post.title);
                }}
                className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                  selectedTitle === post.title
                    ? 'border-[#059669] bg-emerald-50/50'
                    : 'border-[#DDE3DF] hover:bg-[#F8FAF8]'
                }`}
              >
                <div className="text-xs font-semibold text-[#0B1914] line-clamp-2">
                  {post.title}
                </div>
                <div className="text-[11px] text-[#52655D] mt-1 truncate">
                  {post.pubDate || post.link}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Step 2 & 3 Split: AI Caption Generator + Channel Approval Queue */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Step 2: Generate 3 Social Captions */}
        <section className="xl:col-span-7 bg-white border border-[#DDE3DF] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#0B1914]">
              Step 2 · Generate 3 Social Captions with Gemini
            </h2>
            <button
              type="button"
              onClick={() => void handleGenerateCaptions()}
              disabled={isGenerating}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#059669] rounded-lg hover:bg-[#047857] disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              {isGenerating ? 'Writing Captions...' : 'Generate 3 Captions'}
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#52655D] mb-1">
                Article Title
              </label>
              <input
                type="text"
                value={selectedTitle}
                onChange={(e) => setSelectedTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#52655D] mb-1">
                Article Summary / Excerpt
              </label>
              <textarea
                rows={3}
                value={selectedSummary}
                onChange={(e) => setSelectedSummary(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
              />
            </div>
          </div>

          {genError && (
            <div className="p-3 text-xs text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg">
              {genError}
            </div>
          )}

          {captions && (
            <div className="space-y-3 pt-2 border-t border-[#DDE3DF]">
              {(
                [
                  { key: 'linkedin', label: 'Caption 1 · LinkedIn' },
                  { key: 'x_post', label: 'Caption 2 · X / Twitter' },
                  {
                    key: 'telegram_slack',
                    label: 'Caption 3 · Community / Newsletter',
                  },
                ] as const
              ).map((slot) => (
                <div
                  key={slot.key}
                  className="p-3.5 bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0B1914]">
                      {slot.label}
                    </span>
                    <button
                      type="button"
                      disabled={isDispatching}
                      onClick={() =>
                        void handleDispatchCaption(captions[slot.key])
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-[#0B1914] rounded hover:bg-[#142B23] cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                      Send for {channel} Approval
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={captions[slot.key]}
                    onChange={(e) =>
                      setCaptions({
                        ...captions,
                        [slot.key]: e.target.value,
                      })
                    }
                    className="w-full p-2 text-xs bg-white border border-[#DDE3DF] rounded focus:outline-none focus:border-[#059669]"
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Step 3: Approval Channel & Webhook Dispatch */}
        <section className="xl:col-span-5 bg-white border border-[#DDE3DF] rounded-lg p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#0B1914]">
            Step 3 · Approval Channel &amp; Dispatch Log
          </h2>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#52655D] mb-1">
                Approval Channel
              </label>
              <div className="flex items-center p-0.5 bg-[#E6EBE8] border border-[#DDE3DF] rounded-lg">
                {(['Slack', 'Discord', 'Telegram'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setChannel(ch)}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      channel === ch
                        ? 'bg-white text-[#0B1914] shadow-xs'
                        : 'text-[#52655D] hover:text-[#0B1914]'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#52655D] mb-1">
                Optional Live Webhook URL (Slack / Discord)
              </label>
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://hooks.slack.com/services/... (optional)"
                className="w-full px-3 py-2 text-xs font-mono bg-[#F8FAF8] border border-[#DDE3DF] rounded-lg focus:outline-none focus:border-[#059669]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#DDE3DF] space-y-2">
            <div className="text-xs font-semibold text-[#52655D]">
              Sent for Human Approval ({dispatches.length})
            </div>

            {dispatches.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#52655D] border border-dashed border-[#DDE3DF] rounded-lg">
                Generate captions and click Send for Approval to queue posts
                here or deliver to a live webhook.
              </div>
            ) : (
              <div className="divide-y divide-[#DDE3DF] border border-[#DDE3DF] rounded-lg max-h-80 overflow-y-auto">
                {dispatches.map((d) => (
                  <div key={d.id} className="p-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#0B1914]">
                        {d.channel} · {d.status}
                      </span>
                      <span className="font-mono text-[11px] text-[#52655D] inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-[#059669]" />
                        {new Date(d.dispatchedAtIso).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="text-[#4A5D55] line-clamp-3">{d.caption}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
