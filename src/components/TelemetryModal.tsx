import { useState } from 'react';
import { X } from 'lucide-react';
import { PLANET_COLORS, type RunRecord, type RunSummary } from '../game/types';

interface TelemetryModalProps {
  summary: RunSummary;
  topRuns: RunRecord[];
  initialTab?: 'telemetry' | 'records';
  onClose: () => void;
}

function buildTimingAdvice(summary: RunSummary): string {
  if (summary.deathReason === 'asteroid') {
    return 'An orbiting asteroid clipped your flight path. Hold Shift or Down in mid-air to brake briefly and slip behind it, or tap Space to boost ahead of its orbit.';
  }
  if (summary.hops === 0) {
    return 'Watch the dashed golden tangent line and release just before your nose sweeps through the center of the next catch ring. You also have one mid-air boost per hop.';
  }
  if (summary.deathReason === 'timeout') {
    return 'Your last jump flew past the target window. Release a fraction earlier along the forward tangent, or tap Space in flight for a mid-air course-correcting boost.';
  }
  if (summary.lastTargetAmp > 0) {
    return `Moving target amplitude reached ${Math.round(summary.lastTargetAmp)} units. Wait until the planet approaches the peak or trough of its vertical swing where its speed briefly pauses.`;
  }
  if (summary.avgOffsetRatio < 0.28) {
    return 'Strong radial centering — your launches consistently pierce near the planet core. Keep chaining Perfect! captures and save your mid-air boost for tricky star-shard arcs.';
  }
  if (summary.fuseRescues > 0) {
    return `Collapse fuse triggered ${summary.fuseRescues} auto-launch${summary.fuseRescues === 1 ? '' : 'es'}. Commit to a launch while the golden ring is still above 35% to preserve full aim control.`;
  }
  return 'Aim closer to the planet center rather than grazing the outer ring edge. Any tangent passing within 30% of the radius earns a Perfect! bonus and freezes target bobbing.';
}

