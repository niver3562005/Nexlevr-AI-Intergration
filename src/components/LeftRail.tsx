import type { QuestId, TrackFilter } from '../types/weatherApi';

export interface QuestNavEntry {
  id: QuestId;
  track: Exclude<TrackFilter, 'all'>;
  index: string;
  title: string;
  subtitle: string;
  xp: number;
}

export const QUEST_ENTRIES: QuestNavEntry[] = [
  {
    id: 'b1-monitor',
    track: 'beginner',
    index: '01',
    title: 'Weather Sales Monitor',
    subtitle: 'Open-Meteo live telemetry',
    xp: 100,
  },
  {
    id: 'b1-workbench',
    track: 'beginner',
    index: '02',
    title: 'Postman API Workbench',
    subtitle: 'Run & document requests',
    xp: 100,
  },
  {
    id: 'b1-docs',
    track: 'beginner',
    index: '03',
    title: 'Published API Reference',
    subtitle: 'Export v2.1 collection',
    xp: 100,
  },
  {
    id: 'b2-mcp-client',
    track: 'beginner',
    index: '04',
    title: 'Use an MCP Server',
    subtitle: 'Host setup & permissions',
    xp: 100,
  },
  {
    id: 'b3-api-keys',
    track: 'beginner',
    index: '05',
    title: 'API Keys Safety Guide',
    subtitle: '.env, GitHub & leak plan',
    xp: 100,
  },
  {
    id: 'i1-custom-mcp',
    track: 'intermediate',
    index: '06',
    title: 'Build Your MCP Server',
    subtitle: '3 business tools & GitHub',
    xp: 200,
  },
  {
    id: 'i2-content-bot',
    track: 'intermediate',
    index: '07',
    title: 'Content Automation Bot',
    subtitle: 'RSS -> Gemini -> Approval',
    xp: 200,
  },
  {
    id: 'i3-business-ai',
    track: 'intermediate',
    index: '08',
    title: 'Business Data AI Service',
    subtitle: 'CSV API + function calling',
    xp: 200,
  },
  {
    id: 'a1-reliable-mcp',
    track: 'advanced',
    index: '09',
    title: 'Reliable Read-Only MCP',
    subtitle: 'Validation, rate limit & review',
    xp: 300,
  },
  {
    id: 'a2-architecture',
    track: 'advanced',
    index: '10',
    title: '5-Tool AI Architecture',
    subtitle: 'Least access & data boundaries',
    xp: 300,
  },
];

interface LeftRailProps {
  activeTrack: TrackFilter;
  activeQuest: QuestId;
  onSelectQuest: (quest: QuestId) => void;
}

const TRACK_SECTIONS: {
  id: Exclude<TrackFilter, 'all'>;
  label: string;
  xpTotal: string;
}[] = [
  { id: 'beginner', label: 'Beginner Track', xpTotal: '300 XP' },
  { id: 'intermediate', label: 'Intermediate Track', xpTotal: '600 XP' },
  { id: 'advanced', label: 'Advanced Track', xpTotal: '600 XP' },
];

export function LeftRail({
  activeTrack,
  activeQuest,
  onSelectQuest,
}: LeftRailProps) {
  const visibleSections = TRACK_SECTIONS.filter(
    (s) => activeTrack === 'all' || s.id === activeTrack
  );

  return (
    <aside
      aria-label="Quest Studio Sidebar"
      className="w-full lg:w-[272px] shrink-0 bg-[#0B1914] text-[#F0F5F2] border-b lg:border-b-0 lg:border-r border-[#183027] flex flex-col"
    >
      <div className="px-5 py-4 border-b border-[#183027] flex items-center justify-between">
        <div>
          <div className="text-xs font-medium text-[#8EA49B]">
            AI Integration Track
          </div>
          <div className="font-display text-sm font-semibold text-white mt-0.5 tabular-nums">
            1,500 XP · 8 Missions
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[#183027]">
        {visibleSections.map((section) => {
          const items = QUEST_ENTRIES.filter((q) => q.track === section.id);
          return (
            <div key={section.id} className="p-3 space-y-1">
              <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px] font-medium text-[#8EA49B]">
                <span>{section.label}</span>
                <span className="font-mono tabular-nums">{section.xpTotal}</span>
              </div>

              {items.map((item) => {
                const isActive = activeQuest === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectQuest(item.id)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-start gap-2.5 cursor-pointer ${
                      isActive
                        ? 'bg-[#132920] text-white'
                        : 'text-[#B5C6BE] hover:bg-[#10231B] hover:text-white'
                    }`}
                  >
                    <span
                      className={`font-mono text-[11px] tabular-nums mt-0.5 shrink-0 ${
                        isActive ? 'text-[#34D399] font-semibold' : 'text-[#6A8479]'
                      }`}
                    >
                      {item.index}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-[#7D978C] truncate mt-0.5">
                        {item.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
