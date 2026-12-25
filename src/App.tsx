import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Gauge,
  Pause,
  Play,
  Rocket,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HangarModal } from './components/HangarModal';
import { TelemetryModal } from './components/TelemetryModal';
import { TitleLockup } from './components/TitleLockup';
import { OrbitHopEngine } from './game/engine';
import type { AimGuideMode, CameraMode, HudSnapshot, ShipId, TrailId } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  mode: 'classic',
  dailySeedLabel: '',
  biomeIndex: 0,
  biomeName: 'Indigo Drift',
  score: 0,
  best: 0,
  dailyBest: 0,
  hops: 0,
  perfectCount: 0,
  streak: 0,
  shardsRun: 0,
  totalShards: 0,
  boostReady: true,
  brakeHeld: false,
  inFlight: false,
  dangerFlash: null,
  currentPlanetKind: 'standard',
  nextPlanetKind: 'standard',
  newBest: false,
  fuseRatio: null,
  nextIsMoving: false,
  speedReadout: 520,
  deathReason: null,
  muted: false,
  cameraMode: 'tilted',
  aimGuide: 'auto',
  progression: {
    best: 0,
    dailyBest: 0,
    dailyDate: '',
    totalShards: 0,
    selectedShip: 'hopper',
    selectedTrail: 'solar',
    unlockedShips: ['hopper'],
    unlockedTrails: ['solar'],
  },
  topRuns: [],
  webglError: null,
  callout: null,
  unlockToast: null,
  runSummary: {
    score: 0,
    best: 0,
    hops: 0,
    perfectCount: 0,
    perfectRate: 0,
    longestStreak: 0,
    maxSpeed: 520,
    fuseRescues: 0,
    shardsCollected: 0,
    boostsUsed: 0,
    closeCalls: 0,
    avgOffsetRatio: 0,
    deathReason: null,
    lastTargetAmp: 0,
    lastTargetRadius: 70,
    recentHops: [],
  },
};