export function TelemetryModal({ summary, topRuns, initialTab = 'telemetry', onClose }: TelemetryModalProps) {
  const [tab, setTab] = useState<'telemetry' | 'records'>(initialTab);
  const advice = buildTimingAdvice(summary);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(12, 8, 32, 0.78)' }}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="animate-modal-enter w-full max-w-lg rounded-2xl border border-white/15 p-6 text-[#f7f5ff] shadow-2xl"
        style={{ backgroundColor: 'rgba(22, 15, 50, 0.96)' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="telemetry-title"
      >
        <div className="flex items-start justify-between gap-4 pb-4">
          <div>
            <h2 id="telemetry-title" className="font-display text-xl font-semibold tracking-tight">
              Flight Log
            </h2>
            <p className="mt-1 text-xs text-[#b9aee8]">
              {tab === 'telemetry'
                ? 'Tangent offset, hazard evasion, and timing analysis from your session'
                : 'Your highest local runs across Classic and Daily sectors'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/10 text-[#b9aee8] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066]"
            aria-label="Close flight log"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-white/10 p-1" style={{ backgroundColor: 'rgba(12, 8, 32, 0.45)' }}>
          <button
            type="button"
            onClick={() => setTab('telemetry')}
            className={`cursor-pointer rounded-lg py-2 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066] ${
              tab === 'telemetry' ? 'bg-[#ffe066] text-[#181036]' : 'text-[#b9aee8] hover:text-white'
            }`}
          >
            Telemetry
          </button>
          <button
            type="button"
            onClick={() => setTab('records')}
            className={`cursor-pointer rounded-lg py-2 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066] ${
              tab === 'records' ? 'bg-[#4fd1c5] text-[#121024]' : 'text-[#b9aee8] hover:text-white'
            }`}
          >
            Top Runs
          </button>
        </div>

        {tab === 'telemetry' ? (
          <>
            <div className="grid grid-cols-4 gap-3 border-y border-white/10 py-4 text-center">
              <div>
                <div className="text-[11px] text-[#b9aee8]">Score</div>
                <div className="font-display mt-0.5 text-2xl font-bold tabular-nums text-white">
                  {summary.score}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b9aee8]">Perfect</div>
                <div className="font-display mt-0.5 text-2xl font-bold tabular-nums text-[#ffe066]">
                  {summary.perfectRate}%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b9aee8]">Shards</div>
                <div className="font-display mt-0.5 text-2xl font-bold tabular-nums text-[#4fd1c5]">
                  {summary.shardsCollected}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b9aee8]">Boosts</div>
                <div className="font-display mt-0.5 text-2xl font-bold tabular-nums text-white">
                  {summary.boostsUsed}
                </div>
              </div>
            </div>

            <div className="border-b border-white/10 py-4">
              <div className="text-xs font-medium text-[#ffe066]">Timing Analysis</div>
              <p className="mt-1.5 text-sm leading-relaxed text-[#e6e1fb]">{advice}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#b9aee8] tabular-nums">
                <span>Max speed {summary.maxSpeed} u/s</span>
                <span aria-hidden="true">·</span>
                <span>Avg offset {Math.round(summary.avgOffsetRatio * 100)}% of R</span>
                <span aria-hidden="true">·</span>
                <span>Close calls {summary.closeCalls}</span>
              </div>
            </div>

            <div className="pt-4">
              <div className="mb-2 flex items-center justify-between text-xs text-[#b9aee8]">
                <span>Recent Captures</span>
                <span>Center Offset (% of R)</span>
              </div>

              {summary.recentHops.length === 0 ? (
                <div className="rounded-lg border border-white/10 py-6 text-center text-sm text-[#b9aee8]">
                  Complete a hop to record tangent capture telemetry.
                </div>
              ) : (
                <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                  {summary.recentHops.map((h) => {
                    const pct = Math.min(100, Math.round(h.offsetRatio * 100));
                    const barColor = h.perfect ? '#ffe066' : PLANET_COLORS[h.colorIndex % PLANET_COLORS.length];
                    return (
                      <div
                        key={h.hop}
                        className="grid grid-cols-[78px_1fr_72px] items-center gap-3 text-xs tabular-nums"
                      >
                        <span className="font-display font-medium text-[#e6e1fb] whitespace-nowrap">
                          #{h.hop}{h.planetKind !== 'standard' ? ` ${h.planetKind[0].toUpperCase()}` : ''}
                        </span>
                        <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(4, pct)}%`,
                              backgroundColor: barColor,
                            }}
                          />
                          <div
                            className="absolute top-0 bottom-0 w-px bg-white/60"
                            style={{ left: '30%' }}
                            title="Perfect threshold (30%)"
                          />
                        </div>
                        <span
                          className="text-right font-medium whitespace-nowrap"
                          style={{ color: h.perfect ? '#ffe066' : '#b9aee8' }}
                        >
                          {pct}%{h.perfect ? ' · P' : ''}{h.usedBoost ? ' · B' : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : topRuns.length === 0 ? (
          <div className="rounded-xl border border-white/10 py-10 text-center text-sm text-[#b9aee8]">
            Finish a run with points to log it in your Top 10 history.
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto pr-1">
            <div className="grid grid-cols-[30px_62px_66px_54px_1fr_76px] items-center gap-2 border-b border-white/10 pb-2 text-[11px] font-medium text-[#9c92c9]">
              <span>#</span>
              <span>Score</span>
              <span>Mode</span>
              <span>Hops</span>
              <span>Biome</span>
              <span className="text-right">Date</span>
            </div>
            <div className="divide-y divide-white/8">
              {topRuns.map((run, idx) => (
                <div
                  key={run.id}
                  className="grid grid-cols-[30px_62px_66px_54px_1fr_76px] items-center gap-2 py-2.5 text-xs tabular-nums"
                >
                  <span
                    className="font-display font-bold"
                    style={{ color: idx === 0 ? '#ffe066' : '#9c92c9' }}
                  >
                    {idx + 1}
                  </span>
                  <span className="font-display text-sm font-bold text-white">{run.score}</span>
                  <span className={run.mode === 'daily' ? 'text-[#4fd1c5]' : 'text-[#c5bce9]'}>
                    {run.mode === 'daily' ? 'Daily' : 'Classic'}
                  </span>
                  <span className="text-[#c5bce9]">{run.hops}</span>
                  <span className="truncate text-[#e6e1fb]" title={run.biomeName}>
                    {run.biomeName}
                  </span>
                  <span className="text-right text-[11px] text-[#9c92c9] whitespace-nowrap">
                    {run.date.slice(5)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
