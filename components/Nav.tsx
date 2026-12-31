"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { KEYS, readJson, writeJson } from "@/lib/storage";
import { DEFAULT_PROFILE, type ProfileData } from "@/lib/types";
import { Modal } from "@/components/Modal";
import { MagneticButton } from "@/components/ui/MotionPrimitives";
import { SERVER_STORY_COPY, TEAMS_COPY } from "@/content/copy";
import {
  CLOCK_MODE_EVENT,
  formatLiveClock,
  readClockMode,
  writeClockMode,
  type ClockMode
} from "@/lib/guides/time";

export const NAV_LINKS = [
  { href: "/", label: "TODAY" },
  { href: "/heroes", label: "HEROES" },
  { href: "/teams", label: "TEAMS" },
  { href: "/planner", label: "TOOLS" },
  { href: "/points", label: "POINTS" },
  { href: "/guides", label: "GUIDES" },
  { href: "/reports", label: "REPORTS" },
  { href: "/war-room", label: "WAR ROOM" },
  { href: "/server-hub", label: "SERVER HUB" },
  { href: "/server-248", label: SERVER_STORY_COPY.navLabel },
  { href: "/bag-scan", label: "BAG SCAN" }
];

const SECTOR_INDEX = [
  { num: "01", word: "TODAY", tag: "Command dashboard & 7-day plan", href: "/" },
  { num: "02", word: "HEROES", tag: "46 heroes, portraits & skills", href: "/heroes" },
  { num: "03", word: "TEAMS", tag: TEAMS_COPY.navTag, href: "/teams" },
  { num: "04", word: "TOOLS", tag: "15 calculators & My Plan", href: "/planner" },
  { num: "05", word: "POINTS", tag: "Event points & personal scores", href: "/points" },
  { num: "06", word: "GUIDES", tag: "F2P, Avg, Whale & 10 Events", href: "/guides" },
  { num: "07", word: "REPORTS", tag: "Feed, grid & K/D analyzer", href: "/reports" },
  { num: "08", word: "WAR ROOM", tag: "Tactical maps, Sandsea & rallies", href: "/war-room" },
  { num: "09", word: "SERVER HUB", tag: "Alliance wheel, events & town", href: "/server-hub" },
  { num: "10", word: "OUR STORY", tag: SERVER_STORY_COPY.navTag, href: "/server-248" },
  { num: "11", word: "BAG SCAN", tag: "OCR stash & gap check", href: "/bag-scan" }
];

