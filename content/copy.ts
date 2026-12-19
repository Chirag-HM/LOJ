/**
 * Editable UI copy for the Server 248 Command Dashboard.
 * Keep headings, slogans, labels, and descriptive text here so wording
 * can be updated in one place without touching component logic.
 */

export type TeamModeKey = "gorilla" | "cage" | "solo" | "rally_atk" | "rally_def";

export interface TeamModeCopy {
  name: string;
  sub: string;
  note: string;
  tips: string[];
}

export interface GorillaDayCopy {
  key: string;
  label: string;
  sub: string;
  note: string;
}

export const TEAMS_COPY = {
  navTag: "Hero Teams",
  breadcrumbParent: "Heroes",
  kickerSuffix: "Hero Teams · Powered by your S248 hero database",
  heading: "Hero Teams",
  lead: "Mode-specific 1 Shield · 1 Bomber · 1 Shooter lineups ranked from hero War skills. Toggle My Heroes to build strictly from heroes marked owned in the Hero Database.",
  controls: {
    marchesLabel: "Marches",
    marches1: "1",
    marches2: "2",
    marches3: "3 Marches",
    allHeroes: (count: number) => `All Heroes (${count})`,
    myHeroes: (count: number) => `My Heroes (${count})`,
    maxSeasonLabel: "Max Season",
    maxSeasonAll: "All (S1–S8)",
    maxSeasonUpTo: (s: number) => `Up to S${s}`,
    maxSeasonS1: "S1 Only",
    resetSwaps: "Reset Swaps",
    copyLineup: "Copy Lineup"
  },
  labels: {
    marchPrefix: "March",
    bossSuffix: "Boss",
    todayTag: "TODAY",
    emptySlot: "EMPTY",
    missingHero: "Missing hero",
    ownedBadge: "OWN",
    swapSection: "Also Good · Swap Slot",
    useSwap: "Use",
    ratioHeading: "Recommended Troop Split",
    gorillaMatrixHeading: "Gorilla Daily Troop Ratios",
    gorillaMatrixFootnote: "With Ada: send ~1,000 Shields so her 2nd skill activates.",
    defaultSkillFallback: "General troop bonus",
    missingHeroSkillFallback: "Hero entry not found in heroes.json.",
    warTag: "War",
    exEquipPrefix: "Ex. Equip",
    closeModal: "Close",
    markOwned: "☆ Mark Owned",
    removeOwned: "★ Owned (Remove)",
    openHeroesDb: "Open Full Hero Database →"
  },
  cage: {
    leadBtn: "Lead",
    joinBtn: "Join",
    joinNote: "Joining: only your 1st-slot hero's 1st War skill applies!",
    leadNote: "Leading: Shooters + Bombers (no Shields) with your top joiners.",
    ratioNote: (ratio: string, role: string) =>
      `${ratio.replace("/", "% Bomber / ")}% Shooter · No Shields (${role.toUpperCase()})`,
    joinersHeading: "Ask Your Top 4 Joiners For",
    joinersSub: "Only the 1st slot hero's 1st War skill counts",
    joinerRankPrefix: "Joiner"
  },
  emptyState: {
    noMatches: "No heroes match this filter.",
    noMatchesMinePrefix: "Mark heroes as owned in ",
    noMatchesMineLink: "Heroes",
    noMatchesMineSuffix: " or switch back to All Heroes.",
    noMatchesSeason: "Raise the Max Season filter."
  },
  toasts: {
    noOwnedYet: "Mark owned heroes in Heroes page first",
    swapsReset: "Mode swaps reset",
    copied: "Lineup copied!",
    copyFailed: "Copy ready — check permissions",
    clipboardUnavailable: "Clipboard unavailable on this browser"
  },
  disclaimer:
    "Server 248 Fan Command Suite · Hero skills, stats, and portraits come from your local heroes.json database. Always verify march performance in-game against your star levels & gear.",
  modes: {
    gorilla: {
      name: "Gorilla",
      sub: "Daily Boss · 3 Marches",
      note: "System troops match your highest tier — your own soldiers stay home.",
      tips: [
        "System troops at your highest level, so your own soldiers stay home.",
        "5 attacks per day · 3 unlock the daily reward chest.",
        "If deploying Ada, bring ~1,000 Shields so her 2nd skill triggers.",
        "Swap weak slots using the \"Also Good\" rows to match your highest-star heroes."
      ]
    },
    cage: {
      name: "Cage",
      sub: "PvE Rally · Wild Boss",
      note: "PvE boss bonus heroes like Flameborne (+30% DMG vs Wild Monsters & Cage) shine here.",
      tips: [
        "Flameborne gains +30% DMG vs Wild Monsters & Cage and shreds -20% enemy DEF.",
        "Rex deals +10% bonus damage vs Wild Monsters on top of Shooter DMG +25%.",
        "Always join with your designated rally joiner skill — avoid bringing off-meta low-star leads.",
        "Confirm your alliance Cage 1 / Cage 2 launch window in the Server Hub."
      ]
    },
    solo: {
      name: "Solo",
      sub: "Field PvP · Skirmish",
      note: "Balanced frontline survival + burst damage for unassisted field fights.",
      tips: [
        "Passive heroes (Phoenix, Tyronn, Alph, Veronica, Koschevoi, Edwin, Worrell, Rex, Albert) buff your army even when NOT deployed.",
        "Lead your main march with your highest-star Shield tank (Fran & Pike, Kane, Otto, or Xuanming).",
        "Keep reinforcements away from naked tiles — avoid feeding easy solo hits during SvS."
      ]
    },
    rally_atk: {
      name: "Rally Atk",
      sub: "Fortress · Prison Push",
      note: "Stacks damage amplification, enemy DEF/HP shred, and extra-attack procs.",
      tips: [
        "Only the rally leader needs full T11 + max gear; joiners prioritize top joiner skills (like Boogie, Tyronn, or Lofili).",
        "Pair vulnerability heroes (Kane, Veronica, Rin, Tyronn) with multi-hit dealers (Nolan, Albert, Worrell, Rex).",
        "Time filler marches tightly so rallies leave full without exposing the leader."
      ]
    },
    rally_def: {
      name: "Rally Def",
      sub: "Garrison · City Hold",
      note: "Prioritizes damage reduction, troop recovery, and enemy lethality debuffs.",
      tips: [
        "Fran & Pike regenerates lost Shieldbearers each round and shields Bombers/Shooters at 5% HP.",
        "Caesar, Xuanming, Otto, and Inata (Exclusive Weapon: +16% Troop HP when defending) anchor hard holds.",
        "Keep your Shield ratio high (40–50%) so your backline survives multi-wave enemy rallies."
      ]
    }
  } satisfies Record<TeamModeKey, TeamModeCopy>,
  gorillaDays: [
    { key: "MON", label: "MON", sub: "Brawler", note: "18% Bombers / 82% Shooters" },
    { key: "TUE", label: "TUE", sub: "Ranger", note: "11% Bombers / 89% Shooters" },
    { key: "WED", label: "WED", sub: "Pure Gun", note: "100% Shooters focus" },
    { key: "THU", label: "THU", sub: "Striker", note: "6% Bombers / 94% Shooters" },
    { key: "FRI", label: "FRI", sub: "Blaster", note: "8% Bombers / 92% Shooters" },
    { key: "SAT", label: "SAT", sub: "Treasure", note: "Treasure Gorilla · 21% Bombers / 79% Shooters" },
    { key: "SUN", label: "SUN", sub: "Warlord", note: "Gorilla Warlord · All bonuses count, none boosted" }
  ] satisfies GorillaDayCopy[]
};

