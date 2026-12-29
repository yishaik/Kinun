# Data model

TypeScript source of truth: `src/lib/types.ts`. Firestore mapping: `src/data/firebaseStore.ts`.
Security: `firestore.rules` (tests: `firestore-tests/rules.test.ts`).

## Collections

```
households/{householdId}
households/{householdId}/items/{itemId}
households/{householdId}/contractions/{contractionId}
households/{householdId}/records/{recordId}
```

### `households/{householdId}`

| Field                    | Type                                           | Notes                                                              |
| ------------------------ | ---------------------------------------------- | ------------------------------------------------------------------ |
| `name`                   | string (1–100)                                 | "הבית שלנו"                                                        |
| `ownerUid`               | string                                         | creator; can't be changed; only the owner can delete the household |
| `memberEmails`           | string[] (1–10)                                | lower-cased Google emails allowed in — **this is the access list** |
| `members`                | map uid → `{ name, email, photoURL }`          | display profiles, written by each member on first open             |
| `dueDate`                | `YYYY-MM-DD` \| null                           | estimated due date                                                 |
| `birthDate`              | `YYYY-MM-DD` \| null                           | set by "התינוק/ת נולד/ה" — switches the app to after-birth mode    |
| `babyName`               | string \| null                                 |                                                                    |
| `hospital`               | `{ name, phone, address, url, notes }` \| null | used by labor mode (call / navigate)                               |
| `contentVersion`         | number                                         | last `CONTENT_VERSION` merged in                                   |
| `dismissedSeedIds`       | string[]                                       | default entries deleted on purpose (not re-offered)                |
| `createdAt`, `updatedAt` | timestamp                                      | server time                                                        |

### `items/{itemId}` — tasks, gear, bag items and links in one collection

Common fields:

| Field                                       | Type                                  | Notes                                                                     |
| ------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------- |
| `kind`                                      | `'task' \| 'gear' \| 'bag' \| 'link'` | which list                                                                |
| `title`                                     | string (1–300)                        |                                                                           |
| `notes`                                     | string (≤ 5000)                       | free text, shown in the item sheet                                        |
| `category`                                  | string                                | key from `src/lib/labels.ts` or a user-defined name                       |
| `phase`                                     | `PhaseKey`                            | `pregnancy`, `prebirth`, `labor`, `hospital`, `firstWeeks`, `firstMonths` |
| `done`                                      | boolean                               | task done / gear acquired-or-skipped / bag packed                         |
| `order`                                     | number                                | sort order inside its group                                               |
| `links`                                     | `{ label, url }[]`                    |                                                                           |
| `source`                                    | string \| null                        | citation URL (default content)                                            |
| `seedId`                                    | string \| null                        | id of the default-content entry it came from                              |
| `assignee`                                  | `'both'` \| uid \| null               | tasks (and optionally gear/bag)                                           |
| `createdAt/By`, `updatedAt/By`, `doneAt/By` | timestamp / uid                       | for the activity feed                                                     |

Kind-specific:

| Kind | Fields                                                                                                                            |
| ---- | --------------------------------------------------------------------------------------------------------------------------------- |
| task | `dueWeek` (number \| null), `dueDaysAfterBirth` (number \| null), `priority: 'optional' \| null`                                  |
| gear | `gearStatus: 'need' \| 'ordered' \| 'have' \| 'skip'`, `priority: 'must' \| 'nice' \| 'optional'`, `quantity` (text), `price` (₪) |
| bag  | `priority`, `quantity`                                                                                                            |
| link | `url`, `phone` (dialable, e.g. `*5400`, `03-6925633`)                                                                             |

Invariant: for gear, `done === (gearStatus === 'have' || gearStatus === 'skip')`. Always write both
(`useActions().setGearStatus` does).

#### Notify contacts ("למי להודיע", `/notify`)

Who to update when labor starts is stored as ordinary items — no new collection or record kind:

| Field      | Value                                                                |
| ---------- | -------------------------------------------------------------------- |
| `kind`     | `'task'`                                                             |
| `category` | `'notify-start'` \| `'notify-hospital'` \| `'notify-after'` (timing) |
| `phase`    | `'labor'` (start/hospital) or `'hospital'` (after)                   |
| `title`    | the person's name                                                    |
| `phone`    | their number (dialable text) or `null`                               |
| `assignee` | who updates them: `'both'` \| uid \| `null`                          |
| `notes`    | how to update / what to say                                          |
| `done`     | already updated                                                      |

