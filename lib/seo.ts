import type { Metadata } from "next";

export const SITE_NAME = "Server 248 Command Dashboard";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://land-of-jails-server-248.vercel.app";
/** 1200×630 JPEG social share preview image (WhatsApp / Discord / X compatible). */
export const OG_IMAGE_PATH = "/images/og-preview.jpg";
export const OG_STORY_IMAGE_PATH = "/images/og-server-248.jpg";

export function buildPageMetadata(params: {
  title: string;
  description: string;
  path: string;
  image?: string;
  imageAlt?: string;
}): Metadata {
  const fullTitle = `${params.title} · ${SITE_NAME}`;
  const imagePath = params.image || OG_IMAGE_PATH;
  const imageUrl = new URL(imagePath, SITE_URL).toString();
  const pageUrl = new URL(params.path, SITE_URL).toString();
  const imageAlt = params.imageAlt || `${SITE_NAME} — ${params.title}`;
  return {
    title: params.title,
    description: params.description,
    alternates: { canonical: pageUrl },
    openGraph: {
      title: fullTitle,
      description: params.description,
      siteName: SITE_NAME,
      type: "website",
      url: pageUrl,
      images: [
        {
          url: imageUrl,
          secureUrl: imageUrl,
          type: "image/jpeg",
          width: 1200,
          height: 630,
          alt: imageAlt
        }
      ]
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: params.description,
      images: [imageUrl]
    }
  };
}
