"use client";

import Image from "next/image";
import type { ReactNode } from "react";

const TOOL_SVGS: Record<string, ReactNode> = {
  upg: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 19V5M6 11l6-6 6 6" />
      <path d="M5 21h14" />
    </svg>
  ),
  spd: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  ),
  res: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  ),
  chk: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M8 12l3 3 5-6" />
    </svg>
  ),
  plan: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
    </svg>
  )
};

export function ToolIconView({ id, icon, size = 62 }: { id: string; icon: string | null; size?: number }) {
  if (icon) {
    return (
      <Image
        src={icon}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
      />
    );
  }
  return <>{TOOL_SVGS[id] || TOOL_SVGS.plan}</>;
}

export function FortBuildingIcon({ id, icon, name }: { id: string; icon: string | null; name: string }) {
  if (icon) {
    return (
      <Image
        src={icon}
        alt={name}
        width={54}
        height={54}
        loading="lazy"
        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
      />
    );
  }
  if (id === "comm") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="#9775fa" strokeWidth="1.8" strokeLinecap="round">
        <path d="M12 14v7M8 21h8" stroke="#d0bfff" />
        <circle cx="12" cy="12" r="2.2" fill="#9775fa" />
        <path d="M7.5 16.5a6.5 6.5 0 0 1 0-9M16.5 7.5a6.5 6.5 0 0 1 0 9M4.5 19a10.5 10.5 0 0 1 0-14M19.5 5a10.5 10.5 0 0 1 0 14" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="#74c0fc" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M4 18V8l8-4 8 4v10l-8 3-8-3z" fill="rgba(116,192,252,.13)" />
      <path d="M12 4v17M4 8l8 4 8-4" />
    </svg>
  );
}
