import type { CSSProperties } from "react";

/** Monochrome VYRAL identity: a conversation mark with abstract antlers. */
export function VyralMark({ size = 36, className = "" }: { size?: number; className?: string }) {
  const style: CSSProperties = { width: size, height: size, color: "var(--vy-crimson)" };
  return <svg aria-label="VYRAL" role="img" viewBox="0 0 100 100" width={size} height={size} style={style} className={className} fill="none">
    <path d="M50 70V58M50 58C39 54 31 44 29 31C28 24 30 17 34 12C43 18 47 27 47 38M50 58C61 54 69 44 71 31C72 24 70 17 66 12C57 18 53 27 53 38" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M17 43C17 36.925 21.925 32 28 32H72C78.075 32 83 36.925 83 43V68C83 74.075 78.075 79 72 79H47L31 91V79H28C21.925 79 17 74.075 17 68V43Z" stroke="currentColor" strokeWidth="6" strokeLinejoin="round"/>
  </svg>;
}
