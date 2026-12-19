import type { Metadata } from "next";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { BottomNav } from "@/components/BottomNav";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = {
  title: "Lands of Jail · Server 248 Command Dashboard",
  description:
    "Server 248 fan command suite — Growth Planner, Heroes, Hero Teams, Guides, Reports, War Room, Server Hub & Bag Scanner."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@700;800;900&family=IBM+Plex+Sans:wght@400;500;600;700&family=Instrument+Serif:ital@1&family=JetBrains+Mono:wght@400;600;700&family=Press+Start+2P&family=VT323&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="has-bnav">
        <Nav />
        {children}
        <Footer />
        <BottomNav />
      </body>
    </html>
  );
}
