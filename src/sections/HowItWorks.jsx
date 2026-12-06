import { motion } from 'framer-motion';
const CHAPTERS = [
 { n: '01', title: 'See the change', body: 'Identify meaningful developments across weather observations, radar, and forecasts.' },
 { n: '02', title: 'Understand the impact', body: 'Connect changing conditions to the locations, assets, people, and operations they affect.' },
 { n: '03', title: 'Accelerate the decision', body: 'AI helps synthesize complex information, surface emerging risks, and produce concise operational briefings.' },
 { n: '04', title: 'Act with clarity', body: 'Give decision-makers the context they need to evaluate options and respond with speed.' },
];
export default function HowItWorks() {
 return <section id="how" data-testid="how-it-works-section" className="bg-[#F8FAFC] py-20 lg:py-28"><div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12"><motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-80px' }} transition={{ duration: 0.7 }} className="max-w-2xl"><div className="font-mono-wx text-[10px] tracking-[0.34em] text-[#0284C7] mb-4">HOW IT WORKS</div><h2 className="font-display font-bold text-[#0F172A] text-3xl sm:text-4xl lg:text-5xl tracking-tight leading-[1.05]">From weather signal to operational decision.</h2></motion.div><div className="mt-14 grid sm:grid-cols-2 gap-x-10">{CHAPTERS.map((c, i) => <motion.div key={c.n} data-testid={`how-chapter-${c.n}`} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.6, delay: (i % 2) * 0.08 }} className="flex gap-6 py-8 border-t border-[#E2E8F0]"><div className="font-display font-extrabold text-4xl lg:text-5xl text-[#CBD5E1] select-none shrink-0">{c.n}</div><div><h3 className="font-display font-semibold text-[#0F172A] text-lg sm:text-xl tracking-tight uppercase">{c.title}</h3><p className="mt-2.5 text-[#475569] text-sm leading-relaxed">{c.body}</p></div></motion.div>)}</div></div></section>;
}
