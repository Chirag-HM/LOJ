import type { Metadata } from "next";

export const SITE_NAME = "Server 248 Command Dashboard";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://loj-s248.vercel.app";
/** Placeholder path for the 1200×630 social share preview image. */
export const OG_IMAGE_PATH = "/images/og-preview.png";

export function buildPageMetadata(params: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  const fullTitle = `${params.title} · ${SITE_NAME}`;
  return {
    title: params.title,
    description: params.description,
    openGraph: {
      title: fullTitle,
      description: params.description,
      siteName: SITE_NAME,
      type: "website",
      url: params.path,
      images: [
        {
          url: OG_IMAGE_PATH,
          width: 1200,
          height: 630,
          alt: `${SITE_NAME} — ${params.title}`
        }
      ]
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: params.description,
      images: [OG_IMAGE_PATH]
    }
  };
}
