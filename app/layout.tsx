import type { Metadata } from "next";
import {
  Big_Shoulders_Display,
  IBM_Plex_Sans,
  Instrument_Serif,
  JetBrains_Mono,
  Press_Start_2P,
  VT323
} from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { BottomNav } from "@/components/BottomNav";
import { Footer } from "@/components/Footer";

const bigShoulders = Big_Shoulders_Display({
  subsets: ["latin"],
  weight: ["700", "800", "900"],
  variable: "--font-display"
});
const ibmPlex = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans"
});
const jetBrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-mono"
});
const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: ["400"],
  style: ["italic"],
  variable: "--font-serif"
});
const pressStart = Press_Start_2P({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-pixel"
});
const vt323 = VT323({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-vt"
});

export const metadata: Metadata = {
  title: "Lands of Jail · Server 248 Command Dashboard",
  description: "Server 248 fan command suite — Growth Planner, Heroes, Hero Teams, Guides, Reports, War Room, Server Hub & Bag Scanner."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${bigShoulders.variable} ${ibmPlex.variable} ${jetBrains.variable} ${instrumentSerif.variable} ${pressStart.variable} ${vt323.variable}`}
    >
      <body className="has-bnav">
        <Nav />
        {children}
        <Footer />
        <BottomNav />
      </body>
    </html>
  );
}
