"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CopyShareButton,
  DoubleTapBurst,
  IconChart,
  IconCheck,
  IconClock,
  IconComment,
  IconFeed,
  IconFlag,
  IconFlame,
  IconGrid,
  IconHeart,
  IconLock,
  IconPlus,
  IconShield,
  IconTrash,
  LayeredReportSurface,
  LikeBurstButton,
  PressShineButton,
  RollingCount,
  SaveBookmarkButton,
  SearchExpand
} from "./reports/ReportMicros";
import { REPORTS_COPY } from "@/content/copy";
import {
  computeKdAnalysis,
  fmtC,
  fmtN,
  fmtPct,
  parseAmt
} from "@/lib/reports/calc";
import {
  clearAllReportImages,
  deleteReportImage,
  getReportImageUrl,
  putReportImage
} from "@/lib/reports/idb";
import type {
  AnalyzerTab,
  FeedDisplayItem,
  FeedPostRecord,
  ReportsStore,
  ReportTab,
  SharedReportDTO,
  SharedReportKind,
  SocialRecord
} from "@/lib/reports/types";
import { ALLOWED_TAGS } from "@/lib/reports/validation";
import { KEYS, readJson, writeJson } from "@/lib/storage";

const AllianceEventsTab = dynamic(() =>
  import("./reports/AllianceEventsTab").then((m) => m.AllianceEventsTab)
);
const BattleReportsTab = dynamic(() =>
  import("./reports/BattleReportsTab").then((m) => m.BattleReportsTab)
);
const OverviewTab = dynamic(() =>
  import("./reports/OverviewTab").then((m) => m.OverviewTab)
);
const PowerTrackerTab = dynamic(() =>
  import("./reports/PowerTrackerTab").then((m) => m.PowerTrackerTab)
);
const ScreenshotVaultTab = dynamic(() =>
  import("./reports/ScreenshotVaultTab").then((m) => m.ScreenshotVaultTab)
);

const ALL_TABS: ReportTab[] = ["feed", "overview", "battle", "alliance", "power", "vault"];
const ANALYZER_TABS: AnalyzerTab[] = ["overview", "battle", "alliance", "power", "vault"];
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const todayIso = () => new Date().toISOString().slice(0, 10);

const SAMPLE_POSTS: FeedPostRecord[] = [
  {
    id: "sample-1",
    ts: 1766000300000,
    date: "2026-12-18",
    author: "WardenAlex",
    type: "Rally",
    outcome: "Win",
    title: "[Sample] Fortress Rally Hold vs Rivals",
    opponent: "RivalAlliance",
    enLoss: 142500,
    myLoss: 51200,
    myPower: 64200000,
    enPower: 58900000,
    tag: "S248, Fortress, T11",
    sample: true,
    imgId: null,
    caption:
      "Clean 2.78x trade with T11 frontline and full 6-tome Lv 9 set. Timing reinforcement fillers 3s before impact saved huge losses!"
  },
  {
    id: "sample-2",
    ts: 1766000200000,
    date: "2026-12-17",
    author: "ShadowFox",
    type: "Defense",
    outcome: "Win",
    title: "[Sample] Zeroed Incoming Solo Attack",
    opponent: "Raider99",
    enLoss: 68400,
    myLoss: 19800,
    myPower: 48100000,
    enPower: 52400000,
    tag: "S248, Defense, F2P",
    sample: true,
    imgId: null,
    caption:
      "F2P focus pays off! Single maxed march + VIP 6 buffs held against a higher-power attacker."
  },
  {
    id: "sample-3",
    ts: 1766000100000,
    date: "2026-12-16",
    author: "S248 Command",
    type: "Alliance",
    outcome: "Info",
    title: "[Sample] Weekly Event Leaderboard Posted",
    opponent: "Alliance Mobilization",
    enLoss: 0,
    myLoss: 0,
    myPower: 0,
    enPower: 0,
    tag: "S248, Event",
    sample: true,
    imgId: null,
    caption:
      "Open Report Analyzer → Alliance Events to import a weekly CSV and spot top contributors."
  }
];

function emptyStore(): ReportsStore {
  return {
    battles: [],
    events: [],
    power: [],
    vault: [],
    feed: [],
    social: {},
    profile: "S248 Player",
    seeded: false
  };
}

function emptySocial(): SocialRecord {
  return { likes: 0, liked: false, saved: false, comments: [] };
}

function sharedToDisplay(s: SharedReportDTO): FeedDisplayItem {
  const outcome = s.kind === "win" ? "Win" : s.kind === "loss" ? "Loss" : "Info";
  const type = s.kind === "alliance" ? "Alliance" : s.tags.includes("Rally") ? "Rally" : s.tags.includes("Defense") ? "Defense" : s.tags.includes("Scout") ? "Scout" : "Battle";
  return {
    id: `shared:${s.id}`,
    rawId: s.id,
    source: "shared",
    ts: new Date(s.createdAt).getTime() || 0,
    date: s.createdAt.slice(0, 10),
    author: s.authorName,
    type,
    outcome,
    title: s.title,
    opponent: "",
    caption: s.body,
    tag: s.tags.join(", "),
    tags: s.tags,
    enLoss: s.stats.kills || 0,
    myLoss: s.stats.losses || 0,
    myPower: s.stats.power || 0,
    enPower: 0,
    imgId: null,
    sample: false,
    targetTab: s.kind === "alliance" ? "alliance" : "battle",
    likeCount: s.likeCount,
    likedByMe: s.likedByMe,
    isMine: s.isMine,
    sharedId: s.id
  };
}

