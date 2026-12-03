# CivicTrack architecture

## Overview

```
Browser (React SPA)  --HTTPS + JWT-->  Express REST API  -->  MongoDB (Mongoose)
                                              |
                                              +-->  Cloudinary (complaint photos)
```

One npm-workspaces repository holds two apps, `server/` and `client/`, deployed
separately: the SPA on Vercel, the API on Render, data on MongoDB Atlas and photos on
Cloudinary (see "Deployment and demo mode" below).

## Folder structure

```
CivicTrack/
├── package.json            workspaces + root scripts (dev, build, lint, test, test:e2e, perf:*)
├── render.yaml             Render Blueprint for the API
├── .node-version           Node 24 for Render
├── eslint.config.mjs       one lint config for both apps
├── docs/                   ARCHITECTURE.md, DEPLOYMENT.md, screenshots/
├── scripts/                run-e2e.mjs (browser test runner), serve-dist.mjs,
│                           verify-production.mjs, demo illustration generator
├── server/
│   ├── demo/illustrations/ generated demo "photos" (one per category)
│   ├── tests/              unit/, integration/ (Vitest + Supertest), smoke/, perf/, support/
│   └── src/
│       ├── server.ts       process entry: connect DB, listen, graceful shutdown
│       ├── app.ts          builds the Express app (importable by tests)
│       ├── config/         env validation (zod), db, cloudinary
│       ├── models/         Mongoose schemas: User, Complaint, Counter
│       ├── validators/     zod request schemas
│       ├── middleware/     auth, roles, validate, upload, rate limits, error handling
│       ├── controllers/    HTTP layer: read req, call service, send response
│       ├── services/       business rules (ownership, status transitions, demo rules)
│       ├── routes/         one router per feature, mounted in routes/index.ts
│       ├── demo/           synthetic dataset and the idempotent demo seed
│       ├── scripts/        seedAdmin, seedDemo, indexReport
│       ├── constants/      categories, statuses, departments
│       └── utils/          ApiError, response helpers, JWT, time zones, image metadata
└── client/
    ├── vercel.json         Vercel build, SPA rewrite and security headers
    ├── scripts/            headless-Chrome suites (auth, citizen, admin, a11y, demo)
    └── src/
        ├── main.tsx        providers (Toast → Auth) + RouterProvider, server warm-up
        ├── styles/         design tokens (Tailwind v4 @theme) + marketing utilities
        ├── lib/            axios instance + interceptors, cold-start waker, token storage
        ├── context/        AuthProvider / auth-context, ToastProvider / toast-context
        ├── hooks/          useQuery, useInView, useScrolled, useCountUp, ...
        ├── routes/         router.tsx (route table), guards.tsx (RequireAuth, GuestOnly)
        ├── components/     app/ (AppShell, notices), ui/, layout/, landing/
        ├── features/       auth/, complaints/, admin/ (API calls, hooks, components)
        ├── pages/          landing, auth, citizen/*, admin/*, NotFound
        └── types/          auth, complaint and admin shapes (mirror the server)
```

## Key decisions

| Decision                                  | Why                                                                                                                                                                          |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Express 5                                 | Async handler rejections reach the error middleware automatically, so no `asyncHandler` wrappers.                                                                            |
| `app.ts` separate from `server.ts`        | Tests can import the app without opening a port.                                                                                                                             |
| zod for env and request validation        | One library gives runtime validation and the TypeScript types.                                                                                                               |
| Routes → controllers → services → models  | Controllers stay thin. Permission and status rules live in services, where they are easy to test.                                                                            |
| JWT in the `Authorization: Bearer` header | The API and SPA live on different domains in production. Cross-site cookies are increasingly blocked by browsers and need CSRF protection. Mitigation: short expiry, helmet. |
| Server is the authority on permissions    | Every complaint query is scoped by user ID or admin role on the backend. Frontend role checks only decide what to show.                                                      |
| Multer memory storage → Cloudinary stream | No temp files on disk (host filesystems are ephemeral). Type and size are checked before upload.                                                                             |
| Vite dev proxy for `/api`                 | Same relative base URL locally, no CORS in development.                                                                                                                      |
| Tailwind v4 CSS-first tokens              | Design tokens live in one CSS file and become utilities automatically.                                                                                                       |
| TypeScript pinned to 6.0.x                | typescript-eslint does not support TypeScript 7 yet.                                                                                                                         |

## API response contract

```jsonc
// success
{ "success": true, "data": {}, "message": "optional", "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 } }
// failure
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Validation failed", "details": [] } }
```

