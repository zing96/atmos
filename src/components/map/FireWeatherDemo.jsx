import { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { X, Shield, ChevronUp, ChevronDown } from 'lucide-react';
import { haversineKm, destPoint, pointInPolygon } from '../../lib/radar';
import { fireWindAt } from '../../data/scenarios';
import TimelineBar, { formatTime } from './TimelineBar';

const TILE_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}';
const ATTR = 'Esri, USGS, NOAA, NGA';
const MIN_T = -60;
const MAX_T = 120;
const MI_KM = 1.60934;
const NOW_UTC_MIN = 21 * 60 + 40;

const fmtClock = (t) => {
  const m = ((NOW_UTC_MIN + t) % 1440 + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')} UTC`;
};

const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const compass16 = (deg) => DIRS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
const bearingTo = (a, b) => {
  const la1 = a.lat * Math.PI / 180, la2 = b.lat * Math.PI / 180, dlo = (b.lng - a.lng) * Math.PI / 180;
  const y = Math.sin(dlo) * Math.cos(la2);
  const x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dlo);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
};
const fmtWind = (w) => `${String(Math.round(w.dir)).padStart(3, '0')}° ${compass16(w.dir)} AT ${w.speed} MPH G${w.gust}`;

const GLYPHS = {
  crew: '<circle cx="9" cy="7" r="2.6"/><path d="M3.5 19c0-3.2 2.4-5.4 5.5-5.4s5.5 2.2 5.5 5.4"/><path d="M16 4.5v5M18.5 7h-5"/>',
  staging: '<path d="M4 20 12 5l8 15z"/><path d="M12 12v8"/>',
  helibase: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 8v8M15 8v8M9 12h6"/>',
  station: '<path d="M4 21V8l8-5 8 5v13"/><path d="M12 12l-2.5 4h5L12 20" fill="currentColor"/>',
  community: '<path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/>',
};
const unitIcon = (type, selected) =>
  L.divIcon({
    className: '',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<div class="nw-asset${selected ? ' sel' : ''}"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${GLYPHS[type] || GLYPHS.crew}</svg></div>`,
  });
const flameIcon = () =>
  L.divIcon({
    className: '',
    iconSize: [14, 14],
    iconAnchor: [7, 7],
    html: '<div class="nw-flame"><svg viewBox="0 0 24 24" width="13" height="13"><path d="M12 2c1.5 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.6 2-5 .3 1.4 1 2.2 2 2.6C10.5 7 11 4.5 12 2z" fill="#EF4444" stroke="#7F1D1D" stroke-width="1"/></svg></div>',
  });
const windIcon = (dir, speed) =>
  L.divIcon({
    className: '',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    html: `<div class="nw-windvec"><div class="nw-windvec-arrow" style="transform:rotate(${Math.round((dir + 180) % 360)}deg)"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 3v16M12 3l-4 5M12 3l4 5" fill="none" stroke="#0F172A" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 3v16M12 3l-4 5M12 3l4 5" fill="none" stroke="#fff" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/></svg></div><span class="nw-windspd">${speed}</span></div>`,
  });

// distance (mi) from point to polygon edge samples; 0 if inside
function distToPerimMi(lat, lng, poly) {
  if (pointInPolygon(lat, lng, poly)) return 0;
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    for (let f = 0; f <= 1; f += 0.25) {
      const p = { lat: a[0] + (b[0] - a[0]) * f, lng: a[1] + (b[1] - a[1]) * f };
      best = Math.min(best, haversineKm({ lat, lng }, p));
    }
  }
  return best / MI_KM;
}

