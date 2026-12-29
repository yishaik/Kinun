# AGENTS.md — working on Kinun (קינון)

Instructions for AI coding agents (Claude Code, Codex, Cursor, Jules, …) and humans.
Read this file first, then the doc that matches your task (see "Where to look").

## What this is

**Kinun** ("nesting" in Hebrew) is a shared birth-preparation app for a couple in the Tel Aviv area.
Both partners sign in with Google and see the same lists, synced in real time:

- **Tasks** (משימות) — what to do before the birth, at the hospital and in the first months, timed by pregnancy week / days after birth.
- **Gear** (ציוד) — baby and postpartum equipment with status (צריך / בדרך / יש / לא צריך).
- **Hospital bag** (תיק לידה) — packing checklist.
- **Labor mode** (לידה) — a shared contraction timer, call/navigate to the hospital, "when to go" guidance.
- **Links & phones** (קישורים) — rights, hospitals, health services, hotlines.

Everything is editable; the default content is researched from official Israeli sources (see docs/RESEARCH.md).

- **UI language: Hebrew, right-to-left.** Code, comments and developer docs: English. Docs written for the couple
  (README, docs/SETUP-FIREBASE.md, docs/RESEARCH.md) and all content/copy: Hebrew.
- **Platform:** installable PWA (iPhone + Android) — React 19 + Vite + TypeScript + Tailwind v4, Firebase Auth (Google) + Firestore.
- **Demo mode:** with no Firebase config the app runs on `LocalStore` (localStorage), which is also what tests use.

## Quick start

```bash
nvm use            # Node 22
npm ci
npm run dev:demo   # http://localhost:5173 — demo mode, no backend needed
npm run check      # typecheck + lint + unit tests (must pass before you finish)
npm run test:e2e   # Playwright, phone viewport, demo mode (locally: PW_CHANNEL=chrome if you have Chrome)
npm run build      # production build (PWA)
```

Against real Firebase locally: copy `.env.example` → `.env.local` and fill it in (docs/SETUP-FIREBASE.md).
Rules tests need the Firestore emulator (Java 21+): `npm run test:rules` (CI runs it).

## Repo map

```
src/
  main.tsx, App.tsx          boot, backend choice, auth/household gate, routes (HashRouter)
  index.css                  Tailwind v4 + design tokens (@theme) + building-block utilities
  content/                   DEFAULT CONTENT (seed): tasks.ts, gear.ts, bag.ts, links.ts, sources.ts, schema.ts
                             + reference content: weeks.ts (+ WEEK_SIZES), warnings.ts, glossary.ts, laborStages.ts,
                             birthPlan.ts, questions.ts, partnerGuide.ts — every fact has a `source` from SRC
  lib/                       pure logic — types.ts, labels.ts (Hebrew names of every enum/category),
                             pregnancy.ts (date math), progress.ts (selectors), seed.ts, contractions.ts, format.ts,
                             week.ts, kicks.ts, birthPlan.ts, names.ts, breathing.ts, journal.ts, glossary.ts, tools.ts
  data/                      DataStore interface (store.ts), FirebaseStore, LocalStore, session.tsx (context + useActions), toast.tsx
  components/                UI building blocks (ui.tsx, ItemSheet, rows, Layout, EggProgress, Sheet)
  pages/                     one file per screen
mcp-worker/                  remote MCP server (Cloudflare Worker): lets AI agents read/add/edit/tick items — docs/MCP.md
e2e/                         Playwright smoke test (demo mode)
firestore.rules              security rules  ← firestore-tests/rules.test.ts
docs/                        ARCHITECTURE, DATA-MODEL, CONTENT, RESEARCH, SETUP-FIREBASE, ROADMAP, MCP, HANDOFF
```

## Where to look

| Task                                             | Read                                       |
| ------------------------------------------------ | ------------------------------------------ |
| Change/add default tasks, gear, bag items, links | docs/CONTENT.md, docs/RESEARCH.md          |
| New field / collection / sharing behavior        | docs/DATA-MODEL.md (+ rules + rules tests) |
| New screen, navigation, state, offline, auth     | docs/ARCHITECTURE.md                       |
| Deploy / Firebase / Google sign-in problems      | docs/SETUP-FIREBASE.md                     |
| AI-agent access (MCP server, token, prompt)      | docs/MCP.md, mcp-worker/src/tools.ts       |
| Ideas for what to build next                     | docs/ROADMAP.md                            |
| Current status, deploy, known issues, handoff    | docs/HANDOFF.md                            |

