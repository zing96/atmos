import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ArrowDown } from 'lucide-react';
import DemoMap from './map/DemoMap';
import { HERO_SCENARIO } from '../data/scenarios';
import { scrollTo } from '../hooks/useLenis';

const LINES = ['WEATHER INTELLIGENCE', 'AT THE SPEED', 'OF DECISION.'];

export default function Hero() {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const mapY = useTransform(scrollYProgress, [0, 1], [0, 140]);

  return (
    <section ref={ref} id="top" className="relative h-[100svh] min-h-[660px] overflow-hidden bg-[#0B1220]">
      <motion.div style={{ y: mapY }} className="absolute inset-0 scale-[1.06]">
        <DemoMap scenario={HERO_SCENARIO} mode="hero" />
      </motion.div>
      <div className="absolute inset-0 z-10 pointer-events-none bg-gradient-to-r from-[#0B1220]/85 via-[#0B1220]/45 to-transparent" />
      <div className="absolute inset-0 z-10 pointer-events-none bg-[#0B1220]/45 sm:hidden" />
      <div className="absolute inset-x-0 bottom-0 h-32 z-10 pointer-events-none bg-gradient-to-t from-[#0B1220]/70 to-transparent" />
      <div className="relative z-20 h-full max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 flex flex-col justify-center pointer-events-none">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15, duration: 0.6 }} className="font-mono-wx text-[10px] sm:text-[11px] tracking-[0.18em] sm:tracking-[0.34em] text-[#7DD3FC] mb-6">
          ATMOS · CONCEPT EXPLORATION
        </motion.div>
        <h1 className="font-display font-extrabold text-white leading-[0.95] tracking-tight text-5xl sm:text-6xl lg:text-[86px]">
          {LINES.map((line, i) => <span key={line} className="block overflow-hidden pb-1"><motion.span className="block" initial={{ y: '115%' }} animate={{ y: 0 }} transition={{ delay: 0.3 + i * 0.14, duration: 1.0, ease: [0.16, 1, 0.3, 1] }}>{line}</motion.span></span>)}
        </h1>
        <motion.p initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.85, duration: 0.8 }} className="mt-7 max-w-xl text-slate-300 text-base sm:text-lg leading-relaxed">
          Weather data is abundant. Understanding its operational consequences takes expertise, context, and time. Atmos connects real meteorological intelligence with the operational context that matters, using AI to help decision-makers recognize developing risk, evaluate their options, and act faster.
        </motion.p>
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.0, duration: 0.8 }} className="mt-9 flex flex-wrap gap-4 pointer-events-auto">
          <button data-testid="hero-cta-demo" onClick={() => scrollTo('#demo')} className="group inline-flex items-center gap-3 bg-[#0284C7] hover:bg-[#0369A1] text-white font-mono-wx text-[11px] tracking-[0.22em] uppercase px-7 py-4 rounded transition-colors">Explore the intelligence <ArrowDown size={14} className="transition-transform group-hover:translate-y-0.5" /></button>
          <button data-testid="hero-cta-concept" onClick={() => scrollTo('#difference')} className="inline-flex items-center gap-3 border border-white/30 hover:border-white/70 text-white font-mono-wx text-[11px] tracking-[0.22em] uppercase px-7 py-4 rounded transition-colors">The difference</button>
        </motion.div>
      </div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3, duration: 0.8 }} className="absolute bottom-8 left-1/2 -translate-x-1/2 z-20 hidden md:flex flex-col items-center gap-2 text-white/50">
        <span className="font-mono-wx text-[9px] tracking-[0.3em]">SCROLL</span><span className="w-px h-8 bg-white/30 overflow-hidden relative"><motion.span className="absolute inset-x-0 top-0 h-3 bg-white/80" animate={{ y: [-12, 32] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }} /></span>
      </motion.div>
    </section>
  );
}
