import { useEffect, useState } from "react";
import { scrollTo } from "../hooks/useLenis";
const LINKS = [["Difference","#difference"],["How It Works","#how"],["Demonstration","#demo"],["Intelligence","#intelligence"]];
export default function Navbar() {
 const [scrolled,setScrolled]=useState(false);
 useEffect(()=>{const onScroll=()=>setScrolled(window.scrollY>60);window.addEventListener("scroll",onScroll,{passive:true});return()=>window.removeEventListener("scroll",onScroll);},[]);
 return <header data-testid="navbar" className={`fixed top-0 inset-x-0 z-50 transition-all duration-500 ${scrolled?"bg-white/85 backdrop-blur-md border-b border-[#E2E8F0] text-[#0F172A]":"text-white"}`}>
  <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 h-16 flex items-center justify-between">
   <a data-testid="nav-logo" href="#top" onClick={e=>{e.preventDefault();scrollTo("#top");}} className="flex items-center gap-2.5"><span className="w-4 h-4 bg-[#0284C7] rounded-[3px] inline-block"/><span className="font-mono-wx text-[13px] font-semibold tracking-[0.3em]">ATMOS</span></a>
   <nav className="flex items-center gap-8"><div className="hidden md:flex items-center gap-8">{LINKS.map(([label,href])=><a key={href} data-testid={`nav-link-${label.toLowerCase()}`} href={href} onClick={e=>{e.preventDefault();scrollTo(href);}} className={`font-mono-wx text-[10px] tracking-[0.22em] uppercase transition-opacity hover:opacity-60 ${scrolled?"text-[#475569]":"text-white/80"}`}>{label}</a>)}</div><a data-testid="nav-cta-button" href="https://linkedin.com/in/gavinzingsheim" target="_blank" rel="noreferrer" className={`font-mono-wx text-[10px] tracking-[0.22em] uppercase px-4 py-2 rounded transition-colors ${scrolled?"bg-[#0F172A] text-white hover:bg-[#0284C7]":"bg-white text-[#0F172A] hover:bg-[#0284C7] hover:text-white"}`}>Contact</a></nav>
  </div>
 </header>;
}