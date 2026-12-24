# Power-BI-PF Agent Notes

This repo is a Vite + React SPA for the Pertamina Foundation "Project Fungsi Lingkungan" dashboard. Keep user-facing product copy in Bahasa Indonesia unless the user explicitly asks otherwise.

## Operating Defaults

- Read the current code path before answering repo fact questions. This app has several overlapping legacy/new pages and helper layers.
- Use `rg` for file and text search.
- Use `apply_patch` for manual edits.
- Keep changes scoped. Do not refactor unrelated dashboard, Supabase, or R2 code while fixing a specific workflow.
- Do not commit secrets or print `.env.local` values. It contains live service configuration.
- This repo uses SPA state routing, not URL route files. Page additions need `PageView`, `App.tsx`, and `components/Layout.tsx` wiring.

## Safe Verification

- Prefer `./node_modules/.bin/vite build` for verification.
- Avoid `npm run build` unless the user explicitly wants the prebuild side effect, because it runs `tsx scripts/update_r2_cors.ts` and can update or generate Cloudflare R2 CORS configuration.
- `vite build` may emit chunk-size, dynamic-import, Rollup annotation, or Browserslist warnings. Treat those as warnings unless the process exits non-zero.

## App Shell

- Entry point: `App.tsx`
- Auth wrapper: `context/AuthContext.tsx`
- Shared data wrapper: `context/DataContext.tsx`
- Layout and navigation: `components/Layout.tsx`
- Page enum: `types.ts` -> `PageView`

`App.tsx` chooses page components through `activePage`.

## Main Pages

- `Dashboard`: active default is `pages/DashboardNew.tsx`; legacy page remains `pages/Dashboard.tsx`.
- `Manage Data`: active default is `pages/ManageDataNew.tsx`; legacy page remains `pages/ManageData.tsx`.
- `Work`: `pages/WorkPage.tsx`, work project and daily data workflow.
- `Jadwal`: `pages/SchedulePage.tsx`, one page with a Gantt Chart tab and a Kalender tab that share the selected project and its activities. Each tab lazy-loads its component (`components/GanttChart.tsx`, `components/CalendarView.tsx`). Only the Gantt timeline can reschedule by dragging; the calendar is read-only.
- `Dokumen`: `pages/DokumenPage.tsx`, archive/category document records only.
- `Asset`: `pages/AssetPage.tsx`, team file cabinet backed by R2 and Supabase metadata.
- `SPD`: `pages/SpdPage.tsx`, Surat Perjalanan Dinas generator (PDF) and history.
- `Close Project`: `pages/CloseProjectPage.tsx`.
- `Login`: `pages/LoginPage.tsx`.

When adding a page, update `types.ts`, `App.tsx`, desktop nav, and mobile nav in `components/Layout.tsx`.

## Data Loading Model

`context/DataContext.tsx` loads data in this order:

