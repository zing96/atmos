// Illustrative operational scenarios. Every data point below is SIMULATED for
// demonstration purposes only; no live weather feed, no real assets.
import {
  supercell, multicellCluster, squallLine, stratiformShield,
  destPoint, fieldAt, nearestCoreKm, dbzLabel, zToRainRate,
  pointAlong, routeLengthKm, pointInPolygon, allBlobsAtTime,
} from '../lib/radar';

const fmtKt = (v) => `${Math.round(v)} KT`;
const fmtKm = (v) => (v === null || v === undefined ? 'N/A' : `${Math.round(v)} KM`);

function strikesAlongTrack(cell, times, spreadKm = 9) {
  const out = [];
  let s = 3.7;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (const t of times) {
    const dist = cell.speedKt * 1.852 * (t / 60);
    const c = destPoint(cell.lat, cell.lng, cell.motionDir, dist);
    const o = destPoint(c.lat, c.lng, rnd() * 360, rnd() * spreadKm);
    out.push({ lat: o.lat, lng: o.lng, t });
  }
  return out;
}

function swathPolygon(cell, fromT, toT, halfWidthKm) {
  const left = [], right = [];
  for (let t = fromT; t <= toT; t += 10) {
    const dist = cell.speedKt * 1.852 * (t / 60);
    const c = destPoint(cell.lat, cell.lng, cell.motionDir, dist);
    left.push(destPoint(c.lat, c.lng, cell.motionDir + 90, halfWidthKm));
    right.push(destPoint(c.lat, c.lng, cell.motionDir - 90, halfWidthKm));
  }
  return [...left, ...right.reverse()].map((p) => [p.lat, p.lng]);
}

const toneFor = (z) => (z >= 45 ? 'bad' : z >= 30 ? 'warn' : 'ok');
const gustKt = (z) => 18 + Math.max(0, z - 30) * 0.9;

// ---------------------------------------------------------------------------
const DFW_LINE = squallLine({ lat: 32.75, lng: -97.25, axisDir: 20, motionDir: 75, speedKt: 35, lengthKm: 155, coreDbz: 56 });
const DFW_TRAIL = stratiformShield({ lat: 33.0, lng: -98.1, motionDir: 75, speedKt: 32, rxKm: 55, cores: 1, baseDbz: 22 });

const I35 = [[32.2, -96.83], [32.42, -96.81], [32.6, -96.8], [32.78, -96.79], [32.95, -96.83], [33.15, -96.9], [33.35, -96.96]];
const I20 = [[32.55, -98.1], [32.62, -97.7], [32.7, -97.35], [32.73, -96.98], [32.72, -96.6], [32.7, -96.3]];
const I30 = [[32.6, -97.55], [32.7, -97.4], [32.75, -97.2], [32.77, -96.95], [32.78, -96.75], [32.8, -96.6]];