function unitStatus(u, t, fire) {
  const wNow = fireWindAt(t);
  const wFut = fireWindAt(Math.min(t + 60, MAX_T));
  const b = bearingTo(fire.center, u);
  const aNow = Math.cos(((b - (wNow.dir + 180) % 360) * Math.PI) / 180);
  const aFut = Math.cos(((b - (wFut.dir + 180) % 360) * Math.PI) / 180);
  const dist = distToPerimMi(u.lat, u.lng, fire.perimNow);
  if (dist < 0.35) return { code: 'WITHDRAWAL REVIEW', tone: 'bad', note: 'Unit is immediately adjacent to the active perimeter. Incident command review advised.' };
  if (aFut > 0.65 && aNow <= 0.5 && dist < 1.2) return { code: 'RELOCATION CONSIDERATION', tone: 'bad', note: 'Forecast conditions place this unit near the projected scenario envelope. Review relocation and withdrawal options with incident command.' };
  if (aFut > 0.65 && aNow <= 0.5 && dist < 3.5) return { code: 'EXPOSURE INCREASING', tone: 'warn', note: 'Forecast wind shift may increase exposure at this location. Review crew positioning and escape routes.' };
  if (aNow > 0.65 && dist < 2) return { code: 'POSITION REVIEW', tone: 'warn', note: 'Unit is downwind of the active head under current winds. Review positioning.' };
  return { code: 'MONITORING', tone: 'ok', note: 'No material exposure indicated under current or forecast winds.' };
}

// illustrative spread scenario envelope — uncertainty cone, not a prediction
function spreadEnvelope(fire, t) {
  const w = fireWindAt(Math.min(t + 30, MAX_T));
  const down = (w.dir + 180) % 360;
  const head = { lat: fire.head[0], lng: fire.head[1] };
  const lenKm = 1.1 + w.speed * 0.085;
  const half = 26;
  const l = destPoint(head.lat, head.lng, down - half, lenKm * 0.92);
  const c = destPoint(head.lat, head.lng, down, lenKm);
  const r = destPoint(head.lat, head.lng, down + half, lenKm * 0.92);
  const lw = destPoint(c.lat, c.lng, down - 90, lenKm * 0.28);
  const rw = destPoint(c.lat, c.lng, down + 90, lenKm * 0.28);
  return [[head.lat, head.lng], [l.lat, l.lng], [lw.lat, lw.lng], [rw.lat, rw.lng], [r.lat, r.lng]];
}

function smokePolygon(fire, t) {
  const w = fireWindAt(t);
  const down = (w.dir + 180) % 360;
  const head = { lat: fire.head[0], lng: fire.head[1] };
  const far = destPoint(head.lat, head.lng, down, 9);
  const a = destPoint(head.lat, head.lng, down - 90, 0.7);
  const b = destPoint(head.lat, head.lng, down + 90, 0.7);
  const c = destPoint(far.lat, far.lng, down + 90, 2.4);
  const d = destPoint(far.lat, far.lng, down - 90, 2.4);
  return [[a.lat, a.lng], [b.lat, b.lng], [c.lat, c.lng], [d.lat, d.lng]];
}

const toneClass = { ok: 'text-emerald-400', warn: 'text-amber-400', bad: 'text-red-400' };

