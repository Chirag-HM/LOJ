"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { WAR_ROOM_COPY } from "@/content/copy";
import supremePrisonData from "@/data/war-room/supreme-prison.json";
import crystalClashData from "@/data/war-room/crystal-clash.json";
import sandseaRoutesData from "@/data/war-room/sandsea-routes.json";
import { KEYS, readJson, writeJson } from "@/lib/storage";
import { decodePlanHashResult, hasPlanHash } from "@/lib/war-room/share";
import type {
  AcademyState,
  MapsState,
  ReportBattleLite,
  UserProfileLite,
  WarRoomState,
  WarRoomTab
} from "@/lib/war-room/types";
import { TacticalMaps } from "./war-room/TacticalMaps";

const SandseaPractice = dynamic(() =>
  import("./war-room/SandseaPractice").then((m) => m.SandseaPractice)
);
const FormationsTab = dynamic(() =>
  import("./war-room/FormationsTab").then((m) => m.FormationsTab)
);
const WarRoomOpsTab = dynamic(() =>
  import("./war-room/WarRoomOpsTab").then((m) => m.WarRoomOpsTab)
);
const GraveyardTab = dynamic(() =>
  import("./war-room/GraveyardTab").then((m) => m.GraveyardTab)
);

const TABS: WarRoomTab[] = ["maps", "sandsea", "formations", "warroom", "graveyard"];

function defaultMapsState(): MapsState {
  return {
    sub: "prison",
    sp: {
      axis: supremePrisonData.defaultState.axis as "h" | "v",
      side: supremePrisonData.defaultState.side as "a" | "b",
      ours: supremePrisonData.defaultState.ours,
      them: supremePrisonData.defaultState.them,
      noAtk: supremePrisonData.defaultState.noAtk,
      rules: [...supremePrisonData.defaultRules]
    },
    cc: {
      legion: crystalClashData.defaultState.legion as "1" | "2",
      side: crystalClashData.defaultState.side as "left" | "right",
      phase: crystalClashData.defaultState.phase as "early" | "late",
      active: crystalClashData.defaultState.active,
      assign: JSON.parse(JSON.stringify(crystalClashData.defaultState.assign)),
      players: [...crystalClashData.defaultState.players],
      squads: JSON.parse(JSON.stringify(crystalClashData.defaultState.squads))
    },
    sr: {
      side: sandseaRoutesData.defaultState.side as "A" | "B" | "C",
      active: sandseaRoutesData.defaultState.active,
      note: sandseaRoutesData.defaultState.note,
      squads: sandseaRoutesData.defaultState.squads.map((s) => ({
        ...s,
        nodes: [...s.nodes]
      }))
    }
  };
}

function defaultWarRoomState(): WarRoomState {
  return { formations: [], ops: [], chk: {}, graveyard: [] };
}

function defaultAcademyState(): AcademyState {
  return { stars: {}, active: 0 };
}

function formatAuthor(p: UserProfileLite | null): string {
  if (!p?.name) return "S248 Player";
  const name = String(p.name).trim().slice(0, 24) || "S248 Player";
  const tag = String(p.tag || "").trim().slice(0, 6);
  return tag ? `[${tag}] ${name}` : name;
}