const transportation = {
  id: 'transportation',
  label: 'Transportation / Fleet',
  region: { center: [32.86, -97.28], zoom: 9 },
  title: 'Convective line intercepting the I-35 / I-20 corridors',
  blurb: 'A simulated squall line advances east-northeast across the Dallas–Fort Worth metroplex while five illustrative vehicles run scheduled routes. Select a vehicle to inspect its route relative to the approaching precipitation.',
  questions: ['Which route segments intersect the line in the next hour?', 'Which vehicles face the strongest reflectivity?', 'When does the corridor clear behind the line?'],
  cells: [DFW_LINE, DFW_TRAIL],
  routes: [
    { id: 'i35', name: 'I-35E · N–S', path: I35 },
    { id: 'i20', name: 'I-20 · E–W', path: I20 },
    { id: 'i30', name: 'I-30 · E–W', path: I30 },
  ],
  vehicles: [
    { id: 'v402', callsign: 'NW-402', routeId: 'i35', startKm: 25, speedMph: 58, dir: 1 },
    { id: 'v109', callsign: 'NW-109', routeId: 'i35', startKm: 120, speedMph: 62, dir: -1 },
    { id: 'v077', callsign: 'NW-077', routeId: 'i20', startKm: 60, speedMph: 55, dir: 1 },
    { id: 'v210', callsign: 'NW-210', routeId: 'i20', startKm: 100, speedMph: 60, dir: -1 },
    { id: 'v055', callsign: 'NW-055', routeId: 'i30', startKm: 28, speedMph: 52, dir: 1 },
  ],
  assets: [
    { id: 'depot', name: 'Depot Hub Alpha, South Dallas', type: 'depot', lat: 32.776, lng: -96.797, desc: 'Illustrative regional depot. Final delivery staging for the corridor fleet.' },
  ],
  overlays: [],
  strikes: [],
  hud: (ctx) => {
    const inCore = ctx.vehicles.filter((v) => ctx.field(v.lat, v.lng) >= 45).length;
    const coreD = nearestCoreKm(ctx.blobs, 32.78, -96.8, 50);
    return [
      { k: 'STORM MOTION', v: '075° AT 35 KT' },
      { k: 'LEADING LINE TO I-35', v: fmtKm(coreD) },
      { k: 'VEHICLES IN 45+ DBZ', v: String(inCore) },
      { k: 'MODE', v: ctx.time <= 0 ? 'SIMULATED OBSERVATION' : 'SIMULATED FORECAST' },
    ];
  },
  inspectAsset: (a, ctx) => [
    { k: 'REFLECTIVITY ALOFT', v: `${ctx.field(a.lat, a.lng)} dBZ`, tone: toneFor(ctx.field(a.lat, a.lng)) },
    { k: 'NEAREST 50+ DBZ CORE', v: fmtKm(nearestCoreKm(ctx.blobs, a.lat, a.lng, 50)) },
    { k: 'LINE ETA AT DEPOT', v: ctx.time > 0 ? 'WITHIN WINDOW' : '~25 MIN' },
    { k: 'NOTE', v: 'Illustrative readout; simulated data.' },
  ],
};

// ---------------------------------------------------------------------------
const DEN_CELL_A = supercell({ lat: 39.5, lng: -105.42, motionDir: 60, speedKt: 24, coreDbz: 58 });
const DEN_CELL_B = multicellCluster({ lat: 39.38, lng: -105.18, motionDir: 55, speedKt: 26, coreDbz: 50, count: 3, spreadKm: 30 });

const construction = {
  id: 'construction',
  label: 'Construction / Field Ops',
  region: { center: [39.68, -104.98], zoom: 10 },
  title: 'Afternoon convection building over the Front Range',
  blurb: 'Simulated thunderstorms initiate over the foothills and track northeast toward three illustrative Denver-area worksites. Explore how an operating window might change as cells approach.',
  questions: ['Is severe weather approaching the worksite?', 'What conditions may affect crane and outdoor operations?', 'How might the forecast window change over the next 90 minutes?'],
  cells: [DEN_CELL_A, DEN_CELL_B],
  routes: [],
  vehicles: [],
  strikes: strikesAlongTrack(DEN_CELL_A, [-50, -40, -32, -25, -18, -12, -7, -3], 10).concat(
    strikesAlongTrack(DEN_CELL_B, [-35, -22, -10], 12)
  ),
  assets: [
    { id: 'site4b', name: 'Site 4B, Tower Crane 1', type: 'site', lat: 39.746, lng: -105.003, desc: 'High-rise structure, downtown. Crane operations gust-limited.' },
    { id: 'job12', name: 'Job 12, I-70 Civil Works', type: 'site', lat: 39.74, lng: -104.81, desc: 'Open excavation and paving crew, Aurora corridor.' },
    { id: 'yard', name: 'Laydown Yard West', type: 'site', lat: 39.716, lng: -105.15, desc: 'Materials staging, Lakewood. Exposed crane assembly.' },
  ],
  overlays: [],
  hud: (ctx) => {
    const recent = ctx.strikes.filter((s) => ctx.time - s.t >= 0 && ctx.time - s.t <= 15).length;
    const zSite = ctx.field(39.746, -105.003);
    return [
      { k: 'CG STRIKES, LAST 15 MIN', v: String(recent) },
      { k: 'GUST POTENTIAL, SITE 4B', v: fmtKt(gustKt(zSite)) },
      { k: 'STORM MOTION', v: '060° AT 24 KT' },
      { k: 'MODE', v: ctx.time <= 0 ? 'SIMULATED OBSERVATION' : 'SIMULATED FORECAST' },
    ];
  },
  inspectAsset: (a, ctx) => {
    const z = ctx.field(a.lat, a.lng);
    const strikeD = ctx.strikes
      .filter((s) => ctx.time - s.t >= 0 && ctx.time - s.t <= 30)
      .reduce((best, s) => Math.min(best, Math.hypot((s.lat - a.lat) * 110.574, (s.lng - a.lng) * 87)), Infinity);
    const windowStatus = z >= 30 || strikeD < 16 ? 'STAND-DOWN' : z >= 15 || strikeD < 48 ? 'CAUTION, MONITOR' : 'WORKABLE';
    return [
      { k: 'OPERATING WINDOW', v: windowStatus, tone: windowStatus === 'STAND-DOWN' ? 'bad' : windowStatus.startsWith('CAUTION') ? 'warn' : 'ok' },
      { k: 'REFLECTIVITY OVER SITE', v: `${z} dBZ, ${dbzLabel(z)}`, tone: toneFor(z) },
      { k: 'NEAREST RECENT STRIKE', v: strikeD === Infinity ? 'NONE IN 30 MIN' : `${Math.round(strikeD)} KM` , tone: strikeD < 16 ? 'bad' : undefined },
      { k: 'GUST POTENTIAL', v: fmtKt(gustKt(z)), tone: gustKt(z) > 40 ? 'warn' : undefined },
      { k: 'NOTE', v: 'Illustrative readout; simulated data.' },
    ];
  },
};

