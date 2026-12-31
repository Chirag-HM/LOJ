"use client";

import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform
} from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChapterProgressRail,
  CinemaConstellationCanvas,
  ClickRippleLayer,
  CommandPalette,
  MagneticButton,
  MorphingShapeSvg,
  STORY_CHAPTERS,
  TelemetryClockBadge,
  useSoundPulse,
  type CmdEntry
} from "@/components/story/CinemaFx";
import type { ActiveAlliance } from "@/lib/alliances";
import type { ServerResultEntry } from "@/lib/story/types";

interface Server248CinemaIntroProps {
  alliances: ActiveAlliance[];
  gbkMention: string;
  results: ServerResultEntry[];
  reducedMotion: boolean;
  onJumpToOrbit: (allianceTag?: string) => void;
}

const EVENT_STRIP = [
  {
    idx: "01",
    slug: "svs",
    name: "SvS",
    tag: "SERVER VS SERVER",
    color: "#e83a2d",
    desc: "Two phases. Every alliance on one clock.",
    detail: "Prep sets the stage. War decides the banner.",
    href: "/guides#svs-war"
  },
  {
    idx: "02",
    slug: "crystal-clash",
    name: "Crystal Clash",
    tag: "LEGION CONTROL",
    color: "#38d9e8",
    desc: "Split squads holding nodes across the map.",
    detail: "Discipline beats raw power on split lanes.",
    href: "/guides#crystal-clash"
  },
  {
    idx: "03",
    slug: "cage",
    name: "Cage",
    tag: "BOSS RALLY",
    color: "#e6be6a",
    desc: "Lead clean. Join with your best 1st skill.",
    detail: "Sync launch windows in your alliance tab.",
    href: "/guides#cage"
  },
  {
    idx: "04",
    slug: "turmoil-surge",
    name: "Turmoil Surge",
    tag: "ALL-OUT DEFENSE",
    color: "#ff7a29",
    desc: "Hold the line when waves converge.",
    detail: "Reinforce fast and rotate shields cleanly.",
    href: "/guides#turmoil-surge"
  },
  {
    idx: "05",
    slug: "sandsea",
    name: "Sandsea",
    tag: "ROUTE STRATEGY",
    color: "#d4b483",
    desc: "Timing, lanes, and disciplined pivots.",
    detail: "Call routes early so every squad commits.",
    href: "/guides#sandsea-conquest"
  }
] as const;

const ENDURE_LETTERS = ["E", "N", "D", "U", "R", "E", "."] as const;
const SPREAD_WORDS = ["cause", "we", "have", "3", "alliances"] as const;
const OATH_LINES = [
  "I stand with Server 248.",
  "I respect every alliance.",
  "I back the plan when SvS begins.",
  "Different tags, one community."
] as const;

const OATH_KEY = "loj-s248-oath-v1";
const SEAL_R = 86;
const SEAL_C = 2 * Math.PI * SEAL_R;
const HOLD_MS = 3000;