export function Nav() {
  const pathname = usePathname();
  const [clockMode, setClockMode] = useState<ClockMode>("st");
  const [clock, setClock] = useState({ time: "--:--:--", zone: "ST" });
  const [profile, setProfile] = useState<ProfileData>(DEFAULT_PROFILE);
  const [profOpen, setProfOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [draft, setDraft] = useState<ProfileData>(DEFAULT_PROFILE);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const initialMode = readClockMode();
    setClockMode(initialMode);
    const p = readJson<ProfileData>(KEYS.PROFILE, DEFAULT_PROFILE);
    if (p?.name) setProfile({ ...DEFAULT_PROFILE, ...p });

    const onMode = (e: Event) => {
      const m = (e as CustomEvent<ClockMode>).detail;
      if (m === "st" || m === "local") setClockMode(m);
    };
    window.addEventListener(CLOCK_MODE_EVENT, onMode);
    return () => window.removeEventListener(CLOCK_MODE_EVENT, onMode);
  }, []);

  useEffect(() => {
    const tick = () => setClock(formatLiveClock(new Date(), clockMode));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [clockMode]);

  const switchClockMode = (next: ClockMode) => {
    setClockMode(next);
    writeClockMode(next);
    showToast(
      next === "st"
        ? "Server Time (00:00 ST = 07:30 AM IST)"
        : "Showing your Local Time"
    );
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setProfOpen(false);
      }
    };
    const onOpenMenu = () => setMenuOpen(true);
    const onOpenProf = () => {
      setDraft({ ...profile, name: profile.name === "S248 Player" ? "" : profile.name });
      setProfOpen(true);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("s248:open-menu", onOpenMenu);
    window.addEventListener("s248:open-profile", onOpenProf);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("s248:open-menu", onOpenMenu);
      window.removeEventListener("s248:open-profile", onOpenProf);
    };
  }, [profile]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2000);
  };

  const label = profile.tag ? `[${profile.tag}] ${profile.name}` : profile.name;

  const saveProfile = () => {
    const next: ProfileData = {
      name: draft.name.trim().slice(0, 24) || "S248 Player",
      tag: draft.tag.trim().replace(/[[\]]/g, "").slice(0, 6).toUpperCase(),
      style: draft.style,
      server: "248"
    };
    setProfile(next);
    writeJson(KEYS.PROFILE, next);
    window.dispatchEvent(new Event("s248:profile-updated"));
    setProfOpen(false);
    showToast("Profile saved!");
  };

  return (
    <>
      <header className="topbar">
        <div className="topbar-in">
          <Link className="brand" href="/">
            S248
            <small>
              COMMAND
              <br />
              SERVER 248
            </small>
          </Link>
          <div className="srv-status" title="Server Time (00:00 ST = 07:30 AM IST) or Local Time">
            <span className="srv-dot" />
            <span className="srv-clock-val">{clock.zone} {clock.time}</span>
            <span className="tz-switch" role="group" aria-label="Clock mode">
              {(["st", "local"] as ClockMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`tz-opt ${clockMode === m ? "is-on" : ""}`}
                  aria-pressed={clockMode === m}
                  onClick={() => switchClockMode(m)}
                >
                  {clockMode === m && (
                    <motion.span
                      layoutId="tz-pill-glide"
                      className="tz-glide"
                      transition={{ type: "spring", stiffness: 460, damping: 34 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="tz-opt-lbl">{m === "st" ? "ST" : "LOC"}</span>
                </button>
              ))}
            </span>
          </div>
          <nav className="tb-links" aria-label="Main navigation">
            {NAV_LINKS.map((l) => {
              const active = pathname === l.href;
              return (
                <Link key={l.href} href={l.href} className={active ? "cur" : undefined}>
                  {l.label}
                  {active && (
                    <motion.span
                      layoutId="nav-active-pill"
                      className="nav-glide-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      aria-hidden="true"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
          <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
            <MagneticButton
              className="tb-cta"
              type="button"
              strength={0.16}
              onClick={() => {
                setDraft({ ...profile, name: profile.name === "S248 Player" ? "" : profile.name });
                setProfOpen(true);
              }}
            >
              @{label}
            </MagneticButton>
            <MagneticButton
              className="tb-cta"
              type="button"
              strength={0.16}
              onClick={() => setMenuOpen(true)}
            >
              MENU ☰
            </MagneticButton>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            className="menu-ov"
            role="dialog"
            aria-label="Sector Index Navigation"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <div className="mo-top">
              <span className="brand" style={{ fontSize: "1.35rem" }}>
                S248 <small>SECTOR INDEX</small>
              </span>
              <span className="mono" style={{ fontSize: ".66rem", color: "var(--muted)", letterSpacing: ".1em" }}>
                SERVER 248 — ALL FRONTS
              </span>
              <button className="tb-cta" type="button" onClick={() => setMenuOpen(false)}>
                CLOSE ×
              </button>
            </div>
            <div className="mo-list">
              {SECTOR_INDEX.map((item, idx) => (
                <motion.div
                  key={item.href}
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.025, duration: 0.22 }}
                >
                  <Link
                    href={item.href}
                    className={`mo-item ${pathname === item.href ? "hi" : ""}`}
                    onClick={() => setMenuOpen(false)}
                  >
                    <span className="mo-num">{item.num}</span>
                    <span className="mo-word">{item.word}</span>
                    <span className="mo-tagline">{item.tag}</span>
                  </Link>
                </motion.div>
              ))}
            </div>
            <div className="mo-foot">
              <span>SERVER 248 · LANDS OF JAIL</span>
              <span>PRESS [ESC] TO CLOSE</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Modal open={profOpen} onClose={() => setProfOpen(false)} title="Server 248 Profile">
        <p style={{ margin: "0 0 6px", fontSize: ".84rem", color: "var(--muted)" }}>
          No password needed — synced across all pages locally in this browser.
        </p>
        <label htmlFor="pfName">In-Game Name</label>
        <input
          id="pfName"
          type="text"
          maxLength={24}
          placeholder="e.g. WardenAlex"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
        <label htmlFor="pfTag">Alliance Tag (optional)</label>
        <input
          id="pfTag"
          type="text"
          maxLength={6}
          placeholder="e.g. S248"
          value={draft.tag}
          onChange={(e) => setDraft({ ...draft, tag: e.target.value })}
        />
        <label htmlFor="pfStyle">Playstyle</label>
        <select
          id="pfStyle"
          value={draft.style}
          onChange={(e) => setDraft({ ...draft, style: e.target.value as ProfileData["style"] })}
        >
          <option value="F2P">F2P</option>
          <option value="Average Spender">Average Spender</option>
          <option value="Whale">Whale</option>
        </select>
        <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
          <button className="cta gold" type="button" onClick={saveProfile}>
            Save Profile
          </button>
          <button className="cta ghost" type="button" onClick={() => setProfOpen(false)}>
            Close
          </button>
        </div>
      </Modal>

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
