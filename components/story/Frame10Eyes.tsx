import Link from "next/link";
import { SERVER_STORY_COPY } from "@/content/copy";
import type { Frame10EyesSelection } from "@/lib/story/calc";

interface Frame10EyesProps {
  sectionRef: React.MutableRefObject<HTMLElement | null>;
  media: Frame10EyesSelection;
  returningCompleted: boolean;
  onReplay: () => void;
}

function StaticEyeSvg({ side }: { side: "left" | "right" }) {
  const isLeft = side === "left";
  const clipId = isLeft ? "f10StaticClipL" : "f10StaticClipR";
  const irisGradId = isLeft ? "f10StaticIrisL" : "f10StaticIrisR";
  const coreGradId = isLeft ? "f10StaticCoreL" : "f10StaticCoreR";
  const topFadeId = isLeft ? "f10StaticTopL" : "f10StaticTopR";
  const cx = isLeft ? 166 : 154;
  const cy = 104;

  // Wide predatory eye silhouette curving downward toward the center bridge
  const eyePath = isLeft
    ? "M20,66 C82,66 196,86 296,108 C276,174 214,198 152,194 C84,190 34,150 20,66 Z"
    : "M300,66 C238,66 124,86 24,108 C44,174 106,198 168,194 C236,190 286,150 300,66 Z";

  // Concentric crescent lower arcs inspired by the layered crimson graphic look
  const lowerArcs = isLeft
    ? [
        { d: "M32,140 C66,190 116,208 170,206 C224,204 266,182 288,136", o: 0.52, w: 2.2 },
        { d: "M46,158 C80,202 126,216 176,214 C224,212 258,194 280,152", o: 0.36, w: 1.5 },
        { d: "M64,176 C96,212 134,224 180,222 C220,220 250,204 270,170", o: 0.24, w: 1.2 },
        { d: "M86,192 C116,218 148,228 184,226 C216,224 240,214 256,190", o: 0.14, w: 1.0 }
      ]
    : [
        { d: "M288,140 C254,190 204,208 150,206 C96,204 54,182 32,136", o: 0.52, w: 2.2 },
        { d: "M274,158 C240,202 194,216 144,214 C96,212 62,194 40,152", o: 0.36, w: 1.5 },
        { d: "M256,176 C224,212 186,224 140,222 C100,220 70,204 50,170", o: 0.24, w: 1.2 },
        { d: "M234,192 C204,218 172,228 136,226 C104,224 80,214 64,190", o: 0.14, w: 1.0 }
      ];

  return (
    <div className={`f10-eye f10-eye-${side}`}>
      {/* Static pre-blurred crimson glow behind each eye (no animation) */}
      <div className="f10-eye-glow" aria-hidden="true" />
      <svg className="f10-eye-svg" viewBox="0 0 320 236" aria-hidden="true">
        <defs>
          <radialGradient id={irisGradId} cx="50%" cy="62%" r="58%">
            <stop offset="0%" stopColor="#ff1744" stopOpacity="1" />
            <stop offset="56%" stopColor="#b80d2c" stopOpacity="0.98" />
            <stop offset="100%" stopColor="#5e0716" stopOpacity="1" />
          </radialGradient>
          <radialGradient id={coreGradId} cx="50%" cy="46%" r="52%">
            <stop offset="0%" stopColor="#260309" stopOpacity="0.95" />
            <stop offset="70%" stopColor="#5c0818" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#8c0d24" stopOpacity="0.2" />
          </radialGradient>
          <linearGradient id={topFadeId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#050304" stopOpacity="1" />
            <stop offset="32%" stopColor="#050304" stopOpacity="0.86" />
            <stop offset="68%" stopColor="#050304" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#050304" stopOpacity="0" />
          </linearGradient>
          <clipPath id={clipId}>
            <path d={eyePath} />
          </clipPath>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          <g className="f10-iris-soft">
            <circle cx={cx} cy={cy + 8} r="108" fill={`url(#${irisGradId})`} />
            {/* Layered dark crimson concentric iris bands */}
            <circle cx={cx} cy={cy + 4} r="72" fill={`url(#${coreGradId})`} />
            <path
              d={
                isLeft
                  ? `M${cx - 58},${cy + 26} A62,62 0 0 0 ${cx + 58},${cy + 26} A44,44 0 0 1 ${cx - 58},${cy + 26} Z`
                  : `M${cx + 58},${cy + 26} A62,62 0 0 1 ${cx - 58},${cy + 26} A44,44 0 0 0 ${cx + 58},${cy + 26} Z`
              }
              fill="rgba(255,34,74,0.68)"
            />
            <circle cx={cx} cy={cy - 2} r="36" fill="#2c040b" opacity="0.92" />
          </g>
          {/* Soft upper lid shadow blending seamlessly into #050304 */}
          <rect x="0" y="0" width="320" height="156" fill={`url(#${topFadeId})`} />
        </g>

        <g fill="none" stroke="#c91233" strokeLinecap="round">
          {lowerArcs.map((arc, idx) => (
            <path key={idx} d={arc.d} strokeWidth={arc.w} opacity={arc.o} />
          ))}
        </g>
      </svg>
    </div>
  );
}

/**
 * FRAME 10: Static crimson eyes artwork in near-black darkness (#050304).
 * - Zero motion: no pointer tracking, no blinking, no glow pulse, no moving grain.
 * - Uses <picture> with public/story/eyes.webp (1920x1080) and eyes-mobile.webp (1080x1350) when available.
 * - Falls back to static SVG eyes until the WebP files exist.
 */
export function Frame10Eyes({
  sectionRef,
  media,
  returningCompleted,
  onReplay
}: Frame10EyesProps) {
  return (
    <section
      id="frame-10"
      ref={(el) => {
        sectionRef.current = el;
      }}
      className="f10-scene"
      aria-label="Join Server 248"
    >
      {/* Top 45svh decorative art layer (never overlaps headline or links) */}
      <div className="f10-art-layer" aria-hidden="true">
        {media.mode === "picture" ? (
          <picture className="f10-art-picture">
            <source
              media="(max-width: 640px)"
              srcSet={media.mobileSrc}
              width={1080}
              height={1350}
            />
            <img
              src={media.desktopSrc}
              alt=""
              width={1920}
              height={1080}
              loading="lazy"
              decoding="async"
              className="f10-art-img"
            />
          </picture>
        ) : (
          <div className="f10-eyes-row">
            <StaticEyeSvg side="left" />
            <StaticEyeSvg side="right" />
          </div>
        )}
        {/* Soft bottom gradient so overlaid/below text keeps >= 4.5:1 contrast */}
        <div className="f10-art-scrim" />
      </div>

      {/* Single static film grain texture (zero animation) */}
      <div className="f10-grain" aria-hidden="true" />

      {/* Headline and links positioned strictly below the top 45svh eye artwork */}
      <div className="f10-content">
        <h2 className="f10-title">
          <span className="f10-line">
            <span className="f10-w">BE PART OF</span>{" "}
            <span className="f10-r">US</span>
          </span>
          <span className="f10-line">
            <span className="f10-w">OR</span>{" "}
            <span className="f10-g">ELSE...</span>
          </span>
        </h2>

        <nav className="f10-deck" aria-label="Quick command links">
          {SERVER_STORY_COPY.frame10.links.map((lk) => (
            <Link key={lk.href} href={lk.href} className="f10-deck-link">
              {lk.label}
            </Link>
          ))}
        </nav>

        {returningCompleted && (
          <button type="button" className="nf-raw-btn f10-replay" onClick={onReplay}>
            {SERVER_STORY_COPY.replayStoryBtn}
          </button>
        )}
      </div>
    </section>
  );
}
