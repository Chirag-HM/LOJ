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
    missingHeroSkillFallback: "Hero details are not available yet.",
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
    "Server 248 Fan Command Suite · Hero skills, stats, and portraits come from our Server 248 hero roster. Always verify march performance in-game against your star levels & gear.",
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
      "Scores stay saved in this browser. Use Export Backup JSON before clearing browser data."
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

export const GUIDES_COPY = {
  modes: {
    events: {
      tab: "Events (10)",
      title: "Event Playbooks",
      sub: "Server 248 field plans for all 10 rotating events and server transfers. Open any card for schedules, roles, and personal notes."
    },
    f2p: {
      tab: "F2P",
      title: "F2P Roadmap",
      sub: "Disciplined progression built around one troop lane, smart event timing, and zero wasted Diamonds."
    },
    average: {
      tab: "Average Spender",
      title: "Smart Spender Path",
      sub: "Focused passes, permanent boosts, and high-return milestones without chasing every leaderboard."
    },
    whale: {
      tab: "Whale",
      title: "Rally Lead Blueprint",
      sub: "High-tier multipliers, T11 unlocks, and endgame gear priorities built to anchor alliance pushes."
    },
    compare: {
      tab: "Compare All 3",
      title: "Side-by-Side Paths",
      sub: "Quick comparison across Free-to-Play, Average Spender, and Rally Lead goals."
    },
    matrix: {
      tab: "Breakpoints",
      title: "Core Breakpoints",
      sub: "Unlock thresholds and cost shifts drawn from the Server 248 Growth Planner."
    },
    notes: {
      tab: "Notes",
      title: "Alliance Notes",
      sub: "Save Server 248 callouts, schedules, and custom rules locally in this browser."
    }
  },
  liveStrip: {
    style: "Style",
    myPlan: "My Plan",
    bagCovered: "Bag Covered",
    battleKd: "Battle K/D",
    plannerLink: "Planner ↗",
    bagGapsLink: "Bag Gaps ↗"
  },
  deck: {
    untickAll: "Untick all",
    completedSuffix: "completed",
    fallbackTag: "Playbook"
  },
  compare: {
    heading: "F2P vs Average Spender vs Whale",
    colSystem: "System",
    colF2p: "F2P",
    colAvg: "Average Spender",
    colWhl: "Whale"
  },
  breakpoints: {
    heading: "Key Unlock & Cost Breakpoints",
    colSystem: "System",
    colBreakpoint: "Stage",
    colDetails: "What Changes",
    colTarget: "Who Targets It"
  },
  modal: {
    close: "Close (Esc)",
    adminToggleOff: "Admin tools",
    adminToggleOn: "Hide admin tools",
    adminPreviewLabel: "Admin preview (this browser only)",
    adminPreviewHint:
      "Saved only as a local preview in this browser so you can test how a cover looks before updating the site.",
    uploadPreview: "Upload Preview Cover",
    removePreview: "Remove Preview",
    openPlanner: "Open Planner",
    openReports: "Report Analyzer",
    cardNoteLabel: "Personal notes for this card",
    cardNotePlaceholder: "Record your launch times, troop splits, hero swaps, or alliance reminders…",
    saveCardNote: "Save Card Note"
  },
  playbooks: {
    marches: "Your 3 Marches",
    objectives: "Objectives",
    roster: "Roster Prep",
    tactician: "Caller Checklist",
    lead: "Leading the Rally",
    join: "Joining the Rally",
    avoid: "Skip These Heroes",
    roles: "Field Roles",
    rulesSandsea: "Stay Safe on the Map",
    rulesDefault: "Do & Avoid",
    gorillaRatios: "Daily Troop Ratios (Mon–Sun)",
    gorillaAdaNote: "Using Ada: bring ~1,000 Shields so her second skill activates.",
    serverPlayTitle: "Our routine",
    schedWhen: "Cadence",
    schedNotes: "Format",
    tzServer: "Server Time (UTC)",
    tzLocal: "Local Time",
    quickTips: "Quick Playbook Tips"
  },
  notes: {
    addHeading: "New note or rule",
    exportJson: "Export JSON",
    importJson: "Import JSON",
    titleLabel: "Title",
    titlePlaceholder: "e.g. Cage callout schedule",
    catLabel: "Audience",
    authorLabel: "Author",
    authorPlaceholder: "@Lead",
    bodyLabel: "Details",
    bodyPlaceholder: "Write timings, troop ratios, or alliance instructions…",
    saveBtn: "Save Note",
    updateBtn: "Update Note",
    cancelBtn: "Cancel",
    savedHeading: "Saved notes",
    filterAll: "All",
    searchPlaceholder: "Search notes…",
    empty: "No saved notes yet.",
    editBtn: "Edit",
    deleteBtn: "Del",
    confirmDelete: "Delete this note?"
  },
  toasts: {
    noteSaved: "Note saved",
    cardNoteSaved: "Card note saved",
    previewSaved: "Admin preview cover saved locally",
    previewRemoved: "Admin preview cover removed",
    previewError: "Could not store preview image in this browser",
    invalidImage: "Choose a PNG, JPG, or WebP image.",
    imported: "Notes imported",
    invalidJson: "Invalid JSON file"
  },
  disclaimer:
    "Server 248 Guides · Strategies and schedules curated for our server.",
  adminFooterNote:
    "Admin mode: custom preview covers only appear in this browser."
};

