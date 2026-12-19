# Lands of Jail · Server 248 Command Dashboard (Next.js)

Zero-bloat **Next.js (App Router, TypeScript)** conversion of the Server 248 Command Suite, ready for GitHub → Vercel deployment.

## Local Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

To verify types and a production build before pushing a branch:

```bash
npm run typecheck
npm run build
```

## Deploy on Vercel from GitHub

1. Push this repository to GitHub (`.gitignore` already excludes `reference.mp4`, `*.zip`, `WhatsApp Image *.jpeg`, `.env*`, `node_modules/`, and `.next/`).
2. Import the repo in **Vercel → Add New → Project**.
3. Leave Framework Preset as **Next.js** (default build command `next build`).
4. Add any future secrets in Vercel **Settings → Environment Variables** (never commit them; see `.env.example`).

## Structure

- `app/` — One route per page (`/`, `/heroes`, `/teams`, `/planner`, `/points`, `/guides`, `/reports`, `/war-room`, `/server-hub`, `/bag-scan`)
- `components/` — Shared `Nav`, `BottomNav`, `Modal`, `HeroCard`, `Footer`, and calculator building blocks
- `data/` — `heroes.json`, `schedule.json`, `guides.json`
- `public/` — `/assets/icons/*` (17 icons) and `/images/heroes/*` (46 portraits)
- `lib/` — SSR-safe `localStorage` keys & shared TypeScript types
- `legacy/` — Original standalone HTML files preserved as backup

## Legacy URL Redirects

All original `.html` paths redirect permanently in `next.config.ts`:
- `index.html` → `/`
- `Lands of Jail Heroes.html` → `/heroes`
- `Lands of Jail Hero Teams.html` → `/teams`
- `Lands of Jail Growth Planner.html` → `/planner`
- `Lands of Jail Event Points & Scores.html` → `/points`
- `Lands of Jail Guide.html` → `/guides`
- `Lands of Jail Report Analyzer.html` → `/reports`
- `Lands of Jail War Room.html` → `/war-room`
- `Lands of Jail Server Hub.html` → `/server-hub`
- `Lands of Jail Bag Scanner.html` → `/bag-scan`

## Branch-per-Page Migration Order

Every existing `localStorage` / `IndexedDB` key name is kept unchanged:
1. `feat/scaffold` — Next.js App Router, shared layout, `data/`, `public/`, redirects
2. `feat/page-today` — Today (`/`): Arcade Intro (`Warden Defender`), Command Dashboard, dynamic 7-day calendar & Admin PIN lock
3. `feat/page-heroes` — Heroes (`/heroes`)
4. `feat/page-teams` — Teams (`/teams`)
5. `feat/page-planner` — Growth Planner (`/planner`) + Event Points & My Scores (`/points`)
6. `feat/page-guides` — Guides (`/guides`)
7. `feat/page-reports` — Reports & Graveyard Grid (`/reports`)
8. `feat/page-war-room` — War Room, Tactical Maps & Sandsea Academy (`/war-room`)
9. `feat/page-server-hub` — Server Hub, NAP Wheel & SvS Radar (`/server-hub`)
10. `feat/page-bag-scan` — Bag Scanner (`/bag-scan`)