## Authentication (Phase 2)

```
register/login ─▶ validate(zod) ─▶ auth.service ─▶ User model (bcrypt pre-save)
                                         └─▶ signAccessToken() ─▶ { user, token }

protected request ─▶ authenticate ─▶ verify JWT (HS256, iss, aud, exp)
                                 └─▶ load user from DB ─▶ req.user ─▶ authorize('admin')?
```

- **Registration always creates a citizen.** zod strips unknown body keys (including `role`),
  and the service also sets `role: 'citizen'` explicitly.
- **Admins come only from `npm run seed:admin`.** It refuses to promote an existing citizen,
  which blocks an attack where someone pre-registers the admin email.
- **Role comes from the database on each request,** not from the token. Deleting a user or
  changing a role takes effect immediately. The cost is one indexed query per request.
- **Login doesn't reveal which emails exist.** Unknown emails still run a bcrypt compare
  against a dummy hash, and both failure cases return the same message.
- **Error codes:** `MISSING_TOKEN`, `INVALID_TOKEN`, `TOKEN_EXPIRED`, `USER_NOT_FOUND`
  (401); `FORBIDDEN` (403); `INVALID_CREDENTIALS` (401); `CONFLICT` (409);
  `VALIDATION_ERROR` (422); `TOO_MANY_REQUESTS` (429).
- **Rate limits:** login allows 10 failed attempts per 15 min per IP + email; registration
  allows 10 per hour per IP. Both sit on top of the global 500 per 15 min. The counters are
  in memory, so they need a shared store (e.g. Redis) when running more than one instance.
- **Client:** `lib/authToken.ts` stores the token, and the Axios interceptor attaches it.
  A 401 on a request that carried a token clears it and fires `civictrack:unauthorized`.

## Complaints (Phase 3)

### Model

| Field                                                             | Notes                                                                                                                    |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `complaintId`                                                     | `CIV-2026-000001`, unique, immutable                                                                                     |
| `citizen`                                                         | ref User, immutable, always taken from the token                                                                         |
| `title`, `description`, `category`, `address`, `locationDetails?` | validated by zod and the schema                                                                                          |
| `imageUrl?`, `imagePublicId?`                                     | Cloudinary `secure_url` and public ID                                                                                    |
| `status`                                                          | `pending` / `in_progress` / `resolved` / `rejected`                                                                      |
| `assignedDepartment`, `assignedBy`, `assignedAt`                  | department code or `null`                                                                                                |
| `adminRemarks`, `remarksUpdatedBy`, `remarksUpdatedAt`            | current note shown to the citizen                                                                                        |
| `statusHistory[]`                                                 | `{ fromStatus, toStatus, changedBy, changedByRole, remarks?, changedAt }`; first entry is `null → pending` at submission |

Stored values are lowercase codes (`water_leakage`, `roads_infrastructure`). Labels live in
`constants/complaints.ts` and the frontend, so renaming a label needs no migration.

Indexes: `complaintId` (unique), `{citizen, createdAt}`, `{status, createdAt}`, `category`,
`assignedDepartment`, `createdAt`.

### Complaint ID generation

A `counters` collection holds one document per year (`{ _id: 'complaint-2026', seq }`).
`findOneAndUpdate({ _id }, { $inc: { seq: 1 } }, { upsert: true })` is atomic on one
document, so concurrent requests each receive a different number. "Count + 1" would hand
two requests the same number. Numbers may have gaps (a failed create skips one); they
need to be unique, not contiguous. The unique index on `complaintId` is a second safety net.

### Endpoints (`/api/complaints`, all require a token)

| Method | Path                    | Role    | Input                                                                                          |
| ------ | ----------------------- | ------- | ---------------------------------------------------------------------------------------------- |
| POST   | `/`                     | citizen | JSON or multipart: `title`, `description`, `category`, `address`, `locationDetails?`, `image?` |
| GET    | `/my`                   | citizen | `page`, `limit≤50`, `status`, `category`, `search`, `sortBy`, `order`                          |
| GET    | `/my/:complaintId`      | citizen | own complaints only                                                                            |
| GET    | `/`                     | admin   | the above plus `department` (or `unassigned`), `from`, `to` (date-only `to` includes that day) |
| GET    | `/:complaintId`         | admin   | –                                                                                              |
| PATCH  | `/:complaintId/status`  | admin   | `{ status, remarks? }`; remarks are required for `rejected`                                    |
| PATCH  | `/:complaintId/assign`  | admin   | `{ department }`; only while open                                                              |
| PATCH  | `/:complaintId/remarks` | admin   | `{ remarks }`                                                                                  |