export const SERVER_HUB_COPY = {
  heading: "Server 248 Hub", // TODO-REWRITE
  tabs: {
    events: "📅 Events Calendar", // TODO-REWRITE
    server: "🌐 Server 248", // TODO-REWRITE
    recruiting: "📣 Recruiting", // TODO-REWRITE
    town: "🏗 Town Layout" // TODO-REWRITE
  },
  localOnlyBanner:
    "Edits to alliance names, tags, rules, milestones, recruitment cards, and match results are saved in this browser only.", // TODO-REWRITE
  events: {
    addHeading: "Add event reminder", // TODO-REWRITE
    nameLabel: "Event name",
    namePlaceholder: "e.g. Prep Cycle",
    typeLabel: "Category",
    dateLabel: "Start date & time (local)",
    saveLabel: "What to hold",
    savePlaceholder: "e.g. Cores, Shards, Speed-ups",
    noteLabel: "Notes",
    notePlaceholder: "Add reminder details for this event…", // TODO-REWRITE
    addBtn: "Add Event",
    sampleBtn: "Add Sample Cycle",
    empty: "No reminders yet. Add an event or load the sample cycle.", // TODO-REWRITE
    noDate: "No date set",
    setDateHint: "Set a date to show countdown",
    holdPrefix: "Hold:",
    delBtn: "Del"
  },
  kpis: {
    server: "Server",
    serverHint: "Hub", // TODO-REWRITE
    reports: "Saved Reports",
    alliances: "Alliances Listed",
    alliancesHint: "Recruiting board",
    formations: "Formations Built",
    formationsHint: "In War Room"
  },
  wheel: {
    kicker: "Server 248 · Alliance List", // TODO-REWRITE
    heading: "Alliance Wheel & Guidelines", // TODO-REWRITE
    rules: [
      { num: "01", title: "Territory policy placeholder", note: "Edit to match current server terms." }, // TODO-REWRITE
      { num: "02", title: "Rotation policy placeholder", note: "Edit to match current rotation schedule." }, // TODO-REWRITE
      { num: "03", title: "Alliance guideline placeholder", note: "Edit to match current server agreement." } // TODO-REWRITE
    ],
    editTitle: "Edit selected alliance", // TODO-REWRITE
    tagLabel: "Tag (max 6 chars)",
    nameLabel: "Alliance name",
    saveBtn: "Save Alliance",
    localNote: "Changes are saved in this browser only." // TODO-REWRITE
  },
  schedule: {
    heading: "Recurring Event Schedule", // TODO-REWRITE
    tzUtc: "Server Time (UTC)",
    tzLocal: "Local Time",
    nextUp: "Next Scheduled", // TODO-REWRITE
    runPrefix: "Run"
  },
  radar: {
    kicker: "Server 248 · Matchup Log", // TODO-REWRITE
    heading: "SvS Matchup History", // TODO-REWRITE
    statFought: "Matches Logged",
    statWar: "War Record",
    statPrep: "Prep Record",
    emptySvg: "No matches logged yet — add a match below.", // TODO-REWRITE
    logBtn: "+ Log SvS Match",
    sampleBtn: "Load Sample History",
    clearBtn: "Clear History",
    hint: "Select any server node to edit War/Prep result or remove it. Changes stay in this browser only.", // TODO-REWRITE
    serverLabel: "Opponent server #",
    warLabel: "War result",
    prepLabel: "Prep result",
    saveMatchBtn: "Save Match",
    cancelBtn: "Cancel",
    deleteBtn: "Remove"
  },
  charter: {
    heading: "Server Rules & Notes", // TODO-REWRITE
    sub: "Keep a local draft of NAP terms, gathering guidelines, and rotation notes in this browser.", // TODO-REWRITE
    placeholder: "Add server rules, tile terms, or rotation notes…", // TODO-REWRITE
    saveBtn: "Save Rules",
    copyBtn: "Copy Rules"
  },
  milestones: {
    heading: "Server Milestones", // TODO-REWRITE
    titleLabel: "Milestone",
    titlePlaceholder: "e.g. SvS Round 4",
    dateLabel: "Date",
    addBtn: "Add Milestone",
    empty: "No milestones logged yet.", // TODO-REWRITE
    localNote: "Milestones are saved in this browser only." // TODO-REWRITE
  },
  recruiting: {
    heading: "Recruitment Card Draft", // TODO-REWRITE
    sub: "Cards added here are saved in this browser only.", // TODO-REWRITE
    tagLabel: "Alliance tag",
    nameLabel: "Alliance name",
    minPowLabel: "Min power",
    tzLabel: "Active time (UTC)",
    langLabel: "Language",
    contactLabel: "Contact (R4/R5)",
    pitchLabel: "Summary",
    pitchPlaceholder: "Describe activity windows, requirements, and focus…", // TODO-REWRITE
    saveBtn: "Save Card",
    copyAdBtn: "Copy Ad",
    delBtn: "Del",
    badge: "Recruiting",
    empty: "No recruitment cards yet. Add one above." // TODO-REWRITE
  },
  town: {
    heading: "Town & Prison Grid", // TODO-REWRITE
    sub: "Select a building below, then tap a cell on the 6×5 grid to place or clear it.", // TODO-REWRITE
    presetBtn: "Load Default Layout",
    clearBtn: "Clear Grid",
    emptyCounts: "Tap cells above to map your layout." // TODO-REWRITE
  },
  toasts: {
    eventNameRequired: "Enter an event name.",
    eventAdded: "Event added",
    sampleEventsAdded: "Added 3 sample events",
    rulesSaved: "Rules saved locally",
    copied: "Copied to clipboard",
    copyFailed: "Could not copy",
    milestoneAdded: "Milestone added",
    allianceUpdated: "Alliance updated (this browser only)",
    matchLogged: "Match logged (this browser only)",
    matchUpdated: "Match updated (this browser only)",
    matchRemoved: "Match removed",
    sampleRadarLoaded: "Sample history loaded (this browser only)",
    recruitNameRequired: "Enter an alliance name.",
    recruitSaved: "Recruitment card saved (this browser only)",
    defaultLayoutLoaded: "Default layout loaded"
  },
  disclaimer:
    "Server 248 Hub · Unofficial fan utility · Edits are saved locally in this browser." // TODO-REWRITE
};

