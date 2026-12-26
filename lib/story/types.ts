export interface StorySatellite {
  id: string;
  label: string;
  href: string;
  threshold: number;
  angleDeg: number;
}

export interface StoryDispatchPanel {
  code: string;
  title: string;
  body: string;
}

export interface StoryChapter {
  id: string;
  label: string;
  heading: string;
  summary: string;
  detail: string;
}

export interface StoryAlliance {
  tag: string;
  name: string;
  role: string;
  timezoneUtc: string;
  language: string;
  contact: string;
  summary: string;
  focus: string[];
}

export interface StoryEvent {
  slug: string;
  name: string;
  startUtc: string;
  endUtc: string;
  cadence: string;
  color: string;
  summary: string;
  prep: string;
  relatedGuide: string;
  relatedTool: string;
}

export interface StoryRule {
  id: string;
  title: string;
  body: string;
}

export interface StoryMilestone {
  date: string;
  label: string;
  title: string;
  note: string;
}

export interface StoryJoinStep {
  step: string;
  title: string;
  body: string;
}

export interface ServerStoryData {
  icons: {
    emblem: string;
    penguin: string;
    lion: string;
  };
  satellites: StorySatellite[];
  dispatchPanels: StoryDispatchPanel[];
  chapters: StoryChapter[];
  alliances: StoryAlliance[];
  events: StoryEvent[];
  rules: StoryRule[];
  milestones: StoryMilestone[];
  joinSteps: StoryJoinStep[];
}

export interface SpawnedIcon {
  id: number;
  kind: "penguin" | "lion";
  x: number;
  y: number;
  size: number;
  createdAt: number;
}

export interface ClockArcSegment {
  slug: string;
  name: string;
  color: string;
  startDeg: number;
  endDeg: number;
  wrapsMidnight: boolean;
  startUtc: string;
  endUtc: string;
}