Why not a `records` kind? A new kind would need a `firestore.rules` change plus a manual owner
rules deploy before it worked live (see the pending rules deploy in AGENTS.md). Items with a
free-text category and the existing `phone`/`assignee`/`notes`/`done` fields are already allowed
by the deployed rules and validated by the MCP worker, so this works as soon as Hosting deploys.
The categories are in `TASK_CATEGORIES` (`src/lib/labels.ts`), which the MCP worker imports, so
`list_categories` picks them up on the next worker redeploy. The worker also accepts `phone` for
task items (for these contacts); until it is redeployed, agent-seeded contacts may carry the
number as a leading "טלפון: …" notes line, which the app reads (`effectivePhone` in
`src/lib/notify.ts`) and migrates into `phone` on the first in-app edit.
Selectors keep contacts out of the real tasks: `progressOf`/`upcomingTasks`/`earlierStageTasks`
(`src/lib/progress.ts`), `weekTasks`, TasksPage and the labor checklist all exclude
`isNotifyItem()` (`src/lib/notify.ts`). The recent-activity feed may still show them.

### `contractions/{contractionId}`

| Field       | Type                                    |
| ----------- | --------------------------------------- |
| `start`     | number (epoch ms, client clock)         |
| `end`       | number \| null (null while in progress) |
| `createdBy` | uid                                     |

### `records/{recordId}` — the couple's own content (kicks, birth plan, questions, names, journal)

One generic sub-collection, shared by both partners like `items`. Type `HouseholdRecord` in `src/lib/types.ts`
(defaults: `recordDefaults()`); hook `useRecords(kind)`; actions `addRecord` / `updateRecord` / `vote` / `deleteRecord`.

| Field                          | Type                                                         | Notes                                                                                          |
| ------------------------------ | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `kind`                         | `'kick' \| 'birthPlan' \| 'question' \| 'name' \| 'journal'` | cannot change after create                                                                     |
| `text`                         | string ≤ 10000                                               | main text (question, name, moment text, letter, babymoon idea)                                 |
| `note`                         | string ≤ 2000                                                | secondary text (answer, moment title)                                                          |
| `done`                         | bool                                                         | asked / done                                                                                   |
| `tag`                          | string ≤ 40                                                  | sub-type: `MET_30` (kicks), `girl`/`boy`/`any` (names), `moment`/`letter`/`babymoon` (journal) |
| `date`                         | `YYYY-MM-DD` or `''`                                         | moment date                                                                                    |
| `start`, `end`                 | ms epoch                                                     | kick session                                                                                   |
| `count`                        | int 0–999                                                    | kicks counted                                                                                  |
| `votes`                        | map uid → `'love' \| 'no'` (≤ 10)                            | each partner may only write their own key                                                      |
| `answers`                      | map (≤ 60 keys)                                              | birth-plan answers; the plan is one record with fixed id `birth-plan`                          |
| `createdAt/By`, `updatedAt/By` |                                                              | as in `items`                                                                                  |

Journal photos are **not** stored (Spark plan has no Cloud Storage) — text only.

## Security rules (summary)

- `records`: members only; `recordIsValid()` (key allowlist, kinds, sizes above); `votesOk()` — an update may only
  touch the caller's own `votes.<uid>` with `love`/`no`; on create `votes` may hold only the caller's uid.

- **Private app:** every rule requires `allowed()` = a **verified** email (Google accounts always are) that is in
  `allowlist()` — the couple's Google accounts. Mirror: `src/lib/access.ts` (a unit test checks they match).
  Strangers can't read anything or create a household, even an empty one of their own.
- A household is readable/writable by users whose email is in `memberEmails`; the app's query
  `where('memberEmails', 'array-contains', email)` is allowed for exactly those docs.
- Create: you must be the `ownerUid` and be in `memberEmails`. Update: anything except `ownerUid` / `createdAt`.
  Delete: owner only. `memberEmails` must be a subset of the allowlist (`hasOnly(allowlist())`), and only known
  household fields are accepted.
- `items` / `contractions`: members only. Items accept only the fields the app writes (`keys().hasOnly([...])` — add new
  fields there too) and are validated (`kind`, `title`, `notes`, `done`). Contractions accept only `start` (number),
  `end` (number | null) and `createdBy` (string).

## Changing the model — checklist

1. `src/lib/types.ts` (+ defaults in `ItemSheet`/`seed.ts` if user-editable).
2. `FirebaseStore` mapping (`toItem` / `toHousehold`) **and** `LocalStore`.
3. `firestore.rules` if the field is validated or affects access, plus `firestore-tests/rules.test.ts`.
4. Old documents won't have the field — always read with a default (`?? null`).
5. Update this file.
