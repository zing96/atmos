import { motion } from 'framer-motion';
import { Truck, HardHat, Zap, ShieldAlert, Building2, Trophy, Flame } from 'lucide-react';
import { SCENARIOS, VERTICAL_ORDER } from '../data/scenarios';
import DemoMap from '../components/map/DemoMap';
import SportingDemo from '../components/map/SportingDemo';
import FireWeatherDemo from '../components/map/FireWeatherDemo';
const ICONS = { transportation: Truck, construction: HardHat, energy: Zap, insurance: ShieldAlert, municipal: Building2, sporting: Trophy, fire: Flame };
export default function DemoSection({ vertical, setVertical }) {
 const scenario = SCENARIOS[vertical];
 return <section id="demo" data-testid="demo-section" className="bg-[#0B1220] py-20 lg:py-28"><div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12">
  <motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-80px' }} transition={{ duration: 0.7 }}>
   <div className="font-mono-wx text-[10px] tracking-[0.34em] text-[#7DD3FC] mb-4">WILDFIRE DEMONSTRATION</div>
   <h2 className="font-display font-bold text-white text-3xl sm:text-4xl lg:text-5xl tracking-tight max-w-3xl leading-[1.05]">When the wind shifts, everything can change.</h2>
   <p className="mt-5 text-slate-400 text-base leading-relaxed max-w-2xl">A developing wind shift can change fire behavior, crew exposure, and the decisions facing incident command. Explore how weather intelligence, fire locations, forecast wind changes, and operational context can work together to identify areas requiring immediate review.</p>
   <div className="mt-6 flex flex-wrap gap-x-8 gap-y-2">{['Where is the fire moving?', 'Which crews may be exposed?', 'What changes in the next 60 minutes?'].map((q, i) => <span key={q} className="flex items-center gap-2.5 font-mono-wx text-[10px] tracking-[0.14em] text-slate-300 uppercase"><span className="text-[#0284C7]">{String(i + 1).padStart(2, '0')}</span>{q}</span>)}</div>
  </motion.div>
  <div className="mt-10 font-mono-wx text-[9px] tracking-[0.22em] text-slate-500 mb-3">SELECT AN OPERATIONAL VIEW</div>
  <div data-testid="vertical-selector" className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap sm:overflow-visible">{VERTICAL_ORDER.map(id => { const Icon = ICONS[id]; const active = id === vertical; return <button key={id} data-testid={`vertical-tab-${id}`} onClick={() => setVertical(id)} className={`shrink-0 inline-flex items-center gap-2.5 px-4 py-2.5 rounded font-mono-wx text-[10px] tracking-[0.16em] uppercase transition-all duration-200 border ${active ? 'bg-[#0284C7] border-[#0284C7] text-white shadow-[0_0_0_1px_rgba(2,132,199,0.4)]' : 'bg-transparent border-[#2E3B4E] text-slate-400 hover:text-white hover:border-slate-500'}`}><Icon size={13} strokeWidth={2} />{SCENARIOS[id].label}</button>; })}</div>
  <motion.div key={vertical} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="mt-6 h-[68svh] min-h-[520px] lg:h-[680px]">{vertical === 'sporting' ? <SportingDemo scenario={scenario} /> : vertical === 'fire' ? <FireWeatherDemo scenario={scenario} /> : <DemoMap scenario={scenario} mode="full" />}</motion.div>
  <div className="mt-8 grid lg:grid-cols-2 gap-8"><p className="text-slate-400 text-sm leading-relaxed">{scenario.blurb}</p><div><div className="font-mono-wx text-[9px] tracking-[0.22em] text-slate-500 mb-3">QUESTIONS THIS VIEW HELPS EXPLORE</div><ul className="space-y-2">{scenario.questions.map((q, i) => <li key={q} data-testid={`demo-question-${i}`} className="flex items-start gap-3 text-sm text-slate-300"><span className="font-mono-wx text-[10px] text-[#0284C7] mt-0.5">{String(i + 1).padStart(2, '0')}</span>{q}</li>)}</ul></div></div>
  <div className="mt-10 border-t border-[#1E293B] pt-5"><p className="font-mono-wx text-[10px] tracking-[0.14em] text-slate-500 leading-relaxed">ALL RADAR IMAGERY, LIGHTNING, ASSET LOCATIONS, AND READOUTS ON THIS PAGE ARE SIMULATED FOR ILLUSTRATION. ATMOS IS AN EXPLORATORY CONCEPT. NOTHING SHOWN HERE IS A COMMITTED PRODUCT CAPABILITY OR LIVE DATA FEED.</p></div>
 </div></section>;
}
