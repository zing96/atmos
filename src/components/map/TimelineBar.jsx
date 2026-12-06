import { Play, Pause } from 'lucide-react';
export function formatTime(t) { if (t === 0) return 'NOW'; return t < 0 ? `T${t} MIN` : `T+${t} MIN`; }
export default function TimelineBar({ time, onTimeChange, playing, onTogglePlay, compact = false, min = -60, max = 90 }) {
  const pct = ((time - min) / (max - min)) * 100;
  const nowPct = ((0 - min) / (max - min)) * 100;
  const ticks = [min, Math.round(min / 2 / 5) * 5, 0, Math.round(max / 2 / 5) * 5, max];
  return <div data-testid="timeline-bar" className={`pointer-events-auto bg-[#0B1220]/95 backdrop-blur border-t border-[#2E3B4E] ${compact ? 'px-4 py-2' : 'px-5 py-3'}`}>
    <div className="flex items-center gap-4"><button data-testid="timeline-play-button" onClick={onTogglePlay} aria-label={playing ? 'Pause animation' : 'Play animation'} className="w-8 h-8 shrink-0 flex items-center justify-center rounded-full bg-[#0284C7] hover:bg-[#0369A1] text-white transition-colors">{playing ? <Pause size={13} strokeWidth={2.5} /> : <Play size={13} strokeWidth={2.5} className="ml-0.5" />}</button>
      <div className="flex-1 relative"><div className="relative h-1.5 rounded-full overflow-hidden bg-[#1E293B]"><div className="absolute inset-y-0 left-0 bg-[#475569]" style={{ width: `${nowPct}%` }} /><div className="absolute inset-y-0 right-0" style={{ left: `${nowPct}%`, background: 'repeating-linear-gradient(45deg,#334155 0 4px,#1E293B 4px 8px)' }} /><div className="absolute top-0 bottom-0 w-0.5 bg-[#0284C7]" style={{ left: `${pct}%` }} /></div><div className="absolute -top-1 w-px h-3.5 bg-white/70" style={{ left: `${nowPct}%` }} /><input data-testid="timeline-slider" type="range" min={min} max={max} step={5} value={time} onChange={e => onTimeChange(Number(e.target.value))} aria-label="Scenario time" className="nw-range absolute -top-2.5 w-full" /></div>
      <div className="shrink-0 text-right"><div data-testid="timeline-time-label" className="font-mono-wx text-xs text-white tracking-wider">{formatTime(time)}</div><div className={`font-mono-wx text-[9px] tracking-[0.18em] ${time <= 0 ? 'text-[#7DD3FC]' : 'text-[#FBBF24]'}`}>{time <= 0 ? 'SIMULATED OBSERVATION' : 'SIMULATED FORECAST'}</div></div></div>
    {!compact && <div className="hidden sm:flex justify-between mt-1.5 pl-12 font-mono-wx text-[9px] tracking-widest text-slate-500">{ticks.map(t => <span key={t} className={t === 0 ? 'text-slate-300' : ''}>{t === 0 ? 'NOW' : t > 0 ? `T+${t}` : `T${t}`}</span>)}</div>}
  </div>;
}