## Rules of the road

1. **All data access goes through `DataStore`.** UI code calls `useActions()` / `useSession()` (src/data/session.tsx).
   Never import `firebase/*` outside `src/data/firebaseStore.ts` / `firebaseConfig.ts`.
2. **Keep both stores in sync.** Any new `DataStore` method must be implemented in `FirebaseStore` _and_ `LocalStore`,
   with a LocalStore unit test.
3. **Map, don't leak.** Firestore types (Timestamp, snapshots) never leave `firebaseStore.ts`; times are epoch ms.
4. **Writes are optimistic.** UI does not await writes (Firestore updates listeners from its local cache, also offline);
   errors surface via toast in `useActions`.
5. **Default content is data, not code.** Edit files in `src/content/`. Every health / rights / work fact needs a `source`.
   Never rename a `seedId`. Bump `CONTENT_VERSION` when adding seed entries. `src/content/content.test.ts` enforces this.
6. **Security rules are part of the feature.** Changing what is stored or who can see it ⇒ update `firestore.rules`
   and `firestore-tests/rules.test.ts`. **The app is private:** only the accounts in `src/lib/access.ts` (mirrored by
   `allowlist()` in `firestore.rules` — a unit test keeps them equal) may sign in or be added. Never widen it unasked.
7. **RTL first.** Use logical Tailwind utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`) —
   not `left`/`right`. Phone numbers, emails and URLs get `dir="ltr"`.
8. **Design tokens only (jungle-nursery look, iOS layout).** Colors come from `@theme` in `src/index.css` — keep the
   semantic names, with light **and** soft-night values (`shell` = cream / jungle night `#10281C`, `paper` = card /
   `#1B3A2A`, `twig`/`twig-soft` = body/secondary text, `line` = separator, `fill`, `robin` = jungle-green tint /
   `#8FDB6A` in night, `lagoon` = teal, `sun`/`straw` = sun accent (do not use `sun` for text), `leaf` = done, `brick` =
   overdue/destructive, `night` = labor-room black). Night follows the system scheme plus a Settings toggle
   (`src/lib/appearance.ts`). Labor mode (`.theme-dark`) stays a dark room and must not pick up the jungle-green night
   tokens. Type: Assistant Variable for UI, Varela Round (`font-display`) for the wordmark and `<PageTitle>`. Scale
   utilities stay (`text-large-title`, `text-title3`, `text-headline`, `text-body`…). Lists are inset-grouped
   (`<Section>` / `shelf ios-list`). No raw hex in components; check both color schemes and labor mode. The giraffe mark
   is `<AppMark>`; the home companion is `<ReactiveGiraffe>`. Peeking animals stay `aria-hidden` and must not cover text.
9. **Accessibility.** Touch targets ≥ 44px, every input has a label, icons are `aria-hidden` with text or `aria-label`,
   respect `prefers-reduced-motion`.
10. **Hebrew copy.** Plain verbs, sentence case, short. Gender-inclusive with slashes where needed (`נולד/ה`, `בן/בת הזוג`).
    Don't put medical advice in UI strings — put it in content with a source, phrased as "according to …, ask your team".
