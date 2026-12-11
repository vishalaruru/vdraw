import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StickyNote,
  Timer,
  PenTool,
  Play,
  Pause,
  RotateCcw,
  Plus,
  Bell,
  BellOff,
  ChevronDown,
  Volume2,
} from 'lucide-react';
import { STICKY_COLORS, StickyNoteColor } from '../services/stickyNotes';

interface WorkshopSubMenuProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onAddStickyNote: (color: StickyNoteColor, text?: string) => void;
  isFreeDrawActive: boolean;
  onToggleFreeDraw: () => void;
  onToast?: (message: string) => void;
}

const TIMER_PRESETS = [
  { label: '5m', seconds: 5 * 60 },
  { label: '10m', seconds: 10 * 60 },
  { label: '15m', seconds: 15 * 60 },
  { label: '25m', seconds: 25 * 60 },
  { label: '45m', seconds: 45 * 60 },
];

function playTimerChime() {
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc1.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.1);

    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start();
    osc2.start(ctx.currentTime + 0.1);
    osc1.stop(ctx.currentTime + 1.2);
    osc2.stop(ctx.currentTime + 1.2);
  } catch (err) {
    console.warn('Audio chime failed', err);
  }
}

export const WorkshopSubMenu: React.FC<WorkshopSubMenuProps> = ({
  isOpen,
  onToggle,
  onClose,
  onAddStickyNote,
  isFreeDrawActive,
  onToggleFreeDraw,
  onToast,
}) => {
  // Active Tab inside Workshop dropdown: 'all' | 'notes' | 'draw' | 'timer'
  const [activeTab, setActiveTab] = useState<'notes' | 'draw' | 'timer'>('notes');

  // Sticky Notes State
  const [selectedStickyColor, setSelectedStickyColor] = useState<StickyNoteColor>(STICKY_COLORS[0]);
  const [stickyText, setStickyText] = useState('');

  // Timer State
  const [totalSeconds, setTotalSeconds] = useState(15 * 60);
  const [remainingSeconds, setRemainingSeconds] = useState(15 * 60);
  const [customMinutes, setCustomMinutes] = useState<number>(20);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const countdownAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopCountdownAudio = useCallback(() => {
    if (countdownAudioRef.current) {
      countdownAudioRef.current.pause();
      countdownAudioRef.current.currentTime = 0;
    }
  }, []);

  const playCountdownAudio = useCallback(() => {
    try {
      if (!countdownAudioRef.current) {
        countdownAudioRef.current = new Audio('/timer-countdown-10s.mp3');
      }
      countdownAudioRef.current.currentTime = 0;
      countdownAudioRef.current.play().catch((err) => {
        console.warn('Countdown audio playback error:', err);
      });
    } catch (err) {
      console.warn('Countdown audio init error:', err);
    }
  }, []);

  const previewCountdownAudio = () => {
    if (countdownAudioRef.current && !countdownAudioRef.current.paused) {
      stopCountdownAudio();
    } else {
      playCountdownAudio();
      onToast?.('Playing 10s countdown audio preview 🔊');
    }
  };

  useEffect(() => {
    if (isTimerRunning && remainingSeconds > 0) {
      timerRef.current = setInterval(() => {
        setRemainingSeconds((prev) => {
          // Play 10s countdown audio right as timer enters final 10 seconds (11 -> 10)
          if (prev === 11) {
            if (soundEnabled) {
              playCountdownAudio();
            }
          }
          if (prev <= 1) {
            clearInterval(timerRef.current!);
            setIsTimerRunning(false);
            if (soundEnabled) {
              playTimerChime();
            }
            onToast?.('⏰ Review time is up!');
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isTimerRunning, remainingSeconds, soundEnabled, onToast, playCountdownAudio]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleStartPauseTimer = () => {
    // Pre-load audio on user gesture
    if (!countdownAudioRef.current) {
      countdownAudioRef.current = new Audio('/timer-countdown-10s.mp3');
      countdownAudioRef.current.load();
    }

    if (remainingSeconds === 0) {
      setRemainingSeconds(totalSeconds);
      setIsTimerRunning(true);
      if (totalSeconds <= 10 && soundEnabled) {
        playCountdownAudio();
      }
    } else {
      const willRun = !isTimerRunning;
      setIsTimerRunning(willRun);
      if (willRun) {
        if (remainingSeconds <= 10 && soundEnabled) {
          playCountdownAudio();
        }
      } else {
        stopCountdownAudio();
      }
    }
  };

  const handleResetTimer = () => {
    setIsTimerRunning(false);
    stopCountdownAudio();
    setRemainingSeconds(totalSeconds);
  };

  const handleSelectPreset = (seconds: number) => {
    setIsTimerRunning(false);
    stopCountdownAudio();
    setTotalSeconds(seconds);
    setRemainingSeconds(seconds);
  };

  const handleSetCustomMinutes = () => {
    setIsTimerRunning(false);
    stopCountdownAudio();
    const secs = customMinutes * 60;
    setTotalSeconds(secs);
    setRemainingSeconds(secs);
    onToast?.(`Set review timer to ${customMinutes} minutes`);
  };

  const handleDropSticky = (color: StickyNoteColor) => {
    onAddStickyNote(color, stickyText.trim() || undefined);
    setStickyText('');
    onClose();
  };

  const isTimerExpired = remainingSeconds === 0;
  const isTimerUrgent = remainingSeconds < 60 && remainingSeconds > 0;

  return (
    <div className="relative">
      {/* Top Section Trigger Pill */}
      <button
        type="button"
        onClick={onToggle}
        className={`flex items-center gap-1 px-2 py-1 rounded-[5px] text-[11px] font-bold border transition-all cursor-pointer ${isOpen
          ? 'bg-gradient-to-r from-amber-500 to-indigo-600 text-white border-transparent shadow-xs'
          : isFreeDrawActive
            ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
            : isTimerRunning
              ? isTimerUrgent
                ? 'bg-amber-100 text-amber-900 border-amber-300'
                : 'bg-emerald-50 text-emerald-800 border-emerald-300'
              : 'bg-gradient-to-r from-amber-50/80 via-yellow-50/50 to-indigo-50/60 hover:from-amber-100 hover:to-indigo-100 text-slate-800 border-amber-200/90 shadow-2xs'
          }`}
        title="Review & Workshop Tools: Sticky Notes, Freehand Sketch, Timer"
      >
        <StickyNote
          className={`w-3.5 h-3.5 ${isOpen || isFreeDrawActive
            ? 'text-white fill-white/40'
            : 'text-amber-600 fill-amber-300/60'
            }`}
        />
        <span className="tracking-tight">Review</span>

        {/* Live Status Indicators in Header */}
        {isTimerRunning && (
          <span
            className={`font-mono text-[10.5px] px-1.5 py-0.5 rounded font-bold transition-all ${remainingSeconds <= 10 && remainingSeconds > 0
              ? 'bg-rose-500 text-white animate-pulse shadow-xs font-black'
              : 'bg-black/10 text-current'
              }`}
          >
            ⏱️ {formatTime(remainingSeconds)}
          </span>
        )}

        {isFreeDrawActive && (
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
        )}

        <ChevronDown
          className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180 text-white' : 'text-slate-400'
            }`}
        />
      </button>

      {/* Grouped Workshop Dropdown Panel */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-84 bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200 shadow-2xl p-3 z-50 animate-in fade-in zoom-in-95 duration-100 text-slate-800">
          {/* Section Header */}
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2.5">
            <span className="text-[12px] font-bold text-slate-800">Architecture Review & Workshop</span>
            <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Studio</span>
          </div>

          {/* Sub-tabs: Sticky Notes | Free Draw | Timer */}
          <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 rounded-lg mb-3">
            <button
              type="button"
              onClick={() => setActiveTab('notes')}
              className={`py-1 rounded-md text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer ${activeTab === 'notes'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              <StickyNote className="w-3 h-3 text-amber-500" />
              <span>Notes</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('draw')}
              className={`py-1 rounded-md text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer ${activeTab === 'draw'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              <PenTool className="w-3 h-3 text-indigo-500" />
              <span>Draw</span>
              {isFreeDrawActive && <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('timer')}
              className={`py-1 rounded-md text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer ${activeTab === 'timer'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              <Timer className="w-3 h-3 text-emerald-500" />
              <span>Timer</span>
              {isTimerRunning && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
            </button>
          </div>

          {/* TAB 1: STICKY NOTES */}
          {activeTab === 'notes' && (
            <div className="space-y-2.5 animate-in fade-in duration-150">
              <div className="text-[11px] text-slate-500 font-medium">
                Drop color-coded review notes directly on top of your architecture diagram:
              </div>

              {/* Color Grid */}
              <div className="grid grid-cols-3 gap-2">
                {STICKY_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedStickyColor(c);
                      handleDropSticky(c);
                    }}
                    style={{ backgroundColor: c.fillColor, borderColor: c.strokeColor }}
                    className="group relative flex flex-col items-center justify-center p-2 rounded-lg border shadow-xs hover:scale-105 active:scale-95 transition-all cursor-pointer"
                    title={`Drop ${c.name} Note`}
                  >
                    <div
                      className="w-3.5 h-3.5 rounded-full border border-black/10 mb-1"
                      style={{ backgroundColor: c.strokeColor }}
                    />
                    <span className="text-[10px] font-bold" style={{ color: c.fontColor }}>
                      {c.name.split(' ')[0]}
                    </span>
                    <Plus className="w-3 h-3 absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: c.fontColor }} />
                  </button>
                ))}
              </div>

              {/* Note Textarea */}
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Discussion Point / Note Text
                </label>
                <textarea
                  value={stickyText}
                  onChange={(e) => setStickyText(e.target.value)}
                  placeholder="e.g. Discuss single point of failure with SRE..."
                  rows={2}
                  className="w-full text-[11px] p-2 rounded-lg border border-slate-200 focus:border-amber-400 focus:ring-1 focus:ring-amber-300 outline-none resize-none font-sans"
                />
              </div>

              <button
                type="button"
                onClick={() => handleDropSticky(selectedStickyColor)}
                className="w-full py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[11px] font-bold transition-colors flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Drop Note on Current Diagram
              </button>
            </div>
          )}

          {/* TAB 2: FREE DRAWING & LASER */}
          {activeTab === 'draw' && (
            <div className="space-y-3 animate-in fade-in duration-150">
              <div className="text-[11px] text-slate-600">
                Sketch, annotate, circle components, or use the live laser pointer during walkthroughs.
              </div>

              <div className="p-3 bg-indigo-50/60 rounded-xl border border-indigo-100 flex items-center justify-between">
                <div>
                  <div className="text-[12px] font-bold text-indigo-950">Freehand Vector Layer</div>
                  <div className="text-[10px] text-indigo-600 font-medium">
                    {isFreeDrawActive ? 'Drawing mode is currently active' : 'Click to start sketching over canvas'}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onToggleFreeDraw();
                    onClose();
                  }}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all shadow-xs cursor-pointer ${isFreeDrawActive
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                    }`}
                >
                  {isFreeDrawActive ? 'Close Draw Layer' : 'Start Drawing'}
                </button>
              </div>

              {/* Shortcuts Legend */}
              <div className="text-[10px] text-slate-400 space-y-1 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                <div className="font-bold text-slate-600 mb-1">Keyboard Shortcuts:</div>
                <div className="flex justify-between">
                  <span>Select & Move strokes:</span>
                  <span className="font-mono font-bold text-slate-700">V or 1</span>
                </div>
                <div className="flex justify-between">
                  <span>Pencil / Vector Pen:</span>
                  <span className="font-mono font-bold text-slate-700">P or 2</span>
                </div>
                <div className="flex justify-between">
                  <span>Highlighter tool:</span>
                  <span className="font-mono font-bold text-slate-700">H or 3</span>
                </div>
                <div className="flex justify-between">
                  <span>Laser Pointer:</span>
                  <span className="font-mono font-bold text-slate-700">K or 4</span>
                </div>
                <div className="flex justify-between">
                  <span>Delete selected stroke:</span>
                  <span className="font-mono font-bold text-slate-700">Backspace</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MEETING TIMER */}
          {activeTab === 'timer' && (
            <div className="space-y-3 animate-in fade-in duration-150">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-500 font-medium">Time-boxed Architecture Review:</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={previewCountdownAudio}
                    className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-slate-100 transition-colors cursor-pointer"
                    title="Preview 10s countdown audio"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (soundEnabled) stopCountdownAudio();
                      setSoundEnabled(!soundEnabled);
                    }}
                    className={`p-1 rounded hover:bg-slate-100 transition-colors cursor-pointer ${soundEnabled ? 'text-indigo-600' : 'text-slate-400'
                      }`}
                    title={soundEnabled ? '10s countdown audio & chime on' : 'Sound muted'}
                  >
                    {soundEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Countdown Digits */}
              <div className="flex flex-col items-center justify-center py-1">
                <div
                  className={`text-3xl font-mono font-black tracking-tight transition-all ${isTimerExpired
                    ? 'text-rose-600 animate-bounce'
                    : remainingSeconds <= 10 && isTimerRunning
                      ? 'text-rose-600 scale-110 animate-pulse'
                      : isTimerUrgent
                        ? 'text-amber-600'
                        : isTimerRunning
                          ? 'text-indigo-600'
                          : 'text-slate-800'
                    }`}
                >
                  {formatTime(remainingSeconds)}
                </div>
                {remainingSeconds <= 10 && isTimerRunning && (
                  <span className="text-[9.5px] font-bold text-rose-500 tracking-wider uppercase animate-pulse mt-0.5">
                    🚨 Final 10s Countdown Playing
                  </span>
                )}
              </div>

              {/* Presets */}
              <div className="grid grid-cols-5 gap-1">
                {TIMER_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => handleSelectPreset(p.seconds)}
                    className={`py-1 rounded text-[11px] font-bold border transition-all cursor-pointer ${totalSeconds === p.seconds && !isTimerRunning
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-300'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Custom Duration (1m - 59m) */}
              <div className="flex items-center justify-between p-2 bg-slate-50 rounded-lg border border-slate-200/80">
                <span className="text-[11px] font-semibold text-slate-700">Custom (1m - 59m):</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="1"
                    max="59"
                    value={customMinutes}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (isNaN(val)) setCustomMinutes(1);
                      else setCustomMinutes(Math.max(1, Math.min(59, val)));
                    }}
                    className="w-14 px-2 py-1 text-center font-mono font-bold text-[12px] bg-white rounded-md border border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-300 outline-none"
                  />
                  <span className="text-[11px] font-medium text-slate-500">min</span>
                  <button
                    type="button"
                    onClick={handleSetCustomMinutes}
                    className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-[11px] font-bold transition-colors cursor-pointer shadow-2xs"
                  >
                    Set
                  </button>
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleStartPauseTimer}
                  className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${isTimerRunning
                    ? 'bg-amber-500 hover:bg-amber-600 text-white'
                    : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                    }`}
                >
                  {isTimerRunning ? (
                    <>
                      <Pause className="w-3.5 h-3.5" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" /> {remainingSeconds === 0 ? 'Restart' : 'Start'}
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleResetTimer}
                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer"
                  title="Reset Timer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