export function ReportsClient() {
  const reduced = useReducedMotion();
  const [tab, setTab] = useState<ReportTab>("feed");
  const [doubleTapMap, setDoubleTapMap] = useState<Record<string, number>>({});
  const [store, setStore] = useState<ReportsStore>(() => emptyStore());
  const [sharedItems, setSharedItems] = useState<SharedReportDTO[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [sharedStatus, setSharedStatus] = useState<"loading" | "ok" | "unavailable">("loading");
  const [loadingMore, setLoadingMore] = useState(false);

  const [feedCat, setFeedCat] = useState("all");
  const [feedSort, setFeedSort] = useState<"new" | "top">("new");
  const [feedView, setFeedView] = useState<"feed" | "grid">("feed");
  const [feedQuery, setFeedQuery] = useState("");
  const [imgUrls, setImgUrls] = useState<Record<string, string>>({});
  const [activeIdx, setActiveIdx] = useState(0);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  // Drawers & Modals
  const [postOpen, setPostOpen] = useState(false);
  const [commentPostId, setCommentPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [profileAuthor, setProfileAuthor] = useState<string | null>(null);
  const [analyzeItem, setAnalyzeItem] = useState<FeedDisplayItem | null>(null);
  const [modalImg, setModalImg] = useState<{ url: string; title: string; caption: string } | null>(null);

  // Post form state
  const [fpAuthor, setFpAuthor] = useState("S248 Player");
  const [fpTitle, setFpTitle] = useState("");
  const [fpKind, setFpKind] = useState<SharedReportKind>("win");
  const [fpOpponent, setFpOpponent] = useState("");
  const [fpKills, setFpKills] = useState("");
  const [fpLosses, setFpLosses] = useState("");
  const [fpPower, setFpPower] = useState("");
  const [fpTags, setFpTags] = useState<string[]>(["S248"]);
  const [fpCaption, setFpCaption] = useState("");
  const [fpSharePublic, setFpSharePublic] = useState(true);
  const [fpSyncBattle, setFpSyncBattle] = useState(true);
  const [fpPendingBlob, setFpPendingBlob] = useState<Blob | null>(null);
  const [fpPendingName, setFpPendingName] = useState("");
  const [fpPreviewUrl, setFpPreviewUrl] = useState<string | null>(null);
  const [fpError, setFpError] = useState<string | null>(null);
  const [fpSubmitting, setFpSubmitting] = useState(false);

  // Swipe tracking
  const swipeRef = useRef<{ id: string; sx: number; sy: number; dx: number; active: boolean; horiz: boolean } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const persistStore = useCallback((next: ReportsStore) => {
    setStore(next);
    writeJson(KEYS.REPORTS, next);
  }, []);

  const loadSharedFeed = useCallback(async (cursor?: string | null) => {
    try {
      const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
      const res = await fetch(`/api/reports${qs}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { items: SharedReportDTO[]; nextCursor: string | null };
      if (cursor) {
        setSharedItems((prev) => [...prev, ...data.items]);
      } else {
        setSharedItems(data.items);
      }
      setNextCursor(data.nextCursor);
      setSharedStatus("ok");
    } catch {
      if (!cursor) setSharedStatus("unavailable");
    }
  }, []);

  // Load local storage + shared feed + hash route
  useEffect(() => {
    const raw = readJson<Partial<ReportsStore> | null>(KEYS.REPORTS, null);
    let next: ReportsStore = emptyStore();
    if (raw && typeof raw === "object") {
      next = {
        battles: Array.isArray(raw.battles) ? raw.battles : [],
        events: Array.isArray(raw.events) ? raw.events : [],
        power: Array.isArray(raw.power) ? raw.power : [],
        vault: Array.isArray(raw.vault) ? raw.vault : [],
        feed: Array.isArray(raw.feed) ? raw.feed : [],
        social: raw.social && typeof raw.social === "object" ? raw.social : {},
        profile: typeof raw.profile === "string" && raw.profile.trim() ? raw.profile.trim() : "S248 Player",
        seeded: !!raw.seeded
      };
    }

    const sp = readJson<{ name?: string; tag?: string } | null>(KEYS.PROFILE, null);
    if (sp?.name?.trim()) {
      const tag = (sp.tag || "").replace(/[\[\]]/g, "").slice(0, 6).toUpperCase();
      next.profile = tag ? `[${tag}] ${sp.name.trim().slice(0, 24)}` : sp.name.trim().slice(0, 24);
    }

    if (!next.seeded && !next.feed.length && !next.battles.length) {
      next.feed = SAMPLE_POSTS.map((p) => ({ ...p }));
      next.social["sample-1"] = {
        likes: 24,
        liked: false,
        saved: false,
        comments: [
          { id: "sc-1", author: "IronGuard", text: "Huge trade! Drop the hero combo next time.", ts: 1766000400000, likes: 5, liked: false }
        ]
      };
      next.social["sample-2"] = { likes: 19, liked: false, saved: false, comments: [] };
      next.social["sample-3"] = { likes: 12, liked: false, saved: false, comments: [] };
      next.seeded = true;
      writeJson(KEYS.REPORTS, next);
    }

    setStore(next);
    setFpAuthor(next.profile.replace(/^\[[^\]]+\]\s*/, "").slice(0, 24) || "S248 Player");
    void loadSharedFeed();

    const syncHash = () => {
      const h = window.location.hash.replace(/^#/, "") as ReportTab;
      if (ALL_TABS.includes(h)) setTab(h);
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [loadSharedFeed]);

  // Hydrate local IndexedDB screenshots for local feed items
  useEffect(() => {
    let cancelled = false;
    const ids = new Set<string>();
    store.feed.forEach((p) => p.imgId && ids.add(p.imgId));
    store.battles.forEach((b) => b.imgId && ids.add(b.imgId));
    store.vault.forEach((v) => v.imgId && ids.add(v.imgId));
    (async () => {
      const map: Record<string, string> = {};
      for (const id of ids) {
        const info = await getReportImageUrl(id);
        if (info) map[id] = info.url;
      }
      if (!cancelled) setImgUrls(map);
    })();
    return () => {
      cancelled = true;
    };
  }, [store.feed, store.battles, store.vault]);

  const selectTab = (next: ReportTab) => {
    setTab(next);
    window.history.replaceState(null, "", `#${next}`);
  };

  const openImageModal = async (imgId: string | null, title: string, caption: string, directUrl?: string) => {
    let url = directUrl || "";
    if (!url && imgId) {
      const info = await getReportImageUrl(imgId);
      if (!info) {
        showToast("Screenshot not found in browser storage.");
        return;
      }
      url = info.url;
    }
    if (url) setModalImg({ url, title, caption });
  };

  // Shared totals strictly exclude SAMPLE posts
  const sharedTotals = useMemo(() => {
    const kills = sharedItems.reduce((a, x) => a + (x.stats.kills || 0), 0);
    const losses = sharedItems.reduce((a, x) => a + (x.stats.losses || 0), 0);
    return { count: sharedItems.length, kills, losses };
  }, [sharedItems]);

  const feedItems = useMemo(() => {
    const merged: FeedDisplayItem[] = [];
    // Shared reports first
    for (const s of sharedItems) {
      merged.push(sharedToDisplay(s));
    }
    // Local standalone posts (incl. SAMPLE)
    for (const p of store.feed) {
      const soc = store.social[p.id] || emptySocial();
      merged.push({
        id: p.id,
        source: "feed",
        ts: p.ts || 0,
        date: p.date || todayIso(),
        author: p.author || "S248 Player",
        type: p.type || "Other",
        outcome: p.outcome === "Win" ? "Win" : p.outcome === "Loss" ? "Loss" : "Info",
        title: p.title || "Untitled Report",
        opponent: p.opponent || "",
        caption: p.caption || "",
        tag: p.tag || "",
        tags: p.tag ? p.tag.split(",").map((x) => x.trim()).filter(Boolean) : [],
        enLoss: p.enLoss || 0,
        myLoss: p.myLoss || 0,
        myPower: p.myPower || 0,
        enPower: p.enPower || 0,
        imgId: p.imgId || null,
        sample: !!p.sample,
        targetTab: p.type === "Alliance" ? "alliance" : "battle",
        likeCount: soc.likes || 0,
        likedByMe: !!soc.liked,
        isMine: !p.sample,
        sharePending: !!p.sharePending,
        sharedId: p.sharedId
      });
    }
    // Local battles
    for (const b of store.battles) {
      const id = `bt:${b.id}`;
      const soc = store.social[id] || emptySocial();
      merged.push({
        id,
        rawId: b.id,
        source: "battle",
        ts: b.ts || 0,
        date: b.date || todayIso(),
        author: store.profile,
        type: b.type || "Battle",
        outcome: b.outcome === "Win" ? "Win" : b.outcome === "Loss" ? "Loss" : "Info",
        title: b.title || `${b.type} vs ${b.opponent || "?"}`,
        opponent: b.opponent || "",
        caption: b.notes || "",
        tag: b.tag || "",
        tags: b.tag ? b.tag.split(",").map((x) => x.trim()).filter(Boolean) : [],
        enLoss: b.enLoss || 0,
        myLoss: b.myLoss || 0,
        myPower: b.myPower || 0,
        enPower: b.enPower || 0,
        imgId: b.imgId || null,
        sample: false,
        targetTab: "battle",
        likeCount: soc.likes || 0,
        likedByMe: !!soc.liked,
        isMine: true
      });
    }
    // Local vault shots
    for (const v of store.vault) {
      const id = `vl:${v.id}`;
      const soc = store.social[id] || emptySocial();
      merged.push({
        id,
        rawId: v.id,
        source: "vault",
        ts: v.ts || 0,
        date: v.date || todayIso(),
        author: store.profile,
        type: v.category === "Alliance Event" ? "Alliance" : v.category || "Other",
        outcome: "Info",
        title: v.title,
        opponent: "",
        caption: v.notes || "",
        tag: v.tag || "",
        tags: v.tag ? v.tag.split(",").map((x) => x.trim()).filter(Boolean) : [],
        enLoss: 0,
        myLoss: 0,
        myPower: 0,
        enPower: 0,
        imgId: v.imgId || null,
        sample: false,
        targetTab: "vault",
        likeCount: soc.likes || 0,
        likedByMe: !!soc.liked,
        isMine: true
      });
    }

    const q = feedQuery.trim().toLowerCase();
    return merged
      .filter((it) => {
        const saved = !!(store.social[it.id]?.saved);
        if (feedCat === "saved" && !saved) return false;
        if (feedCat !== "all" && feedCat !== "saved" && it.type !== feedCat) return false;
        if (q) {
          const hay = `${it.author} ${it.title} ${it.opponent} ${it.caption} ${it.tag} ${it.type}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (feedSort === "top") {
          const ca = store.social[a.id]?.comments.length || 0;
          const cb = store.social[b.id]?.comments.length || 0;
          const scoreA = a.likeCount + ca * 2;
          const scoreB = b.likeCount + cb * 2;
          if (scoreB !== scoreA) return scoreB - scoreA;
        }
        return b.ts - a.ts || b.date.localeCompare(a.date);
      });
  }, [sharedItems, store, feedCat, feedSort, feedQuery]);

  const handleToggleLike = async (it: FeedDisplayItem) => {
    if (it.source === "shared" && it.sharedId) {
      try {
        const res = await fetch(`/api/reports/${it.sharedId}/like`, { method: "POST" });
        const data = (await res.json()) as { liked?: boolean; likeCount?: number; error?: string };
        if (!res.ok) {
          showToast(data.error || "Could not update like.");
          return;
        }
        setSharedItems((prev) =>
          prev.map((x) =>
            x.id === it.sharedId
              ? { ...x, likedByMe: !!data.liked, likeCount: Number(data.likeCount) || 0 }
              : x
          )
        );
      } catch {
        showToast("Shared feed unavailable.");
      }
      return;
    }
    const soc = store.social[it.id] || emptySocial();
    const liked = !soc.liked;
    const likes = Math.max(0, (soc.likes || 0) + (liked ? 1 : -1));
    persistStore({ ...store, social: { ...store.social, [it.id]: { ...soc, liked, likes } } });
  };

  const handleFlag = async (it: FeedDisplayItem) => {
    if (it.source !== "shared" || !it.sharedId) return;
    try {
      const res = await fetch(`/api/reports/${it.sharedId}/flag`, { method: "POST" });
      const data = (await res.json()) as { hidden?: boolean; alreadyFlagged?: boolean; error?: string };
      if (!res.ok) {
        showToast(data.error || "Could not flag report.");
        return;
      }
      if (data.hidden) {
        setSharedItems((prev) => prev.filter((x) => x.id !== it.sharedId));
        showToast("Report auto-hidden for moderator review.");
      } else if (data.alreadyFlagged) {
        showToast("You already flagged this report.");
      } else {
        showToast("Flagged for review.");
      }
    } catch {
      showToast("Could not flag right now.");
    }
  };

  const handleToggleSave = (it: FeedDisplayItem) => {
    const soc = store.social[it.id] || emptySocial();
    const saved = !soc.saved;
    persistStore({ ...store, social: { ...store.social, [it.id]: { ...soc, saved } } });
    showToast(saved ? "Saved to bookmarks" : "Removed from saved");
  };

  const handleDelete = async (it: FeedDisplayItem) => {
    if (it.source === "shared" && it.sharedId) {
      try {
        const res = await fetch(`/api/reports/${it.sharedId}`, { method: "DELETE" });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          showToast(data.error || "Could not delete report.");
          return;
        }
        setSharedItems((prev) => prev.filter((x) => x.id !== it.sharedId));
        showToast("Shared report deleted.");
      } catch {
        showToast("Shared feed unavailable.");
      }
      return;
    }
    if (it.source === "feed") {
      const p = store.feed.find((x) => x.id === it.id);
      if (p?.imgId) await deleteReportImage(p.imgId);
      const nextSocial = { ...store.social };
      delete nextSocial[it.id];
      persistStore({
        ...store,
        feed: store.feed.filter((x) => x.id !== it.id),
        social: nextSocial
      });
      showToast("Local post deleted.");
    }
  };

  const publishToShared = async (payload: {
    authorName: string;
    kind: SharedReportKind;
    title: string;
    body: string;
    stats: { kills?: number; losses?: number; power?: number; kd?: number };
    tags: string[];
  }): Promise<{ ok: true; item: SharedReportDTO; pendingApproval?: boolean } | { ok: false; error: string }> => {
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = (await res.json()) as { item?: SharedReportDTO; pendingApproval?: boolean; error?: string };
      if (!res.ok || !data.item) {
        return { ok: false, error: data.error || `Failed (${res.status})` };
      }
      return { ok: true, item: data.item, pendingApproval: Boolean(data.pendingApproval) };
    } catch {
      return { ok: false, error: "Shared feed unavailable." };
    }
  };

  const handleRetryShare = async (p: FeedPostRecord) => {
    const kind: SharedReportKind = p.outcome === "Loss" ? "loss" : p.type === "Alliance" ? "alliance" : "win";
    const kd = p.myLoss > 0 ? Number((p.enLoss / p.myLoss).toFixed(2)) : undefined;
    const validTags = (p.tag || "")
      .split(",")
      .map((x) => x.trim())
      .filter((t): t is (typeof ALLOWED_TAGS)[number] => (ALLOWED_TAGS as readonly string[]).includes(t))
      .slice(0, 6);
    const res = await publishToShared({
      authorName: p.author.replace(/^\[[^\]]+\]\s*/, "").slice(0, 24) || "S248 Player",
      kind,
      title: p.title.slice(0, 120),
      body: p.caption.slice(0, 800),
      stats: {
        ...(p.enLoss ? { kills: p.enLoss } : {}),
        ...(p.myLoss ? { losses: p.myLoss } : {}),
        ...(p.myPower ? { power: p.myPower } : {}),
        ...(kd !== undefined ? { kd } : {})
      },
      tags: validTags
    });
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    setSharedItems((prev) => [res.item, ...prev]);
    setSharedStatus("ok");
    persistStore({
      ...store,
      feed: store.feed.filter((x) => x.id !== p.id)
    });
    showToast("Shared to Server 248 feed!");
  };

  const handleSubmitPost = async () => {
    setFpError(null);
    const title = fpTitle.trim();
    const authorName = fpAuthor.trim().slice(0, 24) || "S248 Player";
    const body = fpCaption.trim();
    if (!title && !fpPendingBlob && !body) {
      setFpError("Add a title, caption, or local screenshot first.");
      return;
    }

    setFpSubmitting(true);
    const enLoss = parseAmt(fpKills);
    const myLoss = parseAmt(fpLosses);
    const myPower = parseAmt(fpPower);
    const kd = myLoss > 0 ? Number((enLoss / myLoss).toFixed(2)) : undefined;
    const finalTitle = title || `${fpKind.toUpperCase()}${fpOpponent.trim() ? ` vs ${fpOpponent.trim()}` : ""}`;

    // Screenshots NEVER leave this browser
    let imgId: string | null = null;
    if (fpPendingBlob) {
      imgId = `img-${uid()}`;
      try {
        await putReportImage(imgId, fpPendingBlob, fpPendingName);
      } catch {
        imgId = null;
        showToast("Could not save screenshot locally.");
      }
    }

    let nextBattles = store.battles;
    if (fpSyncBattle && fpKind !== "alliance") {
      nextBattles = [
        ...store.battles,
        {
          id: uid(),
          ts: Date.now(),
          title: finalTitle,
          date: todayIso(),
          type: fpTags.includes("Rally") ? "Rally" : fpTags.includes("Defense") ? "Defense" : "Battle",
          outcome: fpKind === "loss" ? "Loss" : "Win",
          opponent: fpOpponent.trim(),
          tag: fpTags.join(", "),
          myPower,
          enPower: 0,
          myTroops: 0,
          enTroops: 0,
          myLoss,
          enLoss,
          myInj: 0,
          enInj: 0,
          notes: body,
          imgId
        }
      ];
    }

    let nextFeed = store.feed;
    let sharedNow = false;
    let awaitingApproval = false;
    if (fpSharePublic) {
      const shareRes = await publishToShared({
        authorName,
        kind: fpKind,
        title: finalTitle.slice(0, 120),
        body: body.slice(0, 800),
        stats: {
          ...(enLoss > 0 ? { kills: enLoss } : {}),
          ...(myLoss > 0 ? { losses: myLoss } : {}),
          ...(myPower > 0 ? { power: myPower } : {}),
          ...(kd !== undefined ? { kd } : {})
        },
        tags: fpTags.slice(0, 6)
      });
      if (shareRes.ok) {
        setSharedStatus("ok");
        if (shareRes.pendingApproval) {
          awaitingApproval = true;
        } else {
          setSharedItems((prev) => [shareRes.item, ...prev]);
          sharedNow = true;
        }
      } else {
        // Save locally with retry option (also show API validation error clearly)
        setSharedStatus((s) => (s === "loading" ? "unavailable" : s));
        nextFeed = [
          {
            id: `fp-${uid()}`,
            ts: Date.now(),
            date: todayIso(),
            author: authorName,
            type: fpKind === "alliance" ? "Alliance" : fpTags.includes("Rally") ? "Rally" : fpTags.includes("Defense") ? "Defense" : "Battle",
            outcome: fpKind === "win" ? "Win" : fpKind === "loss" ? "Loss" : "Info",
            title: finalTitle,
            opponent: fpOpponent.trim(),
            enLoss,
            myLoss,
            myPower,
            enPower: 0,
            tag: fpTags.join(", "),
            caption: body,
            imgId,
            sample: false,
            sharePending: true
          },
          ...store.feed
        ];
        showToast(`Saved locally (${shareRes.error}) — tap Retry Share anytime.`);
      }
    } else {
      nextFeed = [
        {
          id: `fp-${uid()}`,
          ts: Date.now(),
          date: todayIso(),
          author: authorName,
          type: fpKind === "alliance" ? "Alliance" : "Battle",
          outcome: fpKind === "win" ? "Win" : fpKind === "loss" ? "Loss" : "Info",
          title: finalTitle,
          opponent: fpOpponent.trim(),
          enLoss,
          myLoss,
          myPower,
          enPower: 0,
          tag: fpTags.join(", "),
          caption: body,
          imgId,
          sample: false
        },
        ...store.feed
      ];
    }

    persistStore({ ...store, battles: nextBattles, feed: nextFeed });
    setFpTitle("");
    setFpOpponent("");
    setFpKills("");
    setFpLosses("");
    setFpPower("");
    setFpCaption("");
    setFpPendingBlob(null);
    setFpPendingName("");
    if (fpPreviewUrl) URL.revokeObjectURL(fpPreviewUrl);
    setFpPreviewUrl(null);
    setFpSubmitting(false);
    setPostOpen(false);
    if (awaitingApproval) showToast("Submitted for moderator approval before appearing publicly.");
    else if (sharedNow) showToast("Posted to shared Server 248 feed!");
  };

  const handleDoubleTapLike = (it: FeedDisplayItem) => {
    setDoubleTapMap((prev) => ({ ...prev, [it.id]: (prev[it.id] || 0) + 1 }));
    if (!it.likedByMe) {
      void handleToggleLike(it);
    }
  };

  const stepFeed = (dir: 1 | -1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ top: dir * el.clientHeight, behavior: "smooth" });
  };

  const analysis = analyzeItem
    ? computeKdAnalysis({
        enLoss: analyzeItem.enLoss,
        myLoss: analyzeItem.myLoss,
        myPower: analyzeItem.myPower,
        enPower: analyzeItem.enPower,
        outcome: analyzeItem.outcome
      })
    : null;

  const isFeed = tab === "feed";
  const pendingLocalPosts = store.feed.filter((p) => p.sharePending);
  const authorItems = profileAuthor
    ? feedItems.filter((x) => x.author.toLowerCase() === profileAuthor.toLowerCase())
    : [];

  return (
    <div className="rp-wrap">
      <motion.header
        className="rp-hero"
        initial={reduced ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="rp-head-top">
          <div className="rp-title-stack">
            <h1>{REPORTS_COPY.heading}</h1>
            <div className="rp-mode-pill" role="tablist" aria-label="Reports sections">
              <button
                className={`rp-mode-tab ${isFeed ? "is-active" : ""}`}
                type="button"
                role="tab"
                aria-selected={isFeed}
                onClick={() => selectTab("feed")}
              >
                {isFeed && (
                  <motion.span
                    layoutId="rp-mode-glide"
                    className="rp-glide-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    aria-hidden="true"
                  />
                )}
                <span className="rp-tab-lbl"><IconFeed />{REPORTS_COPY.modes.feed}</span>
              </button>
              <button
                className={`rp-mode-tab ${!isFeed ? "is-active" : ""}`}
                type="button"
                role="tab"
                aria-selected={!isFeed}
                onClick={() => selectTab("overview")}
              >
                {!isFeed && (
                  <motion.span
                    layoutId="rp-mode-glide"
                    className="rp-glide-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    aria-hidden="true"
                  />
                )}
                <span className="rp-tab-lbl"><IconChart />{REPORTS_COPY.modes.analyzer}</span>
              </button>
            </div>
          </div>

          <div className="rp-head-actions">
            <Link className="rp-ghost-link" href="/privacy"><IconShield /><span>Privacy</span></Link>
            <Link className="rp-ghost-link" href="/admin/reports"><IconLock /><span>Mod</span></Link>
          </div>
        </div>

        <AnimatePresence>
          {!isFeed && (
            <motion.nav
              className="rp-subnav"
              role="tablist"
              aria-label="Report Analyzer tabs"
              initial={reduced ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
            >
              {ANALYZER_TABS.map((t) => {
                const active = tab === t;
                return (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    className={active ? "is-active" : ""}
                    aria-selected={active}
                    onClick={() => selectTab(t)}
                  >
                    {active && (
                      <motion.span
                        layoutId="rp-sub-glide"
                        className="rp-sub-glide"
                        transition={{ type: "spring", stiffness: 440, damping: 34 }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="rp-tab-lbl">{REPORTS_COPY.tabs[t]}</span>
                  </button>
                );
              })}
            </motion.nav>
          )}
        </AnimatePresence>
      </motion.header>

      <main>
        {sharedStatus === "unavailable" && (
          <div className="rp-banner-warn" role="status">
            <strong>{REPORTS_COPY.banners.sharedUnavailable}</strong>
            <button className="rp-btn alt sm" type="button" onClick={() => void loadSharedFeed()}>
              Retry Connection
            </button>
          </div>
        )}

        {pendingLocalPosts.length > 0 && isFeed && (
          <div className="rp-banner-info">
            <span>{pendingLocalPosts.length} post(s) saved locally waiting to share.</span>
            <button
              className="rp-btn sm"
              type="button"
              onClick={() => void handleRetryShare(pendingLocalPosts[0])}
            >
              {REPORTS_COPY.feed.retryShare}
            </button>
          </div>
        )}

        {isFeed && (
          <section>
            {/* Unified Glass Control Dock */}
            <div className="rp-dock">
              <div className="rp-chip-row" role="tablist" aria-label="Report categories">
                {[
                  ["all", REPORTS_COPY.feed.forYou],
                  ["Battle", "Battle"],
                  ["Rally", "Rally"],
                  ["Defense", "Defense"],
                  ["Scout", "Scout"],
                  ["Alliance", "Alliance"],
                  ["saved", REPORTS_COPY.feed.saved]
                ].map(([val, lbl]) => {
                  const active = feedCat === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`rp-chip ${active ? "active" : ""}`}
                      onClick={() => {
                        setFeedCat(val);
                        setActiveIdx(0);
                        if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
                      }}
                    >
                      {active && (
                        <motion.span
                          layoutId="rp-cat-glide"
                          className="rp-cat-pill"
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                          aria-hidden="true"
                        />
                      )}
                      <span className="rp-tab-lbl">{lbl}</span>
                    </button>
                  );
                })}
              </div>

              <div className="rp-dock-right">
                <SearchExpand
                  value={feedQuery}
                  onChange={setFeedQuery}
                  placeholder={REPORTS_COPY.feed.searchPlaceholder}
                />

                <div className="rp-seg" role="group" aria-label="Sort reports">
                  <button
                    type="button"
                    className={`rp-seg-btn ${feedSort === "new" ? "active" : ""}`}
                    onClick={() => setFeedSort("new")}
                    aria-pressed={feedSort === "new"}
                  >
                    {feedSort === "new" && (
                      <motion.span
                        layoutId="rp-sort-glide"
                        className="rp-seg-pill"
                        transition={{ type: "spring", stiffness: 460, damping: 34 }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="rp-tab-lbl"><IconClock />{REPORTS_COPY.feed.sortNew}</span>
                  </button>
                  <button
                    type="button"
                    className={`rp-seg-btn ${feedSort === "top" ? "active" : ""}`}
                    onClick={() => setFeedSort("top")}
                    aria-pressed={feedSort === "top"}
                  >
                    {feedSort === "top" && (
                      <motion.span
                        layoutId="rp-sort-glide"
                        className="rp-seg-pill"
                        transition={{ type: "spring", stiffness: 460, damping: 34 }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="rp-tab-lbl"><IconFlame />{REPORTS_COPY.feed.sortTop}</span>
                  </button>
                </div>

                <div className="rp-seg" role="group" aria-label="Layout view">
                  <button
                    type="button"
                    className={`rp-seg-btn ${feedView === "feed" ? "active" : ""}`}
                    onClick={() => setFeedView("feed")}
                    aria-pressed={feedView === "feed"}
                  >
                    {feedView === "feed" && (
                      <motion.span
                        layoutId="rp-view-glide"
                        className="rp-seg-pill"
                        transition={{ type: "spring", stiffness: 460, damping: 34 }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="rp-tab-lbl"><IconFeed />{REPORTS_COPY.feed.viewFeed}</span>
                  </button>
                  <button
                    type="button"
                    className={`rp-seg-btn ${feedView === "grid" ? "active" : ""}`}
                    onClick={() => setFeedView("grid")}
                    aria-pressed={feedView === "grid"}
                  >
                    {feedView === "grid" && (
                      <motion.span
                        layoutId="rp-view-glide"
                        className="rp-seg-pill"
                        transition={{ type: "spring", stiffness: 460, damping: 34 }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="rp-tab-lbl"><IconGrid />{REPORTS_COPY.feed.viewGrid}</span>
                  </button>
                </div>

                <PressShineButton type="button" onClick={() => setPostOpen(true)}>
                  <IconPlus /><span>{REPORTS_COPY.feed.postBtn}</span>
                </PressShineButton>
              </div>
            </div>

            {sharedStatus === "ok" && (
              <div className="rp-live-bar">
                <span className="rp-live-chip">
                  <i className="rp-live-dot" aria-hidden="true" />
                  Live · excluding samples
                </span>
                <span className="rp-stat-chip"><strong>{sharedTotals.count}</strong> posts</span>
                <span className="rp-stat-chip ok"><strong>{fmtC(sharedTotals.kills)}</strong> kills</span>
                <span className="rp-stat-chip bad"><strong>{fmtC(sharedTotals.losses)}</strong> losses</span>
              </div>
            )}

            <AnimatePresence mode="wait">
              {feedView === "grid" ? (
                <motion.div
                  key="grid"
                  className="rp-gv-grid"
                  initial={reduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                >
                  {feedItems.length === 0 ? (
                    <div className="rp-empty" style={{ gridColumn: "1/-1" }}>
                      {REPORTS_COPY.feed.emptyTitle}
                    </div>
                  ) : (
                    feedItems.map((it, i) => {
                      const kd = it.myLoss > 0 ? `${(it.enLoss / it.myLoss).toFixed(2)}x` : "";
                      const cls = it.outcome === "Win" ? "win" : it.outcome === "Loss" ? "loss" : "";
                      const cmtCount = store.social[it.id]?.comments.length || 0;
                      return (
                        <motion.button
                          key={it.id}
                          type="button"
                          className={`rp-gv-tile ${cls}`}
                          initial={reduced ? false : { opacity: 0, y: 14, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{
                            delay: reduced ? 0 : Math.min(i * 0.035, 0.28),
                            type: "spring",
                            stiffness: 360,
                            damping: 28
                          }}
                          whileHover={reduced ? undefined : { y: -4, scale: 1.015 }}
                          whileTap={reduced ? undefined : { scale: 0.975 }}
                          onClick={() => setAnalyzeItem(it)}
                        >
                          {it.imgId && imgUrls[it.imgId] ? (
                            <img className="gv-shot" src={imgUrls[it.imgId]} alt={it.title} />
                          ) : (
                            <div className={`rp-gv-poster ${cls}`}>
                              <span className="rp-gv-gridlines" aria-hidden="true" />
                              <strong className="gp-big">
                                {it.outcome === "Win" ? "VICTORY" : it.outcome === "Loss" ? "DEFEAT" : it.type.toUpperCase()}
                              </strong>
                              <small>{kd ? `K/D ${kd}` : it.title}</small>
                            </div>
                          )}
                          <div className="rp-gv-scrim" />
                          <div className="rp-gv-top">
                            <span className={`rp-tk-pill ${cls}`}>
                              {it.outcome === "Info" ? it.type.toUpperCase() : it.outcome.toUpperCase()}
                            </span>
                            {it.sample && <span className="rp-tk-pill sample">{REPORTS_COPY.banners.sampleBadge}</span>}
                          </div>
                          <div className="rp-gv-bot">
                            <div>
                              <strong>{it.author}</strong>
                              <small>{it.date}{kd ? ` · ${kd}` : ""}</small>
                            </div>
                            <span className="rp-gv-rx">
                              <span><IconHeart filled={it.likedByMe} />{it.likeCount}</span>
                              <span><IconComment />{cmtCount}</span>
                            </span>
                          </div>
                        </motion.button>
                      );
                    })
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key="feed"
                  initial={reduced ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, y: -10 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="rp-feed-stage">
                    <div
                      className="rp-feed-scroller"
                      ref={scrollerRef}
                      onScroll={(e) => {
                        const el = e.currentTarget;
                        const idx = Math.round(el.scrollTop / Math.max(1, el.clientHeight));
                        setActiveIdx(Math.max(0, Math.min(feedItems.length - 1, idx)));
                      }}
                    >
                      {feedItems.length === 0 ? (
                        <div className="rp-tk-card" style={{ justifyContent: "center", alignItems: "center", textAlign: "center", padding: 28 }}>
                          <h2 style={{ color: "#fff" }}>{REPORTS_COPY.feed.emptyTitle}</h2>
                          <p className="rp-note">{REPORTS_COPY.feed.emptySub}</p>
                          <PressShineButton type="button" onClick={() => setPostOpen(true)}>
                            <IconPlus /><span>{REPORTS_COPY.feed.postBtn}</span>
                          </PressShineButton>
                        </div>
                      ) : (
                        feedItems.map((it) => {
                          const kd = it.myLoss > 0 ? `${(it.enLoss / it.myLoss).toFixed(2)}x` : it.enLoss > 0 ? "∞" : "";
                          const bgCls = it.outcome === "Win" ? "win-bg" : it.outcome === "Loss" ? "loss-bg" : it.type === "Alliance" ? "ev-bg" : "";
                          const saved = !!store.social[it.id]?.saved;
                          const cmtCount = store.social[it.id]?.comments.length || 0;
                          const wmText = it.outcome === "Win" ? "WIN" : it.outcome === "Loss" ? "LOSS" : it.type.toUpperCase();
                          return (
                            <LayeredReportSurface
                              key={it.id}
                              className={`rp-tk-card ${bgCls}`}
                              onDoubleClick={() => handleDoubleTapLike(it)}
                              onPointerDown={(e) => {
                                if ((e.target as HTMLElement).closest("button,a,input,select,textarea")) return;
                                swipeRef.current = { id: it.id, sx: e.clientX, sy: e.clientY, dx: 0, active: true, horiz: false };
                              }}
                              onPointerMove={(e) => {
                                const sw = swipeRef.current;
                                if (!sw || !sw.active || sw.id !== it.id) return;
                                const mx = e.clientX - sw.sx;
                                const my = e.clientY - sw.sy;
                                if (!sw.horiz) {
                                  if (Math.abs(my) > 14 && Math.abs(my) > Math.abs(mx)) {
                                    sw.active = false;
                                    return;
                                  }
                                  if (Math.abs(mx) > 14) sw.horiz = true;
                                }
                                sw.dx = mx;
                              }}
                              onPointerUp={() => {
                                const sw = swipeRef.current;
                                swipeRef.current = null;
                                if (!sw || !sw.horiz || sw.id !== it.id) return;
                                if (sw.dx > 62) setProfileAuthor(it.author);
                                else if (sw.dx < -62) setAnalyzeItem(it);
                              }}
                            >
                              {/* Layer 0: Subtle Tactical Depth Grid */}
                              <div className="rp-layer-grid" aria-hidden="true" />

                              {/* Layer 1: Giant Ambient Background Watermark */}
                              <div className="rp-layer-wm" aria-hidden="true">{wmText}</div>

                              {/* Layer 2: Media or Elevated Glass Poster */}
                              {it.imgId && imgUrls[it.imgId] ? (
                                <div className="rp-tk-media">
                                  <img className="tk-bg" src={imgUrls[it.imgId]} alt="" aria-hidden="true" />
                                  <img
                                    className="tk-fg"
                                    src={imgUrls[it.imgId]}
                                    alt={it.title}
                                    onClick={() => void openImageModal(it.imgId, it.title, `@${it.author} · ${it.caption}`)}
                                  />
                                </div>
                              ) : (
                                <div className="rp-tk-poster">
                                  <div className={`tk-big ${it.outcome === "Win" ? "ok" : it.outcome === "Loss" ? "bad" : "info"}`}>
                                    {it.outcome === "Win" ? "VICTORY" : it.outcome === "Loss" ? "DEFEAT" : it.type.toUpperCase()}
                                  </div>
                                  {it.opponent && <div className="rp-poster-vs">vs {it.opponent}</div>}
                                  {(it.enLoss > 0 || it.myLoss > 0 || kd || it.myPower > 0) && (
                                    <div className="tk-grid">
                                      {it.enLoss > 0 && <div className="tk-stat"><b>{fmtC(it.enLoss)}</b><span>Enemy Lost</span></div>}
                                      {it.myLoss > 0 && <div className="tk-stat"><b>{fmtC(it.myLoss)}</b><span>Your Lost</span></div>}
                                      {kd && <div className="tk-stat accent"><b>{kd}</b><span>K/D Ratio</span></div>}
                                      {it.myPower > 0 && <div className="tk-stat"><b>{fmtC(it.myPower)}</b><span>Power</span></div>}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Layer 3: Gradient Scrim + Double-Tap Burst */}
                              <div className="rp-tk-scrim" />
                              <DoubleTapBurst trigger={doubleTapMap[it.id] || 0} />

                              {/* Layer 4: Foreground Glass Chrome */}
                              <div className="rp-tk-top">
                                <button className="rp-tk-author" type="button" onClick={() => setProfileAuthor(it.author)}>
                                  <span className="rp-tk-avatar">{(it.author || "S")[0].toUpperCase()}</span>
                                  <span>
                                    <div>@{it.author}</div>
                                    <small>{it.date} · {it.type}</small>
                                  </span>
                                </button>
                                <div className="rp-row" style={{ gap: 5 }}>
                                  {it.source === "shared" && <span className="rp-tk-pill shared">SHARED</span>}
                                  {it.sharePending && <span className="rp-tk-pill sample">LOCAL</span>}
                                  {it.sample && <span className="rp-tk-pill sample">{REPORTS_COPY.banners.sampleBadge}</span>}
                                  <span className={`rp-tk-pill ${it.outcome === "Win" ? "win" : it.outcome === "Loss" ? "loss" : ""}`}>
                                    {it.outcome === "Info" ? it.type.toUpperCase() : it.outcome.toUpperCase()}
                                  </span>
                                </div>
                              </div>

                              <div className="rp-tk-rail">
                                <LikeBurstButton
                                  liked={it.likedByMe}
                                  count={it.likeCount}
                                  onToggle={() => void handleToggleLike(it)}
                                />
                                <motion.button
                                  className="rp-tk-act"
                                  type="button"
                                  onClick={() => setCommentPostId(it.id)}
                                  aria-label="Comments"
                                  whileTap={reduced ? undefined : { scale: 0.86 }}
                                >
                                  <span className="ico"><IconComment /></span>
                                  <RollingCount value={cmtCount} />
                                </motion.button>
                                <SaveBookmarkButton saved={saved} onToggle={() => handleToggleSave(it)} />
                                <motion.button
                                  className="rp-tk-act"
                                  type="button"
                                  onClick={() => setAnalyzeItem(it)}
                                  aria-label="Analyze report"
                                  whileTap={reduced ? undefined : { scale: 0.86 }}
                                >
                                  <span className="ico"><IconChart /></span>
                                  <span>Analyze</span>
                                </motion.button>
                                <CopyShareButton
                                  onCopy={async () => {
                                    const txt = `[Server 248 · ${it.type}] ${it.title} (${it.outcome}) | Kills: ${fmtC(it.enLoss)} | Lost: ${fmtC(it.myLoss)} | K/D: ${kd || "–"}`;
                                    try {
                                      await navigator.clipboard.writeText(txt);
                                      showToast("Report summary copied!");
                                      return true;
                                    } catch {
                                      showToast("Copy unavailable.");
                                      return false;
                                    }
                                  }}
                                />
                                {it.source === "shared" && (
                                  <motion.button
                                    className="rp-tk-act"
                                    type="button"
                                    onClick={() => void handleFlag(it)}
                                    aria-label="Flag report"
                                    whileTap={reduced ? undefined : { scale: 0.86 }}
                                  >
                                    <span className="ico"><IconFlag /></span>
                                    <span>{REPORTS_COPY.feed.flagBtn}</span>
                                  </motion.button>
                                )}
                                {it.isMine && (it.source === "shared" || it.source === "feed") && (
                                  <motion.button
                                    className="rp-tk-act"
                                    type="button"
                                    onClick={() => void handleDelete(it)}
                                    aria-label="Delete report"
                                    whileTap={reduced ? undefined : { scale: 0.86 }}
                                  >
                                    <span className="ico"><IconTrash /></span>
                                    <span>Del</span>
                                  </motion.button>
                                )}
                              </div>

                              <div className="rp-tk-bottom">
                                <div className="rp-tk-cap-card">
                                  <h2 className="rp-tk-title">{it.title}</h2>
                                  {it.caption && <p className="rp-tk-cap">{it.caption}</p>}
                                  <div className="rp-tk-chips">
                                    {it.enLoss > 0 && <span className="rp-tk-chip">Kills {fmtC(it.enLoss)}</span>}
                                    {it.myLoss > 0 && <span className="rp-tk-chip">Lost {fmtC(it.myLoss)}</span>}
                                    {kd && <span className="rp-tk-chip gold">K/D {kd}</span>}
                                    {it.tags.map((t) => (
                                      <span className="rp-tk-chip" key={t}>#{t}</span>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            </LayeredReportSurface>
                          );
                        })
                      )}
                    </div>

                    <div className="rp-feed-nav-col">
                      <motion.button
                        className="rp-feed-nav-btn"
                        type="button"
                        whileTap={reduced ? undefined : { scale: 0.88 }}
                        onClick={() => stepFeed(-1)}
                        aria-label="Previous report"
                      >
                        ▲
                      </motion.button>
                      <span className="rp-feed-counter">{feedItems.length ? `${activeIdx + 1}/${feedItems.length}` : "0/0"}</span>
                      <motion.button
                        className="rp-feed-nav-btn"
                        type="button"
                        whileTap={reduced ? undefined : { scale: 0.88 }}
                        onClick={() => stepFeed(1)}
                        aria-label="Next report"
                      >
                        ▼
                      </motion.button>
                    </div>
                  </div>

                  <div className="rp-swipe-hint">
                    <button type="button" onClick={() => feedItems[activeIdx] && setProfileAuthor(feedItems[activeIdx].author)}>
                      {REPORTS_COPY.feed.hintProfile}
                    </button>
                    <span className="rp-dtap-hint">Double-tap card to like</span>
                    <button type="button" onClick={() => feedItems[activeIdx] && setAnalyzeItem(feedItems[activeIdx])}>
                      {REPORTS_COPY.feed.hintAnalyze}
                    </button>
                  </div>

                  {nextCursor && (
                    <div style={{ textAlign: "center", marginTop: 14 }}>
                      <motion.button
                        className="rp-btn alt sm"
                        type="button"
                        whileTap={reduced ? undefined : { scale: 0.96 }}
                        disabled={loadingMore}
                        onClick={async () => {
                          setLoadingMore(true);
                          await loadSharedFeed(nextCursor);
                          setLoadingMore(false);
                        }}
                      >
                        {loadingMore ? "Loading…" : REPORTS_COPY.feed.loadMore}
                      </motion.button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        )}

        {tab === "overview" && (
          <OverviewTab
            store={store}
            onNavigate={(t) => selectTab(t)}
            onExportBackup={() => {
              const payload = { version: 1, exportedAt: new Date().toISOString(), data: store };
              const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `loj-reports-backup-${todayIso()}.json`;
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
              showToast("JSON backup exported");
            }}
            onImportBackup={async (file) => {
              try {
                const parsed = JSON.parse(await file.text()) as { data?: Partial<ReportsStore> } & Partial<ReportsStore>;
                const src = parsed.data || parsed;
                const mergeById = <T extends { id: string }>(dst: T[], inc: unknown) => {
                  const seen = new Set(dst.map((x) => x.id));
                  const out = [...dst];
                  if (Array.isArray(inc)) {
                    for (const item of inc as T[]) {
                      if (item?.id && !seen.has(item.id)) {
                        seen.add(item.id);
                        out.push(item);
                      }
                    }
                  }
                  return out;
                };
                persistStore({
                  ...store,
                  battles: mergeById(store.battles, src.battles),
                  events: mergeById(store.events, src.events),
                  power: mergeById(store.power, src.power),
                  vault: mergeById(store.vault, src.vault),
                  feed: mergeById(store.feed, src.feed)
                });
                showToast("Backup imported");
              } catch {
                showToast("Import failed: invalid JSON file.");
              }
            }}
            onClearAll={async () => {
              await clearAllReportImages();
              persistStore({ ...emptyStore(), profile: store.profile, seeded: true });
              showToast("All local report data cleared");
            }}
          />
        )}

        {tab === "battle" && (
          <BattleReportsTab
            battles={store.battles}
            onChange={(battles) => persistStore({ ...store, battles })}
            onOpenImage={(id, t, c, d) => void openImageModal(id, t, c, d)}
            onToast={showToast}
          />
        )}

        {tab === "alliance" && (
          <AllianceEventsTab
            events={store.events}
            onChange={(events) => persistStore({ ...store, events })}
            onToast={showToast}
          />
        )}

        {tab === "power" && (
          <PowerTrackerTab
            snapshots={store.power}
            defaultPlayer={store.profile}
            onChange={(power) => persistStore({ ...store, power })}
            onToast={showToast}
          />
        )}

        {tab === "vault" && (
          <ScreenshotVaultTab
            items={store.vault}
            onChange={(vault) => persistStore({ ...store, vault })}
            onOpenImage={(id, t, c) => void openImageModal(id, t, c)}
            onToast={showToast}
          />
        )}
      </main>

      <footer className="rp-footer">
        {REPORTS_COPY.disclaimer} · <Link href="/privacy">Privacy Policy</Link>
      </footer>

      {/* Post Report Modal */}
      <AnimatePresence>
        {postOpen && (
          <motion.div
            className="rp-modal"
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.target === e.currentTarget && setPostOpen(false)}
          >
            <motion.div
              className="rp-modal-inner"
              style={{ width: "min(540px, 96vw)" }}
              initial={reduced ? false : { opacity: 0, scale: 0.94, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, scale: 0.95, y: 14 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
            >
            <div className="rp-row-between" style={{ marginBottom: 10 }}>
              <h2>{REPORTS_COPY.postModal.heading}</h2>
              <button className="rp-btn alt sm" type="button" onClick={() => setPostOpen(false)}>
                {REPORTS_COPY.postModal.closeBtn}
              </button>
            </div>

            <div className="rp-privacy-notice" role="note">
              {REPORTS_COPY.banners.postPrivacyNotice}
            </div>

            {fpError && <div className="rp-banner-err">{fpError}</div>}

            <label className="rp-dropzone" style={{ padding: 12, marginBottom: 10 }}>
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f || !f.type.startsWith("image/")) return;
                  if (fpPreviewUrl) URL.revokeObjectURL(fpPreviewUrl);
                  setFpPendingBlob(f);
                  setFpPendingName(f.name);
                  setFpPreviewUrl(URL.createObjectURL(f));
                }}
              />
              <strong>Attach screenshot (local browser only)</strong>
              <span className="rp-note">{REPORTS_COPY.banners.screenshotLocalOnly}</span>
            </label>
            {fpPreviewUrl && (
              <div className="rp-preview-box" style={{ minHeight: 100, marginBottom: 10 }}>
                <img src={fpPreviewUrl} alt="Local preview" style={{ maxHeight: 150 }} />
              </div>
            )}

            <div className="rp-grid">
              <div><label>In-game name (1–24 chars)</label><input value={fpAuthor} maxLength={24} onChange={(e) => setFpAuthor(e.target.value)} /></div>
              <div>
                <label>Kind</label>
                <select value={fpKind} onChange={(e) => setFpKind(e.target.value as SharedReportKind)}>
                  <option value="win">Win</option>
                  <option value="loss">Loss</option>
                  <option value="alliance">Alliance</option>
                </select>
              </div>
              <div><label>Title</label><input value={fpTitle} maxLength={120} onChange={(e) => setFpTitle(e.target.value)} placeholder="e.g. Fortress Defense Hold" /></div>
              <div><label>Opponent / Event</label><input value={fpOpponent} onChange={(e) => setFpOpponent(e.target.value)} placeholder="optional" /></div>
              <div><label>Enemy lost / Kills</label><input inputMode="decimal" value={fpKills} onChange={(e) => setFpKills(e.target.value)} placeholder="e.g. 45K" /></div>
              <div><label>Your losses</label><input inputMode="decimal" value={fpLosses} onChange={(e) => setFpLosses(e.target.value)} placeholder="e.g. 18K" /></div>
              <div><label>Power (optional)</label><input inputMode="decimal" value={fpPower} onChange={(e) => setFpPower(e.target.value)} placeholder="e.g. 52M" /></div>
            </div>

            <div style={{ marginTop: 10 }}>
              <label>Tags (up to 6)</label>
              <div className="rp-row">
                {ALLOWED_TAGS.map((t) => {
                  const active = fpTags.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      className={`rp-chip ${active ? "active" : ""}`}
                      onClick={() => {
                        if (active) setFpTags(fpTags.filter((x) => x !== t));
                        else if (fpTags.length < 6) setFpTags([...fpTags, t]);
                      }}
                    >
                      #{t}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ marginTop: 10 }}>
              <label>Notes (no links or Discord invites)</label>
              <textarea value={fpCaption} maxLength={800} onChange={(e) => setFpCaption(e.target.value)} placeholder="Hero combo, buffs, timing…" />
            </div>

            <label className="rp-check-inline" style={{ marginTop: 10 }}>
              <input type="checkbox" checked={fpSharePublic} onChange={(e) => setFpSharePublic(e.target.checked)} />
              {REPORTS_COPY.postModal.shareToggle}
            </label>
            <label className="rp-check-inline" style={{ marginTop: 6 }}>
              <input type="checkbox" checked={fpSyncBattle} onChange={(e) => setFpSyncBattle(e.target.checked)} />
              {REPORTS_COPY.postModal.syncBattleToggle}
            </label>

              <div className="rp-row" style={{ marginTop: 12 }}>
                <PressShineButton type="button" disabled={fpSubmitting} onClick={() => void handleSubmitPost()}>
                  <span>{fpSubmitting ? "Posting…" : REPORTS_COPY.postModal.submitBtn}</span>
                </PressShineButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick Analyze Drawer (Swipe Left) */}
      <AnimatePresence>
        {analyzeItem && analysis && (
          <motion.div
            className="rp-drawer-bg"
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.target === e.currentTarget && setAnalyzeItem(null)}
          >
            <motion.div
              className="rp-drawer"
              role="dialog"
              aria-label="Report Quick Analysis"
              initial={reduced ? false : { x: "100%" }}
              animate={{ x: 0 }}
              exit={reduced ? undefined : { x: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
            >
            <div className="rp-drawer-head">
              <div><strong>Report Analysis</strong><div className="rp-note">Swipe left · K/D breakdown</div></div>
              <button className="rp-btn alt sm" type="button" onClick={() => setAnalyzeItem(null)}>Close</button>
            </div>
            <div className="rp-drawer-body">
              <div className="rp-row">
                <span className={`rp-badge ${analysis.vCls}`}>{analysis.verdict}</span>
                <span className="rp-badge cat">{analyzeItem.type}</span>
                {analyzeItem.sample && <span className="rp-badge low">Sample</span>}
              </div>
              <h2 style={{ margin: 0 }}>{analyzeItem.title}</h2>
              <div className="rp-note">@{analyzeItem.author} · {analyzeItem.date}</div>
              {analysis.totalCas > 0 && (
                <div>
                  <div className="rp-row-between" style={{ fontSize: "0.82rem" }}>
                    <span className="ok-txt"><strong>Enemy Lost: {fmtN(analyzeItem.enLoss)}</strong></span>
                    <span className="bad-txt"><strong>Your Lost: {fmtN(analyzeItem.myLoss)}</strong></span>
                  </div>
                  <div className="rp-trade-bar">
                    <div className="trade-kill" style={{ width: `${analysis.killPct.toFixed(1)}%` }} />
                    <div className="trade-loss" style={{ width: `${(100 - analysis.killPct).toFixed(1)}%` }} />
                  </div>
                  <div className="rp-note">K/D ratio: <strong>{analysis.kdTxt}</strong> ({analysis.killPct.toFixed(0)}% enemy casualties)</div>
                </div>
              )}
              <div className="rp-card" style={{ margin: 0, background: "var(--panel2)" }}>
                <div className="rp-ana-kv"><span className="rp-note">Outcome</span><strong>{analyzeItem.outcome}</strong></div>
                <div className="rp-ana-kv"><span className="rp-note">K/D Ratio</span><strong>{analysis.kdTxt}</strong></div>
                <div className="rp-ana-kv"><span className="rp-note">Your Power</span><strong>{analyzeItem.myPower ? fmtC(analyzeItem.myPower) : "–"}</strong></div>
                <div className="rp-ana-kv"><span className="rp-note">Power Gap</span><strong>{analysis.pwrGapTxt}</strong></div>
              </div>
              <div className="rp-banner-info" style={{ display: "block" }}>
                <strong>Takeaway</strong>
                <p style={{ margin: "4px 0 0" }}>{analysis.takeaway}</p>
              </div>
              {analyzeItem.caption && <div className="rp-note"><strong>Notes:</strong> {analyzeItem.caption}</div>}
            </div>
            <div className="rp-drawer-foot">
              <button
                className="rp-btn"
                type="button"
                onClick={() => {
                  const dest = analyzeItem.targetTab;
                  setAnalyzeItem(null);
                  selectTab(dest);
                }}
              >
                Open Full Analyzer →
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Author Profile Drawer (Swipe Right) */}
      <AnimatePresence>
        {profileAuthor && (
          <motion.div
            className="rp-drawer-bg left-side"
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.target === e.currentTarget && setProfileAuthor(null)}
          >
            <motion.div
              className="rp-drawer"
              role="dialog"
              aria-label="Player Profile"
              initial={reduced ? false : { x: "-100%" }}
              animate={{ x: 0 }}
              exit={reduced ? undefined : { x: "-100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
            >
            <div className="rp-drawer-head">
              <div><strong>@{profileAuthor}</strong><div className="rp-note">Swipe right · Server 248</div></div>
              <button className="rp-btn alt sm" type="button" onClick={() => setProfileAuthor(null)}>Close</button>
            </div>
            <div className="rp-drawer-body">
              {(() => {
                const wins = authorItems.filter((x) => x.outcome === "Win").length;
                const losses = authorItems.filter((x) => x.outcome === "Loss").length;
                const kills = authorItems.reduce((a, x) => a + x.enLoss, 0);
                const myLoss = authorItems.reduce((a, x) => a + x.myLoss, 0);
                const likes = authorItems.reduce((a, x) => a + x.likeCount, 0);
                return (
                  <>
                    <div className="rp-prof-stats">
                      <div className="pstat"><b>{authorItems.length}</b><span>Reports</span></div>
                      <div className="pstat"><b>{wins + losses ? fmtPct(wins / (wins + losses)) : "–"}</b><span>Win Rate</span></div>
                      <div className="pstat"><b>{myLoss > 0 ? `${(kills / myLoss).toFixed(2)}x` : "–"}</b><span>K/D</span></div>
                      <div className="pstat"><b>{fmtC(kills)}</b><span>Kills</span></div>
                      <div className="pstat"><b>{fmtC(myLoss)}</b><span>Lost</span></div>
                      <div className="pstat"><b>{likes}</b><span>Likes</span></div>
                    </div>
                    {authorItems.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="rp-mini-post"
                        onClick={() => {
                          setProfileAuthor(null);
                          setAnalyzeItem(p);
                        }}
                      >
                        <span className={`rp-badge ${p.outcome === "Win" ? "win" : p.outcome === "Loss" ? "loss" : "info"}`}>{p.outcome}</span>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <strong style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.title}</strong>
                          <span className="rp-note">{p.date} · {p.type}</span>
                        </span>
                      </button>
                    ))}
                  </>
                );
              })()}
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Local Comments Drawer */}
      <AnimatePresence>
        {commentPostId && (
          <motion.div
            className="rp-drawer-bg"
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.target === e.currentTarget && setCommentPostId(null)}
          >
            <motion.div
              className="rp-drawer"
              role="dialog"
              aria-label="Comments"
              initial={reduced ? false : { x: "100%" }}
              animate={{ x: 0 }}
              exit={reduced ? undefined : { x: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
            >
            <div className="rp-drawer-head">
              <div><strong>Local Comments</strong><div className="rp-note">Saved in this browser only</div></div>
              <button className="rp-btn alt sm" type="button" onClick={() => setCommentPostId(null)}>Close</button>
            </div>
            <div className="rp-drawer-body">
              {(store.social[commentPostId]?.comments || []).length === 0 ? (
                <div className="rp-empty">No comments yet.</div>
              ) : (
                (store.social[commentPostId]?.comments || []).map((c) => (
                  <div key={c.id} className="rp-card" style={{ margin: 0, background: "var(--panel2)", padding: 10 }}>
                    <div className="rp-row-between">
                      <strong>@{c.author}</strong>
                      <button
                        className="rp-btn alt sm"
                        type="button"
                        aria-label={`Delete comment by ${c.author}`}
                        onClick={() => {
                          const soc = store.social[commentPostId] || emptySocial();
                          persistStore({
                            ...store,
                            social: {
                              ...store.social,
                              [commentPostId]: {
                                ...soc,
                                comments: soc.comments.filter((x) => x.id !== c.id)
                              }
                            }
                          });
                        }}
                      >
                        ×
                      </button>
                    </div>
                    <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{c.text}</p>
                  </div>
                ))
              )}
            </div>
            <div className="rp-drawer-foot">
              <div className="rp-row" style={{ flexWrap: "nowrap" }}>
                <input
                  value={commentDraft}
                  onChange={(e) => setCommentDraft(e.target.value)}
                  placeholder="Write a note…"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && commentDraft.trim()) {
                      const soc = store.social[commentPostId] || emptySocial();
                      persistStore({
                        ...store,
                        social: {
                          ...store.social,
                          [commentPostId]: {
                            ...soc,
                            comments: [
                              ...soc.comments,
                              { id: uid(), author: store.profile, text: commentDraft.trim(), ts: Date.now(), likes: 0, liked: false }
                            ]
                          }
                        }
                      });
                      setCommentDraft("");
                    }
                  }}
                />
                <button
                  className="rp-btn sm"
                  type="button"
                  onClick={() => {
                    if (!commentDraft.trim()) return;
                    const soc = store.social[commentPostId] || emptySocial();
                    persistStore({
                      ...store,
                      social: {
                        ...store.social,
                        [commentPostId]: {
                          ...soc,
                          comments: [
                            ...soc.comments,
                            { id: uid(), author: store.profile, text: commentDraft.trim(), ts: Date.now(), likes: 0, liked: false }
                          ]
                        }
                      }
                    });
                    setCommentDraft("");
                  }}
                >
                  Post
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Image Lightbox */}
      <AnimatePresence>
        {modalImg && (
          <motion.div
            className="rp-modal"
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.target === e.currentTarget && setModalImg(null)}
          >
            <motion.div
              className="rp-modal-inner"
              initial={reduced ? false : { opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduced ? undefined : { opacity: 0, scale: 0.94 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
            >
              <div className="rp-row-between" style={{ marginBottom: 10 }}>
                <strong>{modalImg.title}</strong>
                <button className="rp-btn alt sm" type="button" onClick={() => setModalImg(null)}>Close</button>
              </div>
              <img src={modalImg.url} alt={modalImg.title} style={{ maxWidth: "100%", maxHeight: "74vh", display: "block", margin: "0 auto" }} />
              {modalImg.caption && <p className="rp-note">{modalImg.caption}</p>}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toastMsg && (
          <motion.div
            className="rp-toast"
            role="status"
            aria-live="polite"
            initial={reduced ? false : { opacity: 0, y: 18, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? undefined : { opacity: 0, y: 12, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 460, damping: 30 }}
          >
            <IconCheck />
            <span>{toastMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
