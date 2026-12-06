import { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { History, Radio, TrendingUp } from 'lucide-react';
import { RadarOverlay } from '../../lib/RadarOverlay';
import { haversineKm, destPoint } from '../../lib/radar';
import TimelineBar, { formatTime } from './TimelineBar';

const TILE_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}';
const ATTR = 'Esri, USGS, NOAA, NGA';
const MIN_T = -120;
const MAX_T = 90;
const MI_KM = 1.60934;
const NOW_UTC_MIN = 25 * 60 + 40; // fictional clock: NOW = 01:40 UTC

const fmtClock = (t) => {
  const m = ((NOW_UTC_MIN + t) % 1440 + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')} UTC`;
};

const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const compass = (from, to) => {
  const la1 = from.lat * Math.PI / 180, la2 = to.lat * Math.PI / 180, dlo = (to.lng - from.lng) * Math.PI / 180;
  const y = Math.sin(dlo) * Math.cos(la2);
  const x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dlo);
  return DIRS[Math.round(((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360 / 45) % 8];
};

const GLYPHS = {
  stadium: '<circle cx="12" cy="12" r="8"/><rect x="8.5" y="10" width="7" height="4" rx="1"/>',
  plaza: '<circle cx="9" cy="8" r="2.5"/><circle cx="16" cy="10" r="2"/><path d="M4 19c0-3 2.5-5 5-5s5 2 5 5"/><path d="M14 19c0-2.4 1.6-4 3.6-4"/>',
  dispatch: '<circle cx="12" cy="12" r="2"/><path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.8 4.8a10.3 10.3 0 0 0 0 14.4M19.2 4.8a10.3 10.3 0 0 1 0 14.4"/>',
};

const assetIcon = (type) =>
  L.divIcon({
    className: '',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<div class="nw-asset"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${GLYPHS[type] || GLYPHS.plaza}</svg></div>`,
  });

const boltIcon = (bucket) => {
  const fill = bucket === 'recent' ? '#FDE047' : bucket === 'mid' ? '#D97706' : '#64748B';
  const stroke = bucket === 'recent' ? '#A16207' : bucket === 'mid' ? '#78350F' : '#334155';
  return L.divIcon({
    className: '',
    iconSize: [12, 12],
    iconAnchor: [6, 6],
    html: `<div class="${bucket === 'recent' ? 'nw-strike' : ''}"><svg viewBox="0 0 24 24" width="11" height="11"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" fill="${fill}" stroke="${stroke}" stroke-width="1"/></svg></div>`,
  });
};

const LEGEND = [[20, '#00C800'], [30, '#008C00'], [35, '#FFFF00'], [45, '#FF9000'], [55, '#FF0000'], [65, '#FF00FF']];
const toneClass = { ok: 'text-emerald-400', warn: 'text-amber-400', bad: 'text-red-400' };
const toneBorder = { ok: 'border-emerald-500/60', warn: 'border-amber-500/70', bad: 'border-red-500/80' };
const toneText = { ok: 'text-emerald-400', warn: 'text-amber-400', bad: 'text-red-400' };

// First time at/after fromT when the storm core is projected inside the threshold. SIMULATED.
function projectedEntry(cell, venue, thresholdMi, fromT) {
  for (let t = Math.max(Math.ceil(fromT), -120); t <= 120; t++) {
    const d = cell.speedKt * 1.852 * (t / 60);
    const c = destPoint(cell.lat, cell.lng, cell.motionDir, d);
    if (haversineKm(venue, c) / MI_KM <= thresholdMi) return t;
  }
  return null;
}

// First time after entry when the core is projected back outside the threshold.
function projectedExit(cell, venue, thresholdMi, entryT) {
  for (let t = entryT + 1; t <= 150; t++) {
    const d = cell.speedKt * 1.852 * (t / 60);
    const c = destPoint(cell.lat, cell.lng, cell.motionDir, d);
    if (haversineKm(venue, c) / MI_KM > thresholdMi) return t;
  }
  return null;
}

function computeStatus(strikes, time, thresholdMi, holdMin, venue, entryT) {
  const past = strikes.filter((s) => s.t <= time);
  const within = past.map((s) => ({ ...s, d: haversineKm(venue, s) / MI_KM })).filter((s) => s.d <= thresholdMi);
  if (within.length) {
    const newest = within[within.length - 1];
    const age = time - newest.t;
    if (age <= 8) return { code: 'EVENT HALTED · SAFETY REVIEW', tone: 'bad', detail: `STRIKE ${newest.d.toFixed(1)} MI ${compass(venue, newest)} AT ${formatTime(newest.t)}, INSIDE THRESHOLD`, newest };
    if (age <= holdMin) return { code: 'LIGHTNING ALERT', tone: 'warn', detail: `LAST IN-THRESHOLD STRIKE ${age} MIN AGO, ${newest.d.toFixed(1)} MI`, newest };
  }
  // forecast-driven tiers: lead time is the point of the demo
  if (entryT !== null) {
    if (time >= entryT && time <= entryT + 45) {
      return { code: 'FORECAST ALERT', tone: 'bad', detail: 'CELL PROJECTED OVER VENUE AREA NOW · SIMULATED OUTLOOK, NO STRIKE IS A CERTAIN EVENT' };
    }
    if (entryT - time <= 75 && entryT - time > 0) {
      return { code: 'FORECAST ADVISORY', tone: 'warn', detail: `ACTIVITY SW, PROJECTED INSIDE ${thresholdMi} MI AT ~${formatTime(entryT)} · CONFIDENCE MODERATE · SIMULATED OUTLOOK` };
    }
  }
  if (!past.length) return { code: 'EVENT ACTIVE', tone: 'ok', detail: 'NO DETECTED LIGHTNING IN SCENARIO WINDOW' };
  const withDist = past.map((s) => ({ ...s, d: haversineKm(venue, s) / MI_KM }));
  const nearest = withDist.reduce((a, b) => (b.d < a.d ? b : a));
  if (within.length) {
    const newest = within[within.length - 1];
    const age = time - newest.t;
    return { code: 'CLEARED PER POLICY', tone: 'ok', detail: `NO STRIKES WITHIN ${thresholdMi} MI FOR ${age} MIN; PROTOCOL HOLD ELAPSED`, newest };
  }
  return { code: 'EVENT ACTIVE', tone: 'ok', detail: `NEAREST DETECTED STRIKE ${nearest.d.toFixed(1)} MI ${compass(venue, nearest)}, OUTSIDE THRESHOLD`, newest: nearest };
}

export default function SportingDemo({ scenario }) {
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const overlayRef = useRef(null);
  const layerRef = useRef({ group: null, strikeMarkers: [], ringGroup: null });
  const timeRef = useRef(0);
  const playingRef = useRef(false);
  const modeRef = useRef('current');
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState('current');
  const [threshold, setThreshold] = useState(8);
  const [hold, setHold] = useState(30);
  const [sheet, setSheet] = useState(null); // mobile bottom sheet: 'overview' | 'protocol' | null

  playingRef.current = playing;
  modeRef.current = mode;
  const venue = scenario.venue;

  const entryT = projectedEntry(scenario.cells[0], venue, threshold, Math.min(time, 0));
  const exitT = entryT !== null ? projectedExit(scenario.cells[0], venue, threshold, entryT) : null;
  const status = computeStatus(scenario.strikes, time, threshold, hold, venue, entryT);

  // radius flashes red until 15 min after the last in-radius detection or projected passage
  const inThresholdStrikes = scenario.strikes.filter(
    (s) => s.t <= time && haversineKm(venue, s) / MI_KM <= threshold
  );
  const lastInAge = inThresholdStrikes.length ? time - inThresholdStrikes[inThresholdStrikes.length - 1].t : null;
  const flashOn =
    (lastInAge !== null && lastInAge <= 15) ||
    (entryT !== null && exitT !== null && time >= entryT && time <= exitT + 15);

  const paint = useCallback((t, m) => {
    for (const sm of layerRef.current.strikeMarkers) {
      const s = sm.strike;
      let visible = false;
      let bucket = 'old';
      const age = t - s.t;
      if (m === 'historical') {
        visible = s.t <= t;
        bucket = age <= 10 ? 'recent' : age <= 30 ? 'mid' : 'old';
      } else if (m === 'current') {
        visible = s.t <= t && age <= 45;
        bucket = age <= 10 ? 'recent' : age <= 30 ? 'mid' : 'old';
      } else {
        // forecast: only the most recent observed strikes, faded
        const refT = Math.min(t, 0);
        visible = s.t <= refT && refT - s.t <= 20;
        bucket = 'old';
      }
      const state = `${visible}:${bucket}`;
      if (sm.state !== state) {
        sm.state = state;
        sm.marker.setOpacity(visible ? (bucket === 'recent' ? 1 : bucket === 'mid' ? 0.85 : 0.45) : 0);
        sm.marker.setIcon(boltIcon(bucket));
        if (visible) sm.marker.setZIndexOffset(bucket === 'recent' ? 400 : 0);
      }
    }
  }, []);

  useEffect(() => {
    if (mapRef.current) return;
    const map = L.map(elRef.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false, keyboard: false });
    map.attributionControl.setPrefix(false);
    L.tileLayer(TILE_URL, { maxZoom: 12, attribution: `Tiles © ${ATTR}` }).addTo(map);
    L.control.zoom({ position: 'topright' }).addTo(map);
    L.control.scale({ imperial: true, metric: false, position: 'bottomleft' }).addTo(map);
    const overlay = new RadarOverlay();
    overlay.addTo(map);
    overlay.setCells(scenario.cells);
    overlayRef.current = overlay;
    layerRef.current.group = L.layerGroup().addTo(map);
    layerRef.current.ringGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    map.setView(scenario.region.center, scenario.region.zoom, { animate: false });

    // fixed reference rings — labels anchored at the northern edge of each ring
    const ringLabel = (mi, text, accent) => {
      const p = destPoint(venue.lat, venue.lng, 0, mi * MI_KM);
      L.marker([p.lat, p.lng], { interactive: false, opacity: 0 })
        .addTo(layerRef.current.ringGroup)
        .bindTooltip(text, { permanent: true, direction: 'center', className: `nw-ring-label${accent ? ' nw-ring-label-accent' : ''}` });
    };
    L.circle([venue.lat, venue.lng], { radius: 3 * MI_KM * 1000, color: '#94A3B8', weight: 1, dashArray: '3 4', fill: false, opacity: 0.5 })
      .addTo(layerRef.current.ringGroup);
    L.circle([venue.lat, venue.lng], { radius: 15 * MI_KM * 1000, color: '#94A3B8', weight: 1, dashArray: '3 4', fill: false, opacity: 0.5 })
      .addTo(layerRef.current.ringGroup);
    ringLabel(3, '3 MI', false);
    ringLabel(15, '15 MI', false);

    for (const ov of scenario.overlays || []) {
      const style = {
        field: { color: '#0284C7', weight: 1.5, fillColor: '#0284C7', fillOpacity: 0.18 },
        parking: { color: '#64748B', weight: 1, fillColor: '#94A3B8', fillOpacity: 0.14 },
        potential: { color: '#F59E0B', weight: 1.5, dashArray: '6 5', fillColor: '#F59E0B', fillOpacity: 0.07 },
      };
      if (ov.type === 'polygon') {
        L.polygon(ov.path, style[ov.className] || {}).addTo(layerRef.current.group).bindTooltip(ov.label, { sticky: true, className: 'nw-tip' });
      } else if (ov.type === 'polyline') {
        const road = ov.className === 'emerg'
          ? { color: '#10B981', weight: 2.5, dashArray: '2 6', opacity: 0.9 }
          : { color: '#334155', weight: 2.5, opacity: 0.75 };
        L.polyline(ov.path, road).addTo(layerRef.current.group).bindTooltip(ov.label, { sticky: true, className: 'nw-tip' });
      }
    }

    for (const a of scenario.assets || []) {
      L.marker([a.lat, a.lng], { icon: assetIcon(a.type) }).addTo(layerRef.current.group)
        .bindTooltip(`<b>${a.name}</b><br/>${a.desc}`, { direction: 'top', className: 'nw-tip' });
    }

    for (const s of scenario.strikes || []) {
      const d = haversineKm(venue, s) / MI_KM;
      const m = L.marker([s.lat, s.lng], { icon: boltIcon('old'), interactive: true, opacity: 0 }).addTo(layerRef.current.group);
      m.bindPopup(
        `<div style="font-family:'IBM Plex Mono',monospace;font-size:11px;line-height:1.6">
          <b>${s.type} ${s.ka > 0 ? '+' : ''}${s.ka} kA</b><br/>
          DETECTED ${formatTime(s.t)} · ${fmtClock(s.t)}<br/>
          ${d.toFixed(1)} MI ${compass(venue, s)} OF VENUE<br/>
          <span style="color:#94A3B8">SIMULATED OBSERVATION</span>
        </div>`,
        { className: 'nw-popup' }
      );
      layerRef.current.strikeMarkers.push({ marker: m, strike: s, state: '' });
    }
    paint(timeRef.current, modeRef.current);

    return () => {
      map.remove();
      mapRef.current = null;
      overlayRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // configurable threshold ring
  useEffect(() => {
    const rg = layerRef.current.ringGroup;
    if (!rg) return;
    if (layerRef.current.thresholdRing) rg.removeLayer(layerRef.current.thresholdRing);
    if (layerRef.current.thresholdLabel) rg.removeLayer(layerRef.current.thresholdLabel);
    const ring = L.circle([venue.lat, venue.lng], {
      radius: threshold * MI_KM * 1000,
      color: '#0284C7', weight: 2, dashArray: '8 6', fill: true, fillColor: '#0284C7', fillOpacity: 0.04, opacity: 0.9,
    }).addTo(rg);
    const p = destPoint(venue.lat, venue.lng, 0, threshold * MI_KM);
    const label = L.marker([p.lat, p.lng], { interactive: false, opacity: 0 }).addTo(rg);
    label.bindTooltip(`${threshold} MI · CONFIGURED SAFETY THRESHOLD`, { permanent: true, direction: 'top', className: 'nw-ring-label nw-ring-label-accent' });
    layerRef.current.thresholdRing = ring;
    layerRef.current.thresholdLabel = label;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threshold]);

  // flash the safety radius red while any strike is inside it, clearing 15 min
  // after the last in-radius detection or the projected passage
  useEffect(() => {
    const ring = layerRef.current.thresholdRing;
    if (!ring) return;
    ring.setStyle({
      color: flashOn ? '#EF4444' : '#0284C7',
      fillColor: flashOn ? '#EF4444' : '#0284C7',
      fillOpacity: flashOn ? 0.08 : 0.04,
      weight: flashOn ? 2.5 : 2,
    });
    if (ring._path) ring._path.classList.toggle('nw-ring-flash', flashOn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flashOn, threshold]);

  // animation loop
  useEffect(() => {
    let raf;
    let last = performance.now();
    let lastUi = 0;
    const loop = (now) => {
      const dt = (now - last) / 1000;
      last = now;
      if (playingRef.current) {
        let t = timeRef.current + dt * 3;
        if (t > MAX_T) t = MIN_T;
        timeRef.current = t;
        overlayRef.current?.setTime(t);
        overlayRef.current?.requestRedraw();
        paint(t, modeRef.current);
        if (now - lastUi > 120) { lastUi = now; setTime(Math.round(t)); }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paint]);

  const handleTimeChange = (t) => {
    timeRef.current = t;
    setTime(t);
    overlayRef.current?.setTime(t);
    overlayRef.current?.requestRedraw();
    paint(t, modeRef.current);
  };

  const jumpTo = (m) => {
    setMode(m);
    const t = m === 'historical' ? -45 : m === 'current' ? 0 : 25;
    setPlaying(m === 'forecast');
    // frame the relevant geography: strike corridor for history, venue for now/forecast
    mapRef.current?.setView(m === 'historical' ? [38.72, -95.18] : [38.94, -94.92], 10, { animate: true });
    handleTimeChange(t);
  };
  const pastStrikes = scenario.strikes.filter((s) => s.t <= time);
  const lastStrike = pastStrikes[pastStrikes.length - 1];
  const recentWithDist = pastStrikes
    .filter((s) => time - s.t <= 45)
    .map((s) => ({ ...s, d: haversineKm(venue, s) / MI_KM }));
  const nearestRecent = recentWithDist.length ? recentWithDist.reduce((a, b) => (b.d < a.d ? b : a)) : null;
  const inWindow = pastStrikes.filter((s) => time - s.t <= 30).length;

  return (
    <div data-testid="sporting-demo-map" className="relative w-full h-full overflow-hidden bg-[#0B1220] rounded-xl border border-[#1E293B] shadow-2xl">
      <div ref={elRef} className="absolute inset-0 z-0" />

      {/* plaque + mode tabs */}
      <div className="absolute top-4 left-3 right-14 sm:right-auto z-10 sm:max-w-[400px]">
        <div className="bg-[#0B1220]/95 backdrop-blur border border-[#2E3B4E] rounded-lg px-4 py-3 pointer-events-none">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#0284C7] animate-pulse" />
            <span className="font-mono-wx text-[9px] tracking-[0.22em] text-[#7DD3FC]">SIMULATED DATA · ILLUSTRATIVE · FICTIONAL VENUE</span>
          </div>
          <div data-testid="scenario-title" className="mt-1.5 text-white text-sm font-semibold leading-snug">{scenario.title}</div>
        </div>
        <div data-testid="sporting-mode-tabs" className="mt-2 flex gap-1.5">
          {[['historical', History, 'HISTORICAL'], ['current', Radio, 'CURRENT'], ['forecast', TrendingUp, 'FORECAST']].map(([m, Icon, label]) => (
            <button
              key={m}
              data-testid={`sporting-mode-${m}`}
              onClick={() => jumpTo(m)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded font-mono-wx text-[9px] tracking-[0.16em] border transition-colors ${
                mode === m ? 'bg-[#0284C7] border-[#0284C7] text-white' : 'bg-[#0B1220]/90 border-[#2E3B4E] text-slate-400 hover:text-white'
              }`}
            >
              <Icon size={11} />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* status banner */}
      <div className="absolute z-10 pointer-events-none left-3 right-3 top-[150px] sm:left-1/2 sm:right-auto sm:top-4 sm:-translate-x-1/2">
        <div data-testid="event-status-banner" className={`bg-[#0B1220]/95 backdrop-blur border ${toneBorder[status.tone]} rounded-lg px-4 py-2.5 sm:px-5 text-center sm:min-w-[300px]`}>
          <div className={`font-mono-wx text-sm font-semibold tracking-[0.14em] ${toneText[status.tone]} flex items-center justify-center gap-2`}>
            {status.tone === 'bad' && <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />}
            {status.code}
          </div>
          <div data-testid="event-status-detail" className="font-mono-wx text-[9px] tracking-[0.1em] text-slate-400 mt-1">{status.detail}</div>
        </div>
      </div>

      {/* EVENT SAFETY OVERVIEW */}
      <div data-testid="safety-overview" className={`${sheet === 'overview' ? 'block' : 'hidden'} md:block absolute z-20 bg-[#0B1220]/95 backdrop-blur border border-[#2E3B4E] rounded-lg overflow-hidden pointer-events-none inset-x-3 bottom-32 max-h-[34svh] overflow-y-auto md:inset-x-auto md:left-auto md:bottom-auto md:top-4 md:right-16 md:w-[280px] md:max-h-none`}>
        <div className="px-4 py-2.5 border-b border-[#2E3B4E] font-mono-wx text-[9px] tracking-[0.22em] text-slate-300">EVENT SAFETY OVERVIEW</div>
        <div className="px-4 py-3 space-y-2.5">
          {[
            ['EVENT STATUS', status.code, status.tone],
            ['NEAREST DETECTED STRIKE (45 MIN)', nearestRecent ? `${nearestRecent.d.toFixed(1)} MI ${compass(venue, nearestRecent)}` : 'NONE IN WINDOW', undefined],
            ['TIME SINCE LAST DETECTED', lastStrike ? `${time - lastStrike.t} MIN` : 'N/A', undefined],
            ['STRIKES, LAST 30 MIN', String(inWindow), undefined],
            ['CONFIGURED THRESHOLD', `${threshold} MI`, undefined],
            ['PROTOCOL HOLD', `${hold} MIN`, undefined],
            ['PROJECTED THRESHOLD ENTRY', entryT !== null ? `~${formatTime(entryT)} · OUTLOOK` : 'NONE IN WINDOW', entryT !== null && entryT > time ? 'warn' : undefined],
            ['RADIUS STATE', flashOn ? 'ACTIVE · FLASHING RED' : 'CLEAR', flashOn ? 'bad' : 'ok'],
            ['FORECAST SCENARIO', scenario.forecastNote(time), time >= 0 ? 'warn' : undefined],
            ['DATA TIME', `${fmtClock(time)} · SIMULATED`, undefined],
          ].map(([k, v, tone]) => (
            <div key={k} className="flex justify-between gap-4 items-baseline">
              <span className="font-mono-wx text-[8px] tracking-[0.16em] text-slate-500 shrink-0">{k}</span>
              <span className={`font-mono-wx text-[10px] text-right ${toneClass[tone] || 'text-slate-200'}`}>{v}</span>
            </div>
          ))}
        </div>
        <div className="px-4 py-2 border-t border-[#2E3B4E] font-mono-wx text-[8px] tracking-[0.06em] text-slate-500 leading-relaxed">
          Situational awareness only. Does not replace trained personnel, official guidance, or organizational emergency procedures.
        </div>
      </div>

      {/* protocol controls */}
      <div data-testid="protocol-controls" className={`${sheet === 'protocol' ? 'block' : 'hidden'} md:block absolute z-10 bg-[#0B1220]/95 backdrop-blur border border-[#2E3B4E] rounded-lg px-4 py-3 inset-x-3 bottom-32 w-auto md:inset-x-auto md:left-4 md:bottom-24 md:w-[250px]`}>
        <div className="font-mono-wx text-[9px] tracking-[0.22em] text-slate-300 mb-3">SAFETY PROTOCOL · CONFIGURABLE</div>
        <div className="flex justify-between items-baseline mb-1">
          <span className="font-mono-wx text-[8px] tracking-[0.16em] text-slate-500">PROXIMITY THRESHOLD</span>
          <span data-testid="threshold-value" className="font-mono-wx text-[11px] text-[#7DD3FC]">{threshold} MI</span>
        </div>
        <input
          data-testid="threshold-slider"
          type="range" min={4} max={15} step={1} value={threshold}
          onChange={(e) => setThreshold(Number(e.target.value))}
          aria-label="Lightning proximity threshold in miles"
          className="nw-range relative w-full"
        />
        <div className="flex justify-between items-baseline mt-2 mb-1">
          <span className="font-mono-wx text-[8px] tracking-[0.16em] text-slate-500">PROTOCOL HOLD</span>
        </div>
        <div className="flex gap-1.5">
          {[15, 30, 45].map((h) => (
            <button
              key={h}
              data-testid={`hold-${h}`}
              onClick={() => setHold(h)}
              className={`flex-1 py-1 rounded font-mono-wx text-[10px] border transition-colors ${hold === h ? 'bg-[#0284C7] border-[#0284C7] text-white' : 'border-[#2E3B4E] text-slate-400 hover:text-white'}`}
            >
              {h} MIN
            </button>
          ))}
        </div>
        <p className="mt-3 font-mono-wx text-[8px] tracking-[0.04em] text-slate-500 leading-relaxed">
          Thresholds and return-to-play procedures vary by organization and governing policy.
        </p>
      </div>

      {/* mobile panel toggles */}
      <div className="absolute left-3 bottom-20 z-10 flex gap-2 md:hidden">
        <button
          data-testid="toggle-overview"
          onClick={() => setSheet((s) => (s === 'overview' ? null : 'overview'))}
          className={`px-3 py-2 rounded border font-mono-wx text-[9px] tracking-[0.16em] transition-colors ${sheet === 'overview' ? 'bg-[#0284C7] border-[#0284C7] text-white' : 'bg-[#0B1220]/90 border-[#2E3B4E] text-slate-300'}`}
        >
          OVERVIEW
        </button>
        <button
          data-testid="toggle-protocol"
          onClick={() => setSheet((s) => (s === 'protocol' ? null : 'protocol'))}
          className={`px-3 py-2 rounded border font-mono-wx text-[9px] tracking-[0.16em] transition-colors ${sheet === 'protocol' ? 'bg-[#0284C7] border-[#0284C7] text-white' : 'bg-[#0B1220]/90 border-[#2E3B4E] text-slate-300'}`}
        >
          PROTOCOL
        </button>
      </div>

      {/* legend */}
      <div className="absolute right-4 bottom-24 z-10 pointer-events-none hidden sm:block">
        <div className="bg-[#0B1220]/95 backdrop-blur border border-[#2E3B4E] rounded-lg px-3 py-2.5 space-y-2">
          <div>
            <div className="font-mono-wx text-[8px] tracking-[0.2em] text-slate-400 mb-1.5">REFLECTIVITY dBZ</div>
            <div className="flex items-end gap-1">
              {LEGEND.map(([z, c]) => (
                <div key={z} className="flex flex-col items-center gap-0.5">
                  <span className="w-4 h-2.5 rounded-[2px]" style={{ background: c }} />
                  <span className="font-mono-wx text-[8px] text-slate-400">{z}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="border-t border-[#2E3B4E] pt-2">
            <div className="font-mono-wx text-[8px] tracking-[0.2em] text-slate-400 mb-1">DETECTED STRIKES · AGE</div>
            <div className="space-y-0.5">
              {[['#FDE047', '≤ 10 MIN'], ['#D97706', '≤ 30 MIN'], ['#64748B', 'OLDER']].map(([c, l]) => (
                <div key={l} className="flex items-center gap-2">
                  <svg viewBox="0 0 24 24" width="9" height="9"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" fill={c} /></svg>
                  <span className="font-mono-wx text-[8px] text-slate-400">{l}</span>
                </div>
              ))}
            </div>
            <div className="font-mono-wx text-[7px] text-slate-600 mt-1.5 tracking-wide">RADAR REFLECTIVITY IS NOT A DIRECT LIGHTNING MEASUREMENT</div>
          </div>
        </div>
      </div>

      {/* timeline */}
      <div className="absolute bottom-0 inset-x-0 z-10">
        <TimelineBar time={time} onTimeChange={handleTimeChange} playing={playing} onTogglePlay={() => setPlaying((p) => !p)} min={MIN_T} max={MAX_T} />
      </div>
    </div>
  );
}