export const POINTS_COPY = {
  kicker: "Server 248 · Planning & Performance",
  headingPrefix: "EVENT ",
  headingAccent: "POINTS",
  headingSuffix: " & MY SCORES.",
  tabs: {
    points: "Event Points",
    scores: "My Scores"
  },
  noticePrefix:
    "Point values per item vary slightly across event rotations & patches. Defaults below are editable estimates — click ",
  noticeStrong: "Edit Rates",
  noticeMiddle: " to match your in-game scoring chart. Stock syncs directly with ",
  noticeLink: "Bag Scanner",
  stockBarLabel: "Your stock in",
  estPointsSuffix: "est. points",
  buttons: {
    syncBag: "↻ Sync From Bag",
    editRates: "Edit Rates",
    showActiveOnly: "Show Active Only",
    clear: "Clear",
    save: "Save",
    exportJson: "Export Backup JSON",
    importJson: "Import JSON",
    clearMode: "Clear This Mode"
  },
  bagLinked: "Bag Linked",
  emptyStock: "No stocked items yet. Turn off Show Active Only or sync from Bag Scanner.",
  speedupHint:
    "SPEED-UPS: type minutes (e.g. 120), hours (2h), or days (3d). Universal speed-ups score whenever spent on building, research, or training. Other inputs accept K / M / B.",
  scores: {
    todayTag: "TODAY",
    entryTag: "ENTRY",
    hint: "Type 1.2M or 1200000",
    placeholder: "POINTS",
    tapBarHint: "Tap any chart bar below to edit that day's score.",
    dayLabel: "DAY",
    kpiBest: "Best",
    kpiLast: "Last",
    kpiDays: "Days Logged",
    kpiAvg: "Average",
    chartHeading: "Last 14 entries · tap a bar to edit",
    allianceMin: "Alliance Min",
    emptyChart: "Save your first score above ↑",
    noScoresYet: "NO SCORES YET",
    colDate: "Date",
    colPoints: "Points",
    colVsMin: "vs Min",
    met: "✓ Met",
    below: "Below",
    localNote:
      "Scores live locally in this browser (loj-s248-scores-v1). Use Export Backup JSON before clearing browser data."
  },
  toasts: {
    syncedCount: (n: number) => `Synced ${n} stocked item(s) from Bag Scanner`,
    bagEmpty: "Bag Scanner empty — enter numbers manually",
    clearedStock: "Cleared",
    invalidScore: "Enter a valid score (e.g. 1.2M)",
    savedScore: (amt: string, date: string) => `Saved ${amt} for ${date}`,
    editingDate: (date: string) => `Editing ${date} — click Save to update`,
    deletedEntry: "Entry deleted",
    restored: "Scores restored!",
    invalidBackup: "Invalid backup file",
    readError: "Could not read JSON file"
  },
  confirms: {
    clearStock: "Clear all quantities in Event Points? (Does not erase Bag Scanner)",
    clearMode: "Clear all saved scores for this mode?"
  },
  disclaimer:
    "Server 248 Command Suite · Unofficial fan utility · Event Points & My Scores stay 100% local in your browser."
};