// ---------------------------------------------------------------------------
const TX_CELL = supercell({ lat: 31.5, lng: -102.95, motionDir: 65, speedKt: 25, coreDbz: 60 });
const TX_CLUSTER = multicellCluster({ lat: 31.15, lng: -102.55, motionDir: 60, speedKt: 22, coreDbz: 54, count: 4, spreadKm: 38 });
const TX_SHIELD = stratiformShield({ lat: 32.35, lng: -103.3, motionDir: 65, speedKt: 20, rxKm: 62, cores: 1, baseDbz: 22 });

const energy = {
  id: 'energy',
  label: 'Energy / Infrastructure',
  region: { center: [31.83, -102.42], zoom: 9 },
  title: 'Convection crossing the West Texas transmission corridor',
  blurb: 'A simulated supercell and trailing cluster move across an illustrative West Texas operating area with substations, a wind sector, and a transmission corridor shown for geographic context.',
  questions: ['Where is lightning relative to the transmission corridor?', 'Which assets sit under the strongest reflectivity?', 'How is the storm complex moving across the operating area?'],
  cells: [TX_CELL, TX_CLUSTER, TX_SHIELD],
  routes: [],
  vehicles: [],
  strikes: strikesAlongTrack(TX_CELL, [-55, -45, -36, -28, -20, -14, -8, -3], 11),
  assets: [
    { id: 'sub-n', name: 'Substation 115kV, North', type: 'substation', lat: 32.0, lng: -102.13, desc: 'Illustrative transmission substation on the northern corridor.' },
    { id: 'relay-a', name: 'Relay Station Alpha', type: 'substation', lat: 31.8, lng: -102.08, desc: 'Illustrative relay and switching facility.' },
    { id: 'wind-3', name: 'Wind Farm, Sector 3', type: 'wind', lat: 31.72, lng: -102.55, desc: 'Illustrative turbine sector, 40 towers.' },
    { id: 'sw-w', name: 'Switchyard West', type: 'substation', lat: 31.95, lng: -102.62, desc: 'Illustrative switchyard near the western line tap.' },
  ],
  overlays: [
    { type: 'polyline', id: 'txline', path: [[32.1, -102.45], [31.98, -102.28], [31.86, -102.1], [31.7, -101.9], [31.6, -101.75]], label: '115kV corridor (illustrative)' },
  ],
  hud: (ctx) => {
    const recent = ctx.strikes.filter((s) => ctx.time - s.t >= 0 && ctx.time - s.t <= 15).length;
    return [
      { k: 'CG STRIKES, LAST 15 MIN', v: String(recent) },
      { k: 'STORM MOTION', v: '065° AT 25 KT' },
      { k: 'MAX REFLECTIVITY', v: '60 dBZ' },
      { k: 'MODE', v: ctx.time <= 0 ? 'SIMULATED OBSERVATION' : 'SIMULATED FORECAST' },
    ];
  },
  inspectAsset: (a, ctx) => {
    const z = ctx.field(a.lat, a.lng);
    return [
      { k: 'REFLECTIVITY OVER ASSET', v: `${z} dBZ, ${dbzLabel(z)}`, tone: toneFor(z) },
      { k: 'NEAREST 50+ DBZ CORE', v: fmtKm(nearestCoreKm(ctx.blobs, a.lat, a.lng, 50)) },
      { k: 'GUST POTENTIAL', v: fmtKt(gustKt(z)), tone: gustKt(z) > 45 ? 'warn' : undefined },
      { k: 'NOTE', v: 'Illustrative readout; simulated data. No asset telemetry implied.' },
    ];
  },
};

