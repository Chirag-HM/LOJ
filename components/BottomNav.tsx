"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", icon: "📅", label: "Today" },
  { href: "/heroes", icon: "⭐", label: "Heroes" },
  { href: "/planner", icon: "🛠", label: "Planner" },
  { href: "/reports", icon: "📊", label: "Reports" }
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav className="bottom-nav" aria-label="Mobile navigation">
      {ITEMS.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          className={`bn-item ${pathname === it.href ? "cur" : ""}`}
        >
          <span className="bi">{it.icon}</span>
          <span>{it.label}</span>
        </Link>
      ))}
      <button
        type="button"
        className="bn-item"
        onClick={() => window.dispatchEvent(new Event("s248:open-menu"))}
      >
        <span className="bi">☰</span>
        <span>More</span>
      </button>
    </nav>
  );
}
