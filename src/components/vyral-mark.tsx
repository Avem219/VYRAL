import type { CSSProperties } from "react";

/** VYRAL's angular V: graphite-black planes, crimson seams and sharp geometry. */
export function VyralMark({ size = 36, className = "" }: { size?: number; className?: string }) {
  const style: CSSProperties = { width: size, height: size, color: "var(--vy-crimson)" };
  return (
    <svg aria-label="VYRAL" role="img" viewBox="0 0 100 100" width={size} height={size} style={style} className={className} fill="none">
      <defs>
        <linearGradient id="vy-v-left" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#45474c"/><stop offset=".58" stopColor="#111216"/><stop offset="1" stopColor="#050608"/></linearGradient>
        <linearGradient id="vy-v-right" x1="1" y1="0" x2="0" y2="1"><stop stopColor="#55575d"/><stop offset=".5" stopColor="#15161a"/><stop offset="1" stopColor="#050608"/></linearGradient>
        <linearGradient id="vy-v-red" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ff3347"/><stop offset=".55" stopColor="#c80d25"/><stop offset="1" stopColor="#5e0715"/></linearGradient>
      </defs>
      <path d="M8 18 27 13 51 76 40 96 8 18Z" fill="url(#vy-v-left)" stroke="#55575d" strokeWidth="1.2"/>
      <path d="M92 18 73 13 49 76 60 96 92 18Z" fill="url(#vy-v-right)" stroke="#55575d" strokeWidth="1.2"/>
      <path d="M8 18 40 96 49 76 27 13Z" fill="url(#vy-v-left)" opacity=".72"/>
      <path d="M92 18 60 96 51 76 73 13Z" fill="url(#vy-v-right)" opacity=".72"/>
      <path d="M8 18 40 96 49 76" stroke="url(#vy-v-red)" strokeWidth="2.8" strokeLinejoin="miter"/>
      <path d="M92 18 60 96 51 76" stroke="url(#vy-v-red)" strokeWidth="2.8" strokeLinejoin="miter"/>
      <path d="M27 13 49 76 73 13" stroke="#17181c" strokeWidth="1.5"/>
      <path d="M40 96 50 82 60 96" stroke="url(#vy-v-red)" strokeWidth="2"/>
      <path d="M5 15 38 94M95 15 62 94" stroke="#ff243b" strokeWidth=".65" opacity=".7"/>
    </svg>
  );
}