const CALLOUT_COLORS = {
  standard: '#f7f5ff',
  perfect: '#ffe066',
  shard: '#ffe066',
  special: '#4fd1c5',
  danger: '#ff8a65',
} as const;

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<OrbitHopEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [dockOpen, setDockOpen] = useState(false); // Starts collapsed for ultra-clean playfield
  const [telemetryOpen, setTelemetryOpen] = useState(false);
  const [telemetryTab, setTelemetryTab] = useState<'telemetry' | 'records'>('telemetry');
  const [hangarOpen, setHangarOpen] = useState(false);

  const modalOpenRef = useRef(false);
  modalOpenRef.current = telemetryOpen || hangarOpen;
  const phaseRef = useRef(hud.phase);
  phaseRef.current = hud.phase;

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = new OrbitHopEngine(mount, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (hangarOpen) {
          setHangarOpen(false);
          return;
        }
        if (telemetryOpen) {
          setTelemetryOpen(false);
          return;
        }
        if (phaseRef.current === 'play' || phaseRef.current === 'pause') {
          e.preventDefault();
          engineRef.current?.togglePause();
        }
        return;
      }
      if (e.code === 'KeyH' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (!modalOpenRef.current) {
          setDockOpen((prev) => !prev);
        }
        return;
      }
      if (e.code === 'KeyM' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        engineRef.current?.toggleMute();
        return;
      }
      if (modalOpenRef.current) return;

      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'ArrowDown' || e.code === 'KeyS') {
        engineRef.current?.setBrakeHeld(true);
        return;
      }
      if (e.code === 'KeyP' && (phaseRef.current === 'play' || phaseRef.current === 'pause')) {
        e.preventDefault();
        engineRef.current?.togglePause();
        return;
      }
      if (['Space', 'Enter', 'ArrowUp'].includes(e.code)) {
        e.preventDefault();
        if (!e.repeat) {
          if (phaseRef.current === 'pause') {
            engineRef.current?.togglePause();
          } else {
            engineRef.current?.pressAction();
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'ArrowDown' || e.code === 'KeyS') {
        engineRef.current?.setBrakeHeld(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [hangarOpen, telemetryOpen]);

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (telemetryOpen || hangarOpen) return;
    if (hud.phase === 'play' || hud.phase === 'dead') {
      engineRef.current?.pressAction();
    }
  };

  const openModal = (type: 'hangar' | 'telemetry' | 'records') => {
    if (hud.phase === 'play') {
      engineRef.current?.togglePause();
    }
    if (type === 'hangar') {
      setHangarOpen(true);
    } else {
      setTelemetryTab(type === 'records' ? 'records' : 'telemetry');
      setTelemetryOpen(true);
    }
  };

  const setCamera = (mode: CameraMode) => engineRef.current?.setCameraMode(mode);
  const setAim = (mode: AimGuideMode) => engineRef.current?.setAimGuide(mode);
  const handleSelectShip = (id: ShipId) => engineRef.current?.selectShip(id);
  const handleSelectTrail = (id: TrailId) => engineRef.current?.selectTrail(id);
  const activeBest = hud.mode === 'daily' ? hud.dailyBest : hud.best;
  const activeBestLabel = hud.mode === 'daily' ? 'Daily best' : 'Best';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#181036] text-[#f7f5ff]">
      {/* Isolated full-bleed Three.js WebGL mount */}
      <div
        ref={canvasMountRef}
        onPointerDown={handleStagePointerDown}
        className="absolute inset-0 h-full w-full cursor-pointer"
      />

      {/* WebGL unavailable fallback */}
      {hud.webglError && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 text-center"
          style={{ backgroundColor: '#181036' }}
        >
          <div className="max-w-md rounded-2xl border border-white/15 p-8" style={{ backgroundColor: 'rgba(26,18,58,0.95)' }}>
            <h1 className="font-display text-2xl font-bold text-[#ffe066]">Orbit Hop</h1>
            <p className="mt-3 text-sm leading-relaxed text-[#b9aee8]">{hud.webglError}</p>
          </div>
        </div>
      )}

      {/* Subtle screen-edge flash for danger, low fuse, and Perfect! captures */}
      {hud.dangerFlash && (
        <div
          key={hud.dangerFlash.id}
          className="animate-edge-flash pointer-events-none fixed inset-0 z-15"
          style={{
            boxShadow:
              hud.dangerFlash.tone === 'danger'
                ? 'inset 0 0 90px 18px rgba(255, 107, 107, 0.55)'
                : hud.dangerFlash.tone === 'warn'
                  ? 'inset 0 0 70px 10px rgba(255, 169, 77, 0.34)'
                  : 'inset 0 0 72px 10px rgba(255, 224, 102, 0.28)',
          }}
        />
      )}

      {/* Unlock Milestone Toast */}
      {hud.unlockToast && (
        <div
          key={hud.unlockToast.id}
          className="animate-modal-enter pointer-events-none fixed top-20 left-1/2 z-40 -translate-x-1/2 rounded-xl border border-[#ffe066]/40 px-4 py-2 text-center shadow-xl"
          style={{ backgroundColor: 'rgba(24, 16, 54, 0.94)' }}
        >
          <div className="text-[11px] font-medium text-[#ffe066]">{hud.unlockToast.label}</div>
          <div className="font-display text-sm font-semibold text-white">{hud.unlockToast.name}</div>
        </div>
      )}

      {/* Projected Floating Callout */}
      {hud.phase === 'play' && hud.callout && (
        <div
          key={hud.callout.id}
          className="animate-callout pointer-events-none fixed z-20 text-center"
          style={{
            left: `${hud.callout.screenX}%`,
            top: `${hud.callout.screenY}%`,
          }}
        >
          <div
            className="font-display text-2xl font-bold tracking-tight sm:text-3xl"
            style={{
              color: CALLOUT_COLORS[hud.callout.tone],
              textShadow: '0 2px 12px rgba(12, 8, 32, 0.85)',
            }}
          >
            {hud.callout.text}
          </div>
          {hud.callout.subtext && (
            <div className="text-xs font-medium text-[#4fd1c5]">{hud.callout.subtext}</div>
          )}
        </div>
      )}

      {/* TITLE SCREEN OVERLAY */}
      {hud.phase === 'title' && !hud.webglError && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-6 py-12">
          <div className="flex flex-col items-center pt-4 sm:pt-8">
            <TitleLockup />
            <p className="mt-3 text-sm text-[#c7bdf2] sm:text-base">
              Launch along the tangent. Dodge hazards. Collect star shards.
            </p>
          </div>

          <div className="pointer-events-auto flex flex-col items-center gap-4 pb-6">

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="font-display cursor-pointer rounded-xl bg-[#ffe066] px-10 py-3.5 text-base font-bold tracking-wide text-[#181036] shadow-[0_8px_28px_rgba(255,224,102,0.32)] transition-transform duration-150 hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0"
              >
                {hud.mode === 'daily' ? 'Play Daily' : 'Start Game'}
              </button>
              <button
                type="button"
                onClick={() => openModal('hangar')}
                className="font-display flex cursor-pointer items-center gap-2 rounded-xl border border-white/20 px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066] whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'rgba(21, 14, 48, 0.86)' }}
              >
                <Rocket className="h-4 w-4 text-[#4fd1c5]" />
                Hangar
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[#b9aee8]">
              <span>Space / Click Launch &amp; Boost</span>
              <span aria-hidden="true">·</span>
              <span>Hold Shift Brake</span>
              {(activeBest > 0 || hud.totalShards > 0) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums text-[#ffe066]">
                    {activeBestLabel} {activeBest} / {hud.totalShards} shards
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD */}
      {(hud.phase === 'play' || hud.phase === 'pause') && (
        <div className="pointer-events-none fixed inset-0 z-20">
          {/* Top-center clean unboxed score */}
          <div
            className="flex flex-col items-center px-4"
            style={{ paddingTop: 'max(1.1rem, env(safe-area-inset-top))' }}
          >
            <div
              className="font-display text-4xl font-bold leading-none tabular-nums text-white sm:text-6xl"
              style={{ textShadow: '0 2px 18px rgba(12, 8, 32, 0.7)' }}
            >
              {hud.score}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-[#c5bce9] tabular-nums sm:text-xs sm:gap-x-2.5">
              {hud.mode === 'daily' && (
                <>
                  <span className="text-[#4fd1c5]">Daily</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>{activeBestLabel} {activeBest}</span>
              <span aria-hidden="true">·</span>
              <span>Hop {hud.hops}</span>
              <span aria-hidden="true">·</span>
              <span>{hud.biomeName}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#ffe066]">{hud.shardsRun} shards</span>
              <span aria-hidden="true">·</span>
              <span className={hud.boostReady ? 'text-[#4fd1c5]' : 'text-[#8c82b8]'}>
                {hud.boostReady ? 'Boost ready' : 'Boost spent'}
              </span>
            </div>

            {hud.fuseRatio !== null && (
              <div className="mt-2.5 flex items-center gap-2">
                <div className="h-1 w-28 overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.round(hud.fuseRatio * 100)}%`,
                      backgroundColor:
                        hud.fuseRatio < 0.35
                          ? '#ff6b6b'
                          : hud.fuseRatio < 0.6
                            ? '#ffa94d'
                            : '#ffe066',
                    }}
                  />
                </div>
                <span className="text-[11px] font-medium text-[#ffe066]">
                  {hud.currentPlanetKind === 'phase' ? 'Unstable orbit' : 'Orbit collapsing'}
                </span>
              </div>
            )}
          </div>

          {/* Top-right functional icon cluster */}
          <div
            className="pointer-events-auto fixed flex items-center gap-1.5 sm:gap-2"
            style={{
              top: 'max(1rem, env(safe-area-inset-top))',
              right: 'max(0.85rem, env(safe-area-inset-right))',
            }}
          >
            <button
              type="button"
              onClick={() => openModal('hangar')}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/12 text-[#e6e1fb] transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066] sm:h-10 sm:w-10"
              style={{ backgroundColor: 'rgba(21, 14, 48, 0.84)' }}
              aria-label="Open hangar"
              title="Hangar"
            >
              <Rocket className="h-4 w-4 text-[#4fd1c5]" />
            </button>
            <button
              type="button"
              onClick={() => openModal('telemetry')}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/12 text-[#e6e1fb] transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066] sm:h-10 sm:w-10"
              style={{ backgroundColor: 'rgba(21, 14, 48, 0.84)' }}
              aria-label="Open flight telemetry"
              title="Flight telemetry"
            >
              <Activity className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/12 text-[#e6e1fb] transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066] sm:h-10 sm:w-10"
              style={{ backgroundColor: 'rgba(21, 14, 48, 0.84)' }}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              title={hud.muted ? 'Unmute (M)' : 'Mute (M)'}
            >
              {hud.muted ? <VolumeX className="h-4 w-4 text-[#ff8a65]" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.togglePause()}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/12 text-[#e6e1fb] transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066] sm:h-10 sm:w-10"
              style={{ backgroundColor: 'rgba(21, 14, 48, 0.84)' }}
              aria-label={hud.phase === 'pause' ? 'Resume game' : 'Pause game'}
              title={hud.phase === 'pause' ? 'Resume (Esc)' : 'Pause (Esc)'}
            >
              {hud.phase === 'pause' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          </div>

          {/* Dedicated on-screen Hold-to-Brake touch control (bottom-left) */}
          {hud.phase === 'play' && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                engineRef.current?.setBrakeHeld(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                engineRef.current?.setBrakeHeld(false);
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                engineRef.current?.setBrakeHeld(false);
              }}
              onPointerLeave={() => {
                engineRef.current?.setBrakeHeld(false);
              }}
              className={`pointer-events-auto fixed z-30 flex min-h-[48px] min-w-[88px] touch-none select-none cursor-pointer flex-col items-center justify-center rounded-2xl border px-3.5 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066] ${
                hud.brakeHeld
                  ? 'border-[#ff8a65] text-white'
                  : hud.inFlight
                    ? 'border-[#ffe066]/45 text-[#ffe066]'
                    : 'border-white/15 text-[#c5bce9] opacity-75'
              }`}
              style={{
                backgroundColor: hud.brakeHeld ? 'rgba(255, 138, 101, 0.34)' : 'rgba(21, 14, 48, 0.86)',
                bottom: 'max(1rem, env(safe-area-inset-bottom))',
                left: 'max(1rem, env(safe-area-inset-left))',
              }}
              aria-label="Hold to brake in mid-air"
            >
              <span className="flex items-center gap-1.5 font-display text-xs font-semibold tracking-wide whitespace-nowrap">
                <Gauge className="h-3.5 w-3.5" />
                Brake
              </span>
              <span className="text-[10px] opacity-80 whitespace-nowrap">
                {hud.brakeHeld ? 'Active' : 'Hold'}
              </span>
            </button>
          )}

          {/* Minimal onboarding hint for first hop */}
          {hud.phase === 'play' && hud.hops === 0 && (
            <div className="fixed bottom-24 left-1/2 -translate-x-1/2 px-4 text-center text-xs font-medium text-white/95 sm:bottom-16 sm:text-sm sm:whitespace-nowrap">
              {hud.inFlight
                ? 'Tap again to boost · Hold Brake to slow'
                : 'Tap or press Space to jump'}
            </div>
          )}

          {/* Collapsible Bottom Control Dock (starts collapsed for clean playfield) */}
          <div
            className="pointer-events-auto fixed left-1/2 z-30 flex -translate-x-1/2 flex-col items-center"
            style={{ bottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            <button
              type="button"
              onClick={() => setDockOpen((prev) => !prev)}
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/12 px-3 py-1 text-[11px] font-medium text-[#c5bce9] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066] whitespace-nowrap shrink-0"
              style={{ backgroundColor: 'rgba(21, 14, 48, 0.86)' }}
              aria-expanded={dockOpen}
            >
              {dockOpen ? (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  Hide Controls
                </>
              ) : (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  Show Controls
                </>
              )}
            </button>

            {dockOpen && (
              <div
                className="animate-modal-enter mt-1.5 flex flex-nowrap items-center gap-3 overflow-x-auto rounded-2xl border border-white/12 px-4 py-2"
                style={{
                  backgroundColor: 'rgba(21, 14, 48, 0.9)',
                  maxWidth: 'min(940px, 94vw)',
                }}
              >
                <div className="flex items-center gap-1 shrink-0">
                  <span className="mr-1.5 text-[11px] text-[#b9aee8] whitespace-nowrap">Camera</span>
                  {(['tilted', 'classic', 'chase'] as CameraMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setCamera(mode)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066] ${
                        hud.cameraMode === mode
                          ? 'bg-[#ffe066] text-[#181036]'
                          : 'text-[#c5bce9] hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                <div className="h-4 w-px bg-white/12 shrink-0" aria-hidden="true" />

                <div className="flex items-center gap-1 shrink-0">
                  <span className="mr-1.5 text-[11px] text-[#b9aee8] whitespace-nowrap">Aim Guide</span>
                  {(['auto', 'always', 'off'] as AimGuideMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setAim(mode)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066] ${
                        hud.aimGuide === mode
                          ? 'bg-[#4fd1c5] text-[#121024]'
                          : 'text-[#c5bce9] hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                <div className="h-4 w-px bg-white/12 shrink-0" aria-hidden="true" />

                <div className="text-xs text-[#b9aee8] tabular-nums whitespace-nowrap shrink-0">
                  Speed <span className="font-display font-semibold text-white">{hud.speedReadout}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud.phase === 'pause' && !hangarOpen && !telemetryOpen && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(12, 8, 32, 0.72)' }}
        >
          <div
            className="animate-modal-enter flex w-full max-w-sm flex-col items-center rounded-2xl border border-white/15 p-7 text-center"
            style={{ backgroundColor: 'rgba(22, 15, 50, 0.95)' }}
          >
            <h2 className="font-display text-3xl font-bold text-white">Paused</h2>
            <div className="mt-2 flex items-center gap-2.5 text-sm text-[#b9aee8] tabular-nums">
              <span>Score {hud.score}</span>
              <span aria-hidden="true">·</span>
              <span>Hop {hud.hops}</span>
              <span aria-hidden="true">·</span>
              <span>{activeBestLabel} {activeBest}</span>
            </div>

            <div className="mt-6 flex w-full flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="font-display flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#ffe066] px-5 py-3 text-sm font-bold text-[#181036] transition-transform duration-150 hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap"
              >
                <Play className="h-4 w-4" />
                Resume
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 px-5 py-2.5 text-sm font-medium text-[#e6e1fb] transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066] whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                Restart Run
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {hud.phase === 'dead' && !hangarOpen && !telemetryOpen && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(12, 8, 32, 0.76)' }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) {
              engineRef.current?.pressAction();
            }
          }}
        >
          <div
            className="animate-modal-enter flex w-full max-w-sm flex-col items-center rounded-2xl border border-white/15 p-8 text-center"
            style={{ backgroundColor: 'rgba(22, 15, 50, 0.96)' }}
          >
            <div
              className="font-display text-2xl font-bold tracking-tight sm:text-3xl"
              style={{ color: hud.newBest ? '#ffe066' : '#ff8a65' }}
            >
              {hud.newBest
                ? 'New best!'
                : hud.deathReason === 'asteroid'
                  ? 'Hit an asteroid'
                  : 'Lost in space'}
            </div>

            <div className="font-display mt-2 text-7xl font-bold leading-none tabular-nums text-white">
              {hud.score}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-[#b9aee8] tabular-nums">
              <span>{activeBestLabel} {activeBest}</span>
              <span aria-hidden="true">·</span>
              <span>{hud.hops} hops</span>
              <span aria-hidden="true">·</span>
              <span>{hud.biomeName}</span>
              <span aria-hidden="true">·</span>
              <span>{hud.shardsRun} shards</span>
            </div>

            <div className="mt-7 flex w-full flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="font-display flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#4fd1c5] px-5 py-3.5 text-sm font-bold text-[#140e2e] shadow-[0_6px_22px_rgba(79,209,197,0.28)] transition-transform duration-150 hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                Play Again
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => openModal('hangar')}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 px-3 py-2.5 text-xs font-medium text-[#e6e1fb] transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066] whitespace-nowrap"
                >
                  <Rocket className="h-3.5 w-3.5 text-[#4fd1c5]" />
                  Hangar
                </button>
                <button
                  type="button"
                  onClick={() => openModal('telemetry')}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 px-3 py-2.5 text-xs font-medium text-[#e6e1fb] transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffe066] whitespace-nowrap"
                >
                  <Activity className="h-3.5 w-3.5" />
                  Telemetry
                </button>
              </div>
            </div>

            <p className="mt-4 text-xs text-[#9c92c9]">Press Space or click outside to retry</p>
          </div>
        </div>
      )}

      {hangarOpen && (
        <HangarModal
          progression={hud.progression}
          onSelectShip={handleSelectShip}
          onSelectTrail={handleSelectTrail}
          onClose={() => setHangarOpen(false)}
        />
      )}

      {telemetryOpen && (
        <TelemetryModal
          summary={hud.runSummary}
          topRuns={hud.topRuns}
          initialTab={telemetryTab}
          onClose={() => setTelemetryOpen(false)}
        />
      )}
    </div>
  );
}