`/my` routes are registered before `/:complaintId`. Lists return `data.complaints` plus
pagination `meta`. Single items return `data.complaint`.

v1 has no edit or delete endpoints. Complaint records and their status history are kept permanently.

### Ownership

Every citizen query has `citizen: req.user.id` in its filter, so a citizen can only match
their own complaints. A complaint owned by someone else returns the same **404** as a
missing one, so IDs can't be probed. Responses use two allowlist serializers:

- **Citizen view:** no `imagePublicId`, internal ids, or admin names. History shows `changedByRole` only.
- **Admin view:** adds the citizen's name and email, plus who changed status, assigned, or updated remarks.

### Status lifecycle

```
pending ──▶ in_progress ──▶ resolved
   │             │
   └──────┬──────┘
          ▼
       rejected          (resolved and rejected are final)
```

The rules live in one table (`STATUS_TRANSITIONS`), checked in the service. A
disallowed move returns `409 INVALID_STATUS_TRANSITION` with the allowed next statuses.

**Atomic status + history:** the write is one conditional update,
`findOneAndUpdate({ complaintId, status: <current> }, { $set: { status }, $push: { statusHistory } })`.

- A single-document update is atomic, so the status and its history entry can't diverge.
- Including the current status in the filter is a compare-and-swap. If another admin changed
  the status first, nothing matches and the caller gets `409 STATUS_CONFLICT`, not a
  history entry from a stale state.

No multi-document transaction is needed.

### Images (Cloudinary)

`POST /complaints` with an image:

1. Multer reads the file into memory: 1 file, max 5 MB, `image/jpeg|png|webp`.
2. The file's first bytes are checked for a JPEG/PNG/WebP signature. Client MIME types aren't trusted.
3. Metadata is stripped (Phase 7, `utils/imageMetadata.ts`): EXIF/GPS, XMP, IPTC and comments.
   A non-default EXIF orientation is written back as a one-tag EXIF block. Files whose structure
   can't be parsed are rejected as `INVALID_FILE_TYPE`.
4. zod validates the text fields.
5. The complaint ID is reserved.
6. The image is uploaded with `upload_stream` to
   `<CLOUDINARY_FOLDER>/complaints/<complaintId>-<16 random chars>`, capped at 2000px, https only.
7. The complaint is saved. If saving fails, the image is deleted (best effort; a failed delete is logged).

| Case                                             | Response                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------ |
| Cloudinary not configured (all three vars empty) | server starts; uploads return `503 IMAGE_UPLOAD_UNAVAILABLE`                   |
| Only some vars set                               | startup fails with a clear message                                             |
| Cloudinary rejects or times out                  | `502 IMAGE_UPLOAD_FAILED`, generic message; details logged without credentials |
| Wrong type / fake image / too large              | `400 INVALID_FILE_TYPE` / `400` / `413 PAYLOAD_TOO_LARGE`                      |

`/api/health` reports `imageUploads: enabled|disabled`.

### Tests

See "Testing" in the Phase 7 section for the full list.

- `npm run test:smoke:cloudinary -w server`: real upload, URL and public ID checks, download,
  delete, and EXIF/GPS removal.
- `npm run test:smoke:complaints -w server`: starts its own API servers on the separate
  `civictrack_smoke` database and `civictrack-smoke` Cloudinary folder. One server is normal,
  one has Cloudinary disabled, one has a wrong secret. Both are wiped before and after, so
  the real database and its ID counter are never touched.

## Frontend (Phase 4)

### Two themes

The landing, auth and 404 pages use a dark theme: `ink-*` surfaces with teal, cyan and
indigo `glow-*` accents. The product app uses the light Phase 1 tokens, and the
temporary workspace page already does. `useDocumentMeta(title, theme)` sets
`data-theme` on `<html>`, so the browser's background and form controls match each page.

### Routes

| Path                                               | Guard                      | Page                            |
| -------------------------------------------------- | -------------------------- | ------------------------------- |
| `/`                                                | –                          | Landing (eagerly bundled)       |
| `/login`, `/register`                              | `GuestOnly`                | Auth forms (lazy)               |
| `/dashboard`, `/dashboard/complaints/:complaintId` | `RequireAuth role=citizen` | Workspace (Phase 5 replaces it) |
| `/admin`                                           | `RequireAuth role=admin`   | Workspace (Phase 6 replaces it) |
| `*`                                                | –                          | 404                             |

### Auth state on the client

