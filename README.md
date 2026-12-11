# Atmos: Weather That Means Something

An exploratory concept for weather intelligence that connects forecasts and radar to operational decisions. All radar imagery, wildfire incidents, asset locations, and readouts are simulated for illustration. Nothing here is live data or a committed product capability.

Live concept: https://atmos.gavinz.work

Clean, standalone React + Vite + Tailwind CSS source code recovered from the live preview build, with preview overlays and analytics stripped out.

## Stack
- **React 18** + **Vite 5**
- **Tailwind CSS 3**
- **Leaflet** (interactive maps + custom Canvas radar overlay + ArcGIS World Topo tiles)
- **Framer Motion** (animations)
- **Lenis** (smooth scrolling)
- **Lucide React** (icons)
- **TanStack React Query**

## Run Locally
```bash
npm install
npm run dev
```

## Production Build
```bash
npm run build
npm run preview
```
