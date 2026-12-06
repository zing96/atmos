import { useState } from "react";
import useLenis from "@/hooks/useLenis";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Marquee from "@/components/Marquee";
import Difference from "@/sections/Difference";
import HowItWorks from "@/sections/HowItWorks";
import DemoSection from "@/sections/DemoSection";
import Intelligence from "@/sections/Intelligence";
import CTA from "@/sections/CTA";

export default function App() {
  useLenis();
  const [vertical, setVertical] = useState("fire");
  return <div className="bg-white text-[#0F172A] font-body antialiased"><Navbar /><Hero /><Marquee /><Difference /><HowItWorks /><DemoSection vertical={vertical} setVertical={setVertical} /><Intelligence /><CTA /></div>;
}