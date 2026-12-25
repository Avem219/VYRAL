"use client";

import { useEffect, useState } from "react";

/** Full-screen brand reveal: independent V facets fly in, lock together, expand and clear. */
export function VyralSplash({ onComplete, duration = 2900 }: { onComplete: () => void; duration?: number }) {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    if (query.matches) { onComplete(); return; }
    const timer = window.setTimeout(onComplete, duration);
    return () => window.clearTimeout(timer);
  }, [duration, onComplete]);
  if (reduced) return null;
  return (
    <div className="vyral-splash" role="status" aria-label="VYRAL is starting">
      <div className="vyral-splash__field" />
      <svg className="vyral-splash__symbol" viewBox="0 0 320 320" aria-hidden="true">
        <defs>
          <linearGradient id="splash-metal" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#55575c"/><stop offset=".5" stopColor="#17181c"/><stop offset="1" stopColor="#050608"/></linearGradient>
          <linearGradient id="splash-red" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ff3449"/><stop offset=".55" stopColor="#d20d27"/><stop offset="1" stopColor="#670817"/></linearGradient>
          <filter id="splash-glow"><feGaussianBlur stdDeviation="7" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <g className="vyral-splash__pieces">
          <path className="vyral-piece piece-a" d="M35 48 82 36 166 248 139 292Z" fill="url(#splash-metal)" stroke="#55575c" strokeWidth="2"/>
          <path className="vyral-piece piece-b" d="M285 48 238 36 154 248 181 292Z" fill="url(#splash-metal)" stroke="#55575c" strokeWidth="2"/>
          <path className="vyral-piece piece-c" d="M35 48 139 292 153 263 82 36Z" fill="url(#splash-metal)" opacity=".72"/>
          <path className="vyral-piece piece-d" d="M285 48 181 292 167 263 238 36Z" fill="url(#splash-metal)" opacity=".72"/>
          <path className="vyral-piece piece-edge-a" d="M35 48 139 292 166 248" stroke="url(#splash-red)" strokeWidth="7" fill="none" filter="url(#splash-glow)"/>
          <path className="vyral-piece piece-edge-b" d="M285 48 181 292 154 248" stroke="url(#splash-red)" strokeWidth="7" fill="none" filter="url(#splash-glow)"/>
        </g>
      </svg>
      <div className="vyral-splash__word">VYRAL</div>
      <div className="vyral-splash__track"><span /></div>
      <span className="vyral-splash__skip" onClick={onComplete} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onComplete(); }}>Skip</span>
    </div>
  );
}
