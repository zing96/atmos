import L from 'leaflet';
import { dbzRGB, allBlobsAtTime, fieldAt } from './radar';
// Canvas overlay rendering simulated NEXRAD-style reflectivity.
export class RadarOverlay extends L.Layer {
  constructor(opts = {}) { super(); L.setOptions(this, opts); this.cells = []; this.time = 0; this.step = 4; this._raf = null; }
  onAdd(map) {
    this._map = map; const pane = map.getPanes().overlayPane;
    this._canvas = L.DomUtil.create('canvas', 'nw-radar-canvas', pane); this._canvas.style.pointerEvents = 'none';
    map.on('move', this._reposition, this); map.on('zoom', this._reposition, this); map.on('moveend zoomend resize viewreset', this._reset, this); map.on('zoomstart', this._hide, this); this._reset();
  }
  onRemove(map) {
    map.off('move', this._reposition, this); map.off('zoom', this._reposition, this); map.off('moveend zoomend resize viewreset', this._reset, this); map.off('zoomstart', this._hide, this);
    if (this._canvas) L.DomUtil.remove(this._canvas); this._map = null;
  }
  setCells(cells) { this.cells = cells; } setTime(t) { this.time = t; }
  requestRedraw() { if (this._raf) return; this._raf = requestAnimationFrame(() => { this._raf = null; this._draw(); }); }
  _hide() { if (this._canvas) this._canvas.style.opacity = '0'; }
  _reposition() { if (!this._map || !this._canvas) return; L.DomUtil.setPosition(this._canvas, this._map.containerPointToLayerPoint([0, 0])); }
  _reset() {
    if (!this._map || !this._canvas) return; const size = this._map.getSize(); this._canvas.width = size.x; this._canvas.height = size.y;
    this._canvas.style.width = size.x + 'px'; this._canvas.style.height = size.y + 'px'; this._canvas.style.opacity = '1'; this._reposition(); this._draw();
  }
  _draw() {
    const map = this._map; if (!map || !this._canvas) return; const size = map.getSize(); const ctx = this._canvas.getContext('2d'); ctx.clearRect(0, 0, size.x, size.y); if (!this.cells.length) return;
    const tl = map.containerPointToLatLng([0, 0]); const br = map.containerPointToLatLng([size.x, size.y]); const blobs = allBlobsAtTime(this.cells, this.time); const step = this.step; const alpha = this.time > 0 ? 0.55 : 0.75;
    for (let y = 0; y < size.y; y += step) { const lat = tl.lat + (br.lat - tl.lat) * (y / size.y);
      for (let x = 0; x < size.x; x += step) { const lng = tl.lng + (br.lng - tl.lng) * (x / size.x); const v = fieldAt(blobs, lat, lng); if (v <= 0) continue;
        const [r, g, b] = dbzRGB(v); const fade = v < 20 ? 0.45 + ((v - 10) / 10) * 0.55 : 1; ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${alpha * fade})`; ctx.fillRect(x, y, step, step);
      }
    }
  }
}