function AllianceCrest({ tag, color, size = 38 }: { tag: string; color: string; size?: number }) {
  if (tag === "FAP") {
    return (
      <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
        <polygon points="32,6 56,32 32,58 8,32" fill="none" stroke={color} strokeWidth="2.4" />
        <polygon points="32,16 46,32 32,48 18,32" fill="none" stroke={color} strokeWidth="1.2" opacity="0.65" />
        <circle cx="32" cy="32" r="4.5" fill={color} />
      </svg>
    );
  }
  if (tag === "SIN") {
    return (
      <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
        <circle cx="32" cy="32" r="23" fill="none" stroke={color} strokeWidth="2.4" />
        <path d="M18,23 L32,12 L46,23 L32,37 Z" fill="none" stroke={color} strokeWidth="2" />
        <circle cx="32" cy="48" r="3" fill={color} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <polygon points="32,6 54,19 54,45 32,58 10,45 10,19" fill="none" stroke={color} strokeWidth="2.4" />
      <path d="M22,40 L22,26 L32,19 L42,26 L42,40 Z" fill="none" stroke={color} strokeWidth="2" />
      <line x1="19" y1="44" x2="45" y2="44" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function EventGlyph({ slug, color }: { slug: string; color: string }) {
  if (slug === "svs") {
    return (
      <svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true">
        <polygon points="24,4 42,14 42,34 24,44 6,34 6,14" fill="none" stroke={color} strokeWidth="2" />
        <line x1="15" y1="33" x2="33" y2="15" stroke={color} strokeWidth="2.4" />
        <line x1="15" y1="15" x2="33" y2="33" stroke={color} strokeWidth="2.4" />
      </svg>
    );
  }
  if (slug === "crystal-clash") {
    return (
      <svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true">
        <polygon points="24,4 38,24 24,44 10,24" fill="none" stroke={color} strokeWidth="2.2" />
        <polygon points="24,14 31,24 24,34 17,24" fill={color} opacity="0.55" />
      </svg>
    );
  }
  if (slug === "cage") {
    return (
      <svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true">
        <rect x="8" y="8" width="32" height="32" fill="none" stroke={color} strokeWidth="2" />
        <line x1="18" y1="8" x2="18" y2="40" stroke={color} strokeWidth="1.6" />
        <line x1="30" y1="8" x2="30" y2="40" stroke={color} strokeWidth="1.6" />
        <circle cx="24" cy="24" r="4" fill={color} />
      </svg>
    );
  }
  if (slug === "turmoil-surge") {
    return (
      <svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true">
        <polyline points="4,30 14,18 22,28 32,10 44,24" fill="none" stroke={color} strokeWidth="2.4" strokeLinejoin="round" />
        <line x1="6" y1="38" x2="42" y2="38" stroke={color} strokeWidth="1.5" opacity="0.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true">
      <path d="M4,34 Q14,18 24,26 T44,18" fill="none" stroke={color} strokeWidth="2.4" />
      <path d="M4,40 Q18,28 30,34 T44,28" fill="none" stroke={color} strokeWidth="1.6" opacity="0.6" />
      <circle cx="34" cy="12" r="3.5" fill={color} />
    </svg>
  );
}

/**
 * Full-featured Framer Motion cinematic intro on /server-248:
 *  - Multi-layer parallax, pin-and-reveal, camera zoom through 248, horizontal film strip,
 *    scroll-controlled depth, morphing polygon crest, and wipe chapter dividers.
 *  - Mouse-following spotlight, cursor comet trail, constellation web, 3D tilt alliance cards,
 *    hover-to-reveal event details, click-to-expand emblem modal, magnetic buttons,
 *    animated progress gauge & chapter dots, global click ripples, and optional sound-reactive FX.
 */
export function Server248CinemaIntro({
  alliances,
  gbkMention,
  results,
  reducedMotion,
  onJumpToOrbit
}: Server248CinemaIntroProps) {
  const router = useRouter();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const manifestoRef = useRef<HTMLElement | null>(null);
  const stripRef = useRef<HTMLElement | null>(null);
  const deckRef = useRef<HTMLElement | null>(null);
  const weirdRef = useRef<HTMLElement | null>(null);
  const oathRef = useRef<HTMLElement | null>(null);

  // Futuristic interactive state: radar sweep & command terminal
  const [scanSeq, setScanSeq] = useState(0);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [velocity, setVelocity] = useState(0);

  // Sound-reactive amplitude ref (0..1, optional, strictly OFF by default)
  const soundLevelRef = useRef(0);
  const sound = useSoundPulse(soundLevelRef);

  // Full-DOCUMENT progress & active chapter detection across ALL 10 frames (stops ONLY at bottom of Frame 10!)
  const [chapterPct, setChapterPct] = useState(0);
  const [activeChapIdx, setActiveChapIdx] = useState(0);
  useEffect(() => {
    let lastY = window.scrollY;
    let lastT = performance.now();
    let decayId = 0;

    const updateDocScroll = () => {
      const vh = window.innerHeight || 1;
      const docMax = Math.max(1, document.documentElement.scrollHeight - vh);
      const y = window.scrollY;
      const p = Math.max(0, Math.min(1, y / docMax));
      setChapterPct(p);

      // Compute smooth scroll velocity readout
      const now = performance.now();
      const dt = Math.max(16, now - lastT);
      const vel = Math.min(9.9, Math.abs(y - lastY) / dt);
      setVelocity(vel);
      lastY = y;
      lastT = now;
      if (decayId) window.clearTimeout(decayId);
      decayId = window.setTimeout(() => setVelocity(0), 180);

      // Detect active chapter by real viewport midpoint
      const mid = vh * 0.48;
      let detected = 0;
      for (let i = 0; i < STORY_CHAPTERS.length; i++) {
        const el = document.getElementById(STORY_CHAPTERS[i].id);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.top <= mid) detected = i;
      }
      setActiveChapIdx(detected);
    };

    updateDocScroll();
    window.addEventListener("scroll", updateDocScroll, { passive: true });
    window.addEventListener("resize", updateDocScroll, { passive: true });
    return () => {
      if (decayId) window.clearTimeout(decayId);
      window.removeEventListener("scroll", updateDocScroll);
      window.removeEventListener("resize", updateDocScroll);
    };
  }, []);

  // Keyboard shortcut "/" or Ctrl+K to open command terminal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const triggerRadarScan = useCallback(() => {
    setScanSeq((n) => n + 1);
  }, []);

  const cmdEntries = useMemo<CmdEntry[]>(
    () => [
      { cmd: "scan", label: "Trigger radar pulse sweep", group: "ACTION", run: triggerRadarScan },
      { cmd: "orbit", label: "Jump to rotating alliance orbit", group: "STORY", run: () => document.getElementById("orbit")?.scrollIntoView({ behavior: "smooth" }) },
      { cmd: "fap", label: "Open FAP - 248 dossier", group: "ALLIANCE", run: () => router.push("/server-248/alliances/fap") },
      { cmd: "sin", label: "Open SIN - 248 dossier", group: "ALLIANCE", run: () => router.push("/server-248/alliances/sin") },
      { cmd: "ktm", label: "Open KTM - 248 dossier", group: "ALLIANCE", run: () => router.push("/server-248/alliances/ktm") },
      { cmd: "playbook", label: "Jump to 5-event horizontal film strip", group: "STORY", run: () => document.getElementById("frame-4")?.scrollIntoView({ behavior: "smooth" }) },
      { cmd: "record", label: "Jump to fanned war record", group: "STORY", run: () => document.getElementById("sc-deck")?.scrollIntoView({ behavior: "smooth" }) },
      { cmd: "oath", label: "Jump to 248 Oath seal", group: "STORY", run: () => document.getElementById("sc-oath")?.scrollIntoView({ behavior: "smooth" }) },
      { cmd: "svs", label: "Jump to SvS teaser (Frame 6)", group: "STORY", run: () => document.getElementById("frame-6")?.scrollIntoView({ behavior: "smooth" }) },
      { cmd: "fire", label: "Jump to Burning House (Frames 7-8)", group: "STORY", run: () => document.getElementById("frame-7")?.scrollIntoView({ behavior: "smooth" }) },
      { cmd: "glass", label: "Jump to Frosted Glass (Frame 9)", group: "STORY", run: () => document.getElementById("frame-9")?.scrollIntoView({ behavior: "smooth" }) },
      { cmd: "eyes", label: "Jump to Finale Eyes (Frame 10)", group: "STORY", run: () => document.getElementById("frame-10")?.scrollIntoView({ behavior: "smooth" }) },
      { cmd: "planner", label: "Open Growth Planner", group: "APP", run: () => router.push("/planner") },
      { cmd: "heroes", label: "Open Hero Database", group: "APP", run: () => router.push("/heroes") },
      { cmd: "war", label: "Open War Room", group: "APP", run: () => router.push("/war-room") }
    ],
    [router, triggerRadarScan]
  );

  // Pointer-reactive hero spotlight + hairline crosshair + radial follow glow
  const ptrRawX = useMotionValue(0);
  const ptrRawY = useMotionValue(0);
  const ptrPctX = useMotionValue(50);
  const ptrPctY = useMotionValue(42);
  const ptrX = useSpring(ptrRawX, { stiffness: 120, damping: 24, mass: 0.5 });
  const spotX = useTransform(ptrX, [-1, 1], [-130, 130]);
  const wordDriftX = useTransform(ptrX, [-1, 1], [30, -30]);
  const followGlow = useTransform(
    [ptrPctX, ptrPctY],
    ([lx, ly]) =>
      `radial-gradient(circle 420px at ${lx}% ${ly}%, rgba(230,190,106,0.14) 0%, transparent 70%)`
  );
  const [cursorXY, setCursorXY] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false
  });

  // Act I Hero — camera zoom STRAIGHT THROUGH "248" + multi-layer parallax
  const { scrollYProgress: heroP } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"]
  });
  const hero248Scale = useTransform(heroP, [0, 0.75, 1], [1, 1.8, 2.75]);
  const hero248Op = useTransform(heroP, [0, 0.68, 0.96], [1, 0.82, 0]);
  const heroFgY = useTransform(heroP, [0, 0.7], [0, -110]);
  const heroFgOp = useTransform(heroP, [0, 0.55], [1, 0]);
  const heroWatermarkX = useTransform(heroP, [0, 1], [0, -180]);
  const heroGridY = useTransform(heroP, [0, 1], [0, 56]);

  // Act II 3-Beat Kinetic Typography Slams + morphing SVG shape
  const { scrollYProgress: manP } = useScroll({
    target: manifestoRef,
    offset: ["start start", "end end"]
  });
  const [morphStep, setMorphStep] = useState(0);
  useEffect(() => {
    return manP.on("change", (v) => {
      const next = v < 0.32 ? 0 : v < 0.66 ? 1 : 2;
      setMorphStep((prev) => (prev === next ? prev : next));
    });
  }, [manP]);

  const riseOp = useTransform(manP, [0, 0.06, 0.27, 0.34], [1, 1, 1, 0]);
  const riseY = useTransform(manP, [0, 0.08, 0.28, 0.34], [18, 0, 0, -48]);
  const riseScale = useTransform(manP, [0, 0.14, 0.34], [0.92, 1.02, 1.08]);
  const slash0 = useTransform(manP, [0.06, 0.15], [0, 1]);
  const slash1 = useTransform(manP, [0.1, 0.19], [0, 1]);
  const slash2 = useTransform(manP, [0.14, 0.23], [0, 1]);

  const uniteOp = useTransform(manP, [0.3, 0.38, 0.6, 0.67], [0, 1, 1, 0]);
  const uniteConeOp = useTransform(manP, [0.31, 0.42, 0.6, 0.67], [0, 1, 0.9, 0]);
  const uniteScale = useTransform(manP, [0.31, 0.46, 0.66], [0.88, 1.02, 1.06]);
  const crestDropY = useTransform(manP, [0.36, 0.47], [-110, 0]);
  const crestDropRot = useTransform(manP, [0.36, 0.48], [-16, -6]);

  const endureOp = useTransform(manP, [0.64, 0.72, 0.98], [0, 1, 1]);
  const scatterP = useTransform(manP, [0.76, 0.96], [0, 1]);
  const scatterWhisperOp = useTransform(manP, [0.81, 0.94], [0, 1]);

  const l0x = useTransform(scatterP, [0, 1], [0, -140]);
  const l0y = useTransform(scatterP, [0, 1], [0, 96]);
  const l0r = useTransform(scatterP, [0, 1], [0, -28]);
  const l1x = useTransform(scatterP, [0, 1], [0, -72]);
  const l1y = useTransform(scatterP, [0, 1], [0, -74]);
  const l1r = useTransform(scatterP, [0, 1], [0, 22]);
  const l2x = useTransform(scatterP, [0, 1], [0, -22]);
  const l2y = useTransform(scatterP, [0, 1], [0, 124]);
  const l2r = useTransform(scatterP, [0, 1], [0, -18]);
  const l3x = useTransform(scatterP, [0, 1], [0, 18]);
  const l3y = useTransform(scatterP, [0, 1], [0, -68]);
  const l3r = useTransform(scatterP, [0, 1], [0, 15]);
  const l4x = useTransform(scatterP, [0, 1], [0, 68]);
  const l4y = useTransform(scatterP, [0, 1], [0, 108]);
  const l4r = useTransform(scatterP, [0, 1], [0, -24]);
  const l5x = useTransform(scatterP, [0, 1], [0, 128]);
  const l5y = useTransform(scatterP, [0, 1], [0, -72]);
  const l5r = useTransform(scatterP, [0, 1], [0, 26]);
  const l6x = useTransform(scatterP, [0, 1], [0, 185]);
  const l6y = useTransform(scatterP, [0, 1], [0, 118]);
  const l6r = useTransform(scatterP, [0, 1], [0, 42]);
  const letterTransforms = [
    { x: l0x, y: l0y, rotate: l0r },
    { x: l1x, y: l1y, rotate: l1r },
    { x: l2x, y: l2y, rotate: l2r },
    { x: l3x, y: l3y, rotate: l3r },
    { x: l4x, y: l4y, rotate: l4r },
    { x: l5x, y: l5y, rotate: l5r },
    { x: l6x, y: l6y, rotate: l6r }
  ];


  // ACT 03: Dedicated "It's weird" pinned reveal -> Orbiting FAP/SIN/KTM pop-in
  const { scrollYProgress: weirdP } = useScroll({
    target: weirdRef,
    offset: ["start start", "end end"]
  });
  const weirdEchoX = useTransform(weirdP, [0, 1], [-80, 80]);
  const weirdTitleY = useTransform(weirdP, [0, 0.36, 0.56], [0, 0, -238]);
  const weirdTitleScale = useTransform(weirdP, [0, 0.36, 0.56], [1, 1.04, 0.48]);
  const weirdBarScale = useTransform(weirdP, [0.06, 0.28], [0, 1]);
  const weirdCueOp = useTransform(weirdP, [0, 0.24, 0.38], [1, 1, 0]);
  const weirdOrbitOp = useTransform(weirdP, [0.46, 0.62, 1], [0, 1, 1]);
  const weirdOrbitScale = useTransform(weirdP, [0.46, 0.68, 1], [0.42, 1, 1]);
  const weirdCauseY = useTransform(weirdP, [0.48, 0.64], [24, 0]);

  // Act III Horizontal scrolling event film-strip
  const { scrollYProgress: stripP } = useScroll({
    target: stripRef,
    offset: ["start start", "end end"]
  });
  const filmX = useTransform(stripP, [0, 1], ["0%", "-64%"]);
  const filmBar = useTransform(stripP, [0, 1], [0, 1]);
  const filmCountRef = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    return stripP.on("change", (v) => {
      if (!filmCountRef.current) return;
      const idx = Math.min(EVENT_STRIP.length, Math.max(1, Math.floor(v * EVENT_STRIP.length) + 1));
      filmCountRef.current.textContent = `0${idx} / 0${EVENT_STRIP.length}`;
    });
  }, [stripP]);

  // Act IV Fanned war-record dossier deck
  const { scrollYProgress: deckP } = useScroll({
    target: deckRef,
    offset: ["start end", "center center"]
  });
  const fanSpread = useTransform(deckP, [0, 1], [0.22, 1]);
  const deckHeaderY = useTransform(deckP, [0, 1], [32, 0]);
  const [activeCard, setActiveCard] = useState<number | null>(null);
  const warCards = useMemo(() => results.slice(0, 6), [results]);

  // Act V Alliance showcase switcher + Click-to-expand emblem modal
  const [activeTag, setActiveTag] = useState<string>(alliances[0]?.tag ?? "FAP");
  const [expandedAlliance, setExpandedAlliance] = useState<ActiveAlliance | null>(null);
  const activeAlliance = useMemo(
    () => alliances.find((a) => a.tag === activeTag) ?? alliances[0],
    [activeTag, alliances]
  );

  useEffect(() => {
    if (!expandedAlliance) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpandedAlliance(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expandedAlliance]);

  // Act VI Interactive rotating hold-to-seal Oath ring
  const [oathDone, setOathDone] = useState(false);
  const [holding, setHolding] = useState(false);
  const [holdPct, setHoldPct] = useState(0);
  const [pulseKey, setPulseKey] = useState(0);
  const holdRafRef = useRef(0);
  const holdStartRef = useRef(0);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(OATH_KEY);
      if (raw && JSON.parse(raw)?.status === "completed") {
        setOathDone(true);
        setHoldPct(1);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const finishOath = useCallback(() => {
    setHolding(false);
    setOathDone(true);
    setHoldPct(1);
    setPulseKey((k) => k + 1);
    try {
      window.localStorage.setItem(
        OATH_KEY,
        JSON.stringify({ status: "completed", badge: "248 INITIATE", verifiedInGame: false })
      );
    } catch {
      // ignore storage errors
    }
  }, []);

  const stopHold = useCallback(() => {
    if (holdRafRef.current) {
      window.cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = 0;
    }
    setHolding(false);
    setHoldPct((p) => (p >= 1 ? 1 : 0));
  }, []);

  const startHold = useCallback(() => {
    if (oathDone) return;
    if (reducedMotion) {
      finishOath();
      return;
    }
    setHolding(true);
    holdStartRef.current = performance.now();
    const tick = (now: number) => {
      const next = Math.min(1, (now - holdStartRef.current) / HOLD_MS);
      setHoldPct(next);
      if (next >= 1) {
        holdRafRef.current = 0;
        finishOath();
        return;
      }
      holdRafRef.current = window.requestAnimationFrame(tick);
    };
    holdRafRef.current = window.requestAnimationFrame(tick);
  }, [finishOath, oathDone, reducedMotion]);

  useEffect(
    () => () => {
      if (holdRafRef.current) window.cancelAnimationFrame(holdRafRef.current);
    },
    []
  );

  const handleHeroPointer = (e: React.PointerEvent<HTMLElement>) => {
    if (reducedMotion || e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    ptrRawX.set(px * 2 - 1);
    ptrRawY.set(py * 2 - 1);
    ptrPctX.set(Math.round(px * 100));
    ptrPctY.set(Math.round(py * 100));
    setCursorXY({ x: e.clientX, y: e.clientY, visible: true });
  };

  const morphColor =
    morphStep === 0 ? "#e6be6a" : morphStep === 1 ? "#38d9e8" : "#ff7a29";

  return (
    <div ref={wrapperRef} className="sc-root">
      {/* Interactive constellation web + fading cursor glow trail */}
      {!reducedMotion && (
        <CinemaConstellationCanvas active soundLevelRef={soundLevelRef} />
      )}

      {/* Global subtle gold click ripple pool */}
      <ClickRippleLayer enabled={!reducedMotion} />

      {/* Desktop hairline crosshair reticle */}
      {!reducedMotion && cursorXY.visible && (
        <div
          className="sc-crosshair"
          aria-hidden="true"
          style={{ transform: `translate3d(${cursorXY.x}px, ${cursorXY.y}px, 0)` }}
        />
      )}

      {/* Ultra-faint holographic scanlines */}
      {!reducedMotion && <div className="sc-scanlines" aria-hidden="true" />}

      {/* Live Radar Scan Sweep Overlay (triggered by RADAR SCAN or /scan) */}
      <AnimatePresence>
        {scanSeq > 0 && !reducedMotion && (
          <motion.div
            key={scanSeq}
            className="sc-radar-overlay"
            aria-hidden="true"
            initial={{ scale: 0.1, opacity: 0.9 }}
            animate={{ scale: 4.5, opacity: 0 }}
            transition={{ duration: 1.15, ease: "easeOut" }}
          />
        )}
      </AnimatePresence>

      {/* Interactive Tactical Command Palette (press / or click CMD) */}
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} entries={cmdEntries} />

      {/* Floating animated 10-chapter rail covering the ENTIRE /server-248 page (0% -> 100%) */}
      {!reducedMotion && (
        <ChapterProgressRail
          pct={chapterPct}
          activeIdx={activeChapIdx}
          velocity={velocity}
          soundOn={sound.on}
          soundBars={sound.bars}
          onToggleSound={sound.toggle}
          onOpenCmd={() => setCmdOpen(true)}
        />
      )}

      {/* ACT I: POINTER-REACTIVE SPOTLIGHT HERO WITH ZOOM-THROUGH 248 */}
      <section
        id="frame-2"
        ref={heroRef}
        className="sc-hero"
        aria-label="Server 248 opening"
        onPointerMove={handleHeroPointer}
        onPointerLeave={() => setCursorXY((c) => ({ ...c, visible: false }))}
      >
        {/* Mouse-following soft radial gold spotlight */}
        {!reducedMotion && (
          <motion.div className="sc-follow-glow" aria-hidden="true" style={{ background: followGlow }} />
        )}

        {/* Hard-edged geometric spotlight cones */}
        <motion.div
          className="sc-cone sc-cone-left"
          aria-hidden="true"
          style={reducedMotion ? undefined : { x: spotX }}
        />
        <motion.div
          className="sc-cone sc-cone-main"
          aria-hidden="true"
          style={reducedMotion ? undefined : { x: spotX }}
        />

        {/* Faint giant watermark gliding in parallax */}
        <motion.span
          className="sc-bg-word"
          aria-hidden="true"
          style={reducedMotion ? undefined : { x: heroWatermarkX }}
        >
          SERVER
        </motion.span>

        <motion.div
          className="sc-hair-v sc-hair-l"
          aria-hidden="true"
          style={reducedMotion ? undefined : { y: heroGridY }}
        />
        <motion.div
          className="sc-hair-v sc-hair-r"
          aria-hidden="true"
          style={reducedMotion ? undefined : { y: heroGridY }}
        />

        {/* Live futuristic tactical telemetry HUD bar */}
        <TelemetryClockBadge onScan={triggerRadarScan} onOpenCmd={() => setCmdOpen(true)} />

        <div className="sc-left-tag" aria-hidden="true">
          <span className="sc-micro">SERVER</span>
          <strong className="sc-red-num">248</strong>
          <span className="sc-micro-dim">FILE 01 · SIGNAL</span>
        </div>

        {/* Camera-like zoom straight through brushed-gold 248 */}
        <motion.div
          className="sc-hero-248"
          aria-hidden="true"
          style={
            reducedMotion
              ? undefined
              : { scale: hero248Scale, opacity: hero248Op, x: wordDriftX }
          }
        >
          248
        </motion.div>

        <motion.div
          className="sc-hero-lockup"
          style={reducedMotion ? undefined : { y: heroFgY, opacity: heroFgOp }}
        >
          <span className="sc-eyebrow">ACT 01 · SIGNAL ACTIVE</span>
          <h1 className="sc-hero-title">
            <span className="sc-outline">YOU ARE NOT</span>
            <span className="sc-gold-fill">ALONE.</span>
          </h1>
          <p className="sc-italic-lead">Three alliances. One home when the war clock hits zero.</p>
          <div className="sc-hero-actions">
            <MagneticButton
              href="#frame-3"
              className="sc-btn-gold"
              reducedMotion={reducedMotion}
            >
              BEGIN THE STORY ↓
            </MagneticButton>
            <MagneticButton
              className="sc-btn-ghost"
              reducedMotion={reducedMotion}
              onClick={() => onJumpToOrbit()}
            >
              JUMP TO ORBIT →
            </MagneticButton>
          </div>
        </motion.div>

        <span className="sc-footnote" aria-hidden="true">
          FILE 01 — Scroll to fly through 248.
        </span>
      </section>

      {/* Cinematic hairline wipe chapter divider */}
      <motion.div
        className="sc-wipe-bar"
        aria-hidden="true"
        initial={reducedMotion ? false : { scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true, amount: 0.5 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      />

      {/* ACT II: 3-BEAT KINETIC TYPOGRAPHY SLAMS + MORPHING POLYGON SHAPE */}
      <section
        id="frame-3"
        ref={manifestoRef}
        className="sc-manifesto"
        aria-label="Server 248 manifesto"
      >
        <div className="sc-manifesto-sticky">
          {/* Background morphing geometric alliance shape (Diamond -> Octagon -> Hexagon) */}
          <div className="sc-morph-bg" aria-hidden="true">
            <MorphingShapeSvg step={morphStep} color={morphColor} size={360} />
          </div>

          <motion.div
            className="sc-slam sc-slam-rise"
            style={
              reducedMotion
                ? { opacity: 1 }
                : { opacity: riseOp, y: riseY, scale: riseScale }
            }
          >
            <span className="sc-slam-prefix">WE</span>
            <div className="sc-slam-word-wrap">
              <strong className="sc-slam-word">RISE.</strong>
              <div className="sc-slashes" aria-hidden="true">
                <motion.span className="sc-slash" style={{ scaleY: reducedMotion ? 1 : slash0 }} />
                <motion.span className="sc-slash" style={{ scaleY: reducedMotion ? 1 : slash1 }} />
                <motion.span className="sc-slash" style={{ scaleY: reducedMotion ? 1 : slash2 }} />
              </div>
            </div>
            <span className="sc-slam-foot">ARTICLE 01 — Show up for every SvS, Cage, and Sandsea.</span>
          </motion.div>

          <motion.div
            className="sc-unite-cone"
            aria-hidden="true"
            style={reducedMotion ? { opacity: 0 } : { opacity: uniteConeOp }}
          />
          <motion.div
            className="sc-slam sc-slam-unite"
            style={
              reducedMotion
                ? { opacity: 1, position: "relative" }
                : { opacity: uniteOp, scale: uniteScale }
            }
          >
            <motion.div
              className="sc-crest-drop"
              aria-hidden="true"
              style={reducedMotion ? undefined : { y: crestDropY, rotate: crestDropRot }}
            >
              <svg viewBox="0 0 88 54" width="76" height="46">
                <defs>
                  <linearGradient id="scCrownG" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#fff4d2" />
                    <stop offset="50%" stopColor="#e6be6a" />
                    <stop offset="100%" stopColor="#8f6724" />
                  </linearGradient>
                </defs>
                <polygon
                  points="6,46 12,12 30,28 44,6 58,28 76,12 82,46"
                  fill="url(#scCrownG)"
                  stroke="#fff4d2"
                  strokeWidth="1.2"
                />
                <circle cx="44" cy="34" r="4.5" fill="#e83a2d" />
              </svg>
            </motion.div>
            <span className="sc-slam-prefix">WE</span>
            <strong className="sc-slam-word sc-gold-fill">UNITE.</strong>
            <span className="sc-slam-foot">ARTICLE 02 — Different tags, one shared strategy.</span>
          </motion.div>

          <motion.div
            className="sc-slam sc-slam-endure"
            style={reducedMotion ? { opacity: 1, position: "relative" } : { opacity: endureOp }}
          >
            <span className="sc-slam-prefix">WE</span>
            <div className="sc-endure-row" aria-label="ENDURE.">
              {ENDURE_LETTERS.map((ch, idx) => (
                <motion.span
                  key={`${ch}-${idx}`}
                  className="sc-endure-ch"
                  style={reducedMotion ? undefined : letterTransforms[idx]}
                >
                  {ch}
                </motion.span>
              ))}
            </div>
            <motion.p
              className="sc-scatter-whisper"
              style={reducedMotion ? { opacity: 1 } : { opacity: scatterWhisperOp }}
            >
              Every hour guarded. Every rally answered.
            </motion.p>
            <span className="sc-slam-foot">ARTICLE 03 — Still standing after every season.</span>
          </motion.div>
        </div>
      </section>


      {/* ACT 03: "It's weird" ONLY on first few scrolls -> live orbiting FAP/SIN/KTM pop-in */}
      <section
        id="orbit"
        ref={weirdRef}
        className="sc-weird-section"
        aria-label="It is weird — three alliances orbiting Server 248"
      >
        <div className="sc-weird-sticky">
          <div className="sc-weird-cone" aria-hidden="true" />
          <motion.span
            className="sc-weird-echo"
            aria-hidden="true"
            style={reducedMotion ? undefined : { x: weirdEchoX }}
          >
            It&apos;s weird
          </motion.span>

          {/* First few scrolls: ONLY "It's weird" with spotlight, echo & gold underline */}
          <motion.div
            className="sc-weird-stage-title"
            style={
              reducedMotion
                ? undefined
                : { y: weirdTitleY, scale: weirdTitleScale }
            }
          >
            <span className="sc-eyebrow">ACT 03 · THE TWIST</span>
            <h2 className="sc-weird-hero">It&apos;s weird</h2>
            <motion.span
              className="sc-weird-bar"
              aria-hidden="true"
              style={reducedMotion ? { scaleX: 1 } : { scaleX: weirdBarScale }}
            />
            <motion.span
              className="sc-weird-cue"
              aria-hidden="true"
              style={reducedMotion ? { opacity: 0 } : { opacity: weirdCueOp }}
            >
              KEEP SCROLLING ↓
            </motion.span>
          </motion.div>

          {/* After first few scrolls: words reveal + FAP / SIN / KTM pop into LIVE clickable orbit */}
          <motion.div
            className="sc-weird-orbit-layer"
            style={
              reducedMotion
                ? { opacity: 1, position: "relative" }
                : { opacity: weirdOrbitOp, scale: weirdOrbitScale }
            }
          >
            <motion.div
              className="sc-weird-cause"
              style={reducedMotion ? undefined : { y: weirdCauseY }}
            >
              {SPREAD_WORDS.map((w) => (
                <span key={w}>{w}</span>
              ))}
            </motion.div>

            <div className="sc-live-orbit">
              <div className="sc-sonar-sweep" aria-hidden="true" />
              <svg className="sc-live-orbit-ring" viewBox="0 0 400 400" aria-hidden="true">
                <circle cx="200" cy="200" r="144" fill="none" stroke="rgba(242,235,220,.26)" strokeWidth="1" strokeDasharray="6 6" />
                <circle cx="200" cy="200" r="172" fill="none" stroke="rgba(230,190,106,.16)" strokeWidth="0.9" strokeDasharray="2 10" />
              </svg>
              <div className="sc-live-core" aria-hidden="true">
                <span>248</span>
              </div>
              <nav className="sc-live-spinner" aria-label="Three alliances orbiting Server 248">
                {alliances.map((a, idx) => {
                  const deg = -90 + idx * 120;
                  const rad = (deg * Math.PI) / 180;
                  const xPct = 50 + Math.cos(rad) * 36;
                  const yPct = 50 + Math.sin(rad) * 36;
                  return (
                    <Link
                      key={a.tag}
                      href={`/server-248/alliances/${a.slug}`}
                      className="sc-live-node"
                      style={
                        {
                          ["--ac" as string]: a.accent,
                          left: `${xPct}%`,
                          top: `${yPct}%`
                        } as React.CSSProperties
                      }
                      aria-label={`Open ${a.heading} details page`}
                    >
                      <span className="sc-live-node-inner">
                        <AllianceCrest tag={a.tag} color={a.accent} size={28} />
                        <strong>{a.tag}</strong>
                      </span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <p className="sc-orbit-hint">TAP AN ALLIANCE TO OPEN ITS FULL DOSSIER</p>
            <p className="sc-gbk-plain">{gbkMention}</p>
          </motion.div>
        </div>
      </section>

      {/* ACT III: HORIZONTAL SCROLLING EVENT FILM-STRIP WITH HOVER-REVEAL */}
      <section
        id="frame-4"
        ref={stripRef}
        className="sc-film-section"
        aria-label="Server 248 events film strip"
      >
        <div className="sc-film-sticky">
          <div className="sc-film-head">
            <div>
              <span className="sc-eyebrow">ACT 04 · THE PLAYBOOK</span>
              <h2 className="sc-sec-title">
                <span className="sc-outline">FIVE EVENTS.</span>{" "}
                <span className="sc-gold-fill">ONE PLAN.</span>
              </h2>
            </div>
            <div className="sc-film-meta">
              <span ref={filmCountRef} className="sc-film-counter">01 / 05</span>
              <div className="sc-film-track">
                <motion.span
                  className="sc-film-fill"
                  style={reducedMotion ? { scaleX: 1 } : { scaleX: filmBar }}
                />
              </div>
            </div>
          </div>

          <div className="sc-sprockets" aria-hidden="true" />
          <div className="sc-film-viewport">
            <motion.div
              className="sc-film-rail"
              style={reducedMotion ? undefined : { x: filmX }}
            >
              {EVENT_STRIP.map((ev) => (
                <Link
                  key={ev.slug}
                  href={ev.href}
                  className="sc-film-card"
                  style={{ ["--ec" as string]: ev.color }}
                >
                  <span className="sc-film-idx">{ev.idx}</span>
                  <div className="sc-film-glyph">
                    <EventGlyph slug={ev.slug} color={ev.color} />
                  </div>
                  <span className="sc-film-tag" style={{ color: ev.color }}>{ev.tag}</span>
                  <h3 className="sc-film-name">{ev.name}</h3>
                  <p className="sc-film-desc">{ev.desc}</p>
                  <p className="sc-film-hover-detail">{ev.detail}</p>
                  <span className="sc-film-cta">READ BRIEFING →</span>
                </Link>
              ))}
            </motion.div>
          </div>
          <div className="sc-sprockets" aria-hidden="true" />
        </div>
      </section>

      {/* ACT IV: FANNED WAR-RECORD DOSSIER DECK */}
      <section id="sc-deck" ref={deckRef} className="sc-deck-section" aria-label="War record archive">
        <motion.div
          className="sc-deck-head"
          style={reducedMotion ? undefined : { y: deckHeaderY }}
        >
          <span className="sc-eyebrow">ACT 05 · CAMPAIGN ARCHIVE</span>
          <h2 className="sc-sec-title">
            <span className="sc-outline">THE</span>{" "}
            <span className="sc-gold-fill">RECORD.</span>
          </h2>
          <p className="sc-italic-lead">
            Sample match files from our archive — hover or tap a card to pull it forward.
          </p>
        </motion.div>

        <div className="sc-deck-arc">
          {warCards.map((rec, i) => {
            const center = (warCards.length - 1) / 2;
            const offset = i - center;
            const isWin = rec.winner === "248";
            const oppServer = isWin ? rec.opponentServer : rec.winner;
            const isActive = activeCard === i;
            const rot = offset * 5.2;
            const liftY = Math.abs(offset) * 14;
            return (
              <motion.button
                key={`${rec.opponentServer}-${rec.winner}-${rec.type}-${rec.date}`}
                type="button"
                className={`sc-dossier-card ${isWin ? "is-win" : "is-loss"} ${isActive ? "is-active" : ""}`}
                style={
                  reducedMotion
                    ? undefined
                    : {
                        rotate: isActive ? 0 : rot,
                        y: isActive ? -28 : liftY,
                        scale: isActive ? 1.06 : 1,
                        zIndex: isActive ? 20 : 10 - Math.abs(Math.round(offset)),
                        opacity: fanSpread
                      }
                }
                whileHover={reducedMotion ? undefined : { y: -24, rotate: 0, scale: 1.05 }}
                onMouseEnter={() => setActiveCard(i)}
                onMouseLeave={() => setActiveCard(null)}
                onClick={() => setActiveCard((cur) => (cur === i ? null : i))}
                aria-label={`Match vs server ${oppServer}, ${rec.type}, ${isWin ? "victory" : "defeat"}`}
              >
                <span className="sc-stamp">{isWin ? "248 WIN" : "DEFEAT"}</span>
                <span className="sc-dossier-type">{rec.type.toUpperCase()}</span>
                <strong className="sc-dossier-srv">#{oppServer}</strong>
                <span className="sc-dossier-date">{rec.date}</span>
              </motion.button>
            );
          })}
          <div className="sc-dossier-card sc-dossier-next" aria-hidden="true">
            <span className="sc-dossier-type">NEXT MATCH</span>
            <strong className="sc-dossier-srv">#???</strong>
            <span className="sc-dossier-date">Pending</span>
          </div>
        </div>
      </section>

      {/* ACT VI: INTERACTIVE ROTATING HOLD-TO-SEAL OATH RING */}
      <section id="sc-oath" ref={oathRef} className="sc-oath-section" aria-label="The 248 Oath">
        <div className="sc-oath-glow" aria-hidden="true" />
        <div className="sc-oath-inner">
          <span className="sc-eyebrow">ACT 06 · RITUAL SEAL</span>
          <h2 className="sc-sec-title">
            <span className="sc-outline">TAKE THE</span>{" "}
            <span className="sc-gold-fill">248 OATH.</span>
          </h2>

          <ul className="sc-oath-list">
            {OATH_LINES.map((line, i) => (
              <motion.li
                key={line}
                initial={reducedMotion ? false : { opacity: 0, x: -16 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.5 }}
                transition={{ delay: i * 0.08 }}
              >
                <span className="sc-oath-num">0{i + 1}</span>
                <span>{line}</span>
              </motion.li>
            ))}
          </ul>

          <div className={`sc-seal-stage ${sound.on ? "is-sound-reactive" : ""}`}>
            <AnimatePresence>
              {pulseKey > 0 && !reducedMotion && (
                <motion.span
                  key={pulseKey}
                  className="sc-seal-pulse"
                  aria-hidden="true"
                  initial={{ scale: 0.5, opacity: 0.9 }}
                  animate={{ scale: 3.4, opacity: 0 }}
                  transition={{ duration: 1.1, ease: "easeOut" }}
                />
              )}
            </AnimatePresence>

            <svg className="sc-seal-ring-text" viewBox="0 0 220 220" width="220" height="220" aria-hidden="true">
              <defs>
                <path id="scSealPath" d="M110,110 m-98,0 a98,98 0 1,1 196,0 a98,98 0 1,1 -196,0" />
              </defs>
              <text
                fill="rgba(230,190,106,0.58)"
                fontSize="8.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                letterSpacing="3.4"
              >
                <textPath href="#scSealPath">
                  HOLD TO SEAL · SERVER 248 · THREE ALLIANCES · ONE SERVER ·
                </textPath>
              </text>
            </svg>

            <svg className="sc-seal-progress" viewBox="0 0 200 200" width="200" height="200" aria-hidden="true">
              <circle cx="100" cy="100" r={SEAL_R} fill="none" stroke="rgba(230,190,106,.18)" strokeWidth="2.5" />
              <circle
                cx="100"
                cy="100"
                r={SEAL_R}
                fill="none"
                stroke="#e6be6a"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={SEAL_C}
                strokeDashoffset={SEAL_C * (1 - holdPct)}
                transform="rotate(-90 100 100)"
              />
            </svg>

            <button
              type="button"
              className={`sc-seal-btn ${oathDone ? "is-sealed" : ""} ${holding ? "is-holding" : ""}`}
              onPointerDown={(e) => {
                if (reducedMotion || oathDone) return;
                e.preventDefault();
                startHold();
              }}
              onPointerUp={stopHold}
              onPointerCancel={stopHold}
              onPointerLeave={stopHold}
              onClick={() => {
                if (reducedMotion && !oathDone) finishOath();
              }}
              onKeyDown={(e) => {
                if ((e.key === " " || e.key === "Enter") && !e.repeat) {
                  e.preventDefault();
                  startHold();
                }
              }}
              onKeyUp={(e) => {
                if (e.key === " " || e.key === "Enter") stopHold();
              }}
              onContextMenu={(e) => e.preventDefault()}
              aria-label={oathDone ? "248 Oath sealed" : "Hold 3 seconds to seal the 248 Oath"}
            >
              <span className="sc-seal-248">248</span>
              <span className="sc-seal-label">
                {oathDone ? "SEALED" : holding ? `${Math.round(holdPct * 100)}%` : "HOLD 3S"}
              </span>
            </button>
          </div>

          <p className="sc-oath-status" role="status" aria-live="polite">
            {oathDone
              ? "WELCOME TO SERVER 248 — saved locally in this browser."
              : "Hold the 248 seal for 3 seconds (optional — scroll down anytime)."}
          </p>
        </div>
      </section>

      {/* Click-to-Expand Alliance Emblem Modal */}
      <AnimatePresence>
        {expandedAlliance && (
          <motion.div
            className="sc-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`${expandedAlliance.heading} emblem view`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setExpandedAlliance(null)}
          >
            <motion.div
              className="sc-modal-card"
              style={{ ["--ac" as string]: expandedAlliance.accent } as React.CSSProperties}
              initial={{ scale: 0.78, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 24 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sc-modal-crest">
                <AllianceCrest tag={expandedAlliance.tag} color={expandedAlliance.accent} size={136} />
              </div>
              <h3 style={{ color: expandedAlliance.accent }}>{expandedAlliance.heading}</h3>
              <p className="sc-modal-tagline">{expandedAlliance.tagline}</p>
              <p className="sc-modal-pitch">{expandedAlliance.recruiting.pitch}</p>
              <div className="sc-modal-actions">
                <button
                  type="button"
                  className="sc-btn-gold"
                  onClick={() => {
                    const tag = expandedAlliance.tag;
                    setExpandedAlliance(null);
                    onJumpToOrbit(tag);
                  }}
                >
                  GO TO {expandedAlliance.tag} ORBIT →
                </button>
                <button
                  type="button"
                  className="sc-btn-ghost"
                  onClick={() => setExpandedAlliance(null)}
                >
                  CLOSE
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
