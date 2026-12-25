import { Check, Lock, X } from 'lucide-react';
import {
  SHIP_UNLOCKS,
  TRAIL_UNLOCKS,
  type ProgressionState,
  type ShipId,
  type TrailId,
} from '../game/types';

interface HangarModalProps {
  progression: ProgressionState;
  onSelectShip: (id: ShipId) => void;
  onSelectTrail: (id: TrailId) => void;
  onClose: () => void;
}

function ShipSilhouette({ id, accent }: { id: ShipId; accent: string }) {
  return (
    <svg width="56" height="36" viewBox="0 0 56 36" fill="none" aria-hidden="true">
      {id === 'hopper' && (
        <>
          <path d="M12 10L22 14L20 18L10 15L12 10Z" fill={accent} />
          <path d="M12 26L22 22L20 18L10 21L12 26Z" fill={accent} />
          <path d="M12 18C12 13 24 11 40 15L47 18L40 21C24 25 12 23 12 18Z" fill="#f7f5ff" />
          <ellipse cx="32" cy="16" rx="5" ry="2.2" fill="#2de0d2" />
        </>
      )}
      {id === 'comet' && (
        <>
          <path d="M8 7L28 14L24 18L6 12L8 7Z" fill={accent} />
          <path d="M8 29L28 22L24 18L6 24L8 29Z" fill={accent} />
          <path d="M10 18C10 14 25 12 46 16L52 18L46 20C25 24 10 22 10 18Z" fill="#fff3d4" />
          <ellipse cx="34" cy="16.5" rx="6" ry="2" fill="#ff8a65" />
        </>
      )}
      {id === 'prism' && (
        <>
          <ellipse cx="22" cy="18" rx="4" ry="12" stroke={accent} strokeWidth="2" />
          <path d="M14 10L28 12L25 18L14 10Z" fill={accent} />
          <path d="M14 26L28 24L25 18L14 26Z" fill={accent} />
          <polygon points="10,18 24,11 46,18 24,25" fill="#d8fff9" />
          <polygon points="24,13 38,18 24,19" fill="#66e3ff" />
        </>
      )}
      {id === 'apex' && (
        <>
          <rect x="10" y="7" width="14" height="4" rx="2" fill="#e6b89c" />
          <rect x="10" y="25" width="14" height="4" rx="2" fill="#e6b89c" />
          <path d="M12 10L30 14L26 18L10 13Z" fill={accent} />
          <path d="M12 26L30 22L26 18L10 23Z" fill={accent} />
          <path d="M8 18C8 12 22 10 42 15L50 18L42 21C22 26 8 24 8 18Z" fill="#3a315e" stroke="#e6b89c" strokeWidth="1" />
          <ellipse cx="32" cy="16.5" rx="5.5" ry="2.2" fill="#c4a6ff" />
        </>
      )}
    </svg>
  );
}

export function HangarModal({ progression, onSelectShip, onSelectTrail, onClose }: HangarModalProps) {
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
        className="animate-modal-enter w-full max-w-xl rounded-2xl border border-white/15 p-6 text-[#f7f5ff] shadow-2xl max-h-[90vh] overflow-y-auto"
        style={{ backgroundColor: 'rgba(22, 15, 50, 0.96)' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="hangar-title"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 id="hangar-title" className="font-display text-xl font-semibold tracking-tight">
              Hangar
            </h2>
            <div className="mt-1 flex items-center gap-2.5 text-xs text-[#b9aee8] tabular-nums">
              <span>Best score {progression.best}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#ffe066]">{progression.totalShards} shards collected</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/10 text-[#b9aee8] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066]"
            aria-label="Close hangar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Spacecraft Selection */}
        <div className="pt-5">
          <div className="mb-3 text-xs font-medium text-[#b9aee8]">Spacecraft (unlocked by Best Score)</div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {SHIP_UNLOCKS.map((ship) => {
              const unlocked = progression.unlockedShips.includes(ship.id);
              const selected = progression.selectedShip === ship.id;
              const pct = ship.requiredBest === 0 ? 100 : Math.min(100, Math.round((progression.best / ship.requiredBest) * 100));

              return (
                <button
                  key={ship.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => onSelectShip(ship.id)}
                  className={`flex flex-col rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066] ${
                    selected
                      ? 'border-[#ffe066] bg-[#ffe066]/10 cursor-pointer'
                      : unlocked
                        ? 'border-white/12 bg-white/4 hover:bg-white/8 cursor-pointer'
                        : 'border-white/8 bg-white/2 opacity-75 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <ShipSilhouette id={ship.id} accent={ship.accentHex} />
                    {selected ? (
                      <Check className="h-4 w-4 text-[#ffe066] shrink-0" />
                    ) : !unlocked ? (
                      <Lock className="h-3.5 w-3.5 text-[#9c92c9] shrink-0" />
                    ) : null}
                  </div>
                  <div className="font-display mt-2 text-sm font-semibold text-white">{ship.name}</div>
                  <div className="mt-0.5 text-xs text-[#b9aee8]">{ship.tagline}</div>
                  {!unlocked && (
                    <div className="mt-2.5">
                      <div className="flex items-center justify-between text-[11px] text-[#9c92c9] tabular-nums">
                        <span>Reach best {ship.requiredBest}</span>
                        <span>{progression.best}/{ship.requiredBest}</span>
                      </div>
                      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: ship.accentHex }}
                        />
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Trail Selection */}
        <div className="mt-6 border-t border-white/10 pt-5">
          <div className="mb-3 text-xs font-medium text-[#b9aee8]">Comet Trails (unlocked by Star Shards)</div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {TRAIL_UNLOCKS.map((trail) => {
              const unlocked = progression.unlockedTrails.includes(trail.id);
              const selected = progression.selectedTrail === trail.id;
              const pct = trail.requiredShards === 0 ? 100 : Math.min(100, Math.round((progression.totalShards / trail.requiredShards) * 100));

              return (
                <button
                  key={trail.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => onSelectTrail(trail.id)}
                  className={`flex flex-col rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4fd1c5] ${
                    selected
                      ? 'border-[#4fd1c5] bg-[#4fd1c5]/10 cursor-pointer'
                      : unlocked
                        ? 'border-white/12 bg-white/4 hover:bg-white/8 cursor-pointer'
                        : 'border-white/8 bg-white/2 opacity-75 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="h-2.5 w-24 rounded-full"
                      style={{
                        background: `linear-gradient(90deg, ${trail.tailHex}, ${trail.headHex})`,
                      }}
                    />
                    {selected ? (
                      <Check className="h-4 w-4 text-[#4fd1c5] shrink-0" />
                    ) : !unlocked ? (
                      <Lock className="h-3.5 w-3.5 text-[#9c92c9] shrink-0" />
                    ) : null}
                  </div>
                  <div className="font-display mt-2.5 text-sm font-semibold text-white">{trail.name}</div>
                  {!unlocked && (
                    <div className="mt-1.5">
                      <div className="flex items-center justify-between text-[11px] text-[#9c92c9] tabular-nums">
                        <span>Collect {trail.requiredShards} shards</span>
                        <span>{progression.totalShards}/{trail.requiredShards}</span>
                      </div>
                      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: trail.headHex }}
                        />
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