// ---------------------------------------------------------------------------
const OKC_CELL = supercell({ lat: 35.14, lng: -98.05, motionDir: 45, speedKt: 28, coreDbz: 64 });
const OKC_SHIELD = stratiformShield({ lat: 35.75, lng: -98.35, motionDir: 50, speedKt: 24, rxKm: 60, cores: 1, baseDbz: 21 });
const HAIL_SWATH = swathPolygon(OKC_CELL, -50, 0, 3.2);

const insurance = {
  id: 'insurance',
  label: 'Insurance / Catastrophe',
  region: { center: [35.42, -97.62], zoom: 10 },
  title: 'Supercell tracking across the Oklahoma City metro',
  blurb: 'A simulated tornadic supercell moves northeast across the metro with an illustrative hail swath drawn along its observed track. Property points are illustrative portfolio locations; no exposure or claims analytics are implied.',
  questions: ['Which areas has the hail core already crossed?', 'Where is the strongest reflectivity headed next?', 'What does the observed swath look like against geography?'],
  cells: [OKC_CELL, OKC_SHIELD],
  routes: [],
  vehicles: [],
  strikes: strikesAlongTrack(OKC_CELL, [-40, -30, -18, -8], 8),
  assets: [
    { id: 'pa', name: 'Commercial Portfolio A, CBD', type: 'property', lat: 35.47, lng: -97.52, desc: 'Illustrative commercial property cluster.' },
    { id: 'pb', name: 'Residential Cluster, Moore', type: 'property', lat: 35.34, lng: -97.49, desc: 'Illustrative residential exposure area.' },
    { id: 'pc', name: 'Industrial Warehouse Hub, North', type: 'property', lat: 35.57, lng: -97.55, desc: 'Illustrative industrial properties.' },
    { id: 'pd', name: 'Retail Corridor, Yukon', type: 'property', lat: 35.4, lng: -97.72, desc: 'Illustrative retail properties.' },
    { id: 'pe', name: 'Logistics Park, Midwest City', type: 'property', lat: 35.45, lng: -97.4, desc: 'Illustrative logistics properties.' },
    { id: 'pf', name: 'Office Park, Edmond', type: 'property', lat: 35.62, lng: -97.48, desc: 'Illustrative office properties.' },
  ],
  overlays: [
    { type: 'polygon', id: 'swath', path: HAIL_SWATH, label: 'Observed hail swath (illustrative)', className: 'swath' },
  ],
  hud: (ctx) => [
    { k: 'STORM MOTION', v: '045° AT 28 KT' },
    { k: 'MAX REFLECTIVITY', v: '64 dBZ' },
    { k: 'HAIL CORE (EST)', v: '≥ 2.00 IN (ILLUSTRATIVE)' },
    { k: 'MODE', v: ctx.time <= 0 ? 'SIMULATED OBSERVATION' : 'SIMULATED FORECAST' },
  ],
  inspectAsset: (a, ctx) => {
    const z = ctx.field(a.lat, a.lng);
    const inSwath = pointInPolygon(a.lat, a.lng, HAIL_SWATH);
    return [
      { k: 'OBSERVED SWATH OVERLAP', v: inSwath ? 'YES, INSIDE ILLUSTRATIVE SWATH' : 'NO', tone: inSwath ? 'warn' : 'ok' },
      { k: 'CURRENT REFLECTIVITY', v: `${z} dBZ, ${dbzLabel(z)}`, tone: toneFor(z) },
      { k: 'NEAREST 55+ DBZ CORE', v: fmtKm(nearestCoreKm(ctx.blobs, a.lat, a.lng, 55)) },
      { k: 'NOTE', v: 'No damage estimates or risk scores; observation context only.' },
    ];
  },
};