export default function FireWeatherDemo({ scenario }) {
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef({ group: null, contextual: null, windMarkers: [], envelope: null, smoke: null, unitMarkers: new Map() });
  const timeRef = useRef(0);
  const playingRef = useRef(false);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState('delta');
  const [safetyView, setSafetyView] = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(false);

  playingRef.current = playing;
  const fire = scenario.fire;

  const paintWind = useCallback((t) => {
    const w = fireWindAt(t);
    for (const wm of layerRef.current.windMarkers) {
      const bucket = `${Math.round(w.dir / 4)}:${w.speed}`;
      if (wm.bucket !== bucket) {
        wm.bucket = bucket;
        wm.marker.setIcon(windIcon(w.dir, w.speed));
      }
    }
    layerRef.current.envelope?.setLatLngs(spreadEnvelope(fire, t));
    layerRef.current.smoke?.setLatLngs(smokePolygon(fire, t));
  }, [fire]);

  useEffect(() => {
    if (mapRef.current) return;
    const map = L.map(elRef.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false, keyboard: false });
    map.attributionControl.setPrefix(false);
    L.tileLayer(TILE_URL, { maxZoom: 13, attribution: `Tiles © ${ATTR}` }).addTo(map);
    L.control.zoom({ position: 'topright' }).addTo(map);
    L.control.scale({ imperial: true, metric: false, position: 'bottomleft' }).addTo(map);
    layerRef.current.group = L.layerGroup().addTo(map);
    layerRef.current.contextual = L.layerGroup().addTo(map);
    mapRef.current = map;
    map.setView(scenario.region.center, scenario.region.zoom, { animate: false });
    map.on('click', () => setSelected(null));
    const g = layerRef.current.group;
    const cx = layerRef.current.contextual;

    // smoke plume (contextual, updated per tick)
    layerRef.current.smoke = L.polygon(smokePolygon(fire, 0), { color: '#64748B', weight: 0, fillColor: '#64748B', fillOpacity: 0.13, interactive: false }).addTo(cx);

    // perimeters
    L.polygon(fire.perimNow, { color: '#DC2626', weight: 2.5, fillColor: '#EF4444', fillOpacity: 0.22 })
      .addTo(g).bindTooltip('ACTIVE PERIMETER, NOW · SIMULATED', { sticky: true, className: 'nw-tip' });
    L.polygon(fire.perimPast, { color: '#F59E0B', weight: 1.5, dashArray: '5 4', fillColor: '#F59E0B', fillOpacity: 0.1 })
      .addTo(cx).bindTooltip('OBSERVED PERIMETER T-60 · SIMULATED', { sticky: true, className: 'nw-tip' });

    // projected scenario envelope
    layerRef.current.envelope = L.polygon(spreadEnvelope(fire, 0), { color: '#D97706', weight: 2, dashArray: '9 6', fillColor: '#F59E0B', fillOpacity: 0.09 })
      .addTo(g).bindTooltip('ILLUSTRATIVE SPREAD SCENARIO, NEXT ~60 MIN · UNCERTAINTY ENVELOPE, NOT A PREDICTION', { sticky: true, className: 'nw-tip' });

    // active fire fronts
    for (const f of fire.fronts) L.marker(f, { icon: flameIcon(), interactive: false }).addTo(g);

    // escape + evacuation routes
    for (const r of fire.escapeRoutes) {
      L.polyline(r.path, { color: '#10B981', weight: 2.5, dashArray: '2 6', opacity: 0.95 }).addTo(g)
        .bindTooltip(r.label.toUpperCase(), { sticky: true, className: 'nw-tip' });
    }
    L.polyline(fire.evacRoute.path, { color: '#0D9488', weight: 4, opacity: 0.85 }).addTo(cx)
      .bindTooltip(fire.evacRoute.label.toUpperCase(), { sticky: true, className: 'nw-tip' });

    // community + station (contextual)
    L.marker([fire.community.lat, fire.community.lng], { icon: unitIcon('community', false) }).addTo(cx)
      .bindTooltip(fire.community.name.toUpperCase(), { direction: 'top', className: 'nw-tip' });
    L.marker([fire.station.lat, fire.station.lng], { icon: unitIcon('station', false) }).addTo(cx)
      .bindTooltip(fire.station.name.toUpperCase(), { direction: 'top', className: 'nw-tip' });

    // units
    for (const u of fire.units) {
      const m = L.marker([u.lat, u.lng], { icon: unitIcon(u.type, false) }).addTo(g);
      m.on('click', (e) => { L.DomEvent.stopPropagation(e); setSelected(u.id); });
      m.bindTooltip(u.name.toUpperCase(), { direction: 'top', className: 'nw-tip' });
      layerRef.current.unitMarkers.set(u.id, m);
    }

    // wind vectors
    for (const p of fire.windPoints) {
      const m = L.marker(p, { icon: windIcon(220, 12), interactive: false }).addTo(g);
      layerRef.current.windMarkers.push({ marker: m, bucket: '' });
    }
    paintWind(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // safety view: hide contextual layers
  useEffect(() => {
    const map = mapRef.current;
    const cx = layerRef.current.contextual;
    if (!map || !cx) return;
    if (safetyView) map.removeLayer(cx);
    else cx.addTo(map);
  }, [safetyView]);

  // selection styling
  useEffect(() => {
    for (const [id, m] of layerRef.current.unitMarkers) {
      const u = fire.units.find((x) => x.id === id);
      m.setIcon(unitIcon(u.type, selected === id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  // animation loop
  useEffect(() => {
    let raf;
    let last = performance.now();
    let lastUi = 0;
    const loop = (now) => {
      const dt = (now - last) / 1000;
      last = now;
      if (playingRef.current) {
        let t = timeRef.current + dt * 4;
        if (t > MAX_T) t = MIN_T;
        timeRef.current = t;
        paintWind(t);
        if (now - lastUi > 150) { lastUi = now; setTime(Math.round(t)); }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [paintWind]);

  const handleTimeChange = (t) => {
    timeRef.current = t;
    setTime(t);
    paintWind(t);
  };

  const w = fireWindAt(time);
  const wFut = fireWindAt(Math.min(time + 60, MAX_T));
  const unit = fire.units.find((u) => u.id === selected);
  const unitStat = unit ? unitStatus(unit, time, fire) : null;
  const shifting = w.dir !== wFut.dir || wFut.speed - w.speed >= 8;
  const alertOn = time >= -10 && time <= 100;
  const confidence = time < 0 ? 'OBSERVED' : time < 45 ? 'MODERATE, SIMULATED' : 'MODERATE TO LOW; SHIFT TIMING UNCERTAIN · SIMULATED';

  return (
    <div data-testid="fire-demo-map" className="relative w-full h-full overflow-hidden bg-[#0B1220] rounded-xl border border-[#1E293B] shadow-2xl">
      <div ref={elRef} className="absolute inset-0 z-0" />

      {/* plaque */}
      <div className="absolute top-4 left-3 right-14 sm:right-auto z-10 max-w-[290px] pointer-events-none">
        <div className="bg-[#0B1220]/95 backdrop-blur border border-[#2E3B4E] rounded-lg px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#0284C7] animate-pulse" />
            <span className="font-mono-wx text-[9px] tracking-[0.22em] text-[#7DD3FC]">ILLUSTRATIVE SIMULATED DATA · FICTIONAL INCIDENT</span>
          </div>
          <div data-testid="scenario-title" className="mt-1.5 text-white text-sm font-semibold leading-snug">{scenario.title}</div>
          <div className="mt-1 font-mono-wx text-[9px] text-slate-400 tracking-wider">NO ACTIVE PRECIP; FIRE WEATHER IS WIND AND TERRAIN DRIVEN</div>
        </div>
      </div>

      {/* wind shift alert */}
      {alertOn && (
        <div className="absolute z-10 pointer-events-none left-3 right-3 top-[150px] sm:left-1/2 sm:right-auto sm:top-4 sm:-translate-x-1/2">
          <div data-testid="wind-shift-alert" className="bg-[#0B1220]/95 backdrop-blur border border-amber-500/70 rounded-lg px-4 py-2.5 sm:px-5 text-center sm:min-w-[340px]">
            <div className="font-mono-wx text-sm font-semibold tracking-[0.14em] text-amber-400 flex items-center justify-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              WIND SHIFT DEVELOPING
            </div>
            <div className="font-mono-wx text-[9px] tracking-[0.06em] text-slate-300 mt-1 leading-relaxed">
              DIRECTION SW → NE · SUSTAINED 12 → 25 MPH · GUSTS INCREASING · WINDOW T+45 TO T+75 MIN<br />
              AFFECTED AREA: SOUTHERN FLANK &amp; VALLEY APPROACHES<br />
              REVIEW CREW PLACEMENT, ESCAPE ROUTES, STAGING · CONFIDENCE: {confidence}
            </div>
            <div className="font-mono-wx text-[8px] text-slate-500 mt-1 tracking-wider">{fmtClock(time)} · NOT A GUARANTEED EVENT</div>
          </div>
        </div>
      )}

      {/* safety view toggle */}
      <button
        data-testid="safety-view-toggle"
        onClick={() => setSafetyView((v) => !v)}
        className={`absolute z-10 left-3 bottom-20 sm:left-auto sm:bottom-auto sm:top-4 sm:right-16 inline-flex items-center gap-2 px-3 py-2 rounded border font-mono-wx text-[9px] tracking-[0.16em] transition-colors ${
          safetyView ? 'bg-[#0284C7] border-[#0284C7] text-white' : 'bg-[#0B1220]/90 border-[#2E3B4E] text-slate-300 hover:text-white'
        }`}
      >
        <Shield size={11} />
        FIREFIGHTER SAFETY VIEW {safetyView ? 'ON' : 'OFF'}
      </button>

      {/* HUD */}
      <div data-testid="fire-hud" className="absolute left-4 bottom-24 z-10 pointer-events-none hidden md:block">
        <div className="bg-[#0B1220]/95 backdrop-blur border border-[#2E3B4E] rounded-lg px-4 py-3 space-y-1.5">
          {[
            [`WIND · ${w.label}`, fmtWind(w), time >= 45 && time < 75 ? 'warn' : undefined],
            ['FORECAST +60 MIN', fmtWind(wFut), shifting ? 'warn' : undefined],
            ['PERIMETER', 'AS OF T-5 MIN, SIMULATED', undefined],
            ['SINCE T-60', 'GROWTH ALONG NE HEAD, ILLUSTRATIVE', undefined],
            ['DATA TIME', `${fmtClock(time)} · SIMULATED`, undefined],
          ].map(([k, v, tone]) => (
            <div key={k} className="flex justify-between gap-8">
              <span className="font-mono-wx text-[9px] tracking-[0.16em] text-slate-400">{k}</span>
              <span className={`font-mono-wx text-[10px] ${toneClass[tone] || 'text-slate-100'}`}>{v}</span>
            </div>
          ))}
        </div>
      </div>

      {/* legend */}
      <div className="absolute right-4 bottom-24 z-10 pointer-events-none hidden sm:block">
        <div className="bg-[#0B1220]/95 backdrop-blur border border-[#2E3B4E] rounded-lg px-3 py-2.5 space-y-1.5">
          <div className="font-mono-wx text-[8px] tracking-[0.2em] text-slate-400 mb-1">LEGEND</div>
          {[
            ['#EF4444', 'ACTIVE PERIMETER (OBS)'],
            ['#F59E0B', 'PERIMETER T-60 (OBS)'],
            ['#D97706', 'SPREAD SCENARIO ENVELOPE'],
            ['#10B981', 'ESCAPE ROUTE'],
            ['#0D9488', 'EVACUATION ROUTE'],
          ].map(([c, l]) => (
            <div key={l} className="flex items-center gap-2">
              <span className="w-4 h-1.5 rounded-[2px]" style={{ background: c }} />
              <span className="font-mono-wx text-[8px] text-slate-400">{l}</span>
            </div>
          ))}
          <div className="flex items-center gap-2">
            <svg viewBox="0 0 24 24" width="10" height="10"><path d="M12 3v16M12 3l-4 5M12 3l4 5" fill="none" stroke="#E2E8F0" stroke-width="2.4" stroke-linecap="round" /></svg>
            <span className="font-mono-wx text-[8px] text-slate-400">WIND VECTOR (MPH)</span>
          </div>
          <div className="font-mono-wx text-[7px] text-slate-600 mt-1 tracking-wide leading-relaxed max-w-[170px]">
            FIRE BEHAVIOR DEPENDS ON FUEL, TERRAIN, HUMIDITY &amp; WEATHER. ENVELOPES ARE SCENARIOS, NOT PREDICTIONS.
          </div>
        </div>
      </div>

      {/* operational exposure panel */}
      {unit && unitStat && (
        <div data-testid="exposure-panel" className="absolute z-20 bg-[#0B1220]/95 backdrop-blur border border-[#2E3B4E] rounded-lg overflow-hidden inset-x-3 bottom-24 max-h-[32svh] overflow-y-auto sm:inset-x-auto sm:left-auto sm:bottom-auto sm:top-32 sm:right-16 sm:w-[310px] sm:max-h-none">
          <div className="px-4 py-3 border-b border-[#2E3B4E] flex items-start justify-between gap-3">
            <div>
              <div className="font-mono-wx text-[8px] tracking-[0.22em] text-slate-500">OPERATIONAL EXPOSURE</div>
              <div data-testid="exposure-unit-name" className="text-white text-sm font-semibold leading-tight mt-0.5">{unit.name}</div>
            </div>
            <div className="flex items-center gap-3 mt-0.5">
              <button
                data-testid="exposure-collapse"
                onClick={() => setPanelCollapsed((c) => !c)}
                aria-label={panelCollapsed ? 'Expand panel' : 'Collapse panel'}
                className="sm:hidden text-slate-400 hover:text-white transition-colors"
              >
                {panelCollapsed ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              <button data-testid="exposure-close" onClick={() => setSelected(null)} className="text-slate-400 hover:text-white transition-colors">
                <X size={14} />
              </button>
            </div>
          </div>
          <div className={`px-4 py-3 space-y-2 ${panelCollapsed ? 'hidden' : ''}`}>
            <div className="flex justify-between items-baseline">
              <span className="font-mono-wx text-[8px] tracking-[0.16em] text-slate-500">STATUS</span>
              <span data-testid="exposure-status" className={`font-mono-wx text-[11px] font-semibold ${toneClass[unitStat.tone]}`}>{unitStat.code}</span>
            </div>
            {[
              ['CURRENT WIND', fmtWind(w)],
              ['FORECAST +60 MIN', fmtWind(wFut)],
              ['DIST TO ACTIVE PERIMETER', `${distToPerimMi(unit.lat, unit.lng, fire.perimNow).toFixed(1)} MI`],
              ['EXPOSURE DIRECTION', `${compass16(bearingTo(fire.center, unit))} OF FIRE HEAD`],
              ['FORECAST CHANGE WINDOW', 'SHIFT EXPECTED T+45 TO T+75, SIMULATED'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 items-baseline">
                <span className="font-mono-wx text-[8px] tracking-[0.16em] text-slate-500 shrink-0">{k}</span>
                <span className="font-mono-wx text-[10px] text-slate-200 text-right">{v}</span>
              </div>
            ))}
            <p className="font-mono-wx text-[9px] leading-relaxed text-slate-400 border-t border-[#2E3B4E] pt-2">{unitStat.note}</p>
            {/* conditions comparison */}
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              {[0, 30, 60].map((dt) => {
                const t2 = Math.min(time + dt, MAX_T);
                const w2 = fireWindAt(t2);
                const s2 = unitStatus(unit, t2, fire);
                return (
                  <div key={dt} data-testid={`exposure-compare-${dt}`} className="border border-[#2E3B4E] rounded px-2 py-1.5">
                    <div className="font-mono-wx text-[7px] tracking-[0.14em] text-slate-500">{dt === 0 ? 'NOW' : `T+${dt}`}</div>
                    <div className="font-mono-wx text-[9px] text-slate-200 mt-0.5">{compass16(w2.dir)} {w2.speed} G{w2.gust}</div>
                    <div className={`font-mono-wx text-[7px] mt-0.5 leading-tight ${toneClass[s2.tone]}`}>{s2.code}</div>
                  </div>
                );
              })}
            </div>
            <p className="font-mono-wx text-[7px] text-slate-600 leading-relaxed">
              Decision support only. This interface does not order crews, authorize withdrawal, or replace incident command judgment.
            </p>
          </div>
        </div>
      )}

      {/* timeline */}
      <div className="absolute bottom-0 inset-x-0 z-10">
        <TimelineBar time={time} onTimeChange={handleTimeChange} playing={playing} onTogglePlay={() => setPlaying((p) => !p)} min={MIN_T} max={MAX_T} />
      </div>
    </div>
  );
}