export const WAR_ROOM_COPY = {
  heading: "War Room", // TODO-REWRITE
  tabs: {
    maps: "🗺 Tactical Maps", // TODO-REWRITE
    sandsea: "🏜 Sandsea Practice", // TODO-REWRITE
    formations: "🛡 Hero Formations", // TODO-REWRITE
    warroom: "⚔ SvS War Room", // TODO-REWRITE
    graveyard: "🪦 Graveyard" // TODO-REWRITE
  },
  maps: {
    subtabs: {
      prison: "🏰 Supreme Prison Split", // TODO-REWRITE
      crystal: "💎 Crystal Clash", // TODO-REWRITE
      routes: "🏜 Sandsea Route Planner" // TODO-REWRITE
    },
    pinchHint: "Pinch or scroll inside the map to zoom. Page stays locked to your screen width.", // TODO-REWRITE
    copyPlanBtn: "Copy Plan", // TODO-REWRITE
    shareLinkBtn: "Share Link", // TODO-REWRITE
    shareErrorPrefix: "Broken share link:", // TODO-REWRITE
    dismissErrorBtn: "Dismiss",
    prison: {
      orientationLabel: "Split Orientation", // TODO-REWRITE
      axisVertical: "Line A (Vertical)",
      axisHorizontal: "Line B (Horizontal)",
      sideLabel: "Your Side", // TODO-REWRITE
      oursLabel: "Your Server",
      themLabel: "Rival Server",
      noAtkLabel: "No-Attack Rule (Red & Gray Zone)", // TODO-REWRITE
      on: "On",
      off: "Off",
      rulesLabel: "Rules (Rule 1 updates automatically)", // TODO-REWRITE
      addRuleBtn: "+ Add Rule",
      resetBtn: "Reset",
      copyRulesBtn: "Copy Rules",
      exportPngBtn: "Export PNG",
      previewPrefix: "Rules"
    },
    crystal: {
      legion1: "Legion 1",
      legion2: "Legion 2",
      leftBase: "Left Base",
      rightBase: "Right Base",
      earlyPhase: "Early (00–45m)",
      latePhase: "Late (45–00m)",
      clearMarksBtn: "Clear Marks",
      rosterHeading: "Legion Roster & Squad Fill", // TODO-REWRITE
      autoFillBtn: "Auto-Fill Squads",
      clearRosterBtn: "Clear Roster",
      addPlayersPlaceholder: "Add names separated by commas (e.g. Alex, Sarah, Mike)",
      addPlayersBtn: "+ Add Players",
      unassignedLabel: "Unassigned Players",
      emptySlot: "Empty"
    },
    routes: {
      sideLabel: "Your Starting Side", // TODO-REWRITE
      activeSquadLabel: "Active Squad · Tap Map Nodes To Plot Route", // TODO-REWRITE
      addSquadBtn: "+ Squad",
      undoBtn: "Undo Node",
      clearSquadBtn: "Clear Squad",
      globalNoteLabel: "Match Note", // TODO-REWRITE
      globalNotePlaceholder: "Add timing reminders for your squads…", // TODO-REWRITE
      sampleBtn: "Sample",
      clearAllBtn: "Clear All",
      emptyRoute: "Tap nodes to plot…"
    }
  },
  sandsea: {
    academyKicker: "Sandsea Practice · 7 Short Drills", // TODO-REWRITE
    academyHeading: "Three-March Practice", // TODO-REWRITE
    lessonPrefix: "Lesson",
    roles: ["March 1 · Strongest", "March 2 · 2nd", "March 3 · Weakest"],
    runDrillBtn: "Run Drill →",
    nextLessonBtn: "Next Lesson",
    drillHint: "Matching all 3 slots earns 3 ★", // TODO-REWRITE
    recommendedPrefix: "Suggested:",
    kpiBlue: "S248 Score (Blue)",
    kpiRed: "Rival Score (Red)",
    kpiAp: "Action Points (AP)",
    kpiTurn: "Round / Turn",
    boardHeading: "Sandsea Tactical Board", // TODO-REWRITE
    boardSub: "Tap any tile to inspect, rally, capture, or reinforce it.", // TODO-REWRITE
    nextTickBtn: "Next Tick (+Pts & AP)",
    resetMapBtn: "Reset Map",
    inspectorHeading: "Selected Tile", // TODO-REWRITE
    logHeading: "Practice Log", // TODO-REWRITE
    rallyBtn: "⚔ Rally & Capture (2 AP)",
    reinforceBtn: "🛡 Reinforce +12 (1 AP)"
  },
  formations: {
    createHeading: "Save a Hero Formation", // TODO-REWRITE
    editHeading: "Edit Formation", // TODO-REWRITE
    nameLabel: "Formation name",
    namePlaceholder: "e.g. Main Rally Setup",
    roleLabel: "Role / Mode",
    hero1Label: "Hero 1 (Lead / Tank)",
    hero2Label: "Hero 2 (Support / DPS)",
    hero3Label: "Hero 3 (DPS / Control)",
    notesLabel: "Tactical notes",
    notesPlaceholder: "Add gear, satellite, buff, or joiner notes…", // TODO-REWRITE
    saveBtn: "Save Formation",
    updateBtn: "Update Formation",
    resetBtn: "Reset",
    savedHeading: "Saved Formations", // TODO-REWRITE
    filterAll: "All roles",
    searchPlaceholder: "Search hero or title…",
    empty: "No formations saved yet. Pick a preset to add your first lineup.", // TODO-REWRITE
    copyBtn: "Copy text",
    editBtn: "Edit",
    delBtn: "Del"
  },
  ops: {
    utcLabel: "UTC Game Clock",
    localLabel: "Your Local Time",
    nextOpLabel: "Next Scheduled Operation",
    noTimer: "No timer set",
    noTimerHint: "Add an upcoming operation below", // TODO-REWRITE
    addHeading: "Schedule Rally / Operation", // TODO-REWRITE
    nameLabel: "Operation / Target",
    namePlaceholder: "e.g. Center Wave 1",
    leadLabel: "Rally leader",
    leadPlaceholder: "@LeadName",
    timeLabel: "Launch time (local)",
    coordsLabel: "Coords / Tile (optional)",
    coordsPlaceholder: "X:512 Y:498",
    priLabel: "Priority",
    noteLabel: "Orders (ratio, joiner hero, bubble rule)",
    notePlaceholder: "e.g. 50/20/30 · Shield up 5m prior",
    addBtn: "Add Operation",
    copyAllBtn: "Copy Full Callout",
    queueHeading: "Operation Queue", // TODO-REWRITE
    emptyQueue: "No scheduled rallies yet.", // TODO-REWRITE
    checklistHeading: "Pre-War Checklist", // TODO-REWRITE
    untickAllBtn: "Untick all"
  },
  graveyard: {
    privacyBanner:
      "Local browser only — do not enter real-world names, addresses, phone numbers, or any personal information. Use in-game handles or squad labels only.", // TODO-REWRITE
    addHeading: "Log a Fallen Battle Entry", // TODO-REWRITE
    titleLabel: "Battle / Moment",
    titlePlaceholder: "e.g. North Gate Defense",
    dateLabel: "Date",
    playerLabel: "In-game handle / Squad",
    playerPlaceholder: "e.g. S248 First Wall",
    lostLabel: "Troops lost",
    killsLabel: "Enemy taken down",
    storyLabel: "Battle Summary", // TODO-REWRITE
    storyPlaceholder: "Summarize what happened in this battle…", // TODO-REWRITE
    addBtn: "Add to Graveyard",
    listHeading: "Battle Memorial Log", // TODO-REWRITE
    empty: "No entries logged yet.", // TODO-REWRITE
    kpiLost: "Memorial Troops Lost",
    kpiKills: "Enemies Taken Down",
    kpiCount: "Memorial Entries"
  },
  toasts: {
    planCopied: "Plan copied!",
    shareCopied: "Share link copied!",
    shareTooLong: (len: number) => `Plan too large for share link (${len} chars; limit 2,000). Shorten notes or roster first.`,
    shareRestored: "Shared tactical plan restored!",
    shareInvalid: "Could not read share link.",
    rulesCopied: "Rules copied!",
    routesCopied: "Routes copied!",
    crystalCopied: "Crystal Clash plan copied!",
    pngExported: "Map PNG exported!",
    copyUnavailable: "Copy unavailable on this browser",
    formationSaved: "Formation saved!",
    formationNameRequired: "Enter a formation name.",
    opAdded: "Operation scheduled",
    opNameRequired: "Enter an operation name.",
    noOpsToCopy: "No operations to copy.",
    calloutCopied: "War callout copied!",
    graveyardAdded: "Added to Graveyard",
    graveyardTitleRequired: "Enter a battle or moment title.",
    centerLocked: "Center buildings unlock at 45:00 — switch to Late phase",
    maxSquads: "Max 6 squads (A–F)",
    sampleLoaded: "Sample plan loaded",
    noUnassigned: "No unassigned players",
    autoFilled: (n: number) => `Auto-filled ${n} player(s)`,
    addedPlayers: (n: number) => `Added ${n} player(s)`,
    marksCleared: "Map marks cleared",
    captured: (n: string) => `Captured ${n}!`,
    weakened: "Garrison weakened — rally again!",
    matchDone: "Practice match finished — press Reset Map!"
  },
  disclaimer:
    "Server 248 War Room · Unofficial fan toolkit · Saved locally in this browser. Do not enter real-world personal information." // TODO-REWRITE
};

