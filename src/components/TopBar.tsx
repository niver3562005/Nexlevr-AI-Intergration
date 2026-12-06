import type { TrackFilter } from '../types/weatherApi';

interface TopBarProps {
  activeTrack: TrackFilter;
  onSelectTrack: (track: TrackFilter) => void;
  onOpenPublish: () => void;
}

const TRACK_LINKS: { id: TrackFilter; label: string }[] = [
  { id: 'all', label: 'All Quests' },
  { id: 'beginner', label: 'Beginner' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
];

export function TopBar({
  activeTrack,
  onSelectTrack,
  onOpenPublish,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#F4F6F4]/95 backdrop-blur-sm border-b border-[#DDE3DF]">
      <div className="h-14 px-6 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onSelectTrack('all')}
          className="font-display text-base font-bold tracking-tight text-[#0B1914] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700"
        >
          Nexlevr Studio
        </button>

        <nav
          aria-label="Track Filter Navigation"
          className="flex items-center gap-6 overflow-x-auto"
        >
          {TRACK_LINKS.map((item) => {
            const isActive = activeTrack === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTrack(item.id)}
                className={`relative py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 ${
                  isActive
                    ? 'text-[#0B1914]'
                    : 'text-[#52655D] hover:text-[#0B1914]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[11px] h-0.5 bg-[#059669]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenPublish}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0B1914] rounded-lg hover:bg-[#142B23] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            Publish Postman Pack
          </button>
        </div>
      </div>
    </header>
  );
}