- **Startup:** `AuthProvider` starts in `loading` if a token is stored and calls
  `GET /auth/me`. The role comes from that response; the token itself is never decoded
  in the browser. Without a token it starts as `anonymous`.
- **`RequireAuth`:**
  - shows a spinner while `loading`, so the login page never flashes
  - sends anonymous users to `/login` with `state.from`
  - sends a user with the wrong role to their own home
- **`GuestOnly`** is the only place that redirects after login or registration. It sends the
  user back to `state.from` if their role may open it, otherwise to `HOME_BY_ROLE`. The
  forms only update auth state, so there's no race between two redirects.
- **Session expiry:** the Axios interceptor clears the token on a 401 for any request that
  carried one, then fires `civictrack:unauthorized`. The provider resets to `anonymous`
  and shows a toast, and the guards redirect to `/login`.

### Motion (CSS only, no animation library)

- **Entrances:** `animate-rise-in` with inline `animationDelay` staggers.
- **Ambient loops:** `float`, `drift`, `pulse-ring` and `dash`, each 2.6–18 s and limited
  to transform and opacity.
- **Scroll reveals:** `<Reveal>` uses `useInView` (an IntersectionObserver that fires once)
  to toggle `data-revealed`, and the `reveal` utility does the transition.
- **Reduced motion:** the `prefers-reduced-motion` media query stops all loops and shows
  revealed content immediately. `useCountUp` jumps straight to its final value.

### Dev verification scripts (`client/scripts/`)

They use a local Chrome over the DevTools protocol, with no browser-automation dependency.
Run them with `npm run test:e2e` (Phase 7), which starts dedicated servers on the test data.

- `browser-check.mjs`: the Chrome driver, plus screenshots at 1440, 1024, 768 and 390px.
- `e2e-check.mjs`: register, login and logout, route guards, token persistence, the mobile
  menu and keyboard behaviour. Since Phase 7 it runs on `civictrack_smoke` with an admin
  created there, and no longer reads `server/.env`.

## Citizen app (Phase 5)

### Routes

`/dashboard` is a layout route: `RequireAuth role=citizen` and then `AppShell` (sidebar, mobile
drawer and content container). The pages are code-split and render into the shell's `<Outlet>`:

| Path                                 | Page                 | API                                                                         |
| ------------------------------------ | -------------------- | --------------------------------------------------------------------------- |
| `/dashboard`                         | Overview             | `GET /complaints/my/stats` for counts (Phase 7), plus `?limit=5` for recent |
| `/dashboard/report`                  | Report form          | `POST /complaints` (JSON, or multipart with `image`)                        |
| `/dashboard/complaints`              | List                 | `GET /complaints/my` with page, filter, search and sort params              |
| `/dashboard/complaints/:complaintId` | Details and timeline | `GET /complaints/my/:id` (404 if missing or not owned)                      |

### Data fetching

- `hooks/useQuery.ts` is a small fetch hook. Each request gets an `AbortController`, which is
  aborted when its inputs change or the page unmounts, and a result is kept only if its own
  signal wasn't aborted. Loading is derived from whether the stored result belongs to the
  current request, so `setState` is never called synchronously in an effect.
- `features/complaints/complaintApi.ts` holds every complaint request. Pages never call Axios directly.
- **Statistics:** one `GET /complaints/my/stats` request (Phase 7; it replaced four `limit=1`
  list requests). If it fails, every card shows "—" (unavailable), never 0, with a Retry. The
  total includes rejected complaints.

### URL state (My Complaints)

`?q=&status=&category=&sort=&page=` is the single source of truth.

- `parseListView` sanitises the URL (invalid values fall back to defaults); `toSearchParams` leaves defaults out.
- Filter changes push a history entry, so Back and Forward step through filters. Search
  keystrokes replace the current entry after a 300 ms debounce, so typing doesn't add one entry per pause.
- A page number past the end jumps to the last page.
- Detail links pass `state.from`, so "Back" returns to the same filtered page.

### Submission

1. Client validation mirrors the server's zod rules.
2. A ref lock blocks double submits in the tab. Each filled-in form also has an
   `Idempotency-Key` (Phase 7), kept across retries, so a lost response can't create a duplicate.
3. The request goes as JSON without a photo, or multipart with one; the browser sets the boundary.
4. Upload progress (0–100%) is shown separately from "Saving your report…", which lasts until the 201 response arrives.
5. Errors map to fields (422), the photo field (400/413) or form-level messages (502/503/429).
6. A request with no response at all is not retried automatically. The user is told that
   submitting again is safe (same key, same complaint) and can check My complaints.