1. CSV fallback from `public/data/scurve-user.csv`, then `public/data/scurve-final.csv`.
2. Supabase data if `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured.
3. Initial constants from `constants.ts` when external data is unavailable.

The Supabase load queries the **real** tables that Manage Data uses: a flat `projects` select (active only), then a bulk `s_curve_baseline` + `s_curve_actual` fetch (`period_type = 'monthly'`, `.in('project_id', ids)`) run in parallel via `Promise.all`. Each project's `weeklyBaseline`/`weeklyActual` arrays are populated from those cumulative S-curve rows (with `weekIndex = year*1000 + period_index` so the arrays sort chronologically across years). This feeds all variance-based dashboard widgets (`StatusDonut`, `AtRiskList`, `ProjectPortfolio`, project counts).

Do NOT reintroduce the old query shape — it targeted tables that do not exist (`protrack.weekly_summary`, `protrack.tasks`, nested `activity_weekly_progress`). Any one of those failing rejected the whole `Promise.all`, leaving `projects` empty and every dashboard tile at zero. The real schema has `projects`, `activities`, `weekly_progress`, `monthly_progress`, `s_curve_baseline`, `s_curve_actual` — there is no `protrack` schema.

`weeklySummary`, `sCurveData`, and `tasks` in DataContext are consumed only by the legacy `pages/Dashboard.tsx` and `pages/ManageData.tsx` (both off by default) and now stay at their `constants.ts` fallback. DataContext loads once per session (guarded by `supabaseLoaded`); it does not re-fetch after Manage Data mutations.

CSV parsing lives in `utils/csvParser.ts`. Supabase helpers live mostly in `lib/supabase.ts`.

## Supabase

- Client: `lib/supabaseClient.ts`
- Main helper module: `lib/supabase.ts`
- Migrations: `supabase/migrations/`
- Schema snapshot: `supabase/schema.sql`

Important table/workflow areas:

- Projects and activities: `projects`, `activities`, activity weekly progress, project metrics.
- Work page: work projects, daily data, and plan schedule helpers in `lib/supabase.ts`.
- Ling-Sign and Chat JS (features removed from the app): the `ling_signatures`, `signed_document*`, and `help_request*` tables and their migrations were left untouched, but nothing in the app reads or writes them. Do not edit or delete the old migration files. See "Removed Features".
- Dokumen archive: document categories and document records.
- Asset page: `assets` table from `supabase/migrations/20260608045633_create_assets_table.sql`.
- PKS/MOU (feature removed from the app): the `cooperation_document*` tables, the `advance_cooperation_status` RPC, and their migrations were left untouched, but nothing in the app reads or writes them. Do not edit or delete the old migration files. See "PKS/MOU Workspace (Removed)".
- Roles and profiles: `app_roles` and `user_profiles` from `supabase/migrations/20260702020000_create_user_profiles_roles.sql`.

Apply migrations only to the correct Supabase project. A prior check found the local `.env.local` Supabase ref differed from the Supabase MCP-accessible project, so do not run migrations through MCP unless the target project ref is confirmed first.

The browser client (`lib/supabaseClient.ts`) must use the **anon** key only. **Never put a `service_role` key behind a `VITE_`-prefixed env var** — anything `VITE_*` gets inlined into the client bundle the moment it is referenced via `import.meta.env`, and `service_role` bypasses all RLS (full read/write/delete for anyone who opens the bundle). `.env.local` contains a `VITE_SUPABASE_SERVICE_ROLE`; it is currently unused/unreferenced so it does not ship, but it is a landmine — a server-side service key belongs only in server/edge/worker contexts under a non-`VITE_` name (e.g. `SUPABASE_SERVICE_ROLE`). If data does not load, fix RLS policies / apply migrations — do not reach for the service key in the client.

## Authentication And Roles

Operational roles are:

- `vp_lingkungan`: VP Lingkungan, 1 person, executive approval and cross-portfolio risk view.
- `project_manager`: Project Manager, 2 people, portfolio validation and bottleneck review.
- `project_head`: Project Head, 4 people, project substance review and implementation follow-up.
- `staff_officer`: Staff Officer, draft creation, version uploads, metadata, and operational evidence.

Roles are read from public tables, not from a hardcoded app-side user creation form:

- `app_roles`
- `user_profiles`

Users are created in Supabase Auth. A trigger in `supabase/migrations/20260702020000_create_user_profiles_roles.sql` creates a `user_profiles` row automatically with default role `staff_officer`. Admins can then change `role_code` in the public `user_profiles` table.

`context/AuthContext.tsx` loads `user_profiles` and falls back to auth metadata/email role inference through `lib/roleUtils.ts` when a profile is unavailable.

## Cloudflare R2

R2 uploads go through the Worker in `r2-proxy-worker/`; do not expose R2 secret keys in browser code.

Expected env keys:

- `VITE_R2_ACCOUNT_ID`
- `VITE_R2_BUCKET_NAME`
- `VITE_R2_PUBLIC_URL`
- `VITE_R2_WORKER_URL`

The current bucket is `dashboard-lingkungan`, and the Worker URL is read from `VITE_R2_WORKER_URL`.

R2 upload helpers:

- Evidence: `uploadEvidence()` in `lib/supabase.ts`.
- Archive document softfiles: `uploadDocumentFile()` in `lib/supabase.ts`.
- Asset files: `uploadAssetFile()` in `lib/supabase.ts`.

Worker upload limit is enforced in `r2-proxy-worker/src/index.ts`. App-side validation must stay aligned with Worker-side limits.

## Asset Page

The Asset page is a general team file cabinet for arbitrary team files in R2, not only formal documents.

- Page: `pages/AssetPage.tsx`
- Supabase table migration: `supabase/migrations/20260608045633_create_assets_table.sql`
- Upload helper: `uploadAssetFile(file, folderName?)`
- Storage key shape uses `assets/...`.
- Batch uploads should appear as one folder/group card, not many unrelated flat rows.
- Folder grouping uses `category` first, then `storage_key`, then fallback labels like `Tanpa Folder`.

## Removed Features

Ling-Sign (digital signatures), Chat JS (the coordination/help-request bubble), and Danta.AI (the Gemini chatbot) were removed from the app at the user's request. Do not reintroduce them unless asked. Their Supabase tables and any R2 files under `coordination/` were left in place. The app no longer uses any Gemini key; do not add one back under a `VITE_` name, because it would ship to the browser.

## Dokumen Archive

`pages/DokumenPage.tsx` is the archive/category document area. It is for document categories, metadata, links, softfile/hardfile status, and archive search/filtering.

## SPD (Surat Perjalanan Dinas)

- Page `pages/SpdPage.tsx`; pure logic `lib/spd/spd.ts`; Excel import `lib/spd/spdImport.ts`; table access `lib/spd/spdStore.ts`; PDF `utils/generateSpdPDF.ts`. Test: `./node_modules/.bin/tsx scripts/test-spd.ts`.
- Table `spd_records` (`supabase/migrations/20261222000000_create_spd_records.sql`) holds employee personal data: `authenticated` only, no delete. Never hardcode names, employee numbers, or signers; suggestions come only from existing records. `vite.config.ts` keeps this table out of the PWA cache.
- The source Google Sheet is read/download only. New records come from letters made in the app. The "Muat Excel SPD" button was removed from the page at the user's request; `spdImport.ts`, `importSpdRows`, and `pertahankanNoPekerja` are kept (and tested) but not called by the page, in case another spreadsheet has to be loaded.
- Unknown fields stay blank and are marked "Belum ada data"; never fill them with guesses. The letter number is typed by the user, and signatures stay blank.
- `Tempat tujuan` suggests past destinations first, then every province, kabupaten, and kota (`lib/spd/wilayah.ts`, 38 provinces and 514 kabupaten/kota). Free text is still allowed. Names carry no `Kabupaten`/`Kota` prefix so they match past letters; the vehicle suggestion depends on an exact destination match.
- Choosing a name (`components/PilihanCombobox.tsx`, shared by both fields) fills job title, employee number, and the rest from that person's latest records. Pangkat, eselon, and the five leave (`cuti`) fields are never suggested: they stay blank unless typed in the optional section. `cuti` needs `20261222010000_add_spd_cuti.sql`; without that column the rest of the record is still saved and the page says so.
- People outside the team are hidden from the name picker when any of their records has `di_luar_tim = true` (`20261222020000_add_spd_di_luar_tim.sql`). Their letters stay in the history. The flag is set in the database only; the "Atur daftar nama" panel was removed from the page at the user's request. Never put the names in code or migrations.
- `Berkendaraan` is a dropdown with two choices, `Darat` and `Darat dan Udara` (`PILIHAN_KENDARAAN`). Older spellings such as `Darat & Udara` are mapped by `kendaraanBaku`; other old values are never suggested and only show when that record is opened.
- "Generate SPD" only opens a preview (`components/SpdPratinjau.tsx`); nothing is saved or downloaded until "Terbitkan SPD", which saves the record first and then downloads the same PDF that was previewed. If saving fails, the preview stays open and no PDF is downloaded.
- Without the table the page still produces PDFs, but nothing is saved to the history.

## PKS/MOU Workspace (Removed)

The PKS/MOU cooperation-document workspace (page, navigation, role inbox on the dashboards, workflow helper, Supabase helpers, and R2 draft upload) was removed from the app at the user's request. Do not reintroduce it unless asked.

- The 20 percent PKS/MOU document pool was only ever shown inside that workspace. It never fed project progress, so project numbers do not depend on it.
- Left in place on purpose: Supabase tables and migrations, and any files under `documents/pks-mou/` in R2. Dropping them is a user decision.
- `PKS`/`MOU` as a category name or free text in the Dokumen archive is unrelated and stays valid.
- Design history remains in `docs/superpowers/`; treat it as historical.

## Work And Project Progress

`pages/ManageDataNew.tsx` and `pages/WorkPage.tsx` share project-progress concerns but are not the same workflow.

- Manage Data handles project/activity/SCurve data management.
- Work handles work project setup, daily progress, plan schedules, and operational updates.
- Evidence upload is handled by `uploadEvidence()` and can use R2 when configured.

Be careful with broad progress changes: dashboard, Gantt, calendar, Work, and Close Project may all consume overlapping project data.

## Close Project

`pages/CloseProjectPage.tsx` handles closure/archive workflows and generated project outputs. When changing closure logic, inspect any Supabase status updates and generated document/export helpers before editing UI only.

## Performance And Build Configuration

### Tailwind CSS

Tailwind CSS is processed at **build time** via the `@tailwindcss/vite` plugin (Tailwind v4). The CSS entry point is `styles/tailwind.css`, imported in `index.tsx`. Do **not** re-add the Tailwind CDN `<script>` tag to `index.html` — that was the primary cause of production slowness (300KB render-blocking runtime JS).

### Fonts

`index.html` loads Google Fonts **Inter only** (weights 400/500/600/700/800/900), non-render-blocking via `media="print" onload="this.media='all'"` with a `<noscript>` fallback. Poppins was removed (retired per DESIGN.md, zero code references) — do not re-add it or add render-blocking font `<link>`s. Keep weight 900 (used by `font-black`).

### Deploy Target

Production deploys to **Vercel** (`project-lingkungan.vercel.app`). `vercel.json` provides SPA rewrite rules and immutable cache headers for hashed assets. Do not use `@cloudflare/vite-plugin` — it was removed because it conflicts with Vercel deploys.

### Vite Build

`vite.config.ts` uses `manualChunks` to group vendor libraries into stable, cacheable chunks:

- `vendor-react`: react, react-dom, scheduler, react-is — **plus** Vite's `__vitePreload` helper and Rollup's CommonJS interop helpers (matched via `id.includes('vite/preload-helper')` / `commonjsHelpers` / `\0commonjs`). This pin is load-bearing: without it Rollup hoisted react-dom into `vendor-calendar` and the preload helper into `vendor-pdf`, forcing both heavy bundles (`vendor-calendar` ~96 KB gz, `vendor-pdf` ~520 KB gz) onto the initial `modulepreload` path — even on the Login screen. Keep this branch first. Verify after any chunk change with: `grep modulepreload dist/index.html` should list only `vendor-react`, `vendor-supabase`, `vendor-icons`, entry, and css.
- `vendor-recharts`: recharts + d3-* libraries.
- `vendor-supabase`: @supabase/* SDK.
- `vendor-pdf`: jspdf, pdf-lib, pdfjs-dist, html2canvas.
- `vendor-calendar`: react-big-calendar + moment.
- `vendor-icons`: lucide-react (consolidated from 30+ tiny chunks).
- `vendor-xlsx`: xlsx library.
- `vendor-dnd`: react-dnd.

Do not remove `manualChunks` or the chunk count will balloon back to 60+ files.

### Auth Timeout

`context/AuthContext.tsx` has a 3-second hard ceiling on the entire auth init chain (`getSession` + `loadUserProfile`). The timeout is NOT cleared when `getSession` returns — it only clears when the full chain completes. If Supabase auth does not respond within 3 seconds, the app proceeds without a session. Do not increase this beyond 3 seconds — users should not stare at a blank screen.

The `loadUserProfile` query itself has a 2-second `AbortSignal.timeout`. DataContext parallel queries have a 5-second `AbortSignal.timeout`. These prevent any individual query from hanging indefinitely.

**Never make the `onAuthStateChange` callback `async` or call any Supabase function directly inside it.** Supabase invokes that callback while holding its internal auth lock (e.g. during the token refresh it runs when the tab regains focus). Any Supabase query inside the callback calls `getSession()` internally, which waits on that same lock → self-deadlock; the lock never releases and every subsequent query hangs, so pages spin forever after switching browser tabs and coming back. The callback is synchronous, only reloads the profile when the signed-in identity actually changes, and defers the `loadUserProfile` call via `setTimeout(fn, 0)` so the lock is released first. Keep it that way.

### PWA Service Worker

PWA workbox uses `NetworkFirst` for Supabase API calls with a 5-second network timeout. Precache covers 46 entries (~4.7 MB). The `maximumFileSizeToCacheInBytes` is set to 3 MB.

## Design System

The visual language is documented in `DESIGN.md`. Key rules for agents:

- **Action Blue** (`#0066cc`) is the only interactive/selected color. Do not use emerald, indigo, or any other color for buttons, active nav, or selection states.
- **Emerald/Amber/Red** are semantic status only (on-track / at-risk / late). Always pair with an icon.
- **Sidebar active state**: `bg-blue-50 text-[#0066cc]` — already migrated from emerald.
- **StatTile icon chip**: `bg-blue-50 text-[#0066cc]` — already migrated from indigo.
- **Radius scale**: `rounded-full` (pills), `rounded-xl` (cards), `rounded-lg` (controls), `rounded-md` (chips). Do not freestyle radii.
- **No shadow on buttons/badges/inputs.** Cards use `shadow-sm` + `border border-slate-200`. Hover uses `hover:border-slate-300`, not `hover:shadow-md`.
- **Typography**: Inter only. `tracking-tight` on headings and KPI numbers. `tabular-nums` on all data figures. Poppins is loaded but retired from UI — do not use it in new components.
- **Color constants**: `constants.ts` exports `COLORS` object with `action`, `statusPositive`, `statusWarning`, `statusDanger`, `chartActual`, `chartPlan`, etc. Use these in JS/chart code, not raw hex.