11. **No secrets in git.** The Firebase web config is not secret, but service-account keys are — they live in GitHub secrets only.
12. **The service worker must never handle `/__/*`** (Firebase Hosting's auth handler and init.json). See `vite.config.ts`.
13. **The MCP worker bypasses security rules** (it uses a service account), so `mcp-worker/src/tools.ts` must validate every write
    the way `itemIsValid` does. Changing item fields ⇒ update the worker's tools and tests too. It never deletes. Its token and
    the service-account key are secrets (Cloudflare secrets only — never in git, never in chat).
14. **Keep `docs/HANDOFF.md` current.** When deployments, URLs, secret or variable _names_, known issues, or next steps change,
    update that file in the same change. Never put secret _values_ in the repo, in chat, or in HANDOFF.md.

## Definition of done

- `npm run check` passes; `npm run build` passes.
- UI change ⇒ `npm run test:e2e` passes; update `e2e/smoke.spec.ts` if a flow changed. Take a look at the screen at phone width
  (`SCREENSHOTS=1 npm run test:e2e` writes PNGs to `test-results/screens/`) — in light and dark mode.
- Data/rules change ⇒ rules tests updated (they run in CI).
- Docs updated when behavior, structure or setup changes. Keep this file and `docs/HANDOFF.md` accurate.
- Don't deploy or change Firebase/GitHub settings unless the user asked.

## Features and data (since November 2026)

- Hub `/more` ("עוד"): מידע (`/stages`, `/glossary`, `/warnings`, `/partner`), כלים (`/kicks`, `/birth-plan`,
  `/birth-plan/print`, `/breathing`, `/questions`, `/names`), לפני הלידה (`/week`, `/warnings`, `/partner`, `/notify`).
- "למי להודיע" (`/notify`, also linked from labor mode): who to update when labor starts / at the hospital / after
  the birth. Contacts are `items` with kind `task` and category `notify-start` | `notify-hospital` | `notify-after`
  (`src/lib/notify.ts`) — deliberately not a new records kind, so no Firestore rules change is needed. Task
  lists/counts (`progress.ts`, TasksPage, LaborPage checklist) exclude them via `isNotifyItem`.
- The couple's own content lives in `households/{id}/records` (kinds `kick`, `birthPlan`, `question`, `name`,
  `journal`) — see docs/DATA-MODEL.md. Use `useRecords(kind)` + `useActions()`; never write Firestore directly.
- Medical/safety content only from official Israeli sources (MoH, Kupot Holim, hospitals, MDA, Kol Zchut), each item
  with a `source` from `SRC` (`src/content/sources.ts`). Leave out what you cannot source. Tests enforce SRC membership.
- No Cloud Storage (Spark plan): journal is text only.

## Production

- Firebase project `kinun-ae894` (Spark plan), Firestore `(default)` in `me-west1`, app at <https://kinun-ae894.web.app>.
  `.firebaserc` points at it. The couple uses this live — **do not trigger extra deploys unless the user asks.**
- Auto-deploy to Firebase Hosting is **active** on push to `main` (workflow `.github/workflows/deploy.yml`), via repo
  variable `FIREBASE_PROJECT_ID` and repo secret `FIREBASE_SERVICE_ACCOUNT` (names only). Doc-only changes
  (`**.md`, `docs/**`, `.github/ISSUE_TEMPLATE/**`) are ignored. The workflow uploads Hosting only.
- **Rules deploy pending (23 November 2026):** `firestore.rules` on `main` adds `records`; the CI service account
  lacks Firebase Rules permission (403 on `firebaserules…:test`), so the live rules are older and the records-based
  screens get permission-denied in production until someone runs the deploy below with an owner account.
- Firestore rules/indexes still need a manual deploy when they change: `firebase deploy --project kinun-ae894 --only firestore`.
  A full manual Hosting+rules deploy is `npm run build` + `firebase deploy --project kinun-ae894`. The simplest place
  to run that is Google Cloud Shell — see docs/SETUP-FIREBASE.md. Rules changes must be deployed too, or the app and
  the rules drift apart.
- Google sign-in on `web.app` depends on the OAuth web client listing `https://kinun-ae894.web.app/__/auth/handler`
  as a redirect URI (docs/SETUP-FIREBASE.md, step 3). A new domain (custom domain, new project) needs the same.

## Known constraints

- iOS: home-screen web apps keep their own storage — users sign in once inside the installed app.
- Google sign-in uses popup on desktop, redirect on mobile/standalone. On Firebase Hosting the app sets `authDomain`
  to its own host so redirects work in Safari (see `src/data/firebaseConfig.ts`).
- Free Spark plan is enough (two users, a few hundred documents). There is no paid Firebase Storage — do not upload
  photos. The optional sign-in nursery/ultrasound portrait lives in IndexedDB on that device only (`src/lib/localPhoto.ts`).