7. On success the page shows the server's `complaintId`. Navigating away is guarded with
   `useBlocker` (in-app) and `beforeunload` (reload or close) while the form has unsaved input.

### Test data isolation

Superseded by Phase 7: every automated test now uses the isolated data, through one guard.
See "Test data isolation" in the Phase 7 section.

## Admin app (Phase 6)

`/admin` is the admin layout (`RequireAuth role=admin` + `AppShell workspace="admin"`).

| Path                             | Page       | API                                                                    |
| -------------------------------- | ---------- | ---------------------------------------------------------------------- |
| `/admin`                         | Overview   | `GET /admin/stats`, `GET /admin/analytics` (14 days), 2 list requests  |
| `/admin/complaints`              | Management | `GET /complaints` with URL-driven filters, sort and pagination         |
| `/admin/complaints/:complaintId` | Detail     | `GET /complaints/:id`, `PATCH .../status`, `.../assign`, `.../remarks` |
| `/admin/analytics`               | Analytics  | `GET /admin/analytics?from&to&tz`                                      |

- **Definitions:** open = pending + in progress; rejected counts as closed. Resolution rate =
  resolved / all complaints (null with no complaints). Time to resolve = the first history
  entry that reached `resolved`, minus `createdAt` (average, and MongoDB's approximate
  `$median`), shown as N/A without data.
- **Time zones:** analytics take inclusive calendar dates plus an IANA zone. The server turns
  local midnight into instants and buckets with `$dateTrunc` in that zone (daily up to 92
  days, ISO weeks beyond, max 366 days) and fills empty buckets with zeros.
- **Concurrent edits:** status changes are compare-and-swap on the current status (409
  `STATUS_CONFLICT` if someone else changed it). The page allows one mutation at a time and
  keeps whichever copy has the newer `updatedAt`. Remarks and department assignment are
  last-write-wins.
- **Charts:** Recharts, loaded only by the analytics page. The overview sparkline is a small
  inline SVG (`Sparkline.tsx`, Phase 7).

## Integration, security, testing and performance (Phase 7)

### Security review