### UI Component Library

Reusable design-system components live in `components/ui/`:

- `Button.tsx`: Primary (Action Blue), secondary, tertiary, danger variants. All have `active:scale-[0.98]` and `focus-visible:ring-2 ring-[#0071e3]`.
- `Card.tsx`: `bg-white border border-slate-200 rounded-xl shadow-sm`. Optional `title` and `action` props.
- `StatTile.tsx`: KPI card with label, value, icon chip, and optional trend pill. Value uses `text-3xl font-bold tracking-tight tabular-nums`.
- `StatusBadge.tsx`: Pill badge with icon for positive/warning/danger/neutral status.
- `SegmentedTabs.tsx`: Tab component for segmented controls.

Use these components instead of writing inline card/button markup. They enforce DESIGN.md tokens.

## Role-Aware Dashboards

`pages/DashboardNew.tsx` wraps role-specific dashboards in a consistent padding/max-width container (`p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto`). The sub-dashboards are:

- `pages/dashboards/VpDashboard.tsx`: VP Lingkungan view — portfolio stats, status donut, S-curve, project table.
- `pages/dashboards/PmDashboard.tsx`: Project Manager view — at-risk list, project table.
- `pages/dashboards/PhDashboard.tsx`: Project Head view — S-curve, at-risk list, project table.
- `pages/dashboards/StaffDashboard.tsx`: Staff Officer view — S-curve, project table.