// ---------------------------------------------------------------------------
const HOU_BAND_A = squallLine({ lat: 29.95, lng: -95.85, axisDir: 155, motionDir: 85, speedKt: 8, lengthKm: 90, coreDbz: 48 });
const HOU_BAND_B = stratiformShield({ lat: 29.55, lng: -95.95, motionDir: 85, speedKt: 8, rxKm: 48, cores: 3, baseDbz: 28 });
const HOU_BAND_C = stratiformShield({ lat: 30.25, lng: -95.5, motionDir: 85, speedKt: 8, rxKm: 42, cores: 1, baseDbz: 24 });

const BAYOU = [[29.67, -95.585], [29.7, -95.49], [29.695, -95.4], [29.68, -95.33], [29.655, -95.42], [29.645, -95.52]];

const municipal = {
  id: 'municipal',
  label: 'Critical Facilities / Municipal',
  region: { center: [29.71, -95.5], zoom: 10 },
  title: 'Training rain bands over the Houston metro',
  blurb: 'Simulated slow-moving rain bands train over an illustrative urban watershed. Facility points show how an organization might watch rainfall rates build over critical infrastructure.',
  questions: ['How fast is rain accumulating over the watershed?', 'Which facilities sit under the training axis?', 'How do conditions evolve over the next 90 minutes?'],
  cells: [HOU_BAND_A, HOU_BAND_B, HOU_BAND_C],
  routes: [],
  vehicles: [],
  strikes: [],
  assets: [
    { id: 'hosp', name: 'Metro General Hospital', type: 'hospital', lat: 29.709, lng: -95.398, desc: 'Illustrative critical care facility, Texas Medical Center area.' },
    { id: 'water', name: 'Water Treatment Plant, East', type: 'water', lat: 29.765, lng: -95.235, desc: 'Illustrative municipal water facility.' },
    { id: 'dispatch', name: 'Emergency Dispatch Center', type: 'dispatch', lat: 29.662, lng: -95.556, desc: 'Illustrative 911 dispatch facility.' },
    { id: 'fire21', name: 'Fire Station 21', type: 'facility', lat: 29.735, lng: -97.0 + 1.539, desc: 'Illustrative response station.' },
  ],
  overlays: [
    { type: 'polygon', id: 'bayou', path: BAYOU, label: 'Brays Bayou watershed (illustrative boundary)', className: 'watershed' },
  ],
  hud: (ctx) => {
    const z = ctx.field(29.709, -95.398);
    return [
      { k: 'RAIN RATE, METRO GENERAL', v: `${zToRainRate(z).toFixed(2)} IN/HR (EST)` },
      { k: 'BAND MOTION', v: '085° AT 8 KT, TRAINING' },
      { k: 'MAX REFLECTIVITY', v: '48 dBZ' },
      { k: 'MODE', v: ctx.time <= 0 ? 'SIMULATED OBSERVATION' : 'SIMULATED FORECAST' },
    ];
  },
  inspectAsset: (a, ctx) => {
    const z = ctx.field(a.lat, a.lng);
    const rate = zToRainRate(z);
    const inWatershed = pointInPolygon(a.lat, a.lng, BAYOU);
    return [
      { k: 'RAINFALL RATE (EST)', v: `${rate.toFixed(2)} IN/HR`, tone: rate > 2 ? 'bad' : rate > 0.75 ? 'warn' : 'ok' },
      { k: 'REFLECTIVITY OVERHEAD', v: `${z} dBZ, ${dbzLabel(z)}`, tone: toneFor(z) },
      { k: 'WATERSHED OVERLAP', v: inWatershed ? 'INSIDE ILLUSTRATIVE WATERSHED' : 'OUTSIDE' },
      { k: 'NOTE', v: 'Illustrative readout; simulated data. No flood prediction implied.' },
    ];
  },
};