export const REPORTS_COPY = {
  heading: "Reports", // TODO-REWRITE
  modes: {
    feed: "📱 Report Feed", // TODO-REWRITE
    analyzer: "📊 Report Analyzer" // TODO-REWRITE
  },
  tabs: {
    overview: "Overview",
    battle: "Battle Reports",
    alliance: "Alliance Events",
    power: "Power Tracker",
    vault: "Screenshot Vault"
  },
  banners: {
    sharedUnavailable: "Shared feed unavailable, showing this browser's reports", // TODO-REWRITE
    postPrivacyNotice:
      "Only enter in-game names and battle numbers. No real names, contact details or screenshots with personal info.",
    screenshotLocalOnly: "Screenshots stay in this browser only and are never uploaded.", // TODO-REWRITE
    sampleBadge: "SAMPLE"
  },
  feed: {
    forYou: "For You",
    saved: "🔖 Saved",
    postBtn: "+ Post Report",
    searchPlaceholder: "Search player, title, or tag…",
    sortNew: "Newest",
    sortTop: "🔥 Top",
    viewFeed: "📱 Feed",
    viewGrid: "🧱 Grid",
    loadMore: "Load More Reports",
    retryShare: "Retry Share",
    flagBtn: "Flag",
    hintProfile: "→ Swipe right: @Profile", // TODO-REWRITE
    hintAnalyze: "Swipe left: Analyze ←", // TODO-REWRITE
    emptyTitle: "No reports in this view", // TODO-REWRITE
    emptySub: "Post a battle report or switch filters to keep browsing." // TODO-REWRITE
  },
  postModal: {
    heading: "Post a Report", // TODO-REWRITE
    shareToggle: "Share to public Server 248 feed (text & numbers only; screenshots stay local)", // TODO-REWRITE
    syncBattleToggle: "Also log in Report Analyzer → Battle Reports", // TODO-REWRITE
    submitBtn: "Post Report",
    closeBtn: "Close"
  },
  analyzer: {
    overviewRecent: "Recent Activity", // TODO-REWRITE
    battleHeading: "Battle / Rally / Scout Report", // TODO-REWRITE
    allianceHeading: "Import Alliance Event Table", // TODO-REWRITE
    powerHeading: "Add Power Snapshot", // TODO-REWRITE
    vaultHeading: "Screenshot Vault (Local Only)" // TODO-REWRITE
  },
  admin: {
    heading: "Reports Moderation", // TODO-REWRITE
    sub: "Enter your moderator passphrase once for this browser tab. It is cleared when the tab closes.", // TODO-REWRITE
    unlockBtn: "Unlock Moderation",
    clearBtn: "Lock & Clear Secret"
  },
  privacy: {
    heading: "Privacy Notice", // TODO-REWRITE
    sub: "Plain summary of what Server 248 Reports stores on the server and what stays only in your browser." // TODO-REWRITE
  },
  disclaimer:
    "Server 248 Reports · Unofficial fan utility · Shared posts contain text & battle numbers only; screenshots stay in this browser." // TODO-REWRITE
};

