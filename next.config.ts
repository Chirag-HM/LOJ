import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" }
];

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  experimental: {
    optimizePackageImports: ["framer-motion", "zod"]
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders
      }
    ];
  },
  async redirects() {
    return [
      { source: "/index.html", destination: "/", permanent: true },
      { source: "/Lands%20of%20Jail%20Heroes.html", destination: "/heroes", permanent: true },
      { source: "/Lands of Jail Heroes.html", destination: "/heroes", permanent: true },
      { source: "/Lands%20of%20Jail%20Hero%20Teams.html", destination: "/teams", permanent: true },
      { source: "/Lands of Jail Hero Teams.html", destination: "/teams", permanent: true },
      { source: "/Lands%20of%20Jail%20Growth%20Planner.html", destination: "/planner", permanent: true },
      { source: "/Lands of Jail Growth Planner.html", destination: "/planner", permanent: true },
      { source: "/Lands%20of%20Jail%20Event%20Points%20%26%20Scores.html", destination: "/points", permanent: true },
      { source: "/Lands of Jail Event Points & Scores.html", destination: "/points", permanent: true },
      { source: "/Lands%20of%20Jail%20Guide.html", destination: "/guides", permanent: true },
      { source: "/Lands of Jail Guide.html", destination: "/guides", permanent: true },
      { source: "/Lands%20of%20Jail%20Report%20Analyzer.html", destination: "/reports", permanent: true },
      { source: "/Lands of Jail Report Analyzer.html", destination: "/reports", permanent: true },
      { source: "/Lands%20of%20Jail%20War%20Room.html", destination: "/war-room", permanent: true },
      { source: "/Lands of Jail War Room.html", destination: "/war-room", permanent: true },
      { source: "/Lands%20of%20Jail%20Server%20Hub.html", destination: "/server-hub", permanent: true },
      { source: "/Lands of Jail Server Hub.html", destination: "/server-hub", permanent: true },
      { source: "/Lands%20of%20Jail%20Bag%20Scanner.html", destination: "/bag-scan", permanent: true },
      { source: "/Lands of Jail Bag Scanner.html", destination: "/bag-scan", permanent: true }
    ];
  }
};

export default nextConfig;