municipal.assets[3].lng = -95.461;

// ---------------------------------------------------------------------------
// SPORTING EVENTS: fictional venue, simulated lightning + radar
const VENUE = { lat: 39.02, lng: -94.72 };
// Track approaches from the SW: at NOW the core is ~25 mi out, projected to enter
// the safety threshold around T+35. The demo is about lead time, not reaction.
const KC_CELL = supercell({ lat: 38.807, lng: -95.108, motionDir: 55, speedKt: 26, coreDbz: 60 });
const KC_CLUSTER = multicellCluster({ lat: 38.6, lng: -95.05, motionDir: 52, speedKt: 22, coreDbz: 52, count: 3, spreadKm: 28 });
const KC_SHIELD = stratiformShield({ lat: 38.95, lng: -95.55, motionDir: 55, speedKt: 24, rxKm: 55, cores: 1, baseDbz: 22 });

function strikeSwarm(cell, { from = -112, to = -2, step = 3, spreadKm = 11 }) {
  const out = [];
  let s = 19.3;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let t = from; t <= to; t += step) {
    const n = rnd() < 0.35 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const tt = Math.round(t + rnd() * step);
      const dist = cell.speedKt * 1.852 * (tt / 60);
      const c = destPoint(cell.lat, cell.lng, cell.motionDir, dist);
      const o = destPoint(c.lat, c.lng, rnd() * 360, rnd() * spreadKm);
      out.push({
        lat: o.lat, lng: o.lng, t: tt,
        type: rnd() < 0.78 ? 'CG' : 'IC',
        ka: Math.round(8 + rnd() * 90) * (rnd() < 0.85 ? -1 : 1),
      });
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

const FORECAST_POTENTIAL = swathPolygon(KC_CELL, -10, 75, 18);

const sporting = {
  id: 'sporting',
  label: 'Sporting Events',
  region: { center: [38.94, -94.92], zoom: 10 },
  title: 'Lightning approaching Meridian Park Stadium',
  blurb: 'A simulated thunderstorm complex tracks toward a fictional outdoor stadium during an evening event. At the current time, detected lightning sits well southwest of the venue. The value is lead time: review how activity developed, then scrub into the forecast period to see when the cell is projected to enter the configured safety radius.',
  questions: ['Where is the lightning now, and how far is it from the venue?', 'When is activity projected to enter the safety radius?', 'How much lead time does the forecast give event officials?'],
  venue: VENUE,
  cells: [KC_CELL, KC_CLUSTER, KC_SHIELD],
  routes: [],
  vehicles: [],
  strikes: strikeSwarm(KC_CELL, {}),
  assets: [
    { id: 'stadium', name: 'Meridian Park Stadium', type: 'stadium', lat: 39.02, lng: -94.72, desc: 'Fictional 18,000-seat outdoor stadium.' },
    { id: 'plaza-e', name: 'Spectator Plaza, East', type: 'plaza', lat: 39.0215, lng: -94.7135, desc: 'Open-air spectator concourse.' },
    { id: 'hq', name: 'Event Operations HQ', type: 'dispatch', lat: 39.0168, lng: -94.7315, desc: 'Illustrative event command post.' },
  ],
  overlays: [
    { type: 'polygon', id: 'field', className: 'field', label: 'Playing field', path: [[39.0192, -94.7212], [39.0192, -94.7186], [39.0209, -94.7186], [39.0209, -94.7212]] },
    { type: 'polygon', id: 'parking-n', className: 'parking', label: 'North parking', path: [[39.0295, -94.7265], [39.0295, -94.7195], [39.0335, -94.7195], [39.0335, -94.7265]] },
    { type: 'polygon', id: 'parking-s', className: 'parking', label: 'South parking', path: [[39.0055, -94.7195], [39.0055, -94.7135], [39.009, -94.7135], [39.009, -94.7195]] },
    { type: 'polyline', id: 'access-main', className: 'road', label: 'Event access road', path: [[38.998, -94.77], [39.004, -94.752], [39.011, -94.738], [39.018, -94.724], [39.0197, -94.7208]] },
    { type: 'polyline', id: 'access-emerg', className: 'emerg', label: 'Emergency access route', path: [[39.048, -94.762], [39.039, -94.748], [39.029, -94.736], [39.021, -94.7225]] },
    { type: 'polygon', id: 'forecast-potential', className: 'potential', label: 'Projected lightning potential (+0 to +90 min), simulated outlook', path: FORECAST_POTENTIAL },
  ],
  forecastNote: (t) => {
    if (t < -30) return 'CELL DEVELOPING FAR SW, CLOSING AT ~30 MPH';
    if (t < 0) return 'ACTIVITY SW OF VENUE, STEADILY APPROACHING';
    if (t < 35) return 'PROJECTED THRESHOLD ENTRY AROUND T+35, SIMULATED OUTLOOK';
    if (t < 70) return 'CELL PROJECTED OVER VENUE AREA, HIGHEST UNCERTAINTY';
    return 'ACTIVITY DEPARTING NE; WATCH FOR REDEVELOPMENT';
  },
};

// ---------------------------------------------------------------------------
// FIRE WEATHER: fictional Southern California incident, simulated data.
// No radar cells: fire-weather scenario is dry, terrain-driven wind.
export function fireWindAt(t) {
  // returns {dir (FROM, deg), speed mph, gust mph, label}; SIMULATED example values
  if (t < 0) return { dir: 220, speed: 12, gust: 20, label: 'OBSERVED' };
  if (t < 45) {
    const f = t / 45;
    return { dir: 220, speed: Math.round(12 + 6 * f), gust: Math.round(20 + 6 * f), label: 'FORECAST' };
  }
  if (t < 75) {
    const f = (t - 45) / 30;
    return { dir: Math.round((220 + 185 * f) % 360), speed: Math.round(18 + 7 * f), gust: Math.round(26 + 9 * f), label: 'FORECAST, SHIFT WINDOW' };
  }
  return { dir: 45, speed: 25, gust: 35, label: 'FORECAST' };
}

const FIRE_PERIM_PAST = [
  [34.2135, -117.9865], [34.2145, -117.989], [34.217, -117.9895], [34.2195, -117.987],
  [34.2205, -117.9835], [34.2195, -117.98], [34.2175, -117.9785], [34.2155, -117.9805], [34.214, -117.983],
];
const FIRE_PERIM_NOW = [
  [34.213, -117.987], [34.214, -117.9905], [34.2175, -117.9915], [34.221, -117.989],
  [34.2245, -117.986], [34.228, -117.981], [34.231, -117.975], [34.2325, -117.97],
  [34.2305, -117.9665], [34.2275, -117.966], [34.224, -117.9685], [34.221, -117.972],
  [34.218, -117.976], [34.2155, -117.98], [34.2135, -117.9835],
];

const fire = {
  id: 'fire',
  label: 'Fire Weather / Wildland',
  region: { center: [34.205, -117.962], zoom: 12 },
  title: 'Wind shift developing over the Ridge Fire, San Gabriel Mountains',
  blurb: 'A fictional wildland fire in the San Gabriel Mountains under a simulated offshore wind shift. Scrub the timeline to see forecast wind veer from the southwest to the northeast, and watch which crews, staging areas, and communities move from lower to higher review priority. Spread projections are scenario envelopes, not predictions.',
  questions: ['Where is the fire now, and where are crews positioned?', 'How fast is the wind forecast to change, and in what direction?', 'Which units may become exposed under the shift, and when?'],
  cells: [],
  strikes: [],
  routes: [],
  vehicles: [],
  assets: [],
  fire: {
    name: 'Ridge Fire (fictional incident)',
    center: { lat: 34.222, lng: -117.979 },
    head: [34.2315, -117.968],
    perimPast: FIRE_PERIM_PAST,
    perimNow: FIRE_PERIM_NOW,
    fronts: [
      [34.2315, -117.968],
      [34.228, -117.98],
      [34.22, -117.9875],
    ],
    units: [
      { id: 'alpha', name: 'Strike Team Alpha, North Ridge', type: 'crew', lat: 34.236, lng: -117.972, desc: 'Illustrative handline division on the north ridge.' },
      { id: 'delta', name: 'Hand Crew Delta, South Flank', type: 'crew', lat: 34.207, lng: -117.984, desc: 'Illustrative crew working the southern flank.' },
      { id: 'eng42', name: 'Engine 42, West Division', type: 'crew', lat: 34.219, lng: -117.998, desc: 'Illustrative engine on the western division.' },
      { id: 'staging1', name: 'Staging 1, Chantry Road', type: 'staging', lat: 34.198, lng: -117.988, desc: 'Illustrative staging area, valley approach.' },
      { id: 'heli', name: 'Helibase, Valley Floor', type: 'helibase', lat: 34.178, lng: -118.004, desc: 'Illustrative helibase on the valley floor.' },
    ],
    escapeRoutes: [
      { id: 'esc-alpha', label: 'Escape route, Alpha', path: [[34.236, -117.972], [34.241, -117.971], [34.246, -117.969]] },
      { id: 'esc-delta', label: 'Escape route, Delta', path: [[34.207, -117.984], [34.203, -117.977], [34.2, -117.97]] },
      { id: 'esc-eng42', label: 'Escape route, Engine 42', path: [[34.219, -117.998], [34.221, -118.005], [34.222, -118.012]] },
      { id: 'esc-staging1', label: 'Escape route, Staging 1', path: [[34.198, -117.988], [34.193, -117.982], [34.188, -117.976]] },
    ],
    evacRoute: { label: 'Community evacuation route (illustrative)', path: [[34.198, -117.988], [34.185, -117.985], [34.17, -117.99], [34.155, -117.995]] },
    community: { name: 'Foothill community interface (WUI)', lat: 34.17, lng: -117.995 },
    station: { name: 'Station 92 (fictional)', lat: 34.162, lng: -118.02 },
    windPoints: [
      [34.24, -117.99], [34.24, -117.95], [34.222, -118.008], [34.222, -117.968],
      [34.222, -117.928], [34.2, -117.99], [34.2, -117.95], [34.182, -117.97], [34.162, -118.008],
    ],
  },
};

// ---------------------------------------------------------------------------
export const HERO_SCENARIO = {
  id: 'hero',
  region: { center: [35.35, -97.75], zoom: 9 },
  cells: [
    supercell({ lat: 35.1, lng: -98.15, motionDir: 45, speedKt: 28, coreDbz: 63 }),
    supercell({ lat: 34.8, lng: -97.9, motionDir: 50, speedKt: 24, coreDbz: 55, hook: false }),
    stratiformShield({ lat: 35.8, lng: -98.5, motionDir: 50, speedKt: 22, rxKm: 65, cores: 1, baseDbz: 22 }),
    multicellCluster({ lat: 34.6, lng: -97.2, motionDir: 55, speedKt: 20, coreDbz: 48, count: 3, spreadKm: 40 }),
  ],
  routes: [], vehicles: [], assets: [], overlays: [], strikes: [],
};

export const SCENARIOS = { transportation, construction, energy, insurance, municipal, sporting, fire };
export const VERTICAL_ORDER = ['transportation', 'construction', 'energy', 'insurance', 'municipal', 'sporting', 'fire'];

// Vehicle position helpers (transportation)
export function vehiclePosition(scenario, vehicle, tMin) {
  const route = scenario.routes.find((r) => r.id === vehicle.routeId);
  if (!route) return null;
  const d = vehicle.startKm + vehicle.dir * vehicle.speedMph * 1.60934 * (tMin / 60);
  return pointAlong(route.path, d);
}

export function scenarioContext(scenario, tMin) {
  const blobs = allBlobsAtTime(scenario.cells, tMin);
  return {
    time: tMin,
    blobs,
    strikes: scenario.strikes || [],
    field: (lat, lng) => fieldAt(blobs, lat, lng),
    vehicles: (scenario.vehicles || [])
      .map((v) => ({ ...v, ...(vehiclePosition(scenario, v, tMin) || {}) }))
      .filter((v) => v.lat !== undefined),
  };
}
