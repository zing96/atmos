import { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { X, Crosshair, ChevronUp, ChevronDown } from 'lucide-react';
import { RadarOverlay } from '../../lib/RadarOverlay';
import {
  fieldAt, pointAlong, routeLengthKm, dbzLabel, allBlobsAtTime, computeDetour,
} from '../../lib/radar';
import { scenarioContext, vehiclePosition } from '../../data/scenarios';
import TimelineBar, { formatTime } from './TimelineBar';

const TILE_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}';
const ATTR = 'Esri, USGS, NOAA, NGA';
const MIN_T = -60;
const MAX_T = 90;

const GLYPHS = {
  depot: '<path d="M3 21V9l9-6 9 6v12"/><path d="M7 21v-6h10v6"/><path d="M7 17h10"/>',
  site: '<path d="M4 20h16"/><path d="M6 20V8l6-4 6 4v12"/><path d="M10 20v-5h4v5"/>',
  substation: '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z"/>',
  wind: '<path d="M12 12v9"/><path d="M12 12 5 8"/><path d="M12 12l7-4"/><path d="M12 12l1 7"/>',
  property: '<path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/>',
  hospital: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 8v8M8 12h8"/>',
  water: '<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/>',
  dispatch: '<circle cx="12" cy="12" r="2"/><path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.8 4.8a10.3 10.3 0 0 0 0 14.4M19.2 4.8a10.3 10.3 0 0 1 0 14.4"/>',
  facility: '<rect x="5" y="7" width="14" height="13"/><path d="M9 7V4h6v3"/><path d="M9 12h6M9 16h6"/>',
};

function assetIcon(type, selected) {
  const g = GLYPHS[type] || GLYPHS.facility;
  return L.divIcon({
    className: '',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<div class="nw-asset${selected ? ' sel' : ''}"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${g}</svg></div>`,
  });
}

function vehicleIcon(bearing, selected) {
  return L.divIcon({
    className: '',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `<div class="nw-veh${selected ? ' sel' : ''}" style="transform:rotate(${Math.round(bearing)}deg)"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 2 L19 21 L12 16.5 L5 21 Z" fill="${selected ? '#0284C7' : '#0F172A'}" stroke="#fff" stroke-width="1.6"/></svg></div>`,
  });
}

const strikeIcon = () =>
  L.divIcon({
    className: '',
    iconSize: [12, 12],
    iconAnchor: [6, 6],
    html: '<div class="nw-strike"><svg viewBox="0 0 24 24" width="11" height="11"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" fill="#FBBF24" stroke="#92400E" stroke-width="1"/></svg></div>',
  });

const LEGEND = [[20, '#00C800'], [30, '#008C00'], [35, '#FFFF00'], [45, '#FF9000'], [55, '#FF0000'], [65, '#FF00FF']];

const toneClass = { ok: 'text-emerald-400', warn: 'text-amber-400', bad: 'text-red-400' };

