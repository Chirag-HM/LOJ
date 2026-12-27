"use client";

import { useEffect, useRef } from "react";
import { SERVER_STORY_COPY } from "@/content/copy";

interface FirePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  kind: "flame" | "smoke" | "ember" | "plume";
}

interface BurningHouseActProps {
  reducedMotion: boolean;
  onProgress?: (p: number) => void;
}

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Seamless pinned 420svh act bridging Frames 7 -> 8 -> 9:
 *  0.00-0.18: FAP / SIN / KTM words sink behind the dark silhouette house roof
 *  0.18-0.30: Attic & downstairs multi-pane windows ignite softly
 *  0.30-0.44: Quiet whispers appear + metallic flip-lighter rises from below
 *  0.44-0.56: Lighter tilts toward the chimney, sparks roof, drops away
 *  0.56-0.80: Procedural monochrome roaring fire engulfs house + camera pulls back + Frame 8 lines
 *  0.80-1.00: Billowing dark smoke bleaches sky into hazy gray mist -> seamless cut into Frame 9
 */
export function BurningHouseAct({ reducedMotion, onProgress }: BurningHouseActProps) {
  const wrapRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pRef = useRef(0);
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;

  // Refs updated directly at 60 FPS (zero React re-renders during scroll)
  const skyRef = useRef<HTMLDivElement | null>(null);
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const whisperRef = useRef<HTMLDivElement | null>(null);
  const standCueRef = useRef<HTMLParagraphElement | null>(null);
  const houseGroupRef = useRef<HTMLDivElement | null>(null);
  const winGlowRef = useRef<SVGGElement | null>(null);
  const winBlowRef = useRef<SVGGElement | null>(null);
  const lighterRef = useRef<HTMLDivElement | null>(null);
  const frame8WrapRef = useRef<HTMLDivElement | null>(null);
  const frame8LineRefs = useRef<Array<HTMLParagraphElement | null>>([]);
  const fogVeilRef = useRef<HTMLDivElement | null>(null);
  const grassFireRef = useRef<HTMLDivElement | null>(null);
  const marqueeTrackRef = useRef<HTMLDivElement | null>(null);
  const visibleRef = useRef(false);

  // Scroll -> CSS transforms & opacity (60 FPS)
  useEffect(() => {
    if (reducedMotion) return;
    let rafId = 0;
    let ticking = false;

    const apply = () => {
      ticking = false;
      const wrap = wrapRef.current;
      if (!wrap || document.hidden) return;
      const r = wrap.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      visibleRef.current = r.bottom > -vh * 0.2 && r.top < vh * 1.2;

      const total = Math.max(1, r.height - vh);
      const p = clamp(-r.top / total);
      pRef.current = p;
      onProgressRef.current?.(p);

      // Subtle top SVS marquee scroll-coupling while entering
      if (marqueeTrackRef.current) {
        const mShift = clamp((vh - r.top) / (vh * 2.2));
        marqueeTrackRef.current.style.transform = `translate3d(${(-mShift * 26).toFixed(2)}%, 0, 0)`;
      }

      // 1) Words FAP / SIN / KTM sink straight BEHIND the roof silhouette (0.00 -> 0.22)
      const sinkP = clamp(p / 0.22);
      const sinkEase = sinkP * sinkP;
      wordRefs.current.forEach((el, i) => {
        if (!el) return;
        const dropPx = sinkEase * (210 + i * 24);
        const fade = 1 - clamp((p - 0.16) / 0.08);
        el.style.transform = `translate3d(0, ${dropPx.toFixed(1)}px, 0)`;
        el.style.opacity = fade.toFixed(3);
      });

      // 2) Windows glow softly (0.16 -> 0.30) then blow out pure blazing white (0.56 -> 0.72)
      const wSoft = clamp((p - 0.16) / 0.14);
      const wBlow = clamp((p - 0.56) / 0.14);
      if (winGlowRef.current) winGlowRef.current.style.opacity = wSoft.toFixed(3);
      if (winBlowRef.current) winBlowRef.current.style.opacity = wBlow.toFixed(3);

      // 3) Quiet flanking whispers fade in (0.27 -> 0.37) and cleanly out before standCue (0.45 -> 0.51)
      if (whisperRef.current) {
        const wIn = clamp((p - 0.27) / 0.1);
        const wOut = 1 - clamp((p - 0.45) / 0.06);
        whisperRef.current.style.opacity = (wIn * wOut).toFixed(3);
        whisperRef.current.style.transform = `translate3d(0, ${((1 - wIn) * 14).toFixed(1)}px, 0)`;
      }

      // 4) Flip-lighter rises (0.28 -> 0.42), tilts toward roof (0.44 -> 0.52), drops away (0.52 -> 0.62)
      if (lighterRef.current) {
        const rise = clamp((p - 0.28) / 0.14);
        const tilt = clamp((p - 0.42) / 0.1);
        const drop = clamp((p - 0.52) / 0.1);
        const yPct = (1 - rise) * 120 + drop * 135;
        const rot = -14 * tilt;
        const op = rise > 0 && drop < 1 ? 1 - drop * 0.65 : 0;
        lighterRef.current.style.transform = `translate3d(${(-tilt * 28).toFixed(1)}px, ${yPct.toFixed(1)}%, 0) rotate(${rot.toFixed(1)}deg)`;
        lighterRef.current.style.opacity = op.toFixed(3);
      }

      // Quiet cue right beside house while igniting — strictly between whispers (0.51) and Frame 8 lines (0.65)
      if (standCueRef.current) {
        const sIn = clamp((p - 0.52) / 0.04);
        const sOut = 1 - clamp((p - 0.61) / 0.04);
        standCueRef.current.style.opacity = (sIn * sOut).toFixed(3);
      }

      // 5) Camera pullback as house burns wide into the smoky horizon (0.58 -> 0.90)
      const pull = clamp((p - 0.58) / 0.34);
      const pullEase = pull * (2 - pull);
      const scale = 1 - pullEase * 0.46;
      const transX = -pullEase * 12;
      const transY = pullEase * 14;
      if (houseGroupRef.current) {
        houseGroupRef.current.style.transform = `translate3d(${transX.toFixed(2)}%, ${transY.toFixed(2)}%, 0) scale(${scale.toFixed(3)})`;
      }

      // Reflected firelight pool shimmering on grass (0.58 -> 0.84)
      if (grassFireRef.current) {
        const gIn = clamp((p - 0.58) / 0.14);
        const gOut = 1 - clamp((p - 0.84) / 0.12);
        grassFireRef.current.style.opacity = (gIn * gOut * 0.85).toFixed(3);
      }

      // Frame 8 hand-drawn stacked lines drift cleanly through smoke (0.66 -> 0.94)
      if (frame8WrapRef.current) {
        const f8In = clamp((p - 0.66) / 0.06);
        const f8Out = 1 - clamp((p - 0.91) / 0.07);
        frame8WrapRef.current.style.opacity = (f8In * f8Out).toFixed(3);
        const lines = SERVER_STORY_COPY.frame8.lines.length;
        frame8LineRefs.current.forEach((el, i) => {
          if (!el) return;
          const local = clamp((p - (0.66 + (i / lines) * 0.16)) / 0.05);
          el.style.opacity = (0.2 + 0.8 * local).toFixed(3);
          el.style.transform = `translate3d(0, ${((1 - local) * 16).toFixed(1)}px, 0)`;
        });
      }

      // 6) Sky bleaches from pitch black -> hazy smoky gray matching Frame 9 seamlessly (0.76 -> 1.00)
      const mistP = clamp((p - 0.76) / 0.22);
      if (skyRef.current) {
        const lum = Math.round(5 + mistP * 118); // #050506 -> #7b7c7e
        skyRef.current.style.backgroundColor = `rgb(${lum}, ${lum}, ${lum + 2})`;
      }
      if (fogVeilRef.current) {
        // Transition veil straight into Frame 9's exact #23252a top haze on final 8%
        const endFade = clamp((p - 0.9) / 0.1);
        fogVeilRef.current.style.opacity = endFade.toFixed(3);
      }
    };

    const onScroll = () => {
      if (ticking || document.hidden) return;
      ticking = true;
      rafId = window.requestAnimationFrame(apply);
    };

    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [reducedMotion]);

  // Real procedural monochrome fire & billowing smoke simulation on 2D <canvas>
  useEffect(() => {
    if (reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = (canvas.width = window.innerWidth);
    let h = (canvas.height = window.innerHeight);
    let rafId = 0;
    const puffs: FirePuff[] = [];

    const onResize = () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    };

    const spawn = (kind: FirePuff["kind"], x: number, y: number, scaleFactor: number) => {
      if (puffs.length > 130) return;
      if (kind === "flame") {
        puffs.push({
          x: x + (Math.random() - 0.5) * 140 * scaleFactor,
          y: y + (Math.random() - 0.5) * 32 * scaleFactor,
          vx: (Math.random() - 0.5) * 1.1,
          vy: -(2.4 + Math.random() * 3.8) * Math.max(0.6, scaleFactor),
          r: (18 + Math.random() * 34) * Math.max(0.65, scaleFactor),
          life: 0,
          maxLife: 28 + Math.random() * 26,
          kind
        });
      } else if (kind === "smoke") {
        puffs.push({
          x: x + (Math.random() - 0.5) * 34 * scaleFactor,
          y,
          vx: (Math.random() - 0.35) * 0.55,
          vy: -(0.8 + Math.random() * 1.2),
          r: (10 + Math.random() * 22) * Math.max(0.65, scaleFactor),
          life: 0,
          maxLife: 65 + Math.random() * 40,
          kind
        });
      } else if (kind === "plume") {
        puffs.push({
          x: x + (Math.random() - 0.5) * w * 0.65,
          y: y + (Math.random() - 0.5) * h * 0.14,
          vx: 1.1 + Math.random() * 1.8,
          vy: -(0.9 + Math.random() * 1.9),
          r: 70 + Math.random() * 120,
          life: 0,
          maxLife: 90 + Math.random() * 40,
          kind
        });
      } else {
        puffs.push({
          x: x + (Math.random() - 0.5) * 190 * scaleFactor,
          y,
          vx: (Math.random() - 0.5) * 1.8,
          vy: -(2.5 + Math.random() * 3.2),
          r: 1.4 + Math.random() * 2,
          life: 0,
          maxLife: 45 + Math.random() * 35,
          kind
        });
      }
    };

    const tick = () => {
      if (!document.hidden && visibleRef.current) {
        const p = pRef.current;
        ctx.clearRect(0, 0, w, h);

        // Compute house screen center matching CSS camera pullback
        const pull = clamp((p - 0.58) / 0.34);
        const pullEase = pull * (2 - pull);
        const scale = 1 - pullEase * 0.46;
        const hx = w * (0.29 - pullEase * 0.09); // slightly left of center like reference
        const hy = h * (0.58 + pullEase * 0.12);

        // 1) Gentle chimney smoke always rising
        if (p < 0.72 && Math.random() < 0.35) {
          spawn("smoke", hx + 86 * scale, hy - 78 * scale, scale);
        }

        // 2) Ignition puff behind chimney when lighter tilts (0.44 - 0.58)
        if (p >= 0.44 && p < 0.6 && Math.random() < 0.75) {
          spawn("flame", hx + 56 * scale, hy - 48 * scale, scale * 0.65);
        }

        // 3) Full monochrome inferno engulfing the house (0.56 - 0.96)
        if (p >= 0.55) {
          const intensity = clamp((p - 0.55) / 0.14);
          const count = Math.ceil(intensity * 3);
          for (let k = 0; k < count; k++) {
            spawn("flame", hx, hy - 40 * scale, scale * (0.9 + intensity * 0.55));
          }
          if (Math.random() < 0.55) spawn("ember", hx, hy - 18 * scale, scale);
        }

        // 4) Rolling dark charcoal smoke sweeping across bleached gray sky (0.76 - 1.00)
        if (p >= 0.75 && Math.random() < 0.7) {
          spawn("plume", w * 0.45, h * 0.44, 1);
        }

        // Update & render every puff
        for (let i = puffs.length - 1; i >= 0; i--) {
          const pf = puffs[i];
          pf.life += 1;
          if (pf.life >= pf.maxLife) {
            puffs.splice(i, 1);
            continue;
          }
          const t = pf.life / pf.maxLife;
          pf.x += pf.vx + Math.sin(pf.life * 0.08 + i) * 0.35;
          pf.y += pf.vy;
          if (pf.kind === "flame") {
            const rad = pf.r * (1 - t * 0.45);
            const alpha = (1 - t) * 0.42;
            const g = ctx.createRadialGradient(pf.x, pf.y, 0, pf.x, pf.y, rad);
            g.addColorStop(0, `rgba(255,255,252,${alpha.toFixed(3)})`);
            g.addColorStop(0.45, `rgba(220,222,226,${(alpha * 0.7).toFixed(3)})`);
            g.addColorStop(1, "rgba(110,112,118,0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(pf.x, pf.y, rad, 0, Math.PI * 2);
            ctx.fill();
          } else if (pf.kind === "smoke") {
            const rad = pf.r * (1 + t * 1.4);
            const alpha = (1 - t) * 0.16;
            const g = ctx.createRadialGradient(pf.x, pf.y, 0, pf.x, pf.y, rad);
            g.addColorStop(0, `rgba(180,182,188,${alpha.toFixed(3)})`);
            g.addColorStop(1, "rgba(90,92,98,0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(pf.x, pf.y, rad, 0, Math.PI * 2);
            ctx.fill();
          } else if (pf.kind === "plume") {
            const rad = pf.r * (1 + t * 0.65);
            const alpha = Math.sin(t * Math.PI) * 0.24;
            const g = ctx.createRadialGradient(pf.x, pf.y, 0, pf.x, pf.y, rad);
            g.addColorStop(0, `rgba(16,17,20,${alpha.toFixed(3)})`);
            g.addColorStop(1, "rgba(16,17,20,0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(pf.x, pf.y, rad, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(255,255,255,${((1 - t) * 0.85).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener("resize", onResize, { passive: true });
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
    };
  }, [reducedMotion]);

  return (
    <section
      id="frame-7"
      ref={wrapRef}
      className={`bh-act ${reducedMotion ? "bh-reduced" : ""}`}
      aria-label="SvS burning house transition"
    >
      {/* Hidden anchor halfway through so #frame-8 links still work */}
      <div id="frame-8" className="bh-mid-anchor" aria-hidden="true" />

      <div ref={skyRef} className="bh-sticky">
        {/* Scroll-linked SVS marquee header */}
        <div className="nf-marquee bh-marquee" aria-hidden="true">
          <div ref={marqueeTrackRef} className="nf-marquee-track">
            <span>{SERVER_STORY_COPY.frame7.marquee}</span>
            <span>{SERVER_STORY_COPY.frame7.marquee}</span>
            <span>{SERVER_STORY_COPY.frame7.marquee}</span>
            <span>{SERVER_STORY_COPY.frame7.marquee}</span>
          </div>
        </div>

        {/* Sinking words BEHIND the house roof silhouette */}
        <div className="bh-sinking-words" aria-hidden="true">
          {["FAP", "SIN", "KTM"].map((word, i) => (
            <span
              key={word}
              ref={(el) => {
                wordRefs.current[i] = el;
              }}
              className={`bh-sink-word w${i}`}
            >
              {word}
            </span>
          ))}
        </div>

        {/* Procedural monochrome fire & smoke canvas (behind roof? NO: roaring above/around house) */}
        {!reducedMotion && <canvas ref={canvasRef} className="bh-fire-canvas" aria-hidden="true" />}

        {/* Distant treeline horizon & foreground field grass */}
        <div className="bh-horizon" aria-hidden="true">
          <svg viewBox="0 0 1440 160" preserveAspectRatio="none">
            <path
              d="M0,160 L0,96 L40,84 L75,98 L120,76 L170,92 L225,82 L270,98 L330,86 L390,94 L445,74 L500,90 L555,80 L610,96 L675,78 L735,92 L790,72 L845,88 L905,76 L960,94 L1025,80 L1085,96 L1150,74 L1210,90 L1275,78 L1335,92 L1395,82 L1440,94 L1440,160 Z"
              fill="#0b0c0e"
            />
          </svg>
        </div>
        <div ref={grassFireRef} className="bh-grass-fire" aria-hidden="true" />
        <div className="bh-ground" aria-hidden="true" />

        {/* Noir silhouette house (in FRONT of sinking words so roof cleanly clips them!) */}
        <div ref={houseGroupRef} className="bh-house-wrap">
          <svg className="bh-house-svg" viewBox="0 0 560 320" aria-hidden="true">
            {/* Gnarled leafless tree left of house */}
            <g stroke="#0c0d0f" strokeLinecap="round" fill="none">
              <path d="M98,278 L96,170 L80,126 M96,170 L114,132 M90,152 L58,128 M104,158 L134,138 M80,126 L62,102 M80,126 L94,96 M114,132 L136,106" strokeWidth="4" />
              <path d="M62,102 L48,88 M136,106 L152,94 M58,128 L38,118" strokeWidth="2" />
            </g>
            {/* Fence posts along horizon */}
            <g stroke="rgba(180,182,188,.18)" strokeWidth="2">
              <line x1="20" y1="262" x2="20" y2="282" />
              <line x1="60" y1="264" x2="60" y2="282" />
              <line x1="452" y1="262" x2="452" y2="282" />
              <line x1="504" y1="264" x2="504" y2="282" />
            </g>
            {/* House antenna behind chimney */}
            <g stroke="rgba(236,234,228,.22)" strokeWidth="1.5">
              <line x1="364" y1="100" x2="364" y2="140" />
              <line x1="346" y1="110" x2="382" y2="110" />
              <line x1="352" y1="120" x2="376" y2="120" />
            </g>
            {/* Chimney */}
            <rect x="350" y="128" width="28" height="44" fill="#070809" stroke="rgba(236,234,228,.16)" strokeWidth="1" />
            {/* Main gable house & side wing */}
            <polygon points="154,186 244,82 334,186" fill="#060708" stroke="rgba(236,234,228,.18)" strokeWidth="1.2" />
            <rect x="168" y="184" width="152" height="96" fill="#050607" stroke="rgba(236,234,228,.16)" strokeWidth="1.2" />
            <polygon points="320,188 320,148 418,148 438,188" fill="#070809" stroke="rgba(236,234,228,.16)" strokeWidth="1.2" />
            <rect x="320" y="188" width="108" height="92" fill="#050607" stroke="rgba(236,234,228,.14)" strokeWidth="1.2" />

            {/* Soft glowing bone-white windows (beat 2) */}
            <g ref={winGlowRef} className="bh-win-soft">
              <rect x="228" y="122" width="32" height="36" fill="#d8dae0" opacity="0.88" />
              <rect x="194" y="204" width="52" height="44" fill="#cfd2da" opacity="0.88" />
              <rect x="336" y="206" width="36" height="38" fill="#c8cbd4" opacity="0.85" />
              <rect x="386" y="210" width="22" height="34" fill="#c0c3cc" opacity="0.8" />
            </g>

            {/* Blown-out pure blazing white windows during inferno (beat 5) */}
            <g ref={winBlowRef} className="bh-win-blow">
              <rect x="228" y="122" width="32" height="36" fill="#ffffff" />
              <rect x="194" y="204" width="52" height="44" fill="#ffffff" />
              <rect x="336" y="206" width="36" height="38" fill="#ffffff" />
              <rect x="386" y="210" width="22" height="34" fill="#ffffff" />
            </g>

            {/* Dark window muntin frames */}
            <g stroke="#060708" strokeWidth="2.5">
              <line x1="244" y1="122" x2="244" y2="158" />
              <line x1="228" y1="140" x2="260" y2="140" />
              <line x1="220" y1="204" x2="220" y2="248" />
              <line x1="194" y1="226" x2="246" y2="226" />
              <line x1="354" y1="206" x2="354" y2="244" />
              <line x1="336" y1="225" x2="372" y2="225" />
            </g>
          </svg>
        </div>

        {/* Quiet whispered Server 248 trio (beat 3) */}
        <div ref={whisperRef} className="bh-whispers" aria-hidden="true">
          <span>ONE HOUSE.<br />THREE ALLIANCES.</span>
          <span>YOU DON&apos;T HAVE<br />TO BURN ALONE.</span>
          <span>WHEN SVS CALLS,<br />WE STAND AS ONE.</span>
        </div>

        {/* Quiet cue while house ignites (beat 4-5) */}
        <p ref={standCueRef} className="bh-stand-cue">
          {SERVER_STORY_COPY.frame6.svsExplain}
        </p>

        {/* Rising dark metallic flip-lighter (beat 3-4) */}
        <div ref={lighterRef} className="bh-lighter" aria-hidden="true">
          <svg viewBox="0 0 90 210" width="90" height="210">
            <defs>
              <linearGradient id="bhMetal" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#1b1c20" />
                <stop offset="28%" stopColor="#08090a" />
                <stop offset="76%" stopColor="#141518" />
                <stop offset="100%" stopColor="#2a2b30" />
              </linearGradient>
            </defs>
            {/* Swaying live flame */}
            <path className="bh-l-flame" d="M36,6 C47,36 49,54 36,68 C23,54 25,36 36,6 Z" fill="#f3f3f0" />
            <path className="bh-l-core" d="M36,24 C42,42 42,54 36,66 C30,54 30,42 36,24 Z" fill="#ffffff" />
            {/* Open flip lid */}
            <path d="M52,82 L72,58 L82,66 L64,90 Z" fill="#17181c" stroke="rgba(236,234,228,.35)" strokeWidth="1.2" />
            {/* Chimney wheel */}
            <rect x="26" y="68" width="22" height="18" fill="#232428" stroke="rgba(236,234,228,.32)" strokeWidth="1" />
            <circle cx="52" cy="76" r="6" fill="#1e1f24" stroke="rgba(236,234,228,.4)" strokeWidth="1" />
            {/* Tall dark lighter casing */}
            <rect x="18" y="86" width="54" height="118" rx="4" fill="url(#bhMetal)" stroke="rgba(236,234,228,.28)" strokeWidth="1.2" />
            <line x1="25" y1="96" x2="25" y2="194" stroke="rgba(236,234,228,.16)" strokeWidth="1" />
          </svg>
        </div>

        {/* Frame 8 hand-drawn stacked lines inside the burning house smoke (beat 5-6) */}
        <div ref={frame8WrapRef} className="bh-frame8-lines">
          {SERVER_STORY_COPY.frame8.lines.map((line, i) => (
            <p
              key={line}
              ref={(el) => {
                frame8LineRefs.current[i] = el;
              }}
              className="bh-f8-line"
            >
              {line}
            </p>
          ))}
        </div>

        {/* Seamless hazy gray fog veil melting straight into Frame 9's top edge */}
        <div ref={fogVeilRef} className="bh-fog-cut" aria-hidden="true" />
      </div>
    </section>
  );
}
