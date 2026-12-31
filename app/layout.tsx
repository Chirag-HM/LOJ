import type { Metadata } from "next";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { BottomNav } from "@/components/BottomNav";
import { Footer } from "@/components/Footer";
import { MotionProvider } from "@/components/ui/MotionPrimitives";
import { OG_IMAGE_PATH, SITE_NAME, SITE_URL } from "@/lib/seo";

const DEFAULT_OG_URL = new URL(OG_IMAGE_PATH, SITE_URL).toString();

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_NAME,
    template: `%s · ${SITE_NAME}`
  },
  description:
    "Server 248 Command Dashboard — Growth Planner, Heroes, Hero Teams, Guides, Reports, War Room, Server Hub, Our story & Bag Scanner for Lands of Jail.",
  openGraph: {
    title: SITE_NAME,
    description:
      "Server 248 Command Dashboard — Growth Planner, Heroes, Hero Teams, Guides, Reports, War Room, Server Hub, Our story & Bag Scanner.",
    siteName: SITE_NAME,
    type: "website",
    url: SITE_URL,
    images: [
      {
        url: DEFAULT_OG_URL,
        secureUrl: DEFAULT_OG_URL,
        type: "image/jpeg",
        width: 1200,
        height: 630,
        alt: SITE_NAME
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description:
      "Server 248 Command Dashboard — Growth Planner, Heroes, Hero Teams, Guides, Reports, War Room, Server Hub, Our story & Bag Scanner.",
    images: [DEFAULT_OG_URL]
  }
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
        <MotionProvider>
          <Nav />
          {children}
          <Footer />
          <BottomNav />
        </MotionProvider>
      </body>
    </html>
  );
}
