import type { CSSProperties } from "react";

type SkeletonProps = { className?: string; style?: CSSProperties };

/** Reusable shimmer placeholders; avoids text-based 'Loading…' states. */
export function VyralSkeleton({ className = "", style }: SkeletonProps) {
  return <span className={`vyral-skeleton ${className}`} style={style} aria-hidden="true" />;
}

export function VyralFeedSkeleton() {
  return (
    <section className="vyral-skeleton-layout" aria-label="Preparing your feed" aria-busy="true">
      <div className="vyral-skeleton-stories">{Array.from({ length: 7 }, (_, i) => <div className="vyral-skeleton-story" key={i}><VyralSkeleton className="vyral-skeleton-avatar"/><VyralSkeleton className="vyral-skeleton-line"/></div>)}</div>
      <div className="vyral-skeleton-post"><div className="vyral-skeleton-author"><VyralSkeleton className="vyral-skeleton-avatar"/><div><VyralSkeleton className="vyral-skeleton-line wide"/><VyralSkeleton className="vyral-skeleton-line short"/></div></div><VyralSkeleton className="vyral-skeleton-media"/><div className="vyral-skeleton-actions"><VyralSkeleton className="vyral-skeleton-line short"/><VyralSkeleton className="vyral-skeleton-line short"/><VyralSkeleton className="vyral-skeleton-line short"/></div></div>
    </section>
  );
}