export function WarRoomClient() {
  const [tab, setTab] = useState<WarRoomTab>("sandsea");
  const [maps, setMaps] = useState<MapsState>(() => defaultMapsState());
  const [wr, setWr] = useState<WarRoomState>(() => defaultWarRoomState());
  const [academy, setAcademy] = useState<AcademyState>(() => defaultAcademyState());
  const [reportBattles, setReportBattles] = useState<ReportBattleLite[]>([]);
  const [authorLabel, setAuthorLabel] = useState("S248 Player");
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2400);
  }, []);

  useEffect(() => {
    const defMaps = defaultMapsState();
    const savedMaps = readJson<Partial<MapsState> | null>(KEYS.MAPS, null);
    if (savedMaps && savedMaps.sp && savedMaps.sr) {
      setMaps({
        ...defMaps,
        ...savedMaps,
        sp: { ...defMaps.sp, ...savedMaps.sp },
        cc: {
          ...defMaps.cc,
          ...(savedMaps.cc || {}),
          assign: savedMaps.cc?.assign || defMaps.cc.assign,
          squads: { ...defMaps.cc.squads, ...(savedMaps.cc?.squads || {}) }
        },
        sr: { ...defMaps.sr, ...savedMaps.sr }
      });
    }

    const savedWr = readJson<Partial<WarRoomState> | null>(KEYS.WAR_ROOM, null);
    if (savedWr && typeof savedWr === "object") {
      setWr({
        formations: Array.isArray(savedWr.formations) ? savedWr.formations : [],
        ops: Array.isArray(savedWr.ops) ? savedWr.ops : [],
        chk: savedWr.chk && typeof savedWr.chk === "object" ? savedWr.chk : {},
        graveyard: Array.isArray(savedWr.graveyard) ? savedWr.graveyard : []
      });
    }

    const savedAcad = readJson<Partial<AcademyState> | null>(KEYS.ACADEMY, null);
    if (savedAcad && typeof savedAcad === "object") {
      setAcademy({
        stars: savedAcad.stars && typeof savedAcad.stars === "object" ? savedAcad.stars : {},
        active: Number.isFinite(savedAcad.active) ? Number(savedAcad.active) : 0
      });
    }

    const rep = readJson<{ battles?: ReportBattleLite[] } | null>(KEYS.REPORTS, null);
    setReportBattles(Array.isArray(rep?.battles) ? rep.battles : []);

    const prof = readJson<UserProfileLite | null>(KEYS.PROFILE, null);
    setAuthorLabel(formatAuthor(prof));

    const applyHash = async () => {
      const h = window.location.hash || "";
      if (hasPlanHash(h)) {
        const res = await decodePlanHashResult(h);
        if (res.ok) {
          setShareError(null);
          setMaps(res.state);
          writeJson(KEYS.MAPS, res.state);
          setTab("maps");
          showToast(WAR_ROOM_COPY.toasts.shareRestored);
        } else {
          setShareError(`${WAR_ROOM_COPY.maps.shareErrorPrefix} ${res.reason}`);
          setTab("maps");
          showToast(WAR_ROOM_COPY.toasts.shareInvalid);
        }
        return;
      }
      setShareError(null);
      const clean = h.replace(/^#/, "") as WarRoomTab;
      if (TABS.includes(clean)) setTab(clean);
    };

    void applyHash();
    const onHash = () => void applyHash();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [showToast]);

  const selectTab = (next: WarRoomTab) => {
    setTab(next);
    window.history.replaceState(null, "", `#${next}`);
  };

  const updateMaps = (next: MapsState) => {
    setMaps(next);
    writeJson(KEYS.MAPS, next);
  };

  const updateWr = (next: WarRoomState) => {
    setWr(next);
    writeJson(KEYS.WAR_ROOM, next);
  };

  const updateAcademy = (next: AcademyState) => {
    setAcademy(next);
    writeJson(KEYS.ACADEMY, next);
  };

  return (
    <div className="wr-wrap">
      <header className="wr-hero">
        <h1>{WAR_ROOM_COPY.heading}</h1>
        <div className="wr-tabs" role="tablist" aria-label="War Room sections">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => selectTab(t)}
            >
              {WAR_ROOM_COPY.tabs[t]}
            </button>
          ))}
        </div>
      </header>

      <main className="wr-main">
        {shareError && (
          <div className="wr-share-err" role="alert">
            <span>{shareError}</span>
            <button
              className="wr-btn alt sm"
              type="button"
              onClick={() => {
                setShareError(null);
                window.history.replaceState(null, "", `#${tab}`);
              }}
            >
              {WAR_ROOM_COPY.maps.dismissErrorBtn}
            </button>
          </div>
        )}
        {tab === "maps" && (
          <TacticalMaps maps={maps} onChange={updateMaps} onToast={showToast} />
        )}
        {tab === "sandsea" && (
          <SandseaPractice
            academy={academy}
            onAcademyChange={updateAcademy}
            onToast={showToast}
          />
        )}
        {tab === "formations" && (
          <FormationsTab
            formations={wr.formations}
            authorLabel={authorLabel}
            onChange={(formations) => updateWr({ ...wr, formations })}
            onToast={showToast}
          />
        )}
        {tab === "warroom" && (
          <WarRoomOpsTab
            ops={wr.ops}
            chk={wr.chk}
            onOpsChange={(ops) => updateWr({ ...wr, ops })}
            onChkChange={(chk) => updateWr({ ...wr, chk })}
            onToast={showToast}
          />
        )}
        {tab === "graveyard" && (
          <GraveyardTab
            entries={wr.graveyard}
            reportBattles={reportBattles}
            defaultPlayer={authorLabel}
            onChange={(graveyard) => updateWr({ ...wr, graveyard })}
            onToast={showToast}
          />
        )}
      </main>

      <footer className="wr-footer">{WAR_ROOM_COPY.disclaimer}</footer>

      {toastMsg && (
        <div className="wr-toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