export default function DemoMap({ scenario, mode = 'full' }) {
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const overlayRef = useRef(null);
  const layerRef = useRef({ group: null, assetMarkers: new Map(), vehicleMarkers: new Map(), routeSegs: [], strikeMarkers: [] });
  const timeRef = useRef(0);
  const playingRef = useRef(true);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [selected, setSelected] = useState(null);
  const [alt, setAlt] = useState(null);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const altLineRef = useRef(null);

  playingRef.current = playing;
  const isHero = mode === 'hero';

  const paintDynamic = useCallback((t) => {
    const sc = mapRef.current ? overlayRef.current : null;
    if (!sc) return;
    const L_ = layerRef.current;
    // vehicles
    if (scenario.vehicles?.length) {
      const blobs = allBlobsAtTime(scenario.cells, t);
      for (const v of scenario.vehicles) {
        const m = L_.vehicleMarkers.get(v.id);
        const pos = vehiclePosition(scenario, v, t);
        if (!m) continue;
        if (!pos) { m.setOpacity(0); continue; }
        m.setOpacity(1);
        m.setLatLng([pos.lat, pos.lng]);
        const brg = Math.round(pos.bearing / 4);
        const sel = selected?.id === v.id;
        if (m._lastBrg !== brg || m._lastSel !== sel) {
          m._lastBrg = brg;
          m._lastSel = sel;
          m.setIcon(vehicleIcon(pos.bearing, sel));
        }
      }
      // route segment exposure colors
      for (const seg of L_.routeSegs) {
        const z = fieldAt(blobs, seg.mid.lat, seg.mid.lng);
        const dimmed = selected && selected.routeId && selected.routeId !== seg.routeId;
        seg.line.setStyle({
          color: z >= 45 ? '#EF4444' : z >= 30 ? '#F59E0B' : '#0284C7',
          opacity: dimmed ? 0.18 : 0.85,
          weight: selected?.routeId === seg.routeId ? 5 : 3.5,
        });
      }
    }
    // lightning visibility
    for (const s of L_.strikeMarkers) {
      const dt = t - s.strikeT;
      s.marker.setOpacity(dt >= 0 && dt <= 12 ? 1 : 0);
    }
  }, [scenario, selected]);

  // map init (once)
  useEffect(() => {
    if (mapRef.current) return;
    const map = L.map(elRef.current, {
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: false,
      doubleClickZoom: !isHero,
      dragging: !isHero,
      keyboard: false,
    });
    map.attributionControl.setPrefix(false);
    L.tileLayer(TILE_URL, { maxZoom: 12, attribution: `Tiles © ${ATTR}` }).addTo(map);
    if (!isHero) {
      L.control.zoom({ position: 'topright' }).addTo(map);
      L.control.scale({ imperial: true, metric: false, position: 'bottomleft' }).addTo(map);
    }
    const overlay = new RadarOverlay();
    overlay.addTo(map);
    overlayRef.current = overlay;
    layerRef.current.group = L.layerGroup().addTo(map);
    mapRef.current = map;
    if (!isHero) map.on('click', () => setSelected(null));
    return () => {
      map.remove();
      mapRef.current = null;
      overlayRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // scenario (re)build
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !scenario) return;
    setSelected(null);
    map.setView(scenario.region.center, scenario.region.zoom, { animate: false });
    const overlay = overlayRef.current;
    overlay.setCells(scenario.cells);
    overlay.setTime(timeRef.current);
    overlay.requestRedraw();

    const L_ = layerRef.current;
    L_.group.clearLayers();
    L_.assetMarkers = new Map();
    L_.vehicleMarkers = new Map();
    L_.routeSegs = [];
    L_.strikeMarkers = [];

    for (const ov of scenario.overlays || []) {
      if (ov.type === 'polyline') {
        L.polyline(ov.path, { color: '#0F172A', weight: 2.5, dashArray: '7 5', opacity: 0.65 }).addTo(L_.group);
      } else if (ov.type === 'polygon') {
        L.polygon(ov.path, {
          color: ov.className === 'swath' ? '#B91C1C' : '#0284C7',
          weight: 1.5, dashArray: '4 4',
          fillColor: ov.className === 'swath' ? '#EF4444' : '#38BDF8',
          fillOpacity: ov.className === 'swath' ? 0.12 : 0.14,
        }).addTo(L_.group);
      }
    }

    for (const r of scenario.routes || []) {
      for (let i = 1; i < r.path.length; i++) {
        const a = { lat: r.path[i - 1][0], lng: r.path[i - 1][1] };
        const b = { lat: r.path[i][0], lng: r.path[i][1] };
        const line = L.polyline([[a.lat, a.lng], [b.lat, b.lng]], { color: '#0284C7', weight: 3.5, opacity: 0.85 }).addTo(L_.group);
        L_.routeSegs.push({ line, routeId: r.id, mid: { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 } });
      }
    }

    for (const v of scenario.vehicles || []) {
      const m = L.marker([0, 0], { icon: vehicleIcon(0, false), interactive: true }).addTo(L_.group);
      m.on('click', (e) => { L.DomEvent.stopPropagation(e); setSelected({ kind: 'vehicle', id: v.id, routeId: v.routeId }); });
      L_.vehicleMarkers.set(v.id, m);
    }

    for (const a of scenario.assets || []) {
      const m = L.marker([a.lat, a.lng], { icon: assetIcon(a.type, false) }).addTo(L_.group);
      m.on('click', (e) => { L.DomEvent.stopPropagation(e); setSelected({ kind: 'asset', id: a.id }); });
      L_.assetMarkers.set(a.id, m);
    }

    for (const s of scenario.strikes || []) {
      const m = L.marker([s.lat, s.lng], { icon: strikeIcon(), interactive: false, opacity: 0 }).addTo(L_.group);
      L_.strikeMarkers.push({ marker: m, strikeT: s.t });
    }
    paintDynamic(timeRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario]);

  // refresh marker selection styling
  useEffect(() => {
    const L_ = layerRef.current;
    for (const [id, m] of L_.assetMarkers) {
      const a = scenario.assets?.find((x) => x.id === id);
      if (a) m.setIcon(assetIcon(a.type, selected?.kind === 'asset' && selected.id === id));
    }
    setAlt(null);
    setPanelCollapsed(false);
    paintDynamic(timeRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, scenario]);

  // alternate-path what-if layer
  useEffect(() => {
    const L_ = layerRef.current;
    if (altLineRef.current) {
      L_.group?.removeLayer(altLineRef.current);
      altLineRef.current = null;
    }
    if (alt && L_.group) {
      altLineRef.current = L.polyline(alt.path, { color: '#10B981', weight: 4, dashArray: '10 7', opacity: 0.95 }).addTo(L_.group);
      altLineRef.current.bindTooltip('ILLUSTRATIVE ALTERNATE PATH · WHAT-IF SNAPSHOT, NOT A ROUTING INSTRUCTION', { sticky: true, className: 'nw-tip' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alt]);

  // animation loop
  useEffect(() => {
    let raf;
    let last = performance.now();
    let lastUi = 0;
    const loop = (now) => {
      const dt = (now - last) / 1000;
      last = now;
      if (playingRef.current) {
        let t = timeRef.current + dt * (isHero ? 4 : 3); // minutes per second
        if (t > MAX_T) t = MIN_T;
        timeRef.current = t;
        overlayRef.current?.setTime(t);
        overlayRef.current?.requestRedraw();
        paintDynamic(t);
        if (now - lastUi > 120) { lastUi = now; setTime(Math.round(t)); }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paintDynamic]);

  const handleTimeChange = (t) => {
    timeRef.current = t;
    setTime(t);
    overlayRef.current?.setTime(t);
    overlayRef.current?.requestRedraw();
    paintDynamic(t);
  };

  const ctx = scenarioContext(scenario, time);

  const handleReroute = () => {
    if (!selected || selected.kind !== 'vehicle') return;
    const v = scenario.vehicles.find((x) => x.id === selected.id);
    const route = scenario.routes.find((r) => r.id === v.routeId);
    const posKm = v.startKm + v.dir * v.speedMph * 1.60934 * (time / 60);
    const d = computeDetour(route.path, posKm, v.dir, ctx.field);
    if (d) setAlt({ ...d, t: time, vehicleId: v.id });
  };

  // inspector content
  let panel = null;
  if (!isHero && selected) {
    if (selected.kind === 'asset') {
      const a = scenario.assets.find((x) => x.id === selected.id);
      if (a) panel = { title: a.name, sub: a.desc, rows: scenario.inspectAsset ? scenario.inspectAsset(a, ctx) : [] };
    } else if (selected.kind === 'vehicle') {
      const v = scenario.vehicles.find((x) => x.id === selected.id);
      const route = scenario.routes.find((r) => r.id === v.routeId);
      const pos = vehiclePosition(scenario, v, time);
      if (pos) {
        const z = ctx.field(pos.lat, pos.lng);
        const len = routeLengthKm(route.path);
        const posKm = v.startKm + v.dir * v.speedMph * 1.60934 * (time / 60);
        let maxZ = 0, maxD = null;
        for (let d = 0; d <= 30; d += 2) {
          const ahead = pointAlong(route.path, posKm + v.dir * d);
          if (!ahead) break;
          const zz = ctx.field(ahead.lat, ahead.lng);
          if (zz > maxZ) { maxZ = zz; maxD = d; }
        }
        panel = {
          title: `Vehicle ${v.callsign}`,
          sub: `${route.name} · ${v.speedMph} mph · ${posKm >= 0 && posKm <= len ? 'en route' : 'off route'}`,
          maxZ,
          rows: [
            { k: 'REFLECTIVITY AT VEHICLE', v: `${z} dBZ, ${dbzLabel(z)}`, tone: z >= 45 ? 'bad' : z >= 30 ? 'warn' : 'ok' },
            { k: 'STRONGEST ECHO AHEAD (30 KM)', v: maxZ > 0 ? `${maxZ} dBZ, ${dbzLabel(maxZ)}` : 'NO ECHO', tone: maxZ >= 45 ? 'bad' : maxZ >= 30 ? 'warn' : 'ok' },
            { k: 'DISTANCE TO STRONGEST ECHO', v: maxD === null ? 'N/A' : `${maxD} KM AHEAD` },
            { k: 'INTERCEPT ESTIMATE', v: maxD === null ? 'N/A' : `~${Math.max(1, Math.round((maxD / (v.speedMph * 1.60934)) * 60))} MIN AT CURRENT SPEED` },
            { k: 'NOTE', v: 'Illustrative exposure readout; simulated data. No routing recommendation implied.' },
          ],
        };
      }
    }
  }

  return (
    <div data-testid={isHero ? 'hero-map' : 'demo-map'} className={`relative w-full h-full overflow-hidden ${isHero ? '' : 'bg-[#0B1220] rounded-xl border border-[#1E293B] shadow-2xl'}`}>
      <div ref={elRef} className="absolute inset-0 z-0" />

      {/* top-left scenario plaque */}
      <div className={`absolute ${isHero ? 'top-auto bottom-20 sm:top-20 sm:bottom-auto' : 'top-4'} left-3 right-3 sm:left-4 sm:right-auto z-10 pointer-events-none sm:max-w-[420px]`}>
        {!isHero && (
          <div className="bg-[#0B1220]/95 backdrop-blur border border-[#2E3B4E] rounded-lg px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0284C7] animate-pulse" />
              <span className="font-mono-wx text-[9px] tracking-[0.22em] text-[#7DD3FC]">SIMULATED DATA · ILLUSTRATIVE</span>
            </div>
            <div data-testid="scenario-title" className="mt-1.5 text-white text-sm font-semibold leading-snug">{scenario.title}</div>
          </div>
        )}
        {isHero && (
          <div className="bg-[#0B1220]/85 backdrop-blur border border-[#2E3B4E] rounded px-3 py-1.5 inline-flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#0284C7] animate-pulse" />
            <span className="font-mono-wx text-[9px] tracking-[0.22em] text-[#7DD3FC] hidden sm:inline">SIMULATED RADAR · ILLUSTRATIVE</span>
            <span className="font-mono-wx text-[9px] tracking-[0.22em] text-[#7DD3FC] sm:hidden">SIMULATED · ILLUSTRATIVE</span>
          </div>
        )}
      </div>

      {/* HUD readouts */}
      {!isHero && (
        <div data-testid="hud-panel" className="absolute left-4 bottom-24 z-10 pointer-events-none hidden md:block">
          <div className="bg-[#0B1220]/95 backdrop-blur border border-[#2E3B4E] rounded-lg px-4 py-3 space-y-1.5">
            {scenario.hud(ctx).map((r) => (
              <div key={r.k} className="flex justify-between gap-8">
                <span className="font-mono-wx text-[9px] tracking-[0.16em] text-slate-400">{r.k}</span>
                <span className="font-mono-wx text-[10px] text-slate-100">{r.v}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* dBZ legend */}
      <div className={`absolute ${isHero ? 'right-4 bottom-4' : 'right-4 bottom-24'} z-10 pointer-events-none hidden sm:block`}>
        <div className="bg-[#0B1220]/95 backdrop-blur border border-[#2E3B4E] rounded-lg px-3 py-2.5">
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
      </div>

      {/* inspector */}
      {panel && (
        <div data-testid="asset-inspector" className="absolute z-20 bg-[#0B1220]/95 backdrop-blur border border-[#2E3B4E] rounded-lg overflow-hidden inset-x-3 bottom-24 max-h-[32svh] overflow-y-auto sm:inset-x-auto sm:left-auto sm:bottom-auto sm:top-4 sm:right-16 sm:w-[290px] sm:max-h-none">
          <div className="px-4 py-3 border-b border-[#2E3B4E] flex items-start justify-between gap-3">
            <div>
              <div data-testid="inspector-title" className="text-white text-sm font-semibold leading-tight">{panel.title}</div>
              <div className="text-slate-400 text-[11px] mt-0.5 leading-snug">{panel.sub}</div>
            </div>
            <div className="flex items-center gap-3 mt-0.5">
              <button
                data-testid="inspector-collapse"
                onClick={() => setPanelCollapsed((c) => !c)}
                aria-label={panelCollapsed ? 'Expand panel' : 'Collapse panel'}
                className="sm:hidden text-slate-400 hover:text-white transition-colors"
              >
                {panelCollapsed ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              <button data-testid="inspector-close" onClick={() => setSelected(null)} className="text-slate-400 hover:text-white transition-colors">
                <X size={14} />
              </button>
            </div>
          </div>
          <div className={`px-4 py-3 space-y-2.5 ${panelCollapsed ? 'hidden' : ''}`}>
            {panel.rows.map((r) => (
              <div key={r.k}>
                <div className="font-mono-wx text-[8px] tracking-[0.18em] text-slate-500">{r.k}</div>
                <div className={`font-mono-wx text-[11px] mt-0.5 leading-snug ${toneClass[r.tone] || 'text-slate-200'}`}>{r.v}</div>
              </div>
            ))}
            {selected?.kind === 'vehicle' && (panel.maxZ >= 30 || alt) && (
              <div className="border-t border-[#2E3B4E] pt-2.5 space-y-2">
                {alt ? (
                  <>
                    <div>
                      <div className="font-mono-wx text-[8px] tracking-[0.18em] text-slate-500">ALTERNATE PATH · WHAT-IF</div>
                      <div data-testid="reroute-result" className={`font-mono-wx text-[11px] mt-0.5 leading-snug ${toneClass[alt.maxZ >= 30 ? 'warn' : 'ok']}`}>
                        MAX {alt.maxZ} dBZ ALONG ALTERNATE · SNAPSHOT AT {formatTime(alt.t)}
                      </div>
                    </div>
                    <button
                      data-testid="reroute-clear"
                      onClick={() => setAlt(null)}
                      className="w-full py-2 rounded border border-[#2E3B4E] text-slate-300 hover:text-white hover:border-slate-500 font-mono-wx text-[10px] tracking-[0.16em] transition-colors"
                    >
                      REVERT TO PLANNED ROUTE
                    </button>
                  </>
                ) : (
                  <button
                    data-testid="reroute-button"
                    onClick={handleReroute}
                    className="w-full py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-mono-wx text-[10px] tracking-[0.16em] transition-colors"
                  >
                    PREVIEW ALTERNATE PATH · WHAT-IF
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* crosshair hint */}
      {!isHero && !selected && (
        <div className="absolute top-4 right-14 sm:right-16 z-10 pointer-events-none hidden lg:flex items-center gap-2 bg-[#0B1220]/80 border border-[#2E3B4E] rounded px-2.5 py-1.5">
          <Crosshair size={11} className="text-slate-400" />
          <span className="font-mono-wx text-[9px] tracking-[0.16em] text-slate-400">SELECT AN ASSET TO INSPECT</span>
        </div>
      )}

      {/* timeline */}
      <div className="absolute bottom-0 inset-x-0 z-10">
        <TimelineBar time={time} onTimeChange={handleTimeChange} playing={playing} onTogglePlay={() => setPlaying((p) => !p)} compact={isHero} />
      </div>
    </div>
  );
}