| Area                | Finding                                                                                    | Change                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Dependencies        | `npm audit`: 0 vulnerabilities (before and after adding the test tools)                    | none                                                                        |
| Secrets             | none in tracked files or git history; `.env` never committed                               | none                                                                        |
| JWT                 | HS256 pinned, issuer/audience/expiry checked, role read from the database per request      | none                                                                        |
| Ownership / roles   | citizen queries always filter by the caller; foreign IDs return 404                        | none                                                                        |
| Input validation    | zod allowlists; admin list dates accepted `"5"` and turned `2026-02-31` into March         | strict `YYYY-MM-DD` or ISO-8601-with-offset dates                           |
| Body parser errors  | oversized JSON returned **500** with a stack trace (development)                           | 413 `PAYLOAD_TOO_LARGE`, 400, 415 mapped explicitly                         |
| Database outage     | requests hung ~10 s, then 500                                                              | 503 `DATABASE_UNAVAILABLE` immediately (health stays reachable)             |
| Photo privacy       | Cloudinary keeps EXIF/GPS (verified with a test photo)                                     | metadata stripped on the server before upload                               |
| Photo URLs          | public IDs were the sequential complaint ID, so every photo URL was guessable              | `<complaintId>-<96 random bits>` for new uploads; existing photos unchanged |
| Login brute force   | limit was per IP + email only                                                              | added 100 failed logins / 15 min per IP across all emails                   |
| Return-to redirects | `//host` passed the "starts with /" check (not exploitable: value comes from router state) | `isSafeReturnPath` rejects `//` and `/\`                                    |

**Not access control:** random photo IDs only make URLs unguessable. Anyone who has a URL can
open the image, and URLs can be forwarded. Private photos would need Cloudinary authenticated
delivery with signed, expiring URLs (a paid-tier feature on some plans), so this was not done.

### Test data isolation

- `server/tests/support/testEnv.ts` runs first in every test process and sets
  `MONGODB_DB_NAME=civictrack_smoke` and `CLOUDINARY_FOLDER=civictrack-smoke`. Node's
  `loadEnvFile` never overrides variables that are already set, so `server/.env` can't undo it.
- `server/tests/support/isolation.ts` is the only place that deletes test data. Before every
  wipe or delete it checks the parsed config **and** the live connection's database name, and
  throws otherwise. Child API servers started by tests get their settings from
  `isolatedChildEnv`, which refuses non-test values.
- Browser suites call `assertApiIsIsolated()` before writing anything: they create an account
  directly in `civictrack_smoke` and log in with it through the API. An API on another
  database doesn't know that account, so the suite stops having written nothing.
- The auth smoke test and the Phase 4 e2e used to create and delete users in the real
  database, and the Phase 4 e2e read the real admin password from `server/.env`. Both now run
  on the test database, with their own admin created there.

### Testing

| Command                                       | What runs                                                                                |
| --------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `npm test`                                    | server Vitest (unit + Supertest integration) and client Vitest (jsdom + RTL)             |
| `npm run test:unit -w server`                 | server tests that need no database or network                                            |
| `npm run test:smoke`                          | Cloudinary, complaints and admin smoke scripts (kept as scripts)                         |
| `npm run test:e2e`                            | browser suites: `phase4`, `citizen`, `admin`, `a11y` (pick some with `-- citizen admin`) |
| `npm run test:all`                            | all of the above                                                                         |
| `npm run perf:bundle`, `npm run perf:queries` | the measurements below                                                                   |

`scripts/run-e2e.mjs` fixes the causes of the flaky Phase 6 runs:

- **Rate-limit interference:** every suite gets a fresh API process, so in-memory counters
  start at zero. Vitest runs each test file in a fresh module context for the same reason.
- **Leftover processes:** it spawns the API and Vite itself on dedicated ports (5090, 5190)
  and stops exactly those process trees by PID (`taskkill /T` on Windows). Chrome profiles
  carry a per-run tag, so only browsers from this run are closed. If a port is already in
  use, it stops instead of killing anything.
- **Database startup timing:** a suite starts only after `/api/health`, reached through the
  Vite proxy, reports the database as connected.
- **Atlas blips:** test connections and wipes retry with backoff.

### Submission idempotency

- The report form creates one `Idempotency-Key` (a UUID) per filled-in report and sends it
  with every attempt. It's replaced after a success, or after a mismatch.
- The server stores the key and a SHA-256 fingerprint of the validated fields and the photo
  bytes (after metadata stripping) on the complaint. Both are `select: false` and never
  serialised.
- Same key and same content: 200 with the original complaint and `Idempotent-Replayed: true`;
  nothing is uploaded again. Same key, different content: 422 `IDEMPOTENCY_KEY_MISMATCH`.
- **Simultaneous requests:** a unique index on `{ citizen, submissionKey }` lets exactly one
  insert win. The others get a duplicate-key error, delete the photo they had already
  uploaded (no orphans), and return the winner.
- **Existing data:** the index is partial (`submissionKey: { $type: 'string' }`), so
  complaints without a key are not indexed and can't collide.
- Keys are scoped to the citizen; requests without a key behave as before.
- Remaining gap: if the API process dies between the upload and the insert, that one photo
  is orphaned.

### Rate limiting

In memory (one API instance), as decided:

| Limiter              | Key        | Limit                                   |
| -------------------- | ---------- | --------------------------------------- |
| global `/api`        | IP         | 500 / 15 min                            |
| login (failed only)  | IP + email | 10 / 15 min                             |
| login (failed only)  | IP         | 100 / 15 min (Phase 7)                  |
| register             | IP         | 10 / hour                               |
| complaint submission | citizen    | 20 / hour (failed requests don't count) |

Counters reset on restart and aren't shared between instances. Running several instances
would need a shared store (Redis, or a MongoDB collection with a TTL index).

### Performance

Measured on 20,000 seeded complaints (400 citizens, 12 months) in `civictrack_smoke`, MongoDB
8.0 on Atlas, with `npm run perf:queries`. "Docs" is documents examined (from `explain`);
wall time is the median of 5 service calls from this machine, including the network round
trip to Atlas.

| Query                          | Before: plan, docs, wall          | After: plan, docs, wall | Response size |
| ------------------------------ | --------------------------------- | ----------------------- | ------------- |
| admin list, all, newest (15)   | COLLSCAN + sort, 20,000, 1,591 ms | IXSCAN, 15, 126 ms      | 21.5 → 8.7 KB |
| overview: pending, oldest (5)  | IXSCAN + sort, 5,951, 882 ms      | IXSCAN, 5, 120 ms       | 4.7 → 2.6 KB  |
| overview: recently updated (5) | COLLSCAN + sort, 20,000, 1,743 ms | IXSCAN, 5, 125 ms       | 8.3 → 3.0 KB  |
| list by category (15)          | IXSCAN + sort, 2,841, 1,246 ms    | IXSCAN, 15, 129 ms      | 20.2 → 8.5 KB |
| list by department (15)        | IXSCAN + sort, 2,706, 1,967 ms    | IXSCAN, 15, 125 ms      | 21.7 → 8.7 KB |
| last 30 days (15)              | IXSCAN + sort, 1,714, 2,741 ms    | IXSCAN, 15, 126 ms      | 21.5 → 8.7 KB |
| search "temple" (15)           | COLLSCAN + sort, 20,000, 1,022 ms | IXSCAN, 72, 134 ms      | 22.0 → 8.6 KB |
| search full ID                 | COLLSCAN, 20,000, 305 ms          | unique index, 1, 130 ms | 1.5 → 0.7 KB  |
| citizen list, newest (10)      | IXSCAN + sort, 50, 1,145 ms       | IXSCAN, 10, 69 ms       | 9.2 → 4.5 KB  |
| citizen overview counts        | 4 requests                        | 1 request (`/my/stats`) | 3.6 → 0.1 KB  |

The changes:

- Sort indexes end in `_id`, matching the `{ field, _id }` sort the lists use; a
  `{ updatedAt, _id }` index was added. `{ createdAt: -1 }` alone couldn't serve that sort,
  which is why the plain list scanned and sorted all 20,000 documents.
- List queries no longer read or send `description` and `statusHistory`, and populate only
  the citizen. The detail endpoints still return everything.
- The unfiltered count uses the stored collection count instead of scanning.
- A complete complaint ID in the search box is an exact lookup.
- Unchanged: admin stats (a `$facet` scan, 35 ms on the server for 20,000 documents) and
  12-month analytics (30 ms). Free-text search is still an unanchored regex; a text index
  would change matching (whole words), so it wasn't done.
- The "before" wall times varied a lot between runs (network). The documents-examined
  numbers are the reliable comparison.

**Indexes in existing databases:** Mongoose creates the new indexes at startup but doesn't
drop the replaced ones. Run `Complaint.syncIndexes()` once (or drop `category_1`,
`assignedDepartment_1`, `createdAt_-1`, `citizen_1_createdAt_-1`, `status_1_createdAt_-1` in
Atlas) to remove the old ones. This wasn't done on the real database.

**Bundle** (`npm run perf:bundle`, gzip level 9, first-load JavaScript):

| Route            | Before   | After    |
| ---------------- | -------- | -------- |
| landing          | 150.2 KB | 150.2 KB |
| citizen overview | 163.1 KB | 163.0 KB |
| admin overview   | 291.3 KB | 165.2 KB |
| admin analytics  | 287.7 KB | 287.3 KB |

The admin overview no longer loads Recharts (its sparkline is inline SVG). The main chunk is
almost all libraries: react-dom, react-router, axios and tailwind-merge. App code is about
90 KB of source, so no further split was worth its complexity. Recharts (with redux, immer and
d3) is about 127 KB gzip and now loads only on the analytics page.

### Accessibility

`client/scripts/a11y-check.mjs` runs axe-core (WCAG 2.0, 2.1 and 2.2 A/AA rules) on every
public, citizen and admin page at 1440 and 390px, including the error, empty and not-found
states. It also checks keyboard focus visibility, and focus handling for the confirmation
dialog and the mobile drawer. The first run found 37 failing checks, all fixed:

- **Contrast:** secondary text was `slate-500` on the light canvas (4.48:1) and `slate-400` on
  white (2.63:1); light text is now one step darker. The "Track" logo wordmark went from
  teal-600 to teal-700 on light backgrounds. Small `slate-500` text on the dark landing went
  to `slate-400`.
- **Hidden focus stops:** Recharts' keyboard layer and the donut's tab stop sat inside
  `aria-hidden` chart containers; the decorative auth-page panel had a focusable logo link
  (now `inert`).
- **Label in name:** stat and KPI cards had `aria-label`s that didn't include their visible
  text (WCAG 2.5.3). Their accessible name is now the visible text plus screen-reader-only
  words.

The final run had no serious or critical violations.

### Reliability and feedback

- **Session restore:** if `/auth/me` fails without a verdict on the token (offline, timeout,
  5xx), the app keeps the token and shows "We can't reach CivicTrack" with Try again and Log
  out. Before, it silently logged the user out.
- The database-unavailable 503 carries a user-facing message that the existing error states
  show as is.

## Deployment and demo mode (Phase 8)

Step-by-step instructions: [DEPLOYMENT.md](DEPLOYMENT.md).

### Hosting

| Part     | Host                                 | Configuration                                                                                                                                                                                           |
| -------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend | Vercel, Root Directory `client`      | `client/vercel.json`: install from the repo root (workspace lockfile), SPA rewrite to `index.html`, security headers, immutable caching for `/assets/*`                                                 |
| API      | Render free web service              | `render.yaml`: build `npm ci --include=dev` + `tsc`, start `node dist/server.js`, health check `/api/health`, auto-deploy off, secrets entered in the dashboard (`sync: false`), `JWT_SECRET` generated |
| Database | Atlas, database `civictrack_prod`    | Scoped user (`readWrite` on that database only); Network Access limited to Render's published outbound ranges                                                                                           |
| Photos   | Cloudinary, folder `civictrack-prod` | Same account; development and tests use other folders                                                                                                                                                   |

Node 24 is pinned with `.node-version` (Render) and `engines` (Vercel and npm).

**Proxy:** `trust proxy` is a hop count from `TRUST_PROXY_HOPS` (default 1), never `true`,
so clients can't spoof `X-Forwarded-For` to dodge rate limits. `CLIENT_IP_CHECK=true`
temporarily exposes `GET /api/health/client-ip` to confirm the count after deploying.

**Security headers on the site:** the build writes a Content-Security-Policy `<meta>` tag
(`client/vite.config.ts`) whose `connect-src` is exactly the API origin from `VITE_API_URL`;
scripts only from the site itself. `vercel.json` adds `frame-ancestors 'none'`,
`X-Frame-Options`, `nosniff`, referrer, permissions and opener policies. A Vercel build without
`VITE_API_URL` fails on purpose.

**Cold starts:** `client/src/lib/serverWake.ts`. The app pings `/api/health` in the background
at startup; the landing page never waits for it. API requests wait until the API itself
answers (up to 100 s) and only then start their own timeout, so a login is never sent to a
sleeping server. A small "Waking up the server" notice appears only if a request the user is
waiting for is held up for more than 2.5 s.

### Demo mode

Two public accounts, both `isDemo: true` and created only by `npm run seed:demo`
(registration can never set the flag). All rules are in `server/src/services/demo.ts`:

| Account               | Can                                                                      | Can't (enforced by the API)                                                                                                                                                                                               |
| --------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Demo admin            | read every admin screen                                                  | see any non-synthetic complaint (lists, search, stats and analytics filter `isDemo: true`; detail returns 404); change anything (`403 DEMO_READ_ONLY` on status, assign, remarks, in middleware and again in the service) |
| Demo citizen (shared) | read its seeded complaints; file text-only complaints (marked synthetic) | upload photos (`403 DEMO_UPLOADS_DISABLED` before the file is parsed); file more than 50 of its own complaints in total                                                                                                   |

Synthetic data (`server/src/demo/demoData.ts`): 25 complaints over the last 60 days covering
every category, department and status, filed by fictional residents of a fictional city on
the reserved `demo.civictrack.example` domain. Photos are generated illustrations
(`server/demo/illustrations/`, made by `npm run demo:illustrations`), each labelled
"Illustration · demo data".

`seedDemo` is idempotent. Accounts are matched by email, and complaints by a fixed
Idempotency-Key, so a second run finds everything and uploads nothing. It never deletes,
never overwrites passwords, never touches non-demo records, and stops if a configured demo
email belongs to a normal account. Seeded complaints go through the real service code
(metadata stripping, random photo IDs, the status lifecycle) and are then backdated.

A partial index (`demo_createdAt`, filtered on `isDemo: true`) serves the demo admin's lists
without costing anything for real complaints.

### Indexes in existing databases

`npm run db:indexes -w server` is a read-only report comparing the indexes in the database
with those declared in the schemas. `civictrack_prod` starts empty and gets exactly the
declared set. The development database still has the pre-Phase 7 indexes; they're listed as
EXTRA and were not removed.

### Verification

- `npm run test:e2e -- --prod` runs every browser suite against the compiled API
  (`NODE_ENV=production`) and the production client build, served with `vercel.json`'s
  rewrite and headers (`scripts/serve-dist.mjs`) and calling the API cross-origin, so CORS
  and the CSP are exercised as in production.
- `scripts/verify-production.mjs` checks the live deployment: health, CORS, headers,
  errors, protected routes, deep links, demo restrictions and, with `--write`, one tagged
  synthetic registration and photo complaint (idempotent on re-runs). It's validated
  locally with `npm run test:e2e -- verify --prod`.

## Extensibility for later versions

`statusHistory` entries and a services layer give clear hook points for email or
real-time notifications (emit on status change), duplicate detection (run in the
create-complaint service) and geolocation (add a GeoJSON field with a `2dsphere` index)
without changing the routes.