export const SERVER_STORY_COPY = {
  navLabel: "OUR STORY", // TODO-REWRITE
  navTag: "Interactive Server 248 story & alliances", // TODO-REWRITE
  skipStoryBtn: "Skip story", // TODO-REWRITE
  replayStoryBtn: "Replay story", // TODO-REWRITE
  loader: {
    statusLoading: "Loading Server 248 story…", // TODO-REWRITE
    statusReady: "Ready. Tap or press Space to pop an icon.", // TODO-REWRITE
    title: "Entering 248", // TODO-REWRITE
    hint: "Tap anywhere or press Space / Enter to pop a penguin or lion.", // TODO-REWRITE
    skipBtn: "Skip", // TODO-REWRITE
    poppedPrefix: "Icons popped:" // TODO-REWRITE
  },
  frame2: {
    bgNumber: "248", // TODO-REWRITE
    headline: "You are not alone", // TODO-REWRITE
    scrollHint: "Scroll to continue" // TODO-REWRITE
  },
  frame3: {
    bgNumber: "248", // TODO-REWRITE
    prompt: "Scroll or tap to fire the shot" // TODO-REWRITE
  },
  frame4: {
    caption: "Everything splits wide open." // TODO-REWRITE
  },
  frame5: {
    line1: "It is weird!", // TODO-REWRITE
    spreadWords: ["cause", "we", "have", "3", "alliances"], // TODO-REWRITE
    pickPrompt: "Pick an alliance to enter the orbit." // TODO-REWRITE
  },
  frame51: {
    centerNumber: "248", // TODO-REWRITE
    orbitAria: "Three alliances orbiting Server 248", // TODO-REWRITE
    tapHint: "Tap an alliance", // TODO-REWRITE
    gbkMention: "Honorable mention to GBK" // TODO-REWRITE
  },
  frame6: {
    question: "Aren't you curious?", // TODO-REWRITE
    answer: "Just ask - SvS", // TODO-REWRITE
    svsExplain: "Server versus server. Where every alliance burns together.", // TODO-REWRITE
    todoMarker: "TODO-FRAME-7" // TODO-REWRITE
  },
  frame7: {
    marquee: "SVS · SVS · SVS · SVS · SVS · SVS ·", // TODO-REWRITE
    hint: "Tap the lighter or scroll to spark it.", // TODO-REWRITE
    callouts: {
      left: "Quiet street. Warm windows. Nothing to see here.", // TODO-REWRITE
      center: "Until the other server arrives.", // TODO-REWRITE
      right: "Then three alliances light up at once." // TODO-REWRITE
    },
    holdLabel: "Hold the flame", // TODO-REWRITE
    releaseLabel: "Ready? Let go.", // TODO-REWRITE
    afterFire: "Server versus server. We answer as one.", // TODO-REWRITE
    lighterAria: "Hold or tap to carry the flame to the roof beside the chimney", // TODO-REWRITE
    reducedTitle: "One match changes everything.", // TODO-REWRITE
    reducedSteps: [
      "The lighter waits beside the house.",
      "Carried to the roof, it lights beside the chimney.",
      "Fire climbs, windows flare white, and the grass catches.",
      "Smoke clears into pale mist ahead."
    ], // TODO-REWRITE
    continueBtn: "Continue" // TODO-REWRITE
  },
  frame8: {
    lines: [
      "I am glad you are still here...",
      "Most people would have scrolled past.",
      "Stay a while. The fire is warm."
    ] // TODO-REWRITE
  },
  frame9: {
    kicker: "248 WAR RECORD", // TODO-REWRITE
    heading: "The record, honestly kept.", // TODO-REWRITE
    subline: "Wins, losses, all of it.", // TODO-REWRITE
    wonLabel: "won", // TODO-REWRITE
    lostLabel: "lost", // TODO-REWRITE
    prepLabel: "won prep on" // TODO-REWRITE
  },
  frame10: {
    lines: ["BE PART OF", "US", "OR", "ELSE..."], // TODO-REWRITE
    links: [
      { label: "Tools", href: "/planner" },
      { label: "Guide", href: "/guides" },
      { label: "Graveyard", href: "/war-room#graveyard" },
      { label: "Bag", href: "/bag-scan" }
    ]
  },
  alliancePage: {
    backToOrbit: "← Back to the orbit", // TODO-REWRITE
    eventsLabel: "Alliance Events", // TODO-REWRITE
    timeLabel: "Time", // TODO-REWRITE
    rulesLabel: "Rules", // TODO-REWRITE
    cadenceLabel: "Schedule", // TODO-REWRITE
    utcBtn: "Server Time (UTC)", // TODO-REWRITE
    localBtn: "Local Time", // TODO-REWRITE
    emptyEvent: "Select an event to inspect its time and rules.", // TODO-REWRITE
    allAlliancesLink: "All 3 Alliances" // TODO-REWRITE
  },
  disclaimer:
    "Server 248 Story · Placeholder names, schedules, and rules ready to customize." // TODO-REWRITE
};