Dashboard sub-components live in `components/dashboard/`:

- `SCurvePanel.tsx`: Budget-weighted portfolio S-curve. It does NOT use DataContext `projects` or `utils/dashboardMetrics.portfolioSeries` (that path read the never-populated per-project weekly arrays). It sources data from `usePortfolioSCurve(projectIds?)`, which calls `fetchPortfolioSCurve()` in `lib/supabase.ts`. That aggregates `s_curve_baseline`/`s_curve_actual` across projects weighted by `projects.budget` (equal-weight fallback when no budgets, `null` for periods with no data). VP/PM pass no `projectIds` (whole portfolio); Staff/PH pass their scoped project ids. After saving S-curve data, `ManageDataNew` calls `invalidatePortfolioSCurveCache()` (exported from `hooks/usePortfolioSCurve.ts`, 30s TTL + in-flight dedup).
- `StatusDonut.tsx`: Pie chart of project health distribution.
- `AtRiskList.tsx`: List of at-risk projects with variance badge.
- `ProjectPortfolio.tsx`: Clickable project table (search + 4-state health) that opens `ProjectDetailDrawer` (right slide-over with S-curve, stats, and lazy-loaded activities). Used by all four role dashboards, scoped per role. Replaced the old `ProjectTable.tsx`.

Metrics helpers: `utils/dashboardMetrics.ts` exports `atRiskProjects`, `projectVariance`, `latestProgress`, `latestPlanned`, `portfolioSeries`.

Do not add padding inside individual dashboard components — `DashboardNew.tsx` provides the outer padding wrapper.
