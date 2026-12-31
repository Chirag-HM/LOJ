"use client";

import type { ReactNode } from "react";

const ICON_MAP: Record<string, ReactNode> = {
  cage: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M9 4v16M15 4v16M4 10h16M4 15h16" />
    </svg>
  ),
  flame: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M12 3c2.5 3.5 5.5 6.2 5.5 10.5a5.5 5.5 0 0 1-11 0C6.5 10.5 8.2 8.2 9.5 6.5c.3 1.8 1.5 2.8 1.5 2.8C12 7 12 3 12 3z" />
    </svg>
  ),
  prep: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M4 18V8l8-4 8 4v10l-8 3-8-3z" />
      <path d="M12 4v17M4 8l8 4 8-4" />
    </svg>
  ),
  war: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M14.5 4.5l5 5L8 21H3v-5L14.5 4.5zM12 7l5 5" />
    </svg>
  ),
  crystal: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <polygon points="12 2 19 8 12 22 5 8 12 2" />
      <path d="M5 8h14M12 2v20" />
    </svg>
  ),
  compass: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <polygon points="16 8 14 14 8 16 10 10 16 8" />
    </svg>
  ),
  boss: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M12 3l3 4 5 1-3 4 1 5-6-2.5L6 17l1-5-3-4 5-1 3-4z" />
    </svg>
  ),
  duel: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M12 2l8 4v6c0 5.2-3.4 9.7-8 11-4.6-1.3-8-5.8-8-11V6l8-4z" />
    </svg>
  ),
  crown: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M3 18l2-10 4 4 3-6 3 6 4-4 2 10H3zM3 21h18" />
    </svg>
  ),
  move: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  ),
  f2p: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M12 2l8 4v6c0 5.2-3.4 9.7-8 11-4.6-1.3-8-5.8-8-11V6l8-4z" />
    </svg>
  ),
  average: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2" />
    </svg>
  ),
  whale: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M3 18l2-10 4 4 3-6 3 6 4-4 2 10H3zM3 21h18" />
    </svg>
  )
};

export function GuideFallbackIcon({ name }: { name?: string }) {
  return <>{(name && ICON_MAP[name]) || ICON_MAP.prep}</>;
}
