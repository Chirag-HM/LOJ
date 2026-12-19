# Deploying the Server 248 Command Suite

This is a **zero-build static website** (pure HTML, CSS, and JS — no `npm install`, no bundler, no build command needed).

---

## 1. Files to Deploy (vs. Exclude)

Total deployable site size is **~5.2 MB** (excluding source archives & reference media).

### ✅ Include these
- All 10 HTML pages:
  - `index.html` *(entry point — Arcade Intro + Command Dashboard)*
  - `Lands of Jail Heroes.html`
  - `Lands of Jail Hero Teams.html`
  - `Lands of Jail Growth Planner.html`
  - `Lands of Jail Event Points & Scores.html`
  - `Lands of Jail Guide.html`
  - `Lands of Jail Report Analyzer.html`
  - `Lands of Jail War Room.html`
  - `Lands of Jail Server Hub.html`
  - `Lands of Jail Bag Scanner.html`
- `assets/` *(growth planner icons)*
- `lands-of-jail-heroes/lands-of-jail-heroes/images/` *(46 hero portrait PNGs)*

### ❌ Exclude these before uploading / pushing to Git
- `reference.mp4` (**305 MB** — exceeds Cloudflare Pages' 25 MB file limit and GitHub's 100 MB limit)
- `lands-of-jail-heroes.zip` (**4.1 MB** — already extracted)
- `WhatsApp Image *.jpeg` *(source reference screenshots)*
- `heroes.json` *(optional — already embedded inline inside `Heroes.html` & `Hero Teams.html`)*

> **Tip:** Create a clean `dist/` folder (or add exclusions to `.gitignore`) containing only the included files before uploading.

Example PowerShell copy into `dist/`:
```powershell
$dst = "c:\Users\DELL\Desktop\LOJ-dist"
New-Item -ItemType Directory -Force -Path $dst | Out-Null
Copy-Item "c:\Users\DELL\Desktop\LOJ\*.html" $dst -Force
Copy-Item "c:\Users\DELL\Desktop\LOJ\assets" $dst -Recurse -Force
New-Item -ItemType Directory -Force -Path "$dst\lands-of-jail-heroes\lands-of-jail-heroes" | Out-Null
Copy-Item "c:\Users\DELL\Desktop\LOJ\lands-of-jail-heroes\lands-of-jail-heroes\images" "$dst\lands-of-jail-heroes\lands-of-jail-heroes\images" -Recurse -Force
```

---

## 2. Option A — Cloudflare Pages *(Recommended, free)*

Same platform style as `.pages.dev` with free HTTPS and global CDN.

### Direct Upload (fastest, no Git required)
1. Prepare the clean folder (`LOJ-dist` above).
2. Log in to **Cloudflare Dashboard → Workers & Pages → Create → Pages → Upload assets**.
3. Give your project a name (e.g. `s248-command` → `https://s248-command.pages.dev`).
4. Drag and drop `LOJ-dist` and click **Deploy site**.

### Git Auto-Deploy (recommended for weekly calendar/icon updates)
1. Push the clean files to a GitHub repo (make sure `reference.mp4` is in `.gitignore`).
2. In **Cloudflare Pages → Connect to Git**, select the repo.
3. Build settings:
   - **Framework preset:** `None`
   - **Build command:** *(leave empty)*
   - **Build output directory:** `/` *(or `dist` if you deploy from a subfolder)*
4. Click **Save and Deploy**. Every future `git push` updates your site automatically in ~15 seconds.

---

## 3. Option B — Netlify Drop *(30-second test deploy)*

1. Open [https://app.netlify.com/drop](https://app.netlify.com/drop).
2. Drag and drop `LOJ-dist`.
3. Get an instant live HTTPS URL.

---

## 4. Option C — GitHub Pages

1. Create a GitHub repository and push only the clean site files (exclude `reference.mp4` and `.zip`).
2. Go to **Repository Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch** → `main` / `/(root)`.
4. Save — live at `https://<your-username>.github.io/<repo-name>/`.

---

## 5. Local Preview

Run a lightweight static server from the project root:

```powershell
npx --yes serve "c:\Users\DELL\Desktop\LOJ" -l 8765
```

Then open `http://127.0.0.1:8765/`.

---

## 6. Case-Sensitivity Check (Windows → Linux Hosts)

Windows ignores filename capitalization, **Cloudflare Pages / GitHub Pages / Netlify do not**. Keep these exact names intact:
- `assets/icons/Shield.jpeg` *(capital `S` — already matched in code)*
- All other icons in `assets/icons/` are lowercase.
- All HTML filenames keep their exact spacing and capitalization (links use `%20` URL encoding).

---

## 7. Data Storage & Multi-User Note

Right now **every feature runs 100% client-side** in each player's browser (`localStorage` + `IndexedDB`):
- **Profile, Owned Heroes, Team Swaps, Forticlad Plan, My Plan, Bag Inventory, Event Points Rates, My Scores, Tactical Maps, Sandsea Academy Stars, Report Feed Posts/Likes/Comments, Event Calendar Admin PIN**

This means:
- ✅ **Zero hosting cost**, instant offline load, private per player.
- ⚠️ **Not shared across players/devices:** Two players on different phones will not see the same Report Feed posts, likes/comments, or owner-locked Event Calendar updates. The Event Calendar Admin PIN only locks editing in that individual browser.

When you're ready for **shared alliance features & a real owner-only calendar lock**, connect a lightweight backend such as **Supabase** (Postgres + Auth + Storage) or **Cloudflare D1 + R2** to replace the `localStorage` calls for:
1. Official 7-day Event Calendar (`loj-s248-official-cal-v1`)
2. Report Feed posts, likes, comments & screenshot storage
3. Shared Server 248 NAP wheel, `Who Plays When`, and SvS Matchup Radar
4. Optional player scoreboards (`My Scores` / `Warden Defender` high scores)
